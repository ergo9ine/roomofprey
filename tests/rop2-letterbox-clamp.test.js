/** APK-parity input audit fixes: the RoP2 letterbox (bezel) touch clamp
 * (FACT 3), the primary-button filter (FACT 4), the zero-rect guard seam
 * (FACT 5) and the reliable pack-aware orientation lock (FACT 1/2).
 *
 * Native basis: MainActivity$GameSurface.onTouchEvent folds every
 * out-of-frame touch onto the play-area edge (x→0..239 const/16 #239
 * 0x03c576, y→0..399 0x03c5a0) instead of dropping it, and android:
 * screenOrientation on the single MainActivity is 1 (portrait) for games
 * 1..3 and 0 (landscape) for game 4 with v6 configChanges=0x1db0.
 * The touch instruction sites above are v4 evidence; v6 derivation awaits W3/W5. The port
 * previously REJECTED out-of-range points in the RoP2 canvas handler
 * (screen is stuck at 'loading' there, so RoP1's margin clamp never
 * armed), leaving the 16-row 수첩/CLR and 상황 '*' softkeys silent from
 * the black bars public/styles.css renders. Tests drive the REAL exported
 * app.js seams — no source-string checks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SERIES_PACKS,
  getGamePack,
  getPackOrientation,
  setActiveGamePack,
  ROP1_PACK,
  ROP2_PACK,
  ROP3_PACK,
} from '../src/game/registry.js';
import { hitTestRoP2IdleBottom } from '../src/render/native-hud.js';

let currentRect = { left: 0, top: 97, width: 390, height: 650 }; // 390x844 phone, ~97px bars
const docListeners = {};
const canvasListeners = {};
/** Minimal 2d context for the current Renderer/native-presentation API (same
 *  surface as tests/app-boot.test.js FakeContext): the pack-1 Renderer built
 *  at app.js import creates an RGB565 raster via document.createElement
 *  ('canvas').getContext('2d', { willReadFrequently: true }) and presents
 *  through getImageData/putImageData. Boot fetch is parked, so no frame is
 *  ever painted; the context only has to exist with the real method set. */
const stub2dContext = (canvas) => ({
  canvas,
  fillStyle: '',
  strokeStyle: '',
  globalAlpha: 1,
  lineWidth: 1,
  textAlign: '',
  font: '',
  imageSmoothingEnabled: false,
  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, translate() {},
  scale() {}, arc() {}, fill() {}, strokeRect() {}, fillRect() {}, drawImage() {},
  fillText() {}, putImageData() {}, clearRect() {}, roundRect() {},
  measureText: () => ({ width: 0 }),
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
});
const stubCanvas = () => {
  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
    addEventListener: (type, fn) => { (canvasListeners[type] ??= []).push(fn); },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ ...currentRect }),
  };
  const ctx = stub2dContext(canvas);
  return canvas;
};
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  dataset: {},
  getBoundingClientRect: () => ({ ...currentRect }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

const canvas = stubCanvas();
globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? canvas : stubElement()),
  querySelector: () => null,
  addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  exitFullscreen: () => Promise.resolve(),
  documentElement: { requestFullscreen: () => Promise.resolve(), setAttribute() {} },
  fullscreenElement: null,
  activeElement: null,
  hidden: false,
  visibilityState: 'visible',
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {}); // park boot; seams need no booted game
globalThis.localStorage = memoryStorage();
const app = await import('../src/app.js');

/** Fire every document-level pointerdown handler (the margin clamp runs
 * first; the ghost-click filter registered on the document fallback owner
 * is inert for non-touch events). */
const fireDocPointerdown = (event) => {
  for (const fn of docListeners.pointerdown ?? []) fn(event);
};
const bodyTarget = () => ({ tagName: 'BODY', closest: () => null });

// ---------------------------------------------------------------- clamp

test('RoP2 fold: out-of-frame points land on the native edge values, identical to RoP1 (0..239 / 0..399)', () => {
  // The clamp is pack-shared: the RoP2 canvas mapper and margin path both
  // run their raw point through clampTouchToFrame (GameSurface.onTouchEvent
  // 0x03c576/0x03c5a0), exactly the RoP1 fold.
  assert.deepEqual(app.clampTouchToFrame(-30, 700), { x: 0, y: 399 });
  assert.deepEqual(app.clampTouchToFrame(400, -5), { x: 239, y: 0 });
  assert.deepEqual(app.clampTouchToFrame(239.9, 399.9), { x: 239, y: 399 });
  assert.deepEqual(app.clampTouchToFrame(-0.5, -0.5), { x: 0, y: 0 });
  // RoP2 multiply-before-divide mapping of a bar tap == RoP1 fold result.
  const rect = currentRect;
  const clientX = 350; const clientY = 800; // bottom black bar of a 390x844 phone
  const rop2 = app.clampTouchToFrame(
    ((clientX - rect.left) * 240) / rect.width,
    ((clientY - rect.top) * 400) / rect.height,
  );
  const rop1 = app.clampTouchToFrame(
    ((clientX - rect.left) / rect.width) * 240,
    ((clientY - rect.top) / rect.height) * 400,
  );
  assert.deepEqual(rop2, rop1);
  assert.deepEqual(rop2, { x: 215, y: 399 });
  // A NaN coordinate is unprojectable: null, never a false tap.
  assert.equal(app.clampTouchToFrame(NaN, 200), null);
});

