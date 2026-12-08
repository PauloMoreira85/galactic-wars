// ===== Interface =====
window.G = window.G || {};
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

G.ui = { tab: "comando", viewer: null };

// ---------- helpers de render ----------
const costHtml = (cost) => G.RES.filter((r) => cost[r] > 0)
  .map((r) => `<span class="cost ${G.S.res[r] < cost[r] ? "short" : ""}" title="${G.RES_NAME[r]}"><i class="res-dot ${r}"></i>${G.fmt(cost[r])}</span>`).join(" ");
const rewardHtml = (rw) => {
  if (!rw) return "";
  const parts = G.RES.filter((r) => rw[r] > 0).map((r) => `<span class="cost" title="${G.RES_NAME[r]}"><i class="res-dot ${r}"></i>${G.fmt(rw[r])}</span>`);
  if (rw.roids) parts.push(`<span class="cost roid">+${rw.roids} roid${rw.roids > 1 ? "s" : ""}</span>`);
  if (rw.ships) (G.CLASSES || Object.keys(rw.ships)).forEach((c) => {
    if (rw.ships[c] > 0) parts.push(`<span class="cost ship">+${rw.ships[c]} ${esc((G.CLASS_NAME && G.CLASS_NAME[c]) || c)}</span>`);
  });
  if (rw.xp) parts.push(`<span class="cost xp">+${rw.xp} XP</span>`);
  if (rw.badge) parts.push(`<span class="cost badge">🏅 ${esc(rw.badge)}</span>`);
  return parts.join(" ");
};
const bar = (p, cls = "") => `<div class="bar ${cls}"><div style="width:${Math.max(0, Math.min(100, p * 100))}%"></div></div>`;
const odds = (mine, foe) => {
  const r = mine / Math.max(1, foe);
  if (r < 0.7) return ["Suicida", "bad"];
  if (r < 1.0) return ["Muito arriscado", "bad"];
  if (r < 1.4) return ["Equilibrado", "warn"];
  if (r < 2.2) return ["Favorável", "good"];
  return ["Esmagador", "good"];
};

G.toast = (text, type = "info") => {
  const box = $("#toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => el.classList.add("out"), 2600);
  setTimeout(() => el.remove(), 3200);
};

// ---------- rodapé (comum à tela inicial e ao jogo) ----------
// Chamariz: puxa o jogador do single-player pro multiplayer (RUR → round clássico),
// + Como jogar, comunidade e fórum. Estilo do rodapé do Brasileirinho.
G.footerHtml = () => `
  <footer class="site-footer">
    <div class="foot-cols">
      <div class="foot-brand">
        <div class="logo tiny foot-logo-oficial"><img class="foot-brasao" src="assets/img/brasao.webp" width="256" height="256" alt="" loading="lazy"><span>GALACTIC WAR</span></div>
        <p class="muted">Campanha single-player 2D do universo Galactic War. Grátis, roda no navegador, salva sozinho. Quando quiser enfrentar gente de verdade, o round rápido te espera.</p>
      </div>
      <div class="foot-col">
        <h4>O jogo</h4>
        <a data-act="howto">Como jogar</a>
        <a href="${G.LINKS.rur}" target="_blank" rel="noopener">Jogar o RUR — round rápido</a>
        <a href="${G.LINKS.round}" target="_blank" rel="noopener">Round clássico (multiplayer)</a>
      </div>
      <div class="foot-col">
        <h4>Comunidade</h4>
        <a href="${G.LINKS.whatsapp}" target="_blank" rel="noopener">Grupo do WhatsApp</a>
        <a href="${G.LINKS.forum}" target="_blank" rel="noopener">Fórum</a>
        <a href="${G.LINKS.site}" target="_blank" rel="noopener">galacticwar.com.br</a>
      </div>
    </div>
    <div class="foot-base"><span class="muted">Galactic War — fase Beta · campanha single-player</span></div>
  </footer>`;

// Modal "Como jogar" — regras rápidas do modo + o afunilamento.
G.openHowTo = () => {
  G.modal(`
    <h2>Como jogar</h2>
    <div class="howto">
      <p><b>O tempo anda sozinho:</b> 1 tick a cada 30 segundos, com o jogo aberto ou fechado. O jogo salva sozinho neste navegador.</p>
      <p><b>Saindo do jogo:</b> clique em <b>Sair</b> no topo e escolha. <b>Sair e deixar rodando</b>: sua base continua produzindo por até 8 horas fora (os ticks entram quando você clica em Continuar; o que passar de 8h não conta). <b>Sair pausado</b>: nada acontece até você voltar, nem produção nem ataque. Dá pra pausar e retomar a qualquer hora pelo botão <b>Pausar</b>, ao lado do relógio.</p>
      <ol>
        <li><b>Roids & recursos:</b> na aba <b>Roids</b>, produza roids pra ganhar Metalium, Carbonum e Plutonium a cada tick. Cada roid novo custa mais que o anterior.</li>
        <li><b>Pesquisa & Construção:</b> siga a árvore de tecnologia (Mineração, Deslocamento, Inteligência, Sabotagem, Naves). Construa as fábricas para liberar cada classe de nave e os reatores de mineração para produzir mais recursos. Cada item exige o anterior da sua linha.</li>
        <li><b>Estaleiro:</b> construa naves. Elas ficam <b>em casa</b> defendendo seu planeta.</li>
        <li><b>Missões:</b> envie frotas pra campanha (4 setores, com chefes) ou pros contratos (repetíveis). A frota viaja, luta e volta com o espólio.</li>
        <li><b>Defesa:</b> ataques ao seu planeta chegam sozinhos, sem aviso de hora (depois do escudo de novato de 2 dias). O radar avisa 3 ticks antes (1 min e meio). Quem defende são as naves <b>em casa</b> (aba Frota): deixe parte da frota parada pra segurar.</li>
        <li><b>Patente:</b> cada vitória dá XP e sobe sua patente (Cadete → Lenda Galáctica), aumentando a produção.</li>
      </ol>
      <div class="card howto-cta">
        <b>Cansou de jogar sozinho?</b>
        <p class="muted">Aqui você treina contra a máquina. O desafio de verdade é contra outros comandantes:</p>
        <div class="row">
          <a class="btn primary" href="${G.LINKS.rur}" target="_blank" rel="noopener">Jogar o RUR</a>
          <a class="btn" href="${G.LINKS.round}" target="_blank" rel="noopener">Round clássico</a>
        </div>
      </div>
    </div>
    <div class="row right"><button class="btn primary" data-act="close">Entendi</button></div>`, "wide");
};

// ---------- tela inicial (menu de carreiras) ----------
// Lê um espaço direto do localStorage, sem carregar (nem migrar) o save.
G.slotInfo = (slot) => {
  const raw = localStorage.getItem(G.SAVE_PREFIX + slot);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    const claimed = (s.missions && s.missions.claimed) || {};
    const all = G.MISSIONS || [];
    const missDone = all.filter((mi) => claimed[mi.id]).length;
    return { name: s.name, race: s.race, tick: s.tick || 0, level: s.level || 1, camp: s.camp || 0,
      missDone, missTotal: all.length || 302, savedAt: s.lastTickAt || s.createdAt || 0,
      paused: !!s.paused, ...G.offlinePending(s.lastTickAt) };
  } catch { return null; }
};
// Ticks que entram ao continuar: min(agora - lastTickAt, 8h) / tick.
G.OFFLINE_CAP_MS = () => G.OFFLINE_CAP_TICKS * G.TICK_MS;
G.offlinePending = (lastTickAt) => {
  if (!lastTickAt) return { pending: 0, capped: false };
  const away = Math.max(0, Date.now() - lastTickAt);
  return { pending: Math.floor(Math.min(away, G.OFFLINE_CAP_MS()) / G.TICK_MS), capped: away >= G.OFFLINE_CAP_MS() };
};
// "14h 05min", "35min", "2h"
G.fmtDur = (ms) => {
  const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), r = m % 60;
  if (!h) return `${r}min`;
  return r ? `${h}h ${String(r).padStart(2, "0")}min` : `${h}h`;
};
G.OFFLINE_HINT = "Sua base continua produzindo enquanto você está fora, por até 8 horas. Os ticks entram quando você clica em Continuar.";
G.PAUSED_HINT = "Carreira pausada: nada acontece enquanto você está fora. O relógio volta a contar quando você retomar.";
G.menuShipImg = (race, cls, clsAttr) => {
  const a = G.ShipArt && G.ShipArt.info(race, cls); // sprite de cima (fundo transparente)
  return a ? `<img class="${clsAttr}" src="${G.ShipArt.base}top/${a[0]}.webp" alt="" loading="lazy" onerror="this.remove()">` : "";
};
G.menuIco = {
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12z"/><path d="M9 9.5c.3 2.4 2.1 4.2 4.5 4.5l1-1.3 1.8.8-.4 1.4c-3.6.6-7.4-2.6-7.3-6.4l1.4-.4.8 1.8z"/></svg>',
};
// Fundo vivo (mesma nebulosa + campo de estrelas da landing), só na tela inicial.
G.menuBgStart = () => {
  const cv = document.getElementById("menu-stars");
  if (!cv) return;
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cx = cv.getContext("2d"); let W, H, stars = [], shoot = null;
  const mk = () => { const n = Math.min(230, Math.round(W * H / 8500)); stars = []; for (let i = 0; i < n; i++) { const z = Math.random(); stars.push({ x: Math.random() * W, y: Math.random() * H, z, r: .35 + z * 1.25, p: Math.random() * 6.28, s: .4 + Math.random() * 1.4, c: Math.random() < .14 ? "255,214,140" : Math.random() < .3 ? "160,225,255" : "235,240,255" }); } };
  const size = () => { const dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); mk(); };
  const draw = (t) => {
    cx.clearRect(0, 0, W, H);
    for (const s of stars) { const y = ((s.y - t * .004 * s.z) % H + H) % H; let a = .35 + .65 * (.5 + .5 * Math.sin(t * .001 * s.s + s.p)); if (RM) a = .7;
      cx.fillStyle = "rgba(" + s.c + "," + (a * (.35 + s.z * .65)).toFixed(3) + ")"; cx.beginPath(); cx.arc(s.x, y, s.r, 0, 6.283); cx.fill(); }
    if (!RM) { if (!shoot && Math.random() < .004) shoot = { x: Math.random() * W * .8 + W * .2, y: Math.random() * H * .4, l: 0 };
      if (shoot) { shoot.l += 14; const g = cx.createLinearGradient(shoot.x, shoot.y, shoot.x + shoot.l * .8, shoot.y - shoot.l * .45); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,.9)"); cx.strokeStyle = g; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(shoot.x, shoot.y); cx.lineTo(shoot.x + shoot.l * .8, shoot.y - shoot.l * .45); cx.stroke(); shoot.x -= 10; shoot.y += 5.5; if (shoot.l > 260 || shoot.x < -50) shoot = null; } }
  };
  size(); addEventListener("resize", size);
  const loop = (t) => { if (!cv.isConnected) { removeEventListener("resize", size); return; } if (!document.hidden) draw(t); requestAnimationFrame(loop); };
  if (RM) draw(0); else requestAnimationFrame(loop);
};
G.showTitle = () => {
  G.stopClock();
  G.S = null;
  const infos = [1, 2, 3].map((n) => G.slotInfo(n));
  // "Continuar" em destaque no save jogado mais recentemente
  let recent = -1; infos.forEach((i, k) => { if (i && (recent < 0 || i.savedAt > infos[recent].savedAt)) recent = k; });
  const total = G.campaignTotal();
  const slotHtml = (n, k) => {
    const i = infos[k];
    if (!i) return `<div class="slot empty" style="--i:${k}">
        <span class="slot-n">Espaço ${n}</span>
        <div class="slot-sil" aria-hidden="true">${G.menuShipImg("humanos", "cruzador", "")}<span class="slot-plus">${G.menuIco.plus}</span></div>
        <h3>Nova carreira</h3>
        <p class="muted small">Escolha sua raça e comece a comandar seu planeta.</p>
        <button class="btn slot-new" data-act="new" data-slot="${n}">${G.menuIco.plus}Nova carreira</button>
      </div>`;
    const race = G.RACES[i.race] || G.RACES.humanos;
    const camp = Math.min(i.camp, total);
    const pct = i.missTotal ? Math.round(100 * i.missDone / i.missTotal) : 0;
    return `<div class="slot filled ${k === recent ? "recent" : ""}" style="--rc:${race.color};--i:${k}">
        <div class="slot-art">${G.menuShipImg(i.race, "navemae", "")}<span class="slot-n">Espaço ${n}</span>${k === recent ? `<span class="slot-recent">Último jogado</span>` : ""}</div>
        <div class="slot-body">
          <h3>${esc(i.name)}</h3>
          <p class="slot-race"><i></i>${race.name} · ${G.rankName(i.level)} <span class="muted">(nv ${i.level})</span></p>
          <div class="slot-stats">
            <div><b>${G.fmt(i.tick)}</b><span>Tick</span></div>
            <div><b>${camp}/${total}</b><span>Batalhas</span></div>
            <div><b>${i.missDone}/${i.missTotal}</b><span>Missões</span></div>
          </div>
          ${i.paused
            ? `<p class="slot-offline paused" title="${G.PAUSED_HINT}"><b>Tick ${G.fmt(i.tick)}</b> · <span class="slot-paused">Pausado</span></p><p class="slot-offline-hint muted">${G.PAUSED_HINT}</p>`
            : `<p class="slot-offline" title="${G.OFFLINE_HINT}"><b>Tick ${G.fmt(i.tick)}</b> · <span class="slot-pend">+${G.fmt(i.pending)}${i.capped ? " (máx. 8h)" : " te esperando"}</span></p><p class="slot-offline-hint muted">${G.OFFLINE_HINT}</p>`}
          <div class="slot-prog" title="Missões coletadas: ${i.missDone} de ${i.missTotal}"><i style="width:${Math.max(pct, i.missDone ? 2 : 0)}%"></i></div>
          <div class="slot-actions">
            <button class="btn primary slot-go" data-act="load" data-slot="${n}">${G.menuIco.play}Continuar</button>
            <button class="btn slot-del" data-act="del" data-slot="${n}" title="Apagar carreira" aria-label="Apagar carreira">${G.menuIco.trash}</button>
          </div>
        </div>
      </div>`;
  };
  const anySave = infos.some(Boolean);
  $("#app").innerHTML = `
  <div class="menu-bg" aria-hidden="true"><div class="menu-nebula"></div><canvas id="menu-stars"></canvas></div>
  <div class="title-screen menu">
    <div class="menu-logo">
      <img class="menu-logo-img" src="assets/img/logo-oficial.webp" srcset="assets/img/logo-oficial.webp 900w, assets/img/logo-oficial@2x.webp 1800w" sizes="(max-width: 640px) 90vw, 520px" width="900" height="383" alt="Galactic War — The Universe at War" decoding="async">
      <div class="menu-logo-sub">Campanha</div>
    </div>
    <p class="subtitle">Comande seu planeta, monte sua frota e conquiste a galáxia — no seu ritmo. Seu progresso fica salvo neste navegador.</p>
    <div class="menu-news" aria-label="Novidades">
      <b>Novidades</b><span>300+ missões</span><span>naves reais em 2D</span><span>tick automático (30 s)</span><span>diárias e conquistas</span>
    </div>
    <div class="slots menu-slots">
      ${[1, 2, 3].map((n, k) => slotHtml(n, k)).join("")}
    </div>
    <div class="menu-save">
      <button class="btn ghost" data-act="import">${G.menuIco.up}Importar save</button>
      ${anySave ? `<button class="btn ghost" data-act="export-menu">${G.menuIco.down}Exportar save</button>` : ""}
      ${G.cloud && G.cloud.isLogged()
        ? `<button class="btn ghost" data-act="cloud-pull" title="Baixar o progresso salvo na nuvem">Nuvem: ${G.cloud.getUser() || "conta"} ⟳</button>`
        : `<button class="btn ghost" data-act="acct-login">Entrar / salvar na nuvem</button>`}
    </div>
    <div class="menu-funnel">
      <div class="mf-art" aria-hidden="true">${G.menuShipImg("daharan", "navemae", "")}</div>
      <div class="mf-txt">
        <span class="mf-kick">O próximo nível</span>
        <h3>Aqui você treina. O Galactic War de verdade é contra outros comandantes.</h3>
        <p class="muted">Alianças, espionagem e guerra em tempo real no multiplayer, grátis no navegador.</p>
      </div>
      <div class="mf-btns">
        <a class="btn primary" href="${G.utm(G.LINKS.rur, "menu-inicio")}" target="_blank" rel="noopener">Jogar o RUR (round rápido)</a>
        <a class="btn" href="${G.utm(G.LINKS.round, "menu-inicio")}" target="_blank" rel="noopener">Round clássico</a>
        <a class="btn mf-wa" href="${G.LINKS.whatsapp}" target="_blank" rel="noopener">${G.menuIco.wa}Grupo do WhatsApp</a>
      </div>
    </div>
  </div>
  ${G.footerHtml()}`;
  G.menuBgStart();
};

