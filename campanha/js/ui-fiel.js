// ===== Interface fiel ao original (abas Planeta, Recursos, Tecnologia, Naves, Frotas,
// Combates e Inteligência). Carregado DEPOIS de ui.js: só substitui telas e acrescenta
// ações (data-f). Não mexe no relógio, no catch-up nem na tela inicial do ui.js.
window.G = window.G || {};

const fesc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fcost = (cost) => G.RES.filter((r) => (cost[r] || 0) > 0)
  .map((r) => `<span class="cost ${G.S.res[r] < cost[r] ? "short" : ""}" title="${G.RES_NAME[r]}"><i class="res-dot ${r}"></i>${G.fmt(cost[r])}</span>`).join(" ") || "grátis";
const fbar = (p) => `<div class="bar"><div style="width:${Math.max(0, Math.min(100, p * 100))}%"></div></div>`;
const freward = (rw) => {
  if (!rw) return "";
  const parts = G.RES.filter((r) => rw[r] > 0).map((r) => `<span class="cost"><i class="res-dot ${r}"></i>${G.fmt(rw[r])}</span>`);
  if (rw.roids) parts.push(`<span class="cost roid">+${rw.roids} roid(s)</span>`);
  if (rw.ships) for (const c of Object.keys(rw.ships)) if (rw.ships[c] > 0) parts.push(`<span class="cost ship">+${rw.ships[c]} ${fesc(G.S ? (G.UNIT[c] ? c : G.repShip(G.S.race, c)) : c)}</span>`);
  if (rw.xp) parts.push(`<span class="cost xp">+${rw.xp} XP</span>`);
  if (rw.badge) parts.push(`<span class="cost badge">Emblema: ${fesc(rw.badge)}</span>`);
  return parts.join(" ");
};
const fFoto = (name, w = 72, h = 54) => `<img class="ship-foto" src="${G.shipFotoUrl(name)}" alt="${fesc(name)}" width="${w}" height="${h}" loading="lazy" onerror="this.style.visibility='hidden'">`;
const fUnits = (m, empty = "nenhuma") => {
  const ns = G.umap.names(m);
  return ns.length ? `<div class="f-units">${ns.map((n) => `<span class="f-unit" title="${fesc(G.CLS_LABEL[G.UNIT[n].classe])} · ${fesc(G.TIPO_LABEL[G.UNIT[n].tipo])}">${fFoto(n, 40, 30)}<b>${G.fmt(m[n])}</b> ${fesc(n)}</span>`).join("")}</div>` : `<p class="muted small">${empty}</p>`;
};

// ---------- abas ----------
G.tabsNow = () => {
  const warTab = G.allMissionsDone() ? ["guerra", "", "Guerra"] : ["missoes", "", "Missões"];
  return [
    ["comando", "", "Planeta"], ["mapa", "", "Mapa"], ["planeta", "", "Recursos"], ["pesquisa", "", "Tecnologia"],
    ["estaleiro", "", "Naves"], ["frota", "", "Frotas"], ["relatorios", "", "Combates"],
    ["inteligencia", "", "Inteligência"], warTab, ["diario", "", "Diário"], ["comandante", "", "Comandante"],
  ];
};
G.TABS = G.tabsNow();

// ---------- Planeta (visão geral) ----------
G.radarHtml = () => {
  const S = G.S;
  if (!S.raids.length) return "";
  return S.raids.map((r) => {
    const vis = G.radarVisible(r.units), tot = G.umap.total(r.units);
    return `<div class="card alert"><b>Radar: ataque ao seu planeta em ${r.left} tick(s)</b>
      <p>${fesc(G.FACTIONS[r.faction].name)} (${fesc(G.RACES[r.race].name)}). ${vis ? `${G.fmt(vis)} nave(s) visíveis no radar` : "Nenhuma nave visível"}${vis < tot ? " (naves invisíveis não aparecem)" : ""}.</p>
      <p class="muted small">Defendem: naves no hangar e frotas paradas no planeta${S.ally && S.ally.unlocked ? `, mais a guarnição da ${fesc(S.ally.name)}` : ""}. Na defesa ninguém rouba recursos: o atacante só leva roids, com os roiders dele.</p>
      <div class="row"><button class="btn small" data-act="tab" data-tab="frota">Ver frotas</button></div></div>`;
  }).join("");
};
G.allyHtml = () => {
  const S = G.S;
  if (!S.ally || !S.ally.unlocked) return "";
  const ev = S.allyEvents[0];
  return `<div class="card ally-card"><h3>Aliado: ${fesc(S.ally.name)} <small class="muted">${fesc(G.RACES[S.ally.race].name)}</small></h3>
    <p class="muted small">Quando seu planeta é atacado, ela manda metade das naves como guarnição. Quando ela é atacada, você pode mandar uma frota em Defesa.</p>
    ${fUnits(S.ally.units, "Sem naves no momento.")}
    ${ev ? `<p class="warn"><b>Pedido de ajuda:</b> ${fesc(G.FACTIONS[ev.faction].name)} ataca a estação em ${ev.left} tick(s) com ${G.fmt(G.umap.total(ev.units))} naves. Recompensa por defender: ${freward(ev.reward)}</p>
      <button class="btn small primary" data-f="ally-send" data-id="${ev.id}">Mandar frota em Defesa</button>` : ""}
  </div>`;
};
G.views.comando = () => {
  const S = G.S, r = S.research, b = S.building;
  const next = G.missionFromCampaign(), cm = G.campaignMission(S.camp);
  const prot = G.NEWBIE_PROTECTION_TICKS - S.tick;
  return `
  <section class="planet-scene" style="--scene:url(${G.landscape(S.race)})">
    <div class="eyebrow">Campanha solo &nbsp; / &nbsp; ${G.RACES[S.race].name}</div>
    <h1>${fesc(S.name)}</h1>
    <dl>${[["Pontuação",G.fmt(G.score())],["Roids",G.totalRoids()],["Moral",S.morale+"%"],["Hangar",G.fmt(G.umap.total(S.home))],["Frotas",S.fleets.length+"/"+G.FLEET_SLOTS_MAX]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    ${prot > 0 ? `<p>Proteção inicial por mais ${prot} ticks</p>` : ""}
  </section>
  ${G.radarHtml()}
  ${G.nextStepHtml()}
  ${G.journalShortcut()}
  ${G.allyHtml()}
  <div class="grid2">
    <div class="card operation-goal">
      <div class="eyebrow">${next ? `${fesc(cm.sector.name)} · ${cm.mIdx+1}/${cm.sector.missions.length}${next.boss?" · Chefe":""}` : "Todos os setores"}</div>
      ${next ? `<h3>${fesc(next.name)}</h3><p>${fesc(next.text)}</p><p>${freward(next.reward)}</p>
          ${G.campaignBusy() ? `<p class="muted">Frota em missão.</p>` : `<button class="btn" data-act="mission-camp">Preparar operação</button>`}`
        : `<h3>Campanha concluída</h3><p>Continue nos alvos da aba Guerra.</p>`}
      <button class="btn ghost" data-act="tab" data-tab="mapa">Mapa de conquista →</button>
    </div>
  <div class="card"><h3>Em andamento</h3>
    <p>Pesquisa: ${r ? `${fesc(G.TECH_BY_KEY[r.key].name)}, ${r.left} tick(s)` + fbar(1 - r.left / r.total) : `<a data-act="tab" data-tab="pesquisa">nenhuma</a>`}</p>
    <p>Construção: ${b ? `${fesc(G.TECH_BY_KEY[b.key].name)}, ${b.left} tick(s)` + fbar(1 - b.left / b.total) : `<a data-act="tab" data-tab="pesquisa">nenhuma</a>`}</p>
    <p>Naves: ${S.build.length ? S.build.map((x) => `${x.n} ${fesc(x.name)} (${x.left} tick(s))`).join(" · ") : `<a data-act="tab" data-tab="estaleiro">nenhuma na fila</a>`}</p>
    <p>Frotas fora: ${G.fleetsOut().length ? G.fleetsOut().map((f) => `${fesc(f.name)}: ${G.FLEET_STATUS[f.status]}${f.status !== "defesa" ? ` (${f.left})` : ""}`).join(" · ") : "nenhuma"}</p>
  </div>
  </div>
  ${G.multiplayerPanel()}
  <details class="card"><summary>Diário de bordo</summary>
    <ul class="log">${S.log.slice(0, 18).map((l) => `<li class="${l.type}"><span>T${l.tick}</span>${fesc(l.text)}</li>`).join("")}</ul>
  </details>`;
};

