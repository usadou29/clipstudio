// project.js — modèle de données + calculs de timeline (logique pure, testable).

export function createProject() {
  return {
    width: 1080,
    height: 1920, // vertical par défaut (réseaux sociaux) ; modifiable
    fps: 30,
    background: '#000000',
    clips: [], // voir createClip()
    overlays: [], // textes & stickers (voir overlays.js)
    audio: null, // { name, src, volume } musique de fond optionnelle
  };
}

let _id = 0;
export function uid(prefix = 'id') {
  _id += 1;
  return `${prefix}_${Date.now().toString(36)}_${_id}`;
}

export function createClip(opts) {
  return {
    id: uid('clip'),
    type: opts.type, // 'image' | 'video'
    src: opts.src,
    name: opts.name || 'clip',
    duration: opts.duration ?? 3, // secondes affichées dans la timeline
    naturalDuration: opts.naturalDuration ?? opts.duration ?? 3,
    trimStart: 0, // pour vidéo
    animation: 'none',
    transition: { type: 'none', duration: 0.6 }, // transition AVEC le clip précédent
    _el: opts._el || null, // HTMLImageElement / HTMLVideoElement (runtime)
    _thumb: opts._thumb || null,
    _w: opts._w || 0,
    _h: opts._h || 0,
  };
}

// Calcule la disposition temporelle. Une transition de durée d entre le clip
// i-1 et i fait se chevaucher les deux clips pendant d secondes.
// Renvoie [{ clip, start, end, transStart, transDur }] et la durée totale.
export function computeLayout(clips) {
  const layout = [];
  let cursor = 0;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const hasTrans = i > 0 && clip.transition && clip.transition.type && clip.transition.type !== 'none';
    const tDur = hasTrans ? Math.min(clip.transition.duration || 0, clip.duration, clips[i - 1].duration) : 0;
    const start = i === 0 ? 0 : cursor - tDur;
    const end = start + clip.duration;
    layout.push({
      clip,
      index: i,
      start,
      end,
      transStart: start,
      transDur: tDur,
    });
    cursor = end;
  }
  const total = layout.length ? layout[layout.length - 1].end : 0;
  return { layout, total };
}

export function totalDuration(clips) {
  return computeLayout(clips).total;
}

// Renvoie l'état de rendu à l'instant t :
//   { mode:'single', a } | { mode:'transition', a, b, p } | null
// a/b sont des entrées de layout. p est la progression (0..1) de la transition.
export function stateAtTime(layout, t) {
  if (!layout.length) return null;
  // Clips actifs à l'instant t
  for (let i = 0; i < layout.length; i++) {
    const cur = layout[i];
    const next = layout[i + 1];
    // Dans la fenêtre de transition vers le clip suivant ?
    if (next && next.transDur > 0 && t >= next.transStart && t < next.transStart + next.transDur) {
      const p = (t - next.transStart) / next.transDur;
      return { mode: 'transition', a: cur, b: next, p };
    }
    if (t >= cur.start && t < cur.end) {
      // Hors fenêtre de transition entrante (déjà gérée ci-dessus par i-1)
      return { mode: 'single', a: cur };
    }
  }
  // t au-delà de la fin : dernier clip
  const last = layout[layout.length - 1];
  if (t >= last.end) return { mode: 'single', a: last, ended: true };
  return { mode: 'single', a: layout[0] };
}