// Exportar pela tela inicial: escolhe o espaço (vai direto se só houver um).
G.openExportMenu = () => {
  const filled = [1, 2, 3].filter((n) => G.slotInfo(n));
  if (!filled.length) return G.toast("Nenhuma carreira salva para exportar.", "warn");
  const show = (n) => {
    const raw = localStorage.getItem(G.SAVE_PREFIX + n);
    const code = btoa(unescape(encodeURIComponent(raw)));
    const i = G.slotInfo(n);
    G.modal(`<h2>Exportar save</h2><p class="muted">Espaço ${n} — ${esc(i ? i.name : "")}. Copie este código e guarde. Para restaurar, use "Importar save".</p>
      <textarea readonly class="code">${code}</textarea>
      <div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`);
    $(".code").select();
  };
  if (filled.length === 1) return show(filled[0]);
  const m = G.modal(`<h2>Exportar save</h2><p class="muted">Qual carreira você quer exportar?</p>
    <div class="row center">${filled.map((n) => { const i = G.slotInfo(n); return `<button class="btn" data-exp="${n}">Espaço ${n} — ${esc(i.name)}</button>`; }).join("")}</div>`);
  m.querySelectorAll("[data-exp]").forEach((b) => b.onclick = () => show(+b.dataset.exp));
};

G.showNewGame = (slot) => {
  let race = "humanos";
  const render = () => {
    $("#app").innerHTML = `
    <div class="title-screen">
      <div class="logo small"><span>Nova carreira</span></div>
      <label class="field">Nome do comandante / planeta
        <input id="cname" maxlength="24" placeholder="Ex.: Nova Esperança" value="${esc($("#cname")?.value || "")}"></label>
      <div class="races">
        ${G.RACE_KEYS.map((k) => {
          const r = G.RACES[k];
          return `<div class="race ${k === race ? "sel" : ""}" data-act="race" data-race="${k}" style="--rc:${r.color}">
            <h3>${r.name}</h3><b>${r.tagline}</b><p>${r.lore}</p>
            <small>Naves: ${G.CLASSES.map((c) => G.shipName(k, c)).join(" · ")}</small></div>`;
        }).join("")}
      </div>
      <div class="row center"><button class="btn ghost" data-act="title">Voltar</button>
      <button class="btn primary big" data-act="start">Começar</button></div>
    </div>`;
  };
  render();
  G.ui.newGame = { slot, setRace: (k) => { race = k; render(); }, get race() { return race; } };
};

// ---------- jogo ----------
G.showGame = () => {
  $("#app").innerHTML = `
  <header class="top">
    <div class="who"><b id="t-name"></b><span id="t-rank"></span><div id="t-xp"></div></div>
    <div class="resbar" id="t-res"></div>
    <div class="tickbox">
      <div class="tickclock"><span id="t-tick"></span><span id="t-next" class="muted small"></span>
        <div class="tick-prog"><i id="t-nextbar"></i></div></div>
      <span class="paused-badge" id="t-paused" hidden>PAUSADO</span>
      <button class="btn small btn-pause" id="t-pausebtn" data-act="pause" title="Pausar o tempo"></button>
      <button class="btn small" data-act="tabela" title="Tabela de naves">Tabela</button>
      <button class="btn ghost small" data-act="howto" title="Como jogar">?</button>
      <button class="btn small btn-exit" data-act="exit" title="Salvar e voltar ao menu">Sair</button></div>
  </header>
  <div class="main">
    <nav class="tabs" id="tabs"></nav>
    <section id="content"></section>
  </div>
  ${G.footerHtml()}`;
  G.heartbeatClaim(); // esta aba assume a posse do save
  // Catch-up de ausência ANTES de desenhar: se passou tempo com o jogo fechado,
  // avança tudo e mostra o resumo "Enquanto você estava fora".
  const away = G.absenceCatchUp();
  G.render();
  G.startClock();
  if (away) setTimeout(() => G.openAwayModal(away), 350);
  // Tutorial no 1º acesso de uma carreira nova.
  else if (G.S && !G.S.tutorialDone) setTimeout(G.openTutorial, 300);
};

// ---------- relógio em tempo real ----------
// mm:ss a partir de milissegundos.
G.fmtTime = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
G._clock = null;
G.stopClock = () => { if (G._clock) { clearInterval(G._clock); G._clock = null; } };

// Aviso "jogo aberto em outra aba" (banner no topo do conteúdo).
G.showTwoTabsNotice = () => {
  if (document.getElementById("twotabs")) { G.updateClockUI(); return; }
  const c = document.getElementById("content");
  if (!c) return;
  const d = document.createElement("div");
  d.id = "twotabs";
  d.className = "card twotabs";
  d.innerHTML = `<b>⏸️ O jogo já está aberto em outra aba.</b>
    <p class="muted">Pra evitar avançar o tempo duas vezes, esta aba ficou pausada. Feche a outra ou <button class="btn small" data-act="takeover">assumir aqui</button>.</p>`;
  c.prepend(d);
};
G.hideTwoTabsNotice = () => { const d = document.getElementById("twotabs"); if (d) d.remove(); };
// Loop de 1 s: baseia-se no timestamp (lastTickAt), nunca em contagem de intervalos
// (abas em segundo plano são estranguladas). A cada volta: catch-up + contador.
G.startClock = () => {
  G.stopClock();
  G.startHeartbeat();
  const beat = () => {
    if (!G.S || !document.getElementById("t-next")) { G.stopClock(); return; }
    // 2ª aba no mesmo navegador: não roda tick (senão o save avança em dobro).
    if (!G.isOwner()) { G.showTwoTabsNotice(); return; }
    G.hideTwoTabsNotice();
    if (G.S.paused) { G.updateClockUI(); return; } // pausado: o tempo não anda
    const before = G.S.tick;
    const reports = G.catchUp(false);
    if (G.S.tick !== before) G.render(); // tick andou: atualiza tick, recursos e a aba (filas, frotas)
    if (reports.length) {
      const r = reports[0];
      G.toast(r.title, r.win ? "good" : "bad");
      G.openReport(r.id);
      G.afterAdvanceCta();
    }
    G.flushMissionToasts(); // avisa missões que ficaram prontas no(s) tick(s)
    G.updateClockUI(); // sempre: contador regressivo + barrinha
  };
  G.updateClockUI();
  G._clock = setInterval(beat, 1000);
  beat();
};
// Toast de missões que ficaram prontas durante os ticks (acumuladas em S._missionsReady).
G.flushMissionToasts = () => {
  const S = G.S; if (!S || !S._missionsReady || !S._missionsReady.length) return;
  const ids = [...new Set(S._missionsReady)];
  S._missionsReady = [];
  const n = ids.filter((id) => G.missionReady(id)).length;
  if (n === 1) { const mi = G.MISSION_BY_ID[ids[0]]; G.toast(`🎯 Missão pronta: ${mi ? mi.title : ""} — colete!`, "good"); }
  else if (n > 1) G.toast(`🎯 ${n} missões prontas pra coletar!`, "good");
};

