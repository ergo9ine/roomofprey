/** Pack-2 title Collection with NO run record creates nothing (production).
 *
 *  Boots ?game=2 for real in node (the app-boot.test.js stub pattern: DOM /
 *  canvas / fetch-over-public / Audio / localStorage stubs) with a
 *  30-ending profile but NO stored run, and drives the production title
 *  keys title -> menu -> start row 3 -> Collection hub.
 *
 *  Native: StartMenu_OnMsgOpen @0x751b8 runs GameData_LoadForMainMenu
 *  @0x40df4 while _isMustRead is set; with no "at" it takes the
 *  GameData_initSwitch arm (@0x41178, returns 0) and clears _switchEnd,
 *  so normal Collection completion is unreachable — no grant, no S=4,
 *  no records. The hub must therefore sit at S=0 (OK selects a child
 *  instead of confirming a reward), write nothing, and leave the stored
 *  profile/sob endings untouched (only the LIVE bank is cleared).
 *
 *  FAILS before the title-entry hydration (the fresh session granted the
 *  ending key and wrote a new at+ia pair); PASSES after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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
  }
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
  return { canvas, docListeners, store, writes, rafCallbacks };
}

test('production hub with no run record grants nothing and writes nothing', async () => {
  const { canvas, docListeners, store, writes, rafCallbacks } = installStubs();
  // Pre-seed a full-endings profile (30 endings open, reward bit clear):
  // boot installs it into the session (saves.loadProfile -> importRoP2Profile).
  store.set(ROP2_PACK.storage.profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat, version: 1,
    options: [1, 1, 1, 4, 0, 1, 0], endings: [255, 255, 255, 63],
  }));
  await import('../src/app.js'); // module top level runs startRoP2() for ?game=2
  let now = 1000;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 50;
      // S18-02: the pack-2 frame owner uses the system clock (native ftime);
      // keep the stubbed wall clock in step with the synthetic rAF time.
      const realNow = Date.now;
      Date.now = () => now;
      try {
        for (const cb of pending) cb(now);
        // let the async frame owner finish its microtasks inside the fake clock
        await new Promise((done) => setTimeout(done, 0));
      } finally {
        Date.now = realNow;
      }
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function pollFor(cond, describe) {
    const start = Date.now();
    for (;;) {
      const v = cond();
      if (v) return v;
      if (Date.now() - start > 20000) {
        throw new Error(`timed out waiting for ${describe} (title=${canvas.dataset.rop2TitlePhase} hub=${canvas.dataset.rop2CollectionView} err=${canvas.dataset.rop2HostError ?? canvas.dataset.rop2TitleError ?? ''})`);
      }
      await pump(2);
    }
  }
  await pump(120); // splash + title settle
  // title -> menu (the title mot may eat the first press; poll, don't count).
  for (let i = 0; i < 6 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(4);
  }
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'title menu');
  key('Enter'); // menu row 0 = start
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'start menu');
  key('ArrowDown'); key('ArrowDown'); key('ArrowDown'); // start row 3 = collection
  await pump(2);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  // S=0 Proc ticks: with the endings cleared by the missing-"at" arm no
  // reward is due, so the hub sits at S=0 (no popup, no save request).
  await pump(6);
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  assert.equal(writes.filter((k) => k === runKey).length, 0, 'move back means the hub creates run records from a fresh session');
  assert.equal(store.get(runKey), undefined, 'no run envelope is created');
  const paint = JSON.parse(canvas.dataset.rop2CollectionPaint ?? 'null');
  assert.equal(paint?.saveRequested, false, 'no save is ever requested');
  // OK on S=0 selects the cursor child (cursor 0 = endmenu) instead of
  // confirming a reward popup — the observable S=0 proof.
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'endmenu' ? true : null), 'endmenu child via S=0 select');
  await pump(6);
  assert.equal(writes.filter((k) => k === runKey).length, 0, 'browsing the children writes nothing either');
  // Only the LIVE ending bank was cleared; the stored profile keeps them.
  const profile = JSON.parse(store.get(ROP2_PACK.storage.profileKey));
  assert.deepEqual(profile.endings, [255, 255, 255, 63], 'the stored profile endings survive the missing-"at" arm');
}, { timeout: 120000 });
