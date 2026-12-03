// Consolidated unit suite (11 source files): tests/unit/rop2/rop2-slices-s13-24-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { advanceAudio, initialAudioState, withBgmEnabled } from '../../../src/packs/rop2/core/audio.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { createMiniGame, KEY, POPUP, stepMiniGame } from '../../../src/packs/rop2/core/minigames/index.js';
import { valueToKey } from '../../../src/packs/rop2/core/minigames/timing.js';
import { createRoP2Options, cycleOption, ifChangeThenSave, synchOptions } from '../../../src/packs/rop2/core/options.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeItemSave, decodeOptionSave, decodeRunSave, encodeItemSave, encodeOptionSave, encodeRunSave, initSwitch } from '../../../src/packs/rop2/core/saves.js';
import { backgroundName, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/render/collection.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../../src/packs/rop2/render/menu.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../../../src/packs/rop2/render/text.js';
import { describeRoP2ConfirmDraw, describeRoP2ResReqDraw, rop2ConfirmInfoLines } from '../../../src/packs/rop2/render/title.js';
import { bgmSrc, sfxSrc } from '../../../src/packs/rop2/resources/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/ui/host/audio.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY, rop2KeyIntent } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/ui/secondary.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { drain, loadWorld, newSession } from '../../fixtures/rop2-routes/lib.mjs';
import { timedHost } from '../../helpers/rop2-s13-r4-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s14-r4-01-mini-chapter-prefix.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s14-r4-01-mini-chapter-prefix", async () => {
// Balance_drawTimer 0x66f20 -> SetPop 0x65bf8 -> chapter pause 0x43104:
// include this frame's prefix, then exclude button blits 0x674dc/0x6755c.
test('S14-R4-01: result banks the five-ms Render prefix at the chapter pause', () => {
  const e = timedHost({ bank: 9000, backgroundMs: 5, buttonMs: 2 });
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.equal(e.session.game.timer2.elapsedMs, 9055);
  assert.equal(e.state.timer.accumMs, 9055);
  assert.equal(e.now, 10057);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s14-r4-02-timing-settle-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s14-r4-02-timing-settle-clock", async () => {
// Timing_Render 0x665a4 draws the settled glyph before createNum 0x665d0.
// SetPop 0x65bf8/0x65c00 pauses chapter, then ctx (fresh read 0x64d18).
// The paused drawTimer 0x65db4..0x65dcc and 0x660a0 overwrite success
// with failure when the newly banked remaining time is under one second.
test('S14-R4-02: slot 8 final glyph uses the actual SetPop pause, then overwrites success', () => withStrictOriginalRoP2(() => {
  let state = createMiniGame(8, { nowMs: 0, rng: () => 0 });
  state = stepMiniGame(state, { type: 'key', key: KEY.OK, nowMs: 50 }).state;
  let keys = 0;
  const transitions = [];
  for (let now = 100; now <= 39050; now += 50) {
    if (state.pos < state.seqLen && (keys < 39 || now === 38950)) {
      state = stepMiniGame(state, { type: 'key', key: valueToKey(state.command[state.pos]), nowMs: now }).state;
      keys += 1;
    }
    state = stepMiniGame(state, { type: 'tick', nowMs: now }, {
      sampleNow: () => now === 39050 ? 39052 : now,
      onPopup: (_s, popup) => transitions.push(popup),
    }).state;
  }
  assert.equal(keys, 40, 'all eight commands were entered through production KeyProc');
  assert.equal(state.timer.accumMs, 39002);
  assert.equal(state.frameOps.find(op => 'secs' in op).secs, 0);
  assert.equal(state.popup, 'failure');
  assert.equal(state.sfxCount, 2, 'both changed SetPop calls request S_EFF_00');
  assert.deepEqual(transitions, ['success', 'failure']);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s15-r2-saves.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s15-r2-saves", async () => {
/** Surface S15 (round 2) — Pack-2 save, load, quick save and profile fixes.
 *
 *  Tests drive the production ?game=2 app (src/app.js) with shipped public/
 *  assets and assert the cited native ARM instructions directly from
 *  libroomofprey2.arm32.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);
const CONTENT = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8')));

const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
    this.texts = [];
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
  fillText(text) {
    this.texts.push(String(text));
  }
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

async function bootProductionRoP2(store, tag) {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tagName) => (tagName === 'canvas' ? new FakeCanvas() : new FakeElement(tagName)),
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
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };

  const { bootPack2 } = await import(`../../../src/packs/rop2/index.js?case=${encodeURIComponent(tag)}`);
  void bootPack2();
  let now = 1000;

  async function pump(n, stepMs = 50) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += stepMs;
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
    for (const fn of docListeners.get('keyup') ?? []) fn(ev);
  }

  function setHidden(hidden, gapMs = 0) {
    if (gapMs > 0) now += gapMs;
    doc.hidden = hidden;
    const realNow = Date.now;
    Date.now = () => now;
    try {
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    } finally {
      Date.now = realNow;
    }
  }

  async function pollFor(cond, label, stepMs = 50) {
    for (let guard = 0; guard < 300; guard += 1) {
      const val = cond();
      if (val) return val;
      await pump(1, stepMs);
    }
    throw new Error(`timed out waiting for ${label} (state=${canvas.dataset.rop2State} title=${canvas.dataset.rop2TitlePhase} err=${canvas.dataset.rop2SaveError ?? canvas.dataset.rop2HostError ?? ''})`);
  }

  function retire() {
    rafCallbacks.length = 0;
  }

  return { canvas, doc, pump, key, setHidden, pollFor, retire };
}

function seedScene125EndingStore(initialPlayTimeMs) {
  const seed = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(seed, { mapId: 125, rop2RoomId: 0 });
  Object.assign(seed.game, {
    clearCount: 1,
    playTimeMs: initialPlayTimeMs,
    rankTimeMs: 359999000,
    itemSlots: [65, 130],
    collSwitch: 1,
  });
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  const store = new Map();
  store.set(runKey, JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    version: 1,
    at: toHex(encodeRunSave(projectRoP2RunRecord(seed))),
    ia: toHex(encodeItemSave({ itemSlots: [65, 130], collSwitch: 1 })),
  }));
  store.set(ROP2_PACK.storage.profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat,
    version: 1,
    options: [1, 1, 1, 4, 0, 1, 0],
    endings: [0, 0, 0, 0],
  }));
  return { store, runKey };
}

async function continueToScene125PendingSave(app) {
  await app.pump(120, 50);
  for (let i = 0; i < 6 && app.canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    app.key('Enter');
    await app.pump(6, 50);
  }
  await app.pollFor(() => app.canvas.dataset.rop2TitlePhase === 'menu', 'title menu');
  app.key('Enter'); // Start (row 0)
  await app.pollFor(() => app.canvas.dataset.rop2TitlePhase === 'start', 'start menu');
  app.key('Enter'); // Continue (default row 1 when save exists)
  await app.pollFor(() => app.canvas.dataset.rop2TitlePhase === 'confirm', 'continue confirm');
  app.key('Enter'); // Yes -> load shipped scene 125
  await app.pump(4, 52);

  for (let i = 0; i < 60 && app.canvas.dataset.rop2CollectionSave !== 'pending'; i += 1) {
    app.key('#');
    await app.pump(1, 52);
  }
  assert.equal(app.canvas.dataset.rop2CollectionSave, 'pending', 'op70 opens QuikSave(1) pending modal');
}

/* -------------------------------------------------------------------------
 * S15-01: Opcode-70 collection saves charge play and rank time after the
 * save popup opens.
 *
 * Native proof:
 *  - EventMgr_setSwitch @0x3a964..0x3a97c: ending arm stops skip, sets ending
 *    bit, and tail-calls QuikSave_OnMsgOpen(1) (`b #0x45b08` @0x3a97c).
 *  - QuikSave_OnMsgOpen @0x45b08: calls GameFrame_PlaytimePause(1)
 *    (@0x45b44..0x45b48), folding `now - anchor` into `_lPlayTime`
 *    (@0x42fd4..0x42ff8), and installs the audio-only MainFrame_GameHideNotifySM /
 *    GameShowNotifySM callbacks (@0x45b70..0x45b90).
 *  - EventMgr_Render @0x3fb08: first frame under the popup sees paused flag
 *    and calls GameFrame_PlaytimePause(0) (@0x3fccc..0x3fcd0), which only
 *    re-anchors `anchor = now` (@0x42fc8..0x42fcc) without folding.
 *  - GameData_SaveEndSwitch @0x414d4: reads `_lPlayTime` directly (@0x415e0),
 *    clamps (@0x415f0..0x41604) and copies to `_lRankTime` when clearCnt==1
 *    (@0x41680..0x4168c) without calling PlaytimePause(1).
 * ------------------------------------------------------------------------- */
test('S15-01: op70 collection save persists the open-time play/rank word across 52 ms slices', () => withStrictOriginalRoP2(async () => {
  // Native instruction pins in libroomofprey2.arm32:
  assert.equal(u32(0x3a97c), 0xea002c61, 'EventMgr_setSwitch @0x3a97c: b QuikSave_OnMsgOpen');
  assert.equal(u32(0x45b44), 0xe3a00001, 'QuikSave_OnMsgOpen @0x45b44: mov r0, #1');
  assert.equal(u32(0x45b48), 0xebfff512, 'QuikSave_OnMsgOpen @0x45b48: bl GameFrame_PlaytimePause');
  assert.equal(u32(0x45b90), 0xeb00577a, 'QuikSave_OnMsgOpen @0x45b90: bl MainFrame_SetElementFunc (audio-only SM notify)');
  assert.equal(u32(0x42fc8), 0xeb00dae7, 'GameFrame_PlaytimePause(0) @0x42fc8: bl MC_knlCurrentTime (re-anchor only)');
  assert.equal(u32(0x42fd8), 0xe1c563d0, 'GameFrame_PlaytimePause(1) @0x42fd8: ldrd anchor to fold into _lPlayTime');
  assert.equal(u32(0x3fccc), 0xe3a00000, 'EventMgr_Render @0x3fccc: mov r0, #0');
  assert.equal(u32(0x3fcd0), 0xeb000cb0, 'EventMgr_Render @0x3fcd0: bl GameFrame_PlaytimePause');
  assert.equal(u32(0x415e0), 0xe1c700d0, 'GameData_SaveEndSwitch @0x415e0: ldrd _lPlayTime without folding');
  assert.equal(u32(0x4168c), 0xe1c300f0, 'GameData_SaveEndSwitch @0x4168c: strd _lRankTime := _lPlayTime (clearCnt==1)');

  // 19 admitted 52 ms slices (988 ms) run between Continue's first room paint
  // and shipped scene 125 chunk 0's op70(ending 25) @offset 296, so seeding
  // 998960 ms places the open-time folded _lPlayTime at 999948 ms (00:16:39).
  const initialPlayTimeMs = 999948 - 19 * 52;
  const { store, runKey } = seedScene125EndingStore(initialPlayTimeMs);
  const app = await bootProductionRoP2(store, 's15-01-normal-52ms');
  try {
    await continueToScene125PendingSave(app);
    await app.pollFor(() => app.canvas.dataset.rop2CollectionSave === 'saved', 'collection save flush (52 ms)', 52);
    await app.pollFor(() => app.canvas.dataset.rop2MenuLoadWhat === '5' && app.canvas.dataset.rop2TitlePhase === 'menu', 'op24 lw5 menu return', 52);

    const savedRun = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
    assert.equal(savedRun.playTimeMs, 999948, 'saved playTimeMs stays at open-time 999948 ms (not 1000052 ms)');
    assert.equal(savedRun.rankTimeMs, 999948, 'clearCount==1 rankTimeMs stays at 999948 ms');
    const lines = rop2ConfirmInfoLines(savedRun, CONTENT);
    assert.ok(lines?.[1]?.endsWith('00:16:39'), `load preview shows 00:16:39, got ${String(lines?.[1])}`);
  } finally {
    app.retire();
  }
}), { timeout: 120000 });

test('S15-01: op70 collection save ignores background hide duration before SaveEndSwitch', async () => {
  // MainFrame_ShowNotify @0x5c048 dispatches MainFrame_GameShowNotifySM (@0x5bfe8)
  // and restarts the 50 ms menu timer (@0x5c078); neither SM notify folds play time.
  assert.equal(u32(0x5c078), 0xeb0032e1, 'MainFrame_ShowNotify @0x5c078: bl MyTimer_setTimer');

  const initialPlayTimeMs = 999948 - 19 * 52;
  const { store, runKey } = seedScene125EndingStore(initialPlayTimeMs);
  const app = await bootProductionRoP2(store, 's15-01-hidden-10s');
  try {
    await continueToScene125PendingSave(app);
    app.setHidden(true);
    app.setHidden(false, 10000);
    await app.pollFor(() => app.canvas.dataset.rop2CollectionSave === 'saved', 'collection save flush after 10 s hide', 50);

    const savedRun = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
    assert.equal(savedRun.playTimeMs, 999948, '10 s hide + post-show 50 ms slices do not fold into persisted playTimeMs');
    assert.equal(savedRun.rankTimeMs, 999948, '10 s hide + post-show 50 ms slices do not fold into persisted rankTimeMs');
    const lines = rop2ConfirmInfoLines(savedRun, CONTENT);
    assert.ok(lines?.[1]?.endsWith('00:16:39'), `load preview still shows 00:16:39 after 10 s hide, got ${String(lines?.[1])}`);
  } finally {
    app.retire();
  }
}, { timeout: 120000 });

/* -------------------------------------------------------------------------
 * S15-V01: Reopening after the New Game deletion notice keeps the old
 * endings, bag and run state that the APK wipes/loads when Start finds no
 * "at" file.
 *
 * Native proof:
 *  - NewGame_selectNewGame @0x753bc: on "예" calls MX_sdRemove("at")
 *    (@0x75400), sets _isFileDelete=1, _iClearCnt=0 (@0x75430) and
 *    _isMustRead=1 (@0x75434) BEFORE showing '삭제되었습니다.' (@0x7543c),
 *    leaving "sob" and "ia" on storage without "at".
 *  - OptMenu_ReadFile @0x468c4: boot copies sob+7..10 into _switchEnd (@0x46938).
 *  - StartMenu_OnMsgOpen @0x7511c: while _isMustRead != 0, calls
 *    GameData_LoadForMainMenu (@0x751b8) and stores its 0/1 return in
 *    _isFileExist (@0x751c4).
 *  - GameData_LoadForMainMenu @0x40df4: reads "sob" into _switchEnd (@0x40e40),
 *    attempts MX_sdLoadData("at", 508) (@0x40e58); when < 0 (@0x40e60 blt
 *    0x41178), calls GameData_initSwitch (@0x41178, zeroing _switchEnd[0..3]
 *    and collection banks in RAM), zeroes _isFileExist (@0x41198, GOT+0x1c8 = 0x97fa7, preserving _iClearCnt), and jumps to
 *    @0x41134 GameData_LoadItemData (restoring stored "ia" bag + _switchColl
 *    via Item_setSaveData @0x40da8 / @0x40dc0), clearing _isMustRead (@0x41148)
 *    and returning 0.
 * ------------------------------------------------------------------------- */
test('S15-V01: reopening after New Game deletion notice wipes title endings in RAM and opens Collection at 0/30', async () => {
  assert.equal(u32(0x75400), 0xebfed98c, 'NewGame_selectNewGame @0x75400: bl MX_sdRemove("at")');
  assert.equal(u32(0x75430), 0xe5c54000, 'NewGame_selectNewGame @0x75430: strb #0, [_iClearCnt]');
  assert.equal(u32(0x75434), 0xe5cc3000, 'NewGame_selectNewGame @0x75434: strb #1, [_isMustRead]');
  assert.equal(u32(0x46938), 0xebff5b0b, 'OptMenu_ReadFile @0x46938: bl memcpy(_switchEnd, sob+7, 4)');
  assert.equal(u32(0x751b8), 0xebff2f0d, 'StartMenu_OnMsgOpen @0x751b8: bl GameData_LoadForMainMenu');
  assert.equal(u32(0x751c4), 0xe5c30000, 'StartMenu_OnMsgOpen @0x751c4: strb r0, [_isFileExist]');
  assert.equal(u32(0x40e58), 0xebffa96f, 'GameData_LoadForMainMenu @0x40e58: bl MX_sdLoadData("at")');
  assert.equal(u32(0x40e60), 0xba0000c4, 'GameData_LoadForMainMenu @0x40e60: blt 0x41178 (no "at")');
  assert.equal(u32(0x41178), 0xebfffd8f, 'GameData_LoadForMainMenu @0x41178: bl GameData_initSwitch');
  assert.equal(u32(0x41198), 0xe5c23000, 'GameData_LoadForMainMenu @0x41198: strb #0, [_isFileExist]');
  assert.equal(u32(0x4119c), 0xeaffffe4, 'GameData_LoadForMainMenu @0x4119c: b 0x41134');
  assert.equal(u32(0x41134), 0xebffff0a, 'GameData_LoadForMainMenu @0x41134: bl GameData_LoadItemData');
  assert.equal(u32(0x40da8), 0xeb005a9e, 'GameData_LoadItemData @0x40da8: bl Item_setSaveData');

  const seed = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(seed, { mapId: 125, rop2RoomId: 0 });
  Object.assign(seed.game, {
    clearCount: 1,
    playTimeMs: 600000,
    rankTimeMs: 600000,
    keywordBytes: [0xff],
    profileSwitchBytes: [0xff],
    itemSlots: [65, 130],
    collSwitch: 1,
  });
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  const sobKey = `${ROP2_PACK.storage.savePrefix}sob`;
  const options = [1, 1, 1, 4, 0, 1, 0];
  const ending25 = [0, 0, 0, 2]; // bit 25 = 1 << 1 in byte 3
  const store = new Map([
    [runKey, JSON.stringify({
      format: 'roomofprey2-native-save-v1',
      version: 1,
      at: toHex(encodeRunSave(projectRoP2RunRecord(seed))),
      ia: toHex(encodeItemSave({ itemSlots: [65, 130], collSwitch: 1 })),
    })],
    [sobKey, JSON.stringify({
      format: 'roomofprey2-native-option-v1',
      sob: toHex(encodeOptionSave({ options, endings: ending25, smsAgreeCount: 0 })),
    })],
    [ROP2_PACK.storage.profileKey, JSON.stringify({
      format: ROP2_PACK.storage.profileFormat,
      version: 1,
      options,
      endings: ending25,
    })],
  ]);

  // 1. First session: Start -> New Game -> 예 -> stop on '삭제되었습니다.' notice.
  const app1 = await bootProductionRoP2(store, 's15-v01-delete-notice');
  try {
    await app1.pump(120, 50);
    for (let i = 0; i < 6 && app1.canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      app1.key('Enter');
      await app1.pump(6, 50);
    }
    await app1.pollFor(() => app1.canvas.dataset.rop2TitlePhase === 'menu', 'app1 title menu');
    app1.key('Enter'); // Start (defaults to row 1 = Continue while "at" exists)
    await app1.pollFor(() => app1.canvas.dataset.rop2TitlePhase === 'start', 'app1 start menu');
    app1.key('ArrowUp'); // row 0 = New Game
    await app1.pump(2, 50);
    app1.key('Enter');
    await app1.pollFor(() => app1.canvas.dataset.rop2TitlePhase === 'confirm', 'app1 new game confirm');
    app1.key('ArrowLeft'); // cursor 1 (아니오) -> cursor 0 (예)
    await app1.pump(2, 50);
    app1.key('Enter'); // confirm:newGame:delete -> MX_sdRemove("at") + '삭제되었습니다.'
    await app1.pollFor(
      () => app1.canvas.dataset.rop2TitleEvent === 'confirm-newGame-delete'
        && (app1.canvas.dataset.rop2TitlePaint ?? '').includes('삭제되었습니다.'),
      'deletion notice painted',
    );

    const postDeleteEnv = JSON.parse(store.get(runKey));
    assert.equal(postDeleteEnv.at, '', '"at" zero-length tombstone kept on storage');
    assert.equal(typeof postDeleteEnv.ia, 'string', '"ia" kept on storage');
    assert.deepEqual(
      decodeOptionSave(fromHex(JSON.parse(store.get(sobKey)).sob)).endings,
      ending25,
      '"sob" still holds ending 25 on disk while notice stands',
    );
  } finally {
    app1.retire();
  }

  // 2. Second session: reopen app over the same storage, enter Start -> Collection -> Ending list.
  const app2 = await bootProductionRoP2(store, 's15-v01-reopen');
  try {
    await app2.pump(120, 50);
    for (let i = 0; i < 6 && app2.canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      app2.key('Enter');
      await app2.pump(6, 50);
    }
    await app2.pollFor(() => app2.canvas.dataset.rop2TitlePhase === 'menu', 'app2 title menu');
    app2.key('Enter'); // Start -> runs reloadTitleRun(rop2.session)
    await app2.pollFor(() => app2.canvas.dataset.rop2TitlePhase === 'start', 'app2 start menu');
    await app2.pump(1, 50);
    assert.equal(app2.canvas.dataset.rop2TitleSel, 'start:0', 'Start menu cursor begins on row 0 (New Game)');

    // _isFileExist == 0 -> Start cursor starts on row 0 (New Game), so ArrowUp wraps to row 3 (Collection).
    app2.key('ArrowUp');
    await app2.pump(2, 50);
    app2.key('Enter');
    await app2.pollFor(() => app2.canvas.dataset.rop2CollectionView === 'main', 'collection main view');
    app2.key('Enter'); // cursor 0 -> EndMenu (S=9)
    await app2.pollFor(() => app2.canvas.dataset.rop2CollectionView === 'endmenu', 'collection ending list');
    await app2.pump(2, 50);

    const paintRaw = app2.canvas.dataset.rop2CollectionPaint ?? '';
    assert.ok(
      paintRaw.includes('달성도 0/30'),
      `Collection ending list header must show 달성도 0/30, saw: ${paintRaw.slice(0, 300)}`,
    );
    const rows = JSON.parse(app2.canvas.dataset.rop2CollectionRows);
    assert.equal(rows.some((r) => r.open), false, 'no ending row remains open in RAM after LoadForMainMenu initSwitch');
    assert.equal(app2.canvas.dataset.rop2SaveError, undefined, 'reloadTitleRun succeeds without rop2SaveError');
  } finally {
    app2.retire();
  }
}, { timeout: 120000 });

test('S15-V01: reloadTitleRun on ia-only envelope restores ia bag, resets rank/switches, and drops wiped endings on next SaveEndSwitch', () => {
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  const sobKey = `${ROP2_PACK.storage.savePrefix}sob`;
  const options = [1, 1, 1, 4, 0, 1, 0];
  const ending25 = [0, 0, 0, 2];
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };

  function makeHarness() {
    const published = new Map();
    const session = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
    const profile = { options: [...options], endings: [...ending25] };
    session.profile = profile;
    Object.assign(session.game, {
      clearCount: 1,
      keywordBytes: [0xff, 0x0f],
      profileSwitchBytes: [0x7f],
      itemSlots: [],
      collSwitch: 0,
      timer2: { ...session.game.timer2, tickAlarmMinutes: 5, tickAlarmEventId: 9 },
    });
    const saves = createRoP2SavesAdapter({
      storage,
      publish: (k, v) => { published.set(k, String(v)); },
      session: {
        saveGameState: () => session.game,
        saveRunRecord: () => projectRoP2RunRecord(session),
        saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: session.game.collSwitch }),
        saveProfileState: () => profile,
      },
    });
    return { saves, session, profile, published };
  }

  // Seed full run + ia + sob, then run removeRunRecord() just like NewGame 예.
  const seedH = makeHarness();
  seedH.session.game.itemSlots = [65, 130];
  seedH.session.game.collSwitch = 1;
  assert.equal(seedH.saves.saveProfile(seedH.profile), true);
  assert.equal(seedH.saves.saveRun(), true);
  assert.equal(seedH.saves.removeRunRecord(), true);
  const iaOnlyRaw = store.get(runKey);
  const sobEnding25Raw = store.get(sobKey);

  // Fresh reopen -> StartMenu entry calls reloadTitleRun(session).
  const h1 = makeHarness();
  assert.equal(h1.saves.reloadTitleRun(h1.session), false, 'LoadForMainMenu returns 0 when "at" is absent');
  assert.equal(h1.published.has('rop2SaveError'), false, 'no rop2SaveError on valid ia-only envelope');
  assert.deepEqual(h1.profile.endings, [0, 0, 0, 0], 'initSwitch zeroes live _switchEnd[0..3]');
  assert.deepEqual(h1.session.game.keywordBytes, [], 'initSwitch wipes _switchKeyword');
  assert.deepEqual(h1.session.game.profileSwitchBytes, [], 'initSwitch wipes _switchProfile');
  assert.equal(h1.session.game.clearCount, 1, '@0x41198 writes _isFileExist (GOT+0x1c8 = 0x97fa7), preserving _iClearCnt');
  assert.equal(h1.session.game.rankTimeMs, 359999000, 'rankTimeMs re-initialised to 359999000');
  assert.equal(h1.session.game.timer2.tickAlarmMinutes, 0, 'tickAlarmMinutes reset to 0');
  assert.equal(h1.session.game.timer2.tickAlarmEventId, 0, 'tickAlarmEventId reset to 0');
  assert.deepEqual(h1.session.game.itemSlots, [65, 130], 'LoadItemData restores stored "ia" bag');
  assert.equal(h1.session.game.collSwitch, 1, 'LoadItemData restores _switchColl from "ia"');

  // Collection S=4 -> SaveGame (saveRun) preserves the restored "ia" bag instead of writing an empty bag.
  assert.equal(h1.saves.saveRun(), true);
  assert.deepEqual(
    decodeItemSave(fromHex(JSON.parse(store.get(runKey)).ia)),
    { itemSlots: [65, 130], collSwitch: 1 },
    'subsequent saveRun preserves restored "ia" bag and _switchColl',
  );

  // Reopen again from the same post-delete storage, then unlock ending 12 and run SaveEndSwitch:
  // only ending 12 is written to "sob" (ending 25 drops out), and rankTimeMs stays 359999000.
  store.set(runKey, iaOnlyRaw);
  store.set(sobKey, sobEnding25Raw);
  const h2 = makeHarness();
  assert.equal(h2.saves.reloadTitleRun(h2.session), false);
  assert.equal(h2.session.game.clearCount, 1, 'reloadTitleRun preserves _iClearCnt');
  h2.session.game.clearCount = 0; // simulate NewGame_selectNewGame @0x75430 having cleared _iClearCnt
  h2.profile.endings = [0, 16, 0, 0]; // ending 12 unlocked
  assert.equal(h2.saves.flushCollectionSave(h2.profile), true);
  assert.deepEqual(
    decodeOptionSave(fromHex(JSON.parse(store.get(sobKey)).sob)).endings,
    [0, 16, 0, 0],
    'SaveEndSwitch writes only newly unlocked ending 12 into "sob"',
  );
  assert.equal(
    decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at)).rankTimeMs,
    359999000,
    'SaveEndSwitch persists re-initialised 359999000 rankTimeMs when clearCount == 0',
  );

  // Fail-closed controls: foreign format or malformed "ia" still publishes rop2SaveError without wiping endings.
  store.set(runKey, JSON.stringify({ format: 'foreign-format' }));
  const hForeign = makeHarness();
  assert.equal(hForeign.saves.reloadTitleRun(hForeign.session), false);
  assert.equal(hForeign.published.has('rop2SaveError'), true, 'foreign envelope publishes rop2SaveError');
  assert.deepEqual(hForeign.profile.endings, ending25, 'foreign envelope fails closed without wiping endings');

  store.set(runKey, JSON.stringify({ format: 'roomofprey2-native-save-v1', ia: 'zzzz' }));
  const hBadIa = makeHarness();
  assert.equal(hBadIa.saves.reloadTitleRun(hBadIa.session), false);
  assert.equal(hBadIa.published.has('rop2SaveError'), true, 'malformed "ia" publishes rop2SaveError');
  assert.deepEqual(hBadIa.profile.endings, ending25, 'malformed "ia" fails closed without wiping endings');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s15-r3-quicksave-timer-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s15-r3-quicksave-timer-boundary", async () => {
/** Surface S15 (round 3) — S15-01: world quick save opened on a room timer
 *  alarm or expiry boundary must dispatch the room timer event on its first
 *  QuikSave_Render before any at/ia checkpoint write.
 *
 *  Native proof (libroomofprey2.arm32):
 *   - GameFrame_KeyProc @0x44d3c ('0' arm @0x44f68..0x44f7c, also reached via
 *     GameFrame_selectQuickMenu cell 4 @0x42d9c): calls GameFrame_TimerPause(1)
 *     @0x430c0 (folding now - start into G[0x20] elapsed @0x43100..0x4311c),
 *     GameFrame_PlaytimePause(1) @0x42f98, and QuikSave_OnMsgOpen(0) @0x45b08
 *     (_saveStep = 3 @0x45b20..0x45b28, MainFrame_ElementAt(..., QuikSave_Render, ...)).
 *   - QuikSave_Render @0x465e4: calls SysMenu_ProcessSave @0x465f0 -> @0x46514
 *     FIRST (step 3 -> 2 @0x465ac..0x465b4 with no GameData_SaveGame write), and
 *     for mode 0 (_iMiniMapMot == 0 @0x46600..0x46608) calls GameFrame_Render
 *     @0x46674 -> @0x45850, which calls GameFrame_drawTimer(0) @0x45880 -> @0x45108.
 *     After that call returns, 0x46678 branches unconditionally back to
 *     0x46614: the same render paints MenuFrame_drawPopupFrame_XYWH(0,177,240,40)
 *     @0x46648 and the 저장중 message @0x46650 even when the timer dispatch
 *     already installed EventMgr in MainFrame. EventMgr_Render paints the next
 *     scheduled frame only.
 *   - GameFrame_drawTimer @0x45108: paused branch @0x45124..0x4513c loads
 *     accumulated G[0x20] without resampling MC_knlCurrentTime (@0x457f8), tests
 *     strict alarm `remainMs < tickAlarmMinutes * 60000` (@0x4574c..0x457bc,
 *     equality skips at `bls #0x457c0` @0x45788) and unsigned `elapsedMs >= limitMs`
 *     expiry (@0x457c0..0x45834: sets event bit 44 @0x457dc, TimerOff @0x457e0,
 *     tail-calls EventMgr_checkAndDoEvent(-1, 13) @0x457f4).
 *   - EventMgr_checkAndDoEvent @0x3f938: runs EventMgr_checkEvent @0x3f95c and
 *     EventMgr_tickEvent @0x3f96c, then EventMgr_OnMsgEvent @0x3f980 -> @0x39b9c,
 *     replacing QuikSave_Render with EventMgr_Render (@0x39bec) before Frame 2's
 *     2 -> 1 GameData_SaveGame (@0x4659c -> @0x41750) can execute.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  for (const name of names) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  return found;
}

function drainSessionToIdle(session, maxSteps = 2000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard++ < maxSteps) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

/** Reach scene 24 or scene 26 through actual shipped script transitions:
 *  scene 24 entry (op28(10) -> 600000 ms, op29(8, 18) -> 8-min alarm)
 *  -> alarm (-1, 18) fn 41 -> scene 25 (op29(3, 18) -> 3-min alarm)
 *  -> alarm (-1, 18) -> scene 26 (alarms disarmed, 600000 ms clock retained). */
function reachShippedTimerScene(targetMapId) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);
  assert.equal(session.mapId, 24);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.tickAlarmMinutes, 8);
  assert.equal(session.game.timer2.tickAlarmEventId, 18);
  if (targetMapId === 24) return session;

  session.tick(120001);
  assert.equal(session.wait, 'screenFx', 'scene 24 alarm (-1, 18) enters fn 41 fade');
  drainSessionToIdle(session);
  assert.equal(session.mapId, 25);
  assert.equal(session.game.timer2.tickAlarmMinutes, 3);
  assert.equal(session.game.timer2.tickAlarmEventId, 18);
  session.pauseGameTimer(false);
  if (targetMapId === 25) return session;

  session.tick(300000); // 120001 + 300000 = 420001 -> remain 179999 < 180000
  assert.equal(session.wait, 'screenFx', 'scene 25 alarm (-1, 18) enters transition fade');
  drainSessionToIdle(session);
  assert.equal(session.mapId, 26);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.tickAlarmMinutes, -1);
  assert.equal(session.game.timer2.tickAlarmEventId, -1);
  session.pauseGameTimer(false);
  return session;
}

