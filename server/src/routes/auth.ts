import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma } from "../db.js";
import { signToken, requireAuth, type AuthedRequest } from "../auth.js";
import { sendMail } from "../email.js";
import { clientIp, recordIp } from "../game/ipguard.js";
import { STARTING, SLOTS_PER_SYSTEM, GALAXIES } from "../game/constants.js";
import { galaxyId, galaxyDecompose, NUM_SETORES, NUM_PARALELOS } from "../game/geo.js";
import { RACE_KEYS, publicRaces, type RaceKey } from "../game/races.js";
import { unitsOfRace, CLASS_LABEL } from "../game/catalog.js";

export const authRouter = Router();

// Lista publica de racas para a tela inicial/registro (com personagem + naves).
authRouter.get("/races", (_req, res) => {
  const races = publicRaces().map((r) => ({
    ...r,
    charImg: `/art/personagem/${r.key}.jpg`,
    ships: unitsOfRace(r.key as RaceKey).map((u) => ({ name: u.nome, classe: CLASS_LABEL[u.classe], roider: u.roider })),
  }));
  res.json({ races });
});

// Hall da Fama (público — aparece na landing page).
authRouter.get("/hall", async (_req, res) => {
  // Limita por round para nunca cortar um pódio ao meio.
  const recent = await prisma.hallOfFame.groupBy({by:["round"],orderBy:{round:"desc"},take:20});
  const where = {round:{in:recent.map(r=>r.round)}};
  const rows = await prisma.hallOfFame.findMany({where, orderBy: [{ round: "desc" }, { position: "asc" }]});
  const groups = await prisma.hallPodium.findMany({where,select:{round:true,alliances:true,galaxies:true}});
  const podiums = new Map(groups.map(g=>[g.round,g]));
  const byRound = new Map<number, any>();
  for (const r of rows) {
    if (!byRound.has(r.round)) byRound.set(r.round, { round: r.round, endedAt: r.endedAt, top: [], ...podiums.get(r.round) });
    byRound.get(r.round).top.push({
      position: r.position, commander: r.commander, planet: r.planet,
      coords: r.coords, race: r.race, roids: r.roids, score: r.score,
    });
  }
  res.json({ rounds: [...byRound.values()] });
});

const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().min(3).max(20),
  password: z.string().min(6).max(100),
  planetName: z.string().min(1).max(30).optional(),
  preposition: z.enum(["de", "da", "do"]).optional(),
  // Opcional: quando vier, cria o planeta e entra no round (fluxo do round normal).
  // Quando NÃO vier (ex.: cadastro pela campanha), cria só a conta/identidade.
  race: z.enum(RACE_KEYS as [string, ...string[]]).optional(),
  // Nome real e telefone OBRIGATÓRIOS: precisamos pra contato/reativação (chamar o
  // pessoal de volta pro jogo). Telefone com pelo menos 8 dígitos.
  fullName: z.string().trim().min(2, "Informe seu nome completo").max(60),
  whatsapp: z.string().trim().min(8, "Informe um telefone válido").max(30)
    .refine((v) => (v.match(/\d/g)?.length ?? 0) >= 8, "Telefone precisa ter pelo menos 8 dígitos"),
});

