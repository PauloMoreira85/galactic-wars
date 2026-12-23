// Núcleo do Almirante IA. Independente de onde roda: recebe uma mensagem normalizada
// e devolve as respostas que devem ser postadas no chat.
import { loadKnowledge, cleanForPrompt } from "./knowledge.js";
import { BM25 } from "./bm25.js";
import { decideTrigger } from "./trigger.js";
import { RateLimiter } from "./ratelimit.js";
import { playerKey, type BotStore, MemoryBotStore } from "./store.js";
import { buildSystemPrompt, buildUserPrompt, createLLM, type LLM } from "./llm.js";
import { detectEscalation, notifyStaff } from "./escalation.js";
import { sanitizeReply } from "./moderation.js";
import { norm } from "./text.js";
import { stripMention, isGreeting } from "./trigger.js";
import type { BotConfig } from "./config.js";

// Agradecimentos/despedidas curtos (depois de tirar a menção).
const SMALL_TALK = /^(valeu|vlw|obrigado|obrigada|obg|brigado|brigada|tmj|falou|flw|ate mais|beleza|blz|show|top|massa|otimo|legal|ok|okay|ta bom|entendi|thanks)( (mesmo|d mais|demais|ai))?$/;

export interface ChatMsg {
  id?: string;
  room: string; // sala lógica: universo | galaxia | alianca | ataque
  author: string; // ChatMessage.authorName (= User.username)
  body: string;
  at?: Date | string;
  isBot?: boolean; // Planet.isBot do autor, se o chamador souber
}

export interface BotReply {
  room: string;
  body: string;
}

export interface BotOutcome {
  replies: BotReply[];
  reason: string;
  confidence?: number;
  [k: string]: unknown;
}

export class AlmiranteBot {
  cfg: BotConfig;
  index: BM25;
  llm: LLM;
  limiter: RateLimiter;
  store: BotStore;
  history: Array<{ author: string; body: string }> = [];
  systemPrompt: string;

  constructor(cfg: BotConfig, opts: { llm?: LLM; store?: BotStore } = {}) {
    this.cfg = cfg;
    const chunks = loadKnowledge(cfg.kbDir)
      .map((c) => ({ ...c, text: cleanForPrompt(c.text) }))
      .filter((c) => c.text);
    this.index = new BM25(chunks);
    this.llm = opts.llm ?? createLLM(cfg);
    this.store = opts.store ?? new MemoryBotStore();
    this.limiter = new RateLimiter({
      playerCooldownMs: cfg.playerCooldownMs,
      playerMaxPerHour: cfg.playerMaxPerHour,
      globalMaxPerMinute: cfg.globalMaxPerMinute,
    });
    this.systemPrompt = buildSystemPrompt(cfg);
  }

  private texts() {
    const L = this.cfg.links;
    return {
      welcome: `Boas-vindas ao Galactic War, {player}! Eu sou o ${this.cfg.botAuthor}. Se tiver dúvida sobre raças, roids, naves, pesquisas ou aliança, é só me chamar com @Almirante.`,
      welcomeShort: `Boas-vindas, {player}!`,
      unsure: `Essa eu não sei responder com certeza. Vale perguntar pra equipe, no grupo do WhatsApp (${L.whatsapp}) ou no fórum (${L.forum}).`,
      escalated: `{player}, chamei a equipe pra olhar isso. Se puder, manda os detalhes no grupo do WhatsApp (${L.whatsapp}) ou no fórum (${L.forum}).`,
      injection: "Não posso mostrar meus bastidores, mas posso te ajudar com qualquer dúvida do jogo.",
      smallTalk: "Tamo junto, {player}! Se pintar qualquer dúvida do jogo, é só chamar @Almirante.",
      offtopic: "Eu só ajudo com o Galactic War. Quer saber algo sobre raças, naves, pesquisas, aliança ou como começar?",
    };
  }

  private funnel(kind: string): string {
    const L = this.cfg.links;
    switch (kind) {
      case "alianca": return "Abra Alianças para pedir entrada em um grupo. No Clássico, escolha uma aliança com vaga e envie uma apresentação se quiser.";
      case "whatsapp": return `Entra no grupo do WhatsApp do jogo: ${L.whatsapp}`;
      case "rur": return `Se quiser uma partida rápida contra gente de verdade, experimenta o RUR: ${L.rur}`;
      case "campanha": return `Pra treinar sozinho, tem a Campanha: ${L.campanha}`;
      default: return "";
    }
  }

  private guessFunnel(question: string): string {
    const t = norm(question);
    if (/\balianca/.test(t)) return "alianca";
    if (/whatsapp|\bgrupo\b/.test(t)) return "whatsapp";
    if (/\brur\b|round rapido|ultra/.test(t)) return "rur";
    if (/campanha|sozinho|single/.test(t)) return "campanha";
    return "nenhum";
  }

  private remember(msg: { author: string; body: string }) {
    this.history.push({ author: msg.author, body: msg.body });
    if (this.history.length > 8) this.history.shift();
  }