const HOST_FN_NAMES = [
  'rop2PublishWaitState',
  'rop2GameFrameOwnsKeys',
  'rop2PollRoomTimerAfterInput',
  'rop2GameFrameKeyProcFrame',
  'rop2GameFrameKeyArm',
  'rop2WorldTouchFrame',
  'rop2WorldTouchFrameHead',
  'publishRoP2SavePopup',
  'rop2WorldQuikSave',
  'rop2WorldSaveAdvance',
  'rop2WorldSaveModalInput',
  'rop2GameSlice',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function createProductionSliceHarness(session, { initialClock = 50000 } = {}) {
  let clock = initialClock;
  const store = new Map();
  const writeLog = [];
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      const s = String(v);
      store.set(k, s);
      writeLog.push({ key: k, value: s });
    },
    removeItem: (k) => { store.delete(k); },
  };
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: session.game.collSwitch }),
      saveProfileState: () => ({
        options: session.profile?.options ?? [1, 1, 1, 4, 0, 1, 0],
        endings: session.profile?.endings ?? [0, 0, 0, 0],
        smsAgreeCount: 0,
      }),
    },
    publish: () => {},
  });
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    playtimePaused: false,
    gameplayResumeAt: 0,
    menuLoading: null,
    menuLoadSeq: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    noteGameFrameSetElement: () => {},
    syncSceneFromVm: () => {},
  };
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_GF_DEFERRED_KEYS,
    rop2KeyIntent,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    hitTestRoP2IdleBottom,
    rop2SituOn: () => false,
    handleRoP2WorldTap: () => 'world:miss',
    rop2WorldCameraState: () => 0,
    rop2IdleCursorStep: () => 'spent',
    rop2IdlePressOk: () => Promise.resolve('ok'),
    rop2IdleCursorReset: () => 'spent',
    rop2OpenQuickMenu: () => 'spent',
    rop2IdleSituEvent: () => Promise.resolve('spent'),
    openRoP2NativeMenu: () => Promise.resolve(false),
    openRoP2ShortMenu: () => Promise.resolve('spent'),
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    rop2EventTouchFrameHead: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    paintRoP2Overlays: () => {},
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    runDigest: () => ({ mapId: session.mapId }),
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2WorldOkDue: false,
    rop2WorldNav: {
      mapId: session.mapId,
      cursor: { x: 120, y: 120, type: 0 },
      camera: { x: 0, y: 0 },
      hover: null,
      view: { showY: 36 },
    },
    rop2WorldNavPublished: `${session.mapId}:120:120:0:0`,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      saves,
      title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  const slice = async (dtMs = 50, extraWallBeforeAdvanceMs = 0) => {
    clock += dtMs;
    if (extraWallBeforeAdvanceMs > 0) {
      // Optionally advance wall Date.now() during slice to verify paused clocks
      // never resample MC_knlCurrentTime (@0x45124..0x4513c vs @0x457f8).
      const origSaveAdvance = sandbox.rop2WorldSaveAdvance;
      sandbox.rop2WorldSaveAdvance = () => {
        clock += extraWallBeforeAdvanceMs;
        return origSaveAdvance();
      };
      try {
        sandbox.rop2GameSlice(dtMs);
      } finally {
        sandbox.rop2WorldSaveAdvance = origSaveAdvance;
      }
    } else {
      sandbox.rop2GameSlice(dtMs);
    }
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
  };

  return {
    sandbox,
    canvas,
    keyLatch,
    saves,
    store,
    writeLog,
    pressKey0: () => {
      assert.equal(rop2GameFrameKeyPressed(keyLatch, 0x30, clock, clock), true, "GameFrame_KeyPressed('0') latches 0x30");
    },
    tapQuickSaveIcon: () => {
      // Bottom quick-menu cell 4 ('0' save icon, GameFrame_selectQuickMenu @0x42d9c):
      const cell0 = ROP2_HUD_DESCRIPTOR.idleZones.find((c) => String(c.key) === '0');
      assert.ok(cell0, "idle quick-menu zone for key '0' exists");
      const cx = Math.floor((cell0.x0 + cell0.x1) / 2);
      const cy = Math.floor((cell0.y0 + cell0.y1) / 2);
      assert.equal(rop2SetTouchPoint(keyLatch, cx, cy), true, 'MainFrame_setTouchPoint parks quick-save icon tap');
    },
    slice,
  };
}

/* -------------------------------------------------------------------------
 * 1. Native ARM32 instruction pins
 * ------------------------------------------------------------------------- */
