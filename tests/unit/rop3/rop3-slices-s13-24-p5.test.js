// Consolidated unit suite (17 source files): tests/unit/rop3/rop3-slices-s13-24-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { FAIL_SWITCH, SUC_SWITCH } from '../../../src/packs/rop3/domain/minigames/native.js';
import { createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop } from '../../../src/packs/rop3/domain/saves.js';
import { getSwitchEventRop3 } from '../../../src/packs/rop3/domain/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { createPaperMachine } from '../../../src/packs/rop3/presentation/render/menu.js';
import { describeRoP3MissionPopDraw } from '../../../src/packs/rop3/presentation/render/mission-popup.js';
import { describeRoP3MissionNative, nbMissionOpen, rop3NotebookOps, rop3NotebookText } from '../../../src/packs/rop3/presentation/render/notebook.js';
import { ROP3_TEXT_BANKS } from '../../../src/packs/rop3/domain/data/catalogs.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3FrontAdapter, createRoP3NetAdapter, createRoP3OfflineService, createRoP3SavesAdapter, createRoP3TitleAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/presentation/ui/select.js';
import { attachRop3Display, rop3DisplayGeometry, rop3DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { chromePath } from '../../helpers/chrome-path.mjs';
import { bootPack3 } from '../../helpers/rop3-boot-fixture.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { scheduledHost } from '../../helpers/rop3-s21-host.js';
import { driveSession, sliceHost } from '../../helpers/rop3-s21-r2-host.js';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

/** Inert browser surfaces (pixels/audio/DOM) for the headless host lanes. */
function hostAdapterStubs() {
  const noop = () => {};
  return {
    saves: { requestQuickSave: () => null, dismiss: noop, quickSavePopup: null },
    audio: { poll: noop, handle: noop, suspend: noop, resume: noop, noteGesture: noop },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    title: {
      paint: noop, tick: () => 0, status: () => ({}),
      handlePointer: () => 'none', handleKey: () => 'none',
      mount: noop, unmount: noop, openMainMenu: noop,
    },
    menu: { status: () => ({ popup: false }), handlePointer: () => 'none', handleKey: () => 'none' },
    select: { status: () => ({ mounted: false }), mount: noop, unmount: noop, handleKey: () => 'none', paint: noop },
    front: { hideNotify: noop },
    hud: { handlePointer: () => null },
  };
}

// --- tests/rop3-s21-r2-frame-transaction.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-frame-transaction", async () => {
/** [P3-S21-01] One timer delivery is one complete Process/Render/flush transaction.
 *
 *  Native: timerCB @0x7ea48 stamps the start (@0x7ea64), runs MainFrame_Process
 *  (@0x7ea68), MainFrame_Render (@0x7ea6c), the flush (@0x7ea98) and the audio
 *  polls (@0x7ea9c/@0x7eaa0) and only then tail-calls MyTimer_setTimerAfterPaint
 *  (@0x7e94c, via @0x7eaac), which samples the completion clock (@0x7e954) and
 *  arms the one-shot delay max(period - (now - start), 10) (@0x7e968-@0x7e9bc).
 *  MainFrame_Process (@0x6e4d8) increments the global counter once per such
 *  completed delivery, so no second Process can run behind a slow Render.
 *
 *  The test runs the production rop3Pump + rop3GameSlice of
 *  src/packs/rop3/adapters/frame-loop.js on the out-of-game main-menu path whose
 *  paint (art decoding) is the slow async part.
 */

/**
 * Headless production main-menu host: the real modular host stack (the same
 * one `installRop3HostStack` boots in the browser) over a minimal session bag.
 * Only the main-menu art decode (the front paint) is held open; the pump,
 * slice admission, playtime fold and timer re-arm are the shipped lanes.
 */
function menuHost() {
  const noop = () => {};
  let clock = 1000;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const log = { process: 0, playtime: 0, paints: 0 };
  // MainFrame_Process counter (@0x6e4d8): the production slice calls it once
  // per admitted delivery.
  const playClock = {
    started: true, paused: 0, _runMs: 0,
    get runMs() { return this._runMs; },
    set runMs(value) { if (value !== this._runMs) log.playtime += 1; this._runMs = value; },
  };
  const { c } = createRop3HostContext({
    rop3: {
      session: {
        _hostPumpDeadline: 1000, nativeFaulted: false,
        game: {}, wait: null, mapId: 0, funcQueue: [], world3Hooks: {},
      },
      stepMainFrame: () => { log.process += 1; },
    },
    hostAdapters: hostAdapterStubs(),
    cOverrides: {
      rop3GameMenuSlice: noop,
      rop3QuickMenuSlice: noop,
      rop3NotebookSlice: noop,
      rop3MissionPopSlice: noop,
      rop3QuickSaveBandSlice: noop,
      rop3PaintFrame: noop,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4],
      performance: { now: () => clock },
      // The only slow part: the main-menu art decode awaited by the front paint.
      rop3FrontSlice: async () => { log.paints += 1; await gate; },
    },
  });
  // The committed harness keeps the wall-clock seam off so the deadline uses
  // the monotonic rAF sample this fixture replaces.
  delete c.rop3WallNow;
  c.rop3MonotonicNow = () => clock;
  c.perfNowMs = () => clock;
  const frame = c.state.frame;
  c.state.session.gameStarted = false;
  frame.appHidden = false;
  frame.pumpLastTs = 1000;
  frame.periodMs = 50;
  frame.roomWallPendingMs = 0;
  frame.roomWallFracMs = 0;
  frame.playWallPendingMs = 50;
  frame.playClock = playClock;
  c.state.shell.shell.front = { surface: 'main' };
  /** One kernel poll: let the production microtask chain start its slice. */
  const pump = async (ts) => {
    clock = ts;
    c.rop3Pump(ts);
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { c, log, setClock: (t) => { clock = t; }, release: () => release(), pump };
}

test('S21-01: no second MainFrame_Process or frame work runs while a 120 ms main-menu paint is pending', async () => {
  const h = menuHost();
  await h.pump(1000); // timerCB #1: Process + Render start; the paint awaits its art
  assert.equal(h.log.process, 1);
  assert.equal(h.log.paints, 1);
  for (const t of [1050, 1100]) { // later due callbacks while the transaction is still open
    await h.pump(t);
  }
  assert.equal(h.log.process, 1, 'the global frame counter advances once per completed delivery');
  assert.equal(h.log.playtime, 1, 'no frame-count work (clocks, saves, toasts) runs behind the pending paint');
  assert.equal(h.log.paints, 1);
  h.setClock(1120); // the paint completes after 120 ms
  h.release();
  await new Promise((resolve) => setImmediate(resolve));
  // MyTimer_setTimerAfterPaint @0x7e94c: delay = max(50 - 120, 10) from the completion clock.
  assert.equal(h.c.rop3.session._hostPumpDeadline, 1130, 'rearmed at completion (1120) + 10 ms floor');
  await h.pump(1121); // 1121 + 10 > 1130: the next delivery runs now
  assert.equal(h.log.process, 2);
  assert.equal(h.log.paints, 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-minigame-return-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-minigame-return-frame", async () => {
/** [P3-S21-09] Minigame teardown keeps the flushed mini image; the origin room
 *  is painted by the NEXT LoadFrame frame, not during the exit.
 *
 *  Native: MiniGame_ExitMiniGame @0x7d538 pauses the clocks (@0x7d578/
 *  @0x7d580), copies the current room into _mapToLoad (@0x7d598/0x7d59c),
 *  installs LoadFrame (@0x7d5a0) and finalizes the mini; it performs no room
 *  load or paint. MiniGame_Render @0x7dd98 calls Process @0x7ddcc and then
 *  detects the freed mini-info at @0x7ddd0-@0x7ddd8 and returns without
 *  drawing; the next LoadFrame_Process @0x6d8cc frees/reloads the origin room
 *  (@0x6d974-@0x6d978) and that frame renders it.
 *
 *  The test drives the production resolveRoP3Minigame of
 *  src/packs/rop3/adapters/minigames.js over the real scene-39 session (entry
 *  function 0 requests timed mini slot 7) with the ordinary failure result.
 */

test('S21-09: minigame exit does not repaint the old room while the return loader is pending', async () => {
  let roomPaints = 0;
  const h = await sliceHost({
    scene: 39,
    ctxExtra: {
      rop3Mini: { slot: 7 },
      disposeRoP3MiniGame: () => {},
      ROP3_MG_SUC_SWITCH: SUC_SWITCH,
      ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3,
      rop3RenderRoomWithBand: async () => { roomPaints += 1; },
      rop3ResetWorldNav: () => {},
      publishRoP3VmState: () => {},
      notify: () => {},
      drainRoP3Audio: () => {},
    },
  });
  const s = h.s;
  driveSession(s, (x) => x.wait === 'minigame');
  assert.equal(s.pendingRequest?.slot, 7, 'shipped scene 39 requests mini slot 7');
  h.c.rop3Mini = { slot: 7 };
  await h.c.resolveRoP3Minigame({ success: false });
  assert.equal(h.c.canvas.dataset.rop3MiniOutcome, 'failure');
  // MiniGame_ExitMiniGame only installs the lw4 loader: the exit frame keeps
  // the previously flushed mini image, so no room paint runs here.
  assert.equal(s.wait, 'loader');
  assert.equal(s._rop3Loader?.kind, 4);
  assert.equal(roomPaints, 0, 'no room paint during the mini exit frame');
  // The next loader Process frees/reloads the origin room and renders it.
  await h.pump(s._hostPumpDeadline + 10);
  assert.notEqual(s.wait, 'loader');
  assert.equal(roomPaints, 1, 'the loader frame paints the reloaded origin room');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-mission-after-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-mission-after-owner", async () => {
/** [P3-S21-02] A script-earned mission toast steps AFTER the owner Render.
 *
 *  Native: MainFrame_Render @0x6e654 loads nBASE_Render and calls it at
 *  @0x6e664-@0x6e66c; only after it returns does @0x6e670 pop and
 *  @0x6e674 tail-call MissionData_drawPop @0x349e0. GameData_setMissionSwitch
 *  @0x4eda4 queues a new mission synchronously (MissionData_pushData via
 *  @0x4edd4) while the owner (EventMgr_Render) is still executing, and
 *  MissionData_drawPop @0x349e4/0x34a58 pops and paints it in that same
 *  Render. So the toast is drawn over the FINISHED owner frame of the award
 *  frame, never beside the owner's still-pending async paint.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3MissionPopSlice of
 *  src/packs/rop3/adapters/frame-loop.js over the real scene-82 session and its
 *  shipped function 34 (op101 mission 10), with the frame's room paint held
 *  open.
 */

test('S21-02: the mission toast is stepped after the award frame owner paint completed', async () => {
  const events = [];
  let release = null;
  let gate = null;
  const armGate = () => { gate = new Promise((resolve) => { release = resolve; }); return gate; };
  const h = await sliceHost({
    scene: 82,
    ctxExtra: {
      rop3MissionPop: createRoP3MissionPop(),
      pushRoP3MissionPop,
      stepRoP3MissionPop,
      describeRoP3MissionPopDraw,
      rop3MissionPopBusy: false,
      rop3MissionPopShown: false,
      rop3WaitOverlayPop: null,
      rop3MissionPopOps: null,
      renderer: { ctx: {} },
      rop3HostArt: {},
      getMissionTitle: 0,
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
      paintRoP3MissionPop: (ctx, ops) => { events.push('pop'); return { ops: ops.length }; },
      rop3PaintMissionPopOps: () => { events.push('pop'); },
      rop3RenderRoomWithBand: async () => {
        events.push('room-start');
        if (gate) await gate;
        events.push('room-end');
      },
    },
    extraFunctions: ['rop3MissionPopSlice', 'rop3MissionPopDrain', 'rop3MissionPopPaint', 'rop3PaintMissionPopupOverlay'],
  });
  const s = h.s;
  driveSession(s, (x) => x.wait === null && x.funcQueue.length === 0);
  const map = s.mapsById.get(82);
  s.funcQueue.push({ id: 34, pc: 0, instructions: s.decodeFunction(map, 34) });

  let ts = 1000;
  let awarded = null;
  for (let i = 0; i < 60 && awarded === null; i += 1) {
    ts += 50;
    events.length = 0;
    gate = null;
    armGate();
    await h.pump(ts);
    const pending = events.join('|');
    assert.ok(!/pop/.test(pending), `the toast must not paint while the owner paint is pending: ${pending}`);
    release();
    gate = null;
    for (let n = 0; n < 8; n += 1) await new Promise(setImmediate);
    if (s.wait === 'yield' || s.wait === 'delay') {
      if (events.includes('pop') || h.c.canvas.dataset.rop3MissionPop !== 'idle') {
        awarded = { frame: i, events: events.join('|') };
      }
    }
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue();
    else if (s.wait === 'popup' && s.popup !== null) s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
  }
  assert.ok(awarded, 'the shipped scene-82 function 34 awards a mission');
  // drawPop @0x349e0 runs after the owner Render returned: the toast ops come
  // after the award frame's room paint completed.
  assert.match(awarded.events, /room-start\|room-end\|pop/,
    `toast order on the award frame: ${awarded.events}`);
  // And it is still the SAME frame: the toast's first panel was painted (the
  // mission step and its paint happen before the next scheduled timer).
  assert.match(awarded.events, /pop/, 'the award frame presents the first toast panel');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-notebook-retire.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-notebook-retire", async () => {
/** [P3-S21-V03] A closed minimap/mission notice cannot repaint when its first
 *  art load completes.
 *
 *  Native: MainFrame_Render @0x6e654 dispatches the CURRENT nBASE_Render
 *  (@0x6e664-@0x6e66c). MiniMap_KeyPressed @0x86ccc with _isMipimapOn == 0
 *  skips the paper-motion guard (@0x86cfc-@0x86d04), frees the minimap
 *  resources at @0x86d20 and tail-calls GameFrame_SetElementFunc @0x503a8,
 *  which loads GameFrame_Render @0x5040c and installs it through
 *  MainFrame_ElementAt @0x5042c. A closed notice is no longer the owner, so
 *  its resource work can never draw; native rendering is synchronous inside
 *  the Render. The browser's image promises are the only window: the painter
 *  must re-check the owner after every await.
 *
 *  The test runs the production paintNotebookHud of src/packs/rop3/adapters/boot.js over
 *  the shipped art and closes the leaf while the first image decode is held.
 */

test('S21-V03: a retired notebook notice paints nothing when its art load lands', async () => {
  const { boot, renderer } = await bootPack3();
  const originalLoad = renderer.loadImage.bind(renderer);
  let release = null;
  let armed = true;
  const gate = new Promise((resolve) => { release = resolve; });
  renderer.loadImage = async (...args) => { if (armed) { armed = false; await gate; } return originalLoad(...args); };
  let current = true;
  const paper = createPaperMachine({});
  const state = nbMissionOpen({ getSwitch: () => 0, inGame: true });
  const operations = renderer.ops.length;
  const paint = boot.paintNotebookHud({
    describe: ({ onPaper, paperMot, maxFrame, lcd }) => describeRoP3MissionNative({
      st: state, inGame: true, paperMot, onPaper, maxFrame, lcd, getSwitch: () => 0,
    }),
    paper,
    text: () => '',
    isCurrent: () => current,
  });
  // The first image decode is still pending; the player closes the notice
  // (CloseLeaf: GameFrame_SetElementFunc installs GameFrame_Render).
  current = false;
  release();
  const result = await paint;
  assert.equal(result?.retired, true, 'paintNotebookHud returns retired after the owner changed');
  assert.equal(renderer.ops.length, operations, 'no draw op ran for the closed notice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-popup-arrow-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-popup-arrow-clock", async () => {
/** [P3-S21-V02] The acquisition-popup arrow blinks on the ONE global MainFrame word.
 *
 *  Native: EventMgr_drawDnArrow @0x42204 reads MainFrame_Get()[0] at
 *  @0x42214-@0x4221c, computes the signed remainder 10 at @0x42220-@0x42238 and
 *  draws GUI17/18 only while remainder <= 4 (@0x4223c-@0x42244). MainFrame_Process
 *  @0x6e4d8 increments that word every timer frame (@0x6e4e8 compares the OLD
 *  count with 1000, @0x6e4ec-@0x6e4f0 increments, @0x6e4fc-@0x6e504 writes 0
 *  only for old > 1000, so the cycle includes 1000,1001,0). A popup held across
 *  the wrap therefore shows a 7-frame visible run (1000,1001,0,1,2,3,4).
 *
 *  The test drives the production rop3Pump/rop3GameSlice popup arm over the
 *  shipped scene-0 opening (first choice -> profile 10 acquisition, op102) and
 *  records the frameNo the production paintAcquisition call receives.
 */

test('S21-V02: the popup arrow follows the shared MainFrame word through the 1001->0 wrap', async () => {
  const frames = [];
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      rop3Content: null,
      getRoP3ItemName: 0, getCharName: 0, getKeywordSubect: 0, getProfileSubect: 0,
    },
  });
  const s = h.s;
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  driveSession(s, (x) => x.wait === 'popup' && x.popup !== null);
  // The shipped first choice's profile-10 acquisition notice.
  assert.equal(s.popup?.type, 3);
  assert.equal(s.popup?.profileId, 10);
  h.c.rop3.paintAcquisition = (p, names, options = {}) => { frames.push(options.frameNo); return null; };
  s._mainFrameCount = 999; // the next MainFrame_Process produces 1000
  let ts = 1000;
  for (let i = 0; i < 12; i += 1) { ts += 50; await h.pump(ts); }
  assert.deepEqual(frames.slice(0, 8), [1000, 1001, 0, 1, 2, 3, 4, 5],
    'EventMgr_drawDnArrow reads the shared MainFrame word, including the 1001->0 wrap');
  const visible = frames.map((f) => Number.isFinite(f) && (Math.trunc(f) % 10) <= 4);
  let best = 0; let run = 0;
  for (const v of visible) { run = v ? run + 1 : 0; best = Math.max(best, run); }
  assert.equal(best, 7, 'the wrap yields the native 7-frame visible run (350 ms)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-run-entry-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-run-entry-frame", async () => {
/** [P3-S21-10] A new game's lw3 load/Render runs on the next host frame.
 *
 *  Native: StartMenu_select @0x8ed88 no-save row 0 runs loadDataType(0)
 *  (@0x8ee1c) and LoadFrame_setLoadWhat(3) (@0x8ee28); setLoadWhat @0x6d750
 *  only initializes the loader (@0x6d768) and installs LoadFrame_Process/
 *  Render/NullKey (@0x6d770) — no load, no Render. The next timer frame's
 *  LoadFrame_Process @0x6d8cc handles lw3 (@0x6d964): frees the StartMenu,
 *  GameFrame_PlaytimeStart @0x6d968, loads the game resources, and Finalize
 *  @0x6d944 installs the game/event owner for that same frame's Render.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/stageRoP3Opening of
 *  src/packs/rop3/adapters/session-bridge.js + frame-loop.js: the title callback
 *  stages the opening, and the pump's next frame is the one that loads and
 *  renders it.
 */

test('S21-10: the staged new-game opening runs inside the next frame, not the input callback', async () => {
  const bridge = readFileSync(new URL('../../../src/packs/rop3/adapters/session-bridge.js', import.meta.url), 'utf8');
  assert.match(bridge, /newGame: \(\) => c\.stageRoP3Opening\(\)/,
    'StartMenu activation stages the lw3 loader request instead of opening the run');
  const opened = [];
  const noop = () => {};
  const { c } = createRop3HostContext({
    rop3: {
      session: {
        _hostPumpDeadline: 1000, nativeFaulted: false,
        game: {}, wait: null, mapId: 0, funcQueue: [], world3Hooks: {},
      },
    },
    hostAdapters: hostAdapterStubs(),
    cOverrides: {
      rop3GameMenuSlice: noop,
      rop3QuickMenuSlice: noop,
      rop3NotebookSlice: noop,
      rop3MissionPopSlice: noop,
      rop3QuickSaveBandSlice: noop,
      rop3PaintFrame: noop,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4],
      performance: { now: () => 1000 },
      // The lw3 body itself (LoadFrame_Process) is the opener.
      beginRoP3Opening: async () => { opened.push('load'); return { mapId: 0, wait: 'delay' }; },
    },
  });
  delete c.rop3WallNow;
  c.rop3MonotonicNow = () => 1000;
  c.perfNowMs = () => 1000;
  const frame = c.state.frame;
  c.state.session.gameStarted = false;
  frame.appHidden = false;
  frame.pumpLastTs = 1000;
  frame.periodMs = 50;
  frame.roomWallPendingMs = 0;
  frame.roomWallFracMs = 0;
  frame.playWallPendingMs = 0;
  let settled = null;
  const staged = c.stageRoP3Opening();
  staged.then((value) => { settled = value; });
  await new Promise(setImmediate);
  assert.equal(opened.length, 0, 'the key callback only installs the lw3 request');
  assert.equal(settled, null, 'the opening has not run before a host frame');
  c.rop3Pump(1000); // timerCB: LoadFrame_Process owns this frame
  for (let i = 0; i < 4; i += 1) await new Promise(setImmediate);
  assert.deepEqual(opened, ['load'], 'LoadFrame_Process runs once in the next frame');
  assert.deepEqual(settled, { mapId: 0, wait: 'delay' }, 'the start continues with the loaded opening');
  c.rop3Pump(1060);
  for (let i = 0; i < 4; i += 1) await new Promise(setImmediate);
  assert.deepEqual(opened, ['load'], 'no second loader frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-terminal-entry-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-terminal-entry-frame", async () => {
/** [P3-S21-07] A terminal the script enters is mounted and drawn in that frame.
 *
 *  Native: EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024 and then reads the
 *  terminal flags on the SAME pass: gameover [em+0x503] @0x4c040-@0x4c048
 *  branches to drawGameOver @0x4c270 (EventMgr_loadGameOver @0x43914 set
 *  state/cell 0 at @0x4393c and that Render draws it), staff [em+0x5c9]
 *  @0x4c04c-@0x4c054 branches to drawStaff @0x4c264 (loadStaff @0x4637c sets
 *  active at @0x4639c; the same Render draws staff Y=397). No extra scheduled
 *  callback is needed to mount a terminal.
 *
 *  The test runs the production rop3Pump/rop3GameSlice of
 *  src/packs/rop3/adapters/frame-loop.js over the shipped scene 112 entry, whose
 *  function 0 reaches op18(13) at offset 172
 *  (VFS byte offset 3830098) after a delay.
 */

test('S21-07: the gameover entered by the event tick is mounted and painted in that frame', async () => {
  const events = [];
  const go = { mounted: false, freed: false };
  const h = await sliceHost({
    scene: 112,
    ctxExtra: {
      rop3Session: { gameoverId: () => 13 },
      refreshRoP3RoomAfterTerminal: async () => {},
      rop3Host: {
        saves: {}, audio: { poll() {}, handle() {}, suspend() {}, resume() {} },
        gameover: {
          status: () => ({ mounted: go.mounted, freed: go.freed, running: true }),
          mount() { events.push('mount'); go.mounted = true; return true; },
          unmount() { events.push('unmount'); go.mounted = false; },
          tick() { events.push('tick'); },
          paint() { events.push('paint'); },
          handlePointer() { return 'none'; },
        },
        credits: {
          status: () => ({ mounted: false, done: false, running: false }),
          mount() { return false; }, unmount() {}, tick() {}, paint() {}, handlePointer() { return 'none'; },
        },
      },
    },
    extraFunctions: ['ensureRoP3GameOverMount', 'ensureRoP3CreditsMount', 'rop3DrawTerminalFrame'],
  });
  const s = h.s;
  // The pixel typewriter is abstracted: every glyph run counts as revealed.
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  let entered = null;
  for (let i = 0; i < 600 && entered === null; i += 1) {
    events.length = 0;
    const before = s.wait;
    // One production EventMgr_Render transaction per frame (the native
    // Process/Render the terminal assertion covers). The browser's own
    // presentation repaint is outside that transaction.
    await h.c.rop3GameSlice();
    if (s.wait !== before && (s.wait === 'gameover' || s.wait === 'credits')) {
      entered = { frame: i, from: before, events: [...events] };
    }
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) { try { s.advanceDialogue(); } catch { /* revealed */ } }
    else if (s.wait === 'popup' && s.popup !== null) s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
  }
  assert.equal(h.c.canvas.dataset.rop3HostError, undefined);
  assert.ok(entered, 'the shipped scene 112 entry reaches op18');
  assert.deepEqual(entered.events, ['mount', 'tick', 'paint'],
    `EventMgr_Render draws the terminal it just entered (frame ${entered.frame}): ${entered.events}`);
  assert.equal(h.c.canvas.dataset.rop3State, 'gameover');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-retired-painters.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-retired-painters", async () => {
/** [P3-S21-13] Retired bag/collection painters never write after the handoff.
 *
 *  Native: GameFrame_loadRes @0x50e28-@0x50e38 loads i/MGR_QUICK synchronously
 *  before the game frame is installed; QuickMenu_CLR closes through
 *  GameFrame_SetElementFunc (@0x897fc family) so no deferred bag completion
 *  exists. CollMain_OnMsgOpen @0x8e088 loads its resources before
 *  MainFrame_ElementAt @0x8e0f0 installs the element, and
 *  CollMain_KeyPressed @0x8f140-@0x8f14c frees them then hands off to
 *  StartMenu_OnMsgOpen(0). The browser's image promises are the only window:
 *  the production boot painters therefore re-check the live owner after every
 *  await and before ANY canvas write.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const hostSource = (name) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'host', name), 'utf8');
const quickMenuSource = hostSource('quick-menu.js');
const collectionSource = hostSource('collection-front.js');

function freshQ() {
  return {
    bag: Array.from({ length: 16 }, (_, i) => (i === 0 ? 3 : -1)),
    state: 1, sel: 0, cur0: 0, count4: 1, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0,
    cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
}

test('QuickMenu painter: a retired leaf writes no canvas op (isCurrent false after the cold load)', async () => {
  const { boot, renderer } = await bootPack3();
  const paint = (isCurrent) => boot.paintQuickMenu({
    q: freshQ(), snapshot: null, nt: false,
    text: () => '', itemName: () => '', itemDsc: () => '',
    charAt: () => -1, charName: () => '', charJob: () => '',
    isCurrent,
  });
  renderer.ops.length = 0;
  const stale = await paint(() => false);
  assert.equal(stale.retired, true, 'the painter reports the retired frame');
  assert.equal(renderer.ops.length, 0, 'CLR during the first i/MGR_QUICK/i/MGR_I load leaves the restored room untouched');
  const live = await paint(() => true);
  assert.ok(!live.retired);
  assert.ok(renderer.ops.length > 0, 'the live bag still paints its real frame');
});

test('collection painter: a retired page writes no canvas op (collection closed / view changed)', async () => {
  const { boot, renderer } = await bootPack3();
  const describe = () => [['GameMenu_drawBg']]; // forces the out-of-game background/page paint
  const text = () => '';
  renderer.ops.length = 0;
  const stale = await boot.paintCollectionFrame({ describe, text, isCurrent: () => false });
  assert.equal(stale.retired, true);
  assert.equal(renderer.ops.length, 0, 'Back during the first i/MGR_MAP_F/common-art load leaves StartMenu untouched');
  const live = await boot.paintCollectionFrame({ describe, text, isCurrent: () => true });
  assert.ok(!live.retired);
  assert.ok(renderer.ops.length > 0, 'the live collection still paints');
});

test('host wiring: bag leaf identity and collection view generation gate every paint', () => {
  assert.match(quickMenuSource, /isCurrent: \(\) => rop3QmLeaf\(c\) === leaf && leaf\.kind === 'item' && leaf\.qm === q/,
    'the bag painter owns the live leaf');
  assert.match(collectionSource, /const gen = cs\.gen \| 0;/,
    'a collection paint captures its view generation');
  assert.match(collectionSource, /isCurrent: \(\) => shellOf\(c\)\.collection === cs && \(cs\.gen \| 0\) === plan\.gen/,
    'closing or changing the collection view retires the paint');
  assert.match(collectionSource, /cs\.gen = \(cs\.gen \| 0\) \+ 1;/,
    'rop3CollSetView advances the generation');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-scheduled-advance.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-scheduled-advance", async () => {
/** [P3-S21-08] One native timer callback advances render-owned room state once.
 *
 *  Native: timerCB @0x7ea48 runs exactly one MainFrame_Process (@0x7ea68) and
 *  one MainFrame_Render (@0x7ea6c) per delivery, then re-arms the next
 *  callback (@0x7eaac). Objects_drawObject @0x83abc stores the SP_drawSprite
 *  result into resource+0x44 at @0x83f38-@0x83f3c, so a visible sprite cell
 *  steps only inside that single scheduled Map_drawMap — a browser repaint at
 *  display refresh must replay the frame, not advance it.
 *
 *  boot.renderRoom takes the host's scheduled-frame id (`advanceToken`): the
 *  first paint of a frame advances, later paints with the same id replay.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const frameLoopSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'frame-loop.js'), 'utf8');
const roomPaintSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'room-paint.js'), 'utf8');

function recordDraws(renderer) {
  const calls = [];
  const ctx = renderer.ctx;
  for (const name of ['drawImage', 'putImageData']) {
    const original = ctx[name];
    ctx[name] = function(image, ...args) {
      calls.push([name, image?.__id ?? null, image?.width, image?.height, ...args]);
      return original?.call(this, image, ...args);
    };
  }
  return calls;
}

async function animatedRoom() {
  const fixture = await bootPack3();
  const s = fixture.boot.session;
  s.resetRoP3Run();
  s.enterMap(105); // shipped animated room 107
  for (let i = 0; s.wait === 'screenFx' || s.wait === 'dialogue'; i += 1) {
    assert.ok(i < 100);
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  while ((s._mainFrameCount | 0) % 4 !== 0) s.tick(50);
  await fixture.boot.syncSceneFromVm();
  return fixture;
}

test('renderRoom: same advanceToken replays, a new token advances the room frame', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(6); // real served scene whose load has no entry event
  assert.equal(s.wait, null, 'scene 6 reaches room idle');
  s._mainFrameCount = 4;
  const r1 = await boot.renderRoom({ animate: true, advanceToken: 7 });
  const r2 = await boot.renderRoom({ animate: true, advanceToken: 7 });
  const r3 = await boot.renderRoom({ animate: true, advanceToken: 8 });
  assert.ok(r1.frameCount > 0, `the animated frame steps the room clock (${r1.frameCount})`);
  assert.equal(r2.frameCount, r1.frameCount,
    'an extra repaint inside the same scheduled frame advances nothing (timerCB runs once)');
  assert.equal(r3.frameCount, r1.frameCount + 1,
    'the next scheduled frame advances exactly once');
});

test('renderRoom: fractional tokens replay exact draw commands and advance on new tokens', async () => {
  // Objects_drawObject @0x83f38-0x83f3c draws/stores the current cell;
  // @0x83dc0-0x83dd0 increments it for the next native draw.
  const { boot, renderer } = await animatedRoom();
  const calls = recordDraws(renderer);
  let previous = 0;
  for (const token of [7, 7.25, 118.6666666667]) {
    calls.length = 0;
    const first = await boot.renderRoom({ animate: true, advanceToken: token });
    const commands = calls.splice(0);
    assert.ok(commands.length > 0);
    const replay = await boot.renderRoom({ animate: true, advanceToken: token });
    assert.equal(first.frameCount, previous + 1, 'new finite token advances exactly once');
    assert.equal(replay.frameCount, first.frameCount, 'same fractional token replays without advancing');
    assert.deepEqual(calls, commands, `token ${token} preserves the pre-increment draw stream`);
    previous = first.frameCount;
  }
});

test('renderRoom: cached draw plan preserves exact canvas commands on replay (no sprite cell step)', async () => {
  // Native: 0x83f38 SP_drawSprite + 0x83f3c stores to resource+0x44; post-draw 0x83dc0-0x83dd0
  // increments for the NEXT draw, so replaying must preserve the pre-increment draw plan.
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(105);
  while (s.wait === 'screenFx' || s.wait === 'dialogue') {
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  await boot.syncSceneFromVm();
  s._mainFrameCount = 4;

  const calls = [];
  const ctx = renderer.ctx;
  const origPut = ctx.putImageData;
  const origDraw = ctx.drawImage;
  ctx.putImageData = function(...args) {
    calls.push(['putImageData', args[1], args[2], args[0]?.width, args[0]?.height]);
    return origPut ? origPut.apply(this, args) : undefined;
  };
  ctx.drawImage = function(...args) {
    calls.push(['drawImage', args[1], args[2], args[3], args[4]]);
    return origDraw ? origDraw.apply(this, args) : undefined;
  };

  try {
    await boot.renderRoom({ animate: true, advanceToken: 7 });
    const c1 = calls.slice();
    calls.length = 0;
    await boot.renderRoom({ animate: true, advanceToken: 7 });
    const c2 = calls.slice();
    assert.ok(c1.length > 0, 'draw commands were executed');
    assert.deepEqual(c2, c1, 'replay must preserve exact pre-increment draw stream');
  } finally {
    ctx.putImageData = origPut;
    ctx.drawImage = origDraw;
  }
});

test('renderRoom without a token keeps the oracle rule (every animated call advances)', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(6);
  const r1 = await boot.renderRoom({ animate: true });
  const r2 = await boot.renderRoom({ animate: true });
  assert.equal(r2.frameCount, r1.frameCount + 1);
});

test('tokenless menu backdrop draws the stored next cell, not the scheduled replay cache', async () => {
  // GameMenu_OnMsgOpen @0x5915c draws Map_drawMap(0): a fresh draw reads
  // the resource+0x44 cell left by Objects_drawObject @0x83dc0-0x83dd0.
  const actual = await animatedRoom();
  const expected = await animatedRoom();
  const actualCalls = recordDraws(actual.renderer);
  const expectedCalls = recordDraws(expected.renderer);
  await actual.boot.renderRoom({ animate: true, advanceToken: 7.25, drawCursor: 0 });
  const scheduledCommands = actualCalls.splice(0);
  await expected.boot.renderRoom({ animate: true, drawCursor: 0 });
  expectedCalls.length = 0;
  const backdrop = await actual.boot.renderRoom({ animate: false, drawCursor: 0 });
  await expected.boot.renderRoom({ animate: false, drawCursor: 0 });
  assert.equal(backdrop.frameCount, 1, 'menu capture does not advance the room frame');
  assert.notDeepEqual(expectedCalls, scheduledCommands, 'the shipped animated object has a different next-cell draw');
  assert.deepEqual(actualCalls, expectedCalls, 'tokenless backdrop reads the current stored sprite cell');
});

for (const scene of [1, 105]) test(`production pump -> slice -> banner -> renderRoom advances once per callback in scene ${scene}`, async () => {
  // timerCB @0x7ea68/0x7ea6c runs one Process/Render. Browser repaints of
  // that same callback must retain its pre-increment Objects_drawObject plan.
  // [P3-S21-01] The Render belongs to an admitted delivery only
  // (MIDASKernelManager::timerLoop @0x9a810-@0x9a8f8 dispatches strictly when
  // now + 10 > deadline): a non-due rAF starts no banner paint of its own.
  const h = await scheduledHost({ scene });
  assert.equal(h.boot.session.wait, 'title', 'shipped entry reaches op62');
  let previousCallbacks = 0;
  for (let poll = 1; h.boot.session.game.titleBannerStep >= 0; poll += 1) {
    assert.ok(poll < 100, 'banner reaches its last frame');
    const startPaint = h.paints.length;
    const startCallbacks = h.callbacks.length;
    await h.pump(1000 + poll * 1000 / 60);
    const repaints = h.paints.slice(startPaint);
    if (h.callbacks.length === startCallbacks) {
      assert.equal(repaints.length, 0, 'no banner Render starts outside an admitted delivery');
      continue;
    }
    assert.ok(repaints.length > 0, 'banner repaint uses the real room renderer');
    const ids = new Set(repaints.map(p => p.token));
    assert.equal(ids.size, 1, 'slice and banner repaint share one scheduled-frame id');
    const callbacks = h.callbacks.length;
    assert.equal(repaints.at(-1).room.frameCount, callbacks,
      'each callback advances once, including the final banner frame');
    assert.equal(callbacks - previousCallbacks <= 1, true);
    previousCallbacks = callbacks;
  }
  assert.ok(h.callbacks.length >= 14, 'covers a full visible banner interval');
});

test('host wiring: the pump owns one advance id per scheduled frame and passes it to both painters', () => {
  // The callback sequence is published before the slice; re-arming the timer
  // afterwards cannot change the id observed by either painter.
  assert.match(frameLoopSource, /pumpState\._hostFrameSeq = \(pumpState\._hostFrameSeq \?\? 0\) \+ 1;/,
    'one new scheduled-frame id per timer callback');
  const publish = frameLoopSource.indexOf('pumpState._hostFrameSeq =');
  assert.ok(publish < frameLoopSource.indexOf('sliceResult = rop3GameSlice(c);', publish), 'publish before the production slice');
  assert.match(roomPaintSource, /const advanceToken = c\.rop3\.session\?\._hostFrameSeq \?\? 0;/,
    'dialogue/select frame paints read the scheduled-frame id');
  assert.match(roomPaintSource, /animate: Boolean\(rop3OptionOrDefault\(opts\.animate, true\)\), eventTop: !text, advanceToken,/,
    'dialogue/select frame paints pass the scheduled-frame id');
  assert.match(roomPaintSource, /animate: true, advanceToken: c\.rop3\.session\?\._hostFrameSeq \?\? 0, stepClock: opts\.advance !== false,/,
    'every room+band repaint passes the scheduled-frame id');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-select-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-select-clock", async () => {
/** [P3-S21-18] The timed-choice strip is drawn with THIS frame's wall clock.
 *
 *  Native EventMgr_drawSTimer @0x48d64 reads the current signed-64 wall-ms at
 *  @0x48ec0-@0x48ee8 BEFORE it divides the remaining time into seconds
 *  (@0x48e00-@0x48e84) and fills trunc(seconds*87/totalSec) pixels
 *  (@0x48ff8-@0x49030). EventMgr_drawSelect @0x493c8-@0x493d0 resumes a
 *  paused timer (STimerOn @0x4288c) without advancing it, draws during the
 *  current Render (@0x493f4), and only then runs the phase progression
 *  (@0x493f8-@0x4941c). The VM's post-draw close phase must stay untouched.
 *
 *  The host therefore hands the adapter the draw timestamp
 *  (`paint(sliceWallMs, sliceNow)`) instead of painting the previous elapsed
 *  value; the slice ms survives only as the anchor-less fallback.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

function makeAdapter(overrides = {}) {
  const sel = {
    options: [{ labelText: 'A' }, { labelText: 'B' }, { labelText: 'C' }],
    selected: 1, closePhase: 0, id: 4, opcode: 89,
    timerTotalSec: 10, timerLimitMs: 10000, timerElapsedMs: 0, timerPaused: false,
    timerShow: 1, timerLoaded: true, displaySeconds: 10,
    ...overrides,
  };
  const fills = [];
  const dataset = {};
  const ctx2d = {
    fillRect: (...a) => fills.push(a), strokeRect: () => {}, drawImage: () => {},
    save: () => {}, restore: () => {}, beginPath: () => {}, rect: () => {}, clip: () => {},
    translate: () => {}, scale: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const adapter = createRoP3SelectAdapter({
    session: { selectState: () => sel },
    canvas: { dataset },
    ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 45,
    selectFrameNo: () => 0,
    paintAssets: () => ({ clockBank: null, clockSprites: null, font: null }),
    publish: (key, value) => { dataset[key] = String(value); },
  });
  adapter.mount();
  return { adapter, fills, dataset, sel };
}

const barFills = (plan) => plan.plan.calls.filter((c) => c[0] === 'fill' && c[4] === 5).map((c) => c[3]);

test('10 s timed select: the pending 50 ms frame draws 09 / 78 px, not 10 / 87 px', () => {
  const { adapter } = makeAdapter();
  assert.deepEqual(barFills(adapter.drawPlan(0)), [87, 87], 'elapsed 0: bar back + full 10 s foreground');
  const pending = adapter.drawPlan(50);
  assert.deepEqual(barFills(pending), [87, 78],
    'elapsed 50 ms -> remaining 9950 ms -> floor 9 s -> trunc(9*87/10) = 78 px');
});

test('a paused timer keeps its stored elapsed (drawSelect @0x493c4 resumes without advancing)', () => {
  const { adapter, sel } = makeAdapter({ timerPaused: true });
  sel.timerElapsedMs = 5000;
  sel.displaySeconds = 5;
  const plan = adapter.drawPlan(50);
  assert.deepEqual(barFills(plan), [87, 43],
    'the pause frame draws the stored 5 s (43 px), never the pending 50 ms');
});

test('paint(50) executes the current-clock strip on the canvas', () => {
  const { adapter, fills } = makeAdapter();
  adapter.paint(50);
  const widths = fills.filter((f) => f[3] === 5).map((f) => f[2]);
  assert.deepEqual(widths, [87, 78], `bar back 87 + current-clock foreground 78 (${widths.join(',')})`);
});

test('wiring: production select frame paints before the tick with the shared draw timestamp', async () => {
  // Behavioral wiring check: the production host slice (the stack installed by
  // installRop3HostStack) with the production select adapter, seam and VM tick.
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      rop3PaintRoomAndDialogue: async () => {},
      rop3RenderRoomWithBand: async () => {},
    },
  });
  const hex = '5a0a012c2d2e01'; // op90 10 s timed select
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  h.c.rop3.session = session;
  h.c.state.session.gameStarted = true;
  h.c.state.shell.shell.menu = null;
  h.c.state.shell.shell.leaf = null;
  h.c.state.frame.roomWallPendingMs = 50;
  h.c.state.frame.roomWallFracMs = 0;
  const wall = { now: 990 };
  h.c.rop3WallNow = () => wall.now;
  h.c.nowMs = () => wall.now;
  const seam = h.c.state.session.sessionObj;
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: seam, now: () => wall.now,
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 20,
  });
  adapter.mount();
  // Observe-only wrappers around the REAL adapter paint and VM tick.
  const order = [];
  const realTick = session.tick.bind(session);
  session.tick = (ms, now) => { order.push(['tick', ms, now]); return realTick(ms, now); };
  h.c.state.session.host.select = {
    paint: (ms, now) => { order.push(['paint', ms, now]); return adapter.paint(ms, now); },
  };
  wall.now = 990;
  adapter.handleKey('down');
  // Slow first draw at 1060 after a 50 ms pump slice.
  wall.now = 1060;
  await h.c.rop3GameSlice();
  assert.equal(h.c.canvas.dataset.rop3HostError, undefined);
  assert.deepEqual(order.map((o) => o[0]), ['paint', 'tick'],
    'EventMgr_drawSTimer runs before the post-draw phase progression tick');
  assert.equal(order[0][1], 50, 'paint still receives the pump slice ms');
  assert.equal(order[0][2], 1060, 'paint receives the draw timestamp');
  assert.equal(order[1][2], 1060, 'tick banks the same draw timestamp');
  assert.equal(session.select.timerElapsedMs, 70, '1060 - 990: the full key-to-draw tail');
  const st = seam.selectState();
  assert.equal(st.timerPaused, false);
  assert.equal(st.timerPendingStartMs, null, 'the key start was consumed by the draw');
  assert.equal(st.timerLastSampleMs, 1060, 'the seam carries the STimer draw sample');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-timer-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-timer-boundary", async () => {
test('production show arms 10 ms on the rAF clock and delivers at the first strictly eligible poll', async () => {
  // MainFrame_ShowNotify @0x6e5c4 -> MyTimer_setTimer @0x7e9ec:
  // mov r2,#10 @0x7ea1c; MC_knlStartTimer @0x7ea2c. timerLoop
  // @0x9a810 adds 10, then @0x9a8f8 dispatches only on strict bhi.
  const h = await scheduledHost();
  assert.equal(h.boot.session._hostPumpDeadline, 1010);
  assert.equal(h.c.rop3FramePeriodMs, 50);
  await h.pump(1000);
  assert.deepEqual(h.callbacks, [], 'now+10 == deadline is not due');
  await h.pump(1000 + 1000 / 60);
  assert.deepEqual(h.callbacks, [1000 + 1000 / 60], 'first visible poll after show delivers');
  h.c.rop3OnAppHide();
  h.setTime(20000);
  h.c.rop3OnAppShow();
  assert.equal(h.boot.session._hostPumpDeadline, 20010);
  await h.pump(20000 + 1000 / 60);
  assert.equal(h.callbacks.at(-1), 20000 + 1000 / 60, 'resume uses the same clock and immediate boundary arm');
});

test('an unarmed extracted pump uses the 10 ms arm from this poll, independent of the previous poll', async () => {
  // MyTimer_setTimer @0x7ea1c uses 10, never the default frame period.
  // Production start/show always arm explicitly; this covers only the pump's
  // defensive unarmed fallback used by extraction fixtures, not a game state.
  const h = await scheduledHost({ arm: false });
  await h.pump(1250);
  assert.equal(h.boot.session._hostPumpDeadline, 1260,
    'unarmed fallback uses current time + 10 rather than previous poll + period');
  assert.deepEqual(h.callbacks, [], 'strict boundary arm does not invent an overdue callback');
  await h.pump(1260);
  assert.deepEqual(h.callbacks, [1260]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s22-r2-01-display.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s22-r2-01-display", async () => {
// libmidas_bridge.so display init 0x1a9e34: fdiv 0x1a9e64/0x1a9e74,
// fcsel min, fmadd spare 0x1a9e88/0x1a9e98, fmul 0.5 at 0x1a9ea0/0x1a9ea4,
// fcvtzu origin 0x1a9eb8/0x1a9ec0. Texture2D::Texture2D 0x9af5c writes the
// quad from that integer origin (0x9b088..0x9b0f0).

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

function stageCanvas(width, height) {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px',
          paddingRight: '0px',
          paddingTop: '0px',
          paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };
  return { stage, wrap, canvas };
}

test('S22-01: rop3DisplayGeometry reproduces the truncated GL quad', () => {
  const g320 = rop3DisplayGeometry(320, 480);
  assert.equal(g320.scale, 1.2000000476837158);
  assert.equal(g320.marginX, 15.999994277954102);
  assert.equal(g320.marginY, -0.0000095367431640625);
  // FCVTZU drops the near-integer half-spare; CSS centering would use 16.
  assert.equal(g320.drawX, 15);
  assert.equal(g320.drawY, 0);
  assert.equal(g320.scaledW, 288);
  assert.equal(g320.scaledH, 480.0000305175781);
  assert.deepEqual([...g320.vertices], [15, -0.000030517578125, 303, -0.000030517578125, 15, 480, 303, 480]);

  const g393 = rop3DisplayGeometry(393, 851);
  assert.equal(g393.scale, 1.6375000476837158);
  assert.equal(g393.drawX, 0);
  assert.equal(g393.drawY, 97);
  assert.equal(g393.scaledW, 393);
  assert.equal(g393.scaledH, 655);
  assert.equal(g393.marginY, 97.99999237060547);
  assert.deepEqual([...g393.vertices], [0, 99, 393, 99, 0, 754, 393, 754]);

  const g1001 = rop3DisplayGeometry(1001, 800);
  assert.equal(g1001.scale, 2);
  assert.equal(g1001.marginX, 260.5);
  assert.equal(g1001.drawX, 260);
  assert.equal(g1001.drawY, 0);
  assert.equal(g1001.scaledW, 480);
  assert.equal(g1001.scaledH, 800);
  assert.deepEqual([...g1001.vertices], [260, 0, 740, 0, 260, 800, 740, 800]);

  const g481 = rop3DisplayGeometry(481, 801);
  assert.equal(g481.scale, 2.002500057220459);
  assert.equal(g481.scaledW, 480.6000061035156);
  assert.equal(g481.scaledH, 801);
  assert.equal(g481.drawX, 0);
  assert.equal(g481.drawY, 0);
  assert.equal(g481.marginX, 0.19999313354492188);
});

test('S22-01: attachRop3Display places the frame at the truncated origin', () => {
  const phone = stageCanvas(320, 480);
  const layout = attachRop3Display(phone.canvas);
  assert.ok(layout);
  assert.equal(phone.wrap.style.position, 'absolute');
  assert.equal(phone.wrap.style.left, '15px');
  assert.equal(phone.wrap.style.top, '0px');
  assert.equal(phone.wrap.style.width, '288px');
  assert.equal(phone.wrap.style.height, '480.0000305175781px');
  assert.equal(phone.wrap.style.margin, '0');

  const tall = stageCanvas(393, 851);
  assert.ok(attachRop3Display(tall.canvas));
  assert.equal(tall.wrap.style.left, '0px');
  assert.equal(tall.wrap.style.top, '97px');
  assert.equal(tall.wrap.style.width, '393px');
  assert.equal(tall.wrap.style.height, '655px');

  const wide = stageCanvas(1001, 800);
  assert.ok(attachRop3Display(wide.canvas));
  assert.equal(wide.wrap.style.left, '260px');
  assert.equal(wide.wrap.style.top, '0px');
  assert.equal(wide.wrap.style.width, '480px');
  assert.equal(wide.wrap.style.height, '800px');
});

test('S22-01: the pack-3 session host is the only boot that installs the pack-3 presenter', async () => {
  const pack3 = await readFile(resolve(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  const session = await readFile(resolve(ROOT, 'src/packs/rop3/adapters/session.js'), 'utf8');
  // The plugin entrypoint wires the session host; it never installs the
  // presenter itself.
  assert.match(pack3, /import \{ createRop3SessionHost \} from '\.\/host\/session\.js';/,
    'the pack-3 plugin entrypoint wires createRop3SessionHost');
  assert.match(pack3, /create: createRop3SessionHost/,
    'ROP3_PLUGIN creates the session host');
  assert.equal(pack3.includes('attachRop3Display'), false,
    'the plugin entrypoint must not install the presenter directly');
  // The session host owns the one presenter install on the live canvas.
  assert.match(session, /import \{ attachRop3Display \} from '\.\.\/\.\.\/\.\.\/render\/rop1-display\.js';/,
    'host/session.js imports the pack-3 presenter');
  assert.equal(session.split('attachRop3Display(').length - 1, 1,
    'host/session.js installs the presenter exactly once');
  assert.match(session, /c\.state\.session\.display = c\.canvas \? attachRop3Display\(c\.canvas\) : null;/,
    'the presenter is installed on the live canvas');
  // No other pack entrypoint or host may install the pack-3 presenter.
  for (const pack of ['rop2', 'rop4', 'rop5', 'rop6']) {
    const dir = resolve(ROOT, 'src', 'packs', pack);
    if (!existsSync(dir)) continue;
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
      if (!String(rel).endsWith('.js')) continue;
      const file = resolve(dir, String(rel));
      assert.equal(readFileSync(file, 'utf8').includes('attachRop3Display'), false,
        `src/packs/${pack}/${String(rel).replaceAll('\\', '/')} must not install pack-3 presenter`);
    }
  }
  const display = readFileSync(resolve(ROOT, 'src/platform/classic/rop1-display.js'), 'utf8');
  assert.equal(display.includes('ORIGINAL-BUG P3-S22-R2-01:'), true);
});

const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets3/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return null;
}

const CHROME_LAUNCH_ARGS = process.platform === 'linux'
  ? ['--no-sandbox', '--use-gl=angle', '--use-angle=gl']
  : ['--no-sandbox'];

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}

// MIDASKernelManager::init2DScreen 0x9a5f4 (glViewport 0x9a610, glOrthof 0x9a65c,
// glDisable GL_DITHER 0x9a678), createTextures 0x9a468 (filter 0x46180000 = 9728
// GL_NEAREST), Texture2D::Texture2D 0x9af5c (256x512 storage, vertices +0x5c,
// UVs +0x7c), Texture2D::createTexture 0x9b740, Texture2D::update 0x9b55c.
test('S22-01: browser 481x801 fractional raster submits native vertices and avoids CSS layout quantization', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: CHROME_LAUNCH_ARGS });
  try {
    const manifest = JSON.parse(readFileSync(join(PUB, 'assets3/manifest.json'), 'utf8'));
    const rec = manifest.records.find((x) => x.name === 'mt/IMG_M_01');
    const im = manifest.images.find((x) => x.id === rec.imageIds[0]);
    const roomPngB64 = 'data:image/png;base64,' + readFileSync(join(PUB, im.src.slice(1))).toString('base64');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // 1. Shipped first-room mt/IMG_M_01 at 481x801: CSS layout quantizes 480.6000061035156
    // to 480.59375 (138 changed pixels), whereas the physical presenter matches the native
    // GL_NEAREST quad on both its WebGL backbuffer and the composited viewport screenshot.
    const roomPage = await browser.newPage({ viewport: { width: 481, height: 801 }, deviceScaleFactor: 1 });
    await roomPage.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    await roomPage.setContent('<html lang="ko"><body><main class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
    await roomPage.addStyleTag({ content: cssText });
    await roomPage.evaluate(async ({ url, png }) => {
      const mod = await import(url);
      const canvas = globalThis.document.getElementById('game');
      mod.attachRop3Display(canvas);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 240, 400);
      const img = new globalThis.Image();
      img.src = png;
      await img.decode();
      ctx.drawImage(img, 0, 60);
      await Promise.resolve();
    }, { url: `${baseUrl}/src/render/rop1-display.js`, png: roomPngB64 });

    const shotPng = (await roomPage.screenshot()).toString('base64');
    const roomCheck = await roomPage.evaluate(async ({ shotB64, quad }) => {
      const doc = globalThis.document;
      const canvas = doc.getElementById('game');
      const rect = canvas.getBoundingClientRect();
      const refCanvas = doc.createElement('canvas');
      refCanvas.width = 481;
      refCanvas.height = 801;
      const gl = refCanvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
      const compile = (type, text) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;uniform mat4 m;varying highp vec2 v;void main(){gl_Position=m*vec4(p,0.,1.);v=u;}'));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, new Float32Array([
        2 / 481, 0, 0, 0, 0, 2 / 801, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
      ]));
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.disable(gl.DITHER);
      const setAttr = (name, vals) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vals), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      };
      setAttr('u', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
      const renderRef = (verts) => {
        setAttr('p', verts);
        gl.viewport(0, 0, 481, 801);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const out = new Uint8Array(481 * 801 * 4);
        gl.readPixels(0, 0, 481, 801, gl.RGBA, gl.UNSIGNED_BYTE, out);
        return out;
      };
      const nativeRef = renderRef(quad);
      const cssQuad = [
        rect.left, 801 - rect.top - rect.height,
        rect.left + rect.width, 801 - rect.top - rect.height,
        rect.left, 801 - rect.top,
        rect.left + rect.width, 801 - rect.top,
      ];
      const cssRef = renderRef(cssQuad);
      let cssChangedPixels = 0;
      for (let i = 0; i < nativeRef.length; i += 4) {
        if (cssRef[i] !== nativeRef[i] || cssRef[i + 1] !== nativeRef[i + 1] || cssRef[i + 2] !== nativeRef[i + 2]) {
          cssChangedPixels += 1;
        }
      }

      const shotImg = new globalThis.Image();
      shotImg.src = 'data:image/png;base64,' + shotB64;
      await shotImg.decode();
      const shotCanvas = doc.createElement('canvas');
      shotCanvas.width = 481;
      shotCanvas.height = 801;
      const shotCtx = shotCanvas.getContext('2d');
      shotCtx.drawImage(shotImg, 0, 0);
      const shotTopDown = shotCtx.getImageData(0, 0, 481, 801).data;
      let screenshotDiff = 0;
      for (let y = 0; y < 801; y += 1) {
        for (let x = 0; x < 481; x += 1) {
          const si = (y * 481 + x) * 4;
          const gi = ((800 - y) * 481 + x) * 4;
          if (shotTopDown[si] !== nativeRef[gi]
              || shotTopDown[si + 1] !== nativeRef[gi + 1]
              || shotTopDown[si + 2] !== nativeRef[gi + 2]) {
            screenshotDiff += 1;
          }
        }
      }
      const presenter = doc.querySelector('[data-rop3-presentation="nearest"]');
      return {
        hasPresenter: Boolean(presenter),
        presenterSize: presenter ? [presenter.width, presenter.height] : null,
        cssRectWidth: rect.width,
        cssChangedPixels,
        screenshotDiff,
      };
    }, {
      shotB64: shotPng,
      quad: [0, 0, 480.6000061035156, 0, 0, 801, 480.6000061035156, 801],
    });
    await roomPage.close();

    assert.equal(roomCheck.cssChangedPixels, 138, 'CSS-quantized width shifts 138 pixels on mt/IMG_M_01 at 481x801');
    assert.equal(roomCheck.screenshotDiff, 0, 'viewport raster matches native float32 quad with 0 pixel differences');
    assert.equal(roomCheck.hasPresenter, true);
    assert.deepEqual(roomCheck.presenterSize, [481, 801]);

    // 2. Live ?game=3 boot at 481x801: production startRoP3 installs the physical
    // GL_NEAREST presenter and submits the exact native vertices.
    const appPage = await browser.newPage({ viewport: { width: 481, height: 801 }, deviceScaleFactor: 1 });
    await appPage.addInitScript(() => {
      globalThis.__rop3Gl = { verts: null };
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const orig = proto.bufferSubData;
      proto.bufferSubData = function (target, offset, data) {
        if (this.canvas?.dataset?.rop3Presentation === 'nearest'
            && data instanceof Float32Array && data.length === 8) {
          globalThis.__rop3Gl.verts = Array.from(data);
        }
        return orig.call(this, target, offset, data);
      };
    });
    await appPage.goto(`${baseUrl}/?game=3`, { waitUntil: 'domcontentloaded' });
    await appPage.waitForFunction(() => {
      const c = globalThis.document.getElementById('game');
      const p = globalThis.document.querySelector('[data-rop3-presentation="nearest"]');
      return c?.dataset?.game === '3' && c?.dataset?.rop3State === 'title'
        && p?.width === 481 && p?.height === 801;
    }, null, { timeout: 60_000 });
    const bootInfo = await appPage.evaluate(() => {
      const p = globalThis.document.querySelector('[data-rop3-presentation="nearest"]');
      const gl = p.getContext('webgl');
      return {
        verts: globalThis.__rop3Gl.verts,
        min: gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER),
        mag: gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER),
      };
    });
    assert.deepEqual(bootInfo.verts, [0, 0, 480.6000061035156, 0, 0, 801, 480.6000061035156, 801]);
    assert.equal(bootInfo.min, 9728);
    assert.equal(bootInfo.mag, 9728);
    await appPage.close();
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});

// MIDASKernelManager::createTextures 0x9a468 (filter 0x46180000 = 9728
// GL_NEAREST), Texture2D::Texture2D 0x9af5c (256x512 storage), Texture2D::update
// 0x9b55c (GL_TRIANGLE_STRIP, 4 vertices). The APK samples the 240x400 frame
// once with GL_NEAREST onto the physical screen; the pack-3 presenter must use
// nearest/pixelated compositor sampling so fractional CSS dimensions at
// non-integer DPR do not filter the already-correct physical backbuffer.
test('S22-01: fractional-DPR presenter uses pixelated sampling and matches native raster', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome/Edge)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: CHROME_LAUNCH_ARGS });
  try {
    const manifest = JSON.parse(readFileSync(join(PUB, 'assets3/manifest.json'), 'utf8'));
    const rec = manifest.records.find((x) => x.name === 'mt/IMG_M_01');
    const im = manifest.images.find((x) => x.id === rec.imageIds[0]);
    const roomPngB64 = 'data:image/png;base64,' + readFileSync(join(PUB, im.src.slice(1))).toString('base64');
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const cssText = readFileSync(join(PUB, 'styles.css'), 'utf8');
    const cases = [
      {
        css: [393, 851], dpr: 1.3, phys: [511, 1106],
        quad: [0, 127.3333740234375, 511, 127.3333740234375, 0, 979, 511, 979],
      },
      {
        css: [481, 801], dpr: 1.25, phys: [601, 1001],
        quad: [0, 0, 600.6000366210938, 0, 0, 1001, 600.6000366210938, 1001],
      },
    ];
    for (const c of cases) {
      const label = `${c.css[0]}x${c.css[1]} DPR ${c.dpr}`;
      const page = await browser.newPage({
        viewport: { width: c.css[0], height: c.css[1] },
        deviceScaleFactor: c.dpr,
      });
      await page.goto(`${baseUrl}/styles.css`, { waitUntil: 'domcontentloaded' });
      await page.setContent('<html lang="ko"><body><main class="stage"><div class="frame-wrap"><canvas id="game" width="240" height="400"></canvas></div></main></body></html>');
      await page.addStyleTag({ content: cssText });
      await page.evaluate(async ({ url, png }) => {
        const mod = await import(url);
        const canvas = globalThis.document.getElementById('game');
        mod.attachRop3Display(canvas);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 240, 400);
        const img = new globalThis.Image();
        img.src = png;
        await img.decode();
        ctx.drawImage(img, 0, 60);
        await new Promise((r) => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(r)));
      }, { url: `${baseUrl}/src/render/rop1-display.js`, png: roomPngB64 });
      const shotB64 = (await page.screenshot()).toString('base64');
      const check = await page.evaluate(async ({ shot, quad, phys }) => {
        const doc = globalThis.document;
        const canvas = doc.getElementById('game');
        const presenter = doc.querySelector('[data-rop3-presentation="nearest"]');
        const ref = doc.createElement('canvas');
        ref.width = phys[0];
        ref.height = phys[1];
        const gl = ref.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false });
        const compile = (type, text) => {
          const s = gl.createShader(type);
          gl.shaderSource(s, text);
          gl.compileShader(s);
          return s;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 u;uniform mat4 m;varying highp vec2 v;void main(){gl_Position=m*vec4(p,0.,1.);v=u;}'));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
        gl.linkProgram(prog);
        gl.useProgram(prog);
        gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'm'), false, new Float32Array([
          2 / phys[0], 0, 0, 0, 0, 2 / phys[1], 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
        ]));
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.disable(gl.DITHER);
        const setAttr = (name, vals) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vals), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, name);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        };
        setAttr('u', [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0]);
        setAttr('p', quad);
        gl.viewport(0, 0, phys[0], phys[1]);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const nativeRef = new Uint8Array(phys[0] * phys[1] * 4);
        gl.readPixels(0, 0, phys[0], phys[1], gl.RGBA, gl.UNSIGNED_BYTE, nativeRef);
        const shotImg = new globalThis.Image();
        shotImg.src = 'data:image/png;base64,' + shot;
        await shotImg.decode();
        const shotCanvas = doc.createElement('canvas');
        shotCanvas.width = shotImg.width;
        shotCanvas.height = shotImg.height;
        const shotCtx = shotCanvas.getContext('2d');
        shotCtx.drawImage(shotImg, 0, 0);
        const shotTopDown = shotCtx.getImageData(0, 0, shotCanvas.width, shotCanvas.height).data;
        let screenshotDiff = 0;
        for (let y = 0; y < phys[1]; y += 1) {
          for (let x = 0; x < phys[0]; x += 1) {
            const si = (y * shotCanvas.width + x) * 4;
            const gi = ((phys[1] - 1 - y) * phys[0] + x) * 4;
            if (shotTopDown[si] !== nativeRef[gi]
                || shotTopDown[si + 1] !== nativeRef[gi + 1]
                || shotTopDown[si + 2] !== nativeRef[gi + 2]) {
              screenshotDiff += 1;
            }
          }
        }
        const pg = presenter.getContext('webgl');
        const back = new Uint8Array(presenter.width * presenter.height * 4);
        pg.readPixels(0, 0, presenter.width, presenter.height, pg.RGBA, pg.UNSIGNED_BYTE, back);
        let backbufferDiff = 0;
        for (let i = 0; i < nativeRef.length; i += 4) {
          if (back[i] !== nativeRef[i] || back[i + 1] !== nativeRef[i + 1] || back[i + 2] !== nativeRef[i + 2]) {
            backbufferDiff += 1;
          }
        }
        return {
          screenshotSize: [shotCanvas.width, shotCanvas.height],
          presenterSize: [presenter.width, presenter.height],
          imageRendering: globalThis.getComputedStyle(presenter).imageRendering,
          screenshotDiff,
          backbufferDiff,
        };
      }, { shot: shotB64, quad: c.quad, phys: c.phys });
      assert.deepEqual(check.presenterSize, c.phys, `presenter covers physical pixels at ${label}`);
      assert.deepEqual(check.screenshotSize, c.phys, `screenshot covers physical pixels at ${label}`);
      assert.equal(check.backbufferDiff, 0, `presenter backbuffer matches native quad at ${label}`);
      assert.equal(check.screenshotDiff, 0, `composited raster matches native quad at ${label}`);
      assert.equal(check.imageRendering, 'pixelated', `presenter uses nearest sampling at ${label}`);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s22-r2-03-title-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s22-r2-03-title-latch", async () => {
// MainFrame_setTouchPoint 0x6e0f4 keeps the first positive X (0x6e11c..0x6e130).
// MainMenu_Render 0x70c4c consumes it only at 0x70edc through
// MainMenu_checkTouchPoint 0x70afc: a new row is selected once (0x70b68) and
// OK (-5 at 0x70bf8) waits until that row is already current.
// StartMenu_Render 0x8ebb8 returns at 0x8ebd8 while paperMot != 0x11 and
// consumes one act at 0x8ed54.

const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8')));

function title(readyRef, opts = {}) {
  let ready = opts.initialReady ?? false;
  const native = {
    paint() {},
    key: () => 'menu',
    paintMenu() {},
    resetMenu() {},
    paintStart() {},
    openStart() {},
    startMoved() {},
    startReady: () => readyRef?.() ?? ready,
    paintConfirm() {},
    openConfirm() {},
    paintQuit() {},
    openQuit() {},
    quitReady: () => true,
  };
  const adapter = createRoP3TitleAdapter({
    session: {
      titleActivate: () => true,
      titleHasSave: () => opts.hasSave ?? false,
      titleOnPhase: () => {},
      titleReadData: () => ({ hasKg: opts.hasKg ?? false }),
      titleTouchSfx: () => {},
    },
    titleNative: native,
    touch: () => layouts,
    publish: () => {},
  });
  adapter.mount();
  adapter.handleKey('OK');
  return {
    adapter,
    setReady(value) { ready = value; },
  };
}

test('S22-03: two main-menu DOWNs before Render select help once and do not open it', async () => {
  const { adapter } = title();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);
  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  assert.equal(adapter.handlePointer(121, 180), 'touch-dropped');
  assert.equal(adapter.status().menuSel, 0);
  assert.equal(adapter.status().phase, 'menu');
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 1);
  assert.equal(adapter.status().phase, 'menu');
});

test('S22-03: a Start tap during the opening paper is consumed once when paperMot is 0x11', async () => {
  let ready = false;
  const { adapter } = title(() => ready);
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.handlePointer(118, 229), 'touch-pending');
  assert.equal(adapter.status().startSel, 0);
  await adapter.tick();
  assert.equal(adapter.status().startSel, 0);
  assert.equal(adapter.status().phase, 'start');
  ready = true;
  await adapter.tick();
  assert.equal(adapter.status().startSel, 2);
  assert.equal(adapter.status().phase, 'start');
});

// RestartQ_OnMsgOpen 0x8c4e4 (0x8c54c..0x8c558 -> stuSetPage(6) 0x90154 ->
// MainFrame_ElementPointXY 0x6e298 -> MainFrame_initTouchPoint 0x6e1d8 +
// stuClear 0x8fe3c) clears any queued point/act when transitioning between
// same-phase confirm pages (restart -> restartQ).
test('S22-03: queued No tap on Restart is cleared when keyboard enters RestartQ before Render', async () => {
  const { adapter } = title(() => true, { hasSave: true, hasKg: true, initialReady: true });
  adapter.handleKey('OK'); // menu -> start (curSel = 1, continue)
  adapter.handleKey('up'); // curSel = 0 (restart)
  adapter.handleKey('OK'); // start -> confirm(restart)
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restart');

  assert.equal(adapter.handlePointer(158, 288), 'touch-pending');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'confirm:restartQ');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restartQ');

  await adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'restartQ');

  // Fresh No tap on RestartQ (page 6 act 15002: [138,197)x[254,287)) still works on the next Render.
  assert.equal(adapter.handlePointer(158, 270), 'touch-pending');
  await adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().confirmKind, null);
});

// MainMenu_OnMsgOpen 0x71368 and StartMenu_OnMsgOpen 0x8f04c install their
// touch pages through stuSetPage 0x90154 -> MainFrame_initTouchPoint 0x6e1d8,
// clearing stale touches across same-phase re-entry and unmount.
test('S22-03: same-phase re-entry and unmount discard queued title points', async () => {
  const { adapter } = title(() => true, { hasSave: true, hasKg: true, initialReady: true });
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().menuSel, 0);

  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  adapter.returnToMainMenu({ full: 0 });
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 0);

  assert.equal(adapter.handlePointer(120, 180), 'touch-pending');
  adapter.unmount();
  adapter.mount();
  await adapter.tick();
  assert.equal(adapter.status().menuSel, 0);

  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 1);
  assert.equal(adapter.handlePointer(118, 229), 'touch-pending');
  adapter.returnToStartMenu();
  await adapter.tick();
  assert.equal(adapter.status().startSel, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s23-cash-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s23-cash-cursor", async () => {
/** S23-06 — the paid event-notice cursor switch reaches Cursor_initValue.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    GameData_setCashSwitch @0x4f1a4 writes the 2-bit switch 0 = 1 for the
 *    event-notice purchase (slot 0: @0x4f264 jump table -> @0x4f318) and for
 *    the full item bundle (slot 4: @0x4f284-@0x4f294). Every map load runs
 *    Cursor_initValue @0x37200, whose @0x372d8-@0x372fc block calls
 *    GameData_getCashSwitch(0) @0x4cf68, tests the signed byte == 1 and
 *    stores _isCursorAllert (Cursor_drawCursor @0x35f10-@0x35f24 then picks
 *    the ordinary cursor motion+4 over a checkpoint).
 *
 *  The test drives the real VM map load and the real saves adapter (the c_d
 *  lane saveType(1) writes), never a hand-built cursor block.
 */


function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeSession(hooks = {}) {
  return new RoP3GameSession({
    maps: [{ id: 0, imageId: 0, conditions: { count: 0, chunks: [] }, functions: [], strings: [] }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    world3Hooks: hooks,
  });
}

test('S23-06 Cursor_initValue @0x37200 seeds _isCursorAllert from the map-load cash switch', () => {
  const paid = makeSession({ cashSwitch0: () => 1 });
  paid.loadMap(0);
  assert.equal(paid.world3.isCursorAllert, 1, 'GameData_getCashSwitch(0)==1 -> _isCursorAllert=1 @0x372fc');
  assert.equal(paid.world3.bCursorCheckPoint, 0, 'Cursor_initValue clears the checkpoint latch @0x37300-@0x37304');

  const fresh = makeSession();
  fresh.loadMap(0);
  assert.equal(fresh.world3.isCursorAllert, 0, 'a fresh (zeroed) bank keeps the paid cursor off');

  const other = makeSession({ cashSwitch0: () => 2 });
  other.loadMap(0);
  assert.equal(other.world3.isCursorAllert, 0, 'the native test is signed byte == 1, not !0');
});

test('S23-06 the persisted c_d purchase lane is what the map load reads', async () => {
  const mod = await import("../../../src/packs/rop3/presentation/ui/index.js?__m=13");
  const w = mod.wireRoP3CashCursor;
  assert.equal(typeof w, 'function', 'the host must expose the saves->VM cash wiring');

  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish: () => {} });
  assert.equal(saves.loadCashData().cash[0], 0, 'fresh profile: zeroed c_d lane');
  // MTX_Result_CB @0x7f9d4 -> GameData_setCashSwitch(0,1) -> saveType(1),
  // the exact call the net adapter makes on a completed purchase.
  assert.equal(saves.saveCashPurchase({ itemSlots: [], cash: [1, 0, 0, 0, 2], collItem: [0, 0, 0, 0] }), true);
  assert.deepEqual(saves.loadCashData().cash, [1, 0, 0, 0, 2]);

  const session = makeSession();
  assert.equal(w(session, saves), true);
  session.loadMap(0);
  assert.equal(session.world3.isCursorAllert, 1, 'the bought 느낌표 cursor is live on the next map load');

  // The slot-4 bundle writes switch 0 too (@0x4f284-@0x4f294).
  const bundleSaves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish: () => {} });
  bundleSaves.saveCashPurchase({ itemSlots: [], cash: [1, 1, 1, 1, 2], collItem: [1, 1, 1, 1] });
  const bundle = makeSession();
  w(bundle, bundleSaves);
  bundle.loadMap(0);
  assert.equal(bundle.world3.isCursorAllert, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s23-hide-notify.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s23-hide-notify", async () => {
/** S23-V02 — app hide dispatches NetMenu_HideNotify and cancels a pending rank.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    onPauseApp @0x84e18 unconditionally branches to MainFrame_HideNotify
 *    @0x6e5f4, which calls the installed element hide callback
 *    (@0x6e61c-@0x6e620) BEFORE stopping the menu timer. NetMenu_SetElementFunc
 *    @0x80d10 installs NetMenu_HideNotify @0x80ccc: connType 4/5 return
 *    (@0x80ce0-@0x80ce8), the live _isConnect byte 0 returns (@0x80cf0-
 *    @0x80cfc), else Network_Error @0x7f740 runs: changeNetState(0,2)
 *    @0x7f754-@0x7f75c (state 23 for serverType 4 @0x7f76c) and Network_Close
 *    @0x7f768 -> @0x7f6c8 (disarm + flag 0).
 *
 *  The test drives the real front/net adapters and the deferred local service;
 *  the host route (src/packs/rop3/adapters/frame-loop.js rop3OnAppHide) calls the
 *  same hideNotify.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeWorld({ live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 } } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const storage = fakeStorage();
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const session = {
    frontPaper: () => paper,
    frontAudio: () => {},
    frontExit: () => {},
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => {},
    frontRankLive: () => live,
    frontKgExists: () => false,
    frontMainSel: () => 4,
    frontResetMainFrame: () => {},
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish });
  const service = createRoP3OfflineService({ storage, defer: (fn) => queue.push(fn), now: () => new Date(2026, 9, 17) });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter({ publish, session, touch: () => layouts, content: () => content, now: () => 1_000_000 }, { net });
  front.mount();
  return { published, front, flush: () => { while (queue.length) queue.shift()(); } };
}

function toPendingRank(w) {
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> RankMain
  w.front.handleKey(-5); // row 0 -> connType 0, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0), state 1, flag 1
}

test('S23-V02 a pending rank request is cancelled by the app-hide notify', () => {
  const w = makeWorld();
  assert.equal(typeof w.front.hideNotify, 'function', 'the front adapter must expose the element hide callback');
  toPendingRank(w);
  assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [1, true, true]);
  assert.equal(w.front.hideNotify(), 'net-error');
  assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [2, false, false]);
  assert.equal(w.published.rop3NetHide, '2');
  w.flush(); // the deferred local success must be dropped, never reach state 3
  assert.equal(w.front.status().netState, 2);
  assert.equal(w.published.rop3NetDropped, '0');
  assert.notEqual(w.published.rop3NetRank, '0:0');
  // The state-2 error popup has NO cancel arm (NetMenu_KeyPressed @0x82fc8
  // ignores non-OK keys); OK runs KeyClear -> RankMain for connType 0.
  assert.equal(w.front.handleKey(-16), 'ignore');
  assert.equal(w.front.handleKey(-5), 'rankmain');
  assert.equal(w.front.status().surface, 'rankmain');
});

test('S23-V02 connType 4/5 and _isConnect==0 are exempt; a completed board is untouched', () => {
  const w = makeWorld();
  w.front.enterNet({ conn: 4, init: 0, state: 0 }); // SMS consent element
  assert.equal(w.front.status().connType, 4);
  assert.equal(w.front.hideNotify(), 'none');
  const w2 = makeWorld();
  w2.front.enterNet({ conn: 5, init: 0, state: 0 });
  assert.equal(w2.front.status().connType, 5);
  assert.equal(w2.front.hideNotify(), 'none');

  const done = makeWorld();
  toPendingRank(done);
  done.flush(); // success -> state 3, Network_Close clears flag
  assert.deepEqual([done.front.status().netState, done.front.status().pending, done.front.status().armed], [3, false, false]);
  assert.equal(done.front.hideNotify(), 'none');
  assert.equal(done.front.status().netState, 3);
});

test('S23-V02 a hide after the answer never rewrites the board frame', () => {
  const w = makeWorld();
  toPendingRank(w);
  w.front.hideNotify();
  // The hidden screen paints its native state-2 message on resume.
  const calls = w.front.frame().describe(ENV);
  assert.ok(calls.some((c) => c[0] === 'HF_DrawTextAnchorH2' && c[5] === 'T8:0'), 'state-2 error body T_NET 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s23-rank-footer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s23-rank-footer", async () => {
/** S23-02 — NetMenu_drawRankDetail's personal footer is unconditional.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    NetMenu_drawRankDetail @0x810a8. The zero-to-three leaderboard loop
 *    @0x810c4-@0x81138 ends on EVERY path at HF_SetColor(0xd2cbbd)
 *    @0x8113c-@0x81140, Network_getRankNum(0) @0x81144-@0x81148 and the
 *    sprintf("%d%s") @0x81150-@0x81178. There is no zero-rank test: a local
 *    success answer with no played record draws 0위 and
 *      state 3 (rankType 0): 0% at (124,283) and 미해결 (T_NET 9) at (174,283);
 *      state 4 (rankType 1): 기록없음 (T_NET 10) at (142,283).
 *
 *  The test drives the committed production path: the front adapter opens
 *  CommMenu -> RankMain -> the NetMenu confirmation, the deferred local
 *  service answers the empty board, and the real net frame is described.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const textOf = (tok) => rop3NotebookText(tok, { bankText: (b, id) => content.textBanks?.[ROP3_TEXT_BANKS[b]]?.entries?.[id] ?? null });
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };
const ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: LCD, gui16: [120, 30], frameNo: 0, text: textOf };

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/** Fresh browser profile: no played record on either board. */
function makeWorld() {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const storage = fakeStorage();
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 };
  const session = {
    frontPaper: () => paper,
    frontAudio: () => {},
    frontExit: () => {},
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => {},
    frontRankLive: () => live,
    frontKgExists: () => false,
    frontMainSel: () => 4,
    frontResetMainFrame: () => {},
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish });
  const service = createRoP3OfflineService({ storage, defer: (fn) => queue.push(fn), now: () => new Date(2026, 9, 17) });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter({ publish, session, touch: () => layouts, content: () => content, now: () => 1_000_000 }, { net });
  front.mount();
  return { front, flush: () => { while (queue.length) queue.shift()(); } };
}

const netCalls = (front) => front.frame().describe(ENV);
const findCall = (calls, name, ...prefix) => calls.find((c) => c[0] === name && prefix.every((v, i) => c[i + 1] === v));

test('S23-02 state 3: an empty local board still draws the native 0위 / 0% / 미해결 footer', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // CommMenu -> RankMain (row 0)
  w.front.handleKey(-5); // RankMain row 0 -> connType 0, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0)
  assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 1]);
  w.flush(); // deferred D1 answer: empty board, rankNum 0
  assert.equal(w.front.status().netState, 3);
  const calls = netCalls(w.front);
  assert.deepEqual(findCall(calls, 'DM_FillRectRGB', 'BUF', 137), ['DM_FillRectRGB', 'BUF', 137, 282, 1, 13, 0xa29c94]);
  assert.deepEqual(findCall(calls, 'HF_DrawText', 'BUF', 35), ['HF_DrawText', 'BUF', 35, 283, 'S:0위']);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 124), ['HF_DrawTextAnchorH', 'BUF', 124, 283, 'S:0%', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 174), ['HF_DrawTextAnchorH', 'BUF', 174, 283, 'T8:9', undefined, 1]);
});

test('S23-02 state 4: an empty 타임어택 board draws 0위 and 기록없음 at (81/142,283)', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> RankMain
  w.front.handleKey(-1); // row 0 -> row 1 (타임어택)
  w.front.handleKey(-5); // RankMain row 1 -> connType 1, net state 0
  w.front.handleKey(-5); // 예 -> Network_Connect(0)
  w.flush(); // deferred D1 answer: empty board, rankNum 0, rankFlag 0
  assert.equal(w.front.status().netState, 4);
  const calls = netCalls(w.front);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 81), ['HF_DrawTextAnchorH', 'BUF', 81, 283, 'S:0위', undefined, 2]);
  assert.deepEqual(findCall(calls, 'HF_DrawTextAnchorH', 'BUF', 142), ['HF_DrawTextAnchorH', 'BUF', 142, 283, 'T8:10', undefined, 1]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s23-touch-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s23-touch-phase", async () => {
/** S23-05 — the front surfaces consume a touch at the Render tail.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    MainFrame_setTouchPoint @0x6e0f4 stores the FIRST point while x > 0
 *    (@0x6e118-@0x6e12c) and nothing else; MainFrame_initTouchPoint @0x6e1d8
 *    clears it. CommMenu_Render @0x70824 returns at @0x70848-@0x70854 while
 *    paperMot != 0x11 WITHOUT clearing the point; when it is 0x11 the arm
 *    draws the current selection and only then runs stuExistActCode +
 *    CommMenu_checkTouchPoint @0x70920-@0x70934 (whose tail is initTouchPoint).
 *    InqueryMenu_Render has the same gate/tail (@0x70a20 / @0x70ac4-@0x70ae0);
 *    SurveyMain_Render @0x6fd38 / @0x6fdd0; NetMenu_Render @0x81828 /
 *    @0x81a6c. A tap therefore changes the NEXT frame, never the frame that
 *    was already drawn, and a tap during the paper opening survives until the
 *    first ready render.
 *
 *  The test drives the production adapters (handlePointer + frame().describe).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

function fakeStorage() {
  return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
}

function makeWorld({ now = () => 1_000_000 } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const queue = [];
  const paper = createPaperMachine({ inGame: () => false });
  const session = {
    frontPaper: () => paper,
    frontAudio: () => {},
    frontExit: () => {},
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => {},
    frontRankLive: () => ({ playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 }),
    frontKgExists: () => false,
    frontMainSel: () => 4,
    frontResetMainFrame: () => {},
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish });
  const service = createRoP3OfflineService({ storage: fakeStorage(), defer: (fn) => queue.push(fn), now: () => new Date(2026, 9, 17) });
  const net = createRoP3NetAdapter({ publish, session }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter({ publish, session, touch: () => layouts, content: () => content, now }, { net });
  front.mount();
  return { front, paper, flush: () => { while (queue.length) queue.shift()(); } };
}

/** The paper-opening motion needs this many frame cells before 0x11. */
const slowPaper = () => (key, action) => (action === 0x0f ? 5 : 0);
const opsEnv = (w, maxFrame = slowPaper()) => ({ paper: w.paper, bgCell: 0, frameNo: 0, maxFrame, lcd: LCD, text: () => '' });
const selectedRow = (plan) => (plan.draws ?? []).filter((d) => d.kind === 'hftext' && d.outline !== undefined).map((d) => d.text);

test('S23-05 CommMenu: a tap during the opening is kept and the settling frame draws the OLD selection', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving', 'CommMenu_Render @0x70848 leaves the point pending');
  const env = opsEnv(w);
  let plans = [];
  for (let i = 0; i < 5; i += 1) plans.push(w.front.frame().describe(env));
  assert.ok(plans.every((p) => selectedRow(p).length === 0), 'the body never draws while the paper moves');
  const settling = w.front.frame().describe(env); // cell 5 -> settle: gate sees 0x11, body draws row 0
  assert.equal(w.paper.paperMot, 0x11);
  assert.deepEqual(selectedRow(settling), ['랭킹보기'], 'first ready render draws the pre-touch selection, then consumes @0x70920');
  const next = w.front.frame().describe(env);
  assert.deepEqual(selectedRow(next), ['아이템 구매'], 'the move is visible from the next paint');
  assert.equal(w.front.status().surface, 'comm');
});

test('S23-05 CommMenu: an already-open tap also applies after the draws, never before them', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  for (let i = 0; i < 6; i += 1) w.front.frame().describe(opsEnv(w)); // settle
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  assert.equal(w.front.status().surface, 'comm', 'no surface change at the tap');
  const moveFrame = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(moveFrame), ['랭킹보기'], 'the frame being painted still shows row 0');
  assert.equal(w.front.status().surface, 'comm', 'CommMenu_checkTouchPoint moves the cursor at the tail');
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  const activateFrame = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(activateFrame), ['아이템 구매'], 'the confirming frame still draws the selected row 1');
  assert.equal(w.front.status().surface, 'cash', 'CommMenu_checkTouchPoint activates row 1 at the tail');
});

test('S23-05 InqueryMenu: a tap during the opening survives the @0x70a20 gate', () => {
  const w = makeWorld();
  w.front.open('inquiry', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  const page = layouts['td/T_D_MM'].pages[0x1a];
  const z = page.zones.find((zn) => zn.act === 15000);
  assert.ok(z, 'the notice page has its cancel zone');
  const x = (page.originX ?? 0) + Math.round((z.x1 + z.x2) / 2);
  const y = (page.originY ?? 0) + Math.round((z.y1 + z.y2) / 2);
  assert.equal(w.front.handlePointer(x, y), 'paper-moving');
  for (let i = 0; i < 5; i += 1) {
    w.front.frame().describe(opsEnv(w));
    assert.equal(w.front.status().surface, 'inquiry', 'no action while the paper moves');
  }
  w.front.frame().describe(opsEnv(w)); // settling frame: notice drawn, then the tail cancels
  assert.equal(w.front.status().surface, null, 'InqueryMenu_checkTouchPoint act 15000 -> key -16 after the draw');
});

test('S23-05 SurveyMain: the settle render draws the Yes/No, then the retained tap confirms', () => {
  const w = makeWorld();
  w.front.open('surveymain', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  const page = layouts['td/T_D_MM'].pages[0x25];
  const z = page.zones.find((zn) => zn.act === 15001);
  assert.ok(z, '예 zone');
  const x = (page.originX ?? 0) + Math.round((z.x1 + z.x2) / 2);
  const y = (page.originY ?? 0) + Math.round((z.y1 + z.y2) / 2);
  assert.equal(w.front.handlePointer(x, y), 'paper-moving');
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(opsEnv(w));
  assert.equal(w.front.status().surface, 'surveymain');
  const settling = w.front.frame().describe(opsEnv(w));
  assert.ok(settling.draws.some((d) => d.kind === 'hftext' && d.text === content.textBanks['t/T_SYS'].entries[0]), 'the 예 label was drawn before the tail');
  assert.equal(w.front.status().surface, 'net');
  assert.equal(w.front.status().netState, 1);
});

test('S23-05 (1) MainFrame_setTouchPoint @0x6e118-0x6e124: pending x==0 is replaced by next touch (0,240) then (120,240)', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(0, 240), 'paper-moving');
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving', 'pending x==0 must be replaced by (120,240) @0x6e11c cmp/bxgt');
  const env = opsEnv(w);
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(env);
  const settling = w.front.frame().describe(env); // settle to 0x11
  assert.equal(w.paper.paperMot, 0x11);
  assert.deepEqual(selectedRow(settling), ['랭킹보기'], 'first ready render draws pre-touch selection, then tail consumes (120,240)');
  const next = w.front.frame().describe(env);
  assert.deepEqual(selectedRow(next), ['아이템 구매'], '(120,240) selects row 1 natively');
});

test('S23-05 (2) MainFrame_PointPress @0x6e498: stuOnEvent @0x8fd84 updates act on every DOWN while positive coordinates survive', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.equal(w.front.handlePointer(120, 240), 'paper-moving');
  // (214, 111) is in cancel zone (act 15000) of CommMenu page 0x2c
  assert.equal(w.front.handlePointer(214, 111), 'paper-moving', 'stuOnEvent updates act to 15000 while (120,240) survives');
  const env = opsEnv(w);
  for (let i = 0; i < 5; i += 1) w.front.frame().describe(env);
  w.front.frame().describe(env); // settling frame: tail consumes act 15000 -> cancel
  assert.equal(w.front.status().surface, null, 'act 15000 cancels CommMenu to MainMenu');
});

test('S23-05 (3) stuSetPage @0x9017c / MainFrame_ElementPointXY @0x6e298: menu install clears touch point and act code', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  for (let i = 0; i < 6; i += 1) w.front.frame().describe(opsEnv(w)); // settle
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 240), 'touch-pending');
  // Enter before painting opens RankMain
  w.front.handleKey(-5);
  assert.equal(w.front.status().surface, 'rankmain');
  const frame1 = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(frame1), ['종합랭킹'], 'RankMain opens with row 0 selected');
  const frame2 = w.front.frame().describe(opsEnv(w));
  assert.deepEqual(selectedRow(frame2), ['종합랭킹'], 'pending touch was cleared on menu install, staying on row 0');
});

