// ===== Visualizador de batalha 2D (canvas) — v2 =====
// Só apresentação: lê os dados por rodada que o motor já gera (battle.rounds[].shots / .after).
// Não usa Math.random (PRNG próprio) → nunca interfere no resultado do jogo.
// Linha do tempo fixa: intro → N rodadas → desfecho (~7–10 s a 1×, não importa quantas rodadas).
window.G = window.G || {};

G.Viewer = class {
  // opts.player = "A" | "B": qual lado é o jogador (em defesa de planeta o jogador é o "B").
  constructor(canvas, battle, onEnd, opts = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.b = battle;
    this.onEnd = onEnd;
    this.player = opts.player || "A";
    this.speed = 1;
    this.running = true;
    this.last = null;
    this.seed = 1 + battle.rounds.length * 977 + G.CLASSES.reduce((t, c, i) => t + ((battle.start.A[c] || 0) * 31 + (battle.start.B[c] || 0) * 17) * (i + 1), 0);
    this.rnd = this.makeRng(this.seed);
    this.stars = Array.from({ length: 150 }, () => ({ x: this.rnd(), y: this.rnd(), z: this.rnd() }));
    this.C = { [this.player]: "#25d3ff", [this.player === "A" ? "B" : "A"]: "#e5338a" };
    this.build();
    this.reset();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  makeRng(a) { // mulberry32
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  stop() { this.running = false; }

  // ---------- linha do tempo ----------
  build() {
    const b = this.b, n = b.rounds.length, rnd = this.makeRng(this.seed + 7);
    const INTRO = 1.5, OUTRO = 1.8;
    const roundsTotal = n ? Math.min(7.2, Math.max(4.6, n * 2.1)) : 0;
    this.rd = n ? roundsTotal / n : 0;
    this.INTRO = INTRO;
    this.total = INTRO + roundsTotal + OUTRO;
    const ev = [];
    let prev = { A: { ...b.start.A }, B: { ...b.start.B } };
    b.rounds.forEach((r, i) => {
      const t0 = INTRO + i * this.rd;
      ev.push({ t: t0, type: "round", i });
      // disparos: amostra ponderada pelo dano real de cada (de → para)
      const shots = r.shots.filter((s) => s.dmg > 0);
      const tot = shots.reduce((t, s) => t + s.dmg, 0) || 1;
      const nb = shots.length ? Math.min(30, Math.max(8, Math.ceil(shots.length * 1.6))) : 0;
      for (let k = 0; k < nb; k++) {
        let x = rnd() * tot, sh = shots[0];
        for (const s of shots) { x -= s.dmg; if (x <= 0) { sh = s; break; } }
        ev.push({ t: t0 + this.rd * (0.04 + 0.6 * rnd()), type: "fire", side: sh.side, from: sh.from, to: sh.to });
      }
      // baixas: o que sumiu entre o "antes" e o "depois" desta rodada, espalhado no fim dela
      for (const side of ["A", "B"]) {
        for (const c of G.CLASSES) {
          const k = (prev[side][c] || 0) - (r.after[side][c] || 0);
          if (k <= 0) continue;
          const parts = Math.min(k, 6), base = Math.floor(k / parts);
          for (let p = 0; p < parts; p++) {
            const amt = base + (p < k - base * parts ? 1 : 0);
            ev.push({ t: t0 + this.rd * (0.36 + 0.58 * ((p + rnd() * 0.6) / parts)), type: "die", side, cls: c, amt });
          }
        }
      }
      prev = { A: { ...r.after.A }, B: { ...r.after.B } };
    });
    ev.sort((a, b2) => a.t - b2.t);
    this.events = ev;
    this.finalCounts = n ? { A: { ...b.rounds[n - 1].after.A }, B: { ...b.rounds[n - 1].after.B } } : { A: { ...b.start.A }, B: { ...b.start.B } };
    // formação fixa de cada lado
    this.form = { A: {}, B: {} };
    const W = this.cv.width, H = this.cv.height;
    for (const side of ["A", "B"]) {
      const dir = side === this.player ? 1 : -1;
      let x = W / 2 - dir * 70;
      const classes = G.CLASSES.filter((c) => (b.start[side][c] || 0) > 0);
      let prevS = 0;
      classes.forEach((c, ci) => {
        const d = this.dims(c);
        if (ci > 0) x -= dir * Math.max(prevS + d.s + 16, 54);
        else x -= dir * d.s * 0.4;
        const total = Math.min(d.cap, b.start[side][c]);
        const gap = Math.min(d.s * 2.2 + 8, 262 / Math.max(total, 1));
        const y0 = H / 2 + 14 - ((total - 1) * gap) / 2;
        const perm = Array.from({ length: total }, (_, i) => i);
        for (let i = total - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
        this.form[side][c] = { x, y0, gap, total, perm, s: d.s, dir };
        prevS = d.s;
      });
    }
  }
  dims(c) {
    const i = G.CLASSES.indexOf(c);
    return { s: [9, 12, 15, 19, 24, 32][i], cap: [8, 7, 6, 5, 4, 3][i] };
  }

  reset() {
    this.t = 0; this.idx = 0; this.round = -1; this.done = false;
    this.counts = { A: { ...this.b.start.A }, B: { ...this.b.start.B } };
    this.bolts = []; this.particles = []; this.rings = [];
    this.rnd = this.makeRng(this.seed + 99);
  }
  restart() { this.reset(); if (!this.running) { this.running = true; this.last = null; requestAnimationFrame(this.loop); } }
  skip() {
    if (this.done) return;
    this.counts = { A: { ...this.finalCounts.A }, B: { ...this.finalCounts.B } };
    this.round = this.b.rounds.length;
    this.idx = this.events.length;
    this.t = this.total;
    this.bolts = [];
    this.finish();
  }
  finish() {
    if (this.done) return;
    this.done = true;
    this.counts = { A: { ...this.finalCounts.A }, B: { ...this.finalCounts.B } };
    this.round = this.b.rounds.length;
    if (this.onEnd) { try { this.onEnd(); } catch (e) { console.error(e); } }
  }

  // ---------- geometria ----------
  shown(side, c) {
    const f = this.form[side][c], st = this.b.start[side][c] || 0, n = this.counts[side][c] || 0;
    if (!f || n <= 0) return 0;
    return Math.min(f.total, Math.max(1, Math.round((f.total * n) / st)));
  }
  iconPos(side, c, i) {
    const f = this.form[side][c];
    return { x: f.x + (i % 2 ? 7 : -7) * f.dir, y: f.y0 + i * f.gap };
  }
  visibleIcons(side, c) {
    const f = this.form[side][c], k = this.shown(side, c), out = [];
    if (!f) return out;
    for (let i = 0; i < f.total; i++) if (f.perm[i] < k) out.push(i);
    return out;
  }
  anyVisible(side) {
    const cs = Object.keys(this.form[side]).filter((c) => this.shown(side, c) > 0);
    return cs.length ? cs : null;
  }

  // ---------- eventos ----------
  run(ev) {
    if (ev.type === "round") { this.round = ev.i; return; }
    if (ev.type === "fire") {
      const foe = ev.side === "A" ? "B" : "A";
      let fc = ev.from, tc = ev.to;
      if (!this.shown(ev.side, fc)) { const o = this.anyVisible(ev.side); if (!o) return; fc = o[Math.floor(this.rnd() * o.length)]; }
      if (!this.shown(foe, tc)) { const o = this.anyVisible(foe); if (!o) return; tc = o[Math.floor(this.rnd() * o.length)]; }
      const vi = this.visibleIcons(ev.side, fc), vt = this.visibleIcons(foe, tc);
      if (!vi.length || !vt.length) return;
      const a = this.iconPos(ev.side, fc, vi[Math.floor(this.rnd() * vi.length)]);
      const t = this.iconPos(foe, tc, vt[Math.floor(this.rnd() * vt.length)]);
      const f = this.form[ev.side][fc];
      this.bolts.push({
        x0: a.x + f.dir * f.s, y0: a.y, x1: t.x + (this.rnd() - 0.5) * 8, y1: t.y + (this.rnd() - 0.5) * 8,
        t0: this.t, dur: 0.26 + this.rnd() * 0.14, color: this.C[ev.side], big: G.CLASSES.indexOf(fc) >= 3, hit: false,
      });
      return;
    }
    if (ev.type === "die") {
      const before = this.shown(ev.side, ev.cls);
      this.counts[ev.side][ev.cls] = Math.max(0, (this.counts[ev.side][ev.cls] || 0) - ev.amt);
      const after = this.shown(ev.side, ev.cls), f = this.form[ev.side][ev.cls];
      const big = G.CLASSES.indexOf(ev.cls) >= 3;
      let boomed = false;
      for (let i = 0; i < f.total; i++) {
        if (f.perm[i] >= after && f.perm[i] < before) { const p = this.iconPos(ev.side, ev.cls, i); this.boom(p.x, p.y, ev.side, big); boomed = true; }
      }
      if (!boomed && before > 0) { // baixa que não muda os ícones: explosão pequena em algum ícone vivo
        const v = this.visibleIcons(ev.side, ev.cls);
        if (v.length) { const p = this.iconPos(ev.side, ev.cls, v[Math.floor(this.rnd() * v.length)]); this.boom(p.x, p.y, ev.side, false); }
      }
    }
  }
  boom(x, y, side, big) {
    const n = big ? 26 : 12;
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2, v = 20 + this.rnd() * (big ? 110 : 65);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + this.rnd() * 0.5, max: 0.9, color: this.rnd() < 0.5 ? this.C[side] : "#ffd27a" });
    }
    this.rings.push({ x, y, t: 0, r: big ? 46 : 24, color: this.C[side] });
  }

  // ---------- loop ----------
  loop(now) {
    if (!this.running) return;
    if (this.last == null) this.last = now;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)) * this.speed;
    this.last = now;
    try { this.update(dt); this.draw(); } catch (e) { console.error(e); this.running = false; this.skipSafe(); return; }
    requestAnimationFrame(this.loop);
  }
  skipSafe() { try { this.skip(); } catch (e) { this.done = true; if (this.onEnd) this.onEnd(); } }
  update(dt) {
    if (!this.done) {
      this.t += dt;
      while (this.idx < this.events.length && this.events[this.idx].t <= this.t) this.run(this.events[this.idx++]);
      if (this.t >= this.total) this.finish();
    }
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 0.45);
    // laser que chegou: faísca + remove
    for (const bo of this.bolts) {
      if (!bo.hit && this.t - bo.t0 >= bo.dur) {
        bo.hit = true;
        this.particles.push({ x: bo.x1, y: bo.y1, vx: 0, vy: 0, life: 0.18, max: 0.18, color: "#ffffff" });
      }
    }
    this.bolts = this.bolts.filter((bo) => this.t - bo.t0 < bo.dur + 0.1);
  }

  // ---------- desenho ----------
  mix(hex, k) { // mistura a cor com o azul-marinho do fundo (silhueta escura com contorno vivo)
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const m = (v, base) => Math.round(base + (v - base) * k);
    return `rgb(${m(r, 10)},${m(g, 14)},${m(b, 32)})`;
  }
  drawShip(x, y, c, side, dir) {
    const ctx = this.ctx, s = this.dims(c).s, i = G.CLASSES.indexOf(c), col = this.C[side];
    const prof = G.Viewer.PROFILES[i];
    const bob = Math.sin(this.t * 2 + x * 0.05 + y * 0.03) * 1.2;
    // Arte do Grok (quando existir): sprite vista de cima, nariz em +x. Tamanho
    // proporcional a `s` (cap de dimensões por classe). Fallback = vetor abaixo.
    const img = G.shipSprite ? G.shipSprite(this.b[side].race, c) : null;
    if (img) {
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(dir, 1);
      // chama do motor (atrás do sprite)
      const fl0 = 0.7 + 0.3 * Math.sin(this.t * 40 + x + y);
      ctx.fillStyle = "rgba(255,170,70,.9)";
      const fy0 = i >= 3 ? [-0.3, 0.3] : [0];
      for (const yy of fy0) { ctx.beginPath(); ctx.moveTo(-s, yy * s - 2); ctx.lineTo(-s - (4 + i * 1.6) * fl0, yy * s); ctx.lineTo(-s, yy * s + 2); ctx.closePath(); ctx.fill(); }
      // largura ~2s; altura mantém a proporção da imagem; glow da cor do lado
      const w = s * 2, iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
      const h = w * (ih / iw);
      ctx.shadowColor = col; ctx.shadowBlur = 7;
      try { ctx.drawImage(img, -w / 2, -h / 2, w, h); } catch (e) {}
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(dir, 1); // nariz sempre na frente (+x), o lado inimigo é espelhado
    // chama do motor
    const fl = 0.7 + 0.3 * Math.sin(this.t * 40 + x + y);
    ctx.fillStyle = "rgba(255,170,70,.9)";
    const fy = i >= 3 ? [-0.3, 0.3] : [0];
    for (const yy of fy) { ctx.beginPath(); ctx.moveTo(-s, yy * s - 2); ctx.lineTo(-s - (4 + i * 1.6) * fl, yy * s); ctx.lineTo(-s, yy * s + 2); ctx.closePath(); ctx.fill(); }
    // casco
    ctx.beginPath();
    ctx.moveTo(s, 0);
    for (const [px, py] of prof) ctx.lineTo(px * s, py * s * 0.8);
    for (let k = prof.length - 1; k >= 0; k--) ctx.lineTo(prof[k][0] * s, -prof[k][1] * s * 0.8);
    ctx.closePath();
    ctx.shadowColor = col; ctx.shadowBlur = 8;
    ctx.fillStyle = this.mix(col, 0.38);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke();
    // detalhes: espinha central e cabine
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(s * 0.7, 0); ctx.lineTo(-s * 0.7, 0); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.8)";
    ctx.beginPath(); ctx.arc(s * 0.35, 0, Math.max(1.2, s * 0.08), 0, 7); ctx.fill();
    ctx.restore();
  }
  hp(side) {
    const w = (c) => G.SHIP[c].hull + G.SHIP[c].shield;
    let cur = 0, tot = 0;
    for (const c of G.CLASSES) { cur += (this.counts[side][c] || 0) * w(c); tot += (this.b.start[side][c] || 0) * w(c); }
    return tot ? cur / tot : 0;
  }
  draw() {
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height, b = this.b;
    ctx.fillStyle = "#05060f"; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "rgba(37,211,255,.07)"); g.addColorStop(0.5, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(229,51,138,.08)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      const x = (((s.x - this.t * 0.012 * (s.z + 0.2)) % 1) + 1) % 1;
      ctx.fillStyle = `rgba(200,210,255,${0.25 + s.z * 0.6})`;
      ctx.fillRect(x * W, s.y * H, s.z > 0.8 ? 2 : 1, s.z > 0.8 ? 2 : 1);
    }
    // HUD: nomes, barras de HP e contador de rodada
    const n = b.rounds.length;
    for (const side of ["A", "B"]) {
      const left = side === this.player, x0 = left ? 14 : W - 14 - 250, col = this.C[side];
      ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = left ? "left" : "right"; ctx.fillStyle = col;
      ctx.fillText(b[side].label, left ? 14 : W - 14, 24);
      const p = this.hp(side);
      ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(x0, 33, 250, 9);
      ctx.fillStyle = col; ctx.fillRect(left ? x0 : x0 + 250 * (1 - p), 33, 250 * p, 9);
      ctx.font = "11px system-ui, sans-serif"; ctx.fillStyle = "#9aa3c7";
      ctx.fillText(`Casco ${Math.round(p * 100)}%`, left ? 14 : W - 14, 56);
    }
    ctx.textAlign = "center"; ctx.font = "bold 14px system-ui, sans-serif"; ctx.fillStyle = "#dfe5ff";
    const rn = this.round;
    ctx.fillText(this.done ? "Fim da batalha" : rn < 0 ? "Frotas em posição…" : `Rodada ${Math.min(rn + 1, n)} / ${n}`, W / 2, 24);
    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#9aa3c7";
    if (!this.done) ctx.fillText("Batalha em andamento…", W / 2, 42);
    const rd = b.rounds[rn];
    if (rd && rd.note && !this.done) { ctx.fillStyle = "#ffd27a"; ctx.fillText(rd.note, W / 2, 60); }
    // naves + legendas
    for (const side of ["A", "B"]) {
      const dir = side === this.player ? 1 : -1;
      for (const c in this.form[side]) {
        const f = this.form[side][c], k = this.shown(side, c), vis = this.visibleIcons(side, c);
        for (const i of vis) { const p = this.iconPos(side, c, i); this.drawShip(p.x, p.y, c, side, dir); }
        const cn = this.counts[side][c] || 0;
        ctx.textAlign = "center"; ctx.font = "11px system-ui, sans-serif"; ctx.fillStyle = cn > 0 ? "#dfe5ff" : "#55597a";
        ctx.fillText(G.shipName(b[side].race, c), f.x, H - 30);
        ctx.font = "bold 12px system-ui, sans-serif"; ctx.fillText(`×${G.fmt(cn)}`, f.x, H - 14);
      }
    }
    // lasers
    for (const bo of this.bolts) {
      const p = (this.t - bo.t0) / bo.dur;
      if (p < 0 || p >= 1) continue;
      const q = (k) => [bo.x0 + (bo.x1 - bo.x0) * k, bo.y0 + (bo.y1 - bo.y0) * k];
      const [x, y] = q(p), [tx, ty] = q(Math.max(0, p - 0.22));
      ctx.save();
      ctx.shadowColor = bo.color; ctx.shadowBlur = 10;
      ctx.strokeStyle = bo.color; ctx.lineWidth = bo.big ? 3 : 1.8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = bo.big ? 1.2 : 0.8;
      ctx.beginPath(); ctx.moveTo(tx + (x - tx) * 0.5, ty + (y - ty) * 0.5); ctx.lineTo(x, y); ctx.stroke();
      ctx.restore();
    }
    // explosões
    for (const r of this.rings) {
      const k = r.t / 0.45;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * k + 3, 0, 7); ctx.stroke();
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    if (this.done) {
      const w = b.winner;
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, H / 2 - 34, W, 60);
      ctx.font = "bold 26px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = w === "draw" ? "#ffd27a" : this.C[w];
      ctx.fillText(w === "draw" ? "Empate — as frotas recuam" : `${b[w].label} vence!`, W / 2, H / 2 + 5);
    }
  }
};

// silhuetas por classe (meio-perfil, nariz em +x): caça → nave-mãe
G.Viewer.PROFILES = [
    [[-0.8, -0.55], [-0.4, -0.12]],
    [[0.2, -0.33], [-0.9, -0.8], [-0.65, -0.15]],
    [[0.5, -0.3], [-0.1, -0.35], [-0.45, -0.95], [-0.95, -0.95], [-0.75, -0.3], [-1, -0.22]],
    [[0.65, -0.26], [-0.2, -0.3], [-0.35, -0.75], [-0.8, -0.75], [-0.75, -0.32], [-1, -0.3]],
    [[0.75, -0.24], [0.25, -0.32], [0.05, -0.78], [-0.45, -0.8], [-0.6, -0.4], [-1, -0.42]],
    [[0.8, -0.32], [0.35, -0.5], [0.15, -1], [-0.35, -1], [-0.5, -0.6], [-1, -0.55]],
];
