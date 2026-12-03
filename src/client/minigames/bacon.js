// 🥓 Bacon Equilibrista: a torre de bacon fica em pé na mão do Docão (pêndulo invertido). Mexa a mão pra não deixar cair.
import { drawFace, bigText } from './index.js';

export function create(ctx) {
  const me = ctx.players.find((p) => p.id === ctx.me);
  const rng = ctx.rng;
  // rajadas de vento iguais pra todo mundo (mesma semente)
  const gusts = []; for (let t = 2; t < ctx.duration + 5; t += 1.4 + rng() * 1.8) gusts.push({ t, f: (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.8), len: 0.5 + rng() * 0.7 });
  let hx = 0, hv = 0, th = (rng() - 0.5) * 0.06, w = 0, fell = false, fellAt = 0, alive = 0, slices = 5, fallT = 0;
  const LIM = 1.1, RANGE = 1.7;
  return {
    update(dt, t) {
      if (fell) { fallT += dt; return; }
      // passos fixos de física (celular lento não deixa o jogo mais fácil)
      const n = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let k = 0; k < n && !fell; k++) step(dt / n, t - dt + (dt * (k + 1)) / n);
      if (fell) ctx.sendState({ a: +th.toFixed(2), s: Math.round(fellAt * 10) / 10, f: 1 }, true);
      else ctx.sendState({ a: +th.toFixed(2), s: Math.round(t * 10) / 10, f: 0 });
    },
    score() { return Math.round((fell ? fellAt : alive) * 1000); },
    draw,
  };
  function step(dt, t) {
      alive = t;
      slices = 5 + Math.floor(t / 6);
      // mão: segue o dedo/mouse (mola) ou anda com as setas
      let target = null;
      if (ctx.input.px !== null && !ctx.input.left && !ctx.input.right) target = (ctx.input.px - 0.5) * 2 * RANGE;
      if (target !== null) hv = (target - hx) * 9;
      else hv += ((ctx.input.right ? 2.6 : 0) - (ctx.input.left ? 2.6 : 0) - hv) * Math.min(1, dt * 12);
      hv = Math.max(-6, Math.min(6, hv));
      hx = Math.max(-RANGE, Math.min(RANGE, hx + hv * dt));
      // modelo "de jogo": a torre tomba sozinha (cada vez mais rápido) e o vento empurra; mexer a mão pro lado que ela cai segura
      const gust = gusts.find((g) => t >= g.t && t < g.t + g.len);
      const wind = gust ? gust.f * (0.35 + t * 0.03) : 0;
      const lam = 0.9 + t * 0.04 + slices * 0.02;
      w = lam * Math.sin(th) + wind - 0.9 * hv; th += w * dt;
      if (Math.abs(th) > LIM) { fell = true; fellAt = t; ctx.finish(Math.round(t * 1000)); }
  }
  function draw(g, W, H, t) {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#ffcf8a'); sky.addColorStop(1, '#f07c4a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#7cc24a'; g.fillRect(0, H * 0.82, W, H);
      const u = Math.min(W / 4.2, H / 4.6);
      const baseX = W / 2 + hx * u, baseY = H * 0.62;
      drawFace(g, me && me.img, baseX - u * 0.15, baseY + u * 0.75, u * 1.3);
      // braço do Docão até a mão
      g.strokeStyle = '#f8b22e'; g.lineCap = 'round'; g.lineWidth = u * 0.11; g.beginPath(); g.moveTo(baseX - u * 0.15 + u * 0.32, baseY + u * 0.72); g.quadraticCurveTo(baseX + u * 0.3, baseY + u * 0.35, baseX, baseY + 8); g.stroke();
      // mão (casco)
      g.fillStyle = '#3b2418'; g.beginPath(); g.ellipse(baseX, baseY + 6, u * 0.22, u * 0.09, 0, 0, Math.PI * 2); g.fill();
      // torre de bacon
      const ang = fell ? th + Math.sign(th) * Math.min(1.4, fallT * 3) : th;
      g.save(); g.translate(baseX, baseY); g.rotate(ang);
      const sh = u * 0.15;
      for (let i = 0; i < slices; i++) {
        const y = -i * sh - sh * 0.5, wob = Math.sin(t * 6 + i) * 2;
        g.fillStyle = i % 2 ? '#c8423a' : '#b5332c'; g.beginPath(); g.roundRect(-u * 0.32 + wob, y - sh * 0.45, u * 0.64, sh * 0.9, 6); g.fill();
        g.fillStyle = '#ffd7c2'; g.fillRect(-u * 0.3 + wob, y - sh * 0.1, u * 0.6, sh * 0.18);
      }
      g.restore();
      // vento
      const gust = gusts.find((gg) => t >= gg.t && t < gg.t + gg.len);
      if (gust && !fell) { g.strokeStyle = '#ffffffaa'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const y = H * (0.2 + i * 0.1), x0 = ((t * 600 * gust.f + i * 140) % (W + 200) + W + 200) % (W + 200) - 100; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + 80 * gust.f, y); g.stroke(); } bigText(g, gust.f > 0 ? 'Vento →' : '← Vento', W / 2, H * 0.15, 26, '#fff'); }
      bigText(g, (fell ? fellAt : alive).toFixed(1) + ' s', W / 2, H * 0.92, 34);
      if (fell) bigText(g, `Caiu! Você segurou ${fellAt.toFixed(1).replace('.', ',')} s`, W / 2, H * 0.32, Math.min(38, W / 14), '#fff0cc');
      else if (t < 2.5) bigText(g, 'Arraste pros lados (ou ← →)', W / 2, H * 0.3, Math.min(28, W / 18), '#fff');
  }
}
