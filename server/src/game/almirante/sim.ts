// Simulador local do chat: digite mensagens e veja as respostas do Almirante IA.
// Uso (na pasta server/): npm run almirante:sim           (player "Novato")
//                         npm run almirante:sim -- Fulano
// Comandos: /player <nome>, /nao-respondidas, /sair
// Sem ALMIRANTE_LLM_API_KEY usa o LLM simulado (responde com o trecho mais relevante da base).
import readline from "node:readline";
import { loadConfig } from "./config.js";
import { AlmiranteBot } from "./bot.js";
import { MemoryBotStore } from "./store.js";

// No simulador os limites de frequência ficam desligados por padrão (dá pra testar várias perguntas seguidas).
const cfg = loadConfig({
  enabled: true,
  dryRun: true,
  logActivity: false,
  playerCooldownMs: Number(process.env.ALMIRANTE_SIM_COOLDOWN_SECONDS ?? 0) * 1000,
  globalMaxPerMinute: 100000,
  playerMaxPerHour: 100000,
});
const store = new MemoryBotStore(process.env.ALMIRANTE_SIM_LOG_DIR || null);
const bot = new AlmiranteBot(cfg, { store });
let player = process.argv[2] || "Novato";

console.log(`Simulador do ${cfg.botAuthor}. IA: ${bot.llm.name}${cfg.llmApiKey ? "" : " (sem chave, respostas simuladas)"}`);
console.log(`Player atual: ${player}. Comandos: /player <nome>, /nao-respondidas, /sair\n`);

// Fila: processa as linhas em ordem, mesmo quando a entrada vem de um pipe.
let chain: Promise<void> = Promise.resolve();

async function handle(line: string) {
  const text = line.trim();
  if (!text) return;
  if (text === "/sair") return;
  if (text.startsWith("/player ")) {
    player = text.slice(8).trim() || player;
    return;
  }
  if (text === "/nao-respondidas") {
    const l = store.logs.filter((x) => x.kind === "unanswered");
    console.log(l.length ? l.map((x) => `   - ${x.author}: ${x.body}`).join("\n") : "   (nenhuma)");
    return;
  }
  const r = await bot.onChatMessage({ room: "universo", author: player, body: text });
  if (!r.replies.length) console.log(`   (bot não respondeu: ${r.reason}${r.limit ? " / " + r.limit : ""})`);
  for (const rep of r.replies) console.log(`   ${cfg.botAuthor}: ${rep.body}`);
  if (r.replies.length) console.log(`   [motivo: ${r.reason}]`);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
if (process.stdin.isTTY) rl.setPrompt(`${player}> `), rl.prompt();
rl.on("line", (line) => {
  console.log(`${player}> ${line}`);
  chain = chain.then(() => handle(line)).catch((e) => console.error(e));
  if (process.stdin.isTTY) rl.prompt();
});
rl.on("close", () => {
  chain.then(() => process.exit(0));
});
