/** S07-20: Collection keyword grid drops native key latch and repeat cadence.
 *
 * Native evidence:
 * - KeywordMenu_KeyPressed @ 0x6b958:
 *   0x6b974..0x6b98c accepts a key only while _iKeyCode == -9999;
 *   0x6b994..0x6b9a8 stores the key and 64-bit press time;
 *   first movement calls KeywordMenu_pressUDLRKey.
 * - KeywordMenu_KeyProc @ 0x6cdfc:
 *   0x6cfb0..0x6d060 repeats the latched direction only after elapsed > 500 ms,
 *   once each 50 ms frame; KeywordMenu_KeyReleased 0x6b7ec clears both latch and clock.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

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
      if (!node) continue;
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

const RAF_QUEUE = [];
let rafNow = 0;
let fakeNow = 100;
performance.now = () => fakeNow;
Date.now = () => fakeNow;

globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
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
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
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

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    fakeNow += 50; // [S18-02] MC_knlCurrentTime / timerLoop advance with the frame
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(5); // let the serialized timerCB paint settle before the next frame (S18-01)
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');

test('S07-20: Collection keyword grid enforces native key latch and repeat cadence', async () => {
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');

  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // Skip title motion to menu
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active');

  // Open Start Menu (row 0 in main menu)
  const r0 = ROP3_MAINMENU_ROWS[0].rect;
  const cx0 = Math.round(r0.x + r0.w / 2);
  const cy0 = Math.round(r0.y + r0.h / 2);
  await tap(cx0, cy0);
  await tap(cx0, cy0);

  await driveUntil(() => canvas.dataset.rop3StartReady === '1', 300, 'start menu ready');

  // Navigate to Collection (row 2 in Start Menu, starts at row 0 without save)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'main', 'collection hub opened');

  // Navigate to KeywordMenu (row 1 in Collection hub)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'KeywordMenu', 'KeywordMenu opened');

  const getCursor = () => {
    const act = canvas.dataset.rop3CollectionAct ?? '';
    const m = act.match(/KeywordMenu:cursor:(\d+)/);
    return m ? Number(m[1]) : 0;
  };

  assert.equal(getCursor(), 0, 'initial cursor at 0');

  // [S18-02] Keep the wall clock monotonic: the timerLoop deadline lives in
  // this domain, so the scenario offsets from the current mounted time.
  const holdBase = fakeNow;

  // 1. Right at 100 ms: moves 0 -> 1
  fakeNow = holdBase + 100;
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(getCursor(), 1, 'Right at 100 ms moves cursor 0 -> 1');

  // 2. Second keydown at 150 ms: must be ignored while latched
  fakeNow = holdBase + 150;
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(getCursor(), 1, 'second keydown at 150 ms while held must be ignored (actual: 1)');

  // flushFrames advances the [S18-02] wall clock by 50 ms; frameAt lands the
  // frame on the exact native wall time the repeat rule is measured at.
  const frameAt = async (t) => { fakeNow = t - 50; await flushFrames(1); };

  // 3. Holding: elapsed = 500 ms (at 600 ms): <= 500 ms, so no repeat yet
  await frameAt(holdBase + 600);
  assert.equal(getCursor(), 1, 'holding at 600 ms (elapsed 500 ms) must not repeat yet');

  // 4. Holding: the next 50 ms native timer frame (651 ms, elapsed 551 >
  //    500 ms) repeats once: 1 -> 2. [S18-02] timer callbacks are 50 ms
  //    apart, so there is no 601 ms callback to observe the 501 ms edge.
  await frameAt(holdBase + 651);
  assert.equal(getCursor(), 2, 'holding at 651 ms (> 500 ms) must repeat 1 -> 2');

  // 5. Holding: next 50 ms frame (at 701 ms): repeats again: 2 -> 3
  await frameAt(holdBase + 701);
  assert.equal(getCursor(), 3, 'holding at 701 ms (next frame) must repeat 2 -> 3');

  // 6. Release (keyup) at 750 ms: clears latch
  fakeNow = holdBase + 750;
  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });

  // 7. Next frame at 800 ms: no repeat after release
  await frameAt(holdBase + 800);
  assert.equal(getCursor(), 3, 'after release at 700 ms, cursor stays at 3 at 750 ms');
});
