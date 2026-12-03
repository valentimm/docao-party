// Copia do repo valentimm/docao-shooter os arquivos do modelo 3D do Docão e das skins (sem alterar nada).
// Uso: node scripts/sync-shooter.mjs /caminho/do/docao-shooter
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
const src = process.argv[2];
if (!src) { console.error('uso: node scripts/sync-shooter.mjs <pasta do docao-shooter>'); process.exit(1); }
const FILES = ['docao.js', 'costumes.js', 'skins.js', 'inspect.js', 'saber-view.js', 'shield-view.js', 'vendor/BufferGeometryUtils.js',
  'shared/closet.js', 'shared/stance.js', 'shared/rules.js', 'shared/shield.js', 'shared/combat.js'];
for (const f of FILES) { const to = join('src/shooter', f); mkdirSync(dirname(to), { recursive: true }); cpSync(join(src, f), to); }
console.log('copiados', FILES.length, 'arquivos do Shooter');
