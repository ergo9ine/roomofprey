/** S07-22: Collection selects alternate character portrait from wrong save switch.
 *
 * Native evidence:
 * - CharMenu_loadSprite @ 0x33350:
 *   0x3335c..0x3337c calls GameData_getSwitchChar(10) @0x4c92c, and substitutes
 *   sprite 10 for selected character 4 only if this current-run switch is nonzero.
 * - GameData_loadKGameData @ 0x4dcb8:
 *   restores persistent list-up bytes from KG offset 0x15, but does NOT restore
 *   the current-run _switchChar array (cleared by initDGameData @0x4dae8).
 *
 * ORIGINAL-BUG P3-S07-22: CharMenu_loadSprite reads current-run switch 10 instead of persistent list-up switch 10.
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
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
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

// Seed a saved run with listUpChar 10 = 1 (discovery ON), but swChar 10 = 0 (current run OFF)
{
  const kgBytes = new Uint8Array(202);
  // listUpCharBytes: 4 bytes at offset 0x15.
  // Unlock characters 0..9 and alternate character 10 (each 2-bit value = 1)
  kgBytes[0x15] = 0x55; // chars 0..3
  kgBytes[0x16] = 0x55; // chars 4..7
  kgBytes[0x17] = 0x55; // chars 8..11 (includes 10)
  // Reveal hero character 4 portrait (showCharBytes at offset 0xAF, idx 2 for char 4)
  kgBytes[0xaf + 2] = 1;
  const dgBytes = new Uint8Array(1099); // swCharBytes all 0 -> switchChar(10) = 0
  const itBytes = new Uint8Array(32);
  const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  store.set('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: Date.now(),
    kg_h: toHex(kgBytes),
    dg_u: toHex(dgBytes),
    it_e: toHex(itBytes),
  }));
}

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
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');

test('S07-22: Collection character 4 selects SPR_CH_04 when current-run switch 10 is 0', async () => {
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

  // Open Start Menu (row 0)
  const r0 = ROP3_MAINMENU_ROWS[0].rect;
  const cx0 = Math.round(r0.x + r0.w / 2);
  const cy0 = Math.round(r0.y + r0.h / 2);
  await tap(cx0, cy0);
  await tap(cx0, cy0);

  await driveUntil(() => canvas.dataset.rop3StartReady === '1', 300, 'start menu ready');

  // Row 2 in Start Menu is Collection (CollMain)
  // Tap row 2 to open Collection
  // With an existing save, StartMenu opens with Continue (row 1) selected.
  // Press ArrowDown once to select Collection (row 2).
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(2);
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'main', 'collection hub opened');

  // Select row 0 (CharMenu)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3CollectionView, 'CharMenu', 'CharMenu opened');

  // Move cursor to character 4 using ArrowDown (CharMenu_KeyPressed -> MenuFrame_keyUpDownRow)
  for (let i = 0; i < 4; i += 1) {
    doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
    doc.dispatch('keyup', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
  }
  assert.equal(canvas.dataset.rop3CollectionAct, 'CharMenu:cursor:4', 'cursor at character 4');

  await flushFrames(5);

  // In app.js, rop3CollCharSprite(4) is passed to paintCollectionFrame as charSprite: { spr, img }
  // When sw10 is 0 (native CharMenu_loadSprite @ 0x33350 reads GameData_getSwitchChar(10) == 0):
  // charSprite.spr must be 4 (SPR_CH_04), NOT 10 (SPR_CH_10)!
  assert.equal(canvas.dataset.rop3CollectionCharSprite, '4:4',
    `character 4 must select spr 4 (SPR_CH_04) when current run switch 10 is 0, got: ${canvas.dataset.rop3CollectionCharSprite}`);
});
