// Focus-modality regression: the browser ring on the transparent native
// layers shows only after genuine Tab/Shift+Tab navigation and is
// suppressed after native game-key/pointer navigation (the canvas
// selection/cursor already indicates focus there). Drives the real
// src/app.js modality helpers plus the installed document listener —
// behavior (flag transitions + ring visibility), not CSS string mirrors
// (one supporting scope check keeps the gate off host controls).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// ---- Minimal DOM stub (same shape as tests/app-host.test.js, extended to
// capture the modality listener registrations and expose the root flag). ----
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const addedListeners = [];
const removedListeners = [];
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? stubCanvas() : stubElement()),
  querySelector: () => null,
  activeElement: null,
  hidden: false,
  fullscreenElement: null,
  exitFullscreen: () => Promise.resolve(),
  documentElement: { dataset: {}, requestFullscreen: () => Promise.resolve() },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  addEventListener: (type, fn, options) => { addedListeners.push({ type, fn, options }); },
  removeEventListener: (type, fn, options) => { removedListeners.push({ type, fn, options }); },
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot silently

const app = await import('../src/app.js');
const root = globalThis.document.documentElement;
const keyDownListeners = () => addedListeners.filter((l) => l.type === 'keydown').map((l) => l.fn);
const pointerDownListeners = () => addedListeners.filter((l) => l.type === 'pointerdown').map((l) => l.fn);
const fireKey = (event) => {
  const full = { preventDefault() {}, stopPropagation() {}, ...event };
  for (const fn of keyDownListeners()) fn(full);
};
const firePointer = () => { for (const fn of pointerDownListeners()) fn({}); };
const ringShown = () => app.shouldShowNativeFocusRing(root.dataset.focusModality);

test('modality listener installs on keydown + pointerdown and starts suppressed', () => {
  assert.ok(keyDownListeners().length >= 1); // Tab vs game-key transitions observed
  assert.ok(pointerDownListeners().length >= 1); // pointer navigation suppresses
  assert.equal(root.dataset.focusModality, 'pointer'); // no Tab yet: no browser ring on art
  assert.equal(ringShown(), false);
});

test('Tab / Shift+Tab arm the visible ring', () => {
  fireKey({ key: 'Tab', code: 'Tab', shiftKey: false });
  assert.equal(root.dataset.focusModality, 'tab');
  assert.equal(ringShown(), true);
  fireKey({ key: 'Tab', code: 'Tab', shiftKey: true });
  assert.equal(root.dataset.focusModality, 'tab');
  assert.equal(ringShown(), true);
});

test('native game keys suppress the ring (arrows/digits/confirm/cancel)', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true);
  fireKey({ key: 'ArrowLeft', code: 'ArrowLeft' }); // native cursor move
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  fireKey({ key: '5', code: 'Digit5' }); // native confirm
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  fireKey({ key: 'Escape', code: 'Escape' }); // native cancel
  assert.equal(root.dataset.focusModality, 'game');
  assert.equal(ringShown(), false);
});

test('pointer navigation suppresses the ring again', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true);
  firePointer(); // canvas tap: canvas art owns the indicator
  assert.equal(root.dataset.focusModality, 'pointer');
  assert.equal(ringShown(), false);
});

test('full cycle: Tab shows, game-key hides, pointer hides, Tab restores', () => {
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true); // genuine keyboard navigation: ring visible
  fireKey({ key: 'ArrowDown', code: 'ArrowDown' }); // native arrows + programmatic focus
  assert.equal(ringShown(), false); // bug shape: no blue outline around art
  firePointer();
  assert.equal(ringShown(), false);
  fireKey({ key: 'Tab', code: 'Tab' });
  assert.equal(ringShown(), true); // keyboard users keep their indicator
});

