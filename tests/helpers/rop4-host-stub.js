/** Shared DOM stub for the pack-4 host-level parity tests (the same real `startRoP4` host the H3/H4/H5 audit
 *  tests drive, in-process — no browser). Each test FILE gets its own app instance (module state), so the
 *  scenarios that need a pristine title live in separate files.
 *
 *    const env = await bootHost({ seed: { 'roomofprey4.profile': '...' } });
 *    await env.enterGame({ newGame: true, slot: 1 });
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enterGameThroughFront } from './rop4-front-enter.js';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

export const ALL_ELEMENTS = [];

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? name : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  removeEventListener(kind, fn) {
    const list = this.listeners.get(kind) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }
  dispatch(kind, event = {}) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event);
  }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 240 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 400;
    this.height = 240;
    this.dataset = {};
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
  firePointer(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
    });
  }
}

export const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

export async function waitFor(pred, label, timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    if (pred()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`host stub: ${label} never became true`);
  }
}

/** Install the stubs and import the app. `seed` pre-fills localStorage (key -> string). */
export async function bootHost({ seed = {} } = {}) {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else {
          const created = new FakeElement(id);
          ALL_ELEMENTS.push(created);
          elements.set(id, created);
        }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener(kind, fn) {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    removeEventListener() {},
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map(Object.entries(seed));
  globalThis.location = { search: '?game=4', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 0;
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
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  await import('../../src/app.js');
  const shellEl = () => ALL_ELEMENTS.find((el) => el.id === 'rop4-shell');
  const buttonByLabel = (label) => shellEl()?.children.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
  const click = async (label) => {
    const btn = buttonByLabel(label);
    assert.ok(btn, `no ${label} button`);
    btn.click();
    await settle(40);
  };
  const env = {
    canvas, store, doc, docListeners,
    host: () => shellEl()._rop4Host,
    boot: () => shellEl()._rop4Boot,
    buttonByLabel,
    click,
    async enterGame({ mode = 'new', slot = 1 } = {}) {
      await enterGameThroughFront({ buttonByLabel, canvas, boot: env.boot, shellEl, mode, slot });
    },
  };
  return env;
}

export const memJson = (obj) => JSON.stringify(obj);
