// 🌽 Chuva de Comida: pegue a comida boa, desvie da podre. A chuva é igual pra todo mundo (mesma semente).
import { drawFace, bigText } from './index.js';

const GOOD = [{ e: '🌽', p: 1, w: 40 }, { e: '🥕', p: 1, w: 25 }, { e: '🥓', p: 2, w: 20 }, { e: '🍖', p: 3, w: 8 }, { e: '🍩', p: 5, w: 3 }];
const BAD = ['🍎', '🍌', '🍗', '🧀'];
export function create(ctx) {
  const me = ctx.players.find((p) => p.id === ctx.me);
  const rng = ctx.rng;
  const items = [];
  const totalW = GOOD.reduce((s, x) => s + x.w, 0);
  for (let t = 0.4; t < ctx.duration; t += Math.max(0.16, 0.42 - t * 0.008) * (0.6 + rng() * 0.8)) {
    const bad = rng() < 0.32;
    let kind; if (bad) kind = { e: BAD[Math.floor(rng() * BAD.length)], p: -2, bad: true };
    else { let r = rng() * totalW; kind = GOOD.find((x) => (r -= x.w) < 0) || GOOD[0]; }
    items.push({ t, x: 0.06 + rng() * 0.88, v: 0.32 + rng() * 0.2 + t * 0.008, ...kind, got: false });
  }
  let x = 0.5, pts = 0, stun = 0, pops = [];
  const PY = 0.84; // altura da boca do Docão (fração da tela)
  return {
    update(dt, t) {
      const sp = stun > 0 ? 0 : 1.25;
      stun = Math.max(0, stun - dt);
      if (ctx.input.px !== null && !ctx.input.left && !ctx.input.right) x += Math.max(-sp * dt, Math.min(sp * dt, ctx.input.px - x));
      else x += ((ctx.input.right ? 1 : 0) - (ctx.input.left ? 1 : 0)) * sp * dt;
      x = Math.max(0.04, Math.min(0.96, x));
      for (const it of items) {
        if (it.got || t < it.t) continue;
        const y = (t - it.t) * it.v;
        if (y > PY - 0.05 && y < PY + 0.04 && Math.abs(it.x - x) < 0.075) {
          it.got = true; pts = Math.max(0, pts + it.p); pops.push({ x: it.x, y: PY - 0.08, txt: it.p > 0 ? '+' + it.p : String(it.p), bad: it.bad, t });
          if (it.bad) stun = 0.7;
        }
      }
      ctx.sendState({ x: +x.toFixed(3), s: pts });
    },
    score() { return pts; },
    draw(g, W, H, t) {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fd3ff'); sky.addColorStop(1, '#d9f1ff'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#7cc24a'; g.fillRect(0, H * 0.92, W, H);
      const fs = Math.max(26, Math.min(W, H) * 0.07);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const it of items) {
        if (it.got || t < it.t) continue; const y = (t - it.t) * it.v; if (y > 1.05) continue;
        g.font = `${fs}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        if (it.bad) { g.save(); g.filter = 'hue-rotate(70deg) saturate(.5) brightness(.75)'; g.fillText(it.e, it.x * W, y * H); g.restore();
          g.font = `${fs * 0.45}px sans-serif`; g.fillText('🪰', it.x * W + Math.sin(t * 9 + it.x * 50) * fs * 0.5, y * H - fs * 0.5 + Math.cos(t * 7) * 6); }
        else g.fillText(it.e, it.x * W, y * H);
      }
      // os outros (fantasminhas) e você
      const sz = Math.min(W, H) * 0.16;
      for (const [id, d] of ctx.others) { const p = ctx.players.find((q) => q.id === id); if (p && d && typeof d.x === 'number') drawFace(g, p.img, d.x * W, PY * H + sz * 0.15, sz * 0.8, 0.3); }
      g.save(); if (stun > 0) { g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30); }
      drawFace(g, me && me.img, x * W, PY * H + sz * 0.15, sz); g.restore();
      if (stun > 0) bigText(g, '🤢', x * W, PY * H - sz * 0.6, sz * 0.4);
      pops = pops.filter((p) => t - p.t < 0.8);
      for (const p of pops) bigText(g, p.txt, p.x * W, (p.y - (t - p.t) * 0.12) * H, 30, p.bad ? '#ff6f5a' : '#ffd23f');
      bigText(g, `${pts} pts`, W / 2, H * 0.965, 28);
      if (t < 2) bigText(g, 'Pegue a boa, desvie da podre!', W / 2, H * 0.3, Math.min(28, W / 18), '#fff');
    },
  };
}
