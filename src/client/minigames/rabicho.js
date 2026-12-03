// 🌀 Corrida do Rabicho: toque rápido pra girar o rabinho feito hélice; no fim do tempo o Docão sai voando.
import { drawFace, bigText } from './index.js';

const MASH = 8, FLY = 4.5, MIN_GAP = 1 / 16; // no máximo 15 toques por segundo contam
export function create(ctx) {
  const me = ctx.players.find((p) => p.id === ctx.me);
  const windK = 0.95 + ctx.rng() * 0.1; // mesmo vento pra todos
  let taps = 0, lastTap = -1, spin = 0, ang = 0, dist = 0, launched = false, landed = false, flyT = 0;
  const ease = (k) => 1 - Math.pow(1 - k, 2);
  return {
    update(dt, t) {
      if (t < MASH) {
        for (const tp of ctx.input.taps) { if (tp.at - lastTap >= MIN_GAP) { taps++; lastTap = tp.at; spin = Math.min(40, spin + 2.2); } }
        spin *= Math.exp(-dt * 1.6);
        ctx.sendState({ n: taps, lv: taps + (taps === 1 ? ' giro' : ' giros') });
      } else {
        if (!launched) { launched = true; dist = Math.round(taps * 1.5 * windK * 10) / 10; }
        flyT = Math.min(FLY, t - MASH); spin = Math.max(spin * Math.exp(-dt * 0.5), 6);
        if (flyT >= FLY && !landed) { landed = true; ctx.finish(Math.round(dist * 10)); }
        ctx.sendState({ n: taps, d: dist, lv: (landed ? dist : dist * ease(flyT / FLY)).toFixed(1).replace('.', ',') + ' m' }, landed);
      }
      ang += spin * dt;
    },
    score() { return Math.round(dist * 10); },
    draw(g, W, H, t) {
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#7fc8ff'); sky.addColorStop(1, '#e0f4ff'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const ground = H * 0.82, PXM = Math.max(10, W / 40);
      const k = launched ? ease(flyT / FLY) : 0, cur = dist * k;
      const camX = W * 0.4;
      // nuvens e chão com marcas de metro
      g.fillStyle = '#ffffffcc'; for (let i = 0; i < 6; i++) { const x = ((i * 260 - cur * PXM * 0.3) % (W + 300) + W + 300) % (W + 300) - 150; g.beginPath(); g.ellipse(x, H * (0.12 + (i % 3) * 0.1), 60, 20, 0, 0, 7); g.fill(); }
      g.fillStyle = '#7cc24a'; g.fillRect(0, ground, W, H - ground);
      g.fillStyle = '#3b2418'; g.font = '900 14px Trebuchet MS, Arial'; g.textAlign = 'center';
      const m0 = Math.floor((cur - camX / PXM) / 10) * 10;
      for (let m = Math.max(0, m0); m < cur + W / PXM; m += 10) { const x = camX + (m - cur) * PXM; g.fillRect(x - 1, ground, 2, 14); g.fillText(m + ' m', x, ground + 30); }
      // onde os outros caíram
      for (const [id, d] of ctx.others) {
        if (!d || typeof d.d !== 'number' || !d.lv || !launched) continue; const p = ctx.players.find((q) => q.id === id); if (!p) continue;
        const x = camX + (d.d - cur) * PXM; if (x < -40 || x > W + 40) continue;
        g.fillStyle = '#d8261c'; g.fillRect(x - 1, ground - 40, 3, 40); drawFace(g, p.img, x + 14, ground - 44, 30, 0.85);
      }
      // Docão + rabinho-hélice
      const S = Math.min(W, H) * 0.2;
      const y = launched ? ground - S * 0.55 - Math.sin(Math.min(1, flyT / FLY) * Math.PI) * H * 0.42 : ground - S * 0.55;
      const x = launched ? camX : camX + Math.sin(t * 40) * Math.min(4, spin * 0.2);
      g.save(); g.translate(x - S * 0.45, y + S * 0.15); g.rotate(ang);
      g.strokeStyle = '#f2a7b8'; g.lineWidth = Math.max(4, S * 0.05); g.lineCap = 'round';
      for (let b = 0; b < 3; b++) { g.save(); g.rotate((b / 3) * Math.PI * 2); g.beginPath(); for (let a = 0; a < 9; a += 0.3) { const r = S * 0.04 + a * S * 0.04; const px = Math.cos(a) * r * 0.6 + a * S * 0.03; const py = Math.sin(a) * r * 0.3; a === 0 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke(); g.restore(); }
      g.restore();
      drawFace(g, me && me.img, x, y, S);
      if (!launched) {
        bigText(g, `${taps} ${taps === 1 ? 'giro' : 'giros'}`, W / 2, H * 0.12, 34);
        bigText(g, `TOQUE RÁPIDO! ${Math.max(0, Math.ceil(MASH - t))}s`, W / 2, H * 0.22, Math.min(32, W / 14), '#fff');
      } else bigText(g, `${(landed ? dist : cur).toFixed(1).replace('.', ',')} m`, W / 2, H * 0.12, 44, landed ? '#ffd23f' : '#fff');
    },
  };
}
