// Consolidated unit suite (24 source files): tests/unit/rop1/rop1-slices-s18-25-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { NativeDirectionKeyState } from '../../../src/packs/rop1/domain/native-direction-key.js';
import { isRoomIdle, NativeCursorInput } from '../../../src/packs/rop1/application/player-actions.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { canSaveAt, loadGame, peekSave, QUICK_SLOT, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { QUICKSAVE_DONE_TEXT_ID, QUICKSAVE_PHASE_DONE, QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE } from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { OPTION_FPS } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { titleReturnHost } from '../../helpers/approved-title-host.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, readRop1HostSources, settle } from '../../helpers/rop1-host-test-harness.js';
import { audioFrameHost } from '../../helpers/s18-audio-host.js';
import { frameHost } from '../../helpers/s18-host.js';
import { nativeS18 } from '../../helpers/s18-native.js';
import { nativeS18R3 } from '../../helpers/s18-r3-native.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop1-s18-01-ranking-timer-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-01-ranking-timer-order", async () => {
// S18-01: MIDASKernelManager::timerLoop 0x69108..0x691ec walks the registered
// timer list in insertion order (MC_knlSetTimer appends at 0x62138..0x62150) and
// dispatches every due callback FIFO at 0x6919c..0x691ec. _midas_funcLibConnect
// 0x2377c arms its 100 ms connection timer at 0x237c0..0x237d0 as a separate
// timer, so an older due main reservation paints its connecting page 3 before
// the failed connection callback switches NetMenu to retry page 2.
// The production frameLoop owns both reservations; this test drives it with the
// real created network-menu controller and a monotonic host clock.

test('S18-01: an older due main callback paints page 3 before the connect failure', async () => {
  let mono = 1000;
  let wall = 2_000_000_000_000;
  const paints = [];
  let refreshes = 0;
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  assert.equal(controller.pressKey('ok').next.netState, 1);
  mono = 1010;
  assert.equal(controller.pressKey('ok').next.netState, 3);

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() { refreshes += 1; } }, painted: true, token: 7 },
    requestAnimationFrame() {},
    // Two unrelated clocks: the wall clock receives a correction while the
    // production frame pointer/connection reservations stay monotonic.
    Date: { now: () => wall },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    paintRankingOverlay() {
      paints.push(controller.state.netState);
      return Promise.resolve('painted');
    },
    drawTitle: () => Promise.resolve('painted'),
    paintTitleMenuOverlay: () => Promise.resolve('painted'),
    syncChrome() {},
  });
  // The boot lane installs its own gate during stack install; restore the
  // fixture gate so token 7 (request) is current for the deferred dispatch.
  c.gate = { isCurrent: token => token === 7 };
  // Main reservation due at 1050 predates the connect reservation due at 1110.
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  mono = 1150;
  wall += 600000; // an automatic system-clock jump must not reorder the callbacks
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints, [3], 'the older due main callback still paints connecting page 3');
  assert.equal(controller.state.netState, 2, 'the connection callback then selects retry page 2');
  assert.equal(refreshes, 1, 'the failed callback refreshes the retry controls');

  mono = 1200;
  c.frameLoop(1200);
  await settle();
  assert.deepEqual(paints, [3, 2], 'the following main callback paints retry page 2');
});

// MC_knlSetTimer 0x62138..0x62150 appends the re-armed timer at the list tail.
// The 1050 main callback therefore re-registers after the 1010 connection arm,
// so timerLoop's due snapshot (0x69108..0x691ec) runs the connection callback
// first and the 1150 main callback paints retry page 2.
test('S18-01: a main timer re-armed after connect registration lets the older connection callback run first', async () => {
  let mono = 1000;
  let prepared = null;
  const paints = [];
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  assert.equal(controller.pressKey('ok').next.netState, 1);
  mono = 1010;
  assert.equal(controller.pressKey('ok').next.netState, 3);

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {} }, painted: true, token: 7 },
    requestAnimationFrame() {},
    Date: { now: () => 2_000_000_000_000 + mono },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    sprites: new Map(),
    networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
    renderer: { font: { drawGlyph() {} }, present() { paints.push({ at: mono, page: prepared.netState }); } },
    // The modular choice-terminal lane imports prepareAndPaintNetwork
    // directly (no c seam), so stub the paint seam itself, as in the
    // first ranking test above: capture the page being painted now.
    paintRankingOverlay: () => {
      prepared = controller.state;
      paints.push({ at: mono, page: prepared.netState });
      return Promise.resolve('painted');
    },
    notify(message) { throw Error(message); },
    createTerminalReceipt: value => value, pushTerminalReceipt() {}, syncChrome() {},
    lastPanelSig: null,
  });
  c.gate = { isCurrent: token => token === 7 };
  // Main reservation due 1050 t=1000; connect reservation due 1110 t=1010.
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };

  mono = 1050;
  c.frameLoop(1050);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3], 'the intervening 1050 main callback paints connecting page 3');
  assert.equal(c.frameLoop.nativeTimer.deadline, 1100, 'the 1050 callback re-arms the main timer at 1100');

  mono = 1150;
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3, 2],
    'the 1010 connection registration precedes the 1050 main re-registration');
  assert.deepEqual(paints[1], { at: 1150, page: 2 }, 'the 1150 main callback paints retry page 2');
  assert.equal(controller.state.netState, 2);
});

// MyTimer_setTimerAfterPaint 0x56778/0x56780 samples completion and re-arms
// the main timer when the main callback returns, before timerLoop 0x6919c
// reaches the next due callback. Connection refresh work is independent.
// Approved ROP1-B133 (S21-V01): period-50 late callback (1150, 100ms past 1050) rearms from the
// scheduled boundary (delay max(30,50-100)=30, due 1180), not from actual start (due 1200).
test('S18-01/B133: connection refresh work does not delay the main timer re-arm', async () => {
  let mono = 1000;
  let prepared = null;
  let refreshMs = 0;
  const paints = [];
  const controller = createNativeNetworkMenu({ packId: 1, now: () => mono });
  controller.pressKey('ok');
  mono = 1010;
  controller.pressKey('ok');

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 7,
    gate: { isCurrent: token => token === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50,
    titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {
      if (controller.state.netState === 2) mono += refreshMs;
    } }, painted: true, token: 7 },
    requestAnimationFrame() {},
    Date: { now: () => 2_000_000_000_000 + mono },
    performance: { now: () => mono },
    gameTouchClock: () => mono,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {},
    sprites: new Map(),
    networkMenuPlan: state => ({ ...state }), getNetworkText() {}, getRtcm() {},
    renderer: { font: { drawGlyph() {} }, present() { paints.push({ at: mono, page: prepared.netState }); } },
    // The modular choice-terminal lane imports prepareAndPaintNetwork
    // directly (no c seam), so stub the paint seam itself, as in the
    // first ranking test above: capture the page being painted now.
    paintRankingOverlay: () => {
      prepared = controller.state;
      paints.push({ at: mono, page: prepared.netState });
      return Promise.resolve('painted');
    },
    notify(message) { throw Error(message); },
    createTerminalReceipt: value => value, pushTerminalReceipt() {}, syncChrome() {},
    lastPanelSig: null,
  });
  c.gate = { isCurrent: token => token === 7 };
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  refreshMs = 100;

  mono = 1150;
  c.frameLoop(1150);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3], 'the older main callback paints page 3 once');
  assert.equal(controller.state.netState, 2, 'the connection callback then selects retry page 2');
  assert.equal(c.frameLoop.nativeTimer.deadline, 1180,
    'MyTimer_setTimerAfterPaint re-arms at 1150 before the connection callback (B133: 1150+30 from boundary)');
  assert.equal(mono, 1250, 'the 100 ms connection refresh does not move the main deadline');

  mono = 1250;
  c.frameLoop(1250);
  await settle();
  assert.deepEqual(paints.map(p => p.page), [3, 2], 'the next main callback paints retry page 2');
});

// Native nativeLoop 0x6533c acquires midas_mutex at 0x65354, calls timerLoop
// at 0x65360, and releases only at 0x65374. nativeKeyHandleEvent takes that
// same lock at 0x653f8 before dispatching input. When both the main callback
// and connection callback are snapshotted in timerLoop, a confirm key queued
// during the main callback's execution remains held by the busy frame until
// both due callbacks have dispatched. It is delivered on retry page 2 and
// immediately initiates the next connection (page 3).
test('S18-01: queued confirm waits until the whole native due-timer snapshot finishes', async () => {
  let now = 1000;
  const controller = createNativeNetworkMenu({ packId: 1, now: () => now });
  controller.pressKey('ok');
  now = 1010;
  controller.pressKey('ok');
  const frame = createBusyFrame();
  const seen = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, gate: { isCurrent: t => t === 7 },
    lastTick: 1000, gameFrame: 0, TITLE_CADENCE_MS: 50, titleMount: null, titleMenu: { state: { view: 'main' } },
    rankingOverlay: { controller, mount: { refresh() {} }, painted: true, token: 7 },
    requestAnimationFrame() {}, Date: { now: () => 2e12 + now }, performance: { now: () => now }, gameTouchClock: () => now,
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    paintRankingOverlay: () => Promise.resolve('painted'), drawTitle: () => Promise.resolve('painted'),
    paintTitleMenuOverlay: () => Promise.resolve('painted'), syncChrome() {}, pack1FrameDelivery: frame,
  });
  c.gate = { isCurrent: token => token === 7 };
  // The frame-loop lane resolves delivery runtime-first; mirror the fixture
  // busy frame there (boot installed its own default during stack install).
  try { c.runtime.pack1FrameDelivery = frame; } catch { /* frozen bucket */ }
  try { c.ports.pack1FrameDelivery = frame; } catch { /* frozen bucket */ }
  c.pack1FrameDelivery = frame;
  c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  now = 1150;
  c.frameLoop(1150);
  assert.equal(frame.busy, true);
  frame.input('key', () => { seen.push(controller.state.netState); controller.pressKey('ok'); });
  await settle();
  assert.deepEqual(seen, [2], 'nativeLoop holds the shared lock until timerLoop has dispatched both due callbacks; queued confirm must observe retry page2');
  assert.equal(controller.state.netState, 3, 'queued confirm on retry page2 must start the next connection');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-01-timer-live-region.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-01-timer-live-region", async () => {
// S18-01: the native gas countdown reaches the player only as picture digits.
//
// Native rule (GameFrame_drawTimer 0x3d240, size 1176): the countdown is
// drawn by eight DM_DrawImageClip calls (0x340fc) cropping 9 px cells of
// i/_IMG_TN at y=6 as MM:SS.CC (divisors 3600000/60000/1000/10 at
// 0x3d2ac..0x3d384, hundredths truncated). No HF_DrawText or string is
// produced, and the Android host (classes.dex) has no accessibility or
// speech output at all. The port must therefore never write a running clock
// into the polite live region #dialogue-live. At room idle the region is
// empty in pack 1 altogether (GameFrame_Render 0x3dad4 has no HF_* text
// call; only Map_drawMapTitle 0x4f65c draws the room name while its title
// counter runs), so while the gas timer is armed the region is empty too.
// This test drives the ACTUAL production syncChrome/timerStatusText lanes
// on a real modular host context (never re-typed), arms the timer, and
// reads the live element.

const NOW = 1700000000000;

function fixture({ armed = true, remainingMs = 569000 } = {}) {
  const liveEl = { textContent: '', dataset: {} };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game', halt: null, paused: false, INSPECT: false,
    session: { gamePack: { id: 1 }, snapshot: () => ({ error: null, wait: null, queue: [], mapId: 17 }) },
    lastSnap: { error: null, wait: null, queue: [], mapId: 17 },
    maps: new Map([[17, { floor: '2F', name: '테스트 방' }]]),
    timerRun: armed
      ? { running: true, endsAt: NOW + remainingMs, remainingMs, minutes: 10 }
      : { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: { now: () => NOW },
    performance: { now: () => NOW },
    gameTouchClock: () => NOW,
    requestAnimationFrame() {},
    dom: { live: liveEl },
  });
  return { c, liveEl };
}

const ROOM_IDLE = '';

test('armed gas timer never writes the countdown into the live region', () => {
  const { c, liveEl } = fixture({ armed: true, remainingMs: 569000 });
  // Non-vacuous: the countdown really is armed and formattable.
  assert.equal(c.timerStatusText(), '남은 시간 9:29', 'timer armed: formatted countdown exists');
  c.syncChrome();
  assert.equal(liveEl.textContent, ROOM_IDLE, 'idle live region is silent while armed');
  assert.ok(!liveEl.textContent.includes('남은 시간'), 'no per-second countdown announcement');
});