// ---------- Recursos ----------
G.views.planeta = () => {
  const S = G.S, prod = G.production(), bonus = G.miningBonus();
  return `
  <h2>Recursos</h2>
  <p class="muted">Cada roid produz ${G.ROID_PRODUCTION_PER_TICK} do seu recurso por tick. Minerar um asteroide novo é pago no próprio recurso dele: 1.000 × (roids daquele recurso + 1). Cada mineração só encarece o próximo roid do mesmo recurso. Roids também se capturam em combate, com roiders.</p>
  <div class="grid3">
    ${G.RES.map((r) => { const cost = G.roidCost(r); return `<div class="card roidcard">
      <div class="roid-ic ${r}"></div>
      <h3>${G.RES_NAME[r]}</h3>
      <p class="big-num">${S.roids[r]} roids</p>
      <p>+${G.fmt(prod[r])} por tick${bonus[r] ? ` <small class="muted">(inclui +${G.fmt(bonus[r])} de construções)</small>` : ""}</p>
      <p>Próximo asteroide: ${fcost(cost)}</p>
      <button class="btn primary" data-act="roid" data-res="${r}" ${G.canPay(cost) ? "" : "disabled"}>Minerar asteroide</button>
    </div>`; }).join("")}
  </div>
  <div class="card"><h3>Para que serve cada recurso</h3>
    <p><i class="res-dot metalium"></i><b>Metalium</b> e <i class="res-dot carbonum"></i><b>Carbonum</b>: construir naves, pesquisas e construções. Naves custam só esses dois.</p>
    <p><i class="res-dot plutonium"></i><b>Plutonium</b>: combustível das frotas (cada nave gasta o seu ao partir), treino de agentes e sabotagens.</p>
    <p class="muted small">Moral do planeta: ${S.morale}. A produção é multiplicada por ${G.moraleMult(S.morale).toFixed(2).replace(".", ",")} (0,70 com moral 0, 1,00 com moral 100). A moral cai 1 a cada 5 ticks e sobe ao criar frota, concluir tecnologia, vencer e sabotar.</p>
  </div>`;
};

// ---------- Tecnologia ----------
G.views.pesquisa = () => {
  const S = G.S;
  const jobOf = (t) => S[G.techQueueKey(t.key)];
  const cat = (c) => {
    const tree = ({tec:"deslocamento",espionagem:"inteligencia"})[c.key] || c.key;
    const items = G.TECH.filter((t) => t.category === c.key);
    const running = items.some((t) => { const j = jobOf(t); return j && j.key === t.key; });
    const canAct = items.some((t) => G.canResearchTech(t.key) && G.canPay(G.techCost(t.key)));
    const collapsed = G.ui.techCollapsed[c.key] ?? !(running || (c.key === "mineracao" && canAct));
    const doneN = items.filter((t) => G.techDone(t.key)).length;
    return `<div class="panel tech-cat">
      <button class="tech-cat-head" data-act="techcat" aria-expanded="${!collapsed}" data-cat="${c.key}">
        <span class="tech-cat-caret">${collapsed ? "+" : "-"}</span>
        <i class="tech-glyph" aria-hidden="true" style="--symbol:url(${G.orbitalAsset("icons/trees/"+tree+".svg")})"></i>
        <span class="tech-cat-title">${c.label}</span>
        <span class="tech-cat-sum">${running ? `<span class="tech-cat-run">em andamento</span>` : canAct ? `<span class="tech-cat-act">disponível</span>` : ""}<span class="muted small">${doneN}/${items.length}</span></span>
      </button>
      ${collapsed ? "" : `<div class="tech-cat-body">${items.map((t) => {
        const done = G.techDone(t.key), reqMet = G.techReqsMet(t.key), cost = G.techCost(t.key);
        const can = G.canResearchTech(t.key) && G.canPay(cost), isBuild = t.kind === "building";
        const job = jobOf(t), doing = !!job && job.key === t.key;
        let action;
        if (doing) action = `<span class="tech-doing">${isBuild ? "Construindo" : "Pesquisando"}: ${job.left} tick(s)</span>`;
        else if (done) action = `<span class="tech-ok">concluída</span>`;
        else if (!reqMet) action = `<span class="tech-lock">requer ${fesc(G.TECH_BY_KEY[t.requires[0]].name)}</span>`;
        else action = `<button class="btn small ${isBuild ? "primary" : ""}" data-act="research" data-key="${t.key}" ${!can ? "disabled" : ""}>${isBuild ? "Construir" : "Pesquisar"}</button>`;
        return `<div class="tech-item ${done ? "done" : reqMet ? "avail" : "locked"} ${doing ? "doing" : ""}">
          <div class="tech-item-top"><i class="tech-glyph" aria-hidden="true" data-tech-icon="${t.key}"></i><span class="tech-badge ${isBuild ? "build" : "research"}">${isBuild ? "Construção" : "Pesquisa"}</span><b class="tech-name" data-key="${t.key}">${fesc(t.name)}</b></div>
          <p class="muted small tech-desc">${fesc(t.desc)}</p>
          <div class="tech-foot"><span class="tech-meta">${fcost(cost)} · ${t.ticks} tick(s)</span>${action}</div></div>`;
      }).join("")}</div>`}
    </div>`;
  };
  const andamento = (job, label) => job ? `<div class="card">${label}: <b>${fesc(G.TECH_BY_KEY[job.key].name)}</b>, ${job.left} tick(s) ${fbar(1 - job.left / job.total)}</div>` : "";
  const red = G.travelReduction();
  return `
  <h2>Tecnologia</h2>
  ${andamento(S.research, "Pesquisando")}${andamento(S.building, "Construindo")}
  <p class="muted">Você pode manter uma pesquisa e uma construção em paralelo. Cada etapa libera a próxima na mesma linha.</p>
  <p class="muted small">Viagem: redução atual de <b>${red}</b> tick(s). Vale a maior construção de Deslocamento que você tem (−1, −2, −3 ou −4); não soma. Nível de Inteligência: <b>${G.espionageLevel()}</b>/5.</p>
  <div class="tech-tree">${G.TECH_CATS.map(cat).join("")}</div>`;
};

