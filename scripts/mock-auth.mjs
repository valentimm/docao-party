// Servidor de contas FALSO só pra teste local (imita /api/auth/login e /api/me do Docão Shooter). Qualquer senha entra.
import { createServer } from 'node:http';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Content-Type': 'application/json' };
const tokens = new Map();
createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
    const send = (s, o) => { res.writeHead(s, cors); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') return send(204, {});
    if (req.url === '/api/auth/login' && req.method === 'POST') { const b = JSON.parse(body || '{}'); const t = 'tok-' + b.nick + '-' + Math.random().toString(36).slice(2); tokens.set(t, b.nick); return send(200, { token: t, account: { nick: b.nick, skin: null } }); }
    if (req.url === '/api/me') { const t = (req.headers.authorization || '').replace('Bearer ', ''); const n = tokens.get(t); if (!n) return send(401, { error: 'Sessão inválida' }); return send(200, { account: { nick: n, skin: n === 'Bia' ? 'rapper' : null, custom: null } }); }
    if (req.url === '/api/auth/logout') return send(200, { ok: true });
    send(404, { error: 'nada' });
  });
}).listen(8799, '127.0.0.1', () => console.log('mock auth 8799'));
