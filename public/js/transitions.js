// transitions.js — registre des transitions entre deux clips.
// Chaque transition reçoit le contexte de destination + deux canvases déjà
// rendus (a = clip sortant, b = clip entrant) + la progression p (0→1).
// Les fonctions sont pures (pas d'état global) → testables.

export const easings = {
  linear: (t) => t,
  easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeOut: (t) => 1 - Math.pow(1 - t, 3),
  easeIn: (t) => t * t * t,
};

export function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

const ease = easings.easeInOut;
// pseudo-aléatoire déterministe (pour mosaïque/glitch — rendu stable en boucle)
function rand1(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
// canvases temporaires réutilisables (pixelisation). Null hors navigateur.
let _tmpA, _tmpB;
function tmp(which, w, h) {
  if (typeof document === 'undefined') return null;
  let c = which ? (_tmpB || (_tmpB = document.createElement('canvas')))
                : (_tmpA || (_tmpA = document.createElement('canvas')));
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return c;
}

// Chaque entrée : { name, apply(ctx, a, b, p, w, h) }
export const TRANSITIONS = {
  none: {
    name: 'Coupe franche',
    apply(ctx, a, b, p, w, h) {
      ctx.drawImage(p < 0.5 ? a : b, 0, 0, w, h);
    },
  },

  fade: {
    name: 'Fondu enchaîné',
    apply(ctx, a, b, p, w, h) {
      ctx.globalAlpha = 1;
      ctx.drawImage(a, 0, 0, w, h);
      ctx.globalAlpha = clamp01(p);
      ctx.drawImage(b, 0, 0, w, h);
      ctx.globalAlpha = 1;
    },
  },

  fadeBlack: {
    name: 'Fondu au noir',
    apply(ctx, a, b, p, w, h) {
      if (p < 0.5) {
        ctx.drawImage(a, 0, 0, w, h);
        ctx.globalAlpha = clamp01(p * 2);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = clamp01((p - 0.5) * 2);
        ctx.drawImage(b, 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
    },
  },

  fadeWhite: {
    name: 'Fondu au blanc',
    apply(ctx, a, b, p, w, h) {
      if (p < 0.5) {
        ctx.drawImage(a, 0, 0, w, h);
        ctx.globalAlpha = clamp01(p * 2);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = clamp01((p - 0.5) * 2);
        ctx.drawImage(b, 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
    },
  },

  slideLeft: {
    name: 'Glissé ←',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, -w * e, 0, w, h);
      ctx.drawImage(b, w * (1 - e), 0, w, h);
    },
  },

  slideRight: {
    name: 'Glissé →',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, w * e, 0, w, h);
      ctx.drawImage(b, -w * (1 - e), 0, w, h);
    },
  },

  slideUp: {
    name: 'Glissé ↑',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, 0, -h * e, w, h);
      ctx.drawImage(b, 0, h * (1 - e), w, h);
    },
  },

  slideDown: {
    name: 'Glissé ↓',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, 0, h * e, w, h);
      ctx.drawImage(b, 0, -h * (1 - e), w, h);
    },
  },

  pushLeft: {
    name: 'Poussé ←',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(b, w - w * e, 0, w, h);
      ctx.drawImage(a, -w * e, 0, w, h);
    },
  },

  wipeRight: {
    name: 'Balayage →',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w * e, h);
      ctx.clip();
      ctx.drawImage(b, 0, 0, w, h);
      ctx.restore();
    },
  },

  wipeLeft: {
    name: 'Balayage ←',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(w * (1 - e), 0, w * e, h);
      ctx.clip();
      ctx.drawImage(b, 0, 0, w, h);
      ctx.restore();
    },
  },

  zoomIn: {
    name: 'Zoom avant',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeOut(clamp01(p));
      ctx.drawImage(a, 0, 0, w, h);
      const scale = 0.4 + 0.6 * e;
      const dw = w * scale;
      const dh = h * scale;
      ctx.globalAlpha = e;
      ctx.drawImage(b, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.globalAlpha = 1;
    },
  },

  zoomOut: {
    name: 'Zoom arrière',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeOut(clamp01(p));
      ctx.drawImage(b, 0, 0, w, h);
      const scale = 1 + 0.6 * (1 - e);
      const dw = w * scale;
      const dh = h * scale;
      ctx.globalAlpha = 1 - e;
      ctx.drawImage(a, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.globalAlpha = 1;
    },
  },

  circleOpen: {
    name: 'Cercle',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeInOut(clamp01(p));
      ctx.drawImage(a, 0, 0, w, h);
      const r = e * Math.hypot(w, h) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(b, 0, 0, w, h);
      ctx.restore();
    },
  },

  // ----------------- Transitions « TikTok » -----------------
  mosaic: {
    name: 'Mosaïque',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(a, 0, 0, w, h);
      const cols = 8, rows = 14, cw = w / cols, ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const delay = rand1(r * cols + c) * 0.6;
          const local = clamp01((e - delay) / 0.4);
          if (local > 0) {
            ctx.globalAlpha = local;
            ctx.drawImage(b, c * cw, r * ch, cw, ch, c * cw, r * ch, cw, ch);
          }
        }
      }
      ctx.globalAlpha = 1;
    },
  },

  pixelize: {
    name: 'Pixelisation',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      const blend = tmp(0, w, h);
      if (!blend) { // repli hors navigateur : simple fondu
        ctx.drawImage(a, 0, 0, w, h);
        ctx.globalAlpha = e; ctx.drawImage(b, 0, 0, w, h); ctx.globalAlpha = 1;
        return;
      }
      const bc = blend.getContext('2d');
      bc.clearRect(0, 0, w, h);
      bc.globalAlpha = 1; bc.drawImage(a, 0, 0, w, h);
      bc.globalAlpha = e; bc.drawImage(b, 0, 0, w, h); bc.globalAlpha = 1;
      const amt = Math.sin(e * Math.PI); // pixels grossiers au milieu
      const factor = 1 + amt * (Math.min(w, h) / 16);
      const dw = Math.max(1, Math.round(w / factor));
      const dh = Math.max(1, Math.round(h / factor));
      const small = tmp(1, dw, dh);
      const sc = small.getContext('2d');
      sc.clearRect(0, 0, dw, dh);
      sc.drawImage(blend, 0, 0, w, h, 0, 0, dw, dh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, dw, dh, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
    },
  },

  checkerboard: {
    name: 'Damier',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(a, 0, 0, w, h);
      const cols = 10, rows = 16, cw = w / cols, ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const phase = ((r + c) % 2) ? 0.45 : 0;
          const local = clamp01((e - phase) / 0.55);
          if (local > 0) {
            ctx.globalAlpha = local;
            ctx.drawImage(b, c * cw, r * ch, cw, ch, c * cw, r * ch, cw, ch);
          }
        }
      }
      ctx.globalAlpha = 1;
    },
  },

  glitch: {
    name: 'Glitch',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(e < 0.5 ? a : b, 0, 0, w, h);
      const inten = Math.sin(e * Math.PI);
      if (inten > 0.04) {
        const slices = 14, sh = h / slices, seed = Math.floor(e * 18);
        for (let i = 0; i < slices; i++) {
          const rnd = rand1(i * 7 + seed);
          const dx = (rnd - 0.5) * w * 0.28 * inten;
          ctx.drawImage(rnd > 0.5 ? b : a, 0, i * sh, w, sh, dx, i * sh, w, sh);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.4 * inten;
        ctx.drawImage(b, -10 * inten, 0, w, h);
        ctx.drawImage(b, 10 * inten, 0, w, h);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    },
  },

  zoomWhip: {
    name: 'Zoom rapide',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeOut(clamp01(p));
      const sA = 1 + 1.6 * e, dwA = w * sA, dhA = h * sA;
      ctx.globalAlpha = 1 - e;
      ctx.drawImage(a, (w - dwA) / 2, (h - dhA) / 2, dwA, dhA);
      const sB = 2.4 - 1.4 * e;
      for (const k of [0, 1]) {
        const s = sB + k * 0.18 * (1 - e);
        const bw = w * s, bh = h * s;
        ctx.globalAlpha = e * (k === 0 ? 1 : 0.35);
        ctx.drawImage(b, (w - bw) / 2, (h - bh) / 2, bw, bh);
      }
      ctx.globalAlpha = 1;
    },
  },

  spin: {
    name: 'Rotation',
    apply(ctx, a, b, p, w, h) {
      const e = easings.easeOut(clamp01(p));
      ctx.drawImage(a, 0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = e;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((1 - e) * Math.PI);
      const s = 0.2 + 0.8 * e;
      ctx.scale(s, s);
      ctx.drawImage(b, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.globalAlpha = 1;
    },
  },

  split: {
    name: 'Séparation',
    apply(ctx, a, b, p, w, h) {
      const e = ease(clamp01(p));
      ctx.drawImage(b, 0, 0, w, h);
      const off = e * (h / 2);
      const hh = Math.ceil(h / 2);
      ctx.drawImage(a, 0, 0, w, hh, 0, -off, w, hh);
      ctx.drawImage(a, 0, h - hh, w, hh, 0, h - hh + off, w, hh);
    },
  },

  blindsV: {
    name: 'Stores ↔',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(a, 0, 0, w, h);
      const n = 12, bw = w / n, rev = bw * e;
      if (rev > 0) for (let i = 0; i < n; i++) {
        const x = i * bw;
        ctx.drawImage(b, x, 0, rev, h, x, 0, rev, h);
      }
    },
  },

  blindsH: {
    name: 'Stores ↕',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(a, 0, 0, w, h);
      const n = 10, bh = h / n, rev = bh * e;
      if (rev > 0) for (let i = 0; i < n; i++) {
        const y = i * bh;
        ctx.drawImage(b, 0, y, w, rev, 0, y, w, rev);
      }
    },
  },

  flash: {
    name: 'Flash',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(e < 0.5 ? a : b, 0, 0, w, h);
      const f = 1 - Math.abs(e - 0.5) * 2;
      ctx.globalAlpha = f;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    },
  },

  clock: {
    name: 'Horloge',
    apply(ctx, a, b, p, w, h) {
      const e = clamp01(p);
      ctx.drawImage(a, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.arc(w / 2, h / 2, Math.hypot(w, h) / 2, -Math.PI / 2, -Math.PI / 2 + e * Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(b, 0, 0, w, h);
      ctx.restore();
    },
  },
};

export const TRANSITION_LIST = Object.entries(TRANSITIONS).map(([id, t]) => ({
  id,
  name: t.name,
}));
