// Persistência do bot: quem já recebeu boas-vindas e log das perguntas não respondidas.
// - PrismaBotStore: usa as tabelas novas AlmirantePlayer / AlmiranteLog (ver patches/schema.prisma.diff).
// - MemoryBotStore: só memória (testes e simulador).
import fs from "node:fs";
import path from "node:path";

export interface BotStore {
  isWelcomed(playerKey: string): Promise<boolean>;
  markWelcomed(playerKey: string): Promise<void>;
  log(kind: "unanswered" | "escalation" | "activity", data: { room: string; author: string; body: string; detail?: unknown }): Promise<void>;
}

export function playerKey(author: string): string {
  return String(author ?? "").trim().toLowerCase();
}

// Tipagem mínima do PrismaClient pra não acoplar na geração do client.
export interface PrismaLike {
  almirantePlayer: {
    findUnique(args: { where: { playerKey: string } }): Promise<{ welcomed: boolean } | null>;
    upsert(args: {
      where: { playerKey: string };
      create: { playerKey: string; welcomed: boolean };
      update: { welcomed?: boolean; lastSeen?: Date };
    }): Promise<unknown>;
  };
  almiranteLog: {
    create(args: { data: { kind: string; room: string; authorName: string; body: string; detail: string } }): Promise<unknown>;
  };
}

export class PrismaBotStore implements BotStore {
  constructor(private prisma: PrismaLike) {}

  async isWelcomed(key: string): Promise<boolean> {
    const p = await this.prisma.almirantePlayer.findUnique({ where: { playerKey: key } });
    return !!p?.welcomed;
  }

  async markWelcomed(key: string): Promise<void> {
    await this.prisma.almirantePlayer.upsert({
      where: { playerKey: key },
      create: { playerKey: key, welcomed: true },
      update: { welcomed: true, lastSeen: new Date() },
    });
  }

  async log(kind: "unanswered" | "escalation" | "activity", d: { room: string; author: string; body: string; detail?: unknown }): Promise<void> {
    await this.prisma.almiranteLog.create({
      data: {
        kind,
        room: d.room,
        authorName: d.author,
        body: d.body.slice(0, 1000),
        detail: d.detail == null ? "" : JSON.stringify(d.detail).slice(0, 2000),
      },
    });
  }
}

export class MemoryBotStore implements BotStore {
  welcomed = new Set<string>();
  logs: Array<{ kind: string; room: string; author: string; body: string; detail?: unknown }> = [];
  // opcional: espelha os logs em arquivos .jsonl (simulador)
  constructor(private dir: string | null = null) {}

  async isWelcomed(key: string) {
    return this.welcomed.has(key);
  }
  async markWelcomed(key: string) {
    this.welcomed.add(key);
  }
  async log(kind: "unanswered" | "escalation" | "activity", d: { room: string; author: string; body: string; detail?: unknown }) {
    this.logs.push({ kind, ...d });
    if (this.dir) {
      try {
        fs.mkdirSync(this.dir, { recursive: true });
        fs.appendFileSync(path.join(this.dir, `${kind}.jsonl`), JSON.stringify({ at: new Date().toISOString(), ...d }) + "\n");
      } catch {}
    }
  }
}
