// ============================================================
//  Docão Party: telas, conta (a mesma do Docão Shooter), sala online, tabuleiro e minigames.
// ============================================================
import './style.css';
import { initBoard, setPlayers, setCoroa, setFocus, playMove, settleMove, emote, setPaused } from './board3d.js';
import { portrait, portraitImage } from './studio.js';
import { runMinigame } from './minigames/index.js';
import { minigameById, fmtScore } from '../shared/minigames.js';
import { ROUND_OPTIONS, MAX_PLAYERS, COROA_PRICE, MINIGAME_PRIZES } from '../shared/board.js';
import { SKINS } from '../shooter/skins.js';

const q = new URLSearchParams(location.search);
const AUTH_URL = (q.get('auth') || 'https://docao-shooter-server.valentimm.workers.dev').replace(/\/+$/, '');
const SERVER = (q.get('server') || location.origin).replace(/\/+$/, '');
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------- conta ----------------
const TOKEN_KEY = 'docao.party.auth', SKIN_KEY = 'docao.party.skin';
let token = localStorage.getItem(TOKEN_KEY) || '';
let account = null;
async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {}; if (body) headers['Content-Type'] = 'application/json'; if (auth && token) headers.Authorization = 'Bearer ' + token;
  try {
    const r = await fetch(AUTH_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch (e) { return { ok: false, status: 0, data: { error: 'Sem conexão com o servidor de contas.' } }; }
}
async function loadMe() {
  if (!token) return null;
  const r = await api('/api/me', { auth: true });
  if (r.ok && r.data.account) { account = r.data.account; return account; }
  if (r.status === 401) { token = ''; localStorage.removeItem(TOKEN_KEY); }
  return null;
}

// ---------------- telas ----------------
const SCREENS = ['s-login', 's-home', 's-room', 's-final'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
function toast(text, kind = 'info', ms = 3200) {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text; $('toasts').appendChild(el);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  setTimeout(() => el.remove(), ms);
}
let bannerT = 0;
function banner(text, ms = 1800) { const b = $('banner'); b.textContent = text; b.classList.remove('hidden'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.add('hidden'), ms); }

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault(); $('l-err').textContent = '';
  const btn = e.submitter; if (btn) btn.disabled = true;
  const r = await api('/api/auth/login', { method: 'POST', body: { nick: $('l-nick').value.trim(), password: $('l-pass').value } });
  if (btn) btn.disabled = false;
  if (!r.ok || !r.data.token) { $('l-err').textContent = r.data.error || 'Não deu certo. Tente de novo.'; return; }
  token = r.data.token; localStorage.setItem(TOKEN_KEY, token); account = r.data.account; $('l-pass').value = '';
  await loadMe(); goHome();
});
$('h-logout').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST', auth: true }); token = ''; account = null; localStorage.removeItem(TOKEN_KEY); show('s-login'); });
$('h-create').addEventListener('click', async () => {
  $('h-err').textContent = '';
  try { const r = await fetch(SERVER + '/api/sala', { method: 'POST' }); const d = await r.json(); joinRoom(d.code); }
  catch (e) { $('h-err').textContent = 'Não consegui criar a sala. Tente de novo.'; }
});
$('join-form').addEventListener('submit', (e) => { e.preventDefault(); const c = $('h-code').value.trim().toUpperCase(); if (/^[A-Z0-9]{4}$/.test(c)) joinRoom(c); else $('h-err').textContent = 'O código tem 4 letras.'; });
function goHome(err = '') {
  leaveRoom(false);
  if (!account) return show('s-login');
  $('h-nick').textContent = account.nick; $('h-err').textContent = err; show('s-home');
  const want = (q.get('sala') || '').toUpperCase();
  if (want && !err && /^[A-Z0-9]{4}$/.test(want)) { q.delete('sala'); joinRoom(want); }
}

