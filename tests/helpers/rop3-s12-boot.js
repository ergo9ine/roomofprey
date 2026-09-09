/** Shared boot harness for the S12 notebook/collection host tests.
 *
 *  Boots the REAL `?game=3` app on the lightweight DOM/canvas/fetch stubs
 *  (the tests/rop3-audit-G3-host.test.js pattern) with an OPTIONAL native save
 *  envelope seeded into localStorage BEFORE the app module is imported. The
 *  envelope is built through the production codec (src/game/rop3/saves3.js),
 *  never hand-typed bytes: the collection reads the `kg_h` banks the title
 *  entry lands (StartMenu_initVal @0x8eed8 -> GameData_loadKGameData).
 *
 *  Nothing here reads scratch/: the assets are the committed public/assets3
 *  records, exactly like the other browser-lane tests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  encodeProfileSave, encodeRunSave, encodeItemSave, decodeRunSave, defaultProfileSave,
  RUN_SAVE_BYTES,
} from '../../src/game/rop3/saves3.js';
import { ROP3_PACK } from '../../src/game/registry.js';
import { loadTouchLayouts } from '../../src/resources/rop3/touch-layout.js';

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
    this.dataset = {};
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

/** Build the native one-slot trio the title entry reads. `profile` is a
 *  defaultProfileSave()-shaped object; the run half is the native all-zero
 *  record (the tests never continue it — they restart/save-arm from it). */
export function rop3SaveEnvelope(profile) {
  const kg = encodeProfileSave(profile);
  const dg = encodeRunSave(decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)));
  const it = encodeItemSave({ itemSlots: [] });
  const hex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');
  return {
    format: 'roomofprey3-native-save-v1', savedAtMs: 1,
    kg_h: hex(kg), dg_u: hex(dg), it_e: hex(it),
  };
}

/** 2-bit MSB-first bank write, the codec's own GameData_getSwitch layout. */
export function bits2(bank, id, value) {
  const index = id >> 2;
  const shift = (3 - (id & 3)) * 2;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
  return bank;
}

/** A profile with `chars` registered in the out-of-game roster
 *  (_switchListUpChar, kg_h+0x15) and `keywords` earned (_switchKeyword,
 *  kg_h+0x7a) — the two banks the title collection reads. */
export function rop3Profile({ chars = [], profiles = [], keywords = [] } = {}) {
  const profile = defaultProfileSave();
  for (const id of chars) bits2(profile.listUpCharBytes, id, 1);
  profile.keywordSwitchBytes = new Array(53).fill(0);
  for (const id of keywords) bits2(profile.keywordSwitchBytes, id, 1);
  for (const id of profiles) bits2(profile.profileSwitchBytes, id, 1);
  return profile;
}

export async function bootRoP3({ save = null } = {}) {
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
    for (const image of man.images) imageDims.set(image.src, { width: image.width, height: image.height });
  }
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(value) {
      const dims = imageDims.get(String(value));
      if (dims) { this.width = dims.width; this.height = dims.height; }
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
  const RAF_QUEUE = [];
  let rafNow = 0;
  // [S18-02] Pack 3's timerLoop runs on the native integer wall clock
  // (MIDASKernelManager::currentTime @0x9a78c). Advance Date.now with the same
  // 50 ms frame cadence so the host pump delivers the frames the APK would.
  let wallNow = 1_800_000_000_000;
  Date.now = () => wallNow;
  globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
  globalThis.cancelAnimationFrame = () => {};

  if (save) store.set(`${ROP3_PACK.storage.savePrefix}run`, JSON.stringify(save));

  await import('../../src/app.js');

  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
  const flushFrames = async (n) => {
    for (let i = 0; i < n; i += 1) {
      rafNow += 50;
      wallNow += 50;
      const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
      for (const cb of queue) { try { cb(rafNow); } catch { /* the app publishes the error */ } }
      // [S18-01] wait for the serialized timerCB paint (S18-01)
      for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
      await settle(2);
    }
  };
  const driveUntil = async (pred, maxFrames, label) => {
    let frames = 0;
    while (!pred() && frames < maxFrames) { await flushFrames(10); frames += 10; }
    if (!pred()) throw new Error(`rop3 S12 host: ${label} not reached in ${maxFrames} frames`);
  };
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyUp = keyup;
  const press = (k) => {
    key(k);
    keyup(k);
  };
  // TimeLine_KeyPressed / KeywordMenu_KeyPressed only latch the key; the
  // element's KeyProc consumes it on the next frame, and a KeyReleased before
  // that frame cancels the command (0x54180/0x59f6c, 0x6b958/0x6cdfc).
  const holdKey = async (k, frames = 1) => { key(k); await flushFrames(frames); keyup(k); };
  const fireTap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };
  const tap = async (x, y, frames = 6) => { fireTap(x, y); await flushFrames(frames); };
  const ds = () => canvas.dataset;
  const zoneOf = (sheet, page, act) => {
    const zone = layouts[sheet]?.pages?.[page]?.zones?.find((z) => z.act === act);
    if (!zone) throw new Error(`rop3 S12 host: no act ${act} on ${sheet} page ${page}`);
    return {
      zone,
      x: Math.round((zone.absX1 + zone.absX2) / 2),
      y: Math.round((zone.absY1 + zone.absY2) / 2),
    };
  };
  const hit = (sheet, page, x, y) => layouts[sheet]?.pages?.[page]?.zones
    ?.find((z) => x >= z.absX1 && x < z.absX2 && y >= z.absY1 && y < z.absY2)?.act ?? -1;
  return { canvas, doc, store, layouts, flushFrames, driveUntil, key, keyUp, keyup, press, holdKey, fireTap, tap, ds, zoneOf, hit, root };
}