// Acha um slot livre no mapa. ESTRATÉGIA EQUILIBRADA: abre só o número de galáxias
// necessário (~total/SLOTS, mínimo 2 pra sempre haver inimigo) e coloca o novato
// na galáxia mais VAZIA entre as abertas. Assim as galáxias enchem juntas (evita
// dezenas de galáxias com 1-2 planetas) sem deixar todo mundo aliado no começo.
export async function allocateSlot() {
  const planets = await prisma.planet.findMany({
    where: { galaxy: { lte: NUM_SETORES } },
    select: { galaxy: true, system: true, slot: true },
  });
  // Galáxias PRIVADAS: não há setor reservado — uma privada pode ser qualquer
  // galáxia do universo, então elas são EXCLUÍDAS da alocação de novatos (tratadas
  // como cheias, pra ninguém cair numa privada sem convite).
  const privateIds = new Set(
    (await prisma.galaxyState.findMany({ where: { isPrivate: true }, select: { galaxy: true } })).map((s) => s.galaxy)
  );
  // Contagem por galáxia (id).
  const count = new Array(GALAXIES + 1).fill(0);
  const taken = new Set<string>();
  for (const p of planets) {
    taken.add(`${p.galaxy}:${p.system}:${p.slot}`);
    const id = galaxyId(p.galaxy, p.system);
    if (id >= 1 && id <= GALAXIES) count[id]++;
  }

  // JUNTAR em vez de espalhar: enche as galáxias que JÁ têm gente antes de abrir
  // novas — evita dezenas de galáxias com 1 planeta só. O novato cai na galáxia
  // mais CHEIA que ainda tem vaga (preenche de baixo pra cima). Só abre uma galáxia
  // nova (vazia) quando não há nenhuma começada com vaga, e ainda assim mantém um
  // mínimo de MIN_OPEN galáxias "abertas" pra nunca deixar todo mundo na mesma
  // (senão no comecinho todos virariam aliados).
  const MIN_OPEN = 2; // nº mínimo de galáxias com gente, pra sempre haver "outra" galáxia
  const todas: { id: number; setor: number; paralelo: number; count: number }[] = [];
  for (let setor = 1; setor <= NUM_SETORES; setor++) {
    for (let paralelo = 1; paralelo <= NUM_PARALELOS; paralelo++) {
      const id = galaxyId(setor, paralelo);
      if (privateIds.has(id)) continue; // nunca alocar novato numa privada
      todas.push({ id, setor, paralelo, count: count[id] });
    }
  }
  const comGente = todas.filter((g) => g.count > 0);
  const comVaga = todas.filter((g) => g.count < SLOTS_PER_SYSTEM);
  if (comVaga.length === 0) throw new Error("Universo cheio (todas as galáxias lotadas)");

  // Começadas (têm gente) que ainda têm vaga — preferir a MAIS cheia pra fechá-la.
  const comecadasComVaga = comVaga.filter((g) => g.count > 0).sort((a, b) => b.count - a.count || a.id - b.id);
  const vazias = comVaga.filter((g) => g.count === 0).sort((a, b) => a.id - b.id);

  let alvo: { setor: number; paralelo: number } | null = null;
  if (comGente.length < MIN_OPEN && vazias.length > 0) {
    // Ainda não há galáxias começadas suficientes: abre uma nova pra garantir o mínimo.
    alvo = vazias[0];
  } else if (comecadasComVaga.length > 0) {
    // Caso normal: enche a galáxia começada mais cheia que ainda tem espaço.
    alvo = comecadasComVaga[0];
  } else if (vazias.length > 0) {
    // Todas as começadas estão cheias: abre a próxima galáxia vazia.
    alvo = vazias[0];
  }
  if (!alvo) throw new Error("Universo cheio (todas as galáxias lotadas)");

  for (let slot = 1; slot <= SLOTS_PER_SYSTEM; slot++) {
    if (!taken.has(`${alvo.setor}:${alvo.paralelo}:${slot}`)) return { galaxy: alvo.setor, system: alvo.paralelo, slot };
  }
  throw new Error("Universo cheio (todas as galáxias lotadas)");
}

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Dados invalidos", details: parsed.error.flatten() });
  }
  const { email, username, password, planetName, preposition, race, whatsapp, fullName } = parsed.data;

  // Checa duplicata ignorando maiúsculas/minúsculas (não pode existir "jah" e
  // "JAH" — senão o login case-insensitive ficaria ambíguo).
  const exists = (await findUserByLogin(email)) ?? (await findUserByLogin(username));
  if (exists) {
    return res.status(409).json({ error: "Email ou nome de usuario ja em uso" });
  }

  try {
    const hash = await bcrypt.hash(password, 10);

    // Sem raça: cadastro de IDENTIDADE pura (ex.: campanha). Cria só a conta,
    // sem planeta nem alocação de slot no mapa. O usuário entra no round depois
    // (escolhe raça e ganha planeta) por outro caminho.
    if (!race) {
      const user = await prisma.user.create({
        data: {
          email,
          username,
          password: hash,
          fullName: fullName.trim(),
          whatsapp: whatsapp.trim(),
        },
      });
      await recordIp(user.id, clientIp(req));
      return res.json({ token: signToken(user.id), username: user.username });
    }

    // Com raça: fluxo do round normal — cria o planeta e entra no round.
    const coords = await allocateSlot();
    const gs = await prisma.gameState.findUnique({ where: { id: 1 } });
    const tick = gs?.tickNumber ?? 0;

    const user = await prisma.user.create({
      data: {
        email,
        username,
        password: hash,
        race,
        // Já escolheu a raça do round atual no registro — não cai na tela obrigatória.
        raceRound: gs?.roundStartAt ?? null,
        fullName: fullName.trim(),
        whatsapp: whatsapp.trim(),
        planet: {
          create: {
            name: planetName?.trim() || `Planeta de ${username}`,
            preposition: preposition ?? "de",
            ...coords,
            metalium: STARTING.metalium,
            carbonum: STARTING.carbonum,
            plutonium: STARTING.plutonium,
            roidMetalium: STARTING.roidMetalium,
            roidCarbonum: STARTING.roidCarbonum,
            roidPlutonium: STARTING.roidPlutonium,
            createdTick: tick,
            // Sem tech inicial: Centro de Mineração e Central de Inteligência são
            // construções LIVRES (1ª de cada trilha, sem pesquisa). Naves,
            // Deslocamento e Sabotagem começam na pesquisa (sem pré-requisito).
            tech: JSON.stringify({}),
          },
        },
      },
    });
    await recordIp(user.id, clientIp(req));
    return res.json({ token: signToken(user.id), username: user.username });
  } catch (e: any) {
    console.error("[register] falha:", e?.message ?? e);
    return res.status(500).json({ error: "Falha ao criar conta. Tente novamente." });
  }
});