// ---------------- sala online ----------------
let ws = null, code = '', myId = '', state = null, skins = [], customLook = null, clockOff = 0, retry = 0, wantRoom = false, lastPhase = '', mg = null, mgKey = '';
const serverNow = () => Date.now() + clockOff;
function joinRoom(c) {
  code = c; wantRoom = true; retry = 0;
  const u = new URL(location.href); u.searchParams.set('sala', code); history.replaceState(null, '', u);
  connect();
}
function connect() {
  if (ws) { try { ws.close(); } catch (e) { /* */ } }
  const sock = new WebSocket(SERVER.replace(/^http/, 'ws') + '/ws/' + code); ws = sock;
  sock.onopen = () => { sock.send(JSON.stringify({ t: 'hello', token, skin: localStorage.getItem(SKIN_KEY) || undefined })); ping(); };
  sock.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  sock.onclose = () => {
    if (ws !== sock || !wantRoom) return;
    if (retry++ < 8) { toast('Conexão caiu, reconectando…', 'bad'); setTimeout(() => { if (wantRoom && ws === sock) connect(); }, 1200 + retry * 400); }
    else goHome('Perdi a conexão com a sala.');
  };
}
function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
let pingAt = 0; function ping() { pingAt = Date.now(); send({ t: 'ping', c: pingAt }); }
function leaveRoom(clearUrl = true) {
  wantRoom = false; if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) { /* */ } }
  state = null; lastPhase = ''; stopMinigame(); $('hud').classList.add('hidden'); $('mg').classList.add('hidden');
  setPlayers([], []); setCoroa(-1); setFocus(null, true);
  if (clearUrl) { const u = new URL(location.href); u.searchParams.delete('sala'); history.replaceState(null, '', u); }
}
$('r-leave').addEventListener('click', () => goHome());
$('f-leave').addEventListener('click', () => goHome());
$('r-share').addEventListener('click', async () => {
  const u = new URL(location.href); u.search = ''; u.searchParams.set('sala', code);
  try { await navigator.clipboard.writeText(u.toString()); toast('Convite copiado! Manda pra galera.'); } catch (e) { toast(u.toString(), 'info', 6000); }
});
$('r-start').addEventListener('click', () => send({ t: 'start' }));
$('f-again').addEventListener('click', () => send({ t: 'again' }));
$('h-roll').addEventListener('click', roll);
window.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && state && state.phase === 'turn' && state.turn === myId && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); roll(); } });
let rolled = false;
function roll() { if (rolled) return; rolled = true; $('h-roll').classList.add('hidden'); send({ t: 'roll' }); }
document.querySelectorAll('#h-emotes button').forEach((b) => b.addEventListener('click', () => send({ t: 'emote', e: b.dataset.e })));

// escolha de skin (as skins do Shooter + o visual personalizado da conta, se tiver)
function skinList() { const l = (skins.length ? skins : SKINS.map((s) => ({ id: s.id, name: s.name }))).slice(); if (customLook) l.unshift({ id: customLook, name: 'Meu visual do Shooter' }); return l; }
function stepSkin(d) {
  const me = state && state.players.find((p) => p.id === myId); if (!me) return;
  const l = skinList(); const i = Math.max(0, l.findIndex((s) => s.id === me.skin)); const nx = l[(i + d + l.length) % l.length];
  localStorage.setItem(SKIN_KEY, nx.id); send({ t: 'skin', skin: nx.id });
}
$('sk-prev').addEventListener('click', () => stepSkin(-1));
$('sk-next').addEventListener('click', () => stepSkin(1));

