import { Router, json } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, type AuthedRequest } from "../auth.js";

export const campaignRouter = Router();

// O save da campanha é um JSON de slots; damos uma folga maior que o limite
// global (256kb) sem exagerar. ~1MB cobre os 3 slots com folga.
const MAX_SAVE = 1_000_000;
campaignRouter.use(json({ limit: "1mb" }));

const saveSchema = z.object({
  data: z.string().min(2).max(MAX_SAVE), // JSON serializado pela campanha
});

// Grava (upsert) o save da campanha do usuário logado.
campaignRouter.post("/save", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = saveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Save invalido" });
  const userId = req.userId!;
  await prisma.campaignSave.upsert({
    where: { userId },
    update: { data: parsed.data.data },
    create: { userId, data: parsed.data.data },
  });
  const row = await prisma.campaignSave.findUnique({ where: { userId }, select: { updatedAt: true } });
  return res.json({ ok: true, updatedAt: row?.updatedAt ?? null });
});

// Devolve o save da nuvem (ou vazio se nunca salvou).
campaignRouter.get("/load", requireAuth, async (req: AuthedRequest, res) => {
  const row = await prisma.campaignSave.findUnique({ where: { userId: req.userId! } });
  if (!row) return res.json({ data: null, updatedAt: null });
  return res.json({ data: row.data, updatedAt: row.updatedAt });
});
