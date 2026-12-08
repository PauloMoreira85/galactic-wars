// ===== Combate narrado + Mercado Negro =====
// Carregado DEPOIS de ui-fiel.js. Só apresentação e uma tela nova: não muda o motor de combate,
// os resultados, o balanceamento nem o formato do save.
window.G = window.G || {};
(() => {
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------------------------------------
// 1) Combate narrado, rodada por rodada
// ---------------------------------------------------------------------------------------------
// A ordem das linhas é a do log do motor (G._oneRound): iniciativa menor primeiro e, no empate,
// a defesa atira antes. É a mesma ordem de combat.ts do original. Cada nave/tipo vira UMA linha
// por rodada (agregada por alvo), então batalha grande não vira lista infinita.
const plural = (n, one, many) => (n === 1 ? one : many);
const MAX_ALVOS_TXT = 4;
G.narrate = (b) => {
  const rounds = [];
  b.rounds.forEach((r, i) => {
    const lines = [];
    for (const e of r.log || []) {
      const last = lines[lines.length - 1];
      if (last && last.side === e.side && last.ship === e.ship) last.fx.push(e);
      else lines.push({ side: e.side === "a" ? "A" : "B", ship: e.ship, count: e.count, fx: [e] });
    }
    rounds.push({ i, note: r.note || "", lines });
  });
  return rounds;
};
G.narrateText = (ln) => {
  const n = ln.count;
  const head = `${G.fmt(n)} ${ln.ship} ${plural(n, "ataca", "atacam")}`;
  const parts = [];
  let extra = "";
  const fx = ln.fx.filter((e) => (e.amount || 0) > 0).sort((a, b) => b.amount - a.amount);
  for (const e of fx.slice(0, MAX_ALVOS_TXT)) {
    if (e.action === "pem") parts.push(`${G.fmt(e.amount)} ${e.target} ${plural(e.amount, "paralisada", "paralisadas")}`);
    else if (e.action === "assim") parts.push(`${G.fmt(e.amount)} ${e.target} ${plural(e.amount, "destruída", "destruídas")}${e.assimilated > 0 ? ` (${G.fmt(e.assimilated)} assimilada${e.assimilated === 1 ? "" : "s"})` : ""}`);
    else parts.push(`${G.fmt(e.amount)} ${e.target} ${plural(e.amount, "destruída", "destruídas")}`);
  }
  if (fx.length > MAX_ALVOS_TXT) parts.push(`mais ${fx.length - MAX_ALVOS_TXT} tipo${fx.length - MAX_ALVOS_TXT === 1 ? "" : "s"}`);
  const cost = ln.fx.reduce((s, e) => s + (e.assimCost || 0), 0);
  if (cost > 0) extra = ` · perde ${G.fmt(cost)} ${ln.ship} na assimilação`;
  return `${head}: ${parts.length ? parts.join(", ") : "sem baixas"}${extra}`;
};

const Base = G.Viewer;
G.Viewer = class NarratedViewer extends Base {
  constructor(canvas, battle, onEnd, opts = {}) {
    super(canvas, battle, onEnd, opts);
    this.paused = false;
    this.mountPanel();
  }

  // ---------- linha do tempo: um evento por linha narrada, com tiros e baixas sincronizados ----------
  build() {
    const b = this.b, n = b.rounds.length, rnd = this.makeRng(this.seed + 7);
    this.nar = G.narrate(b);
    const totalLines = Math.max(1, this.nar.reduce((s, r) => s + Math.max(1, r.lines.length), 0));
    // atraso por linha: 0,8 s em batalha curta, até 0,12 s em batalha enorme (duração total limitada)
    const d = Math.max(0.12, Math.min(0.8, 30 / totalLines));
    this.lineDelay = d;
    const INTRO = 1.0, OUTRO = 1.6;
    this.INTRO = INTRO;
    const ev = [];
    let t = INTRO;
    this.nar.forEach((R, i) => {
      ev.push({ t, type: "round", i });
      t += 0.35;
      R.lines.forEach((ln, j) => {
        ev.push({ t, type: "line", i, j });
        for (const e of ln.fx) {
          if ((e.amount || 0) <= 0) continue;
          const nb = Math.max(2, Math.min(9, 1 + Math.ceil(Math.log2(1 + e.amount))));
          for (let k = 0; k < nb; k++) ev.push({ t: t + d * (0.04 + 0.5 * (k / nb) + 0.05 * rnd()), type: "fire", side: ln.side, from: ln.ship, to: e.target });
          if (e.action === "pem") continue; // paralisar não remove nave da contagem
          ev.push({ t: t + d * 0.62, type: "die", side: ln.side === "A" ? "B" : "A", cls: e.target, amt: e.amount });
          if (e.assimCost > 0) ev.push({ t: t + d * 0.7, type: "die", side: ln.side, cls: ln.ship, amt: e.assimCost });
        }
        ev.push({ t, type: "flash", side: ln.side, cls: ln.ship, until: t + Math.max(0.3, d) });
        t += d;
      });
      if (!R.lines.length) t += 0.5;
      ev.push({ t: t + 0.1, type: "roundEnd", i });
      t += 0.55;
    });
    ev.sort((x, y) => x.t - y.t);
    this.events = ev;
    this.total = t + OUTRO;
    this.rd = n ? (this.total - INTRO - OUTRO) / n : 0;
    this.finalCounts = n ? { A: { ...b.rounds[n - 1].after.A }, B: { ...b.rounds[n - 1].after.B } } : { A: { ...b.start.A }, B: { ...b.start.B } };
    // formação fixa de cada lado (igual ao visualizador original)
    this.form = { A: {}, B: {} };
    const W = this.cv.width, H = this.cv.height;
    for (const side of ["A", "B"]) {
      const dir = side === this.player ? 1 : -1;
      let x = W / 2 - dir * 70;
      const classes = this.types.filter((c) => (b.start[side][c] || 0) > 0);
      let prevS = 0;
      classes.forEach((c, ci) => {
        const dm = this.dims(c);
        if (ci > 0) x -= dir * Math.max(prevS + dm.s + 10, 52);
        else x -= dir * dm.s * 0.4;
        const total = Math.min(dm.cap, b.start[side][c]);
        const gap = Math.min(dm.s * 2.2 + 8, 262 / Math.max(total, 1));
        const y0 = H / 2 + 14 - ((total - 1) * gap) / 2;
        const perm = Array.from({ length: total }, (_, q) => q);
        for (let q = total - 1; q > 0; q--) { const w = Math.floor(rnd() * (q + 1)); [perm[q], perm[w]] = [perm[w], perm[q]]; }
        this.form[side][c] = { x, y0, gap, total, perm, s: dm.s, dir };
        prevS = dm.s;
      });
    }
  }

  // ---------- painel: contagem por lado + narração ----------
  mountPanel() {
    const cv = this.cv, m = cv.closest(".modal");
    if (!m || m.querySelector(".nv-feed")) return;
    const wrap = document.createElement("div");
    wrap.className = "nv-wrap";
    wrap.innerHTML = `<div class="nv-counts"></div><div class="nv-feed" role="log" aria-live="polite"></div>`;
    cv.insertAdjacentElement("afterend", wrap);
    this.elCounts = wrap.querySelector(".nv-counts");
    this.elFeed = wrap.querySelector(".nv-feed");
    const ctl = m.querySelector(".viewer-ctl");
    if (ctl) {
      const pb = document.createElement("button");
      pb.className = "btn small ghost nv-pause"; pb.textContent = "Pausar"; pb.dataset.nv = "pause";
      pb.onclick = () => this.setPaused(!this.paused);
      const skip = ctl.querySelector('[data-v="skip"]');
      ctl.insertBefore(pb, skip || null);
      this.btnPause = pb;
      // clicar numa velocidade retoma se estiver pausado
      ctl.querySelectorAll('[data-v="1"],[data-v="2"],[data-v="4"]').forEach((bt) => bt.addEventListener("click", () => { if (this.paused) this.setPaused(false); }));
    }
    this.clearFeed();
    this.updateCounts();
  }
  setPaused(p) {
    this.paused = !!p && !this.done;
    if (this.btnPause) { this.btnPause.textContent = this.paused ? "Retomar" : "Pausar"; this.btnPause.classList.toggle("on", this.paused); }
  }
  clearFeed() { if (this.elFeed) this.elFeed.innerHTML = ""; this.flash = null; }
  feedAdd(html, cls = "") {
    if (!this.elFeed) return;
    const p = document.createElement("p");
    p.className = "nv-line " + cls; p.innerHTML = html;
    this.elFeed.appendChild(p);
    this.elFeed.scrollTop = this.elFeed.scrollHeight;
    return p;
  }
  sideSpan(side) { return `<b class="nv-side" style="color:${this.C[side]}">${esc(this.b[side].label)}</b>`; }
  updateCounts() {
    if (!this.elCounts) return;
    const col = (side) => {
      const names = Object.keys({ ...this.b.start[side], ...this.counts[side] }).filter((c) => (this.b.start[side][c] || 0) > 0 || (this.counts[side][c] || 0) > 0);
      const tot = names.reduce((s, c) => s + (this.counts[side][c] || 0), 0);
      return `<div class="nv-col ${side === this.player ? "left" : "right"}" style="--c:${this.C[side]}"><div class="nv-h"><b>${esc(this.b[side].label)}</b><span>${G.fmt(tot)} naves</span></div>
        <div class="nv-chips">${names.map((c) => { const k = this.counts[side][c] || 0; return `<span class="nv-chip ${k <= 0 ? "dead" : ""}">${esc(c)} <b>${G.fmt(k)}</b>/${G.fmt(this.b.start[side][c] || 0)}</span>`; }).join("")}</div></div>`;
    };
    const L = this.player, R = L === "A" ? "B" : "A";
    this.elCounts.innerHTML = col(L) + col(R);
  }

  // ---------- eventos ----------
  run(ev) {
    switch (ev.type) {
      case "round": {
        this.round = ev.i;
        const R = this.nar[ev.i];
        this.feedAdd(`Rodada ${ev.i + 1} de ${this.nar.length}${R && R.lines.length ? "" : " - nenhuma nave tem alvo"}`, "nv-round");
        return;
      }
      case "line": {
        const ln = this.nar[ev.i].lines[ev.j];
        this.feedAdd(`${this.sideSpan(ln.side)} ${esc(G.narrateText(ln))}`, "nv-act");
        return;
      }
      case "flash": if (!this.skipping) this.flash = { side: ev.side, cls: ev.cls, until: ev.until }; return;
      case "roundEnd": {
        const r = this.b.rounds[ev.i];
        this.counts = { A: { ...r.after.A }, B: { ...r.after.B } }; // fecha a rodada no valor oficial
        const n = G.umap.total(r.after.A), m2 = G.umap.total(r.after.B);
        this.feedAdd(`Fim da rodada ${ev.i + 1}: ${esc(this.b.A.label)} ${G.fmt(n)} naves, ${esc(this.b.B.label)} ${G.fmt(m2)} naves.${r.note ? " " + esc(r.note) : ""}`, "nv-end");
        this.updateCounts();
        return;
      }
      case "die": super.run(ev); this.updateCounts(); return;
      default: super.run(ev);
    }
  }
  reset() {
    super.reset();
    this.clearFeed(); this.skipping = false;
    if (this.btnPause) this.setPaused(false);
    this.updateCounts();
  }
  skip() {
    if (this.done) return;
    this.skipping = true;
    for (; this.idx < this.events.length; this.idx++) {
      const e = this.events[this.idx];
      if (e.type === "round" || e.type === "line" || e.type === "roundEnd") this.run(e);
    }
    this.paused = false;
    super.skip();
  }
  finish() {
    if (this.done) return;
    super.finish();
    const w = this.b.winner;
    this.feedAdd(w === "draw" ? "Fim do combate: sem vencedor." : `Fim do combate: ${esc(this.b[w].label)} vence.`, "nv-final");
    this.updateCounts();
    if (this.btnPause) { this.btnPause.textContent = "Pausar"; this.btnPause.disabled = true; }
  }
  restart() { if (this.btnPause) { this.btnPause.disabled = false; } super.restart(); }

  // ---------- laço: pausa e realce da nave que atira ----------
  loop(now) {
    if (this.running && this.paused) {
      this.last = now;
      try { this.draw(); } catch (e) { /* ignora */ }
      requestAnimationFrame(this.loop);
      return;
    }
    super.loop(now);
  }
  draw() {
    super.draw();
    const ctx = this.ctx;
    const fl = this.flash;
    if (fl && this.t <= fl.until && this.form[fl.side] && this.form[fl.side][fl.cls]) {
      const f = this.form[fl.side][fl.cls];
      const k = 0.5 + 0.5 * Math.sin(this.t * 14);
      ctx.save();
      ctx.strokeStyle = this.C[fl.side]; ctx.lineWidth = 2; ctx.globalAlpha = 0.35 + 0.5 * k;
      for (const i of this.visibleIcons(fl.side, fl.cls)) {
        const p = this.iconPos(fl.side, fl.cls, i);
        ctx.beginPath(); ctx.arc(p.x, p.y, f.s + 6 + 3 * k, 0, 7); ctx.stroke();
      }
      ctx.restore();
    }
    if (this.paused) {
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
      ctx.font = "bold 22px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#ffd27a";
      ctx.fillText("PAUSADO", this.cv.width / 2, this.cv.height - 60);
    }
  }
};

// ---------------------------------------------------------------------------------------------
// 2) Mercado Negro (igual ao original: /market/trade, taxa fixa de 25%, sempre disponível)
// ---------------------------------------------------------------------------------------------
G.MARKET_FEE = 0.25;
G.bmReceive = (amount) => Math.floor(Math.max(0, Math.floor(amount || 0)) * (1 - G.MARKET_FEE));
G.blackMarketTrade = (from, to, amount) => {
  const S = G.S;
  amount = Math.floor(+amount || 0);
  if (!S || !G.RES.includes(from) || !G.RES.includes(to)) return { ok: false, msg: "Pedido inválido." };
  if (from === to) return { ok: false, msg: "Escolha recursos diferentes." };
  if (amount < 1) return { ok: false, msg: "Informe uma quantidade." };
  if (S.res[from] < amount) return { ok: false, msg: "Recurso insuficiente para a troca." };
  const received = G.bmReceive(amount);
  if (received < 1) return { ok: false, msg: "Quantidade muito baixa para a taxa." };
  S.res[from] -= amount;
  S.res[to] = Math.min(G.RESOURCE_CAP, S.res[to] + received);
  G.save();
  return { ok: true, received, msg: `Troca feita: ${G.fmt(amount)} ${G.RES_NAME[from]} por ${G.fmt(received)} ${G.RES_NAME[to]}.` };
};
G.ui = G.ui || {};
const bmState = () => {
  const u = G.ui.bm || (G.ui.bm = { from: "metalium", to: "carbonum", amount: "" });
  if (u.from === u.to) u.to = G.RES.find((r) => r !== u.from);
  return u;
};
G.bmCard = () => {
  const u = bmState(), S = G.S;
  const opt = (sel) => G.RES.map((r) => `<option value="${r}" ${r === sel ? "selected" : ""}>${G.RES_NAME[r]}</option>`).join("");
  return `<div class="card bm-card" id="bm-card">
    <h3>Mercado Negro</h3>
    <p class="muted small">Troca qualquer recurso por outro, sempre disponível. Taxa fixa de ${Math.round(G.MARKET_FEE * 100)}%: você recebe 75% do que der (1.000 viram 750). A parte da taxa se perde.</p>
    <div class="bm-row">
      <label class="field">Dar <select id="bm-from">${opt(u.from)}</select></label>
      <label class="field">Receber <select id="bm-to">${opt(u.to)}</select></label>
      <label class="field">Quantidade <span class="bm-amt"><input type="number" min="1" step="1" id="bm-amount" value="${esc(u.amount)}" placeholder="0"><button class="btn small" type="button" id="bm-max">Máx</button></span></label>
    </div>
    <p class="bm-prev" id="bm-prev"></p>
    <div class="row"><button class="btn primary" type="button" id="bm-go">Trocar</button></div>
  </div>`;
};
G.bmPreview = () => {
  const u = bmState(), S = G.S, p = document.getElementById("bm-prev"), go = document.getElementById("bm-go");
  if (!p || !S) return;
  const amt = Math.floor(+u.amount || 0), rec = G.bmReceive(amt);
  let msg, ok = true;
  if (amt < 1) { msg = `Você tem ${G.fmt(S.res[u.from])} de ${G.RES_NAME[u.from]}. Informe a quantidade.`; ok = false; }
  else if (amt > S.res[u.from]) { msg = `Você só tem ${G.fmt(S.res[u.from])} de ${G.RES_NAME[u.from]}.`; ok = false; }
  else if (rec < 1) { msg = "Quantidade muito baixa para a taxa."; ok = false; }
  else msg = `Você recebe <b>${G.fmt(rec)}</b> de ${G.RES_NAME[u.to]} (taxa de ${G.fmt(amt - rec)}).`;
  p.innerHTML = msg; p.classList.toggle("bad", !ok && amt > S.res[u.from]);
  if (go) go.disabled = !ok;
};
// acrescenta o Mercado Negro na aba Recursos
{
  const base = G.views.planeta;
  G.views.planeta = () => base() + G.bmCard();
  const r0 = G.render;
  G.render = (...a) => { const r = r0(...a); if (G.ui.tab === "planeta") G.bmPreview(); return r; };
}
document.addEventListener("input", (e) => {
  if (!G.S || !e.target || e.target.id !== "bm-amount") return;
  bmState().amount = e.target.value; G.bmPreview();
});
document.addEventListener("change", (e) => {
  if (!G.S || !e.target || (e.target.id !== "bm-from" && e.target.id !== "bm-to")) return;
  const u = bmState();
  if (e.target.id === "bm-from") u.from = e.target.value; else u.to = e.target.value;
  if (u.from === u.to) { if (e.target.id === "bm-from") u.to = G.RES.find((r) => r !== u.from); else u.from = G.RES.find((r) => r !== u.to); }
  G.render();
});
document.addEventListener("click", (e) => {
  const el = e.target.closest && e.target.closest("#bm-max,#bm-go");
  if (!el || !G.S) return;
  const u = bmState();
  if (el.id === "bm-max") { u.amount = String(Math.max(0, Math.floor(G.S.res[u.from]))); const i = document.getElementById("bm-amount"); if (i) i.value = u.amount; G.bmPreview(); return; }
  const r = G.blackMarketTrade(u.from, u.to, u.amount);
  G.toast(r.msg, r.ok ? "good" : "bad");
  if (r.ok) { u.amount = ""; G.checkMissions && G.checkMissions(); G.render(); }
});
})();