function onMsg(m) {
  if (m.t === 'pong') { const rtt = Date.now() - m.c; clockOff = m.now + rtt / 2 - Date.now(); return; }
  if (m.t === 'welcome') { myId = m.id; skins = m.skins || []; customLook = m.custom || null; retry = 0; return; }
  if (m.t === 'error') {
    wantRoom = false;
    if (m.code === 'auth') { token = ''; account = null; localStorage.removeItem(TOKEN_KEY); leaveRoom(); show('s-login'); $('l-err').textContent = m.text; return; }
    goHome(m.text); return;
  }
  if (m.t === 'toast') { if (m.kind === 'big') banner(m.text); else toast(m.text); return; }
  if (m.t === 'emote') { emote(m.id, m.e); return; }
  if (m.t === 'move') { onMove(m); return; }
  if (m.t === 'mg_ev') { if (mg) mg.onEvent(m); return; }
  if (m.t === 'mg_snap') { if (mg) mg.onEvent({ ...m, kind: 'snap' }); return; }
  if (m.t === 'mg_state') { if (mg) mg.onState(m.id, m.d); updateLive(m.id, m.d); return; }
  if (m.t === 'state') { if (!clockOff) clockOff = m.now - Date.now(); state = m; render(); }
}
const nickOf = (id) => { const p = state && state.players.find((x) => x.id === id); return p ? p.nick : '?'; };
function onMove(m) {
  const p = state && state.players.find((x) => x.id === m.id);
  playMove(m, () => {
    const who = m.id === myId ? 'Você' : (p ? p.nick : '');
    if (m.land && m.land.text) toast(`${who}: ${m.land.text}`, m.land.delta < 0 ? 'bad' : 'info');
  });
  for (const ev of m.events) if (ev.ok) setTimeout(() => toast(`${m.id === myId ? 'Você comprou' : nickOf(m.id) + ' comprou'} a Coroa! 👑`, 'big'), 1300 + ev.step * 330);
}

// ---------------- desenho das telas a partir do estado ----------------
const faceImg = (skin) => `<img class="face" src="${portrait(skin)}" alt="">`;
function render() {
  const s = state; const me = s.players.find((p) => p.id === myId);
  const phaseChanged = s.phase !== lastPhase; lastPhase = s.phase;
  const ordered = s.order.length ? s.order.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) : s.players;
  setPlayers(s.phase === 'lobby' ? [] : s.players, s.order);
  setCoroa(s.phase === 'lobby' ? -1 : s.coroaAt);
  for (const p of s.players) settleMove(p.id, p.pos);
  if (s.phase === 'lobby') {
    show('s-room'); $('hud').classList.add('hidden'); $('mg').classList.add('hidden'); setFocus(null, true);
    $('r-code').textContent = s.code;
    $('r-count').textContent = `(${s.players.length}/${s.max || MAX_PLAYERS})`;
    $('r-players').innerHTML = s.players.map((p) => `<li class="${p.id === myId ? 'me' : ''}">${faceImg(p.skin)}<span class="nm">${p.host ? '👑 ' : ''}${esc(p.nick)}</span></li>`).join('');
    if (me) { $('sk-img').src = portrait(me.skin); const sk = skinList().find((x) => x.id === me.skin); $('sk-name').textContent = sk ? sk.name : 'Skin'; }
    $('r-rounds').innerHTML = ROUND_OPTIONS.map((n) => `<button data-n="${n}" class="${n === s.rounds ? 'on' : ''}" ${me && me.host ? '' : 'disabled'}>${n}</button>`).join('');
    $('r-rounds').querySelectorAll('button').forEach((b) => { b.onclick = () => send({ t: 'rounds', n: +b.dataset.n }); });
    $('r-start').classList.toggle('hidden', !(me && me.host));
    $('r-wait').textContent = me && me.host ? (s.players.length < 2 ? 'Dá pra começar sozinho pra testar, mas é mais legal com a galera.' : '') : 'Esperando o dono da sala começar…';
    return;
  }
  if (s.phase === 'final') {
    stopMinigame(); show('s-final'); $('hud').classList.add('hidden'); $('mg').classList.add('hidden'); setFocus(null, true);
    $('f-list').innerHTML = s.final.map((f) => { const p = s.players.find((x) => x.id === f.id) || { nick: '?', skin: 'classico' }; return `<li>${['🥇', '🥈', '🥉'][f.place - 1] || f.place + 'º'} ${faceImg(p.skin)}<span class="nm">${esc(p.nick)}</span>👑 ${f.coroas} · 🌽 ${f.milho}</li>`; }).join('');
    $('f-again').classList.toggle('hidden', !(me && me.host));
    $('f-wait').textContent = me && me.host ? '' : 'Esperando o dono da sala…';
    if (phaseChanged) { const w = s.final[0]; banner(w && w.id === myId ? 'Você ganhou! 🏆' : `${nickOf(w && w.id)} ganhou!`, 3000); }
    return;
  }
  show(null);
  // HUD do tabuleiro
  $('hud').classList.remove('hidden');
  $('h-round').textContent = `Rodada ${s.round} de ${s.rounds} · Coroa = ${COROA_PRICE} 🌽`;
  $('h-players').innerHTML = ordered.map((p) => `<li class="${p.id === s.turn && (s.phase === 'turn' || s.phase === 'moving') ? 'cur' : ''} ${p.conn ? '' : 'off'}">${faceImg(p.skin)}<span class="nm">${esc(p.nick)}</span><span class="st">👑${p.coroas} 🌽${p.milho}</span></li>`).join('');
  const myTurn = s.phase === 'turn' && s.turn === myId;
  if (s.phase === 'turn' && phaseChanged) rolled = false;
  if (s.phase !== 'turn') rolled = false;
  $('h-roll').classList.toggle('hidden', !myTurn || rolled);
  $('h-turn').textContent = s.phase === 'turn' ? (myTurn ? 'Sua vez! Jogue o dado' : `Vez de ${nickOf(s.turn)}`) : s.phase === 'moving' ? (s.turn === myId ? '' : `${nickOf(s.turn)} está andando…`) : '';
  if (myTurn && phaseChanged) banner('Sua vez!', 1200);
  setFocus(s.turn, !(s.phase === 'turn' || s.phase === 'moving'));
  renderMinigame(s, phaseChanged);
}
setInterval(() => { // contagem da vez
  if (!state || state.phase !== 'turn' || !state.deadline) return;
  const left = Math.max(0, Math.ceil((state.deadline - serverNow()) / 1000));
  if (state.turn === myId && !rolled) $('h-turn').textContent = `Sua vez! Jogue o dado (${left}s)`;
}, 250);

