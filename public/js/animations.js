// animations.js — effets de mouvement appliqués à un clip seul (style Ken Burns).
// transform(p) renvoie { scale, ox, oy } :
//   scale : facteur de zoom (>= 1) au-dessus du cadrage "cover"
//   ox, oy : décalage panoramique (-1..1) de la portion débordante
import { easings, clamp01 } from './transitions.js';

const ease = easings.easeInOut;

export const ANIMATIONS = {
  none: { name: 'Aucun', transform: () => ({ scale: 1, ox: 0, oy: 0 }) },

  kenBurnsIn: {
    name: 'Ken Burns (zoom avant)',
    transform: (p) => ({ scale: 1 + 0.18 * ease(clamp01(p)), ox: 0, oy: 0 }),
  },
  kenBurnsOut: {
    name: 'Ken Burns (zoom arrière)',
    transform: (p) => ({ scale: 1.18 - 0.18 * ease(clamp01(p)), ox: 0, oy: 0 }),
  },
  panRight: {
    name: 'Travelling →',
    transform: (p) => ({ scale: 1.18, ox: -0.7 + 1.4 * ease(clamp01(p)), oy: 0 }),
  },
  panLeft: {
    name: 'Travelling ←',
    transform: (p) => ({ scale: 1.18, ox: 0.7 - 1.4 * ease(clamp01(p)), oy: 0 }),
  },
  panUp: {
    name: 'Travelling ↑',
    transform: (p) => ({ scale: 1.18, ox: 0, oy: 0.7 - 1.4 * ease(clamp01(p)) }),
  },
  zoomPulse: {
    name: 'Pulsation',
    transform: (p) => ({ scale: 1 + 0.06 * Math.sin(clamp01(p) * Math.PI * 4), ox: 0, oy: 0 }),
  },
};

export const ANIMATION_LIST = Object.entries(ANIMATIONS).map(([id, a]) => ({
  id,
  name: a.name,
}));
