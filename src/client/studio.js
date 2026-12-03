// Retratos dos Docões: renderiza o modelo 3D do Shooter (mesmas skins) uma vez por skin e guarda como imagem.
import * as THREE from 'three';
import '../shooter/costumes.js'; // registra as peças das skins (chapéus, cabelos, etc.)
import { makeDocao } from '../shooter/docao.js';

let renderer = null, scene, camera;
const cache = new Map();
function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(240, 288, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6b4a30, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(2, 4, 5); scene.add(sun);
  camera = new THREE.PerspectiveCamera(30, 240 / 288, 0.1, 50);
  camera.position.set(1.1, 1.55, 4.6); camera.lookAt(0, 1.08, 0);
}
// Devolve a URL (data:) da imagem do Docão com essa skin.
export function portrait(skin) {
  const key = skin || 'classico';
  if (cache.has(key)) return cache.get(key);
  if (!renderer) init();
  let url = '';
  try {
    const m = makeDocao(key, { withGun: false, pose: 'idle' });
    m.group.rotation.y = -0.25;
    scene.add(m.group);
    renderer.render(scene, camera);
    url = renderer.domElement.toDataURL('image/png');
    scene.remove(m.group);
    m.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  } catch (e) { console.warn('retrato falhou', key, e); }
  cache.set(key, url);
  return url;
}
// Versão <img> pronta pra desenhar no canvas 2D dos minigames.
const imgCache = new Map();
export function portraitImage(skin) {
  const key = skin || 'classico';
  if (imgCache.has(key)) return imgCache.get(key);
  const img = new Image(); img.src = portrait(key); imgCache.set(key, img); return img;
}