// Atualiza só o texto "próximo em m:ss" e a barrinha de progresso.
G.updateClockUI = () => {
  const nextEl = document.getElementById("t-next");
  if (!G.S || !nextEl) return;
  const left = G.msToNextTick();
  const paused = !!G.S.paused;
  nextEl.textContent = paused ? "tempo parado" : `próximo tick em ${G.fmtTime(left)}`;
  const pb = document.getElementById("t-paused"); if (pb) pb.hidden = !paused;
  const btn = document.getElementById("t-pausebtn");
  if (btn) { btn.textContent = paused ? "Retomar" : "Pausar"; btn.classList.toggle("on", paused); btn.title = paused ? "Retomar o tempo" : "Pausar o tempo"; }
  document.body.classList.toggle("is-paused", paused);
  const bar = document.getElementById("t-nextbar");
  if (bar) bar.style.width = `${100 * (1 - left / G.TICK_MS)}%`;
};

// Catch-up de ausência ao abrir uma carreira. Retorna um resumo {ms, ticks, res, reports}
// quando a ausência foi relevante (> 4 ticks), ou null.
G.absenceCatchUp = () => {
  const S = G.S;
  if (!S || S.paused) return null; // pausado: sem catch-up
  const awayMs = Date.now() - S.lastTickAt;
  const dueTicks = Math.floor(awayMs / G.TICK_MS);
  if (dueTicks <= 0) return null;
  const before = { tick: S.tick, res: { ...S.res }, wins: S.stats.wins, losses: S.stats.losses, raidsHeld: S.stats.raidsHeld, raidsLost: S.stats.raidsLost };
  const reports = G.catchUp(true);
  const ticked = S.tick - before.tick;
  if (ticked <= 0) return null;
  const capped = awayMs > G.OFFLINE_CAP_MS();
  if (ticked < 5 && !capped) { G.toast(`Você ficou fora ${G.fmtDur(awayMs)}. Sua base rodou ${ticked} tick(s).`, "info"); return null; }
  return {
    ms: awayMs, ticks: ticked, capped, countedMs: Math.min(awayMs, G.OFFLINE_CAP_MS()),
    res: G.RES.reduce((a, r) => (a[r] = S.res[r] - before.res[r], a), {}),
    wins: S.stats.wins - before.wins, losses: S.stats.losses - before.losses,
    raidsHeld: S.stats.raidsHeld - before.raidsHeld, raidsLost: S.stats.raidsLost - before.raidsLost,
    reports,
  };
};
// Modal "Enquanto você estava fora".
G.openAwayModal = (a) => {
  const resLines = G.RES.filter((r) => a.res[r] > 0).map((r) => `<li><i class="res-dot ${r}"></i> +${G.fmt(a.res[r])} ${G.RES_NAME[r]}</li>`).join("");
  const battles = a.wins + a.losses;
  G.modal(`
    <div class="away">
      <h2>Enquanto você estava fora</h2>
      <p class="away-sum">Você ficou fora <b>${G.fmtDur(a.ms)}</b>. Sua base rodou <b>${G.fmt(a.ticks)} ticks</b> (limite de 8h offline).</p>
      ${a.capped ? `<p class="away-cap">Ficou fora ${G.fmtDur(a.ms)}, contou ${G.fmtDur(a.countedMs)}. O que passou de 8h não conta. Se for ficar muito tempo fora, use "Sair pausado".</p>` : ""}
      <p class="muted">O planeta continuou trabalhando:</p>
      <ul class="away-list">
        ${resLines || `<li class="muted">Sem recursos novos.</li>`}
        ${battles ? `<li>⚔️ ${a.wins} vitória(s) e ${a.losses} derrota(s) em combate</li>` : ""}
        ${a.raidsHeld ? `<li>🛡️ ${a.raidsHeld} ataque(s) ao planeta defendido(s)</li>` : ""}
        ${a.raidsLost ? `<li class="bad">⚠️ ${a.raidsLost} saque(s) ao planeta</li>` : ""}
      </ul>
      ${a.reports.length ? `<p class="muted small">Os relatórios de batalha estão na aba Relatórios.</p>` : ""}
      <div class="row right"><button class="btn primary" data-act="close">Continuar</button></div>
    </div>`);
};

// Tutorial guiado — 3 passos. O tempo corre sozinho (1 tick a cada 30 s).
G.TUTORIAL = [
  { icon: "🪐", title: "1. Produza roids", text: "O tempo corre sozinho: <b>1 tick a cada 30 segundos</b>, mesmo com o jogo fechado (até 8h fora; use <b>Sair pausado</b> ou o botão <b>Pausar</b> pra congelar). Na aba <b>Roids</b>, produza roids pra ganhar recursos (Metalium, Carbonum, Plutonium) <b>a cada tick</b>. Mais roids = mais recursos. É a sua base econômica." },
  { icon: "🔬", title: "2. Pesquise e construa", text: "Em <b>Pesquisa</b>, siga a árvore de tecnologia: construa fábricas para liberar novas naves e reatores de mineração para render mais recursos. Pesquisa e construção rodam <b>ao mesmo tempo</b>. No <b>Estaleiro</b>, construa naves — elas ficam em casa defendendo seu planeta." },
  { icon: "🎯", title: "3. Ataque", text: "Em <b>Missões</b> (ou na Central de Comando), envie sua frota pra campanha. Ela viaja, luta e volta com o espólio. Depois é só repetir: produzir → pesquisar → construir → atacar." },
];
G.openTutorial = (step = 0) => {
  const t = G.TUTORIAL[step];
  if (!t) { G.S.tutorialDone = true; G.save(); G.closeModal(); return; }
  const last = step === G.TUTORIAL.length - 1;
  G.modal(`
    <div class="tut">
      <div class="tut-ic">${t.icon}</div>
      <div class="tut-step">Passo ${step + 1} de ${G.TUTORIAL.length}</div>
      <h2>${t.title}</h2>
      <p>${t.text}</p>
      <div class="tut-dots">${G.TUTORIAL.map((_, i) => `<i class="${i === step ? "on" : ""}"></i>`).join("")}</div>
      <div class="row right">
        <button class="btn ghost" data-act="tut-skip">Pular tutorial</button>
        <button class="btn primary" data-act="tut-next" data-step="${step}">${last ? "Começar a jogar ▶" : "Próximo →"}</button>
      </div>
    </div>`);
};

// A 6ª aba é "Missões" até zerar tudo; depois vira "Guerra" (só ataque/defesa).
G.tabsNow = () => {
  const warTab = G.allMissionsDone() ? ["guerra", "⚔️", "Guerra"] : ["missoes", "🎯", "Missões"];
  return [
    ["comando", "🛰️", "Comando"], ["planeta", "🪐", "Roids"], ["pesquisa", "🔬", "Pesquisa"],
    ["estaleiro", "🛠️", "Estaleiro"], ["frota", "🚀", "Frota"], warTab,
    ["relatorios", "📜", "Relatórios"], ["comandante", "🎖️", "Comandante"],
  ];
};
G.TABS = G.tabsNow(); // compat; render usa tabsNow()

// Quantas missões estão prontas pra coletar (badge na aba) — inclui diárias/semanais.
G.missionsReadyCount = () => {
  let n = G.visibleMissions().filter((mi) => !mi.period && G.missionReady(mi.id)).length;
  if (G.dailyMissionsToday) n += G.dailyMissionsToday().filter((mi) => G.periodMissionDone(mi) && !G.periodMissionClaimed(mi)).length;
  if (G.weeklyMissions) n += G.weeklyMissions().filter((mi) => G.periodMissionDone(mi) && !G.periodMissionClaimed(mi)).length;
  return n;
};

// Troca de aba: marca a flag "visitou aba X" (algumas missões dependem disso),
// garante a categoria de tech aberta ao destacar, re-checa missões e rola ao topo.
G.goTab = (tab) => {
  if (!G.S.flags) G.S.flags = {};
  G.S.flags["visitTab_" + tab] = true;
  G.ui.tab = tab;
  if (tab === "pesquisa" && G.ui.highlightTech) {
    const t = G.TECH_BY_KEY[G.ui.highlightTech];
    if (t) { G.ui.techCollapsed = G.ui.techCollapsed || {}; G.ui.techCollapsed[t.category] = false; }
  }
  G.checkMissions(); G.save();
  G.render();
  window.scrollTo(0, 0);
  // destaca o cartão da tecnologia pedida pela missão
  if (tab === "pesquisa" && G.ui.highlightTech) {
    const key = G.ui.highlightTech;
    setTimeout(() => {
      const el = document.querySelector(`[data-key="${key}"]`);
      const card = el && el.closest(".tech-item");
      if (card) { card.classList.add("mission-hl"); card.scrollIntoView({ behavior: "smooth", block: "center" }); }
    }, 60);
    G.ui.highlightTech = null;
  }
};

G.render = () => {
  if (!G.S || !$("#content")) return;
  const S = G.S;
  $("#t-name").textContent = S.name;
  $("#t-rank").textContent = `${G.RACES[S.race].name} · ${G.rankName(S.level)} nv ${S.level}`;
  $("#t-xp").innerHTML = bar(S.xp / G.xpNext(S.level), "xp");
  const prod = G.production();
  $("#t-res").innerHTML = G.RES.map((r) => `<div class="res"><i class="res-dot ${r}"></i><div><b>${G.fmt(S.res[r])}</b><small>${G.RES_NAME[r]} +${G.fmt(prod[r])}</small></div></div>`).join("");
  $("#t-tick").textContent = `Tick ${S.tick}`;
  const unseen = S.reports.filter((r) => !r.seen).length;
  const ready = G.missionsReadyCount();
  // Se a aba ativa era "missoes" e virou "guerra" (ou vice-versa), ajusta.
  const keys = G.tabsNow().map((t) => t[0]);
  if (!keys.includes(G.ui.tab)) G.ui.tab = G.ui.tab === "missoes" ? "guerra" : G.ui.tab === "guerra" ? "missoes" : "comando";
  $("#tabs").innerHTML = G.tabsNow().map(([k, ic, name]) => `<button class="tab ${G.ui.tab === k ? "on" : ""}" data-act="tab" data-tab="${k}">
    <span>${ic}</span>${name}${k === "relatorios" && unseen ? `<em>${unseen}</em>` : ""}${k === "missoes" && ready ? `<em class="good">${ready}</em>` : ""}${k === "comando" && S.raid ? `<em class="warn">!</em>` : ""}</button>`).join("");
  $("#content").innerHTML = (S.raid && G.ui.tab !== "comando" ? G.raidBarHtml() : "") + (G.views[G.ui.tab] || G.views.comando)();
};
// Faixa de radar em qualquer aba (menos Comando, que já tem o card).
G.raidBarHtml = () => {
  const S = G.S;
  return `<div class="raid-bar"><b>Radar: ataque ao planeta em ${S.raid.left} tick(s).</b>
    <span>Quem defende são as naves em casa (poder ${G.fmt(G.power(S.home, G.raceMods()))}).</span>
    ${G.ui.tab !== "frota" ? `<button class="btn primary small" data-act="goto" data-tab="frota">Ir pra Frota</button>` : ""}</div>`;
};

G.views = {};

// Card "Próximo passo": uma ação só, a 1ª missão não concluída do capítulo atual.
G.nextStepHtml = () => {
  const mi = G.nextStepMission();
  if (!mi) return `<div class="card nextstep done"><div class="ns-kick">Campanha concluída</div>
    <h3>Você zerou todas as missões 👑</h3>
    <p class="muted">Agora é só guerra: ataque e defesa na aba <b>Guerra</b>.</p></div>`;
  const ready = G.missionReady(mi.id);
  const m = G.mState();
  const cap = G.CHAPTERS.find((c) => c.id === mi.cap);
  const caps = G.chapterMissions(mi.cap);
  const doneN = caps.filter((x) => m.claimed[x.id]).length;
  let btn;
  if (ready) btn = `<button class="btn primary big" data-act="claim" data-id="${mi.id}">🎁 Coletar recompensa</button>`;
  else if (mi.type === "link") btn = `<a class="btn primary big" data-act="misslink" data-link="${mi.link}" href="${esc(G.utm(G.LINKS[mi.link], "missao-" + mi.id))}" target="_blank" rel="noopener">Abrir ${mi.link === "whatsapp" ? "WhatsApp" : mi.link === "rur" ? "o RUR" : mi.link === "round" ? "o round clássico" : "o fórum"}</a>`;
  else if (mi.type === "batalha") btn = G.campaignBusy() ? `<span class="muted">Frota a caminho…</span>` : `<button class="btn primary big" data-act="goto" data-tab="missoes">Ir pras Missões</button>`;
  else btn = `<button class="btn primary big" data-act="goto" data-tab="${(mi.guide && mi.guide.tab) || "missoes"}"${mi.guide && mi.guide.tech ? ` data-tech="${mi.guide.tech}"` : ""}>Ir fazer</button>`;
  return `<div class="card nextstep ${ready ? "ready" : ""}">
    <div class="ns-kick">${esc(cap ? cap.name : "Capítulo " + mi.cap)} · ${doneN}/${caps.length}</div>
    <h3>Próximo passo: ${esc(mi.title)}</h3>
    <p>${esc(mi.text || "")}</p>
    ${ready ? "" : G.missExtra(mi)}
    <div class="ns-row">${btn}<span class="ns-reward">${G.rewardEmpty(mi.reward) ? "" : "Recompensa: " + rewardHtml(mi.reward)}</span></div>
  </div>`;
};

