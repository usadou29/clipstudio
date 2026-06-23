// Tests de la logique pure (pas de DOM requis).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, totalDuration, stateAtTime, createClip } from '../public/js/project.js';
import { TRANSITIONS, easings, clamp01 } from '../public/js/transitions.js';
import { ANIMATIONS } from '../public/js/animations.js';

function mkClip(duration, transType = 'none', transDur = 0.6) {
  const c = createClip({ type: 'image', src: 'x', duration });
  c.transition = { type: transType, duration: transDur };
  return c;
}

test('clamp01 borne correctement', () => {
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
  assert.equal(clamp01(0.3), 0.3);
});

test('easings: bornes 0 et 1', () => {
  for (const k of Object.keys(easings)) {
    assert.ok(Math.abs(easings[k](0)) < 1e-9, `${k}(0)=0`);
    assert.ok(Math.abs(easings[k](1) - 1) < 1e-9, `${k}(1)=1`);
  }
});

test('layout sans transition : durées additionnées', () => {
  const clips = [mkClip(3), mkClip(2), mkClip(4)];
  const { total, layout } = computeLayout(clips);
  assert.equal(total, 9);
  assert.equal(layout[0].start, 0);
  assert.equal(layout[1].start, 3);
  assert.equal(layout[2].start, 5);
});

test('layout avec transition : chevauchement soustrait', () => {
  const clips = [mkClip(3), mkClip(3, 'fade', 1)];
  const { total, layout } = computeLayout(clips);
  // 3 + 3 - 1 = 5
  assert.equal(total, 5);
  assert.equal(layout[1].start, 2);
  assert.equal(layout[1].transDur, 1);
});

test('durée de transition plafonnée par la durée des clips', () => {
  const clips = [mkClip(1), mkClip(1, 'fade', 5)];
  const { layout } = computeLayout(clips);
  assert.equal(layout[1].transDur, 1); // min(5,1,1)
});

test('totalDuration vide = 0', () => {
  assert.equal(totalDuration([]), 0);
});

test('stateAtTime : clip simple puis transition', () => {
  const clips = [mkClip(3), mkClip(3, 'fade', 1)];
  const { layout } = computeLayout(clips);
  // t=1 → clip 0 seul
  let st = stateAtTime(layout, 1);
  assert.equal(st.mode, 'single');
  assert.equal(st.a.index, 0);
  // t=2.5 → en pleine transition (fenêtre [2,3])
  st = stateAtTime(layout, 2.5);
  assert.equal(st.mode, 'transition');
  assert.equal(st.a.index, 0);
  assert.equal(st.b.index, 1);
  assert.ok(st.p > 0.4 && st.p < 0.6);
  // t=4 → clip 1 seul
  st = stateAtTime(layout, 4);
  assert.equal(st.mode, 'single');
  assert.equal(st.a.index, 1);
});

test('nouvelles transitions TikTok présentes', () => {
  for (const id of ['mosaic', 'pixelize', 'glitch', 'zoomWhip', 'spin', 'checkerboard', 'flash', 'clock', 'blindsV', 'blindsH', 'split']) {
    assert.ok(TRANSITIONS[id], 'transition manquante : ' + id);
    assert.equal(typeof TRANSITIONS[id].apply, 'function');
  }
  assert.ok(Object.keys(TRANSITIONS).length >= 20, 'au moins 20 transitions');
});

test('toutes les transitions ont un nom et une fonction apply', () => {
  for (const [id, t] of Object.entries(TRANSITIONS)) {
    assert.equal(typeof t.name, 'string', id);
    assert.equal(typeof t.apply, 'function', id);
  }
});

test('transitions: apply ne plante pas avec un faux contexte', () => {
  // faux ctx 2D : enregistre les appels sans rien dessiner
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'globalAlpha' || prop === 'fillStyle' || prop === 'lineWidth' || prop === 'strokeStyle' || prop === 'lineJoin') return 0;
      return (...args) => { calls.push([prop, ...args]); };
    },
    set: () => true,
  });
  const fakeCanvas = { width: 100, height: 100 };
  for (const [id, t] of Object.entries(TRANSITIONS)) {
    for (const p of [0, 0.5, 1]) {
      assert.doesNotThrow(() => t.apply(ctx, fakeCanvas, fakeCanvas, p, 100, 100), `${id} @ p=${p}`);
    }
  }
  assert.ok(calls.length > 0);
});

test('animations: scale toujours > 0 et défini sur [0,1]', () => {
  for (const [id, a] of Object.entries(ANIMATIONS)) {
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const r = a.transform(p);
      assert.ok(r.scale > 0, `${id} scale>0`);
      assert.ok(Number.isFinite(r.ox) && Number.isFinite(r.oy), `${id} offsets finis`);
    }
  }
});
