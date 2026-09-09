/** Actual app boot through title-ready startup (live boot failure guard).
 *
 * The 337 unit tests import src/app.js with boot fetch parked forever,
 * so module-level ReferenceErrors inside boot() went unnoticed
 * (INITIAL_BG_RESOLUTION reached production). This test executes the
 * real boot with real asset files and lightweight DOM/canvas/fetch
 * stubs through title-ready: start button enabled with the title
 * status, all six boot JSON resources fetched. It fails on the current
 * app if boot throws anywhere (start stays disabled, status shows the
 * error) and passes after the fix — not a text-contains assertion.
 * The wait pumps the frame loop through the unconditional startup splash
 * (counter 0..51 at the nominal cadence) to the automatic title handoff.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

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
  }
  setAttribute() {}
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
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
  // Real DOM remove() semantics: removes THIS element, ignores arguments.
  remove(..._ignored) {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(kind, fn) { this.listeners.set(kind, fn); }
  click() { this.listeners.get('click')?.(); }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
}

function installBootStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener() {},
    hidden: false,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const requested = [];
  const rafCallbacks = [];
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    requested.push(pathname);
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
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
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, elements, requested, rafCallbacks };
}

async function waitForBoot(elements, rafCallbacks, timeoutMs = 15000) {
  const startBtn = elements.get('btn-start');
  const statusEl = elements.get('status');
  const start = Date.now();
  // The unconditional startup splash owns the screen before the title:
  // pump the collected frame callbacks at the nominal 50ms cadence so the
  // splash counter (0..51) advances to its accepted handoff here, exactly
  // as the browser frame loop drives it in production.
  let now = 1000;
  for (;;) {
    const pending = rafCallbacks.splice(0, rafCallbacks.length);
    now += 50;
    for (const cb of pending) cb(now);
    await new Promise((done) => setTimeout(done, 0));
    if (startBtn && startBtn.disabled === false) return { statusEl };
    if (statusEl && typeof statusEl.textContent === 'string' && statusEl.textContent.startsWith('오류')) {
      throw new Error(`boot failed in app: ${statusEl.textContent}`);
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`boot did not reach title-ready (status: ${statusEl?.textContent})`);
    }
  }
}

test('actual boot reaches title-ready startup', async () => {
  const { elements, requested, rafCallbacks } = installBootStubs();
  await import('../src/app.js'); // module top level runs boot()
  await waitForBoot(elements, rafCallbacks);
  const startBtn = elements.get('btn-start');
  assert.equal(startBtn.disabled, false); // boot completed: start enabled
  // S06-V02/S15-01/S17-01: the splash handoff writes no #status sentence
  // in pack 1 (HandsOnFrame_Finalize 0x49098 is silent); title-ready is
  // the enabled start button above, not a status line.
  // All six real boot JSON resources were fetched over the page base.
  for (const name of ['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']) {
    assert.ok(
      requested.includes(`/assets/${name}`),
      `boot fetched /assets/${name} (requested: ${requested.filter((p) => p.endsWith('.json')).join(', ')})`,
    );
  }
  // Title frame loop was scheduled (frames driven by the host, not auto-run here).
  assert.ok(rafCallbacks.length >= 1);
});
