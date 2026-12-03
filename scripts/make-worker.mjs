// Gera o Worker `docao-party` (HTML + CSS + JS embutidos) e o código de deploy pro `execute` da API da Cloudflare.
// Uso: npm run build && node scripts/make-worker.mjs [saida]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
const out = process.argv[2] || '/tmp/deploy-docao-party.js';
const js = readFileSync('dist/app.js', 'utf8');
let html = readFileSync('dist/index.html', 'utf8');
for (const f of readdirSync('dist/assets').filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(`dist/assets/${f}`, 'utf8');
  html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*href="/assets/${f.replace('.', '\\.')}"[^>]*>`), `<style>${css}</style>`);
}
const v = createHash('sha256').update(js + html).digest('hex').slice(0, 10);
html = html.replace('src="/app.js"', `src="/app.js?v=${v}"`);
writeFileSync('worker/assets.js', `export const HTML = ${JSON.stringify(html)};\nexport const JS = ${JSON.stringify(js)};\nexport const VERSION = ${JSON.stringify(v)};\n`);
await build({ entryPoints: ['worker/index.js'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', outfile: 'dist/worker.js', external: ['cloudflare:workers'], minify: false, logLevel: 'warning' });
const worker = readFileSync('dist/worker.js', 'utf8');
const code = `async () => {
const script = ${JSON.stringify(worker)};
const name = "docao-party";
// migração do Durable Object: só na primeira subida (depois o Cloudflare recusa a mesma tag)
let hasScript = false; try { await cloudflare.request({ method: "GET", path: \`/accounts/\${accountId}/workers/scripts/\${name}/settings\` }); hasScript = true; } catch (e) { hasScript = false; }
const metadata = { main_module: "index.js", compatibility_date: "2026-10-01",
  bindings: [ { type: "durable_object_namespace", name: "ROOM", class_name: "PartyRoom" }, { type: "service", name: "SHOOTER", service: "docao-shooter-server" } ] };
if (!hasScript) metadata.migrations = { new_tag: "v1", new_sqlite_classes: ["PartyRoom"] };
const form = new FormData();
form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
form.append("index.js", new Blob([script], { type: "application/javascript+module" }), "index.js");
const r = await cloudflare.request({ method: "PUT", path: \`/accounts/\${accountId}/workers/scripts/\${name}\`, body: form });
let sub = null; try { sub = await cloudflare.request({ method: "POST", path: \`/accounts/\${accountId}/workers/scripts/\${name}/subdomain\`, body: { enabled: true } }); } catch (e) { sub = String(e.message || e); }
return { ok: r.success, errors: r.errors, etag: r.result && r.result.etag, firstDeploy: !hasScript, sub: sub && sub.success !== undefined ? sub.success : sub, v: "${v}" };
}`;
writeFileSync(out, code);
console.log(out, 'versão', v, Math.round(code.length / 1024), 'KB');