test('S15-01 native ARM32 words: KeyProc pauses before QuikSave(0), QuikSave_Render steps 3->2 before GameFrame_Render->drawTimer(0), and paused drawTimer tests strict alarm and >= expiry', () => {
  // GameFrame_KeyProc '0' arm @0x44f68..0x44f7c:
  assert.equal(u32(0x44f68), 0xe3a00001, 'mov r0, #1 @0x44f68');
  assert.equal(u32(0x44f6c), 0xebfff853, 'bl GameFrame_TimerPause @0x44f6c');
  assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74');
  assert.equal(u32(0x44f78), 0xe3a00000, 'mov r0, #0 @0x44f78');
  assert.equal(u32(0x44f7c), 0xeb0002e1, 'bl QuikSave_OnMsgOpen @0x44f7c');

  // QuikSave_Render @0x465e4: SysMenu_ProcessSave @0x465f0 FIRST, then GameFrame_Render @0x46674:
  assert.equal(u32(0x465f0), 0xebffffc7, 'bl SysMenu_ProcessSave @0x465f0');
  assert.equal(u32(0x46604), 0xe3530000, 'cmp r3, #0 (_iMiniMapMot == 0) @0x46604');
  assert.equal(u32(0x46608), 0x0a000019, 'beq #0x46674 @0x46608');
  assert.equal(u32(0x46674), 0xebfffc75, 'bl GameFrame_Render @0x46674');

  // SysMenu_ProcessSave @0x46514: step 3 -> 2 returns with no GameData_SaveGame write:
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac');
  assert.equal(u32(0x465b0), 0xe5c23000, 'strb r3, [r2] @0x465b0');
  assert.equal(u32(0x465b4), 0xe8bd8070, 'pop {r4, r5, r6, pc} @0x465b4');

  // GameFrame_Render @0x45850 -> GameFrame_drawTimer(0) @0x45880:
  assert.equal(u32(0x4587c), 0xe3a00000, 'mov r0, #0 @0x4587c');
  assert.equal(u32(0x45880), 0xebfffe20, 'bl GameFrame_drawTimer @0x45880');

  // GameFrame_drawTimer @0x45108: paused branch @0x45124..0x4513c loads G[0x20] directly:
  assert.equal(u32(0x45124), 0xe5d43028, 'ldrb r3, [r4, #0x28] (paused) @0x45124');
  assert.equal(u32(0x45134), 0x0a0001af, 'beq #0x457f8 (running arm only) @0x45134');
  assert.equal(u32(0x45138), 0xe1c402d0, 'ldrd r0, r1, [r4, #0x20] (paused elapsed) @0x45138');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 (strict alarm < skips equality) @0x45788');
  assert.equal(u32(0x457dc), 0xebfff10c, 'bl GameData_setSwitchEvent(0x2c, 1) @0x457dc');
  assert.equal(u32(0x457e0), 0xebfff68f, 'bl GameFrame_TimerOff @0x457e0');
  assert.equal(u32(0x457f4), 0xeaffe84f, 'b EventMgr_checkAndDoEvent(-1, 13) @0x457f4');

  // EventMgr_checkAndDoEvent @0x3f938 -> EventMgr_OnMsgEvent @0x3f980:
  assert.equal(u32(0x3f95c), 0xebffff91, 'bl EventMgr_checkEvent @0x3f95c');
  assert.equal(u32(0x3f96c), 0xeb000024, 'bl EventMgr_tickEvent @0x3f96c');
  assert.equal(u32(0x3f980), 0xebffe885, 'bl EventMgr_OnMsgEvent @0x3f980');
});

/* -------------------------------------------------------------------------
 * 2. Six alarm / expiry boundary & control cases on shipped scenes 24 & 26
 * ------------------------------------------------------------------------- */
test('S15-01 scene 24 alarm boundary (elapsed 120001, 8-min alarm): quick save dispatches (-1, 18) on Frame 1 and writes zero checkpoints on Frame 2', async () => {
  for (const trigger of ['key', 'touch']) {
    const session = reachShippedTimerScene(24);
    session.game.timer2.elapsedMs = 119951;
    const h = createProductionSliceHarness(session);

    if (trigger === 'key') h.pressKey0();
    else h.tapQuickSaveIcon();

    // Frame 1: +50 ms -> elapsed 120001 (remain 479999 < 480000).
    // KeyProc pauses clock & opens QuikSave(0) (step 3); QuikSave_Render steps 3->2
    // with zero writes, then GameFrame_Render -> drawTimer(0) fires (-1, 18) and
    // transfers MainFrame ownership to EventMgr.
    await h.slice(50);
    assert.equal(session.game.timer2.elapsedMs, 120001, `${trigger}: folded 50 ms before TimerPause(1)`);
    assert.equal(session.game.timer2.paused, true, `${trigger}: chapter timer paused`);
    assert.equal(session.game.timer2.tickAlarmMinutes, -1, `${trigger}: alarm minutes disarmed`);
    assert.equal(session.game.timer2.tickAlarmEventId, -1, `${trigger}: alarm event disarmed`);
    assert.equal(session.wait, 'screenFx', `${trigger}: alarm (-1, 18) fn 41 entered screenFx on Frame 1`);
    assert.equal(h.canvas.dataset.rop2State, 'wait:screenFx', `${trigger}: EventMgr owns host surface`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 0, `${trigger}: QuikSave relinquished ownership`);
    // QuikSave_Render @0x46614..0x46650 returns from GameFrame_Render
    // @0x46678 and still paints the saving banner/message on this frame; only
    // the NEXT ProcessSave frame step drops it (and never writes).
    assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', `${trigger}: the trigger frame still holds the popup`);
    const triggerPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
    assert.equal(triggerPopup.step, 2, `${trigger}: the trigger frame's popup is still step 2`);
    assert.equal(triggerPopup.text, '저장중', `${trigger}: the trigger frame still paints 저장중`);
    assert.equal(h.writeLog.length, 0, `${trigger}: zero at/ia writes on Frame 1`);

    // Frame 2: EventMgr owns the frame; ProcessSave 2->1 write MUST NOT run.
    // The next ProcessSave frame step clears the held popup.
    await h.slice(50);
    assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', `${trigger}: the next frame drops the held popup`);
    assert.equal(h.writeLog.length, 0, `${trigger}: zero at/ia writes on Frame 2`);
    assert.equal(h.store.size, 0, `${trigger}: no checkpoint written to storage`);
  }
});

test('S15-01 scene 24 alarm controls (elapsed 120000 equality & 119999 before alarm): quick save does NOT fire alarm and writes checkpoint on Frame 2', async () => {
  for (const [startMs, targetMs, label] of [
    [119950, 120000, 'equality remain=480000 (bls @0x45788 skips)'],
    [119949, 119999, '1 ms before alarm remain=480001'],
  ]) {
    const session = reachShippedTimerScene(24);
    session.game.timer2.elapsedMs = startMs;
    const h = createProductionSliceHarness(session);

    h.pressKey0();
    await h.slice(50); // Frame 1: 3 -> 2
    assert.equal(session.game.timer2.elapsedMs, targetMs, label);
    assert.equal(session.wait, null, `${label}: room stays idle`);
    assert.equal(session.game.timer2.tickAlarmMinutes, 8, `${label}: 8-min alarm stays armed`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 2, `${label}: saving step 2 stands`);
    assert.equal(h.writeLog.length, 0, `${label}: no write on Frame 1`);

    await h.slice(50); // Frame 2: 2 -> 1 + GameData_SaveGame(0)
    assert.equal(h.sandbox.rop2WorldSaveStep, 1, `${label}: reaches completed step 1`);
    assert.equal(h.writeLog.length, 1, `${label}: writes at+ia checkpoint on Frame 2`);
    const saved = JSON.parse(h.store.get(h.saves.envelopeKeys.runKey));
    const dec = decodeRunSave(fromHex(saved.at));
    assert.equal(dec.mapId, 24, `${label}: saved scene 24`);
    assert.equal(dec.timerRemainingMs, 600000 - targetMs, `${label}: saved exact remaining ms`);
    assert.equal(dec.timerTickTime, 8, `${label}: saved armed 8-min alarm`);
  }
});

test('S15-01 scene 26 expiry boundaries (elapsed 600000 equality & 600050 past deadline): quick save dispatches (-1, 13) on Frame 1 and preserves prior checkpoint', async () => {
  for (const [startMs, sliceMs, label] of [
    [599950, 50, 'exact deadline elapsed=600000'],
    [599950, 100, 'past deadline elapsed=600050'],
  ]) {
    const session = reachShippedTimerScene(26);
    // Seed a valid earlier checkpoint (180000 ms remaining) in storage:
    session.game.timer2.elapsedMs = 420000;
    const h = createProductionSliceHarness(session);
    assert.equal(h.saves.saveRun(), true, 'seed prior checkpoint');
    assert.equal(h.writeLog.length, 1);
    const priorEnvelope = h.store.get(h.saves.envelopeKeys.runKey);

    // Advance to just before deadline and open world quick save across zero:
    session.game.timer2.elapsedMs = startMs;
    h.pressKey0();
    await h.slice(sliceMs); // Frame 1: crosses to 600000 / 600050

    const bit44 = Boolean(((session.game.eventBytes?.[5] ?? 0) >> 4) & 1);
    assert.equal(bit44, true, `${label}: expiry sets switch event bit 44 (@0x457dc)`);
    assert.equal(session.game.timer2.limitMs, 0, `${label}: GameFrame_TimerOff zeroes limitMs (@0x457e0)`);
    assert.equal(session.wait, 'screenFx', `${label}: scene 26 condition 13 fn 35 entered screenFx on Frame 1`);
    assert.equal(h.canvas.dataset.rop2State, 'wait:screenFx', `${label}: EventMgr owns host surface`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 0, `${label}: QuikSave relinquished ownership`);
    // The expiry dispatch happens inside GameFrame_Render (drawTimer
    // @0x457f4 -> checkAndDoEvent); QuikSave_Render still paints the held
    // 저장중 popup on this frame (@0x46614..0x46650) before EventMgr renders.
    assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', `${label}: the trigger frame still holds the popup`);
    const triggerPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
    assert.equal(triggerPopup.step, 2, `${label}: the trigger frame's popup is still step 2`);
    assert.equal(triggerPopup.text, '저장중', `${label}: the trigger frame still paints 저장중`);
    assert.equal(h.writeLog.length, 1, `${label}: no checkpoint write on Frame 1`);

    await h.slice(50); // Frame 2: EventMgr ticks timeout script; no 2->1 save write
    assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', `${label}: the next frame drops the held popup`);
    assert.equal(h.writeLog.length, 1, `${label}: no checkpoint write on Frame 2`);
    assert.equal(h.store.get(h.saves.envelopeKeys.runKey), priorEnvelope,
      `${label}: prior checkpoint is NOT overwritten with zero remaining time`);
  }
});

test('S15-01 scene 26 1ms-before-deadline control (elapsed 599999): paused drawTimer ignores live wall drift and writes 1ms checkpoint on Frame 2', async () => {
  const session = reachShippedTimerScene(26);
  session.game.timer2.elapsedMs = 599949;
  const h = createProductionSliceHarness(session);

  h.pressKey0();
  // Advance wall clock by an extra +25 ms before rop2WorldSaveAdvance runs:
  // native paused branch @0x45124..0x4513c uses G[0x20] = 599999 directly and
  // NEVER calls MC_knlCurrentTime (@0x457f8), so 599999 < 600000 must NOT expire.
  await h.slice(50, 25);
  assert.equal(session.game.timer2.elapsedMs, 599999);
  assert.equal(session.game.timer2.limitMs, 600000, '1 ms remaining does not expire despite wall drift while paused');
  assert.equal(session.wait, null, 'room stays idle');
  assert.equal(h.sandbox.rop2WorldSaveStep, 2, 'saving step 2 stands');
  assert.equal(h.writeLog.length, 0, 'no write on Frame 1');

  await h.slice(50, 25); // Frame 2: 2 -> 1 + GameData_SaveGame(0)
  assert.equal(h.sandbox.rop2WorldSaveStep, 1, 'completed step 1');
  assert.equal(h.writeLog.length, 1, 'writes checkpoint on Frame 2');
  const saved = JSON.parse(h.store.get(h.saves.envelopeKeys.runKey));
  const dec = decodeRunSave(fromHex(saved.at));
  assert.equal(dec.mapId, 26);
  assert.equal(dec.timerRemainingMs, 1, 'checkpoint records 1 ms remaining');
});

/* -------------------------------------------------------------------------
 * 3. Full ?game=2 app.js boot + Continue integration test
 * ------------------------------------------------------------------------- */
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
  getImageData(_x, _y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = id === 'rop2-notebook-panel';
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

/** Boot the production ?game=2 app from a seeded Continue checkpoint and drive
 *  the title / start / continue / confirm flow to the first room-idle frame.
 *  `store` must already hold the encoded run + profile records. */
async function bootContinueApp({ tag, store }) {
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  const writes = { run: 0 };
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (elTag) => (elTag === 'canvas' ? new FakeCanvas() : new FakeElement(elTag)),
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
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (k === runKey) writes.run += 1;
      store.set(k, String(v));
    },
    removeItem: (k) => { store.delete(k); },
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
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_v) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };

  let now = 1000;
  const origDateNow = Date.now;
  Date.now = () => now;
  const pump = async (n, stepMs = 50) => {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += stepMs;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  };
  const sendKey = (k, { release = true } = {}) => {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    if (release) {
      for (const fn of docListeners.get('keyup') ?? []) fn(ev);
    }
  };
  const restore = () => {
    rafCallbacks.length = 0;
    Date.now = origDateNow;
  };

  try {
    const { bootPack2 } = await import(`../../../src/packs/rop2/index.js?case=${encodeURIComponent(tag)}`);
    void bootPack2();
    await pump(130, 50);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      sendKey('Enter');
      await pump(5, 50);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu', 'reached title menu');
    sendKey('Enter'); // Start
    for (let i = 0; i < 20 && canvas.dataset.rop2TitlePhase !== 'start'; i += 1) await pump(1, 50);
    sendKey('Enter'); // Continue (default row when save exists)
    for (let i = 0; i < 20 && canvas.dataset.rop2TitlePhase !== 'confirm'; i += 1) await pump(1, 50);
    sendKey('Enter'); // Confirm Yes

    // Drain the entry fade until the first room-idle frame:
    for (let i = 0; i < 200 && canvas.dataset.rop2State !== 'idle'; i += 1) {
      await pump(1, 50);
    }
    assert.equal(canvas.dataset.rop2State, 'idle', 'Continue reached the first room-idle frame');
  } catch (error) {
    restore();
    throw error;
  }
  return { canvas, store, writes, pump, sendKey, runKey, restore };
}

function seedContinueStore({ seed, elapsedMs, runKey, profileKey }) {
  seed.game.timer2.elapsedMs = elapsedMs;
  const store = new Map();
  store.set(runKey, JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    version: 1,
    at: toHex(encodeRunSave(projectRoP2RunRecord(seed))),
    ia: toHex(encodeItemSave({ itemSlots: seed.game.itemSlots, collSwitch: seed.game.collSwitch })),
  }));
  store.set(profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat,
    version: 1,
    options: [1, 1, 1, 4, 0, 1, 0],
    endings: [0, 0, 0, 0],
  }));
  return store;
}

test('S15-01 full app.js ?game=2 Continue integration: pressing 0 on the final 50ms of scene 26 dispatches timeout without overwriting the saved checkpoint', async () => {
  // Seed 100 ms remaining in scene 26 (two 50 ms idle frames after entry fade):
  const seed = reachShippedTimerScene(26);
  const store = seedContinueStore({
    seed,
    elapsedMs: 600000 - 100,
    runKey: `${ROP2_PACK.storage.savePrefix}at`,
    profileKey: ROP2_PACK.storage.profileKey,
  });
  const app = await bootContinueApp({ tag: 's15-01-continue-scene26', store });
  const { canvas, pump, sendKey, writes, runKey } = app;

  try {
    // First idle slice after Continue unpauses TimerPause(0) (~0 ms charged);
    // next 50 ms idle slice leaves 50 ms remaining; press '0' so the following
    // 50 ms slice crosses 100 -> 0 while opening QuikSave(0):
    await pump(1, 50); // GameFrame_Process TimerPause(0) resume frame (0 -> 0)
    await pump(1, 50); // 50 ms accrued -> 50 ms remaining
    assert.equal(canvas.dataset.rop2State, 'idle', 'still idle with 50 ms remaining');

    sendKey('0', { release: false }); // hold '0' into next GameFrame_KeyProc
    await pump(1, 50); // +50 ms -> elapsed == limit (100 ms); KeyProc '0' + QuikSave_Render Frame 1
    sendKey('0', { release: true });

    assert.equal(canvas.dataset.rop2State, 'wait:screenFx', 'timeout (-1, 13) took ownership on Frame 1');
    // QuikSave_Render @0x46614..0x46650 returns from GameFrame_Render
    // @0x46678 after EventMgr_OnMsgEvent @0x39b9c installed the next owner and
    // still paints the saving banner (MenuFrame_drawPopupFrame_XYWH
    // @0x46648 0,177,240,40) and its 저장중 message (@0x46650). EventMgr's
    // render presentation waits for the next scheduled frame.
    assert.ok(canvas.dataset.rop2WorldSavePaint,
      'APK QuikSave_Render @0x46614..0x46650 still paints the saving popup on the trigger frame after GameFrame_Render returns');
    assert.notEqual(canvas.dataset.rop2WorldSave, 'idle', 'the trigger frame keeps the step-2 saving popup');
    const heldPopup = JSON.parse(canvas.dataset.rop2WorldSave);
    assert.equal(heldPopup.step, 2, 'the trigger frame keeps the step-2 saving popup');
    assert.equal(heldPopup.text, '저장중', 'the trigger frame paints the saving message');
    const painted = JSON.parse(canvas.dataset.rop2WorldSavePaint);
    assert.deepEqual(painted.geom, { x: 0, y: 177, w: 240, h: 40 },
      'QuikSave_Render @0x46648 painted the 240x40 banner on the trigger frame');
    assert.equal(painted.id, 14, 'the painted popup is T_SYS 14 (저장중)');
    assert.equal(writes.run, 0, 'no save write on Frame 1');

    // Pump additional frames: Frame 2+ must advance EventMgr, never writing at+ia:
    await pump(3, 50);
    assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'the next frame drops the held popup');
    assert.equal(writes.run, 0, 'zero checkpoint writes across Frame 2+');
    const finalSaved = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
    assert.equal(finalSaved.timerRemainingMs, 100, 'pre-existing 100 ms checkpoint preserved intact');
  } finally {
    app.restore();
  }
});

