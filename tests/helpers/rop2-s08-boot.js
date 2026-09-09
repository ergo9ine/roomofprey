/** Boot the real ?game=2 host (src/app.js) in node for the S08 round-2 tests.
 *
 *  Only browser objects are supplied (canvas, 2d context, fetch over public/,
 *  localStorage, an Image stub that reports the shipped manifest sizes). All
 *  input goes through the production listeners: document keydown for the
 *  phone-key path and the #game pointerdown listener for the touch router.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RUN_SAVE_BYTES, ITEM_SAVE_BYTES } from '../../src/game/rop2/saves.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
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
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.context2d = new FakeContext();
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

/** @param {{stepMs?: number, seedRunSave?: boolean}} [opts] stepMs: wall/rAF advance per pump() (>= 50 admits exactly one frame).
 *  seedRunSave: store a structurally valid "at"/"ia" run envelope before the
 *  boot so the title's Start menu takes the saved-profile arms (Restart ->
 *  ResReQ); the field bytes are zero, which decodeRunSave accepts. */
export async function bootS08Host({ stepMs = 250, seedRunSave = false } = {}) {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) {
        const element = new FakeElement(id);
        element.hidden = id === 'rop2-notebook-panel';
        elements.set(id, element);
      }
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
    documentElement: { requestFullscreen: () => Promise.resolve(), dataset: {}, setAttribute() {} },
  };
  const store = new Map();
  if (seedRunSave) {
    store.set('roomofprey2.save.at', JSON.stringify({
      format: 'roomofprey2-native-save-v1',
      savedAtMs: 1,
      at: '00'.repeat(RUN_SAVE_BYTES),
      ia: '00'.repeat(ITEM_SAVE_BYTES),
    }));
  }
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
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

  await import('../../src/app.js');

  let now = 1000;
  let wall = Date.now();
  Date.now = () => wall;
  async function pump(count = 1) {
    for (let i = 0; i < count; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += stepMs;
      wall += stepMs;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  }
  function key(name) {
    const event = { key: name, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(event);
  }
  let nextPointerId = 1;
  /** One touch press (the production #game pointerdown router) at logical x,y. */
  function tap(x, y) {
    const event = {
      type: 'pointerdown', pointerId: nextPointerId++, pointerType: 'touch',
      isPrimary: true, button: 0, clientX: x, clientY: y, target: canvas,
      preventDefault() {}, stopImmediatePropagation() {}, stopPropagation() {},
    };
    for (const fn of canvas.listeners.get('pointerdown') ?? []) fn(event);
  }
  const dataset = () => canvas.dataset;
  async function waitFor(predicate, what, frames = 400) {
    for (let i = 0; i < frames; i += 1) {
      if (predicate(dataset())) return;
      await pump(1);
    }
    throw new Error(`timed out waiting for ${what}: phase=${dataset().rop2TitlePhase} sel=${dataset().rop2TitleSel} opt=${dataset().rop2OptOverlay} err=${dataset().rop2HostError ?? dataset().rop2TitleError ?? ''}`);
  }
  async function toTitleMenu() {
    await pump(160); // splash 71 + logo 42 + title settle
    for (let i = 0; i < 8 && dataset().rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await waitFor((d) => d.rop2TitlePhase === 'menu', 'title menu');
  }
  async function menuTo(row) {
    for (let i = 0; i < 12; i += 1) {
      const sel = dataset().rop2TitleSel ?? '';
      if (sel === `menu:${row}`) return;
      key(Number(sel.split(':')[1]) < row ? 'ArrowDown' : 'ArrowUp');
      await pump(2);
    }
    throw new Error(`menu cursor stuck at ${dataset().rop2TitleSel}`);
  }
  /** Cursor walk inside the current title sub-menu whose mirror is `<phase>:<row>`. */
  async function subMenuTo(phase, row) {
    for (let i = 0; i < 16; i += 1) {
      const sel = dataset().rop2TitleSel ?? '';
      if (sel === `${phase}:${row}`) return;
      const cur = Number(sel.split(':')[1]);
      if (!Number.isFinite(cur)) throw new Error(`not in ${phase}: ${sel}`);
      key(cur < row ? 'ArrowDown' : 'ArrowUp');
      await pump(2);
    }
    throw new Error(`${phase} cursor stuck at ${dataset().rop2TitleSel}`);
  }
  async function openStartMenu() {
    await menuTo(0); // title main-menu row 0 = Start
    key('Enter');
    await waitFor((d) => d.rop2TitlePhase === 'start', 'start menu');
  }
  const overlayPaint = () => {
    try { return JSON.parse(dataset().rop2OptOverlayPaint ?? 'null'); } catch { return null; }
  };
  const titlePaint = () => {
    try { return JSON.parse(dataset().rop2TitlePaint ?? 'null'); } catch { return null; }
  };
  async function openTitleOptions() {
    await menuTo(1); // title main-menu row 1 = Options
    key('Enter');
    await waitFor((d) => d.rop2OptOverlay === 'open' && overlayPaint()?.kind === 'rop2-opt-menu', 'title options');
  }
  return { canvas, store, docListeners, dataset, key, tap, pump, waitFor, toTitleMenu, menuTo, subMenuTo, openStartMenu, overlayPaint, titlePaint, openTitleOptions };
}