// ---------- Naves ----------
G.views.estaleiro = () => {
  const S = G.S, red = G.travelReduction();
  const units = G.raceUnits(), mine = G.allPlayerShips();
  return `
  <h2>Naves</h2>
  <div class="hangar-head"><p>${G.RACES[S.race].name} · ${units.length} modelos. Desbloqueie novas classes na aba Tecnologia.</p>
    <button class="btn small" data-act="tabela" data-race="${S.race}">Comparar atributos</button></div>
  ${G.formationTip()}
  <div class="ship-catalog">${units.map(u=>{
    const ok=G.unitUnlocked(u), id="q-"+u.slug, name=fesc(u.nome);
    const targets=u.alvos.map(a=>a==="Ro"?"Roids":G.CLS_LABEL[a]).join(", ");
    const available=G.maxAffordable(u.nome);
    const factory=G.CLS_FACTORY[u.classe];
    return `<article class="card vessel ${ok?"":"pending-build"}">
      <div class="vessel-art">${fFoto(u.nome,168,116)}</div>
      <div class="vessel-info"><small>${G.CLS_LABEL[u.classe]} · ${G.TIPO_LABEL[u.tipo]}</small>
        <h3>${name}</h3><p>Alvos · ${targets || "nenhum"}</p>
        <p class="muted">Base ${G.fmt(S.home[u.nome]||0)} · Frotas ${G.fmt((mine[u.nome]||0)-(S.home[u.nome]||0))}</p></div>
      <p class="vessel-cost">${fcost(G.shipCost(u.nome))} · ${u.ticks}t <span>TEC ${G.effectiveTec(u.classe,red)}</span></p>
      ${ok ? `<div class="order-line"><input type="number" min="1" value="1" id="${id}" aria-label="Quantidade de ${name}">
        <button class="btn small ghost" data-f="max" data-ship="${name}" data-in="${id}">Máx. ${available}</button>
        <button class="btn small primary" data-f="build" data-ship="${name}" data-in="${id}" ${available?"":"disabled"}>Construir</button></div>` :
        `<button class="btn small unlock" data-act="goto" data-tab="pesquisa" data-tech="${factory}">Requer ${fesc(G.TECH_BY_KEY[factory].name)} →</button>`}
    </article>`;
  }).join("")}</div>
  <div class="grid2">
    <div class="card"><h3>Em construção</h3>
      ${S.build.length ? `<ul class="queue">${S.build.map((b, i) => `<li class="active"><b>${b.n} ${fesc(b.name)}</b><span>pronto em ${b.left} tick(s)</span><button class="btn small ghost" data-act="cancel" data-i="${i}">cancelar</button></li>`).join("")}</ul>` : `<p class="muted">Nada na fila.</p>`}
    </div>
    <div class="card"><h3>Hangar (base do planeta)</h3>${fUnits(S.home, "Hangar vazio.")}
      <p class="muted small">Naves no hangar defendem o planeta. Para atacar, transfira para uma frota na aba Frotas.</p></div>
  </div>
  <details class="card"><summary>Atributos e regras de combate</summary>
    <p class="muted small">No combate todos atiram em ordem de Iniciativa (menor primeiro; empate, a defesa atira antes). Cada nave mira as classes de Alvos na ordem. Chance de acerto = 25 + VArm do atacante − Agi do alvo (%). Dano = acertos × PFog; cada Fus de dano derruba uma nave. PEM (Daharan) paralisa por 1 tick em vez de destruir; RP é a chance de resistir. Invisível (Rakshasa) não aparece no radar. Assimiladora (c-Mech) captura o que abate, gastando assimiladoras de valor equivalente. Com uma Rainha viva, as naves Insecta ganham 30% de fogo. Roiders capturam roids: cada roider ativo leva QArm roids por tick, limitado de 5% a 15% dos roids do alvo.</p>
  </details>`;
};

// ---------- Frotas ----------
G.fleetCard = (f) => {
  const S = G.S;
  const at = f.status === "base";
  const fuel = G.fuelCost(f.units);
  const mv = (name, n, to) => `<button class="btn small ghost" data-f="${to ? "tofleet" : "tohangar"}" data-id="${f.id}" data-ship="${fesc(name)}" data-in="mv-${f.id}-${G.UNIT[name].slug}" title="${to ? "Hangar para a frota" : "Frota para o hangar"}">${to ? "»" : "«"}</button>`;
  let body;
  if (at) {
    const names = G.umap.names(G.umap.add(S.home, f.units));
    body = names.length ? `<table class="ships transfer"><tr><th>Nave</th><th>Hangar</th><th></th><th>Qtd</th><th></th><th>${fesc(f.name)}</th></tr>
      ${names.map((n) => `<tr><td class="ship-cell">${fFoto(n, 48, 36)}<span><b>${fesc(n)}</b><small>${G.CLS_LABEL[G.UNIT[n].classe]}</small></span></td>
        <td>${G.fmt(S.home[n] || 0)}</td><td>${mv(n, 0, false)}</td>
        <td><input type="number" min="1" value="${Math.max(1, S.home[n] || f.units[n] || 1)}" id="mv-${f.id}-${G.UNIT[n].slug}"></td>
        <td>${mv(n, 0, true)}</td><td><b>${G.fmt(f.units[n] || 0)}</b></td></tr>`).join("")}</table>
      <div class="row"><button class="btn small" data-f="allfleet" data-id="${f.id}">Tudo do hangar para a frota</button><button class="btn small ghost" data-f="allhangar" data-id="${f.id}">Tudo para o hangar</button></div>`
      : `<p class="muted">Sem naves no hangar. Construa na aba Naves.</p>`;
    body += `<p class="muted small">Combustível para partir: <b>${G.fmt(fuel)}</b> de Plutonium · TEC da frota: ${G.umap.total(f.units) ? G.fleetTec(f.units) : "-"} tick(s) (a nave mais lenta).</p>
      <div class="row"><button class="btn primary small" data-f="pick" data-id="${f.id}" ${G.umap.total(f.units) ? "" : "disabled"}>Enviar em missão</button></div>`;
  } else {
    const m = f.mission || {};
    body = `<p>${G.FLEET_STATUS[f.status]}: <b>${fesc(m.name || "")}</b>${f.status !== "defesa" ? `, ${f.left} tick(s)` : ""}</p>
      ${f.status !== "defesa" ? fbar(1 - f.left / Math.max(1, f.total)) : ""}
      ${fUnits(f.units)}
      ${f.status === "ida" || f.status === "defesa" ? `<div class="row"><button class="btn small ghost" data-f="recall" data-id="${f.id}">${f.status === "ida" && f.sentTick === S.tick ? "Cancelar (devolve o combustível)" : "Mandar voltar"}</button></div>` : ""}`;
  }
  return `<div class="card fleet-card ${at ? "" : "out"}"><h3>${fesc(f.name)} <small class="muted">${G.FLEET_STATUS[f.status]}</small></h3>${body}</div>`;
};
G.views.frota = () => {
  const S = G.S;
  const next = S.fleetSlots < G.FLEET_SLOTS_MAX ? G.fleetSlotCost(S.fleetSlots) : null;
  return `
  <h2>Frotas</h2>
  ${G.formationTip()}
  ${G.radarHtml()}
  <p class="muted">Como no original: as naves ficam no hangar do planeta e você monta até ${G.FLEET_SLOTS_MAX} frotas. Só frotas saem em missão. Ao partir, cada nave gasta o combustível dela em Plutonium; cancelar no mesmo tick devolve tudo.</p>
  <div class="card"><h3>Hangar</h3>${fUnits(S.home, "Hangar vazio.")}</div>
  ${S.fleets.map(G.fleetCard).join("")}
  <div class="card"><h3>Criar frota (${S.fleetSlots}/${G.FLEET_SLOTS_MAX})</h3>
    ${next ? `<p>Custo da próxima frota: ${fcost(next)}</p><button class="btn primary small" data-f="slot" ${G.canPay(next) ? "" : "disabled"}>Criar frota</button>` : `<p class="muted">Você já tem o máximo de frotas.</p>`}
  </div>
  ${G.allyHtml()}`;
};

