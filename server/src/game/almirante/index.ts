// Ponto de entrada do módulo dentro do servidor do jogo.
//
// Uso na rota POST /api/game/chat/:room (server/src/routes/game.ts), logo depois de
// gravar a mensagem do jogador com sendChat():
//
//   almiranteOnPlayerMessage({ logicalRoom: req.params.room, roomKey: room.key, userId: req.userId!, author, body: p.data.body });
//
// A função NÃO é aguardada (fire-and-forget): a resposta do jogador volta na hora e
// a resposta do bot aparece no chat alguns segundos depois, no próximo polling do front (3 s).
import { prisma } from "../../db.js";
import { loadConfig } from "./config.js";
import { AlmiranteBot, type BotReply } from "./bot.js";
import { PrismaBotStore, type PrismaLike } from "./store.js";

export interface PlayerChatEvent {
  logicalRoom: string; // universo | galaxia | alianca | ataque (req.params.room)
  roomKey: string; // chave real da sala (room.key do resolveRoom)
  userId: string;
  author: string; // authorName gravado no chat (= User.username)
  body: string;
}

let botPromise: Promise<AlmiranteBot> | null = null;
let queue: Promise<void> = Promise.resolve();

export function getAlmirante(): Promise<AlmiranteBot> {
  if (!botPromise) {
    const cfg = loadConfig();
    botPromise = Promise.resolve(
      new AlmiranteBot(cfg, { store: new PrismaBotStore(prisma as unknown as PrismaLike) }),
    );
  }
  return botPromise;
}

// O autor é um bot do jogo (planetas-bot do RUR, Planet.isBot)?
async function authorIsGameBot(userId: string): Promise<boolean> {
  try {
    const p = await prisma.planet.findUnique({ where: { userId }, select: { isBot: true } });
    return !!p?.isBot;
  } catch {
    return false;
  }
}

async function postBotReplies(roomKey: string, replies: BotReply[], botAuthor: string) {
  for (const r of replies) {
    // Mesmo formato do sendChat(), mas sem a poda (a sala já é podada a cada mensagem de player).
    await prisma.chatMessage.create({ data: { room: roomKey, authorName: botAuthor, body: r.body.trim().slice(0, 400) } });
  }
}

async function process(ev: PlayerChatEvent) {
  const bot = await getAlmirante();
  const cfg = bot.cfg;
  if (!cfg.enabled) return;
  if (!cfg.rooms.includes(ev.logicalRoom)) return;
  const isBot = await authorIsGameBot(ev.userId);
  const outcome = await bot.onChatMessage({ room: ev.logicalRoom, author: ev.author, body: ev.body, isBot });
  if (!outcome.replies.length) return;
  if (cfg.dryRun) {
    for (const r of outcome.replies) console.log(`[almirante dry-run] (${ev.roomKey}) ${cfg.botAuthor}: ${r.body}`);
    return;
  }
  await postBotReplies(ev.roomKey, outcome.replies, cfg.botAuthor);
}

/** Chame depois de salvar a mensagem do jogador. Não lança erro (nunca derruba o chat). */
export function almiranteOnPlayerMessage(ev: PlayerChatEvent): void {
  queue = queue
    .then(() => process(ev))
    .catch((e) => console.error("[almirante] erro:", e?.message ?? e));
}
