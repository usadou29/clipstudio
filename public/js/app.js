// app.js — câblage de l'interface ClipStudio.
import { createProject, computeLayout } from './project.js';
import { importFiles, loadAudioFile } from './media.js';
import { renderFrame, makeWorkCanvases } from './renderer.js';
import { TRANSITION_LIST } from './transitions.js';
import { ANIMATION_LIST } from './animations.js';
import {
  createTextOverlay, createSticker, OVERLAY_ANIMS, FONTS, STICKER_SET,
} from './overlays.js';
import { exportVideo, downloadBlob } from './export.js';
import { transitionPreview, animationPreview } from './previews.js';

const RATIOS = {
  '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080], '4:5': [1080, 1350],
};

const state = {
  project: createProject(),
  selClip: null,
  selOverlay: null,
  playing: false,
  playhead: 0,
  mediaLib: [], // clips importés non encore placés (réutilisables)
};

let canvas, ctx, offA, offB, lastTs = 0;

// ----------------------------------------------------------------------------
function $(sel) { return document.querySelector(sel); }
function fmt(t) { const m = Math.floor(t / 60); const s = Math.floor(t % 60); return `${m}:${s.toString().padStart(2, '0')}`; }
function toast(msg, ms = 3200) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg; document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function resizeCanvas() {
  const [w, h] = [state.project.width, state.project.height];
  canvas.width = w; canvas.height = h;
  [offA, offB] = makeWorkCanvases(w, h);
  // taille d'affichage : tient dans la zone d'aperçu
  const wrap = $('.preview-wrap');
  const maxW = wrap.clientWidth - 10;
  const maxH = wrap.clientHeight - 10;
  const scale = Math.min(maxW / w, maxH / h);
  canvas.style.width = Math.round(w * scale) + 'px';
  canvas.style.height = Math.round(h * scale) + 'px';
}

// ---- Boucle de rendu ----
function tick(ts) {
  const dt = lastTs ? (ts - lastTs) / 1000 : 0;
  lastTs = ts;
  const { layout, total } = computeLayout(state.project.clips);

  if (state.playing) {
    state.playhead += dt;
    if (state.playhead >= total) { state.playhead = total; pause(); }
    syncPreviewVideos(layout, state.playhead);
  }
  renderFrame(ctx, state.project, layout, Math.min(state.playhead, total), offA, offB);
  const label = `${fmt(state.playhead)} / ${fmt(total)}`;
  $('#timeLabel').textContent = label;
  $('#tlTime').textContent = label;
  $('#playhead').style.left = timeToX(Math.min(state.playhead, total)) + 'px';
  if (state.playing) autoScrollTimeline();
  requestAnimationFrame(tick);
}

function syncPreviewVideos(layout, t) {
  for (const e of layout) {
    if (e.clip.type !== 'video' || !e.clip._el) continue;
    const v = e.clip._el;
    const active = t >= e.start && t < e.end;
    if (active && state.playing) {
      const target = e.clip.trimStart + (t - e.start);
      if (v.paused) { try { v.currentTime = target; } catch (_) {} v.play().catch(() => {}); }
      else if (Math.abs(v.currentTime - target) > 0.3) { try { v.currentTime = target; } catch (_) {} }
    } else if (!v.paused) v.pause();
  }
}

function play() {
  const { total } = computeLayout(state.project.clips);
  if (total <= 0) return;
  if (state.playhead >= total) state.playhead = 0;
  state.playing = true;
  $('#playBtn').textContent = '⏸';
  if (state.project.audio && state.project.audio._el) {
    try { state.project.audio._el.currentTime = state.playhead; state.project.audio._el.play(); } catch (_) {}
  }
}
function pause() {
  state.playing = false;
  $('#playBtn').textContent = '▶';
  if (state.project.audio && state.project.audio._el) state.project.audio._el.pause();
  const { layout } = computeLayout(state.project.clips);
  for (const e of layout) if (e.clip.type === 'video' && e.clip._el && !e.clip._el.paused) e.clip._el.pause();
}

