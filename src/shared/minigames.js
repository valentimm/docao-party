// Lista de minigames (metadados). `ready` = já jogável nesta versão.
export const MINIGAMES = [
  { id: 'bacon', name: 'Bacon Equilibrista', emoji: '🥓', ready: true, seconds: 40, max: 40000, unit: 'ms',
    how: 'Segure a torre de bacon na mão do Docão! Arraste pros lados (ou use ← → / A D) pra equilibrar. Quem segurar mais tempo ganha.' },
  { id: 'chuva', name: 'Chuva de Comida', emoji: '🌽', ready: true, seconds: 30, max: 999, unit: 'pts',
    how: 'Cai comida do céu! Pegue a comida boa e desvie da podre (a que tem mosquinha). Arraste pros lados ou use ← → / A D. 30 segundos, mais pontos ganha.' },
  { id: 'lama', name: 'Lama Escorregadia', emoji: '🟤', ready: false },
  { id: 'rabicho', name: 'Corrida do Rabicho', emoji: '🌀', ready: true, seconds: 14, max: 5000, unit: 'dm',
    how: 'Toque o mais rápido que puder (ou aperte espaço) pra girar o rabinho enrolado feito hélice! Quando acabar o tempo, o Docão sai voando. Quem for mais longe ganha.' },
  { id: 'ronco', name: 'Ronco da Porca Véia', emoji: '😴', ready: true, seconds: 45, max: 15000, unit: 'ronco',
    how: 'A Porca Véia está dormindo em cima da lavagem. Segure (toque/clique segurado, espaço ou →) pra andar na ponta dos pés. Quando ela parar de roncar, SOLTE! Se ela acordar e te ver andando, você volta pro começo. Quem chegar primeiro ganha.' },
  { id: 'barro', name: 'Barro Batata Quente', emoji: '💣', ready: true, seconds: 90, max: 10, unit: 'rank', server: true,
    how: 'Uma bola de barro vai passando de mão em mão e vai explodir a qualquer momento! Se estiver com você, toque em alguém pra passar (ou aperte espaço). Quem estiver segurando quando ela explodir sai. O último que sobrar ganha.' },
  { id: 'boliche', name: 'Boliche', emoji: '🎳', ready: false },
  { id: 'kart', name: 'Kart', emoji: '🏎️', ready: false },
];
export const READY_MINIGAMES = MINIGAMES.filter((m) => m.ready);
export const minigameById = (id) => MINIGAMES.find((m) => m.id === id);

// Texto da pontuação de cada minigame (resultado e placar ao vivo).
export function fmtScore(id, sc, place = 0) {
  const g = minigameById(id); const u = g && g.unit;
  if (u === 'ms') return `${(sc / 1000).toFixed(1).replace('.', ',')} s`;
  if (u === 'dm') return `${(sc / 10).toFixed(1).replace('.', ',')} m`;
  if (u === 'ronco') return sc >= 10000 ? `Chegou! (${(((sc - 10000) / 100)).toFixed(0)} s de sobra)` : `${Math.round(sc / 10)}% do caminho`;
  if (u === 'rank') return place === 1 ? '🏆 último em pé' : '💥 explodiu';
  return `${sc} pts`;
}
