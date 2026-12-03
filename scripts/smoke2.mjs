// Checagem rápida da fase 2: Ronco, Rabicho e Barro com 3 jogadores (wrangler dev com MG_ORDER + mock-auth).
import { chromium } from '/workspace/docao-boliche/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8787/', AUTH = 'http://127.0.0.1:8799';
const OUT = '/workspace/docao-party-shots/fase2'; mkdirSync(OUT, { recursive: true });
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
while (Date.now() - t0 < 420000 && results < 3) {
  const s = await A.evaluate(() => window.__party.state);
  if (s.phase !== last) { last = s.phase; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s.phase, s.mg ? s.mg.id : ''); }
  if (s.phase === 'turn') for (const p of pages) if (await p.isVisible('#h-roll')) await p.$eval('#h-roll', (b) => b.click());
  if (s.phase === 'mg_play' && Date.now() > s.mg.startAt + 300) {
    const id = s.mg.id;
    if (id === 'ronco') { for (const [i, p] of pages.entries()) { if (i < 2) { await p.mouse.move(300, 300); await p.mouse.down(); } } await A.waitForTimeout(2500); if (!shot.has(id)) { shot.add(id); await A.screenshot({ path: OUT + '/ronco.png' }); await B.screenshot({ path: OUT + '/ronco-celular.png' }); } }
    if (id === 'rabicho') { for (let k = 0; k < 25; k++) for (const [i, p] of pages.entries()) if (k % (i + 1) === 0) await p.mouse.click(200, 200); if (!shot.has(id)) { shot.add(id); await A.screenshot({ path: OUT + '/rabicho-giro.png' }); await A.waitForTimeout(9000); await A.screenshot({ path: OUT + '/rabicho-voo.png' }); } }
    if (id === 'barro') {
      for (const p of pages) { const mine = await p.evaluate(() => { const s = window.__party.state; return s.mg.srv && s.mg.srv.holder === window.__party.myId; }); if (mine) await p.keyboard.press('Space'); }
      if (!shot.has(id)) { await A.waitForTimeout(400); shot.add(id); await A.screenshot({ path: OUT + '/barro.png' }); await B.screenshot({ path: OUT + '/barro-celular.png' }); }
      await A.waitForTimeout(700);
    }
  }
  if (s.phase === 'mg_result' && !shot.has('r' + s.round)) { shot.add('r' + s.round); results++; for (const p of pages) await p.mouse.up(); await A.screenshot({ path: OUT + `/resultado-${s.mg.id}.png` }); console.log('resultado', s.mg.id, JSON.stringify(s.results.map((r) => [r.id, r.score, r.place, r.prize]))); }
  await A.waitForTimeout(250);
}
console.log('erros', errors.length ? errors : 'nenhum');
await browser.close();
