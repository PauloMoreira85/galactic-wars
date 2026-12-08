// Escalação: detecta mensagens que precisam da equipe e avisa por webhook (Discord ou Telegram).
import { norm } from "./text.js";
import type { BotConfig } from "./config.js";

const ESCALATION: Array<{ key: string; re: RegExp }> = [
  { key: "bug", re: /\bbugs?\b|\bbugad[oa]s?\b/ },
  { key: "perdi", re: /\bperdi\b|\bsumiu\b|\bsumiram\b|\bdesaparec/ },
  { key: "hack", re: /\bhack/ },
  { key: "denuncia", re: /\bdenunci/ },
  { key: "golpe", re: /\bgolpe\b|\btrapac|\bcheat/ },
  { key: "conta", re: /\bconta (roubada|invadida|hackeada)|\broubaram minha conta/ },
  { key: "erro", re: /\berro\b|\btravou\b|\btravando\b|\bnao carrega\b|\bfora do ar\b/ },
];

export function detectEscalation(body: string): string[] {
  const t = norm(body);
  return ESCALATION.filter((e) => e.re.test(t)).map((e) => e.key);
}

export async function notifyStaff(
  cfg: Pick<BotConfig, "escalationWebhook" | "telegramChatId">,
  d: { author: string; body: string; room: string; reasons: string[] },
): Promise<{ sent: boolean; reason?: string; status?: number }> {
  const url = cfg.escalationWebhook;
  if (!url) return { sent: false, reason: "sem webhook configurado" };
  const text = [
    `Almirante IA: chamado pra equipe (${d.reasons.join(", ")})`,
    `Sala: ${d.room || "universo"}`,
    `Player: ${d.author}`,
    `Mensagem: ${d.body}`,
  ].join("\n");
  const isTelegram = /api\.telegram\.org/.test(url);
  const payload = isTelegram ? { chat_id: cfg.telegramChatId, text } : { content: text };
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    return { sent: res.ok, status: res.status };
  } catch (e: any) {
    return { sent: false, reason: e?.message ?? String(e) };
  }
}