test('S23-05 (4) NetMenu_Render @0x81814/@0x81a6c: background draws paper 17 before input tail consumes tap into paper 18', () => {
  const w = makeWorld();
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
  assert.equal(w.front.status().netState, 0);
  assert.equal(w.paper.paperMot, 0x11);

  // Tap 예 zone (page 0x1e, act 15001)
  w.front.handlePointer(78, 289);

  const plan = w.front.frame();
  assert.equal(plan.surface, 'net');

  const maxFrame = () => 3;
  const paperOps = (arg) => w.paper.drawPaper(arg, (mot) => maxFrame('GMP', mot)).ops
    .map((op) => (op.kind === 'sprite' ? { ...op, sprite: 'GMP' } : { kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb }));
  const bgOps = () => [{ kind: 'clear', x: 0, y: 0, w: LCD.W, h: LCD.H, color: '#000000' }, { kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: 0, x: LCD.CX, y: LCD.CY, flags: 0x12 }];

  // Production path in boot.js paintFrontFrame: describe with deferConsume, materialize ops via rop3NotebookOps, then consume
  const calls = plan.describe({ paperMot: () => w.paper.paperMot, maxFrame, lcd: LCD, gui16: [120, 30], frameNo: 0, text: () => '', deferConsume: true });
  const ops = rop3NotebookOps(calls, {
    text: () => '', cat: null, lcd: LCD, mainSel: 0, frameNo: 0, paperMot: () => w.paper.paperMot,
    defaultBg: () => [...bgOps(), ...paperOps(1)], bg: bgOps, paper: (arg) => paperOps(arg),
  });

  const gmpSprites = ops.filter((op) => op.kind === 'sprite' && op.sprite === 'GMP');
  assert.ok(gmpSprites.length > 0, 'must materialize GMP paper ops');
  assert.equal(gmpSprites[0].action, 17, 'GameMenu_drawDefaultBg @0x81814 must draw paper 17 before tail @0x81a6c');
  assert.equal(w.paper.paperMot, 17, 'paper stays 17 while frame ops materialize');
  assert.equal(w.front.status().netState, 0, 'netState stays 0 until tail consume');

  // Input tail NetMenu_checkTouchPoint @0x81a6c runs after draw-op materialization/paint
  if (typeof plan.consume === 'function') plan.consume();
  else if (typeof calls.consume === 'function') calls.consume();

  assert.equal(w.paper.paperMot, 18, 'tail consume updates paper to 18');
  assert.equal(w.front.status().netState, 1, 'tail consume advances netState to 1');
});

