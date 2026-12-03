// ============================================================
//  Sala do Docão Party (Durable Object): lobby, turnos, dado, casas, minigames e placar.
//  Estado só em memória (a sala vive enquanto alguém estiver conectado).
// ============================================================
import { DurableObject } from 'cloudflare:workers';
import { MAX_PLAYERS, ROUND_OPTIONS, DEFAULT_ROUNDS, COROA_PRICE, START_MILHO, BOARD, N_SPACES, EVENTS, SPACE_INFO, rollDice, standings, placements, prizeFor } from '../src/shared/board.js';
import { READY_MINIGAMES, minigameById } from '../src/shared/minigames.js';
import { SKINS, skinOk } from '../src/shooter/skins.js';

const SHOOTER_URL = 'https://docao-shooter-server.valentimm.workers.dev';
const DICE_MS = 1300, STEP_MS = 330, LAND_MS = 1900, COROA_MS = 1600;
const TURN_MS = 20000, AFK_MS = 2500, INTRO_MS = 9000, COUNT_MS = 3000, RESULT_MS = 7500;

// Confere o token na API de contas do Docão Shooter (a mesma conta). Devolve { nick, skin, custom } ou null.
async function verifyToken(env, token) {
  if (typeof token !== 'string' || token.length < 10 || token.length > 300) return null;
  const headers = { Authorization: 'Bearer ' + token };
  let r;
  try {
    if (env.SHOOTER) r = await env.SHOOTER.fetch(new Request(SHOOTER_URL + '/api/me', { headers }));
    else r = await fetch((env.AUTH_URL || SHOOTER_URL) + '/api/me', { headers });
  } catch (e) { return null; }
  if (!r.ok) return null;
  const d = await r.json().catch(() => null);
  const a = d && d.account;
  if (!a || typeof a.nick !== 'string') return null;
  return { nick: a.nick.slice(0, 24), skin: typeof a.skin === 'string' ? a.skin : null, custom: typeof a.custom === 'string' ? a.custom : null };
}

const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

