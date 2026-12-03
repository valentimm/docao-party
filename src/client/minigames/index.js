// ============================================================
//  Moldura dos minigames: canvas 2D, entrada (teclado/toque), relógio do servidor, estado ao vivo dos outros.
//  Cada minigame exporta create(ctx) -> { update(dt, t), draw(g, W, H, t), score(), onState?(id, d), destroy? }.
//  t = segundos desde a largada (relógio do servidor). O jogo chama ctx.finish(score) quando acaba pra você.
// ============================================================
import { mulberry32 } from '../../shared/board.js';
import * as bacon from './bacon.js';
import * as chuva from './chuva.js';
import * as ronco from './ronco.js';
import * as rabicho from './rabicho.js';
import * as barro from './barro.js';
import * as lama from './lama.js';
import * as boliche from './boliche.js';
import * as kart from './kart.js';

export const GAMES = { bacon, chuva, ronco, rabicho, barro, lama, boliche, kart };

export function runMinigame({ id, seed, startAt, endAt, me, players, serverNow, send, onFinish, canvas, getSrv, getMg, act }) {
  const mod = GAMES[id]; if (!mod) return null;
  const g = canvas.getContext('2d');
  const input = { pointers: new Map(), drift: false, left: false, right: false, up: false, back: false, space: false, px: null, py: null, down: false, mash: 0, taps: [], get hold() { return this.down || this.right || this.up || this.space; } };
  let finished = false, raf = 0, last = performance.now(), lastSend = 0, W = 0, H = 0, dpr = 1;
  const others = new Map();
  const ctx = {
    me, players, input, rng: mulberry32(seed), seed,
    duration: (endAt - startAt) / 1000,
    sendState(d, force = false) { const t = performance.now(); if (force || t - lastSend > 90) { lastSend = t; send(d); } },
    others,
    serverNow, startAt, endAt,
    get srv() { return getSrv ? getSrv() : null; },
    get mgInfo() { return getMg ? getMg() : null; }, // estado do minigame que veio do servidor (ex.: armadilhas do kart) // estado do minigame que o servidor controla (Barro)
    act(d) { if (act) act(d); },
    finish(score) { if (finished) return; finished = true; onFinish(score); },
    get finished() { return finished; },
  };
  const game = mod.create(ctx);
  const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; };
  resize(); window.addEventListener('resize', resize);
  const key = (e, v) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') input.left = v; else if (k === 'arrowright' || k === 'd') input.right = v;
    else if (k === 'arrowup' || k === 'w') input.up = v;
    else if (k === 'arrowdown' || k === 's') input.back = v;
    else if (k === 'shift' || k === 'x') input.drift = v;
    else if (k === ' ') { input.space = v; if (v && !e.repeat) { input.mash++; input.taps.push({ key: true, at: performance.now() / 1000 }); } } else return;
    e.preventDefault();
  };
  const kd = (e) => key(e, true), ku = (e) => key(e, false);
  // vários dedos ao mesmo tempo (botões do kart); px/py/down continuam sendo o último dedo
  const pm = (e) => { const r = canvas.getBoundingClientRect(); input.px = (e.clientX - r.left) / r.width; input.py = (e.clientY - r.top) / r.height; if (input.pointers.has(e.pointerId)) input.pointers.set(e.pointerId, { x: input.px, y: input.py }); };
  const pd = (e) => { input.down = true; input.mash++; input.pointers.set(e.pointerId, {}); pm(e); input.taps.push({ x: input.px, y: input.py, at: performance.now() / 1000 }); };
  const pu = (e) => { input.pointers.delete(e.pointerId); input.down = input.pointers.size > 0; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  canvas.addEventListener('pointermove', pm); canvas.addEventListener('pointerdown', pd); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const nowP = performance.now(); const dt = Math.min(0.25, (nowP - last) / 1000); last = nowP;
    const t = (serverNow() - startAt) / 1000;
    if (t < 0 && game.pre) game.pre(t); // antes da largada (ex.: turbo de largada do kart)
    if (t < 0 || finished) input.taps.length = 0;
    if (t >= 0 && !finished) {
      game.update(dt, t);
      input.taps.length = 0;
      if (!finished && serverNow() >= endAt) ctx.finish(game.score());
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.draw(g, W, H, Math.max(0, t));
  };
  loop();
  return {
    onState(pid, d) { others.set(pid, d); if (game.onState) game.onState(pid, d); },
    onEvent(ev) { if (game.onEvent) game.onEvent(ev, serverNow()); },
    destroy() { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      canvas.removeEventListener('pointermove', pm); canvas.removeEventListener('pointerdown', pd); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); if (game.destroy) game.destroy(); },
    get finished() { return finished; },
    score: () => game.score(),
  };
}

// utilidades de desenho compartilhadas
export function drawFace(g, img, x, y, size, alpha = 1) {
  if (!img || !img.complete || !img.naturalWidth) { g.fillStyle = '#f8b22e'; g.beginPath(); g.arc(x, y, size / 2, 0, Math.PI * 2); g.fill(); return; }
  g.save(); g.globalAlpha = alpha; g.drawImage(img, x - size / 2, y - size * 0.6, size, size * 1.2); g.restore();
}
export function bigText(g, text, x, y, size, fill = '#ffd23f', stroke = '#3b2418') {
  g.font = `900 ${size}px Trebuchet MS, Arial`;
  const maxW = (g.canvas.clientWidth || 800) * 0.94, w = g.measureText(text).width; // não deixa o texto sair da tela (celular)
  if (w > maxW) { size = Math.max(10, Math.floor(size * maxW / w)); g.font = `900 ${size}px Trebuchet MS, Arial`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size / 6; g.strokeStyle = stroke; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
}