// NetMenu_changeNetState @0x82728 always tails NetMenu_SetElementFunc
// @0x80d10, whose tail @0x80d64 calls MainFrame_ElementPointXY @0x6e298.
// That clears coordinates via MainFrame_initTouchPoint @0x6e2bc, then the
// act code via stuInitActCode @0x6e228. Network_checkConnTime @0x7fd14-
// @0x7fd2c calls Network_Error once elapsed > 50000: state 1 -> state 2.
for (const point of [
  { label: 'a pending point and Yes act', x: 78, y: 289 },
  { label: 'a pending point outside the touch zones', x: 120, y: 200 },
]) {
  test(`S23-05 NetMenu_SetElementFunc clears ${point.label} before the timeout popup consumes input`, () => {
    let nowMs = 1_000_000;
    const w = makeWorld({ now: () => nowMs });
    w.front.open('comm', 1);
    w.front.handleKey(-5); // RankMain
    w.front.handleKey(-5); // NetMenu state 0, ranking confirmation
    w.front.handleKey(-5); // Network_Connect(0), state 1; local answer is deferred
    assert.deepEqual([w.front.status().surface, w.front.status().netState, w.front.status().pending], ['net', 1, true]);
    assert.equal(w.front.handlePointer(point.x, point.y), 'touch-pending');

    nowMs += 50_001;
    const frame = w.front.frame();
    const env = { ...opsEnv(w), paperMot: () => w.paper.paperMot, gui16: [120, 30] };
    frame.describe(env); // NetMenu_Render: connecting draws -> Network_checkConnTime -> changeNetState(0,2) -> input tail @0x81a6c
    assert.deepEqual([w.front.status().netState, w.front.status().pending, w.front.status().armed], [2, false, false]);
    assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 2],
      'NetMenu_SetElementFunc must clear the pending point AND act so the new error popup stays open');
    w.front.frame().describe(env);
    w.flush(); // the delayed ranking answer is dropped after Network_Close
    assert.deepEqual([w.front.status().surface, w.front.status().netState], ['net', 2]);

    assert.equal(w.front.handlePointer(120, 200), 'touch-pending', 'only a fresh tap acknowledges the popup');
    w.front.frame().describe(env);
    assert.equal(w.front.status().surface, 'rankmain');
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-cr3-round3", async () => {
test('attachRop3Display passes exactScale for fractional DPR frame-wrap alignment', () => {
  const rect = { left: 0, top: 0, width: 241, height: 401 };
  const stage = { style: {}, getBoundingClientRect: () => ({ ...rect }) };
  const wrap = { style: {}, closest: (sel) => (sel === '.stage' ? stage : null) };
  const win = {
    devicePixelRatio: 1.25,
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    addEventListener() {},
    removeEventListener() {},
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    ownerDocument: { documentElement: { dataset: {} }, defaultView: win },
    closest: (sel) => (sel === '.frame-wrap' ? wrap : (sel === '.stage' ? stage : null)),
    getBoundingClientRect: () => ({ ...rect }),
    getContext: (kind) => (kind === '2d' ? { imageSmoothingEnabled: false } : null),
  };
  globalThis.window = win;
  let layout = null;
  try {
    layout = attachRop3Display(canvas);
    const viewW = Math.round(rect.width * 1.25);
    const viewH = Math.round(rect.height * 1.25);
    const expectedGeom = rop3DisplayGeometry(viewW, viewH);
    const expectedCssW = (expectedGeom.vertices[2] - expectedGeom.drawX) / (viewW / rect.width);
    const expectedCssH = (expectedGeom.vertices[5] - expectedGeom.vertices[1]) / (viewH / rect.height);
    assert.equal(layout.cssScaleX, viewW / rect.width);
    assert.ok(Math.abs(parseFloat(wrap.style.width) - expectedCssW) < 1e-4);
    assert.ok(Math.abs(parseFloat(wrap.style.height) - expectedCssH) < 1e-4);
    assert.notEqual(parseFloat(wrap.style.width), expectedGeom.scaledW / 1.25);
    assert.deepEqual(
      rop3DisplayPoint({ clientX: rect.width, clientY: rect.height }, layout.geometry, rect, 1.25),
      { x: 239, y: 399 },
    );
  } finally {
    layout?.dispose?.();
  }
});

test('c_d svAnswers defaults legacy [7 x 10] and survives cash purchase updates', () => {
  const store = new Map([[
    'roomofprey3.c_d',
    JSON.stringify({ format: 'rop3-c_d', version: 1, cash: [1, 0, 1, 0, 0], collItem: [0, 1, 0, 0] }),
  ]]);
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: () => {} });
  assert.deepEqual(saves.loadCashData().svAnswers, new Array(10).fill(7));

  const custom = [1, 2, 3, 4, 5, 6, 7, 0, 1, 2];
  assert.equal(saves.saveCashData({ svAnswers: custom }), true);
  assert.deepEqual(saves.loadCashData().svAnswers, custom);

  assert.equal(saves.saveCashPurchase({
    itemSlots: null,
    cash: [1, 1, 1, 0, 0],
    collItem: [0, 1, 0, 0],
  }), true);
  const reloaded = saves.loadCashData();
  assert.deepEqual(reloaded.cash, [1, 1, 1, 0, 0]);
  assert.deepEqual(reloaded.svAnswers, custom);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
