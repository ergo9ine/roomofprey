/** S05-01 (round 26): a non-primary mouse-button press in the letterbox
 * margin is dropped exactly like on the picture, instead of becoming a
 * clamped edge tap.
 *
 * Native rule: MainActivity$GameSurface.onTouchEvent (classes.dex code
 * 0x3c878) maps DOWN/POINTER_DOWN to event 19 via getActionMasked and
 * projects every admitted pointer through FixedRenderGeometry.touchX /
 * touchY (0x3c4f8 / 0x3c548, min/max clamps into 0..239 x 0..399); no
 * MotionEvent button state is ever read, so the picture and the margin
 * share ONE rule: one press = one touch press clamped into the frame.
 * The port's FACT-4 rule (isPrimaryPointerButton) drops button 1/2 on the
 * picture; installMarginTouchClamp must apply the same rule in the
 * margin. Pack 1 only; packs 2-6 keep their margin routing.
 *
 * Drives the REAL document-level pointerdown handler installed by the
 * shipped src/app.js (stub-imported like tests/rop2-letterbox-clamp)
 * through the exported setRoP2MarginTapHandler seam, which intercepts
 * the margin routing before routeCanvasPointer. Fails at the base
 * (margin button 2/1 reaches the seam); passes with the fix.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const docListeners = {};
const canvasListeners = {};
const currentRect = { left: 290, top: 150, width: 420, height: 700 };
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

const fireDocPointerdown = (event) => {
  for (const fn of docListeners.pointerdown ?? []) fn(event);
};
const bodyTarget = () => ({ tagName: 'BODY', closest: () => null });

test('S05-01 margin non-primary buttons are dropped; primary and touch keep the clamped edge tap', () => {
  const routed = [];
  app.setRoP2MarginTapHandler((clamped, event) => { routed.push({ clamped, event }); });
  try {
    // Geometry mirrors the defect locus: picture x290..710, left margin at
    // page x170, right margin at page x770, rect top=150 inside height 700.
    const leftMargin = { target: bodyTarget(), clientX: 170, clientY: 465 };
    const rightMargin = { target: bodyTarget(), clientX: 770, clientY: 465 };
    // Right (2) and middle (1) buttons never reach the game from either margin.
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 2 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 2 });
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 1 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 1 });
    assert.equal(routed.length, 0, 'non-primary margin presses must be dropped');
    // Primary mouse click still produces the clamped edge tap on both sides.
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 0 });
    assert.equal(routed.length, 1, 'primary left-margin press must route');
    assert.deepEqual(routed[0].clamped, { x: 0, y: 180 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 0 });
    assert.equal(routed.length, 2, 'primary right-margin press must route');
    assert.deepEqual(routed[1].clamped, { x: 239, y: 180 });
    // Touch (button 0) keeps the clamped behaviour too.
    fireDocPointerdown({ ...leftMargin, pointerType: 'touch', button: 0, isPrimary: true });
    assert.equal(routed.length, 3, 'touch margin press must route');
    assert.deepEqual(routed[2].clamped, { x: 0, y: 180 });
  } finally {
    app.setRoP2MarginTapHandler(null);
  }
});
