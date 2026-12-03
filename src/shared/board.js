// ============================================================
//  Tabuleiro do Docão Party: só dados e regras puras (o Worker e o navegador usam o mesmo arquivo).
// ============================================================
export const MAX_PLAYERS = 10;
export const ROUND_OPTIONS = [5, 10, 15];
export const DEFAULT_ROUNDS = 10;
export const COROA_PRICE = 20; // milho pra comprar a Coroa da Porca Véia
export const START_MILHO = 10;
export const MINIGAME_PRIZES = [10, 6, 3]; // 1º, 2º, 3º lugar no minigame (milho)

// tipos de casa: azul ganha milho, vermelha perde, sorte sorteia um evento, lama perde milho e escorrega
export const SPACE_INFO = {
  inicio: { name: 'Largada', color: '#f4f4f4', emoji: '🏁' },
  azul: { name: 'Casa azul', color: '#2b8fd8', emoji: '🔵', milho: 3 },
  vermelha: { name: 'Casa vermelha', color: '#d8261c', emoji: '🔴', milho: -3 },
  sorte: { name: 'Casa da sorte', color: '#2fb35a', emoji: '❓' },
  lama: { name: 'Lamaçal', color: '#7a4a24', emoji: '🟤', milho: -5 },
};

// 30 casas num circuito fechado (desenho: um "oval torto" em volta do chiqueiro)
const PATTERN = 'inicio azul azul sorte azul vermelha azul azul lama azul sorte azul vermelha azul azul sorte azul azul vermelha azul lama azul sorte azul azul vermelha azul sorte azul azul'.split(' ');
export const BOARD = PATTERN.map((type, i) => {
  const a = (i / PATTERN.length) * Math.PI * 2;
  const r = 1 + 0.16 * Math.sin(a * 3) + 0.06 * Math.cos(a * 2);
  return { i, type, x: Math.cos(a) * 13 * r, z: Math.sin(a) * 9 * r };
});
export const N_SPACES = BOARD.length;

export const EVENTS = [
  { id: 'lavagem', text: 'A Porca Véia te deu um balde de lavagem: +6 🌽' },
  { id: 'roubo', text: 'Um guaxinim roubou seu milho: -4 🌽' },
  { id: 'troca', text: 'Redemoinho de lama! Você trocou de lugar com alguém.' },
  { id: 'imposto', text: 'Taxa do chiqueiro: quem está em 1º te paga 5 🌽' },
  { id: 'banho', text: 'Banho de mangueira! Todo mundo ganha 2 🌽' },
];

export const rollDice = (rnd = Math.random) => 1 + Math.floor(rnd() * 6);

// Ordenação do placar geral: coroas, depois milho.
export function standings(players) {
  return players.slice().sort((a, b) => (b.coroas - a.coroas) || (b.milho - a.milho) || a.nick.localeCompare(b.nick));
}

// Posições (com empate) a partir das pontuações de um minigame. Maior pontuação = melhor.
export function placements(scores) { // scores: [{ id, score }]
  const s = scores.slice().sort((a, b) => b.score - a.score);
  const out = {}; let place = 0, last = null;
  s.forEach((e, k) => { if (last === null || e.score !== last) place = k + 1; last = e.score; out[e.id] = place; });
  return out;
}
export const prizeFor = (place) => MINIGAME_PRIZES[place - 1] || 0;

// Gerador pseudo-aleatório com semente (todos os navegadores veem a mesma chuva de comida).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
