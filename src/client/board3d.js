// ============================================================
//  Tabuleiro 3D: casas, Docões (modelo e skins do Shooter), dado, Coroa e câmera.
// ============================================================
import * as THREE from 'three';
import '../shooter/costumes.js';
import { makeDocao, canvasTex, makeCup } from '../shooter/docao.js';
import { BOARD, N_SPACES, SPACE_INFO } from '../shared/board.js';

const DICE_MS = 1300, STEP_MS = 330, COROA_MS = 1600;
let renderer, scene, camera, clock;
const pigs = new Map(); // id -> { model, skin, group, pos, anim, label, slotOffset }
let coroa, coroaAt = -1, dice, diceTex = [], focusId = null, overview = true;
const camTarget = new THREE.Vector3(), camLook = new THREE.Vector3();
const floaters = [];
let lastOrder = [];

export function initBoard(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fd3ff);
  scene.fog = new THREE.Fog(0x8fd3ff, 40, 90);
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  camera.position.set(0, 26, 22); camLook.set(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a7a3a, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(12, 30, 14); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  scene.add(sun);
  clock = new THREE.Clock();
  buildWorld();
  window.addEventListener('resize', resize); resize();
  renderer.setAnimationLoop(tick);
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
function buildWorld() {
  const grass = new THREE.Mesh(new THREE.CircleGeometry(70, 48), lam(0x7cc24a)); grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
  // trilha de terra por baixo das casas
  const pts = BOARD.map((s) => new THREE.Vector3(s.x, 0.02, s.z));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 1.05, 6, true), lam(0xc89a62)); trail.scale.y = 0.05; trail.receiveShadow = true; scene.add(trail);
  // casas
  BOARD.forEach((s) => {
    const info = SPACE_INFO[s.type];
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.28, 28), [lam(info.color), new THREE.MeshLambertMaterial({ map: spaceTex(s.type) }), lam(info.color)]);
    disc.position.set(s.x, 0.14, s.z); disc.rotation.y = Math.PI / 2; disc.castShadow = true; disc.receiveShadow = true; scene.add(disc);
  });
  // chiqueiro no meio: poça de lama, cerquinha e o celeiro
  const mud = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32), lam(0x6b4226)); mud.rotation.x = -Math.PI / 2; mud.position.y = 0.03; mud.scale.set(1.3, 0.8, 1); scene.add(mud);
  const barn = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 3), lam(0xb8322a)); wall.position.y = 1.3; wall.castShadow = true; barn.add(wall);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.9, 1.7, 4, 1), lam(0x5a2e1a)); roof.position.y = 3.45; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.78); roof.castShadow = true; barn.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.05), lam(0xfff0cc)); door.position.set(0, 0.8, 1.52); barn.add(door);
  barn.position.set(-2.4, 0, -1.2); scene.add(barn);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2; const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), lam(0x8a5a30));
    post.position.set(Math.cos(a) * 6.4, 0.4, Math.sin(a) * 4.2); post.castShadow = true; scene.add(post);
  }
  const cup = makeCup(1.4); cup.position.set(2.8, 0, 1); scene.add(cup);
  // árvores em volta
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + 0.3, r = 22 + (i % 3) * 3;
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), lam(0x7a4a24)); trunk.position.y = 0.8; t.add(trunk);
    const top = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), lam(i % 2 ? 0x3f9a3a : 0x55b040)); top.position.y = 2.4; top.castShadow = true; t.add(top);
    t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8); scene.add(t);
  }
  // Coroa da Porca Véia
  coroa = makeCrown(); coroa.visible = false; scene.add(coroa);
  // dado
  for (let n = 1; n <= 6; n++) diceTex[n] = diceFace(n);
  dice = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), [1, 6, 2, 5, 3, 4].map((n) => new THREE.MeshLambertMaterial({ map: diceTex[n] })));
  dice.visible = false; scene.add(dice);
}
function spaceTex(type) {
  const info = SPACE_INFO[type];
  return canvasTex(128, 128, (x) => {
    x.fillStyle = info.color; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#fff8'; x.lineWidth = 8; x.beginPath(); x.arc(64, 64, 52, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#fff'; x.font = '900 64px Trebuchet MS, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(type === 'azul' ? '+' : type === 'vermelha' ? '−' : type === 'sorte' ? '?' : type === 'lama' ? '~' : '★', 64, 68);
  });
}
function diceFace(n) {
  const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
  return canvasTex(128, 128, (x) => {
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#d8261c'; x.lineWidth = 10; x.strokeRect(5, 5, 118, 118);
    x.fillStyle = n === 1 ? '#d8261c' : '#3b2418';
    for (const [i, j] of P[n]) { x.beginPath(); x.arc(28 + i * 36, 28 + j * 36, n === 1 ? 17 : 12, 0, Math.PI * 2); x.fill(); }
  });
}
function makeCrown() {
  const g = new THREE.Group(); const gold = new THREE.MeshLambertMaterial({ color: 0xffc928, emissive: 0x553300 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.4, 20, 1, true), gold); band.material.side = THREE.DoubleSide; g.add(band);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 8), gold); sp.position.set(Math.cos(a) * 0.52, 0.38, Math.sin(a) * 0.52); g.add(sp);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lam(i % 2 ? 0xd8261c : 0x2b8fd8)); gem.position.set(Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55); g.add(gem); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.5; g.add(beam);
  return g;
}
function label(text) {
  const t = canvasTex(320, 72, (x) => {
    x.fillStyle = '#3b2418cc'; x.beginPath(); x.roundRect(4, 8, 312, 56, 26); x.fill();
    x.fillStyle = '#fff0cc'; x.font = '900 34px Trebuchet MS, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(text).slice(0, 16), 160, 37);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(2.2, 0.5, 1); s.renderOrder = 5; return s;
}
function floatText(text, at, color = '#ffd23f', ms = 1800) {
  const meas = document.createElement('canvas').getContext('2d'); meas.font = '900 60px Trebuchet MS, Arial';
  const W = Math.min(2048, Math.ceil(meas.measureText(text).width + 40));
  const t = canvasTex(W, 96, (x) => { x.font = '900 60px Trebuchet MS, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = '#3b2418'; x.strokeText(text, W / 2, 50); x.fillStyle = color; x.fillText(text, W / 2, 50); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.scale.set(0.75 * W / 96 * 0.75, 0.56, 1); s.renderOrder = 6;
  s.position.copy(at); scene.add(s); floaters.push({ s, t0: performance.now(), ms });
}

const spacePos = (i) => new THREE.Vector3(BOARD[i].x, 0.28, BOARD[i].z);
// Atualiza a lista de Docões (cria/troca modelo quando muda a skin).
export function setPlayers(list, order) {
  const ids = new Set(list.map((p) => p.id));
  for (const [id, pig] of pigs) if (!ids.has(id)) { scene.remove(pig.group); pigs.delete(id); }
  for (const p of list) {
    let pig = pigs.get(p.id);
    if (pig && pig.skin !== p.skin) { scene.remove(pig.group); pigs.delete(p.id); pig = null; }
    if (!pig) {
      const group = new THREE.Group();
      const model = makeDocao(p.skin || 'classico', { withGun: false, pose: 'idle' });
      model.group.scale.setScalar(0.62); group.add(model.group);
      const lb = label(p.nick); lb.position.y = 1.75; group.add(lb);
      pig = { id: p.id, skin: p.skin, model, group, pos: p.pos, anim: null, dir: 0 };
      group.position.copy(spacePos(p.pos)); scene.add(group); pigs.set(p.id, pig);
    }
    pig.conn = p.conn;
    if (!pig.anim) pig.pos = p.pos;
  }
  lastOrder = order || [];
  layoutSlots();
}
function layoutSlots(order = lastOrder) {
  const bySpace = new Map();
  const ids = [...pigs.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const id of ids) { const pig = pigs.get(id); if (pig.anim) continue; if (!bySpace.has(pig.pos)) bySpace.set(pig.pos, []); bySpace.get(pig.pos).push(pig); }
  for (const [pos, arr] of bySpace) arr.forEach((pig, k) => {
    const n = arr.length; const a = (k / n) * Math.PI * 2;
    pig.home = spacePos(pos).add(n > 1 ? new THREE.Vector3(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62) : new THREE.Vector3());
  });
}
export function setCoroa(i) {
  if (i === coroaAt) return; coroaAt = i;
  coroa.visible = i >= 0; if (i >= 0) coroa.position.copy(spacePos(i)).add(new THREE.Vector3(0, 2.3, 0));
}
export function setFocus(id, isOverview = false) { focusId = id; overview = isOverview; }

// Animação de uma jogada: dado gira, mostra o número, Docão pula casa por casa.
export function playMove(m, onLand) {
  const pig = pigs.get(m.id); if (!pig) return;
  const t0 = performance.now();
  pig.anim = { m, t0, onLand, landed: false };
  dice.visible = true;
}
function animPig(pig, now) {
  const a = pig.anim; const m = a.m; let t = now - a.t0;
  const top = pig.group.position.clone().add(new THREE.Vector3(0, 2.4, 0));
  if (t < DICE_MS) { // dado girando em cima da cabeça
    dice.position.copy(top); const k = t / DICE_MS;
    if (k < 0.75) { dice.rotation.x += 0.35; dice.rotation.y += 0.27; dice.material[4].map = diceTex[1 + (Math.floor(t / 80) % 6)]; }
    else { dice.material[4].map = diceTex[m.roll]; dice.rotation.set(0, 0, 0); dice.lookAt(camera.position); dice.scale.setScalar(1 + 0.4 * Math.sin((k - 0.75) * 4 * Math.PI)); }
    return;
  }
  dice.scale.setScalar(1); dice.visible = false;
  t -= DICE_MS;
  // linha do tempo dos passos (com pausa nas casas da Coroa)
  let cursor = 0, from = m.from;
  for (let s = 1; s <= m.path.length; s++) {
    const to = m.path[s - 1];
    if (t < cursor + STEP_MS) {
      const k = (t - cursor) / STEP_MS; const A = spacePos(from), B = spacePos(to);
      pig.group.position.lerpVectors(A, B, k); pig.group.position.y += Math.sin(k * Math.PI) * 0.9;
      pig.dir = Math.atan2(B.x - A.x, B.z - A.z);
      const left = m.path.length - s + (k > 0.5 ? 0 : 1);
      if (pig.stepShown !== s) { pig.stepShown = s; floatText(String(m.path.length - s + 1), B.clone().add(new THREE.Vector3(0, 1.2, 0)), '#ffffff', 500); }
      void left; return;
    }
    cursor += STEP_MS;
    const ev = m.events.find((e) => e.step === s);
    if (ev) {
      if (t < cursor + COROA_MS) {
        pig.group.position.copy(spacePos(to));
        if (!ev.shown) { ev.shown = true; floatText(ev.ok ? '👑 Comprou a Coroa!' : 'Faltou milho pra Coroa…', spacePos(to).add(new THREE.Vector3(0, 3, 0)), ev.ok ? '#ffd23f' : '#ffb4a8', COROA_MS);
          if (ev.ok) setTimeout(() => setCoroa(ev.moved), COROA_MS - 200); }
        return;
      }
      cursor += COROA_MS;
    }
    from = to;
  }
  if (!a.landed) {
    a.landed = true; pig.stepShown = 0;
    if (m.land && m.land.text) floatText(m.land.delta > 0 ? `+${m.land.delta} 🌽` : m.land.delta < 0 ? `${m.land.delta} 🌽` : '❓', pig.group.position.clone().add(new THREE.Vector3(0, 2.6, 0)), m.land.delta < 0 ? '#ffb4a8' : '#ffd23f');
    if (a.onLand) a.onLand();
  }
  if (t > cursor + 900) { pig.anim = null; pig.pos = m.finalPos !== undefined ? m.finalPos : m.path[m.path.length - 1]; }
}
export function settleMove(id, finalPos) { const pig = pigs.get(id); if (pig && pig.anim) pig.anim.m.finalPos = finalPos; }
export function emote(id, e) { const pig = pigs.get(id); if (pig) floatText(e, pig.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)), '#ffffff', 1400); }

let paused = false;
export function setPaused(v) { paused = !!v; }
function tick() {
  if (paused) { clock.getDelta(); return; }
  const dt = Math.min(0.05, clock.getDelta()); const now = performance.now(); const T = now / 1000;
  let order = null;
  for (const pig of pigs.values()) {
    if (pig.anim) { animPig(pig, now); order = true; }
    else if (pig.home) {
      pig.group.position.lerp(pig.home, 1 - Math.exp(-dt * 8));
      pig.group.position.y = pig.home.y + Math.abs(Math.sin(T * 3 + pig.id.length)) * 0.05;
    }
    const want = pig.anim ? pig.dir : Math.atan2(camera.position.x - pig.group.position.x, camera.position.z - pig.group.position.z);
    let d = want - pig.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); pig.group.rotation.y += d * (1 - Math.exp(-dt * 8));
    const walking = pig.anim && now - pig.anim.t0 > DICE_MS && !pig.anim.landed;
    pig.model.legs.forEach((leg, k) => { leg.rotation.x = walking ? Math.sin(T * 18 + k * Math.PI) * 0.7 : 0; });
    pig.group.children[0].visible = true;
  }
  if (order) layoutSlots();
  coroa.rotation.y += dt * 1.2; if (coroa.visible) coroa.position.y = 2.3 + Math.sin(T * 2) * 0.15;
  for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; const k = (now - f.t0) / f.ms; f.s.position.y += dt * 0.8; f.s.material.opacity = Math.min(1, 2 * (1 - k)); if (k >= 1) { scene.remove(f.s); f.s.material.map.dispose(); floaters.splice(i, 1); } }
  // câmera
  const pig = focusId && pigs.get(focusId);
  if (pig && !overview) { camTarget.copy(pig.group.position).add(new THREE.Vector3(0, 9, 10.5)); }
  else { const a = T * 0.08; camTarget.set(Math.sin(a) * 6, 25, 20 + Math.cos(a) * 3); }
  const look = pig && !overview ? pig.group.position : new THREE.Vector3(0, 0, 0);
  camera.position.lerp(camTarget, 1 - Math.exp(-dt * 2.5)); camLook.lerp(look, 1 - Math.exp(-dt * 3)); camera.lookAt(camLook);
  renderer.render(scene, camera);
}
export const boardSpaces = N_SPACES;
