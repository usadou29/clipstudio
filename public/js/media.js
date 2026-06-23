// media.js — import des fichiers (images / vidéos) et création des clips.
import { createClip } from './project.js';

export function isImage(file) {
  return file.type.startsWith('image/');
}
export function isVideo(file) {
  return file.type.startsWith('video/');
}

function makeThumb(el, w, h, targetW = 160) {
  const ratio = h / w || 1;
  const c = document.createElement('canvas');
  c.width = targetW;
  c.height = Math.round(targetW * ratio);
  const ctx = c.getContext('2d');
  // cover
  const base = Math.max(c.width / w, c.height / h);
  const dw = w * base;
  const dh = h * base;
  ctx.drawImage(el, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
  return c.toDataURL('image/jpeg', 0.7);
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const thumb = makeThumb(img, img.naturalWidth, img.naturalHeight);
      resolve(
        createClip({
          type: 'image',
          src: url,
          name: file.name,
          duration: 3,
          _el: img,
          _thumb: thumb,
          _w: img.naturalWidth,
          _h: img.naturalHeight,
        })
      );
    };
    img.onerror = () => reject(new Error('Image illisible : ' + file.name));
    img.src = url;
  });
}

function loadVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'auto';
    v.muted = true; // requis pour autoplay lors de l'aperçu
    v.playsInline = true;
    v.src = url;
    let done = false;
    v.onloadeddata = () => {
      // se placer à ~0.1 s pour une vignette non noire
      const grab = () => {
        if (done) return;
        done = true;
        const thumb = makeThumb(v, v.videoWidth, v.videoHeight);
        resolve(
          createClip({
            type: 'video',
            src: url,
            name: file.name,
            duration: Math.min(v.duration || 5, 10),
            naturalDuration: v.duration || 5,
            _el: v,
            _thumb: thumb,
            _w: v.videoWidth,
            _h: v.videoHeight,
          })
        );
      };
      v.onseeked = grab;
      try {
        v.currentTime = Math.min(0.1, (v.duration || 1) / 2);
      } catch (e) {
        grab();
      }
      // filet de sécurité
      setTimeout(grab, 800);
    };
    v.onerror = () => reject(new Error('Vidéo illisible : ' + file.name));
  });
}

export async function importFiles(fileList) {
  const files = Array.from(fileList).filter((f) => isImage(f) || isVideo(f));
  const clips = [];
  for (const f of files) {
    try {
      clips.push(isImage(f) ? await loadImage(f) : await loadVideo(f));
    } catch (e) {
      console.warn(e.message);
    }
  }
  return clips;
}

export async function loadAudioFile(file) {
  const url = URL.createObjectURL(file);
  return { name: file.name, src: url, volume: 1, _el: null };
}