// ----------------------------------------------------------------------------
// IMPORT
async function handleFiles(fileList) {
  const clips = await importFiles(fileList);
  if (!clips.length) { toast('Aucun fichier image/vidéo valide.'); return; }
  state.mediaLib.push(...clips);
  // ajoute aussi directement à la timeline (UX rapide)
  for (const c of clips) state.project.clips.push(cloneClip(c));
  renderMediaGrid();
  renderTimeline();
  if (!state.selClip) selectClip(state.project.clips[0]?.id);
}

function cloneClip(c) {
  // copie superficielle : on réutilise l'élément média décodé (_el)
  return { ...c, id: 'clip_' + Math.random().toString(36).slice(2), transition: { ...c.transition } };
}

function renderMediaGrid() {
  const grid = $('#mediaGrid');
  grid.innerHTML = '';
  for (const c of state.mediaLib) {
    const d = document.createElement('div');
    d.className = 'media-item';
    d.innerHTML = `<img src="${c._thumb}" alt=""><span class="badge">${c.type === 'video' ? '🎬' : '🖼️'}</span>`;
    d.title = 'Cliquer pour ajouter à la timeline';
    d.onclick = () => { state.project.clips.push(cloneClip(c)); renderTimeline(); };
    grid.appendChild(d);
  }
}

// ----------------------------------------------------------------------------
// TIMELINE (échelle temporelle réelle)
const PX_PER_SEC = 60;
const TL_PAD = 12;
function timeToX(t) { return TL_PAD + t * PX_PER_SEC; }
function xToTime(x) { return Math.max(0, (x - TL_PAD) / PX_PER_SEC); }

function renderTimeline() {
  const clips = state.project.clips;
  const { layout, total } = computeLayout(clips);
  const inner = $('#tlInner');
  inner.style.width = Math.max(timeToX(total) + 40, $('#timeline').clientWidth) + 'px';

  renderRuler(total);

  const track = $('#clipTrack');
  track.innerHTML = '';
  if (!clips.length) {
    track.innerHTML = '<div class="tl-empty">Importez ou glissez des médias pour commencer…</div>';
  }
  layout.forEach((entry) => track.appendChild(clipEl(entry)));
  layout.forEach((entry, i) => { if (i > 0) track.appendChild(junctionBtn(entry)); });

  renderOverlayTrack();
  updatePlayhead();
}

function renderRuler(total) {
  const ruler = $('#tlRuler');
  ruler.innerHTML = '';
  const step = total > 30 ? 5 : 1;
  for (let s = 0; s <= Math.ceil(total) + step; s += step) {
    const tick = document.createElement('div');
    tick.className = 'tl-tick';
    tick.style.left = timeToX(s) + 'px';
    tick.innerHTML = `<span class="tl-tick-label">${s}s</span>`;
    ruler.appendChild(tick);
  }
}

function clipEl(entry) {
  const clip = entry.clip;
  const el = document.createElement('div');
  el.className = 'tl-clip' + (state.selClip === clip.id ? ' selected' : '');
  el.style.left = timeToX(entry.start) + 'px';
  el.style.width = Math.max(24, clip.duration * PX_PER_SEC) + 'px';
  el.style.backgroundImage = `url(${clip._thumb})`;
  el.draggable = true;
  el.dataset.id = clip.id;
  el.innerHTML =
    `<span class="dur">${clip.duration.toFixed(1)}s</span>` +
    (clip.animation !== 'none' ? '<span class="anim-tag">✨</span>' : '') +
    `<span class="tl-resize" title="Tirer pour régler la durée"></span>`;
  el.onclick = (e) => { e.stopPropagation(); selectClip(clip.id); };
  el.addEventListener('dragstart', (e) => { el.classList.add('dragging'); e.dataTransfer.setData('text/plain', clip.id); });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
  const handle = el.querySelector('.tl-resize');
  handle.addEventListener('pointerdown', (e) => startResize(e, clip));
  handle.addEventListener('dragstart', (e) => e.preventDefault());
  return el;
}

function junctionBtn(entry) {
  const clip = entry.clip;
  const has = clip.transition.type !== 'none';
  const cx = has ? timeToX(entry.transStart + entry.transDur / 2) : timeToX(entry.start);
  const b = document.createElement('button');
  b.className = 'trans-marker' + (has ? ' has' : '');
  b.style.left = cx + 'px';
  b.textContent = has ? '✦' : '⇄';
  b.title = has ? 'Transition active — cliquer pour modifier' : 'Ajouter une transition';
  b.onclick = (e) => { e.stopPropagation(); selectClip(clip.id, 'transition'); };
  return b;
}

