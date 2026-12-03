// Worker do Docão Party: serve o jogo (HTML + JS embutidos no build) e liga cada sala ao seu Durable Object.
import { HTML, JS, VERSION } from './assets.js';
export { PartyRoom } from './room.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...cors } });

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (u.pathname === '/health') return new Response('ok docao-party ' + VERSION, { headers: cors });
    if (u.pathname === '/api/sala' && req.method === 'POST') return json({ code: newCode() });
    const ws = u.pathname.match(/^\/ws\/([A-Za-z0-9]{4})$/);
    if (ws) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('esperava websocket', { status: 426 });
      const code = ws[1].toUpperCase();
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(new Request(new URL('/sala/' + code, u), req));
    }
    if (u.pathname === '/app.js') return new Response(JS, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
  },
};
