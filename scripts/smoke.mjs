// Checagem rápida local: 3 jogadores, lobby, dado, 2 minigames. Precisa do mock-auth (8799) e do wrangler dev (8787).
import { chromium } from '/workspace/docao-boliche/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';
const BASE = process.argv[2] || 'http://127.0.0.1:8787/';
const AUTH = process.argv[3] || 'http://127.0.0.1:8799';
const OUT = '/workspace/docao-party-shots'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function player(nick, viewport, sala) {
  const page = await browser.newPage({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  page.on('pageerror', (e) => errors.push(nick + ': ' + e));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(nick + ': ' + m.text()); });
  await page.goto(`${BASE}?auth=${encodeURIComponent(AUTH)}${sala ? '&sala=' + sala : ''}`);
  await page.fill('#l-nick', nick); await page.fill('#l-pass', 'qualquer');
  await page.click('#login-form button');
  return page;
}
const A = await player('Matheus', { width: 1280, height: 720 });
await A.waitForSelector('#h-create:visible'); await A.screenshot({ path: OUT + '/1-home.png' });
await A.click('#h-create');
await A.waitForFunction(() => window.__party.state && window.__party.state.code);
const code = await A.evaluate(() => window.__party.state.code);
console.log('sala', code);
const B = await player('Bia', { width: 390, height: 844 }, code);
const C = await player('Paulo', { width: 1280, height: 720 }, code);
await A.waitForFunction(() => window.__party.state.players.length === 3);
await A.click('#sk-next'); await A.waitForTimeout(600);
await A.click('#r-rounds button[data-n="5"]'); await A.waitForTimeout(400);
await A.screenshot({ path: OUT + '/2-lobby.png' }); await B.screenshot({ path: OUT + '/2-lobby-celular.png' });
await A.click('#r-start');
const pages = [A, B, C];
let mgSeen = 0, lastPhase = '', shotMove = 0, t0 = Date.now(), mgDone = new Set();
while (Date.now() - t0 < 360000) {
  const s = await A.evaluate(() => window.__party.state);
  if (s.phase !== lastPhase) { console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s.phase, 'rodada', s.round, s.mg ? s.mg.id : '', s.players.map((p) => `${p.nick}@${p.pos} ${p.milho}🌽 ${p.coroas}👑`).join(' | ')); lastPhase = s.phase; }
  if (s.phase === 'turn') for (const p of pages) { if (await p.isVisible('#h-roll')) { await p.$eval('#h-roll', (b) => b.click()); } }
  if (s.phase === 'moving' && shotMove < 2) { await A.waitForTimeout(1800); await A.screenshot({ path: OUT + `/3-tabuleiro-${shotMove}.png` }); if (shotMove === 0) await B.screenshot({ path: OUT + '/3-tabuleiro-celular.png' }); shotMove++; }
  if (s.phase === 'mg_intro' && !mgDone.has('i' + s.round)) { mgDone.add('i' + s.round); await A.screenshot({ path: OUT + `/4-intro-${s.mg.id}.png` }); }
  if (s.phase === 'mg_play' && !mgDone.has('p' + s.round)) {
    mgDone.add('p' + s.round);
    await A.waitForTimeout(3600);
    // brinca um pouco: mexe o mouse/dedo
    for (let k = 0; k < 20; k++) { for (const [i, p] of pages.entries()) { const vp = p.viewportSize(); await p.mouse.move(vp.width * (0.3 + 0.4 * Math.abs(Math.sin(k * 0.7 + i))), vp.height * 0.6); } await A.waitForTimeout(150); }
    await A.screenshot({ path: OUT + `/5-jogo-${s.mg.id}.png` }); await B.screenshot({ path: OUT + `/5-jogo-${s.mg.id}-celular.png` });
  }
  if (s.phase === 'mg_result' && !mgDone.has('r' + s.round)) { mgDone.add('r' + s.round); mgSeen++; await A.screenshot({ path: OUT + `/6-resultado-${mgSeen}.png` }); console.log('resultado', JSON.stringify(s.results)); if (mgSeen >= 2) break; }
  await A.waitForTimeout(300);
}
console.log('erros', errors.length ? errors : 'nenhum');
await browser.close();