G.views.comando = () => {
  const S = G.S;
  const next = G.missionFromCampaign();
  const cm = G.campaignMission(S.camp);
  const r = S.research, b = S.building;
  return `
  <h2>Central de Comando</h2>
  ${G.nextStepHtml()}
  ${S.raid ? `<div class="card alert"><b>⚠️ Ataque inimigo em ${S.raid.left} tick(s)!</b>
    <p>${G.FACTIONS[S.raid.faction].name} vem com poder estimado de ~${G.fmt(G.power(S.raid.ships, G.FACTIONS[S.raid.faction]))}.
    Sua defesa (naves em casa): ${G.fmt(G.power(S.home, G.raceMods()))}.</p>
    <button class="btn primary small" data-act="goto" data-tab="frota">Ver naves em casa (Frota)</button></div>` : ""}
  <div class="grid2">
    <div class="card">
      <h3>Próxima missão da campanha</h3>
      ${next ? `<p class="muted">${cm.sector.name} · Missão ${cm.mIdx + 1}/${cm.sector.missions.length}${next.boss ? " · <b class='boss'>CHEFE</b>" : ""}</p>
        <h4>${next.name}</h4><p>${next.text}</p><p>Recompensa: ${rewardHtml(next.reward)}</p>
        ${G.campaignBusy() ? `<p class="muted">Sua frota já está a caminho desta missão.</p>` : `<button class="btn primary" data-act="mission-camp">Preparar ataque</button>`}`
        : `<p>👑 Campanha concluída! Continue nos <b>Contratos</b> — a Zona de Guerra Infinita fica mais difícil a cada vitória.</p>`}
    </div>
    <div class="card">
      <h3>Situação</h3>
      <p>🔬 ${r ? `Pesquisando ${esc(G.TECH_BY_KEY[r.key] ? G.TECH_BY_KEY[r.key].name : r.key)} — ${r.left} tick(s)` + bar(1 - r.left / r.total) : `<a data-act="tab" data-tab="pesquisa">Nenhuma pesquisa em andamento</a>`}</p>
      <p>🏗️ ${b ? `Construindo ${esc(G.TECH_BY_KEY[b.key] ? G.TECH_BY_KEY[b.key].name : b.key)} — ${b.left} tick(s)` + bar(1 - b.left / b.total) : `<a data-act="tab" data-tab="pesquisa">Nenhuma construção em andamento</a>`}</p>
      <p>🛠️ ${S.build.length ? `${S.build.reduce((t, b) => t + b.n, 0)} nave(s) na fila do estaleiro` : `<a data-act="tab" data-tab="estaleiro">Estaleiro parado</a>`}</p>
      <p>🚀 ${S.fleets.length ? S.fleets.map((f) => `${f.mission.name}: ${f.phase === "going" ? "indo" : "voltando"} (${f.left})`).join(" · ") : "Nenhuma frota em missão"}</p>
      <p>🛡️ Defesa do planeta: ${G.fmt(G.power(S.home, G.raceMods()))} de poder (${G.countShips(S.home)} naves em casa)</p>
    </div>
  </div>
  <div class="card">
    <h3>Diário de bordo</h3>
    <ul class="log">${S.log.slice(0, 18).map((l) => `<li class="${l.type}"><span>T${l.tick}</span>${esc(l.text)}</li>`).join("")}</ul>
  </div>`;
};

G.views.planeta = () => {
  const S = G.S, cost = G.roidCost(), prod = G.production();
  return `
  <h2>Roids do planeta</h2>
  <p class="muted">Cada roid produz ${G.fmt(G.prodPerRoid())} do seu recurso por tick. O custo do próximo roid sobe a cada roid que você tem (total: ${G.totalRoids()}). Missões de disputa também rendem roids.</p>
  <div class="grid3">
    ${G.RES.map((r) => `<div class="card roidcard">
      <div class="roid-ic ${r}"></div>
      <h3>${G.RES_NAME[r]}</h3>
      <p class="big-num">${S.roids[r]} roids</p>
      <p>+${G.fmt(prod[r])} por tick</p>
      <p>Próximo roid: ${costHtml(cost)}</p>
      <button class="btn primary" data-act="roid" data-res="${r}" ${G.canPay(cost) ? "" : "disabled"}>Produzir roid</button>
    </div>`).join("")}
  </div>
  <div class="card"><h3>Para que serve cada recurso</h3>
    <p><i class="res-dot metalium"></i><b>Metalium</b> — cascos e estruturas. <i class="res-dot carbonum"></i><b>Carbonum</b> — combustível e blindagem. <i class="res-dot plutonium"></i><b>Plutonium</b> — pesquisa e naves avançadas.</p></div>`;
};

// Guarda quais categorias estão recolhidas (igual ao Dashboard do round).
// Por padrão, as categorias "mpHint" (Inteligência/Sabotagem) começam recolhidas,
// porque quase não têm efeito no solo — não atrapalham a lista de quem joga só.
G.ui.techCollapsed = G.ui.techCollapsed || (() => {
  const init = {};
  (G.TECH_CATS || []).forEach((c) => { if (c.mpHint) init[c.key] = true; });
  return init;
})();
G.views.pesquisa = () => {
  const S = G.S;
  const jobOf = (t) => S[G.techQueueKey(t.key)]; // fila dependente do tipo (research/building)
  const doingTech = (t) => { const j = jobOf(t); return !!j && j.key === t.key; };
  // Uma categoria, Pesquisa + Construção JUNTAS, na ordem do canon.
  // Pesquisa e construção correm em PARALELO (filas separadas), como no jogo original.
  // Cabeçalho colapsável com resumo (● em andamento / ● disponível).
  const cat = (c) => {
    const items = G.TECH.filter((t) => t.category === c.key);
    const collapsed = !!G.ui.techCollapsed[c.key];
    const running = items.some((t) => doingTech(t));
    const canAct = items.some((t) => G.canResearchTech(t.key) && G.canPay(G.techCost(t.key)));
    const doneN = items.filter((t) => G.techDone(t.key)).length;
    return `<div class="panel tech-cat">
      <button class="tech-cat-head" data-act="techcat" data-cat="${c.key}">
        <span class="tech-cat-caret">${collapsed ? "▸" : "▾"}</span>
        <span class="tech-cat-title">${c.label}${c.mpHint ? ` <small class="muted">· mais útil no multiplayer</small>` : ""}</span>
        <span class="tech-cat-sum">
          ${running ? `<span class="tech-cat-run">● em andamento</span>` : canAct ? `<span class="tech-cat-act">● disponível</span>` : ""}
          <span class="muted small">${doneN}/${items.length}</span>
        </span>
      </button>
      ${collapsed ? "" : `<div class="tech-cat-body">${items.map((t) => {
        const done = G.techDone(t.key);
        const reqMet = G.techReqsMet(t.key);
        const cost = G.techCost(t.key);
        const can = G.canResearchTech(t.key) && G.canPay(cost);
        const isBuild = t.kind === "building";
        const verb = isBuild ? "Construir" : "Pesquisar";
        const job = jobOf(t);
        const doing = !!job && job.key === t.key;
        let action;
        if (doing) action = `<span class="tech-doing">${isBuild ? "Construindo…" : "Pesquisando…"} ${job.left} tick(s)</span>`;
        else if (done) action = `<span class="tech-ok">✓ feito</span>`;
        else if (!reqMet) {
          const reqName = t.requires.length ? G.TECH_BY_KEY[t.requires[0]].name : "";
          action = `<span class="tech-lock" title="Requer: ${esc(reqName)}">🔒 requer ${esc(reqName)}</span>`;
        } else {
          // Só desabilita se a fila DESTE tipo está ocupada (ou sem recursos),
          // nunca pela outra fila — pesquisa e construção são independentes.
          action = `<button class="btn small ${isBuild ? "primary" : ""}" data-act="research" data-key="${t.key}" ${!can ? "disabled" : ""}>${verb}</button>`;
        }
        return `<div class="tech-item ${done ? "done" : reqMet ? "avail" : "locked"} ${doing ? "doing" : ""}">
          <div class="tech-item-top">
            <span class="tech-badge ${isBuild ? "build" : "research"}">${isBuild ? "🛠️ Construção" : "🔬 Pesquisa"}</span>
            <b class="tech-name">${esc(t.name)}</b>
          </div>
          <p class="muted small tech-desc">${esc(t.desc)}</p>
          <div class="tech-foot"><span class="tech-meta">${costHtml(cost)} · ${t.ticks} ticks</span>${action}</div>
        </div>`;
      }).join("")}</div>`}
    </div>`;
  };
  const andamento = (job, label, icon) => {
    if (!job) return "";
    const t = G.TECH_BY_KEY[job.key];
    return `<div class="card">${icon} ${label}: <b>${esc(t ? t.name : job.key)}</b> — ${job.left} tick(s) ${bar(1 - job.left / job.total)}</div>`;
  };
  return `
  <h2>Pesquisa & Construção</h2>
  ${andamento(S.research, "Pesquisando", "🔬")}
  ${andamento(S.building, "Construindo", "🛠️")}
  ${!S.research && !S.building ? `<p class="muted">Árvore de tecnologia do Galactic War. Uma pesquisa e uma construção <b>ao mesmo tempo</b> (filas separadas); cada item libera o <b>próximo</b> da sua linha. Você não pula etapas.</p>` : ""}
  <div class="tech-tree">${G.TECH_CATS.map(cat).join("")}</div>`;
};

// Foto oficial da nave (igual à lista do jogo original). Se não carregar, some e fica só o nome.
G.shipFoto = (race, c) => {
  const u = G.ShipArt && G.ShipArt.fotoUrl(race, c);
  return u ? `<img class="ship-foto" src="${u}" alt="${esc(G.shipName(race, c))}" width="96" height="72" loading="lazy" onerror="this.remove()">` : "";
};

G.views.estaleiro = () => {
  const S = G.S, mods = G.raceMods();
  return `
  <h2>Estaleiro</h2>
  <p class="muted">Libere cada classe construindo a fábrica correspondente na aba Pesquisa. Cancelar devolve 80% do custo.</p>
  <div class="card"><table class="ships">
    <tr><th>Nave</th><th>Ataque</th><th>Casco</th><th>Escudo</th><th>Custo (un.)</th><th>Ticks</th><th></th></tr>
    ${G.CLASSES.map((c, i) => {
      const s = G.SHIP[c], locked = !G.canBuildShip(c);
      const fab = G.TECH_BY_KEY[G.SHIP_FACTORY[c]];
      return `<tr class="${locked ? "locked" : ""}"><td class="ship-cell">${G.shipFoto(S.race, c)}<span><b>${G.shipName(S.race, c)}</b><small>${G.CLASS_NAME[c]}</small></span></td>
        <td>${Math.round(s.atk * mods.atk)}</td><td>${Math.round(s.hull * mods.hull)}</td><td>${s.shield}</td>
        <td>${costHtml(G.shipCost(c))}</td><td>${s.ticks}</td>
        <td>${locked ? `🔒 ${esc(fab.name)}` : `<div class="buy"><input type="number" min="1" value="1" id="q-${c}"><button class="btn small ghost" data-act="max" data-cls="${c}" title="Preenche com o máximo que você consegue pagar agora">cabe ${G.maxAffordable(c)}</button><button class="btn small primary" data-act="build" data-cls="${c}">Construir</button></div>`}</td></tr>`;
    }).join("")}
  </table></div>
  <div class="card"><h3>Fila de produção</h3>
    ${S.build.length ? `<ul class="queue">${S.build.map((b, i) => `<li class="${i < G.buildLines() ? "active" : ""}"><b>${b.n}× ${G.shipName(S.race, b.cls)}</b>
      <span>${i < G.buildLines() ? `próxima em ${b.left} tick(s)` : "aguardando linha"}</span><button class="btn small ghost" data-act="cancel" data-i="${i}">cancelar</button></li>`).join("")}</ul>` : `<p class="muted">Vazia.</p>`}
  </div>`;
};