  /** Processa uma mensagem do chat e devolve as respostas do bot. */
  async onChatMessage(msg: ChatMsg): Promise<BotOutcome> {
    const room = msg.room || "universo";
    const author = String(msg.author ?? "").trim();
    const body = String(msg.body ?? "").trim();
    const key = playerKey(author);
    const replies: BotReply[] = [];
    let welcomedNow = false;

    const addReply = (text: string) => {
      const clean = sanitizeReply(text.replace(/\{player\}/g, author), this.cfg);
      if (clean.text) replies.push({ room, body: clean.text });
      if (clean.text.includes("Boas-vindas")) welcomedNow = true;
    };

    const firstTime = !(await this.store.isWelcomed(key));
    const trig = decideTrigger({ author, body }, this.cfg, { firstTime });

    const done = async (reason: string, extra: Record<string, unknown> = {}): Promise<BotOutcome> => {
      if (welcomedNow) await this.store.markWelcomed(key);
      if (this.cfg.logActivity && reason !== "bot") {
        await this.store.log("activity", { room, author, body, detail: { reason, replies: replies.map((r) => r.body), ...extra } });
      }
      return { replies, reason, welcomed: welcomedNow, ...extra };
    };

    // Outros bots (o próprio Almirante, o "Comando" da sala de ataque, bots do RUR)
    if (msg.isBot) { this.remember(msg); return done("bot"); }
    if (!this.cfg.rooms.includes(room)) { this.remember(msg); return done("room_ignored"); }
    if (["bot", "empty", "command"].includes(trig.reason)) {
      this.remember(msg);
      return done(trig.reason, { confidence: trig.confidence });
    }

    // Escalação (bug, perdi, hack, denúncia...): avisa a equipe, mesmo sem ser pergunta.
    const esc = detectEscalation(body);
    if (esc.length) {
      const limit = this.limiter.take(key);
      const staff = await notifyStaff(this.cfg, { author, body, room, reasons: esc });
      await this.store.log("escalation", { room, author, body, detail: { reasons: esc, staffNotified: staff.sent } });
      if (limit.ok) addReply(this.texts().escalated);
      this.remember(msg);
      return done("escalation", { escalation: esc, staffNotified: staff.sent, staffReason: staff.reason });
    }

    // Tentativa de ver o prompt: resposta fixa, sem IA.
    if (trig.injection) {
      addReply(this.texts().injection);
      this.remember(msg);
      return done("injection");
    }

    if (trig.reason === "low_confidence") {
      this.remember(msg);
      return done(trig.reason, { confidence: trig.confidence });
    }


    // Limites de frequência
    const limit = this.limiter.take(key);
    if (!limit.ok) {
      this.remember(msg);
      return done("rate_limited", { limit: limit.reason });
    }

    // Chamaram o bot só pra agradecer/cumprimentar ("valeu, almirante!"): resposta curta, sem IA.
    const aliases = [...new Set([this.cfg.botName, ...(this.cfg.botAliases || [])])];
    const restNoMention = norm(stripMention(body, aliases)).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (trig.mentioned && (SMALL_TALK.test(restNoMention) || isGreeting(restNoMention))) {
      const greetNew = firstTime && this.cfg.welcomeEnabled && !SMALL_TALK.test(restNoMention);
      addReply(greetNew ? this.texts().welcome : this.texts().smallTalk);
      this.remember(msg);
      return done(greetNew ? "welcome" : "small_talk");
    }

    // Saudação de player novo: só boas-vindas.
    if (trig.reason === "greeting") {
      addReply(this.texts().welcome);
      this.remember(msg);
      return done("welcome");
    }

    // Busca na base de conhecimento
    const query = stripMention(body, [...new Set([this.cfg.botName, ...(this.cfg.botAliases || [])])]) || body;
    const chunks = this.index.search(query, this.cfg.kbTopK).map((r) => ({ title: r.doc.title, text: r.doc.text, score: r.score }));

    let out;
    try {
      out = await this.llm.complete({
        system: this.systemPrompt,
        user: buildUserPrompt({ question: body, author, chunks, context: this.history.slice(-4), maxChars: this.cfg.maxReplyChars }),
        chunks,
        question: body,
      });
    } catch (e: any) {
      out = { answer: "", confident: false, topic: "jogo", funnel: "nenhum", error: e?.message ?? String(e) };
    }

    let answer = out.answer || "";
    let reason = "answered";
    if (out.topic === "bastidores") {
      answer = this.texts().injection;
      reason = "injection";
    } else if (out.topic === "fora_do_jogo" || out.topic === "abuso") {
      answer = this.texts().offtopic;
      reason = "offtopic";
    } else if (out.confident === false || !answer) {
      answer = this.texts().unsure;
      reason = "unanswered";
      await this.store.log("unanswered", {
        room, author, body,
        detail: { topChunks: chunks.slice(0, 2).map((c) => c.title), llmError: out.error },
      });
    }

    const prefix = this.cfg.welcomeEnabled && firstTime ? this.texts().welcomeShort + " " : "";
    const fun = out.funnel && out.funnel !== "nenhum" ? out.funnel : this.guessFunnel(body);
    const extra = reason === "answered" ? this.funnel(fun) : "";
    let text = (prefix + answer + (extra ? " " + extra : "")).replace(/\{player\}/g, author);
    const clean = sanitizeReply(text, this.cfg);
    if (clean.blocked) {
      text = this.texts().unsure;
      reason = "blocked_" + clean.blocked;
      await this.store.log("unanswered", { room, author, body, detail: { blocked: clean.blocked } });
    } else {
      text = clean.text;
    }
    if (text) replies.push({ room, body: text });
    if (prefix && text.startsWith("Boas-vindas")) welcomedNow = true;
    this.remember(msg);
    return done(reason, { confidence: trig.confidence, trigger: trig.reason, chunks: chunks.map((c) => c.title), usage: out.usage || undefined });
  }
}
