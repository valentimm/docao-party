// 💣 Barro Batata Quente: o SERVIDOR decide quem está com a bola e quando ela explode. Aqui é só desenho e o pedido de passe.
import { drawFace, bigText } from './index.js';

export function create(ctx) {
  const ids = ctx.players.map((p) => p.id);
  let flight = null, booms = [], ballSince = performance.now(), shake = 0;
  const seat = (W, H, id) => { const i = ids.indexOf(id), n = ids.length; const a = -Math.PI / 2 + (i / n) * Math.PI * 2; const R = Math.min(W, H) * 0.36; return { x: W / 2 + Math.cos(a) * R * (W > H ? 1.25 : 1), y: H * 0.53 + Math.sin(a) * R }; };
  let lastSize = { W: 800, H: 600 };
  const tryPass = (to) => { const s = ctx.srv; if (!s || s.holder !== ctx.me || ctx.serverNow() < s.lockUntil) return; if (!to || to === ctx.me || !s.alive.includes(to)) return; ctx.act({ to }); };
  return {
    update() {
      const s = ctx.srv; if (!s || s.holder !== ctx.me) return;
      for (const tp of ctx.input.taps) {
        if (tp.key) { const alive = ids.filter((id) => s.alive.includes(id)); const i = alive.indexOf(ctx.me); tryPass(alive[(i + 1) % alive.length]); continue; }
        const { W, H } = lastSize; let best = null, bd = 1e9;
        for (const id of s.alive) { if (id === ctx.me) continue; const p = seat(W, H, id); const d = Math.hypot(p.x - tp.x * W, p.y - tp.y * H); if (d < bd) { bd = d; best = id; } }
        if (best && bd < Math.min(W, H) * 0.2) tryPass(best);
      }
    },
    onEvent(ev) {
      if (ev.kind === 'pass') flight = { from: ev.from, to: ev.to, t0: performance.now() };
      if (ev.kind === 'ball') { flight = { from: null, to: ev.to, t0: performance.now() }; ballSince = performance.now(); }
      if (ev.kind === 'boom') { booms.push({ id: ev.id, t0: performance.now() }); shake = 0.5; flight = null; }
    },
    score() { return 0; },
    draw(g, W, H) {
      lastSize = { W, H };
      const s = ctx.srv || { alive: ids, out: [], holder: null };
      const now = performance.now();
      g.save(); if (shake > 0) { shake = Math.max(0, shake - 1 / 60); g.translate(Math.sin(now / 20) * shake * 16, Math.cos(now / 23) * shake * 16); }
      g.fillStyle = '#6b4226'; g.fillRect(-20, -20, W + 40, H + 40);
      g.fillStyle = '#5a361e'; g.beginPath(); g.ellipse(W / 2, H * 0.53, Math.min(W, H) * 0.3 * (W > H ? 1.25 : 1), Math.min(W, H) * 0.3, 0, 0, 7); g.fill();
      const sz = Math.min(W, H) * (ids.length > 6 ? 0.14 : 0.18);
      for (const p of ctx.players) {
        const q = seat(W, H, p.id), out = s.out.includes(p.id), mine = p.id === ctx.me;
        if (mine) { g.fillStyle = '#ffd23f55'; g.beginPath(); g.arc(q.x, q.y, sz * 0.62, 0, 7); g.fill(); }
        drawFace(g, p.img, q.x, q.y, sz, out ? 0.35 : 1);
        if (out) { g.fillStyle = '#4a2c14cc'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(q.x + Math.cos(k * 1.7) * sz * 0.2, q.y - sz * 0.1 + Math.sin(k * 2.3) * sz * 0.2, sz * (0.08 + (k % 3) * 0.04), 0, 7); g.fill(); } bigText(g, '💥', q.x + sz * 0.35, q.y - sz * 0.5, sz * 0.3); }
        g.font = `900 ${Math.max(11, sz * 0.13)}px Trebuchet MS, Arial`; g.textAlign = 'center'; g.fillStyle = '#fff0cc'; g.fillText(p.nick.slice(0, 12), q.x, q.y + sz * 0.62);
      }
      // bola de barro
      if (s.holder || flight) {
        let b;
        const target = seat(W, H, s.holder || (flight && flight.to));
        if (flight && now - flight.t0 < 500) {
          const k = (now - flight.t0) / 500; const a = flight.from ? seat(W, H, flight.from) : { x: target.x, y: -40 };
          b = { x: a.x + (target.x - a.x) * k, y: a.y + (target.y - a.y) * k - Math.sin(k * Math.PI) * 80 };
        } else b = { x: target.x + sz * 0.3, y: target.y + sz * 0.05 };
        const held = (now - ballSince) / 1000; const pulse = 1 + 0.12 * Math.sin(now / Math.max(60, 260 - held * 18));
        const r = sz * 0.2 * pulse;
        g.fillStyle = '#4a2c14'; g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill();
        g.fillStyle = '#6b4226'; g.beginPath(); g.arc(b.x - r * 0.3, b.y - r * 0.3, r * 0.4, 0, 7); g.fill();
        g.strokeStyle = '#3b2418'; g.lineWidth = 3; g.beginPath(); g.moveTo(b.x, b.y - r); g.quadraticCurveTo(b.x + r * 0.5, b.y - r * 1.6, b.x + r * 0.2, b.y - r * 1.9); g.stroke();
        g.fillStyle = Math.sin(now / 50) > 0 ? '#ffd23f' : '#ff6f3c'; g.beginPath(); g.arc(b.x + r * 0.2, b.y - r * 1.9, r * 0.22, 0, 7); g.fill();
      }
      for (const bm of booms) { const k = (now - bm.t0) / 900; if (k > 1) continue; const q = seat(W, H, bm.id); g.fillStyle = `rgba(74,44,20,${1 - k})`; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.arc(q.x + Math.cos(a) * k * sz * 1.4, q.y + Math.sin(a) * k * sz * 1.4, sz * 0.12 * (1 - k * 0.5), 0, 7); g.fill(); } bigText(g, 'BUM!', q.x, q.y - sz * 0.7, sz * 0.4 * (1 + k), '#ff6f3c'); }
      booms = booms.filter((bm) => now - bm.t0 < 900);
      g.restore();
      const meOut = s.out.includes(ctx.me);
      if (s.holder === ctx.me) bigText(g, 'TÁ COM VOCÊ! Toque em alguém pra passar!', W / 2, H * 0.06 + 20, Math.min(30, W / 20), '#ffd23f');
      else if (meOut) bigText(g, 'Você explodiu! Agora é só torcer 🍿', W / 2, H * 0.06 + 20, Math.min(28, W / 20), '#fff0cc');
      else if (s.holder) { const h = ctx.players.find((p) => p.id === s.holder); bigText(g, `Com ${h ? h.nick : '?'}…`, W / 2, H * 0.06 + 20, Math.min(26, W / 22), '#fff'); }
      if (s.alive.length <= 1 && s.out.length) { const w = ctx.players.find((p) => p.id === s.alive[0]); bigText(g, w ? `${w.nick} é o último em pé!` : 'Acabou!', W / 2, H * 0.53, Math.min(36, W / 14)); }
    },
  };
}