const loginSchema = z.object({
  login: z.string(), // email ou username
  password: z.string(),
});

// Acha o usuário por e-mail OU username, ignorando maiúsculas/minúsculas.
// Usa SQL cru com LOWER() porque o SQLite no Prisma não suporta mode:"insensitive".
async function findUserByLogin(login: string): Promise<{ id: string; username: string; email: string; password: string } | null> {
  const rows = await prisma.$queryRaw<{ id: string; username: string; email: string; password: string }[]>`
    SELECT id, username, email, password FROM User
    WHERE LOWER(username) = LOWER(${login}) OR LOWER(email) = LOWER(${login})
    LIMIT 1`;
  return rows[0] ?? null;
}

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Dados invalidos" });
  }
  const { login, password } = parsed.data;

  // Login case-insensitive (SQLite não tem mode:insensitive do Prisma): compara
  // por LOWER(). "JaH", "jah" e "JAH" chegam no mesmo usuário.
  const user = await findUserByLogin(login);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: "Credenciais invalidas" });
  }

  await recordIp(user.id, clientIp(req));
  return res.json({ token: signToken(user.id), username: user.username });
});

// Identidade do usuário logado (sem estado de jogo). Usado pela campanha e pelo
// RUR para reconhecer a conta a partir do token do app (conta única).
authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { id: true, username: true, email: true, fullName: true, whatsapp: true },
  });
  if (!user) return res.status(404).json({ error: "Conta nao encontrada" });
  return res.json(user);
});

// ===== Recuperação de senha por e-mail =====
const APP_URL = process.env.APP_URL ?? "https://galacticwar.com.br";

// Pede o link de recuperação. Sempre responde ok (não revela se o e-mail existe).
authRouter.post("/forgot", async (req, res) => {
  const parsed = z.object({ login: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Informe e-mail ou usuário" });
  const { login } = parsed.data;
  const user = await findUserByLogin(login);
  if (user) {
    const token = randomBytes(24).toString("hex");
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1h
    await prisma.user.update({ where: { id: user.id }, data: { resetToken: token, resetExpires: expires } });
    const link = `${APP_URL}/reset?token=${token}`;
    const html = `<p>Olá, Comandante <b>${user.username}</b>.</p>
      <p>Para redefinir sua senha no Galactic War, clique no link abaixo (válido por 1 hora):</p>
      <p><a href="${link}">${link}</a></p>
      <p>Se não foi você, ignore este e-mail.</p>`;
    const sent = await sendMail(user.email, "Galactic War — recuperação de senha", html);
    if (!sent) console.log(`[forgot] SMTP off — link de reset de ${user.username}: ${link}`);
  }
  res.json({ ok: true });
});

// Redefine a senha usando o token do e-mail.
authRouter.post("/reset", async (req, res) => {
  const parsed = z.object({ token: z.string().min(10), password: z.string().min(6).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Token ou senha inválidos (mín. 6 caracteres)" });
  const user = await prisma.user.findFirst({ where: { resetToken: parsed.data.token } });
  if (!user || !user.resetExpires || user.resetExpires.getTime() < Date.now()) {
    return res.status(400).json({ error: "Link inválido ou expirado. Peça outro." });
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(parsed.data.password, 10), resetToken: null, resetExpires: null },
  });
  res.json({ ok: true });
});
