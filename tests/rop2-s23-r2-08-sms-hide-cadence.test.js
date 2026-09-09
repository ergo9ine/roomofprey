/** S23-08: Hiding title-options SMS state 24 opens failure state 23 AND
 *  restores the 50 ms (20 FPS) menu cadence via Network_Close.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - NetMenu_SetElementFunc @0x6c6e0 installs NetMenu_HideNotify @0x6aae8.
 *   - With _isSKTComm == 0 and _bNetConnecting == 1, NetMenu_HideNotify
 *     tail-calls Network_Error (@0x6ab18 -> @0x693ec), which moves type-0 SMS
 *     to state 23 (ChangeNetState(0x17) @0x6942c) and calls Network_Close
 *     @0x693a4 -> MyTimer_setFrameRateMenu @0x693dc / @0x68b4c (20 FPS = 50 ms).
 *   - MainFrame_ShowNotify @0x5c048 -> MyTimer_setTimer @0x68c04 also sets
 *     MyTimer_setFrameRateMenu (@0x68c50), so on return state 23 and its
 *     GameMenu_drawBack sweep run at 20 FPS (50 ms), not 5 FPS (200 ms).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getRoP2FrameSliceMs } from '../src/game/rop2/cadence.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';

class FakeContext {
  constructor() {
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
    this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
  }
  save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
  fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}
class FakeElement {
  constructor(id) {
    this.id = id; this.children = []; this.listeners = new Map(); this.hidden = id === 'rop2-notebook-panel';
    this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
  }
  setAttribute() {} getAttribute() { return null; }
  append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}
class FakeCanvas extends FakeElement {
  constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
  getContext() { return this.context2d; }
}

function installStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const winListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = {
    addEventListener: (kind, fn) => {
      if (!winListeners.has(kind)) winListeners.set(kind, []);
      winListeners.get(kind).push(fn);
    },
  };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true, status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(v) {
      const [w, h] = dimsFor(v);
      this.width = w;
      this.height = h;
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class { constructor() { this.loop = false; } pause() {} play() { return Promise.resolve(); } };
  return { canvas, doc, docListeners, rafCallbacks };
}

test('S23-08: hiding title-options SMS state 24 restores 50 ms menu cadence for state 23 on return', { timeout: 120000 }, async () => {
  const { canvas, doc, docListeners, rafCallbacks } = installStubs();
  const realDateNow = Date.now;
  let wall = 200000;
  let now = 1000;
  Date.now = () => wall;
  try {
    await import('../src/app.js');

    async function stepRaf(deltaMs) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += deltaMs;
      wall += deltaMs;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
    async function pump(n, deltaMs = 250) {
      for (let i = 0; i < n; i += 1) await stepRaf(deltaMs);
    }
    function key(k) {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    }
    function setVisibility(hidden) {
      doc.hidden = hidden;
      const ev = { type: 'visibilitychange' };
      for (const fn of docListeners.get('visibilitychange') ?? []) fn(ev);
    }
    const overlayPaint = () => {
      try { return JSON.parse(canvas.dataset.rop2OptOverlayPaint ?? 'null'); } catch { return null; }
    };
    const overlayText = (needle) => (overlayPaint()?.audit ?? []).some((op) => op.kind === 'text' && String(op.text ?? '').includes(needle));
    async function poll(cond, what) {
      for (let i = 0; i < 120; i += 1) {
        if (cond()) return;
        await stepRaf(250);
      }
      throw new Error(`timed out waiting for ${what}`);
    }

    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'title menu');

    // Open Title Options -> row 7 (게임데이터관리) -> state 4 -> state 6 -> state 20 -> state 24.
    key('ArrowDown');
    await stepRaf(250);
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open' && overlayPaint()?.kind === 'rop2-opt-menu', 'title options');
    for (let i = 0; i < 7; i += 1) key('ArrowDown');
    await pump(2);
    key('Enter');
    await poll(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayText(skt(0)), 'state 4');
    key('Enter');
    await poll(() => overlayText(skt(2)), 'state 6');
    key('Enter');
    await poll(() => overlayText(mainm(32).slice(0, 12)), 'state 20');
    key('Enter');
    assert.equal(getRoP2FrameSliceMs(), 200, 'state 24 runs at 5 FPS (200 ms)');
    assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'MainFrame_KeyPressed @0x5b834 defers state-24 paint to scheduled NetMenu_Render');
    await stepRaf(200);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'entered SMS connecting state 24');

    // Hide the page while state 24 is waiting, then return to foreground.
    setVisibility(true);
    assert.equal(canvas.dataset.rop2Hidden, '1');
    assert.equal(getRoP2FrameSliceMs(), 50, 'NetMenu_HideNotify @0x6aae8 -> Network_Close @0x693dc restores 50 ms cadence on hide');

    wall += 1500;
    setVisibility(false);
    assert.equal(canvas.dataset.rop2Hidden, '0');
    assert.equal(getRoP2FrameSliceMs(), 50, 'resumed failure screen keeps 50 ms (20 FPS) menu cadence');

    // First resumed pump anchors the timer; consecutive 50 ms slices must each repaint
    // state 23 and advance GameMenu_drawBack (20 FPS, not 5 FPS).
    await stepRaf(0);
    const sweeps = [];
    for (let i = 0; i < 4; i += 1) {
      await stepRaf(50);
      const painted = overlayPaint();
      assert.equal(painted?.kind, 'rop2-net-manage', `slice ${i} paints state 23 failure screen`);
      assert.equal(overlayText(mainm(35)), true, `slice ${i} displays T_MAINM[35]`);
      sweeps.push(`${painted?.backdrop?.sweepY}/${painted?.backdrop?.lineFrm}`);
    }
    const uniqueSweeps = new Set(sweeps);
    assert.equal(uniqueSweeps.size, 4, `failure screen backdrop advances on every 50 ms slice (got ${sweeps.join(', ')})`);

    // Acknowledge state 23 -> exits back to title menu at 50 ms cadence.
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'state 23 ack');
    assert.equal(getRoP2FrameSliceMs(), 50);
  } finally {
    Date.now = realDateNow;
  }
});