function startResize(e, clip) {
  e.preventDefault(); e.stopPropagation();
  const startX = e.clientX;
  const startDur = clip.duration;
  const maxDur = clip.type === 'video' ? Math.max(0.5, clip.naturalDuration) : 30;
  const move = (ev) => {
    const dx = ev.clientX - startX;
    clip.duration = Math.max(0.3, Math.min(maxDur, startDur + dx / PX_PER_SEC));
    if (clip.transition.duration > clip.duration) clip.transition.duration = clip.duration;
    renderTimeline();
    const r = $('#durRange'); const v = $('#durVal');
    if (r && state.selClip === clip.id) { r.value = clip.duration; v.textContent = clip.duration.toFixed(1) + 's'; }
  };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}

function reorderByDrop(id, clientX) {
  const { layout } = computeLayout(state.project.clips);
  const rect = $('#tlInner').getBoundingClientRect();
  const dropT = xToTime(clientX - rect.left);
  let target = layout.length;
  for (let i = 0; i < layout.length; i++) {
    if (dropT < (layout[i].start + layout[i].end) / 2) { target = i; break; }
  }
  const arr = state.project.clips;
  const from = arr.findIndex((c) => c.id === id);
  if (from < 0) return;
  const [moved] = arr.splice(from, 1);
  if (target > from) target--;
  arr.splice(Math.max(0, Math.min(arr.length, target)), 0, moved);
  renderTimeline();
}

function renderOverlayTrack() {
  const t = $('#overlayTrack');
  t.innerHTML = '';
  for (const ov of state.project.overlays) {
    const d = document.createElement('div');
    d.className = 'tl-overlay' + (state.selOverlay === ov.id ? ' selected' : '');
    d.style.left = timeToX(ov.start) + 'px';
    d.style.width = Math.max(40, (ov.end - ov.start) * PX_PER_SEC) + 'px';
    d.textContent = (ov.kind === 'sticker' ? ov.emoji + ' ' : '🔤 ') + (ov.text || '');
    d.onclick = (e) => { e.stopPropagation(); selectOverlay(ov.id); };
    t.appendChild(d);
  }
}

function updatePlayhead() {
  const { total } = computeLayout(state.project.clips);
  $('#playhead').style.left = timeToX(Math.min(state.playhead, total)) + 'px';
}

// Scrub (déplacement de la tête de lecture)
function scrubTo(clientX) {
  const rect = $('#tlInner').getBoundingClientRect();
  const { total } = computeLayout(state.project.clips);
  state.playhead = Math.max(0, Math.min(total, xToTime(clientX - rect.left)));
  // place les vidéos sur la bonne image, même en pause
  const { layout } = computeLayout(state.project.clips);
  for (const en of layout) {
    if (en.clip.type === 'video' && en.clip._el && state.playhead >= en.start && state.playhead < en.end) {
      try { en.clip._el.currentTime = en.clip.trimStart + (state.playhead - en.start); } catch (_) {}
    }
  }
  updatePlayhead();
}
function startScrubDrag() {
  const move = (ev) => scrubTo(ev.clientX);
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
}
function autoScrollTimeline() {
  const tl = $('#timeline');
  const x = timeToX(state.playhead);
  if (x > tl.scrollLeft + tl.clientWidth - 60) tl.scrollLeft = x - tl.clientWidth + 120;
  if (x < tl.scrollLeft) tl.scrollLeft = Math.max(0, x - 40);
}

// ----------------------------------------------------------------------------
// SÉLECTION + INSPECTEUR
function selectClip(id, focus) {
  state.selClip = id; state.selOverlay = null;
  renderTimeline();
  renderInspectorClip(focus);
}
function selectOverlay(id) {
  state.selOverlay = id; state.selClip = null;
  renderTimeline();
  renderInspectorOverlay();
}

function getClip() { return state.project.clips.find((c) => c.id === state.selClip); }
function getOverlay() { return state.project.overlays.find((o) => o.id === state.selOverlay); }