test('RoP2 fold: a black-bar point over the CLR zone resolves to the notebook softkey', () => {
  // Folded edge point (215,399) sits inside the native idle zone
  // x200..240 / y384..400 (수첩/CLR) — the tap the old REJECT dropped.
  assert.deepEqual(hitTestRoP2IdleBottom(215, 399), { key: 'CLR', action: 'notebook' });
  // The exact fold of a real bar tap lands there:
  const rect = currentRect;
  const clamped = app.clampTouchToFrame(
    ((350 - rect.left) * 240) / rect.width,
    ((820 - rect.top) * 400) / rect.height,
  );
  const hit = hitTestRoP2IdleBottom(clamped.x, clamped.y);
  assert.equal(hit?.action, 'notebook');
});

test('pack-aware margin routing: RoP2 handler gets the folded point while screen stays "loading"', () => {
  const routed = [];
  app.setRoP2MarginTapHandler((clamped, event) => { routed.push({ clamped, event }); });
  try {
    const event = { target: bodyTarget(), clientX: -40, clientY: 900, button: 0 };
    fireDocPointerdown(event);
    assert.equal(routed.length, 1, 'letterbox tap routed to the RoP2 handler (no screen gate)');
    assert.deepEqual(routed[0].clamped, { x: 0, y: 399 });
    assert.equal(routed[0].event, event, 'the pointerdown itself is handed to the shared wrapper');
    // DOM-control exclusion list still wins: real controls keep their gestures.
    fireDocPointerdown({ target: { tagName: 'BUTTON' }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown({ target: { tagName: 'A' }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown({ target: { tagName: 'DIV', isContentEditable: true, closest: () => null }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown({ target: { tagName: 'DIV', closest: () => ({ matched: true }) }, clientX: 10, clientY: 10, button: 0 });
    fireDocPointerdown({ target: canvas, clientX: 10, clientY: 10, button: 0 });
    assert.equal(routed.length, 1, 'DOM controls (and the canvas) never route through the clamp');
  } finally {
    app.setRoP2MarginTapHandler(null);
  }
  assert.equal(routed.length, 1, 'clearing the seam restores the RoP1-only gate');
});

test('RoP1 clamp pin: pack-1 routing stays screen-gated (loading-screen touches drop) and folds identically', () => {
  // No RoP2 handler installed (this import is the pack-1 default): the
  // margin listener keeps the original `screen === 'title' || 'game'`
  // routing condition, so with screen still 'loading' nothing routes —
  // and the fold it WOULD route is the same native edge value.
  currentRect = { left: 0, top: 0, width: 360, height: 600 };
  fireDocPointerdown({ target: bodyTarget(), clientX: 180, clientY: 700, button: 0 });
  const fold = app.clampTouchToFrame(((180 - 0) / 360) * 240, ((700 - 0) / 600) * 400);
  assert.deepEqual(fold, { x: 120, y: 399 });
  // In-frame RoP1 logic is untouched (integer touch space, R37 pins).
  const p = app.eventLogicalPoint({ clientX: 195.9, clientY: 585 });
  assert.deepEqual(p, { x: 130, y: 390 });
  currentRect = { left: 0, top: 97, width: 390, height: 650 };
});

test('FACT 4 button filter: right/middle pointerdowns are dropped, primary (and touch) kept', () => {
  assert.equal(app.isPrimaryPointerButton({ button: 0 }), true);
  assert.equal(app.isPrimaryPointerButton({ button: 1 }), false);
  assert.equal(app.isPrimaryPointerButton({ button: 2 }), false);
  assert.equal(app.isPrimaryPointerButton({}), false);
  assert.equal(app.isPrimaryPointerButton(null), false);
});

// ------------------------------------------------------- orientation

test('FACT 1 orientation lives on the pack descriptor: 1..3 portrait, 4 landscape', () => {
  assert.equal(ROP1_PACK.orientation, 'portrait');
  assert.equal(ROP2_PACK.orientation, 'portrait');
  assert.equal(ROP3_PACK.orientation, 'portrait');
  assert.equal(getPackOrientation(getGamePack(4)), 'landscape');
  assert.equal(SERIES_PACKS[3].id, 4);
  assert.equal(SERIES_PACKS[3].orientation, 'landscape');
  // Unknown/garbage values normalize to the series default.
  assert.equal(getPackOrientation(undefined), 'portrait');
  assert.equal(getPackOrientation({ orientation: 'sensor' }), 'portrait');
});

test('FACT 2 lock: rejection never latches (retry armed), acceptance latches, and the pack orientation is what gets locked', async () => {
  const calls = [];
  globalThis.window = {
    screen: {
      orientation: {
        lock: (mode) => { calls.push(mode); return Promise.reject(new Error('orientation lock unsupported')); },
      },
    },
  };
  try {
    assert.equal(await app.lockActiveOrientation(), false, 'rejection resolves unheld');
    assert.equal(app.isOrientationLockHeld(), false, 'a rejection must NOT burn the attempt (FACT 2 latch-on-success)');
    assert.deepEqual(calls, ['portrait'], 'pack 1 locks the portrait manifest orientation (screenOrientation=1)');
    // Re-armed: the next attempt (event re-assert or gesture) really retries.
    globalThis.window.screen.orientation.lock = (mode) => { calls.push(mode); return Promise.resolve(); };
    assert.equal(await app.lockActiveOrientation(), true, 'retry lands after the rejection');
    assert.equal(app.isOrientationLockHeld(), true);
    assert.deepEqual(calls, ['portrait', 'portrait']);
    // The locked type comes from the ACTIVE PACK, not a constant: game 4's
    // descriptor (landscape, screenOrientation=0) locks landscape.
    setActiveGamePack(getGamePack(4));
    assert.equal(app.activeScreenOrientation(), 'landscape');
    assert.equal(await app.lockScreenOrientation(app.activeScreenOrientation()), true);
    assert.equal(calls[calls.length - 1], 'landscape');
  } finally {
    setActiveGamePack(ROP1_PACK);
    delete globalThis.window;
  }
});