export class PartyRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.code = '';
    this.players = new Map(); // id -> jogador
    this.socks = new Map(); // ws -> id (ou null antes do login)
    this.timer = null;
    this.reset();
  }
  reset() {
    this.phase = 'lobby'; this.round = 0; this.rounds = this.rounds || DEFAULT_ROUNDS; this.order = []; this.turnIdx = 0;
    this.deadline = 0; this.coroaAt = 0; this.mg = null; this.results = null; this.final = null; this.lastMg = null; this.log = [];
    for (const p of this.players.values()) Object.assign(p, { pos: 0, milho: START_MILHO, coroas: 0, mgScore: null, lastPlace: null });
  }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('esperava websocket', { status: 426 });
    this.code = this.code || (new URL(req.url).pathname.split('/').pop() || '').toUpperCase();
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    server.accept();
    this.socks.set(server, null);
    server.addEventListener('message', (ev) => { this.onMessage(server, ev.data).catch((e) => console.log('erro msg', String(e && e.stack || e))); });
    const gone = () => this.onClose(server);
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, msg) { try { ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* caiu */ } }
  broadcast(msg, except = null) { const s = JSON.stringify(msg); for (const [ws, id] of this.socks) if (id && ws !== except) this.send(ws, s); }
  sockOf(id) { for (const [ws, pid] of this.socks) if (pid === id) return ws; return null; }
  schedule(ms, fn) { if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = null; try { fn(); } catch (e) { console.log('erro timer', String(e && e.stack || e)); } }, Math.max(0, ms)); }
  current() { return this.order[this.turnIdx] || null; }
  connected() { return [...this.players.values()].filter((p) => p.conn); }

  view() {
    const players = [...this.players.values()].map((p) => ({ id: p.id, nick: p.nick, skin: p.skin, host: p.host, conn: p.conn, pos: p.pos, milho: p.milho, coroas: p.coroas, lastPlace: p.lastPlace, done: p.mgScore !== null }));
    return { t: 'state', now: Date.now(), code: this.code, phase: this.phase, round: this.round, rounds: this.rounds, order: this.order, turn: this.current(),
      deadline: this.deadline, coroaAt: this.coroaAt, mg: this.mg && { ...this.mg, srv: this.mg.srv && { alive: this.mg.srv.alive, out: this.mg.srv.out, holder: this.mg.srv.holder, lockUntil: this.mg.srv.lockUntil, ball: this.mg.srv.ball } }, results: this.results, final: this.final, players, max: MAX_PLAYERS };
  }
  push() { this.broadcast(this.view()); }
  toast(text, kind = 'info') { this.broadcast({ t: 'toast', text, kind }); }
  fixHost() {
    const ps = [...this.players.values()];
    if (ps.some((p) => p.host && p.conn)) return;
    ps.forEach((p) => { p.host = false; });
    const h = ps.filter((p) => p.conn).sort((a, b) => a.joinedAt - b.joinedAt)[0] || ps[0];
    if (h) h.host = true;
  }

  async onMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 2000) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    const id = this.socks.get(ws);
    if (m.t === 'hello') return this.hello(ws, m);
    if (!id) return;
    const p = this.players.get(id); if (!p) return;
    switch (m.t) {
      case 'skin': if (this.phase === 'lobby' && this.skinAllowed(p, m.skin)) { p.skin = m.skin; this.push(); } break;
      case 'rounds': if (p.host && this.phase === 'lobby' && ROUND_OPTIONS.includes(m.n)) { this.rounds = m.n; this.push(); } break;
      case 'start': if (p.host && this.phase === 'lobby') this.startGame(); break;
      case 'roll': if (this.phase === 'turn' && this.current() === id) this.doRoll(id); break;
      case 'mg_done': this.mgDone(p, m.score); break;
      case 'mg_act': if (this.phase === 'mg_play' && this.mg && m.d && typeof m.d === 'object') { if (this.mg.id === 'barro') this.barroPass(p.id, m.d.to); else if (this.mg.id === 'lama') this.lamaInput(p.id, m.d); else if (this.mg.id === 'kart') this.kartAct(p, m.d); } break;
      case 'mg_state': { // estado ao vivo do minigame (posição, pontos): repassa pros outros, no máximo ~15/s
        if (this.phase !== 'mg_play') break;
        const t = Date.now(); if (t - (p.relayAt || 0) < 60) break; p.relayAt = t;
        if (m.d && JSON.stringify(m.d).length < 300) this.broadcast({ t: 'mg_state', id, d: m.d }, ws);
        break;
      }
      case 'again': if (p.host && this.phase === 'final') { for (const [pid, q] of this.players) if (!q.conn) this.players.delete(pid); this.reset(); this.fixHost(); this.push(); } break;
      case 'emote': { const t = Date.now(); if (t - (p.emoteAt || 0) > 1500 && typeof m.e === 'string' && m.e.length <= 8) { p.emoteAt = t; this.broadcast({ t: 'emote', id, e: m.e }); } break; }
      case 'ping': this.send(ws, { t: 'pong', now: Date.now(), c: m.c }); break;
    }
  }
  skinAllowed(p, skin) {
    if (typeof skin !== 'string') return false;
    if (SKINS.some((s) => s.id === skin)) return true;
    return !!p.custom && skin === p.custom && skinOk(skin); // visual personalizado: só o que a conta já tem equipado no Shooter
  }

  async hello(ws, m) {
    if (this.socks.get(ws)) return;
    const acc = await verifyToken(this.env, m.token);
    if (!this.socks.has(ws)) return; // fechou enquanto conferia
    if (!acc) { this.send(ws, { t: 'error', code: 'auth', text: 'Sua sessão expirou. Entre de novo com a conta do Docão Shooter.' }); return ws.close(4001, 'auth'); }
    const id = acc.nick.toLowerCase();
    let p = this.players.get(id);
    if (!p) {
      if (this.phase !== 'lobby') { this.send(ws, { t: 'error', code: 'started', text: 'Essa partida já começou. Espere acabar ou crie outra sala.' }); return ws.close(4002, 'started'); }
      if (this.players.size >= MAX_PLAYERS) { this.send(ws, { t: 'error', code: 'full', text: `A sala está cheia (máximo ${MAX_PLAYERS}).` }); return ws.close(4003, 'full'); }
      p = { id, nick: acc.nick, custom: acc.custom, skin: 'classico', host: false, conn: true, joinedAt: Date.now(), pos: 0, milho: START_MILHO, coroas: 0, mgScore: null, lastPlace: null };
      p.custom = acc.custom;
      const want = typeof m.skin === 'string' ? m.skin : acc.skin;
      p.skin = this.skinAllowed(p, want) ? want : this.skinAllowed(p, acc.skin) ? acc.skin : 'classico';
      this.players.set(id, p);
    } else {
      const old = this.sockOf(id); if (old && old !== ws) { this.socks.delete(old); this.send(old, { t: 'error', code: 'dup', text: 'Você entrou nessa sala em outra aba.' }); try { old.close(4004, 'dup'); } catch (e) { /* */ } }
      p.conn = true; p.custom = acc.custom;
    }
    this.socks.set(ws, id);
    this.fixHost();
    this.send(ws, { t: 'welcome', id, skins: SKINS.map((s) => ({ id: s.id, name: s.name })), custom: p.custom && skinOk(p.custom) ? p.custom : null });
    this.toast(`${p.nick} entrou na sala`);
    this.push();
  }

  onClose(ws) {
    if (!this.socks.has(ws)) return;
    const id = this.socks.get(ws); this.socks.delete(ws);
    if (!id) return;
    const p = this.players.get(id); if (!p || this.sockOf(id)) return;
    if (this.phase === 'lobby') this.players.delete(id); else p.conn = false;
    this.fixHost();
    this.toast(`${p.nick} saiu`);
    if (this.phase === 'turn' && this.current() === id) this.beginTurn(); // vez de quem caiu: rola sozinho rapidinho
    if (this.phase === 'mg_play') this.checkMgDone();
    if (!this.connected().length && this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.push();
  }

  startGame() {
    const ps = this.connected(); if (!ps.length) return;
    for (const [pid, q] of this.players) if (!q.conn) this.players.delete(pid);
    this.reset();
    this.order = shuffle(ps.map((p) => p.id));
    this.round = 1; this.turnIdx = 0;
    this.coroaAt = this.pickCoroaSpot(-1);
    this.toast('A partida começou! A ordem foi sorteada.', 'big');
    this.beginTurn();
  }
  pickCoroaSpot(avoid) {
    const ok = BOARD.filter((s) => s.type !== 'inicio' && s.i !== avoid && Math.abs(s.i - avoid) > 3);
    return ok[Math.floor(Math.random() * ok.length)].i;
  }
  beginTurn() {
    const id = this.current(); const p = this.players.get(id);
    if (!p) return this.nextTurn();
    this.phase = 'turn';
    const wait = p.conn ? TURN_MS : AFK_MS;
    this.deadline = Date.now() + wait;
    this.schedule(wait, () => this.doRoll(id));
    this.push();
  }
  doRoll(id) {
    if (this.phase !== 'turn' || this.current() !== id) return;
    const p = this.players.get(id);
    const roll = rollDice();
    const path = [], events = [];
    let pos = p.pos;
    for (let s = 1; s <= roll; s++) {
      pos = (pos + 1) % N_SPACES; path.push(pos);
      if (pos === this.coroaAt) {
        if (p.milho >= COROA_PRICE) { p.milho -= COROA_PRICE; p.coroas++; this.coroaAt = this.pickCoroaSpot(pos); events.push({ step: s, kind: 'coroa', ok: true, moved: this.coroaAt }); }
        else events.push({ step: s, kind: 'coroa', ok: false });
      }
    }
    p.pos = pos;
    const type = BOARD[pos].type; const land = { type, delta: 0, text: '' };
    const give = (q, n) => { const before = q.milho; q.milho = Math.max(0, q.milho + n); return q.milho - before; };
    if (type === 'azul' || type === 'vermelha' || type === 'lama') {
      land.delta = give(p, SPACE_INFO[type].milho);
      land.text = type === 'azul' ? `+${land.delta} 🌽` : type === 'lama' ? `Atolou no lamaçal: ${land.delta} 🌽` : `${land.delta} 🌽`;
    } else if (type === 'sorte') {
      const others = [...this.players.values()].filter((q) => q.id !== id);
      let ev = EVENTS[Math.floor(Math.random() * EVENTS.length)];
      if ((ev.id === 'troca' || ev.id === 'imposto') && !others.length) ev = EVENTS[0];
      land.event = ev.id; land.text = ev.text;
      if (ev.id === 'lavagem') land.delta = give(p, 6);
      else if (ev.id === 'roubo') land.delta = give(p, -4);
      else if (ev.id === 'banho') { for (const q of this.players.values()) give(q, 2); land.delta = 2; }
      else if (ev.id === 'troca') { const q = others[Math.floor(Math.random() * others.length)]; [p.pos, q.pos] = [q.pos, p.pos]; land.swap = q.id; land.text = `Redemoinho de lama! Você trocou de lugar com ${q.nick}.`; }
      else if (ev.id === 'imposto') {
        const top = standings(others)[0]; const n = Math.min(5, top.milho); top.milho -= n; p.milho += n; land.delta = n; land.from = top.id;
        land.text = n ? `Taxa do chiqueiro: ${top.nick} te pagou ${n} 🌽` : `Taxa do chiqueiro: ${top.nick} estava sem milho!`;
      }
    }
    this.phase = 'moving';
    this.deadline = 0;
    const ms = DICE_MS + roll * STEP_MS + events.length * COROA_MS + LAND_MS;
    this.broadcast({ t: 'move', id, roll, from: path.length ? (path[0] - 1 + N_SPACES) % N_SPACES : pos, path, events, land, ms });
    this.push();
    this.schedule(ms, () => this.nextTurn());
  }
  nextTurn() {
    this.turnIdx++;
    if (this.turnIdx >= this.order.length) return this.startMinigame();
    this.beginTurn();
  }

  startMinigame() {
    const pool = READY_MINIGAMES.filter((g) => g.id !== this.lastMg);
    let g = (pool.length ? pool : READY_MINIGAMES)[Math.floor(Math.random() * (pool.length || READY_MINIGAMES.length))];
    if (this.env.MG_ORDER) { const seq = String(this.env.MG_ORDER).split(','); this.mgSeq = (this.mgSeq || 0) + 1; g = minigameById(seq[(this.mgSeq - 1) % seq.length]) || g; } // só no teste local
    this.lastMg = g.id;
    for (const p of this.players.values()) p.mgScore = null;
    this.phase = 'mg_intro'; this.results = null;
    this.deadline = Date.now() + INTRO_MS;
    this.mg = { id: g.id, seed: (Math.random() * 2 ** 31) | 0, startAt: 0, endAt: 0 }; this.trapSeq = 0;
    this.push();
    this.schedule(INTRO_MS, () => {
      this.phase = 'mg_play';
      const t = Date.now();
      this.mg.startAt = t + COUNT_MS; this.mg.endAt = this.mg.startAt + g.seconds * 1000;
      this.deadline = this.mg.endAt;
      if (g.id === 'barro') this.barroStart(); else if (g.id === 'lama') this.lamaStart();
      this.push();
      this.schedule(this.mg.endAt - t + (g.server ? 200 : 4000), () => this.finishMinigame());
    });
  }
  mgDone(p, score) {
    if (this.phase !== 'mg_play' || p.mgScore !== null) return;
    const g = minigameById(this.mg.id);
    if (g.server) return; // pontuação desse minigame é do servidor
    const max = g.max || 999;
    const n = Number(score);
    p.mgScore = Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0;
    this.push();
    this.checkMgDone();
  }
  checkMgDone() {
    if (this.phase !== 'mg_play') return;
    if (this.mg && this.mg.srv) { if (this.mg.srv.holder && !this.players.get(this.mg.srv.holder)?.conn) this.barroAfk(); return; }
    if (this.connected().every((p) => p.mgScore !== null)) this.finishMinigame();
  }
  finishMinigame() {
    if (this.phase !== 'mg_play') return;
    if (this.mgTimer) { clearTimeout(this.mgTimer); this.mgTimer = null; }
    if (this.mgLoop) { clearInterval(this.mgLoop); this.mgLoop = null; }
    if (this.mg && this.mg.srv) { // Barro e Lama: quem sobrou ganha; os outros pela ordem em que explodiram
      const srv = this.mg.srv, n = srv.out.length + srv.alive.length;
      srv.out.forEach((pid, k) => { const q = this.players.get(pid); if (q) q.mgScore = k + 1; });
      srv.alive.forEach((pid) => { const q = this.players.get(pid); if (q) q.mgScore = n; });
      srv.holder = null;
    }
    const ps = [...this.players.values()];
    const scores = ps.map((p) => ({ id: p.id, score: p.mgScore === null ? -1 : p.mgScore }));
    const place = placements(scores);
    this.results = scores.map((s) => {
      const p = this.players.get(s.id); const prize = s.score >= 0 ? prizeFor(place[s.id]) : 0;
      p.milho += prize; p.lastPlace = place[s.id];
      return { id: s.id, score: Math.max(0, s.score), place: place[s.id], prize };
    }).sort((a, b) => a.place - b.place);
    this.phase = 'mg_result';
    this.deadline = Date.now() + RESULT_MS;
    this.push();
    this.schedule(RESULT_MS, () => {
      this.round++;
      if (this.round > this.rounds) return this.endGame();
      this.turnIdx = 0; this.mg = null; this.results = null;
      this.toast(this.round === this.rounds ? 'Última rodada!' : `Rodada ${this.round} de ${this.rounds}`, 'big');
      this.beginTurn();
    });
  }
  // ---------- Barro Batata Quente: o servidor decide quem está com a bola e quando ela explode ----------
  mgLater(ms, fn) { if (this.mgTimer) clearTimeout(this.mgTimer); this.mgTimer = setTimeout(() => { this.mgTimer = null; try { fn(); } catch (e) { console.log('erro barro', String(e && e.stack || e)); } }, Math.max(0, ms)); }
  barroStart() {
    const alive = shuffle([...this.players.values()].map((p) => p.id));
    this.mg.srv = { alive, out: [], holder: null, lockUntil: 0, fuseAt: 0, ball: 0 };
    this.mgLater(this.mg.startAt - Date.now() + 600, () => this.barroNewBall());
  }
  barroNewBall() {
    const srv = this.mg.srv; if (this.phase !== 'mg_play' || !srv) return;
    if (srv.alive.length <= 1) return this.finishMinigame();
    srv.ball++;
    srv.holder = srv.alive[Math.floor(Math.random() * srv.alive.length)];
    srv.lockUntil = Date.now() + 700;
    srv.fuseAt = Date.now() + 5000 + Math.random() * 6000 + (srv.alive.length > 5 ? 0 : 1000); // fica só no servidor
    this.broadcast({ t: 'mg_ev', kind: 'ball', to: srv.holder });
    this.push();
    this.barroArm();
  }
  barroArm() { // próximo acontecimento: explosão ou passe automático de quem caiu
    const srv = this.mg.srv; const h = this.players.get(srv.holder);
    const afk = h && !h.conn ? Math.max(srv.lockUntil, Date.now()) + 900 - Date.now() : Infinity;
    const boom = srv.fuseAt - Date.now();
    if (afk < boom) this.mgLater(afk, () => this.barroAfk()); else this.mgLater(boom, () => this.barroBoom());
  }
  barroAfk() {
    const srv = this.mg && this.mg.srv; if (!srv || !srv.holder) return;
    const others = srv.alive.filter((x) => x !== srv.holder);
    if (others.length) this.barroPass(srv.holder, others[Math.floor(Math.random() * others.length)], true); else this.barroArm();
  }
  barroPass(from, to, force = false) {
    const srv = this.mg && this.mg.srv; if (!srv || srv.holder !== from) return;
    if (!force && Date.now() < srv.lockUntil) return;
    if (typeof to !== 'string' || to === from || !srv.alive.includes(to)) return;
    srv.holder = to; srv.lockUntil = Date.now() + 550; // a bola voa um pouquinho antes de dar pra passar de novo
    this.broadcast({ t: 'mg_ev', kind: 'pass', from, to });
    this.push();
    this.barroArm();
  }
  barroBoom() {
    const srv = this.mg && this.mg.srv; if (!srv || !srv.holder || this.phase !== 'mg_play') return;
    const id = srv.holder; srv.holder = null;
    srv.alive = srv.alive.filter((x) => x !== id); srv.out.push(id);
    const p = this.players.get(id);
    this.broadcast({ t: 'mg_ev', kind: 'boom', id });
    this.toast(`💥 O barro explodiu na mão de ${p ? p.nick : '?'}!`);
    this.push();
    if (srv.alive.length <= 1) this.mgLater(2500, () => this.finishMinigame());
    else this.mgLater(2200, () => this.barroNewBall());
  }
  // ---------- Lama Escorregadia: física rodando no servidor (20x por segundo), clientes só mandam a direção ----------
  lamaStart() {
    const ids = shuffle([...this.players.keys()]); const n = ids.length, R0 = 9;
    this.mg.srv = { alive: ids.slice(), out: [] };
    this.lama = { R: R0, pl: new Map() };
    ids.forEach((id, i) => { const a = (i / n) * Math.PI * 2; this.lama.pl.set(id, { x: n > 1 ? Math.cos(a) * R0 * 0.55 : 0, z: n > 1 ? Math.sin(a) * R0 * 0.55 : 0, vx: 0, vz: 0, ax: 0, az: 0, dash: false, cd: 0, alive: true }); });
    if (this.mgLoop) clearInterval(this.mgLoop);
    this.mgLoop = setInterval(() => { try { this.lamaTick(); } catch (e) { console.log('erro lama', String(e && e.stack || e)); } }, 50);
  }
  lamaInput(id, d) {
    const q = this.lama && this.lama.pl.get(id); if (!q || !q.alive) return;
    let ax = Number(d.ax) || 0, az = Number(d.az) || 0; const L = Math.hypot(ax, az); if (L > 1) { ax /= L; az /= L; }
    q.ax = ax; q.az = az; if (d.dash) q.dash = true;
  }
  lamaTick() {
    const L = this.lama, srv = this.mg && this.mg.srv; if (!L || !srv || this.phase !== 'mg_play') return;
    const now = Date.now(), dt = 0.05;
    if (now >= this.mg.startAt) {
      const t = (now - this.mg.startAt) / 1000;
      L.R = Math.max(2.6, 9 - t * 0.16);
      const ps = [...L.pl.entries()].filter(([, q]) => q.alive);
      for (const [id, q] of ps) {
        const pl = this.players.get(id); if (pl && !pl.conn) { q.ax = 0; q.az = 0; q.dash = false; }
        q.vx += q.ax * 15 * dt; q.vz += q.az * 15 * dt;
        q.cd = Math.max(0, q.cd - dt);
        if (q.dash && q.cd <= 0) { let dx = q.ax, dz = q.az; let m = Math.hypot(dx, dz); if (m < 0.1) { dx = q.vx; dz = q.vz; m = Math.hypot(dx, dz); } if (m > 0.01) { q.vx += (dx / m) * 9; q.vz += (dz / m) * 9; } q.cd = 1.4; }
        q.dash = false;
        const damp = Math.exp(-0.9 * dt); q.vx *= damp; q.vz *= damp;
        const sp = Math.hypot(q.vx, q.vz), cap = q.cd > 1.1 ? 13 : 7.5; if (sp > cap) { q.vx *= cap / sp; q.vz *= cap / sp; }
        q.x += q.vx * dt; q.z += q.vz * dt;
      }
      for (let i = 0; i < ps.length; i++) for (let k = i + 1; k < ps.length; k++) { // trombadas (bem elásticas, é lama)
        const a = ps[i][1], b = ps[k][1]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz) || 0.001, min = 1.5;
        if (d >= min) continue; dx /= d; dz /= d;
        const push = (min - d) / 2; a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push;
        const rel = (a.vx - b.vx) * dx + (a.vz - b.vz) * dz;
        if (rel > 0) { const j = rel * 1.15; a.vx -= j * dx; a.vz -= j * dz; b.vx += j * dx; b.vz += j * dz; }
      }
      for (const [id, q] of ps) if (Math.hypot(q.x, q.z) > L.R + 0.35) {
        q.alive = false; srv.alive = srv.alive.filter((x) => x !== id); srv.out.push(id);
        const pl = this.players.get(id); this.toast(`🫠 ${pl ? pl.nick : '?'} escorregou pra fora!`);
        this.push();
      }
      const n = L.pl.size;
      if (n > 1 && srv.alive.length <= 1 && !this.mgTimer) { this.mgLater(1500, () => this.finishMinigame()); }
    }
    this.broadcast({ t: 'mg_snap', R: +L.R.toFixed(2), p: [...L.pl.entries()].map(([id, q]) => [id, +q.x.toFixed(2), +q.z.toFixed(2), q.alive ? 1 : 0]) });
  }
  // ---------- Kart: o servidor é o dono das armadilhas (bacon no chão, lama arremessada) ----------
  kartAct(p, d) {
    const traps = this.mg.traps || (this.mg.traps = []);
    const now = Date.now();
    for (let i = traps.length - 1; i >= 0; i--) if (traps[i].until < now) traps.splice(i, 1);
    if (d.a === 'trap') {
      if (d.kind !== 'bacon' && d.kind !== 'lama') return;
      const x = Number(d.x), z = Number(d.z); if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 300 || Math.abs(z) > 300) return;
      if (now - (p.trapAt || 0) < 1200) return; p.trapAt = now;
      const trap = { id: (this.trapSeq = (this.trapSeq || 0) + 1), kind: d.kind, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, owner: p.id, at: now, until: now + (d.kind === 'bacon' ? 14000 : 9000) };
      traps.push(trap); if (traps.length > 20) traps.shift();
      this.broadcast({ t: 'mg_ev', kind: 'trap', trap });
    } else if (d.a === 'hit') {
      const i = traps.findIndex((tr) => tr.id === d.id && tr.kind === 'bacon'); if (i < 0) return;
      traps.splice(i, 1);
      this.broadcast({ t: 'mg_ev', kind: 'trapgone', id: d.id, by: p.id });
    } else if (d.a === 'fx' && (d.fx === 'turbo' || d.fx === 'start')) { // só pra mostrar aos outros
      this.broadcast({ t: 'mg_ev', kind: 'fx', id: p.id, fx: d.fx });
    }
  }
  endGame() {
    this.phase = 'final'; this.deadline = 0; this.mg = null; this.round = this.rounds;
    this.final = standings([...this.players.values()]).map((p, k) => ({ id: p.id, place: k + 1, coroas: p.coroas, milho: p.milho }));
    this.push();
  }
}
