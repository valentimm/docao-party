// Lista de minigames (metadados). `ready` = já jogável nesta versão.
export const MINIGAMES = [
  { id: 'bacon', name: 'Bacon Equilibrista', emoji: '🥓', ready: true, seconds: 40,
    how: 'Segure a torre de bacon na mão do Docão! Arraste pros lados (ou use ← → / A D) pra equilibrar. Quem segurar mais tempo ganha.' },
  { id: 'chuva', name: 'Chuva de Comida', emoji: '🌽', ready: true, seconds: 30,
    how: 'Cai comida do céu! Pegue a comida boa e desvie da podre (a que tem mosquinha). Arraste pros lados ou use ← → / A D. 30 segundos, mais pontos ganha.' },
  { id: 'lama', name: 'Lama Escorregadia', emoji: '🟤', ready: false },
  { id: 'rabicho', name: 'Corrida do Rabicho', emoji: '🌀', ready: false },
  { id: 'ronco', name: 'Ronco da Porca Véia', emoji: '😴', ready: false },
  { id: 'barro', name: 'Barro Batata Quente', emoji: '💣', ready: false },
  { id: 'boliche', name: 'Boliche', emoji: '🎳', ready: false },
  { id: 'kart', name: 'Kart', emoji: '🏎️', ready: false },
];
export const READY_MINIGAMES = MINIGAMES.filter((m) => m.ready);
export const minigameById = (id) => MINIGAMES.find((m) => m.id === id);
