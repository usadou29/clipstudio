// previews.js — mini-aperçus animés des transitions et animations.
// On rejoue la VRAIE fonction de transition/animation sur de petits canvases,
// en boucle, pour que la vignette corresponde exactement à l'effet réel.
import { TRANSITIONS } from './transitions.js';
import { ANIMATIONS } from './animations.js';
import { drawCover } from './renderer.js';

const W = 88;
const H = 58;

// --- Boucle d'animation partagée ---
const registry = new Set();
let running = false;
function loop(ts) {
  const p = (ts / 1600) % 1; // boucle de 1,6 s, p ∈ [0,1)
  for (const item of [...registry]) {
    if (!item.canvas.isConnected) { registry.delete(item); continue; }
    try { item.draw(p); } catch (e) {}
  }
  if (registry.size) requestAnimationFrame(loop);
  else running = false;
}
function ensureRunning() {
  if (!running) { running = true; requestAnimationFrame(loop); }
}

// --- Sources factices pour les transitions (clip A / clip B) ---
let _sources = null;
function transitionSources() {
  if (_sources) return _sources;
  const a = document.createElement('canvas'); a.width = W; a.height = H;
  const b = document.createElement('canvas'); b.width = W; b.height = H;
  const ca = a.getContext('2d');
  const cb = b.getContext('2d');
  const g1 = ca.createLinearGradient(0, 0, W, H);
  g1.addColorStop(0, '#7b5cff'); g1.addColorStop(1, '#4c3bd6');
  ca.fillStyle = g1; ca.fillRect(0, 0, W, H);
  ca.fillStyle = 'rgba(255,255,255,.9)'; ca.font = 'bold 26px sans-serif';
  ca.textAlign = 'center'; ca.textBaseline = 'middle'; ca.fillText('A', W / 2, H / 2);
  const g2 = cb.createLinearGradient(0, 0, W, H);
  g2.addColorStop(0, '#00d1b2'); g2.addColorStop(1, '#0a9c86');
  cb.fillStyle = g2; cb.fillRect(0, 0, W, H);
  cb.fillStyle = 'rgba(255,255,255,.95)'; cb.font = 'bold 26px sans-serif';
  cb.textAlign = 'center'; cb.textBaseline = 'middle'; cb.fillText('B', W / 2, H / 2);
  _sources = { a, b };
  return _sources;
}

// --- Scène factice pour les animations ---
let _scene = null;
function animScene() {
  if (_scene) return _scene;
  const c = document.createElement('canvas'); c.width = 200; c.height = 140;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 140);
  sky.addColorStop(0, '#ffd56b'); sky.addColorStop(1, '#ff8e6e');
  x.fillStyle = sky; x.fillRect(0, 0, 200, 140);
  x.fillStyle = '#fff3c4'; x.beginPath(); x.arc(60, 50, 22, 0, Math.PI * 2); x.fill(); // soleil
  x.fillStyle = '#6b8e3d'; x.beginPath(); x.moveTo(0, 140); x.lineTo(0, 95); x.lineTo(90, 70);
  x.lineTo(140, 95); x.lineTo(200, 78); x.lineTo(200, 140); x.closePath(); x.fill(); // collines
  x.fillStyle = '#3d5a2a'; x.fillRect(0, 118, 200, 22);
  _scene = c;
  return _scene;
}

// Remappe p pour marquer une pause aux extrémités (montre A, transite, montre B).
function holdMap(p) {
  const lo = 0.2, hi = 0.8;
  if (p < lo) return 0;
  if (p > hi) return 1;
  return (p - lo) / (hi - lo);
}

export function transitionPreview(id) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H; canvas.className = 'prev-canvas';
  const ctx = canvas.getContext('2d');
  const trans = TRANSITIONS[id] || TRANSITIONS.fade;
  const { a, b } = transitionSources();
  const draw = (p) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    trans.apply(ctx, a, b, holdMap(p), W, H);
    ctx.restore();
  };
  registry.add({ canvas, draw });
  ensureRunning();
  return canvas;
}

export function animationPreview(id) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H; canvas.className = 'prev-canvas';
  const ctx = canvas.getContext('2d');
  const anim = ANIMATIONS[id] || ANIMATIONS.none;
  const scene = animScene();
  const draw = (p) => {
    // va-et-vient pour bien voir le mouvement
    const tri = p < 0.5 ? p * 2 : 2 - p * 2;
    const { scale, ox, oy } = anim.transform(tri);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    drawCover(ctx, scene, W, H, scale, ox, oy);
  };
  registry.add({ canvas, draw });
  ensureRunning();
  return canvas;
}