// ---------- escolha de alvo e envio ----------
G.targetList = () => {
  const S = G.S, out = [];
  const t = G.missionFromCampaign();
  if (t && !G.campaignBusy()) out.push(t);
  for (const c of S.contracts) out.push({ kind: "contract", id: c.id, name: c.name, faction: c.faction, diff: c.diff, reward: c.reward, text: c.text, sector: G.sectorOfDiff(c.diff), _contract: c });
  for (const ev of S.allyEvents) out.push({ kind: "ally", eventId: ev.id, name: `Defender ${S.ally.name}`, faction: ev.faction, diff: ev.diff, reward: ev.reward, text: `Chegue antes do ataque (em ${ev.left} tick(s)) e lute junto da guarnição.`, sector: 0 });
  return out;
};
G.pickTarget = (fid) => {
  const f = G.fleetById(fid);
  const list = G.targetList();
  G.ui.sendFleet = fid;
  G.modal(`<h2>Enviar ${fesc(f.name)}</h2>
    <p class="muted">Escolha o alvo. Viagem = TEC da frota + distância (mesmo setor 0, setor vizinho +2, longe +4).</p>
    <div class="contracts">${list.map((t, i) => `<div class="contract" style="--fc:${G.FACTIONS[t.faction].color}">
      <div class="ct-head"><b>${fesc(t.name)}</b><span class="diff">Nível ${t.diff}</span></div>
      <p class="muted small">${t.kind === "ally" ? "Defesa de aliado" : `${fesc(G.FACTIONS[t.faction].name)} · naves ${fesc(G.RACES[G.FACTIONS[t.faction].race].name)}`} · chega em ${G.targetTravel(t, f.units)} tick(s)</p>
      <p>${freward(t.reward)}</p>
      <button class="btn small primary" data-f="target" data-i="${i}">Escolher</button></div>`).join("") || `<p class="muted">Nenhum alvo agora.</p>`}</div>
    <div class="row right"><button class="btn ghost" data-act="close">Cancelar</button></div>`, "wide");
  G.ui.targetList = list;
};
G.intelBox = (n) => {
  const S = G.S, i = n.intel || {};
  const p = i.P, m = i.M;
  let h = "";
  if (p) h += `<p class="small">Agente Padrão (tick ${p.tick}): pontuação ${G.fmt(p.data.score)}, ${G.fmt(p.data.ships)} naves, ${G.RES.reduce((t, r) => t + p.data.roids[r], 0)} roids, contra-espionagem ${p.data.ce}.</p>`;
  if (m) h += `<p class="small">Agente Militar (tick ${m.tick}):</p>${fUnits(m.data.units)}`;
  if (!h) h = `<p class="muted small">Você não espionou este planeta. Na aba Inteligência, um Agente Militar revela quais e quantas naves ele tem. Estimativa: cerca de ${G.fmt(Math.round(G.fleetScore(n.ships) / 100) * 100)} pontos em naves ${fesc(G.RACES[n.race].name)}.</p>`;
  return h;
};
G.openSend = (target, fid) => {
  const S = G.S;
  if (fid == null) {
    const free = S.fleets.filter((f) => f.status === "base" && G.umap.total(f.units));
    if (!free.length) {
      G.modal(`<h2>${fesc(target.name)}</h2><p>Para atacar você precisa de uma frota com naves, parada no planeta.</p>
        <p class="muted">Na aba Frotas, crie uma frota e transfira naves do hangar para ela.</p>
        <div class="row right"><button class="btn ghost" data-act="close">Fechar</button><button class="btn primary" data-f="gofleets">Ir para Frotas</button></div>`);
      return;
    }
    fid = free[0].id;
  }
  const f = G.fleetById(fid);
  const n = target.kind === "ally" ? null : G.npcFor(target);
  const fuel = G.fuelCost(f.units), tt = G.targetTravel(target, f.units);
  let sim = "";
  if (n && n.intel && n.intel.M) {
    const b = G.combat(G.playerSide(f.units), G.npcSide(n, n.intel.M.data.units), { roids: n.roids, defScore: G.npcScore(n) });
    const res = b.official !== "atacante" && G.operationSuccess(S.race,b) ? ["Escolta concluída por paralisia", "good"] : { atacante: ["Vitória prevista", "good"], defesa: ["Derrota prevista", "bad"], ambos_destruidos: ["Destruição mútua", "warn"], indefinido: ["Sem vencedor em 3 ticks", "warn"] }[b.official];
    sim = `<p>Simulador (com o que o Agente Militar viu): <b class="${res[1]}">${res[0]}</b>. Você perderia ${G.fmt(G.killedOf(b, "A"))} nave(s) e abateria ${G.fmt(G.killedOf(b, "B"))}.${G.raidCapacity(f.units) ? ` Roids capturados: ${b.captured.metalium + b.captured.carbonum + b.captured.plutonium}.` : ""}</p>`;
  }
  const others = S.fleets.filter((x) => x.status === "base" && G.umap.total(x.units));
  G.ui.sendTarget = target;
  G.modal(`
    <h2>${fesc(target.name)} ${target.boss ? `<span class="boss">CHEFE</span>` : ""}</h2>
    <p>${fesc(target.text || "")}</p>
    ${target.kind==="camp" ? G.formationTip() + G.bossBrief(target.idx) : ""}
    ${n ? `<p class="muted">Planeta de ${fesc(G.FACTIONS[n.faction].name)} · raça ${fesc(G.RACES[n.race].name)} · ${G.npcRoids(n)} roids · nível ${n.diff}</p>${G.intelBox(n)}` : ""}
    <p>Recompensa: ${freward(target.reward)}</p>
    ${others.length > 1 ? `<label class="field">Frota <select id="send-fleet">${others.map((x) => `<option value="${x.id}" ${x.id === f.id ? "selected" : ""}>${fesc(x.name)} (${G.fmt(G.umap.total(x.units))} naves)</option>`).join("")}</select></label>` : ""}
    <div class="card"><h3>${fesc(f.name)}</h3>${fUnits(f.units)}
      <p>Viagem: <b>${tt}</b> tick(s) para ir e o mesmo para voltar${target.kind === "ally" ? "" : `; o combate dura até ${G.BATTLE_TICKS} ticks`}.</p>
      <p>Combustível: <b class="${S.res.plutonium < fuel ? "bad" : ""}">${G.fmt(fuel)}</b> de Plutonium${S.res.plutonium < fuel ? " (insuficiente)" : ""}.</p>
      ${G.raidCapacity(f.units) ? `<p class="muted small">Roiders na frota: capturam até ${G.raidCapacity(f.units)} roid(s) por tick de combate.</p>` : `<p class="muted small">Sem roiders: a frota luta, mas não captura roids.</p>`}
    </div>
    ${sim}
    ${S.raids.length ? `<p class="warn small">Ataque ao seu planeta em ${S.raids[0].left} tick(s). Frota fora não defende.</p>` : ""}
    <div class="row right"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn primary" data-f="send" data-id="${f.id}" ${S.res.plutonium < fuel ? "disabled" : ""}>Enviar</button></div>`, "wide");
};