test('resolveKeyFocusModality: pure transitions, unmapped/chrome-neutral keys unchanged', () => {
  assert.equal(app.resolveKeyFocusModality({ key: 'Tab', code: 'Tab' }), 'tab');
  assert.equal(app.resolveKeyFocusModality({ key: 'ArrowUp', code: 'ArrowUp' }), 'game');
  assert.equal(app.resolveKeyFocusModality({ key: '2', code: 'Digit2' }), 'game');
  assert.equal(app.resolveKeyFocusModality({ key: 'Enter', code: 'Enter' }), 'game'); // body confirm
  assert.equal(app.resolveKeyFocusModality({ key: '*', code: 'Digit8' }), 'game'); // minimap toggle
  assert.equal(app.resolveKeyFocusModality({ key: 'q', code: 'KeyQ' }), null); // unmapped: flag stays
  assert.equal(app.resolveKeyFocusModality(null), null);
  // Enter/Space on a focused button keeps native activation: modality untouched.
  assert.equal(
    app.resolveKeyFocusModality({ key: 'Enter', code: 'Enter', activeElement: { tagName: 'BUTTON' } }),
    null,
  );
});

test('shouldShowNativeFocusRing: Tab only', () => {
  assert.equal(app.shouldShowNativeFocusRing('tab'), true);
  assert.equal(app.shouldShowNativeFocusRing('game'), false);
  assert.equal(app.shouldShowNativeFocusRing('pointer'), false);
  assert.equal(app.shouldShowNativeFocusRing(undefined), false);
  assert.equal(app.shouldShowNativeFocusRing('keyboard'), false);
});

test('applyFocusModality: applies valid values, rejects the rest', () => {
  const el = { dataset: {} };
  assert.equal(app.applyFocusModality(el, 'tab'), 'tab');
  assert.equal(el.dataset.focusModality, 'tab');
  assert.equal(app.applyFocusModality(el, 'game'), 'game');
  assert.equal(app.applyFocusModality(el, 'bogus'), null);
  assert.equal(el.dataset.focusModality, 'game'); // invalid never clobbers
  assert.equal(app.applyFocusModality(null, 'tab'), null);
});

test('CSS gate stays scoped: native layers gated, host controls untouched', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const css = readFileSync(join(here, '..', 'public', 'styles.css'), 'utf8');
  // Gate exists for both suppressing modalities on all native layers,
  // including the ranking/exit overlays whose mounts set inline
  // outline:none (beaten only by the !important Tab rules below).
  for (const layer of ['#native-menu-layer', '#secondary-menu-layer', '#title-layer', '#acquire-layer', '#native-choice-layer', '#native-ranking-layer', '#native-exit-layer']) {
    assert.ok(css.includes(`html[data-focus-modality="game"] ${layer} button:focus-visible`));
    assert.ok(css.includes(`html[data-focus-modality="pointer"] ${layer} button:focus-visible`));
  }
  // Base visible ring survives for packs 2-6 (Tab path + no-JS fallback).
  assert.ok(css.includes('#native-menu-layer button:focus-visible'));
  assert.ok(css.includes('#native-ranking-layer button:focus-visible'));
  assert.ok(css.includes('#native-exit-layer button:focus-visible'));
  // Ranking/exit Tab rules must beat the mount's inline outline:none, so
  // they carry cascade priority; the pointer/game suppressions match.
  assert.ok(css.includes('#native-ranking-layer button:focus-visible {') || css.includes('#native-exit-layer button:focus-visible'));
  assert.ok(css.includes('outline: 2px solid var(--accent) !important'));
  // Pack-1 transparent native layers suppress focus outline in all modalities (S06-V02).
  for (const layer of ['#secondary-menu-layer', '#title-layer', '#acquire-layer', '#native-menu-layer', '#native-choice-layer']) {
    assert.ok(css.includes(`html[data-pack="1"] ${layer} button:focus-visible`));
  }
  assert.ok(css.includes('html[data-pack="1"] #native-ranking-layer button:focus-visible'));
  assert.ok(css.includes('html[data-pack="1"] #native-exit-layer button:focus-visible'));
  // Host controls keep their own focus treatment: no outline:none outside
  // the modality gate or pack-1 gate, and host rules still declare the accent ring.
  const suppressions = [...css.matchAll(/outline:\s*none\s*;/g)];
  assert.ok(suppressions.length > 0);
  for (const m of suppressions) {
    const context = css.slice(Math.max(0, m.index - 1200), m.index);
    assert.ok(
      context.includes('data-focus-modality') || context.includes('data-pack="1"'),
      'outline:none must only appear inside the modality gate or pack-1 gate',
    );
  }
  assert.ok(css.includes('.controls button:focus-visible'));
  assert.ok(css.includes('.panel button:focus-visible'));
});
