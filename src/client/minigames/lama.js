// 🟤 Lama Escorregadia: o SERVIDOR roda a física (empurrões entre todo mundo). Aqui: controle, desenho e suavização.
import { drawFace, bigText } from './index.js';

export function create(ctx) {
  const pos = new Map(); // id -> { x, z, a, tx, tz, fall }
  let R = 9, lastSend = 0, lastKey = '', dashReq = false, meOut = false;
  const VIEW = 10.5;
  let geo = { W: 800, H: 600, S: 30, cx: 400, cy: 300 };
  const btn = () => ({ x: geo.W - 70, y: geo.H - 80, r: 52 });
  return {
    update(dt) {
      // direção: teclado ou segurar o dedo/mouse (o Docão vai na direção do dedo)
      let ax = (ctx.input.right ? 1 : 0) - (ctx.input.left ? 1 : 0), az = (ctx.input.back ? 1 : 0) - (ctx.input.up ? 1 : 0);
      const b = btn();
      for (const tp of ctx.input.taps) { if (tp.key) dashReq = true; else if (Math.hypot(tp.x * geo.W - b.x, tp.y * geo.H - b.y) < b.r * 1.2) dashReq = true; }
      const me = pos.get(ctx.me);
      if (!ax && !az && ctx.input.down && ctx.input.px !== null && me) {
        const px = ctx.input.px * geo.W, py = ctx.input.py * geo.H;
        if (Math.hypot(px - b.x, py - b.y) > b.r * 1.2) {
          const sx = geo.cx + me.x * geo.S, sy = geo.cy + me.z * geo.S; const dx = px - sx, dy = py - sy, L = Math.hypot(dx, dy);
          if (L > 12) { ax = dx / L; az = dy / L; }
        }
      }
      const L = Math.hypot(ax, az); if (L > 1) { ax /= L; az /= L; }
      const key = ax.toFixed(1) + ',' + az.toFixed(1);
      const now = performance.now();
      if (dashReq || key !== lastKey || now - lastSend > 250) { if (now - lastSend > 60 || dashReq) { ctx.act({ ax: +ax.toFixed(2), az: +az.toFixed(2), dash: dashReq ? 1 : 0 }); lastSend = now; lastKey = key; dashReq = false; } }
      for (const p of pos.values()) { const k = 1 - Math.exp(-dt * 14); p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k; if (!p.a) p.fall = Math.min(1, p.fall + dt * 1.5); }
    },
    onEvent(ev) {
      if (ev.kind === 'snap') {
        R = ev.R;
        for (const [id, x, z, a] of ev.p) { let p = pos.get(id); if (!p) { p = { x, z, tx: x, tz: z, a, fall: 0 }; pos.set(id, p); } p.tx = x; p.tz = z; p.a = a; }
        const me = pos.get(ctx.me); meOut = !!(me && !me.a);
      }
    },
    score() { return 0; },
    draw(g, W, H, t) {
      const S = Math.min(W, H) / (VIEW * 2), cx = W / 2, cy = H * 0.52; geo = { W, H, S, cx, cy };
      g.fillStyle = '#7cc24a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#5b3a1e'; g.beginPath(); g.arc(cx, cy, R * S + 8, 0, 7); g.fill();
      g.fillStyle = '#7a4a24'; g.beginPath(); g.arc(cx, cy, R * S, 0, 7); g.fill();
      g.fillStyle = '#8a5a30'; for (let i = 0; i < 9; i++) { const a = i * 2.1 + t * 0.2; g.beginPath(); g.ellipse(cx + Math.cos(a) * R * S * 0.5, cy + Math.sin(a * 1.3) * R * S * 0.4, R * S * 0.12, R * S * 0.06, a, 0, 7); g.fill(); }
      const sz = S * 1.9;
      const list = ctx.players.map((p) => ({ p, d: pos.get(p.id) })).filter((o) => o.d).sort((a, b) => a.d.z - b.d.z);
      for (const { p, d } of list) {
        const x = cx + d.x * S, y = cy + d.z * S, k = 1 - d.fall;
        if (k <= 0.02) continue;
        g.fillStyle = '#00000044'; g.beginPath(); g.ellipse(x, y + sz * 0.15, sz * 0.32 * k, sz * 0.12 * k, 0, 0, 7); g.fill();
        if (p.id === ctx.me) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y + sz * 0.15, sz * 0.4, sz * 0.16, 0, 0, 7); g.stroke(); }
        drawFace(g, p.img, x, y - sz * 0.15 + (1 - k) * sz * 0.5, sz * k, d.a ? 1 : k);
      }
      const b = btn(); g.fillStyle = '#ffd23fcc'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); bigText(g, 'EMPURRA', b.x, b.y, 15, '#3b2418', '#fff0cc');
      if (meOut) bigText(g, 'Você escorregou pra fora! 🫠', W / 2, H * 0.08 + 16, Math.min(30, W / 16), '#fff0cc');
      else if (t < 3.5) bigText(g, 'Ande segurando o dedo/mouse (ou setas). EMPURRA = espaço', W / 2, H * 0.16, Math.min(24, W / 22), '#fff');
      else bigText(g, 'A lama está encolhendo!', W / 2, H * 0.16, Math.min(22, W / 22), '#fff');
    },
  };
}