G.views.frota = () => {
  const S = G.S, mods = G.raceMods();
  return `
  <h2>Frota</h2>
  <div class="card"><h3>Em casa (defendendo o planeta) — poder ${G.fmt(G.power(S.home, mods))}</h3>
    <div class="fleet">${G.CLASSES.map((c) => `<div class="fship ${S.home[c] ? "" : "zero"}">${G.shipFoto(S.race, c)}<b>${G.fmt(S.home[c])}</b><span>${G.shipName(S.race, c)}</span><small>${G.CLASS_NAME[c]}</small></div>`).join("")}</div>
  </div>
  <div class="card"><h3>Em missão</h3>
    ${S.fleets.length ? S.fleets.map((f) => `<div class="transit"><b>${esc(f.mission.name)}</b> — ${f.phase === "going" ? "indo para o alvo" : "voltando para casa"} · ${f.left} tick(s)
      ${bar(1 - f.left / f.total)}<small>${G.shipList(f.ships, S.race)}</small></div>`).join("") : `<p class="muted">Nenhuma frota fora.</p>`}
  </div>`;
};

// Card de "Alvos" (ex-contratos): reaproveitado nas abas Missões e Guerra.
G.alvosHtml = () => {
  const S = G.S;
  return `<div class="card"><h3>Alvos disponíveis <small class="muted">(renovam a cada 8 ticks — jogue quanto quiser)</small></h3>
    <div class="contracts">${S.contracts.map((c) => {
      const ep = G.estimatePower(c.faction, c.diff, false);
      const [o, oc] = odds(G.power(S.home, G.raceMods()), ep);
      return `<div class="contract" style="--fc:${G.FACTIONS[c.faction].color}">
        <div class="ct-head"><b>${c.name}</b><span class="diff">Nível ${c.diff}</span></div>
        <p>${esc(c.text)}</p>
        <p class="muted">Poder inimigo ~${G.fmt(ep)} · viagem ${G.travelTime(c.travel)} tick(s) · <span class="${oc}">${o}</span></p>
        <p>${rewardHtml(c.reward)}</p>
        <button class="btn primary small" data-act="mission-contract" data-id="${c.id}">Enviar frota</button></div>`;
    }).join("") || `<p class="muted">Nenhum alvo agora. Aguarde alguns ticks.</p>`}</div>
  </div>`;
};

// ---------- helpers de missão (reaproveitados pela aba Missões) ----------
// Botão à direita de uma missão normal (corrente ou trilha solo).
G.missRight = (mi) => {
  const m = G.mState();
  if (m.claimed[mi.id]) return `<span class="tech-ok">✓ coletada</span>`;
  if (G.missionReady(mi.id)) return `<button class="btn primary small" data-act="claim" data-id="${mi.id}">🎁 Coletar</button>`;
  if (mi.type === "honra") {
    const flag = "honra_" + (mi.link === "whatsapp" ? "whatsapp" : mi.link === "rur" ? "rur_conta" : mi.link === "round" ? "round_conta" : mi.link);
    return `<button class="btn small" data-act="honra" data-flag="${flag}">Já fiz</button>`;
  }
  if (mi.type === "link") return `<a class="btn small primary" data-act="misslink" data-link="${mi.link}" href="${esc(G.utm(G.LINKS[mi.link] || "#", "missao-" + mi.id))}" target="_blank" rel="noopener">Abrir</a>`;
  if (mi.type === "batalha") return G.campaignBusy() ? `<em>frota a caminho</em>` : `<button class="btn small" data-act="goto" data-tab="missoes-camp">na Campanha ↓</button>`;
  return `<button class="btn small" data-act="goto" data-tab="${(mi.guide && mi.guide.tab) || "comando"}"${mi.guide && mi.guide.tech ? ` data-tech="${mi.guide.tech}"` : ""}>ir fazer</button>`;
};
// Progresso das missões de defesa (o ataque é aleatório, então mostramos o que falta e o status).
G.DEF_GOALS = { m011: ["raidsHeld", 1, "defesa"], d11: ["raidsHeld", 3, "defesas"], d12: ["raidsHeld", 10, "defesas"], d13: ["raidsHeld", 25, "defesas"], d14: ["raidsHeld", 60, "defesas"],
  d21: ["raidsHeldNoLoss", 1, "defesa intacta"], d22: ["raidsHeldNoLoss", 5, "defesas intactas"], d23: ["raidsHeldNoLoss", 20, "defesas intactas"],
  d31: ["homeGuardTicks", 20, "ticks"], d32: ["homeGuardTicks", 100, "ticks"], d33: ["homeGuardTicks", 400, "ticks"], w03: ["raidsHeld", 5, "defesas", "weekly"] };
G.defStatus = () => {
  const S = G.S;
  if (S.raid) return `<span class="def-st warn">Ataque chegando em ${S.raid.left} tick(s)! Deixe naves em casa.</span>`;
  if (G.novatoShield && G.novatoShield()) return `<span class="def-st">Escudo de novato ativo: ataques só depois de 2 dias de conta.</span>`;
  if (S.tick < 15) return `<span class="def-st">Ataques começam a partir do tick 15.</span>`;
  return `<span class="def-st">Aguardando próximo ataque (chega sozinho, o radar avisa 3 ticks antes).</span>`;
};
G.missExtra = (mi) => {
  const g = G.DEF_GOALS[mi.id];
  if (!g || !G.S) return "";
  const [key, goal, unit, period] = g;
  const cur = Math.min(goal, period ? G.periodCount(period, key) : G.counterValue(key));
  const guard = key === "homeGuardTicks";
  if (cur >= goal) return `<small class="def-prog"><b>${G.fmt(cur)}/${G.fmt(goal)} ${unit}</b> · <span class="def-st good">cumprida, é só coletar.</span></small>`;
  const st = guard ? (G.countShips(G.S.home) >= 5 ? `<span class="def-st good">Contando: você tem ${G.fmt(G.countShips(G.S.home))} naves em casa.</span>` : `<span class="def-st warn">Parado: precisa de 5+ naves em casa.</span>`) : G.defStatus();
  return `<small class="def-prog"><b>${G.fmt(cur)}/${G.fmt(goal)} ${unit}</b> · ${st}</small>`;
};
G.missLi = (mi, right) => {
  const m = G.mState();
  const claimed = !!m.claimed[mi.id];
  const ready = G.missionReady(mi.id);
  return `<li class="${claimed ? "done" : ready ? "next" : ""}">
    <div class="mi-txt"><b>${esc(mi.title)}</b><small class="muted">${esc(mi.text || "")}</small>${claimed ? "" : G.missExtra(mi)}${G.rewardEmpty(mi.reward) ? "" : `<small class="mi-rw">${rewardHtml(mi.reward)}</small>`}</div>
    <div class="mi-act">${right != null ? right : G.missRight(mi)}</div></li>`;
};

// Trilhas visíveis (só as que têm missão visível agora).
G.visibleTracks = () => {
  const counts = {};
  for (const mi of G.visibleMissions()) if (!mi.period && mi.track !== "conquista") counts[mi.track] = (counts[mi.track] || 0) + 1;
  return (G.TRACKS || []).filter((t) => t.key === "principal" ? true : (t.key === "diaria" || t.key === "semanal" || t.key === "conquista") ? true : counts[t.key]);
};
// Quantas missões prontas pra coletar numa trilha (pro badge da sub-aba).
G.trackReady = (key) => {
  if (key === "diaria") return G.dailyMissionsToday().filter((mi) => G.periodMissionDone(mi) && !G.periodMissionClaimed(mi)).length;
  if (key === "semanal") return G.weeklyMissions().filter((mi) => G.periodMissionDone(mi) && !G.periodMissionClaimed(mi)).length;
  const list = key === "principal" ? G.storyMissions() : G.trackMissions(key);
  return list.filter((mi) => G.missionReady(mi.id)).length;
};
// Tempo até a renovação do período (string curta).
G.periodRenewIn = (period) => {
  const now = new Date(); let end;
  if (period === "daily") { end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); }
  else { const dow = (now.getDay() + 6) % 7; end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (7 - dow)); }
  const ms = end - now, h = Math.floor(ms / 3600000), mn = Math.floor((ms % 3600000) / 60000);
  return h >= 1 ? `${h}h${String(mn).padStart(2, "0")}` : `${mn}min`;
};

// Card de capítulo (corrente principal).
G.chapterCard = (cap, open) => {
  const m = G.mState();
  const ch = G.CHAPTERS.find((c) => c.id === cap);
  const items = G.chapterMissions(cap);
  const claimedN = items.filter((x) => m.claimed[x.id]).length;
  const cleared = claimedN === items.length && items.length > 0;
  const readyN = items.filter((x) => G.missionReady(x.id)).length;
  return `<div class="card chapter ${cleared ? "cleared" : ""}">
    <button class="chapter-head" data-act="chaptertoggle" data-cap="${cap}">
      <span class="chapter-caret">${open ? "▾" : "▸"}</span>
      <b>${cleared ? "🏆 " : ""}Capítulo ${cap} — ${esc(ch ? ch.name : "")}</b>
      <span class="chapter-sum">${readyN ? `<span class="good">● ${readyN} pra coletar</span>` : ""}<span class="muted small">${claimedN}/${items.length}</span></span>
    </button>
    ${open ? `<ol class="mlist">${items.map((mi) => G.missLi(mi)).join("")}</ol>` : ""}
  </div>`;
};

