/** S23-18 regression test:
 *  When the Options overlay is absent (normal title, main menu, Collection),
 *  dispatching digit keys (where mapped is null) must not dereference
 *  null rop2OptOverlay (`rop2OptOverlay?.netmanage`).
 *  Native Title_KeyPressed @0x385e4 does not inspect the key and advances
 *  title motion on any key; Collection digit '0' routes to illustration.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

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
    this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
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
  const writes = [];
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { writes.push(key); store.set(key, String(value)); },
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
  return { canvas, docListeners, store, writes, rafCallbacks };
}

test('S23-18 digit keys on title and collection without overlay do not throw on null rop2OptOverlay', async () => {
  const { canvas, docListeners, rafCallbacks } = installStubs();
  await import('../src/app.js');
  let now = 1000;
  let wall = Date.now();
  Date.now = () => wall;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 250;
      wall += 250;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function poll(cond, what) {
    const start = Date.now();
    for (;;) {
      if (cond()) return;
      if (Date.now() - start > 10000) throw new Error(`timed out waiting for ${what}`);
      await pump(1);
    }
  }

  await pump(160); // splash 71 + logo 42 + title settle
  assert.equal(canvas.dataset.rop2TitlePhase, 'title', 'settled on title screen');

  // Title_KeyPressed @0x385e4: native ignores key code and advances to menu on any key.
  // When rop2OptOverlay is null, digit '1' must not throw Cannot read properties of null (reading 'netmanage').
  for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('1');
    await pump(2);
  }
  assert.equal(canvas.dataset.rop2TitlePhase, 'menu', 'digit 1 advances title to menu (rop2OptOverlay null guard)');
  assert.equal(canvas.dataset.rop2HostError ?? '', '', 'no error on title digit 1');

  // Title menu row 0 -> start menu
  key('Enter');
  await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');

  // Start menu: row 3 is Collection
  for (let i = 0; i < 10 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
    key('ArrowDown');
    await pump(2);
  }
  assert.equal(canvas.dataset.rop2TitleSel, 'start:3', 'selected Collection');

  key('Enter');
  await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub');

  // In Collection hub, digit '0' routes to illustration without crashing on null rop2OptOverlay
  key('0');
  await pump(1);
  assert.equal(canvas.dataset.rop2HostError ?? '', '', 'no error on collection digit 0');
});
