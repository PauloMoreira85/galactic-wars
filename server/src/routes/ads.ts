import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth, requireAdmin, type AuthedRequest } from "../auth.js";
import { accountReview, decidePair } from "../game/accountReview.js";
import { MULTI_ACCOUNT_ALLOWED } from "../game/ipguard.js";
import { adminRound } from "../game/adminRound.js";
import { automationReport } from "../game/automationReport.js";
import { isClassic } from "../game/mapLayout.js";

export const adsRouter = Router();

const MAX_IMG = 200_000; // ~200KB (data URL base64) — banner

// Imagem: data URL de imagem OU URL http(s). Link: http(s).
const isImage = (s: string) => /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/.test(s) || /^https?:\/\//.test(s);
const isLink = (s: string) => /^https?:\/\//.test(s);

export const PLACEMENTS = ["landing", "cadastro", "game", "round", "todas"] as const;

const adSchema = z.object({
  title: z.string().min(1).max(80),
  imageUrl: z.string().min(1).max(MAX_IMG).refine(isImage, "Imagem inválida (use upload ou URL http)"),
  linkUrl: z.string().min(1).max(2000).refine(isLink, "Link deve começar com http(s)://"),
  caption: z.string().max(200).optional().nullable(),
  placement: z.enum(PLACEMENTS).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

// ===== Admin (gerência) — vem ANTES das rotas públicas com :id =====
adsRouter.get("/admin/all", requireAuth, requireAdmin, async (_req, res) => {
  const ads = await prisma.advertiser.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  res.json({ ads });
});

const roundView = (includeContacts: boolean): RequestHandler => async (_req, res) => {
  res.set("Cache-Control","private, no-store");
  try {
    res.json(await adminRound(includeContacts));
  } catch {
    res.status(503).json({error:"Não foi possível consultar o painel do round."});
  }
};
adsRouter.get("/admin/round", requireAuth, requireAdmin, roundView(false));
adsRouter.get("/admin/contacts", requireAuth, requireAdmin, roundView(true));

adsRouter.get("/admin/automation", requireAuth, requireAdmin, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!isClassic) return res.status(404).json({error:"Monitoramento disponível apenas no Clássico."});
  const period = z.enum(["7","14"]).default("7").safeParse(req.query.days);
  if (!period.success) return res.status(400).json({error:"Escolha 7 ou 14 dias."});
  try {
    res.json(await automationReport(Number(period.data)));
  } catch {
    res.status(503).json({error:"Não foi possível consultar o histórico de automação."});
  }
});

const reviewFilters = z.object({
  filter:z.enum(["all","blocked","allowed","review"]).default("all"),
  search:z.string().trim().max(60).default(""), page:z.coerce.number().int().positive().default(1),
});
adsRouter.get("/admin/pairs",requireAuth,requireAdmin,async (req,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(MULTI_ACCOUNT_ALLOWED) return res.status(409).json({error:"Proteção desativada neste modo."});
  const parsed=reviewFilters.safeParse(req.query);
  if(!parsed.success) return res.status(400).json({error:"Filtro inválido."});
  const {filter,search,page}=parsed.data;
  try { res.json(await accountReview(filter,search,page)); } catch(e) { next(e); }
});
const decision=z.object({
  aId:z.string().min(1).max(100), bId:z.string().min(1).max(100),
  exception:z.string().min(1).max(100).nullable(),allow:z.boolean(),reason:z.string().trim().min(5).max(200),
}).refine(p=>p.aId!==p.bId);
adsRouter.post("/admin/pairs",requireAuth,requireAdmin,async (req:AuthedRequest,res,next)=>{
  res.set("Cache-Control","private, no-store");
  if(MULTI_ACCOUNT_ALLOWED) return res.status(409).json({error:"Proteção desativada neste modo."});
  const parsed=decision.safeParse(req.body);
  if(!parsed.success) return res.status(400).json({error:"Confira as contas e informe uma justificativa de 5 a 200 caracteres."});
  try {
    if(!await decidePair(req.userId!,parsed.data)) return res.status(409).json({error:"O vínculo mudou. Atualize a lista antes de decidir."});
    res.json({ok:true});
  } catch(e) { next(e); }
});

adsRouter.post("/admin", requireAuth, requireAdmin, async (req, res) => {
  const p = adSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos" });
  const ad = await prisma.advertiser.create({ data: { ...p.data, caption: p.data.caption || null } });
  res.json({ ad });
});

adsRouter.put("/admin/:id", requireAuth, requireAdmin, async (req, res) => {
  const p = adSchema.partial().safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0]?.message ?? "Dados inválidos" });
  const data: any = { ...p.data };
  if ("caption" in data) data.caption = data.caption || null;
  const ad = await prisma.advertiser.update({ where: { id: req.params.id }, data }).catch(() => null);
  if (!ad) return res.status(404).json({ error: "Anúncio não encontrado" });
  res.json({ ad });
});

adsRouter.delete("/admin/:id", requireAuth, requireAdmin, async (req, res) => {
  await prisma.advertiser.delete({ where: { id: req.params.id } }).catch(() => {});
  res.json({ ok: true });
});

// ===== Público =====
// Anúncios ativos para exibir. ?placement=landing|cadastro|game|round filtra pelo
// local (incluindo os marcados como "todas"). Sem o parâmetro, devolve todos ativos.
adsRouter.get("/", async (req, res) => {
  const where: any = { active: true };
  const pl = String(req.query.placement || "");
  if ((PLACEMENTS as readonly string[]).includes(pl)) where.OR = [{ placement: pl }, { placement: "todas" }];
  const ads = await prisma.advertiser.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, title: true, imageUrl: true, linkUrl: true, caption: true },
  });
  res.json({ ads });
});

// Registra um clique (best-effort, sem auth).
adsRouter.post("/:id/click", async (req, res) => {
  await prisma.advertiser.update({ where: { id: req.params.id }, data: { clicks: { increment: 1 } } }).catch(() => {});
  res.json({ ok: true });
});