// Grille de cartes avec aperçu visuel (transitions / animations)
function buildPickerGrid(container, list, currentId, previewFn, onPick) {
  container.innerHTML = '';
  for (const it of list) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'prev-card' + (it.id === currentId ? ' selected' : '');
    card.dataset.id = it.id;
    card.appendChild(previewFn(it.id));
    const label = document.createElement('span');
    label.className = 'prev-label';
    label.textContent = it.name;
    card.appendChild(label);
    card.onclick = (e) => { e.preventDefault(); onPick(it.id); };
    container.appendChild(card);
  }
}
function markSelected(container, id) {
  container.querySelectorAll('.prev-card').forEach((c) => c.classList.toggle('selected', c.dataset.id === id));
}

function renderInspectorClip(focus) {
  const clip = getClip();
  const insp = $('#inspector');
  if (!clip) { insp.innerHTML = '<div class="inspector-empty">Sélectionnez un clip ou un texte.</div>'; return; }
  const idx = state.project.clips.indexOf(clip);
  insp.innerHTML = `
    <div class="insp-group">
      <h4>Clip ${idx + 1} · ${clip.type === 'video' ? 'Vidéo' : 'Image'}</h4>
      <div class="field">
        <label>Durée : <span id="durVal">${clip.duration.toFixed(1)}s</span></label>
        <input id="durRange" type="range" min="0.3" max="${clip.type === 'video' ? Math.max(1, clip.naturalDuration).toFixed(1) : 30}" step="0.1" value="${clip.duration}">
      </div>
      <div class="field">
        <label>Animation (mouvement)</label>
        <div id="animGrid" class="preview-grid"></div>
      </div>
    </div>
    ${idx > 0 ? `
    <div class="insp-group" id="transGroup">
      <h4>↔ Transition (avec le clip précédent)</h4>
      <div class="field"><div id="transGrid" class="preview-grid"></div></div>
      <div class="field">
        <label>Durée transition : <span id="tdVal">${clip.transition.duration.toFixed(1)}s</span></label>
        <input id="transDur" type="range" min="0.2" max="2" step="0.1" value="${clip.transition.duration}">
      </div>
    </div>` : ''}
    <button class="btn-del" id="delClip">🗑 Supprimer ce clip</button>
  `;
  $('#durRange').oninput = (e) => { clip.duration = parseFloat(e.target.value); $('#durVal').textContent = clip.duration.toFixed(1) + 's'; renderTimeline(); };

  const animGrid = $('#animGrid');
  buildPickerGrid(animGrid, ANIMATION_LIST, clip.animation, animationPreview, (id) => {
    clip.animation = id; markSelected(animGrid, id); renderTimeline();
  });

  if (idx > 0) {
    const transGrid = $('#transGrid');
    buildPickerGrid(transGrid, TRANSITION_LIST, clip.transition.type, transitionPreview, (id) => {
      clip.transition.type = id; markSelected(transGrid, id); renderTimeline();
    });
    $('#transDur').oninput = (e) => { clip.transition.duration = parseFloat(e.target.value); $('#tdVal').textContent = clip.transition.duration.toFixed(1) + 's'; renderTimeline(); };
  }
  $('#delClip').onclick = () => {
    state.project.clips = state.project.clips.filter((c) => c.id !== clip.id);
    state.selClip = null; renderTimeline(); renderInspectorClip();
  };
  if (focus === 'transition') $('#transGroup')?.scrollIntoView({ block: 'nearest' });
}