/** S15-01-RF2: the alarm-trigger frame is still QuikSave_Render's own render.
 *  QuikSave_Render @0x465e4 calls GameFrame_Render @0x46674 in mode 0, whose
 *  chrome calls @0x4585c/0x45860/0x45864/0x45874 and drawTimer(0) @0x45880
 *  paint the room under the GameFrame owner BEFORE drawTimer's alarm dispatch
 *  @0x457b0. 0x46678 then returns into the banner @0x46648 and 저장중 message
 *  @0x46650. No EventMgr_Render @0x3fb08 runs on this frame, so a room repaint
 *  queued by the trigger frame must keep the GameFrame owner and the digits. */
function defineAlarmFrameTest({ scene, remainingMs, seedElapsedMs, alarmLabel }) {
  test(`S15-01-RF2 full app.js ?game=2 Continue scene ${scene}: quick save on the ${alarmLabel} alarm boundary keeps the GameFrame chrome and timer digits on the trigger frame`, async () => {
    const seed = reachShippedTimerScene(scene);
    const store = seedContinueStore({
      seed,
      elapsedMs: seedElapsedMs,
      runKey: `${ROP2_PACK.storage.savePrefix}at`,
      profileKey: ROP2_PACK.storage.profileKey,
    });
    const app = await bootContinueApp({ tag: `s15-01-rf2-scene${scene}`, store });
    const { canvas, pump, sendKey, writes, runKey } = app;

    try {
      // First idle slice after Continue unpauses TimerPause(0) (~0 ms charged);
      // the second charges one 50 ms frame, leaving the alarm 50 ms away.
      await pump(1, 50);
      await pump(1, 50);
      assert.equal(canvas.dataset.rop2State, 'idle', `scene ${scene} is idle before the quick save`);
      const idleBand = canvas.dataset.rop2Band;
      assert.ok(idleBand, 'the idle GameFrame published its band before the quick save');
      const idleBandObj = JSON.parse(idleBand);
      assert.equal(idleBandObj.owner, 'idle', 'the idle GameFrame owns the band before the quick save');

      // Clear the paint audits so every observation below belongs to the
      // QuikSave trigger frame alone.
      delete canvas.dataset.rop2TimerHud;
      delete canvas.dataset.rop2RoomPaint;
      delete canvas.dataset.rop2WorldSavePaint;

      sendKey('0', { release: false }); // GameFrame_KeyProc '0' arm @0x44e9c
      await pump(1, 50); // +50 ms crosses the strict alarm (<) in drawTimer
      sendKey('0', { release: true });

      assert.equal(canvas.dataset.rop2State, 'wait:screenFx',
        `scene ${scene}: the alarm function's blocking fade owns the NEXT frame`);
      // drawTimer @0x45164..0x4573c paints the digits before the dispatch
      // @0x457b0 and the active QuikSave_Render still owns this frame.
      assert.ok(canvas.dataset.rop2TimerHud,
        `scene ${scene}: APK GameFrame_drawTimer @0x45164..0x4573c must still paint timer digits on the alarm-trigger QuikSave frame`);
      assert.ok(Number(canvas.dataset.rop2TimerHud) > 0,
        `scene ${scene}: the trigger frame painted at least one timer digit`);
      assert.ok(canvas.dataset.rop2RoomPaint,
        `scene ${scene}: the queued room repaint of the trigger frame ran`);
      assert.deepEqual(JSON.parse(canvas.dataset.rop2Band), idleBandObj,
        `scene ${scene}: APK GameFrame_Render @0x4585c..0x45880 keeps the GameFrame chrome (band/icons/label) on the timer-dispatch frame`);
      assert.ok(canvas.dataset.rop2WorldSavePaint,
        `scene ${scene}: QuikSave_Render @0x46648 still paints the saving banner on the trigger frame`);
      const popup = JSON.parse(canvas.dataset.rop2WorldSave);
      assert.equal(popup.step, 2, `scene ${scene}: the trigger frame keeps the step-2 saving popup`);
      assert.equal(popup.text, '저장중', `scene ${scene}: the trigger frame paints 저장중`);
      assert.equal(writes.run, 0, `scene ${scene}: no checkpoint write on the trigger frame`);

      // S15-01-RF3: Map_drawMap @0x45858/0x5f6e4 draws the visible cursor before
      // drawTimer dispatch; QuikSave_Render mode 0 returns into the banner
      // without a second map draw or erasing the framebuffer. The held trigger
      // repaint must retain the painted cursor.
      assert.ok(canvas.dataset.rop2Cursor,
        `scene ${scene}: Map_drawMap paints the visible cursor before timer dispatch; held trigger repaint keeps it`);
      const triggerCursor = JSON.parse(canvas.dataset.rop2Cursor);
      assert.ok(triggerCursor && triggerCursor.parts > 0,
        `scene ${scene}: held trigger frame must have a painted cursor with parts`);

      await pump(3, 50);
      assert.equal(canvas.dataset.rop2WorldSave, 'idle', `scene ${scene}: the next ProcessSave frame drops the held popup`);
      assert.equal(writes.run, 0, `scene ${scene}: zero checkpoint writes after the dispatch`);
      const finalSaved = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
      assert.equal(finalSaved.timerRemainingMs, remainingMs,
        `scene ${scene}: the pre-existing checkpoint is preserved`);
      // The scheduled EventMgr frame hides the cursor (Cursor_setShow(0) @0x39bac takes effect on next render).
      assert.equal(JSON.parse(canvas.dataset.rop2Cursor), null,
        `scene ${scene}: the next EventMgr frame hides the cursor`);
    } finally {
      app.restore();
    }
  });
}
defineAlarmFrameTest({ scene: 24, remainingMs: 480099, seedElapsedMs: 119901, alarmLabel: '8-min' });
defineAlarmFrameTest({ scene: 25, remainingMs: 180099, seedElapsedMs: 419901, alarmLabel: '3-min' });
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s15-save-load-profile.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s15-save-load-profile", async () => {
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);

/* -------------------------------------------------------------------------
 * S15-05: New game retains the old collection character roster
 * GameData_initSwitch @0x407bc resets profile switches and endings,
 * but never clears _switchListUpChar (0xa145c).
 * ------------------------------------------------------------------------- */
test('S15-05 original bug: GameData_initSwitch clears profile/endings but retains character roster', () => {
  // GameData_initSwitch @0x407bc:
  // 0x407d0-0x40964: clears char, select, event, npc, door, passChar, situ,
  // profile (0x4080c), endings (0x408d0), but never touches _switchListUpChar (0xa145c).
  assert.equal(u32(0x407bc), 0xe92d4070, 'push {r4, r5, r6, lr} @0x407bc (GameData_initSwitch)');

  const state = {
    charBytes: [1, 2],
    keywordBytes: [1, 2],
    profileSwitchBytes: [1, 2, 3],
    listUpCharBytes: [1, 2, 1], // character roster from previous runs
    selectBytes: [1],
    eventBytes: [1],
    npcBytes: [1],
    doorBytes: [1],
    passCharBytes: [1],
    situBytes: [1],
    eachMapSituBytes: [1, 2, 3, 4, 5, 6, 7],
    doorSwitchBytes: [1],
    npcSwitches: { 0: 1 },
    showHero: 1,
    keywordAccessStatus: [1, 1, 1, 1],
  };
  const profile = { endings: [1, 2, 3, 4] };

  initSwitch(state, profile, { policy: STRICT_ORIGINAL_ROP2_POLICY });

  assert.deepEqual(state.profileSwitchBytes, [], 'profile switches are wiped');
  assert.deepEqual(profile.endings, [0, 0, 0, 0], 'endings are wiped');
  assert.deepEqual(state.listUpCharBytes, [1, 2, 1], 'ORIGINAL-BUG: character roster survives initSwitch');
});

/* -------------------------------------------------------------------------
 * S15-08: New-game deletion notice draws OK with the wrong button colors
 * NewGame_Render @0x75650:
 * 0x75a20 mov r5, #1; 0x75a3c str r5, [sp, #4]; 0x75a40 bl #0x62e60
 * MenuFrame_drawMenuSelRect @0x62e60: selected=1 uses body 0x444738, edge 0xe1bd76.
 * ------------------------------------------------------------------------- */
test('S15-08: New-game deletion notice draws single OK button with selected: true', () => {
  // NewGame_Render deletion branch passes selected=1 @0x75a20:
  assert.equal(u32(0x75a20), 0xe3a05001, 'mov r5, #1 @0x75a20 (selected = 1)');
  assert.equal(u32(0x75a3c), 0xe58d5004, 'str r5, [sp, #4] @0x75a3c');
  assert.equal(u32(0x75a40), 0xebffb506, 'bl MenuFrame_drawMenuSelRect @0x75a40');

  const plan = describeRoP2ConfirmDraw({
    sel: 0,
    bodyText: '삭제되었습니다.',
    deleteNotice: true,
    rowLabels: ['OK'],
  });

  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rects.length, 1, 'sole OK button');
  assert.equal(rects[0].selected, true, 'deletion notice OK button is selected (body #444738, edge #e1bd76)');
  assert.equal(rects[0].x, 120);
  assert.equal(rects[0].y, 275);
  assert.equal(rects[0].w, 66);
  assert.equal(rects[0].h, 16);
});

/* -------------------------------------------------------------------------
 * S15-13: Restart save acknowledgement omits the APK's first-frame grey text
 * ResReQ_Render @0x74a34:
 * 0x74bfc last HF_SetColor sets 0x4c4c4c (No button unselected color);
 * 0x74cf8 draws T_MAINM[36] '저장했습니다.' without HF_SetColor on state 1;
 * 0x74d2c restores white for OK button, so frame 1+ is white.
 * ------------------------------------------------------------------------- */
test('S15-13 reproduce original: restart save notice body is #4c4c4c on frame 0, #ffffff on frame 1+', () => withStrictOriginalRoP2(() => {
  // ResReQ_Render @0x74a34:
  assert.equal(u32(0x74a34), 0xe92d4ff0, 'push {r4, r5, r6, r7, r8, sb, sl, fp, lr} @0x74a34 (ResReQ_Render)');

  const frame0 = describeRoP2ResReqDraw({
    resState: 1,
    isRestart: 1,
    bodyText: '저장했습니다.',
    labels: ['OK'],
    frame: 0,
  });
  const bodyText0 = frame0.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  const okText0 = frame0.draws.find((d) => d.kind === 'text' && d.text === 'OK');
  assert.ok(bodyText0 && okText0);
  assert.equal(bodyText0.color, '#4c4c4c', 'ORIGINAL-BUG: first completed frame inherits unselected grey #4c4c4c');
  assert.equal(okText0.color, '#ffffff', 'OK label is white');

  const frame1 = describeRoP2ResReqDraw({
    resState: 1,
    isRestart: 1,
    bodyText: '저장했습니다.',
    labels: ['OK'],
    frame: 1,
  });
  const bodyText1 = frame1.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.ok(bodyText1);
  assert.equal(bodyText1.color, '#ffffff', 'subsequent frames draw body in white #ffffff');
}));

/* -------------------------------------------------------------------------
 * S15-18: Keyword icons remain highlighted while category tabs own focus
 * KeywordMenu_drawBg @0x59d58 (0x59f80..0x59f88): when _keyWordTab != 0,
 * branches to 0x59f10, passing selection=0 and gridFocus=0.
 * KeywordMenu_drawIcon @0x59b18:
 * Tab-focus branch 0x59b70..0x59bd4 chooses CMENU 14 for nonzero switch;
 * 0x59c04..0x59c2c chooses badge 10 for state 2.
 * ------------------------------------------------------------------------- */
test('S15-18: Keyword icons and badges dim to CMENU 14/10 while category tabs own focus', () => {
  // KeywordMenu_drawIcon @0x59b18 tab-focus branch:
  assert.equal(u32(0x59b88), 0xe3530000, 'cmp r3, #0 @0x59b88 (check gridFocus)');
  assert.equal(u32(0x59bc4), 0xe3a0100e, 'mov r1, #0xe @0x59bc4 (CMENU 14 for tab focus)');
  assert.equal(u32(0x59c1c), 0x03a0100a, 'moveq r1, #0xa @0x59c1c (CMENU 10 badge for tab focus)');

  const raw = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
  const content = loadRoP2Content(raw);

  // When gridFocus is false (tabs own focus):
  const tabFocusPlan = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 0,
    cat: 0,
    gridFocus: false,
    content,
    kwSwitch: () => 2,
    heading: '키워드',
    openTotal: 10,
  });

  const tabIcons = tabFocusPlan.draws.filter((d) => d.kind === 'kw-icon');
  const tabBadges = tabFocusPlan.draws.filter((d) => d.kind === 'kw-badge');
  const tabCursors = tabFocusPlan.draws.filter((d) => d.kind === 'kw-cursor');

  assert.ok(tabIcons.length > 0);
  assert.equal(tabIcons[0].child, 14, 'acquired keyword cell dims to CMENU 14 while tabs own focus');
  assert.equal(tabBadges[0].child, 10, 'unread badge dims to CMENU 10 while tabs own focus');
  assert.equal(tabCursors.length, 0, 'no grid cursor while tabs own focus');

  // When gridFocus is true (grid owns focus):
  const gridFocusPlan = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 0,
    cat: 0,
    gridFocus: true,
    content,
    kwSwitch: () => 2,
    heading: '키워드',
    openTotal: 10,
  });

  const gridIcons = gridFocusPlan.draws.filter((d) => d.kind === 'kw-icon');
  const gridBadges = gridFocusPlan.draws.filter((d) => d.kind === 'kw-badge');
  const gridCursors = gridFocusPlan.draws.filter((d) => d.kind === 'kw-cursor');

  assert.equal(gridIcons[0].child, 15, 'selected cell uses CMENU 15 when grid owns focus');
  assert.equal(gridBadges[0].child, 9, 'selected cell uses CMENU 9 badge when grid owns focus');
  assert.equal(gridCursors.length, 1, 'cursor displayed when grid owns focus');
});

/* -------------------------------------------------------------------------
 * S15-V02: World quick save erases the busy popup on its first saving frame
 * SysMenu_ProcessSave @0x46514:
 * 0x4652c cmp r3, #3; 0x46530 beq 0x465ac
 * 0x465ac mov r3, #2; 0x465b0 strb r3, [r2]; 0x465b4 pop {r4,r5,r6,pc}
 * Step 3 -> 2 stores 2 and returns without touching popup; T_SYS 14 stands.
 * ------------------------------------------------------------------------- */
test('S15-V02: world quicksave preserves busy popup (id 14) during step 2 saving frame', () => {
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c (step 3 check)');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac (store step 2)');
  assert.equal(u32(0x465b0), 0xe5c23000, 'strb r3, [r2] @0x465b0');

  const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const fnIdx = appSrc.indexOf('function rop2WorldSaveAdvance()');
  const fnEnd = appSrc.indexOf('function rop2WorldSaveModalInput()', fnIdx);
  assert.ok(fnIdx > 0 && fnEnd > fnIdx);
  const fnCode = appSrc.slice(fnIdx, fnEnd);

  const canvas = {
    dataset: {
      rop2WorldSave: JSON.stringify({ step: 3, bank: 't/T_SYS', id: 14, text: '저장중', dismiss: false }),
    },
  };
  const sandbox = {
    saveFlowTick,
    rop2Host: { saves: { saveRun: () => true } },
    canvas,
    runDigest: () => ({}),
    publishRoP2SavePopup: (p) => {
      if (p.closePopup) canvas.dataset.rop2WorldSave = 'idle';
      else canvas.dataset.rop2WorldSave = JSON.stringify({ step: sandbox.rop2WorldSaveStep, id: p.id });
    },
  };
  const script = 'var rop2WorldSaveStep = 3;\n' + fnCode + '\nthis.advance = rop2WorldSaveAdvance;\nthis.getStep = () => rop2WorldSaveStep;';
  vm.runInNewContext(script, sandbox);
  sandbox.advance();

  assert.equal(sandbox.getStep(), 2, 'stepped from 3 to 2');
  const cur = JSON.parse(canvas.dataset.rop2WorldSave);
  assert.equal(cur.id, 14, 'step 2 must retain busy popup T_SYS 14 (저장중)');
  assert.equal(cur.step, 2, 'dataset updated with step 2');
});

/* -------------------------------------------------------------------------
 * S24-01: Quicksave completion popup disappears while its invisible modal keeps swallowing input
 * SysMenu_ProcessSave @0x46514:
 * 0x46528 ldrsb r3, [r2]; 0x46534 cmp r3, #2; 0x4653c pop {r4,r5,r6,pc} (step 1 returns immediately)
 * QuikSave_Render @0x465e4: draws popup (0x46648) and text (0x46650) every frame until ack.
 * ------------------------------------------------------------------------- */