// Aba Missões: sub-abas (Campanha + trilhas + Diárias/Semanais + Conquistas).
G.views.missoes = () => {
  const m = G.mState();
  const tracks = G.visibleTracks();
  const cur = G.ui.missTrack && tracks.some((t) => t.key === G.ui.missTrack) ? G.ui.missTrack : "principal";
  // barra de sub-abas
  const tabsBar = `<div class="mtracks">${tracks.map((t) => {
    const ready = G.trackReady(t.key);
    return `<button class="mtrack ${cur === t.key ? "on" : ""}" data-act="misstrack" data-track="${t.key}">${esc(t.name)}${ready ? `<em class="good">${ready}</em>` : ""}</button>`;
  }).join("")}</div>`;

  let body = "";
  if (cur === "principal") {
    const curCap = m.chapter;
    const caps = G.CHAPTER_IDS.filter((cap) => cap <= curCap);
    const open = G.ui.chapterOpen || {};
    body = `<p class="muted">Cumpra os objetivos do capítulo em ordem. Quando a missão fica pronta, aparece <b>Coletar</b>. Ao fechar todos os capítulos, esta aba vira <b>Guerra</b>.</p>
      ${caps.map((cap) => G.chapterCard(cap, cap in open ? open[cap] : cap === curCap)).join("")}
      <h3 id="missoes-camp">Campanha (batalhas)</h3>
      ${G.campaignListHtml()}
      ${G.alvosHtml()}`;
  } else if (cur === "conquista") {
    const list = G.trackMissions("conquista").concat(G.visibleMissions().filter((mi) => mi.track === "conquista"));
    const uniq = [...new Map(list.map((mi) => [mi.id, mi])).values()];
    const badges = (G.S.badges || []);
    body = `<p class="muted">Emblemas permanentes do seu Comandante. ${badges.length} conquistado${badges.length === 1 ? "" : "s"}.</p>
      <ol class="mlist">${uniq.map((mi) => {
        const got = badges.includes(mi.reward && mi.reward.badge) || !!m.claimed[mi.id];
        const right = got ? `<span class="tech-ok">🏅 conquistado</span>` : (G.missionReady(mi.id) ? `<button class="btn primary small" data-act="claim" data-id="${mi.id}">🎁 Coletar</button>` : `<span class="muted small">bloqueado</span>`);
        return G.missLi(mi, right);
      }).join("")}</ol>`;
  } else if (cur === "diaria" || cur === "semanal") {
    const list = cur === "diaria" ? G.dailyMissionsToday() : G.weeklyMissions();
    body = `<p class="muted">${cur === "diaria" ? "3 missões por dia." : "Missões da semana."} Renovam em <b>${G.periodRenewIn(cur === "diaria" ? "daily" : "weekly")}</b>.</p>
      <ol class="mlist">${list.map((mi) => {
        const done = G.periodMissionDone(mi), claimed = G.periodMissionClaimed(mi);
        const right = claimed ? `<span class="tech-ok">✓ coletada</span>` : (done ? `<button class="btn primary small" data-act="claimperiod" data-id="${mi.id}">🎁 Coletar</button>` : `<button class="btn small" data-act="goto" data-tab="${(mi.guide && mi.guide.tab) || "comando"}">ir fazer</button>`);
        return `<li class="${claimed ? "done" : done ? "next" : ""}">
          <div class="mi-txt"><b>${esc(mi.title)}</b><small class="muted">${esc(mi.text || "")}</small>${claimed ? "" : G.missExtra(mi)}${G.rewardEmpty(mi.reward) ? "" : `<small class="mi-rw">${rewardHtml(mi.reward)}</small>`}</div>
          <div class="mi-act">${right}</div></li>`;
      }).join("")}</ol>`;
  } else {
    const t = (G.TRACKS || []).find((x) => x.key === cur);
    const list = G.trackMissions(cur);
    body = `<p class="muted">${esc(t ? t.desc : "")}</p>
      <ol class="mlist">${list.map((mi) => G.missLi(mi)).join("")}</ol>`;
  }

  return `<h2>Missões</h2>${tabsBar}<div class="mtrack-body">${body}</div>`;
};

// Lista dos setores da campanha (usada em Missões).
G.campaignListHtml = () => {
  const S = G.S; let gi = 0;
  return G.CAMPAIGN.map((sec) => {
    const startIdx = gi; gi += sec.missions.length;
    const unlocked = S.camp >= startIdx;
    const done = S.camp >= gi;
    return `<div class="card sector ${unlocked ? "" : "locked"}" style="--fc:${G.FACTIONS[sec.faction].color}">
      <h3>${done ? "🏆 " : ""}${sec.name} <small>${G.FACTIONS[sec.faction].name}</small></h3>
      ${unlocked ? `<p class="muted">${sec.intro}</p>
      <ol class="mlist">${sec.missions.map((mm, i) => {
        const idx = startIdx + i;
        const st = idx < S.camp ? "done" : idx === S.camp ? "next" : "lock";
        return `<li class="${st}"><b>${mm.name}</b>${mm.boss ? ` <span class="boss">CHEFE</span>` : ""} <span class="diff">Nível ${mm.diff}</span>
          ${st === "next" ? (G.campaignBusy() ? `<em>frota a caminho</em>` : `<button class="btn primary small" data-act="mission-camp">Preparar ataque</button>`) : st === "done" ? "✓" : "🔒"}</li>`;
      }).join("")}</ol>` : `<p class="muted">🔒 Conquiste o setor anterior para liberar.</p>`}
    </div>`;
  }).join("");
};

// Aba Guerra: entra quando acabam as missões. Só ataque (Alvos) e defesa.
G.views.guerra = () => {
  const S = G.S;
  return `
  <h2>Guerra</h2>
  <p class="muted">Você zerou a Campanha. Agora é o loop de guerra: ataque os Alvos e defenda seu planeta. A dificuldade e a recompensa sobem com suas vitórias.</p>
  <div class="card">
    <h3>Zona de Guerra Infinita</h3>
    <p>Vitórias: <b>${S.endlessWins}</b> · Abates totais: <b>${G.fmt(S.stats.killed)}</b> · Defesas: <b>${S.stats.raidsHeld}</b></p>
    <p class="muted small">No <b>round clássico</b> e no <b>RUR</b>, essa guerra é contra comandantes de verdade.</p>
    <div class="row"><a class="btn small primary" data-act="misslink" data-link="rur" href="${esc(G.utm(G.LINKS.rur, "guerra"))}" target="_blank" rel="noopener">Jogar o RUR</a>
      <a class="btn small" data-act="misslink" data-link="round" href="${esc(G.utm(G.LINKS.round, "guerra"))}" target="_blank" rel="noopener">Round clássico</a></div>
  </div>
  ${G.alvosHtml()}
  ${G.guerraExtrasHtml()}`;
};

// Extras na aba Guerra: trilhas paralelas, diárias/semanais e conquistas que
// seguem valendo depois que a corrente acaba.
G.guerraExtrasHtml = () => {
  const tracks = (G.visibleTracks ? G.visibleTracks() : []).filter((t) => t.key !== "principal");
  if (!tracks.length) return "";
  const cur = G.ui.missTrack && tracks.some((t) => t.key === G.ui.missTrack) ? G.ui.missTrack : tracks[0].key;
  const bar = `<div class="mtracks">${tracks.map((t) => {
    const ready = G.trackReady(t.key);
    return `<button class="mtrack ${cur === t.key ? "on" : ""}" data-act="misstrack" data-track="${t.key}">${esc(t.name)}${ready ? `<em class="good">${ready}</em>` : ""}</button>`;
  }).join("")}</div>`;
  let body = "";
  if (cur === "diaria" || cur === "semanal") {
    const list = cur === "diaria" ? G.dailyMissionsToday() : G.weeklyMissions();
    body = `<p class="muted">Renovam em <b>${G.periodRenewIn(cur === "diaria" ? "daily" : "weekly")}</b>.</p>
      <ol class="mlist">${list.map((mi) => {
        const done = G.periodMissionDone(mi), claimed = G.periodMissionClaimed(mi);
        const right = claimed ? `<span class="tech-ok">✓ coletada</span>` : (done ? `<button class="btn primary small" data-act="claimperiod" data-id="${mi.id}">🎁 Coletar</button>` : `<button class="btn small" data-act="goto" data-tab="${(mi.guide && mi.guide.tab) || "comando"}">ir fazer</button>`);
        return `<li class="${claimed ? "done" : done ? "next" : ""}"><div class="mi-txt"><b>${esc(mi.title)}</b><small class="muted">${esc(mi.text || "")}</small>${claimed ? "" : G.missExtra(mi)}${G.rewardEmpty(mi.reward) ? "" : `<small class="mi-rw">${rewardHtml(mi.reward)}</small>`}</div><div class="mi-act">${right}</div></li>`;
      }).join("")}</ol>`;
  } else if (cur === "conquista") {
    const uniq = [...new Map(G.visibleMissions().filter((mi) => mi.track === "conquista").map((mi) => [mi.id, mi])).values()];
    const badges = (G.S.badges || []), m = G.mState();
    body = `<ol class="mlist">${uniq.map((mi) => {
      const got = badges.includes(mi.reward && mi.reward.badge) || !!m.claimed[mi.id];
      const right = got ? `<span class="tech-ok">🏅 conquistado</span>` : (G.missionReady(mi.id) ? `<button class="btn primary small" data-act="claim" data-id="${mi.id}">🎁 Coletar</button>` : `<span class="muted small">bloqueado</span>`);
      return G.missLi(mi, right);
    }).join("")}</ol>`;
  } else {
    const t = (G.TRACKS || []).find((x) => x.key === cur);
    body = `<p class="muted">${esc(t ? t.desc : "")}</p><ol class="mlist">${G.trackMissions(cur).map((mi) => G.missLi(mi)).join("")}</ol>`;
  }
  return `<div class="card extras"><h3>Extras</h3>${bar}<div class="mtrack-body">${body}</div></div>`;
};

G.views.relatorios = () => {
  const S = G.S;
  return `<h2>Relatórios de batalha</h2>
  ${S.reports.length ? `<div class="reports">${S.reports.map((r) => `<div class="report ${r.win ? "win" : "loss"} ${r.seen ? "" : "new"}" data-act="report" data-id="${r.id}">
    <span>T${r.tick}</span><b>${esc(r.title)}</b><small>Perdas: ${r.summary.lost} · Abatidos: ${r.summary.killed}</small></div>`).join("")}</div>` : `<p class="muted">Nenhuma batalha ainda.</p>`}`;
};

G.views.comandante = () => {
  const S = G.S, st = S.stats;
  return `<h2>Comandante</h2>
  <div class="grid2">
    <div class="card"><h3>${esc(S.name)}</h3>
      <p>${G.RACES[S.race].name} — ${G.RACES[S.race].tagline}</p>
      <p>Patente: <b>${G.rankName(S.level)}</b> (nível ${S.level}) — XP ${S.xp}/${G.xpNext(S.level)}</p>${bar(S.xp / G.xpNext(S.level), "xp")}
      <p>Campanha: ${Math.min(S.camp, G.campaignTotal())}/${G.campaignTotal()} missões${S.camp >= G.campaignTotal() ? ` · Vitórias na Zona Infinita: ${S.endlessWins}` : ""}</p>
    </div>
    <div class="card"><h3>Estatísticas</h3>
      <p>Vitórias: ${st.wins} · Derrotas: ${st.losses}</p>
      <p>Naves inimigas abatidas: ${G.fmt(st.killed)} · Naves perdidas: ${G.fmt(st.lost)}</p>
      <p>Naves construídas: ${G.fmt(st.built)}</p>
      <p>Ataques ao planeta: ${st.raidsHeld} defendidos · ${st.raidsLost} saqueados</p>
      <p>Ticks jogados: ${S.tick}</p>
    </div>
  </div>
  ${(S.badges && S.badges.length) ? `<div class="card"><h3>Emblemas <small class="muted">${S.badges.length}</small></h3>
    <div class="badges">${S.badges.map((b) => `<span class="badge-chip">🏅 ${esc(b)}</span>`).join("")}</div></div>` : ""}
  <div class="card"><h3>Save</h3>
    <p class="muted">O jogo salva sozinho a cada ação neste navegador. Para levar a outro aparelho ou guardar um backup, exporte o código.</p>
    <div class="row"><button class="btn" data-act="export">Exportar save</button><button class="btn ghost" data-act="title">Voltar ao menu</button></div>
  </div>`;
};

// ---------- modais ----------
G.modal = (html, cls = "") => {
  G.closeModal(true);
  const m = document.createElement("div");
  m.className = "modal-bg";
  m.innerHTML = `<div class="modal ${cls}">${html}</div>`;
  m.addEventListener("mousedown", (e) => { if (e.target === m) G.closeModal(); });
  document.body.appendChild(m);
  return m;
};
G.closeModal = (replacing) => {
  if (G.ui.viewer) { G.ui.viewer.stop(); G.ui.viewer = null; }
  document.querySelectorAll(".modal-bg").forEach((m) => m.remove());
  G.render();
  // [CTA RUR] se há um convite esperando (setor/patente), mostra assim que o jogador fecha o relatório
  if (replacing !== true && G.S) setTimeout(G.showPendingCta, 250);
};