// ---------------- minigames ----------------
function playersForMg() { return state.players.map((p) => ({ id: p.id, nick: p.nick, skin: p.skin, img: portraitImage(p.skin) })); }
function renderMinigame(s, phaseChanged) {
  const inMg = s.phase === 'mg_intro' || s.phase === 'mg_play' || s.phase === 'mg_result';
  $('mg').classList.toggle('hidden', !inMg);
  setPaused(inMg); // tabuleiro fica escondido atrás do minigame: não precisa desenhar
  if (!inMg) { stopMinigame(); return; }
  const g = minigameById(s.mg ? s.mg.id : (mgKey.split(':')[0] || 'bacon')) || { name: 'Minigame', emoji: '🎲', how: '' };
  const card = $('mg-card');
  if (s.phase === 'mg_intro') {
    stopMinigame();
    card.classList.remove('hidden');
    card.innerHTML = `<div class="panel"><div class="label">Hora do minigame!</div><div class="mg-emoji">${g.emoji}</div><div class="mg-name">${esc(g.name)}</div><div class="mg-how">${esc(g.how)}</div>
      <p class="sub">Prêmio: 1º ${MINIGAME_PRIZES[0]} 🌽 · 2º ${MINIGAME_PRIZES[1]} 🌽 · 3º ${MINIGAME_PRIZES[2]} 🌽</p><p class="sub" id="mg-intro-t"></p></div>`;
    $('mg-live').innerHTML = ''; $('mg-timer').textContent = ''; $('mg-count').textContent = '';
    return;
  }
  if (s.phase === 'mg_play') {
    card.classList.add('hidden');
    const key = s.mg.id + ':' + s.mg.seed;
    if (mgKey !== key || !mg) {
      stopMinigame(); mgKey = key;
      const canvas = $('mg-canvas');
      liveRows = new Map();
      $('mg-live').innerHTML = s.players.map((p) => `<div id="lv-${esc(p.id)}">${faceImg(p.skin)}<span>${esc(p.nick)}</span> <b>-</b></div>`).join('');
      for (const p of s.players) liveRows.set(p.id, document.getElementById('lv-' + p.id));
      mg = runMinigame({ id: s.mg.id, seed: s.mg.seed, startAt: s.mg.startAt, endAt: s.mg.endAt, me: myId, players: playersForMg(), serverNow, canvas,
        send: (d) => { send({ t: 'mg_state', d }); updateLive(myId, d); },
        getSrv: () => (state && state.mg && state.mg.srv) || null,
        getMg: () => (state && state.mg) || null,
        act: (d) => send({ t: 'mg_act', d }),
        onFinish: (score) => { send({ t: 'mg_done', score }); toast(`Você: ${fmtScore(s.mg.id, score)}`); } });
    }
    return;
  }
  // resultado
  stopMinigame();
  card.classList.remove('hidden');
  const fmt = (sc, place) => fmtScore(g.id, sc, place);
  card.innerHTML = `<div class="panel"><div class="mg-emoji">${g.emoji}</div><div class="mg-name">${esc(g.name)}</div><ul class="res">${(s.results || []).map((r) => { const p = s.players.find((x) => x.id === r.id) || { nick: '?', skin: 'classico' };
    return `<li class="${r.id === myId ? 'me' : ''}"><span class="pl">${['🥇', '🥈', '🥉'][r.place - 1] || r.place + 'º'}</span>${faceImg(p.skin)}<span class="nm">${esc(p.nick)}</span><span>${fmt(r.score, r.place)}</span><span>${r.prize ? '+' + r.prize + ' 🌽' : ''}</span></li>`; }).join('')}</ul></div>`;
  $('mg-count').textContent = '';
}
let liveRows = new Map();
function updateLive(id, d) {
  const el = liveRows.get(id); if (!el || !d) return;
  const b = el.querySelector('b'); if (b) b.textContent = typeof d.lv === 'string' ? d.lv : typeof d.s === 'number' ? (state && state.mg && state.mg.id === 'bacon' ? d.s.toFixed(1) + 's' : String(d.s)) : '-';
  el.classList.toggle('out', !!d.f);
}
function liveFromSrv() {
  const srv = state && state.phase === 'mg_play' && state.mg && state.mg.srv; if (!srv) return;
  for (const [id, el] of liveRows) { if (!el) continue; const out = srv.out.includes(id); el.classList.toggle('out', out); const b = el.querySelector('b'); if (b) b.textContent = out ? (state.mg.id === 'lama' ? '🫠' : '💥') : srv.holder === id ? '🟤' : ''; }
}
setInterval(liveFromSrv, 200);
function stopMinigame() { if (mg) { mg.destroy(); mg = null; } mgKey = ''; }
setInterval(() => { // relógios do minigame
  if (!state) return;
  if (state.phase === 'mg_intro') { const el = $('mg-intro-t'); if (el) el.textContent = `Começa em ${Math.max(0, Math.ceil((state.deadline - serverNow()) / 1000))}s…`; }
  if (state.phase === 'mg_play' && state.mg) {
    const toStart = (state.mg.startAt - serverNow()) / 1000;
    $('mg-count').textContent = toStart > 0 ? String(Math.ceil(toStart)) : toStart > -0.7 ? 'JÁ!' : (mg && mg.finished ? '' : '');
    const left = Math.max(0, Math.ceil((state.mg.endAt - serverNow()) / 1000));
    $('mg-timer').textContent = toStart > 0 ? 'Prepare-se…' : mg && mg.finished ? 'Esperando os outros…' : `⏱ ${left}s`;
  }
}, 100);

// ---------------- início ----------------
initBoard($('gl'));
(async () => {
  if (token) await loadMe();
  if (account) goHome(); else show('s-login');
})();
window.__party = { get state() { return state; }, get myId() { return myId; }, send };
