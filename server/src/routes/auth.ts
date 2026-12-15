import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { prisma, withWrite } from "../db.js";
import { signToken, requireAuth, type AuthedRequest } from "../auth.js";
import { accountLogin, contactConflict, contactInUse, identifierInUse, reservedName } from "../identity.js";
import { sendMail } from "../email.js";
import { clientIp, recordIp } from "../game/ipguard.js";
import { RUR_BOTS_PER_GALAXY, RUR_PREFILL, SLOTS_PER_SYSTEM, GALAXIES } from "../game/constants.js";
import { allocateRurSlot, startingPlanet } from "../game/round.js";
import { galaxyId, NUM_SETORES, NUM_PARALELOS } from "../game/geo.js";
import { RACE_KEYS, publicRaces, type RaceKey } from "../game/races.js";
import { unitsOfRace, CLASS_LABEL } from "../game/catalog.js";
import { fullNameOf, mobileOf, mobileHint, nameHint } from "../contact.js";
import { config } from "../config.js";
import { beta2Registration, registrationError, withPublicSlots } from "../game/beta2.js";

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

const quickGame = RUR_PREFILL || RUR_BOTS_PER_GALAXY > 0;

// Consulta pública sem dados de jogadores. A decisão final continua no POST.
authRouter.get("/registration", async (_req, res) => {
  res.set("Cache-Control","no-store");
  if (quickGame || config.dailySchedule) return res.json({registration:null});
  try {
    const state=await prisma.gameState.findUnique({
      where:{id:1},select:{tickNumber:true,roundStartAt:true},
    });
    const info = beta2Registration(state,config.roundTicks);
    const hasSlot = info?.phase === "open" && (await allocateSlot()) !== null;
    res.json({registration:withPublicSlots(info,hasSlot)});
  } catch {
    res.status(503).json({error:"Não foi possível consultar as inscrições."});
  }
});

const registerSchema = z.object({
  email: z.string().trim().max(254).email("Informe um e-mail válido.").toLowerCase(),
  // Um associado pode ter renomeado o líder para até 30 caracteres.
  // O limite de 3–20 continua valendo para líderes novos.
  username: z.string().trim().min(1).max(30),
  password: z.string().min(6).max(100),
  planetName: z.string().min(1).max(30).optional(),
  preposition: z.enum(["de", "da", "do"]).optional(),
  // Opcional: quando vier, cria o planeta e entra no round (fluxo do round normal).
  // Quando NÃO vier (ex.: cadastro pela campanha), cria só a conta/identidade.
  race: z.enum(RACE_KEYS as [string, ...string[]]).optional(),
  fullName: quickGame ? z.string().trim().min(2).max(60)
    : z.string({required_error:nameHint}).transform(fullNameOf).pipe(z.string({invalid_type_error:nameHint})),
  whatsapp: quickGame ? z.string().trim().max(30).refine(v => v.replace(/\D/g,"").length >= 8, "Informe um telefone válido.")
    : z.string({required_error:mobileHint}).transform(mobileOf).pipe(z.string({invalid_type_error:mobileHint})),
});

// Consulta sem reserva. Na inscrição, a fila de escrita repete a escolha antes de criar o planeta.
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
  if (comVaga.length === 0) return null;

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
  if (!alvo) return null;

  for (let slot = 1; slot <= SLOTS_PER_SYSTEM; slot++) {
    if (!taken.has(`${alvo.setor}:${alvo.paralelo}:${slot}`)) return { galaxy: alvo.setor, system: alvo.paralelo, slot };
  }
  return null;
}

