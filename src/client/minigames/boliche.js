// 🎳 Boliche (adaptado do Docão Boliche): partida curta de 2 frames, todo mundo ao mesmo tempo na sua pista.
// Arremesso em 3 toques, igual a jogo de boliche de verdade no videogame:
//   1) MIRA: arraste pros lados pra mudar a posição; a seta balança, toque quando ela apontar onde quer (linha da mira).
//   2) FORÇA: a barra sobe e desce; toque no ponto certo (forte demais ou fraco demais atrapalha).
//   3) EFEITO: o ponteiro vai de um lado pro outro; toque pra dar curva (meio = reta).
// Pontos: pinos derrubados + bônus (strike +10, spare +5).
import { drawFace, bigText } from './index.js';

const LANE = 0.53, HEAD = 18.3, BALL_R = 0.11, PIN_R = 0.06, FRAMES = 2, MAX_ANG = 0.045;
const PIN_SPOTS = (() => { const out = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) out.push({ x: (k - r / 2) * 0.305, z: HEAD + r * 0.264 }); return out; })();
const tri = (t, period) => { const u = (t / period) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; }; // 0..1..0

export function create(ctx) {
  let pins = [], ball = null, frame = 1, rollInFrame = 1, score = 0, step = 'mira', aimX = 0, ang = 0, power = 0, spin = 0;
  let stepT = 0, simT = 0, msg = '', msgT = 0, finishedAll = false, drag = null, lastRoll = 0, marks = [];
  const resetPins = () => { pins = PIN_SPOTS.map((p) => ({ x: p.x, z: p.z, ox: p.x, oz: p.z, vx: 0, vz: 0, down: false, gone: false })); };
  resetPins();
  const speedOf = (p) => 3.5 + p * 6.5; // 3,5 a 10 m/s
  function release() {
    // força: o ponto ideal é 70–90%; 100% sai rápido mas meio torto
    const v = speedOf(power); const wobble = power > 0.93 ? (Math.random() - 0.5) * 0.02 : 0;
    ball = { x: aimX, z: 0.3, vx: Math.sin(ang + wobble) * v, vz: Math.cos(ang + wobble) * v, spin, gutter: false };
    step = 'roll'; simT = 0;
  }
  function settle() {
    let n = 0; for (const p of pins) if (!p.gone && (p.down || Math.hypot(p.x - p.ox, p.z - p.oz) > 0.05)) { p.gone = true; n++; }
    score += n;
    if (rollInFrame === 1 && n === 10) { score += 10; msg = 'STRIKE! 🎳'; marks.push('X'); nextFrame(); }
    else if (rollInFrame === 2) { const tot = lastRoll + n; if (tot === 10) { score += 5; msg = 'SPARE!'; marks.push(`${lastRoll}/`); } else { msg = `${tot} pinos no frame`; marks.push(`${lastRoll}-${n}`); } nextFrame(); }
    else { lastRoll = n; msg = ball && ball.gutter && !n ? 'Canaleta… 😬' : `${n} pino${n === 1 ? '' : 's'}`; rollInFrame = 2; step = 'mira'; stepT = 0; }
    msgT = 1.6; ball = null;
  }
  function nextFrame() { frame++; rollInFrame = 1; resetPins(); stepT = 0; if (frame > FRAMES) { step = 'done'; finishedAll = true; ctx.finish(score); } else step = 'mira'; }
  function phys(dt) {
    if (ball) {
      if (!ball.gutter) { const prog = Math.min(1, ball.z / HEAD); ball.vx += ball.spin * 1.0 * prog * prog * dt; } // curva entra no fim da pista
      ball.x += ball.vx * dt; ball.z += ball.vz * dt;
      if (!ball.gutter && Math.abs(ball.x) > LANE - BALL_R * 0.3) { ball.gutter = true; ball.x = Math.sign(ball.x) * (LANE + 0.06); ball.vx = 0; }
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
      if (Math.abs(a.x) > LANE + 0.05 || a.z > HEAD + 1.4) a.down = true;
    }
  }
  // toque = confirmar; arrastar (só na mira) = mudar posição
  function readTaps() {
    let confirm = false;
    for (const tp of ctx.input.taps) { if (tp.key) confirm = true; else drag = { x0: tp.x, ax0: aimX, moved: false }; }
    if (drag && ctx.input.down && ctx.input.px !== null && step === 'mira') {
      const dx = ctx.input.px - drag.x0; if (Math.abs(dx) > 0.02) drag.moved = true;
      if (drag.moved) aimX = drag.ax0 + dx * 2.2 * LANE;
    }
    if (drag && !ctx.input.down) { if (!drag.moved) confirm = true; drag = null; }
    return confirm;
  }
  return {
    update(dt) {
      msgT = Math.max(0, msgT - dt); stepT += dt;
      const confirm = step === 'roll' || step === 'done' ? (ctx.input.taps.length = 0, false) : readTaps();
      if (step === 'mira') {
        if (ctx.input.left) aimX -= dt * 0.5; if (ctx.input.right) aimX += dt * 0.5;
        aimX = Math.max(-LANE + 0.12, Math.min(LANE - 0.12, aimX));
        ang = (tri(stepT, 3.0) * 2 - 1) * MAX_ANG;
        if (confirm && stepT > 0.25) { step = 'forca'; stepT = 0; }
      } else if (step === 'forca') {
        power = tri(stepT, 1.6);
        if (confirm && stepT > 0.2) { step = 'efeito'; stepT = 0; }
      } else if (step === 'efeito') {
        spin = tri(stepT, 1.8) * 2 - 1;
        if (confirm && stepT > 0.2) release();
      } else if (step === 'roll') {
        const n = Math.max(1, Math.ceil(dt / (1 / 240))); for (let k = 0; k < n; k++) phys(dt / n);
        simT += dt;
        if (ball && ball.z > HEAD + 1.5) ball = null;
        const still = pins.every((p) => p.gone || Math.hypot(p.vx, p.vz) < 0.05);
        if ((!ball && still && simT > 0.6) || simT > 8) settle();
      }
      ctx.sendState({ s: score, lv: `${score} pts${finishedAll ? ' ✔' : ''}` }, finishedAll);
    },
    score() { return score; },
    draw(g, W, H) {
      g.fillStyle = '#2a1240'; g.fillRect(0, 0, W, H);
      const top = H * 0.13, bot = H * 0.93, cx = W / 2, wBot = Math.min(W * 0.62, H * 0.5);
      const proj = (x, z) => { const k = 1 / (1 + z / 4.5), kEnd = 1 / (1 + (HEAD + 1.4) / 4.5); const u = (1 - k) / (1 - kEnd); return { x: cx + x / LANE * (wBot / 2) * (0.25 + 0.75 * k), y: bot - u * (bot - top), s: 0.25 + 0.75 * k }; };
      const quad = (x0, x1, col) => { const a = proj(x0, 0), b = proj(x1, 0), c = proj(x1, HEAD + 1.4), d = proj(x0, HEAD + 1.4); g.fillStyle = col; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.fill(); };
      quad(-LANE - 0.14, LANE + 0.14, '#3b3b45');
      const wood = g.createLinearGradient(0, bot, 0, top); wood.addColorStop(0, '#f0cf96'); wood.addColorStop(1, '#c99a5e');
      quad(-LANE, LANE, wood);
      for (let k = -2; k <= 2; k++) { const p = proj(k * 0.12, 4.6); g.fillStyle = '#7a4a24'; g.beginPath(); g.moveTo(p.x, p.y - 9 * p.s); g.lineTo(p.x - 5 * p.s, p.y + 4 * p.s); g.lineTo(p.x + 5 * p.s, p.y + 4 * p.s); g.fill(); }
      // linha da mira (onde a bola vai, sem a curva)
      if (step === 'mira' || step === 'forca' || step === 'efeito') {
        g.strokeStyle = step === 'mira' ? '#ffd23f' : '#ffd23f99'; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath();
        for (let z = 0.3; z <= HEAD + 0.3; z += 0.6) { const x = aimX + Math.tan(ang) * z; const q = proj(Math.max(-LANE - 0.1, Math.min(LANE + 0.1, x)), z); z === 0.3 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y); }
        g.stroke(); g.setLineDash([]);
        if (Math.abs(spin) > 0.05 && step === 'efeito') { g.strokeStyle = '#ff6f3c'; g.lineWidth = 2; g.beginPath(); for (let z = 0.3, x = aimX, vx = Math.sin(ang) * 8; z <= HEAD; z += 0.3) { const prog = z / HEAD; vx += spin * 1.0 * prog * prog * (0.3 / 8); x += vx * (0.3 / 8); const q = proj(Math.max(-LANE, Math.min(LANE, x)), z); z === 0.3 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y); } g.stroke(); }
      }
      const items = [];
      for (const p of pins) if (!p.gone) items.push({ z: p.z, draw: () => { const q = proj(p.x, p.z); const r = Math.max(3, (PIN_R / LANE) * (wBot / 2) * q.s * 1.4); g.save(); g.translate(q.x, q.y); if (p.down) g.rotate(Math.atan2(p.vx, 1) + 1.2); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, -r, r * 0.45, r * 1.1, 0, 0, 7); g.fill(); g.fillStyle = '#d8261c'; g.fillRect(-r * 0.4, -r * 1.5, r * 0.8, r * 0.18); g.restore(); } });
      const bx = ball ? ball : { x: aimX, z: 0.3 };
      if (step !== 'done') items.push({ z: bx.z, draw: () => { const q = proj(bx.x, bx.z); const r = Math.max(5, (BALL_R / LANE) * (wBot / 2) * q.s); g.fillStyle = '#e23b6b'; g.beginPath(); g.arc(q.x, q.y - r, r, 0, 7); g.fill(); g.fillStyle = '#300'; for (const [ox, oy] of [[-0.3, -0.35], [0.1, -0.5], [0.15, -0.15]]) { g.beginPath(); g.arc(q.x + ox * r, q.y - r + oy * r, r * 0.12, 0, 7); g.fill(); } } });
      items.sort((p, q) => q.z - p.z).forEach((o) => o.draw());
      // seta da mira em cima da bola
      if (step === 'mira') { const q = proj(aimX, 0.3); g.save(); g.translate(q.x, q.y - 30); g.rotate(-ang * 6); g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(0, -46); g.lineTo(-14, -18); g.lineTo(14, -18); g.fill(); g.fillRect(-4, -20, 8, 26); g.restore(); }
      // barra de força (vertical, à direita da pista)
      const bxp = Math.min(W - 40, cx + wBot / 2 + 40), byp = H * 0.35, bh = H * 0.45;
      if (step === 'forca' || step === 'efeito' || step === 'roll') {
        g.fillStyle = '#0006'; g.fillRect(bxp - 16, byp, 32, bh);
        const grd = g.createLinearGradient(0, byp + bh, 0, byp); grd.addColorStop(0, '#6fbf3b'); grd.addColorStop(0.7, '#ffd23f'); grd.addColorStop(0.92, '#ff6f3c'); grd.addColorStop(1, '#d8261c');
        g.fillStyle = grd; g.fillRect(bxp - 12, byp + bh * (1 - power), 24, bh * power);
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(bxp - 16, byp + bh * 0.1, 32, bh * 0.2); // faixa ideal 70–90%
        bigText(g, 'FORÇA', bxp, byp - 16, 14, '#fff');
      }
      // barra de efeito (horizontal, embaixo)
      if (step === 'efeito' || step === 'roll') {
        const ew = Math.min(W * 0.6, 320), ex = cx - ew / 2, ey = H * 0.965;
        g.fillStyle = '#0006'; g.fillRect(ex, ey - 9, ew, 18); g.fillStyle = '#fff8'; g.fillRect(cx - 2, ey - 12, 4, 24);
        g.fillStyle = '#ff6f3c'; g.beginPath(); g.arc(cx + spin * ew / 2, ey, 11, 0, 7); g.fill();
        bigText(g, '↶ curva', ex + 34, ey - 22, 13, '#fff'); bigText(g, 'curva ↷', ex + ew - 34, ey - 22, 13, '#fff');
      }
      const me = ctx.players.find((p) => p.id === ctx.me);
      drawFace(g, me && me.img, Math.max(55, cx - wBot / 2 - 60), bot - 40, Math.min(110, W * 0.22));
      bigText(g, `Frame ${Math.min(frame, FRAMES)}/${FRAMES} · bola ${rollInFrame} · ${score} pts ${marks.join(' ')}`, W / 2, H * 0.06 + 10, Math.min(24, W / 18));
      if (msgT > 0) bigText(g, msg, W / 2, H * 0.42, Math.min(46, W / 10), '#ffd23f');
      else if (step === 'mira') bigText(g, '1) MIRA: arraste pra posicionar, toque quando a seta apontar (ou espaço)', W / 2, H * 0.11 + 12, Math.min(20, W / 24), '#fff');
      else if (step === 'forca') bigText(g, '2) FORÇA: toque com a barra na faixa branca', W / 2, H * 0.11 + 12, Math.min(20, W / 24), '#fff');
      else if (step === 'efeito') bigText(g, '3) EFEITO: toque no meio pra ir reto, nos lados pra curvar', W / 2, H * 0.11 + 12, Math.min(20, W / 24), '#fff');
      else if (step === 'done') bigText(g, `Fim! ${score} pontos`, W / 2, H * 0.42, Math.min(40, W / 12), '#ffd23f');
    },
    _test: { set(o) { if ('aimX' in o) aimX = o.aimX; if ('ang' in o) ang = o.ang; if ('power' in o) power = o.power; if ('spin' in o) spin = o.spin; }, release: () => release(), get step() { return step; } },
  };
}
