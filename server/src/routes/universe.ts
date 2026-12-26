import { randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../auth.js";
import { prisma, withWrite } from "../db.js";

// O navegador nunca envia o token do jogo ao fórum. Cada passagem usa um código
// opaco de uso único. Uma reinicialização apenas exige repetir a operação.
type Intent = "open" | "link" | "register";
type Pass = { userId: string; intent: Intent; post: number; expires: number; pending: boolean; link?: number };
const passes = new Map<string, Pass>();
const secret = process.env.GW_FORUM_KEY ?? "";
const endpoint = process.env.GW_FORUM_INTERNAL || "http://forum/gw.php";
const enabled = secret.trim().length >= 32;
export const universeRouter = Router();
universeRouter.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

function issue(data: Omit<Pass, "expires">) {
  const now = Date.now();
  for (const [id, pass] of passes) {
    if (pass.expires <= now || (pass.userId === data.userId && pass.pending === data.pending)) passes.delete(id);
  }
  const token = randomBytes(32).toString("hex");
  passes.set(token, { ...data, expires: now + (data.pending ? 600_000 : 60_000) });
  return token;
}

const postId = z.number().int().min(0).max(2147483647);
const ticket = z.string().regex(/^[a-f0-9]{64}$/);
const internal = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ping") }),
  z.object({ action: z.literal("exchange"), ticket }),
  z.object({ action: z.literal("inspect"), ticket }),
  z.object({ action: z.literal("confirm"), ticket, forumId: postId.min(2), registeredAt: postId.positive(), latest: postId }),
  z.object({ action: z.literal("profiles"), ids: z.array(postId.min(2)).min(1).max(80) }),
]);

function fail(res: Response) {
  res.status(503).json({ error: "O fórum está temporariamente indisponível. Tente novamente." });
}

function crest(rounds: number) {
  if (rounds >= 10) return "onix";
  if (rounds >= 5) return "platina";
  if (rounds >= 3) return "ouro";
  if (rounds >= 2) return "prata";
  return rounds === 1 ? "bronze" : null;
}

universeRouter.post("/internal", async (req: Request, res: Response) => {
  const key = Buffer.from(req.get("X-GW-Forum") ?? "");
  const expected = Buffer.from(secret);
  if (!enabled || key.length !== expected.length || !timingSafeEqual(key, expected)) return res.sendStatus(403);
  const input = internal.safeParse(req.body);
  if (!input.success) return res.sendStatus(400);
  const data = input.data;
  try {
    if (data.action === "ping") {
      await prisma.forumLink.count();
      return res.json({ ok: true });
    }
    if (data.action === "profiles") {
      // Sem email, login, coordenadas, aliança ou raça, mesmo após o tick 1.
      const rows = await prisma.forumLink.findMany({
        where: { forumId: { in: data.ids } },
        select: { forumId: true, registeredAt: true, user: { select: {
          username: true, _count: { select: { memberRounds: true } }
        } } }
      });
      return res.json({ profiles: rows.map(row => ({
        forumId: row.forumId, registeredAt: row.registeredAt,
        commander: row.user.username, crest: crest(row.user._count.memberRounds)
      })) });
    }
    const pass = passes.get(data.ticket);
    if (!pass || pass.expires <= Date.now() || pass.pending !== (data.action !== "exchange")) return res.sendStatus(410);
    if (data.action !== "inspect") passes.delete(data.ticket);
    const account = await prisma.user.findUnique({ where: { id: pass.userId }, select: { username: true, forumLink: true } });
    if (!account) return res.sendStatus(410);
    if (pass.intent === "open") {
      const link = account.forumLink;
      if (!link || link.linkedAt.getTime() !== pass.link) return res.sendStatus(409);
      return res.json({ intent: "open", forumId: link.forumId, registeredAt: link.registeredAt, post: pass.post });
    }
    if (account.forumLink) return res.sendStatus(409);
    if (data.action === "confirm") {
      // A unicidade dos dois lados é garantida pelo banco, inclusive em concorrência.
      await withWrite(() => prisma.forumLink.create({ data: {
        userId: pass.userId, forumId: data.forumId, registeredAt: data.registeredAt, readThrough: data.latest
      } }));
      return res.json({ ok: true });
    }
    return res.json({ intent: pass.intent, commander: account.username,
      ...(data.action === "exchange" ? { pending: issue({ ...pass, pending: true }) } : {}) });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") return res.sendStatus(409);
    fail(res);
  }
});

universeRouter.use(requireAuth);
const row = z.object({ post: postId.positive(), title: z.string().max(512), at: postId, author: z.string().max(256) });
const digest = z.object({
  topics: z.array(row).max(6),
  notices: z.array(row.extend({ reason: z.enum(["reply", "mention", "quote"]) })).max(20),
  profile: z.string().max(256).nullable(), scanned: postId
});

universeRouter.get("/", async (req: AuthedRequest, res) => {
  if (!enabled) return res.json({ enabled: false, linked: false });
  try {
    const link = await prisma.forumLink.findUnique({ where: { userId: req.userId! } });
    if (!link && req.query.alerts === "1") return res.json({ enabled: true, linked: false });
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", "X-GW-Forum": secret },
      body: JSON.stringify({ action: "digest", forumId: link?.forumId ?? 0,
        registeredAt: link?.registeredAt ?? 0, after: link?.readThrough ?? 0 })
    });
    if (!response.ok) return fail(res);
    const { scanned, ...result } = digest.parse(await response.json());
    // Páginas sem avisos também avançam, sem pular uma mensagem ainda não lida.
    if (link && scanned > link.readThrough) {
      await withWrite(() => prisma.forumLink.updateMany({
        where: { userId: link.userId, linkedAt: link.linkedAt, readThrough: link.readThrough },
        data: { readThrough: scanned }
      }));
    }
    res.json({ ...result, enabled: true, linked: !!link });
  } catch { fail(res); }
});

universeRouter.post("/ticket", async (req: AuthedRequest, res) => {
  if (!enabled) return res.sendStatus(503);
  const input = z.object({ intent: z.enum(["open","register","link"]), post: postId.default(0) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Pedido inválido." });
  try {
    const userId = req.userId!;
    const link = await prisma.forumLink.findUnique({ where: { userId } });
    if ((input.data.intent === "open") !== Boolean(link)) {
      return res.status(409).json({ error: "O vínculo mudou. Atualize a página." });
    }
    res.json({ ticket: issue({ ...input.data, userId, pending: false, link: link?.linkedAt.getTime() }) });
  } catch { fail(res); }
});

universeRouter.post("/read", async (req: AuthedRequest, res) => {
  const after = postId.positive().safeParse(req.body?.post);
  if (!after.success) return res.sendStatus(400);
  try {
    await withWrite(() => prisma.forumLink.updateMany({
      where: { userId: req.userId!, readThrough: { lt: after.data } }, data: { readThrough: after.data }
    }));
    res.json({ ok: true });
  } catch { fail(res); }
});

universeRouter.delete("/link", async (req: AuthedRequest, res) => {
  try {
    const userId = req.userId!;
    await withWrite(() => prisma.forumLink.deleteMany({ where: { userId } }));
    for (const [id, pass] of passes) if (pass.userId === userId) passes.delete(id);
    res.json({ ok: true });
  } catch { fail(res); }
});
