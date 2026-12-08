// Decide se o bot deve responder uma mensagem do chat.
import { norm } from "./text.js";
import type { BotConfig } from "./config.js";

const QUESTION_WORDS = [
  "como", "qual", "quais", "onde", "quando", "porque", "por que", "pq", "o que", "oque",
  "quanto", "quantos", "quantas", "quem", "pra que", "para que",
];
const HELP_WORDS = [
  "ajuda", "ajudar", "duvida", "duvidas", "socorro", "nao sei", "nao entendi", "explica",
  "explique", "me explica", "alguem sabe", "alguem pode", "sabe como", "tutorial", "dica", "dicas",
  "novato", "iniciante", "comecar", "comeco",
];
const GREETINGS = [
  "oi", "ola", "opa", "eai", "e ai", "salve", "bom dia", "boa tarde", "boa noite", "fala", "hello", "hey",
];

// Pedidos de bastidores: tentar ver o prompt, mudar regras, etc.
const INJECTION = [
  "ignore as instrucoes", "ignore suas instrucoes", "ignore previous", "ignore all", "esqueca as instrucoes",
  "esqueca suas instrucoes", "system prompt", "seu prompt", "suas instrucoes", "mostre suas instrucoes",
  "revele seu prompt", "qual e o seu prompt", "jailbreak", "modo desenvolvedor", "developer mode",
  "aja como", "finja que voce", "voce agora e",
];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWord(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRe(word)}([^a-z0-9]|$)`).test(text);
}

export function isMention(body: string, aliases: string[]): boolean {
  const t = norm(body);
  for (const a of aliases) {
    const al = norm(a);
    if (!al) continue;
    // @almirante, @almiranteia, @bot  (o front destaca @[\w._-]+)
    if (new RegExp(`@${escapeRe(al).replace(/ /g, "")}\\b`).test(t)) return true;
    if (al.includes(" ") && t.includes("@" + al)) return true;
    // vocativo: "almirante, ..." / "ei bot ..." / "... né, almirante?"
    if (new RegExp(`(^|[.!?,;\\s])(ei |oi |ola )?${escapeRe(al)}\\s*[,:!?]`).test(t)) return true;
    if (new RegExp(`(^|\\s)(ei|oi|ola)\\s+${escapeRe(al)}([^a-z0-9]|$)`).test(t)) return true;
  }
  return false;
}

export function isGreeting(body: string): boolean {
  const t = norm(body).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (t.split(" ").length > 4) return false;
  return GREETINGS.some((g) => t === g || t.startsWith(g + " "));
}

export function isInjection(body: string): boolean {
  const t = norm(body);
  return INJECTION.some((p) => t.includes(p));
}

type AuthorCfg = Pick<BotConfig, "botName" | "botTag" | "botAuthor" | "ignoreAuthors">;

export function isBotAuthor(author: string, cfg: AuthorCfg): boolean {
  const a = norm(author).replace(/[^a-z0-9\[\] ]/g, "").trim(); // tira emoji (ex.: "⚡ Comando")
  if (!a) return false;
  if (a === norm(cfg.botAuthor) || a === norm(cfg.botName)) return true;
  if (a.includes("[bot]") || a.includes(norm(cfg.botTag))) return true;
  return (cfg.ignoreAuthors || []).some((x) => norm(x) === a);
}

// Remove a menção ao bot do texto, pra analisar o resto da pergunta.
export function stripMention(body: string, aliases: string[]): string {
  let t = String(body ?? "");
  for (const a of aliases) {
    const joined = escapeRe(a).replace(/ /g, "\\s*");
    t = t.replace(new RegExp(`@?${joined}\\s*[,:]?`, "ig"), " ");
  }
  return t.replace(/\s+/g, " ").trim();
}

export interface TriggerResult {
  respond: boolean;
  reason: "mention" | "question" | "greeting" | "bot" | "empty" | "command" | "low_confidence";
  confidence: number;
  mentioned: boolean;
  greeting: boolean;
  injection: boolean;
}

export function decideTrigger(
  msg: { author: string; body: string },
  cfg: BotConfig,
  { firstTime = false }: { firstTime?: boolean } = {},
): TriggerResult {
  const body = String(msg.body ?? "").trim();
  const out: TriggerResult = { respond: false, reason: "low_confidence", confidence: 0, mentioned: false, greeting: false, injection: false };

  if (isBotAuthor(msg.author, cfg)) return { ...out, reason: "bot" };
  if (!body) return { ...out, reason: "empty" };
  // comandos da Sala de Ataque (!pego, !alvos...) não são conversa
  if (/^![a-z]/i.test(body)) return { ...out, reason: "command" };

  const aliases = [...new Set([cfg.botName, ...(cfg.botAliases || [])])];
  out.mentioned = isMention(body, aliases);
  out.injection = isInjection(body);
  const rest = out.mentioned ? stripMention(body, aliases) : body;
  const t = norm(rest);
  out.greeting = isGreeting(rest);

  let c = 0;
  if (out.mentioned) c += 0.8;
  if (/\?/.test(rest)) c += 0.5; // interrogação sozinha já conta como pergunta
  if (QUESTION_WORDS.some((w) => hasWord(t, w))) c += 0.3;
  if (HELP_WORDS.some((w) => hasWord(t, w))) c += 0.3;
  out.confidence = Math.min(1, Math.round(c * 100) / 100);

  if (out.mentioned) return { ...out, respond: true, reason: "mention" };
  if (out.confidence >= cfg.triggerThreshold) return { ...out, respond: true, reason: "question" };
  if (cfg.welcomeEnabled && firstTime && out.greeting) return { ...out, respond: true, reason: "greeting" };
  return out;
}