authRouter.post("/register", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const field = parsed.error.issues[0].path[0];
    const message = field==="email" ? "Informe um e-mail válido." : field==="fullName" ? nameHint
      : field==="whatsapp" ? (quickGame ? "Informe um telefone válido." : mobileHint) : "Confira os dados do cadastro.";
    return res.status(400).json({ error: message, details: parsed.error.flatten() });
  }
  const { email, username, password, planetName, preposition, race, whatsapp, fullName } = parsed.data;
  const taken = { error: "E-mail ou nome de comandante em uso. Se já tem conta, entre com sua senha atual." };
  try {
    // Um dono da Campanha ou administrador retorna com as credenciais originais.
    // Não vincular saves usando apenas o nome ou o e-mail da ficha nova.
    const previous = await findUserByLogin(email);
    const returning = previous && race && !quickGame && previous.email.trim().toLowerCase() === email &&
      await bcrypt.compare(password, previous.password) ? previous : null;
    if (!quickGame && reservedName(username, returning)) {
      return res.status(409).json({error:"Nome de comandante reservado. Entre com sua conta original."});
    }
    if (previous && !returning) return res.status(409).json(taken);
    if (username !== returning?.username && (username.length < 3 || username.length > 20)) {
      return res.status(400).json({error:"O nome do comandante deve ter entre 3 e 20 caracteres."});
    }
    const hash = returning ? returning.password : await bcrypt.hash(password, 10);
    const result = await withWrite(async () => {
      const gs = await prisma.gameState.findUnique({where:{id:1}});
      if (race && !quickGame && !config.dailySchedule && gs) {
        const error = gs.tickNumber >= config.roundTicks
          ? "Round encerrado. Aguarde a abertura das inscrições."
          : registrationError(gs.roundStartAt);
        if (error) return {status:403, error};
      }
      // Nova consulta dentro da fila protege inscrições simultâneas e mudanças
      // de senha ocorridas durante o bcrypt.
      if (returning) {
        const byEmail = await findUserByLogin(email);
        if (byEmail?.id !== returning.id || byEmail.password !== returning.password ||
            byEmail.username !== returning.username || byEmail.loginName !== returning.loginName ||
            byEmail.email !== returning.email ||
            await prisma.planet.findUnique({where:{userId:returning.id}, select:{id:true}})) {
          return {status:409,...taken};
        }
      } else if (await identifierInUse(email)) return {status:409,...taken};
      if (await identifierInUse(username, returning?.id)) {
        return {status:409,error:"Nome de comandante indisponível. Escolha outro."};
      }
      if (!quickGame && await contactInUse(whatsapp, fullName, returning?.id)) {
        return {status:409,error:contactConflict};
      }

      const identity = {email,username,password:hash,fullName,whatsapp};
      const select = {id:true,username:true};
      if (!race) {
        const user = await prisma.user.create({data:identity,select});
        return {user};
      }
      const coords = RUR_BOTS_PER_GALAXY > 0 ? await allocateRurSlot() : await allocateSlot();
      if (!coords) return {status:409,error:"Universo cheio. Tente novamente quando houver uma vaga."};
      const entry = {
        race, raceRound:gs?.roundStartAt ?? null,
        planet:{create:{
          name:planetName?.trim() || `Planeta de ${username}`,preposition:preposition ?? "de",
          ...coords,...startingPlanet(),createdTick:quickGame ? 0 : (gs?.tickNumber ?? 0),
        }},
      };
      // O login vem da conta autenticada. O formulário só escolhe o nome público.
      const user = returning
        ? await prisma.user.update({where:{id:returning.id},data:{
            loginName:accountLogin(returning), username, fullName, whatsapp, ...entry,
          },select})
        : await prisma.user.create({data:{...identity,...entry},select});
      return {user};
    });
    if (!result.user) return res.status(result.status).json({error:result.error});
    await recordIp(result.user.id,clientIp(req));
    return res.json({token:signToken(result.user.id),username:result.user.username});
  } catch (e: any) {
    if (e?.code === "P2002") return res.status(409).json({error:"E-mail ou nome de usuário já em uso."});
    // Uma mensagem de erro do Prisma pode conter o formulário inteiro.
    console.error("[register] falha", e?.code ?? "sem código");
    return res.status(500).json({ error: "Falha ao criar conta. Tente novamente." });
  }
});

const loginSchema = z.object({
  login: z.string(), // e-mail ou login da conta
  password: z.string(),
});

// O comandante pode mudar. Login e recuperação seguem a identidade da conta.
// Usa SQL cru com LOWER() porque o SQLite no Prisma não suporta mode:"insensitive".
async function findUserByLogin(login: string) {
  const rows = await prisma.$queryRaw<{ id: string; username: string; loginName: string | null; email: string; password: string }[]>`
    SELECT id, username, loginName, email, password FROM User
    WHERE LOWER(COALESCE(loginName, username)) = LOWER(${login}) OR LOWER(email) = LOWER(${login})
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
  const needsPlanet = !quickGame && !(await prisma.planet.findUnique({where:{userId:user.id},select:{id:true}}));
  return res.json({token:signToken(user.id),username:user.username,
    ...(needsPlanet ? {enrollmentEmail:user.email,enrollmentLogin:accountLogin(user)} : {})});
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