G.openSend = (mission) => {
  const S = G.S, mods = G.raceMods();
  const ep = G.estimatePower(mission.faction, mission.diff, mission.boss);
  const f = G.FACTIONS[mission.faction];
  const traits = [f.disable && "PEM (paralisa suas naves, não destrói)", f.firstStrike && "atiram primeiro", f.stealth && "emboscada no 1º turno", f.assimilate && "assimilam naves", f.swarm && "enxame numeroso"].filter(Boolean);
  const m = G.modal(`
    <h2>${esc(mission.name)} ${mission.boss ? `<span class="boss">CHEFE</span>` : ""}</h2>
    <p>${esc(mission.text)}</p>
    <p class="muted">Inimigo: <b style="color:${f.color}">${f.name}</b> · Nível ${mission.diff} · poder estimado ~${G.fmt(ep)}${traits.length ? " · " + traits.join(", ") : ""}</p>
    <p>Recompensa: ${rewardHtml(mission.reward)} · Viagem: ${G.travelTime(mission.travel)} tick(s) para ir + ${G.travelTime(mission.travel)} para voltar (${2 * G.travelTime(mission.travel)} no total)</p>
    ${S.raid ? `<p class="muted small" style="color:var(--warn,#f0b84a)">⚠️ Ataque ao seu planeta em ${S.raid.left} tick(s). Deixe naves em casa para defender.</p>` : ""}
    <table class="ships send">${G.CLASSES.filter((c) => S.home[c] > 0).map((c) => `<tr><td><b>${G.shipName(S.race, c)}</b><small>${G.CLASS_NAME[c]}</small></td>
      <td>disponível ${G.fmt(S.home[c])}</td><td><input type="number" min="0" max="${S.home[c]}" value="${S.home[c]}" data-send="${c}"></td></tr>`).join("") || `<tr><td>Você não tem naves em casa. Construa no Estaleiro.</td></tr>`}</table>
    ${G.countShips(S.home) ? `<div class="row"><button class="btn small" id="send-all" type="button">Enviar tudo</button><button class="btn small ghost" id="send-keep" type="button">Deixar metade em casa</button></div>` : ""}
    <p id="send-odds"></p>
    <p class="muted small">Chance de vitória: <b class="bad">Suicida</b> / <b class="bad">Muito arriscado</b> → evite · <b class="warn">Equilibrado</b> → 50/50 · <b class="good">Favorável</b> / <b class="good">Esmagador</b> → vitória provável. Mais naves = mais poder.</p>
    <p class="muted small">Naves enviadas deixam o planeta sem essa defesa até voltarem.</p>
    <div class="row right"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn primary" id="send-go">Enviar frota</button></div>`);
  const read = () => {
    const ships = G.emptyShips();
    m.querySelectorAll("[data-send]").forEach((inp) => { ships[inp.dataset.send] = Math.max(0, Math.min(S.home[inp.dataset.send], Math.floor(+inp.value || 0))); });
    return ships;
  };
  const upd = () => {
    const p = G.power(read(), mods);
    const [o, oc] = odds(p, ep);
    // dica: quanto falta de poder pra ficar "Favorável" (r >= 1.4)
    const need = Math.ceil(ep * 1.4);
    const gap = need - p;
    const hint = (oc === "bad" && gap > 0)
      ? ` <span class="muted small">— faltam ~${G.fmt(gap)} de poder (construa mais naves no Estaleiro)</span>`
      : "";
    $("#send-odds", m).innerHTML = `Seu poder: <b>${G.fmt(p)}</b> vs ~${G.fmt(ep)} — <b class="${oc}">${o}</b>${hint}`;
  };
  const setAll = (frac) => {
    m.querySelectorAll("[data-send]").forEach((inp) => {
      const avail = S.home[inp.dataset.send];
      inp.value = frac >= 1 ? avail : Math.floor(avail * frac);
    });
    upd();
  };
  const bAll = $("#send-all", m); if (bAll) bAll.onclick = () => setAll(1);
  const bKeep = $("#send-keep", m); if (bKeep) bKeep.onclick = () => setAll(0.5);
  m.addEventListener("input", upd);
  upd();
  $("#send-go", m).onclick = () => {
    const ships = read();
    if (!G.countShips(ships)) return G.toast("Escolha pelo menos uma nave.", "warn");
    if (G.sendFleet(mission, ships)) { G.toast("Frota a caminho!", "good"); G.closeModal(); }
  };
};

G.openReport = (id) => {
  const r = G.S.reports.find((x) => x.id === id);
  if (!r) return;
  const firstView = !r.seen;
  r.seen = true;
  if (!G.S.flags) G.S.flags = {};
  G.S.flags.readReport = true; // missão "Leia o relatório"
  G.checkMissions();
  G.save();
  const s = r.summary, b = r.battle;
  const lootLine = s.loot && G.RES.some((k) => s.loot[k]) || (s.loot && s.loot.roids)
    ? G.RES.filter((k) => s.loot[k]).map((k) => `<span class="cost ${s.loot[k] < 0 ? "short" : ""}"><i class="res-dot ${k}"></i>${s.loot[k] > 0 ? "+" : ""}${G.fmt(s.loot[k])}</span>`).join(" ") + (s.loot.roids ? ` <span class="cost roid">${s.loot.roids > 0 ? "+" : ""}${s.loot.roids} roid(s)</span>` : "")
    : "—";
  // [CTA RUR] linha pós-vitória (só na 1ª vez que o relatório é aberto; o throttle é decidido no motor)
  const ctaLine = r.win && !s.defense && s.cta && firstView ? `
    <div class="cta-line">
      <span class="cta-ic">${G.ICON_RUR}</span>
      <span class="cta-txt">Seu planeta já domina a máquina. Que tal medir forças com comandantes de verdade?</span>
      <a class="btn small primary" href="${esc(G.utm(G.LINKS.rur, "pos-vitoria"))}" target="_blank" rel="noopener">Jogar o RUR (multiplayer ~100 min)</a>
    </div>` : "";
  // O título e o resultado só aparecem quando a batalha termina (onEnd).
  const m = G.modal(`
    <h2 id="rep-title" class="pending">Batalha em andamento…</h2>
    <canvas id="bcv" width="900" height="420"></canvas>
    <div class="row viewer-ctl"><button class="btn small on" data-v="1">1×</button><button class="btn small" data-v="2">2×</button><button class="btn small" data-v="4">4×</button><button class="btn small ghost" data-v="skip">Pular ⏭</button><button class="btn small ghost" data-v="replay" disabled>Rever</button></div>
    <div id="rep-result" class="rep-result hidden">
      <div class="grid2 rep">
        <div><h4 style="color:${b.A.color}">${esc(b.A.label)}</h4><p>Início: ${G.shipList(b.start.A, b.A.race)}</p>
          <p>Destruídas: ${G.shipList(b.res.A.destroyed, b.A.race)}</p>${G.countShips(b.res.A.disabled) ? `<p>Paralisadas: ${G.shipList(b.res.A.disabled, b.A.race)}</p>` : ""}</div>
        <div><h4 style="color:${b.B.color}">${esc(b.B.label)}</h4><p>Início: ${G.shipList(b.start.B, b.B.race)}</p>
          <p>Destruídas: ${G.shipList(b.res.B.destroyed, b.B.race)}</p>${G.countShips(b.res.B.disabled) ? `<p>Paralisadas: ${G.shipList(b.res.B.disabled, b.B.race)}</p>` : ""}</div>
      </div>
      <p>Espólio: ${lootLine}${!s.defense && r.win ? ` <small class="muted">(entregue quando a frota voltar)</small>` : ""}</p>
      ${s.lines.map((l) => `<p>${esc(l)}</p>`).join("")}
      ${ctaLine}
    </div>
    <div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`, "wide");
  const reveal = () => {
    const t = $("#rep-title", m), box = $("#rep-result", m);
    if (!t || !box) return;
    t.textContent = r.title; t.className = r.win ? "good" : "bad";
    box.classList.remove("hidden");
    const rb = m.querySelector('[data-v="replay"]'); if (rb) rb.disabled = false;
  };
  try {
    // em defesa de planeta o jogador é o lado "B" do combate
    const v = new G.Viewer($("#bcv", m), b, reveal, { player: s.defense ? "B" : "A" });
    G.ui.viewer = v;
    m.querySelectorAll("[data-v]").forEach((btn) => btn.onclick = () => {
      const k = btn.dataset.v;
      if (k === "skip") v.skip();
      else if (k === "replay") { v.restart(); }
      else {
        v.speed = +k;
        m.querySelectorAll("[data-v]").forEach((x) => x.classList.toggle("on", x === btn));
      }
    });
  } catch (e) { console.error(e); reveal(); } // se o canvas falhar, nunca esconde o resultado
};

G.openExport = () => {
  G.modal(`<h2>Exportar save</h2><p class="muted">Copie este código e guarde. Para restaurar, use "Importar save" na tela inicial.</p>
    <textarea readonly class="code">${G.exportSave()}</textarea>
    <div class="row right"><button class="btn primary" data-act="close">Fechar</button></div>`);
  $(".code").select();
};
G.openImport = () => {
  const m = G.modal(`<h2>Importar save</h2><textarea class="code" id="imp" placeholder="Cole o código aqui"></textarea>
    <label class="field">Salvar no espaço <select id="imp-slot"><option>1</option><option>2</option><option>3</option></select></label>
    <div class="row right"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn primary" id="imp-go">Importar</button></div>`);
  $("#imp-go", m).onclick = () => {
    const slot = +$("#imp-slot", m).value;
    if (G.slotInfo(slot) && !confirm(`O espaço ${slot} já tem uma carreira. Substituir?`)) return;
    try { G.importSave($("#imp", m).value, slot); G.closeModal(); G.showGame(); }
    catch (e) { G.toast("Código de save inválido.", "bad"); }
  };
};

// ---------- avançar ----------
G.doAdvance = (n) => {
  if (!G.S) return;
  let reports = [];
  for (let i = 0; i < n; i++) {
    reports = reports.concat(G.advance());
    if (reports.length || G.S.raid?.left === 3) break;
  }
  G.render();
  if (reports.length) {
    const r = reports[0];
    G.toast(r.title, r.win ? "good" : "bad");
    G.openReport(r.id);
  }
  G.afterAdvanceCta();
};
// CTA pós-avanço (setor conquistado / nova patente). Chamado pelo clock e pelo doAdvance.
G.afterAdvanceCta = () => {
  if (!G.S) return;
  G.S.sectorCtaPending = false; G.S.sectorCtaShown = true; G.S.campaignCtaShown = true; // fluxo antigo aposentado
  G.queueCta();
};