test('armed and disarmed runs publish the same live-region text', () => {
  const armed = fixture({ armed: true, remainingMs: 569000 });
  armed.c.syncChrome();
  const disarmed = fixture({ armed: false });
  disarmed.c.syncChrome();
  assert.equal(armed.liveEl.textContent, disarmed.liveEl.textContent, 'region text equals the no-timer text');
  assert.equal(armed.liveEl.textContent, ROOM_IDLE);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-b266-p50-floor-pace.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-b266-p50-floor-pace", async () => {
// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRateMenu 0x56760 -> 50 ms period.
// - MyTimer_setTimerAfterPaint 0x56778: delay = max(30, period - work),
//   due = armNow + delay (MC_knlSetTimer 0x620cc).
// - MIDASKernelManager::timerLoop 0x690ec: admits iff now + 10 > due.
// Approved ROP1-B266 (S18-01, round 25): 50 ms owners with work above
// period - 30 keep the mean at max(50, work + 30) instead of the APK
// early-window shortcut, and no frame starts before work end + 20.

function createPaceHost({ workMs, workAt = null }) {
  let clock = 0;
  let paintIndex = 0;
  const titleStamps = [];
  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS: Object.freeze([166, 100, 71, 55, 45]),
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'title',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    splash: null,
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => false,
      open() { return true; },
      close() { return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    splashOwnerTick: () => 'painted',
    drawTitle: () => {
      titleStamps.push(clock);
      clock += workAt ? workAt(paintIndex++) : workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(clock);
      clock += workAt ? workAt(paintIndex++) : workMs;
      return Promise.resolve('painted');
    },
    renderGame: () => Promise.resolve('painted'),
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = {
    next: 1,
    issue() { this.next += 1; return this.next; },
    isCurrent: token => token === c.request,
  };

  return {
    c,
    titleStamps,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

async function measureCadence({ hz, workMs, workAt = null, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs: workAt ? 0 : workMs, workAt });
  const anchor = 1000;
  h.c.lastTick = anchor;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((anchor + 50) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 10000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.titleStamps.length;
      await h.poll(t);
      if (h.titleStamps.length > before) {
        delivered.push({ stamp: h.titleStamps.at(-1) });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i].stamp - tail[i - 1].stamp);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return { mean, tail };
}

// S18-01 (round 25, review round 6): same cadence drive, but the rAF
// lattice loses every `dropEvery`-th vsync (browser frame skip). A real
// browser cannot deliver rAF mid-callback, so polls inside the previous
// frame's work window are skipped.
async function measureCadenceWithDrop({ hz = 60, workMs = 25, dropEvery = 29, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs });
  const anchor = 1000;
  h.c.lastTick = anchor;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((anchor + 50) / interval) + 1;
  const delivered = [];
  let guard = 0;
  while (delivered.length < frames && guard < 200000) {
    guard += 1;
    const t = Math.trunc(k * interval);
    const kk = k; k += 1;
    if (kk % dropEvery === 0) continue;
    const last = delivered.length ? delivered.at(-1) : null;
    if (last !== null && t < last + workMs) continue;
    const before = h.titleStamps.length;
    await h.poll(t);
    if (h.titleStamps.length > before) delivered.push(h.titleStamps.at(-1));
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs} drop/1of${dropEvery}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i] - tail[i - 1]);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return { mean, tail };
}

test('ROP1-B266: period-50 slow frames keep max(50,work+30)', async () => {
  for (const hz of [144, 165]) {
    const { mean, tail } = await measureCadence({ hz, workMs: 21 });
    assert.ok(Math.abs(mean - 51) <= 1,
      `${hz} Hz work=21: mean ${mean.toFixed(2)} ms must be within 1 ms of 51 ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const rest = tail[i].stamp - (tail[i - 1].stamp + 21);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: period-50 normal work keeps 50 ms', async () => {
  const { mean } = await measureCadence({ hz: 144, workMs: 16 });
  assert.ok(Math.abs(mean - 50) <= 0.5,
    `144 Hz work=16: mean ${mean.toFixed(2)} ms must stay at 50 ms`);
});

test('ROP1-B266: period-50 intermittent floors keep max(50,work+30) on average', async () => {
  // Alternating normal and true-floor work (5 then 22 at 60 Hz, cycle target
  // (50 + 52) / 2 = 51): the pace chain carries the boundary through floor
  // runs and through the off-grid normal frame (pace=prevPace+50), so an
  // isolated floor averages max(50,work+30) instead of dropping its debt.
  // S18-01 (round 25, review fix): 85/90 Hz early vsync-edge admissions used
  // to keep timer.gridDeadline while b266WorkFloor was armed, so the next
  // normal frame wiped timer.paceDeadline and dropped the debt (means
  // ~49.9 ms vs 51.0/51.25 ms targets). The floor now leaves the grid.
  for (const { hz, seq, tol } of [
    { hz: 60, seq: [5, 22], tol: 0.5 },
    { hz: 120, seq: [5, 22], tol: 0.5 },
    { hz: 240, seq: [5, 22], tol: 0.5 },
    { hz: 60, seq: [5, 45], tol: 0.5 },
    { hz: 120, seq: [5, 45], tol: 0.5 },
    { hz: 144, seq: [5, 50], tol: 0.5 },
    { hz: 240, seq: [5, 50], tol: 0.5 },
    { hz: 85, seq: [5, 22], tol: 0.5 },
    { hz: 90, seq: [5, 22], tol: 0.5 },
    { hz: 85, seq: [5, 5, 5, 25], tol: 0.5 },
    { hz: 90, seq: [5, 5, 5, 24], tol: 0.5 },
    { hz: 90, seq: [5, 5, 5, 25], tol: 0.5 },
  ]) {
    const { mean, tail } = await measureCadence({ hz, workAt: i => seq[i % seq.length] });
    const target = seq.reduce((sum, w) => sum + Math.max(50, w + 30), 0) / seq.length;
    assert.ok(Math.abs(mean - target) <= tol,
      `${hz} Hz [${seq.join(',')}]: mean ${mean.toFixed(2)} ms must be within ${tol} ms of ${target.toFixed(2)} ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const prevWork = seq[(40 + i - 1) % seq.length];
      const rest = tail[i].stamp - (tail[i - 1].stamp + prevWork);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

// S18-01 (round 25, review fix): a period-50 true floor (work=25) followed
// by a stall past prevDeadline must break the pace chain. Without the
// !b266Stalled guard, b266PaceCarry50 advanced timer.paceDeadline in the
// past and later frames burst at ~33 ms until it caught up (postWork=2
// showed [33,33,34,...] instead of one recovery then 50 ms).
test('S18-01: a post-floor stall breaks the pace chain (no 30 FPS catch-up)', async () => {
  let phase = 0;
  const postWork = 2;
  const h = createPaceHost({ workAt: () => (phase === 1 ? 25 : (phase === 2 ? postWork : 2)) });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  const vsync = 1000 / 60;
  let k = 1;
  while (h.titleStamps.length < 6) { await h.poll(Math.trunc(1000 + k * vsync)); k += 1; }
  phase = 1;
  while (h.titleStamps.length < 7) { await h.poll(Math.trunc(1000 + k * vsync)); k += 1; }
  const floorDeadline = h.c.frameLoop.nativeTimer.deadline;
  phase = 2;
  const startIdx = h.titleStamps.length;
  const stallStart = floorDeadline + 120;
  for (let i = 0; i < 40; i += 1) { await h.poll(Math.trunc(stallStart + i * vsync)); }
  const stamps = h.titleStamps.slice(startIdx);
  const dts = stamps.slice(1).map((s, idx) => s - stamps[idx]);
  assert.ok(dts.length >= 8, `expected post-stall stamps, got ${JSON.stringify(stamps)}`);
  // First post-stall interval is the single recovery frame (~33 ms); the
  // next must already be back at the 50 ms period, not a 30 FPS burst.
  assert.ok(dts[1] >= 40 && dts[1] <= 60,
    `post-stall second interval ${dts[1]} ms must be ~50 ms (recovered), not ~33 ms (runaway burst); dts=${JSON.stringify(dts)}`);
  assert.ok(dts[2] >= 40 && dts[2] <= 60,
    `post-stall third interval ${dts[2]} ms must be ~50 ms; dts=${JSON.stringify(dts)}`);
});

// S18-01 (round 25, review round 6): below ~38 Hz the poll-lattice
// estimator has no measurement (pollMs=0), so a one-vsync-late admission
// (25-33 ms) is an ordinary floor, not a stall; the floor classification
// uses the same one-period budget as the carry guard. The native rule
// (MyTimer_setTimerAfterPaint 0x56778, timerLoop 0x690ec) plus Approved
// ROP1-B266 keep mean max(50,work+30).
test('S18-01: period-50 carry survives one-vsync-late admission below 40 Hz', async () => {
  for (const { hz, seq, tol } of [
    { hz: 30, seq: [5, 22], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 24], tol: 0.5 },
    { hz: 30, seq: [5, 45], tol: 0.5 },
    { hz: 30, seq: [10, 40], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 25], tol: 0.5 },
    { hz: 30, seq: [5, 5, 5, 5, 5, 5, 5, 31], tol: 0.5 },
    { hz: 25, seq: [5, 50], tol: 0.5 },
  ]) {
    const { mean, tail } = await measureCadence({ hz, workAt: i => seq[i % seq.length] });
    const target = seq.reduce((sum, w) => sum + Math.max(50, w + 30), 0) / seq.length;
    assert.ok(Math.abs(mean - target) <= tol,
      `${hz} Hz [${seq.join(',')}]: mean ${mean.toFixed(2)} ms must be within ${tol} ms of ${target.toFixed(2)} ms`);
    for (let i = 1; i < tail.length; i += 1) {
      const prevWork = seq[(40 + i - 1) % seq.length];
      const rest = tail[i].stamp - (tail[i - 1].stamp + prevWork);
      assert.ok(rest >= 20, `${hz} Hz frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

// S18-01 (round 25, review round 6): a single dropped 60 Hz vsync must
// not break the pace chain either. Losing one vsync (1 of 13/29) delays
// one admission by ~16.7 ms, inside the period-50 budget.
test('S18-01: a single dropped 60 Hz vsync does not break the pace chain', async () => {
  for (const dropEvery of [29, 13]) {
    const { mean } = await measureCadenceWithDrop({ hz: 60, workMs: 25, dropEvery });
    assert.ok(Math.abs(mean - 55) <= 0.5,
      `60 Hz work=25 drop/1of${dropEvery}: mean ${mean.toFixed(2)} ms must be within 0.5 ms of 55.00 ms`);
  }
});

// S18-01 (round 25, review round 7): the pace boundary must not lag more
// than one period behind. At 60 Hz with work=31 the rAF lattice has no
// vsync in (work+20, work+30] after the start, so every slow frame is one
// vsync late against its deadline and the pace debt grows; without the
// one-period bound, light frames after the run burst at ~33 ms for seconds
// (61 of the next 100 frames under 45 ms). The APK re-arm reads only the
// current callback start and the period (MyTimer_setTimerAfterPaint
// 0x56778..0x567ec), so it never catches up.
async function measureSyncLongRun({ hz = 60, slowFrames = 180, slowWork = 31, lightWork = 5, lightFrames = 100 }) {
  const workOf = i => (i < slowFrames ? slowWork : lightWork);
  const h = createPaceHost({ workMs: 0, workAt: workOf });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  const iv = 1000 / hz;
  let k = Math.floor(1050 / iv) + 1;
  const total = slowFrames + lightFrames;
  let guard = 0;
  while (h.titleStamps.length < total && guard < 200000) {
    guard += 1;
    const t = Math.trunc(k * iv); k += 1;
    const n = h.titleStamps.length;
    if (n > 0 && t < h.titleStamps[n - 1] + workOf(n - 1)) continue;
    await h.poll(t);
  }
  const s = h.titleStamps.slice(slowFrames);
  const ints = s.slice(1).map((v, i) => v - s[i]);
  return { avg: ints.reduce((a, b) => a + b, 0) / ints.length, under45: ints.filter(v => v < 45).length };
}

test('S18-01: a long slow run does not burst light frames at ~33 ms', async () => {
  const { avg, under45 } = await measureSyncLongRun({});
  assert.ok(avg >= 48, `60 Hz: 100 light frames after 180 frames of work 31 average ${avg.toFixed(2)} ms (must be >= 48)`);
  assert.ok(under45 <= 5, `60 Hz: ${under45} of the 100 light frames after the slow run are under 45 ms (must be <= 5)`);
});

// S18-01 (round 25, review fix): a mid-callback period switch (55 -> 50
// inside the paint) must break the pace chain. prevPaceSamePeriod is
// captured at admit() before the switch, so without the
// admittedPeriod === timer.period guard the 55 ms floor leaked a
// b266Pace=true chain for period 50.
test('S18-01: a mid-callback 55->50 switch breaks the pace chain', async () => {
  let cbCount = 0;
  const h = createPaceHost({
    workAt: () => {
      cbCount += 1;
      if (cbCount === 1) return 30;
      if (cbCount === 2) { h.c.frameLoop.nativeTimer.period = 50; return 5; }
      return 5;
    },
  });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  const afterFloor = h.c.frameLoop.nativeTimer;
  assert.equal(afterFloor.b266Pace, true, 'the 55 ms true floor arms the pace chain');
  assert.equal(afterFloor.paceDeadline, 1060, '55 ms floor carries pace 1000 + max(55,60) = 1060');
  await h.poll(1060);
  const afterSwitch = h.c.frameLoop.nativeTimer;
  assert.equal(afterSwitch.paceDeadline, null, 'the 55->50 switch clears the 55 ms pace boundary instead of leaking it');
  assert.equal(afterSwitch.b266Pace, false, 'the 55->50 switch does not start a period-50 pace chain');
});

// S18-01 (round 25, review round 8): the same switch inside a true-floor
// callback must also break the chain on the b266WorkFloor path, so the new
// period never repays the old period's pace debt.
// Native: MyTimer_setTimerAfterPaint 0x56778 delay = max(30, period - work),
// MC_knlSetTimer 0x62104 due = completion + delay. No state survives frames.
test('S18-01: a floor-callback 55->50 switch does not leak pace into period 50', async () => {
  let n = 0;
  const h = createPaceHost({
    workAt: () => {
      n += 1;
      if (n === 4) {
        h.c.frameLoop.nativeTimer.period = 50;
        return 30;
      }
      return n <= 3 ? 30 : 5;
    },
  });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  const iv = 1000 / 60;
  let k = 60;
  let afterSwitch = null;
  let guard = 0;
  while (h.titleStamps.length < 12 && guard < 10000) {
    guard += 1;
    const t = Math.trunc(k * iv);
    k += 1;
    const before = h.titleStamps.length;
    await h.poll(t);
    if (h.titleStamps.length === 4 && before === 3) {
      afterSwitch = { ...h.c.frameLoop.nativeTimer };
    }
  }
  assert.ok(afterSwitch !== null, 'the switching floor must paint');
  assert.equal(afterSwitch.period, 50);
  assert.equal(afterSwitch.paceDeadline, afterSwitch.deadline,
    `floor switch: pace ${afterSwitch.paceDeadline} must equal deadline ${afterSwitch.deadline}, not the old chain`);
  // Light period-50 frames can never run faster than work 5 + 45 - 10 = 40 ms
  // (timerLoop 0x6913c early window); the leaked chain produced 33/34 ms.
  const s = h.titleStamps.slice(3);
  const ints = s.slice(1).map((v, i) => v - s[i]);
  assert.deepEqual(ints.slice(0, 3), [66, 50, 50],
    `floor switch: next intervals ${ints.slice(0, 3).join(',')} must be 66,50,50, not 66,34,50`);
});

// S18-01 (round 25, review round 8): a Show admission is the same break --
// a floor armed from a Show must start from its own start, not from the
// pace it carried before the hide.
test('S18-01: a Show-admission floor does not repay the pre-hide pace', async () => {
  const h = createPaceHost({ workMs: 30 });
  h.c.lastTick = 945;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  // Simulate resumeTimerAfterAppShow: deadline pushed out, Show admission
  // flagged, but the stale pace boundary is still on the timer.
  h.c.frameLoop.nativeTimer.deadline = 1200;
  h.c.frameLoop.nativeTimer.paceDeadline = 1060;
  h.c.frameLoop.nativeTimer.b266Pace = true;
  h.c.frameLoop.nativeTimer.pacePeriod = 50;
  h.c.frameLoop.nativeTimer.showAdmission = true;
  await h.poll(1200);
  const t = h.c.frameLoop.nativeTimer;
  assert.equal(t.paceDeadline, t.deadline,
    `Show floor: pace ${t.paceDeadline} must equal deadline ${t.deadline}, not 1060 + 60`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-b266-slow-frame-pace.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-b266-slow-frame-pace", async () => {
// Native evidence (libroomofprey1.arm32):
// - MyTimer_setTimerAfterPaint 0x56778: delay = max(30, period - work),
//   MC_knlSetTimer due = completion + 30.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10, admits iff
//   now + 10 > due (strict), so a floor frame starts at completion + 20.
// - timerCB 0x56874 stores the callback start (0x5687c/0x56890).
// Approved ROP1-B266 (S18-01, round 25): slow frames keep the intended
// schedule on average: the long-run period is max(period, work + 30) on the
// ROP1-B133 pace grid instead of the early-window shortcut, and no frame
// starts before work end + 20.

const PERIOD_BY_FPS = Object.freeze({ 18: 55, 22: 45 });
const START_MS = 1000;

function createPaceHost({ workAt }) {
  let clock = 0;
  let paintIndex = 0;
  const stamps = [];
  const paints = [];
  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS: Object.freeze([166, 100, 71, 55, 45]),
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => false,
      open() { return true; },
      close() { return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    renderGame: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
  });
  c.screen = 'game';
  return {
    c,
    stamps,
    paints,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

async function measurePace({ fps, hz, work, frames = 120 }) {
  const h = createPaceHost({ workAt: () => work });
  h.c.setGameFps(fps);
  const period = h.c.gameTickMs;
  assert.equal(period, PERIOD_BY_FPS[fps]);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((START_MS + period) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 10000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) {
        const paint = h.paints.at(-1);
        delivered.push({ stamp: paint.stamp, completion: paint.stamp + paint.work });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `fps=${fps} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

test('ROP1-B266: slow frames keep max(period,work+30) over 60+ frames', async () => {
  const cells = [
    { fps: 18, hz: 60, work: 26 },
    { fps: 22, hz: 120, work: 16 },
    { fps: 22, hz: 240, work: 16 },
  ];
  for (const { fps, hz, work } of cells) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    const target = Math.max(result.period, work + 30);
    assert.ok(Math.abs(result.meanMs - target) <= 1,
      `fps=${fps} hz=${hz} work=${work}: mean ${result.meanMs.toFixed(2)} ms must be within 1 ms of max(period,work+30)=${target} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const rest = result.delivered[i].stamp - result.delivered[i - 1].completion;
      assert.ok(rest >= 20, `fps=${fps} hz=${hz} work=${work} frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: heavy and over-period work keep max(period,work+30)', async () => {
  // MyTimer_setTimerAfterPaint 0x56778 delay = max(30, period-work); a period-20
  // frame (work 37 at period 45) is a true floor with target 67, not the
  // old stalled alternation (74.90). Work >= period (60 at period 55, target
  // 90) is a true floor too, not the APK look-ahead (83.33).
  for (const { fps, hz, work } of [
    { fps: 22, hz: 60, work: 37 },
    { fps: 18, hz: 60, work: 46 },
    { fps: 18, hz: 120, work: 50 },
    { fps: 18, hz: 120, work: 60 },
  ]) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    const target = Math.max(result.period, work + 30);
    assert.ok(Math.abs(result.meanMs - target) <= 1,
      `fps=${fps} hz=${hz} work=${work}: mean ${result.meanMs.toFixed(2)} ms must be within 1 ms of max(period,work+30)=${target} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const rest = result.delivered[i].stamp - result.delivered[i - 1].completion;
      assert.ok(rest >= 20, `fps=${fps} hz=${hz} work=${work} frame ${i}: start ${rest} ms after work end must be >= 20 ms`);
    }
  }
});

test('ROP1-B266: normal-work cells keep the approved period', async () => {
  for (const { fps, hz, work } of [
    { fps: 18, hz: 60, work: 10 },
    { fps: 22, hz: 120, work: 8 },
    { fps: 22, hz: 144, work: 10 },
  ]) {
    const result = await measurePace({ fps, hz, work, frames: 120 });
    assert.ok(Math.abs(result.meanMs - result.period) <= 0.8,
      `fps=${fps} hz=${hz} work=${work}: normal mean ${result.meanMs.toFixed(2)} ms must stay at period ${result.period} ms`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-b267-gas-start.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-b267-gas-start", async () => {
// Native evidence (libroomofprey1.arm32):
// - EventMgr_setParam1 0x38734 opcode 22: 0x38740 Token_getByte,
//   0x38760 dispatch, 0x38860 TimerOn(minutes*60000).
// - GameFrame_TimerOn 0x3d144: 0x3d154 limit, 0x3d15c start anchor,
//   0x3d164 TimerPause(0) leaves the clock running.
// - EventMgr_OnMsgEvent 0x377f0 installs MainFrame_Null Process +
//   EventMgr_Render; GameFrame_drawTimer only from GameFrame_Render
//   0x3db0c / MiniGame_Render 0x55038, so the clock runs undrawn.
// Approved ROP1-B267 (S18-02, round 25): the gas clock armed by opcode 22
// does not run while its event is still running; it starts with the full
// limit when the event has ended and the room is idle.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));

// Shipped tails: func 14 = 22(10),58(0,1),37(255,43),37(255,44);
// funcs 26/27 = 22(5),58(0,1),37(255,43),37(255,44).
function shippedTail(chunkId) {
  const map = mapsJson.maps.find(m => m.id === 17);
  const chunk = map.functions.chunks.find(c => c.id === chunkId);
  const ins = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: 17, chunkId });
  const tail = ins.slice(-4);
  return tail.map(t => `${t.opcode}(${[...t.operands].join(',')})`).join(' ');
}

test('ROP1-B267: shipped map 17 tails arm the gas timer before two instruction boxes', () => {
  assert.equal(shippedTail(14), '22(10) 58(0,1) 37(255,43) 37(255,44)');
  assert.equal(shippedTail(26), '22(5) 58(0,1) 37(255,43) 37(255,44)');
  assert.equal(shippedTail(27), '22(5) 58(0,1) 37(255,43) 37(255,44)');
});

// Execute the shipped tail through the real vm.js opcode handlers.
function runTail(tinyHex, minutes) {
  const tinyMap = {
    id: 99, imageId: 99, floor: '1F', name: 'test',
    imageResources: [], objects: { default: [], top: [], bottom: [] }, doors: [],
    spriteResources: [], sprites: [], conditions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 0, length: 0, chunks: [] },
    functions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 1, length: 8, chunks: [{ id: 0, position: 0, length: 8, hex: tinyHex }] },
    strings: { entries: [{ id: 43, text: 'msg43' }, { id: 44, text: 'msg44' }] }, byteLength: 0, consumedBytes: 0, path: 'test', musicId: 0,
  };
  const s = new GameSession({
    mapsJson: { maps: [tinyMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 99: { w: 240, h: 320 } },
    gamePack: { id: 1 },
  });
  s.mapId = 99;
  s.mapsById = new Map([[99, tinyMap]]);
  s.game.timer = { minutes: 0, running: false };
  s.gamePack = { id: 1 };
  s.effects = [];
  s.wait = null;
  s.skipping = false;
  s.pendingTimerExpiry = false;
  s.mapFx = null;
  s.alpha = 255; s.screenColor = { r: 0, g: 0, b: 0 };
  s.blind = { mode: 0, type: 0 };
  s.viewport = { origin: { x: 0, y: 0 }, displayed: { w: 240, h: 320 } };
  const entry = {
    mapId: 99, chunkId: 0, pc: 0,
    instructions: decodeFunctionChunk(Buffer.from(tinyHex, 'hex'), { mapId: 99, chunkId: 0 }),
    waitingEffect: null,
    id: 0,
  };
  s.entryStack = [entry];
  s.queue = [entry];
  s.currentEntry = entry;
  s.funcQueue = [entry];
  const effects = [];
  // opcode 22: arms the timer effect, no wait.
  assert.equal(s.execute(entry, entry.instructions[0]), 1);
  effects.push(...s.effects.splice(0));
  assert.deepEqual(s.game.timer, { minutes, running: true });
  assert.equal(s.wait, null);
  // opcode 58: quest effect, no wait.
  s.effects = [];
  assert.equal(s.execute(entry, entry.instructions[1]), 1);
  effects.push(...s.effects.splice(0));
  assert.equal(s.wait, null);
  // opcode 37 #1: first instruction box, waits.
  s.effects = [];
  assert.equal(s.execute(entry, entry.instructions[2]), 0);
  effects.push(...s.effects.splice(0));
  assert.equal(s.wait, 'dialogue');
  assert.equal(isRoomIdle(s.snapshot()), false);
  return { s, entry, effects };
}

function createTimerHost(session, { startMs = 100000, packId = 1 } = {}) {
  let wall = startMs;
  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    session,
    request: 1,
    gate: { isCurrent: t => t === 1 },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    paused: false,
    mg: null,
    secondary: null,
    pendingRoomTimerResume: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    Date: { now: () => wall },
    performance: { now: () => wall },
    gameTouchClock: () => wall,
    isRoomIdle,
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: t => t === 1 };
  return { c, advance(ms) { wall += ms; return wall; }, now: () => wall };
}

test('ROP1-B267: 10-minute arming stays paused through 5 s of reading, then runs 600 s of room time', () => {
  const { s, effects } = runTail('160a3a000125ff2b25ff2c', 10);
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 10, running: true });
  assert.equal(s.wait, 'dialogue', 'the tail ends in the first instruction box');

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects([timerEffect], c.request);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(c.timerRun.running, false, 'ROP1-B267: armed paused while the event owns the frame');
  assert.equal(c.timerRemainingMs(), 600000, 'the strip would read 10:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 600000, 'reading 5 s costs no gas time');
  assert.equal(c.timerRun.running, false);

  // The event ends, the room owns the frame: GameFrame_Process resumes.
  s.wait = null;
  s.entryStack = [];
  s.queue = [];
  s.funcQueue = [];
  s.dialogue = null;
  assert.equal(isRoomIdle(s.snapshot()), true);
  c.resumeTimer();
  assert.equal(c.timerRun.running, true, 'the room process starts the clock');
  assert.equal(c.timerRemainingMs(), 600000, 'first room frame still reads 10:00.00');
  h.advance(600000);
  assert.equal(c.timerRemainingMs(), 0, 'expiry comes 600 s of room time after the event ended');
});

test('ROP1-B267: 5-minute arming starts at 05:00.00 after the instruction boxes', () => {
  const { s, effects } = runTail('16053a000125ff2b25ff2c', 5);
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 5, running: true });

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects([timerEffect], c.request);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRemainingMs(), 300000, 'the strip would read 05:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 300000);
  s.wait = null;
  s.entryStack = [];
  s.queue = [];
  s.funcQueue = [];
  s.dialogue = null;
  c.resumeTimer();
  assert.equal(c.timerRun.running, true);
  h.advance(300000);
  assert.equal(c.timerRemainingMs(), 0, 'expiry comes 300 s of room time after the event ended');
});

// S18-R32-02: the kept-SKIP path (Approved ROP1-B227). The same shipped
// tail run through the real GameSession with _bSkipEvent held drains both
// instruction boxes in the arming tick: the batch ends with wait=null at
// room idle, so the dialogue pause test never fires and the clock would run
// through the retiring frame(s). Approved ROP1-B267 must hold here too:
// the clock armed in an event batch starts at the full limit at the first
// room Process (GameFrame_Process 0x3dd68/0x3dde4 resumes only a paused
// clock). Native rule behind it (libroomofprey1.arm32): EventMgr_setParam1
// 0x38734 opcode 22 -> 0x38860 operand*60000 -> GameFrame_TimerOn 0x3d144
// (limit 0x3d154, anchor now 0x3d15c/0x3d160, TimerPause(0) 0x3d168).
function runTailKeptSkip(tinyHex) {
  const tinyMap = {
    id: 99, imageId: 99, floor: '1F', name: 'test',
    imageResources: [], objects: { default: [], top: [], bottom: [] }, doors: [],
    spriteResources: [], sprites: [], conditions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 0, length: 0, chunks: [] },
    functions: { offset: 0, dataOffset: 0, lengthWidth: 1, count: 1, length: 8, chunks: [{ id: 0, position: 0, length: 8, hex: tinyHex }] },
    strings: { entries: [{ id: 43, text: 'msg43' }, { id: 44, text: 'msg44' }] }, byteLength: 0, consumedBytes: 0, path: 'test', musicId: 0,
  };
  const s = new GameSession({
    mapsJson: { maps: [tinyMap] },
    spritesJson: { sprites: [] },
    imageDimensions: { 99: { w: 240, h: 320 } },
    gamePack: { id: 1 },
  });
  s.mapId = 99;
  s.mapsById = new Map([[99, tinyMap]]);
  s.game.timer = { minutes: 0, running: false };
  s.gamePack = { id: 1 };
  s.effects = [];
  s.wait = null;
  s.skipping = true;
  s.pendingTimerExpiry = false;
  s.mapFx = null;
  s.alpha = 255; s.screenColor = { r: 0, g: 0, b: 0 };
  s.blind = { mode: 0, type: 0 };
  s.viewport = { origin: { x: 0, y: 0 }, displayed: { w: 240, h: 320 } };
  const entry = {
    mapId: 99, chunkId: 0, pc: 0,
    instructions: decodeFunctionChunk(Buffer.from(tinyHex, 'hex'), { mapId: 99, chunkId: 0 }),
    waitingEffect: null,
    id: 0,
  };
  s.entryStack = [entry];
  s.queue = [entry];
  s.currentEntry = entry;
  s.funcQueue = [entry];
  // The real skip tick: tickSkipping discards both instruction boxes and
  // retires the event in this one tick.
  const afterTick = s.tick();
  const effects = s.drainEffects();
  return { s, effects, afterTick };
}

test('S18-R32-02: clock armed in a kept-SKIP tick starts at the full limit at the first room Process', () => {
  const { s, effects, afterTick } = runTailKeptSkip('160a3a000125ff2b25ff2c');
  assert.equal(afterTick.wait, null, 'the kept-SKIP drain ends the event in the arming tick');
  assert.equal(afterTick.status, 'done');
  const timerEffect = effects.find(e => e.type === 'timer');
  assert.deepEqual(timerEffect, { type: 'timer', mapId: 99, minutes: 10, running: true });
  assert.ok(effects.some(e => e.type === 'textbox'), 'the batch carries the discarded instruction boxes');

  const h = createTimerHost(s);
  const { c } = h;
  c.processEffects(effects, c.request);
  assert.equal(c.timerRun.running, false, 'S18-R32-02: armed paused on the kept-SKIP path');
  assert.equal(c.timerRemainingMs(), 600000, 'the strip would read 10:00.00');
  h.advance(55); // the retiring event frame that the base port charged
  assert.equal(c.timerRemainingMs(), 600000, 'retiring frame(s) cost no gas time');
  // The first room Process (GameFrame_Process 0x3dd68/0x3dde4) resumes it.
  c.resumeTimer();
  assert.equal(c.timerRun.running, true, 'the first room Process starts the clock');
  assert.equal(c.timerRemainingMs(), 600000, 'first room frame still reads 10:00.00');
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 595000, 'room time counts down from the full limit');
});

test('S18-R32-02: a held skip at the arming batch also arms the clock paused', () => {
  const heldSession = {
    gamePack: { id: 1 },
    wait: 'popup',
    snapshot: () => ({ wait: 'popup', queue: [{}], error: null, skipping: true }),
  };
  const h = createTimerHost(heldSession);
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, false, '_bSkipEvent still holds the frame: the clock stays paused');
  assert.equal(c.timerRemainingMs(), 600000);
});

test('S18-R32-02: packs 2-6 keep running the countdown on the kept-SKIP shape too', () => {
  const skipShape = {
    gamePack: { id: 2 },
    wait: null,
    snapshot: () => ({ wait: null, queue: [], error: null, skipping: false }),
  };
  const h = createTimerHost(skipShape, { packId: 2 });
  const { c } = h;
  c.processEffects([
    { type: 'timer', mapId: 99, minutes: 10, running: true },
    { type: 'textbox', mapId: 99 },
  ], c.request);
  assert.equal(c.timerRun.running, true, 'non-pack-1 sessions are untouched by the new pause arm');
});

test('ROP1-B267: a gas timer armed with no text after it runs at once', () => {
  const idleSession = {
    gamePack: { id: 1 },
    wait: null,
    snapshot: () => ({ wait: null, queue: [], error: null }),
  };
  const h = createTimerHost(idleSession);
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, true, 'no event owns the frame: the clock runs as before');
  assert.equal(c.timerRemainingMs(), 600000);
  h.advance(5000);
  assert.equal(c.timerRemainingMs(), 595000, 'room time counts down from the arming');
});

test('ROP1-B267: packs 2-6 keep running the countdown through dialogue', () => {
  const dialogueSession = {
    gamePack: { id: 2 },
    wait: 'dialogue',
    snapshot: () => ({ wait: 'dialogue', queue: [{}], error: null }),
  };
  const h = createTimerHost(dialogueSession, { packId: 2 });
  const { c } = h;
  c.processEffects([{ type: 'timer', mapId: 99, minutes: 10, running: true }], c.request);
  assert.equal(c.timerRun.running, true, 'non-pack-1 sessions are untouched');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-cold-load-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-cold-load-playtime", async () => {
// S18-V03: Cold Continue starts playtime before the saved gas strip loads.
// Native LoadFrame_Process 0x4d79c calls PlaytimeStart 0x3da74, which
// samples MC_knlCurrentTime at 0x3da80 and stores the running anchor at
// [GameFrame+0x28], BEFORE calling GameData_LoadGame 0x3bcdc (at 0x4d85c).
// GameData_LoadGame 0x3bdf8-0x3bdfc calls loadTimer -> TimerOn -> image load
// -> TimerPause, banking the load interval into gas. Then 0x3be08-0x3be14
// restores the playtime accumulator WITHOUT changing the PlaytimeStart anchor.
// Subsequent playtime thus includes the successful strip-load interval.

function fixture({ remaining = 120000, paused = false, asyncStrip = false, readDelay = 0 } = {}) {
  let wall = 100000, strips = 0, resolveStrip, swaps = 0;
  // Seed a real checkpoint: the modular lane drive the production loadGame
  // directly (no c seam), so the saved timer/playtime arrive via storage.
  // Each storage read advances the wall clock by readDelay (the checkpoint
  // read interval the native bank measurements charge).
  const seedMap = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const seedSession = new GameSession({
    mapsJson: { maps: [seedMap] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: { id: 1 },
    profile: { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] },
  });
  seedSession.loadMap(105);
  seedSession.drainEffects();
  const data = new Map();
  const storage = {
    getItem(key) { wall += readDelay; return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
  saveGame(storage, 'manual:0', seedSession, { fingerprint: 'test', timerRemainingMs: remaining, playtimeMs: 60001 });
  const liveSession = { gamePack: { id: 1 }, snapshot: () => ({ useData: [-1, -1, -1] }) };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', session: liveSession, request: 1, storage,
    Date: { now: () => wall },
    performance: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => wall,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    currentProfile: () => ({}),
    nativeUseDataForSession: () => [],
    localStorage: {}, mapsJsonRaw: { maps: [seedMap] }, spritesJsonRaw: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
    characterData: { profileOfRow: () => 1, profileName: () => 'fixture profile' }, fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0,
    retainedNativePlaytimePaused: paused,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    pendingCheckpointPlaytimeResume: null,
    gate: { isCurrent: token => token === c.request }, notify() {}, gameStep() {},
    swapSession(next) { swaps++; c.session = next; c.request++; },
    minigameTimerStrip() {
      strips++;
      if (asyncStrip) { c.mgTimerStripTask = new Promise(resolve => { resolveStrip = resolve; }); return null; }
      wall += 7; return {};
    },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: token => token === c.request };
  return { c, strips: () => strips, swaps: () => swaps,
    finish(ms = 7) { wall += ms; resolveStrip({}); } };
}

// Cold Continue (retainedNativePlaytimePaused = false): playtime anchor
// should be set before the strip loads, so the 7ms load interval is
// included in subsequent playtime reads.
test('S18-V03: cold Continue sets playtime anchor before strip loads', () => {
  const h = fixture({ paused: false });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  // playtimeStartAnchor was captured at wall=100000 (before strip load)
  // Strip loaded at wall=100007 (7ms elapsed)
  // The playtime anchor should be 100000, not 100007
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is set before the strip loads (PlaytimeStart at 0x3da80)');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000,
    'retained anchor also uses the pre-load timestamp');
  assert.equal(h.c.playtimeMs, 60001, 'saved accumulator is restored');
  // Gas still banks the load interval
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7, 'gas banks 7ms load');
  assert.equal(h.c.timerRun.bankedElapsedMs, 7);
});

// Warm Continue (retainedNativePlaytimePaused = true): APK retains pre-load
// anchor 100000 even when paused (0x3da84 sets anchor; 0x3be14 restores accumulator).
test('S18-V03: warm Continue retains pre-load anchor with pause bit intact', () => {
  const h = fixture({ paused: true });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  // APK retains pre-load anchor 100000; pause bit remains true
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'warm load retains pre-load anchor set by PlaytimeStart at 0x3da80');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'pause bit preserved');
});

// Async strip load: cold Continue should still use the pre-load anchor
test('S18-V03: async cold Continue uses pre-load anchor', async () => {
  const h = fixture({ paused: false, asyncStrip: true });
  const loading = h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 0, 'not committed yet');
  h.finish();
  await loading;
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'async cold load still uses the pre-load PlaytimeStart anchor');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7, 'gas banks 7ms async load');
});

// Checkpoint read delay: with 5ms read and 7ms strip decode, playtime anchor
// is T (100000) and gas bank is 7ms (T+5 to T+12), losing no read time.
test('S18-V03: checkpoint read delay is included in playtime anchor without gas drift', () => {
  const h = fixture({ remaining: 120000, paused: false, readDelay: 5 });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is captured before the 5ms checkpoint file read');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.bankedElapsedMs, 7, 'gas banks exactly the 7ms strip decode');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7);
});

// Unequal adjacent native start samples: PlaytimeStart at T, TimerOn at T+1,
// strip completion at T+8 yield gas bank 7 (not 8).
test('S18-V03: unequal start samples take separate gas-start timestamp (bank=7, not 8)', () => {
  let callIdx = 0;
  const samples = [100000, 100001, 100008];
  const h = fixture({ remaining: 120000, paused: false });
  // Approved ROP1-B70 (S18-08): PlaytimeStart 0x3da80 samples gameTouchClock
  // (sample 1); TimerOn/load bank on the monotonic host clock (samples 2 and 3)
  // after Approved ROP1-B122 (S18-02, round 11).
  const sample = () => samples[Math.min(callIdx++, samples.length - 1)];
  h.c.gameTouchClock = sample;
  h.c.Date = { now: sample };
  // The lanes sample through the runtime DI seams first; mirror the double.
  try { h.c.runtime.perfNow = sample; } catch { /* frozen bucket */ }
  try { h.c.runtime.dateNow = sample; } catch { /* frozen bucket */ }
  try { h.c.performance = { now: sample }; } catch { /* sealed context */ }
  h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000, 'playtime anchor is sample 1 (100000)');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.bankedElapsedMs, 7, 'gas banks 100008 - 100001 = 7ms, not 8ms');
  assert.equal(h.c.timerRun.remainingMs, 120000 - 7);
});

// Zero-gas Continue: PlaytimeStart anchor still includes the read interval
test('S18-V03: zero-gas Continue sets playtime anchor before checkpoint read', () => {
  const h = fixture({ remaining: 0, paused: false, readDelay: 5 });
  h.c.loadFromSlot('manual:0');
  assert.equal(h.strips(), 0, 'no strip loaded');
  assert.equal(h.swaps(), 1);
  assert.equal(h.c.lastPlaytimeTick, 100000,
    'playtime anchor is captured before the 5ms read even with zero gas');
  assert.equal(h.c.retainedNativePlaytimeAnchor, 100000);
  assert.equal(h.c.timerRun.remainingMs, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-focus-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-focus-owner", async () => {
// classes.dex onWindowFocusChanged code_item0x3dacc: invoke-super at
//0x3dadc, if-eqz at0x3dae2, enterImmersiveMode at0x3dae6, return0x3daec.
// Neither visible focus change calls the guest's ShowNotify.
test('S21-07: visible focus gain leaves Continue C0 clock ownership untouched', () => {
  const windowListeners = new Map(), receipt = {};
  const winStub = {
    addEventListener: (type, fn) => windowListeners.set(type, fn),
    removeEventListener() {},
  };
  const docStub = {
    hidden: false,
    defaultView: winStub,
    addEventListener() {},
    removeEventListener() {},
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', lastSnap: { wait: 'dialogue' },
    retainedNativePlaytimePaused: true, retainedNativePlaytimeAnchor: 1000,
    pendingCheckpointPlaytimeResume: receipt, lastPlaytimeTick: 1000,
    doc: docStub, win: winStub,
    runtime: { document: docStub, window: winStub },
    gameTouchClock: () => 2000,
    Date: { now: () => 2000 },
    performance: { now: () => 2000 },
    requestAnimationFrame() {},
    mg: null, paused: false,
  });
  assert.ok(windowListeners.has('focus'), 'chrome lifecycle installs the window focus listener');
  windowListeners.get('focus')();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.pendingCheckpointPlaytimeResume, receipt);
  assert.equal(c.lastPlaytimeTick, 1000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-frame-pump.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-frame-pump", async () => {
function host(screen = 'title', pack = 1) {
  let clock = 1000, resolvePaint;
  const paints = [], steps = [];
  const paint = () => { paints.push(clock); return new Promise(resolve => { resolvePaint = resolve; }); };
  // The real gameStep ticks the session; record each Process on tick().
  const session = { gamePack: { id: pack }, snapshot: () => ({ wait: null }),
    tick() { steps.push(clock); }, drainEffects: () => [] };
  const nativeMenuFixture = { isOpen: () => screen === 'menu' };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen, request: 7, session, lastSnap: { wait: null },
    appHidden: false, paused: false, halt: null, mg: null, gameFrame: 0,
    lastTick: 1000, lastMenuTick: 1000, lastPlaytimeTick: 1000, lastQuickRetry: 0,
    gameTickMs: 55, playtimeMs: 0, retainedNativePlaytimePaused: false,
    TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50, titleFrame: 0, TITLE_FRAME_COUNT: 41,
    titleMenu: { state: { view: 'title' } }, titleMount: null, rankingOverlay: null,
    pendingRoomTimerResume: null, quickSaveState: null, menuTickCount: 0,
    Date: { now: () => clock }, performance: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    processNativeTitleContinue: () => false, processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {}, drawTitle: paint, paintTitleMenuOverlay: paint,
    paintOwner: { busy: () => false }, minimapController: { isOpen: () => false },
    nativeMenu: nativeMenuFixture, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, renderGame: paint, revalidateMenuOwnership() {},
    tickTimer() {}, checkMiniRoomExpiry() {}, resumeTimerAfterAppShow() {},
    gameStep: () => { steps.push(clock); return paint(); }, reportError(error) { throw error; },
  });
  // Boot installs its own gate during stack install; restore a fixture gate
  // keyed to the live request token (tests bump c.request).
  c.gate = { isCurrent: token => token === c.request };
  // Lanes resolve nativeMenu runtime-first; mirror the fixture menu there
  // (boot installed its own real menu during stack install).
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.nativeMenu = nativeMenuFixture; } catch { /* frozen bucket */ }
  }
  // Hide/Show queue through the busy-frame delivery; retry() delivers them
  // (the frame pump does the same on every rAF in production).
  for (const name of ['onAppVisible', 'onAppHidden']) {
    const real = c[name];
    if (typeof real !== 'function') continue;
    c[name] = (...args) => {
      const result = real(...args);
      (c.runtime?.pack1FrameDelivery ?? c.api?.pack1FrameDelivery)?.retry?.();
      return result;
    };
  }
  if (screen === 'menu') c.screen = 'game';
  return { c, paints, steps, frame(t) { clock = t; c.frameLoop(t); },
    time(t) { clock = t; }, async complete(t) { clock = t; resolvePaint('painted'); await settle(); } };
}

// _ZN18MIDASKernelManager9timerLoopEv 0x6913c..0x69224: STRICT now+10>deadline.
// Approved ROP1-B133 (S21-V01): period-50 title waits for deadline (no deadline-9 early admit), steady 20 fps.
test('S18-20/S21-06/B133: title timer waits for deadline (no deadline-9 early admit)', async () => {
  const h = host(); h.frame(1040); assert.deepEqual(h.paints, []);
  h.frame(1041); assert.deepEqual(h.paints, [], 'B133: deadline-9 waits');
  h.frame(1050); assert.deepEqual(h.paints, [1050]); await h.complete(1050);
});

// timerCB 0x5687c..0x568d0; MyTimer_setTimerAfterPaint 0x56778..0x567ec.
// Approved ROP1-B266 (S18-01): period-50 true-floor rearm (completed+30=1129) waits at 1120/1128 and admits at the pace boundary 1129 without look-ahead.
test('S18-01/B133: slow paint rearms after completion and waits for deadline', async () => {
  const h = host(); h.frame(1050); await h.complete(1099);
  h.frame(1119); assert.deepEqual(h.paints, [1050]);
  h.frame(1120); assert.deepEqual(h.paints, [1050]);
  h.frame(1128); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050, 1129]); await h.complete(1129);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1179);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1110 + 30ms floor = 1140.
// Approved ROP1-B266 (S18-01, round 25): the work-60 true floor arms pace 1140, so 1130/1131/1139 wait (no lattice yet) and the loader admits at the deadline (1140, rest 30 ms).
test('L6-R01/B133: pending title Render still fences a newly installed loader', async () => {
  const h = host(); h.frame(1050);
  h.c.screen = 'game'; h.c.request = 8;
  h.c.session.pendingLoader = { kind: 6, reason: 'new-game' };
  h.frame(1100); assert.deepEqual(h.steps, []);
  await h.complete(1110); h.frame(1131); assert.deepEqual(h.steps, []);
  h.frame(1140); assert.deepEqual(h.steps, [1140]); await h.complete(1140);
});

test('S18-01: Show during pending Render retains the same completion floor', async () => {
  const h = host(); h.frame(1050); h.time(1060); h.c.appHidden = true;
  // Legacy extracted environment had no pack1FrameDelivery seam, so Show
  // bumped the timer epoch immediately during the pending paint; the
  // modular lane queues Show behind the busy frame delivery instead.
  // Detach delivery for this call so the epoch-bump/floor path drives,
  // then restore it for the completion polls.
  const delivery = h.c.runtime.pack1FrameDelivery;
  try { h.c.runtime.pack1FrameDelivery = null; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1FrameDelivery = null; } catch { /* frozen bucket */ }
  h.c.onAppVisible();
  try { h.c.runtime.pack1FrameDelivery = delivery; } catch { /* frozen bucket */ }
  try { h.c.ports.pack1FrameDelivery = delivery; } catch { /* frozen bucket */ }
  await h.complete(1110); assert.equal(h.c.frameLoop.nativeTimer.deadline, 1140);
  h.frame(1130); assert.deepEqual(h.paints, [1050]);
  h.frame(1131); assert.deepEqual(h.paints, [1050, 1131]); await h.complete(1131);
});

test('S21-10: a blocked notebook Render holds MainFrame at one Process', async () => {
  const h = host('menu');
  for (let t = 1050; t <= 1300; t += 50) h.frame(t);
  assert.equal(h.c.gameFrame, 1); assert.deepEqual(h.paints, [1050]);
  await h.complete(1300);
});

// TitleFrame_SetElementFunc 0x5dd44 installs callbacks/clip8 but no MyTimer
// rate; MenuFrame_SetElementFunc 0x51ee4 does the same. Only
// GMenuFrame_Initialize 0x3b208 -> MyTimer_setFrameRateMenu 0x56760 installs
// 50ms, so a title/menu reached from loader5 keeps the game's period.
// Approved ROP1-B133 (S21-V01): period-50 title entry waits for deadline 100050, not deadline-9.
test('ROP1-B67/B133: production title entry replaces the inherited game period with50ms', () => {
  const h = titleReturnHost(1, 166);
  h.c.backToTitle({ scheduledLoader: true });
  h.c.frameLoop.nativeTimer.deadline = null;
  h.poll(100040, 1); assert.deepEqual(h.paints, []);
  h.poll(100041, 1); assert.deepEqual(h.paints, [], 'B133: deadline-9 waits');
  h.poll(100050, 1); assert.deepEqual(h.paints, [1]);
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);
});

// MiniGame_SetElementFunc 0x53b9c installs Render without changing MyTimer.
// Approved ROP1-B111 (S18-02): non-20fps game periods run at their own rate on 60Hz instead of collapsing 55ms to 20fps.
test('S18-02/S21-11: mini steps inherit the single timer and selected period', () => {
  for (const [period, count] of [[55, 18], [166, 6]]) {
    const h = host('game'); h.c.gameTickMs = period; h.c.lastTick = 0;
    const s = new MiniGameSession({ id: 3 });
    const ctl = createMiniGameController(s, {
      nativeKeyRender: true, now: () => 1000, autoStart: true,
      scheduler: { requestFrame(fn) { h.c.frameLoop.miniFrame = fn; return fn; },
        cancelFrame(fn) { if (h.c.frameLoop.miniFrame === fn) h.c.frameLoop.miniFrame = null; } },
      onFrame() { h.c.gameFrame += 1; },
    });
    h.c.mg = { controller: ctl };
    // A callback has just completed at0; the next timer already exists.
    h.c.frameLoop.nativeTimer = { period, deadline: period, busy: false, epoch: 0 };
    for (let frame = 1; frame <= 60; frame += 1) h.frame(Math.round(frame * 1000 / 60));
    assert.equal(h.c.gameFrame, count, `period ${period}`); ctl.destroy();
  }
});

// MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer 0x56848..0x56864.
// Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): keep the selected period instead of forcing 50ms.
test('ROP1-B68 / ROP1-B79: Show reserves 30ms and retains the selected period after the first callback', async () => {
  const h = host('game'); h.c.gameTickMs = 166; h.c.appHidden = true; h.time(2000);
  h.c.onAppVisible(); h.frame(2020); assert.deepEqual(h.steps, []);
  h.frame(2021); assert.deepEqual(h.steps, [2021]); await h.complete(2021);
  // Approved ROP1-B76 (S19-09): Show still reserves 30ms (MyTimer_setTimer 0x56848) and then keeps gameTickMs.
  assert.equal(h.c.gameTickMs, 166); assert.equal(h.c.frameLoop.nativeTimer.period, 166);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2187);
});

// MainFrame_ShowNotify 0x4e264 -> MyTimer_setTimer 0x56864 forces 50ms in the APK.
// Approved ROP1-B79 keeps the installed owner period while retaining its first 30ms callback.
test('ROP1-B79: production Show preserves every installed game, mini and menu period', () => {
  for (const screen of ['game', 'menu', 'title']) for (const period of [45, 55, 71, 100, 166]) {
    const h = host(screen);
    h.c.gameTickMs = 166;
    h.c.frameLoop.nativeTimer = { period, deadline: 1100, busy: false, epoch: 0 };
    h.c.appHidden = true; h.time(2000); h.c.onAppVisible();
    assert.equal(h.c.frameLoop.nativeTimer.period, period, `${screen}/${period}`);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  }
});

test('shared host keeps pack2 title cadence unchanged', async () => {
  const h = host('title', 2); h.frame(1041); assert.deepEqual(h.paints, []);
  h.frame(1050); await h.complete(1099); h.frame(1100);
  assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-frame-samples.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-frame-samples", async () => {
// currentTime 0x690b8 uses ftime; the APK bridge 0x1bc080 resolves to
// system_clock::now. timerLoop 0x69110/0x69220..24 tests wallNow+10>deadline.
test('ROP1-B66: monotonic reservations keep advancing across wall corrections', () => {
  assert.deepEqual(nativeS18('pump'), [
    { wall: 100525, scheduled: 1 }, { wall: 99500, scheduled: 0 },
    { wall: 100040, scheduled: 0 }, { wall: 100041, scheduled: 1 },
  ]);
  for (const [raf, wall, count] of [[100025, 100525, 0], [100060, 99500, 1], [100500, 100040, 1], [99900, 100041, 0]]) {
    const h = frameHost(); h.poll(raf, wall); assert.equal(h.paints.length, count, `${raf}/${wall}`);
  }
});

test('ROP1-B66: Show reserves in the monotonic epoch and other packs still use RAF cadence', () => {
  const h = frameHost(); h.time.wall = 99500; h.time.raf = 100060;
  h.c.appHidden = true; h.c.onAppVisible();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100090);
  const other = frameHost(2); other.poll(100049, 999999); assert.equal(other.paints.length, 0);
  other.poll(100050, 1); assert.equal(other.paints.length, 1);
});

// MyTimer_setTimerAfterPaint 0x56780/0x567d0 and MC_knlSetTimer
// 0x62104/0x62128: armNow + max(30, period - (afterPaint - callbackStart)).
test('S18-03: timer arm takes its own sample after calculating the relative delay', () => {
  const native = nativeS18('reservation');
  assert.deepEqual(native, { reads: [100005,100006], deadline: 100072 });
  const h = frameHost(); h.c.frameLoop.nativeTimer.deadline = 100000;
  h.poll(50, 100000, [100000,100000,100005,100006]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
  // Approved ROP1-B111 (S18-02): non-20fps game period (71ms) waits until deadline.
  h.poll(100071,100071); assert.equal(h.paints.length,1, 'before deadline still waits');
  h.poll(100072,100072); assert.equal(h.paints.length,2);
});

// timerCB 0x5687c reads after timerLoop's poll, then stores _mTimer at
// 0x56890. AfterPaint subtracts that callback-start sample at 0x56794..9c.
test('S18-V01: callback-start has its own clock read after the timer poll', () => {
  const native = nativeS18('callback_start');
  assert.deepEqual(native, { reads: [100051,100055,100055], start: 100051, deadline: 100122 });
  const h = frameHost();
  h.c.drawTitle = () => { h.paints.push(h.time.wall); h.time.samples = [100055,100055]; };
  h.poll(123,100050,[100050,100051]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline,native.deadline);
  h.poll(100112,100112); assert.equal(h.paints.length,1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-gas-ownership.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-gas-ownership", async () => {
function fixture(wait = null) {
  let now = 1000;
  const fired = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, mg: null, secondary: null,
    paused: false, halt: null, pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    timerRun: { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 },
    timerExpired: false, lastTick: 1000, gameTickMs: 55, Date: { now: () => now },
    gameTouchClock: () => now,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null, gate: { isCurrent: t => t === 1 },
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait, mapId: 17, error: null, queue: [] }),
      fireTimerExpiry: () => fired.push('C11') },
    stopTimer() { c.timerRun = { running: false, minutes: 0, remainingMs: 0 }; },
    syncPlacedBank() {}, ensureTrack() {}, trackKeyFor() {}, syncChrome() {},
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: t => t === 1 };
  return { c, fired, time(value) { now = value; } };
}

// EventMgr_OnMsgEvent0x37810 installs Null Process, not GameFrame_Process.
test('S18-05/S10-05/S21-08: EventMgr cannot run the room gas resume', () => {
  const h = fixture('dialogue'), c = h.c;
  c.timerRun = { ...c.timerRun, running: false, remainingMs: 12345 };
  Object.assign(c, { pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingQuickSaveIsCurrent: () => false, screen: 'game',
    processNativeCursorInput() {}, serviceNativeMapBgm() {}, consumeNativeChoicePoint() {},
    isRoomIdle: snap => snap.wait === null,
    session: { ...c.session, nativeDialogueServiceCount: 0,
      tick() { throw new Error('stop after observing Process entry'); } },
    pauseWithBoundary() {},
  });
  const real = createRop1HostContext(c);
  real.gameStep(1);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 12345);
});

// GameFrame_HideNotify0x3d768 pauses; Terminal Null Hide (0x3e5c8/0x3e608) does not.
// Approved ROP1-B108 (S21-01, round 9): EventMgr Hide (0x4e230) pauses a running gas timer and Show (0x4e228) resumes it when this Hide paused it.
for (const wait of ['dialogue', 'select', 'movie']) {
  test(`Approved ROP1-B108 (S21-01): hide pauses and show resumes a running EventMgr gas clock under ${wait}`, () => {
    const h = fixture(wait); h.c.pauseTimerForAppHide(); h.time(11000);
    assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRemainingMs(), 60000);
    h.c.resumeTimerAfterAppShow();
    assert.equal(h.c.timerRun.running, true); assert.equal(h.c.timerRemainingMs(), 60000);
    assert.equal(h.c.timerRun.endsAt, 71000);
  });
}
for (const wait of ['gameover', 'credits']) {
  test(`S18-06: hide preserves an inherited running clock under ${wait}`, () => {
    const h = fixture(wait); h.c.pauseTimerForAppHide(); h.time(11000);
    assert.equal(h.c.timerRun.running, true); assert.equal(h.c.timerRemainingMs(), 50000);
  });
}

// GameFrame_HideNotify 0x3d768 calls TimerPause(1) 0x3d0cc without touching _iKeyCode 0x8bdf0.
test('S21-V01: app hide preserves admitted room keys across its timer pause', () => {
  const h = fixture(), c = h.c;
  c.pendingNativeMenuOpen = { session: c.session, request: 1, timer: c.timerRun, tab: 1 };
  c.pendingNativeQuickSave = { session: c.session, token: 1, timer: c.timerRun, mapId: 17 };
  c.pauseTimerForAppHide();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
  assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
});

test('S21-27: every native mini has the same app gas policy', () => {
  for (let id = 0; id <= 6; id += 1) {
    const ctl = createMiniGameController(new MiniGameSession({ id }), {
      nativeKeyRender: id !== 1, nativeDryerInput: id === 1, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    });
    assert.equal(ctl.nativeAppTimer, true, `mini ${id}`); ctl.destroy();
  }
});

// GameFrame_drawTimer0x3d660/0x3d688 samples digits then expiry separately.
for (const [digits, expiry, fire] of [[1, 0, true], [-1, 1, false]]) {
  test(`S18-13: displayed ${digits}ms, second sample ${expiry}ms`, () => {
    const h = fixture(), c = h.c;
    const receipt = { session: c.session, request: 1, timer: c.timerRun,
      mapId: 17, remainingMs: digits, expiryRemainingMs: expiry, consumed: false };
    assert.equal(c.finishNativeRoomTimerPaint(receipt), fire);
    assert.equal(h.fired.length, fire ? 1 : 0);
  });
}

// The entered GameFrame_Render0x3daf0..0x3db0c finishes drawTimer even
// after Cursor_doingOkKey0x30a20 installs EventMgr and0x30a44 pauses gas.
test('S18-23: the entered room tail survives the cursor installing an event', () => {
  const h = fixture('dialogue'), c = h.c, identity = {};
  const old = { ...c.timerRun, nativeIdentity: identity };
  c.timerRun = { ...old, running: false, remainingMs: 0, expiredWhilePaused: true };
  const receipt = { session: c.session, request: 1, timer: old,
    mapId: 17, remainingMs: -1, expiryRemainingMs: -1, nativeFrameTail: true };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true);
  assert.deepEqual(h.fired, ['C11']);
});

test('S18-23: actual VM sets110 and disarms even when C11 finds an active script', () => {
  const s = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] } });
  s.game.timer = { minutes: 1, running: true }; s.wait = 'dialogue';
  // EventMgr_checkEvent0x392e4..f4 refuses an occupied _curScrToken;
  // drawTimer0x3d620..64c has already set110/TimerOff before that call.
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(getSwitchEvent(s.game, 110), 1);
  assert.deepEqual(s.game.timer, { minutes: 0, running: false });
  assert.equal(s.wait, 'dialogue');
});

// QuikSave_Render0x5b948..954: first saving pass, GameFrame_Render
// including its timer tail, then the notice. An expired tail installs
// EventMgr and therefore prevents QuikSave's second saving pass.
test('S18-16: quicksave cannot suppress expiry or retain a later write owner', () => {
  const h = fixture(), c = h.c;
  c.quickSaveState = { nativePack1: true }; c.quickSaveGen = 4;
  c.quickSaveOwnsInput = () => true;
  const receipt = { session: c.session, request: 1, timer: c.timerRun,
    mapId: 17, remainingMs: -1, expiryRemainingMs: -1, nativeFrameTail: true };
  assert.equal(c.finishNativeRoomTimerPaint(receipt), true);
  assert.equal(c.quickSaveState, null); assert.equal(c.quickSaveGen, 5);
  assert.deepEqual(h.fired, ['C11']);
});

test('S18-13: mini timer eligibility also uses the independent expiry sample', () => {
  const h = fixture(), c = h.c;
  c.session.snapshot = () => ({ wait: 'minigame', mapId: 17, pendingRequest: { type: 'minigame', id: 0 } });
  const owner = { sessionRef: c.session, token: 1, timer: c.timerRun, miniSession: {}, id: 0, mounted: true };
  c.mg = { id: 0, timerPaintOwner: owner, session: owner.miniSession, controller: { active: true } };
  const strip = { width: 107, height: 11 }; c.minigameTimerStrip = () => strip;
  const real = createRop1HostContext(c);
  real.gate = { isCurrent: t => t === 1 };
  // The lane compares receipt.strip against its decoded-strip state cell and
  // owner.timer against the live timerRun identity; install both on the
  // second context (boot may have replaced them during stack install).
  real.timerRun = owner.timer;
  try { real.state.minigame.mgTimerStripDecoded = strip; } catch { /* frozen bucket */ }
  const receipt = { session: owner.miniSession, snapshot: { id: 0 }, strip,
    remainingMs: 1, expiryRemainingMs: 0, stripReady: true };
  assert.equal(real.miniTimerPaintIsCurrent(owner, receipt), true);
  receipt.remainingMs = -1; receipt.expiryRemainingMs = 1;
  assert.equal(real.miniTimerPaintIsCurrent(owner, receipt), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-hide-show-clock-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-hide-show-clock-order", async () => {
// S18-V01: Room app hide/show samples playtime before gas, and Show resumes
// playtime before gas with no extra pre-owner scheduling read.
// Native GameFrame_HideNotify 0x3d768: audio pause at 0x3d76c precedes
// PlaytimePause(1) at 0x3d774 then TimerPause(1) at 0x3d780.
// GameFrame_ShowNotify 0x3d748: audio resume at 0x3d750 precedes
// PlaytimePause(0) at 0x3d758 then TimerPause(0) at 0x3d764.
// MainFrame_ShowNotify 0x4e260 calls the owner before MyTimer_setTimer
// at 0x4e264. MC_knlSetTimer samples once at 0x62104 and stores now+30 at 0x62128.

function fixture(overrides = {}) {
  let wall = 1000;
  const clockLog = [];
  const eventLog = [];
  const docListeners = {};
  const docStub = {
    hidden: false,
    addEventListener(type, fn) {
      (docListeners[type] ??= []).push(fn);
    },
    removeEventListener() {},
  };
  const winStub = { addEventListener() {}, removeEventListener() {} };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = docStub;
  const frameLoop = Object.assign(() => {}, {
    nativeTimer: { epoch: 0, deadline: null, period: 55, busy: false },
  });
  const pack1Delivery = overrides.pack1FrameDelivery !== undefined
    ? overrides.pack1FrameDelivery
    : createBusyFrame();
  const audioOwnerFixture = {
    snapshot: () => ({ ok: true, pending: false, nativeRoomKey: 'bgm:1' }),
    pauseBgm() {
      eventLog.push({ type: 'audioPause', val: wall });
      return 'paused';
    },
    deferBgmToRender() {
      eventLog.push({ type: 'audioResume', val: wall });
      return 'deferred';
    },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1,
    session: { gamePack: { id: 1 },
      snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null,
    Date: {
      now: () => {
        clockLog.push(wall);
        eventLog.push({ type: 'clock', val: wall });
        return wall;
      },
    },
    // Approved ROP1-B66/B70 (S18-02, S18-08): the pack-1 playtime and frame
    // scheduling samples read gameTouchClock; keep it on the same test clock.
    gameTouchClock: () => {
      clockLog.push(wall);
      eventLog.push({ type: 'clock', val: wall });
      return wall;
    },
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000,
      bankedElapsedMs: 0 },
    timerExpired: false,
    lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    gameTickMs: 55, lastTick: 1000,
    appHidden: false,
    pack1FrameDelivery: pack1Delivery,
    frameLoop,
    performance: { now: () => wall },
    canvas: canvasStub,
    doc: docStub, win: winStub,
    runtime: { document: docStub, window: winStub },
    document: docStub,
    audioOwner: audioOwnerFixture,
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
    },
    isOptionsAudioHeld: () => false,
    pack1MinigameTrackKey: () => 'bgm:1',
    desiredTrackKey: () => 'bgm:1',
    gate: { isCurrent: token => token === 1 },
    window: { addEventListener() {} },
    shouldSkipVisibleBlurForFocusLoss: () => false,
    pack1HostBoundary: null,
    rankingOverlay: null,
    lastPanelSig: null,
    titleMenu: null,
    charSelOwnsPoint: () => false,
    terminalCredits: null,
    menuPaintIdentity: { seq: 0 },
    ...overrides,
  });
  // Lanes resolve delivery/audio/loop runtime-first; mirror the fixture
  // seams there (boot installed its own during stack install).
  c.gate = { isCurrent: token => token === 1 };
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.pack1FrameDelivery = pack1Delivery; } catch { /* frozen bucket */ }
    try { bucket.audioOwner = audioOwnerFixture; } catch { /* frozen bucket */ }
    try { bucket.frameLoop = frameLoop; } catch { /* frozen bucket */ }
  }
  return { c, setWall(v) { wall = v; }, clockLog, eventLog, docListeners, frameLoop, pack1Delivery };
}

// With successive Date.now calls T+1000 and T+1001, the native HideNotify
// banks playtime at sample1 (T+1000), then gas at sample2 (T+1001).
// The port must do the same: playtime samples before gas.
test('S18-V01: hide samples playtime before gas', () => {
  const { c, clockLog } = fixture();
  let callIdx = 0;
  const samples = [61000, 61001];
  c.Date = { now: () => { const v = samples[Math.min(callIdx++, samples.length - 1)]; clockLog.push(v); return v; } };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  c.pauseTimerForAppHide();
  assert.equal(c.retainedNativePlaytimePaused, true);
  // playtimeMs should bank using the first clock read (61000)
  assert.equal(c.playtimeMs, 60000, 'playtime banks from tick 1000 to 61000');
  assert.equal(c.lastPlaytimeTick, 61000, 'playtime anchor is first sample');
  assert.equal(c.timerRun.running, false, 'gas is paused');
  // Gas used the later sample, so its remainder differs by 1ms from if
  // it had been sampled first.
  assert.equal(c.timerRun.remainingMs, 539999, 'gas banks with its own later sample');
});

// Show: native order is playtime resume, then gas resume, then scheduler.
test('S18-V01: show resumes playtime before gas', () => {
  const { c } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 5000;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  const samples = [70000, 70001, 70002];
  c.Date = { now: () => samples[Math.min(callIdx++, samples.length - 1)] };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  c.resumeTimerAfterAppShow();
  // Playtime should resume first (using the first sample)
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 70000, 'playtime anchor is the first sample');
  // Gas should resume second (using the second sample)
  assert.equal(c.timerRun.running, true, 'gas is resumed');
  assert.equal(c.timerRun.endsAt, 70001 + 540000, 'gas deadline uses the second sample');
});

// The consolidated scheduling transaction takes exactly one sample after
// owner clocks, updating both legacy lastTick and nativeTimer.deadline to now+30.
test('S18-V01: consolidated frame scheduling transaction sets deadline T+7032', () => {
  const { c, frameLoop, clockLog } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  const samples = [70000, 70001, 70002];
  c.Date = {
    now: () => {
      const v = samples[Math.min(callIdx++, samples.length - 1)];
      clockLog.push(v);
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  c.resumeTimerAfterAppShow();
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'exactly 3 samples: playtime resume, gas resume, frame scheduling');
  assert.equal(frameLoop.nativeTimer.deadline, 70002 + 30,
    'nativeTimer.deadline is exactly now+30 (MC_knlSetTimer 0x62128)');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B76 (S19-09) / ROP1-B79 (S21-02): Show retains owner-selected speed (gameTickMs = 55) instead of hardcoding 50ms (20fps).
  assert.equal(frameLoop.nativeTimer.period, c.gameTickMs, 'Show retains owner-selected period (ROP1-B19)');
  assert.equal(frameLoop.nativeTimer.period, 55, 'ROP1-B68 / ROP1-B76 / ROP1-B79 Show preserves the selected gameplay period');
  assert.equal(c.lastTick, 70002 + 30 - c.gameTickMs,
    'legacy lastTick consolidated from the exact same sample');
});

// Scheduler sample 0 must not trigger a 4th sample via timestamp truthiness;
// presence check must consume the zero-valued marker and retain deadline 30.
test('S18-V01: scheduler sample 0 consumes zero-valued marker without extra read', () => {
  const { c, frameLoop, clockLog, pack1Delivery } = fixture();
  c.retainedNativePlaytimePaused = true;
  c.timerRun = { running: false, minutes: 10, endsAt: 0, remainingMs: 540000,
    bankedElapsedMs: 60000 };
  c.pendingAppTimerResume = {
    session: c.session, request: 1, timer: c.timerRun, wasRunning: true,
    roomOwner: true, mini: null,
  };
  let callIdx = 0;
  // All reads return 0; a redundant 4th read would return 1
  const samples = [0, 0, 0, 1];
  c.Date = {
    now: () => {
      const v = samples[Math.min(callIdx++, samples.length - 1)];
      clockLog.push(v);
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  c.resumeTimerAfterAppShow();
  assert.equal(frameLoop.nativeTimer.scheduledShowTick, 0, 'zero-valued marker set by resume');
  assert.equal(frameLoop.nativeTimer.epoch, 1, 'epoch incremented once');
  assert.equal(frameLoop.nativeTimer.deadline, 30, 'deadline set to 0+30');

  // Second listener runs onAppVisible
  c.appHidden = true;
  c.onAppVisible();

  assert.equal(frameLoop.nativeTimer.scheduledShowTick, 0, 'zero marker remains before retry');
  assert.equal(c.appHidden, true, 'appHidden remains true before retry');
  pack1Delivery.retry();

  assert.deepEqual(clockLog, [0, 0, 0], 'sample 0 does not trigger a 4th clock read');
  assert.equal(frameLoop.nativeTimer.epoch, 1, 'epoch not incremented again');
  assert.equal(frameLoop.nativeTimer.deadline, 30, 'deadline remains native 30, not 31');
  assert.equal(frameLoop.nativeTimer.scheduledShowTick, undefined, 'zero marker is consumed');
});

// GameFrame_ShowNotify 0x3d758 unpauses the room even when hide found the flag
// already set. A menu that paused playtime first is not the room owner, so
// hide/show must leave that pause in place.
test('Approved ROP1-B77 (S19-10): a menu pause stays paused across hide and show', () => {
  const { c } = fixture();
  c.nativeMenu = { isOpen: () => true };
  c.retainedNativePlaytimePaused = true;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 5000;
  c.pauseTimerForAppHide();
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, false);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 5000);
  assert.equal(c.retainedNativePlaytimeAnchor, 1000);
});

// A destroyed minigame used to return before the playtime un-pause and leave
// the hide's pause stuck. Playtime resumes first; the gas clock stays paused.
test('Approved ROP1-B77 (S19-10): a destroyed mini still resumes the playtime this hide paused', () => {
  const { c, setWall } = fixture();
  c.session.snapshot = () => ({ wait: 'minigame', mapId: 17 });
  c.lastSnap = { wait: 'minigame', mapId: 17 };
  c.mg = { controller: { nativeAppTimer: true, destroyed: false, finished: false, session: {} } };
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 0;
  setWall(3000);
  c.pauseTimerForAppHide();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, true);
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  c.mg.controller.destroyed = true;
  setWall(8000);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.lastPlaytimeTick, 8000);
  // Approved ROP1-B121 (S21-V02, round 10): active-phase minigame Hide paused the armed gas timer, and a destroyed mini on Show returns before resuming gas.
  assert.equal(c.timerRun.running, false, 'Approved ROP1-B121 (S21-V02): destroyed mini leaves its hide-paused gas clock paused');
});

// Session or request mismatch returns before PlaytimePause(0). A hide that
// paused a non-room owner must stay paused when Show belongs to another session.
test('Approved ROP1-B77 (S19-10): another session does not resume playtime this hide paused', () => {
  const { c, setWall } = fixture();
  c.session.snapshot = () => ({ wait: 'dialogue', mapId: 17 });
  c.lastSnap = { wait: 'dialogue', mapId: 17 };
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 1000;
  c.playtimeMs = 0;
  setWall(3000);
  c.pauseTimerForAppHide();
  assert.equal(c.pendingAppTimerResume.pausedPlaytime, true);
  assert.equal(c.pendingAppTimerResume.roomOwner, false);
  assert.equal(c.playtimeMs, 2000);
  c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: 'dialogue', mapId: 17 }) };
  setWall(8000);
  c.resumeTimerAfterAppShow();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.retainedNativePlaytimeAnchor, 1000);
  assert.equal(c.playtimeMs, 2000);
});

// Running both installed visibilitychange listeners in source registration
// order results in exactly 3 clock samples and nativeTimer.deadline = T+7032.
// Audio pause/resume precedes clock effects in the installed path.
test('S18-V01: both installed visibilitychange listeners consolidate scheduling and strictly order audio before clocks', () => {
  const { c, frameLoop, clockLog, eventLog, docListeners, pack1Delivery } = fixture();
  // The modular chrome lane installs one consolidated visibilitychange
  // listener that drives both legacy owners in registration order.
  const listeners = docListeners.visibilitychange;
  assert.equal(listeners?.length, 1, 'consolidated lifecycle listener installed');

  // Hide
  c.document.hidden = true;
  let callIdx = 0;
  const hideSamples = [61000, 61001];
  c.Date = {
    now: () => {
      const v = hideSamples[Math.min(callIdx++, hideSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  for (const fn of listeners) fn();

  // Audio pause must strictly precede clock reads (GameFrame_HideNotify 0x3d76c precedes 0x3d774/0x3d780)
  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const firstHideClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(pauseIdx >= 0, 'audioPause was logged');
  assert.ok(firstHideClockIdx >= 0, 'clock was sampled');
  assert.ok(pauseIdx < firstHideClockIdx, 'audio pause must strictly precede clock reads on hide');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);

  // Show
  c.document.hidden = false;
  clockLog.length = 0;
  eventLog.length = 0;
  callIdx = 0;
  const showSamples = [70000, 70001, 70002, 70003]; // 70003 must NOT be sampled!
  c.Date = {
    now: () => {
      const v = showSamples[Math.min(callIdx++, showSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  for (const fn of listeners) fn();

  // Show remains pending before the next draw
  assert.equal(eventLog.length, 0, 'Show remains pending before next draw');
  assert.equal(c.retainedNativePlaytimePaused, true);
  pack1Delivery.retry();

  // Audio resume must strictly precede clock reads (GameFrame_ShowNotify 0x3d750 precedes 0x3d758/0x3d764)
  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  const firstShowClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(resumeIdx >= 0, 'audioResume was logged');
  assert.ok(firstShowClockIdx >= 0, 'clock was sampled');
  assert.ok(resumeIdx < firstShowClockIdx, 'audio resume must strictly precede clock reads on show');
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 70000, 'playtime anchor is sample 1');
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 70001 + c.timerRun.remainingMs, 'gas deadline uses sample 2');

  // Frame scheduling consolidated into sample 3: T+7002 + 30 = T+7032
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'both listeners taken together yield exactly 3 samples, never 4');
  assert.equal(frameLoop.nativeTimer.deadline, 70032,
    'frameLoop.nativeTimer.deadline is T+7032, not T+7033');
});

// Busy frame FIFO queues lifecycle notifications and delivers them upon finish(),
// preserving the strict audio-before-clock order and 3-sample consolidated schedule.
test('S18-V01: busy frame FIFO delays lifecycle delivery and preserves strict audio-before-clock order', () => {
  const { c, frameLoop, clockLog, eventLog, docListeners, pack1Delivery } = fixture();

  const listeners = docListeners.visibilitychange;
  assert.equal(listeners?.length, 1, 'consolidated lifecycle listener installed');

  // Begin a busy frame: FIFO should hold all notifications until finish()
  const busyToken = pack1Delivery.begin();
  assert.equal(pack1Delivery.busy, true, 'frame is busy');

  // Hide while busy
  c.document.hidden = true;
  let callIdx = 0;
  const hideSamples = [61000, 61001];
  c.Date = {
    now: () => {
      const v = hideSamples[Math.min(callIdx++, hideSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  for (const fn of listeners) fn();

  // GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c strictly before
  // PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780, so the busy-frame
  // Hide silences audio at the request (before clocks bank), and delivered
  // HideNotify never pauses a second time.
  assert.equal(eventLog.filter(e => e.type === 'audioPause').length, 1, 'audio silenced at Hide request');
  assert.equal(c.retainedNativePlaytimePaused, true, 'playtime banked at Hide request');
  assert.equal(c.timerRun.running, false, 'gas banked at Hide request');
  const earlyPauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const earlyClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(earlyPauseIdx >= 0 && earlyClockIdx >= 0 && earlyPauseIdx < earlyClockIdx,
    'audio pause precedes clock reads at the Hide request');

  // Finish busy frame: FIFO drains and executes hide
  pack1Delivery.finish(busyToken);
  assert.equal(pack1Delivery.busy, false, 'frame is no longer busy');

  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  const firstHideClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(pauseIdx >= 0 && firstHideClockIdx >= 0 && pauseIdx < firstHideClockIdx,
    'SM_StopSound 0x3d76c strictly precedes PlaytimePause 0x3d774 / TimerPause 0x3d780');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);

  // Begin another busy frame and trigger show
  const busyToken2 = pack1Delivery.begin();
  c.document.hidden = false;
  clockLog.length = 0;
  eventLog.length = 0;
  callIdx = 0;
  const showSamples = [70000, 70001, 70002, 70003];
  c.Date = {
    now: () => {
      const v = showSamples[Math.min(callIdx++, showSamples.length - 1)];
      clockLog.push(v);
      eventLog.push({ type: 'clock', val: v });
      return v;
    },
  };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  for (const fn of listeners) fn();

  assert.equal(eventLog.length, 0, 'show callbacks delayed while frame is busy');

  // Finish frame: FIFO drains hide; show remains pending until retry
  pack1Delivery.finish(busyToken2);
  assert.equal(pack1Delivery.busy, false);
  assert.equal(eventLog.length, 0, 'show remains pending before retry');
  assert.equal(pack1Delivery.guestPaused, true, 'guest remains paused until retry');

  pack1Delivery.retry();

  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  const firstShowClockIdx = eventLog.findIndex(e => e.type === 'clock');
  assert.ok(resumeIdx >= 0 && firstShowClockIdx >= 0 && resumeIdx < firstShowClockIdx,
    'FIFO delivery strictly orders audio resume before clock resume');
  assert.deepEqual(clockLog, [70000, 70001, 70002],
    'FIFO delivery consolidated into exactly 3 clock samples');
  assert.equal(frameLoop.nativeTimer.deadline, 70032,
    'deadline is T+7032');
});

// S18-UNREL: non-Pack-1 shared branches preserve the original order:
// clock freeze precedes audio pause on hide, and clock resume precedes
// audio resume on show.
test('S18-UNREL: non-Pack-1 preserves clock-freeze before audio pause on hide', () => {
  let wall = 60000;
  const eventLog = [];
  const docListeners = {};
  const docStub = { hidden: false, addEventListener: (t, fn) => (docListeners[t] ??= []).push(fn), removeEventListener() {} };
  const winStub = { addEventListener() {}, removeEventListener() {} };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = docStub;
  const audioOwnerFixture = {
    snapshot: () => ({ ok: true, pending: false }),
    pauseBgm() {
      eventLog.push({ type: 'audioPause', val: wall });
      wall += 5; // audio pause takes 5ms
      return 'paused';
    },
    deferBgmToRender() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7;
      return 'deferred';
    },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 2 }, screen: 'game', request: 1,
    session: { gamePack: { id: 2 }, snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: () => true,
    Date: { now: () => { eventLog.push({ type: 'clock', val: wall }); return wall; } },
    performance: { now: () => wall },
    timerRun: { running: true, minutes: 10, endsAt: 600000, remainingMs: 540000, bankedElapsedMs: 60000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    gameTickMs: 55, lastTick: 1000, appHidden: false,
    canvas: canvasStub,
    doc: docStub, win: winStub,
    runtime: { document: docStub, window: winStub },
    document: docStub,
    audioOwner: audioOwnerFixture,
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7;
    },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:1',
    window: winStub,
  });
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = audioOwnerFixture; } catch { /* frozen bucket */ }
  }

  c.document.hidden = true;
  docListeners.visibilitychange[0]();

  const clockIdx = eventLog.findIndex(e => e.type === 'clock');
  const pauseIdx = eventLog.findIndex(e => e.type === 'audioPause');
  assert.ok(clockIdx >= 0 && pauseIdx >= 0 && clockIdx < pauseIdx,
    'non-Pack-1 clock freeze precedes audio pause on hide');
  assert.equal(c.timerRun.remainingMs, 540000,
    'gas retained at T=60000 before 5ms audio operation, not eroded to 539995ms');
});

test('S18-UNREL: non-Pack-1 preserves clock-resume before audio resume on show', () => {
  let wall = 70000;
  const eventLog = [];
  const docListeners = {};
  const docStub = { hidden: false, addEventListener: (t, fn) => (docListeners[t] ??= []).push(fn), removeEventListener() {} };
  const winStub = { addEventListener() {}, removeEventListener() {} };
  const canvasStub = makeStubCanvas();
  canvasStub.ownerDocument = docStub;
  const audioOwnerFixture = {
    snapshot: () => ({ ok: true, pending: false }),
    pauseBgm() {
      eventLog.push({ type: 'audioPause', val: wall });
      wall += 5;
      return 'paused';
    },
    deferBgmToRender() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7; // audio resume takes 7ms
      return 'deferred';
    },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 2 }, screen: 'game', request: 1,
    session: { gamePack: { id: 2 }, snapshot: () => ({ wait: null, mapId: 17 }) },
    lastSnap: { wait: null, mapId: 17 },
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isRoomIdle: () => true,
    Date: { now: () => { eventLog.push({ type: 'clock', val: wall }); return wall; } },
    performance: { now: () => wall },
    timerRun: { running: false, minutes: 10, endsAt: 0, remainingMs: 540000, bankedElapsedMs: 60000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    gameTickMs: 55, lastTick: 1000, appHidden: false,
    canvas: canvasStub,
    doc: docStub, win: winStub,
    runtime: { document: docStub, window: winStub },
    document: docStub,
    audioOwner: audioOwnerFixture,
    ensureTrack() {
      eventLog.push({ type: 'audioResume', val: wall });
      wall += 7;
    },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:1',
    window: winStub,
  });
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.audioOwner = audioOwnerFixture; } catch { /* frozen bucket */ }
  }
  // Hide first to set bgmHiddenLive
  c.document.hidden = true;
  docListeners.visibilitychange[0]();

  // Show
  eventLog.length = 0;
  wall = 70000;
  c.document.hidden = false;
  docListeners.visibilitychange[0]();

  const clockIdx = eventLog.findIndex(e => e.type === 'clock');
  const resumeIdx = eventLog.findIndex(e => e.type === 'audioResume');
  assert.ok(clockIdx >= 0 && resumeIdx >= 0 && clockIdx < resumeIdx,
    'non-Pack-1 clock resume precedes audio resume on show');
  assert.equal(c.timerRun.endsAt, 70000 + 540000,
    'gas endsAt computed at T=70000 before 7ms audio operation, not delayed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-inherited-sky.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-inherited-sky", async () => {
// Approved ROP1-B72 (S18-21): TitleFrame_Finalize0x5e1bc / GameOver_Finalize0x3e3f8
// only call SS_Free without clearing frame fields; port resets skyFrameREM2 to 0 on entry.
test('Approved ROP1-B72 (S18-21): happy-ending REM2 always starts at frame 0', () => {
  for (const retained of [0, 2, 7, 8, 40]) {
    const c = createNativeGameOver({ kind: 2, rec1MaxFrames: 8, initialSkyFrameREM2: retained });
    assert.equal(c.state.skyFrameREM2, 0);
    const first = c.step();
    assert.equal(first.display.skyFrameREM2, 0);
    assert.equal(c.state.skyFrameREM2, 1);
    assert.equal(c.state.skyFrameREM1, 0);
  }
});

test('unseeded and non-sky owners retain their previous initialization', () => {
  for (let kind = 0; kind < 4; kind += 1) {
    assert.equal(createNativeGameOver({ kind }).state.skyFrameREM2, 0);
    if (kind !== 2) assert.equal(createNativeGameOver({ kind, initialSkyFrameREM2: 7 }).state.skyFrameREM2, 0);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-input-clocks.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-input-clocks", async () => {
// GameFrame_KeyPressed0x3dc84 stores sampleA;0x3dc9c compares sampleB
// with the previous accepted down, then stores A into history at0x3dcd8.
test('S18-09: double tap uses the second clock read while hold/history retain the first', () => {
  const key = new NativeDirectionKeyState(); key.accept(-1, 9801); key.release();
  const samples = [10000, 10001]; key.accept(-1, () => samples.shift());
  assert.equal(key.currentDownTime, 10000); assert.equal(key.previousDownTime, 10000);
  assert.equal(key.pendingDouble, false); assert.equal(key.directionMove(10002).step, 6);
  // Approved ROP1-B88 (S05-01): a different raw key replaces the slot and samples both clocks (0x3dc84, 0x3dc9c).
  let reads = 0; assert.equal(key.accept(-4, () => { reads += 1; return 10003; }), true);
  assert.equal(reads, 2);
  assert.equal(key.currentRawKey, -4);
  assert.equal(key.currentDownTime, 10003);
});

// Approved ROP1-B71 (S18-10): Cursor_MoveAndCheck0x31a04..28 APK sampled twice and dropped
// the 500ms boundary frame (step 0); port samples once and keeps step 6 slow move.
for (const raw of [-1, -2, -3, -4]) test(`Approved ROP1-B71 (S18-10): direction ${raw} executes step 6 on 500ms crossing frame`, () => {
  const key = new NativeDirectionKeyState(); key.accept(raw, 10000);
  const samples = [10500, 10501], move = key.directionMove(() => samples.shift());
  assert.equal(move.step, 6); assert.equal(move.beforeMotion, null); assert.equal(move.afterMotion, null);
  assert.equal(key.fastMotionSet, false); assert.equal(key.currentRawKey, raw);
  const next = key.directionMove(10502); assert.equal(next.step, 9); assert.equal(next.beforeMotion, 2);
});

// Approved ROP1-B91 (S05-13): GameFrame_KeyProcess 0x3d9f0 only toggles the
// unread debug byte _bDrawCollision 0x8f5ac, so idle '#' no longer owns the slot.
test('S21-24: an idle hash reserves nothing and the following arrow is unaffected', () => {
  const input = new NativeCursorInput();
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', idle: true, choiceInputState: null,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null, queue: [], error: null }) },
    paused: false, halt: null, mg: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, skipEntryAllows: () => false,
    event: { preventDefault() {} }, unlockAudio() {}, mapped: { action: 'skip' },
    quickSaveOwnsInput: () => false, isRoomIdle: () => true, pendingNativeMenuOpen: null,
    currentNativeCursorOwner: () => ({ input }), Date: { now: () => 10001 },
  });
  // Drive the real production keydown handler with the phone '#' key.
  c.handleDocumentKeyDown({
    key: '#', code: 'Digit3', shiftKey: true, altKey: false, ctrlKey: false, metaKey: false,
    repeat: false, isComposing: false, defaultPrevented: false,
    target: { tagName: 'BODY' }, preventDefault() {}, stopImmediatePropagation() {},
  });
  assert.equal(input.key, null, 'the actual idle hash handler reserves nothing');
  assert.equal(input.directionKeys.currentRawKey, null);
  c.moveSessionCursor(1, 0, false, -4);
  assert.equal(input.directionKeys.currentRawKey, -4);
  assert.equal(input.key.kind, 'direction');
  assert.equal(input.key.nativeKey, -4);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-key-hide-show.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-key-hide-show", async () => {
function fixture() {
  let clock = 1000;
  const session = new GameSession({
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(0); session.drainEffects();
  session.nativeCursorInput = new NativeCursorInput();
  const nativeMenu = createNativeMenu(), paints = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, session, nativeMenu, screen: 'game', request: 1,
    gate: { isCurrent: token => token === c.request }, lastSnap: session.snapshot(),
    paused: false, halt: null, mg: null, secondary: null, appHidden: false,
    minimapController: { isOpen: () => false }, isRoomIdle, canSaveAt,
    frameErrorOwnsGameplay: () => false, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => c.quickSaveState !== null,
    currentNativeCursorOwner: () => ({ input: c.session.nativeCursorInput }),
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingAppTimerResume: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { seq: 0 }, QUICKSAVE_PHASE_SAVING_OPEN,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    playtimeMs: 0, lastPlaytimeTick: 1000, lastTick: 1000, lastMenuTick: 1000,
    lastQuickRetry: 0, gameTickMs: 55, gameFrame: 0,
    Date: { now: () => clock }, performance: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    processNativeTitleReturn: () => false, tickTimer() {}, processNativeCursorInput() {},
    serviceNativeMapBgm() {}, consumeNativeChoicePoint() {}, processEffects() {},
    dialogueKeyOf: () => null, lastDialogueKey: null, portraits: { reset() {} },
    syncPlacedBank() {}, lastMapId: 0, ensureTrack() {}, trackKeyFor() {},
    choiceOwner: null, armedCombineSlot: null, transferDraft: null,
    resetOverviewPresentation() {}, syncChrome() {}, hideFrameError() {}, stampQuickSavePaint() {},
    notify(error) { throw new Error(error); },
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
    renderGame: async () => { paints.push(clock); },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: token => token === c.request };
  // Lanes resolve nativeMenu runtime-first; mirror the fixture menu there.
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.nativeMenu = nativeMenu; } catch { /* frozen bucket */ }
  }
  // Hide/Show queue through the busy-frame delivery; retry() delivers them
  // immediately (the frame pump does the same on every rAF in production).
  for (const name of ['onAppVisible', 'onAppHidden']) {
    const real = c[name];
    if (typeof real !== 'function') continue;
    c[name] = (...args) => {
      const result = real(...args);
      (c.runtime?.pack1FrameDelivery ?? c.api?.pack1FrameDelivery)?.retry?.();
      return result;
    };
  }
  return { c, paints, time(value) { clock = value; },
    async frame(value) { clock = value; c.frameLoop(value); await settle(); } };
}

// GameFrame_HideNotify 0x3d768 and ShowNotify 0x3d748 only call audio,
// PlaytimePause and TimerPause 0x3d0cc; none clears _iKeyCode 0x8bdf0.
// The next KeyProcess consumes raw55 at 0x3d8f4..0x3d934 (overview tab1)
// or raw48 at 0x3da18..0x3da38 (QuikSave), after both lifecycle callbacks.
for (const kind of ['menu', 'quicksave']) {
  test(`S21-V01: admitted ${kind} survives Hide and Show until the next real Process`, async () => {
    const h = fixture(), c = h.c;
    if (kind === 'menu') assert.equal(c.openNativeMenu(1, { keyboard: true }), true);
    else await c.requestQuickSave({ keyboard: true });
    const admitted = c.timerRun;
    assert.equal(c.session.nativeCursorInput.key.nativeKey, kind === 'menu' ? 55 : 48);
    h.time(1050); c.onAppHidden();
    assert.notEqual(c.timerRun, admitted);
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRun.remainingMs, 59950);
    assert.equal(c.session.nativeCursorInput.key?.nativeKey, kind === 'menu' ? 55 : 48);
    if (kind === 'menu') assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
    else assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
    const hidden = c.timerRun;
    h.time(2000); c.onAppVisible();
    assert.notEqual(c.timerRun, hidden);
    assert.equal(c.timerRun.running, true);
    if (kind === 'menu') assert.equal(c.pendingNativeMenuOpen?.timer, c.timerRun);
    else assert.equal(c.pendingNativeQuickSave?.timer, c.timerRun);
    await h.frame(2020);
    assert.equal(c.gameFrame, 0, 'Show keeps its independent first-callback deadline');
    assert.equal(c.nativeMenu.isOpen(), false);
    assert.equal(c.quickSaveState, null);
    await h.frame(2021);
    assert.equal(c.gameFrame, 1);
    assert.deepEqual(h.paints, [2021]);
    if (kind === 'menu') {
      assert.equal(c.nativeMenu.isOpen(), true);
      assert.equal(c.nativeMenu.snapshot().tab, 1);
      assert.equal(c.quickSaveState, null);
    } else {
      assert.equal(c.nativeMenu.isOpen(), false);
      assert.equal(c.quickSaveState?.phase, QUICKSAVE_PHASE_SAVING_OPEN);
      assert.equal(c.quickSaveState?.remainingMs, 59929);
    }
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 59929);
    assert.equal(c.session.nativeCursorInput.key, null, 'KeyProcess consumes the key once');
  });
}

// GameFrame_KeyReleased 0x3d038..0x3d048 clears the slot; ShowNotify 0x3d748 never does.
// DEX lambda$queueKey$2 0x3cec8..0x3ced8 drops hidden UP. Approved ROP1-B81 clears only a
// held direction (GameFrame_IsDirectionKey 0x3c43c: -1..-4, 50, 52, 54, 56) at production Hide.
test('ROP1-B81: production Hide releases direction and Show requires a fresh press', async () => {
  for (const rawKey of [-4, 54]) {
    const h = fixture(), c = h.c, input = c.session.nativeCursorInput;
    c.moveSessionCursor(1, 0, false, rawKey === 54 ? 54 : null);
    assert.equal(input.directionKeys.currentRawKey, rawKey);
    assert.ok(input.directionMove(1050));
    h.time(1050); c.onAppHidden();
    assert.equal(input.key, null);
    assert.equal(input.directionKeys.currentRawKey, null);
    assert.equal(input.directionMove(1100), null);
    h.time(2000); c.onAppVisible(); await h.frame(2021);
    assert.equal(input.directionMove(2021), null);
    h.time(2022); c.moveSessionCursor(1, 0, false, rawKey === 54 ? 54 : null);
    assert.equal(input.directionKeys.currentRawKey, rawKey);
    assert.ok(input.directionMove(2022));
  }
});

// GameFrame_HideNotify 0x3d768 / ShowNotify 0x3d748 preserve non-direction _iKeyCode 0x8bdf0
// (GameFrame_KeyProcess 0x3d938..0x3d950 clears non-direction raw keys on consumption).
test('L23-INT-01: production Hide preserves non-direction room keys in NativeCursorInput', async () => {
  const h = fixture(), c = h.c, input = c.session.nativeCursorInput;
  assert.equal(input.queueKey({ kind: 'reset', nativeKey: 49, startedAt: 1000 }), true);
  h.time(1050); c.onAppHidden();
  assert.equal(input.directionKeys.currentRawKey, 49);
  assert.equal(input.key?.kind, 'reset');
  h.time(2000); c.onAppVisible();
  assert.equal(input.directionKeys.currentRawKey, 49);
  assert.deepEqual(input.takeKey(), { kind: 'reset', nativeKey: 49, startedAt: 1000 });
  assert.equal(input.directionKeys.currentRawKey, null);
});

for (const kind of ['menu', 'quicksave']) {
  test(`S21-V01: Show cannot resurrect a ${kind} admitted for a replaced timer`, async () => {
    const h = fixture(), c = h.c;
    if (kind === 'menu') c.openNativeMenu(1, { keyboard: true });
    else await c.requestQuickSave({ keyboard: true });
    c.timerRun = { ...c.timerRun };
    h.time(1050); c.onAppHidden(); h.time(2000); c.onAppVisible();
    await h.frame(2021);
    assert.equal(c.nativeMenu.isOpen(), false);
    assert.equal(c.quickSaveState, null);
    assert.equal(c.pendingNativeMenuOpen, null);
    assert.equal(c.pendingNativeQuickSave, null);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-load-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-load-timer", async () => {
function fixture({ remaining = 120000, pack = 1, asyncStrip = false } = {}) {
  let wall = 100000, strips = 0, resolveStrip, swaps = 0;
  // Seed a real checkpoint: the modular lane drives production loadGame
  // directly (no c seam), so the saved countdown arrives via storage.
  const seedMap = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const seedSession = new GameSession({
    mapsJson: { maps: [seedMap] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } }, gamePack: { id: pack },
    profile: { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] },
  });
  seedSession.loadMap(105);
  seedSession.drainEffects();
  const data = new Map();
  const storage = {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
  saveGame(storage, 'manual:0', seedSession, { fingerprint: 'test', timerRemainingMs: remaining, playtimeMs: 123 });
  const liveSession = { gamePack: { id: pack }, snapshot: () => ({ useData: [-1, -1, -1] }) };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', session: liveSession, request: 1, storage,
    Date: { now: () => wall },
    performance: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => wall,
    terminalBlocksSessionReplacement: () => false,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    currentProfile: () => ({}), nativeUseDataForSession: () => [],
    localStorage: {}, mapsJsonRaw: { maps: [seedMap] }, spritesJsonRaw: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
    characterData: { profileOfRow: () => 1, profileName: () => 'fixture profile' }, fingerprint: 'test',
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    playtimeMs: 0, lastPlaytimeTick: 0, retainedNativePlaytimeAnchor: 0, retainedNativePlaytimePaused: false,
    timerRun: { remainingMs: 0 }, timerExpired: false, mgTimerStripTask: null,
    gate: { isCurrent: token => token === c.request }, notify() {}, gameStep() {},
    swapSession(next) { swaps++; c.session = next; c.request++; },
    minigameTimerStrip() {
      strips++;
      if (asyncStrip) { c.mgTimerStripTask = new Promise(resolve => { resolveStrip = resolve; }); return null; }
      wall += 15; return {};
    },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: token => token === c.request };
  return { c, strips: () => strips, swaps: () => swaps, finish(ms = 15) { wall += ms; resolveStrip({}); } };
}

// GameData_LoadGame 0x3bdf8..fc reaches GameFrame_loadTimer 0x3d190;
// TimerOn 0x3d15c anchors before image load, TimerPause 0x3d110 banks it.
test('S18-04: positive saved countdown banks timer-strip setup before installing paused time', () => {
  assert.deepEqual(nativeS18('load_timer'), { reads: [100000,100015], images: ['i/_IMG_TN'], remaining: 119985, bank: 15 });
  const h = fixture(); h.c.loadFromSlot('manual:0');
  assert.equal(h.strips(),1); assert.equal(h.swaps(),1);
  assert.equal(h.c.timerRun.remainingMs,119985);
  assert.equal(h.c.timerRun.bankedElapsedMs,15);
  assert.equal(h.c.timerRun.running,false);
});

test('S18-04: browser image decode finishes before committing the paused timer', async () => {
  const h = fixture({ asyncStrip: true }); const loading = h.c.loadFromSlot('manual:0');
  assert.equal(h.swaps(),0); h.finish(); await loading;
  assert.equal(h.swaps(),1); assert.equal(h.c.timerRun.remainingMs,119985);
});

test('S18-04: depleted loads retain the armed limit; stale loads cannot replace a new owner', async () => {
  const exhausted = fixture({ remaining: 1 }); exhausted.c.loadFromSlot('manual:0');
  assert.equal(exhausted.c.timerRun.remainingMs,-14); assert.equal(exhausted.c.timerRun.minutes,1);
  const stale = fixture({ asyncStrip: true }); const loading = stale.c.loadFromSlot('manual:0');
  stale.c.request++; stale.finish(); await loading; assert.equal(stale.swaps(),0);
});

test('S18-04: disarmed timers and other packs keep their existing restore path', () => {
  for (const options of [{ remaining: 0 }, { pack: 2 }]) {
    const h = fixture(options); h.c.loadFromSlot('manual:0');
    assert.equal(h.strips(),0); assert.equal(h.swaps(),1);
    assert.equal(h.c.timerRun.remainingMs,options.remaining ?? 120000);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-lock-popup-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-lock-popup-repeat", async () => {
// MiniGame_Render 0x54f74..0x54ffc repeats before its popup gate at 0x55008;
// MiniGame_SetPop 0x53860 retains the hold. Keep this APK evidence even though
// approved ROP1-B04 deliberately freezes the port's digits and repeat counter.
for (const id of [4, 5]) {
  test(`ROP1-B04 evidence: APK ID${id} keeps repeating behind its failure popup`, () => {
    assert.deepEqual(nativeS18(id === 4 ? 'lock_popup' : 'lock_popup_5'), {
      popup: 3, frames: [
        { counter: 1, digit: 2 }, { counter: 2, digit: 2 },
        { counter: 3, digit: 2 }, { counter: 4, digit: 3 },
      ], release: -1,
    });
  });
}

test('ROP1-B04 evidence: APK ID4 repeats past the solved digits behind its success popup', () => {
  assert.deepEqual(nativeS18('lock_popup_success'), {
    popup: 2, frames: [
      { counter: 1, digit: 9 }, { counter: 2, digit: 9 },
      { counter: 3, digit: 9 }, { counter: 4, digit: 0 },
    ], release: -1,
  });
});

for (const id of [4, 5]) for (const direction of ['up', 'down']) {
  test(`ROP1-B04: ID${id} freezes a held ${direction} arrow during failure`, () => {
    let wall = 100000;
    const paints = [];
    const session = new MiniGameSession({ id });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      nativeKeyRender: true, now: () => wall,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
      onNativeLockPoint: () => ({ kind: direction }),
      onPaint: snapshot => { paints.push([...snapshot.digits]); },
    });
    const frame = () => { controller.step(); controller.repeatNativeLockAfterPaint(); };
    try {
      controller.queueNativeLockPoint({ x: 107, y: direction === 'up' ? 171 : 208 });
      frame();
      wall = 101001;
      frame();
      const digits = direction === 'up' ? [2, 0, 0] : [8, 0, 0];
      assert.deepEqual(session.digits, digits, 'the active hold repeats after 1000ms');
      assert.equal(controller._nativeLockCounter, 0);
      wall = 101002;
      controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
      for (let index = 0; index < 8; index++) {
        wall++;
        frame();
        assert.equal(session.popup, 3);
        assert.deepEqual(session.digits, digits, 'ROP1-B04 freezes digits from the first popup frame');
        assert.equal(controller._nativeLockCounter, 0, 'ROP1-B04 also freezes the repeat phase');
        assert.deepEqual(paints.at(-1), digits);
      }
      assert.throws(() => session.dispatch({ type: 'digit', dir: direction }), /requires interaction/);
      controller.releaseNativeLockPoint();
      for (let index = 0; index < 8; index++) { wall++; frame(); }
      assert.deepEqual(session.digits, digits);
      assert.equal(controller._nativeLockCounter, 0);
    } finally { controller.destroy(); }
  });
}

test('ROP1-B04: ID4 freezes the held arrow behind its success popup until acknowledgement', () => {
  let wall = 100000;
  const paints = [], exits = [];
  const session = new MiniGameSession({ id: 4 });
  session.dispatch({ type: 'confirm' });
  session.dispatch({ type: 'setDigits', digits: [7, 3, 1] });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => wall,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onNativeLockPoint: () => ({ kind: 'up' }),
    onPaint: snapshot => { paints.push([...snapshot.digits]); },
    onExit: result => { exits.push(result); },
  });
  const frame = () => { controller.step(); controller.repeatNativeLockAfterPaint(); };
  try {
    controller.queueNativeLockPoint({ x: 107, y: 171 });
    frame();
    wall = 101001;
    frame();
    assert.deepEqual(session.digits, [9, 3, 1]);
    assert.equal(controller._nativeLockCounter, 0);
    wall = 101002;
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    for (let index = 0; index < 8; index++) {
      wall++;
      frame();
      assert.equal(session.popup, 2);
      assert.deepEqual(session.digits, [9, 3, 1], 'ROP1-B04 preserves the solved combination');
      assert.equal(controller._nativeLockCounter, 0);
      assert.deepEqual(paints.at(-1), [9, 3, 1]);
      assert.equal(exits.length, 0);
    }
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    wall++;
    frame();
    assert.equal(exits.length, 1);
    assert.equal(exits[0].outcome, 'success');
    assert.deepEqual(session.digits, [9, 3, 1]);
  } finally { controller.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-menu-return-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-menu-return-playtime", async () => {
// S18-V02: Notebook return resumes playtime with one clock sample in
// GameFrame_Process. Native GMenuFrame_Finalize 0x3b140 tail-calls
// GameFrame_SetElementFunc without sampling playtime. The next
// GameFrame_Process 0x3dd60: TimerPause(0) at 0x3dde8 resumes gas,
// then PlaytimePause(0) at 0x3dddc resumes playtime using ONE
// MC_knlCurrentTime sample at 0x3d708.

function fixture(packId = 1) {
  let wall = 1000;
  const clockLog = [];
  const session = {
    gamePack: { id: packId },
    snapshot: () => ({ wait: null, mapId: 17, error: null, queue: [] }),
    nativeDialogueServiceCount: 0,
    nativeCursorInput: null,
    tick() { throw new Error('stop_after_process'); },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'game', request: 1, session,
    lastSnap: session.snapshot(),
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    Date: {
      now: () => {
        clockLog.push(wall);
        return wall;
      },
    },
    performance: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchors sample the
    // monotonic clock; keep it in step with the fixture's wall clock.
    gameTouchClock: () => {
      clockLog.push(wall);
      return wall;
    },
    isRoomIdle: snap => snap.wait === null && snap.error === null
      && Array.isArray(snap.queue) && snap.queue.length === 0,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 5000,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingCheckpointPlaytimeResume: null,
    pendingQuickSaveIsCurrent: () => false,
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    pauseWithBoundary() {},
    gate: { isCurrent: t => t === 1 },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: t => t === 1 };
  return {
    c,
    clockLog,
    setWall(v) { wall = v; },
    run() {
      try { c.gameStep(1); } catch (e) {
        if (e.message !== 'stop_after_process') throw e;
      }
    },
  };
}

// When menuReturnPending is true and retainedNativePlaytimePaused is true,
// exactly ONE Date.now() call should set both retainedNativePlaytimeAnchor
// and lastPlaytimeTick to 7000. Base took two calls and set both to 7001.
test('S18-V02: notebook return uses exactly one playtime sample (anchor=7000)', () => {
  const { c, run } = fixture();
  c.pendingRoomTimerResume = { session: c.session, request: 1, timer: c.timerRun, playtime: true };
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001, 7002];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'exactly one playtime read taken');
  assert.equal(c.retainedNativePlaytimePaused, false, 'playtime is resumed');
  assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'anchor is 7000 (first sample)');
  assert.equal(c.lastPlaytimeTick, 7000, 'lastPlaytimeTick is 7000 (same sample)');
  assert.equal(c.pendingRoomTimerResume, null, 'receipt consumed');
});

test('S18-V02: no millisecond lost between menu return and playtime resume', () => {
  const { c, run } = fixture();
  c.pendingRoomTimerResume = { session: c.session, request: 1, timer: c.timerRun, playtime: true };
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'single sample taken, preventing 1ms gap');
  assert.equal(c.retainedNativePlaytimeAnchor, 7000, 'anchor is 7000');
  assert.equal(c.lastPlaytimeTick, 7000, 'lastPlaytimeTick is 7000');
  assert.equal(c.retainedNativePlaytimePaused, false);
});

// Non-pack1 control: still uses the menuReturnPending path
test('S18-V02: non-pack1 control uses menuReturnPending path', () => {
  const { c, run } = fixture(2); // Pack 2
  c.retainedNativePlaytimePaused = true;
  c.pendingRoomTimerResume = { session: c.session, request: 1, timer: c.timerRun, playtime: true };
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  c.Date = {
    now: () => {
      clockReads++;
      return samples[Math.min(callIdx++, samples.length - 1)];
    },
  };
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  run();
  assert.equal(clockReads, 1, 'non-pack1 takes exactly one sample');
  assert.equal(c.lastPlaytimeTick, 7000, 'non-pack1 updates lastPlaytimeTick');
  assert.equal(c.pendingRoomTimerResume, null, 'receipt consumed');
});

// Unpaused control: non-paused pack 1 still gets its anchor
test('S18-V02: unpaused control still gets its anchor', () => {
  const { c, run } = fixture();
  c.retainedNativePlaytimePaused = false;
  c.pendingRoomTimerResume = { session: c.session, request: 1, timer: c.timerRun, playtime: true };
  let callIdx = 0;
  let clockReads = 0;
  const samples = [7000, 7001];
  // Approved ROP1-B70 (S18-08): pack-1 playtime resume samples gameTouchClock.
  c.gameTouchClock = () => {
    clockReads++;
    return samples[Math.min(callIdx++, samples.length - 1)];
  };
  run();
  assert.equal(clockReads, 1, 'unpaused playtime uses exactly one sample');
  assert.equal(c.lastPlaytimeTick, 7000, 'unpaused playtime uses the first sample');
  assert.equal(c.retainedNativePlaytimePaused, false);
});

// Whole Process sequence: GMenuFrame_Finalize 0x3b140 installs GameFrame without a playtime read.
// GameFrame_Process 0x3dd60: TimerPause(0) at 0x3dde8 resumes gas (sample 7000),
// then PlaytimePause(0) at 0x3dddc resumes playtime with ONE sample at 0x3d708 (sample 7001).
test('S18-V02: full gameStep executes gas resume at T+7000 then playtime resume at T+7001', () => {
  const clockLog = [];
  let callIdx = 0;
  const samples = [7000, 7001, 7002]; // 7002 must NOT be sampled!

  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ wait: null, mapId: 17, error: null, queue: [] }),
    nativeDialogueServiceCount: 0,
    nativeCursorInput: null,
    tick() { throw new Error('stop_after_process'); },
  };
  // Approved ROP1-B70 (S18-08) / ROP1-B122 (S18-02, round 11): the gas resume
  // and the pack-1 playtime resume both sample gameTouchClock.
  const sample = () => {
    const v = samples[Math.min(callIdx++, samples.length - 1)];
    clockLog.push(v);
    return v;
  };

  const timerRun = { running: false, minutes: 1, remainingMs: 60000, endsAt: 0 };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1,
    session,
    lastSnap: session.snapshot(),
    paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle: snap => snap.wait === null,
    Date: { now: sample },
    gameTouchClock: sample,
    timerRun,
    timerExpired: false,
    gameTickMs: 55, lastTick: 1000,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 5000,
    pendingRoomTimerResume: { session, request: 1, timer: timerRun, playtime: true },
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingQuickSaveIsCurrent: () => false,
    pendingCheckpointPlaytimeResume: null,
    loaderBoundaries: [],
    effects: [],
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    pauseWithBoundary() {},
    gate: { isCurrent: t => t === 1 },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: t => t === 1 };

  // Run gameStep: it resumes gas (resumeTimer at 0x3dde8), then resumes playtime (0x3dddc)
  try {
    c.gameStep(1);
  } catch (e) {
    if (e.message !== 'stop_after_process') throw e;
  }

  assert.equal(clockLog.length, 2, 'gameStep took exactly 2 clock reads (gas then playtime)');
  assert.equal(clockLog[0], 7000, 'gas resumed with sample 1 (T+7000)');
  assert.equal(clockLog[1], 7001, 'playtime resumed with sample 2 (T+7001)');
  assert.equal(c.timerRun.running, true, 'gas timer resumed');
  assert.equal(c.timerRun.endsAt, 7000 + 60000, 'gas endsAt is 7000 + 60000');
  assert.equal(c.retainedNativePlaytimePaused, false, 'playtime unpaused');
  assert.equal(c.retainedNativePlaytimeAnchor, 7001, 'playtime anchor is 7001');
  assert.equal(c.lastPlaytimeTick, 7001, 'lastPlaytimeTick is 7001');
  assert.equal(c.pendingRoomTimerResume, null, 'pendingRoomTimerResume consumed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-minimap-paint-completion.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-minimap-paint-completion", async () => {
function fixture() {
  let clock = 1000, completePaint;
  const paints = [];
  const session = new GameSession({
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(0); session.drainEffects();
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, session,
    lastSnap: session.snapshot(), lastTick: 1000, lastMenuTick: 1000, gameTickMs: 55,
    gameFrame: 0, lastQuickRetry: 0, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, quickSaveState: null,
    timerRun: { running: false, minutes: 0, remainingMs: 0 },
    paused: false, halt: null, appHidden: false, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, paintOwner: { busy: () => false },
    gate: { isCurrent: token => token === c.request }, requestAnimationFrame() {},
    Date: { now: () => clock }, performance: { now: () => clock }, gameTouchClock: () => clock,
    processNativeTitleReturn: () => false, pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null, tickTimer() {}, processNativeCursorInput() {},
    serviceNativeMapBgm() {}, consumeNativeChoicePoint() {}, processEffects() {},
    dialogueKeyOf: () => null, lastDialogueKey: null, portraits: { reset() {} },
    syncPlacedBank() {}, lastMapId: 0, ensureTrack() {}, trackKeyFor() {},
    pauseWithBoundary(error) { throw error; }, reportError(error) { throw error; },
    renderGame() { throw new Error('minimap owns this Render'); },
  });
  c.minimapController = c.createMinimapController({
    getSession: () => c.session, getSnapshot: s => s.snapshot(),
    getToken: () => c.request, isCurrent: token => token === c.request,
    buildPlan: () => ({ available: true }), timerRunning: () => false,
    isSceneBusy: () => false, onPauseTimer() {}, onResumeTimer() {},
    syncChrome() {}, focusClose() {}, focusGame() {}, repaintScene() {},
    notify(error) { throw new Error(error); },
    paint() {
      paints.push(clock);
      return new Promise(resolve => { completePaint = resolve; });
    },
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: token => token === c.request };
  // Lanes resolve the minimap controller runtime-first; mirror the fixture
  // controller there (boot installed its own during stack install).
  for (const bucket of [c.runtime, c.ports]) {
    if (!bucket) continue;
    try { bucket.minimapController = c.minimapController; } catch { /* frozen bucket */ }
  }
  return { c, paints, frame(time) { clock = time; c.frameLoop(time); },
    async complete(time) { clock = time; completePaint('painted'); await settle(); } };
}

// timerCB 0x56894..0x568d0 finishes Process/Render/flush/audio before
// MyTimer_setTimerAfterPaint 0x567dc..0x567ec applies max(30, period-elapsed).
// MIDASKernelManager::timerLoop 0x6913c..0x69224 requires now+10>deadline.
for (const entry of ['already open', 'opened by gameStep']) {
  test(`S18-01/S21-01/S06-05/S04-12: real minimap ${entry} waits for paint before rearming`, async () => {
    const h = fixture(), c = h.c;
    if (entry === 'already open') c.minimapController.open({ paint: false });
    else c.pendingNativeMenuOpen = {
      session: c.session, request: c.request, timer: c.timerRun, mapId: 0, kind: 'minimap',
    };
    h.frame(1055); await settle();
    assert.equal(c.minimapController.isOpen(), true);
    assert.deepEqual(h.paints, [1055]);
    assert.equal(c.gameFrame, 1);
    assert.equal(c.frameLoop.nativeTimer.busy, true, 'Render owns the timer until the actual paint settles');
    h.frame(1150); assert.equal(c.gameFrame, 1);
    await h.complete(1200);
    assert.equal(c.frameLoop.nativeTimer.busy, false);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1230);
    // S19-V01: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 clamped delay to 30 (due = armNow 1200 + 30 = 1230).
    // Approved ROP1-B266 (S18-01, round 25): the work-145 true floor arms pace 1230, so due-10 (1220) and due-9 (1221) both wait and the pace boundary admits.
    assert.equal(c.frameLoop.nativeTimer.paceDeadline, 1230, 'ROP1-B266: the true floor carries the pace boundary');
    h.frame(1200); h.frame(1221); await settle();
    assert.deepEqual(h.paints, [1055]);
    assert.equal(c.gameFrame, 1);
    h.frame(1230); await settle();
    assert.deepEqual(h.paints, [1055, 1230]);
    assert.equal(c.gameFrame, 2);
    await h.complete(1230);
    // The second minimap callback was admitted at the pace deadline 1230
    // (on-time start), so MyTimer_setTimerAfterPaint 0x56794..0x567e8
    // computes max(30, 55 - (1230 - 1230)) = 55 and MC_knlSetTimer 0x620cc
    // arms armNow 1230 + 55 = 1285.
    assert.equal(c.frameLoop.nativeTimer.deadline, 1285);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-notebook-zero-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-notebook-zero-save", async () => {
// GameFrame_KeyProcess 0x3d8f8 pauses before notebook entry at0x3d924.
// QuitMenu_Render 0x5bbe4 runs ProcessSave, then its notebook backdrop
// (0x3b07c ->0x3afe0) without a gas-expiry draw. SaveGame0x3bf64/70
// writes limit-bank as signed64; loadTimer0x3d190..1b0 ignores negatives.
test('S18-V02: ARM notebook saves an overdue signed remainder and reloads with a disabled clock', () => {
  assert.deepEqual(nativeS18R3('zero_notebook'), {
    order: ['notebook', 'save'], bank: 600001, saved: -1,
    savedHex: 'ffffffffffffffff', loadedLimit: 0, loadedBank: 0,
  });
});

const readJson = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}

function idle(session) {
  const effects = [];
  for (let i = 0; i < 2000; i++) {
    effects.push(...session.drainEffects());
    assert.equal(session.error, null);
    if (session.wait === null) return effects;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
}

test('S18-V02: real notebook save, title boundary and Continue retain map17 without rearming gas', async () => {
  let wall = 1000;
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  // Shipped map17 C0 takes its already-started gas branch with bit72 set;
  // re-entry runs F3, whose shipped bytes contain no timer-on instruction.
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17); idle(session);
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(10) });
  session.drainEffects();
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const menu = createNativeMenu();
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: token => token === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's18-zero-save', QUICK_SLOT, canSaveAt, saveGame, loadGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {}, notify() {},
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
    currentProfile: () => session.profile, nativeUseDataForSession: () => undefined,
    mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions, characterData: undefined,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    swapSession(next) { c.session = next; c.request++; }, gameStep() {},
  });
  c.startTimer(10, 1); wall = 601001;
  c.commitNativeMenuOpen(4, false, false);
  assert.equal(menu.confirm().effect, 'open-saves-fallback');
  c.secondary = { kind: 'quit', owner: {} };
  assert.equal(c.timerRun.paintRemainingMs, -1);
  assert.equal(c.timerRun.bankedElapsedMs, 600001);
  assert.equal(c.timerRun.expiredWhilePaused, true);
  await c.quitMenuSave();
  assert.equal(c.pendingNativeQuitSave, null, 'Approved ROP1-B73: quitMenuSave rejects save after expiry');
  assert.equal(data.size, 0);

  // When a saved slot has 0 remaining timer ms (e.g. from existing save or migration), loadFromSlot restores unarmed:
  saveGame(storage, QUICK_SLOT, c.session, { fingerprint: c.fingerprint, timerRemainingMs: 0 });
  assert.equal(peekSave(storage, QUICK_SLOT, { fingerprint: c.fingerprint }).envelope.checkpoint.timerRemainingMs, 0);
  menu.close(); c.secondary = null; c.screen = 'title'; c.stopTimer();
  await c.loadFromSlot(QUICK_SLOT);
  assert.equal(c.session.mapId, 17);
  assert.equal(getSwitchEvent(c.session.game, 72), 1);
  assert.equal(idle(c.session).some(effect => /timer/i.test(effect.type)), false);
  assert.equal(c.timerRun.minutes, 0); assert.equal(c.timerRun.remainingMs, 0);
  wall += 600000; c.resumeTimer();
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerExpired, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-popup-clock-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-popup-clock-order", async () => {
function popupHost(id, prepare = () => {}) {
  let wall = 0;
  const events = [], paints = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, timerRun: { minutes: 0 }, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    nativeMenu: { isOpen: () => false }, secondary: null, mg: null,
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
  });
  c.startTimer(1, 1); wall = 59995;
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' }); prepare(session); session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1,
    now: () => wall, scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    onTimerPause(paused) {
      if (paused) { events.push('bank'); c.pauseTimer(); }
      else c.resumeTimer();
    },
    onEffects(effects) {
      for (const e of effects) if (e.type === 'sound') {
        events.push(e.id === 0 ? 'sound' : `sound${e.id}`);
        wall += e.id === 0 ? 10 : 2;
      }
    },
    onPaint(snap) { paints.push({ popup: snap.popup, remaining: c.timerRemainingMs(true) }); },
  });
  return { c, session, controller, events, paints, wall: () => wall };
}

// MiniGame_SetPop 0x53890/94 banks TimerPause(1) before writing popup
// at0x538a8 and calling SM_PlayEff at0x538c8. Paused drawTimer at0x3d268
// reads that bank; successful sound work cannot spend the frozen remainder.
for (const popup of [2, 3]) test(`S18-V03: ARM popup${popup} banks before its successful sound`, () => {
  assert.deepEqual(nativeS18R3('popup_order', popup), {
    order: ['bank', 'sound'], popup, remaining: 5, wall: 60005,
  });
});

for (const id of [2, 4, 5, 6]) test(`S18-V03: ID${id} wrong answer keeps its pre-sound gas remainder`, () => {
  const h = popupHost(id);
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.equal(h.session.snapshot().popup, 3);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.equal(h.wall(), 60005);
    assert.deepEqual(h.paints.at(-1), { popup: 3, remaining: 5 });
    assert.equal(h.c.timerRun.expiredWhilePaused ?? false, false);
    assert.equal(h.session.peekResult(), null);
  } finally { h.controller.destroy(); }
});

test('S18-V03: a correct puzzle answer has the same pause-before-sound rule', () => {
  const h = popupHost(2, session => { session.board = [0, 1, 2, 3, 4, 5, 6, 7, 99]; });
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: 5 });
  } finally { h.controller.destroy(); }
});

// MiniGame_Process wall0x53ecc/ed0 and steam0x53e9c/ea4 both call SetPop(2).
for (const id of [0, 1]) test(`S18-V03: ID${id} Process success banks before popup sound`, () => {
  const native = nativeS18R3('popup_order', 2, id);
  assert.deepEqual(native, { order: ['bank', 'sound'], popup: 2, remaining: 5, wall: 60005 });
  const h = popupHost(id, session => {
    if (id === 0) session.counters.fill(15);
    else session.stages.fill(2);
  });
  try {
    h.controller.step();
    assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: native.remaining });
  } finally { h.controller.destroy(); }
});

// MiniGame_Render 0x54dbc runs KeyProc before Process at0x54ddc.
test('S18-V03: the last wall-hit effect still runs before Process banks the result popup', () => {
  const h = popupHost(0, session => { session.counters.fill(15); session.counters[0] = 14; });
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.deepEqual(h.events, ['sound8', 'bank', 'sound']);
    assert.equal(h.wall(), 60007);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: 3 });
  } finally { h.controller.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-post-paint-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-post-paint-audio", async () => {
// timerCB 0x568c4/0x568c8/0x568cc flushes, services BGM/effects, THEN
// MyTimer_setTimerAfterPaint 0x56780 samples completion. 0x56798..0x567e8
// subtracts the whole callback and clamps to 30; arm samples at 0x62104.
test('S18-V01: full ARM callback charges BGM and effect service before a separate arm sample', () => {
  assert.deepEqual(nativeS18R3('audio_frame', 100, 30, 7, 3, 2), {
    order: ['Process', 'Render', 'flush', 'BGM', 'effect'],
    reads: [1000, 1040, 1042], start: 1000, deadline: 1102,
  });
});

for (const owner of ['minigame', 'event', 'menu']) {
  test(`S18-V01: ${owner} charges successful retained-clip playback to the frame budget`, async () => {
    const native = nativeS18R3('audio_frame', 55, 0, 20);
    const h = audioFrameHost({ owner });
    await h.frame();
    assert.deepEqual(h.calls, ['Render', 'play']);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(h.c.frameLoop.nativeTimer.deadline, native.deadline);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1055);
    assert.deepEqual(h.time.reads.slice(-2), [1020, 1020]);
  });
}

test('S18-V01: expensive audio obeys the 30ms floor, without catching up', async () => {
  const h = audioFrameHost({ paintMs: 10, bgmMs: 40 });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 55, 10, 40).deadline);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1080);
  assert.equal(h.paints.length, 1);
});

test('S18-V01: a title completion still includes its paint work and uses the shared 30ms floor', async () => {
  const h = audioFrameHost({ owner: 'title', period: 50, paintMs: 35 });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, nativeS18R3('audio_frame', 50, 35, 0).deadline);
});

test('S18-V01: busy-frame notifications remain fenced through post-paint audio and rearming', async () => {
  const h = audioFrameHost({ owner: 'event', deferred: true });
  await h.frame();
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  let delivered;
  h.busyFrame.notify(true, () => { delivered = {
    wall: h.time.wall, deadline: h.c.frameLoop.nativeTimer.deadline, calls: [...h.calls],
  }; });
  assert.equal(delivered, undefined);
  await h.complete(1010);
  assert.deepEqual(delivered, { wall: 1030, deadline: 1060, calls: ['Render', 'play'] });
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});

test('S18-V01: other packs keep RAF cadence without running the pack-1 audio tail', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = audioFrameHost({ owner: 'event', pack });
    h.c.frameLoop(1000); await Promise.resolve();
    assert.deepEqual(h.calls, ['Render']);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1000);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-quicksave-clock-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-quicksave-clock-order", async () => {
// S18-R4-01: Quick-save pauses gas once and uses the frozen remainder for
// both the HUD and the checkpoint. Native GameFrame_KeyProcess 0x3da18:
// TimerPause(1) at 0x3da1c, PlaytimePause(1) at 0x3da24, QuikSave_OnMsgOpen
// at 0x3da28. TimerPause(1) 0x3d10c-0x3d128 samples MC_knlCurrentTime once
// and banks elapsed; getTimerLimit 0x3d09c reads limit-bank. SaveGame
// 0x3bf64-0x3bf70 serializes that same getTimerLimit return value.

function fixture() {
  let wall = 1000;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session: { gamePack: { id: 1 },
      snapshot: () => ({ wait: null, mapId: 17, cursorCameraTarget: null, error: null, queue: [] }) },
    QUICKSAVE_PHASE_SAVING_OPEN,
    QUICKSAVE_PHASE_SAVING_WRITE,
    QUICKSAVE_PHASE_DONE,
    QUICKSAVE_DONE_TEXT_ID,
    request: 1, paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false, quickSaveOwnsInput: () => false,
    canSaveAt: () => ({ ok: true }), isRoomIdle: () => true,
    Date: { now: () => wall },
    performance: { now: () => wall },
    // Approved ROP1-B70 (S18-08): the pack-1 playtime sample reads gameTouchClock.
    gameTouchClock: () => wall,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000,
      bankedElapsedMs: 0 },
    timerExpired: false,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    gate: { isCurrent: token => token === 1 },
    canvas: { setAttribute() {} }, hideFrameError() {}, syncChrome() {},
    lastPanelSig: null,
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = { isCurrent: token => token === 1 };
  return { c, setWall(v) { wall = v; } };
}

// The key assertion: with successive clock reads T+60000 and T+60001 (as in a
// normal millisecond-boundary crossing), both the paused timer and the saved
// checkpoint must hold the same remainder. Native uses one sample inside
// TimerPause; the port must not take a separate pre-pause sample.
test('S18-R4-01: quick-save uses the paused remainder, not a pre-pause read', () => {
  const { c, setWall } = fixture();
  // Timer was started at wall=1000 with 10min. At wall=61000, 60s elapsed.
  setWall(61000);
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true);
  // The paused timer's remainingMs (from pauseTimer's Date.now sample) must
  // equal the quickSaveState.remainingMs that will be serialized to the save.
  assert.equal(c.timerRun.running, false, 'gas must be paused');
  assert.equal(c.quickSaveState.remainingMs, c.timerRun.remainingMs,
    'saved remainder must match the frozen HUD/resume value');
});

test('S18-R4-01: millisecond crossing does not split the saved and paused remainder', () => {
  let callIndex = 0;
  const samples = [61000, 61001, 61002]; // successive close reads
  const { c } = fixture();
  c.Date = { now: () => samples[Math.min(callIndex++, samples.length - 1)] };
  c.gameTouchClock = c.Date.now;
  // Lanes sample through the runtime DI seams first; mirror the double there.
  try { c.runtime.dateNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.runtime.perfNow = c.Date.now; } catch { /* frozen bucket */ }
  try { c.performance = { now: c.Date.now }; } catch { /* sealed context */ }
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  c.processQuickSaveOpen(1, owner);
  // Both must be the same value, derived from the single pauseTimer read.
  assert.equal(c.quickSaveState.remainingMs, c.timerRun.remainingMs,
    'save and HUD use the same banked value even across a ms boundary');
});

// Native order: gas pause before playtime pause. After processQuickSaveOpen,
// retainedNativePlaytimePaused must be true and the accumulated interval must
// be banked into playtimeMs.
test('S18-R4-01: gas pauses before playtime in the quick-save open path', () => {
  const { c, setWall } = fixture();
  c.lastPlaytimeTick = 1000;
  setWall(61000);
  const owner = { session: c.session, token: 1, timer: c.timerRun,
    mapId: 17, gen: 0, keyboard: true };
  c.processQuickSaveOpen(1, owner);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 60000, 'playtime banked from lastPlaytimeTick to wall');
  assert.equal(c.timerRun.running, false, 'gas is paused');
  // The quickSaveState playtimeMs includes the just-banked interval
  assert.equal(c.quickSaveState.playtimeMs, 60000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-r24-p50-grid-clamp.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-r24-p50-grid-clamp", async () => {
// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRateMenu 0x56760 loads 20 fps and branches to
//   MyTimer_setFrameRate 0x566e8, which stores 1000/20 = 50 at [timer+8].
// - MyTimer_setTimerAfterPaint 0x56778 samples completion at 0x56780,
//   computes delay = period - (completion - start) at 0x56794..0x567a8,
//   clamps delay < 30 to 30 at 0x567dc..0x567e8 and arms MC_knlSetTimer
//   (0x567d0; due = armNow + delay, 0x62104/0x62128).
// - MIDASKernelManager::timerLoop 0x690ec admits a due timer when
//   now + 10 > due (0x6913c adds 10; 0x69144/0x69214/0x69220 are strict).
//
// Approved ROP1-B133 keeps period-50 owners on an absolute 50 ms boundary
// grid on every display. A late grid callback can have boundary-corrected
// rawDelay < 30 while its own period - work is still >= 30 (the native floor
// is not what limits it): the next boundary, not completion + 30, is the
// re-arm target, it is not marked as a floor deadline (no timerLoop early
// window) and the grid is not restarted at an early start.
//
// S18-01 (round 24): at the base the clamped re-arm armed completion + 30,
// marked floorDeadline, was admitted up to 10 ms early and restarted the
// grid from that early start. 20 fps owners then ran at 20.6-22.2 fps on
// 72/75/144/165 Hz displays with 14-20 ms callbacks.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createPaceHost({ workMs }) {
  let clock = 0;
  const titleStamps = [];
  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'title',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    splash: null,
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => false,
      open() { return true; },
      close() { return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    splashOwnerTick: () => 'painted',
    drawTitle: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      titleStamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
    renderGame: () => Promise.resolve('painted'),
  });
  // Boot installs its own gate during stack install; restore the fixture gate.
  c.gate = {
    next: 1,
    issue() { this.next += 1; return this.next; },
    isCurrent: token => token === c.request,
  };

  return {
    c,
    titleStamps,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

// Drive the real frameLoop on an ideal rAF lattice and collect every delivered
// title callback with the deadline that MyTimer_setTimerAfterPaint's port armed.
async function measureCadence({ hz, workMs, frames = 240, warmup = 40 }) {
  const h = createPaceHost({ workMs });
  const anchor = 1000;
  h.c.lastTick = anchor;
  h.c.frameLoop.nativeTimer = { period: 50, deadline: anchor + 50, busy: false, epoch: 0 };
  const interval = 1000 / hz;
  let k = Math.floor((anchor + 50) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 10000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.titleStamps.length;
      await h.poll(t);
      if (h.titleStamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        delivered.push({
          stamp: h.titleStamps.at(-1),
          deadline: timer.deadline,
          floor: timer.floorDeadline === timer.deadline,
          grid: timer.gridDeadline === timer.deadline,
        });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `${hz} Hz work=${workMs}: expected ${frames} delivered frames`);
  const tail = delivered.slice(warmup);
  const intervals = [];
  for (let i = 1; i < tail.length; i += 1) intervals.push(tail[i].stamp - tail[i - 1].stamp);
  const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  const floorRearms = tail.filter(frame => frame.floor).length;
  return { mean, intervals, floorRearms, tail };
}

function assertSteadyTwentyFps(result, label) {
  // 20 fps owners must stay at the approved 50 ms grid: the base ran 46.6-48.9
  // ms (20.6-22.2 fps) on these displays.
  assert.ok(result.mean >= 49.5 && result.mean <= 50.5,
    `${label}: mean frame time ${result.mean.toFixed(2)} ms must stay at the approved 50 ms`);
  assert.equal(result.floorRearms, 0,
    `${label}: a boundary-corrected clamp must keep the grid, not mark a floor deadline`);
  for (const frame of result.tail) {
    assert.ok(frame.grid,
      `${label}: every steady re-arm keeps the 50 ms grid boundary as its deadline`);
  }
}

test('S18-01: a steady period-50 boundary clamp keeps the next 50 ms grid deadline, not completion + 30', async () => {
  // Steady 75 Hz grid boundary 1050; the callback starts 13 ms late at 1063
  // with 16 ms of work. MyTimer_setTimerAfterPaint 0x56794..0x567a8 would
  // measure 50 - 16 = 34 from the callback start, but the approved ROP1-B133
  // grid measures from the boundary: rawDelay = 50 - (1079 - 1050) = 21.
  const h = createPaceHost({ workMs: 16 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = {
    period: 50,
    deadline: 1050,
    busy: false,
    epoch: 0,
    gridDeadline: 1050,
    gridEpoch: 0,
    pollEpoch: 0,
    polls: [1016, 1033],
    dts: [17, 17],
    pollMs: 17,
    lastAdmittedStart: 1000,
    lastAdmittedEpoch: 0,
  };
  await h.poll(1063);
  assert.deepEqual(h.titleStamps, [1063], 'the due grid callback starts at 1063');
  const timer = h.c.frameLoop.nativeTimer;
  // The next grid boundary is 1050 + 50 = 1100. Completion + 30 would be 1109.
  assert.equal(timer.deadline, 1100,
    'the boundary-corrected clamp keeps the next 50 ms grid boundary as the deadline');
  assert.equal(timer.floorDeadline, null,
    'the clamp is not a native work floor, so timerLoop 0x6913c must not early-admit it');
  assert.equal(timer.gridDeadline, 1100,
    'the grid must continue from the intended boundary, not restart from an early start');
  assert.equal(timer.paceDeadline, null, 'period-50 owners keep the absolute grid deadline');

  // The next callback is admitted only at the 1100 boundary; a 1099 poll
  // (inside the native now + 10 > due window of the rejected 1109 floor arm)
  // waits. Then 1100 re-arms the following boundary 1150.
  await h.poll(1099);
  assert.deepEqual(h.titleStamps, [1063], 'the 1099 poll must wait for the 1100 grid boundary');
  await h.poll(1100);
  assert.deepEqual(h.titleStamps, [1063, 1100], 'the 1100 boundary admits the next callback');
  const next = h.c.frameLoop.nativeTimer;
  assert.equal(next.deadline, 1150, 'the following re-arm keeps advancing the 50 ms grid');
  assert.equal(next.floorDeadline, null);
});

test('S18-01: 20 fps stays at 50 ms on 72/75/144/165 Hz with 14-20 ms callbacks', async () => {
  for (const [hz, works] of [
    [75, [14, 16, 17, 18, 19]],
    [72, [16, 20]],
    [144, [19, 20]],
    [165, [20]],
  ]) {
    for (const workMs of works) {
      const result = await measureCadence({ hz, workMs });
      assertSteadyTwentyFps(result, `${hz} Hz work=${workMs} ms`);
    }
  }
  // 60/85/100/120 Hz stayed at 50 ms at the base; the fix must keep them there.
  for (const hz of [60, 85, 100, 120]) {
    const result = await measureCadence({ hz, workMs: 16 });
    assertSteadyTwentyFps(result, `${hz} Hz work=16 ms`);
  }
});

test('S18-01/ROP1-B266: a true work floor (21+ ms) arms completion + 30 and waits for its pace boundary', async () => {
  // period 50 - 21 ms work = 29 < 30: MyTimer_setTimerAfterPaint
  // 0x567dc..0x567e8 clamps the native delay to 30 and MC_knlSetTimer
  // 0x62128 arms due = completion + 30. Approved ROP1-B266 (S18-01,
  // round 25): the port carries the pace boundary 1050 + max(50,51) = 1101
  // and every period-50 successor waits for it without look-ahead, so
  // 1092 waits and the pace boundary 1101 admits (rest 30 ms).
  const h = createPaceHost({ workMs: 21 });
  h.c.lastTick = 1000;
  h.c.frameLoop.nativeTimer = {
    period: 50,
    deadline: 1050,
    busy: false,
    epoch: 0,
    gridDeadline: 1050,
    gridEpoch: 0,
    pollEpoch: 0,
    polls: [1016, 1033],
    dts: [17, 17],
    pollMs: 17,
    lastAdmittedStart: 1000,
    lastAdmittedEpoch: 0,
  };
  await h.poll(1050);
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1101, 'true floor: completion 1071 + 30');
  assert.equal(timer.floorDeadline, 1101, 'the true floor keeps the deadline');
  // Approved ROP1-B266: pace 1050 + max(50,51) = 1101, and the successor waits for it without look-ahead.
  assert.equal(timer.paceDeadline, 1101, 'ROP1-B266: the true floor carries the pace boundary');
  await h.poll(1091);
  assert.deepEqual(h.titleStamps, [1050], 'pace-10 (1091) waits for the pace boundary');
  await h.poll(1092);
  assert.deepEqual(h.titleStamps, [1050], 'pace-9 (1092) waits for the pace boundary');
  await h.poll(1101);
  assert.deepEqual(h.titleStamps, [1050, 1101], 'ROP1-B266: the pace boundary admits (rest 30 ms)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-r27-30hz-pace.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-r27-30hz-pace", async () => {
// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: period = 1000 / fps (0x56700 mov r0,#0x3e8,
//   0x5670c bl 0x6b490, 0x56710 strd -> [timer+8]).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion,
//   0x56794..0x567a8 delay = period - (completion - start), 0x567dc cmp
//   #0x1e / 0x567e4..0x567e8 clamps delay to >= 30, 0x567d0 MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: due = armNow + delay (0x62104, 0x62114..0x62128).
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now and admits
//   iff now + 10 > due (0x69144/0x69148, strict; equality waits), so the
//   native minimum rest is start > completion + 20.
//
// Approved ROP1-B111 / B133 / B266 (S18-02, S21-V01, S18-01): the port paces
// non-20 fps game speeds from the due boundary with the 30 ms work floor and
// the mean at max(period, work + 30) instead of the APK's completion re-arm.
// S18-R27-01: the poll-lattice estimator ignored rAF gaps above 26 ms, so at
// a 30 Hz cap (iOS Low Power Mode, Energy Saver) the lattice was never
// learned, the stall limit fell to 25 ms (below one poll), every frame was
// classed as a stall and speeds fell back toward the APK's 66.7 ms collapse
// (22/18 fps) or worse (14 fps with heavy work). The estimator now learns
// gaps up to 55 ms and the rawDelay stall test allows one poll of overrun,
// so a callback admitted within one observed rAF interval of its boundary
// keeps the due-boundary pace and the S18-V01 floor-clamp early window.
//
// At a 30 Hz lattice some heavy-work cells cannot reach max(period,work+30):
// the native rest (start > completion + 20, i.e. interval >= work + 21)
// forces every-second-poll admission (66.7 ms), so the test asserts that
// lattice floor instead of an unreachable mean there; the 30 ms reservation
// (deadline >= completion + 30) and rest >= 20 are asserted for every cell.

const PERIOD_BY_FPS = Object.freeze({ 22: 45, 18: 55, 14: 71 });
const START_MS = 1000;

function createPaceHost({ workAt }) {
  let clock = 0;
  let paintIndex = 0;
  const stamps = [];
  const paints = [];
  const session = new GameSession({
    gamePack: { id: 1 },
    mapsJson: {
      maps: [{
        id: 105,
        imageId: 0,
        musicId: 0,
        sprites: [],
        doors: [],
        zones: [],
        conditions: { chunks: [{ id: 0, hex: '01' }] },
        functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(105);
  session.drainEffects();

  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS: Object.freeze([166, 100, 71, 55, 45]),
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    screen: 'game',
    request: 1,
    session,
    lastSnap: session.snapshot(),
    lastSplashTick: 0,
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    playtimeMs: 0,
    gameFrame: 0,
    titleFrame: 0,
    menuTickCount: 0,
    quickSaveGen: 0,
    quickSaveState: null,
    bgmEnabled: true,
    sfxEnabled: true,
    textRevealMode: 'basic',
    appHidden: false,
    paused: false,
    halt: null,
    mg: null,
    secondary: null,
    choiceOwner: null,
    titleMenu: { state: { view: 'main' } },
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    gate: {
      next: 1,
      issue() { this.next += 1; return this.next; },
      isCurrent: token => token === c.request,
    },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => false,
      open() { return true; },
      close() { return true; },
      syncExternal() {},
      snapshot: () => ({ epoch: 1, rev: 1, choiceRef: false }),
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose() {} },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false, reset() {} },
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    processNativeTitleDismiss() {},
    pendingQuickSaveIsCurrent: () => false,
    isRoomIdle: snap => snap.wait === null,
    tickTimer() {},
    pauseTimer() {},
    resumeTimer() {},
    stopTimer() {},
    shouldResumeTimer: () => false,
    revalidateMenuOwnership() {},
    processNativeCursorInput() {},
    serviceNativeMapBgm() {},
    consumeNativeChoicePoint() {},
    processEffects() {},
    dialogueKeyOf: () => null,
    lastDialogueKey: null,
    portraits: { reset() {} },
    placedSprites: { reset() {} },
    lastPlacedMapId: null,
    revealShown: 0,
    pendingActions: [],
    menuRepaintWanted: null,
    lastPanelSig: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    transferDraft: null,
    useCursorArmed: false,
    retainedLiveRoute: 0,
    retainedNativeUseData: [],
    INSPECT: false,
    titleBtn: {},
    startBtn: {},
    nextBtn: {},
    pauseBtn: {},
    liveEl: {},
    notify() {},
    resetOverviewPresentation() {},
    closeSecondary() {},
    clearMenuDrafts() {},
    destroyMinigame() {},
    closeNativeMenuSilent() {},
    renderer: { invalidate() {} },
    focusCanvas() {},
    syncPlacedBank() {},
    lastMapId: 105,
    ensureTrack() {},
    trackKeyFor: () => null,
    detachChoiceOwner() {},
    hideFrameError() {},
    closeTitleMenuSilent() {},
    buildTitleMenu() {},
    syncTitleDestinationMusic() {},
    syncChrome() {},
    requestTitlePaint() {},
    requestMenuPaint() {},
    focusTitleSelection() {},
    pauseWithBoundary(error) { throw error; },
    reportError(error) { throw error; },
    renderGame: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
    paintTitleMenuOverlay: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
    drawTitle: () => {
      const work = workAt(paintIndex);
      paintIndex += 1;
      stamps.push(clock);
      paints.push({ stamp: clock, work });
      clock += work;
      return Promise.resolve('painted');
    },
  });
  c.screen = 'game';
  return {
    c,
    stamps,
    paints,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

async function measurePace({ fps, hz, work, frames = 120 }) {
  const h = createPaceHost({ workAt: () => work });
  h.c.setGameFps(fps);
  const period = h.c.gameTickMs;
  assert.equal(period, PERIOD_BY_FPS[fps]);
  h.c.frameLoop.nativeTimer = {
    period,
    deadline: START_MS + period,
    busy: false,
    epoch: 0,
  };
  const interval = 1000 / hz;
  let k = Math.floor((START_MS + period) / interval) + 1;
  const delivered = [];
  for (let frame = 0; frame < frames; frame += 1) {
    for (let guard = 0; guard < 20000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({
          t,
          stamp: paint.stamp,
          completion: paint.stamp + paint.work,
          deadline: timer.deadline,
          floor: timer.floorDeadline === timer.deadline,
          pace: timer.paceDeadline,
          pollMs: timer.pollMs,
        });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `fps=${fps} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

// S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8 reserves
// completion + 30 only when the owner's own period - work is < 30; a
// boundary-only clamp (own >= 30) keeps the grid boundary as the deadline
// instead, so the completion+30 floor holds for true floors only.
function ownDelayOf(period, frame) { return period - (frame.completion - frame.stamp); }

function assertCommonFloor(result, label, { pollLo = 31, pollHi = 35 } = {}) {
  const { delivered, period } = result;
  for (let i = 0; i < delivered.length; i += 1) {
    const frame = delivered[i];
    if (ownDelayOf(period, frame) < 30) {
      assert.ok(frame.deadline >= frame.completion + 30,
        `${label}: reservation ${frame.deadline} must be >= completion ${frame.completion} + 30 (frame ${i})`);
    }
    // The lattice was learned: one poll is not a stall (first two frames
    // warm up the two-sample estimate).
    if (i >= 2) {
      assert.ok(frame.pollMs >= pollLo && frame.pollMs <= pollHi,
        `${label}: pollMs ${frame.pollMs} must track the rAF interval (frame ${i})`);
    }
    if (i > 0 && ownDelayOf(period, frame) < 30) {
      // S18-R32-04: rest >= 20 is emergent from the true-floor reservation
      // (admission requires now+10 > completion+30); boundary frames rest
      // whatever the poll lattice gives.
      const rest = frame.stamp - delivered[i - 1].completion;
      assert.ok(rest >= 20,
        `${label}: rest ${rest} ms after work end must be >= 20 ms (frame ${i})`);
    }
  }
}

test('S18-R27-01: 30 Hz rAF holds the nominal 22/18/14 fps cadence with light frame work', async () => {
  for (const fps of [22, 18, 14]) {
    for (const work of [5, 10]) {
      const result = await measurePace({ fps, hz: 30, work });
      const label = `fps=${fps} hz=30 work=${work}`;
      assert.ok(Math.abs(result.meanMs - result.period) <= 1.0,
        `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at the selected period ${result.period} ms`);
      assertCommonFloor(result, label);
      // The pace boundary advances by exactly one period per frame.
      for (let i = 1; i < result.delivered.length; i += 1) {
        assert.equal(result.delivered[i].pace - result.delivered[i - 1].pace, result.period,
          `${label}: pace boundary must keep advancing by ${result.period} ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01: 30 Hz rAF holds the nominal/S18-V01 cadence with heavy frame work', async () => {
  // 14 fps (71 ms) holds its period for 20-40 ms work; 22/18 fps hold
  // max(period,work+30) when that exceeds the lattice floor. Cells whose
  // target sits below the every-second-poll floor (66.7 ms, forced by the
  // native rest completion + 20) assert the floor itself. S18-R32-04:
  // 18:20 has own delay 35 (>= 30), so the boundary rule holds its 55 ms
  // period instead of the old completion+30 floor collapse.
  const expectations = new Map();
  for (const work of [20, 30, 40]) expectations.set(`14:${work}`, 71);
  expectations.set('22:20', 66.6667);
  expectations.set('22:30', 66.6667);
  expectations.set('22:40', 70);
  expectations.set('18:20', 55);
  expectations.set('18:30', 66.6667);
  expectations.set('18:40', 70);
  for (const [key, expectedMean] of expectations) {
    const [fpsText, workText] = key.split(':');
    const fps = Number(fpsText);
    const work = Number(workText);
    const result = await measurePace({ fps, hz: 30, work });
    const label = `fps=${fps} hz=30 work=${work}`;
    assert.ok(Math.abs(result.meanMs - expectedMean) <= 1.5,
      `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at ${expectedMean} ms`);
    assertCommonFloor(result, label);
    // Pace carries the intended schedule where the lattice lets it: 14 fps
    // advances one period per frame, 22/18 fps hold the work-floor step.
    if (fps === 14 || work === 40) {
      const step = Math.max(result.period, work + 30);
      for (let i = 1; i < result.delivered.length; i += 1) {
        assert.equal(result.delivered[i].pace - result.delivered[i - 1].pace, step,
          `${label}: pace boundary must keep advancing by ${step} ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01: a throttled 24 Hz rAF cadence also holds the nominal 22/18/14 fps', async () => {
  for (const fps of [22, 18, 14]) {
    const result = await measurePace({ fps, hz: 24, work: 5 });
    const label = `fps=${fps} hz=24 work=5`;
    assert.ok(Math.abs(result.meanMs - result.period) <= 1.5,
      `${label}: mean ${result.meanMs.toFixed(2)} ms must stay at the selected period ${result.period} ms`);
    assertCommonFloor(result, label, { pollLo: 40, pollHi: 44 });
  }
});

// S18-R27-01 round 3 (review r27-S18-review): the low-cadence lattice learned
// by a game-speed owner must not leak into period-50 owners, a mid-session
// drop to a low cadence must re-learn, sync-blocked 66.7 ms gaps must keep
// the low lattice, and a single dropped vsync at 50-90 Hz must not bias the
// bootstrapped lattice. Native addresses as at the top of this file
// (MyTimer_setFrameRate 0x566e8, MyTimer_setTimerAfterPaint 0x56778,
// MC_knlSetTimer 0x620cc, timerLoop 0x690ec).

test('S18-R27-01 round 3 (S18-R32-04): period-50 owner after 30 Hz play keeps its 20 fps boundary rate (no low-lattice leak)', async () => {
  // commitNativeMenuOpen and backToTitle set timer.period = 50 with no
  // epoch change, keeping the lattice.
  // The test drives the production frameLoop through 18 fps play at 30 Hz
  // and then the same period-50 switch with work 20: S18-R32-04 keeps the
  // grid boundary (work 20 gives own delay 30, not a native floor), so the
  // owner keeps its 20 fps rate (mean 50) with rest > 20 (native timerLoop
  // 0x6913c strict + 10 > due), instead of the old 66.67 ms floor.
  async function carried({ toTitle }) {
    const gameFrames = 60;
    const menuFrames = 120;
    const h = createPaceHost({ workAt: (i) => (i < gameFrames ? 5 : 20) });
    h.c.setGameFps(18);
    const period = h.c.gameTickMs;
    assert.equal(period, 55);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    let k = Math.floor((START_MS + period) / interval) + 1;
    let switched = false;
    const delivered = [];
    let guard = 0;
    while (delivered.length < gameFrames + menuFrames) {
      guard += 1;
      assert.ok(guard < 200000, 'carried run must terminate');
      const t = Math.trunc(k * interval);
      k += 1;
      if (!switched && delivered.length >= gameFrames && t >= START_MS + 3000) {
        switched = true;
        // GMenuFrame_Initialize via commitNativeMenuOpen / backToTitle:
        // period 50, same epoch, lattice carried.
        h.c.frameLoop.nativeTimer.period = 50;
        if (toTitle) h.c.screen = 'title';
      }
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({
          t, stamp: paint.stamp, completion: paint.stamp + paint.work,
          deadline: timer.deadline, pollMs: timer.pollMs, period: timer.period,
        });
      }
    }
    const menu = delivered.slice(gameFrames);
    assert.equal(menu.length, menuFrames);
    for (const frame of menu) {
      assert.equal(frame.period, 50, 'menu frames run at period 50');
    }
    const intervals = [];
    for (let i = 1; i < menu.length; i += 1) {
      intervals.push(menu[i].stamp - menu[i - 1].stamp);
      // S18-R32-04: rest > 20 holds only for true floors (own period - work
      // < 30); boundary frames rest whatever the 30 Hz lattice gives, which
      // at period 50 / work 20 alternates 13/47 ms.
      if (ownDelayOf(50, menu[i]) < 30) {
        const rest = menu[i].stamp - menu[i - 1].completion;
        assert.ok(rest > 20,
          `carried period-50 rest ${rest} ms must be > 20 ms (frame ${i})`);
      }
      // S18-R32-04: period 50 work 20 has own delay 30 (>= 30), so the
      // native floor does not bind and the grid boundary stands.
      if (ownDelayOf(50, menu[i]) < 30) {
        assert.ok(menu[i].deadline >= menu[i].completion + 30,
          `reservation must be >= completion + 30 (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    return { menu, meanMs };
  }
  for (const toTitle of [false, true]) {
    const label = toTitle ? 'title' : 'notebook';
    const { menu, meanMs } = await carried({ toTitle });
    // S18-R32-04: with the boundary-only clamp keeping the grid (no longer
    // the completion+30 floor), the 30 Hz period-50 owner keeps its 20 fps
    // rate (mean 50) instead of collapsing to the 66.67 ms lattice floor.
    assert.ok(Math.abs(meanMs - 50) <= 1.5,
      `${label}: carried period-50 mean ${meanMs.toFixed(2)} ms must stay at the 50 ms boundary`);
    // Base can never hold pollMs > 26; a carried ~33 ms lattice is the leak.
    for (let i = 2; i < menu.length; i += 1) {
      assert.ok(menu[i].pollMs < 26,
        `${label}: pollMs ${menu[i].pollMs} must not carry the low lattice (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 3: a mid-session 60 Hz to 30 Hz drop re-learns the low cadence', async () => {
  for (const fps of [22, 18]) {
    const period = PERIOD_BY_FPS[fps];
    const h = createPaceHost({ workAt: () => 5 });
    h.c.setGameFps(fps);
    assert.equal(h.c.gameTickMs, period);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    // Pre-generate a continuous poll lattice: 4 s at 60 Hz then 10 s at 30 Hz.
    const polls = [];
    let t = START_MS;
    for (let i = 0; i < Math.round(4000 / (1000 / 60)); i += 1) { t += 1000 / 60; polls.push(Math.trunc(t)); }
    for (let i = 0; i < Math.round(10000 / (1000 / 30)); i += 1) { t += 1000 / 30; polls.push(Math.trunc(t)); }
    const switchAt = START_MS + 4000;
    const delivered = [];
    for (const p of polls) {
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        delivered.push({ stamp: paint.stamp, completion: paint.stamp + paint.work, deadline: timer.deadline, pollMs: timer.pollMs });
      }
    }
    const after = delivered.filter(f => f.stamp > switchAt + 1000);
    assert.ok(after.length >= 100, `fps=${fps}: expected >= 100 frames after the switch, got ${after.length}`);
    const intervals = [];
    for (let i = 1; i < after.length; i += 1) intervals.push(after[i].stamp - after[i - 1].stamp);
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    const label = `fps=${fps} 60->30 Hz`;
    assert.ok(Math.abs(meanMs - period) <= 2,
      `${label}: mean ${meanMs.toFixed(2)} ms must re-learn the selected period ${period} ms`);
    for (let i = 0; i < after.length; i += 1) {
      assert.ok(after[i].pollMs >= 31 && after[i].pollMs <= 35,
        `${label}: pollMs ${after[i].pollMs} must track the 30 Hz interval (frame ${i})`);
      if (ownDelayOf(period, after[i]) < 30) {
        assert.ok(after[i].deadline >= after[i].completion + 30, `${label}: reservation floor (frame ${i})`);
      }
      if (i > 0) {
        const rest = after[i].stamp - after[i - 1].completion;
        assert.ok(rest > 20, `${label}: rest ${rest} ms must be > 20 ms (frame ${i})`);
      }
    }
  }
});

test('S18-R27-01 round 3: sync-blocked 40 ms work at 30 Hz keeps 14 fps at 71 ms', async () => {
  // When frame work blocks rAF (synchronous JS), only the first vsync after
  // completion is delivered: gaps are 66.7 ms, which must keep the low
  // lattice instead of resetting it every frame.
  const h = createPaceHost({ workAt: () => 40 });
  h.c.setGameFps(14);
  const period = h.c.gameTickMs;
  assert.equal(period, 71);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 30;
  const polls = [];
  let t = START_MS;
  for (let k = 0; k < 400; k += 1) { t += interval; polls.push(Math.trunc(t)); }
  const delivered = [];
  let lastCompletion = -Infinity;
  for (const p of polls) {
    if (p < lastCompletion) continue; // rAF blocked by sync work
    const before = h.stamps.length;
    await h.poll(p);
    if (h.stamps.length > before) {
      const timer = h.c.frameLoop.nativeTimer;
      const paint = h.paints.at(-1);
      const completion = paint.stamp + paint.work;
      delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
      lastCompletion = completion;
    }
  }
  // Warm up the pace chain, then assert the steady state.
  const steady = delivered.slice(10);
  assert.ok(steady.length >= 40, `sync run delivered ${delivered.length} frames`);
  const intervals = [];
  for (let i = 1; i < steady.length; i += 1) {
    intervals.push(steady[i].stamp - steady[i - 1].stamp);
    const rest = steady[i].stamp - steady[i - 1].completion;
    assert.ok(rest > 20, `sync rest ${rest} ms must be > 20 ms (frame ${i})`);
    if (ownDelayOf(period, steady[i]) < 30) {
      assert.ok(steady[i].deadline >= steady[i].completion + 30, `sync reservation floor (frame ${i})`);
    }
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  assert.ok(Math.abs(meanMs - 71) <= 3,
    `sync 14 fps mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not the 100 ms reset collapse`);
  for (let i = 0; i < steady.length; i += 1) {
    assert.ok(steady[i].pollMs >= 31 && steady[i].pollMs <= 35,
      `sync pollMs ${steady[i].pollMs} must track the 30 Hz interval (frame ${i})`);
  }
});

test('S18-R27-01 round 4: sync-blocked 35 and 40 ms work from a cold start holds 14 fps at 71 ms', async () => {
  // measurePace start with the first poll admitting a frame (deadline START)
  // instead of two idle polls first. With sync blocking the gaps alternate
  // 33/67 ms; the bootstrap must confirm via the sync signature
  // (|g2 - 2*g1| <= 4). Native evidence: MyTimer_setFrameRate 0x566e8
  // period 1000/14, timerCB 0x5687c/0x56890, MyTimer_setTimerAfterPaint
  // 0x56780..0x567e8, MC_knlSetTimer 0x62104/0x62114..0x62128, timerLoop
  // 0x6913c..0x69148/0x69220 (fires iff now+10>due).
  for (const work of [35, 40]) {
    const h = createPaceHost({ workAt: () => work });
    h.c.setGameFps(14);
    const period = h.c.gameTickMs;
    assert.equal(period, 71);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    const polls = [];
    let t = START_MS;
    for (let k = 0; k < 400; k += 1) { t += interval; polls.push(Math.trunc(t)); }
    const delivered = [];
    let lastCompletion = -Infinity;
    for (const p of polls) {
      if (p < lastCompletion) continue;
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        const completion = paint.stamp + paint.work;
        delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
        lastCompletion = completion;
      }
    }
    const steady = delivered.slice(10);
    assert.ok(steady.length >= 40, `cold start work=${work} delivered ${delivered.length} frames`);
    const intervals = [];
    for (let i = 1; i < steady.length; i += 1) {
      intervals.push(steady[i].stamp - steady[i - 1].stamp);
      const rest = steady[i].stamp - steady[i - 1].completion;
      assert.ok(rest > 20, `cold work=${work} rest ${rest} ms must be > 20 ms (frame ${i})`);
      if (ownDelayOf(period, steady[i]) < 30) {
        assert.ok(steady[i].deadline >= steady[i].completion + 30, `cold work=${work} reservation floor (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
    assert.ok(Math.abs(meanMs - 71) <= 3,
      `cold work=${work} mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not ${(work === 35 ? '83' : '100')} ms`);
    for (let i = 0; i < steady.length; i += 1) {
      assert.ok(steady[i].pollMs >= 31 && steady[i].pollMs <= 35,
        `cold work=${work} pollMs ${steady[i].pollMs} must track 30 Hz (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 4: appHidden and Show resets during sync-blocked 40 ms work keep 14 fps at 71 ms', async () => {
  // From warm 71 ms play, a tab hide/show (appHidden) or a Show epoch change
  // clears the lattice and must re-learn via the sync signature.
  for (const resetKind of ['appHidden', 'show']) {
    const h = createPaceHost({ workAt: () => 40 });
    h.c.setGameFps(14);
    const period = h.c.gameTickMs;
    assert.equal(period, 71);
    h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
    const interval = 1000 / 30;
    const delivered = [];
    let blocked = -Infinity;
    let resetDone = false;
    const resetAt = START_MS + 4000;
    for (let k = 1; k < 400; k += 1) {
      const p = Math.trunc(START_MS + k * interval);
      if (p < blocked) continue;
      if (!resetDone && p >= resetAt) {
        resetDone = true;
        if (resetKind === 'appHidden') {
          h.c.appHidden = true;
          // one hidden poll clears the lattice
          const before = h.stamps.length;
          await h.poll(p);
          assert.equal(h.stamps.length, before, 'hidden poll must not admit');
          h.c.appHidden = false;
          // deadline cleared by the hidden path, next frame re-arms from
          // completion + 30 via the base admit path
          // keep blocked unchanged so the next visible poll is delivered
        } else {
          const t = h.c.frameLoop.nativeTimer;
          t.epoch += 1;
          t.deadline = p + 30;
          t.showAdmission = true;
        }
        // skip this poll's normal delivery, go to next
        continue;
      }
      const before = h.stamps.length;
      await h.poll(p);
      if (h.stamps.length > before) {
        const timer = h.c.frameLoop.nativeTimer;
        const paint = h.paints.at(-1);
        const completion = paint.stamp + paint.work;
        delivered.push({ stamp: paint.stamp, completion, deadline: timer.deadline, pollMs: timer.pollMs });
        blocked = completion;
      }
    }
    const after = delivered.filter(f => f.stamp > resetAt + 2000);
    assert.ok(after.length >= 30, `${resetKind} delivered ${after.length} frames after reset`);
    const intervals = [];
    for (let i = 1; i < after.length; i += 1) {
      intervals.push(after[i].stamp - after[i - 1].stamp);
      const rest = after[i].stamp - after[i - 1].completion;
      assert.ok(rest > 20, `${resetKind} after rest ${rest} ms must be > 20 ms (frame ${i})`);
      if (ownDelayOf(period, after[i]) < 30) {
        assert.ok(after[i].deadline >= after[i].completion + 30, `${resetKind} after reservation floor (frame ${i})`);
      }
    }
    const meanMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    assert.ok(Math.abs(meanMs - 71) <= 3,
      `${resetKind} after mean ${meanMs.toFixed(2)} ms must stay at 71 ms, not 100 ms`);
    for (let i = 0; i < after.length; i += 1) {
      assert.ok(after[i].pollMs >= 31 && after[i].pollMs <= 35,
        `${resetKind} after pollMs ${after[i].pollMs} must track 30 Hz (frame ${i})`);
    }
  }
});

test('S18-R27-01 round 3: a single dropped vsync at 60 Hz does not bias the bootstrapped lattice', async () => {
  // Bootstrap adopts a > 26 ms gap only after two consecutive such gaps,
  // so one dropped vsync (a single 33 ms gap at 60 Hz) leaves pollMs at
  // the 16.7 ms cadence exactly like base.
  const h = createPaceHost({ workAt: () => 5 });
  h.c.setGameFps(22);
  const period = h.c.gameTickMs;
  assert.equal(period, 45);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 60;
  const polls = [];
  let t = START_MS;
  for (let k = 0; k < 300; k += 1) {
    t += interval;
    if (k === 2) continue; // one dropped vsync inside the bootstrap window
    polls.push(Math.trunc(t));
  }
  const delivered = [];
  const pollMsTrace = [];
  for (const p of polls) {
    const before = h.stamps.length;
    await h.poll(p);
    const timer = h.c.frameLoop.nativeTimer;
    pollMsTrace.push(timer.pollMs);
    if (h.stamps.length > before) {
      const paint = h.paints.at(-1);
      delivered.push({ stamp: paint.stamp, pollMs: timer.pollMs });
    }
  }
  assert.ok(delivered.length >= 60, `jank run delivered ${delivered.length} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  assert.ok(Math.abs(meanMs - 45) <= 1.5,
    `60 Hz jank mean ${meanMs.toFixed(2)} ms must stay at 45 ms`);
  // Warm up the estimator (first polls still learn), then the bias window
  // (a single adopted drop would hold ~25 ms for ~7 polls). At 60 Hz with
  // the drop at poll index 2, poll index 6 is learned at 16.7 ms with the
  // two-consecutive rule and still biased ~22 ms without it.
  for (let i = 6; i < Math.min(pollMsTrace.length, 40); i += 1) {
    assert.ok(pollMsTrace[i] >= 14 && pollMsTrace[i] <= 19,
      `pollMs ${pollMsTrace[i]} must stay at the 16.7 ms cadence (poll ${i})`);
  }
  for (let i = 5; i < delivered.length; i += 1) {
    assert.ok(delivered[i].pollMs >= 14 && delivered[i].pollMs <= 19,
      `pollMs ${delivered[i].pollMs} must stay at the 16.7 ms cadence (frame ${i})`);
  }
});

test('S18-R27-01: a real stall after the 30 Hz cadence still re-arms from completion + 30', async () => {
  const h = createPaceHost({ workAt: () => 5 });
  h.c.setGameFps(18);
  const period = h.c.gameTickMs;
  assert.equal(period, 55);
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
  const interval = 1000 / 30;
  let k = Math.floor((START_MS + period) / interval) + 1;
  for (let frame = 0; frame < 60; frame += 1) {
    for (let guard = 0; guard < 20000; guard += 1) {
      const t = Math.trunc(k * interval);
      k += 1;
      const before = h.stamps.length;
      await h.poll(t);
      if (h.stamps.length > before) break;
    }
  }
  assert.ok(h.stamps.length >= 60, 'steady 30 Hz cadence delivered 60 frames');
  // A 500 ms stall (background tab) admits once and drops the pace debt.
  const stallAt = h.stamps.at(-1) + 500;
  const beforeStall = h.stamps.length;
  await h.poll(stallAt);
  assert.equal(h.stamps.length, beforeStall + 1, 'a 500 ms stall admits exactly one frame');
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, h.stamps.at(-1) + 5 + 30,
    'a stalled frame re-arms at completion + 30, not from the pace boundary');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
