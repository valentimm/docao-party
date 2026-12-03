// Checagem rápida da rodada de ajustes: Boliche (mira/força/efeito) e Kart (itens, turbo, drift) com 3 jogadores (wrangler dev com MG_ORDER + mock-auth).
import { chromium } from '/workspace/docao-boliche/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8787/', AUTH = 'http://127.0.0.1:8799';
const OUT = '/workspace/docao-party-shots/ajustes'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function player(nick, viewport, sala) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => errors.push(nick + ': ' + e)); page.on('console', (m) => { if (m.type() === 'error') errors.push(nick + ': ' + m.text()); });
  await page.goto(`${BASE}?auth=${encodeURIComponent(AUTH)}${sala ? '&sala=' + sala : ''}`);
  await page.fill('#l-nick', nick); await page.fill('#l-pass', 'x'); await page.click('#login-form button'); return page;
}
const A = await player('Matheus', { width: 1280, height: 720 });
await A.waitForSelector('#h-create:visible'); await A.click('#h-create');
await A.waitForFunction(() => window.__party.state && window.__party.state.code);
const code = await A.evaluate(() => window.__party.state.code);
const B = await player('Bia', { width: 390, height: 844 }, code), C = await player('Paulo', { width: 1280, height: 720 }, code);
await A.waitForFunction(() => window.__party.state.players.length === 3);
await A.click('#r-rounds button[data-n="5"]'); await A.waitForTimeout(300); await A.click('#r-start');
const pages = [A, B, C]; const shot = new Set(); let results = 0, last = '', t0 = Date.now();
while (Date.now() - t0 < 420000 && results < 2) {
  const s = await A.evaluate(() => window.__party.state);
  if (s.phase !== last) { last = s.phase; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s.phase, s.mg ? s.mg.id : ''); }
  if (s.phase === 'turn') for (const p of pages) if (await p.isVisible('#h-roll')) await p.$eval('#h-roll', (b) => b.click());
  if (s.phase === 'mg_play' && Date.now() > s.mg.startAt + 300) {
    const id = s.mg.id;
    if (id === 'lama') { for (const [i, p] of pages.entries()) { const vp = p.viewportSize(); await p.mouse.move(vp.width * (i === 0 ? 0.5 : 0.9), vp.height * 0.5); await p.mouse.down(); if (i === 0) await p.keyboard.press('Space'); }
      await A.waitForTimeout(1500); if (!shot.has(id)) { shot.add(id); await A.screenshot({ path: OUT + '/lama.png' }); await B.screenshot({ path: OUT + '/lama-celular.png' }); } }
    if (id === 'boliche') { for (const k of [600, 500, 400, 650, 550, 450, 700, 520, 430, 610, 480, 390]) { await A.waitForTimeout(k); for (const p of pages) await p.keyboard.press('Space'); if (!shot.has('b' + k)) { shot.add('b' + k); await A.screenshot({ path: OUT + `/boliche-${k}.png` }); await B.screenshot({ path: OUT + `/boliche-celular-${k}.png` }); } } await A.waitForTimeout(3000); }
    if (id === 'kart') { const vp = B.viewportSize();
      for (const p of pages) { await p.keyboard.down('Shift'); await p.keyboard.down('ArrowLeft'); }
      await B.mouse.move(vp.width - 50, vp.height - 50); await B.mouse.down(); await A.waitForTimeout(400); await B.mouse.up();
      await A.waitForTimeout(900); for (const p of pages) { await p.keyboard.up('ArrowLeft'); await p.keyboard.up('Shift'); await p.keyboard.press('Space'); }
      if (!shot.has('k' + (shot.size % 3))) { shot.add('k' + (shot.size % 3)); await A.screenshot({ path: OUT + `/kart-${shot.size}.png` }); await B.screenshot({ path: OUT + `/kart-celular-${shot.size}.png` }); }
      const tr = await A.evaluate(() => ((window.__party.state.mg || {}).traps || []).length); if (tr) console.log('armadilhas no servidor', tr); }
  }
  if (s.phase === 'mg_result' && !shot.has('r' + s.round)) { shot.add('r' + s.round); results++; for (const p of pages) await p.mouse.up(); await A.screenshot({ path: OUT + `/resultado-${s.mg.id}.png` }); console.log('resultado', s.mg.id, JSON.stringify(s.results.map((r) => [r.id, r.score, r.place, r.prize]))); }
  await A.waitForTimeout(250);
}
console.log('erros', errors.length ? errors : 'nenhum');
await browser.close();
