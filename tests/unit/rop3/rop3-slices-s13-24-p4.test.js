// Consolidated unit suite (28 source files): tests/unit/rop3/rop3-slices-s13-24-p4.test.js
import { after, before, describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import * as M from '../../../src/packs/rop3/domain/minigames/index.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3MissionPop, createRoP3PlayClock, defaultProfileSave, encodeItemSave, encodeProfileSave, isCollItemRop3, playtimeAdvanceRoP3, playtimePauseRoP3, pushRoP3MissionPop, RUN_SAVE_BYTES, setMissionSwitchRoP3, stepRoP3MissionPop } from '../../../src/packs/rop3/domain/saves.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { describeRoP3AcquireDraw } from '../../../src/packs/rop3/presentation/render/acquire.js';
import { describeHudBandDraw } from '../../../src/packs/rop3/presentation/render/hud.js';
import { getRop3RendererForCanvas } from '../../../src/packs/rop3/presentation/render/index.js';
import { describeRoP3MissionPopDraw } from '../../../src/packs/rop3/presentation/render/mission-popup.js';
import { rop3QmOpen, rop3QmSetState } from '../../../src/packs/rop3/presentation/render/quick-menu.js';
import { loadTouchLayouts as __imp_0_loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import * as L from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3RunDriver, createRoP3SavesAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { applyProfileSave, projectProfileSave } from '../../../src/packs/rop3/presentation/ui/saves.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/presentation/ui/select.js';
import { bootPack3, readJson } from '../../helpers/rop3-boot-fixture.js';
import { bootRoP3Host, startRoP3NewGame } from '../../helpers/rop3-host-boot.js';
import { createRoP3RepaintHost } from '../../helpers/rop3-s04-host-repaint.js';
import { createRop3HostContext, makeStubCtx } from '../../helpers/rop3-host-test-harness.js';
import { scheduledHost } from '../../helpers/rop3-s21-host.js';
import { driveSession, sliceHost } from '../../helpers/rop3-s21-r2-host.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';
import { createFakeImageClass, createLocalFetch } from '../../helpers/dom-canvas-stub.js';
import { createRop3SessionHost } from '../../../src/packs/rop3/adapters/session.js';
import { ROP3_DESCRIPTOR } from '../../../src/packs/rop3/descriptor.js';
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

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

// --- tests/rop3-s18-r2-double-click.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-double-click", async () => {
/** S18 round 2: directional double-click uses the native second clock sample.
 *
 * Native GameFrame_KeyPressed @0x50554:
 *  - 0x50594 samples MC_knlCurrentTime and stores it as _lMouseCTime and as
 *    the previous-click stamp (@0x505d4-@0x505e8),
 *  - 0x505ac samples again, and the 199 ms compare uses THIS second sample
 *    (`diff = sample2 - _lBeforClickTime`, `cmp sl,#0xc7` @0x50648).
 * A 1 ms system tick between the two calls therefore changes 199 into 200,
 * which is outside the inclusive 199 ms window.
 *
 * Tests drive the real VM world3 verb and the real installed host
 * `rop3RoomIdleKeySync` lane (host/world-input.js).
 */


const noop = () => {};

function minimalMap() {
  return {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f000000' }] },
    strings: { count: 0, entries: [] },
  };
}

function realSession() {
  const s = new RoP3GameSession({
    maps: [minimalMap()], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S18-10: world3KeyDown compares the independent second sample, keeping sample 1 as the next previous stamp', () => {
  const s = realSession();
  s.world3KeyDown(-3, 801); // previous same-direction press
  s.world3KeyUp();
  s.world3KeyDown(-3, 1000, 1001); // hold stamp 1000, compare sample 1001
  assert.equal(s.world3.isDoubleClick, 0, '1001 - 801 = 200 > 199: no acceleration');
  assert.equal(s.world3.mouseCTime, 1000, '_lMouseCTime keeps the FIRST sample');
  assert.equal(s._world3BeforeClick, 1000, 'the saved previous-click stamp is sample 1');
});

test('S18-10: the host takes both wall samples at the key event', () => {
  const real = realSession();
  const samples = [801, 801, 1000, 1001];
  // The real packed host stack over the VM's own world3: the key leg of
  // `rop3RoomIdleKeySync` samples `rop3WallNow` twice (hold stamp, then the
  // independent 199 ms compare sample) exactly like GameFrame_KeyPressed
  // @0x50594/@0x505ac.
  const { c } = createRop3HostContext({
    rop3: {
      session: {
        wait: null, mapId: 0, funcQueue: [], game: { titleBannerStep: -1 },
        world3: real.world3,
        world3KeyDown: (code, now, compare) => real.world3KeyDown(code, now, compare),
        snapshot: () => ({ wait: null, mapId: 0, error: null, queue: [], inventory: [], dialogue: null }),
        situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
      },
    },
    canvas: { dataset: {} },
    rop3WallNow: () => (samples.length ? samples.shift() : 1001),
    cOverrides: { rop3PublishIdleNav: noop },
  });
  c.state.world.nav = { mapId: 0, cursor: {} };
  c.rop3RoomIdleKeySync('left');
  real.world3KeyUp();
  c.rop3RoomIdleKeySync('left');
  assert.equal(samples.length, 0, 'the second press consumed two wall samples');
  assert.equal(real.world3.isDoubleClick, 0,
    'the host compare uses the later sample (200 ms), not the hold stamp (199 ms)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-frame-pump.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-frame-pump", async () => {
/** S18 round 2: the pack-3 main timer is one serialized whole frame in the
 *  native integer wall-clock domain.
 *
 * Native: timerCB @0x7ea48 calls Process @0x7ea68 and Render @0x7ea6c, flushes
 * the LCD at 0x7ea98, polls audio at 0x7ea9c/0x7eaa0, and only then tail-calls
 * MyTimer_setTimerAfterPaint @0x7eaac. That callee samples the finish clock at
 * 0x7e954, computes period-(finish-start) at 0x7e96c-0x7e97c and clamps the
 * delay to >= 10 ms at 0x7e980-0x7e9c0 before arming.
 *
 * MIDASKernelManager::currentTime @0x9a78c returns ftime's signed
 * seconds*1000 + integer milliseconds (the shipped bridge resolves ftime to
 * CLOCK_REALTIME), and timerLoop @0x9a7c0 admits now+10 > due on that same
 * signed wall clock (@0x9a7e4, @0x9a810-@0x9a81c, @0x9a8e8-@0x9a8f8).
 *
 * The tests execute the REAL `rop3Pump` installed by `installRop3HostStack`;
 * only the painting owners and the audio reducer are inert stubs.
 */

before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const noop = () => {};

/**
 * The live production frame pump (`installRop3HostStack`'s `rop3Pump`) over a
 * minimal pre-game host: the scheduled slice is a front-owner paint the test
 * holds open, so one poll = one timer callback. Only the presentation seams
 * (title paint, room band) are inert.
 * @param {{ initialDeadline?: number }} [options]
 * @returns {any}
 */
function pumpHost({ initialDeadline = 1005 } = {}) {
  let wall = 1000;
  let raf = 1000;
  let paintCalls = 0;
  let sliceFinish = null;
  let postSlice = null; // wall samples handed out after the slice finished
  let sliceDone = false;
  const session = {
    game: { titleBannerStep: -1 },
    _hostPumpDeadline: initialDeadline,
    _hostFrameSeq: 0,
    nativeFaulted: false,
  };
  const { c } = createRop3HostContext({
    rop3: { session },
    gate: { isCurrent: () => true }, token: 1,
    canvas: { dataset: {} },
    rop3WallNow: () => (sliceDone && postSlice && postSlice.length ? postSlice.shift() : wall),
    rop3MonotonicNow: () => raf,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    hostAdapters: {
      saves: { quickSavePopup: null, status: () => ({}) },
      audio: { poll: noop, handle: noop, suspend: noop, resume: noop },
      gameover: { status: () => ({ mounted: false }) },
      credits: { status: () => ({ mounted: false }) },
      title: {
        paint: () => { paintCalls += 1; },
        tick: async () => {
          await Promise.resolve();
          await Promise.resolve();
          if (sliceFinish !== null) { wall = sliceFinish; raf = sliceFinish; } // a 75 ms Process/Render/flush/audio callback
          sliceDone = true;
        },
        status: () => ({ phase: 'none' }),
        unmount: noop,
        mount: noop,
      },
      front: { hideNotify: noop },
      select: { status: () => ({ mounted: false }) },
      menu: { status: () => ({ popup: false }) },
      hud: { handlePointer: () => null },
    },
    cOverrides: {
      rop3AppHidden: false,
      rop3PumpLastTs: 1000,
      rop3PumpPerfLastMs: 1000,
      rop3FramePeriodMs: 50,
      rop3GameStarted: false,
      rop3Mini: null,
      rop3RoomWallPendingMs: 0,
      rop3RoomWallFracMs: 0,
      rop3PlayWallPendingMs: 0,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4],
      rop3HostBoundary: { flush: noop },
      rop3GameMenuSlice: noop,
      rop3QuickMenuSlice: noop,
      rop3NotebookSlice: noop,
      rop3MissionPopSlice: noop,
      rop3QuickSaveBandSlice: noop,
      rop3PlaytimeSlice: noop,
      rop3GameSlice: async () => {},
      rop3PaintFrame: noop,
      rop3RenderRoomWithBand: async () => {},
    },
  });
  // The pre-game owner the slice holds: GameFrame menu/title dispatch runs it
  // through the dynamic lane hook, so this IS the timer callback's Render.
  c.state.shell.shell.front = { surface: 'pump-test' };
  c.rop3FrontSlice = async () => {
    await Promise.resolve();
    await Promise.resolve();
    if (sliceFinish !== null) { wall = sliceFinish; raf = sliceFinish; }
    sliceDone = true;
  };
  return {
    context: c,
    session,
    get frames() { return session._hostFrameSeq | 0; },
    get wall() { return wall; }, set wall(value) { wall = value; },
    get raf() { return raf; }, set raf(value) { raf = value; },
    set sliceFinish(value) { sliceFinish = value; },
    set postSlice(value) { postSlice = value; },
    get paintCalls() { return paintCalls; },
  };
}

test('S18-01: timerCB is one whole frame and re-arms from the paint finish clock', async () => {
  const h = pumpHost();
  h.sliceFinish = 1075;
  h.context.rop3Pump(1000); // now+10 > 1005 -> due
  assert.equal(h.frames, 1, 'timerCB starts exactly one Process/Render');
  assert.equal(h.paintCalls, 0, 'the callback has not finished yet');

  h.context.rop3Pump(1041); // a second rAF while the 75 ms callback still paints
  assert.equal(h.frames, 1, 'no second timerCB overlaps the unfinished paint');
  assert.equal(h.paintCalls, 0, 'the deferred poll starts no repaint either');

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.paintCalls, 1, 'the single callback painted its frame');
  // finish 1075, start 1000: delay = max(10, 50 - 75) = 10 -> due 1085.
  assert.equal(h.session._hostPumpDeadline, 1085,
    'MyTimer_setTimerAfterPaint @0x7e94c measures the real 75 ms cost and clamps to 10 ms');
});

test('S18-01: a completed costly frame does not leave the old start+period deadline armed', async () => {
  const h = pumpHost();
  h.sliceFinish = 1075;
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 1085, 'due at finish+10, never start+50');
  // Native timerLoop admits only when now+10 > due strictly; 1076+10 > 1085.
  h.wall = 1076; h.raf = 1076;
  h.context.rop3Pump(1076);
  assert.equal(h.frames, 2, 'the next callback starts after the serialized deadline');
  await new Promise((resolve) => setImmediate(resolve));
});

test('S18-02: the frame deadline lives in the wall domain, not the rAF origin', async () => {
  const h = pumpHost({ initialDeadline: 1050 });
  // A real wall 500 ms with the rAF/performance origin at 1041 must NOT
  // admit: timerLoop @0x9a7c0 compares currentTime()+10, not rAF+10.
  h.wall = 500; h.raf = 1041;
  h.context.rop3Pump(1041);
  assert.equal(h.frames, 0, 'rAF 1041+10 does not cross a wall deadline of 1050');
  await new Promise((resolve) => setImmediate(resolve));

  // A forward wall step admits immediately on the next host poll.
  h.wall = 6000; h.raf = 1042; h.sliceFinish = 6050;
  h.context.rop3Pump(1042);
  assert.equal(h.frames, 1, 'wall 6000+10 > 1050 delivers at once');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 6060,
    'rearm is finish(6050)+max(10,50-cost(50)) in the wall domain');
});

test('S18-02: a backward wall step stalls delivery until now+10 passes the deadline', async () => {
  const h = pumpHost({ initialDeadline: 1050 });
  h.wall = 500; h.raf = 1043;
  h.context.rop3Pump(1043);
  assert.equal(h.frames, 0, 'wall rollback leaves the pending wall deadline in the future');
  h.wall = 1041; // now+10 == 1051 > 1050: strictly due
  h.context.rop3Pump(1044);
  assert.equal(h.frames, 1, 'the frame is admitted only after the wall clock catches up');
  await new Promise((resolve) => setImmediate(resolve));
});

// MyTimer_setTimerAfterPaint @0x7e94c: finish = MC_knlCurrentTime @0x7e954;
// `subs/sbc` @0x7e96c-0x7e970 keeps finish-start SIGNED and only the final
// delay is clamped (@0x7e980-0x7e9c0: signed hi<0 -> 10, hi==0 && lo<10 -> 10).
// MC_knlSetTimer @0x938f4 then calls MIDASKernelManager::currentTime AGAIN
// (@0x9392c), adds it to the delay (@0x9393c adds/adc) and stores the
// deadline (@0x93950): a second, distinct clock sample.
test('S18-01/S18-02: an in-frame wall rollback keeps its signed cost (delay 550, due epoch+1050)', async () => {
  const h = pumpHost();
  h.sliceFinish = 500; // start 1000, finish 500: elapsed = -500
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  // delay = max(10, 50 - (500 - 1000)) = 550; deadline = armSample(500) + 550.
  assert.equal(h.session._hostPumpDeadline, 1050,
    'finish-start stays signed (0x7e96c) so the rollback lengthens the delay to 550');
});

test('S18-01: MC_knlSetTimer samples the clock again; the deadline uses the arm sample', async () => {
  const h = pumpHost();
  h.sliceFinish = 1020; // finish sample 1020 -> delay = 50 - 20 = 30
  h.postSlice = [1020, 1027]; // finish sample, then the distinct arm sample
  h.context.rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.session._hostPumpDeadline, 1027 + 30,
    'deadline = second currentTime sample (0x9392c) + delay computed from the first');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-loader-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-loader-playtime", async () => {
/** S18 round 2: a minigame loader hidden while its art promise completes.
 *
 * Native: MiniGame_LoadMiniGame @0x7d068 pauses only the chapter/R clocks
 * (@0x7d088-@0x7d094); LoadFrame_SetElementFunc @0x6d6f4 installs
 * MainFrame_Null @0x6dad8 for BOTH lifecycle callbacks (@0x6d71c/@0x6d728),
 * so hiding under the loader neither pauses nor re-anchors playtime.
 * GameFrame_PlaytimePause @0x4fcc4-@0x4fcec later folds the whole
 * now-start interval, including the hidden gap.
 *
 * The test drives the REAL installed `mountRoP3Minigame`, `rop3OnAppHide`,
 * `rop3OnAppShow` and `rop3PlaytimeSlice` lanes over the shipped pack-3 boot.
 * The art promise resolves successfully while the app is hidden, which is the
 * case the real loader reaches even though the native single thread would
 * still be inside LoadFrame_Process. Strict-original policy keeps the
 * documented P3-S02-R2-01 loader behaviour (no hide pause under LoadFrame).
 */

before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const layouts = L.loadTouchLayouts(readJson('shell-records.json'));
const noop = () => {};

test('S18-09: a successful art load that finishes while hidden keeps the hidden playtime', async () => {
  const epoch = 1_800_000_000_000;
  let wall = epoch + 1000;
  let resolveArt;
  const held = new Promise((resolve) => { resolveArt = () => resolve({}); });
  const { boot, renderer } = await bootPack3();
  const session = boot.session;
  session.resetRoP3Run();
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', slot: 6, backImgIdx: -1 };
  session.game.playTimeMs = 0;
  const loadImage = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (...args) => { await held; return loadImage(...args); };
  const clock = createRoP3PlayClock();
  const dataset = {};
  const { c } = createRop3HostContext({
    rop3: boot,
    renderer,
    canvas: { dataset },
    nowMs: () => wall,
    rop3MonotonicNow: () => wall - epoch,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    hostAdapters: {
      audio: { suspend: noop, resume: noop, handle: noop, poll: noop },
      saves: { quickSavePopup: null, status: () => ({}) },
      front: { hideNotify: noop },
      title: { status: () => ({ phase: 'none' }), paint: noop, tick: noop, mount: noop, unmount: noop },
      gameover: { status: () => ({ mounted: false }) },
      credits: { status: () => ({ mounted: false }) },
      select: { status: () => ({ mounted: false }) },
      menu: { status: () => ({ popup: false }) },
      hud: { handlePointer: () => null },
    },
    cOverrides: {
      rop3AppHidden: false, rop3GameStarted: true, rop3Mini: null,
      rop3PumpLastTs: 1000, rop3FramePeriodMs: 50,
      rop3PumpWallLastMs: epoch + 1000, rop3PumpPerfLastMs: 1000, rop3HiddenWallMs: 0,
      rop3RoomWallPendingMs: undefined, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
      rop3PlayClock: clock,
      rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
      rop3HostBoundary: { flush: noop },
      rop3PublishVmState: noop,
      publishRoP3VmState: noop,
      drainRoP3Audio: noop,
      rop3ResetWorldNav: noop,
    },
  });
  c.state.art.touchLayouts = layouts;
  c.mountRoP3Minigame();
  const mini = c.state.mini.active;
  assert.ok(mini, `mount: ${dataset.rop3MiniError ?? 'no mini'}`);
  assert.equal(mini.loading, true);

  // Hide 120 ms after the last pump sample while the loader still owns the
  // frame; the art promise then completes successfully in the background.
  wall = epoch + 1120;
  c.rop3OnAppHide();
  assert.equal(mini.hiddenLoaderOwner, true,
    'the hide-time owner is the LoadFrame pair, not the promise that settles later');
  wall = epoch + 2000;
  resolveArt({});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(mini.loading, false, 'the background load completed while hidden');

  // Return 10 s after the hide. MainFrame_Null never sampled playtime, so the
  // whole interval from the last pump sample through show belongs to it.
  wall = epoch + 11120;
  c.rop3OnAppShow();
  assert.equal(c.rop3PlayWallPendingMs, 10120,
    '120 ms hide tail + 10000 ms hidden interval stay pending');
  c.rop3PlaytimeSlice(10120 + 50);
  playtimePauseRoP3(clock, session.game, 1);
  assert.equal(session.game.playTimeMs, 10170,
    'the next sampled slice banks hide tail + hidden gap + frame (native now-start)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-menu-rate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-menu-rate", async () => {
/** S18 round 2 (V01): closing the game menu over a live choice keeps the
 *  current frame period.
 *
 * Native: GameMenu_Close @0x5671c calls EventMgr_isSelectPopup @0x41a30 first.
 * A true result branches at 0x5672c/0x56748 to EventMgr_OnMsgEvent @0x41f54;
 * that path never calls GameFrame_SetElementFunc @0x503a8, the only caller of
 * MyTimer_setFrameRateDefault @0x7e914. OptMainMenu_setValue @0x53cb4 ->
 * MyTimer_changeDefaultFps @0x7e8f4 only writes the stored default at +0x10,
 * leaving the live period at +8 untouched.
 *
 * The test drives the REAL installed `rop3CloseGameMenu`, `rop3SelectPopupLive`
 * and `rop3SetElementFrameRate` lanes of the pack-3 host stack.
 */

const noop = () => {};

function closeHost({ selectLive }) {
  let cursorReset = 0;
  let setElement = 0;
  const { c } = createRop3HostContext({
    rop3: {
      session: {
        wait: selectLive ? 'select' : null,
        snapshot: () => ({ wait: selectLive ? 'select' : null, mapId: 0, error: null, queue: [], inventory: [], dialogue: null }),
        situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
      },
      selectCmEff: () => { cursorReset += 1; },
    },
    canvas: { dataset: {} },
    cOverrides: {
      rop3FramePeriodMs: 50,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0], // speed index 0 = 7 fps -> 142 ms
      rop3GameStarted: true,
      rop3Shell: { menu: { ui: {}, paper: {} }, leaf: null },
      rop3GameFrameSetElement: () => { setElement += 1; c.rop3SetElementFrameRate(); },
      rop3RenderRoomWithBand: async () => {},
      rop3Host: { audio: { handle: noop }, saves: { status: () => null, dismiss: noop } },
    },
  });
  return { context: c, get cursorReset() { return cursorReset; }, get setElement() { return setElement; } };
}

test('S18-V01: GameMenu_Close over a live select keeps the 50 ms choice period', () => {
  const h = closeHost({ selectLive: true });
  assert.equal(h.context.rop3CloseGameMenu('test'), 'closed');
  assert.equal(h.setElement, 0, 'the select branch goes to EventMgr_OnMsgEvent, never GameFrame_SetElementFunc');
  assert.equal(h.context.rop3FramePeriodMs, 50, 'MyTimer_setFrameRateDefault @0x7e914 is not applied');
  assert.equal(h.cursorReset, 1, 'EventMgr_OnMsgEvent @0x41fd8 resets the cursor effect (motion 9)');
  assert.equal(h.context.canvas.dataset.rop3Menu, 'closed');
});

test('S18-V01: a normal room menu close still applies the stored default rate', () => {
  const h = closeHost({ selectLive: false });
  assert.equal(h.context.rop3CloseGameMenu('test'), 'closed');
  assert.equal(h.setElement, 1, 'no live select: the GameFrame entry applies the default');
  assert.equal(h.context.rop3FramePeriodMs, 142, '7 fps option -> 1000/7 = 142 ms at room entry');
  assert.equal(h.cursorReset, 0, 'the select-only cursor reset does not run');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-minigame-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-minigame-key", async () => {
/** S18 round 2: MiniGame_KeyPressed takes its clock at the input event.
 *
 * Native: MiniGame_KeyPressed @0x7d720 sends ids 6/7 straight to
 * Press_KeyProc @0x7d6cc; its 0x7d6b4 PopKeyProc arm calls TimerPause(0)
 * @0x79134-@0x79138, which samples and stores MC_knlCurrentTime at the input
 * instant. A later MiniGame_Render @0x7dd98 therefore measures from the key
 * time, not from the last host pump sample.
 *
 * The test drives the REAL installed `mountRoP3Minigame` / `rop3MiniStep`
 * lanes of the pack-3 host stack with the real minigame module.
 */


const layouts = L.loadTouchLayouts(readJson('shell-records.json'));
const noop = () => {};

/**
 * Live minigame host over the shipped boot: the real mount/step lanes, with
 * the art load held open so the LoadFrame owner can be released explicitly.
 * @param {number} slot
 * @param {{ wallNow?: number, pumpWall?: number }} [options]
 * @returns {Promise<any>}
 */
async function miniHost(slot, { wallNow = 1025, pumpWall = 1000 } = {}) {
  const clock = { wall: wallNow };
  const { boot, renderer } = await bootPack3();
  const session = boot.session;
  session.resetRoP3Run();
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', slot, backImgIdx: -1 };
  session.gameTimeMs = 1000;
  let release = null;
  const held = new Promise((resolve) => { release = () => resolve(); });
  const loadImage = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (...args) => { await held; return loadImage(...args); };
  const { c } = createRop3HostContext({
    rop3: boot,
    renderer,
    canvas: { dataset: {} },
    nowMs: () => clock.wall,
    rop3MonotonicNow: () => clock.wall,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    hostAdapters: {
      audio: { handle: noop, poll: noop, suspend: noop, resume: noop },
      saves: { quickSavePopup: null, status: () => ({}) },
      front: { hideNotify: noop },
      title: { status: () => ({ phase: 'none' }), paint: noop, tick: noop, mount: noop, unmount: noop },
      gameover: { status: () => ({ mounted: false }) },
      credits: { status: () => ({ mounted: false }) },
      select: { status: () => ({ mounted: false }) },
      menu: { status: () => ({ popup: false }) },
      hud: { handlePointer: () => null },
    },
    cOverrides: {
      rop3GameStarted: true,
      rop3Mini: null,
      rop3PumpWallLastMs: pumpWall,
      rop3PumpPerfLastMs: 1000,
      rop3RoomWallPendingMs: 0,
      rop3RoomWallFracMs: 0,
      rop3PlayWallPendingMs: 0,
      rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
      rop3HostBoundary: { flush: noop },
      rop3ResetWorldNav: noop,
    },
  });
  c.state.art.touchLayouts = layouts;
  c.mountRoP3Minigame();
  return {
    c, session, clock,
    get mini() { return c.state.mini.active; },
    setPumpWall(value) {
      clock.pumpWall = value;
      c.state.frame.pumpWallLastMs = value;
    },
    async finishArt() {
      release();
      await new Promise((resolve) => setImmediate(resolve));
    },
    step: (input) => c.rop3MiniStep(input),
  };
}

test('S18-06: the intro OK resumes the Press timer at the input wall sample, not the last pump', async () => {
  const host = await miniHost(6); // the last pump sampled 1000; the OK arrives at 1025
  await host.finishArt();
  const mini = host.mini;
  assert.equal(mini.loading, false);
  assert.equal(mini.state.popup, 'intro');
  assert.equal(mini.state.timer.paused, true, 'MiniGame_LoadRes armed the ctx timer paused');
  assert.equal(mini.state.timer.startMs, 1000);
  assert.equal(mini.clockMs, 1000);
  assert.equal(mini.wallPendingMs, undefined, 'the loader time is not charged');
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(mini.state.popup, 'play', 'PopKeyProc dismissed the intro');
  assert.equal(mini.state.timer.paused, false, 'TimerPause(0) @0x79134 resumed the countdown');
  assert.equal(mini.state.timer.startMs, 1025, 'the resume anchor is the input wall sample');
  host.step({ type: 'tick', nowMs: 1050, wallMs: 25 });
  assert.equal(M.timerRemaining(mini.state, 1050), 9975,
    'a draw at 1050 has 9975 ms left (native 1025 anchor), not 9950 from the stale pump');
});

test('S18-06: a key at the pump sample adds no tail', async () => {
  const host = await miniHost(6, { wallNow: 1025, pumpWall: 1025 });
  await host.finishArt();
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(host.mini.state.timer.startMs, 1000, 'no new wall time since the pump: no synthetic tail');
});

// MiniGame_TimerSet @0x7919c and TimerPause @0x79134/@0x79138 sample
// MC_knlCurrentTime; Press_drawTimer @0x7c0c8-@0x7c0ec subtracts the same
// clock. The ctx timer must not include the LoadFrame interval the frame
// clock discards: mount at wall 1000, a real 1000 ms art load, OK at 1025
// after the load (the last pump sample was 2000), draw at 2050.
test('S18-06: a successful 1000 ms art load is not added to the Press timer', async () => {
  const host = await miniHost(6, { wallNow: 1_800_000_001_000, pumpWall: 1_800_000_001_000 });
  assert.equal(host.mini.loading, true, 'LoadFrame owns the frame until the art lands');
  // The loader finishes while the frame clock still reports the mount sample.
  host.clock.wall = 1_800_000_002_000;
  host.setPumpWall(host.clock.wall);
  await host.finishArt();
  const mini = host.mini;
  assert.equal(mini.loading, false, 'Finalize installs the minigame element');
  assert.equal(mini.clockMs, 1000, 'the frame clock starts at the mount ctx sample');
  assert.equal(mini.wallPendingMs, undefined, 'Finalize discards the loader interval');
  // OK arrives 25 ms after the load; the next draw is 25 ms later.
  host.clock.wall = 1_800_000_002_025;
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(mini.state.timer.paused, false);
  assert.equal(mini.state.timer.startMs, 1025,
    'TimerPause(0) @0x79134 samples the same translated frame clock as the key');
  host.step({ type: 'tick', nowMs: 1050, wallMs: 25 });
  assert.equal(M.timerRemaining(mini.state, 1050), 9975,
    'a 10 s Press timer loses only the 25 ms after OK, never the 1000 ms art load');
});

// Native: MiniGame_TimerPause(0) @0x79134 samples the SAME currentTime domain
// the Press draw reads (@0x7c0d0: remaining = dur + start - accum - now).
// The port's frame domain discards the async art-load wall time, while the
// production ctx clock falls back to the mount-relative wall span when no
// mount is installed. The intro-OK resume must take the host-passed key
// nowMs (the frame-domain key instant), never re-sample that clock: with a
// 1000 ms load behind it, OK at frame 25 and the draw at frame 50 leave
// 9975 ms of the 10 s Press timer, not 10975.
test('S18-06: the intro OK resumes at the passed key instant even when the ctx clock still spans the load', () => {
  const E = 1800000000000;
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  let wall = E + 1000;
  const { c } = createRop3HostContext({
    rop3: { session: s },
    canvas: { dataset: {} },
    rop3WallNow: () => wall,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
  });
  const ctx = c.state.session.sessionObj.minigameCreateCtx(6);
  assert.equal(typeof ctx.clock, 'function', 'the production ctx carries its wall clock');
  let state = M.createMiniGame(6, ctx);
  const startCtx = ctx.nowMs;
  wall = E + 2025; // 1000 ms of art loading, then OK 25 ms later
  state = M.miniKeyPressed(state, M.KEY.OK, startCtx + 25);
  assert.equal(state.timer.paused, false, 'TimerPause(0) @0x79134 resumed the countdown');
  assert.equal(state.timer.startMs, startCtx + 25,
    'the resume anchor is the frame-domain key instant, not the mount-relative wall sample');
  wall = E + 2050;
  state = M.miniFrame(state, startCtx + 50).state;
  assert.equal(M.timerRemaining(state), 9975,
    'the draw reads the same domain as the resume: 10000 - (50 - 25)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-owner-clocks.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-owner-clocks", async () => {
/** S18 round 2: opening an owner banks the running clocks at the call instant.
 *
 * Native: GameMenu_OnMsgOpen @0x59108 runs the capture draw, then
 * TimerPause(1) @0x59188, RTimerPause(1) @0x59190 and PlaytimePause(1)
 * @0x59198. Each pause samples MC_knlCurrentTime INSIDE the call
 * (GameFrame_TimerPause @0x50120-@0x50138, GameFrame_PlaytimePause
 * @0x4fcc4-@0x4fcec). MissionMenu_OnMsgOpen @0x87a94/@0x87a9c/@0x87acc and
 * TimeLine_OnMsgOpen @0x54fb8/@0x54ff0-@0x54ff8 are the same trio.
 *
 * The tests drive the REAL installed `rop3OpenGameMenu`, `rop3OpenLeaf`,
 * `rop3PauseOwnerClocks` and the REAL `sessionObj.pauseRoP3Timers` seam.
 */


const EPOCH = 1_800_000_000_000;
const noop = () => {};
const layouts = L.loadTouchLayouts(readJson('shell-records.json'));

function quietSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function menuHost(s, { wallAt, capture = async () => ({}), roomPending = 10, playPending = 10, pumpWallLast = EPOCH } = {}) {
  const playClock = createRoP3PlayClock();
  const dataset = {};
  const now = () => (typeof wallAt === 'function' ? wallAt() : wallAt);
  const { c } = createRop3HostContext({
    rop3: {
      session: s,
      captureGameMenuSnapshot: capture,
      // Presentation seam only: the menu Render tail paints art (not under test).
      paintGameMenuFrame: async () => ({ events: [], state: 4, paperMot: 0, cm: null }),
      stepOwnerFrame: noop,
    },
    canvas: { dataset },
    rop3WallNow: now,
    rop3MonotonicNow: now,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    cOverrides: {
      rop3GameStarted: true,
      rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
      rop3TouchLayouts: layouts,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0],
      rop3PlayClock: playClock,
      rop3RoomWallPendingMs: roomPending,
      rop3RoomWallFracMs: 0,
      rop3PlayWallPendingMs: playPending,
      rop3PumpWallLastMs: pumpWallLast,
      rop3PumpPerfLastMs: EPOCH,
      rop3RenderRoomWithBand: async () => {},
      rop3Host: {
        audio: { handle: noop, poll: noop, suspend: noop, resume: noop },
        saves: { quickSavePopup: null, status: () => ({}), dismiss: noop },
        front: { hideNotify: noop },
        title: { status: () => ({ phase: 'none' }), paint: noop, tick: noop, mount: noop, unmount: noop },
        gameover: { status: () => ({ mounted: false }) },
        credits: { status: () => ({ mounted: false }) },
        select: { status: () => ({ mounted: false }) },
        menu: { status: () => ({ popup: false }) },
        hud: { handlePointer: () => null },
      },
    },
  });
  return { context: c, dataset, playClock };
}

test('S18-04: GameMenu_OnMsgOpen banks chapter/R/playtime through the actual open instant', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 1000, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 20000, elapsedMs: 40, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const h = menuHost(s, { wallAt: EPOCH + 25 });
  playtimeAdvanceRoP3(h.playClock, 1000);

  assert.equal(h.context.rop3OpenGameMenu(), 'open');
  await new Promise((resolve) => setImmediate(resolve)); // the pauses follow the completed capture draw
  // The pump had banked 10 ms; the menu opens 25 ms after that sample.
  assert.equal(s.game.timer2.elapsedMs, 1035, 'TimerPause(1) @0x59188 banks 10+25 ms');
  assert.equal(s.game.rTimer.elapsedMs, 75, 'RTimerPause(1) @0x59190 banks the same tail');
  assert.equal(s.game.timer2.paused, true, 'chapter clock frozen at the owner entry');
  assert.equal(s.game.rTimer.paused, true, 'R clock frozen at the owner entry');
  assert.equal(s.game.playTimeMs, 1035, 'PlaytimePause(1) @0x59198 folds through the boundary');
  assert.equal(h.playClock.paused, 1, 'playtime frozen at the owner entry');
  assert.equal(h.dataset.rop3Menu, 'open');
});

test('S18-04: the delayed playtime slice cannot drop or double-charge the menu-open interval', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const h = menuHost(s, { wallAt: EPOCH + 25 });
  playtimeAdvanceRoP3(h.playClock, 500);
  h.context.rop3OpenGameMenu();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.game.playTimeMs, 535, 'the open boundary folded 10 pending + 25 tail');
  // The next pump's generic pause slice must be a no-op, not a second fold.
  h.context.state.shell.shell.menu = {};
  h.context.rop3PlaytimeSlice(50);
  assert.equal(s.game.playTimeMs, 535, 'delayed slice keeps the banked time (no double fold)');
  assert.equal(h.playClock.paused, 1, 'still paused');
});

test('S18-04: MissionMenu/TimeLine entries call the same owner-entry pause seam', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: true, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  const pauses = [];
  const h = menuHost(s, { wallAt: EPOCH });
  h.context.rop3PauseOwnerClocks = () => { pauses.push('pause'); };
  assert.equal(h.context.rop3OpenLeaf('mission'), 'leaf:mission',
    'rop3OpenLeaf pauses mission at the owner-entry call');
  assert.equal(h.context.rop3OpenLeaf('timeline'), 'leaf:timeline',
    'rop3OpenLeaf pauses timeline at the owner-entry call');
  assert.deepEqual(pauses, ['pause', 'pause'],
    'MissionMenu_OnMsgOpen @0x87acc / TimeLine_OnMsgOpen @0x54ff8 share the seam');
});

// GameMenu_OnMsgOpen @0x59160/0x59174 completes the capture draw + blur
// BEFORE TimerPause @0x5918c, RTimerPause @0x59194 and PlaytimePause @0x5919c,
// and nothing else runs on the single native thread in between. Baseline at
// 1000, menu key at 1025, the (successful) capture finishes at 1075: the
// pauses sample 1075 and bank 75 ms (a pause at the open instant banks 25).
test('S18-04: a deferred successful capture completes before the pauses sample the clock', async () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 30000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.tickTimeS = -1;
  s.game.titleBannerStep = -1;
  let wall = EPOCH + 1025;
  let finishCapture;
  const h = menuHost(s, {
    wallAt: () => wall,
    roomPending: 0,
    playPending: 0,
    pumpWallLast: EPOCH + 1000,
    capture: () => new Promise((resolve) => { finishCapture = () => { wall = EPOCH + 1075; resolve({}); }; }),
  });
  assert.equal(h.context.rop3OpenGameMenu(), 'open');
  assert.equal(s.game.timer2.paused, false, 'no pause before the capture draw has completed');
  assert.equal(s.game.timer2.elapsedMs, 0, 'nothing is banked at the open instant');
  assert.equal(s._hostFrameInFlight, true, 'no pump slice may run inside the open call');
  finishCapture();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(s.game.timer2.elapsedMs, 75, 'TimerPause(1) @0x5918c samples after the capture (1075-1000)');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.playTimeMs, 75, 'PlaytimePause(1) @0x5919c samples after the capture');
  assert.equal(h.playClock.paused, 1);
  assert.equal(s._hostFrameInFlight, false, 'the frame latch is released once the owner is entered');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-particle-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-particle-clock", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S18 round 2: ParticleOnIdle reads the signed integer wall clock.
 *
 * Native: ParticleOnIdle @0x85a78 samples MC_knlCurrentTime at 0x85f40 and
 * subtracts the set's stored stamp (@0x85f50-@0x85f5c) as a SIGNED 64-bit
 * delta; a rollback is negative. A second sample @0x85ab8-@0x85ac4 stores the
 * next stamp. MC_knlCurrentTime @0x9a78c is ftime's integer
 * seconds*1000+milliseconds (the shipped bridge resolves CLOCK_REALTIME), so
 * no sub-millisecond fraction carries across draws.
 *
 * The tests drive the real VM tick adapter the host wires to the particle
 * clock, and pin the production boot wiring (`startRoP3` feeds
 * MC_knlCurrentTime to ParticleOnIdle) through the real session host.
 */


const EPOCH = 1_800_000_000_000;

function quietSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('S18-07: a forward wall step ages particles by the whole step, not the rAF delta', () => {
  const s = quietSession();
  let wall = EPOCH;
  s.setParticleWallClock(() => wall);
  s.tick(0); // first draw: stamp 0 -> the current sample, delta 0
  const c0 = s._particleClockMs;
  wall += 5050; // an OS time correction / a long capture draw
  s.tick(50); // the host's rAF delta is only 50 ms
  assert.equal(s._particleClockMs - c0, 5050,
    'ParticleOnIdle @0x85f40 charges now-stamp (5050 ms), never the 50 ms slice');
  assert.equal(s._particleWallAt, Math.trunc(wall), 'the second sample @0x85ab8 stores the integer wall stamp');
});

test('S18-07: a backward wall step produces the native signed delta', () => {
  const s = quietSession();
  let wall = EPOCH + 1000;
  s.setParticleWallClock(() => wall);
  s.tick(0);
  const c0 = s._particleClockMs;
  wall -= 5550; // rollback after an admitted frame, before the draw
  s.tick(50);
  assert.equal(s._particleClockMs - c0, -5550,
    'the signed delta reaches the emitter accumulator instead of being clamped to 0');
  assert.equal(s._particleWallAt, Math.trunc(wall), 'the next stamp follows the rolled-back wall clock');
});

test('S18-07: particle samples are integer milliseconds, with no fraction carried', () => {
  const s = quietSession();
  let wall = EPOCH + 1000.7;
  s.setParticleWallClock(() => wall);
  s.tick(0);
  assert.equal(s._particleWallAt, EPOCH + 1000, 'MC_knlCurrentTime truncates ftime milliseconds');
  const before = s._particleClockMs;
  wall = EPOCH + 1060.9;
  s.tick(50);
  assert.equal(s._particleClockMs - before, 60, 'integer 1000 -> 1060 = 60 ms');
  assert.equal(s._particleWallAt, EPOCH + 1060, 'the stamp stays an integer sample');
});

test('S18-07: the production host wires the wall clock, not performance.now', async () => {
  // The real Pack 3 session host boots the shipped pack (public/assets3) and
  // wires `session.setParticleWallClock` in startRoP3's boot seams. Spy on the
  // VM prototype to capture the wired reader, then prove it reads the host
  // wall clock (Date.now) and never the monotonic rAF clock.
  const jsonMap = {};
  for (const name of [
    'manifest.json', 'maps.json', 'sprites.json', 'font.json', 'font-glyphs.json',
    'content.json', 'particles.json', 'shell-records.json', 'catalogs.json',
  ]) jsonMap[name] = readJson(name);
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const previousDocument = globalThis.document;
  const previousImage = globalThis.Image;
  const previousFetch = globalThis.fetch;
  const originalSetParticleWallClock = RoP3GameSession.prototype.setParticleWallClock;
  let particleWallClock = null;
  try {
    const mock = createMockPorts({ descriptor: ROP3_DESCRIPTOR, jsonMap });
    globalThis.document = mock.doc;
    globalThis.Image = createFakeImageClass();
    globalThis.fetch = createLocalFetch(path.join(repoRoot, 'public'));
    RoP3GameSession.prototype.setParticleWallClock = function setParticleWallClockSpy(fn) {
      particleWallClock = fn;
      return originalSetParticleWallClock.call(this, fn);
    };
    const instance = createRop3SessionHost(mock.ports, { win: mock.win, doc: mock.doc });
    await instance.boot();
    assert.equal(typeof particleWallClock, 'function',
      'startRoP3 feeds MC_knlCurrentTime (Date.now) to ParticleOnIdle');
    const savedDateNow = Date.now;
    try {
      Date.now = () => 777123;
      assert.equal(particleWallClock(), 777123, 'the wired seam reads the host wall clock');
    } finally {
      Date.now = savedDateNow;
    }
    assert.notEqual(particleWallClock(), Math.trunc(performance.now()),
      'the monotonic rAF clock is not the particle clock');
    instance.dispose();
  } finally {
    RoP3GameSession.prototype.setParticleWallClock = originalSetParticleWallClock;
    globalThis.document = previousDocument;
    globalThis.Image = previousImage;
    globalThis.fetch = previousFetch;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-select-expiry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-select-expiry", async () => {
/** S18 round 2: a shown timed choice confirms only on the next draw, and the
 *  visible timeout fade uses the live MainFrame parity.
 *
 * Native: EventMgr_drawSTimer @0x48d64 is the ONLY auto-confirm site; its
 * closePhase==0 gate is @0x48e88-@0x48ea4 and it runs inside EventMgr_Render.
 * MainFrame_GameShowNotifySM @0x6e534 (installed by EventMgr_OnMsgEvent
 * @0x41fb4) only calls SM_PlayBg(1) and reads no clock. EventMgr_drawSelect
 * @0x493f8-@0x4941c advances the close phase on the live MainFrame counter's
 * parity, not a selection-local frame counter.
 *
 * The tests drive the real VM functions the host calls: advanceSelectTimer
 * (the show seam) and advanceGameTime (the EventMgr draw).
 */


function selectSession() {
  // op90 [secs=10][style=1][prompt=1][row1=2][row2=3][group=0]
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 7, hex: '5a0a0101020300' }] },
    strings: { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // first drawSelect resumes STimer
  return s;
}

test('S18-05: a hidden show banks the wall interval but never confirms the expired choice', () => {
  const s = selectSession();
  s.select.timerElapsedMs = 9900; // 100 ms remaining
  s.select.closePhase = 0;
  s.select.confirmed = false;
  // MainFrame_GameShowNotifySM @0x6e534: SM_PlayBg(1) only.
  assert.equal(s.advanceSelectTimer(200), null, 'the show callback returns without a timeout');
  assert.equal(s.select.timerElapsedMs, 10100, 'the hidden wall interval stays part of the running STimer');
  assert.equal(s.select.confirmed, false, 'no drawSTimer ran, so no choice is committed');
  assert.equal(s.select.closePhase, 0, 'the show callback does not invent a fade phase');
  // The next EventMgr_drawSTimer @0x48e88 (closePhase 0) confirms.
  s._mainFrameCount = 0;
  assert.equal(s.advanceGameTime(0), 'timeout');
  assert.equal(s.select.confirmed, true);
  assert.equal(s.select.closePhase, 2, 'even MainFrame steps the fade 1 -> 2 on that draw');
});

test('S18-05: the visible timeout fade follows MainFrame parity, not the local select frame count', () => {
  // MainFrame even (2), selection-local counter odd (1): native steps to 2.
  const even = selectSession();
  even.select.timerElapsedMs = 10000;
  even.select.closePhase = 0;
  even._mainFrameCount = 2;
  even.gameFrameCount = 0; // advanceGameTime's local increment makes this 1 (odd): the opposite parity
  assert.equal(even.advanceGameTime(0), 'timeout');
  assert.equal(even.select.closePhase, 2, 'drawSelect @0x493f8 reads MainFrame_Get = 2 (even)');

  // MainFrame odd (1), selection-local counter even (2): native stays at 1.
  const odd = selectSession();
  odd.select.timerElapsedMs = 10000;
  odd.select.closePhase = 0;
  odd._mainFrameCount = 1;
  odd.gameFrameCount = 1; // advanceGameTime's local increment makes this 2 (even): the opposite parity
  assert.equal(odd.advanceGameTime(0), 'timeout');
  assert.equal(odd.select.closePhase, 1, 'drawSelect @0x493f8 reads MainFrame_Get = 1 (odd)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s18-r2-select-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s18-r2-select-timer", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S18 round 2: the first-key choice countdown uses one wall-clock domain.
 *
 * Native: EventMgr_KeyPressed @0x49848-@0x49860 stores row 0 and calls
 * EventMgr_STimerPause(0) @0x4288c at the INPUT instant; that path samples
 * MC_knlCurrentTime and stores the 64-bit anchor at @0x428c8-@0x428d0.
 * EventMgr_drawSTimer @0x48ec0 (and the second sample @0x48eec) reads the same
 * integer wall clock, so the first draw after the key charges the key-to-draw
 * interval, not zero and not the whole unrelated rAF origin.
 *
 * The tests drive the real VM tick and the real select preview adapter.
 */


const EPOCH = 1_800_000_000_000; // an ordinary epoch wall date

function selectSession() {
  // op90 [secs=10][style=1][prompt=1][row1=2][row2=3][group=0]
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 7, hex: '5a0a0101020300' }] },
    strings: { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function adapterFor(s) {
  const fills = [];
  const ctx2d = {
    fillRect: (...a) => fills.push(a), strokeRect: () => {}, drawImage: () => {},
    save: () => {}, restore: () => {}, beginPath: () => {}, rect: () => {}, clip: () => {},
    translate: () => {}, scale: () => {}, fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const adapter = createRoP3SelectAdapter({
    session: { selectState: () => s.select },
    canvas: { dataset: {} },
    ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 45,
    selectFrameNo: () => 0,
    paintAssets: () => ({ clockBank: null, clockSprites: null, font: null }),
    publish: () => {},
  });
  adapter.mount();
  return { adapter, fills };
}

const barFills = (plan) => plan.plan.calls.filter((c) => c[0] === 'fill' && c[4] === 5).map((c) => c[3]);

test('S18-03: the first key anchors at the event wall sample and the next draw charges key-to-draw', () => {
  const s = selectSession();
  assert.equal(s.wait, 'select');
  // The "none" cursor: the first UP/DOWN stores row 0 and starts STimer at
  // the event instant (EventMgr_KeyPressed @0x4984c-@0x49860).
  assert.equal(s.startSelectTimerAt(EPOCH + 25), true);
  assert.equal(s.select.timerPendingStartMs, EPOCH + 25);
  // The next draw samples the wall clock 50 ms after the previous draw.
  s.tick(50, EPOCH + 50);
  assert.equal(s.select.timerElapsedMs, 25,
    'EventMgr_STimerPause(0) @0x428c8..drawSTimer @0x48ec0 charges the 25 ms key-to-draw interval');
  assert.equal(s.select.displaySeconds, 9, '10 s limit with 9975 ms left floors to 9 s');
});

test('S18-03: the draw preview and the VM draw share the same key-to-draw advance', () => {
  const s = selectSession();
  const { adapter } = adapterFor(s);
  assert.equal(s.startSelectTimerAt(EPOCH + 25), true);
  const advance = s.selectDrawAdvanceMs(50, EPOCH + 50);
  assert.equal(advance, 25);
  // drawSTimer @0x48ec0 samples the wall clock BEFORE the strip is drawn.
  assert.deepEqual(barFills(adapter.drawPlan(advance)), [87, 78],
    'preview: elapsed 25 ms -> 9 s -> trunc(9*87/10) = 78 px');
  s.tick(50, EPOCH + 50);
  assert.deepEqual(barFills(adapter.drawPlan(0)), [87, 78],
    'the banked VM state paints the same 9 s strip');
  assert.equal(s.select.timerElapsedMs, 25, 'the preview never charges the whole 50 ms slice');
});

// drawSTimer @0x48ec0-0x48f18 computes bank + (currentTime - start) in signed
// 64-bit arithmetic (adds/adc, subs/sbc) and nothing caps it by the pump
// interval: the draw charges the whole key-to-draw wall interval, including the
// work done after the pump sampled its own delta.
test('S18-03: the first draw charges the full key-to-draw wall interval, not the pump delta', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true); // STimerPause(0) @0x428c8 key sample
  // The pump sampled 1050 (delta 50); the draw sample after the paint work is 1100.
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1100), 75, 'preview: 1100-1025, not min(50, 75)');
  s.tick(50, EPOCH + 1100);
  assert.equal(s.select.timerElapsedMs, 75, 'bank: the real tick charges the same 75 ms');
});

test('S18-03: later draws charge the draw-to-draw wall interval (anchor = previous draw sample)', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true);
  s.tick(50, EPOCH + 1100);
  // The next pump delta is 50 but the wall moved 90 since the previous draw
  // sample: drawSTimer subtracts the same start cell, so the total is
  // now - key = 1190 - 1025 = 165 (no second pump-delta cap).
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1190), 90);
  s.tick(50, EPOCH + 1190);
  assert.equal(s.select.timerElapsedMs, 165);
});

test('S18-03: the elapsed arithmetic is signed (a wall step back is not clamped to zero)', () => {
  const s = selectSession();
  assert.equal(s.startSelectTimerAt(EPOCH + 1025), true);
  assert.equal(s.selectDrawAdvanceMs(50, EPOCH + 1000), -25,
    'subs/sbc @0x48ec8-0x48ee0 keep the negative interval');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-01-notice-arrow-main-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-01-notice-arrow-main-frame", async () => {
/** S19-01 — the acquisition notice's arrow blinks on the shared MainFrame word, wrap included.
 *
 *  Native EventMgr_drawEvtPopup @0x42368 draws the notice arrow through EventMgr_drawDnArrow
 *  @0x42204 (@0x42508-@0x42528, at (lcdW-29, popupY+42)); that routine reads MainFrame_Get()
 *  (@0x42214/@0x4221c), computes the signed remainder of the word modulo 10 (@0x42220-@0x42238) and
 *  draws GUI children 0x11 and 0x12 only when it is <= 4 (@0x4223c / bgt @0x42244). The word is the
 *  one MainFrame_Process @0x6e4d8 steps every timer callback: @0x6e4e8 compares the OLD value with
 *  1000, @0x6e4ec-@0x6e4f0 stores old+1 and @0x6e4f8-@0x6e504 zeroes it when old > 1000, so it runs
 *  ... 999, 1000, 1001, 0, 1, 2 ...; setEvtPopup @0x42014 resets nothing. A notice held across the
 *  wrap therefore shows SEVEN consecutive arrow-on frames (counts 1000, 1001, 0, 1, 2, 3, 4), where a
 *  private modulo-10 counter can only ever show five. The port drove the arrow from an acquisition-only
 *  `% 10` counter (rop3SelectFrameNo).
 *
 *  Drive: the real src/app.js on the fake-DOM host: New Game, the tutorial declined by native input
 *  (scene 0 / F4 pc15 -> profile notice op102), then the held notice is painted for 1100 timer frames.
 *  The arrow is read from the Rop3Renderer framebuffer: the 14x12 box at the
 *  acquire-plan arrow position is snapshotted right after each popup-chrome
 *  blit and compared with the end-of-frame box; GUI 0x11 (x 211..213) and
 *  0x12 (x 214..219) must both change for an arrow-on frame.
 */


const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, flushFramesFast, key, press } = ctx;

await startRoP3NewGame(ctx);
await flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 1, maxFrames: 8000, // decline the basic-controls tutorial
  until: (d) => d.rop3State === 'wait:popup',
});

