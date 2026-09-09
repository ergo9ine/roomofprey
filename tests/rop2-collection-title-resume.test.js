/** Pack-2 title Collection (case a): the S=4 save rewrites the STORED run.
 *
 *  Native: StartMenu_OnMsgOpen @0x751b8 runs GameData_LoadForMainMenu
 *  @0x40df4 while _isMustRead is set (init 1), so title RAM holds the stored
 *  508-byte "at" run + item state; Collection_Proc S=4 -> GameData_SaveGame
 *  @0x41750 rewrites that same run (+ the updated item record). A fresh
 *  boot must therefore NOT project a fresh session over the checkpoint.
 *
 *  Boots ?game=2 for real (app-boot stub pattern) with a seeded run (played
 *  banks) + full-endings profile, drives title -> Collection, walks S=0
 *  (ending grant) -> OK -> S=4 -> tick -> S=5, and asserts the stored "at"
 *  is byte-identical while "ia" carries exactly the reward delta (key 132
 *  + collSwitch bit 2).
 *
 *  FAILS before the title-entry hydration (fresh projection overwrites 488
 *  bytes across 25 fields); PASSES after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  encodeRunSave, encodeItemSave, decodeItemSave, RUN_SAVE_BYTES, ITEM_SAVE_BYTES,
} from '../src/game/rop2/saves.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';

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
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

/** A played run: rich banks (mirrors the codex case-a fixture) + a FULL
 *  profile, so the recomputed completion percent is stable across S=4. */
function seedCheckpoint() {
  const session = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  // Map 0 (header.scene 0 / b7 0): the seed projection (maps:[] fallback)
  // and the title projection (real scene header) agree exactly.
  Object.assign(session, { mapId: 0, rop2RoomId: 0 });
  session.profile.endings = [255, 255, 255, 63];
  Object.assign(session.game, {
    clearCount: 0,
    heroChar: 3,
    teamIdx: 2,
    eventBytes: [170, 85],
    selectBytes: [15, 240],
    situBytes: [1, 2, 3],
    charBytes: [228],
    keywordBytes: [255, 255, 255, 255, 255, 255, 255, 255],
    profileSwitchBytes: [255, 255, 255, 255, 255, 255, 255, 80],
    passCharBytes: [5],
    doorSwitchBytes: [9, 9],
    listUpCharBytes: [64, 0, 0],
    npcSwitches: { 0: [1, 0, 1] },
    eachMapSituBytes: [7, 7, 7, 7, 0, 0, 0],
    showHero: 1,
    playTimeMs: 70000,
    rankTimeMs: 80000,
    analogKey0: [1, 2, 3, 4],
    keywordAccessStatus: [1, 1, 0, 2],
    timer2: {
      limitMs: 90000, elapsedMs: 1000, paused: true, loaded: true,
      tickAlarmMinutes: 3, tickAlarmEventId: 300,
    },
    itemSlots: [65, 66],
    collSwitch: 0,
  });
  return session;
}

test('title S=4 rewrites the stored run byte-identically (+ item reward delta)', async () => {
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
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  // Seed the stored run + item + full-endings profile BEFORE boot.
  const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const checkpoint = projectRoP2RunRecord(seedCheckpoint());
  const storedAt = toHex(encodeRunSave(checkpoint));
  const storedIa = toHex(encodeItemSave({ itemSlots: [65, 66], collSwitch: 0 }));
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  store.set(runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', version: 1, at: storedAt, ia: storedIa }));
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
  await pump(120);
  for (let i = 0; i < 6 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(8);
  }
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'title menu');
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'start menu');
  await pump(10);
  // With a save the start cursor defaults to Continue (1): down twice lands
  // the Collection row (3).
  key('ArrowDown'); await pump(8); key('ArrowDown'); await pump(8);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  await pump(6); // S=0 Proc grants the ending key (-> S=1)
  key('Enter'); // confirm -> S=4
  await pump(6); // S=4 tick saves -> S=5
  const runWrites = writes.filter((k) => k === runKey).length;
  assert.equal(runWrites, 1, 'the S=4 edge persists exactly once');
  const env = JSON.parse(store.get(runKey));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  assert.equal(env.at, storedAt, 'move back means the fresh title session overwrites the stored run');
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);
  const item = decodeItemSave(Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16)));
  assert.equal(item.collSwitch & 4, 4, 'ia carries collSwitch bit 2');
  assert.deepEqual([...item.itemSlots].sort((a, b) => a - b), [65, 66, 132], 'ia carries the stored bag + the granted key');
  const paint = JSON.parse(canvas.dataset.rop2CollectionPaint ?? 'null');
  assert.equal(paint?.saveRequested, false, 'the request clears once production confirms the write');
}, { timeout: 120000 });