function renderInspectorOverlay() {
  const ov = getOverlay();
  const insp = $('#inspector');
  if (!ov) { insp.innerHTML = '<div class="inspector-empty">Sélectionnez un clip ou un texte.</div>'; return; }
  const { total } = computeLayout(state.project.clips);
  const animOpts = Object.entries(OVERLAY_ANIMS).map(([k, v]) => `<option value="${k}" ${ov.anim === k ? 'selected' : ''}>${v}</option>`).join('');
  const fontOpts = FONTS.map((f) => `<option value="${f}" ${ov.font === f ? 'selected' : ''}>${f}</option>`).join('');
  const isText = ov.kind === 'text';
  insp.innerHTML = `
    <div class="insp-group">
      <h4>${isText ? '🔤 Texte' : '⭐ Sticker'}</h4>
      ${isText ? `
      <div class="field"><label>Contenu</label><textarea id="ovText" rows="2">${ov.text}</textarea></div>
      <div class="field"><label>Police</label><select id="ovFont">${fontOpts}</select></div>
      <div class="row">
        <div class="field"><label>Couleur</label><input id="ovColor" type="color" value="${ov.color}"></div>
        <div class="field"><label>Contour</label><input id="ovStroke" type="color" value="${ov.stroke}"></div>
      </div>` : ''}
      <div class="field">
        <label>Taille : <span id="szVal">${Math.round(ov.size * 100)}</span></label>
        <input id="ovSize" type="range" min="0.03" max="0.4" step="0.005" value="${ov.size}">
      </div>
      <div class="field"><label>Animation</label><select id="ovAnim">${animOpts}</select></div>
    </div>
    <div class="insp-group">
      <h4>Position</h4>
      <div class="field"><label>Horizontale</label><input id="ovX" type="range" min="0" max="1" step="0.01" value="${ov.x}"></div>
      <div class="field"><label>Verticale</label><input id="ovY" type="range" min="0" max="1" step="0.01" value="${ov.y}"></div>
    </div>
    <div class="insp-group">
      <h4>Apparition</h4>
      <div class="field"><label>Début : <span id="stVal">${ov.start.toFixed(1)}s</span></label><input id="ovStart" type="range" min="0" max="${total.toFixed(1)}" step="0.1" value="${ov.start}"></div>
      <div class="field"><label>Fin : <span id="enVal">${ov.end.toFixed(1)}s</span></label><input id="ovEnd" type="range" min="0" max="${(total + 1).toFixed(1)}" step="0.1" value="${ov.end}"></div>
    </div>
    <button class="btn-del" id="delOv">🗑 Supprimer</button>
  `;
  const bind = (id, fn, ev = 'input') => { const el = $('#' + id); if (el) el[ev === 'input' ? 'oninput' : 'onchange'] = fn; };
  if (isText) {
    bind('ovText', (e) => { ov.text = e.target.value; renderOverlayTrack(); }, 'input');
    bind('ovFont', (e) => { ov.font = e.target.value; }, 'change');
    bind('ovColor', (e) => { ov.color = e.target.value; }, 'input');
    bind('ovStroke', (e) => { ov.stroke = e.target.value; }, 'input');
  }
  bind('ovSize', (e) => { ov.size = parseFloat(e.target.value); $('#szVal').textContent = Math.round(ov.size * 100); });
  bind('ovAnim', (e) => { ov.anim = e.target.value; }, 'change');
  bind('ovX', (e) => { ov.x = parseFloat(e.target.value); });
  bind('ovY', (e) => { ov.y = parseFloat(e.target.value); });
  bind('ovStart', (e) => { ov.start = parseFloat(e.target.value); $('#stVal').textContent = ov.start.toFixed(1) + 's'; });
  bind('ovEnd', (e) => { ov.end = parseFloat(e.target.value); $('#enVal').textContent = ov.end.toFixed(1) + 's'; });
  $('#delOv').onclick = () => { state.project.overlays = state.project.overlays.filter((o) => o.id !== ov.id); state.selOverlay = null; renderTimeline(); renderInspectorOverlay(); };
}

// ----------------------------------------------------------------------------
// TEXTE & STICKERS
function addText(preset) {
  const { total } = computeLayout(state.project.clips);
  const start = Math.min(state.playhead, Math.max(0, total - 1));
  const presets = {
    title: { text: 'Titre', size: 0.09, y: 0.2, weight: 900, anim: 'slideUp' },
    subtitle: { text: 'Sous-titre', size: 0.05, y: 0.82, weight: 600, anim: 'fadeIn' },
    caption: { text: 'Légende', size: 0.045, y: 0.9, bg: '#6c5ce7', strokeWidth: 0, anim: 'popIn' },
  };
  const ov = createTextOverlay({ ...presets[preset], start, end: Math.min(total || start + 3, start + 3) });
  state.project.overlays.push(ov);
  renderTimeline(); selectOverlay(ov.id);
  switchTab('media'); // referme; l'inspecteur prend le relais
}

function addSticker(emoji) {
  const { total } = computeLayout(state.project.clips);
  const start = Math.min(state.playhead, Math.max(0, total - 1));
  const ov = createSticker({ emoji, start, end: Math.min(total || start + 3, start + 3) });
  state.project.overlays.push(ov);
  renderTimeline(); selectOverlay(ov.id);
}

