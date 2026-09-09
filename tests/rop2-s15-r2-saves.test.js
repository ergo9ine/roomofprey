/** Surface S15 (round 2) — Pack-2 save, load, quick save and profile fixes.
 *
 *  Tests drive the production ?game=2 app (src/app.js) with shipped public/
 *  assets and assert the cited native ARM instructions directly from
 *  libroomofprey2.arm32.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  encodeRunSave, encodeItemSave, encodeOptionSave,
  decodeRunSave, decodeItemSave, decodeOptionSave,
} from '../src/game/rop2/saves.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  createRoP2SavesAdapter, projectRoP2RunRecord,
} from '../src/ui/rop2/host/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { rop2ConfirmInfoLines } from '../src/render/rop2/title.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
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

  await import(`../src/app.js?case=${encodeURIComponent(tag)}`);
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
test('S15-01: op70 collection save persists the open-time play/rank word across 52 ms slices', async () => {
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
}, { timeout: 120000 });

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
 *    and collection banks in RAM), zeroes _iClearCnt (@0x41198), and jumps to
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
  assert.equal(u32(0x41198), 0xe5c23000, 'GameData_LoadForMainMenu @0x41198: strb #0, [_iClearCnt]');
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
  assert.equal(h1.session.game.clearCount, 0, '@0x41198 zeroes _iClearCnt');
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
