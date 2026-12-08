// Configuração do Almirante IA. Tudo vem de variáveis de ambiente (ver almirante.env.example).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// Base de conhecimento padrão: a pasta base-conhecimento ao lado deste módulo.
// Se o servidor roda compilado (node dist/...), o tsc não copia os .md; nesse caso
// tenta a mesma pasta dentro de src/.
function defaultKbDir(): string {
  const candidates = [
    path.join(HERE, "base-conhecimento"),
    path.resolve(HERE, "../../../src/game/almirante/base-conhecimento"),
    path.resolve(process.cwd(), "src/game/almirante/base-conhecimento"),
    path.resolve(process.cwd(), "server/src/game/almirante/base-conhecimento"),
  ];
  return candidates.find((d) => fs.existsSync(d)) ?? candidates[0];
}

const env = (k: string, d = ""): string => {
  const v = process.env[k];
  return v == null || v === "" ? d : v;
};
const num = (k: string, d: number): number => {
  const raw = env(k, "");
  const v = Number(raw);
  return raw !== "" && Number.isFinite(v) ? v : d;
};
const bool = (k: string, d: boolean): boolean => {
  const v = env(k, "").toLowerCase();
  if (!v) return d;
  return ["1", "true", "sim", "yes", "on"].includes(v);
};
const list = (k: string, d = ""): string[] =>
  env(k, d).split(",").map((x) => x.trim()).filter(Boolean);

export interface BotConfig {
  enabled: boolean;
  dryRun: boolean;
  botName: string;
  botTag: string;
  botAuthor: string; // nome que aparece no chat: "Almirante IA [BOT]"
  botAliases: string[];
  ignoreAuthors: string[];
  rooms: string[]; // salas lógicas: universo

  llmBaseUrl: string;
  llmApiKey: string;
  llmModel: string;
  llmTimeoutMs: number;
  llmMaxTokens: number;
  kbTopK: number;

  triggerThreshold: number;
  welcomeEnabled: boolean;

  maxReplyChars: number;
  playerCooldownMs: number;
  playerMaxPerHour: number;
  globalMaxPerMinute: number;

  escalationWebhook: string;
  telegramChatId: string;

  kbDir: string;
  logActivity: boolean;

  links: { whatsapp: string; forum: string; rur: string; classico: string; campanha: string };
}

export function loadConfig(overrides: Partial<BotConfig> = {}): BotConfig {
  const botName = env("ALMIRANTE_NAME", "Almirante IA");
  const botTag = env("ALMIRANTE_TAG", "[BOT]");
  const cfg: BotConfig = {
    // Desligado por padrão: só liga quando ALMIRANTE_ENABLED=true (segurança no deploy).
    enabled: bool("ALMIRANTE_ENABLED", false),
    // true = decide e registra, mas não posta no chat.
    dryRun: bool("ALMIRANTE_DRY_RUN", true),
    botName,
    botTag,
    botAuthor: env("ALMIRANTE_AUTHOR", `${botName} ${botTag}`),
    botAliases: list("ALMIRANTE_ALIASES", "almirante,almirante ia,bot"),
    ignoreAuthors: list("ALMIRANTE_IGNORE_AUTHORS", "Comando"),
    rooms: list("ALMIRANTE_ROOMS", "universo"),

    llmBaseUrl: env("ALMIRANTE_LLM_BASE_URL", "https://api.x.ai/v1").replace(/\/+$/, ""),
    llmApiKey: env("ALMIRANTE_LLM_API_KEY"),
    llmModel: env("ALMIRANTE_LLM_MODEL", "grok-4.3"),
    llmTimeoutMs: num("ALMIRANTE_LLM_TIMEOUT_MS", 15000),
    llmMaxTokens: num("ALMIRANTE_LLM_MAX_TOKENS", 220),
    kbTopK: num("ALMIRANTE_KB_TOP_K", 4),

    triggerThreshold: num("ALMIRANTE_TRIGGER_THRESHOLD", 0.5),
    welcomeEnabled: bool("ALMIRANTE_WELCOME", true),

    // O chat corta em 400 (sendChat: body.trim().slice(0, 400)).
    maxReplyChars: Math.min(400, num("ALMIRANTE_MAX_REPLY_CHARS", 380)),
    playerCooldownMs: num("ALMIRANTE_PLAYER_COOLDOWN_SECONDS", 20) * 1000,
    playerMaxPerHour: num("ALMIRANTE_PLAYER_MAX_PER_HOUR", 10),
    globalMaxPerMinute: num("ALMIRANTE_GLOBAL_MAX_PER_MINUTE", 6),

    escalationWebhook: env("ALMIRANTE_ESCALATION_WEBHOOK_URL"),
    telegramChatId: env("ALMIRANTE_TELEGRAM_CHAT_ID"),

    kbDir: env("ALMIRANTE_KB_DIR", defaultKbDir()),
    logActivity: bool("ALMIRANTE_LOG_ACTIVITY", false),

    links: {
      whatsapp: env("ALMIRANTE_LINK_WHATSAPP", "https://chat.whatsapp.com/Jsk9vvRbLHs41oSG8YWSkT"),
      forum: env("ALMIRANTE_LINK_FORUM", "https://forum.galacticwar.com.br"),
      rur: env("ALMIRANTE_LINK_RUR", "https://rur.galacticwar.com.br"),
      classico: env("ALMIRANTE_LINK_CLASSICO", "https://galacticwar.com.br"),
      campanha: env("ALMIRANTE_LINK_CAMPANHA", "https://campanha.galacticwar.com.br"),
    },
  };
  return { ...cfg, ...overrides };
}