// ---------- Combates (relatórios) ----------
G.views.relatorios = () => {
  const S = G.S;
  return `<h2>Combates</h2>
  <p class="muted">Relatórios de ataques, defesas, espionagens e sabotagens. O combate dura até 3 ticks, um por rodada.</p>
  ${S.reports.length ? `<div class="reports">${S.reports.map((r) => `<div class="report ${r.win ? "win" : "loss"} ${r.seen ? "" : "new"}" data-act="report" data-id="${r.id}">
    <span>T${r.tick}</span><b>${fesc(r.title)}</b><small>${r.battle ? `Perdas: ${r.summary.lost} · Abates: ${r.summary.killed}` : r.legacy ? "relatório do save antigo" : r.summary.kind === "espionagem" ? "Inteligência" : "Sabotagem"}</small></div>`).join("")}</div>` : `<p class="muted">Nenhum combate ainda.</p>`}`;
};
G.roundTable = (b) => {
  const side = (k, label) => {
    const names = G.umap.names(G.umap.add(b.start[k], b.totals[k].assim));
    return `<div><h4 style="color:${b[k].color}">${fesc(b[k].label)}</h4>
      <table class="ships rep"><tr><th>Nave</th><th>Início</th><th>Perdidas</th><th>Paralisadas</th><th>Fim</th></tr>
      ${names.map((n) => `<tr><td>${fesc(n)}</td><td>${G.fmt(b.start[k][n] || 0)}</td><td>${G.fmt(b.totals[k].lost[n] || 0)}</td><td>${G.fmt(b.totals[k].pem[n] || 0)}</td><td>${G.fmt((k === "A" ? b.finalA : b.finalB)[n] || 0)}</td></tr>`).join("")}</table></div>`;
  };
  return `<div class="grid2 rep">${side("A")}${side("B")}</div>`;
};
G.openReport = (id) => {
  const r = G.S.reports.find((x) => x.id === id);
  if (!r) return;
  const firstView = !r.seen;
  if (firstView && r.battle) G._st("reportsRead");
  r.seen = true;
  G.S.flags.readReport = true;
  G.checkMissions(); G.save();
  const s = r.summary || {}, b = r.battle;
  if (!b) { // espionagem, sabotagem ou relatório antigo
    let body = (s.lines || []).map((l) => `<p>${fesc(l)}</p>`).join("");
    if (s.chance != null) body += `<p class="muted small">Chance de sucesso: ${Math.round(s.chance * 100)}%.</p>`;
    const d = s.data || {};
    if (d.score != null) body += `<p>Raça ${fesc(G.RACES[d.race].name)} · pontuação ${G.fmt(d.score)} · ${G.fmt(d.ships)} naves · moral ${d.morale} · contra-espionagem ${d.ce}</p><p>Roids: ${G.RES.map((k) => `${d.roids[k]} ${G.RES_SHORT[k]}`).join(" · ")} · Recursos: ${G.RES.map((k) => `${G.fmt(d.res[k])} ${G.RES_SHORT[k]}`).join(" · ")}</p>`;
    if (d.units) body += fUnits(d.units);
    if (d.news) body += d.news.length ? `<ul class="log">${d.news.map((x) => `<li><span>T${x.tick}</span>${fesc(x.text)}</li>`).join("")}</ul>` : `<p class="muted">Sem notícias.</p>`;
    if (d.fleets) body += d.fleets.map((x) => `<h4>${fesc(x.name)}</h4>${fUnits(x.units)}`).join("");
    if (r.legacy) body += `<p class="muted">Relatório de antes da conversão para as regras do original.</p>`;
    G.modal(`<h2 class="${r.win ? "good" : "bad"}">${fesc(r.title)}</h2>${body}<div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`, "wide");
    return;
  }
  const loot = s.loot || {};
  const lootLine = G.RES.some((k) => loot[k]) || loot.roids
    ? G.RES.filter((k) => loot[k]).map((k) => `<span class="cost ${loot[k] < 0 ? "short" : ""}"><i class="res-dot ${k}"></i>${loot[k] > 0 ? "+" : ""}${G.fmt(loot[k])}</span>`).join(" ") + (loot.roids ? ` <span class="cost roid">${loot.roids > 0 ? "+" : ""}${loot.roids} roid(s)</span>` : "")
    : "nenhuma";
  const ctaLine = r.win && !s.defense && (s.cta || (G.S.camp===1 && s.kind==="ataque")) && firstView ? `<div class="cta-line"><span class="cta-ic">${G.ICON_RUR || ""}</span>
    <span class="cta-txt">No RUR, você pode coordenar frotas com outros jogadores em uma partida rápida.</span>
    <a class="btn small primary" data-act="misslink" data-link="rur" href="${fesc(G.utm(G.LINKS.rur, "pos-vitoria"))}" target="_blank" rel="noopener">Jogar o RUR</a></div>` : "";
  const m = G.modal(`
    <h2 id="rep-title" class="pending">Combate em andamento</h2>
    <canvas id="bcv" width="900" height="420"></canvas>
    <div class="row viewer-ctl"><button class="btn small on" data-v="1">1x</button><button class="btn small" data-v="2">2x</button><button class="btn small" data-v="4">4x</button><button class="btn small ghost" data-v="skip">Pular</button><button class="btn small ghost" data-v="replay" disabled>Rever</button></div>
    <div id="rep-result" class="rep-result hidden">
      ${G.roundTable(b)}
      <p class="muted small">Resultado oficial: ${{ atacante: "vitória do atacante (defesa destruída)", defesa: "vitória da defesa (atacante destruído)", ambos_destruidos: "os dois lados destruídos", indefinido: "sem vencedor após 3 ticks" }[b.official]}. Cap de roids por tick: ${b.rounds.map((x) => x.ratePct + "%").join(", ")}.</p>
      ${s.defense ? "" : `<p>Recompensa: ${lootLine}${r.win ? ` <small class="muted">(entregue quando a frota voltar)</small>` : ""}</p>`}
      ${(s.lines || []).map((l) => `<p>${fesc(l)}</p>`).join("")}
      ${!r.win && !s.defense ? G.formationTip() : ""}
      ${ctaLine}
    </div>
    <div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`, "wide");
  const boxOnReplay = () => {
    $("#rep-result", m).classList.add("hidden");
    const title = $("#rep-title", m);
    title.textContent = "Combate em andamento";
    title.className = "pending";
    m.querySelector(".modal").scrollTop = 0;
  };
  const reveal = () => {
    const t = $("#rep-title", m), box = $("#rep-result", m);
    if (!t || !box) return;
    t.textContent = r.title; t.className = r.win ? "good" : "bad";
    if (s.promotion) t.textContent += " · Promoção a "+G.rankName(s.promotion)+" (nível "+s.promotion+")";
    if (!m.querySelector(".victory-record")) {
      t.insertAdjacentHTML("afterend", G.victoryCard(r, firstView));
    }
    if (m.querySelector(".victory-record")) m.querySelector(".modal").scrollTop=0;
    box.classList.remove("hidden");
    const rb = m.querySelector('[data-v="replay"]'); if (rb) rb.disabled = false;
  };
  try {
    const v = new G.Viewer($("#bcv", m), b, reveal, { player: s.defense ? "B" : "A" });
    G.ui.viewer = v;
    m.querySelectorAll("[data-v]").forEach((btn) => btn.onclick = () => {
      const k = btn.dataset.v;
      if (k === "skip") v.skip(); else if (k === "replay") {
        m.querySelector(".victory-record")?.remove();
        boxOnReplay();
        v.restart();
      }
      else { v.speed = +k; m.querySelectorAll("[data-v]").forEach((x) => x.classList.toggle("on", x === btn)); }
    });
  } catch (e) { console.error(e); reveal(); }
};

