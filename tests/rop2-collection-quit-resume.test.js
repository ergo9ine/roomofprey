/** Pack-2 title Collection (case b): returning from play reloads the checkpoint.
 *
 *  Native: a return to the main menu reopens StartMenu with _isMustRead set
 *  (every GameData_SaveGame @0x41a3c, SaveEndSwitch @0x41674 and QuitGame
 *  re-arms it), so GameData_LoadForMainMenu @0x40df4 reinstalls the stored
 *  508-byte "at" run + item state and DISCARDS unsaved live changes; the
 *  Collection S=4 save then rewrites the checkpoint (+ the reward delta).
 *
 *  Boots ?game=2 for real (app-boot stub pattern) with a seeded run (played
 *  banks at map 0, event switch 4 set so the entry takes its quiet arm) +
 *  full-endings profile, drives Continue -> entry idle -> in-game menu ->
 *  Sys quit -> yes -> title -> Collection, walks S=0 (grant) -> OK -> S=4
 *  -> tick, and asserts the stored "at" is byte-identical while "ia"
 *  carries exactly the reward delta.
 *
 *  FAILS before the return-to-title hydration (unsaved live changes —
 *  accrued play clock, entry writes — are baked into the checkpoint);
 *  PASSES after.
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

/** A played run at map 0 (header.scene 0 / b7 0, like the title-resume
 *  seed) with event switch 4 set (the entry takes its quiet arm) and a
 *  FULL profile so the recomputed percent is stable. */
function seedCheckpoint() {
  const session = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(session, { mapId: 0, rop2RoomId: 0 });
  session.profile.endings = [255, 255, 255, 63];
  Object.assign(session.game, {
    clearCount: 0,
    heroChar: 3,
    teamIdx: 2,
    eventBytes: [16],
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

test('quit-to-title S=4 rewrites the checkpoint, discarding live changes', async () => {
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
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  // Room render reads loaded-image dimensions (boot.js roomOrigin); the
  // menu-art size audit complains cosmetically, but the flow is unaffected.
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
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
  await import('../src/app.js');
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
  function diag() {
    return `title=${canvas.dataset.rop2TitlePhase} hub=${canvas.dataset.rop2CollectionView} state=${canvas.dataset.rop2State} menu=${canvas.dataset.rop2Menu}`;
  }
  async function pollFor(cond, describe, budgetMs = 20000) {
    const start = Date.now();
    for (;;) {
      const v = cond();
      if (v) return v;
      if (Date.now() - start > budgetMs) throw new Error(`timed out waiting for ${describe} (${diag()})`);
      await pump(2);
    }
  }
  async function pressUntil(k, cond, describe, tries = 12) {
    for (let i = 0; i < tries; i += 1) {
      key(k);
      await pump(8);
      const v = cond();
      if (v) return v;
    }
    throw new Error(`key ${k} never reached ${describe} (${diag()})`);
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
  key('Enter'); // start cursor defaults to Continue (1) with a save
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'confirm' ? true : null), 'continue confirm');
  key('Enter'); // continue confirm defaults to Yes (0)
  await pollFor(() => ((canvas.dataset.rop2State ?? '').startsWith('wait:') || canvas.dataset.rop2RunRestored ? true : null), 'run start');
  assert.equal(canvas.dataset.rop2TitleTarget, 'continue', 'the run is a Continue, not a new game');
  // Drain the (quiet-arm) entry to idle; fail loudly if it never idles.
  let idle = false;
  for (let i = 0; i < 400 && !idle; i += 1) {
    const st = canvas.dataset.rop2State ?? '';
    if (!st.startsWith('wait:')) { idle = true; break; }
    if (st === 'wait:dialogue' || st === 'wait:select' || st === 'wait:popup') key('Enter');
    await pump(3);
  }
  assert.equal(idle, true, `the entry never idled (${diag()})`);
  // S07-V02 / P2-S05-R2-08: EventMgr_Render @0x3fb5c -> EventMgr_tickEvent
  // @0x3fa84 -> GameFrame_SetElementFunc @0x432f4 installs GameFrame at the
  // tail of the 27th banner callback; advance one GameFrame_Process (@0x458b4
  // -> GameFrame_KeyProc @0x458e4 -> @0x44f3c) so process-start _iKeyCode=0 is
  // spent before sending a keydown-only Escape.
  await pump(2);
  // In-game menu (CLR over the idle room) -> Sys tab (5) -> quit row (3)
  // -> toggle to yes -> title. The quit itself saves nothing (native
  // QuitGame only re-arms _isMustRead).
  key('Escape');
  await pollFor(() => (canvas.dataset.rop2Menu === 'open' ? true : null), 'menu open');
  await pressUntil('ArrowLeft', () => (canvas.dataset.rop2MenuTab === '5' ? true : null), 'sys tab');
  key('Enter');
  await pump(6);
  await pressUntil('ArrowDown', () => (canvas.dataset.rop2MenuSel === '3' ? true : null), 'quit row');
  key('Enter');
  await pump(6);
  key('ArrowLeft');
  await pump(6);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2State === 'title' ? true : null), 'back to title');
  assert.equal(canvas.dataset.rop2MenuLoadWhat, '5', 'quit-yes takes the loadWhat-5 handoff');
  // Title -> Collection (start cursor persisted at 1 -> two downs to row 3).
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'menu' ? true : null), 'post-quit menu');
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2TitlePhase === 'start' ? true : null), 'post-quit start');
  await pump(10);
  key('ArrowDown'); await pump(8); key('ArrowDown'); await pump(8);
  key('Enter');
  await pollFor(() => (canvas.dataset.rop2CollectionView === 'main' ? true : null), 'collection hub');
  await pump(6); // S=0 Proc grants the ending key (-> S=1)
  key('Enter'); // confirm -> S=4
  await pump(6); // S=4 tick saves -> S=5
  const env = JSON.parse(store.get(runKey));
  assert.equal(env.at.length, RUN_SAVE_BYTES * 2);
  assert.equal(env.at, storedAt, 'move back means unsaved live changes are baked into the checkpoint');
  assert.equal(env.ia.length, ITEM_SAVE_BYTES * 2);
  const item = decodeItemSave(Uint8Array.from(env.ia.match(/../g), (p) => Number.parseInt(p, 16)));
  assert.equal(item.collSwitch & 4, 4, 'ia carries collSwitch bit 2');
  assert.deepEqual([...item.itemSlots].sort((a, b) => a - b), [65, 66, 132], 'ia carries the stored bag + the granted key');
}, { timeout: 300000 });
