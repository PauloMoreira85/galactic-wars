// ===== Visualizador de batalha 2D (canvas) =====
window.G = window.G || {};

G.Viewer = class {
  constructor(canvas, battle, onEnd) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.b = battle;
    this.onEnd = onEnd;
    this.speed = 1;
    this.round = -1; // -1 = apresentação
    this.t = 0;
    this.counts = { A: { ...battle.start.A }, B: { ...battle.start.B } };
    this.particles = [];
    this.bolts = [];
    this.stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));
    this.done = false;
    this.last = performance.now();
    this.running = true;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }
  stop() { this.running = false; }
  skip() {
    const last = this.b.rounds[this.b.rounds.length - 1];
    if (last) this.counts = { A: { ...last.after.A }, B: { ...last.after.B } };
    this.round = this.b.rounds.length;
    this.bolts = [];
    this.finish();
  }
  // Recomeça a animação do zero (botão "Rever").
  replay() {
    this.counts = { A: { ...this.b.start.A }, B: { ...this.b.start.B } };
    this.particles = [];
    this.bolts = [];
    this.round = -1;
    this.t = 0;
    this.done = false;
    this.last = performance.now();
    if (!this.running) { this.running = true; requestAnimationFrame(this.loop); }
  }
  finish() {
    if (this.done) return;
    this.done = true;
    if (this.onEnd) this.onEnd();
  }
  // posição de cada ícone de nave
  layout(side) {
    const W = this.cv.width, H = this.cv.height;
    const counts = this.counts[side];
    const classes = G.CLASSES.filter((c) => (this.b.start[side][c] || 0) > 0);
    const out = {};
    classes.forEach((c, ci) => {
      // caças na frente (perto do centro), naves grandes atrás
      const col = ci;
      const x = side === "A" ? W * 0.42 - col * W * 0.065 : W * 0.58 + col * W * 0.065;
      const shown = Math.min(counts[c] || 0, 8);
      const total = Math.min(this.b.start[side][c], 8);
      const gap = Math.min(42, (H - 120) / Math.max(total, 1));
      const y0 = H / 2 - ((total - 1) * gap) / 2 + 10;
      out[c] = { x, icons: Array.from({ length: shown }, (_, i) => ({ x: x + (i % 2 ? 8 : -8) * (side === "A" ? 1 : -1), y: y0 + i * gap })), n: counts[c] || 0, total };
    });
    return out;
  }
  sizeOf(c) { return 9 + G.CLASSES.indexOf(c) * 4; }
  drawShip(x, y, c, color, dir) {
    const ctx = this.ctx, s = this.sizeOf(c), i = G.CLASSES.indexOf(c);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (i <= 1) { ctx.moveTo(s, 0); ctx.lineTo(-s, -s * 0.7); ctx.lineTo(-s * 0.5, 0); ctx.lineTo(-s, s * 0.7); }
    else if (i <= 3) { ctx.moveTo(s, 0); ctx.lineTo(s * 0.2, -s * 0.5); ctx.lineTo(-s, -s * 0.5); ctx.lineTo(-s * 0.7, 0); ctx.lineTo(-s, s * 0.5); ctx.lineTo(s * 0.2, s * 0.5); }
    else { ctx.moveTo(s, 0); ctx.lineTo(s * 0.4, -s * 0.45); ctx.lineTo(-s * 0.3, -s * 0.6); ctx.lineTo(-s, -s * 0.35); ctx.lineTo(-s, s * 0.35); ctx.lineTo(-s * 0.3, s * 0.6); ctx.lineTo(s * 0.4, s * 0.45); }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // motor
    ctx.fillStyle = "rgba(255,180,80,.85)";
    ctx.fillRect(-s - 3 - Math.random() * 3, -1.5, 3, 3);
    ctx.restore();
  }
  boom(x, y, color, big) {
    for (let i = 0; i < (big ? 26 : 12); i++) {
      const a = Math.random() * Math.PI * 2, v = G.rand(20, big ? 120 : 70);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: G.rand(0.4, 0.9), max: 0.9, color: Math.random() < 0.5 ? color : "#ffd27a" });
    }
  }
  startRound() {
    const rd = this.b.rounds[this.round];
    if (!rd) return;
    const L = { A: this.layout("A"), B: this.layout("B") };
    // amostra até 36 disparos ponderados por dano
    const shots = rd.shots;
    const total = shots.reduce((t, s) => t + s.dmg, 0) || 1;
    const nb = Math.min(36, Math.max(4, shots.length * 3));
    this.bolts = [];
    for (let i = 0; i < nb; i++) {
      let r = Math.random() * total, sh = shots[0];
      for (const s of shots) { r -= s.dmg; if (r <= 0) { sh = s; break; } }
      if (!sh) break;
      const foe = sh.side === "A" ? "B" : "A";
      const from = L[sh.side][sh.from], to = L[foe][sh.to];
      if (!from || !to || !from.icons.length || !to.icons.length) continue;
      const a = G.pick(from.icons), b = G.pick(to.icons);
      const side = this.b[sh.side];
      this.bolts.push({ x0: a.x, y0: a.y, x1: b.x + G.rand(-6, 6), y1: b.y + G.rand(-6, 6), delay: Math.random() * 0.45, color: side.color, hit: false, big: G.CLASSES.indexOf(sh.from) >= 3 });
    }
  }
  endRound() {
    const rd = this.b.rounds[this.round];
    if (!rd) return;
    const before = { A: this.layout("A"), B: this.layout("B") };
    this.counts = { A: { ...rd.after.A }, B: { ...rd.after.B } };
    const after = { A: this.layout("A"), B: this.layout("B") };
    for (const side of ["A", "B"]) {
      for (const c in before[side]) {
        const lost = before[side][c].icons.slice(after[side][c].icons.length);
        lost.forEach((ic) => this.boom(ic.x, ic.y, this.b[side].color, G.CLASSES.indexOf(c) >= 3));
        if (before[side][c].n > after[side][c].n && !lost.length) {
          const ic = before[side][c].icons[0];
          if (ic) this.boom(ic.x, ic.y, this.b[side].color, false);
        }
      }
    }
  }
  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000) * this.speed;
    this.last = now;
    this.update(dt);
    this.draw();
    requestAnimationFrame(this.loop);
  }
  update(dt) {
    const ROUND = 1.6;
    if (!this.done) {
      this.t += dt;
      if (this.round === -1 && this.t > 1.0) { this.round = 0; this.t = 0; this.startRound(); }
      else if (this.round >= 0 && this.round < this.b.rounds.length && this.t > ROUND) {
        this.endRound();
        this.round++; this.t = 0;
        if (this.round < this.b.rounds.length) this.startRound();
        else this.bolts = [];
      } else if (this.round >= this.b.rounds.length && this.t > 0.8) this.finish();
    }
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
  }
  draw() {
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height;
    ctx.fillStyle = "#05060f";
    ctx.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      s.x -= 0.0002 * (s.z + 0.2);
      if (s.x < 0) s.x += 1;
      ctx.fillStyle = `rgba(200,210,255,${0.25 + s.z * 0.6})`;
      ctx.fillRect(s.x * W, s.y * H, s.z > 0.8 ? 2 : 1, s.z > 0.8 ? 2 : 1);
    }
    // títulos
    ctx.font = "bold 15px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.fillStyle = this.b.A.color; ctx.fillText(this.b.A.label, 14, 24);
    ctx.textAlign = "right"; ctx.fillStyle = this.b.B.color; ctx.fillText(this.b.B.label, W - 14, 24);
    ctx.textAlign = "center"; ctx.fillStyle = "#9aa3c7"; ctx.font = "13px system-ui, sans-serif";
    const rd = this.b.rounds[this.round];
    const label = this.round < 0 ? "Frotas em posição…" : this.round < this.b.rounds.length ? `Rodada ${this.round + 1} de ${this.b.rounds.length}` : "Fim da batalha";
    ctx.fillText(label, W / 2, 24);
    if (rd && rd.note) { ctx.fillStyle = "#ffd27a"; ctx.fillText(rd.note, W / 2, 44); }
    // naves
    for (const side of ["A", "B"]) {
      const L = this.layout(side);
      const dir = side === "A" ? 1 : -1;
      for (const c in L) {
        const col = L[c];
        col.icons.forEach((ic) => this.drawShip(ic.x, ic.y, c, this.b[side].color, dir));
        ctx.fillStyle = col.n > 0 ? "#dfe5ff" : "#55597a";
        ctx.font = "11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${G.shipName(this.b[side].race, c)}`, col.x, H - 30);
        ctx.font = "bold 12px system-ui, sans-serif";
        ctx.fillText(`×${G.fmt(col.n)}`, col.x, H - 14);
      }
    }
    // disparos
    if (this.round >= 0 && this.round < this.b.rounds.length) {
      for (const bo of this.bolts) {
        const p = (this.t - bo.delay) / 0.5;
        if (p < 0) continue;
        if (p >= 1) { if (!bo.hit) { bo.hit = true; this.particles.push({ x: bo.x1, y: bo.y1, vx: 0, vy: 0, life: 0.2, max: 0.2, color: "#fff" }); } continue; }
        const x = bo.x0 + (bo.x1 - bo.x0) * p, y = bo.y0 + (bo.y1 - bo.y0) * p;
        const tx = bo.x0 + (bo.x1 - bo.x0) * Math.max(0, p - 0.12), ty = bo.y0 + (bo.y1 - bo.y0) * Math.max(0, p - 0.12);
        ctx.strokeStyle = bo.color; ctx.lineWidth = bo.big ? 3 : 1.6;
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      }
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    if (this.done) {
      const w = this.b.winner;
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, H / 2 - 34, W, 60);
      ctx.font = "bold 26px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = w === "draw" ? "#ffd27a" : this.b[w].color;
      ctx.fillText(w === "draw" ? "Empate — as frotas recuam" : `${this.b[w].label} vence!`, W / 2, H / 2 + 5);
    }
  }
};
