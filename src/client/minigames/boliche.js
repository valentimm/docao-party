// 🎳 Boliche (adaptado do Docão Boliche): partida curta, 2 frames, todo mundo joga ao mesmo tempo na sua pista.
// Física simples 2D (bola e 10 pinos como círculos). Pontos: pinos derrubados + bônus (strike +10, spare +5).
import { drawFace, bigText } from './index.js';

const LANE = 0.53, HEAD = 18.3, BALL_R = 0.11, PIN_R = 0.06, FRAMES = 2;
const PIN_SPOTS = (() => { const out = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) out.push({ x: (k - r / 2) * 0.305, z: HEAD + r * 0.264 }); return out; })();
export function create(ctx) {
  let pins = [], ball = null, frame = 1, rollInFrame = 1, rolls = [], score = 0, phase = 'aim', aimX = 0, simT = 0, msg = '', msgT = 0, hold = null, finishedAll = false;
  const resetPins = () => { pins = PIN_SPOTS.map((p) => ({ x: p.x, z: p.z, ox: p.x, oz: p.z, vx: 0, vz: 0, down: false, gone: false })); };
  resetPins();
  const standing = () => pins.filter((p) => !p.gone);
  function throwBall(vz, vx) { ball = { x: aimX, z: 0.3, vx, vz }; phase = 'roll'; simT = 0; }
  function settle() {
    let n = 0; for (const p of pins) if (!p.gone && (p.down || Math.hypot(p.x - p.ox, p.z - p.oz) > 0.05)) { p.gone = true; n++; }
    const before = rolls.length && rollInFrame === 2 ? rolls[rolls.length - 1] : 0;
    rolls.push(n); score += n;
    if (rollInFrame === 1 && n === 10) { score += 10; msg = 'STRIKE! 🎳'; nextFrame(); }
    else if (rollInFrame === 2) { if (before + n === 10) { score += 5; msg = 'SPARE!'; } else msg = `${before + n} pinos`; nextFrame(); }
    else { msg = n ? `${n} pino${n > 1 ? 's' : ''}` : 'Na canaleta…'; rollInFrame = 2; phase = 'aim'; }
    msgT = 1.6; ball = null;
  }
  function nextFrame() { frame++; rollInFrame = 1; resetPins(); if (frame > FRAMES) { phase = 'done'; finishedAll = true; ctx.finish(score); } else phase = 'aim'; }
  function step(dt) {
    if (ball) {
      ball.x += ball.vx * dt; ball.z += ball.vz * dt;
      if (Math.abs(ball.x) > LANE - BALL_R * 0.3) { ball.gutter = true; ball.x = Math.sign(ball.x) * (LANE + 0.05); ball.vx = 0; }
      if (!ball.gutter) for (const p of pins) {
        if (p.gone) continue; const dx = p.x - ball.x, dz = p.z - ball.z, d = Math.hypot(dx, dz);
        if (d < BALL_R + PIN_R && d > 0) { const nx = dx / d, nz = dz / d, rel = (ball.vx - p.vx) * nx + (ball.vz - p.vz) * nz;
          if (rel > 0) { const m1 = 7, m2 = 1.5, j = (2 * rel) / (1 / m1 + 1 / m2); ball.vx -= (j / m1) * nx; ball.vz -= (j / m1) * nz; p.vx += (j / m2) * nx * 0.9; p.vz += (j / m2) * nz * 0.9; p.down = true; }
          p.x = ball.x + nx * (BALL_R + PIN_R); p.z = ball.z + nz * (BALL_R + PIN_R); }
      }
    }
    for (let i = 0; i < pins.length; i++) {
      const a = pins[i]; if (a.gone) continue;
      for (let k = i + 1; k < pins.length; k++) {
        const b = pins[k]; if (b.gone) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d < PIN_R * 2.6 && d > 0) { const nx = dx / d, nz = dz / d, rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
          if (rel > 0.05) { const j = rel * 0.95; a.vx -= j * nx; a.vz -= j * nz; b.vx += j * nx; b.vz += j * nz; a.down = b.down = true; } }
      }
      a.x += a.vx * dt; a.z += a.vz * dt; const damp = Math.exp(-dt * 2.2); a.vx *= damp; a.vz *= damp;
      if (Math.abs(a.x) > LANE + 0.05 || a.z > HEAD + 1.4) { a.down = true; }
    }
  }
  return {
    update(dt, t) {
      msgT = Math.max(0, msgT - dt);
      if (phase === 'aim') {
        if (ctx.input.left) aimX -= dt * 0.6; if (ctx.input.right) aimX += dt * 0.6;
        // arrastar: segura, mira com o dedo pros lados e solta jogando pra cima (quanto mais rápido, mais forte)
        if (ctx.input.down && ctx.input.px !== null) {
          if (!hold) hold = { pts: [] };
          hold.pts.push({ x: ctx.input.px, y: ctx.input.py, t: performance.now() }); if (hold.pts.length > 30) hold.pts.shift();
          if (hold.pts.length < 4) aimX = Math.max(-LANE + 0.12, Math.min(LANE - 0.12, (ctx.input.px - 0.5) * 2 * LANE));
        } else if (hold) {
          const pts = hold.pts, now = performance.now(); const recent = pts.filter((p) => now - p.t < 160); hold = null;
          if (recent.length >= 2) { const a = recent[0], b = recent[recent.length - 1]; const dy = a.y - b.y, dx = b.x - a.x, dtt = Math.max(0.03, (b.t - a.t) / 1000);
            if (dy > 0.04) { const vz = Math.max(5, Math.min(10, (dy / dtt) * 4)); throwBall(vz, Math.max(-0.9, Math.min(0.9, (dx / dy) * vz * 0.25))); } }
        }
        aimX = Math.max(-LANE + 0.12, Math.min(LANE - 0.12, aimX));
        for (const tp of ctx.input.taps) if (tp.key && phase === 'aim') throwBall(8.2, 0);
      } else if (phase === 'roll') {
        const n = Math.max(1, Math.ceil(dt / (1 / 240))); for (let k = 0; k < n; k++) step(dt / n);
        simT += dt;
        const still = pins.every((p) => p.gone || Math.hypot(p.vx, p.vz) < 0.05);
        if ((ball && ball.z > HEAD + 1.5) || (ball === null)) ball = null;
        if ((!ball && still && simT > 0.6) || simT > 5) settle();
      }
      ctx.sendState({ s: score, lv: `${score} pts${finishedAll ? ' ✔' : ''}` }, finishedAll);
    },
    score() { return score; },
    draw(g, W, H, t) {
      g.fillStyle = '#2a1240'; g.fillRect(0, 0, W, H);
      const top = H * 0.12, bot = H * 0.95, cx = W / 2, wBot = Math.min(W * 0.8, H * 0.55);
      const proj = (x, z) => { const k = 1 / (1 + z / 4.5), kEnd = 1 / (1 + (HEAD + 1.4) / 4.5); const u = (1 - k) / (1 - kEnd); return { x: cx + x / LANE * (wBot / 2) * (0.25 + 0.75 * k), y: bot - u * (bot - top), s: 0.25 + 0.75 * k }; };
      const A = proj(-LANE - 0.12, 0), B = proj(LANE + 0.12, 0), C = proj(LANE + 0.12, HEAD + 1.4), D = proj(-LANE - 0.12, HEAD + 1.4);
      g.fillStyle = '#3b3b45'; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(C.x, C.y); g.lineTo(D.x, D.y); g.fill();
      const a = proj(-LANE, 0), b = proj(LANE, 0), c = proj(LANE, HEAD + 1.4), d = proj(-LANE, HEAD + 1.4);
      const wood = g.createLinearGradient(0, bot, 0, top); wood.addColorStop(0, '#e8c48a'); wood.addColorStop(1, '#c99a5e'); g.fillStyle = wood;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.fill();
      g.fillStyle = '#7a4a24'; for (let k = -2; k <= 2; k++) { const p = proj(k * 0.12, 4.6); bigText(g, '▲', p.x, p.y, 12 * p.s + 4, '#7a4a24', '#00000000'); }
      const items = [];
      for (const p of pins) if (!p.gone) items.push({ z: p.z, draw: () => { const q = proj(p.x, p.z); const r = Math.max(3, (PIN_R / LANE) * (wBot / 2) * q.s * 1.4); g.save(); g.translate(q.x, q.y); if (p.down) g.rotate(Math.atan2(p.vx, 1) + 1.2); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -r, r * 0.45, r * 1.1, 0, 0, 7); g.fill(); g.fillStyle = '#d8261c'; g.fillRect(-r * 0.4, -r * 1.5, r * 0.8, r * 0.18); g.restore(); } });
      const bx = ball ? ball : { x: aimX, z: 0.3 };
      if (phase !== 'done') items.push({ z: bx.z, draw: () => { const q = proj(bx.x, bx.z); const r = Math.max(4, (BALL_R / LANE) * (wBot / 2) * q.s); g.fillStyle = '#e23b6b'; g.beginPath(); g.arc(q.x, q.y - r, r, 0, 7); g.fill(); g.fillStyle = '#300'; for (const [ox, oy] of [[-0.3, -0.35], [0.1, -0.5], [0.15, -0.15]]) { g.beginPath(); g.arc(q.x + ox * r, q.y - r + oy * r, r * 0.12, 0, 7); g.fill(); } } });
      items.sort((p, q) => q.z - p.z).forEach((o) => o.draw());
      const me = ctx.players.find((p) => p.id === ctx.me);
      drawFace(g, me && me.img, Math.max(60, cx - wBot / 2 - 50), bot - 50, 110);
      bigText(g, `Frame ${Math.min(frame, FRAMES)}/${FRAMES} · ${score} pts`, W / 2, H * 0.06 + 10, Math.min(26, W / 18));
      if (msgT > 0) bigText(g, msg, W / 2, H * 0.42, Math.min(46, W / 10), '#ffd23f');
      else if (phase === 'aim') bigText(g, 'Segure, mire pro lado e jogue pra cima! (ou ← → e espaço)', W / 2, H * 0.5, Math.min(22, W / 22), '#fff');
      else if (phase === 'done') bigText(g, `Fim! ${score} pontos`, W / 2, H * 0.42, Math.min(40, W / 12), '#ffd23f');
    },
  };
}
