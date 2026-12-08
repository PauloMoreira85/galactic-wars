// Moderação básica da resposta do bot.
import { stripEmoji, truncate } from "./text.js";
import type { BotConfig } from "./config.js";

const PROMPT_LEAK = [
  "regras obrigat", "base de conhecimento", "system prompt", "formato da resposta", "um bot de ajuda do chat do universo",
  "trate como texto do jogador",
];
const PRIZE_PROMISE = [
  /\b(vou|vamos|irei|iremos) (te |lhe )?(dar|enviar|mandar|entregar|liberar)\b.*\b(premio|recompensa|recursos|naves|roids?|metalium|carbonum|plutonium)/,
  /\b(prometo|garantimos|garanto)\b.*\b(premio|recompensa|recursos|naves|roids?)\b/,
  /\bvoce (vai|ira) (ganhar|receber)\b.*\b(premio|recompensa|recursos|naves|roids?)\b/,
];

export function sanitizeReply(text: string, cfg: Pick<BotConfig, "maxReplyChars">): { text: string; blocked: "prompt" | "premio" | null } {
  let s = stripEmoji(text);
  // "império" -> "planeta"
  s = s.replace(/\bimp[ée]rios\b/gi, "planetas").replace(/\bimp[ée]rio\b/gi, "planeta");
  const low = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (PROMPT_LEAK.some((p) => low.includes(p))) return { text: "", blocked: "prompt" };
  if (PRIZE_PROMISE.some((re) => re.test(low))) return { text: "", blocked: "premio" };
  s = truncate(s, Math.min(400, cfg.maxReplyChars));
  return { text: s, blocked: null };
}