// ---------- Inteligência ----------
G.views.inteligencia = () => {
  const S = G.S, lvl = G.espionageLevel();
  const targets = G.intelTargets();
  const sel = G.ui.intelTarget && targets.find((x) => x.n.key === G.ui.intelTarget) ? G.ui.intelTarget : (targets[0] && targets[0].n.key);
  const tg = targets.find((x) => x.n.key === sel);
  return `
  <h2>Inteligência</h2>
  <p class="muted">Nível de Inteligência: <b>${lvl}</b>/5 (construções da linha Inteligência em sequência). Cada espionagem gasta 1 agente do tipo, dando certo ou não. A chance depende dos seus Agentes de Espionagem (AE) contra a contra-espionagem do alvo: AE³ ÷ (AE³ + AC³), e na sabotagem a defesa pesa o dobro. Sem AE a chance é zero.</p>
  <div class="card"><h3>Agentes</h3>
    <table class="ships"><tr><th>Agente</th><th>Você tem</th><th>Custo (un.)</th><th>Ticks</th><th>Requer nível</th><th></th></tr>
    ${G.AGENTS.map((a) => { const ok = lvl >= a.level; const id = "ag-" + a.key; return `<tr class="${ok ? "" : "locked"}"><td><b>${fesc(a.name)}</b><small>${fesc(a.desc)}</small></td><td>${G.fmt(S.agents[a.key] || 0)}</td>
      <td>${fcost({ metalium: a.m, carbonum: a.c, plutonium: a.p })}</td><td>${a.ticks}</td><td>${a.level}</td>
      <td>${ok ? `<div class="buy"><input type="number" min="1" value="1" id="${id}"><button class="btn small primary" data-f="train" data-key="${a.key}" data-in="${id}">Treinar</button></div>` : `<small>construa ${fesc(G.TECH_BY_KEY[G.INTEL_TIERS[a.level - 1]].name)}</small>`}</td></tr>`; }).join("")}
    </table>
    ${S.agentQueue.length ? `<p class="muted small">Treinando: ${S.agentQueue.map((q) => `${q.n} ${G.AGENT_BY_KEY[q.key].short} (${q.left} tick(s))`).join(" · ")}</p>` : ""}
  </div>
  <div class="card"><h3>Alvo</h3>
    ${targets.length ? `<label class="field">Planeta <select data-f-change="intel-target">${targets.map((x) => `<option value="${x.n.key}" ${x.n.key === sel ? "selected" : ""}>${fesc(x.n.name)} · ${fesc(G.FACTIONS[x.n.faction].name)} · nível ${x.n.diff}</option>`).join("")}</select></label>` : `<p class="muted">Nenhum alvo conhecido.</p>`}
    ${tg ? `<p class="muted small">Contra-espionagem estimada do alvo: chance de espionar agora ${Math.round(G.spyChance(S.agents.AE || 0, G.npcCE(tg.n), G.npcRoids(tg.n), tg.n.race, false) * 100)}%.</p>
      <div class="row">${G.SPY_KEYS.map((k) => { const a = G.AGENT_BY_KEY[k]; return `<button class="btn small" data-f="spy" data-key="${k}" data-npc="${tg.n.key}" ${(S.agents[k] || 0) > 0 && lvl >= a.level ? "" : "disabled"}>Espionar com ${a.short} (${S.agents[k] || 0})</button>`; }).join("")}</div>
      ${G.intelBox(tg.n)}` : ""}
  </div>
  <div class="card"><h3>Sabotagem</h3>
    <p class="muted small">Custa só Plutonium, pago no lançamento (mesmo se falhar). Cada uma exige a construção da linha Sabotagem e conclui depois de alguns ticks (tempos do original ÷ 4). Não dá para ter duas do mesmo tipo em andamento.</p>
    <table class="ships"><tr><th>Sabotagem</th><th>Custo</th><th>Ticks</th><th>Chance agora</th><th></th></tr>
    ${G.SABOTAGES.map((d) => { const ok = G.sabAvailable(d.key); const busy = S.sabs.some((x) => x.key === d.key); const ch = tg ? G.sabChance(d.key, S.agents.AE || 0, S.race, G.npcCE(tg.n), G.npcRoids(tg.n), tg.n.race) : 0;
      return `<tr class="${ok ? "" : "locked"}"><td><b>${fesc(d.name)}</b><small>${fesc(d.desc)}</small></td><td>${fcost({ plutonium: d.plut })}</td><td>${d.ticks}</td><td>${ok && tg ? Math.round(ch * 100) + "%" : "-"}</td>
      <td>${!ok ? `<small>requer ${fesc(G.TECH_BY_KEY[d.building].name)}</small>` : busy ? `<small>em andamento</small>` : `<button class="btn small primary" data-f="sab" data-key="${d.key}" data-npc="${tg ? tg.n.key : ""}" ${tg && S.res.plutonium >= d.plut ? "" : "disabled"}>Lançar</button>`}</td></tr>`; }).join("")}
    </table>
    ${S.sabs.length ? `<p class="muted small">Em andamento: ${S.sabs.map((x) => `${G.SAB_BY_KEY[x.key].name} em ${fesc((G.npcByKey(x.npc) || {}).name)} (${x.left} tick(s))`).join(" · ")}</p>` : ""}
  </div>`;
};

// ---------- Missões: campanha e alvos ----------
G.campaignListHtml = () => {
  const S = G.S; let gi = 0;
  return G.CAMPAIGN.map((sec) => {
    const startIdx = gi; gi += sec.missions.length;
    const unlocked = S.camp >= startIdx, done = S.camp >= gi, fac = G.FACTIONS[sec.faction];
    return `<div class="card sector ${unlocked ? "" : "locked"}" style="--fc:${fac.color}">
      <h3>${sec.name} <small>${fac.name} · naves ${G.RACES[fac.race].name}${done ? " · conquistado" : ""}</small></h3>
      ${unlocked ? `<p class="muted">${sec.intro}</p><ol class="mlist">${sec.missions.map((mm, i) => {
        const idx = startIdx + i, st = idx < S.camp ? "done" : idx === S.camp ? "next" : "lock";
        return `<li class="${st}"><b>${mm.name}</b>${mm.boss ? ` <span class="boss">CHEFE</span>` : ""} <span class="diff">Nível ${mm.diff}</span>
          ${st === "next" ? (G.campaignBusy() ? `<em>frota em missão</em>` : `<button class="btn primary small" data-act="mission-camp">Preparar ataque</button>`) : st === "done" ? "<span class='tech-ok'>vencida</span>" : ""}</li>`;
      }).join("")}</ol>` : `<p class="muted">Conquiste o setor anterior para liberar.</p>`}</div>`;
  }).join("");
};
G.alvosHtml = () => {
  const S = G.S;
  return `<div class="card"><h3>Alvos disponíveis <small class="muted">(renovam a cada 8 ticks)</small></h3>
    <div class="contracts">${S.contracts.map((c) => `<div class="contract" style="--fc:${G.FACTIONS[c.faction].color}">
      <div class="ct-head"><b>${fesc(c.name)}</b><span class="diff">Nível ${c.diff}</span></div>
      <p>${fesc(c.text)}</p><p class="muted small">Naves ${fesc(G.RACES[G.FACTIONS[c.faction].race].name)}</p>
      <p>${freward(c.reward)}</p>
      <button class="btn primary small" data-act="mission-contract" data-id="${c.id}">Atacar</button></div>`).join("") || `<p class="muted">Nenhum alvo agora. Aguarde alguns ticks.</p>`}</div>
    ${S.allyEvents.length ? `<p class="warn">A ${fesc(S.ally.name)} pede defesa. <button class="btn small primary" data-f="ally-send" data-id="${S.allyEvents[0].id}">Mandar frota</button></p>` : ""}
  </div>`;
};