function renderStickerGrid() {
  const g = $('#stickerGrid');
  g.innerHTML = '';
  for (const e of STICKER_SET) {
    const b = document.createElement('button');
    b.textContent = e; b.onclick = () => addSticker(e); g.appendChild(b);
  }
}

// ----------------------------------------------------------------------------
// EXPORT
async function doExport() {
  if (!state.project.clips.length) { toast('Ajoutez au moins un clip.'); return; }
  pause();
  const overlay = $('#exportOverlay');
  const bar = $('#expBar'); const msg = $('#expMsg'); const title = $('#expTitle');
  overlay.classList.remove('hidden');
  bar.style.width = '0%'; title.textContent = 'Export en cours…';
  try {
    const { blob, ext, warning } = await exportVideo(state.project, {
      onProgress: ({ phase, ratio }) => {
        if (phase === 'render') { msg.textContent = `Rendu de la vidéo… ${Math.round(ratio * 100)}%`; bar.style.width = (ratio * 70) + '%'; }
        else if (phase === 'transcode') { msg.textContent = `Conversion en MP4… ${Math.round(ratio * 100)}%`; bar.style.width = (70 + ratio * 30) + '%'; }
        else if (phase === 'done') { bar.style.width = '100%'; msg.textContent = 'Terminé !'; }
      },
    });
    const name = ($('#projectName').value || 'montage').replace(/[^\w\-]+/g, '_');
    downloadBlob(blob, `${name}.${ext}`);
    if (warning) toast(warning, 6000);
  } catch (e) {
    toast('Erreur export : ' + e.message, 5000);
  } finally {
    setTimeout(() => overlay.classList.add('hidden'), 700);
  }
}

// ----------------------------------------------------------------------------
// UI WIRING
function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === name));
}

function initUI() {
  canvas = $('#preview'); ctx = canvas.getContext('2d', { alpha: false });
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  document.querySelectorAll('.tab').forEach((t) => t.onclick = () => switchTab(t.dataset.tab));

  $('#importBtn').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = (e) => { handleFiles(e.target.files); e.target.value = ''; };

  $('#audioBtn').onclick = () => $('#audioInput').click();
  $('#audioInput').onchange = async (e) => {
    if (!e.target.files[0]) return;
    const audio = await loadAudioFile(e.target.files[0]);
    audio._el = new Audio(audio.src); audio._el.loop = false;
    state.project.audio = audio;
    $('#audioInfo').innerHTML = `<div class="track">🎵 ${audio.name} <button class="chip" id="rmAudio">retirer</button></div>`;
    $('#rmAudio').onclick = () => { state.project.audio = null; $('#audioInfo').innerHTML = ''; };
    e.target.value = '';
  };

  document.querySelectorAll('.add-text').forEach((b) => b.onclick = () => addText(b.dataset.preset));

  $('#playBtn').onclick = () => (state.playing ? pause() : play());
  $('#ratioSelect').onchange = (e) => {
    const [w, h] = RATIOS[e.target.value];
    state.project.width = w; state.project.height = h;
    resizeCanvas();
  };
  $('#exportBtn').onclick = doExport;

  // Glisser-déposer global
  const dz = $('#dropZone');
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; dz.classList.remove('hidden'); } });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dz.classList.add('hidden'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault(); dragDepth = 0; dz.classList.add('hidden');
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // Scrub : règle + tête de lecture
  $('#tlRuler').addEventListener('pointerdown', (e) => { pause(); scrubTo(e.clientX); startScrubDrag(); });
  $('#playhead').addEventListener('pointerdown', (e) => { e.stopPropagation(); pause(); startScrubDrag(); });

  // Réordonner les clips par glisser-déposer
  const track = $('#clipTrack');
  track.addEventListener('dragover', (e) => e.preventDefault());
  track.addEventListener('drop', (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) reorderByDrop(id, e.clientX);
  });

  // clic sur l'aperçu = play/pause
  canvas.onclick = () => (state.playing ? pause() : play());
  // barre d'espace
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault(); state.playing ? pause() : play();
    }
  });

  renderStickerGrid();
  renderMediaGrid();
  renderTimeline();
  requestAnimationFrame(tick);
}

initUI();
