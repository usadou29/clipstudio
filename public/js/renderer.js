// renderer.js — moteur de rendu : dessine la composition à l'instant t.
import { TRANSITIONS } from './transitions.js';
import { ANIMATIONS } from './animations.js';
import { stateAtTime } from './project.js';
import { drawOverlays } from './overlays.js';

// Dessine un média en mode "cover" avec zoom (scale>=1) et panoramique (ox,oy ∈ -1..1).
export function drawCover(ctx, el, w, h, scale = 1, ox = 0, oy = 0) {
  const mw = el.videoWidth || el.naturalWidth || el.width;
  const mh = el.videoHeight || el.naturalHeight || el.height;
  if (!mw || !mh) return;
  const base = Math.max(w / mw, h / mh);
  const s = base * scale;
  const dw = mw * s;
  const dh = mh * s;
  const overflowX = dw - w;
  const overflowY = dh - h;
  const dx = (w - dw) / 2 + (ox * overflowX) / 2;
  const dy = (h - dh) / 2 + (oy * overflowY) / 2;
  ctx.drawImage(el, dx, dy, dw, dh);
}

// Rend un clip seul (avec son animation) sur le canvas offscreen fourni.
function renderClip(canvas, entry, t, bg) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const clip = entry.clip;
  if (!clip._el) return;
  const localT = t - entry.start;
  const p = clip.duration > 0 ? localT / clip.duration : 0;
  const anim = ANIMATIONS[clip.animation] || ANIMATIONS.none;
  const { scale, ox, oy } = anim.transform(Math.max(0, Math.min(1, p)));
  drawCover(ctx, clip._el, w, h, scale, ox, oy);
}

// Rendu principal sur ctx (visible ou export). offA/offB : canvases de travail.
export function renderFrame(ctx, project, layout, t, offA, offB) {
  const w = project.width;
  const h = project.height;
  ctx.fillStyle = project.background;
  ctx.fillRect(0, 0, w, h);

  const st = stateAtTime(layout, t);
  if (st) {
    if (st.mode === 'single') {
      renderClip(offA, st.a, t, project.background);
      ctx.drawImage(offA, 0, 0);
    } else {
      // transition : on rend les deux clips puis on composite
      renderClip(offA, st.a, t, project.background);
      renderClip(offB, st.b, t, project.background);
      const trans = TRANSITIONS[st.b.clip.transition.type] || TRANSITIONS.fade;
      ctx.save();
      trans.apply(ctx, offA, offB, st.p, w, h);
      ctx.restore();
    }
  }

  // Overlays (texte + stickers) par-dessus tout
  drawOverlays(ctx, project, t, w, h);
}

// Prépare les canvases de travail à la bonne taille.
export function makeWorkCanvases(w, h) {
  const a = document.createElement('canvas');
  const b = document.createElement('canvas');
  a.width = b.width = w;
  a.height = b.height = h;
  return [a, b];
}