// ---------- textos: como jogar e tutorial ----------
G.openHowTo = () => {
  G.modal(`
    <h2>Como jogar</h2>
    <div class="howto">
      <p><b>Resgate em Órion</b> · Selecione uma escolta que atinja caças. Você pode repetir o treino sem custo. A vitória rende um asteroide de Metalium ao criar a carreira.</p>
      <p><b>Avançar</b> · Até a volta da primeira patrulha, avance até o próximo evento da fila. Cada tick adiantado também consome proteção inicial. O atalho termina no tick 72, mesmo que a patrulha ainda não tenha voltado.</p>
      <p><b>Mapa de conquista</b> · Selecione um planeta para conferir sua missão. Vença o chefe para dominar o setor. Depois da primeira vitória, treine com a Estação Aurora para o RUR sem gastar recursos.</p>
      <p><b>Campanha</b> · Siga o objetivo destacado no Planeta e colete as recompensas. Os convites para a comunidade e o multijogador são opcionais.</p>
      <p><b>Escolta Daharan</b> · Na campanha e nos contratos, você também avança se paralisar toda a defesa que sobrou em uma rodada, com uma roider ativa e pelo menos uma nave sobrevivente ao fim da batalha.</p>
      <p><b>O tempo corre sozinho:</b> 1 tick a cada 30 segundos, mesmo com o jogo fechado (até 8 horas de ausência). No multiplayer o RUR tem tick de 5 segundos e o round clássico, de 1 hora.</p>
      <p><b>Saindo do jogo:</b> clique em <b>Sair</b> no topo e escolha. <b>Sair e deixar rodando</b>: seu planeta continua produzindo por até 8 horas fora (os ticks entram quando você clica em Continuar; o que passar de 8h não conta). <b>Sair pausado</b>: nada acontece até você voltar, nem produção nem ataque. Dá para pausar e retomar a qualquer hora pelo botão <b>Pausar</b>, ao lado do relógio.</p>
      <ol>
        <li><b>Recursos:</b> cada roid produz 250 por tick. Na aba Recursos, minere asteroides (cada um é pago no próprio recurso dele). Plutonium é combustível das frotas, paga agentes e sabotagens.</li>
        <li><b>Tecnologia:</b> 5 linhas sequenciais (Mineração, Deslocamento, Inteligência, Sabotagem, Naves). Uma pesquisa e uma construção ao mesmo tempo.</li>
        <li><b>Naves:</b> as 12 naves oficiais da sua raça. Construa as Indústrias de Naves para liberar os Caças; o roider básico já vem liberado.</li>
        <li><b>Frotas:</b> crie até 5 frotas e transfira naves do hangar. Só frotas atacam. Ao partir, a frota gasta combustível.</li>
        <li><b>Combate:</b> até 3 ticks, regras do original: iniciativa, alvos por classe, PEM, invisíveis, assimilação. Roiders capturam roids (de 5% a 15% por tick).</li>
        <li><b>Defesa:</b> após a proteção de novato (72 ticks), planetas inimigos atacam sozinhos. O radar avisa 4 ticks antes (2 minutos). Naves no hangar e frotas paradas no planeta defendem; o aliado manda guarnição. Ninguém rouba seus recursos: o atacante só captura roids, com os roiders dele.</li>
        <li><b>Inteligência:</b> espione antes de atacar e sabote os planetas da Campanha.</li>
      </ol>
      <div class="card howto-cta"><b>Pronto para jogar com outros comandantes?</b>
        <p class="muted">Experimente uma partida rápida no RUR ou planeje a temporada no round normal. Cada modo tem seu próprio progresso.</p>
        <div class="row"><a class="btn primary" href="${G.LINKS.rur}" target="_blank" rel="noopener">Jogar o RUR</a><a class="btn" href="${G.LINKS.round}" target="_blank" rel="noopener">Round normal</a></div>
      </div>
    </div>
    <div class="row right"><button class="btn primary" data-act="close">Entendi</button></div>`, "wide");
};
G.TUTORIAL = [
  { icon: "", title: "1. Recursos", text: "O tempo corre sozinho: <b>1 tick a cada 30 segundos</b>, mesmo com o jogo fechado (até 8h fora; use <b>Sair pausado</b> ou o botão <b>Pausar</b> para congelar). Seus 6 roids produzem 250 por tick cada. Na aba <b>Recursos</b>, minere mais asteroides." },
  { icon: "", title: "2. Indústrias e naves", text: "Na aba <b>Tecnologia</b>, construa as <b>Indústrias de Naves</b> (linha Naves). Depois fabrique Caças na aba <b>Naves</b>. O roider da sua raça já vem liberado: ele captura roids." },
  { icon: "", title: "3. Frotas e ataque", text: "Na aba <b>Frotas</b>, crie a Frota 1, transfira as naves do hangar e envie para o alvo da Campanha. A viagem gasta Plutonium de combustível. Depois veja o resultado em <b>Combates</b>." },
];

// ---------- ações ----------
document.addEventListener("change", (e) => {
  const el = e.target.closest && e.target.closest("[data-f-change]");
  if (!el || !G.S) return;
  if (el.dataset.fChange === "intel-target") { G.ui.intelTarget = el.value; G.render(); }
  if (el.id === "send-fleet") { G.openSend(G.ui.sendTarget, +el.value); }
});
document.addEventListener("change", (e) => { if (e.target && e.target.id === "send-fleet" && G.S) G.openSend(G.ui.sendTarget, +e.target.value); });
document.addEventListener("click", (e) => {
  const el = e.target.closest && e.target.closest("[data-f]");
  if (!el || !G.S) return;
  const a = el.dataset.f, S = G.S;
  const num = () => { const i = document.getElementById(el.dataset.in); return Math.floor(+(i && i.value) || 0); };
  switch (a) {
    case "max": { const i = document.getElementById(el.dataset.in); if (i) i.value = Math.max(1, G.maxAffordable(el.dataset.ship)); break; }
    case "build": { const n = num(); if (G.queueShips(el.dataset.ship, n)) { G.toast(`${n} ${el.dataset.ship} na fila`, "good"); G.checkMissions(); G.render(); } else G.toast("Recursos insuficientes.", "bad"); break; }
    case "slot": if (G.buyFleetSlot()) { G.toast("Frota criada", "good"); G.checkMissions(); } else G.toast("Recursos insuficientes.", "bad"); G.render(); break;
    case "tofleet": case "tohangar": { const n = num(); if (G.transferShips(+el.dataset.id, el.dataset.ship, n, a === "tofleet")) { G.checkMissions(); G.render(); } break; }
    case "allfleet": { const f = G.fleetById(+el.dataset.id); for (const k of Object.keys(S.home)) G.transferShips(f.id, k, S.home[k], true); G.checkMissions(); G.render(); break; }
    case "allhangar": { const f = G.fleetById(+el.dataset.id); for (const k of Object.keys(f.units)) G.transferShips(f.id, k, f.units[k], false); G.render(); break; }
    case "pick": G.pickTarget(+el.dataset.id); break;
    case "target": { const t = G.ui.targetList[+el.dataset.i]; G.closeModal(true); G.openSend(t, G.ui.sendFleet); break; }
    case "send": {
      const t = G.ui.sendTarget;
      if (G.sendFleet(+el.dataset.id, t)) { G.toast("Frota a caminho", "good"); G.checkMissions(); G.closeModal(); }
      else G.toast("Não foi possível enviar (combustível ou frota vazia).", "bad");
      break;
    }
    case "recall": if (G.recallFleet(+el.dataset.id)) G.render(); break;
    case "gofleets": G.closeModal(true); G.goTab("frota"); break;
    case "ally-send": {
      const ev = S.allyEvents.find((x) => x.id === +el.dataset.id); if (!ev) break;
      G.openSend({ kind: "ally", eventId: ev.id, name: `Defender ${S.ally.name}`, faction: ev.faction, diff: ev.diff, reward: ev.reward, text: `Chegue antes do ataque (em ${ev.left} tick(s)) e lute junto da guarnição.`, sector: 0 });
      break;
    }
    case "train": { const n = num(); if (G.trainAgents(el.dataset.key, n)) { G.toast("Treinamento iniciado", "good"); G.render(); } else G.toast("Recursos insuficientes.", "bad"); break; }
    case "spy": { const r = G.spy(el.dataset.npc, el.dataset.key); if (r) { G.render(); G.openReport(r.id); } break; }
    case "sab": if (G.launchSab(el.dataset.key, el.dataset.npc)) { G.toast("Sabotagem lançada", "good"); G.render(); } else G.toast("Não foi possível lançar.", "bad"); break;
  }
});
// "Preparar ataque" e "Atacar" (data-act do ui.js) passam a abrir o envio por frota.
document.addEventListener("click", (e) => {
  const el = e.target.closest && e.target.closest('[data-act="mission-contract"]');
  if (!el || !G.S) return;
  e.stopImmediatePropagation();
  const c = G.S.contracts.find((x) => x.id === +el.dataset.id);
  if (c) G.openSend({ kind: "contract", id: c.id, name: c.name, faction: c.faction, diff: c.diff, reward: c.reward, text: c.text, sector: G.sectorOfDiff(c.diff), _contract: c });
}, true);

