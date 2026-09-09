/** Shared fake-DOM boot harness for the pack-3 host tests.
 *
 * Boots the REAL src/app.js on lightweight DOM/canvas/fetch stubs (no
 * browser), exactly like tests/app-rop3-host.test.js, then drives the title
 * menu and a fresh New Game. Returns the real host handles so a test can feed
 * native input and read back the canvas datasets.
 *
 * Nothing here reads scratch/: the staged pack-3 assets come from public/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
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
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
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
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

/** Install the browser-shaped globals src/app.js expects and import it. */
export async function bootRoP3Host() {
  const RAF_QUEUE = [];
  let rafNow = 0;
  // [S18-02] Pack 3's timerLoop runs on the native integer wall clock.
  const realDateNow = Date.now.bind(Date);
  let wallNow = realDateNow();
  Date.now = () => Math.max(wallNow, realDateNow());
  globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
  globalThis.cancelAnimationFrame = () => {};

  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const elements = new Map();
  const listeners = new Map();
  const doc = {
    addEventListener(kind, fn) { if (!listeners.has(kind)) listeners.set(kind, []); listeners.get(kind).push(fn); },
    removeEventListener(kind, fn) { const list = listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
    dispatch(kind, event = {}) { for (const fn of [...(listeners.get(kind) ?? [])]) fn(event); },
    getElementById(id) {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map();
  globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
  globalThis.document = doc;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  const imageDims = new Map();
  {
    const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
    for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
  }
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(value) {
      const dims = imageDims.get(String(value));
      if (dims) { this.width = dims.w; this.height = dims.h; }
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class {
    constructor(src) { this.src = src ?? ''; this.loop = false; this.volume = 1; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  globalThis.AudioContext = class {
    constructor() { this.state = 'running'; this.destination = {}; }
    createGain() { return { connect() {}, gain: { value: 1 } }; }
    createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
    decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  };
  globalThis.window = globalThis;

  const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
  const ds = () => canvas.dataset;
  const frameLog = [];
  let frames = 0;
  async function flushFrames(n, { record = false } = {}) {
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const before = canvas.context2d.calls.length;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      for (const cb of queue) { try { cb(rafNow); } catch { /* published in rop3HostError */ } }
      // [S18-01] the serialized timerCB paint must finish before the frame is recorded
      for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
      await settle(2);
      frames += 1;
      if (record) {
        const names = {};
        for (const [name] of canvas.context2d.calls.slice(before)) names[name] = (names[name] ?? 0) + 1;
        frameLog.push({
          frame: frames,
          drawCalls: canvas.context2d.calls.length - before,
          names,
          state: canvas.dataset.rop3State,
          skip: canvas.dataset.rop3Skip ?? null,
          dialogue: canvas.dataset.rop3DialogueText ?? null,
          vmIdle: canvas.dataset.rop3VmIdle ?? null,
        });
      }
    }
  }
  /** One sample per finished timer callback. rop3Pump returns the rop3GameSlice promise
   *  (MainFrame_Process @0x6e4d8 then the owner's Render); this waits for that promise,
   *  then for any trailing microtasks. It does not use flushFrames' fixed 2 ms delay. */
  async function flushFramesFast(n = 1) {
    const turns = [];
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const before = canvas.context2d.calls.length;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      const pending = [];
      for (const cb of queue) {
        try {
          const ret = cb(rafNow);
          if (ret && typeof ret.then === 'function') pending.push(ret);
        } catch { /* published in rop3HostError */ }
      }
      if (pending.length > 0) await Promise.all(pending.map((p) => Promise.resolve(p).catch(() => {})));
      let quiet = 0;
      let seen = canvas.context2d.calls.length;
      for (let turn = 0; turn < 8 && quiet < 2; turn += 1) {
        await new Promise((done) => setImmediate(done));
        if (canvas.context2d.calls.length === seen) quiet += 1;
        else { quiet = 0; seen = canvas.context2d.calls.length; }
      }
      frames += 1;
      turns.push({ draws: canvas.context2d.calls.length - before, completed: pending.length > 0 });
    }
    return turns;
  }
  async function driveUntil(pred, maxFrames, label) {
    let budget = 0;
    while (!pred() && budget < maxFrames) { await flushFrames(50); budget += 50; }
    if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
  }
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const press = (k) => { key(k); doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null }); };
  const tap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };

  await import('../../src/app.js');
  return { canvas, doc, ds, flushFrames, flushFramesFast, driveUntil, key, press, tap, frameLog, store, root };
}

/** Drive the real title menu to a fresh New Game (MainMenu row 0 + start zone). */
export async function startRoP3NewGame(ctx) {
  const { canvas, ds, flushFrames, driveUntil, tap } = ctx;
  const { ROP3_MAINMENU_ROWS } = await import('../../src/render/rop3/mainmenu.js');
  const { ACT_BASE, loadTouchLayouts } = await import('../../src/resources/rop3/touch-layout.js');
  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const page4 = layouts['td/T_D_MM'].pages[4];
  const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    tap(120, 200);
    await flushFrames(14);
  }
  const start = ROP3_MAINMENU_ROWS[0].rect;
  tap(Math.round(start.x + start.w / 2), Math.round(start.y + start.h / 2));
  await flushFrames(6);
  tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  await flushFrames(6);
  return { layouts, canvas, ds };
}
