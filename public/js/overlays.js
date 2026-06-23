// overlays.js — textes & stickers superposés, avec animations d'apparition.
import { uid } from './project.js';
import { easings, clamp01 } from './transitions.js';

export const OVERLAY_ANIMS = {
  none: 'Statique',
  fadeIn: 'Fondu',
  popIn: 'Pop',
  slideUp: 'Montée',
  typewriter: 'Machine à écrire',
};

export const FONTS = [
  'Poppins', 'Montserrat', 'Bebas Neue', 'Pacifico', 'Anton', 'Georgia', 'Arial',
];

export function createTextOverlay(opts = {}) {
  return {
    id: uid('txt'),
    kind: 'text',
    text: opts.text ?? 'Votre texte',
    x: opts.x ?? 0.5,
    y: opts.y ?? 0.5,
    size: opts.size ?? 0.07, // fraction de la hauteur
    color: opts.color ?? '#ffffff',
    stroke: opts.stroke ?? '#000000',
    strokeWidth: opts.strokeWidth ?? 0.18, // fraction de size
    font: opts.font ?? 'Poppins',
    weight: opts.weight ?? 700,
    align: opts.align ?? 'center',
    bg: opts.bg ?? 'none', // 'none' | couleur de pastille
    start: opts.start ?? 0,
    end: opts.end ?? 3,
    anim: opts.anim ?? 'fadeIn',
  };
}

export function createSticker(opts = {}) {
  return {
    id: uid('stk'),
    kind: 'sticker',
    emoji: opts.emoji ?? '⭐',
    x: opts.x ?? 0.5,
    y: opts.y ?? 0.5,
    size: opts.size ?? 0.18,
    start: opts.start ?? 0,
    end: opts.end ?? 3,
    anim: opts.anim ?? 'popIn',
  };
}

// Calcule { alpha, scale, dy, visibleChars } selon l'animation.
function animState(ov, t) {
  const dur = Math.max(0.001, ov.end - ov.start);
  const local = (t - ov.start) / dur; // 0..1 sur toute la durée
  const inP = clamp01((t - ov.start) / Math.min(0.5, dur)); // apparition (0.5 s)
  const outP = clamp01((ov.end - t) / Math.min(0.4, dur)); // disparition
  const baseAlpha = Math.min(1, outP); // fondu de sortie pour tous
  switch (ov.anim) {
    case 'fadeIn':
      return { alpha: Math.min(inP, baseAlpha), scale: 1, dy: 0, chars: 1 };
    case 'popIn': {
      const e = easings.easeOut(inP);
      return { alpha: baseAlpha, scale: 0.4 + 0.6 * e + 0.08 * Math.sin(inP * Math.PI), dy: 0, chars: 1 };
    }
    case 'slideUp': {
      const e = easings.easeOut(inP);
      return { alpha: Math.min(inP, baseAlpha), scale: 1, dy: (1 - e) * 0.12, chars: 1 };
    }
    case 'typewriter':
      return { alpha: baseAlpha, scale: 1, dy: 0, chars: clamp01(local * 1.3) };
    default:
      return { alpha: baseAlpha, scale: 1, dy: 0, chars: 1 };
  }
}

export function drawOverlays(ctx, project, t, w, h) {
  const list = project.overlays || [];
  for (const ov of list) {
    if (t < ov.start || t >= ov.end) continue;
    const a = animState(ov, t);
    if (a.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a.alpha;
    const cx = ov.x * w;
    const cy = (ov.y + a.dy) * h;
    ctx.translate(cx, cy);
    ctx.scale(a.scale, a.scale);

    if (ov.kind === 'sticker') {
      const fs = ov.size * h;
      ctx.font = `${fs}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ov.emoji, 0, 0);
    } else {
      const fs = ov.size * h;
      ctx.font = `${ov.weight} ${fs}px "${ov.font}", sans-serif`;
      ctx.textAlign = ov.align;
      ctx.textBaseline = 'middle';
      let text = ov.text;
      if (a.chars < 1) text = text.slice(0, Math.ceil(text.length * a.chars));

      // pastille de fond optionnelle
      if (ov.bg && ov.bg !== 'none') {
        const metrics = ctx.measureText(text);
        const padX = fs * 0.4;
        const padY = fs * 0.25;
        const tw = metrics.width;
        let bx = -tw / 2 - padX;
        if (ov.align === 'left') bx = -padX;
        if (ov.align === 'right') bx = -tw - padX;
        ctx.fillStyle = ov.bg;
        roundRect(ctx, bx, -fs / 2 - padY, tw + padX * 2, fs + padY * 2, fs * 0.18);
        ctx.fill();
      }

      if (ov.strokeWidth > 0) {
        ctx.lineJoin = 'round';
        ctx.lineWidth = fs * ov.strokeWidth;
        ctx.strokeStyle = ov.stroke;
        ctx.strokeText(text, 0, 0);
      }
      ctx.fillStyle = ov.color;
      ctx.fillText(text, 0, 0);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const STICKER_SET = ['⭐', '🔥', '❤️', '😍', '👍', '🎉', '✨', '💯', '😂', '🏠', '📍', '✅', '➡️', '👇', '💰', '🛋️'];