const CTA_SVG = (inner) => `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
// ícone: foguete/flecha em direção a outros jogadores
G.ICON_RUR = CTA_SVG('<path d="M12 2c3 2.4 4.6 5.6 4.6 9.2 0 2-.4 3.8-1.2 5.3H8.6c-.8-1.5-1.2-3.3-1.2-5.3C7.4 7.6 9 4.4 12 2z"/><circle cx="12" cy="9.5" r="1.6"/><path d="M8.6 16.5 5.5 19.5l.8-4.2M15.4 16.5l3.1 3-.8-4.2M12 18.5V22"/>');

// Decide se há convite grande pra mostrar agora (ou depois que o modal aberto for fechado).
G.queueCta = () => {
  const c = G.ctaState();
  if (!c.q.length) return;
  // no máximo 1 modal por vez: setor tem prioridade sobre patente; os demais pendentes são descartados
  const item = c.q.find((x) => x.k === "setor") || c.q[0];
  c.q = [];
  G.save();
  G.ui.pendingCta = item;
  if (!document.querySelector(".modal-bg")) setTimeout(G.showPendingCta, 450);
};
G.showPendingCta = () => {
  const it = G.ui.pendingCta;
  if (!it || document.querySelector(".modal-bg")) return;
  G.ui.pendingCta = null;
  G.openRurCta(it);
};

// Modal grande de convite ao RUR. it = {k:"setor", sector, last} | {k:"patente", rank}
G.openRurCta = (it) => {
  const setor = it.k === "setor";
  const kicker = setor ? "Setor conquistado" : "Nova patente";
  const title = setor ? `Setor "${esc(it.sector)}" sob seu controle` : `Promoção: você agora é ${esc(it.rank)}`;
  const extra = setor && it.last ? `<p class="muted">Você zerou a campanha. A Zona de Guerra Infinita continua aberta nos Contratos.</p>` : "";
  G.modal(`
    <div class="cta-modal">
      <div class="cta-big-ic">${G.ICON_RUR}</div>
      <div class="cta-kicker">${kicker}</div>
      <h2>${title}</h2>
      <p class="cta-lead">Aqui você treina contra a máquina. O verdadeiro Galactic War é contra comandantes de verdade.</p>
      <p class="muted">O <b>RUR</b> é o round rápido do multiplayer (~100 min): alianças, espionagem e guerra em tempo real, grátis no navegador. Seu planeta merece rivais à altura.</p>
      ${extra}
      <div class="row center">
        <a class="btn primary big" href="${esc(G.utm(G.LINKS.rur, setor ? "setor" : "patente"))}" target="_blank" rel="noopener">Jogar o RUR (multiplayer ~100 min)</a>
      </div>
      <div class="row center">
        <a class="btn" href="${esc(G.utm(G.LINKS.round, setor ? "setor" : "patente"))}" target="_blank" rel="noopener">Round clássico</a>
        <button class="btn ghost" data-act="close">Continuar a campanha</button>
      </div>
    </div>`);
};

// ---------- eventos ----------
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const a = el.dataset.act;
  const S = G.S;
  switch (a) {
    case "new": G.showNewGame(+el.dataset.slot); break;
    case "load": if (G.loadSlot(+el.dataset.slot)) G.showGame(); break;
    case "del":
      if (confirm("Apagar esta carreira para sempre? Isso não pode ser desfeito.")) { G.deleteSlot(+el.dataset.slot); G.showTitle(); }
      break;
    case "import": G.openImport(); break;
    case "export-menu": G.openExportMenu(); break;
    case "howto": G.openHowTo(); break;
    case "tabela": G.openUnitsTable(el.dataset.race); break;
    case "acct-save":
      if (G.openAccountModal) G.openAccountModal(() => {
        G.save();
        if (G.cloud) G.cloud.cloudSave().then(() => G.toast && G.toast("Progresso salvo na nuvem.", "good")).catch(() => {});
        G.openExitModal();
      });
      break;
    case "acct-login":
      if (G.openAccountModal) G.openAccountModal(() => { G.showTitle(); });
      break;
    case "cloud-pull":
      if (G.cloud) G.cloud.cloudLoad().then((r) => {
        if (!r || !r.parsed || !r.parsed.slots) { G.toast && G.toast("Nenhum progresso na nuvem ainda.", "warn"); return; }
        if (!confirm("Baixar o progresso salvo na nuvem? Isto substitui os espaços deste navegador pelos da sua conta.")) return;
        G.cloud.writeLocalSlots(r.parsed.slots);
        G.toast && G.toast("Progresso da nuvem carregado.", "good");
        G.showTitle();
      }).catch((e) => { G.toast && G.toast("Falha ao baixar: " + e.message, "bad"); });
      break;
    case "pause": G.togglePause(); break;
    case "exit": G.openExitModal(); break;
    case "exit-run": G.exitGame(false); break;
    case "exit-pause": G.exitGame(true); break;
    case "title": G.closeModal(); G.showTitle(); break;
    case "race": G.ui.newGame.setRace(el.dataset.race); break;
    case "start": {
      const name = ($("#cname").value || "").trim() || "Comandante";
      G.newGame(name, G.ui.newGame.race, G.ui.newGame.slot);
      G.ui.tab = "comando";
      G.showGame();
      break;
    }
    case "tab": G.goTab(el.dataset.tab); break;
    case "goto": {
      const tab = el.dataset.tab;
      if (tab === "missoes-camp") { G.ui.tab = "missoes"; G.render(); setTimeout(() => { const t = document.getElementById("missoes-camp"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30); break; }
      if (el.dataset.tech) G.ui.highlightTech = el.dataset.tech;
      G.goTab(tab);
      break;
    }
    case "claim": {
      if (G.claimMission(el.dataset.id)) {
        const mi = G.MISSION_BY_ID[el.dataset.id];
        G.toast(`🎁 ${mi ? mi.title : "Missão"} — recompensa coletada!`, "good");
        G.checkMissions();
        G.render();
      }
      break;
    }
    case "misslink": {
      if (!G.S.flags) G.S.flags = {};
      G.S.flags["clicked_" + el.dataset.link] = true;
      G.checkMissions(); G.save();
      setTimeout(G.render, 50); // deixa o link abrir primeiro
      break;
    }
    case "chaptertoggle": {
      const cap = +el.dataset.cap;
      G.ui.chapterOpen = G.ui.chapterOpen || {};
      G.ui.chapterOpen[cap] = !G.ui.chapterOpen[cap];
      G.render();
      break;
    }
    case "misstrack": G.ui.missTrack = el.dataset.track; G.render(); break;
    case "claimperiod": {
      if (G.claimPeriodMission && G.claimPeriodMission(el.dataset.id)) {
        const mi = G.MISSION_BY_ID[el.dataset.id];
        G.toast(`🎁 ${mi ? mi.title : "Missão"} — recompensa coletada!`, "good");
        G.render();
      }
      break;
    }
    case "honra": {
      if (G.setFlag) G.setFlag(el.dataset.flag);
      G.toast("Confirmado. Recompensa liberada!", "good");
      G.render();
      break;
    }
    case "roid": if (G.buyRoid(el.dataset.res)) G.toast(`+1 roid de ${G.RES_NAME[el.dataset.res]}`, "good"); G.checkMissions(); G.render(); break;
    case "research": {
      const t = G.TECH_BY_KEY[el.dataset.key];
      if (G.startResearch(el.dataset.key)) G.toast(t && t.kind === "building" ? "Construção iniciada" : "Pesquisa iniciada", "good");
      else G.toast("Não é possível iniciar agora.", "bad");
      G.checkMissions(); G.render();
      break;
    }
    case "techcat": {
      const k = el.dataset.cat;
      G.ui.techCollapsed[k] = !G.ui.techCollapsed[k];
      G.render();
      break;
    }
    case "max": $("#q-" + el.dataset.cls).value = Math.max(1, G.maxAffordable(el.dataset.cls)); break;
    case "build": {
      const n = +$("#q-" + el.dataset.cls).value;
      if (G.queueShips(el.dataset.cls, n)) { G.toast(`${n}× ${G.shipName(S.race, el.dataset.cls)} na fila`, "good"); G.checkMissions(); G.render(); }
      else G.toast("Recursos insuficientes.", "bad");
      break;
    }
    case "cancel": G.cancelBuild(+el.dataset.i); G.render(); break;
    case "mission-camp": { const m = G.missionFromCampaign(); if (m) G.openSend(m); break; }
    case "mission-contract": {
      const c = S.contracts.find((x) => x.id === +el.dataset.id);
      if (c) G.openSend({ kind: "contract", id: c.id, name: c.name, faction: c.faction, diff: c.diff, boss: false, travel: c.travel, reward: c.reward, text: c.text });
      break;
    }
    case "report": G.openReport(+el.dataset.id); break;
    case "export": G.openExport(); break;
    case "tut-next": G.closeModal(); G.openTutorial(+el.dataset.step + 1); break;
    case "tut-skip": G.S.tutorialDone = true; G.save(); G.closeModal(); break;
    case "takeover": G.heartbeatClaim(); G.hideTwoTabsNotice(); G.startClock(); break;
    case "close": G.closeModal(); break;
  }
});

// Tick é automático (tempo real): sem atalho de teclado para avançar.
// Ao voltar para uma aba que ficou esquecida aberta, trata como ausência: faz o
// catch-up SILENCIOSO e mostra o modal "Enquanto você estava fora" (em vez de abrir
// direto o relatório e empilhar toasts). Ausência curta: só retoma o relógio.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !G.S || !document.getElementById("t-next")) return;
  G.stopClock();
  G.heartbeatClaim(); // reivindica a posse ao voltar
  const away = G.absenceCatchUp();
  G.render();
  G.startClock();
  if (away) setTimeout(() => G.openAwayModal(away), 200);
});

// ---------- posse do save (evita tick em dobro com 2 abas abertas) ----------
// Heartbeat em localStorage: a aba dona escreve seu id + timestamp a cada 2 s. Uma
// 2ª aba vê a posse fresca de outra e para o próprio relógio (mostra aviso).
G.OWNER_KEY = "gwsolo_owner";
G.OWNER_TTL = 5000; // posse "fresca" por 5 s
G.tabId = G.tabId || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
G.ownerFresh = () => {
  try {
    const raw = localStorage.getItem(G.OWNER_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (Date.now() - o.t > G.OWNER_TTL) return null; // posse velha = aba morta
    return o;
  } catch { return null; }
};
G.isOwner = () => { const o = G.ownerFresh(); return !o || o.id === G.tabId; };
G.heartbeatClaim = () => {
  try { localStorage.setItem(G.OWNER_KEY, JSON.stringify({ id: G.tabId, t: Date.now() })); } catch {}
};
G._hb = null;
G.startHeartbeat = () => {
  if (G._hb) return;
  G.heartbeatClaim();
  G._hb = setInterval(() => { if (G.isOwner()) G.heartbeatClaim(); }, 2000);
};

window.addEventListener("DOMContentLoaded", G.showTitle);
// Libera a posse ao fechar a aba, pra outra assumir sem esperar o TTL.
window.addEventListener("beforeunload", () => {
  try { const o = G.ownerFresh(); if (o && o.id === G.tabId) localStorage.removeItem(G.OWNER_KEY); } catch {}
});


// ---------- pausar / sair ----------
// Pausado: o relógio para, não há catch-up offline e o save grava paused:true.
// Ao retomar, lastTickAt é reancorado pra não contar o tempo parado.
const _catchUpRaw = G.catchUp;
G.catchUp = (silent) => (G.S && G.S.paused ? [] : _catchUpRaw(silent));
const _msToNextRaw = G.msToNextTick;
G.msToNextTick = () => (G.S && G.S.paused ? G.TICK_MS - (G.S.pausedElapsed || 0) : _msToNextRaw());
G.setPaused = (on) => {
  const S = G.S; if (!S || !!S.paused === !!on) return;
  if (on) {
    _catchUpRaw(false); // fecha os ticks devidos até agora
    S.pausedElapsed = Math.max(0, (Date.now() - S.lastTickAt) % G.TICK_MS);
    S.paused = true; S.pausedAt = Date.now();
  } else {
    S.lastTickAt = Date.now() - (S.pausedElapsed || 0);
    S.paused = false; delete S.pausedElapsed; delete S.pausedAt;
  }
  G.save();
};
G.togglePause = () => {
  const on = !G.S.paused;
  G.setPaused(on);
  G.toast(on ? "Jogo pausado. O tempo parou." : "Jogo retomado. O tempo voltou a correr.", on ? "warn" : "good");
  G.render(); G.updateClockUI();
};
G.openExitModal = () => {
  const logged = G.cloud && G.cloud.isLogged();
  const acctLine = logged
    ? `<p class="muted small">Conta: <b>${G.cloud.getUser() || ""}</b> — seu progresso também é salvo na nuvem (continua em qualquer aparelho).</p>`
    : `<p class="muted small">Quer continuar em outro aparelho? <button class="btn small" data-act="acct-save">Salvar na nuvem (criar conta)</button></p>`;
  G.modal(`<div class="exit-modal">
    <h2>Sair do jogo</h2>
    <p class="muted">Seu progresso é salvo neste navegador. Como você quer deixar sua base?</p>
    <div class="exit-opts">
      <button class="btn primary exit-opt" data-act="exit-run"><b>Sair e deixar rodando (até 8h)</b><small>Sua base continua produzindo enquanto você está fora, por até 8 horas. Ataques ainda podem chegar.</small></button>
      <button class="btn exit-opt" data-act="exit-pause"><b>Sair pausado</b><small>Nada acontece até você voltar: nem produção, nem ataque.</small></button>
    </div>
    ${acctLine}
    <div class="row right"><button class="btn ghost" data-act="close">Continuar jogando</button></div>
  </div>`);
};
G.exitGame = (pause) => {
  if (!G.S) return;
  if (pause) G.setPaused(true);
  else if (G.S.paused) G.setPaused(false);
  else { _catchUpRaw(false); G.save(); }
  // Logado: garante o save na nuvem ao sair (sem esperar o debounce).
  if (G.cloud && G.cloud.isLogged()) G.cloud.cloudSave().catch(() => {});
  G.closeModal();
  G.showTitle();
  const msg = pause ? "Progresso salvo. Carreira pausada: nada acontece até você voltar."
    : "Progresso salvo. Sua base continua rodando por até 8h enquanto você está fora.";
  const box = document.querySelector(".title-screen.menu");
  if (box) { const d = document.createElement("div"); d.className = "menu-notice" + (pause ? " paused" : ""); d.setAttribute("role", "status"); d.textContent = msg; box.prepend(d); }
};