test('S24-01: world quicksave preserves completion popup (id 15) on subsequent frames until ack', () => {
  // SysMenu_ProcessSave returns immediately for step 1 without clearing popup:
  assert.equal(u32(0x46534), 0xe3530002, 'cmp r3, #2 @0x46534');
  assert.equal(u32(0x4653c), 0xe8bd8070, 'pop {r4, r5, r6, pc} @0x4653c');

  const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const fnIdx = appSrc.indexOf('function rop2WorldSaveAdvance()');
  const fnEnd = appSrc.indexOf('function rop2WorldSaveModalInput()', fnIdx);
  const fnCode = appSrc.slice(fnIdx, fnEnd);

  const canvas = {
    dataset: {
      rop2WorldSave: JSON.stringify({ step: 1, bank: 't/T_SYS', id: 15, text: '저장완료', dismiss: true }),
    },
  };
  const sandbox = {
    saveFlowTick,
    rop2Host: { saves: { saveRun: () => true } },
    canvas,
    runDigest: () => ({}),
    publishRoP2SavePopup: (p) => {
      if (p.closePopup) canvas.dataset.rop2WorldSave = 'idle';
      else canvas.dataset.rop2WorldSave = JSON.stringify({ step: sandbox.rop2WorldSaveStep, id: p.id });
    },
  };
  const script = 'var rop2WorldSaveStep = 1;\n' + fnCode + '\nthis.advance = rop2WorldSaveAdvance;\nthis.getStep = () => rop2WorldSaveStep;';
  vm.runInNewContext(script, sandbox);

  // Advance frame while still in step 1 (before user ack):
  sandbox.advance();

  assert.equal(sandbox.getStep(), 1, 'remains in step 1 waiting for ack');
  const cur = JSON.parse(canvas.dataset.rop2WorldSave);
  assert.equal(cur.id, 15, 'completion popup T_SYS 15 (저장완료) must be preserved on subsequent ticks');
  assert.equal(cur.step, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-01-sfx-volume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-01-sfx-volume", async () => {
/** S16-01 — Rapid sound-option toggles leave older overlapping voices at their
 *  previous gain because the APK's AudioBridge remembers only one SoundClip.streamId
 *  per loaded sample.
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - OptMenu_keyLR @0x46970: row 0 toggles 1-v (@0x469c0-0x469c8), calls
 *    OptMenu_setValue(0, v) @0x469cc -> SM_SetVolume(v*20) @0x7137c ->
 *    SetEffectVolume @0x71338 (0x71350-0x7136c: MC_mdaClipSetVolume(_pEffectClip[0],
 *    level*20) -> AndroidService::setSoundVolume), then tail-branches to
 *    SM_PlayMenu @0x469e4 -> PlayLoadedEffect(0, 0) @0x714f8.
 *  - AudioBridge.call("setSoundVolume") DEX @0x3b7d4 -> applySoundVolume @0x3c1d4:
 *    iterates sounds.values(), reads ONE SoundClip.streamId (@0x3c226) per loaded
 *    clip and calls SoundPool.setVolume(streamId, g, g) (@0x3c236).
 *  - AudioBridge.playSound DEX @0x3c480: overwrites SoundClip.streamId (@0x3c4c0)
 *    on every play, orphaning earlier still-playing instances of the same effect.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));

function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

test('S16-01 native words: OptMenu_keyLR @0x46970 toggles row 0, calls setValue, then SM_PlayMenu', () => {
  assert.equal(u32(0x469c0), 0xe2711001, 'rsbs r1, r1, #1 @0x469c0');
  assert.equal(u32(0x469cc), 0xebffff6d, 'bl OptMenu_setValue @0x469cc');
  assert.equal(u32(0x469e4), 0xea00aadd, 'b SM_PlayMenu @0x469e4');
});

test('S16-01 options reducer + audio adapter: rapid row-0 toggles update only the latest stream per effect id', () => {
  function runPresses(pressCount) {
    const sfxPlayers = [];
    const adapter = createRoP2AudioAdapter({
      policy: STRICT_ORIGINAL_ROP2_POLICY,
      createPlayer: (src) => {
        const el = {
          src,
          loop: false,
          volume: 1,
          onended: null,
          onerror: null,
          play() { return undefined; },
          pause() {},
        };
        if (src === sfxSrc(0)) sfxPlayers.push(el);
        return el;
      },
    });
    adapter.mount();
    let opt = synchOptions(createRoP2Options()); // default row 0 = 1 (ON)
    adapter.handle({ type: 'options', row: 0, value: opt.values[0] });

    for (let i = 0; i < pressCount; i += 1) {
      const next = cycleOption(opt, 0, 'right');
      opt = next.state;
      for (const intent of next.intents) {
        if (intent.type === 'masterVolume') {
          adapter.handle({ type: 'options', row: 0, value: intent.level / 20 });
        }
      }
      for (const fb of next.feedback) {
        if (fb.type === 'menuSfx') {
          adapter.handle({ type: 'cue', cue: 'optionsLR' });
        }
      }
    }

    const gains = sfxPlayers.map((p) => p.volume);
    adapter.unmount();
    return gains;
  }

  // 3 rapid presses from ON -> OFF, ON, OFF: press 2 raises stream 1 to 1 and
  // spawns stream 2 (orphaning stream 1); press 3 mutes stream 2 and spawns stream 3 at 0.
  assert.deepEqual(runPresses(3), [1, 0, 0], 'three overlapping row-0 toggles leave [1, 0, 0]');
  // 4 rapid presses -> OFF, ON, OFF, ON: stream 2 stays orphaned at 0 while stream 3 is raised to 1.
  assert.deepEqual(runPresses(4), [1, 0, 1, 1], 'four overlapping row-0 toggles leave [1, 0, 1, 1]');

  // Distinct loaded clips each hold their own SoundClip.streamId in sounds.values():
  const byClip = [];
  const adapter = createRoP2AudioAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    createPlayer: (src) => {
      const el = { src, loop: false, volume: 1, onended: null, onerror: null, play() {}, pause() {} };
      byClip.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 }); // clip 0 stream A (gain 1)
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 }); // clip 0 stream B (gain 1, orphans A)
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 3 }); // clip 3 stream C (gain 1)
  adapter.handle({ type: 'options', row: 0, value: 0 }); // mute: updates latest of clip 0 (B) and clip 3 (C), not A
  assert.deepEqual(byClip.map((p) => p.volume), [1, 0, 0], 'mute updates latest stream of each clip id only');
  adapter.unmount();
});

test('S16-01 production app.js title Options: three rapid row-0 presses leave overlapping S_EFF_00 gains [1, 0, 0]', { timeout: 120000 }, async () => {
  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2&patchMode=strict-original', href: 'http://127.0.0.1/?game=2&patchMode=strict-original' };
    globalThis.document = {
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
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => content };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.loop = false;
        this.volume = 1;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { return Promise.resolve(); }
    };

    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=5");
    void bootPack2();
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };

    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');

    // Move to row 1 (Options) and open Title Options
    for (let i = 0; i < 12 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    for (let i = 0; i < 20 && canvas.dataset.rop2OptOverlay !== 'open'; i += 1) {
      await pump(1);
    }
    assert.equal(canvas.dataset.rop2OptOverlay, 'open');

    const sfx0Url = sfxSrc(0);
    const beforeCount = audioPlayers.filter((p) => p.src === sfx0Url).length;

    // Three rapid row-0 toggles within S_EFF_00's 470.2 ms lifetime (onended has not fired)
    key('ArrowRight');
    key('ArrowRight');
    key('ArrowRight');

    const clicks = audioPlayers.filter((p) => p.src === sfx0Url).slice(beforeCount);
    assert.equal(clicks.length, 3, 'three row-0 toggles spawn three effect-0 players');
    assert.deepEqual(clicks.map((p) => p.volume), [1, 0, 0],
      'second play orphans stream 1 at gain 1, third toggle mutes only stream 2 and spawns stream 3 at 0');
  } finally {
    Date.now = origNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-02-title-options-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-02-title-options-bgm", async () => {
/** S16-02 — Re-enabling BGM in title Options restores the APK latched room track
 *  on CLR (main menu plays the stale in-game track), whereas NetManage exit-root
 *  goes through NetMenu_clearKey -> MenuFrame_OnMsgOpen(1) and plays track 0.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - OptMenu_OnMsgOpen @0x46d60: @0x46db8-0x46dc0 latches _iRealBg := _iBgIdx
 *    before res_freeBGMSound @0x46dc4; LoadBGMSound @0x717d0 returns early while
 *    _isOnOffBg == 0, keeping _iBgIdx stale across room/main-menu loads.
 *  - OptMenu_KeyPressed @0x47804 (CLR -16 -> @0x4799c): when _bInGame == 0,
 *    calls MenuFrame_OnMsgOpen(0) @0x47a20 (SM_loadBgSoundClip(0) @0x63bbc) and
 *    branches back @0x47a24 -> @0x479bc: SM_loadBgSoundClip(sext(_iRealBg))
 *    @0x479c8 + SM_PlayBg(1) @0x479d8 -> plays _iBgIdx = _iRealBg looped.
 *  - NetMenu_clearKey @0x6c910: tail-branches to MenuFrame_OnMsgOpen(1) @0x6c918
 *    without reloading _iRealBg, so NetManage exit-root plays menu track 0.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));

function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

test('S16-02 native words: OptMenu_OnMsgOpen @0x46dc0, OptMenu_KeyPressed @0x47a20->@0x479bc, NetMenu_clearKey @0x6c918', () => {
  assert.equal(u32(0x46dc0), 0xe5c32000, 'strb r2, [r3] (_iRealBg := _iBgIdx) @0x46dc0');
  assert.equal(u32(0x46dc4), 0xeb00a9c4, 'bl res_freeBGMSound @0x46dc4');
  assert.equal(u32(0x47a20), 0xeb007062, 'bl MenuFrame_OnMsgOpen @0x47a20');
  assert.equal(u32(0x47a24), 0xeaffffe4, 'b 0x479bc @0x47a24');
  assert.equal(u32(0x479c8), 0xeb00a7ab, 'bl SM_loadBgSoundClip @0x479c8');
  assert.equal(u32(0x479d8), 0xea00a70e, 'b SM_PlayBg @0x479d8');
  assert.equal(u32(0x63bbc), 0xeb00372e, 'bl SM_loadBgSoundClip(0) @0x63bbc');
  assert.equal(u32(0x6c918), 0xeaffdca4, 'b MenuFrame_OnMsgOpen @0x6c918');
});

test('S16-02 audio reducer + adapter: out-of-game options CLR restores latched room track over MenuFrame load 0', () => {
  const bgmPlays = [];
  const adapter = createRoP2AudioAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    createPlayer: (src) => {
      const el = {
        src,
        loop: false,
        volume: 1,
        onended: null,
        onerror: null,
        play() {},
        pause() {},
      };
      bgmPlays.push(el);
      return el;
    },
  });
  adapter.mount();

  // Room with BGM 1 -> in-game Options -> BGM OFF -> CLR -> quit to main menu -> Title Options -> BGM ON -> CLR
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(adapter.status().bgmId, 1);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  adapter.setBgmEnabled(false);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'clear' });
  adapter.handle({ type: 'title', phase: 'exit' });
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().policy.loadedBgmIdx, 1, 'LoadBGMSound(0) returns early while BGM is OFF');

  const countBeforeTitleOpt = bgmPlays.length;
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().policy.optionsRealBgIdx, 1, '_iRealBg latches stale room track 1');
  adapter.setBgmEnabled(true);
  const clrIntents = adapter.handle({ type: 'menu', menu: 'options', phase: 'clear', inGame: false });

  assert.deepEqual(clrIntents, [{ play: 'bgm', id: 1, loop: 1 }], 'out-of-game CLR emits a single play intent for _iRealBg=1');
  assert.equal(bgmPlays.length - countBeforeTitleOpt, 1, 'only one BGM player is created on CLR (no transient track 0 start)');
  assert.equal(bgmPlays.at(-1).src, bgmSrc(1));
  assert.equal(bgmPlays.at(-1).loop, true);
  assert.equal(adapter.status().bgmId, 1);

  // If Title Options was closed via 'close' + 'menu/main/open' (old port path),
  // it would instead play track 0; verify out-of-game 'clear' plays track 1
  // even when preceded by no in-game 'clear' helper:
  let s1 = initialAudioState();
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  s1 = advanceAudio(s1, { type: 'map', music: 1 }, strict).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'open' }, strict).state;
  s1 = withBgmEnabled(s1, false);
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'clear' }, strict).state;
  s1 = advanceAudio(s1, { type: 'title', phase: 'exit' }, strict).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'main', phase: 'open' }, strict).state;
  s1 = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'open' }, strict).state;
  s1 = withBgmEnabled(s1, true);
  const s1Clr = advanceAudio(s1, { type: 'menu', menu: 'options', phase: 'clear', inGame: false }, strict);
  assert.deepEqual(s1Clr.intents, [{ play: 'bgm', id: 1, loop: 1 }]);

  // Subsequent timerCB CheckPlayBGM ticks keep track 1 playing without restarting
  assert.deepEqual(adapter.handle({ type: 'bgmCheck' }), []);
  assert.equal(adapter.status().bgmId, 1);

  // Edge case: if _iRealBg was -1 (unsigned > 15), SM_loadBgSoundClip(-1) @0x479c8
  // fails cmp r5,#0xf without freeing the track-0 clip loaded by MenuFrame_OnMsgOpen(0),
  // so SM_PlayBg(1) plays track 0.
  let s = withBgmEnabled({ ...initialAudioState(), loadedBgmIdx: -1 }, true);
  s = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'open' }).state;
  const fallback = advanceAudio(s, { type: 'menu', menu: 'options', phase: 'clear', inGame: false });
  assert.deepEqual(fallback.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(fallback.state.loadedBgmIdx, 0);

  adapter.unmount();
});

test('S16-02 production app.js: room BGM 1 -> in-game BGM OFF -> quit -> Title Options BGM ON -> CLR plays track 1, NetManage exit-root plays track 0', { timeout: 180000 }, async () => {
  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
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

  // Seed a checkpoint at map 1 (header.music === 1) with switch 20 set so entry idles immediately
  const seedSession = new RoP2GameSession({ gamePack: ROP2_PACK, maps: [], sprites: [] });
  Object.assign(seedSession, { mapId: 1, rop2RoomId: 1 });
  Object.assign(seedSession.game, {
    clearCount: 0,
    heroChar: 0,
    teamIdx: 0,
    eventBytes: [0, 0, 16], // event switch 20 (0x14) set
    itemSlots: [],
    collSwitch: 0,
  });
  const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
  const storedAt = toHex(encodeRunSave(projectRoP2RunRecord(seedSession)));
  const storedIa = toHex(encodeItemSave({ itemSlots: [], collSwitch: 0 }));
  store.set(`${ROP2_PACK.storage.savePrefix}at`, JSON.stringify({
    format: 'roomofprey2-native-save-v1', version: 1, at: storedAt, ia: storedIa,
  }));

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2&patchMode=strict-original', href: 'http://127.0.0.1/?game=2&patchMode=strict-original' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => content };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.loop = false;
        this.volume = 1;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { return Promise.resolve(); }
    };

    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=6");
    void bootPack2();
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const poll = async (cond, label) => {
      for (let i = 0; i < 300; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} state=${canvas.dataset.rop2State} menu=${canvas.dataset.rop2Menu} opt=${canvas.dataset.rop2OptOverlay} bgm=${canvas.dataset.rop2AudioBgm})`);
    };

    // Boot -> Title -> Main Menu -> Start -> Continue -> Yes -> Room 1 (BGM 1)
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    await pump(4);
    key('Enter'); // Continue (default row 1 when save exists)
    await poll(() => canvas.dataset.rop2TitlePhase === 'confirm', 'continue confirm');
    key('Enter'); // Yes
    await poll(() => Boolean(canvas.dataset.rop2RunRestored), 'run start');

    for (let i = 0; i < 200; i += 1) {
      const st = canvas.dataset.rop2State ?? '';
      if (st && st !== 'title' && !st.startsWith('wait:')) break;
      if (st === 'wait:dialogue' || st === 'wait:select' || st === 'wait:popup') key('Enter');
      await pump(2);
    }
    await pump(2); // let rop2GameSlice drain the scene-entry audio effect
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1', 'room 1 plays BGM 1');

    // Open in-game notebook -> tab 4 (Options) -> row 1 (BGM) OFF -> CLR -> tab 5 (System) -> Quit -> Yes
    key('Escape');
    await poll(() => canvas.dataset.rop2Menu === 'open', 'in-game menu open');
    for (let i = 0; i < 8 && canvas.dataset.rop2MenuTab !== '4'; i += 1) {
      key('ArrowRight');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2MenuTab, '4');
    key('Enter');
    await pump(4);
    key('ArrowDown'); // row 1 = 배경음
    await pump(2);
    key('ArrowRight'); // toggle BGM OFF
    await pump(2);
    key('Escape'); // CLR out of OptMenu leaf back to GameMenu overview
    await pump(4);
    key('ArrowRight'); // tab 5 = 시스템
    await pump(2);
    assert.equal(canvas.dataset.rop2MenuTab, '5');
    key('Enter');
    await pump(4);
    for (let i = 0; i < 6 && canvas.dataset.rop2MenuSel !== '3'; i += 1) {
      key('ArrowDown');
      await pump(2);
    }
    key('Enter'); // 타이틀로
    await pump(4);
    key('ArrowLeft'); // 예
    await pump(2);
    key('Enter');
    await poll(() => canvas.dataset.rop2State === 'title' && canvas.dataset.rop2TitlePhase === 'menu', 'returned to main menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'main menu stays silent while BGM is OFF');

    // Open Title Options (menu row 1) -> row 1 (배경음) ON -> CLR
    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open', 'title options open');
    key('ArrowDown'); // row 1 = 배경음
    await pump(1);
    key('ArrowRight'); // toggle BGM ON (plays S_EFF_00 click)
    await pump(1);

    const bgmPlayersBeforeClr = audioPlayers.filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1)).length;
    key('Escape'); // CLR on Title Options
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'title options closed by CLR');

    const newBgmPlayers = audioPlayers
      .filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1))
      .slice(bgmPlayersBeforeClr);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1', 'CLR on Title Options plays latched room track 1 on main menu');
    assert.deepEqual(newBgmPlayers.map((p) => p.src), [bgmSrc(1)], 'single BGM player created for track 1 (track 0 never started)');
    assert.equal(newBgmPlayers[0].loop, true);

    // Subsequent main-menu ticks preserve track 1 without restarting
    await pump(6);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:1');
    assert.equal(
      audioPlayers.filter((p) => p.src === bgmSrc(0) || p.src === bgmSrc(1)).length,
      bgmPlayersBeforeClr + 1,
      'subsequent main-menu frames do not restart or replace track 1',
    );

    // Contrast: NetManage exit-root (NetMenu_clearKey @0x6c910 -> MenuFrame_OnMsgOpen(1)) resets to track 0
    store.delete(`${ROP2_PACK.storage.savePrefix}at`); // without KGData, state 4 OK enters state 6
    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key(Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]) < 1 ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open', 'title options re-opened');
    for (let i = 0; i < 7; i += 1) key('ArrowDown'); // row 7 = 데이터 관리
    await pump(2);
    key('Enter');
    await pump(2);
    key('1'); // state 4 -> 6 (no KGData)
    await pump(2);
    key('Escape'); // state 6 CLR -> NetMenu_clearKey @0x6c910 -> MenuFrame_OnMsgOpen(1) (exit-root)
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'netmanage exit-root');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'MenuFrame_OnMsgOpen(1) @0x63bb8..0x63bd0 loads track 0 silently until MenuFrame_Render');
    await pump(1);
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0', 'NetManage exit-root plays main-menu track 0 on MenuFrame_Render @0x63fac');
  } finally {
    Date.now = origNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-03-show-bgm-defer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-03-show-bgm-defer", async () => {
/** S16-03 — Title and main-menu music restarts on the first timer callback after
 *  ShowNotify instead of synchronously inside ShowNotify.
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - MainFrame_HideNotify @0x5c0a8: tail `b Stop` @0x5c0f4 -> StopBgmSound @0x71484
 *    stops and releases the MediaPlayer (AudioBridge.stopMusic DEX @0x3bf2c) while
 *    keeping _pBgmClip loaded and _iBgIdx = 0 retained.
 *  - MainFrame_ShowNotify @0x5c048: Title_ShowNotify @0x3808c only clears MainFrame+0x58
 *    (@0x38098) and MenuFrame_SetElementFunc @0x633c4 installs MainFrame_Null @0x5b884;
 *    MyTimer_setTimer @0x5c078 arms the next timer tick and tail ResumeSound @0x5c094
 *    -> AudioBridge.resumeMusic DEX @0x3beac returns -1 for the null musicPlayer.
 *  - timerCB @0x68c60: first callback after show runs Title_Render @0x387dc /
 *    CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c -> PlayBgmSound @0x71900,
 *    creating and starting the fresh MediaPlayer.
 *  - Contrast: in-game owners (GameFrame_ShowNotify @0x43138, MainFrame_GameShowNotifySM
 *    @0x5bfe8, MainFrame_ShowNotifySM @0x5c014) call SM_PlayBg(1) synchronously inside
 *    ShowNotify.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));

function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

test('S16-03 native words: MainFrame_HideNotify @0x5c0f4, ShowNotify @0x5c078/@0x5c094, Title_ShowNotify @0x38098, timerCB @0x68cb4', () => {
  assert.equal(u32(0x5c0f4), 0xea0054fd, 'b Stop @0x5c0f4');
  assert.equal(u32(0x5c078), 0xeb0032e1, 'bl MyTimer_setTimer @0x5c078');
  assert.equal(u32(0x5c094), 0xea005473, 'b ResumeSound @0x5c094');
  assert.equal(u32(0x38098), 0xe5c03058, 'strb r3, [r0, #0x58] @0x38098');
  assert.equal(u32(0x68cb4), 0xeb00232b, 'bl CheckPlayBGM @0x68cb4');
  assert.equal(u32(0x71900), 0xebffff1a, 'bl PlayBgmSound @0x71900');
});

test('S16-03 adapter + owner resolution: Title and MenuFrame defer BGM replay to first bgmCheck; in-game owners replay inside resume()', () => {
  for (const phase of ['title', 'menu']) {
    const expectedOwner = phase === 'title' ? 'Title' : 'MenuFrame';
    const mockTitle = { status: () => ({ mounted: true, phase }) };

    const players = [];
    const adapter = createRoP2AudioAdapter({
      inGame: () => false,
      elementOwner: () => resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2Title: mockTitle }),
      createPlayer: (src) => {
        const el = {
          src,
          initialSrc: src,
          loop: false,
          volume: 1,
          plays: 0,
          pauseCount: 0,
          onended: null,
          onerror: null,
          play() { this.plays += 1; },
          pause() { this.pauseCount += 1; },
        };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    if (phase === 'title') adapter.handle({ type: 'title', phase: 'enter' });
    else {
      adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
      adapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
    }
    assert.equal(players.length, 1);

    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    assert.equal(players.length, 1, `${expectedOwner}: resume() does not create/play BGM synchronously inside ShowNotify`);
    assert.equal(
      resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2Title: mockTitle }),
      expectedOwner,
    );
    assert.equal(adapter.status().bgmId, 0, `${expectedOwner}: retained BGM id 0 survives ShowNotify`);

    // First timerCB CheckPlayBGM starts a fresh player from offset 0
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, `${expectedOwner}: first bgmCheck creates and plays the fresh BGM player`);
    assert.equal(players[1].initialSrc, bgmSrc(0));
    assert.equal(players[1].loop, true);
    assert.equal(players[1].plays, 1);

    // Subsequent bgmCheck ticks do not duplicate playback
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2);

    // Stopping BGM (e.g. entering Options or leaving Title) before bgmCheck cancels deferred replay
    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    adapter.handle({ type: 'title', phase: 'exit' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, `${expectedOwner}: stopping BGM before first bgmCheck cancels deferred replay`);
    assert.equal(adapter.status().bgmId, null);

    adapter.unmount();
  }

  // Contrast: in-game owners call SM_PlayBg(1) synchronously inside ShowNotify
  for (const owner of ['GameFrame', 'EventMgr', 'GameMenu', 'MiniGame']) {
    const players = [];
    const adapter = createRoP2AudioAdapter({
      inGame: () => true,
      elementOwner: () => owner,
      createPlayer: (src) => {
        const el = { src, loop: false, plays: 0, play() { this.plays += 1; }, pause() {} };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    adapter.handle({ type: 'map', music: 2 });
    assert.equal(players.length, 1);
    adapter.suspend();
    adapter.resume();
    assert.equal(players.length, 2, `${owner}: replays synchronously inside resume()`);
    assert.equal(players[1].src, bgmSrc(2));
    assert.equal(players[1].plays, 1);
    adapter.unmount();
  }
});

test('S16-03 production app.js: visibility show on Title and Main Menu stays silent until the first resumed timer slice', { timeout: 120000 }, async () => {
  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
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

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => content };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.initialSrc = src;
        this.loop = false;
        this.volume = 1;
        this.plays = 0;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { this.plays += 1; return Promise.resolve(); }
    };

    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=7");
    void bootPack2();
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const fireVisibility = (hidden) => {
      doc.hidden = hidden;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    };
    const bgm0Players = () => audioPlayers.filter((p) => p.initialSrc === bgmSrc(0));

    // 1. Reach Title phase (BGM 0 playing)
    await pump(160);
    assert.equal(canvas.dataset.rop2TitlePhase, 'title');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');

    const titleBgmBefore = bgm0Players().length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(
      bgm0Players().length,
      titleBgmBefore,
      'Title: rop2OnAppShow does not create/play BGM 0 synchronously inside visibilitychange',
    );
    await pump(2); // first admitted timer slice after show runs bgmCheck
    assert.equal(
      bgm0Players().length,
      titleBgmBefore + 1,
      'Title: first timer callback after show creates and starts fresh BGM 0 player',
    );
    assert.equal(bgm0Players().at(-1).plays, 1);

    // 2. Advance to Main Menu (MenuFrame, BGM 0 playing)
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');

    const menuBgmBefore = bgm0Players().length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(
      bgm0Players().length,
      menuBgmBefore,
      'MenuFrame: rop2OnAppShow does not create/play BGM 0 synchronously inside visibilitychange',
    );
    await pump(2);
    assert.equal(
      bgm0Players().length,
      menuBgmBefore + 1,
      'MenuFrame: first timer callback after show creates and starts fresh BGM 0 player',
    );
    assert.equal(bgm0Players().at(-1).plays, 1);
  } finally {
    Date.now = origNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-r3-01-menu-open-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-r3-01-menu-open-bgm-hold", async () => {
/** S16-01 (Round 3): Returning to the main menu retains an already-playing BGM
 *  across MenuFrame_OnMsgOpen AND across intervening hide/show/stop/free calls
 *  until playback of a replacement handle starts (e.g. MenuFrame_Render).
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - MenuFrame_OnMsgOpen @0x63bb0: calls SM_loadBgSoundClip(0) @0x63bb8-0x63bbc
 *    and clears MainFrame+0x58 = 0 @0x63bd0 without calling StopBgmSound,
 *    FreeBGMSound, or SM_PlayBg. MenuFrame_SetElementFunc @0x633c4 installs
 *    MainFrame_Null @0x5b884 as hide/show callbacks.
 *  - SM_loadBgSoundClip @0x7187c: tails directly to LoadBGMSound @0x717a0
 *    (not res_loadBGMSound @0x71880). LoadBGMSound allocates a new handle B via
 *    MC_mdaClipCreate @0x717fc, overwrites _pBgmClip @0x7180c, and stores
 *    _currentBgmClipIdx @0x71850 and _iBgIdx @0x71858. DEX AudioBridge.putMusic
 *    @0x3bca4 (@0x3bcb8-0x3bcc4) releases musicPlayer only when putMusic's
 *    handle equals playingMusicHandle, so the older handle A stays audible.
 *  - MainFrame_HideNotify @0x5c0a8 tails at @0x5c0f4 to Stop @0x714f0 ->
 *    StopBgmSound @0x71484, passing only _pBgmClip (handle B) to MC_mdaStop
 *    @0x71498-0x714a4 -> DEX AudioBridge.stopMusic(J) @0x3bf2c. At @0x3bf34-0x3bf40,
 *    stopMusic compares playingMusicHandle (A) with B and returns -1 at @0x3bf52
 *    without stopping or releasing A. FreeBGMSound @0x7141c-0x71428 ->
 *    AudioBridge.freeMusic(J) @0x3baa0-0x3baa8 and MainFrame_ShowNotify @0x5c094 ->
 *    ResumeSound @0x7127c-0x71288 -> AudioBridge.resumeMusic(J) @0x3beb4-0x3bec0
 *    likewise ignore handle B when playingMusicHandle is A.
 *  - MenuFrame_Render @0x63e24: tests MainFrame+0x58 @0x63e2c-0x63e40, calls
 *    SM_PlayBg(1) @0x63fac-0x63fb0, and sets MainFrame+0x58 = 1 @0x63fbc.
 *    DEX AudioBridge.playMusic @0x3bbe4 (@0x3bc0e-0x3bc3c) sees B != A,
 *    calls releaseMusicPlayer() @0x3bc3c (stopping A), and starts B from 0.
 *  - Reachability: Title -> MenuFrame -> StartMenu -> Collection -> CharMenu
 *    (@0x744b0, no registration-count gate), hide/show + two CheckPlayBGM frames
 *    (CharMenu_OnMsgOpen @0x2fabc ungated MainFrame_ShowNotifySM @0x5c014 starts
 *    BGM 0 on handle A), then CLR (@0x2fcf0) -> CLR (@0x752c4) -> CLR (@0x75110)
 *    back to MenuFrame_OnMsgOpen between scheduled callbacks.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

function sliceVarDeclarator(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${src.slice(found.start, found.end)};`;
}

function makeEmptyCatalogContent() {
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
  return {
    ...content,
    keywordById: new Map((content.keywords ?? []).map((r) => [r.id, r])),
    charById: new Map((content.chars ?? []).map((r) => [r.id, r])),
    profileById: new Map((content.profiles ?? []).map((r) => [r.id, r])),
    itemById: new Map((content.items ?? []).map((r) => [r.id, r])),
    roomTitleByMap: new Map((content.roomTitles ?? []).map((r) => [r.mapId ?? r.id, r])),
  };
}

test('S16-01 native words: MenuFrame_OnMsgOpen @0x63bbc -> SM_loadBgSoundClip @0x7187c -> LoadBGMSound @0x717a0 (no stop/free)', () => {
  assert.equal(u32(0x63bb8), 0xe3a00000, 'mov r0, #0 @0x63bb8');
  assert.equal(u32(0x63bbc), 0xeb00372e, 'bl SM_loadBgSoundClip @0x63bbc');
  assert.equal(u32(0x63bd0), 0xe5c03058, 'strb r3, [r0, #0x58] @0x63bd0');
  assert.equal(u32(0x7187c), 0xeaffffc7, 'SM_loadBgSoundClip @0x7187c: b LoadBGMSound @0x717a0');
  assert.equal(u32(0x717fc), 0xeb0024af, 'LoadBGMSound @0x717fc: bl MC_mdaClipCreate');
  assert.equal(u32(0x7180c), 0xe5870000, 'LoadBGMSound @0x7180c: str r0, [_pBgmClip]');
  assert.equal(u32(0x71850), 0xe5c25000, 'LoadBGMSound @0x71850: strb r5, [_currentBgmClipIdx]');
  assert.equal(u32(0x71858), 0xe5c35000, 'LoadBGMSound @0x71858: strb r5, [_iBgIdx]');
  assert.equal(u32(0x63fac), 0xe3a00001, 'MenuFrame_Render @0x63fac: mov r0, #1');
  assert.equal(u32(0x63fb0), 0xeb003598, 'MenuFrame_Render @0x63fb0: bl SM_PlayBg');
  // MainFrame_HideNotify @0x5c0f4 -> Stop @0x714f0 -> StopBgmSound @0x71484 passes only _pBgmClip:
  assert.equal(u32(0x5c0f4), 0xea0054fd, 'MainFrame_HideNotify @0x5c0f4: b Stop @0x714f0');
  assert.equal(u32(0x714f0), 0xeaffffe3, 'Stop @0x714f0: b StopBgmSound @0x71484');
  assert.equal(u32(0x71498), 0xe5930000, 'StopBgmSound @0x71498: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x7149c), 0xe3500000, 'StopBgmSound @0x7149c: cmp r0, #0');
  assert.equal(u32(0x714a4), 0xeb002406, 'StopBgmSound @0x714a4: bl MC_mdaStop @0x7a4c4');
  // FreeBGMSound @0x7141c-0x71428 and MainFrame_ShowNotify @0x5c094 -> ResumeSound @0x71268 likewise pass _pBgmClip:
  assert.equal(u32(0x7141c), 0xe5940000, 'FreeBGMSound @0x7141c: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x71420), 0xe3500000, 'FreeBGMSound @0x71420: cmp r0, #0');
  assert.equal(u32(0x71428), 0xeb002a33, 'FreeBGMSound @0x71428: bl MC_mdaClipFree @0x7bcfc');
  assert.equal(u32(0x5c094), 0xea005473, 'MainFrame_ShowNotify @0x5c094: b ResumeSound @0x71268');
  assert.equal(u32(0x7127c), 0xe5930000, 'ResumeSound @0x7127c: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x71280), 0xe3500000, 'ResumeSound @0x71280: cmp r0, #0');
  assert.equal(u32(0x71288), 0xeb0024ab, 'ResumeSound @0x71288: bl MC_mdaResume @0x7a53c');
});

test('S16-01 shipped CharMenu -> CLR/CLR/CLR -> MenuFrame_OnMsgOpen retains live BGM 0 until MenuFrame_Render replaces the player', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const sessionDecl = sliceVarDeclarator(appSrc, 'rop2Session');

  const dataset = {};
  const players = [];
  let hubRef = null;
  let titleRef = null;

  const audio = createRoP2AudioAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    publish: (k, v) => { dataset[k] = String(v); },
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: hubRef,
      rop2Title: titleRef,
    }),
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() {
          this.plays += 1;
          this.active = true;
          return Promise.resolve();
        },
        pause() {
          this.pauses += 1;
          this.active = false;
        },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2: { session: { gameFrameCount: 0, wait: null, mapId: 0 } },
    rop2Host: {
      audio,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: { unmount: () => {} },
    },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    openRoP2CollectionHub: () => { hubRef.mount(); },
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )(scope);

  const catalog = makeEmptyCatalogContent();
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    content: () => catalog,
    session: rop2Session,
  });
  hubRef = hub;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  titleRef = title;
  scope.rop2Host.title = title;

  // 1. Title -> Main Menu -> Start (row 0) -> Collection (row 3) -> CharMenu (row 1):
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  assert.equal(audio.status().bgmId, 0);

  // Select Start (row 0): MenuFrame_selectMainMenu @0x638ac frees BGM.
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.equal(audio.status().bgmId, null);

  // Move StartMenu cursor to Collection (row 3) and open Collection hub:
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  assert.equal(title.status().startSel, 3);
  title.handleKey('OK');
  assert.equal(hub.status().mounted, true);
  assert.equal(hub.status().view, 'main');

  // Move Collection hub cursor to row 1 (캐릭터 파일) and enter CharMenu (@0x744b0):
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 1);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');

  // 2. Hide/show + two scheduled CheckPlayBGM frames start BGM 0 via ungated ShowNotifySM:
  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });

  const liveActiveSrcs = () => players.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));
  assert.deepEqual(liveActiveSrcs(), [path.posix.basename(bgmSrc(0))]);
  const charMenuPlayer = players.find((p) => p.active);
  assert.ok(charMenuPlayer);
  assert.equal(charMenuPlayer.pauses, 0);

  // 3. CLR (CharMenu -> Collection) -> CLR (Collection -> StartMenu) -> CLR (StartMenu -> MenuFrame)
  //    between scheduled callbacks:
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'main');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'CharMenu CLR keeps BGM 0 audible');

  hub.handleKey('CLR');
  assert.equal(hub.status().mounted, false);
  assert.equal(title.status().phase, 'start');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'Collection CLR keeps BGM 0 audible');

  // Third CLR invokes StartMenu backToMenu -> titleOnPhase('menu') -> MenuFrame_OnMsgOpen:
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MenuFrame_OnMsgOpen @0x63bbc must retain the already-audible player until MenuFrame_Render',
  );
  assert.equal(charMenuPlayer.pauses, 0, 'old handle is not stopped on MenuFrame_OnMsgOpen');
  assert.equal(audio.status().bgmId, 0);
  assert.equal(dataset.rop2AudioBgm, 'bgm:0');

  // 4. Next scheduled MenuFrame_Render @0x63fac-0x63fb0 calls SM_PlayBg(1),
  //    releasing the old player and starting the newly loaded handle from offset 0:
  title.tick(50);
  assert.equal(charMenuPlayer.pauses, 1, 'MenuFrame_Render releases the old handle');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'new handle is now audible');
  const menuRenderPlayer = players.find((p) => p.active);
  assert.notEqual(menuRenderPlayer, charMenuPlayer, 'MenuFrame_Render starts a distinct replacement player');
  assert.equal(menuRenderPlayer.plays, 1);
  assert.equal(menuRenderPlayer.loop, true);

  // Subsequent MenuFrame_Render frames keep +0x58 == 1 and coalesce onto the new handle:
  title.tick(50);
  assert.equal(players.filter((p) => p.active)[0], menuRenderPlayer);
  assert.equal(menuRenderPlayer.plays, 1);
});

test('S16-01 lifecycle edge: hide/show and stop/free before first MenuFrame_Render address newly loaded handle B and keep unmatched old player A audible until B plays', () => {
  // Native & DEX citations:
  // - LoadBGMSound @0x717fc/@0x7180c overwrites _pBgmClip with handle B while AudioBridge.playingMusicHandle stays A.
  // - MainFrame_HideNotify @0x5c0f4 -> StopBgmSound @0x71498-0x714a4 -> AudioBridge.stopMusic(B) DEX @0x3bf34-0x3bf40:
  //   compares playingMusicHandle (A) with B and returns -1 at @0x3bf52 without stopping or releasing A.
  // - MainFrame_ShowNotify @0x5c094 -> ResumeSound @0x7127c-0x71288 -> AudioBridge.resumeMusic(B) DEX @0x3beb4-0x3bec0:
  //   ignores B when playingMusicHandle is A; MenuFrame uses MainFrame_Null @0x5b884.
  // - res_freeBGMSound @0x714dc -> FreeBGMSound @0x7141c-0x71428 -> AudioBridge.freeMusic(B) DEX @0x3baa0-0x3baa8:
  //   skips releaseMusicPlayer() when B != playingMusicHandle (A).
  // - MenuFrame_Render @0x63fac-0x63fb0 -> SM_PlayBg(1) -> AudioBridge.playMusic(B, true) DEX @0x3bc0e-0x3bc3c:
  //   releases A and starts B from offset 0.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const sessionDecl = sliceVarDeclarator(appSrc, 'rop2Session');

  const dataset = {};
  const players = [];
  let hubRef = null;
  let titleRef = null;

  const audio = createRoP2AudioAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    publish: (k, v) => { dataset[k] = String(v); },
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: hubRef,
      rop2Title: titleRef,
    }),
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() {
          this.plays += 1;
          this.active = true;
          return Promise.resolve();
        },
        pause() {
          this.pauses += 1;
          this.active = false;
        },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2: { session: { gameFrameCount: 0, wait: null, mapId: 0 } },
    rop2Host: {
      audio,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: { unmount: () => {} },
    },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    openRoP2CollectionHub: () => { hubRef.mount(); },
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )(scope);

  const catalog = makeEmptyCatalogContent();
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    content: () => catalog,
    session: rop2Session,
  });
  hubRef = hub;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  titleRef = title;
  scope.rop2Host.title = title;

  const liveActiveSrcs = () => players.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));

  // Reach CharMenu, run hide/show + two CheckPlayBGM frames to start handle A:
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  title.handleKey('OK');
  hub.handleKey('down');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');

  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  const handleA = players.find((p) => p.active);
  assert.ok(handleA);

  // CLR/CLR/CLR back to MenuFrame_OnMsgOpen (loads handle B without stopping A):
  hub.handleKey('CLR');
  hub.handleKey('CLR');
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'beforeHide keeps handle A audible');
  assert.equal(handleA.pauses, 0);

  // 1. Hide before first MenuFrame_Render targets handle B only; handle A stays audible while hidden:
  assert.equal(audio.suspend(), true);
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MainFrame_HideNotify -> StopBgmSound(B) -> AudioBridge.stopMusic @0x3bf34 keeps unmatched handle A audible while hidden',
  );
  assert.equal(handleA.pauses, 0);

  // 2. Show on MenuFrame (MainFrame_Null + ResumeSound(B)) keeps handle A audible without starting B yet:
  const countBeforeShow = players.length;
  assert.equal(audio.resume(), true);
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MainFrame_ShowNotify -> ResumeSound(B) -> AudioBridge.resumeMusic @0x3beb4 keeps unmatched handle A audible immediately after show',
  );
  assert.equal(handleA.pauses, 0);
  assert.equal(players.length, countBeforeShow, 'ShowNotify on MenuFrame mints no replacement player yet');

  // 3. First resumed MenuFrame_Render + timerCB CheckPlayBGM plays B and releases A once:
  title.tick(50);
  audio.handle({ type: 'bgmCheck' });
  assert.equal(handleA.pauses, 1, 'MenuFrame_Render SM_PlayBg(1) -> AudioBridge.playMusic(B) @0x3bc3c releases handle A');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  const handleB = players.find((p) => p.active);
  assert.notEqual(handleB, handleA, 'handle B is a distinct replacement player');
  assert.equal(handleB.plays, 1);
  assert.equal(handleB.loop, true);

  // 4. Repeat reachable setup to verify stop+free (res_freeBGMSound) on unmatched handle D also preserves audible handle C:
  title.handleKey('OK'); // enter StartMenu (stops matching handle B)
  assert.deepEqual(liveActiveSrcs(), []);
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  title.handleKey('OK');
  hub.handleKey('down');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');
  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  const handleC = players.find((p) => p.active);
  assert.ok(handleC);
  assert.notEqual(handleC, handleB);

  hub.handleKey('CLR');
  hub.handleKey('CLR');
  title.handleKey('CLR'); // MenuFrame_OnMsgOpen loads handle D while handle C plays
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);

  // Enter StartMenu before MenuFrame_Render: MenuFrame_selectMainMenu @0x638ac -> res_freeBGMSound(D):
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'res_freeBGMSound(D) -> FreeBGMSound @0x71428 -> AudioBridge.freeMusic @0x3baa0 leaves unmatched handle C audible',
  );
  assert.equal(handleC.pauses, 0);

  // Hide/show on StartMenu with _pBgmClip == NULL also leaves orphan handle C audible:
  assert.equal(audio.suspend(), true);
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  assert.equal(audio.resume(), true);
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  assert.equal(handleC.pauses, 0);

  // Returning CLR -> MenuFrame_OnMsgOpen (loads handle E) -> MenuFrame_Render plays E and finally releases C:
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.equal(handleC.pauses, 0);
  title.tick(50);
  assert.equal(handleC.pauses, 1, 'playing handle E finally releases orphan handle C');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
});

test('S16-01 production app.js: visibilitychange hide/show after CharMenu -> CLR/CLR/CLR before next scheduled MenuFrame_Render retains live BGM 0', { timeout: 120000 }, async () => {
  const rawContent = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
  const rawManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
  const imageDims = new Map(rawManifest.images.map((img) => [img.src, [img.width, img.height]]));
  const dimsFor = (src) => {
    if (imageDims.has(src)) return imageDims.get(src);
    for (const [key, dim] of imageDims) {
      if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
    }
    return [8, 8];
  };

  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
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

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2&patchMode=strict-original', href: 'http://127.0.0.1/?game=2&patchMode=strict-original' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {}, close: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => rawContent };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.initialSrc = src;
        this.loop = false;
        this.volume = 1;
        this.plays = 0;
        this.pauses = 0;
        this.active = false;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {
        this.pauses += 1;
        this.active = false;
      }
      play() {
        this.plays += 1;
        this.active = true;
        return Promise.resolve();
      }
    };

    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=8");
    void bootPack2();
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const fireVisibility = (hidden) => {
      doc.hidden = hidden;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    };
    const poll = async (cond, label) => {
      for (let i = 0; i < 200; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} view=${canvas.dataset.rop2CollectionView} bgm=${canvas.dataset.rop2AudioBgm})`);
    };
    const activeSrcs = () => audioPlayers.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));

    // Boot -> Title -> Main Menu -> Start -> Collection -> CharMenu (row 1):
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    assert.deepEqual(activeSrcs(), []);

    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
      key('ArrowDown');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub main');
    key('ArrowDown');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'char', 'collection char view');

    // CharMenu hide/show + two timer slices start BGM 0 on handle A:
    fireVisibility(true);
    fireVisibility(false);
    await poll(() => activeSrcs().length === 1, 'CharMenu BGM 0 active');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg']);
    const charMenuPlayer = audioPlayers.find((p) => p.active);
    assert.ok(charMenuPlayer);
    assert.equal(charMenuPlayer.pauses, 0);

    // Send CLR/CLR/CLR between scheduled frames (no pump) -> MenuFrame_OnMsgOpen loads handle B:
    key('Escape');
    key('Escape');
    key('Escape');
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'beforeHide keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Hide before the next 50ms scheduled render (rop2OnAppHide -> audio.suspend()):
    fireVisibility(true);
    assert.equal(canvas.dataset.rop2Hidden, '1');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'hidden keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Show (rop2OnAppShow -> audio.resume()):
    fireVisibility(false);
    assert.equal(canvas.dataset.rop2Hidden, '0');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'immediately shown keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Pump the next scheduled frame (MenuFrame_Render + timerCB CheckPlayBGM):
    await pump(2);
    assert.equal(charMenuPlayer.pauses, 1, 'resumed MenuFrame_Render releases handle A');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg']);
    const replacement = audioPlayers.find((p) => p.active);
    assert.notEqual(replacement, charMenuPlayer, 'resumed MenuFrame_Render starts replacement handle B');
    assert.equal(replacement.plays, 1);
    assert.equal(replacement.loop, true);
  } finally {
    Date.now = origNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-r3-02-pregame-saved-room-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-r3-02-pregame-saved-room-bgm", async () => {
/** S16-02 (Round 3): Pre-game screens must not replay retained or saved room
 *  music without loading a room.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - Map_eventSceneInfo @0x5de70: reads header byte 4 @0x5dea4 and calls
 *    EventMgr_setPlayBg @0x5dec4 ONLY during an actual map load (Map_loadMap).
 *  - GameData_LoadForMainMenu @0x40df4..0x41224 (called by StartMenu_OnMsgOpen
 *    @0x751b8 after MenuFrame_selectMainMenu freed BGM at @0x638ac, and by
 *    MenuFrame_selectMainMenu row 3 Collection @0x63908): restores saved RAM
 *    archive and item data with ZERO calls to Map_eventSceneInfo,
 *    EventMgr_setPlayBg, or SoundMgr.
 *  - EventMgr_onFunctions op24 @0x3efc0-0x3efcc sets em+0x45a = 1 and calls
 *    SM_ReleaseBgSnd; EventMgr_tickEvent @0x3fabc-0x3fad0 selects loadWhat 5.
 *    LoadFrame_Process arm 5 @0x5b740 releases game resources without loading a
 *    map, and LoadFrame_Finalize @0x5b6d8-0x5b6dc calls MenuFrame_OnMsgOpen(1);
 *    MenuFrame_Render @0x63fac-0x63fb0 plays BGM 0, retained across CheckPlayBGM.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const u32 = (va) => BIN.readUInt32LE(va);
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

function sliceFunctionBody(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing function ${name} in src/app.js`);
  return APP_SRC.slice(found.start, found.end);
}

function sliceVarDeclarator(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${APP_SRC.slice(found.start, found.end)};`;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('S16-02 native words: Map_eventSceneInfo @0x5dea4/@0x5dec4, LoadForMainMenu @0x40df4..0x41224 has zero audio/scene calls, op24 @0x3efcc -> lw5 @0x5b6dc', (t) => {
  if (!BIN) return t.skip('RoP2 native binary not staged');
  assert.equal(u32(0x5dea4), 0xe5d03004, 'Map_eventSceneInfo @0x5dea4: ldrb r3, [r0, #4]');
  assert.equal(u32(0x5dec4), 0xebff72e1, 'Map_eventSceneInfo @0x5dec4: bl EventMgr_setPlayBg');
  assert.equal(u32(0x751b8), 0xebff2f0d, 'StartMenu_OnMsgOpen @0x751b8: bl GameData_LoadForMainMenu');
  assert.equal(u32(0x3efcc), 0xeb00c93e, 'EventMgr_onFunctions op24 @0x3efcc: bl SM_ReleaseBgSnd');
  assert.equal(u32(0x3facc), 0xe3a00005, 'EventMgr_tickEvent @0x3facc: mov r0, #5');
  assert.equal(u32(0x3fad0), 0xeb006eb0, 'EventMgr_tickEvent @0x3fad0: bl LoadFrame_setLoadWhat');
  assert.equal(u32(0x5b6d8), 0xe3a00001, 'LoadFrame_Finalize @0x5b6d8: mov r0, #1');
  assert.equal(u32(0x5b6dc), 0xeb002133, 'LoadFrame_Finalize @0x5b6dc: bl MenuFrame_OnMsgOpen');

  // Scan every branch/bl inside GameData_LoadForMainMenu @0x40df4..0x41224:
  // none may target Map_eventSceneInfo (@0x5de70), EventMgr_setPlayBg (@0x3aa50),
  // or SoundMgr (@0x710b0..0x71960).
  for (let pc = 0x40df4; pc < 0x41224; pc += 4) {
    const word = u32(pc);
    const hi = (word >>> 24) & 0xff;
    if (hi === 0xeb || hi === 0xea) {
      let imm = word & 0x00ffffff;
      if (imm & 0x00800000) imm -= 0x01000000;
      const target = (pc + 8 + (imm << 2)) >>> 0;
      assert.notEqual(target, 0x5de70, `LoadForMainMenu @0x${pc.toString(16)} must not call Map_eventSceneInfo`);
      assert.notEqual(target, 0x3aa50, `LoadForMainMenu @0x${pc.toString(16)} must not call EventMgr_setPlayBg`);
      assert.ok(target < 0x710b0 || target >= 0x71960, `LoadForMainMenu @0x${pc.toString(16)} must not call SoundMgr (target 0x${target.toString(16)})`);
    }
  }
});

test('S16-02 Path 1: saved scene-5 run stays silent across StartMenu reloadTitleRun and pre-game drain, then plays BGM 2 on actual Continue load', () => {
  const world = loadWorld();
  const sessionDecl = sliceVarDeclarator('rop2Session');
  const sceneMusicSrc = sliceFunctionBody('sceneMusicByte');
  const drainSrc = sliceFunctionBody('drainRoP2Audio');

  // 1. Save a legitimate run in scene 5 (header.music === 2):
  const savedSession = newSession(world);
  savedSession.loadMap(5);
  drain(savedSession);
  assert.equal(savedSession.mapId, 5);
  assert.equal(world.scenario.byScene.get(5).header.music, 2);

  const storage = makeMemoryStorage();
  const writerSaves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(savedSession),
      saveGameState: () => savedSession.game,
      saveItemState: () => ({ itemSlots: savedSession.game.itemSlots ?? [], collSwitch: savedSession.game.collSwitch ?? 0 }),
      saveProfileState: () => savedSession.profile,
    },
  });
  writerSaves.mount();
  assert.equal(writerSaves.saveRun(), true);

  // 2. Reopen on a fresh session at Title -> Main Menu -> Start:
  const liveSession = newSession(world);
  const dataset = {};
  const players = [];
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => {
      const el = {
        src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() { this.plays += 1; this.active = true; return Promise.resolve(); },
        pause() { this.pauses += 1; this.active = false; },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2: {
      session: liveSession,
      pack2: { scenario: world.scenario },
    },
    rop2Host: { audio, saves: null, title: null },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    installRoP2DefaultFrameRate: () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord,
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const host = new Function(
    'scope',
    `with (scope) {
      ${sessionDecl}
      ${sceneMusicSrc}
      ${drainSrc}
      return { rop2Session, drainRoP2Audio };
    }`,
  )(scope);

  const saves = createRoP2SavesAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    storage,
    session: host.rop2Session,
  });
  saves.mount();
  scope.rop2Host.saves = saves;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: host.rop2Session,
  });
  scope.rop2Host.title = title;

  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  assert.equal(audio.status().bgmId, 0);

  // Select Start: frees BGM 0 and runs reloadTitleRun(liveSession), restoring mapId = 5 in RAM:
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.equal(liveSession.mapId, 5, 'reloadTitleRun restored saved _curMapNum = 5');
  assert.equal(audio.status().bgmId, null, 'StartMenu entry freed BGM');

  // Scheduled pre-game slices call drainRoP2Audio() + title.tick(50) + bgmCheck:
  for (let frame = 0; frame < 3; frame += 1) {
    host.drainRoP2Audio();
    title.tick(50);
    audio.handle({ type: 'bgmCheck' });
  }
  assert.equal(dataset.rop2AudioDrainError, undefined);
  assert.equal(
    audio.status().bgmId,
    null,
    'StartMenu pre-game slices must remain silent when reloadTitleRun updated session.mapId without loading a room',
  );

  // Confirming an actual room load (Continue into scene 5) DOES select BGM 2:
  scope.rop2GameStarted = true;
  liveSession.loadMap(5);
  host.drainRoP2Audio();
  assert.equal(audio.status().bgmId, 2, 'actual gameplay load into scene 5 plays BGM 2');
});

test('S16-02 Path 2: scene-5 ending 1 op24 -> rop2ReturnToMainMenu loops BGM 0 on the main menu without re-selecting ended room music', () => {
  const world = loadWorld();
  const sessionDecl = sliceVarDeclarator('rop2Session');
  const sceneMusicSrc = sliceFunctionBody('sceneMusicByte');
  const drainSrc = sliceFunctionBody('drainRoP2Audio');
  const releaseSrc = sliceFunctionBody('rop2ReleaseRunInterpreter');
  const returnSrc = sliceFunctionBody('rop2ReturnToMainMenu');

  const session = newSession(world);
  const dataset = {};
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => ({
      src,
      loop: false,
      volume: 1,
      play() { return Promise.resolve(); },
      pause() {},
    }),
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2: {
      menuLoading: null,
      collSaveBusy: false,
      session,
      pack2: { scenario: world.scenario },
    },
    rop2Menu: { isOpen: () => false, close: () => {} },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    publishRoP2SavePopup: () => {},
    rop2Status: () => {},
    rop2Host: {
      pendingLoadWhat3: null,
      audio,
      gameover: { unmount: () => {} },
      credits: { status: () => ({ mounted: false }), unmount: () => {} },
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: null,
    },
    rop2StartInFlight: false,
    rop2GameStarted: true,
    installRoP2DefaultFrameRate: () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord,
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const host = new Function(
    'scope',
    `with (scope) {
      ${sessionDecl}
      ${sceneMusicSrc}
      ${drainSrc}
      ${releaseSrc}
      ${returnSrc}
      return { rop2Session, drainRoP2Audio, rop2ReturnToMainMenu };
    }`,
  )(scope);

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: host.rop2Session,
  });
  scope.rop2Host.title = title;

  // Boot title to main menu once so title adapter holds its realistic pre-run phase, then unmount for run:
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  title.unmount();

  // 1. Enter shipped scene 5 (BGM 2) and reach ending 1 via digital lock slot 2 (9, 6, 1):
  scope.rop2GameStarted = true;
  session.loadMap(5);
  drain(session);
  host.drainRoP2Audio();
  assert.equal(audio.status().bgmId, 2, 'scene 5 plays BGM 2');

  session.inspect(8);
  drain(session);
  assert.equal(session.wait, 'minigame');
  assert.equal(session.pendingRequest.slot, 2);

  let mg = createMiniGame(2, { answer: [9, 6, 1], nowMs: 0 });
  mg = stepMiniGame(mg, KEY.OK).state; // dismiss INTRO popup
  for (const key of ['9'.charCodeAt(0), '6'.charCodeAt(0), '1'.charCodeAt(0), KEY.OK]) {
    mg = stepMiniGame(mg, key).state;
    mg = stepMiniGame(mg, { type: 'tick', nowMs: 50, frames: 1 }).state;
  }
  assert.equal(mg.popup, POPUP.SUCCESS);
  const exited = stepMiniGame(mg, KEY.OK);
  assert.equal(exited.done, true);
  assert.equal(exited.success, true);
  session.resolveMinigame({ id: 2, outcome: 'success' });
  const toGameOver = drain(session);
  assert.equal(toGameOver.terminal, 'gameover');
  assert.equal(host.rop2Session.gameoverId(), 0);

  // Dismiss ending 1: tail runs op15(0), op24 -> mapLoad(loadWhat=5) while session.mapId remains 5:
  session.resolveGameOver();
  drain(session);
  assert.equal(session.mapId, 5);
  assert.ok(
    session.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5) || session.pendingLoader?.kind === 5,
    'ending 1 tail installs loadWhat 5',
  );

  // 2. Hand off to main menu via rop2ReturnToMainMenu:
  host.rop2ReturnToMainMenu();
  assert.equal(title.status().phase, 'menu');
  // Scheduled MenuFrame_Render starts BGM 0:
  title.tick(50);
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audio.status().bgmId, 0, 'MenuFrame_Render starts BGM 0');

  // 3. Subsequent scheduled pre-game frames call drainRoP2Audio() + title.tick(50) + bgmCheck:
  for (let frame = 0; frame < 5; frame += 1) {
    host.drainRoP2Audio();
    title.tick(50);
    audio.handle({ type: 'bgmCheck' });
  }
  assert.equal(dataset.rop2AudioDrainError, undefined);
  assert.equal(
    audio.status().bgmId,
    0,
    'Main menu must retain BGM 0 across subsequent pre-game frames instead of re-applying retained scene 5 BGM 2',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-r3-03-render-tail-bgm-watchdog.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-r3-03-render-tail-bgm-watchdog", async () => {
/** Pack-2 S16-03 (round 3): timerCB CheckPlayBGM runs after render-tail touch and flush.
 *
 * Native ARM32 ELF (libroomofprey2.arm32):
 *  - timerCB @0x68c60 runs MainFrame_Process (@0x68c80), MainFrame_Render (@0x68c84),
 *    CUSTOM_grpFlushLcd (@0x68cb0), and THEN CheckPlayBGM (@0x68cb4 -> @0x71968).
 *  - StartMenu_Render @0x73f68 draws the Start rows and GameMenu_drawCancel (@0x74058)
 *    before MainFrame_isTouchState (@0x7405c) -> StartMenu_checkTouchPoint (@0x74078).
 *    Tapping cancel (215, 395) calls MenuFrame_selectClear -> StartMenu_KeyPressed(CLR)
 *    (@0x7510c-0x75110) -> MenuFrame_OnMsgOpen (@0x63bb0), which prepares BGM 0 via
 *    SM_loadBgSoundClip(0) (@0x63bbc -> @0x7187c -> LoadBGMSound @0x717a0). Because
 *    timerCB's CheckPlayBGM @0x68cb4 executes AFTER MainFrame_Render + flush, its
 *    unarmed+loaded branch (@0x718d4-0x71900) starts snd/S_BG_00.ogg at that SAME
 *    callback tail while the StartMenu frame remains presented.
 *  - OptMenu_Render (@0x49110 -> @0x4957c -> OptMenu_checkTouchPoint @0x474cc)
 *    tab-away touch calls GameMenu_select (@0x4753c) and SM_PlayBg(1) (@0x47544) on
 *    the freed NULL clip; the same-frame timerCB CheckPlayBGM @0x68cb4 reloads the
 *    armed NULL clip (@0x71938) so playback resumes on the very next callback even
 *    for leaves without their own render watchdog (e.g. KeywordMenu tab 2).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const appAst = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'font-glyphs.json'), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(
    Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)),
    name,
  );
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return {
      width: img.width,
      height: img.height,
      px: new Uint8ClampedArray(img.width * img.height * 4),
    };
  });
}

const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'),
    PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'),
    I: bankStubs('i/IMG_I'),
  },
  sprites: {
    M_SUB: payloadRec('s/SPR_M_SUB'),
    TITLE: payloadRec('s/SPR_TITLE'),
    MAIN: payloadRec('s/SPR_MAIN'),
    CONN: payloadRec('s/SPR_CONN'),
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
    CONN: bankStubs('i/IMG_CONN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function extractFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(appAst);
  assert.ok(found, `Function ${name} not found in src/app.js`);
  return appSrc.slice(found.start, found.end);
}

function extractMethodFromRop2Session(methodName) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'Property' && node.method && node.key?.name === methodName) {
      found = node;
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(appAst);
  assert.ok(found, `Method ${methodName} not found in src/app.js`);
  return `function ${methodName}${appSrc.slice(found.value.start, found.value.end)}`;
}

function makeStub2DContext() {
  let alpha = 1;
  let fill = '#000000';
  return {
    canvas: { width: 240, height: 400 },
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    get fillStyle() { return fill; },
    set fillStyle(v) { fill = v; },
    strokeStyle: '#000000',
    font: '11px sans-serif',
    textBaseline: 'top',
    textAlign: 'left',
    save() {},
    restore() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    drawImage() { return true; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    measureText(str) { return { width: String(str ?? '').length * 8 }; },
  };
}

test('S16-03 native words: timerCB runs Process -> Render -> flush -> CheckPlayBGM after StartMenu/OptMenu render-tail touch', (t) => {
  if (!BIN) return t.skip('RoP2 native binary not staged');
  // timerCB @0x68c60: Process @0x68c80, Render @0x68c84, CUSTOM_grpFlushLcd @0x68cb0, CheckPlayBGM @0x68cb4
  assert.equal(BIN.readUInt32LE(0x68c80), 0xebffccc5, 'timerCB @0x68c80: bl MainFrame_Process (0x5bf9c)');
  assert.equal(BIN.readUInt32LE(0x68c84), 0xebffcae0, 'timerCB @0x68c84: bl MainFrame_Render (0x5b80c)');
  assert.equal(BIN.readUInt32LE(0x68cb0), 0xebff08d8, 'timerCB @0x68cb0: bl CUSTOM_grpFlushLcd (0x2b018)');
  assert.equal(BIN.readUInt32LE(0x68cb4), 0xeb00232b, 'timerCB @0x68cb4: bl CheckPlayBGM (0x71968)');

  // StartMenu_Render @0x73f68: GameMenu_drawCancel @0x74058, isTouchState @0x7405c, tail b StartMenu_checkTouchPoint @0x74078
  assert.equal(BIN.readUInt32LE(0x74058), 0xebff4ccb, 'StartMenu_Render @0x74058: bl GameMenu_drawCancel (0x4738c)');
  assert.equal(BIN.readUInt32LE(0x7405c), 0xebff9fbf, 'StartMenu_Render @0x7405c: bl MainFrame_isTouchState (0x5bf60)');
  assert.equal(BIN.readUInt32LE(0x74078), 0xeaffff75, 'StartMenu_Render @0x74078: b StartMenu_checkTouchPoint (0x73e54)');

  // OptMenu_checkTouchPoint @0x474cc: GameMenu_select @0x4753c, mov r0,#1 @0x47540, bl SM_PlayBg @0x47544
  assert.equal(BIN.readUInt32LE(0x4753c), 0xebffffbd, 'OptMenu_checkTouchPoint @0x4753c: bl GameMenu_select (0x47438)');
  assert.equal(BIN.readUInt32LE(0x47540), 0xe3a00001, 'OptMenu_checkTouchPoint @0x47540: mov r0, #1');
  assert.equal(BIN.readUInt32LE(0x47544), 0xeb00a833, 'OptMenu_checkTouchPoint @0x47544: bl SM_PlayBg (0x71618)');
});

function makeHostFrameHarness() {
  const dataset = {};
  const ctx2d = makeStub2DContext();
  const latch = createRoP2KeyLatch();
  const timeline = [];
  const players = [];
  let nowMs = 1000;
  let mainFrameCount = 0;

  let rawSandbox = null;
  let title = null;
  let audio = null;
  let collectionHub = null;

  const menu = createRoP2NativeMenu({
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });

  const hostCtx = {
    ctx: ctx2d,
    publish(k, v) { dataset[k] = String(v); },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => content,
    assets: () => hostAssets,
    globalFrame: () => mainFrameCount,
    subTitlePhase: { cell: 0 },
    keyLatch: latch,
    onClearTouchPoint: () => { rop2TakeTouchPoint(latch); },
    onMenuFrameRenderHead: () => { rawSandbox.rop2PreGameTouchFrameHead?.({ menuHead: true }); },
    createPlayer(src) {
      const p = {
        src,
        loop: false,
        volume: 1,
        paused: true,
        playCalls: 0,
        onended: null,
        onerror: null,
        play() {
          this.paused = false;
          this.playCalls += 1;
          timeline.push({ op: 'play', src: path.basename(this.src) });
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          timeline.push({ op: 'pause', src: path.basename(this.src) });
        },
      };
      players.push(p);
      return p;
    },
    session: {
      titleActivate() {},
      titleHasSave: () => false,
      titleOnPhase(phase, opts) {
        return rawSandbox.titleOnPhase(phase, opts);
      },
      saveGameState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => mainFrameCount,
    },
  };

  audio = createRoP2AudioAdapter(hostCtx);
  title = createRoP2TitleAdapter(hostCtx);
  collectionHub = createRoP2CollectionHubAdapter(hostCtx);

  const origTitlePaint = title.paint.bind(title);
  const wrappedTitle = Object.freeze({
    ...title,
    paint(opts) {
      const st = title.status();
      const res = origTitlePaint(opts);
      timeline.push({ op: 'paint-title', phase: st.phase, kind: res?.kind ?? null });
      return res;
    },
  });

  rawSandbox = {
    Number,
    String,
    Math,
    Promise,
    Array,
    Date: { now: () => nowMs },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset, width: 240, height: 400 },
    document: { getElementById: () => null },
    renderer: {
      ctx: ctx2d,
      present() {
        timeline.push({ op: 'present' });
      },
    },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameStarted: false,
    rop2SoftkeyStarted: true,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuOpt: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2WorldSaveAdvance() {},
    rop2CollectionSaveAdvance() {},
    rop2ConsumeMenuHandoff() { return false; },
    rop2EventTouchFrameHead() {},
    rop2FinishWorldDispatchJournal() {},
    syncRoP2SurfaceTransitions() {},
    getRoP2FrameSliceMs: () => 50,
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    createRoP2Options,
    synchOptions,
    ifChangeThenSave,
    persistRoP2Profile() {},
    rop2OptOverlay: null,
    rop2TitleOptionsTap: () => 'none',
    paintRoP2TitleOptions() {},
    paintRoP2MiniFrame() {},
    paintRoP2Overlays() {},
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: menu,
    rop2MenuScheduledStep() {},
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate() {},
    renderRoP2MenuFrame: async () => { timeline.push({ op: 'paint-room-after-menu-close' }); },
    rop2RepaintScheduled() {
      const run = async () => {
        timeline.push({ op: 'paint-menu', tab: menu.snapshot().installed ?? menu.snapshot().tab });
      };
      const next = rawSandbox.rop2RepaintChain.then(run, run);
      rawSandbox.rop2RepaintChain = next.catch(() => {});
      return next;
    },
    rop2Fx: { seen: 0, lastMap: undefined },
    sceneMusicByte: () => 255,
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: () => null,
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2VmFn: (fn) => (fn === 'stepMainFrame'
      ? function stepMainFrame() { mainFrameCount = (mainFrameCount + 1) % 1002; }
      : function noop() {}),
    rop2: {
      dialogueInputBlocked: () => false,
      advanceRoomTick: () => false,
      session: {
        get gameFrameCount() { return mainFrameCount; },
        mapId: 1,
        effects: [],
        getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
        snapshot: () => ({ wait: null, queue: [], mapId: 1 }),
      },
    },
    rop2Host: {
      title: wrappedTitle,
      saves: { reloadTitleRun() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      audio,
    },
    rop2CollectionHub: collectionHub,
  };

  const fns = [
    extractMethodFromRop2Session('titleOnPhase'),
    extractFunction('drainRoP2Audio'),
    extractFunction('rop2SyncMenuOptLeaf'),
    extractFunction('rop2MenuTouchFrame'),
    extractFunction('rop2MenuRenderTailTouch'),
    extractFunction('rop2PreGameTouchFrameHead'),
    extractFunction('routeRoP2LogicalTap'),
    extractFunction('rop2PaintFrame'),
    extractFunction('rop2GameSlice'),
    extractFunction('rop2FrameOwnerOnce'),
  ];
  const ctx = vm.createContext(rawSandbox);
  vm.runInContext(
    `${fns.join('\n\n')}
this.titleOnPhase = titleOnPhase;
this.rop2SyncMenuOptLeaf = rop2SyncMenuOptLeaf;
this.routeRoP2LogicalTap = routeRoP2LogicalTap;
this.rop2FrameOwnerOnce = rop2FrameOwnerOnce;
`,
    ctx,
  );

  return {
    dataset,
    latch,
    timeline,
    players,
    title: wrappedTitle,
    audio,
    menu,
    rawSandbox,
    liveBgmPlayers() {
      return players.filter((p) => !p.paused && p.src);
    },
    async tap(x, y) {
      await rawSandbox.routeRoP2LogicalTap(x, y);
    },
    async stepFrame(deltaMs = 50) {
      nowMs += deltaMs;
      const ran = await rawSandbox.rop2FrameOwnerOnce(nowMs);
      assert.equal(ran, true, `frame at +${deltaMs}ms must be admitted`);
    },
  };
}

test('S16-03: StartMenu cancel touch at (215, 395) starts BGM 0 at that same timerCB tail while presenting StartMenu', async () => {
  const h = makeHostFrameHarness();
  const expectedBgm0 = path.basename(bgmSrc(0));

  // Fresh boot -> Title -> Main Menu -> Start (row 0).
  h.audio.mount();
  h.title.mount();
  await h.stepFrame(); // Title_Render plays BGM 0 (setting _currentEffClipIdx = 1)
  assert.equal(h.audio.status().bgmId, 0);

  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.handlePointer(120, 200); // exit -> pending LoadFrame(5)
  await h.stepFrame(); // LoadFrame_Process(5) -> MenuFrame_OnMsgOpen + CheckPlayBGM
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.audio.status().bgmId, 0);

  // Enter StartMenu (row 0): MenuFrame_selectMainMenu @0x638ac frees BGM.
  assert.equal(h.title.handleKey('OK'), 'activate-start-menu');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.audio.status().bgmId, null, 'StartMenu opens silent');
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, null);

  // Park cancel tap at logical (215, 395). Nothing plays before the scheduled callback.
  h.timeline.length = 0;
  const playersBeforeTapFrame = h.players.length;
  await h.tap(215, 395);
  assert.equal(h.dataset.rop2SoftkeyTap, '215,395:title:touch-pending');
  assert.equal(h.audio.status().bgmId, null, 'before timerCB: still silent');

  // Execute ONE admitted timerCB frame via rop2FrameOwnerOnce.
  await h.stepFrame();
  const atTouchFrameEnd = h.audio.status().bgmId;
  assert.equal(
    atTouchFrameEnd,
    0,
    'timerCB @0x68cb4 CheckPlayBGM runs after StartMenu_Render tail touch + flush, starting BGM 0 atTouchFrameEnd',
  );
  assert.equal(h.title.status().phase, 'menu', 'StartMenu_Render tail consumed cancel and opened MenuFrame');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-title', phase: 'start', kind: 'rop2-start-menu' },
      { op: 'present' },
      { op: 'play', src: expectedBgm0 },
    ],
    'StartMenu frame is painted and presented before timerCB @0x68cb4 starts snd/S_BG_00.ogg',
  );
  assert.equal(h.players.length, playersBeforeTapFrame + 1);

  // Next admitted frame paints MenuFrame and coalesces onto the already-playing BGM 0 without restarting.
  h.timeline.length = 0;
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, 0);
  assert.equal(h.players.length, playersBeforeTapFrame + 1, 'MenuFrame_Render coalesces without creating a duplicate player');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-title', phase: 'menu', kind: 'rop2-main-menu' },
      { op: 'present' },
    ],
  );
});

test('S16-03: render-tail OptMenu tab-away touch to KeywordMenu (tab 2) reloads the armed NULL clip in the same timerCB', async () => {
  const h = makeHostFrameHarness();
  const expectedBgm5 = path.basename(bgmSrc(5));

  h.audio.mount();
  h.rawSandbox.rop2GameStarted = true;
  h.rawSandbox.rop2Fx.lastMap = 1;
  h.audio.handle({ type: 'map', music: 5 });
  assert.equal(h.audio.status().bgmId, 5, 'room BGM 5 is playing');

  // Open in-game notebook directly on OptMenu (tab 4): OptMenu_OnMsgOpen frees BGM and latches _iRealBg = 5.
  h.menu.open(4);
  h.rawSandbox.rop2SyncMenuOptLeaf();
  assert.equal(h.audio.status().bgmId, null, 'OptMenu frees BGM');
  assert.equal(h.audio.status().policy.bgmClipLoaded, false);
  assert.equal(h.audio.status().policy.optionsRealBgIdx, 5);

  // Park render-tail touch on KeywordMenu tab 2 at (96, 20) — a leaf with NO render-owned CheckPlayBGM.
  h.timeline.length = 0;
  await h.tap(96, 20);
  assert.deepEqual(h.latch.touch, { x: 96, y: 20 });

  // Touch-consuming frame: paints tab 4 first, tail switches to tab 2 + SM_PlayBg(1) (@0x47544),
  // present flushes, and same-frame timerCB @0x68cb4 CheckPlayBGM reloads clip 5 (@0x71938).
  await h.stepFrame();
  assert.equal(h.menu.snapshot().installed, 2, 'OptMenu_checkTouchPoint switched installed leaf to KeywordMenu (tab 2)');
  assert.equal(h.audio.status().bgmId, null, 'two-step reload: touch frame reloads NULL clip without playing yet');
  assert.equal(
    h.audio.status().policy.bgmClipLoaded,
    true,
    'same-frame timerCB @0x68cb4 CheckPlayBGM reloaded clip 5 after OptMenu render-tail touch',
  );
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-menu', tab: 4 },
      { op: 'present' },
    ],
  );

  // Very next callback plays the reloaded clip 5 (not 2 callbacks later).
  h.timeline.length = 0;
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, 5, 'reloaded room BGM 5 resumes on the very next callback');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-menu', tab: 2 },
      { op: 'present' },
      { op: 'play', src: expectedBgm5 },
    ],
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
