// 😴 Ronco da Porca Véia: segure pra andar na ponta dos pés até a lavagem. Se ela acordar e te ver andando, volta pro começo.
// O sono dela segue a mesma semente pra todo mundo (todos veem ela acordar ao mesmo tempo).
import { drawFace, bigText } from './index.js';

export function create(ctx) {
  const me = ctx.players.find((p) => p.id === ctx.me);
  const rng = ctx.rng;
  const sched = []; let tt = 3.5; sched.push({ t0: 0, t1: tt, s: 'dorme' });
  while (tt < ctx.duration + 5) {
    sched.push({ t0: tt, t1: tt + 0.7, s: 'alerta' }); tt += 0.7; // parou de roncar: hora de soltar
    if (!(rng() < 0.22)) { const a = 1.4 + rng() * 1.8; sched.push({ t0: tt, t1: tt + a, s: 'acordada' }); tt += a; } // às vezes é alarme falso
    const d = 1.6 + rng() * 3.4; sched.push({ t0: tt, t1: tt + d, s: 'dorme' }); tt += d;
  }
  const at = (t) => sched.find((x) => t >= x.t0 && t < x.t1) || sched[sched.length - 1];
  const SPEED = 0.075, GRACE = 0.2;
  let pos = 0, caught = 0, done = false, doneT = 0, moving = false, flash = 0, step = 0;
  const score = () => done ? 10000 + Math.max(0, Math.round((ctx.duration - doneT) * 100)) : Math.round(Math.min(0.999, pos) * 1000);
  return {
    update(dt, t) {
      const st = at(t);
      if (caught > 0) caught -= dt;
      moving = ctx.input.hold && caught <= 0;
      if (moving) { pos += SPEED * dt; step += dt; }
      if (st.s === 'acordada' && t - st.t0 > GRACE && moving) { pos = 0; caught = 1.2; flash = 1; }
      flash = Math.max(0, flash - dt);
      if (pos >= 1 && !done) { pos = 1; done = true; doneT = t; ctx.finish(score()); }
      ctx.sendState({ p: +pos.toFixed(3), c: caught > 0 ? 1 : 0, lv: done ? '🏁' : Math.round(pos * 100) + '%' }, done);
    },
    score,
    draw(g, W, H, t) {
      const st = at(t);
      g.fillStyle = '#8a5a30'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#6b4226'; for (let y = 0; y < H; y += 46) g.fillRect(0, y, W, 4);
      // Porca Véia (desenhada aqui, não é skin) e o balde de lavagem
      const px = W * 0.86, py = H * 0.5, R = Math.min(W * 0.13, H * 0.22);
      const shake = st.s === 'alerta' ? Math.sin(t * 50) * 3 : 0;
      g.save(); g.translate(px + shake, py);
      g.fillStyle = '#f2a7b8'; g.beginPath(); g.ellipse(R * 0.3, 0, R * 1.1, R * 0.8, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(-R * 0.55, -R * 0.2, R * 0.62, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e88aa0'; g.beginPath(); g.moveTo(-R * 0.95, -R * 0.7); g.lineTo(-R * 0.7, -R * 1.15); g.lineTo(-R * 0.45, -R * 0.72); g.fill();
      g.beginPath(); g.moveTo(-R * 0.4, -R * 0.75); g.lineTo(-R * 0.15, -R * 1.1); g.lineTo(-R * 0.05, -R * 0.65); g.fill();
      g.fillStyle = '#e07890'; g.beginPath(); g.ellipse(-R * 1.08, -R * 0.1, R * 0.22, R * 0.17, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#7a2a3a'; g.beginPath(); g.arc(-R * 1.13, -R * 0.1, R * 0.04, 0, 7); g.arc(-R * 1.03, -R * 0.1, R * 0.04, 0, 7); g.fill();
      g.strokeStyle = '#3b2418'; g.lineWidth = 4; g.fillStyle = st.s === 'acordada' ? '#fff' : 'transparent';
      for (const ex of [-0.78, -0.48]) {
        if (st.s === 'dorme') { g.beginPath(); g.arc(R * ex, -R * 0.35, R * 0.09, 0.2, Math.PI - 0.2); g.stroke(); }
        else if (st.s === 'alerta') { g.beginPath(); g.moveTo(R * ex - R * 0.09, -R * 0.35); g.lineTo(R * ex + R * 0.09, -R * 0.35); g.stroke(); }
        else { g.beginPath(); g.arc(R * ex, -R * 0.35, R * 0.11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#d8261c'; g.beginPath(); g.arc(R * ex, -R * 0.35, R * 0.05, 0, 7); g.fill(); g.fillStyle = '#fff'; }
      }
      g.restore();
      g.fillStyle = '#9aa0a6'; g.beginPath(); g.moveTo(px - R * 1.45, py + R * 0.35); g.lineTo(px - R * 0.95, py + R * 0.35); g.lineTo(px - R * 1.02, py + R * 0.95); g.lineTo(px - R * 1.38, py + R * 0.95); g.fill();
      g.fillStyle = '#b5a04a'; g.beginPath(); g.ellipse(px - R * 1.2, py + R * 0.37, R * 0.25, R * 0.07, 0, 0, 7); g.fill();
      if (st.s === 'dorme') { for (let i = 0; i < 3; i++) { const k = ((t * 0.7 + i / 3) % 1); bigText(g, 'z', px - R * 0.4 + k * R * 0.8, py - R * (1 + k * 0.9), 18 + k * 22, '#fff', '#3b2418'); } }
      else if (st.s === 'alerta') bigText(g, '?!', px - R * 0.4, py - R * 1.3, 40, '#ffd23f');
      else { bigText(g, '👀 ACORDADA!', W / 2, H * 0.1, Math.min(42, W / 12), '#ff6f5a'); g.fillStyle = 'rgba(216,38,28,0.12)'; g.fillRect(0, 0, W, H); }
      // pistas
      const n = ctx.players.length, lane = Math.min(H * 0.1, (H * 0.72) / n), top = Math.max(H * 0.14, H * 0.52 - (lane * n) / 2);
      const x0 = W * 0.08, x1 = px - R * 1.5;
      g.strokeStyle = '#ffd23f'; g.setLineDash([8, 8]); g.lineWidth = 3; g.beginPath(); g.moveTo(x1, top - 10); g.lineTo(x1, top + lane * n); g.stroke(); g.setLineDash([]);
      ctx.players.forEach((p, i) => {
        const y = top + lane * (i + 0.5); const mine = p.id === ctx.me; const d = mine ? { p: pos, c: caught > 0 } : ctx.others.get(p.id) || { p: 0 };
        g.fillStyle = mine ? '#ffffff22' : '#00000018'; g.fillRect(x0 - 20, y - lane / 2 + 2, x1 - x0 + 40, lane - 4);
        const x = x0 + (x1 - x0) * Math.min(1, d.p || 0); const bob = mine && moving ? Math.abs(Math.sin(step * 12)) * 5 : 0;
        drawFace(g, p.img, x, y + lane * 0.1 - bob, lane * 0.95, d.c && Math.sin(t * 30) > 0 ? 0.4 : 1);
      });
      if (flash > 0) bigText(g, 'TE PEGUEI! Volta pro começo!', W / 2, H * 0.5, Math.min(40, W / 14), '#ffb4a8');
      if (done) bigText(g, `Chegou na lavagem! 🏁`, W / 2, H * 0.94, Math.min(34, W / 14));
      else bigText(g, moving ? 'andando na ponta dos pés…' : 'Segure pra andar · solte quando ela acordar', W / 2, H * 0.94, Math.min(24, W / 22), '#fff');
    },
  };
}
