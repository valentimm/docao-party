// 🏎️ Kart: uma volta na pista "feira" do Docão Kart (pista, física, drift e caixas copiadas do valentimm/docao-kart).
// Turbo de largada, faixas de turbo, drift com mini-turbo (azul/laranja) e caixas de item:
//   🌶️ Pimenta = turbo · 🥓 Bacon = cai atrás e faz rodar · 🟤 Lama = arremessa pra frente e deixa lento.
// As armadilhas (bacon/lama) são do SERVIDOR: todo mundo vê as mesmas e o bacon só derruba uma pessoa.
import { buildTrack, poseAt, project } from '../../kart/track.js';
import { spawnRacer, stepRacer, separate, stumble, TUNING } from '../../kart/drive.js';
import { createItemField, ITEM_RULES } from '../../kart/items.js';
import { drawFace, bigText } from './index.js';

const ITEMS = { pimenta: { emoji: '🌶️', name: 'Pimenta' }, bacon: { emoji: '🥓', name: 'Bacon' }, lama: { emoji: '🟤', name: 'Lama' } };
const PADS = [0.13, 0.36, 0.61, 0.83]; // faixas de turbo (posição na volta)
export function create(ctx) {
  const track = buildTrack('feira');
  const idx = Math.max(0, ctx.players.findIndex((p) => p.id === ctx.me));
  const racer = spawnRacer({ id: ctx.me, name: '', player: true }, track, { row: Math.floor(idx / 2), side: idx % 2 ? 1 : -1 });
  racer.player = true;
  const s0 = racer.travel;
  const boxes = createItemField(track, 4).boxes.map((b) => ({ ...b, hideUntil: 0 }));
  const pads = PADS.map((s) => { const p = poseAt(track, s, 0); return { s, x: p.x, z: p.z, yaw: p.yaw }; });
  let done = false, finishT = 0, item = null, rolling = 0, rollFace = 0, slowUntil = 0, startPress = null, startFx = '', stall = 0, fxText = '', fxT = 0, maxDrift = 0, sparks = 0, padCd = 0, prevBoostFrom = null, prevDrifting = false;
  let traps = ((ctx.mgInfo && ctx.mgInfo.traps) || []).slice();
  const rctx = { raceTime: 0, totalLaps: 1, onFinish: () => { done = true; finishT = rctx.raceTime; } };
  const progress = () => Math.max(0, Math.min(0.999, racer.travel - s0));
  const score = () => done ? 10000 + Math.max(0, Math.round((ctx.duration - finishT) * 100)) : Math.round(progress() * 1000);
  const fx = (txt) => { fxText = txt; fxT = 1.4; };
  let geo = { W: 800, H: 600 };
  const btns = () => { const { W, H } = geo; const s = Math.max(64, Math.min(96, Math.min(W, H) * 0.14)), y = H - s - 14;
    return { left: { x: 14, y, w: s, h: s }, right: { x: 24 + s, y, w: s, h: s }, drift: { x: W - 2 * s - 24, y, w: s, h: s }, item: { x: W - s - 14, y, w: s, h: s } }; };
  const inBtn = (b, p) => p && p.x !== undefined && p.x * geo.W >= b.x && p.x * geo.W <= b.x + b.w && p.y * geo.H >= b.y && p.y * geo.H <= b.y + b.h;
  const pressed = (b) => { for (const p of ctx.input.pointers.values()) if (inBtn(b, p)) return true; return false; };
  const itemTapped = () => { const B = btns(); for (const tp of ctx.input.taps) if (tp.key || inBtn(B.item, tp)) return true; return false; };
  function rank() { const mine = done ? 2 + (1 - finishT / 1000) : progress(); return 1 + [...ctx.others.values()].filter((d) => d && (d.f ? 2 + (1 - (d.ft || 999) / 1000) : d.p || 0) > mine).length; }
  function rollItem() { // quem está atrás ganha mais pimenta
    const n = ctx.players.length, r = rank(), back = n > 1 ? (r - 1) / (n - 1) : 0.5, u = Math.random();
    return u < 0.25 + back * 0.4 ? 'pimenta' : u < 0.25 + back * 0.4 + (1 - back) * 0.45 + 0.1 ? 'bacon' : 'lama';
  }
  function useItem() {
    if (!item || rolling > 0) return; const it = item; item = null;
    if (it === 'pimenta') { racer.speed = Math.min(TUNING.maxSpeed * TUNING.itemBoostMul, Math.max(racer.speed + 6, 15)); racer.boost = 1.4; racer.boostFrom = 'pamonha'; fx('🌶️ PIMENTA!'); ctx.act({ a: 'fx', fx: 'turbo' }); }
    else if (it === 'bacon') { const p = { x: racer.x - Math.sin(racer.yaw) * 2.6, z: racer.z - Math.cos(racer.yaw) * 2.6 }; ctx.act({ a: 'trap', kind: 'bacon', ...p }); fx('🥓 Bacon no chão!'); }
    else { const ahead = poseAt(track, (racer.s + 16 / track.length) % 1, racer.lateral * 0.5); ctx.act({ a: 'trap', kind: 'lama', x: ahead.x, z: ahead.z }); fx('🟤 Lama lá na frente!'); }
  }
  return {
    pre(t) { // turbo de largada: aperte ITEM/espaço/↑ no "1" (nem cedo, nem tarde)
      const B = btns(); const press = ctx.input.up || ctx.input.taps.some((tp) => tp.key || inBtn(B.item, tp));
      if (press && startPress === null) startPress = t;
    },
    update(dt, t) {
      if (!startFx) { startFx = 'x';
        if (startPress !== null && startPress >= -0.9 && startPress <= -0.1) { racer.speed = 12; racer.boost = 1.3; racer.boostFrom = 'pamonha'; fx('🚀 LARGADA PERFEITA!'); ctx.act({ a: 'fx', fx: 'start' }); }
        else if (startPress !== null && startPress < -0.9) { stall = 0.9; fx('💨 Queimou a largada!'); } }
      const B = btns();
      let steer = (ctx.input.left || pressed(B.left) ? 1 : 0) - (ctx.input.right || pressed(B.right) ? 1 : 0); // + = esquerda (convenção do docao-kart)
      const drift = ctx.input.drift || pressed(B.drift);
      if (itemTapped() || (ctx.input.up && !this._upWas)) useItem(); this._upWas = ctx.input.up;
      stall = Math.max(0, stall - dt);
      racer.speedMul = ctx.serverNow() < slowUntil ? 0.55 : 1;
      const input = { throttle: stall > 0 ? 0 : 1, brake: 0, reverse: false, steer, drift };
      const n = Math.max(1, Math.ceil(dt * 60));
      for (let k = 0; k < n; k++) {
        rctx.raceTime = t - dt + (dt * (k + 1)) / n;
        stepRacer(racer, input, dt / n, track, rctx); separate([racer], track);
        if (racer.drifting) maxDrift = racer.driftTime;
        if (prevDrifting && !racer.drifting) { // soltou o drift: mini-turbo azul (curto) ou laranja (longo)
          if (racer.boostFrom === 'drift') { const big = maxDrift >= 2.2; racer.boost = big ? 1.3 : 0.8; if (big) { racer.boostFrom = 'pamonha'; fx('🔥 MINI-TURBO LARANJA!'); } else fx('💙 Mini-turbo!'); }
          maxDrift = 0;
        }
        prevDrifting = racer.drifting;
      }
      sparks = racer.drifting ? (racer.driftTime >= 2.2 ? 2 : racer.driftTime >= TUNING.driftMin ? 1 : 0) : 0;
      // faixas de turbo
      padCd = Math.max(0, padCd - dt);
      for (const p of pads) if (padCd <= 0 && Math.hypot(racer.x - p.x, racer.z - p.z) < 3.2) { racer.boost = Math.max(racer.boost, 1.0); racer.boostFrom = 'pamonha'; racer.speed = Math.max(racer.speed, 16); padCd = 0.6; fx('⚡ TURBO!'); }
      // caixas de item (cada um vê as suas)
      const now = performance.now();
      if (rolling > 0) { rolling -= dt; rollFace = Math.floor(now / 90) % 3; if (rolling <= 0) item = this._award; }
      else if (!item) for (const b of boxes) if (now > b.hideUntil && Math.hypot(racer.x - b.x, racer.z - b.z) < ITEM_RULES.pickupRadius) { b.hideUntil = now + ITEM_RULES.respawn * 1000; this._award = rollItem(); rolling = 1.1; break; }
      // armadilhas do servidor
      const sn = ctx.serverNow(); traps = traps.filter((tr) => tr.until > sn);
      for (const tr of traps) {
        if (tr.owner === ctx.me && sn - tr.at < 1500) continue;
        const d = Math.hypot(racer.x - tr.x, racer.z - tr.z);
        if (tr.kind === 'bacon' && d < 1.6 && !tr.hit) { tr.hit = true; if (stumble(racer, 'casca', racer.lateral >= 0 ? -1 : 1)) fx('🥓 Escorregou no bacon!'); ctx.act({ a: 'hit', id: tr.id }); }
        if (tr.kind === 'lama' && d < 3.2 && sn > slowUntil) { slowUntil = sn + 1400; fx('🟤 Atolou na lama!'); }
      }
      if (done && !ctx.finished) ctx.finish(score());
      fxT = Math.max(0, fxT - dt);
      ctx.sendState({ x: +racer.x.toFixed(1), z: +racer.z.toFixed(1), y: +racer.yaw.toFixed(2), p: +progress().toFixed(3), f: done ? 1 : 0, ft: done ? +finishT.toFixed(2) : undefined, lv: done ? '🏁 ' + finishT.toFixed(1).replace('.', ',') + 's' : Math.round(progress() * 100) + '%' }, done);
    },
    onEvent(ev) {
      if (ev.kind === 'trap') traps.push(ev.trap);
      else if (ev.kind === 'trapgone') traps = traps.filter((tr) => tr.id !== ev.id);
    },
    score,
    draw(g, W, H, t) {
      geo = { W, H };
      g.fillStyle = '#6fb544'; g.fillRect(0, 0, W, H);
      const S = Math.min(W, H) / 34, cy = H * 0.64;
      const c = Math.cos(racer.yaw), s = Math.sin(racer.yaw);
      g.save();
      g.transform(-S * c, -S * s, S * s, -S * c, W / 2 - (-S * c * racer.x + S * s * racer.z), cy - (-S * s * racer.x - S * c * racer.z));
      const pts = track.points;
      const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z))); g.closePath(); };
      g.lineJoin = 'round';
      path(); g.strokeStyle = '#d8261c'; g.lineWidth = (track.halfWidth + 0.9) * 2; g.stroke();
      path(); g.strokeStyle = '#ffffff'; g.setLineDash([2.4, 2.4]); g.stroke(); g.setLineDash([]);
      path(); g.strokeStyle = '#5b5560'; g.lineWidth = track.halfWidth * 2; g.stroke();
      path(); g.strokeStyle = '#ffffffaa'; g.lineWidth = 0.25; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]);
      const p0 = pts[0];
      for (let k = -6; k < 6; k++) for (let r = 0; r < 2; r++) { g.fillStyle = (k + r) % 2 ? '#111' : '#fff'; const lx = p0.x + p0.nx * (k + 0.5) * (track.halfWidth / 6) + p0.tx * (r - 1) * 0.7, lz = p0.z + p0.nz * (k + 0.5) * (track.halfWidth / 6) + p0.tz * (r - 1) * 0.7; g.fillRect(lx - 0.35, lz - 0.35, track.halfWidth / 6 + 0.1, 0.7); }
      // faixas de turbo (setas laranja piscando)
      for (const p of pads) { g.save(); g.translate(p.x, p.z); g.rotate(-p.yaw); g.fillStyle = '#ff6f3c'; g.fillRect(-2.6, -3, 5.2, 6); g.fillStyle = Math.sin(t * 10) > 0 ? '#ffd23f' : '#fff0cc';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-1.8, -2 + k * 1.6); g.lineTo(0, -0.8 + k * 1.6); g.lineTo(1.8, -2 + k * 1.6); g.lineTo(1.8, -1.3 + k * 1.6); g.lineTo(0, -0.1 + k * 1.6); g.lineTo(-1.8, -1.3 + k * 1.6); g.fill(); } g.restore(); }
      g.restore();
      const toScreen = (x, z) => { const dx = x - racer.x, dz = z - racer.z; return { x: W / 2 + (-c * dx + s * dz) * S, y: cy + (-s * dx - c * dz) * S }; };
      const now = performance.now();
      for (const b of boxes) { if (now < b.hideUntil) continue; const q = toScreen(b.x, b.z); if (q.x < -30 || q.x > W + 30 || q.y < -30 || q.y > H + 30) continue; const r = S * 0.9;
        g.save(); g.translate(q.x, q.y); g.rotate(t * 1.5); g.fillStyle = `hsl(${(t * 120) % 360},90%,60%)`; g.globalAlpha = 0.9; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); bigText(g, '?', q.x, q.y, r * 1.4, '#fff'); }
      for (const tr of traps) { const q = toScreen(tr.x, tr.z); if (q.x < -40 || q.x > W + 40 || q.y < -40 || q.y > H + 40) continue;
        if (tr.kind === 'lama') { g.fillStyle = '#6b4226dd'; g.beginPath(); g.ellipse(q.x, q.y, S * 3, S * 2.2, 0.4, 0, 7); g.fill(); }
        else { g.font = `${S * 2}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🥓', q.x, q.y); } }
      const sz = S * 3.2;
      for (const p of ctx.players) {
        if (p.id === ctx.me) continue; const d = ctx.others.get(p.id); if (!d || typeof d.x !== 'number') continue;
        const q = toScreen(d.x, d.z); if (q.x < -60 || q.x > W + 60 || q.y < -60 || q.y > H + 60) continue;
        g.fillStyle = '#00000044'; g.beginPath(); g.ellipse(q.x, q.y + sz * 0.1, sz * 0.35, sz * 0.15, 0, 0, 7); g.fill();
        drawFace(g, p.img, q.x, q.y - sz * 0.1, sz, 0.55);
      }
      // meu kart: faíscas do drift, chama do turbo
      if (racer.boost > 0) { g.fillStyle = racer.boostFrom === 'pamonha' ? '#ff6f3c' : '#6ad1ff'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(W / 2 + (k % 2 ? 8 : -8), cy + sz * 0.5 + 6 + Math.random() * 16, 5 + Math.random() * 5, 0, 7); g.fill(); } }
      if (sparks) { g.fillStyle = sparks === 2 ? '#ff9a2e' : '#59c8ff'; for (let k = 0; k < 6; k++) { const sx = W / 2 + (k % 2 ? 1 : -1) * sz * 0.38, sy = cy + sz * 0.42; g.beginPath(); g.arc(sx + (Math.random() - 0.5) * 14, sy + Math.random() * 12, 3 + Math.random() * 3, 0, 7); g.fill(); } }
      const me = ctx.players.find((p) => p.id === ctx.me);
      const tilt = racer.stun > 0 ? Math.sin(t * 30) * 0.4 : racer.drifting ? -racer.driftSide * 0.15 : 0;
      g.save(); g.translate(W / 2, cy); g.rotate(tilt);
      g.fillStyle = '#d8261c'; g.beginPath(); g.roundRect(-sz * 0.32, -sz * 0.05, sz * 0.64, sz * 0.5, 6); g.fill();
      g.fillStyle = '#111'; for (const [ox, oy] of [[-0.36, 0.02], [0.28, 0.02], [-0.36, 0.34], [0.28, 0.34]]) g.fillRect(ox * sz, oy * sz, sz * 0.08, sz * 0.12);
      drawFace(g, me && me.img, 0, -sz * 0.1, sz, ctx.serverNow() < slowUntil ? 0.7 : 1);
      g.restore();
      // minimapa
      const b = track.bounds, mw = Math.min(W, H) * 0.22, ms = mw / Math.max(b.maxX - b.minX, b.maxZ - b.minZ), mx = 12, my = 54;
      g.fillStyle = '#00000055'; g.fillRect(mx - 6, my - 6, mw + 12, mw + 12);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => { const X = mx + (p.x - b.minX) * ms, Y = my + (p.z - b.minZ) * ms; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke();
      for (const p of ctx.players) { const d = p.id === ctx.me ? racer : ctx.others.get(p.id); if (!d || typeof d.x !== 'number') continue; g.fillStyle = p.id === ctx.me ? '#ffd23f' : '#ff6f5a'; g.beginPath(); g.arc(mx + (d.x - b.minX) * ms, my + (d.z - b.minZ) * ms, p.id === ctx.me ? 5 : 3.5, 0, 7); g.fill(); }
      // item na mão
      const ib = { x: W / 2 - 34, y: H - 82, s: 68 }; g.fillStyle = '#3b2418cc'; g.fillRect(ib.x, ib.y, ib.s, ib.s); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.strokeRect(ib.x, ib.y, ib.s, ib.s);
      const showIt = rolling > 0 ? ['pimenta', 'bacon', 'lama'][rollFace] : item;
      if (showIt) { g.font = `44px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ITEMS[showIt].emoji, ib.x + ib.s / 2, ib.y + ib.s / 2 + 2); }
      // botões (toque) — no computador: ← → viram, Shift/X = drift, espaço/↑ = item
      const B = btns();
      const btn = (bb, label, on) => { g.fillStyle = on ? '#ffd23fdd' : '#3b241899'; g.beginPath(); g.roundRect(bb.x, bb.y, bb.w, bb.h, 16); g.fill(); bigText(g, label, bb.x + bb.w / 2, bb.y + bb.h / 2, Math.min(28, bb.w * 0.3), on ? '#3b2418' : '#fff0cc', on ? '#fff0cc' : '#3b2418'); };
      btn(B.left, '◀', ctx.input.left || pressed(B.left)); btn(B.right, '▶', ctx.input.right || pressed(B.right));
      btn(B.drift, 'DRIFT', ctx.input.drift || pressed(B.drift)); btn(B.item, item ? 'ITEM' : '—', false);
      bigText(g, done ? `Chegou! ${finishT.toFixed(1).replace('.', ',')} s` : `${Math.round(progress() * 100)}% da volta · ${rank()}º lugar`, W / 2, 62, Math.min(26, W / 18), done ? '#ffd23f' : '#fff');
      if (fxT > 0) bigText(g, fxText, W / 2, H * 0.3, Math.min(40, W / 12), '#ffd23f');
      else if (t < 3) bigText(g, 'Segure DRIFT (Shift) na curva e solte = mini-turbo · ITEM = espaço', W / 2, H * 0.3, Math.min(22, W / 22), '#fff');
    },
    _test: { racer, get item() { return item; }, set item(v) { item = v; }, useItem: () => useItem(), traps: () => traps },
  };
}
