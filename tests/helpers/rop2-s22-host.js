/** Boot the real ?game=2 app in node with the app-boot stub pattern.
 *
 *  Production input owners are exercised through their real DOM listeners:
 *  document keydown for the phone-key path and the #game pointerdown
 *  listener for the touch router. The helper only supplies browser objects
 *  (canvas/context/fetch/storage); no game logic is stubbed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  save() {}
  restore() {}
  beginPath() {}
  rect() {}
  clip() {}
  translate() {}
  scale() {}
  arc() {}
  fill() {}
  strokeRect() {}
  fillRect() {}
  drawImage() {}
  fillText() {}
  putImageData() {}
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.dataset = {};
  }
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

export async function bootRoP2Host() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) {
        const element = new FakeElement(id);
        // The production inspect mirror exists but is hidden in normal play;
        // the tap router drops every canvas tap while it is visible.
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
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async (blob) => {
    try {
      const b = Buffer.from(await blob.arrayBuffer());
      if (b.length >= 24 && b.readUInt32BE(0) === 0x89504E47) {
        return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
      }
    } catch {
      // fallback
    }
    return { width: 8, height: 8 };
  };
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(value) {
      try {
        const pathname = new URL(String(value), 'http://127.0.0.1/').pathname;
        const b = fs.readFileSync(path.join(ROOT, 'public', pathname.replace(/^\/+/, '')));
        if (b.length >= 24 && b.readUInt32BE(0) === 0x89504E47) {
          this.width = b.readUInt32BE(16);
          this.height = b.readUInt32BE(20);
        }
      } catch {
        // fallback
      }
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };

  await import('../../src/app.js');

  let now = 1000;
  let wall = Date.now();
  // S18-02: the pump deadline is absolute wall time (MIDASKernelManager
  // timerLoop @0x80a48 compares MC_knlCurrentTime @0x80a14). Advance the
  // wall clock with the rAF sample so each pump covers one 50 ms context.
  Date.now = () => wall;
  async function pump(count = 1) {
    for (let i = 0; i < count; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 50;
      wall += 50;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  }
  function key(name) {
    const event = { key: name, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(event);
  }
  let nextPointerId = 1;
  function pointer(x, y) {
    const event = {
      type: 'pointerdown', pointerId: nextPointerId++, pointerType: 'touch',
      isPrimary: true, button: 0, clientX: x, clientY: y, target: canvas,
      preventDefault() {}, stopImmediatePropagation() {}, stopPropagation() {},
    };
    for (const fn of canvas.listeners.get('pointerdown') ?? []) fn(event);
  }
  const dataset = () => ({ ...canvas.dataset });

  async function waitFor(predicate, describe, frames = 400) {
    for (let i = 0; i < frames; i += 1) {
      if (predicate(dataset())) return dataset();
      await pump(1);
    }
    throw new Error(`timed out waiting for ${describe}: ${JSON.stringify(dataset()).slice(0, 600)}`);
  }

  async function toTitleMenu() {
    await pump(150); // rating notice + EA logo + title intro
    for (let i = 0; i < 8 && dataset().rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(3);
    }
    await waitFor((d) => d.rop2TitlePhase === 'menu', 'title menu');
  }

  /** title -> start -> a run, then advance the opening to a room-idle frame. */
  async function startRunToIdle() {
    await toTitleMenu();
    if (dataset().rop2TitlePhase === 'menu') {
      for (let i = 0; i < 6 && (dataset().rop2TitleSel ?? '').startsWith('menu:')
        && dataset().rop2TitleSel !== 'menu:0'; i += 1) {
        key('ArrowUp'); // normalise the menu cursor to row 0 (New Game)
        await pump(2);
      }
    }
    for (let i = 0; i < 20 && dataset().rop2TitlePhase !== 'start'; i += 1) {
      key('Enter');
      await pump(3);
    }
    for (let i = 0; i < 8 && dataset().rop2TitlePhase === 'start'; i += 1) {
      key('Enter');
      await pump(5);
    }
    await waitFor((d) => d.rop2TitlePhase === 'unmounted', 'run start');
    for (let i = 0; i < 2000; i += 1) {
      const state = dataset().rop2State ?? '';
      if (state === 'idle') {
        await pump(30); // let the op48 map-title banner/camera settle
        return dataset();
      }
      if (state === 'wait:select' || state === 'wait:popup'
          || state === 'wait:dialogue' || state === 'wait:delay') key('Enter');
      else key('#');
      await pump(1);
    }
    throw new Error(`opening never reached idle: ${JSON.stringify(dataset()).slice(0, 600)}`);
  }

  return { canvas, dataset, key, pointer, pump, waitFor, toTitleMenu, startRunToIdle };
}