test('S19-01: a notice held over the MainFrame wrap shows a seven-frame arrow-on interval', async () => {
  assert.equal(ds().rop3State, 'wait:popup', 'the profile notice (op102) owns the frame');
  const renderer = getRop3RendererForCanvas(canvas);
  assert.ok(renderer, 'Rop3Renderer registered on canvas');
  const fb = renderer.fb;
  const plan = describeRoP3AcquireDraw({
    type: 3, arg: 0, item: 0, lcdW: 240, lcdH: 400, frameW: 120, frameH: 30, names: {},
  });
  const arrowCall = plan.calls.find((c) => c[0] === 'arrow');
  assert.ok(arrowCall);
  const arrowY = arrowCall[2];
  function snapshotArrowBox(words, y0) {
    const out = new Uint16Array(14 * 12);
    for (let row = 0; row < 12; row += 1) {
      const src = (y0 + row) * fb.width + 210;
      out.set(words.subarray(src, src + 14), row * 14);
    }
    return out;
  }
  function boxChangedIn(before, after, col0, col1) {
    for (let row = 0; row < 12; row += 1) {
      for (let col = col0; col <= col1; col += 1) {
        if (before[row * 14 + col] !== after[row * 14 + col]) return true;
      }
    }
    return false;
  }
  const origBlit = fb.blitImage;
  let frameBlits = 0;
  let afterPopupBlits = null;
  // One sample per COMPLETED timer callback. flushFramesFast awaits the promise rop3Pump returns
  // (rop3GameSlice: MainFrame_Process @0x6e4d8, then EventMgr_Render / drawDnArrow). A fixed 2 ms
  // delay samples the canvas before that paint lands and splits a five-frame blink.
  const on = [];
  try {
    fb.blitImage = function wrappedBlit(...args) {
      frameBlits += 1;
      const result = origBlit.call(fb, ...args);
      afterPopupBlits = snapshotArrowBox(fb.words, arrowY);
      return result;
    };
    for (let f = 0; f < 4000 && on.length < 1100; f += 1) {
      frameBlits = 0;
      afterPopupBlits = null;
      const turns = await flushFramesFast(1);
      if (frameBlits === 0 || afterPopupBlits === null) continue;
      assert.equal(turns[0]?.completed, true, 'the painted frame waited for the timer callback render promise');
      const finalBox = snapshotArrowBox(fb.words, arrowY);
      on.push(boxChangedIn(afterPopupBlits, finalBox, 1, 3) && boxChangedIn(afterPopupBlits, finalBox, 4, 9));
    }
  } finally {
    fb.blitImage = origBlit;
  }
  assert.equal(on.length, 1100, 'collected 1100 painted frames');
  assert.equal(ds().rop3State, 'wait:popup', 'the notice was held throughout');
  assert.equal(ds().rop3HostError, undefined);
  assert.ok(on.some(Boolean) && on.some((v) => !v), 'the arrow blinks');

  // runs of consecutive arrow-on frames (a run touching either end of the window may be cut short)
  const runs = [];
  let run = 0;
  for (let i = 0; i < on.length; i += 1) {
    if (on[i]) run += 1;
    if ((!on[i] || i === on.length - 1) && run > 0) { runs.push({ len: run, end: i - (on[i] ? 0 : 1) }); run = 0; }
  }
  const inner = runs.slice(1, -1);
  assert.ok(inner.length > 100, 'about one blink per ten frames');
  const sevens = inner.filter((r) => r.len === 7);
  assert.equal(sevens.length, 1, `exactly one seven-frame interval (the 1001 -> 0 wrap): ${JSON.stringify(inner.filter((r) => r.len !== 5))}`);
  assert.ok(inner.filter((r) => r.len !== 5 && r.len !== 7).length === 0, 'every other blink is five frames');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-02-select-timeout-main-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-02-select-timeout-main-frame", async () => {
/** S19-02 — the select-timeout fade follows the ONE MainFrame word.
 *
 *  Native EventMgr_drawSelect @0x491e0: row bars at @0x49358 with the live phase, then
 *  `bl EventMgr_drawSTimer @0x48d64` (@0x493f4; its @0x48e88-@0x48ea4 tail call into
 *  setSelectOkKey @0x48cdc bumps the close phase 0 -> 1 on expiry), then
 *  `bl MainFrame_Get @0x84df8` (@0x493f8) / `ldr r3,[r0]` / `tst r3,#1` / `bne`
 *  (@0x493fc-@0x49404): the 1 -> 2 step happens only when the GLOBAL MainFrame word is
 *  even. That word is stepped by MainFrame_Process @0x6e4d8 and zeroed by
 *  EventMgr_initBattleTextBox @0x48b54-@0x48b5c / initTextBox @0x48bdc; there is no
 *  separate selection-only count in the APK. The port tested `gameFrameCount` (the tick
 *  count advanceGameTime bumps only while a select waits) instead of `_mainFrameCount`.
 *
 *  Drive: the real RoP3GameSession.tick (MainFrame_Process + advanceGameTime, the call the
 *  pack-3 host makes every select slice) on the shipped narrow op87 shape
 *  [20 s, 44, 45, 46, group 9] (scene 2 / F5 pc108).
 */


function selectSession(hex, strings) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: strings.length, entries: strings },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** The shipped narrow battle choice shape: op87 [20 s, 44, 45, 46, group 9]. */
const narrow = () => selectSession('57142c2d2e09', [
  { id: 44, text: 'a' }, { id: 45, text: 'b' }, { id: 46, text: 'c' },
]);

/** Park a timed choice with its STimer running on a row, `shortMs` short of expiry. */
function armed(s, shortMs) {
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect @0x493c0 resumes the paused STimer
  s.select.timerElapsedMs = s.select.timerLimitMs - shortMs;
}

test('S19-02: the timeout tail step reads the global MainFrame word, not the selection tick count', () => {
  // Odd MainFrame word at expiry, even selection tick count: native (@0x49400 tst #1) leaves phase 1.
  const s = narrow();
  assert.equal(s.select.opcode, 87);
  armed(s, 10);
  s._mainFrameCount = 380; // MainFrame_Process of the expiry frame makes it 381 (odd)
  s.gameFrameCount = 411; // advanceGameTime of that frame makes it 412 (even)
  s.tick(50);
  assert.equal(s._mainFrameCount, 381);
  assert.equal(s.gameFrameCount, 412);
  assert.equal(s.select.confirmed, true, 'drawSTimer confirmed on expiry');
  assert.equal(s.select.closePhase, 1, 'odd MainFrame: setSelectOkKey bumped 0 -> 1 and the tail step is skipped');
  // The fade then advances on every even word: phase 8 at count 394, the popup frees at 395.
  const trace = new Map();
  for (let i = 0; i < 14 && s.wait === 'select'; i += 1) {
    s.tick(50);
    trace.set(s._mainFrameCount, [s.select.closePhase, s.select.released === true]);
  }
  assert.deepEqual(trace.get(382), [2, false]);
  assert.deepEqual(trace.get(393), [7, false]);
  assert.deepEqual(trace.get(394), [8, false], 'phase 8 reached at MainFrame 394');
  assert.deepEqual(trace.get(395), [8, true], 'the card releases the frame after');
});

test('S19-02: an even MainFrame word steps the same frame even when the selection count is odd', () => {
  const s = narrow();
  armed(s, 10);
  s._mainFrameCount = 381; // becomes 382 (even)
  s.gameFrameCount = 410; // becomes 411 (odd)
  s.tick(50);
  assert.equal(s._mainFrameCount, 382);
  assert.equal(s.select.closePhase, 2, 'even MainFrame: the tail step 1 -> 2 runs in the expiry frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-03-select-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-03-select-skip", async () => {
/** S19-03 — an open choice suppresses the SKIP button of the textbox under it.
 *
 *  Native EventMgr_drawTextFrame @0x47444: at @0x476ac it calls EventMgr_isSelectPopup
 *  @0x41a30 ([em+0x18] == 4 and the select timer halfword [em+0x1a] == -1 or > 0), and
 *  @0x476b0-@0x476b4 (`subs fp,r0,#0 / bne #0x4746c`) branches over the whole SKIP arm
 *  @0x476b8-@0x4770c (GUI child 0x1b at (0, LCD_H - height)) whenever a selection is open.
 *  Only the non-selection arm draws it. The port drew the SKIP art under every mode-0/1
 *  textbox, including the very first tutorial question (scene 0 / F1 pc585 op90).
 *
 *  Drive: the real pack-3 boot (boot.paintDialogue — the painter the pump calls) on the shipped
 *  opening: the first dialogue box (SKIP drawn) and then the tutorial question (op90 select).
 */


const settle = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

test('S19-03: the opening tutorial question draws no SKIP; an ordinary dialogue box still does', async () => {
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  boot.enterScene(0);

  const skipDraws = (from) => renderer.ops.slice(from).filter((o) => o[0] === 'drawImage' && o[2] === 0 && o[3] === 382).length;
  let dialogueView = null;
  let dialogueSkips = 0;
  for (let i = 0; i < 3000 && s.wait !== 'select'; i += 1) {
    if (s.wait === 'dialogue') {
      const mark = renderer.ops.length;
      const opts = { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null };
      let view = boot.paintDialogue(s.dialogue.rawText, opts);
      if (dialogueView === null && view?.plan?.skip) { // GUI art decodes asynchronously: paint once more when ready
        await settle();
        view = boot.paintDialogue(s.dialogue.rawText, opts);
        dialogueView = view;
        dialogueSkips = skipDraws(mark);
      }
      const k = boot.completeDialogueReveal();
      if (k === 'close') s.advanceDialogue(); else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the shipped opening reaches the tutorial question');
  assert.equal(s.select.opcode, 90);
  assert.ok(dialogueView?.plan?.skip, 'control: an ordinary mode-0 dialogue box carries the SKIP art plan');
  assert.equal(dialogueView.plan.skip.child, 0x1b);
  assert.ok(dialogueSkips > 0, 'control: that box draws GUI child 0x1b at (0, 382)');

  assert.equal(s.dialogue.rawText, '{[기본 조작]&} 튜토리얼을 보시겠습니까?&');
  await settle();
  const mark = renderer.ops.length;
  let view = null;
  for (let i = 0; i < 6; i += 1) view = boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: 90 });
  assert.ok(view.plan.sheet, 'the question still draws its textbox sheet and prompt');
  assert.ok(view.drawn > 0, 'the prompt text is drawn');
  assert.equal(view.plan.skip, null, 'EventMgr_drawTextFrame @0x476b0-@0x476b4 skips the SKIP arm on a select popup');
  assert.equal(skipDraws(mark), 0, 'no GUI child 0x1b blit under the choice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-05-gameinit-loader-callback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-05-gameinit-loader-callback", async () => {
/** S19-05 — the data-initialization result card only reserves LoadFrame 3.
 *
 *  Native InitComp_KeyPressed @0x8e314 accepts -16 / 0x35 / -5 (@0x8e328-@0x8e338)
 *  and then only `mov r0,#3; b LoadFrame_setLoadWhat` (@0x8e340-@0x8e348 -> @0x6d750).
 *  setLoadWhat stores loadWhat (@0x6d764), Initialize (@0x6d768) and SetElementFunc
 *  (@0x6d770: null keys + LoadFrame_Process). LoadFrame_Process @0x6d8cc case 3
 *  (@0x6d964 MainMenu_freeRes, @0x6d968 PlaytimeStart, @0x6d96c GameFrame_loadRes,
 *  then Finalize -> EventMgr_onMsgMapLoaded) is the FOLLOWING timer callback.
 *  GameData_loadDataType(3) already ran at the 예 answer, before this card opened.
 *
 *  Drive: the real src/app.js on the fake-DOM host. Reach the start menu, open
 *  row 4 (game init), answer 예, then OK the result card with no timer callback.
 */


const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, key, tap, store } = ctx;
const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

async function reachStartMenu() {
  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    tap(120, 200);
    await flushFrames(14);
  }
  const row0 = ROP3_MAINMENU_ROWS[0].rect;
  tap(Math.round(row0.x + row0.w / 2), Math.round(row0.y + row0.h / 2));
  for (let i = 0; i < 40 && ds().rop3StartReady !== '1'; i += 1) {
    await flushFrames(1);
    await settle(20);
  }
}

test('S19-05: InitComp OK reserves loader 3 only; scene 0 waits for the next timer callback', async () => {
  await reachStartMenu();
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled, so keys reach StartMenu_KeyPressed');
  assert.equal(ds().rop3TitlePhase, 'start');
  assert.equal(ds().rop3State, 'title');
  assert.equal(store.get('roomofprey3.save.run'), undefined, 'a fresh boot has no run envelope yet');

  // Cursor opens on row 0. Four downs land on row 4 (game init) without wrapping.
  for (let i = 0; i < 4; i += 1) key('ArrowDown');
  assert.equal(ds().rop3TitleSel, '4', 'the game-init row is the cursor');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', 'GameInit opens on 아니오');

  // Left toggles _isYesNoLSel onto 예; OK is choice 0 and runs loadDataType(3) before the card.
  const before = store.get('roomofprey3.save.run') ?? null;
  key('ArrowLeft');
  key('Enter');
  const where = {
    phase: ds().rop3TitlePhase, sel: ds().rop3TitleSel, event: ds().rop3TitleEvent,
    state: ds().rop3State, host: ds().rop3HostError, save: ds().rop3SaveError,
  };
  assert.equal(ds().rop3TitlePhase, 'message', `InitComp result card: ${JSON.stringify(where)}`);
  assert.ok(store.get('roomofprey3.save.run'), 'GameData_loadDataType(3) wrote the fresh trio inside the yes answer');
  assert.notEqual(store.get('roomofprey3.save.run'), before);
  assert.equal(ds().rop3State, 'title', 'the result card is still the title frame');
  assert.equal(ds().rop3HostError, undefined);

  // InitComp_KeyPressed @0x8e348: LoadFrame_setLoadWhat(3) only. No scene until the next timer callback.
  key('Enter');
  const until = Date.now() + 1500;
  while (Date.now() < until) await settle(25);
  assert.equal(ds().rop3State, 'title', 'the result OK does not enter scene 0; LoadFrame_Process has not run');
  assert.equal(ds().rop3VmState, 'title');
  assert.equal(ds().rop3DialogueText, undefined, 'the opening has painted nothing');
  assert.equal(ds().rop3HostError, undefined);

  let frames = 0;
  while (ds().rop3State === 'title' && frames < 6) {
    await flushFrames(1);
    frames += 1;
    const until2 = Date.now() + 1500;
    while (ds().rop3State === 'title' && Date.now() < until2) await settle(10);
  }
  assert.equal(ds().rop3State, 'wait:delay', 'the first timer callback runs the opening entry script up to its first yield');
  assert.equal(frames, 1, 'the opening starts on the very next timer callback (no extra initial frame)');
  assert.equal(ds().rop3HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-05-new-game-loader-callback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-05-new-game-loader-callback", async () => {
/** S19-05 — New Game reserves LoadFrame 3 in the input callback; the opening runs on the NEXT timer callback.
 *
 *  Native StartMenu_select @0x8ed88, fresh-game branch @0x8ee1c-@0x8ee28: GameData_loadDataType(0)
 *  and then only LoadFrame_setLoadWhat(3). LoadFrame_setLoadWhat @0x6d750 stores loadWhat, calls
 *  Initialize (nextFrame 4) and SetElementFunc: @0x6d704-@0x6d730 install MainFrame_NullKey for both
 *  keys and LoadFrame_Process/Render, so the start menu stays on screen and takes no input.
 *  LoadFrame_Process @0x6d8cc is the timer callback that follows: @0x6d964 MainMenu_freeRes,
 *  @0x6d968 GameFrame_PlaytimeStart, @0x6d96c GameFrame_loadRes (scene 0), Finalize ->
 *  EventMgr_onMsgMapLoaded @0x6d894/@0x4c468 (the map-entry script) and that callback's Render.
 *  The port's title input path dispatched the opening itself: with the assets in cache the scene was
 *  entered and its first frame painted before any timer callback ran.
 *
 *  Drive: the real src/app.js on the fake-DOM host (tests/helpers/rop3-host-boot.js): the title
 *  taps, then NO timer frame is delivered (the rAF queue is not run) while the asset promises settle.
 *  The scene-0 entry script's first two instructions are op71 and op13[10] (a 10-tick delay), so the
 *  published state is 'title' until the opening ran and 'wait:delay' right after it.
 */


const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, tap, store } = ctx;
const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/domain/data/touch-layout.js");
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
const layouts = loadTouchLayouts(readJson('shell-records.json'));
const startZone = layouts['td/T_D_MM'].pages[4].zones.find((z) => z.act === ACT_BASE + 1);
for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
  tap(120, 200);
  await flushFrames(14);
}
const row0 = ROP3_MAINMENU_ROWS[0].rect;
tap(Math.round(row0.x + row0.w / 2), Math.round(row0.y + row0.h / 2));
for (let i = 0; i < 40 && ds().rop3StartReady !== '1'; i += 1) {
  await flushFrames(1);
  await settle(20);
}

test('S19-05: the New Game tap runs loadDataType(0) only; no scene is entered before the next timer callback', async () => {
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled (motion 17)');
  assert.equal(ds().rop3State, 'title', 'precondition: the start menu owns the frame');
  const storeBefore = store.size;
  tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  // S07-R2-01: MainFrame_setTouchPoint @0x6e0f4 latches the tap; StartMenu_Render @0x8ebb8 tail @0x8ed54
  // consumes it on the render callback and calls StartMenu_select @0x8ed88 (loadDataType(0) + setLoadWhat(3)).
  assert.equal(store.size, storeBefore, 'the pointerup only latches the touch slot before StartMenu_Render');
  await flushFrames(1);
  assert.ok(store.size > storeBefore, 'StartMenu_Render @0x8ed54 -> StartMenu_select @0x8ed88 wrote GameData_loadDataType(0)');

  // The asset/microtask queue drains, but no further timer callback (rAF) is delivered: LoadFrame_Process has not run.
  const until = Date.now() + 1500;
  while (Date.now() < until) await settle(25);
  assert.equal(ds().rop3State, 'title', 'the start menu stays on screen: scene 0 is not entered by the input callback');
  assert.equal(ds().rop3VmState, 'title');
  assert.equal(ds().rop3DialogueText, undefined, 'the opening has painted nothing');
  assert.equal(ds().rop3HostError, undefined);

  // The next timer callback is LoadFrame_Process: load scene 0, run its entry script (op71, then the op13 delay), paint.
  let frames = 0;
  while (ds().rop3State === 'title' && frames < 6) {
    await flushFrames(1);
    frames += 1;
    const until2 = Date.now() + 1500;
    while (ds().rop3State === 'title' && Date.now() < until2) await settle(10);
  }
  assert.equal(ds().rop3State, 'wait:delay', 'the first timer callback runs the opening entry script up to its first yield');
  assert.equal(frames, 1, 'the opening starts on the very next timer callback (no extra initial frame)');
  assert.equal(ds().rop3HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-05-restart-loader-callback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-05-restart-loader-callback", async () => {
/** S19-05 — the restart-saved result card only reserves LoadFrame 3.
 *
 *  Native RestartSaved_KeyPressed @0x8e34c accepts -16 / 0x35 / -5 (@0x8e360-@0x8e370)
 *  and then only `mov r0,#3; b LoadFrame_setLoadWhat` (@0x8e378-@0x8e380 -> @0x6d750).
 *  setLoadWhat stores loadWhat (@0x6d764), Initialize (@0x6d768) and SetElementFunc
 *  (@0x6d770). LoadFrame_Process @0x6d8cc case 3 (@0x6d964-@0x6d970, then Finalize ->
 *  EventMgr_onMsgMapLoaded @0x6d894) is the FOLLOWING timer callback.
 *  GameData_loadDataType(2) already ran at RestartQ's 예, before this card opened.
 *
 *  Drive: the real src/app.js on the fake-DOM host, with a stored run so row 0
 *  opens RestartMenu. Answer 예 twice (RestartQ), then OK the result card with
 *  no timer callback.
 */


const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, key, tap, store } = ctx;
const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
store.set('roomofprey3.save.run', JSON.stringify({
  format: 'roomofprey3-native-save-v1',
  savedAtMs: 1,
  kg_h: hex(encodeProfileSave(defaultProfileSave())),
  dg_u: '00'.repeat(RUN_SAVE_BYTES),
  it_e: hex(encodeItemSave({ itemSlots: [] })),
}));

async function reachStartMenu() {
  await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    tap(120, 200);
    await flushFrames(14);
  }
  const row0 = ROP3_MAINMENU_ROWS[0].rect;
  tap(Math.round(row0.x + row0.w / 2), Math.round(row0.y + row0.h / 2));
  for (let i = 0; i < 40 && ds().rop3StartReady !== '1'; i += 1) {
    await flushFrames(1);
    await settle(20);
  }
}

test('S19-05: RestartSaved OK reserves loader 3 only; scene 0 waits for the next timer callback', async () => {
  await reachStartMenu();
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled, so keys reach StartMenu_KeyPressed');
  assert.equal(ds().rop3TitlePhase, 'start');
  assert.equal(ds().rop3State, 'title');
  assert.equal(ds().rop3SaveError, undefined, 'the seeded trio decoded for the start menu');

  // A stored run opens the cursor on row 1 (continue). Up selects row 0 (restart confirm).
  key('ArrowUp');
  assert.equal(ds().rop3TitleSel, '0', 'row 0 is the restart confirm, not a direct new game');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', 'RestartMenu opens on 아니오');

  // Restart 예 opens RestartQ (still a yes/no, cursor back on 아니오). RestartQ 예 writes loadDataType(2).
  key('ArrowLeft');
  key('Enter');
  assert.equal(ds().rop3TitlePhase, 'confirm', `RestartQ: ${ds().rop3TitleEvent ?? ''} ${ds().rop3TitleError ?? ''}`);
  const before = store.get('roomofprey3.save.run');
  key('ArrowLeft');
  key('Enter');
  const where = {
    phase: ds().rop3TitlePhase, event: ds().rop3TitleEvent,
    state: ds().rop3State, host: ds().rop3HostError, save: ds().rop3SaveError,
    titleErr: ds().rop3TitleError,
  };
  assert.equal(ds().rop3TitlePhase, 'message', `RestartSaved result card: ${JSON.stringify(where)}`);
  assert.notEqual(store.get('roomofprey3.save.run'), before, 'GameData_loadDataType(2) rewrote the trio inside the yes answer');
  assert.equal(ds().rop3State, 'title', 'the result card is still the title frame');
  assert.equal(ds().rop3HostError, undefined);

  // RestartSaved_KeyPressed @0x8e380: LoadFrame_setLoadWhat(3) only. No scene until the next timer callback.
  key('Enter');
  const until = Date.now() + 1500;
  while (Date.now() < until) await settle(25);
  assert.equal(ds().rop3State, 'title', 'the result OK does not enter scene 0; LoadFrame_Process has not run');
  assert.equal(ds().rop3VmState, 'title');
  assert.equal(ds().rop3DialogueText, undefined, 'the opening has painted nothing');
  assert.equal(ds().rop3HostError, undefined);

  let frames = 0;
  while (ds().rop3State === 'title' && frames < 6) {
    await flushFrames(1);
    frames += 1;
    const until2 = Date.now() + 1500;
    while (ds().rop3State === 'title' && Date.now() < until2) await settle(10);
  }
  assert.equal(ds().rop3State, 'wait:delay', 'the first timer callback runs the opening entry script up to its first yield');
  assert.equal(frames, 1, 'the opening starts on the very next timer callback (no extra initial frame)');
  assert.equal(ds().rop3HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-06-show-notify-select.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-06-show-notify-select", async () => {
/** S19-06 — returning to an expired choice does not confirm it inside the show callback.
 *
 *  EventMgr_OnMsgEvent @0x41f54 installs MainFrame_GameShowNotifySM @0x6e534, which
 *  (@0x6e540-@0x6e554) only checks _bInGame and calls SM_PlayBg(1); MainFrame_ShowNotify
 *  @0x6e594 invokes it and schedules MyTimer (@0x6e5bc-@0x6e5c4). Nothing polls the STimer
 *  or confirms an answer: the hidden wall time (the STimer reads MC_knlCurrentTime) is
 *  consumed by the NEXT drawSelect @0x491e0 -> drawSTimer @0x48d64, AFTER that frame drew
 *  its row bars at the live phase 0 (@0x49358); drawSTimer then confirms (@0x48e88-@0x48ea4)
 *  and the tail step @0x493f8-@0x4941c uses the live MainFrame parity.
 *  The port's rop3OnAppShow -> advanceSelectTimer confirmed the choice (phase 2) inside the
 *  show callback, before any resumed render.
 *
 *  Drive: the REAL installed rop3OnAppHide / rop3OnAppShow lanes over a real
 *  RoP3GameSession parked on the shipped timed op90 shape
 *  [10 s, style 1, prompt 1, rows 2/3, group 0].
 */

// Native ARM32 parity: the show/hide SM pair never pauses the STimer
// (strict-original bypasses the Phase 4 hide-pause patch).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

function wideSession() {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** A timed choice whose STimer runs on a row with 50 ms already spent. */
function armed(s) {
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect @0x493c0 resumes the paused STimer
  s.select.timerElapsedMs = 50;
}

function makeHost(session) {
  const clock = { now: 1000 };
  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset: {} },
    nowMs: () => clock.now,
    rop3MonotonicNow: () => clock.now,
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    cOverrides: {
      rop3AppHidden: false,
      rop3PumpLastTs: 1000,
      rop3FramePeriodMs: 50,
      rop3GameStarted: true,
      rop3Mini: null,
      rop3Shell: { menu: null, leaf: null, front: false, collection: false, titleLeaf: false },
      rop3HostBoundary: { flush: () => {} },
      rop3RoomWallPendingMs: 0,
      rop3RoomWallFracMs: 0,
      rop3PlayWallPendingMs: 0,
      rop3HiddenWallMs: 0,
      rop3PumpWallLastMs: 1000,
      rop3PumpPerfLastMs: 1000,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4],
      rop3Host: {
        audio: { suspend() {}, resume() {}, handle() {}, poll() {} },
        saves: { quickSavePopup: null, status: () => ({}) },
        front: { hideNotify() {} },
        title: { status: () => ({ phase: 'none' }), paint() {}, tick() {} },
        gameover: { status: () => ({ mounted: false }) },
        credits: { status: () => ({ mounted: false }) },
        select: { status: () => ({ mounted: false }) },
        menu: { status: () => ({ popup: false }) },
        hud: { handlePointer: () => null },
      },
    },
  });
  return { c, clock };
}

test('S19-06: ShowNotify banks the hidden time but neither confirms the choice nor steps its fade', () => {
  const s = wideSession();
  armed(s);
  const { c, clock } = makeHost(s);
  clock.now = 1010;
  c.rop3OnAppHide();
  assert.equal(c.rop3AppHidden, true);
  clock.now = 1010 + 20_000; // the app is away for 20 s on the shipped 10 s choice
  c.rop3OnAppShow();
  assert.equal(c.rop3AppHidden, false);
  assert.ok(s.select.timerElapsedMs >= 10_000, 'the hidden interval is part of the running STimer (APK original behaviour)');
  assert.equal(s.select.confirmed, false, 'MainFrame_GameShowNotifySM @0x6e534 never confirms an answer');
  assert.equal(s.select.closePhase, 0, 'the first resumed drawSelect still draws every bar at phase 0');
  assert.equal(s.effects.some((e) => e.type === 'selectTimeout'), false, 'no timeout effect inside the show callback');
  assert.equal(s.gameFrameCount, 1, 'the show callback is no select frame: no count advance');
});

test('S19-06: the first resumed select frame commits the timeout, with the live MainFrame parity', () => {
  for (const [word, phase] of [[10, 2], [11, 1]]) { // even word steps 1 -> 2 at once, odd word leaves 1
    const s = wideSession();
    armed(s);
    const { c, clock } = makeHost(s);
    clock.now = 1010; c.rop3OnAppHide();
    clock.now = 1010 + 20_000; c.rop3OnAppShow();
    s._mainFrameCount = word - 1; // the resumed frame's MainFrame_Process makes it `word`
    s.tick(50); // the rows were painted at phase 0 before this tail; drawSTimer now confirms
    assert.equal(s._mainFrameCount, word);
    assert.equal(s.select.confirmed, true, 'drawSTimer @0x48e88-@0x48ea4 confirms on the first resumed frame');
    assert.equal(s.select.closePhase, phase, `MainFrame ${word}: ${word % 2 === 0 ? 'even' : 'odd'} word`);
    assert.equal(s.effects.filter((e) => e.type === 'selectTimeout').length, 1);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-op24-chain-no-draw-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-op24-chain-no-draw-frame", async () => {
/** S19-26: the op24 nonbattle chain hand-off is an EventMgr no-draw frame.
 *
 * Native rule (libroomofprey3.arm32):
 *  - EventMgr_tickEvent @0x4bed4, opcode-0x18 (24) arm @0x4bf1c..@0x4bf44:
 *    initNewTemp (@0x49c08) + checkAndDoEvent(-1, [em+0xe]) (@0x4be10), then
 *    the ONLY value returned is the battle-text byte [em+0x74]
 *    (ldrb @0x4bf38, subs @0x4bf3c, movne #1 @0x4bf40). A successful
 *    NONbattle chain returns 0 even though its next text is already parked.
 *  - EventMgr_Render @0x4bfe4: `bl 0x4bed4` @0x4c024, `cmp r0,#0` @0x4c028,
 *    `beq 0x4c248` @0x4c02c — straight to the epilogue, before the clear,
 *    Map_drawMap, drawText, drawScreenEffect and the mosaic. The guest keeps
 *    the previous framebuffer for that one frame, and the draw-stepped room
 *    (scroll sprite, cover, particles) does not advance.
 *
 * The opening reaches that chain naturally: the tutorial YES answer ends
 * scene-0 function 1 with opcode24[1]; the NEXT EventMgr frame dispatches
 * scene-1 function 3 (opcode57) and parks its text. The test walks the shipped
 * script by player input and inspects the real canvas draw calls around that
 * hand-off frame.
 */


const ctx = await bootRoP3Host();
const { canvas, ds, key, press, frameLog } = ctx;
const flushRec = (n) => ctx.flushFrames(n, { record: true });

await startRoP3NewGame(ctx);
await ctx.flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames: flushRec,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => d.rop3State === 'wait:select',
});
// The next natural yield -> dialogue transition after the tutorial choice is
// the op24 chain hand-off (the tutorial F1 ends in opcode24[1]).
frameLog.length = 0;
let sawSelect = false;
let handoff = -1;
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames: flushRec,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: () => {
    for (let i = 0; i < frameLog.length; i += 1) {
      const f = frameLog[i];
      if (f.state === 'wait:select') sawSelect = true;
      if (sawSelect && i > 0 && frameLog[i - 1].state === 'wait:yield' && f.state === 'wait:dialogue') {
        handoff = i;
        return true;
      }
    }
    return false;
  },
});

test('the tutorial-YES op24 chain hand-off happens on a naturally reached frame', () => {
  assert.ok(sawSelect, 'the walker answered the shipped tutorial choice');
  assert.ok(handoff > 0, 'a wait:yield -> wait:dialogue hand-off followed the choice');
  assert.equal(frameLog[handoff].state, 'wait:dialogue', 'the chained event parked its text wait');
  assert.ok(String(frameLog[handoff].dialogue ?? '').length > 0, 'the chained event text is published');
  assert.notEqual(frameLog[handoff].dialogue, frameLog[handoff - 1].dialogue, 'the hand-off started a NEW text');
  assert.equal(ds().rop3HostError, undefined, 'no host error on the chain frame');
});

test('S19-26 the chain frame emits NO draw (native EventMgr_Render @0x4c02c)', () => {
  assert.ok(frameLog[handoff - 1].drawCalls > 0,
    `the preceding event frame painted the canvas (${frameLog[handoff - 1].drawCalls} calls)`);
  assert.equal(frameLog[handoff].drawCalls, 0,
    'EventMgr_tickEvent returned 0 (nonbattle) and EventMgr_Render returned at @0x4c248: the previous framebuffer is kept');
});

test('S19-26 rendering resumes on the next EventMgr frame', async () => {
  await flushRec(2);
  const next = frameLog[handoff + 1];
  assert.ok(next, 'the next frame was recorded');
  assert.equal(next.state, 'wait:dialogue', 'the new textbox still owns the next frame');
  assert.ok(next.drawCalls > 0, `the next EventMgr frame paints again (${next.drawCalls} calls)`);
  assert.equal(ds().rop3HostError, undefined, 'no host error while rendering resumed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-room-arrival-banner-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-room-arrival-banner-skip", async () => {
/** S19-15: the room-arrival (op62) banner accepts the native SKIP input.
 *
 * Native rule (libroomofprey3.arm32):
 *  - EventMgr_checkTouchPoint @0x49878 non-select arm @0x498dc-@0x49908
 *    hands the touch to MainFrame_checkEventSkipKey @0x6dec4; a hit in the
 *    left softkey rect (MainFrame_checkPointSoftKey1 @0x6de58) dispatches key
 *    0x23 (`mov r0,#0x23` @0x6defc) into MainFrame_KeyPressed.
 *  - EventMgr_KeyPressed @0x49740-@0x49778 accepts 0x23 whenever the skip
 *    byte is clear (@0x49664), the event step is 0xff (@0x49754) and the
 *    battle byte [em+0x74] is 0 (@0x49760); there is NO movie/banner guard.
 *  - EventMgr_tickMovie's per-op skip arm (bl @0x49f9c -> EventMgr_movieSkip
 *    @0x49964) dispatches op 0x3e (62) to @0x49ba8, which frees the title
 *    resources and stores -1 into [em+0x41c] (@0x49bb8).
 *
 * The opening reaches that banner naturally (New Game -> tutorial -> scene 1
 * function 0 tail), so the test walks the shipped script by player input and
 * stops at the first `wait:title`.
 */


const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, key, press } = ctx;
// The Pack 3 entry stays an ES import (the real host boot lives behind it);
// the skip predicates are the host-state exports the banner route reads.
const app = await import("../../../src/packs/rop3/index.js?__m=17");
const { isRoP3SkipPoint, rop3SkipEntryAllows } = await import("../../../src/packs/rop3/adapters/state.js");

await startRoP3NewGame(ctx);
await flushFrames(4);

let banner = null;
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => {
    if (d.rop3State === 'wait:title' && banner === null) { banner = { ...d }; return true; }
    return false;
  },
});

test('the shipped opening reaches the scene-1 op62 banner (no injected state)', () => {
  assert.ok(banner, 'the input walk reached wait:title');
  assert.equal(banner.rop3State, 'wait:title', 'the banner owns the frame');
  assert.equal(banner.rop3Map, '1', 'the scene-1 entry banner');
  assert.equal(ds().rop3State, 'wait:title', 'still parked on the banner when the test drives input');
  assert.equal(ds().rop3HostError, undefined, 'no host error during the opening');
});

test('S19-15 skip predicate admits the title banner (left-softkey touch leg)', () => {
  // The touch branch in the host is exactly
  //   isRoP3SkipPoint(lx,ly) && rop3SkipEntryAllows(snap)
  // and the native 0x23 arm has no movie-type guard.
  assert.equal(typeof app.bootPack3, 'function', 'the Pack 3 entry exposes the boot launcher');
  assert.equal(isRoP3SkipPoint(10, 390), true, 'the lower-left softkey point is inside the native SKIP rect');
  assert.equal(rop3SkipEntryAllows({ wait: 'title', skipping: false }), true,
    'EventMgr_KeyPressed @0x49740 admits 0x23 while op62 owns the frame');
  assert.equal(rop3SkipEntryAllows({ wait: 'title', skipping: true }), false,
    'a held skip byte still refuses (@0x49664)');
});

test("S19-15 '#' arms the native fast-forward on the banner and frees it", async () => {
  assert.equal(ds().rop3State, 'wait:title', 'precondition: the banner still owns the frame');
  key('#');
  assert.equal(ds().rop3Skip, 'skip:0x23:1', "the '#' phone key reached the native 0x23 setter");
  assert.equal(ds().rop3SoftkeyTap, 'key:#:skip:0x23', 'the keydown router published the skip verdict');
  await flushFrames(1);
  // EventMgr_movieSkip case 0x3e @0x49ba8 stores -1 into [em+0x41c]; the next
  // tickMovie sees the byte negative and the script resumes.
  assert.notEqual(ds().rop3State, 'wait:title', 'the banner was skipped on the next EventMgr frame');
  assert.equal(ds().rop3HostError, undefined, 'the skip tick completed without a host error');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-v01-select-key-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-v01-select-key-repaint", async () => {
/** S19-V01 — an UP/DOWN key on the opening tutorial question only moves the cursor row.
 *
 *  Native EventMgr_KeyPressed @0x4964c: the select arm @0x496c8-@0x49724 changes the selection
 *  cursor and the cursor effect (the first-row arm @0x49848-@0x49860 starts the timer only);
 *  neither calls tickTextBox, setCurLineLength or Render. EventMgr_tickTextBox @0x48384 runs from
 *  the frame-driven EventMgr_tickMovie select arm @0x4a0a8-@0x4a0b4 (setCurLineLength only at
 *  @0x483b8/@0x483d0), i.e. once per timer callback. The prompt therefore reveals the same amount
 *  per timer frame no matter how many keys arrive in between. The port's key leg repainted the
 *  room and prompt (rop3WaitKeySync -> rop3PaintRoomAndDialogue) and every such paint stepped the
 *  typewriter one frame.
 *
 *  Drive: the real src/app.js on the fake-DOM host: New Game, the shipped opening walked by native
 *  input to scene 0 / F1 pc585 op90 (text 101, rows 102/103), then arrow keys while it types.
 */


const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, key, press } = ctx;
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const typed = () => {
  const m = /^(\d+):(typing|full)$/.exec(ds().rop3DialogueReveal ?? '');
  return m ? { n: Number(m[1]), state: m[2] } : null;
};

await startRoP3NewGame(ctx);
await flushFrames(4);
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => d.rop3State === 'wait:select',
});

test('S19-V01: arrow keys move the row but do not step the prompt typewriter between timer frames', async () => {
  assert.equal(ds().rop3State, 'wait:select');
  assert.equal(ds().rop3Map, '0', 'the opening scene 0 question');
  await flushFrames(3); // the box's first Render is untyped; from then on one glyph step per timer frame
  await settle(60);
  const t0 = typed();
  assert.ok(t0 && t0.state === 'typing', `the prompt is still typing (${ds().rop3DialogueReveal})`);

  const sel0 = ds().rop3SelectSel;
  key('2'); // DOWN
  await settle(80);
  const afterDown = typed();
  assert.notEqual(ds().rop3SelectSel, sel0, 'the key moved the selected row');
  assert.equal(afterDown.n, t0.n, 'EventMgr_KeyPressed @0x496c8-@0x49724 never runs tickTextBox: no extra glyph');
  key('8'); // UP
  await settle(80);
  key('2');
  await settle(80);
  assert.equal(typed().n, t0.n, 'three keys between two timer callbacks reveal nothing');
  assert.equal(ds().rop3HostError, undefined);

  // The next timer callback (EventMgr_tickMovie select arm) steps the prompt exactly once. The pump may skip a
  // rAF slice while an earlier async paint still runs (a loaded machine): deliver rAFs until one frame landed.
  let t1 = typed();
  for (let f = 0; f < 12 && t1.n === t0.n; f += 1) {
    await flushFrames(1);
    for (let w = 0; w < 100 && typed().n === t0.n; w += 1) await settle(10);
    t1 = typed();
  }
  assert.ok(t1.n > t0.n, 'the scheduled frame advances the typewriter');
  assert.ok(t1.n - t0.n <= 3, `once per timer frame (revealed ${t1.n - t0.n})`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s19-v02-menu-arrow-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s19-v02-menu-arrow-clock", async () => {
/** S19-V02 — the tutorial prompt's arrow keeps counting through the in-game menu.
 *
 *  Native MainFrame_Process @0x6e4d8 (`bl MainFrame_Get`; `[r0] += 1`, back to 0 once the old
 *  value passed 1000 — @0x6e4e0-@0x6e504) runs once per timer callback for EVERY owner,
 *  GameMenu included; the only resets are MainFrame_InitFrame and initTextBox @0x48bdc.
 *  GameMenu_Close @0x5671c selects EventMgr_OnMsgEvent @0x41f54 for a parked select and
 *  neither it nor GameMenu_OnMsgOpen @0x59108 touches the word. The next prompt draw
 *  (EventMgr_drawDnArrow @0x42204: MainFrame_Get()[0] % 10 <= 4 draws children 0x11/0x12)
 *  therefore sees the count advanced by every menu frame (the closing frame included), and the
 *  closing repaint of that same callback runs no second MainFrame_Process.
 *  The port's arrow clock was stepped only by animated room paints, so the menu frames were
 *  lost and the closing repaint added one private step.
 *
 *  Drive: the REAL installed rop3GameMenuSlice, rop3CloseGameMenu,
 *  rop3RenderRoomWithBand and rop3PaintRoomAndDialogue lanes over the real
 *  pack-3 boot and the shipped opening's tutorial question
 *  (scene 0 / F1 pc585 op90).
 */


const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const noop = () => {};

test('S19-V02: GameMenu frames advance the prompt arrow clock; the closing repaint adds none', async () => {
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  boot.enterScene(0);
  for (let i = 0; i < 3000 && s.wait !== 'select'; i += 1) {
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode ?? 0, opcode: s.dialogue.opcode ?? null, frameNo: 0 });
      if (boot.completeDialogueReveal() === 'close') s.advanceDialogue(); else s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.select.opcode, 90, 'the tutorial question');
  const text = s.dialogue.rawText;

  // ---- the select owner's frames (the pump's rop3GameSlice select arm) -------------------------
  const host = createRoP3RepaintHost(boot);
  const marker = () => host.canvas.dataset.rop3DialogueMarker;
  const selectFrame = async () => { await host.rop3PaintRoomAndDialogue(text); return marker(); };
  let shown = 'none';
  for (let i = 0; i < 200 && !(shown.startsWith('on') || shown === 'off'); i += 1) {
    shown = await selectFrame(); // typing, then the fully revealed prompt with its arrow
    if (shown === 'none') await settle(2);
  }
  assert.ok(shown.startsWith('on') || shown === 'off', 'the fully typed prompt shows its next-page arrow');
  const pre = [];
  for (let i = 0; i < 12; i += 1) pre.push(await selectFrame());
  const isOn = (m) => m.startsWith('on');
  // the shared word modulo 10 at the first observed frame: one offset must explain all 12 frames
  const offsets = [];
  for (let o = 0; o < 10; o += 1) if (pre.every((m, i) => isOn(m) === (((o + i) % 10) <= 4))) offsets.push(o);
  assert.equal(offsets.length, 1, `the pre-menu arrow follows one 5-on/5-off clock (${pre.join(' ')})`);
  const [offset] = offsets;
  const model = (index) => (((offset + index) % 10) <= 4);

  // ---- the GameMenu owner: open, idle and close frames ----------------------------------------
  const MENU_FRAMES = 16; // six open + five idle + five close callbacks
  let menuFrame = 0;
  const dataset = {};
  const { c } = createRop3HostContext({
    rop3: {
      ...boot,
      paintGameMenuFrame: async () => {
        menuFrame += 1;
        return { events: menuFrame === MENU_FRAMES ? ['closed'] : [], state: 4, paperMot: 0, cm: null };
      },
    },
    canvas: { dataset },
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    cOverrides: {
      rop3Shell: { menu: { snapshot: {}, ui: {}, paper: {}, tab: 0, closing: 'fade' }, leaf: null, front: null, collection: null, titleLeaf: null },
      rop3GameMenuBusy: false,
      rop3GameStarted: true,
      rop3WaitFrameRepainted: false,
      rop3RenderRoomWithBand: async () => {},
      rop3GameFrameSetElement: () => {},
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4],
      rop3Host: {
        saves: { quickSavePopup: null, status: () => null, dismiss: noop },
        audio: { handle: () => {}, poll: noop, suspend: noop, resume: noop },
        title: { status: () => ({ phase: 'none' }), paint: noop, tick: noop },
        gameover: { status: () => ({ mounted: false }) },
        credits: { status: () => ({ mounted: false }) },
        select: { status: () => ({ mounted: false }) },
        menu: { status: () => ({ popup: false }) },
        hud: { handlePointer: () => null },
        front: { hideNotify: noop },
      },
    },
  });
  for (let f = 0; f < MENU_FRAMES; f += 1) {
    s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1; // one scheduled timer callback per menu frame
    const ran = menuFrame;
    // a slice that finds the previous paint still pending is skipped (no frame): retry until this frame ran
    for (let attempt = 0; attempt < 500 && menuFrame === ran; attempt += 1) {
      c.rop3GameMenuSlice();
      if (menuFrame === ran) await settle(2);
    }
    await settle(2);
  }
  await settle(150); // the closing repaint (rop3CloseGameMenu -> rop3RenderRoomWithBand) completes
  assert.equal(menuFrame, MENU_FRAMES, 'all sixteen GameMenu frames ran');
  assert.equal(c.rop3Shell.menu, null, 'the menu closed back onto the parked select');
  assert.equal(dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'select', 'the choice is still parked');

  // ---- back on the prompt: the clock advanced by every menu frame ------------------------------
  const post = [];
  for (let j = 0; j < 14; j += 1) post.push(await selectFrame());
  const expected = post.map((_, j) => model(pre.length + MENU_FRAMES + j));
  assert.deepEqual(post.map(isOn), expected,
    `native MainFrame_Process stepped the word through ${MENU_FRAMES} menu frames (got ${post.join(' ')})`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-element-frame-rate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-element-frame-rate", async () => {
/** [P3-S21-07] Frame-rate changes belong to GameFrame_SetElementFunc entries.
 *
 *  Native: GameFrame_SetElementFunc @0x503a8 is the ONLY caller of
 *  MyTimer_setFrameRateDefault @0x7e914 (@0x503b8); MyTimer_setTimer's tail
 *  @0x7ea38 forces MyTimer_setFrameRateMenu 20 fps (@0x7e934) on resume.
 *  EventMgr_onMsgMapLoaded @0x4c468 calls SetElementFunc (@0x4c480) only when
 *  the load had NO entry event; EventMgr_tickEvent calls it on every event
 *  completion (@0x4bf60/@0x4bfc8/@0x4bfd0). A run start is not an entry by
 *  itself: the opening event keeps 50 ms.
 *
 *  The VM publishes those entries as a monotone sequence; this test drives the
 *  real session transitions and the REAL installed host sync/pump lanes.
 */

function session(scenes) {
  const maps = scenes.map(({ id, roomId = id, conds = ['00'], funcs = ['5c07'] }) => ({
    id, roomId, header: { room: roomId }, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, c) => ({ id: c, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 1, entries: [{ id: 0, text: 'text' }] },
  }));
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
}

test('native: an entry event keeps the 50 ms timer; its completion and an event-free load each publish a SetElementFunc entry', () => {
  // Scene 0 entry = op13[0] (one yield frame); scene 1 has no condition bank
  // (checkAndDoEvent(-1,0) returns 0 -> onMsgMapLoaded @0x4c480).
  const s = session([{ id: 0, conds: ['00'], funcs: ['0d00'] }, { id: 1, conds: [], funcs: [] }]);
  s.resetRoP3Run();
  s.enterMap(0);
  const atLoad = s.elementEnterSeq();
  assert.equal(atLoad, 0, 'an entry event owns the load frame: no GameFrame_SetElementFunc');
  s.tick(50);
  assert.equal(s.wait, null);
  assert.equal(s.elementEnterSeq(), 1, 'EventMgr_tickEvent completion @0x4bf60/@0x4bfc8/@0x4bfd0');
  // An already-idle re-drain ends no event (idleDrain): no new entry.
  s.tick(50);
  assert.equal(s.elementEnterSeq(), 1, 'idle tick is not a SetElementFunc entry');
  s.enterMap(1);
  assert.equal(s.elementEnterSeq(), 2, 'onMsgMapLoaded @0x4c480 with no entry event');
});

test('host sync: the configured default rate is applied once per new entry, never every frame', () => {
  let applied = 0;
  const { c } = createRop3HostContext({
    rop3: { session: { elementEnterSeq: () => 3, _hostElementEnterSeen: 0 } },
    canvas: { dataset: {} },
    cOverrides: {
      rop3GameStarted: true,
      rop3FramePeriodMs: 50,
      rop3OptionCells: () => { applied += 1; return [0, 0, 0, 0, 0, 0, 0]; },
    },
  });
  const base = applied;
  c.rop3SyncElementFrameRate();
  assert.equal(applied - base, 1, 'the first observed entry applies MyTimer_setFrameRateDefault @0x7e914');
  assert.equal(c.rop3FramePeriodMs, 142, '7 fps -> 1000/7 = 142 ms');
  assert.equal(c.rop3.session._hostElementEnterSeen, 3);
  c.rop3SyncElementFrameRate();
  assert.equal(applied - base, 1, 'later rAF frames do not reapply it');
  c.rop3GameStarted = false;
  c.rop3.session.elementEnterSeq = () => 4;
  c.rop3SyncElementFrameRate();
  assert.equal(applied - base, 1, 'the title/menu phase never adopts the gameplay rate');
});

test('wiring: startRoP3Run no longer applies the gameplay rate; the pump syncs element entries', async () => {
  const sessionBag = {
    wait: null, mapId: 0, funcQueue: [], game: { titleBannerStep: -1 },
    elementEnterSeq: () => 7, _hostElementEnterSeen: 0,
    snapshot: () => ({ wait: null, mapId: 0, error: null, queue: [], inventory: [], dialogue: null }),
    situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
    advanceParticleClock() {},
    pauseRoP3Timers: () => true,
  };
  const { c } = createRop3HostContext({
    rop3: { session: sessionBag },
    canvas: { dataset: {} },
    win: { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} },
    cOverrides: {
      rop3GameStarted: false,
      rop3FramePeriodMs: 50,
      rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0],
      rop3Host: {
        title: { unmount() {}, mount() {}, status: () => ({ phase: 'none' }) },
        audio: { handle() {}, resume() {}, suspend() {}, poll() {} },
        saves: { quickSavePopup: null, status: () => ({}) },
        front: { hideNotify() {} },
        gameover: { status: () => ({ mounted: false }) },
        credits: { status: () => ({ mounted: false }) },
        select: { status: () => ({ mounted: false }) },
        menu: { status: () => ({ popup: false }) },
        hud: { handlePointer: () => null },
      },
    },
  });
  // The adapter layer is exercised elsewhere: this test pins the HOST lane's
  // ordering (baseline -> loader leg -> element-entry sync) around it.
  c.state.session.runDriver = {
    prepared: () => null,
    prepare: () => {},
    start: async () => ({ decoded: null, opened: null }),
  };
  await c.startRoP3Run('new'); // StartMenu_select fresh branch: lw3 install only
  assert.equal(sessionBag._hostElementEnterSeen, 7,
    'the loader baselines the entry sequence before the run');
  assert.equal(c.rop3FramePeriodMs, 50,
    'the run-start callback no longer applies the gameplay rate (the opening keeps 50 ms)');

  // The next timer callback is LoadFrame_Process: the load had no entry event,
  // so only a NEW element entry may apply the configured default.
  sessionBag._hostRunLoaderLeg = true;
  await c.startRoP3Run('new');
  assert.equal(c.rop3GameStarted, true);
  assert.equal(c.rop3FramePeriodMs, 50,
    'a load that entered no GameFrame leaves the 50 ms menu timer in place');
  sessionBag.elementEnterSeq = () => 8; // EventMgr_tickEvent completion / onMsgMapLoaded
  c.rop3SyncElementFrameRate();
  assert.equal(c.rop3FramePeriodMs, 142,
    'the per-callback sync applies MyTimer_setFrameRateDefault only on a new entry');
  assert.equal(sessionBag._hostElementEnterSeen, 8);

  // MainFrame_ShowNotify -> MyTimer_setTimer -> setFrameRateMenu: the resume
  // keeps the S21-11 original bug's immediate 20 fps (50 ms).
  c.state.frame.periodMs = 142;
  c.rop3AppHidden = true;
  c.rop3OnAppShow();
  assert.equal(c.rop3FramePeriodMs, 50,
    'MainFrame_ShowNotify -> MyTimer_setTimer -> setFrameRateMenu stays');
});

test('production pump: event completion applies configured rate and arms next timer with updated period', async () => {
  // Native: 0x503b8 calls MyTimer_setFrameRateDefault. EventMgr_tickEvent invokes it
  // @0x4bf60/0x4bfc8/0x4bfd0 during MainFrame_Render. timerCB calls MainFrame_Render @0x7ea6c,
  // then tail-calls setTimerAfterPaint @0x7eaac which reads the UPDATED live period @0x7e974
  // and computes period minus elapsed @0x7e978.
  const h = await sliceHost({
    scene: 1, // shipped scene 1
    ctxExtra: { rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0] }, // speed 7 -> 1000/7 = 142ms
  });
  const s = h.s;
  s.resetRoP3Run();
  s.enterMap(1);
  for (let i = 0; i < 21; i += 1) s.tick(50);
  assert.equal(s.wait, 'title');
  assert.equal(s.elementEnterSeq(), 0);

  const deliveries = [];
  const stepMainFrame = h.c.rop3.stepMainFrame;
  h.c.rop3.stepMainFrame = (...args) => {
    deliveries.push(h.c.rop3PumpLastTs);
    return stepMainFrame?.(...args);
  };
  h.c.state.frame.pumpLastTs = 0;
  h.c.state.frame.periodMs = 50;

  // Set initial deadline to t=50
  s._hostPumpDeadline = 50;

  // Deliver at t=50: tick 22 runs, event completes, rop3SyncElementFrameRate updates to 142 ms,
  // and deadline is armed after the whole Process/Render callback for 50 + 142 = 192 ms.
  await h.pump(50);
  assert.deepEqual(deliveries, [50]);
  assert.equal(h.c.rop3FramePeriodMs, 142, 'updated to configured speed 7 (142 ms)');
  assert.equal(s._hostPumpDeadline, 192, 'next deadline armed with updated period from frameStart');

  // Poll at t=100 (50 ms later): must NOT deliver (100 + 10 = 110 <= 192)
  await h.pump(100);
  assert.deepEqual(deliveries, [50], 'poll at t=100 does not deliver early');

  // Poll at t=200: now due (200 + 10 = 210 > 192)
  await h.pump(200);
  assert.deepEqual(deliveries, [50, 200], 'next delivery occurs after the 142 ms period');
});

test('production pump: a later input rate change preserves the armed deadline', async () => {
  // MyTimer_setFrameRate @0x7e8bc only stores 1000/fps (@0x7e8e4).
  // GameFrame_SetElementFunc @0x503b8 calls it without starting a timer;
  // timerCB alone re-arms after Render (@0x7eaac -> 0x7e94c).
  const h = await scheduledHost();
  h.setSpeed(0); // game-menu return with the 7 fps option
  await h.pump(1000 + 1000 / 60);
  const armed = h.boot.session._hostPumpDeadline;
  assert.equal(armed, h.callbacks[0] + 142);
  await h.pump(1000 + 2000 / 60);
  h.setTime(1050);
  h.setSpeed(4); // later input returns to the GameFrame at 19 fps
  assert.equal(h.c.rop3FramePeriodMs, 52);
  assert.equal(h.boot.session._hostPumpDeadline, armed, 'the setter does not re-arm');
  for (let poll = 3; poll <= 9; poll += 1) await h.pump(1000 + poll * 1000 / 60);
  const expectedPoll = 1000 + 9 * 1000 / 60;
  assert.deepEqual(h.callbacks, [1000 + 1000 / 60, expectedPoll],
    'next delivery is the first poll with now+10 > the original 142 ms deadline');
  assert.equal(h.boot.session._hostPumpDeadline, expectedPoll + 52,
    'only the completing callback uses the newly selected period');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-event-band.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-event-band", async () => {
      const loadTouchLayouts = __imp_0_loadTouchLayouts;
/** [P3-S21-16] EventMgr-owned frames draw no gameplay HUD band.
 *
 *  Native: EventMgr_Render @0x4bfe4 ticks the event (@0x4c024), draws Map(0)
 *  (@0x4c294), the event overlays/text/select, and drawTitle when its signed
 *  state is nonnegative (@0x4c190-@0x4c1a0). It contains NO call to
 *  GameFrame_drawGameBotUI @0x50cc8 or drawTimer @0x5129c — those are reached
 *  only from GameFrame_Render @0x51e10/@0x51e30 and MiniGame_Render @0x7dff4,
 *  plus the select renderer's own tail @0x49434. So an op62 banner / delay /
 *  effect frame shows Map + banner, never the button strip or chapter clock.
 */

const decodedIG = loadTouchLayouts(readJson('shell-records.json'))['td/T_D_IG'];
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

test('the band planner suppresses an EventMgr-owned frame (eventOwner)', () => {
  const live = describeHudBandDraw({ decodedIG, lcd: LCD });
  assert.equal(live.suppressed, false);
  assert.ok(live.ops.length > 0, 'a GameFrame frame paints the strip');
  const event = describeHudBandDraw({ decodedIG, lcd: LCD, eventOwner: true });
  assert.equal(event.suppressed, true, 'EventMgr_Render @0x4bfe4 has no drawGameBotUI call');
  assert.equal(event.reason, 'event');
  assert.deepEqual(event.ops, []);
  // The select renderer's own tail @0x49434 DOES call drawGameBotUI: the app
  // keeps select on the GameFrame band path (mode-1 is still gated by
  // selectPopupOpen @0x50cf8), so selectOwner must not be treated as an event.
  const select = describeHudBandDraw({ decodedIG, lcd: LCD, selectPopupOpen: true });
  assert.equal(select.suppressed, false);
  assert.ok(select.ops.length > 0, 'the right softkey arm survives a select');
});

/**
 * A band host whose VM reports the given owner. Only the pixels the band lane
 * would draw are absent (empty art banks): every owner decision and published
 * audit is the shipped room-paint lane.
 * @param {{ wait: any, gameFrame: boolean }} owner
 * @returns {Promise<any>}
 */
async function bandHost({ wait, gameFrame }) {
  const session = {
    wait,
    mapId: 0,
    funcQueue: [],
    game: {
      heroChar: 0, useDataChar: 0, titleBannerStep: -1, tickTimeS: -1,
      timer2: { limitMs: 0, elapsedMs: 0, paused: true, loaded: true, style: 1 },
      rTimer: { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 },
      rTimerOn: false,
    },
    situView: () => ({ on: 0, mode: 0, count: 0, gameFrame }),
    _tickSeq: 0,
    timerHudFrame: null,
    snapshot: () => ({ wait, mapId: 0, error: null, queue: [], inventory: [], dialogue: null }),
  };
  const { c } = createRop3HostContext({
    rop3: { session },
    canvas: { dataset: {}, width: 240, height: 400 },
    renderer: { ctx: makeStubCtx() },
    cOverrides: {
      rop3GameStarted: true,
      ensureRoP3HostArt: async () => ({ banks: { 'i/MGR_GUI': [] }, font: null }),
      rop3ShellCatalog: () => null,
      rop3ShellText: () => '',
    },
  });
  c.state.art.touchLayouts = loadTouchLayouts(readJson('shell-records.json'));
  await c.paintRoP3HudBandFromLoop();
  return c;
}

test('host wiring: owner split, band/clock suppression and the EventMgr banner', async () => {
  // EventMgr_Render @0x4bfe4: Map + event layers + drawTitle; no
  // drawGameBotUI/drawTimer (EventMgr-owned frame).
  const event = await bandHost({ wait: 'popup', gameFrame: false });
  assert.equal(event.canvas.dataset.rop3HudPaint, 'band:suppressed:popup',
    'event frames keep only the banner (EventMgr_Render @0x4c1a0)');
  assert.equal(event.canvas.dataset.rop3ClockPaint, 'strip:suppressed:popup',
    'drawTimer @0x5129c has no EventMgr_Render caller');
  assert.equal(event.canvas.dataset.rop3TitlePaint, 'banner:off');

  // EventMgr_drawSelect's own tail @0x49434 calls drawGameBotUI (mode-1 gated
  // by selectPopupOpen @0x50cf8) but never drawTimer.
  const select = await bandHost({ wait: 'select', gameFrame: false });
  assert.match(select.canvas.dataset.rop3HudPaint, /^band:/,
    'the select owner keeps the GameFrame band path');
  assert.equal(select.canvas.dataset.rop3ClockPaint, 'strip:suppressed:select');

  // GameFrame_Render @0x51e00: Map, drawGameBotUI, drawSituation, drawTimer.
  const gameFrame = await bandHost({ wait: null, gameFrame: true });
  assert.match(gameFrame.canvas.dataset.rop3HudPaint, /^band:/,
    'a GameFrame frame paints the strip');
  assert.match(gameFrame.canvas.dataset.rop3ClockPaint, /^strip:/,
    'drawTimer @0x5129c runs only on GameFrame_Render frames');
});

test('event-to-idle completion: final EventMgr frame draws no HUD; following frame paints GameFrame HUD', async () => {
  // Native: 0x4c024 calls EventMgr_tickEvent, 0x4c028 cmp r0, #0 -> 0x4c02c beq 0x4c248
  // returns before drawing Map or HUD. GameFrame_Render @0x51e10 runs on the following frame.
  const { boot } = await bootPack3();
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(1); // shipped scene 1
  for (let i = 0; i < 21; i += 1) s.tick(50);
  assert.equal(s.wait, 'title');
  assert.equal(s.situView().gameFrame, false);

  // Tick 22: event finishes (wait: 'title' -> null)
  const waitBefore = s.wait;
  s.tick(50);
  assert.equal(waitBefore, 'title');
  assert.equal(s.wait, null, 'event completed on tick 22');
  assert.equal(s._frameWasEvent, true, 'frame completed an event');
  assert.equal(s.situView().gameFrame, false, 'gameFrame is false: EventMgr_Render returns without drawing');

  // Tick 23: installed owner frame (GameFrame_Render)
  s.tick(50);
  assert.equal(s._frameWasEvent, false);
  assert.equal(s.situView().gameFrame, true, 'following frame installs GameFrame_Render');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-mainframe-shared.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-mainframe-shared", async () => {
/** [P3-S21-03] ONE MainFrame word for the VM and the QuickMenu page.
 *
 *  Native: MainFrame_Get() returns the single cell MainFrame_Process
 *  @0x6e4d8 increments (and wraps past 1000) every timer frame;
 *  MainFrame_InitFrame @0x6e4c4 zeroes that SAME cell (@0x6e4c8 bl Get,
 *  @0x6e4cc-@0x6e4d0 str 0). QuickMenu_initFrame @0x87e64 calls it on a full
 *  bag open (@0x87e6c), Item_processItemMerge's success tail calls it at
 *  @0x69fd0, and the bag's QuickMenu_Render @0x89b6c reads the same word for
 *  its three-frame slide-in (@0x89d2c). Map_drawBgi's scroll gate
 *  @0x72fdc-@0x72fe8 / @0x73278-@0x73284 reads bit 0 of the same cell.
 *
 *  The test drives the REAL installed `rop3QuickMenuSlice` /
 *  `rop3QmMergeDisasmSuc` lanes and the production quickmenu model over a
 *  real RoP3GameSession, so the 17 -> 0 -> 2 native counter trace is
 *  reproduced.
 */

function session() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

function freshQ(bag = [-1, -1, -1, -1]) {
  return {
    bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
    state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0,
    cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
}

test('native wiring: app.js routes the full bag open and merge through the VM MainFrame cell', () => {
  const s = session();
  s._mainFrameCount = 17;
  const q = freshQ([3, 7]);
  const { c } = createRop3HostContext({ rop3: { session: s }, canvas: { dataset: {} } });
  // Production ctx shape: rop3QmCtx hands QuickMenu_initFrame the one
  // MainFrame_InitFrame @0x6e4c4 cell of the live VM.
  rop3QmOpen(q, 1, 1, c.rop3QmCtx(q));
  assert.equal(s._mainFrameCount, 0,
    'rop3QmCtx hands QuickMenu_initFrame the one MainFrame_InitFrame cell');
  assert.equal(q.frame, 0, 'the slide-in starts at 0');
  // q.frame >= 0 comes from MainFrame_Process (not a bag-local counter): the
  // two-frame slice test below proves the global word advances 0 -> 1.
});

test('full bag open: MainFrame_InitFrame zeroes the VM word (17 -> 0), two bag frames advance it to 1', async () => {
  const s = session();
  s._mainFrameCount = 17;
  const q = freshQ([3, 7]);
  // Production model + host callback shape (rop3QmCtx in the host lane).
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1, mainFrameReset: () => s.mainFrameReset() });
  assert.equal(s._mainFrameCount, 0, 'QuickMenu_initFrame @0x87e6c -> MainFrame_InitFrame @0x6e4c4');
  assert.equal(q.frame, 0, 'the slide-in starts at 0');

  const dataset = {};
  const painted = [];
  const { c } = createRop3HostContext({
    rop3: {
      session: s,
      paintQuickMenu: async (args) => { painted.push(args); return { audit: null, calls: [] }; },
    },
    canvas: { dataset },
    cOverrides: {
      rop3Shell: { leaf: { kind: 'item', qm: q, qmSnapshot: {} }, menu: null, front: null, collection: null, titleLeaf: null },
      rop3QmBusy: false,
      rop3ShellText: () => '',
      rop3ShellCatalog: () => null,
      rop3Content: null,
      rop3SelectFrameNo: 0,
      rop3QmExec: () => 'none',
      rop3PmFrame: 0,
    },
  });
  const settle = () => new Promise((done) => setTimeout(done, 0));
  c.rop3QuickMenuSlice(); await settle();
  c.rop3QuickMenuSlice(); await settle();

  assert.equal(painted.length, 2, 'two QuickMenu_Render frames ran');
  assert.equal(q.frame, 1, 'the bag page reads 1 after second paint (first paint 0, second paint 1)');
  assert.equal(s._mainFrameCount, 1, 'native CPU trace resets to 0 on first paint, advances to 1 on second');
});

test('merge success resets MainFrame (Item_processItemMerge @0x69fd0); disasm success does not (0x69e3c has no initFrame)', () => {
  const s = session();
  const q = freshQ([1, 2]);
  const { c } = createRop3HostContext({
    rop3: { session: s },
    canvas: { dataset: {} },
    cOverrides: {
      rop3Shell: { leaf: { kind: 'item', cursor: 0 }, menu: null, front: null, collection: null, titleLeaf: null },
      rop3QmItemEventOccur: false,
    },
  });
  s._mainFrameCount = 23; q.frame = 9; q.init8 = 0;
  c.rop3QmMergeDisasmSuc(q, 0, { resetFrame: true });
  assert.equal(s._mainFrameCount, 0, 'merge: MainFrame_InitFrame');
  assert.equal(q.frame, 0);
  assert.equal(q.init8, 1, 'QuickMenu_initFrame @0x87e80 re-arms the latch');
  s._mainFrameCount = 23; q.frame = 9;
  c.rop3QmMergeDisasmSuc(q, 0);
  assert.equal(s._mainFrameCount, 23, 'disasm: no initFrame on the success path');
  assert.equal(q.frame, 9);
});

test('MainFrame_Process wraps past 1000 on the shared cell', () => {
  const s = session();
  s._mainFrameCount = 1000;
  assert.equal(s.mainFrameProcess(), 1001);
  assert.equal(s.mainFrameProcess(), 0, 'cmp #0x3e8; ble @0x6e4e8-@0x6e504');
  assert.equal(s.mainFrameProcess(), 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-banner-transaction.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-banner-transaction", async () => {
/** [P3-S21-01] The op62 room-title banner is part of the timer transaction.
 *
 *  Native: timerCB @0x7ea48 stamps the frame start (@0x7ea64), runs
 *  MainFrame_Process (@0x7ea68) and MainFrame_Render (@0x7ea6c), flushes
 *  (@0x7ea98), polls audio (@0x7ea9c/@0x7eaa0) and only then tail-calls
 *  MyTimer_setTimerAfterPaint @0x7e94c (via @0x7eaac), which samples the
 *  completion clock (@0x7e954) and arms max(period - elapsed, 10)
 *  (@0x7e968-@0x7e9bc). GameFrame_Render @0x51e00 paints Map_drawMap and the
 *  banner tail @0x51e40-@0x51e54 in that same Render while op62 parks the
 *  interpreter, so a pending banner paint must hold the next Process.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3PaintFrame lanes
 *  over the real shipped scene 1, whose entry function begins with
 *  op62 (title banner). Only the renderer completion is held.
 */

test('S21-01: a slow op62 banner paint blocks the next Process and re-arms from completion', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let paints = 0;
  const h = await sliceHost({
    scene: 1,
    ctxExtra: {
      rop3BannerRenderBusy: false,
      rop3RenderRoomWithBand: async () => { paints += 1; await gate; },
    },
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  assert.ok(h.s.game.titleBannerStep >= 0, 'scene 1 enters its shipped op62 title banner');
  assert.equal(h.s.decodeFunction(h.s.mapsById.get(1), 0)[0].opcode, 62, 'entry is op62');

  await h.pump(1000); // timerCB #1: Process + Render; the banner paint is still pending
  assert.equal(h.s.wait, 'title');
  assert.equal(h.s.game.titleBannerStep, 1);
  assert.equal(h.s._mainFrameCount, 1);
  assert.equal(h.s._hostFrameSeq, 1);
  assert.equal(paints, 1);
  assert.equal(h.c.rop3BannerRenderBusy, true, 'the banner render is in flight');
  assert.equal(h.s._hostFrameBusy, true, 'the banner Render holds the delivery open');
  assert.equal(h.s._hostPumpDeadline, 1000, 'the next delivery is not armed before Render finishes');

  for (const t of [1050, 1100]) {
    await h.pump(t);
    assert.equal(h.s._mainFrameCount, 1, 'no Process runs behind the pending banner Render');
    assert.equal(h.s.game.titleBannerStep, 1, 'the title banner step did not advance');
    assert.equal(h.s._hostFrameSeq, 1, 'no new scheduled frame was admitted');
    assert.equal(paints, 1, 'no second banner paint overlaps the first');
    assert.equal(h.s._hostFrameBusy, true, 'the delivery is still open');
  }

  // The paint completes at 1120: MyTimer_setTimerAfterPaint @0x7e94c arms
  // max(50 - (1120-1000), 10) from the completion clock => 1130.
  h.c.performance.now = () => 1120;
  release();
  for (let i = 0; i < 8; i += 1) await new Promise(setImmediate);
  assert.equal(h.c.rop3BannerRenderBusy, false, 'the render finished');
  assert.equal(h.s._hostFrameBusy, false, 'the transaction closed');
  assert.equal(h.s._hostPumpDeadline, 1130, 're-armed at completion (1120) + 10 ms floor');

  h.c.performance.now = () => 1121;
  await h.pump(1121); // 1121 + 10 > 1130: the next delivery runs now
  assert.equal(h.s._mainFrameCount, 2, 'the next Process runs only after the banner finished');
  assert.equal(h.s.game.titleBannerStep, 2);
  assert.equal(paints, 2, 'the next frame renders its own banner state');
});

test('S21-01: a synchronous 120 ms Render re-arms from its completion clock', async () => {
  // MyTimer_setTimerAfterPaint @0x7e94c samples the completion clock
  // UNCONDITIONALLY (@0x7e954), however the Render was implemented:
  // delay = max(period - (completion - start), 10) (@0x7e968-@0x7e9bc).
  // Shipped scene 112 reaches gameover; its terminal paints run synchronously.
  const h = await sliceHost({
    scene: 112,
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  h.s.dialogueRevealProbe = () => true;
  h.s.dialogueRevealStep = () => {};
  const steps = driveSession(h.s, (s) => s.wait === 'gameover');
  assert.ok(steps > 0, 'scene 112 reaches gameover through shipped waits');
  assert.equal(h.s.wait, 'gameover');
  let now = 1000;
  const paints = [];
  h.c.rop3MonotonicNow = () => now;
  h.c.ensureRoP3GameOverMount = () => {};
  h.c.rop3Host.gameover = {
    status: () => ({ mounted: true, running: true, freed: false }),
    tick: () => {},
    paint: () => { paints.push(now); now += 60; },
  };
  h.c.rop3Host.credits = { status: () => ({ mounted: false }) };
  await h.pump(1000);
  assert.deepEqual(paints, [1000, 1060], 'the slice and the Render tail paint synchronously');
  assert.equal(h.s._hostFrameBusy ?? false, false, 'no async transaction is open');
  assert.equal(h.s._hostPumpDeadline, 1130, 're-armed at completion (1120) + 10 ms floor');
});

test('S21-01: a non-due rAF starts no banner Render and cannot block the due Process', async () => {
  // MIDASKernelManager::timerLoop @0x9a7c0 adds slack 10 (@0x9a7d4,
  // @0x9a810-@0x9a81c) and dispatches only when now + 10 > deadline
  // STRICTLY (@0x9a8f4-@0x9a8f8). The op62 Render belongs to timerCB
  // @0x7ea68/@0x7ea6c: no banner paint may start between deliveries.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let paints = 0;
  const h = await sliceHost({
    scene: 1,
    ctxExtra: { rop3RenderRoomWithBand: async () => { if (++paints === 2) await held; } },
    extraFunctions: ['rop3PaintFrame', 'rop3DrawTerminalFrame'],
  });
  await h.pump(1000);
  assert.equal(h.s._hostFrameSeq, 1);
  assert.equal(h.s.game.titleBannerStep, 1);
  assert.equal(paints, 1);
  assert.equal(h.s._hostPumpDeadline, 1050);
  await h.pump(1016); // 1016 + 10 <= 1050: the native timer is not due
  assert.equal(paints, 1, 'no banner Render starts outside an admitted delivery');
  assert.equal(h.s._hostFrameSeq, 1, 'no frame is admitted between deliveries');
  await h.pump(1041); // 1041 + 10 > 1050: the next delivery is due
  assert.equal(h.s._hostFrameSeq, 2, 'the due Process runs despite the intermediate rAF');
  assert.equal(h.s.game.titleBannerStep, 2);
  release();
  for (let i = 0; i < 8; i += 1) await new Promise(setImmediate);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-collection-toast.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-collection-toast", async () => {
/** [P3-S21-05] The global mission toast is drawn over the out-of-game collection owner.
 *
 *  Native: MainFrame_Render @0x6e654 has no _bInGame gate — after the active
 *  element's Render returns (@0x6e664-@0x6e66c) it unconditionally tail-calls
 *  MissionData_drawPop @0x6e674 (@0x6e670). CollMain_Proc @0x8da30 runs in the
 *  out-of-game collection owner and awards mission 16/17/18 with
 *  GameData_setMissionSwitch (@0x8db1c-@0x8db24 / @0x8dbb8 / @0x8db70), whose
 *  @0x4edd4 push queues the toast; MissionData_drawPop @0x34a58/0x34afc draws
 *  its first panel at (249,8), alpha 50, over the collection screen.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/rop3MissionPopSlice
 *  lanes over the real out-of-game session; the collection owner is painted
 *  with a held promise, the real setter awards the mission, and the real
 *  imported toast painter draws on a recording 2D context.
 */

test('S21-05: a collection-screen mission toast is painted over the owner in the award frame', async () => {
  const events = [];
  let release = null;
  const gate = new Promise((resolve) => { release = resolve; });
  // The real painter writes the toast into renderer.ctx: every framebuffer
  // write is this test's draw-ordered observation of MissionData_drawPop.
  const recordDraw = () => {
    if (events[events.length - 1] !== 'pop-draw') events.push('pop-draw');
  };
  const drawCtx = makeStubCtx({
    fillRect: recordDraw,
    strokeRect: recordDraw,
    drawImage: recordDraw,
    putImageData: recordDraw,
    fillText: recordDraw,
  });
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      rop3GameStarted: false,
      rop3Shell: { menu: null, leaf: null, front: null, collection: { view: 'CharMenu' }, titleLeaf: null },
      rop3CollectionSlice: async () => {
        events.push('owner-start');
        await gate;
        setMissionSwitchRoP3(h.s.game, 16, 1); // CollMain_Proc completed-profile award
        events.push('owner-end');
      },
      rop3MissionPop: createRoP3MissionPop(),
      pushRoP3MissionPop,
      stepRoP3MissionPop,
      describeRoP3MissionPopDraw,
      rop3MissionPopBusy: false,
      rop3MissionPopShown: false,
      rop3WaitOverlayPop: null,
      rop3MissionPopOps: null,
      renderer: { ctx: drawCtx },
      rop3HostArt: { banks: { 'i/MGR_CM': [] }, font: null },
      getMissionTitle: 0,
      rop3ShellCatalog: () => '',
      rop3ShellText: () => '',
    },
    extraFunctions: ['rop3MissionPopSlice', 'rop3MissionPopDrain', 'rop3MissionPopPaint', 'rop3PaintMissionPopupOverlay'],
  });
  const h2 = h;
  const pumping = h2.pump(1050);
  await new Promise(setImmediate);
  assert.ok(!events.includes('pop-draw'), `no toast before the collection owner paints: ${events}`);
  release();
  await pumping;
  const ordered = events.filter((e) => e === 'owner-start' || e === 'owner-end' || e === 'pop-draw');
  assert.equal(ordered[0], 'owner-start');
  assert.equal(ordered[1], 'owner-end');
  assert.equal(ordered[2], 'pop-draw', `MainFrame_Render order (owner Render, then drawPop): ${events}`);
  assert.notEqual(h2.c.canvas.dataset.rop3MissionPop, 'idle',
    'the toast advances in the award frame (it is not consumed invisibly)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-continue-landing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-continue-landing", async () => {
/** [P3-S21-10] Continue with an existing save stages its LoadFrame lw3
 *  map/Render handoff on the next host frame.
 *
 *  Native: ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
 *  loadDataType(1) @0x4e920 and tail-calls LoadFrame_setLoadWhat(3) @0x6d750.
 *  setLoadWhat only stores _loadWhat and installs LoadFrame_Process/Render
 *  (@0x6d764-@0x6d770) — no map load, no Render. The next timer frame's
 *  LoadFrame_Process @0x6d8cc handles lw3 at @0x6d964: frees the old owner,
 *  GameFrame_PlaytimeStart @0x6d968, loads the game resources and Finalize
 *  @0x6d7e0 installs the owner for that same frame's Render.
 *
 *  The test uses the real save adapter + run driver and the REAL installed
 *  installRunSave/stageRoP3Opening/applyRoP3RunLanding/rop3Pump lanes:
 *  records restore synchronously in the Continue callback, the map load and
 *  first paint wait for the next scheduled frame.
 */

test('S21-10: existing-save Continue restores records now and lands on the next frame', async () => {
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      notify: () => {},
      applyProfileSave,
      isCollItemRop3,
    },
    extraFunctions: [
      'stageRoP3Opening', 'applyRoP3RunLanding', 'importRoP3RunRecord',
      'projectRoP3RunRecord', 'rop3DrawTerminalFrame',
    ],
  });
  // GameData_loadDataType(1)'s host seam (session-bridge rop3InstallRunSave).
  const seam = h.c.state.session.sessionObj.installRunSave;

  // Write a real save from a distinguishable run state (map 10, hero 1, bag).
  h.s.resetRoP3Run();
  h.s.enterMap(10);
  h.s.game.heroChar = 1;
  h.s.game.itemSlots = [166, 7];
  const bank = new Map();
  const storage = {
    getItem: (k) => (bank.has(k) ? bank.get(k) : null),
    setItem: (k, v) => { bank.set(k, String(v)); },
    removeItem: (k) => { bank.delete(k); },
  };
  const adapter = createRoP3SavesAdapter({
    storage,
    session: {
      saveGameState: () => ({
        game: h.c.projectRoP3RunRecord(),
        profile: projectProfileSave(h.s.game, h.s.profile),
        item: { itemSlots: h.s.game.itemSlots },
      }),
      installRunSave: seam,
    },
  });
  assert.equal(adapter.writeFreshRun({ withKg: true }), true, 'seed a valid native run envelope');
  assert.equal(adapter.hasRunSave(), true);

  // Back to the title state, exactly like Continue from the loaded title.
  h.s.resetRoP3Run();
  assert.notEqual(h.s.mapId, 10);
  assert.equal(h.s.game.heroChar, 0);
  h.log.room = 0;

  const driver = createRoP3RunDriver({
    session: { titleOnPhase: () => {} },
    saves: adapter,
    newGame: () => h.c.stageRoP3Opening(),
    title: { unmount: () => {} },
  });
  const run = await driver.start('continue');

  // ContinueMenu_KeyPressed: loadDataType(1) restored the record synchronously.
  assert.equal(run.decoded.run.mapId, 10);
  assert.equal(h.s.game.heroChar, 1, 'the record landed on the live banks in the input callback');
  assert.deepEqual([...h.s.game.itemSlots], [166, 7], 'the saved bag landed synchronously too');
  // setLoadWhat(3) only installed the loader: no map load / Render yet.
  assert.notEqual(h.s.mapId, 10, 'enterScene waits for LoadFrame_Process @0x6d964');
  assert.equal(h.log.room, 0, 'no room Render runs in the Continue callback');
  assert.equal(h.c.canvas.dataset.rop3RunRestored, undefined, 'the run hand-off has not completed');
  assert.ok(h.c.rop3PendingOpening, 'the lw3 request is staged for the next host frame');

  // The next timer frame is the lw3 Process/Render (gameStarted is still false
  // until that landing resolves, as in startRoP3Run).
  h.c.rop3GameStarted = false;
  await h.pump(1000);
  assert.equal(h.s.mapId, 10, 'LoadFrame_Process entered the saved map');
  assert.equal(h.log.room, 1, 'the landing frame painted the room exactly once');
  assert.equal(h.c.rop3PendingOpening, null, 'the staged lw3 transaction consumed');
  assert.equal(h.c.canvas.dataset.rop3RunRestored, JSON.stringify({ mapId: 10, inventory: [...h.s.snapshot().inventory] }),
    'the landing published the restored run');

  await h.pump(1060);
  assert.equal(h.log.room, 1, 'no second loader frame runs');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-counted-close-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-counted-close-frame", async () => {
/** [P3-S21-V01] A counted textbox that closes itself draws the following
 *  delay's room in the SAME frame and leaves no stale textbox image.
 *
 *  Native: EventMgr_tickMovie @0x49d48 op48/54/55 arm @0x49f18 checks the manual
 *  hold, ticks the revealed text @0x49f34 and decrements the counted dwell
 *  @0x49f54-@0x49f60; at zero it calls EventMgr_initTextBox @0x48b8c, which
 *  writes textId -1 @0x48bb4 and clears the text length @0x48bbc, and
 *  EventMgr_tickEvent @0x4bf08-@0x4bf74 resumes the script in this same Render.
 *  EventMgr_Render @0x4bfe4 remains active in the following delay, clears the
 *  framebuffer @0x4c07c and draws Map_drawMap @0x4c294; isTalkState @0x417a4
 *  reads the now-negative textId, so no textbox is drawn.
 *
 *  The test drives the production rop3Pump lane over the shipped
 *  scene-0 opening (op48 text 13, dwell 20 at VFS byte 3715239, followed by
 *  op13 delay 10).
 */

test('S21-V01: the counted-dialogue closing frame paints the next delay room without the box', async () => {
  const h = await sliceHost({ scene: 0 });
  const s = h.s;
  // Pixel output is abstracted: the typewriter counts as fully revealed.
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  driveSession(s, (x) => x.wait === 'dialogue' && Number.isInteger(x.dialogue?.dwell));
  let ts = 1000;
  let closing = null;
  for (let i = 0; i < 80 && closing === null; i += 1) {
    ts += 50;
    const before = { room: h.log.room, text: h.log.dialogue.length };
    const waitBefore = s.wait;
    await h.pump(ts);
    if (waitBefore === 'dialogue' && s.wait !== 'dialogue') {
      closing = {
        waitAfter: s.wait,
        room: h.log.room - before.room,
        text: h.log.dialogue.length - before.text,
      };
    }
  }
  assert.ok(closing, 'the real scene-0 opening reaches and closes a counted box');
  assert.equal(closing.waitAfter, 'delay', 'the next instruction is the op13 delay');
  assert.equal(closing.room, 1,
    'EventMgr_Render draws the following delay room on the closing frame (@0x4c294)');
  assert.equal(closing.text, 0, 'the closed textbox is not drawn again (@0x417a4 isTalkState)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s21-r2-dialogue-touch-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s21-r2-dialogue-touch-frame", async () => {
/** [P3-S21-06] Dialogue acknowledgement paints in the scheduled Render, not
 *  in the key/touch callback, and a closing touch resumes the script in the
 *  same timer delivery.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: the final-page OK tail-calls
 *    EventMgr_initTextBox @0x48b8c at @0x48c84 (textId -1 @0x48bb4, length 0
 *    @0x48bbc); it never renders or pumps the interpreter.
 *    MainFrame_setTouchPoint @0x6e0f4 only latches the point; EventMgr_Proc
 *    @0x49924 consumes it at @0x49948-@0x49958 through
 *    EventMgr_checkTouchPoint @0x49878 (KeyPressed(-5)) during Process.
 *    The same delivery's EventMgr_Render @0x4bfe4 then runs tickEvent
 *    @0x4c024: tickMovie @0x4bf08 sees the cleared box and @0x4bf6c resumes
 *    the script, so the next owner is painted by THAT Render.
 *
 *  The tests run the production rop3Pump/rop3GameSlice/rop3WaitKeySync lanes
 *  over the real shipped scene 0 and its text 6 -> text 7 chain.
 */

const FUNCS = ['rop3AdvanceDialogueTap', 'rop3WaitKeySync', 'rop3RepaintAfterTap', 'rop3DrawTerminalFrame'];

async function text6Host() {
  const paints = [];
  const h = await sliceHost({
    scene: 0,
    rop3Extra: { completeDialogueReveal: () => 'close' },
    ctxExtra: {
      rop3DialogueAdvance: () => 'close',
      rop3PaintRoomAndDialogue: async (text) => { paints.push(text); },
    },
    extraFunctions: FUNCS,
  });
  driveSession(h.s, (s) => s.wait === 'dialogue' && s.dialogue?.textId === 6);
  return { ...h, paints };
}

test('S21-06: keyboard OK mutates the text box without painting; the next frame paints text 7', async () => {
  const h = await text6Host();
  assert.equal(h.s.dialogue?.textId, 6);
  const verdict = h.c.rop3WaitKeySync(h.s.snapshot(), 'OK');
  assert.equal(verdict, 'advance', 'the final page closes the box');
  assert.equal(h.s.dialogue, null, 'keyPressedInTextBox @0x48c84 cleared textId without pumping');
  assert.equal(h.s.dialogueClosePending(), true, 'close stays pending for the next tickEvent (S14-04)');
  await new Promise(setImmediate); // any callback continuation would paint here
  assert.deepEqual(h.paints, [], 'the key callback runs no Render (@0x48c90 has no draw)');

  await h.pump(1000); // the next scheduled timer delivery
  assert.equal(h.s.wait, 'dialogue', 'EventMgr_tickEvent @0x4bf6c resumed the script');
  assert.equal(h.s.dialogue?.textId, 7, 'text 7 opened on that frame');
  assert.deepEqual(h.paints, [h.s.dialogue.rawText], 'the scheduled Render painted text 7, not an empty box');
});

test('S21-06: a touch close retires the box and paints the resulting text 7 in the same frame', async () => {
  const h = await text6Host();
  assert.equal(h.s.dialogue?.textId, 6);
  h.c.rop3DialogueTouchPending = { lx: 120, ly: 300 };
  await h.pump(1000); // EventMgr_Proc consumes the point, then the same Render runs
  assert.equal(h.s.wait, 'dialogue', 'the touch delivery resumed the script');
  assert.equal(h.s.dialogue?.textId, 7, 'text 7 is already installed by this frame');
  assert.equal(h.s._dialogueRetirePending, false, 'the acknowledgement was retired in-frame');
  assert.deepEqual(h.paints, [h.s.dialogue.rawText], 'the same Render painted text 7, never a blank room');
});

test('S21-06: a touch close that opens a selection mounts and paints it in the same frame', async () => {
  // Shipped scene 26 entry runs manual op56(-1,26) at offset 183, immediately
  // followed by op90(10,1,27,28,29,61) at 186. Native: EventMgr_Proc @0x49948
  // consumes the touch (@0x49958 via checkTouchPoint @0x49878); the SAME
  // EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024, which resumes op90 via
  // onFunctions @0x4adf0/@0x4aef0 (setSelect @0x430c8), then draws the prompt
  // and the select at @0x4c284/@0x4c32c (drawSelect @0x491e0) in that Render.
  const events = [];
  let mounted = false;
  const h = await sliceHost({
    scene: 26,
    rop3Extra: { completeDialogueReveal: () => 'close' },
    ctxExtra: {
      rop3DialogueAdvance: () => 'close',
      rop3SelectFrameNo: 0,
      rop3PaintRoomAndDialogue: async (text) => { events.push(`paint-text:${text}`); },
      rop3RenderRoomWithBand: async () => { events.push('paint-room'); },
    },
    extraFunctions: [...FUNCS, 'syncRoP3SelectMount'],
  });
  h.c.rop3Host.select = {
    status: () => ({ mounted }),
    mount: () => { mounted = true; events.push('mount-select'); },
    unmount: () => { mounted = false; events.push('unmount-select'); },
    paint: () => { events.push('paint-select'); },
  };
  h.s.dialogueRevealProbe = () => true;
  h.s.dialogueRevealStep = () => {};
  driveSession(h.s, (s) => s.wait === 'dialogue' && s.dialogue?.textId === 26);
  const ops = h.s.decodeFunction(h.s.mapsById.get(26), 0);
  const cut = ops.findIndex((op) => op.offset === 183);
  assert.equal(ops[cut].opcode, 56, 'the shipped box is op56(-1,26)');
  assert.equal(ops[cut + 1].opcode, 90, 'op90 follows immediately at offset 186');
  h.c.rop3DialogueTouchPending = { lx: 120, ly: 300 };
  await h.pump(1000); // EventMgr_Proc consumes the point, then the same Render runs
  assert.equal(h.s.wait, 'select', 'the touch delivery resumed the script into op90');
  assert.equal(h.s.dialogue?.textId, 27, 'the op90 prompt is already installed by this frame');
  assert.equal(h.s._dialogueRetirePending, false, 'the acknowledgement was retired in-frame');
  assert.equal(mounted, true, 'the select surface mounted in the same Render');
  assert.deepEqual(events, ['mount-select', `paint-text:${h.s.dialogue.rawText}`, 'paint-select'],
    'the same Render painted the prompt and the selection, never a bare room');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
