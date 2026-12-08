// ===== Inteligência e Sabotagem (porte de agents.ts e sabotage.ts do Galactic War) =====
// Agentes: AE (força ofensiva, não é gasto), CE/AC (contra-espionagem), P, M, T, D
// (cada espionagem gasta 1 agente do tipo, dando certo ou não). Sabotagens custam só
// Plutonium, pago no lançamento, e concluem depois de alguns ticks.
window.G = window.G || {};

G.AGENT_TICK_SCALE = 4; // mesmo fator das naves (tick de 30 s)
G.AGENTS = [
  { key: "AE", name: "Agente de Espionagem (AE)", short: "AE", level: 1, offensive: true, m: 0, c: 0, p: 1000, ticks: 4,
    desc: "Força de espionagem: aumenta a chance de furar a contra-espionagem do alvo. Não é gasto por missão." },
  { key: "CE", name: "Contra-Espionagem (AC)", short: "AC", level: 1, offensive: false, m: 0, c: 0, p: 1000, ticks: 4,
    desc: "Defesa. Cada AC cobre cerca de 2 roids. Protege seu planeta de espionagem e sabotagem (nunca 100%)." },
  { key: "P", name: "Agente Padrão (P)", short: "P", level: 2, offensive: true, m: 800, c: 600, p: 100, ticks: 4,
    desc: "Revela raça, pontuação, roids, recursos e total de naves do alvo." },
  { key: "M", name: "Agente Militar (M)", short: "M", level: 3, offensive: true, m: 1200, c: 1000, p: 200, ticks: 8,
    desc: "Revela quais e quantas naves o alvo tem." },
  { key: "T", name: "Agente de Transmissão (T)", short: "T", level: 4, offensive: true, m: 1500, c: 1200, p: 300, ticks: 12,
    desc: "Revela as notícias recentes do alvo (ataques que ele está preparando)." },
  { key: "D", name: "Agente Duplo (D)", short: "D", level: 5, offensive: true, m: 2500, c: 2000, p: 600, ticks: 16,
    desc: "Revela todas as frotas do alvo: composição e missão." },
].map((a) => ({ ...a, ticksOrig: a.ticks, ticks: Math.max(1, Math.ceil(a.ticks / G.AGENT_TICK_SCALE)) }));
G.AGENT_BY_KEY = Object.fromEntries(G.AGENTS.map((a) => [a.key, a]));
G.SPY_KEYS = ["P", "M", "T", "D"];
G.INTEL_TIERS = ["centralInteligencia", "servicoSecreto", "agentesMilitares", "transmissao", "agentesDuplos"];
// Nível de Inteligência = quantas construções da trilha (em sequência) o jogador tem.
G.espionageLevel = () => { let n = 0; for (const k of G.INTEL_TIERS) { if (G.techLevel(k) >= 1) n++; else break; } return n; };
G.ROIDS_POR_CE = 2;
G.effectiveCE = (ce, race) => ce * (race === "rakshasa" ? 1.3 : 1);
G.ceNeeded = (roids, race) => Math.ceil(roids / (G.ROIDS_POR_CE * (race === "rakshasa" ? 1.3 : 1)));
// Chance oficial (cúbica): AE³ / (AE³ + peso × CE³), peso 2 na sabotagem. Sem AE = 0. Teto 95%.
G.spyChance = (ae, ce, roids, race, isSab) => {
  ae = Math.max(0, ae || 0);
  if (ae <= 0) return 0;
  const ceScaled = G.effectiveCE(Math.max(0, ce || 0), race) + Math.min(15, Math.max(0, roids || 0) / (G.ROIDS_POR_CE * 8));
  const a3 = ae ** 3, c3 = ceScaled ** 3;
  return Math.max(0, Math.min(0.95, a3 / (a3 + (isSab ? 2 : 1) * c3)));
};

G.SAB_TICK_SCALE = 4;
G.SABOTAGES = [
  { key: "explosao_mina", name: "Explosão de Mina", building: "sabSistemasMineracao", ticks: 4, plut: 15000, cat: "economica", desc: "Reduz a produção de recursos do alvo em 50% por 4 ticks." },
  { key: "blackout", name: "Blackout Industrial", building: "sabEquipeProducao", ticks: 4, plut: 10000, cat: "industrial", desc: "Atrasa a produção de naves do alvo em 6 ticks." },
  { key: "roubo_recursos", name: "Roubo de Recursos", building: "sabInfiltracao", ticks: 8, plut: 18000, cat: "roubo", desc: "Rouba 15% dos recursos do alvo e destrói outros 15%." },
  { key: "vazamento", name: "Vazamento Radioativo", building: "sabEquipeMineracao", ticks: 10, plut: 90000, cat: "economica", desc: "Reduz a produção do alvo em 75% por 6 ticks." },
  { key: "virus", name: "Vírus Industrial", building: "sabProducaoAvancada", ticks: 12, plut: 70000, cat: "tech", desc: "Atrasa a produção de naves do alvo em 16 ticks." },
  { key: "forjar_ordem", name: "Forjar Ordem", building: "sabProducaoAvancada", ticks: 6, plut: 180000, cat: "informacao", desc: "Faz todas as frotas do alvo recuarem, inclusive as que estão a caminho do seu planeta." },
  { key: "roubo_tecnologia", name: "Roubo de Tecnologia", building: "sabAssimiladora", ticks: 16, plut: 150000, cat: "tech", desc: "Copia uma tecnologia do alvo (ele não perde a dele). Na Campanha: conclui a sua pesquisa em andamento." },
  { key: "boatos", name: "Boatos", building: "sabRedeBoatos", ticks: 8, plut: 40000, cat: "informacao", desc: "Espalha rumores e derruba a moral do alvo em 30." },
  { key: "intrigas", name: "Intrigas Internas", building: "sabIntrigas", ticks: 10, plut: 70000, cat: "informacao", desc: "Instala conflito interno: derruba a moral do alvo em 60." },
  { key: "suborno", name: "Suborno de Agentes", building: "sabSuborno", ticks: 12, plut: 380000, cat: "inteligencia", desc: "Reduz pela metade a contra-espionagem do alvo por 8 ticks." },
  { key: "isolamento", name: "Isolamento Militar", building: "sabIsolamento", ticks: 14, plut: 500000, cat: "militar", desc: "Isola o alvo: ele não recebe defesa de aliados por 8 ticks." },
].map((s) => ({ ...s, ticksOrig: s.ticks, ticks: Math.max(1, Math.ceil(s.ticks / G.SAB_TICK_SCALE)) }));
G.SAB_BY_KEY = Object.fromEntries(G.SABOTAGES.map((s) => [s.key, s]));
G.RACE_SAB_OFFENSE = { mech: { tech: 0.3 }, daharan: { all: 0.25, inteligencia: 0.3 }, rakshasa: { roubo: 0.3 }, humanos: { informacao: 0.3 }, insecta: {} };
G.RACE_SAB_DEFENSE = { mech: { tech: 0.3, all: 0.2 }, daharan: {}, rakshasa: {}, humanos: {}, insecta: {} };
G._raceBonus = (tbl, race, cat) => { const r = tbl[race] || {}; return Math.max(r[cat] || 0, r.all || 0); };
G.sabChance = (key, ae, myRace, ce, roids, tRace) => {
  const d = G.SAB_BY_KEY[key]; if (!d) return 0;
  return G.spyChance(ae * (1 + G._raceBonus(G.RACE_SAB_OFFENSE, myRace, d.cat)), ce * (1 + G._raceBonus(G.RACE_SAB_DEFENSE, tRace, d.cat)), roids, tRace, true);
};
