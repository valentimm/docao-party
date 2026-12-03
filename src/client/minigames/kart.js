// 🏎️ Kart: uma volta na pista "feira" do Docão Kart (física e pista copiadas do valentimm/docao-kart). Quem fechar a volta primeiro ganha.
// Cada um pilota o seu; os outros aparecem como fantasminhas (sem batida), pela posição que mandam ao vivo.
import { buildTrack } from '../../kart/track.js';
import { spawnRacer, stepRacer, separate } from '../../kart/drive.js';
import { drawFace, bigText } from './index.js';

export function create(ctx) {
  const track = buildTrack('feira');
  const idx = Math.max(0, ctx.players.findIndex((p) => p.id === ctx.me));
  const racer = spawnRacer({ id: ctx.me, name: '' }, track, { row: Math.floor(idx / 2), side: idx % 2 ? 1 : -1 });
  const s0 = racer.travel;
  let done = false, finishT = 0;
  const rctx = { raceTime: 0, totalLaps: 1, onFinish: () => { done = true; finishT = rctx.raceTime; } };
  const progress = () => Math.max(0, Math.min(0.999, racer.travel - s0));
  const score = () => done ? 10000 + Math.max(0, Math.round((ctx.duration - finishT) * 100)) : Math.round(progress() * 1000);
  let shown = { x: racer.x, z: racer.z };
  return {
    update(dt, t) {
      let steer = (ctx.input.left ? 1 : 0) - (ctx.input.right ? 1 : 0); // + = esquerda (convenção do docao-kart)
      if (!steer && ctx.input.down && ctx.input.px !== null) steer = ctx.input.px < 0.5 ? 1 : -1;
      const input = { throttle: 1, brake: ctx.input.up ? 0 : 0, reverse: false, steer, drift: false };
      const n = Math.max(1, Math.ceil(dt * 60));
      for (let k = 0; k < n; k++) { rctx.raceTime = t - dt + (dt * (k + 1)) / n; stepRacer(racer, input, dt / n, track, rctx); separate([racer], track); }
      if (done && !ctx.finished) ctx.finish(score());
      ctx.sendState({ x: +racer.x.toFixed(1), z: +racer.z.toFixed(1), y: +racer.yaw.toFixed(2), p: +progress().toFixed(3), f: done ? 1 : 0, lv: done ? '🏁 ' + finishT.toFixed(1).replace('.', ',') + 's' : Math.round(progress() * 100) + '%' }, done);
    },
    score,
    draw(g, W, H, t) {
      g.fillStyle = '#6fb544'; g.fillRect(0, 0, W, H);
      const S = Math.min(W, H) / 34, cy = H * 0.68;
      shown = racer;
      const c = Math.cos(racer.yaw), s = Math.sin(racer.yaw);
      g.save();
      // mundo -> tela com o kart sempre apontando pra cima (esquerda do piloto = esquerda da tela)
      g.transform(-S * c, -S * s, S * s, -S * c, W / 2 - (-S * c * racer.x + S * s * racer.z), cy - (-S * s * racer.x - S * c * racer.z));
      const pts = track.points;
      const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.closePath(); };
      g.lineJoin = 'round';
      path(); g.strokeStyle = '#d8261c'; g.lineWidth = (track.halfWidth + 0.9) * 2; g.stroke();
      path(); g.strokeStyle = '#ffffff'; g.setLineDash([2.4, 2.4]); g.stroke(); g.setLineDash([]);
      path(); g.strokeStyle = '#5b5560'; g.lineWidth = track.halfWidth * 2; g.stroke();
      path(); g.strokeStyle = '#ffffffaa'; g.lineWidth = 0.25; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]);
      // linha de chegada xadrez
      const p0 = pts[0];
      for (let k = -6; k < 6; k++) for (let r = 0; r < 2; r++) {
        g.fillStyle = (k + r) % 2 ? '#111' : '#fff';
        const lx = p0.x + p0.nx * (k + 0.5) * (track.halfWidth / 6) + p0.tx * (r - 1) * 0.7, lz = p0.z + p0.nz * (k + 0.5) * (track.halfWidth / 6) + p0.tz * (r - 1) * 0.7;
        g.fillRect(lx - 0.35, lz - 0.35, track.halfWidth / 6 + 0.1, 0.7);
      }
      g.restore();
      const toScreen = (x, z) => { const dx = x - racer.x, dz = z - racer.z; return { x: W / 2 + (-c * dx + s * dz) * S, y: cy + (-s * dx - c * dz) * S }; };
      const sz = S * 3.2;
      for (const p of ctx.players) {
        if (p.id === ctx.me) continue; const d = ctx.others.get(p.id); if (!d || typeof d.x !== 'number') continue;
        const q = toScreen(d.x, d.z); if (q.x < -60 || q.x > W + 60 || q.y < -60 || q.y > H + 60) continue;
        g.fillStyle = '#00000044'; g.beginPath(); g.ellipse(q.x, q.y + sz * 0.1, sz * 0.35, sz * 0.15, 0, 0, 7); g.fill();
        drawFace(g, p.img, q.x, q.y - sz * 0.1, sz, 0.55);
      }
      const me = ctx.players.find((p) => p.id === ctx.me);
      g.fillStyle = '#d8261c'; g.beginPath(); g.roundRect(W / 2 - sz * 0.32, cy - sz * 0.05, sz * 0.64, sz * 0.5, 6); g.fill();
      g.fillStyle = '#111'; for (const [ox, oy] of [[-0.36, 0.02], [0.28, 0.02], [-0.36, 0.34], [0.28, 0.34]]) g.fillRect(W / 2 + ox * sz, cy + oy * sz, sz * 0.08, sz * 0.12);
      drawFace(g, me && me.img, W / 2, cy - sz * 0.1, sz);
      // minimapa
      const b = track.bounds, mw = Math.min(W, H) * 0.26, ms = mw / Math.max(b.maxX - b.minX, b.maxZ - b.minZ), mx = 12, my = H - mw - 12;
      g.fillStyle = '#00000055'; g.fillRect(mx - 6, my - 6, mw + 12, mw + 12);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => { const X = mx + (p.x - b.minX) * ms, Y = my + (p.z - b.minZ) * ms; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke();
      for (const p of ctx.players) { const d = p.id === ctx.me ? racer : ctx.others.get(p.id); if (!d || typeof d.x !== 'number') continue; g.fillStyle = p.id === ctx.me ? '#ffd23f' : '#ff6f5a'; g.beginPath(); g.arc(mx + (d.x - b.minX) * ms, my + (d.z - b.minZ) * ms, p.id === ctx.me ? 5 : 3.5, 0, 7); g.fill(); }
      const ahead = [...ctx.others.values()].filter((d) => d && (d.f ? 2 : d.p || 0) > (done ? 1.5 : progress())).length;
      bigText(g, done ? `Chegou! ${finishT.toFixed(1).replace('.', ',')} s` : `${Math.round(progress() * 100)}% da volta · ${ahead + 1}º lugar`, W / 2, H * 0.08 + 14, Math.min(28, W / 18), done ? '#ffd23f' : '#fff');
      if (t < 3) bigText(g, 'Acelera sozinho! Vire com ← → ou segure no lado esquerdo/direito da tela', W / 2, H * 0.2, Math.min(24, W / 22), '#fff');
    },
  };
}
