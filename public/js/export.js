// export.js — export MP4 dans le navigateur.
// Pipeline : lecture temps réel de la timeline → capture du canvas (MediaRecorder)
// → si le navigateur ne sort pas du MP4, transcodage WebM→MP4 via ffmpeg.wasm.
import { computeLayout } from './project.js';
import { renderFrame, makeWorkCanvases } from './renderer.js';

function pickMimeType() {
  const candidates = [
    'video/mp4;codecs=h264,aac',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const c of candidates) {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(c)) return c;
  }
  return '';
}

// Synchronise les éléments vidéo actifs pour la capture/lecture temps réel.
function syncVideos(layout, t, playing) {
  for (const entry of layout) {
    const clip = entry.clip;
    if (clip.type !== 'video' || !clip._el) continue;
    const active = t >= entry.start - 0.05 && t < entry.end + 0.05;
    const v = clip._el;
    if (active && playing) {
      const target = clip.trimStart + (t - entry.start);
      if (v.paused) {
        try { v.currentTime = Math.max(0, target); } catch (e) {}
        v.play().catch(() => {});
      } else if (Math.abs(v.currentTime - target) > 0.25) {
        try { v.currentTime = Math.max(0, target); } catch (e) {}
      }
    } else if (!v.paused) {
      v.pause();
    }
  }
}

function stopAllVideos(layout) {
  for (const entry of layout) {
    if (entry.clip.type === 'video' && entry.clip._el && !entry.clip._el.paused) {
      entry.clip._el.pause();
    }
  }
}

// Construit la piste audio (musique de fond) via Web Audio si présente.
function buildAudioTrack(project) {
  if (!project.audio || !project.audio.src) return null;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const el = new Audio();
    el.src = project.audio.src;
    el.loop = true;
    const source = ctx.createMediaElementSource(el);
    const gain = ctx.createGain();
    gain.gain.value = project.audio.volume ?? 1;
    const dest = ctx.createMediaStreamDestination();
    source.connect(gain).connect(dest);
    return { ctx, el, track: dest.stream.getAudioTracks()[0] };
  } catch (e) {
    console.warn('Audio non disponible pour l’export :', e.message);
    return null;
  }
}

export async function exportVideo(project, { onProgress = () => {} } = {}) {
  const { layout, total } = computeLayout(project.clips);
  if (!layout.length || total <= 0) throw new Error('Ajoutez au moins un clip avant d’exporter.');

  const w = project.width;
  const h = project.height;
  const fps = project.fps || 30;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const [offA, offB] = makeWorkCanvases(w, h);

  const stream = canvas.captureStream(fps);
  const audio = buildAudioTrack(project);
  if (audio && audio.track) stream.addTrack(audio.track);

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: Math.round(w * h * fps * 0.12), // qualité élevée
  });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

  onProgress({ phase: 'render', ratio: 0 });

  const finished = new Promise((resolve) => { recorder.onstop = resolve; });
  recorder.start(100);

  if (audio) { try { await audio.ctx.resume(); audio.el.currentTime = 0; audio.el.play().catch(() => {}); } catch (e) {} }

  await new Promise((resolve) => {
    const start = performance.now();
    function loop() {
      const t = (performance.now() - start) / 1000;
      const tc = Math.min(t, total);
      syncVideos(layout, tc, true);
      renderFrame(ctx, project, layout, tc, offA, offB);
      onProgress({ phase: 'render', ratio: Math.min(1, t / total) });
      if (t >= total + 0.15) {
        resolve();
      } else {
        requestAnimationFrame(loop);
      }
    }
    requestAnimationFrame(loop);
  });

  recorder.stop();
  stopAllVideos(layout);
  if (audio) { try { audio.el.pause(); audio.ctx.close(); } catch (e) {} }
  await finished;

  const recordedType = mimeType || 'video/webm';
  let blob = new Blob(chunks, { type: recordedType.split(';')[0] });

  // Déjà en MP4 ? On renvoie tel quel.
  if (recordedType.startsWith('video/mp4')) {
    onProgress({ phase: 'done', ratio: 1 });
    return { blob, ext: 'mp4' };
  }

  // Sinon transcodage WebM → MP4 via ffmpeg.wasm.
  onProgress({ phase: 'transcode', ratio: 0 });
  try {
    const mp4 = await transcodeToMp4(blob, (r) => onProgress({ phase: 'transcode', ratio: r }));
    onProgress({ phase: 'done', ratio: 1 });
    return { blob: mp4, ext: 'mp4' };
  } catch (e) {
    console.warn('Transcodage MP4 indisponible, export en WebM :', e.message);
    onProgress({ phase: 'done', ratio: 1, fallback: 'webm' });
    return { blob, ext: 'webm', warning: 'MP4 indisponible (réseau ?), fichier exporté en WebM (lisible partout).' };
  }
}

// ---- ffmpeg.wasm (chargé à la demande depuis le CDN) ----
let _ffmpeg = null;
async function loadFFmpeg(onLog) {
  if (_ffmpeg) return _ffmpeg;
  const base = 'https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/umd/ffmpeg.js';
  const utilBase = 'https://unpkg.com/@ffmpeg/util@0.12.1/dist/umd/index.js';
  await loadScript(base);
  await loadScript(utilBase);
  const { FFmpeg } = window.FFmpegWASM;
  const { toBlobURL } = window.FFmpegUtil;
  const coreBase = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
  const ffmpeg = new FFmpeg();
  if (onLog) ffmpeg.on('log', ({ message }) => onLog(message));
  await ffmpeg.load({
    coreURL: await toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  _ffmpeg = ffmpeg;
  return ffmpeg;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if ([...document.scripts].some((s) => s.src === src)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Échec du chargement : ' + src));
    document.head.appendChild(s);
  });
}

async function transcodeToMp4(webmBlob, onProgress) {
  const ffmpeg = await loadFFmpeg();
  const { fetchFile } = window.FFmpegUtil;
  ffmpeg.on('progress', ({ progress }) => onProgress && onProgress(Math.min(1, progress || 0)));
  await ffmpeg.writeFile('in.webm', await fetchFile(webmBlob));
  await ffmpeg.exec([
    '-i', 'in.webm',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '23',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-c:a', 'aac',
    'out.mp4',
  ]);
  const data = await ffmpeg.readFile('out.mp4');
  return new Blob([data.buffer], { type: 'video/mp4' });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}