// ---------- Compatibilidade com a ui.js nova (barra de radar e status de defesa) ----------
// Se a ui.js do outro trabalho trouxer G.raidBarHtml / G.defStatus, estas versões
// (que entendem hangar + frotas no planeta) as substituem. Sem elas, nada muda.
G.defenderUnits = () => {
  const S = G.S; let u = { ...(S.home || {}) };
  for (const f of S.fleets || []) if (f.status === "base") u = G.umap.add(u, f.units);
  return u;
};
G.raidBarHtml = () => {
  const S = G.S, r = S.raid; if (!r) return "";
  if (G.ui.tab === "frota") return ""; // a aba Frotas já mostra o card de radar detalhado (evita radar duplicado)
  return `<div class="raid-bar"><b>Radar: ataque ao planeta em ${r.left} tick(s).</b>
    <span>Quem defende são as naves no hangar e as frotas no planeta (${G.fmt(G.umap.total(G.defenderUnits()))} naves).</span>
    ${G.ui.tab !== "frota" ? `<button class="btn primary small" data-act="goto" data-tab="frota">Ir para Frotas</button>` : ""}</div>`;
};
G.defStatus = () => {
  const S = G.S;
  if (S.raid) return `<span class="def-st warn">Ataque chegando em ${S.raid.left} tick(s). Deixe naves no hangar ou frotas no planeta.</span>`;
  if (G.novatoShield && G.novatoShield()) return `<span class="def-st">Proteção de novato: ninguém ataca seu planeta até o tick ${G.NEWBIE_PROTECTION_TICKS}.</span>`;
  return `<span class="def-st">Aguardando o próximo ataque. Ele chega sozinho, e o radar avisa antes.</span>`;
};

// ---------- Sem emoji (regra de estilo do site) ----------
// As telas antigas de ui.js/engine.js (missões, comandante, avisos, diário) ainda trazem emoji
// no texto. Em vez de editar esses arquivos (outro trabalho mexe neles), o texto é limpo aqui.
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]\uFE0F?\s?|\uFE0F/gu;
// ---------- Tabela de unidades (botão "Tabela" no topo) ----------
// Mesma tabela da aba Naves / do kit de ferramentas, em modo referência (sem compra).
G.unitsRefTableHtml = (race) => {
  const S = G.S, red = G.travelReduction();
  const own = race === S.race;            // só a raça do jogador mostra "Tenho" e TEC real
  const units = G.unitsOfRace(race);
  const mine = own ? G.allPlayerShips() : {};
  return `<div class="card ships-wrap"><table class="ships official">
    <tr><th>Nave</th>${own ? `<th title="Quantas você tem: hangar + frotas">Tenho</th>` : ""}<th title="Classes que ela atinge, em ordem">Alvos</th><th title="Iniciativa: menor atira primeiro">Ini</th><th title="Agilidade">Agi</th><th title="Velocidade das armas">VArm</th><th title="Quantidade de armas">QArm</th><th title="Poder de fogo">PFog</th><th title="Fuselagem">Fus</th><th title="Resistência ao PEM (%)">RP</th><th>Custo</th><th title="Ticks de construção">Ticks</th><th title="Combustível (Plutonium) por viagem">Comb</th><th title="Tempo estimado de chegada com a sua tecnologia">TEC</th></tr>
    ${units.map((u) => {
      const hq = S.home[u.nome] || 0, tot = mine[u.nome] || 0;
      return `<tr>
        <td class="ship-cell">${fFoto(u.nome)}<span><b>${fesc(u.nome)}</b><small>${G.CLS_LABEL[u.classe]} · ${G.TIPO_LABEL[u.tipo]}</small></span></td>
        ${own ? `<td class="have"><b>${G.fmt(tot)}</b></td>` : ""}
        <td>${u.alvos.length ? u.alvos.map((a) => (a === "Ro" ? "Roids" : G.CLS_LABEL[a])).join(", ") : "nenhum"}</td>
        <td>${u.ini}</td><td>${u.agi}</td><td>${u.varm}</td><td>${u.qarm}</td><td>${u.pfog}</td><td>${u.fusel}</td><td>${u.rp}</td>
        <td>${fcost(G.shipCost(u.nome))}</td><td>${u.ticks}</td><td>${u.comb}</td><td>${own ? G.effectiveTec(u.classe, red) : (G.BASE_TEC[u.classe] || "—")}</td></tr>`;
    }).join("")}
  </table></div>
  <p class="muted small">No combate todos atiram em ordem de Iniciativa (menor primeiro; empate, a defesa atira antes). Cada nave mira as classes de Alvos na ordem. Chance de acerto = 25 + VArm do atacante − Agi do alvo (%). Dano = acertos × PFog; cada Fus de dano derruba uma nave. PEM (Daharan) paralisa por 1 tick em vez de destruir; RP é a chance de resistir. Invisível (Rakshasa) não aparece no radar. Assimiladora (c-Mech) captura o que abate. Com uma Rainha viva, as naves Insecta ganham 30% de fogo. Roiders capturam roids: cada roider ativo leva QArm roids por tick, de 5% a 15% dos roids do alvo.</p>`;
};
G.openUnitsTable = (race) => {
  if (!G.S) return;
  race = race || G.S.race;
  const tabs = Object.keys(G.RACES).map((k) =>
    `<button class="btn small ${k === race ? "primary" : "ghost"}" data-act="tabela" data-race="${k}">${fesc(G.RACES[k].name)}${k === G.S.race ? " (sua)" : ""}</button>`
  ).join("");
  G.modal(`<h2>Tabela de naves — ${fesc(G.RACES[race].name)}</h2>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px">${tabs}</div>
    ${G.unitsRefTableHtml(race)}
    <div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`, "wide");
};

G.noEmoji = (s) => (typeof s === "string" ? s.replace(EMOJI_RE, "") : s);
// limpa os nós de texto já na tela (sem recriar o HTML, para não quebrar canvas e animações)
G.noEmojiDom = (root) => {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { EMOJI_RE.lastIndex = 0; if (EMOJI_RE.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(EMOJI_RE, ""); }
};
(() => {
  const t = G.toast; G.toast = (text, type) => t(G.noEmoji(text), type);
  const l = G.log; G.log = (text, type) => l(G.noEmoji(text), type);
  const m = G.modal; G.modal = (html, cls) => m(G.noEmoji(html), cls);
  for (const k of Object.keys(G.views)) { const v = G.views[k]; G.views[k] = (...a) => G.noEmoji(v(...a)); }
  for (const fn of ["render", "showTitle", "showNewGame", "showGame"]) {
    const f = G[fn]; if (typeof f !== "function") continue;
    G[fn] = (...a) => { const r = f(...a); G.noEmojiDom(document.getElementById("app")); return r; };
  }
})();
