// Consolidated unit suite (24 source files): tests/unit/rop1/rop1-slices-s18-25-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { choiceRequestFor } from '../../../src/game/native-choice-host.js';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { APPROVED_CHOICE_LABEL_CORRECTIONS, GameSession } from '../../../src/game/vm.js';
import { INSTRUCTION_TEXTS, instructionFor, successTextFor } from '../../../src/minigames/constants.js';
import { createMiniGameController } from '../../../src/minigames/controller.js';
import { layoutMiniPopupText } from '../../../src/minigames/popup.js';
import { MiniGameSession } from '../../../src/minigames/session.js';
import { mountMiniGame } from '../../../src/minigames/view.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { buildNativeChoicePlan } from '../../../src/render/native-choice.js';
import { planHudForSnapshot } from '../../../src/render/native-hud.js';
import { helpPlan } from '../../../src/render/native-secondary-menu.js';
import { flashlightRadiusFor, Renderer } from '../../../src/render/renderer.js';
import { overlayForSnapshot } from '../../../src/render/scene.js';
import * as textModule from '../../../src/render/text.js';
import { TITLE_CADENCE_MS, TITLE_FRAME_COUNT, titleDrawList, titleLayout } from '../../../src/render/title.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { bgmAudio, groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getCharacterDsc, getEndingDsc, getItemDsc, getItemName, getKeywordDsc, getKeywordSubject, loadCatalogs } from '../../../src/resources/catalogs.js';
import { TRTI_BANK } from '../../../src/resources/linked-text.js';
import { getHelpBank, getHelpBody, getHelpTopic, HELP_TOPIC_COUNT } from '../../../src/resources/native-help-text.js';
import { directionParts, loadSprites } from '../../../src/resources/sprites.js';
import { loadRank, recordHappyEndClear } from '../../../src/storage/profile.js';
import { canSaveAt, createEnvelope, loadGame, migrateCheckpointEnvelope, migrateLegacyRunSlots, peekSave, QUICK_SLOT, RUN_SLOT, saveGame, slotKey, validateEnvelope } from '../../../src/storage/saves.js';
import { createBusyFrame } from '../../../src/ui/busy-frame.js';
import { CHOICE_WIDE_B, createNativeChoice } from '../../../src/ui/native-choice.js';
import { createCharacterDetail, createEndingDetail, createHelpMenu, createKeywordDetail, helpDefaultColor, helpGeometryOf, helpTitleBar, OPTION_FPS, paginateHelpBody } from '../../../src/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashReceiptCurrent, splashTickDue } from '../../../src/ui/native-startup-splash.js';
import { describePopup, describeTransfer } from '../../../src/ui/panels.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { extractHostFunctions as __imp_3_extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { appSource as __imp_2_appSource, hostContext, hostFunctions, settle } from '../../helpers/s07-host.js';
import { nativeS18 } from '../../helpers/s18-native.js';
import { parse as __imp_0_parse } from 'acorn';
import { parse as __imp_1_parse } from 'espree';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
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

// --- tests/rop1-s18-r32-b111-boundary-floor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-r32-b111-boundary-floor", async () => {
// S18-R32-04: Approved ROP1-B111 pacing loses the selected speed for
// 13-25 ms frames: a grid-only clamp was treated as the native 30 ms floor.
//
// Native evidence (libroomofprey1.arm32), re-derived this session:
// - MyTimer_setFrameRate 0x566e8: 0x56700 mov r0,#0x3e8 (1000), bl 0x6b490,
//   0x56710 strd -> [timer+8], so period = 1000 / fps (22 -> 45, 18 -> 55).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion, work =
//   now - start (0x56794..0x567a8), delay = period - work, and 0x567dc
//   cmp r6,#0x1e / 0x567e4 mov r6,#0x1e clamps delay to 30 ONLY when that
//   own delay is below 30; then MC_knlSetTimer 0x620cc stores due = now +
//   delay (0x62104..0x62128).
// - MIDASKernelManager::timerLoop 0x690ec admits iff now + 10 > due,
//   strict (0x6913c..0x69224).
// The native 30 ms floor therefore binds only when the owner's own delay
// (period - work) is < 30; a boundary-only clamp (own >= 30) keeps the
// grid boundary. Expected rates: 60 Hz period 45 work 13 -> 22.2 fps
// (boundary, own 32); 30 Hz periods 45/55/50 keep their own rate for work
// up to the native floor (own == 30, e.g. period 50 work 20); true floors
// are unchanged (60 Hz period 45 work 25 -> 18.2 fps, own 20).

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
        id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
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

  const c = hostContext(['setGameFps', 'frameLoop', 'nextTickAnchor', 'gameStep'], {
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

async function measurePace({ period, hz, work, frames = 120 }) {
  const h = createPaceHost({ workAt: () => work });
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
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
        delivered.push({ stamp: h.paints.at(-1).stamp });
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `period=${period} hz=${hz} work=${work}: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const tail = intervals.slice(20);
  return tail.reduce((sum, v) => sum + v, 0) / tail.length;
}

// Boundary-only clamps (own delay >= 30) used to fall to 20/15 fps — the
// APK behaviour Approved ROP1-B111 corrects.
const BOUNDARY_CELLS = [
  [60, 45, 13, 45], // 22.2 fps (own 32)
  [30, 45, 13, 45],
  [30, 45, 15, 45],
  [30, 55, 13.5, 55], // 18.2 fps (own 41.5)
  [30, 55, 20, 55],
  [30, 50, 13.5, 50], // 20 fps title/menu/notebook owners (own 36.5)
  [30, 50, 20, 50], // own exactly 30
  [24, 50, 15, 50], // low cadence, no lattice, no pace chain: one poll late must still keep its boundary
  [25, 50, 15, 50], // own 35: the 25 ms stall budget must not bind this boundary-only frame
];

for (const [hz, period, work, expected] of BOUNDARY_CELLS) {
  test(`S18-R32-04: hz=${hz} period=${period} work=${work} keeps the ${expected} ms rate (own delay ${period - work} >= 30)`, async () => {
    const meanMs = await measurePace({ period, hz, work });
    assert.ok(
      Math.abs(meanMs - expected) <= 1.0,
      `hz=${hz} period=${period} work=${work}: mean ${meanMs.toFixed(2)} ms must stay at ${expected} ms`,
    );
  });
}

// True floors (own delay < 30) keep the completion+30 floor mean
// max(period, work+30): unchanged.
const FLOOR_CELLS = [
  [60, 45, 25, 55], // 18.2 fps
  [60, 45, 20, 50], // own 25: floor mean max(45,50)=50
  [30, 50, 25, 66.6667], // lattice floor (every-second-poll)
];

for (const [hz, period, work, expected] of FLOOR_CELLS) {
  test(`S18-R32-04 (floor control): hz=${hz} period=${period} work=${work} keeps the ${expected} ms true-floor mean (own delay ${period - work} < 30)`, async () => {
    const meanMs = await measurePace({ period, hz, work });
    assert.ok(
      Math.abs(meanMs - expected) <= 2,
      `hz=${hz} period=${period} work=${work}: mean ${meanMs.toFixed(2)} ms must stay at ${expected} ms`,
    );
  });
}

// S18-R32-04 round 2: MyTimer_setTimerAfterPaint 0x567ac..0x567e8 clamps to
// 30 only when own period - work is < 30, on every grid, including a
// low-cadence period-50 owner with an active pace chain. A single true-floor
// frame (work 22) must not lock the owner to the completion+30 floor: the
// next boundary-only frames keep the carried pace boundary (b266PaceBase+50)
// with no floorDeadline, so the mean returns to 50 ms.
async function measurePaceWithSpike({ period, hz, baseWork, spikeWork, spikeIndex, frames = 400 }) {
  const workAt = idx => (idx === spikeIndex ? spikeWork : baseWork);
  const h = createPaceHost({ workAt });
  h.c.frameLoop.nativeTimer = { period, deadline: START_MS + period, busy: false, epoch: 0 };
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
        delivered.push(h.paints.at(-1).stamp);
        break;
      }
    }
  }
  assert.equal(delivered.length, frames, `spike: expected ${frames} frames`);
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) intervals.push(delivered[i] - delivered[i - 1]);
  const after = intervals.slice(spikeIndex + 5);
  return after.reduce((s, v) => s + v, 0) / after.length;
}

test('S18-R32-04 round 2: 30 Hz period 50 work 15 with one 22 ms frame recovers to 50 ms (isolated floor averages max(50,work+30))', async () => {
  const meanMs = await measurePaceWithSpike({ period: 50, hz: 30, baseWork: 15, spikeWork: 22, spikeIndex: 40 });
  assert.ok(
    Math.abs(meanMs - 50) <= 1,
    `30 Hz p50 spike: mean after spike ${meanMs.toFixed(2)} ms must stay at 50 ms (the native boundary rule)`,
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-r32-boot-admission.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-r32-boot-admission", async () => {
      const parse = __imp_0_parse;
// S18-R32-01: cold-start one-shot 30 ms timer admission window.
//
// Native evidence (libroomofprey1.arm32):
// - onStartApp 0x569ac: 0x569e4 mov r0,#2 installs loader 2 (bl 0x4d548),
//   then tail-calls MyTimer_setTimer 0x56818 (b 0x56818 at 0x569f0).
// - MyTimer_setTimer 0x56818: 0x56848 mov r2,#0x1e (30) then bl 0x620cc
//   (MC_knlSetTimer(node, 30): due = now + 30), then tails into
//   setFrameRateMenu 0x56760 (50 ms steady period).
// - MainFrame_ShowNotify 0x4e234: 0x4e264 bl MyTimer_setTimer 0x56818 —
//   the Show alarm is the identical one-shot.
// - MIDASKernelManager::timerLoop 0x690ec: r6 = 10 at 0x69100; the timer
//   fires when now > due or now + 10 > due (0x69130..0x69224, strict).
//
// The port must admit the boot reservation with that strict +10 window, the
// same rule the Show alarm uses, instead of the recurring-period lattice
// rule: first admission after the boot arm is 90 Hz 22 / 120 Hz 25 /
// 165 Hz 24 ms as on the APK, with 60 / 144 Hz unchanged (33 / 27 ms).

const APP_SRC = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const NAMES = [
  'enterStartupSplash', 'splashLive', 'paintStartupLoader', 'commitSplashPaint',
  'splashOwnerTick', 'handoffSplashToTitle', 'drawTitle', 'frameLoop',
  'nextTickAnchor', 'gameTouchClock', 'nativeTitleDismissOwnsInput',
  'processNativeTitleDismiss', 'nativeTitleContinueOwnsInput',
  'processNativeTitleContinue', 'onAppHidden', 'onAppVisible',
];

function extractHostFunctions(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const byName = new Map();
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && node.id) byName.set(node.id.name, node);
    else if (node.type === 'ExportNamedDeclaration' && node.declaration
      && node.declaration.type === 'FunctionDeclaration' && node.declaration.id) {
      byName.set(node.declaration.id.name, node.declaration);
    }
  }
  const missing = names.filter((n) => !byName.has(n));
  if (missing.length) throw new Error('missing functions: ' + missing.join(','));
  return names.map((n) => src.slice(byName.get(n).start, byName.get(n).end)).join('\n');
}

const hostSource = extractHostFunctions(APP_SRC, NAMES);
const T0 = 100000;

function makeFixture() {
  let now = T0;
  const control = { titlePaints: [], surface: null };
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, request: 1, screen: 'loading', splash: null,
    splashArt: null, splashTitleReady: false, lastSplashTick: 0,
    lastTick: 0, lastPlaytimeTick: 0, appHidden: false,
    SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue, splashReceiptCurrent,
    createStartupSplash, gameFrame: 0, titleFrame: 0, titleMenu: null,
    titleMount: null, rankingOverlay: null, pendingNativeTitleDismiss: null,
    pendingNativeTitleContinue: null, TITLE_CADENCE_MS, TITLE_FRAME_COUNT,
    gate: { isCurrent: (t) => t === 1 }, manifest: {}, singleImage: () => ({ src: 'title', format: 'png' }),
    childItems: () => [], titleLayout, titleOps: (phase) => [{ phase }],
    paintTitleMenuOverlay: async () => {}, paintRankingOverlay: async () => {},
    startBtn: { disabled: true }, INSPECT: false, lastPanelSig: null,
    notify() {}, syncChrome() {}, buildTitleMenu() {},
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    performance: { now: () => now }, Date: { now: () => now }, document: {},
    canvas: { width: 240, height: 400 }, requestAnimationFrame: () => 1,
    composeStartupSplashFrame: () => ({}),
    renderer: {
      invalidate() {}, present() {},
      async render(state) {
        control.titlePaints.push(state.ops[0].phase);
        return 'painted';
      },
      ctx: {
        save() {}, restore() {}, fillRect() { control.surface = 'loader-black'; },
        drawImage() { control.surface = 'splash'; },
      },
    },
    reportError: (e) => { throw e; },
  });
  vm.runInContext(hostSource, c);
  return { c, control, set: (t) => { now = t; } };
}

// First-admission poll offsets for the product display rate, exactly as
// MIDASKernelManager::timerLoop polls nativeLoop once per display refresh.
const EXPECTED = [
  [60, 33], [90, 22], [120, 25], [144, 27], [165, 24],
];

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: boot alarm first admission at ${hz} Hz is ${expectedOff} ms (APK value)`, () => {
    const { c, set } = makeFixture();
    set(T0);
    c.enterStartupSplash(1);
    assert.equal(c.splash.loadWhat, 2, 'onStartApp installs loader 2');
    // Warm cache: splash data ready before the first eligible poll.
    c.splashArt = { ea: {}, mobile: {} };
    const interval = 1000 / hz;
    let firstOff = null;
    for (let k = 0; k < 20 && firstOff === null; k += 1) {
      const off = Math.trunc(k * interval);
      const t = T0 + off;
      // The monotonic clock is what the host polls with.
      set(t);
      const beforeLoad = c.splash?.loadWhat;
      c.frameLoop(t);
      if (beforeLoad === 2 && c.splash?.loadWhat === 3) firstOff = off;
    }
    assert.equal(firstOff, expectedOff,
      `first loader-2 admission at ${hz} Hz must be ${expectedOff} ms, got ${firstOff}`);
  });
}

test('S18-R32-01: boot reservation is armed as the native one-shot (deadline +30 ms, +10 window)', () => {
  const { c, set } = makeFixture();
  set(T0);
  c.enterStartupSplash(1);
  const timer = c.frameLoop.nativeTimer;
  assert.ok(timer, 'boot creates the native timer reservation');
  assert.equal(timer.deadline, T0 + 30, 'MyTimer_setTimer due = arm + 30 (0x56848/0x56858)');
  assert.equal(timer.showAdmission, true, 'boot alarm uses the Show +10 admission (MainFrame_ShowNotify 0x4e264)');
});

function firstAdmissionAfterShow(fixture, hz, mode) {
  const { c, set } = fixture;
  const interval = 1000 / hz;
  const S = T0 + 5000;
  if (mode === 'hidden-before-boot') {
    set(T0 - 200);
    c.onAppHidden();
    set(T0);
    c.enterStartupSplash(1);
  } else if (mode === 'hidden-after-boot') {
    set(T0);
    c.enterStartupSplash(1);
    set(T0 + 5);
    c.onAppHidden();
  } else {
    set(S);
    c.enterStartupSplash(1);
  }
  c.splashArt = { ea: {}, mobile: {} };
  if (mode !== 'visible') {
    set(S);
    c.onAppVisible();
  }
  let first = null;
  for (let k = 0; k < 40 && first === null; k += 1) {
    const off = Math.trunc(k * interval);
    const t = S + off;
    set(t);
    const before = c.splash?.loadWhat;
    c.frameLoop(t);
    if (before === 2 && c.splash?.loadWhat === 3) first = off;
  }
  return first;
}

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: hidden-after-boot first loader-2 admission at ${hz} Hz is ${expectedOff} ms`, () => {
    const fx = makeFixture();
    const firstOff = firstAdmissionAfterShow(fx, hz, 'hidden-after-boot');
    assert.equal(firstOff, expectedOff, `hidden-after-boot ${hz} Hz must stay ${expectedOff} ms, got ${firstOff}`);
  });
}

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: hidden-before-boot first loader-2 admission at ${hz} Hz is ${expectedOff} ms`, () => {
    const fx = makeFixture();
    const firstOff = firstAdmissionAfterShow(fx, hz, 'hidden-before-boot');
    assert.equal(firstOff, expectedOff, `hidden-before-boot ${hz} Hz must be ${expectedOff} ms, got ${firstOff}`);
  });
}

test('S18-R32-01: visible, hidden-after-boot and hidden-before-boot agree', () => {
  for (const [hz, expectedOff] of EXPECTED) {
    const visible = firstAdmissionAfterShow(makeFixture(), hz, 'visible');
    const after = firstAdmissionAfterShow(makeFixture(), hz, 'hidden-after-boot');
    const before = firstAdmissionAfterShow(makeFixture(), hz, 'hidden-before-boot');
    assert.equal(after, expectedOff, `${hz} Hz hidden-after-boot must be ${expectedOff} ms, got ${after}`);
    assert.equal(before, expectedOff, `${hz} Hz hidden-before-boot must be ${expectedOff} ms, got ${before}`);
    assert.equal(visible, expectedOff, `${hz} Hz visible must be ${expectedOff} ms, got ${visible}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-r32-mg-status.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-r32-mg-status", async () => {
/** S18-R32-03: pack 1 writes no countdown-state sentence into .mg-status.
 *
 * Native rule (MiniGame_Render 0x54d88, size 2780): the render draws only
 * cache, picture, sprites, popup and timer cells — its call list contains
 * no text draw call — and the pack-1 title/host path has no screen-reader
 * text output at all. The port's `.mg-status` sentence ("일시정지
 * (카운트다운 정지)" / "진행 중 (카운트다운 동작)") is therefore port-only
 * in pack 1, which never writes it; packs 2-6 keep the sentence.
 * This test mounts the ACTUAL production mountMiniGame view for both legs
 * (pack-1 native flags from src/app.js:14841-14842 vs the legacy leg) and
 * reads the one live .mg-status element after the instruction pause and
 * after the confirm resume.
 */

/* ---- minimal DOM double (copied shape from minigames-view.test.js) ---- */

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    ev.target = this;
    let node = this;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
  setPointerCapture() {}
  releasePointerCapture() {}
}

class CanvasEl extends El {
  constructor() {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._ctx = null;
  }
  getContext() {
    if (!this._ctx) {
      this._ctx = {
        drawImage() {}, putImageData() {}, clearRect() {},
        getImageData: () => ({ width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 120, height: this.height || 146 };
  }
}

const prevGlobals = {};
function useDom(t) {
  class FakeImage {
    set src(u) { this._src = u; if (this.onload) this.onload(); }
    get src() { return this._src ?? ''; }
  }
  const document = { createElement: (tag) => (tag === 'canvas' ? new CanvasEl() : new El(tag)) };
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  prevGlobals.Image = globalThis.Image;
  globalThis.document = document;
  globalThis.window = { addEventListener() {} };
  globalThis.Image = FakeImage;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    globalThis.Image = prevGlobals.Image;
  });
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 0;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
    pending: () => pending.size,
  };
  return {
    scheduler,
    now: () => t,
    advance(ms, step = 50) {
      let left = ms;
      while (left > 0) {
        const dt = Math.min(step, left);
        t += dt;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
        left -= dt;
      }
    },
  };
}

test('packs 2-6 leg publishes the countdown sentences into .mg-status', (t) => {
  useDom(t);
  const ck = clock();
  const container = new El('div');
  const handle = mountMiniGame(container, { id: 1, now: ck.now, scheduler: ck.scheduler });
  const root = container.children[0];
  const status = () => byClass(root, 'mg-status')[0].textContent;
  assert.equal(status(), '일시정지 (카운트다운 정지)', 'instruction pause publishes the sentence');
  byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
  assert.equal(status(), '진행 중 (카운트다운 동작)', 'resume publishes the running sentence');
  handle.destroy();
});

test('pack 1 leg never writes a countdown sentence into .mg-status', (t) => {
  useDom(t);
  const ck = clock();
  const container = new El('div');
  // Pack-1 host flags exactly as src/app.js passes them for minigame 1.
  const handle = mountMiniGame(container, {
    id: 1, nativeDryerInput: true, now: ck.now, scheduler: ck.scheduler,
  });
  const root = container.children[0];
  const status = () => byClass(root, 'mg-status')[0].textContent;
  assert.equal(status(), '', 'instruction pause writes nothing in pack 1');
  byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
  ck.advance(600);
  assert.equal(status(), '', 'resume and paints write nothing in pack 1');
  handle.destroy();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-show-bgm-before-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-show-bgm-before-clock", async () => {
      const parse = __imp_0_parse;
// GameFrame_ShowNotify 0x3d748: bl SM_PlayBg 0x5c76c at 0x3d750, then
// PlaytimePause(0) at 0x3d758, tail GameFrame_TimerPause(0) 0x3d6d8.
// SM_PlayBg tails PlayBgmSound 0x5c6c4; the music branch bl MC_mdaPlay
// 0x62b5c at 0x5c718, which calls clipPlayMusic 0x65ef4 at 0x62b9c and
// does not return until that prepare/start finishes.
// MainFrame_ShowNotify 0x4e234 calls the owner ShowNotify at 0x4e260, then
// bl MyTimer_setTimer 0x56818 at 0x4e264. MyTimer_setTimer moves 30 at
// 0x56848. MC_knlSetTimer 0x620cc samples currentTime at 0x62104 and adds
// the delay at 0x62114, so the first deadline is settleTime+30.
// EventMgr's Show callback blocks in the same SM_PlayBg without clock calls
// (see the EventMgr cases below); MiniGame Show callbacks are not held.

const appSource = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function fnText(name) {
  for (const item of ast.body) {
    const node = item.type === 'ExportNamedDeclaration' ? item.declaration : item;
    if (node?.type === 'FunctionDeclaration' && node.id?.name === name) {
      return appSource.slice(node.start, node.end);
    }
  }
  return '';
}

function blockFrom(at) {
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'visibility guard present');
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('lifecycle block unbalanced');
}

const marker = "document.addEventListener('visibilitychange'";
const firstAt = appSource.indexOf(marker);
const secondAt = appSource.indexOf(marker, firstAt + marker.length);
assert.ok(firstAt > 0 && secondAt > firstAt, 'both visibility listeners are present');

const HOST = [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'installFirstGestureHooks', 'createAudioOwner',
  'isOptionsAudioHeld', 'pack1MinigameTrackKey',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'nativeFrameLoadOwner', 'queueNativeBgmPrepare', 'ensureTrack',
  'onAppHidden', 'onAppVisible', 'frameLoop',
];

function boot({ wait, timerRunning }) {
  const listeners = [];
  const plays = [];
  const frameLoads = [];
  const snap = { error: null, wait, queue: [] };
  const remainingMs = 599000;
  const clock = { wall: 131000 };
  const frame = createBusyFrame();
  const sandbox = {
    plays, frameLoads, listeners, clock, snap,
    GAME_PACK: { id: 1 },
    NATIVE_EFFECT_HANDLES: 11,
    SFX_GATED_BY_SFX_OPTION: false,
    screen: 'game',
    request: 7,
    paused: false,
    halt: null,
    appHidden: false,
    mg: null,
    secondary: null,
    rankingOverlay: null,
    titleMenu: null,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    nativeShowBgmHold: null,
    nativeFramePrepareAtStart: null,
    pendingAppTimerResume: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    quickSaveState: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    playtimeMs: 0,
    lastPlaytimeTick: 131000,
    lastTick: 131000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    timerExpired: false,
    inputRan: false,
    inputSawRunning: null,
    pumpError: null,
    session: { gamePack: { id: 1 }, wait, snapshot: () => snap },
    lastSnap: snap,
    timerRun: {
      running: timerRunning, remainingMs, minutes: 10,
      endsAt: 131000 + remainingMs,
    },
    gate: { isCurrent: (token) => token === 7 },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false,
    paintOwner: { busy: () => false },
    tickTimer() {},
    isRoomIdle,
    bgmAudio,
    desiredTrackKey: () => 'bgm:2',
    manifest: { audioByName: new Map([['snd/_S_BG_02.ogg', { src: '/snd/_S_BG_02.ogg' }]]) },
    notify() {},
    queueNativeFrameLoad(...args) { frameLoads.push(args); return null; },
    requestAnimationFrame() {},
    gameStep() { throw new Error('Process ran before PlayBgmSound returned'); },
    Date: { now() { return clock.wall; } },
    gameTouchClock() { return clock.wall; },
    performance: { now() { return clock.wall; } },
    pack1FrameDelivery: frame,
    document: {
      hidden: false,
      addEventListener(type, fn) {
        if (type === 'visibilitychange') listeners.push(fn);
      },
    },
    window: { addEventListener() {} },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext([
    hostFunctions(HOST),
    fnText('deferRoomShowClocksForBgm'),
    blockFrom(firstAt),
    blockFrom(secondAt),
  ].filter(Boolean).join('\n'), ctx);
  vm.runInContext(`
    audioOwner = createAudioOwner({
      createPlayer(src) {
        const el = {
          src, volume: 1, currentTime: 0, loop: false, paused: true,
          play() {
            let resolve, reject;
            const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
            plays.push({ resolve, reject, el });
            el.paused = false;
            return promise;
          },
          pause() { el.paused = true; },
          load() {},
          removeAttribute() { this.src = ''; },
        };
        return el;
      },
      notify() {},
      noticeSeqOf: () => 0,
      nativeSoundPool: true,
    });
    audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    audioOwner.startBgm('bgm:2', '/snd/_S_BG_02.ogg', { nativeRoom: true, nativeMapLoad: true });
    frameLoop.nativeTimer = { epoch: 0, busy: false, deadline: null, period: 55 };
  `, ctx);
  return { ctx, frame, listeners, plays, frameLoads, clock };
}

async function prime(host) {
  assert.equal(host.plays.length, 1, 'map load starts one clip');
  host.plays[0].resolve();
  await settle();
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the clip is playing before hide');
  assert.equal(host.ctx.audioOwner.nativeBgmPrepareProgress(), null, 'the first prepare has settled');
}

function fire(host, hidden) {
  host.ctx.document.hidden = hidden;
  for (const fn of host.listeners) fn();
}

test('S18-V01: room Show prepares BGM before gas, playtime and the 30 ms deadline', async () => {
  const host = boot({ wait: null, timerRunning: true });
  await prime(host);
  fire(host, true);
  assert.equal(host.ctx.timerRun.running, false, 'HideNotify pauses gas before the show');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'HideNotify pauses playtime');
  assert.equal(host.ctx.playtimeMs, 0, 'a zero-length hide adds no playtime');
  fire(host, false);
  assert.equal(host.plays.length, 1, 'Show stays queued until the frame pump delivers it');
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'delivered ShowNotify calls PlayBgmSound');
  // The base host resumes gas inside this Show, before play() settles.
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: gas stays paused until PlayBgmSound returns');
  assert.equal(host.ctx.pumpError, null, 'frameLoop returns while the prepare is in flight');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'S18-V01: playtime stays paused until PlayBgmSound returns');
  assert.equal(host.ctx.playtimeMs, 0, 'hidden playtime is not counted while prepare is in flight');
  assert.notEqual(host.ctx.frameLoop.nativeTimer.deadline, 131030, 'S18-V01: now+30 is not reserved at show time');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, true, 'timerCB does not Process during PlayBg');
  assert.equal(host.frame.busy, true, 'the Show transaction still owns the GL queue');
  assert.equal(host.frameLoads.length, 0, 'Show prepare is not a later Process frame barrier');
  host.ctx.pack1FrameDelivery.input('key', () => {
    host.ctx.inputRan = true;
    host.ctx.inputSawRunning = host.ctx.timerRun.running;
  });
  assert.equal(host.ctx.inputRan, false, 'input waits until PlayBg returns');
  host.clock.wall = 131300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.timerRun.running, true, 'TimerPause(0) runs after the clip starts');
  assert.equal(host.ctx.timerRun.remainingMs, 599000, 'the banked span is preserved');
  assert.equal(host.ctx.timerRun.endsAt, 131300 + 599000, 'gas re-anchors at prepare settlement');
  assert.equal(host.ctx.retainedNativePlaytimePaused, false, 'PlaytimePause(0) runs after the clip starts');
  assert.equal(host.ctx.lastPlaytimeTick, 131300, 'playtime re-anchors at prepare settlement');
  assert.equal(host.ctx.playtimeMs, 0, 'no hidden interval was added');
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the room owner 55 ms period');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released');
  assert.equal(host.frame.busy, false, 'the Show transaction has finished');
  assert.equal(host.ctx.inputRan, true, 'queued input runs after the clocks resume');
  assert.equal(host.ctx.inputSawRunning, true, 'input is not delivered ahead of TimerPause(0)');
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the room clip is playing');
});

// EventMgr_OnMsgEvent 0x377f0 loads GOT[0x76cb0] = MainFrame_ShowNotifySM
// 0x4e228 (0x3780c/0x3781c) and passes it as MainFrame_ElementAt's sixth
// argument, stored as the frame Show callback at 0x4dac4..0x4dac8.
// MainFrame_ShowNotifySM is `mov r0,#1; b SM_PlayBg` (0x4e228/0x4e22c): it
// blocks in the same PlayBgmSound prepare, has no PlaytimePause/TimerPause,
// and MainFrame_ShowNotify 0x4e260 calls it before MyTimer_setTimer 0x4e264.
test('S18-V01: an EventMgr show arms the 30 ms deadline only after PlayBg returns, keeping inherited clocks', async () => {
  const host = boot({ wait: 'dialogue', timerRunning: false });
  await prime(host);
  const pausedTimer = host.ctx.timerRun;
  fire(host, true);
  // Approved ROP1-B80 (S21-03): Hide pauses playtime across every live game owner.
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'Approved ROP1-B80 (S21-03): EventMgr Hide pauses playtime');
  fire(host, false);
  assert.equal(host.plays.length, 1, 'EventMgr Show stays queued until the frame pump delivers it');
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'the dialogue show still restarts BGM');
  assert.equal(host.ctx.pumpError, null, 'frameLoop returns while EventMgr PlayBg is in flight');
  assert.equal(host.ctx.timerRun, pausedTimer, 'EventMgr Show leaves the paused gas object alone');
  assert.equal(host.ctx.timerRun.running, false, 'an audio-only Show does not unpause gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'playtime stays paused while EventMgr PlayBg prepares');
  // The base host stores Date.now()+30 = 131030 inside this Show.
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, null,
    'S18-V01: MyTimer_setTimer does not sample now+30 while SM_PlayBg is blocked');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, true, 'S18-V01: timerCB does not Process during PlayBg');
  assert.equal(host.frame.busy, true, 'S18-V01: the EventMgr Show transaction still owns the GL queue');
  host.ctx.pack1FrameDelivery.input('key', () => {
    host.ctx.inputRan = true;
    host.ctx.inputSawRunning = host.ctx.timerRun.running;
  });
  assert.equal(host.ctx.inputRan, false, 'S18-V01: input waits until PlayBg returns');
  host.clock.wall = 131300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the 55 ms period');
  assert.equal(host.ctx.frameLoop.nativeTimer.scheduledShowTick, undefined, 'show marker is cleaned up after release');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released');
  assert.equal(host.frame.busy, false, 'the Show transaction has finished');
  assert.equal(host.ctx.inputRan, true, 'queued input runs after the Show returns');
  assert.equal(host.ctx.timerRun, pausedTimer, 'EventMgr Show still leaves the gas object alone');
  assert.equal(host.ctx.timerRun.running, false, 'no TimerPause(0) on the EventMgr path');
  assert.equal(host.ctx.timerRun.endsAt, 131000 + 599000, 'the inherited gas anchor is unchanged');
  assert.equal(host.ctx.inputSawRunning, false, 'input sees the inherited paused gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, false, 'Approved ROP1-B80 (S21-03): playtime resumes after PlayBg settles');
  assert.equal(host.ctx.lastPlaytimeTick, 131300, 'Approved ROP1-B80 (S21-03): playtime re-anchors at prepare settlement');
  assert.equal(host.ctx.playtimeMs, 0, 'the EventMgr Show adds no playtime');
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the dialogue clip is playing');
});

test('S18-V01 / Approved ROP1-B108 (S21-01): EventMgr running gas pauses on Hide and resumes only after Show BGM hold settles (including opcode-28 title wait)', async () => {
  const host = boot({ wait: 'title', timerRunning: true });
  host.ctx.retainedNativePlaytimePaused = true;
  await prime(host);
  const runningTimer = host.ctx.timerRun;
  fire(host, true);
  assert.equal(host.ctx.timerRun.running, false, 'Approved ROP1-B108 (S21-01): EventMgr Hide pauses running gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'EventMgr HideNotifySM keeps inherited playtime pause');
  host.clock.wall = 141000;
  fire(host, false);
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'EventMgr Show restarts BGM');
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: EventMgr gas stays paused while PlayBg prepares');
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, null, 'S18-V01: deadline stays unset while PlayBg prepares');
  // A RAF at +25 ms would cross 141030 - 10 if Show had armed 141030 early.
  host.clock.wall = 141025;
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.ctx.pumpError, null, 'S18-V01: frameLoop does not admit Process while PlayBg is pending');
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: EventMgr gas stays paused across pending PlayBg RAF');
  host.clock.wall = 141300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 141330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the 55 ms period');
  assert.notEqual(host.ctx.timerRun, runningTimer, 'Approved ROP1-B108 (S21-01): paused/resumed gas timer is re-anchored');
  assert.equal(host.ctx.timerRun.running, true, 'Approved ROP1-B108 (S21-01): EventMgr Show resumes the gas timer this Hide paused');
  assert.equal(host.ctx.timerRun.endsAt, 141300 + 599000, 'Approved ROP1-B108 (S21-01): running gas re-anchors at Show PlayBg settlement');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'paused playtime is not unpaused by EventMgr Show');
  assert.equal(host.ctx.retainedNativePlaytimeAnchor, 0, 'playtime anchor is not rewritten by EventMgr Show');
});

test('S18-V01: an EventMgr show whose PlayBg fails still arms settleTime+30', async () => {
  const host = boot({ wait: 'dialogue', timerRunning: false });
  await prime(host);
  fire(host, true);
  fire(host, false);
  host.ctx.pack1FrameDelivery.retry();
  assert.equal(host.plays.length, 2, 'the dialogue show still restarts BGM');
  assert.equal(host.frame.busy, true, 'the Show holds the GL queue while prepare is pending');
  host.clock.wall = 131450;
  host.plays[1].reject(Object.assign(new Error('decode'), { name: 'NotSupportedError' }));
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131480, 'a failed prepare still returns to MyTimer_setTimer');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released after failure');
  assert.equal(host.frame.busy, false, 'the Show transaction finishes after failure');
  assert.equal(host.ctx.timerRun.running, false, 'failure does not unpause the inherited gas');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-signed-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-signed-save", async () => {
function fixture() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(0); session.drainEffects();
  const data = new Map(), writes = [], notices = [];
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, String(value)); writes.push(key); },
    removeItem: key => data.delete(key),
  };
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'saveToSlot', 'pauseTimer',
    'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs', 'formatPlaytime', 'chooseTitleCheckpoint'], {
    GAME_PACK: { id: 1 }, session, screen: 'game', request: 1,
    gate: { isCurrent: token => token === 1 }, lastSnap: session.snapshot(),
    appHidden: false, paused: false, halt: null, mg: null, secondary: null,
    gameTickMs: 55, lastTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0,
    playtimeMs: 0, lastPlaytimeTick: 10000, retainedNativePlaytimePaused: false,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    quickSaveState: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false, requestAnimationFrame() {},
    Date: { now: () => 1000 }, gameTouchClock: () => 1000,
    localStorage: storage, fingerprint: 'signed-save', canSaveAt, saveGame,
    QUICK_SLOT, RUN_SLOT, migrateLegacyRunSlots, peekSave, slotKey,
    mapTitleText: () => 'room', notify: text => notices.push(text), syncChrome() {},
  });
  return { c, session, context, storage, writes, notices };
}

// Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): wall rollback never creates negative playtime; signed saves remain readable.
// GameFrame_PlaytimeForRank 0x3c4c0..0x3c4f4 preserves negative s64 values.
// GameData_SaveGame 0x3bf80..0x3bf94 writes that value; LoadGame
// 0x3be00..0x3be14 restores both words without a sign check.
test('Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): a wall rollback is clamped, and a signed run time still saves and loads', () => {
  const h = fixture();
  // Approved ROP1-B83: frameLoop adds max(0, monotonic now - anchor).
  // Date.now 1000 is behind lastPlaytimeTick 10000, so the span is negative.
  h.c.frameLoop(1000);
  assert.equal(h.c.playtimeMs, 0);
  h.c.playtimeMs = -9000;
  h.c.saveToSlot('manual:0');
  assert.equal(h.writes.length, 1, h.notices.join('\n'));
  assert.equal(JSON.parse(h.storage.getItem(slotKey('manual:0'))).playtimeMs, -9000);
  assert.equal(peekSave(h.storage, 'manual:0').ok, true);
  const restored = loadGame(h.storage, 'manual:0', h.context);
  assert.equal(restored.playtimeMs, -9000);
  assert.equal(restored.session.snapshot().mapId, 0);
  assert.equal(restored.timerRemainingMs, 60000);
  const chosen = h.c.chooseTitleCheckpoint(h.storage);
  assert.ok(chosen, 'a readable signed checkpoint must remain available to Continue');
  assert.equal(chosen.slot, QUICK_SLOT);
  assert.equal(JSON.parse(chosen.raw).playtimeMs, -9000);

  // Approved ROP1-B52 clamps negative elapsed rank input, while the checkpoint
  // itself still roundtrips the signed value used elsewhere in the original.
  recordHappyEndClear(h.storage, restored.playtimeMs, { nativeRankSlots: true });
  assert.deepEqual(loadRank(h.storage).records, [0, 0, -1, -1]);
});

test('S18-08: checkpoint migration and direct validation preserve signed Pack1 time', () => {
  const h = fixture();
  const envelope = createEnvelope({ slot: QUICK_SLOT, kind: 'quick',
    checkpoint: h.session.exportCheckpoint(), playtimeMs: 1 });
  envelope.playtimeMs = -9000;
  assert.equal(validateEnvelope(envelope).ok, true);
  const migrated = migrateCheckpointEnvelope(envelope);
  assert.equal(migrated.playtimeMs, -9000);
  assert.equal(validateEnvelope(migrated).ok, true);
  for (const value of [NaN, Infinity, -Infinity, 'negative', null]) {
    assert.equal(validateEnvelope({ ...envelope, playtimeMs: value }).ok, false);
    assert.throws(() => createEnvelope({ slot: QUICK_SLOT, kind: 'quick',
      checkpoint: envelope.checkpoint, playtimeMs: value }), TypeError);
  }
  assert.throws(() => saveGame(h.storage, QUICK_SLOT, h.session,
    { playtimeMs: -9000, timerRemainingMs: -1 }), /non-negative/);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains unsigned save validation`, () => {
  const h = fixture(); h.session.gamePack = { ...h.session.gamePack, id: pack };
  assert.throws(() => saveGame(h.storage, QUICK_SLOT, h.session, { playtimeMs: -9000 }), /non-negative/);
  const { envelope } = saveGame(h.storage, QUICK_SLOT, h.session, { playtimeMs: 1000 });
  const invalid = { ...envelope, playtimeMs: -9000 };
  assert.equal(validateEnvelope(invalid).ok, false);
  assert.equal(migrateCheckpointEnvelope(invalid).playtimeMs, 0);
  recordHappyEndClear(h.storage, -9000);
  assert.equal(loadRank(h.storage).records[0], 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-slate-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-slate-clock", async () => {
// MiniGame_KeyPressed 0x54020..3c records the press; Sla_Move 0x52e40
// samples afresh, with a strict >500ms threshold at 0x52eac..b4.
test('S18-V02: slate movement samples after frame bookkeeping, including the 500ms rollover', () => {
  const native = nativeS18('slate');
  assert.deepEqual(native, [{ reads: [100000,100500], y: 102 }, { reads: [100000,100501], y: 100 }]);
  for (const [at, expected] of [[100500,102],[100501,100]]) {
    let samples = [], now = 100000;
    const session = new MiniGameSession({ id: 3, slateLimits: [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }] });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true,
      now: () => samples.length ? samples.shift() : now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    try {
      controller.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
      samples = [100500,at]; now = at; controller.step();
      assert.equal(session.positions[0].y,expected); assert.deepEqual(samples,[]);
    } finally { controller.destroy(); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-steam-samples.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-steam-samples", async () => {
// MiniGame_KeyProc 0x543ac/0x543dc/0x54408 samples gate/cap/write separately;
// Render 0x55430 stores the stage used by KeyReleased 0x53f88..0x53fd4.
test('S18-01: a rollover inside KeyProc heats and paints the new stage before release', () => {
  const native = nativeS18('steam');
  assert.deepEqual(native, { reads: [100000, 101499, 101499, 101500], heat: 1500, stage: 2 });
  let current = 100000, samples = [];
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, now: () => samples.length ? samples.shift() : current,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  try {
    controller.press(0);
    // Bookkeeping, KeyProc gate, cap, heat-write, then Process.
    samples = [101499, 101499, 101499, 101500, 101500];
    controller.step();
    assert.equal(session.heat[0], native.heat);
    assert.equal(session.stages[0], native.stage);
    assert.deepEqual(samples, []);
    current = 101500; controller.release();
    assert.equal(session.decayDelay[0], 10000);
  } finally { controller.destroy(); }
});

test('S18-01: gate short-circuits, cap short-circuits, and Process samples after heating', () => {
  const s = new MiniGameSession({ id: 1 }); s.nativeWallClock = true;
  s.dispatch({ type: 'confirm' }); s.dispatch({ type: 'press', index: 0, atMs: 0 });
  s.heat[1] = 1000; s.releasedAt[1] = 1; s.decayDelay[1] = 0;
  // Approved ROP1-B107 (S13-R9-02, round 9): clamp the resampled write across a 4000->4001ms rollover to 4000ms.
  for (const [samples, heat] of [[[400, 410], 0], [[401, 4001, 410], 4000], [[401, 4000, 4001, 410], 4000]]) {
    const reads = [...samples]; s.heat[1] = 1000; s.releasedAt[1] = 1;
    s.tick(400, { nativeDryerNow: () => { assert.ok(reads.length); return reads.shift(); } });
    assert.equal(s.heat[0], heat);
    assert.equal(s.heat[1], 591, 'cooling uses the separate Process sample');
    assert.deepEqual(reads, []);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-suspended-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-suspended-save", async () => {
// QuitMenu_Select0x5b980..9e4, ProcessSave0x5b8e8..924 and
// HideNotify0x4e294: state3 survives any wall-clock dwell without Render.
test('S21-31: a suspended Quit save resumes its two Render passes after2100ms', async () => {
  let now = 1000, noticeKind = null, writes = 0;
  const c = hostContext(['quitMenuSave', 'ensureSavingCommit', 'processNativeQuitSaveRender'], {
    secondary: { kind: 'quit', owner: {} }, request: 1, screen: 'game', halt: null,
    paused: false, mg: null, session: { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17 }) },
    timerRun: {}, QUICK_SLOT: 'xk', quitSaveGen: 0, pendingNativeQuitSave: null,
    menuPaintIdentity: { epoch: 1, rev: 2, seq: 0 }, playtimeMs: 0,
    canSaveAt: () => ({ ok: true }), pauseTimer() {}, menuUiText: id => String(id),
    nativeMenu: { isOpen: () => true, snapshot: () => ({ epoch: 1, rev: 2, noticeKind }),
      showNotice(_text, _return, kind) { noticeKind = kind; }, ackNotice() { noticeKind = null; } },
    gate: { isCurrent: () => true }, syncChrome() {}, requestMenuPaint() {},
    notify() {}, lastPanelSig: null, Date: { now: () => now },
    sleepMs: async ms => { now += ms; }, localStorage: {}, fingerprint: '',
    saveGame() { writes += 1; }, timerRemainingMs: () => 60000, mapTitleText: () => '',
  });
  await c.quitMenuSave(); now += 2100;
  assert.equal(c.pendingNativeQuitSave?.phase, 3, 'wall time cannot retire a valid Render owner');
  assert.equal(writes, 0);
  c.processNativeQuitSaveRender(1); assert.equal(c.pendingNativeQuitSave.phase, 2);
  c.menuPaintIdentity.seq += 1;
  c.processNativeQuitSaveRender(1);
  assert.equal(writes, 1); assert.equal(noticeKind, 'save-done');
  c.processNativeQuitSaveRender(1); assert.equal(writes, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-v01-frame-pace-band.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-v01-frame-pace-band", async () => {
// Native evidence (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: 0x56700 mov r0,#0x3e8 / 0x5670c bl 0x6b490
//   (1000 / fps) / 0x56710 strd -> period at [timer+8]; 22 fps -> 45, 18 fps -> 55.
// - timerCB 0x56874: 0x5687c samples the callback start, 0x56890 strd stores it
//   at [timer+0], 0x56894/0x56898 run Process/Render, 0x568d0 re-arms.
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion,
//   0x56798..0x567a8 delay = period - (completion - start), 0x567b0/0x567dc
//   cmp #0x1e / 0x567e4..e8 clamp to 30, 0x567d0 MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: 0x62104 samples armNow, 0x62128 stores due = armNow + delay.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now,
//   0x69144/0x69148 admits only when now + 10 > due (strict; equality waits).
//
// S18-V01 (round 22): Approved ROP1-B111/B133 pace game speeds on the nominal
// period. S18-W01 added the native 30 ms completion floor. A floor-clamped
// re-arm whose clamp comes from the boundary correction alone (period - work
// is still >= 30) was admitted through the timerLoop window before its
// intended boundary, and the early start was then adopted as the new pace
// grid: at the pre-correction base, 60 Hz period 45 with 11-12 ms frame work
// alternated 50/33.33 ms frames (41.67 ms mean = 24 fps). The re-arm now
// measures its delay from the intended boundary (paceFrom), so the grid stays
// paceFrom + period. Both the true native floor (period - work < 30) and the
// boundary-correction clamp (rawDelay < 30 while period - work >= 30) arm
// floorDeadline and keep the native timerLoop early window; a clamp only
// recovers the nominal period when the 30 ms reservation can still reach the
// pace boundary on the display lattice. Work 13-15 ms at 60 Hz cannot: the
// admission window sits at S+34..S+36 and the next 60 Hz point is S+50, so
// that band stays at the APK's steady 50 ms. The complete matrix below derives
// every cell from the native reservation and admission rules, independent of
// frameLoop.

const PERIOD_BY_FPS = Object.freeze({ 18: 55, 22: 45 });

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

  const c = hostContext([
    'setGameFps',
    'frameLoop',
    'nextTickAnchor',
    'gameStep',
  ], {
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
    getClock: () => clock,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

const START_MS = 1000;

// Drive the real frameLoop on an ideal rAF lattice and collect every delivered
// frame with the deadline that was armed after its paint work completed.
async function measurePace({ fps, hz, workAt, frames = 120 }) {
  const h = createPaceHost({ workAt });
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
    for (let guard = 0; guard < 10000; guard += 1) {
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
        });
        break;
      }
    }
  }
  const intervals = [];
  for (let i = 1; i < delivered.length; i += 1) {
    intervals.push(delivered[i].stamp - delivered[i - 1].stamp);
  }
  const meanMs = intervals.reduce((sum, v) => sum + v, 0) / intervals.length;
  return { period, delivered, intervals, meanMs };
}

// Lattice derivation of the approved ROP1-B111/B133 pacing rule. This function
// is independent of frameLoop: it only models the native timer arithmetic.
// Native inputs (libroomofprey1.arm32):
// - MyTimer_setFrameRate 0x566e8: period = 1000 / fps (0x56700, 0x5670c),
//   stored at [timer+8] by 0x56710.
// - MyTimer_setTimerAfterPaint 0x56778: completion sample 0x56780, subtract
//   the callback start 0x56794..0x567a8, clamp the delay to 30 at
//   0x567dc/0x567e4/0x567e8.
// - MC_knlSetTimer 0x620cc: due = armNow + delay (0x62104, 0x62128).
// - MIDASKernelManager::timerLoop 0x690ec: now += 10 at 0x6913c and admit
//   only when now + 10 > due (0x69144/0x69148, strict low-word compare at
//   0x69214..0x69224).
// Approved correction: the delay is measured from the intended pace boundary P
// instead of the early callback start S, and a non-floor deadline uses strict
// admission (now >= due). With completion C = S + work:
//   period - work < 30  -> due = C + 30, P += max(period,work+30) (B266 true floor)
//   otherwise           -> due = P + period, P = due (boundary keeps the
//     pace boundary, S18-R32-04: MyTimer_setTimerAfterPaint 0x567dc..0x567e8
//     reserves completion+30 only when period - work < 30)
// A floor deadline keeps the timerLoop early window (now + 10 > due); a
// B266 true-floor deadline additionally waits for its pace boundary.
// Approved ROP1-B266 (S18-01, round 25): the true-floor pace carries the
// intended schedule instead of restarting at the early start.
// The returned starts are the vsync lattice points at which timerLoop admits.
function derivePace({ hz, period, work, frames = 600 }) {
  const gap = 1000 / hz;
  const start = 1000; // same clock origin as measurePace
  let due = start + period;
  let pace = start + period;
  let floor = false;
  let k = Math.floor(due / gap) + 1;
  const starts = [];
  let floorPace = false;
  while (starts.length < frames) {
    let admitted = null;
    while (admitted === null) {
      const now = Math.trunc(k * gap);
      k += 1;
      const ok = floor ? (now + 10 > due && (!floorPace || now >= pace)) : now >= due;
      if (ok) admitted = now;
    }
    const completion = admitted + work;
    if (period - work < 30) {
      due = completion + 30;
      pace = pace + Math.max(period, work + 30);
      floor = true;
      floorPace = true;
    } else {
      // S18-R32-04: a boundary-only clamp keeps the next pace boundary as
      // the deadline (no completion+30 floor, no +10 window).
      due = pace + period;
      pace = due;
      floor = false;
      floorPace = false;
    }
    starts.push(admitted);
  }
  const intervals = starts.slice(1).map((s, i) => s - starts[i]);
  return {
    starts,
    intervals,
    meanMs: intervals.reduce((sum, v) => sum + v, 0) / intervals.length,
  };
}

function assertNominalPace(result, label) {
  const { period, meanMs, delivered } = result;
  // The measured lattice mean is the selected period; the pre-correction base
  // loses up to 7.4 % (41.65 ms = 24 fps) when the floor clamp restarts the
  // pace grid.
  assert.ok(Math.abs(meanMs - period) <= 0.8,
    `${label}: mean frame time ${meanMs.toFixed(2)} ms must stay at the selected period ${period} ms`);
  // The completion+30 reservation is the native rule only for true floors
  // (period - work < 30); boundary-only re-arms keep the pace boundary
  // (S18-R32-04).
  for (const frame of delivered) {
    if (period - (frame.completion - frame.stamp) < 30) {
      assert.ok(frame.deadline >= frame.completion + 30,
        `${label}: reservation ${frame.deadline} must be >= completion ${frame.completion} + 30`);
    }
  }
  // The intended pace boundary advances by exactly one period per delivered
  // callback; an early floor admission must not restart it at the early start.
  for (let i = 1; i < delivered.length; i += 1) {
    assert.equal(delivered[i].pace - delivered[i - 1].pace, period,
      `${label}: pace boundary must keep advancing by ${period} ms (frame ${i})`);
  }
}

test('S18-V01: 22 and 18 fps keep the selected period at 60/120/144 Hz outside the true native floor', async () => {
  const cases = [];
  for (let work = 0; work <= 12; work += 1) cases.push({ fps: 22, hz: 60, work });
  for (let work = 0; work <= 20; work += 1) cases.push({ fps: 18, hz: 60, work });
  for (const hz of [120, 144]) {
    for (let work = 0; work <= 15; work += 1) cases.push({ fps: 22, hz, work });
    for (const work of [11, 12, 13, 14, 15]) cases.push({ fps: 18, hz, work });
  }
  for (const { fps, hz, work } of cases) {
    const result = await measurePace({ fps, hz, workAt: () => work });
    assertNominalPace(result, `fps=${fps} hz=${hz} work=${work}`);
  }
});

test('S18-V01: the complete 60/120/144 Hz x 45/55 ms x 0..20 ms matrix follows the derived lattice', async () => {
  // Binary rules: the completion+30 reservation at MyTimer_setTimerAfterPaint
  // 0x567dc..0x567e8 / MC_knlSetTimer 0x62128 applies only when period -
  // work < 30; otherwise the pace boundary is the deadline (S18-R32-04).
  // Strict timerLoop admission now + 10 > due at 0x6913c..0x69148 and
  // 0x69214..0x69224 for floor deadlines; strict admission (now >= due)
  // for boundary deadlines.
  // Approved ROP1-B266 (S18-01, round 25): true native floor cells
  // (period - work < 30) now keep the mean at max(period,work+30) instead of
  // 50 ms at 60 Hz / 41.67 ms at 120/144 Hz.
  for (const hz of [60, 120, 144]) {
    for (const fps of [22, 18]) {
      const period = PERIOD_BY_FPS[fps];
      for (let work = 0; work <= 20; work += 1) {
        const key = `${fps}:${hz}:${work}`;
        const derived = derivePace({ hz, period, work, frames: 600 });
        const real = await measurePace({ fps, hz, workAt: () => work, frames: 600 });
        assert.equal(real.delivered.length, 600, `${key}: 600 delivered frames`);
        assert.deepEqual(real.delivered.map(frame => frame.stamp), derived.starts,
          `${key}: the real frameLoop must admit exactly the derived lattice points`);
        assert.ok(Math.abs(real.meanMs - derived.meanMs) <= 1e-9,
          `${key}: mean ${real.meanMs} ms must equal the derived ${derived.meanMs} ms`);
        // MyTimer_setTimerAfterPaint 0x567dc..0x567e8 / MC_knlSetTimer 0x62128:
        // the 30 ms completion floor binds only true floors (period - work
        // < 30); boundary-only work keeps the pace boundary.
        if (period - work < 30) {
          const floorReservations = real.delivered.map(frame => frame.deadline - frame.completion);
          const minFloorReservation = Math.min(...floorReservations);
          assert.ok(minFloorReservation >= 30, `${key}: true-floor reservation ${minFloorReservation} ms must be >= 30`);
        }
        // S18-R32-04: every nominal cell (own period - work >= 30) now
        // keeps its selected period; only true-floor cells run slower.
        if (period - work >= 30) {
          assert.ok(Math.abs(real.meanMs - period) <= 0.8,
            `${key}: mean ${real.meanMs.toFixed(2)} ms must stay at the selected period ${period} ms`);
        }
      }
    }
  }
});

test('S18-V01: a varying 6..14 ms frame work keeps the nominal game-speed cadence', async () => {
  const cycle = [6, 7, 8, 9, 10, 11, 12, 13, 14];
  for (const { fps, hz } of [{ fps: 22, hz: 60 }, { fps: 22, hz: 120 }, { fps: 22, hz: 144 }, { fps: 18, hz: 60 }]) {
    const result = await measurePace({ fps, hz, workAt: i => cycle[i % cycle.length] });
    assertNominalPace(result, `varying fps=${fps} hz=${hz}`);
  }
});

// Approved ROP1-B266 (S18-01, round 25): a TRUE native floor
// (period - work < 30) carries its intended boundary
// (prevPace+max(period,work+30)) instead of restarting at the early start,
// so slow frames keep the mean at max(period,work+30). The APK floor still
// arms completion+30, but the port waits for the carried boundary.
test('S18-V01/ROP1-B266: a true native floor carries its intended pace boundary', async () => {
  // period 45: start 1012, work 25 -> completion 1037, native delay
  // max(30, 45 - 25) = 30, MC_knlSetTimer 0x62128 arms due 1067.
  const h = createPaceHost({ workAt: i => (i === 0 ? 25 : 8) });
  h.c.setGameFps(22);
  h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1012);
  assert.deepEqual(h.stamps, [1012], 'first callback starts at 1012');
  let timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1067, 'true floor: completion 1037 + 30');
  assert.equal(timer.floorDeadline, 1067, 'the floor keeps the deadline');
  // Approved ROP1-B266: pace 1000 + max(45,55) = 1055, so due 1067 still admits at 1058.
  assert.equal(timer.paceDeadline, 1055, 'ROP1-B266: the true floor carries prevPace+max(period,work+30)');
  await h.poll(1058);
  assert.deepEqual(h.stamps, [1012, 1058], 'due 1067 admits at 1058 (pace 1055 does not delay this late start)');
  timer = h.c.frameLoop.nativeTimer;
  // The admitted frame is measured from the carried boundary 1055:
  // delay = 45 - (1066 - 1055) = 34; MC_knlSetTimer 0x62128 arms 1066 + 34.
  assert.equal(timer.deadline, 1100, 'ROP1-B266: the frame after a true floor is measured from the pace boundary');
  assert.equal(timer.paceDeadline, 1100, 'the re-armed pace follows the intended boundary');
  assert.equal(timer.floorDeadline, null, 'work 8 clears the 30 ms completion floor');
});

// Measured means of the ROP1-B266 tree for 22 fps: the frame after a true
// floor is measured from the carried pace boundary, so mixed cycles crossing
// the true floor keep the B266 cadence. 18 fps period 55 with work <= 22
// never reaches the true floor (55 - 22 = 33 >= 30); the [10,10,10,22] cell
// exercises only the approved boundary-correction band and stays at the
// base values.
// Approved ROP1-B266 (S18-01, round 25): retargeted from the base/APK-rule
// means to the pace-boundary cadence.
const MIXED_MEANS = Object.freeze({
  '22:[8,8,8,8,18]:60': 45.603,
  '22:[8,8,8,8,18]:120': 45.589,
  '22:[8,8,8,8,18]:144': 45.598,
  '22:[20,5]:60': 47.496,
  '22:[20,5]:120': 47.496,
  '22:[20,5]:144': 47.499,
  '22:[16,4]:60': 45.519,
  '22:[16,4]:120': 45.492,
  '22:[16,4]:144': 45.504,
  '22:[10,10,10,22]:60': 46.745,
  '22:[10,10,10,22]:120': 46.745,
  '22:[10,10,10,22]:144': 46.745,
  '18:[10,10,10,22]:60': 54.982,
  '18:[10,10,10,22]:120': 54.995,
  '18:[10,10,10,22]:144': 55.000,
});

test('S18-V01/ROP1-B266: mixed work crossing the true floor keeps the B266 cadence', async () => {
  const cases = [];
  for (const work of [[8, 8, 8, 8, 18], [20, 5], [16, 4], [10, 10, 10, 22]]) {
    for (const hz of [60, 120, 144]) cases.push({ fps: 22, hz, work });
  }
  for (const hz of [60, 120, 144]) cases.push({ fps: 18, hz, work: [10, 10, 10, 22] });
  for (const { fps, hz, work } of cases) {
    const key = `${fps}:[${work.join(',')}]:${hz}`;
    const result = await measurePace({ fps, hz, workAt: i => work[i % work.length], frames: 600 });
    assert.equal(result.delivered.length, 600, `${key}: 600 delivered frames`);
    const expected = MIXED_MEANS[key];
    assert.ok(Math.abs(result.meanMs - expected) <= 0.001,
      `${key}: mean ${result.meanMs.toFixed(3)} ms must stay at the B266 ${expected.toFixed(3)} ms`);
    for (let i = 1; i < result.delivered.length; i += 1) {
      const prev = result.delivered[i - 1];
      const prevWork = prev.completion - prev.stamp;
      if (result.period - prevWork >= 30) continue; // previous callback was not a true floor
      const frame = result.delivered[i];
      // Approved ROP1-B266: the frame after a true floor is measured from
      // the carried boundary (prev.pace), not from its early start.
      // S18-R32-04: a boundary-only re-arm (own >= 30) keeps the next pace
      // boundary as the deadline (no completion+30 floor); a true floor
      // still arms completion+30.
      const frameWork = frame.completion - frame.stamp;
      const expectedAfterFloor = result.period - frameWork < 30
        ? frame.completion + 30 : prev.pace + result.period;
      assert.equal(frame.deadline, expectedAfterFloor,
        `${key}: frame ${i} after the true floor must re-arm from the carried pace boundary (${expectedAfterFloor})`);
    }
    // MyTimer_setTimerAfterPaint 0x567dc..0x567e8: the 30 ms reservation
    // binds only true floors (S18-R32-04).
    for (const frame of result.delivered) {
      if (result.period - (frame.completion - frame.stamp) < 30) {
        assert.ok(frame.deadline >= frame.completion + 30,
          `${key}: reservation ${frame.deadline - frame.completion} ms must be >= 30`);
      }
    }
  }
});

test('S18-V01/S18-R32-04: true floors keep the native 30 ms completion floor; boundary-only re-arms keep the pace boundary', async () => {
  // period 45, work 25: own delay 20 < 30, so the completion+30 floor binds:
  // start 1012, completion 1037, due 1067, timerLoop first admits at 1058.
  {
    const h = createPaceHost({ workAt: () => 25 });
    h.c.setGameFps(22);
    h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.deepEqual(h.stamps, [1012], 'fps=22: first callback starts at 1012');
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067, 'fps=22: MyTimer_setTimerAfterPaint arms completion 1037 + 30');
    assert.equal(timer.floorDeadline, 1067, 'fps=22: the completion floor keeps the timerLoop window');
    await h.poll(1057);
    assert.deepEqual(h.stamps, [1012], 'fps=22: due 1067 waits at 1057');
    await h.poll(1058);
    assert.deepEqual(h.stamps, [1012, 1058], 'fps=22: due 1067 admits at 1058');
  }
  // period 55, work 25: own delay 30 (>= 30, not a native floor), so the
  // frame keeps the next pace boundary 1000 + 55 = 1055 and admits there.
  {
    const h = createPaceHost({ workAt: () => 25 });
    h.c.setGameFps(18);
    h.c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.deepEqual(h.stamps, [1012], 'fps=18: first callback starts at 1012');
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1055, 'fps=18: the boundary re-arm keeps the pace boundary 1055');
    assert.equal(timer.floorDeadline, null, 'fps=18: no completion floor for a boundary-only clamp');
    await h.poll(1054);
    assert.deepEqual(h.stamps, [1012], 'fps=18: due 1055 waits at 1054');
    await h.poll(1055);
    assert.deepEqual(h.stamps, [1012, 1055], 'fps=18: due 1055 admits at 1055');
  }
  // period 45, work 15: own delay 30 (>= 30), boundary keeps 1000 + 45 =
  // 1045 and admits there; no completion floor reservation.
  {
    const h = createPaceHost({ workAt: () => 15 });
    h.c.setGameFps(22);
    h.c.frameLoop.nativeTimer = { period: 45, deadline: 1000, busy: false, epoch: 0 };
    await h.poll(1012);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 1045, 'fps=22: due-boundary correction arms 1045');
    assert.equal(h.c.frameLoop.nativeTimer.floorDeadline, null);
    const before = h.stamps.length;
    await h.poll(1044);
    assert.deepEqual(h.stamps.slice(before), []);
    await h.poll(1045);
    assert.deepEqual(h.stamps.slice(before), [1045]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-v03-flashlight-wrap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-v03-flashlight-wrap", async () => {
      const parse = __imp_1_parse;
// Native evidence (libroomofprey1.arm32):
// - MainFrame_Process 0x4e3f8: 0x4e400 ldr r3,[r0]; 0x4e408 cmp r3,#0x3e8;
//   0x4e40c add r3,#1; 0x4e410 str; 0x4e418 ble skips; 0x4e41c samples again
//   and 0x4e420/0x4e424 stores 0 after the old value was 1001. The counter
//   therefore cycles 0..1001 (1002 frames).
// - drawMap 0x4f71c: 0x4fbe4 MainFrame_Get, 0x4fbec ands r6,r6,#3; the
//   branches use radius 60 (0x4fc88), 59 (0x50310), 58 (0x50354) and 59
//   (0x4fc5c), i.e. counter & 3.
// - EventMgr_drawDnArrow 0x36138/0x36144 uses the same counter % 6 and
//   EventMgr_drawText 0x371c8..0x371d4 uses it % 3; EventMgr_initTextBox
//   0x360b4 and HandsOnFrame_Finalize 0x490ac reset the counter.
//
// Approved ROP1-B234 (S18-V03): because 1002 is not a multiple of 4 the APK
// restarts the light ping-pong two frames early at every wrap (0 -> 60 where
// 58 was due). The corrected port keeps a separate 0..3 light phase next to
// the frame counter: it advances with every frame and resets with the
// counter, so the radius stays 60/59/58/59 across the wrap while the counter
// itself and its mod-6 arrow / mod-3 text readers stay unchanged.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const builderNode = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'buildSceneState');
const builder = source.slice(...builderNode.range);

function fixture() {
  const h = makeS05Host({ w: 275, h: 206, pack: 1 });
  const c = h.c;
  Object.assign(c, {
    resolveInitialBg: () => ({ raw: 0, flipH: false, flipV: false }), bgRecordName: () => 'room',
    manifest: { recordByName: new Map([['room', { imageIds: [0] }]]),
      imageById: new Map([[0, { src: 'room.png', format: 'png' }]]) },
    viewportGeometry, planHudForSnapshot, ROP1_HUD_DESCRIPTOR: {}, childItems: () => [],
    placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }), INSPECT: false,
    cursorForSnapshot: () => null, overlayForSnapshot, invertCountForSnapshot: () => 0,
    flashlightRadiusFor, iconItems: null, pagesCache: {}, dialogueLayout: () => null,
    placedSprites: {}, timerRun: {}, isRoomIdle: () => true, gameTickMs: 55,
  });
  vm.runInContext(builder, c);
  h.session.game.flashlight = true;
  h.session.moveCursorImmediate(250, 103, 'test');
  return {
    h, c,
    step() { h.step(); },
    radius() {
      const scene = c.buildSceneState(h.session.snapshot());
      return scene.map?.flashlight?.radius ?? null;
    },
  };
}

test('Approved ROP1-B234 (S18-V03): flashlight radius stays continuous across the counter wrap', () => {
  const f = fixture();
  f.c.gameFrame = 1000;
  f.c.flashlightPhase = 0;
  const rows = [];
  for (let i = 0; i < 8; i += 1) {
    f.step();
    rows.push({ gameFrame: f.c.gameFrame, phase: f.c.flashlightPhase, radius: f.radius() });
  }
  // 1000:60 1001:59 0:58 1:59 2:60 3:59 4:58 5:59 (the APK would give
  // 0:60 1:59 2:58 3:59).
  assert.deepEqual(rows.map(r => r.radius), [59, 58, 59, 60, 59, 58, 59, 60]);
  // The 1002-frame counter itself is unchanged (the arrow uses this value).
  assert.deepEqual(rows.map(r => r.gameFrame), [1001, 0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(rows.map(r => r.phase), [1, 2, 3, 0, 1, 2, 3, 0]);
});

test('Approved ROP1-B234 (S18-V03): the second wrap keeps the same phase progression', () => {
  const f = fixture();
  // Two counter wraps have elapsed: gameFrame 1000 with the true phase 2
  // (1002 frames add 2 to the phase each wrap).
  f.c.gameFrame = 1000;
  f.c.flashlightPhase = 2;
  const rows = [];
  for (let i = 0; i < 6; i += 1) {
    f.step();
    rows.push({ gameFrame: f.c.gameFrame, radius: f.radius() });
  }
  assert.deepEqual(rows.map(r => r.gameFrame), [1001, 0, 1, 2, 3, 4]);
  assert.deepEqual(rows.map(r => r.radius), [59, 60, 59, 58, 59, 60]);
});

test('Approved ROP1-B234 (S18-V03): a text-box reset starts the cycle at phase 0 like the APK', () => {
  const f = fixture();
  f.c.gameFrame = 6;
  f.c.flashlightPhase = 2;
  const originalTick = f.h.session.tick.bind(f.h.session);
  f.h.session.tick = () => { f.h.session.dialogue = null; return originalTick(); };
  f.h.session.dialogue = { mode: 0, text: 'X', textId: 7, closeup: null, face: null };
  f.step();
  assert.equal(f.c.gameFrame, 0, 'EventMgr_initTextBox 0x360b4 resets the counter');
  assert.equal(f.c.flashlightPhase, 0, 'the light phase resets with the counter');
  assert.equal(f.radius(), 60);
  f.step();
  assert.equal(f.c.gameFrame, 1);
  assert.equal(f.radius(), 59);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-w01-frame-rearm-floor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-w01-frame-rearm-floor", async () => {
// Native evidence (libroomofprey1.arm32):
// - timerCB 0x56874: 0x5687c bl MC_knlCurrentTime 0x620bc -> 0x56890 strd start;
//   0x56894 MainFrame_Process, 0x56898 MainFrame_Render, 0x568c4 flush,
//   0x568d0 bl MyTimer_setTimerAfterPaint 0x56778.
// - MyTimer_setTimerAfterPaint 0x56778: 0x56780 samples completion again;
//   0x56798..0x567a8 rawDelay = period - (completion - start); 0x567b0/0x567dc
//   cmp r6,#0x1e / 0x567e4 mov r6,#0x1e clamps delay to >= 30 only when that
//   own delay is < 30; 0x567d0 calls MC_knlSetTimer.
// - MC_knlSetTimer 0x620cc: 0x62104 samples armNow, 0x62114/0x6211c add the
//   delay, 0x62128 stores due = armNow + delay.
// - MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10 to now,
//   0x69144..0x69224 admits iff now + 10 > due (strict; equality waits).
//
// S18-W01: the non-50 ms due-boundary correction of frameLoop never lowers
// the re-arm delay below the native 30 ms completion floor for a true floor
// (own period - work < 30). S18-R32-04: an own delay >= 30 is not a native
// floor, so the frame keeps the next pace boundary instead.

const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

function createHost({ workMs }) {
  let clock = 0;
  const stamps = [];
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

  const c = hostContext([
    'setGameFps',
    'frameLoop',
    'nextTickAnchor',
    'gameStep',
  ], {
    GAME_PACK: { id: 1 },
    GAME_TICK_MS: 55,
    OPTION_FPS,
    OPTION_FPS_PERIODS,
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
      stamps.push(clock);
      clock += workMs;
      return Promise.resolve('painted');
    },
  });
  c.screen = 'game';
  return {
    c, stamps,
    async poll(t) { clock = t; c.frameLoop(t); await settle(); },
  };
}

// Start at 1012 (12 ms after the due boundary 1000) and complete the callback
// `workMs` later, exactly the samples the native re-arm uses.
async function runFirstFrame({ fps, period, workMs }) {
  const h = createHost({ workMs });
  if (fps !== null) h.c.setGameFps(fps);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1012);
  assert.deepEqual(h.stamps, [1012]);
  return h;
}

async function assertNoFrameUntil(h, waitAt, admitAt) {
  const before = h.stamps.length;
  await h.poll(waitAt);
  assert.deepEqual(h.stamps.slice(before), [], `poll ${waitAt} must wait`);
  await h.poll(admitAt);
  assert.deepEqual(h.stamps.slice(before), [admitAt], `poll ${admitAt} must admit`);
}

test('S18-W01/S18-R32-04: 18 fps boundary re-arm (own 30) keeps the pace boundary 1055', async () => {
  // period 55, start 1012, completion 1037: the own delay is 55-25 = 30,
  // which is not a native floor (the clamp fires only below 30), so the
  // frame keeps the next pace boundary 1000 + 55 = 1055 and admits there.
  const h = await runFirstFrame({ fps: 18, period: 55, workMs: 25 });
  const timer = h.c.frameLoop.nativeTimer;
  assert.equal(timer.deadline, 1055, 'the boundary re-arm keeps the pace boundary 1000 + 55');
  assert.equal(timer.floorDeadline, null, 'no completion-floor reservation for a boundary-only clamp');
  await assertNoFrameUntil(h, 1054, 1055);
});

test('S18-W01/S18-R32-04: 22 fps true floor keeps the native floor; boundary re-arm keeps the pace boundary', async () => {
  // period 45, start 1012, completion 1037: the own delay is 45-25 = 20 < 30,
  // so the completion floor binds: due 1067, timerLoop first fires at 1058.
  {
    const h = await runFirstFrame({ fps: 22, period: 45, workMs: 25 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067);
    assert.equal(timer.floorDeadline, 1067);
    await assertNoFrameUntil(h, 1057, 1058);
  }
  // period 45, start 1012, completion 1027 (15 ms work): the own delay is
  // 45-15 = 30, not a native floor, so the boundary keeps 1000 + 45 = 1045
  // and admits there; the old completion+30 floor was the defect.
  {
    const h = await runFirstFrame({ fps: 22, period: 45, workMs: 15 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1045);
    assert.equal(timer.floorDeadline, null);
    await assertNoFrameUntil(h, 1044, 1045);
  }
});

test('S18-W01: short work keeps the approved due-boundary pace and period 50 keeps its floor', async () => {
  // Control: 2 ms work leaves 53 ms, above the floor, so the approved
  // ROP1-B111/B133 due-boundary re-arm still targets 1000 + 55 = 1055 and
  // non-floor gameplay admits at the deadline.
  {
    const h = await runFirstFrame({ fps: 18, period: 55, workMs: 2 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1055);
    assert.equal(timer.floorDeadline, null);
    const before = h.stamps.length;
    await h.poll(1054);
    assert.deepEqual(h.stamps.slice(before), []);
    await h.poll(1055);
    assert.deepEqual(h.stamps.slice(before), [1055]);
  }
  // Control: the 20 fps (50 ms) path is unchanged: completion 1037 + 30 =
  // 1067 with the strict now + 10 > due admission at 1058.
  {
    const h = await runFirstFrame({ fps: null, period: 50, workMs: 25 });
    const timer = h.c.frameLoop.nativeTimer;
    assert.equal(timer.deadline, 1067);
    assert.equal(timer.floorDeadline, 1067);
    await assertNoFrameUntil(h, 1057, 1058);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-wall-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-wall-playtime", async () => {
      const parse = __imp_0_parse;
      const appSource = __imp_2_appSource;
function fixture(wait = 'dialogue') {
  let wall = 1000, raf = 1000;
  const listeners = new Map();
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer'], {
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, session: {
      gamePack: { id: 1 }, snapshot: () => ({ wait, mapId: 17 }) },
    lastSnap: { wait, mapId: 17 }, lastTick: 0, gameTickMs: 55, gameFrame: 0,
    lastMenuTick: 0, lastQuickRetry: 0, lastPlaytimeTick: 1000, playtimeMs: 0,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    timerRun: { minutes: 0, remainingMs: 0, running: false }, quickSaveState: null,
    appHidden: false, paused: false, halt: null, mg: null, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    isRoomIdle: snap => snap.wait === null, paintOwner: { busy: () => false },
    gate: { isCurrent: t => t === 1 }, pack1HostBoundary: { flush() {} },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false, requestAnimationFrame() {}, tickTimer() {},
    gameStep() {}, gameTouchClock: () => raf, Date: { now: () => wall },
    checkMiniRoomExpiry() {}, ensureGameOverOwner: () => null, ensureCreditsOwner: () => null,
    document: { hidden: false, addEventListener(type, fn) { listeners.set(type, fn); } },
    audioOwner: { snapshot: () => ({ ok: false }), pauseBgm() {} },
  });
  const point = appSource.indexOf('let bgmHiddenLive = false;');
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && n.start < point && n.end > point);
  vm.runInContext(appSource.slice(block.start, block.end), c);
  return { c, time(w, r) { wall = w; raf = r; },
    frame(w, r) { wall = w; raf = r; c.frameLoop(r); },
    hide() { c.document.hidden = true; listeners.get('visibilitychange')(); c.appHidden = true; },
    show() { c.document.hidden = false; listeners.get('visibilitychange')(); c.appHidden = false; } };
}

// GameFrame_PlaytimePause0x3d714..738 adds SIGNED currentTime-anchor.
// MIDASKernelManager::currentTime0x690c4 calls ftime, supplied by the
// ARM64 bridge0x1bc080 -> system_clock::now (GOT relocation0x3b1f48).
test('ROP1-B70: playtime follows monotonic elapsed across wall corrections', () => {
  const h = fixture();
  h.frame(1, 1100); assert.equal(h.c.playtimeMs, 100);
  h.frame(999999, 1200); assert.equal(h.c.playtimeMs, 200);
  h.frame(1, 1100); assert.equal(h.c.playtimeMs, 200);
});

test('ROP1-B83: production playtime ignores both directions of wall-clock correction', () => {
  const h = fixture(); let monotonic = 10000;
  h.c.performance = { now: () => monotonic };
  h.c.lastPlaytimeTick = monotonic;
  monotonic = 10100; h.frame(1000, 1100); assert.equal(h.c.playtimeMs, 100);
  monotonic = 10200; h.frame(9000000, 1200); assert.equal(h.c.playtimeMs, 200);
  monotonic = 10350; h.hide(); assert.equal(h.c.playtimeMs, 350);
  monotonic = 21000; h.time(1, 1300); h.show();
  monotonic = 21100; h.frame(2, 1400); assert.equal(h.c.playtimeMs, 450);
});

for (const wait of ['dialogue', 'select', 'movie']) test(`ROP1-B77 / ROP1-B80: ${wait} excludes hidden running playtime`, () => {
  const h = fixture(wait); h.frame(2000, 2000); h.hide();
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

for (let id = 0; id <= 6; id += 1) test(`ROP1-B77 / ROP1-B80: mini${id} excludes its hidden playtime segment`, () => {
  const h = fixture('minigame');
  h.c.mg = { id, controller: { nativeAppTimer: true, active: true, session: {},
    setActive(active) { this.active = active; } } };
  h.frame(2000, 2000); h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

test('ROP1-B65 / ROP1-B77 / ROP1-B80: minimap and Null terminal lifecycle exclude hidden playtime', () => {
  for (const wait of [null, 'gameover']) {
    const h = fixture(wait);
    if (wait === null) h.c.minimapController = { isOpen: () => true, isPainting: () => false, repaint() {} };
    else h.c.lastSnap.pendingRequest = { type: 'gameover', id: 0 };
    h.frame(2000, 2000); h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
    assert.equal(h.c.playtimeMs, 2000);
    assert.equal(h.c.retainedNativePlaytimeAnchor, 12000);
  }
});

// EventMgr_OnMsgEvent 0x37828 installs audio-only Hide/Show (0x4e230/0x4e228);
// GameFrame_HideNotify 0x3d774 alone pauses playtime in the APK. ROP1-B80 applies it to every owner.
test('ROP1-B80: installed event lifecycle banks the partial span once and retains a pre-existing pause', () => {
  const h = fixture('select');
  h.time(2500, 2500); h.hide(); h.hide();
  assert.equal(h.c.playtimeMs, 1500);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.frame(10000, 10000); assert.equal(h.c.playtimeMs, 1500);
  h.time(12000, 12000); h.show(); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2500);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
});

test('S21-03: an inherited paused EventMgr stays paused after real hide/show', () => {
  const h = fixture(); h.c.retainedNativePlaytimePaused = true;
  const checkpoint = { session: h.c.session, request: 1 }; h.c.pendingCheckpointPlaytimeResume = checkpoint;
  h.hide(); h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.pendingCheckpointPlaytimeResume, checkpoint);
  assert.equal(h.c.playtimeMs, 0);
});

// MainFrame_HideNotifySM 0x4e230 and the title/splash owners are sound-only.
// GameFrame_HideNotify 0x3d774 is the only PlaytimePause(1), and it runs
// after a game owner exists. A hide on splash, loading or title must not
// latch the playtime byte or move the anchor.
for (const name of ['splash', 'loading', 'title']) test(`ROP1-B80: ${name} Hide/Show leaves playtime unpaused`, () => {
  const h = fixture(null);
  h.c.screen = name;
  h.time(6000, 6000);
  const tick = h.c.lastPlaytimeTick;
  const paused = h.c.retainedNativePlaytimePaused;
  const played = h.c.playtimeMs;
  h.hide();
  h.show();
  assert.equal(h.c.retainedNativePlaytimePaused, paused);
  assert.equal(h.c.lastPlaytimeTick, tick);
  assert.equal(h.c.playtimeMs, played);
});

test('GameFrame hide banks its partial interval and Show excludes the hidden dwell', () => {
  const h = fixture(null); h.time(2000, 2000); h.hide();
  assert.equal(h.c.retainedNativePlaytimePaused, true); assert.equal(h.c.playtimeMs, 1000);
  h.time(12000, 12000); h.show(); h.frame(13000, 13000);
  assert.equal(h.c.playtimeMs, 2000);
});

// MiniGame_Sla_Move0x52e40..eb4 compares the same wall-clock hold elapsed.
test('ROP1-B70: native mini default clock and holds ignore the wall-clock correction', () => {
  const originalNow = Date.now, descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let wall = 70000, mono = 10000;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => mono } });
  Date.now = () => wall;
  let ctl;
  try {
    const s = new MiniGameSession({ id: 3 }); s.dispatch({ type: 'confirm' });
    const moves = [], dispatch = s.dispatch.bind(s);
    s.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(s, { nativeKeyRender: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    wall = 1; mono = 11100; ctl.step(); assert.equal(moves[0].heldMs, 1100);
  } finally {
    ctl?.destroy(); Date.now = originalNow;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
});

test('ROP1-B83: native mini default clock and holds use monotonic elapsed', () => {
  const originalNow = Date.now, originalPerformanceNow = globalThis.performance.now;
  let wall = 10000, monotonic = 10000;
  Date.now = () => wall;
  globalThis.performance.now = () => monotonic;
  let ctl;
  try {
    const s = new MiniGameSession({ id: 3 }); s.dispatch({ type: 'confirm' });
    const moves = [], dispatch = s.dispatch.bind(s);
    s.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(s, { nativeKeyRender: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    wall = 1; monotonic = 11100; ctl.step(); assert.equal(moves[0].heldMs, 1100);
    wall = 9000000; monotonic = 11200; ctl.step(); assert.equal(moves[1].heldMs, 1200);
  } finally { ctl?.destroy(); Date.now = originalNow; globalThis.performance.now = originalPerformanceNow; }
});

test('ROP1-B70: backward native heat elapsed is clamped and never becomes a host exception', () => {
  const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, { nativeDryerInput: true, now: () => 9000, autoStart: false,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
  s.holding = { index: 0, startMs: 10000 };
  assert.doesNotThrow(() => s.updateHeat(9000)); assert.equal(s.heat[0], 0);
  s.holding = null; s.heat[0] = 500; s.releasedAt[0] = 10000; s.decayDelay[0] = 0;
  s.updateHeat(9000); assert.equal(s.heat[0], 500);
  ctl.destroy();
});

test('ROP1-B83: backward native heat elapsed cannot increase heat', () => {
  const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, { nativeDryerInput: true, now: () => 9000, autoStart: false,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
  s.holding = { index: 0, startMs: 10000 };
  assert.doesNotThrow(() => s.updateHeat(9000)); assert.equal(s.heat[0], 0);
  s.holding = null; s.heat[0] = 500; s.releasedAt[0] = 10000; s.decayDelay[0] = 0;
  s.updateHeat(9000); assert.equal(s.heat[0], 500);
  ctl.destroy();
});

// MIDASKernelManager::currentTime 0x690c4 calls ftime; GameFrame_PlaytimePause
// 0x3d728..0x3d738 and MiniGame_Process 0x53e44..0x53e64 subtract signed wall time.
test('ROP1-B83: real dryer controller ignores wall jumps and clamps a backwards injected span', () => {
  const originalNow = Date.now, originalPerformanceNow = globalThis.performance.now;
  let wall = 100000, monotonic = 10000, ctl;
  Date.now = () => wall; globalThis.performance.now = () => monotonic;
  try {
    const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
    ctl = createMiniGameController(s, { nativeDryerInput: true, autoStart: false,
      scheduler: { requestFrame() { return 1; }, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    monotonic = 10500; wall = 1; ctl.step();
    assert.equal(s.heat[0], 500);
    const elapsed = ctl.nowMs;
    monotonic = 10400; wall = 90000000; ctl.step();
    assert.equal(ctl.nowMs, elapsed);
    assert.equal(s.heat[0], 500);
  } finally { ctl?.destroy(); Date.now = originalNow; globalThis.performance.now = originalPerformanceNow; }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-01-title-preflight-cache.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-01-title-preflight-cache", async () => {
      const extractHostFunctions = __imp_3_extractHostFunctions;
// S20-01: startup title-art preflight must use renderTitle's native-PNG gamma key
// Native: LoadFrame_Process 0x4d6d4 case 3 (0x4d820) -> LoadFrame_loadtitleBack 0x4d4a0 (DM_LoadImage i/RTBP)
// and TitleFrame_Initialize 0x5e23c (SS_LoadSprite s/RCT,s/RMT + DM_LoadImage s/RPA) decode synchronously
// via _knlGrpCreateImagePNG 0x633b8 which reads only IHDR/PLTE/tRNS/IDAT (never gAMA), so TitleFrame_Render
// 0x5de7c frame 0 does zero I/O. Port: renderer.renderTitle (src/render/renderer.js:513) requests
// { discardGamma: true } (key `${url}::native-png-gamma`); preflightStartupTitleArt must preload with the
// same key for pack 1 only, otherwise splash-to-title stalls on 9 fetches.

const root = resolve(__TESTS_DIR, '..');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
// Extract production host functions (not a reimplementation).
const hostSource = extractHostFunctions(appSource, ['preflightStartupTitleArt', 'resolveTitleArt']).source;
const realHostSource = extractHostFunctions(appSource, ['preflightStartupTitleArt', 'resolveTitleArt', 'drawTitle', 'titleOps']).source;
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));

/** Mock renderer mirroring Renderer.loadImage key logic without I/O. */
function mockRenderer() {
  const cache = new Map();
  const calls = [];
  let misses = 0;
  const renderer = {
    cache,
    calls,
    get misses() { return misses; },
    loadImage(url, format, options) {
      calls.push({ url, format, options });
      const key = `${url}${options?.discardGamma ? '::native-png-gamma' : ''}`;
      const hit = cache.get(key);
      if (hit) return Promise.resolve(hit);
      misses += 1;
      const obj = { url, format, key };
      cache.set(key, obj);
      return Promise.resolve(obj);
    },
  };
  return renderer;
}

function host(pack, renderer) {
  const ctx = vm.createContext({
    GAME_PACK: { id: pack },
    manifest,
    singleImage: (m, name) => singleImage(m, name),
    childItems: (name) => groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })),
    loadMenuImagesBounded: (items, load) => Promise.all((items ?? []).map(load)),
    renderer,
    splashLive: () => true,
  });
  vm.runInContext(hostSource, ctx);
  return ctx;
}

function realHost(renderer) {
  const ctx = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage: (m, name) => singleImage(m, name),
    childItems: (name) => groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })),
    loadMenuImagesBounded: (items, load) => Promise.all((items ?? []).map(load)),
    renderer,
    splashLive: () => true,
    gate: { isCurrent: () => true },
    screen: 'title',
    titleLayout,
    titleDrawList,
    TITLE_FRAME_COUNT,
    titleFrame: 0,
    titleBlinkTick: 0,
    sprites,
    directionParts,
    ensureTrack: () => {},
    desiredTrackKey: () => 'bgm:8',
  });
  vm.runInContext(realHostSource, ctx);
  return ctx;
}

test('S20-01: pack1 preflight populates ::native-png-gamma keys for nine TitleFrame PNGs and title frame 0 needs no I/O', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    renderer.setFont({
      measureLine: (text) => ({ width: text.length * 7 }),
      drawLine: () => ({ width: 0, drawn: 0 }),
    });
    let renderResult = null;
    const origRender = renderer.render.bind(renderer);
    renderer.render = async (...args) => { renderResult = await origRender(...args); return renderResult; };
    const ctx = realHost(renderer);
    await ctx.preflightStartupTitleArt('boot');
    await env.settle();

    const bg = singleImage(manifest, 'i/RTBP');
    const corner = singleImage(manifest, 's/RPA');
    const rmts = groupChildren(manifest, 's/RMT').map((i) => i.src);
    assert.equal(rmts.length, 7, 's/RMT has seven children');
    const titleUrls = [bg.src, corner.src, ...rmts];
    for (const url of titleUrls) {
      assert.ok(renderer.cache.has(`${url}::native-png-gamma`), `pack1 cache holds gamma key ${url}::native-png-gamma`);
      assert.equal(renderer.cache.has(url), false, `pack1 cache holds no plain key ${url}`);
    }
    assert.ok(env.requests.length > 0, 'preflight fetches title art');
    // Menu backdrop shares the cached gamma canvas (zero new fetches).
    const reqAfterPreflight = env.requests.length;
    const art = await ctx.resolveTitleArt({ includeMainSprite: false });
    await env.settle();
    assert.equal(env.requests.length, reqAfterPreflight, 'resolveTitleArt menu backdrop hits the preflight cache');
    assert.equal(art.background, await renderer.cache.get(`${bg.src}::native-png-gamma`), 'menu backdrop is the cached gamma canvas');
    // Paint title frame 0 through the production drawTitle -> Renderer.renderTitle path.
    const reqBefore = env.requests.length;
    const cacheBefore = renderer.cache.size;
    await ctx.drawTitle(7);
    await env.settle();
    assert.equal(renderResult, 'painted', 'title frame 0 paints');
    assert.equal(env.requests.length, reqBefore, 'title frame 0 triggers no image fetch');
    assert.equal(renderer.cache.size, cacheBefore, 'renderTitle adds no duplicate canvas');
  } finally {
    env.restore();
  }
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S20-01: pack ${pack} preflight keeps legacy non-gamma keys`, async () => {
    const renderer = mockRenderer();
    const ctx = host(pack, renderer);
    await ctx.preflightStartupTitleArt('boot');
    const bg = singleImage(manifest, 'i/RTBP');
    const corner = singleImage(manifest, 's/RPA');
    const rmts = groupChildren(manifest, 's/RMT').map((i) => i.src);
    for (const url of [bg.src, corner.src, ...rmts]) {
      assert.equal(renderer.cache.has(`${url}::native-png-gamma`), false, `pack${pack} no gamma key for ${url}`);
    }
    const wanted = new Set([bg.src, corner.src, ...rmts]);
    const direct = renderer.calls.filter((c) => wanted.has(c.url));
    assert.ok(direct.every((c) => c.options?.discardGamma !== true), `pack${pack} must not discard gamma`);
  });
}

test('S20-01: resolveTitleArt menu background i/RTBP uses gamma key for pack1 only', async () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const renderer = mockRenderer();
    const ctx = host(pack, renderer);
    await ctx.resolveTitleArt();
    const bg = singleImage(manifest, 'i/RTBP');
    const bgCalls = renderer.calls.filter((c) => c.url === bg.src);
    assert.ok(bgCalls.length >= 1, 'resolveTitleArt loads i/RTBP');
    for (const c of bgCalls) {
      if (pack === 1) assert.equal(c.options?.discardGamma, true, 'pack1 i/RTBP gamma true');
      else assert.notEqual(c.options?.discardGamma, true, `pack${pack} i/RTBP not gamma`);
    }
    // RMM still gamma only for pack1
    const rmmCalls = renderer.calls.filter((c) => groupChildren(manifest, 's/RMM').some((i) => i.src === c.url));
    if (pack === 1) {
      assert.ok(rmmCalls.length > 0 && rmmCalls.every((c) => c.options?.discardGamma === true), 'pack1 RMM gamma');
    } else {
      assert.ok(rmmCalls.every((c) => c.options?.discardGamma !== true), `pack${pack} RMM not gamma`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b241-help-contact-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b241-help-contact-text", async () => {
/**
 * Approved ROP1-B241 (S20-V01), owner decisions 2026-11-13:
 * "게임 문의에 이메일을 nostalgic9ine@gmail.com 으로 변경. 전화번호 삭제."
 * followed by "홈페이지 문구도 제거해줘." - the game-inquiry page now shows
 * only the e-mail label and address.
 *
 * Native rule: loadCommon 0x5bf50-0x5bf5c loads linked bank 3 't/RTH_TOUCH';
 * HelpMenu_setText 0x499e8-0x49a18 selects bank3[topic+8] (body 13 for topic 5
 * '게임 문의') and lays it out at width 0x60 with six-line pages
 * (HF_GetLineCount 0x47410; /6 magic 0x2aaaaaab at 0x49b5c; six lines at
 * 0x49aa4). The port draws the same bank through createHelpMenu ->
 * helpPlan('body-lines'); the approved correction lives in the pack-1 text
 * layer only (src/resources/native-help-text.js). Shipped assets are untouched.
 */

const APPROVED_BODY = '이메일 :;nostalgic9ine@gmail.com';
// Shipped APK t/RTH_TOUCH entry 13 (VFS payload 3797871 + byteOffset 1289),
// kept here so the width oracle still pins the original native layout.
const SHIPPED_BODY = '홈페이지 :;www.eamobile;.co.kr;이메일 :;surpport@eamobile.co.kr;전화 :;02-559-8787';
// Digest of entries 0..12,14,15 (everything except the approved entry 13) as
// `${id}\0${text}\n`, UTF-8, after the Approved ROP1-B22/B24/B254 corrections.
// Re-stamped for ROP1-B254 (S08-Y03); the base value for the pre-B254 text was
// c253d4ecfb7a2f2c20e7ccc55c6dc6d6c2aae03d8571273ff1bde4b797be231b.
// Approved ROP1-B288 (S08-02) retarget: entries 10/15 gain one space each
// ('여러개의' -> '여러 개의', '여러가지' -> '여러 가지' in
// src/resources/native-help-text.js); the post-B254 value was
// 46430ed32a2c2a30ac9db5c054152f86f4e95de8fff79745401deabfe9b33e1c.
// Approved ROP1-B313 (S08-01) retarget: entry 12 '어플리케이션' -> '애플리케이션' in
// src/resources/native-help-text.js; the post-B288 value was
// 2424fc9b21a7bc5314e5183bb5d8f53c20a52d596a5285dd3b1392847167f2da.
// Approved ROP1-B327 (S08-01) retarget: entry 9 '인물파일' -> '인물 파일' and
// '키워드파일' -> '키워드 파일' in src/resources/native-help-text.js; the post-B313 value was
// 2d8ee5a2405c11b45a3c8dd0e0625b70143b3dddf40ea82836193d4675392d60.
// Approved ROP1-B348 (S08-R32-01) retarget: entry 3 '게임진행방식' -> '게임 진행 방식',
// entry 9 '게임저장' -> '게임 저장', '미니맵보기' -> '미니맵 보기', '메뉴열기' -> '메뉴 열기',
// entry 15 '강제종료' -> '강제 종료' in src/resources/native-help-text.js; '확인키' stays joined.
// HelpMenu_Render 0x49d1c 0x49da4..0x49db4, HelpMenu_setText 0x499c8 0x499e8..0x49a18; the post-B327 value was
// 1673971e47ba80d9cedd5d1395220f8a408102a45fd72fb4cee3f1ebcc2d5aab.
// Approved ROP1-B382 (S08-03) retarget: entry 9 '아이콘1번째' -> '아이콘 1번째' (and 2..5),
// 'MAP아이콘' -> 'MAP 아이콘', 'MENU아이콘' -> 'MENU 아이콘' in
// src/resources/native-help-text.js; '맵터치' stays joined; the post-B348 value was
// 5e0db03f2764f810e08768e3d3de6224a86913518fa964d2b0bd2d6591f37386.
const OTHER_ENTRIES_SHA256 = 'bb2616c187f33809b83fcc6f982b6c16df9664d22e25ff26977dfe0c9458854f';

const glyphText = (line) => line.items
  .filter((it) => it.kind === 'glyph' || it.kind === 'icon')
  .map((it) => it.char ?? it.letter).join('');

test('ROP1-B241: drawn game-inquiry body carries only the new e-mail', () => {
  assert.equal(HELP_TOPIC_COUNT, 8);
  assert.equal(getHelpTopic(5).title, '게임 문의');
  assert.equal(getHelpTopic(5).bodyId, 13);
  assert.equal(getHelpBody(5), APPROVED_BODY);
  // Owner decision 2026-11-13: no homepage label/address, no telephone
  // label/number and none of the shipped misspelling remain.
  for (const gone of ['홈페이지', 'eamobile', '.co.kr', '전화', '02-559-8787', 'surpport']) {
    assert.ok(!getHelpBody(5).includes(gone), `topic 5 must not contain ${gone}`);
  }
  // Every other bank entry is the shipped base text, except the
  // Approved ROP1-B288 spacing corrections in entries 10 and 15, the
  // Approved ROP1-B313 spelling correction in entry 12 and the
  // Approved ROP1-B327 notebook-name spacing in entry 9.
  const other = getHelpBank()
    .filter((entry) => entry.id !== 13)
    .map((entry) => `${entry.id}\u0000${entry.text}\n`).join('');
  assert.equal(createHash('sha256').update(other, 'utf8').digest('hex'), OTHER_ENTRIES_SHA256);
});

test('ROP1-B241: the support bank (t/RTI) is not drawn in pack 1 and stays shipped', () => {
  // InfoMenu_Render 0x4970c-0x49718 reads bank 4 ids 7 and 8 only
  // (getLinkedText(4, r5+7) for r5=0,1); the port has no pack-1 consumer of
  // TRTI_BANK, so entries 3 ('02-565-8062') and 5 (old e-mail) stay archival.
  assert.equal(TRTI_BANK.length, 9);
  assert.equal(TRTI_BANK[3], '02-565-8062');
  assert.equal(TRTI_BANK[5], 'surpport@eamobile.co.kr');
  for (let topic = 0; topic < HELP_TOPIC_COUNT; topic++) {
    const drawn = helpPlan(createHelpMenu({ topic, phase: 'ingame' }))
      .ops.filter((op) => op.op === 'body-lines')
      .flatMap((op) => op.lines).map(glyphText).join('\n');
    assert.ok(!drawn.includes('02-565-8062'), `topic ${topic} draws the support number`);
    assert.ok(!drawn.includes('surpport@eamobile.co.kr'), `topic ${topic} draws the support e-mail`);
  }
});

test('ROP1-B241: topic 5 paginates to one three-line page and drops the scrollbar (ROP1-B210 re-derived)', () => {
  const pages = paginateHelpBody(getHelpBody(5), { iconsEnabled: false, defaultColor: helpDefaultColor(5) });
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0].lines.map(glyphText), [
    '이메일 :', 'nostalgic9ine', '@gmail.com',
  ]);
  // HF_GetByteLenPrintable width 96: ASCII occupies 7 px with a pen+6 wrap
  // test, so the 23-character address wraps at 13 characters (91 px <= 96).
  assert.deepEqual(pages[0].lines.map((line) => line.width), [47, 91, 70]);
  for (const line of pages[0].lines) assert.ok(line.width <= 96, `line '${glyphText(line)}' overflows`);
  // The shipped text needed a second page (8 printable lines -> floor(7/6)+1).
  assert.equal(paginateHelpBody(SHIPPED_BODY, { iconsEnabled: false, defaultColor: helpDefaultColor(5) }).length, 2);
  // Topic bar keeps eight topics; only the page count changed.
  const geo = helpGeometryOf('ingame');
  assert.equal(helpTitleBar(geo.title.x, geo.title.y).segments.length, 8);
});

test('ROP1-B241: the production help plan paints the corrected topic in both phases', () => {
  for (const phase of ['ingame', 'nogame']) {
    const state = createHelpMenu({ topic: 5, phase });
    assert.equal(state.pageCount, 1);
    const plan = helpPlan(state);
    const title = plan.ops.find((op) => op.op === 'text' && op.align === 'center');
    assert.equal(title.text, '게임 문의');
    const body = plan.ops.filter((op) => op.op === 'body-lines');
    assert.equal(body.length, 1);
    const lines = body[0].lines.map(glyphText);
    assert.deepEqual(lines, [
      '이메일 :', 'nostalgic9ine', '@gmail.com',
    ]);
    assert.ok(lines.includes('@gmail.com'));
    assert.equal(body[0].pageCount, 1);
    assert.ok(!lines.some((line) => line.includes('전화') || line.includes('02-559-8787')));
    assert.ok(!lines.some((line) => line.includes('홈페이지') || line.includes('eamobile')));
    assert.ok(!plan.ops.some((op) => op.op === 'scrollbar'), 'single page must not paint the scrollbar');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b315-quiz.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b315-quiz", async () => {
/**
 * Approved ROP1-B315 (S20-01, round 28): quiz-answer '맞췄' -> '맞혔'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_50 /
 * mf/_FILE_M_118 strings verbatim, so the APK prints the shipped
 * '맞췄' on map 50 #129 and map 118 #35. The port serves the standard
 * '맞혔' for those map/text ids only (src/render/text.js).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const B315 = [
  [50, 129, '정답을 맞췄', '정답을 맞혔'],
  [118, 35, '답을 맞췄', '답을 맞혔'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B315 (S20-01): quiz ' + "맞췄" + ' corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B315) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    // Map 118:35 also carries ROP1-B365 ('눈치없는' -> '눈치 없는').
    const expected = (mapId === 118 && textId === 35)
      ? shipped.replace(oldWord, newWord).replace('눈치없는', '눈치 없는')
      : shipped.replace(oldWord, newWord);
    assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction(s)`);
    assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
  }
});

test('ROP1-B315 (S20-01): production path serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B315) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const before = layoutGlyphs(mapText(mapId, textId), mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B315 (S20-01): SERVED_TEXT_OVERRIDES declare the two overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of [[50, 129], [118, 35]]) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, textId === 35 ? 'ROP1-B315 + ROP1-B365' : 'ROP1-B315', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b316-wish.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b316-wish", async () => {
/**
 * Approved ROP1-B316 (S20-02, round 28): map 108 '바래' -> '바라'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_108
 * strings verbatim, so the APK prints the shipped '후회속에서 ... 바래.'
 * on map 108 #49. The port serves '후회 속에서 ... 바라.' for that id
 * only (src/render/text.js). The inner '고통스러워 하길' join belongs
 * to ROP1-B321; this test pins the two B316 fixes.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B316 (S20-02): wish corrections are scoped to Pack 1 and the exact id', () => {
  const shipped = mapText(108, 49);
  assert.ok(shipped.includes('후회속에서'), 'map 108:49 ships 후회속에서');
  assert.ok(shipped.includes('바래.'), 'map 108:49 ships 바래.');
  const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId: 108, textId: 49 });
  assert.ok(corrected.includes('후회 속에서'), 'map 108:49 serves 후회 속에서');
  assert.ok(corrected.includes('바라.'), 'map 108:49 serves 바라.');
  assert.ok(!corrected.includes('후회속에서'), 'map 108:49 drops 후회속에서');
  assert.ok(!corrected.includes('바래.'), 'map 108:49 drops 바래.');
  // The 고통스러워 join is owned by ROP1-B321 and composes into the same
  // combined entry at HEAD, so served carries all three fixes.
  assert.ok(corrected.includes('고통스러워하길'), 'map 108:49 serves 고통스러워하길 via ROP1-B321');
  assert.equal(corrected, '이젠 네 차례야. 후회 속에서 영원히 고통스러워하길 바라.',
    'map 108:49 serves the combined B316+B321 wording');
  assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId: 108, textId: 49 }), shipped,
    'map 108:49 pack 2 keeps shipped wording');
});

test('ROP1-B316 (S20-02): production path keeps the 1-page 2-line shape', () => {
  const shipped = mapText(108, 49);
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(108);
  assert.equal(session.mapString(49, { chunkId: 0, offset: 0 }), shipped,
    'map 108:49 session serves the shipped rawText');
  const shape = layoutGlyphs(shipped, 108, 49, 1);
  assert.ok(shape.glyphs.includes('후회 속에서'), 'map 108:49 production layout serves 후회 속에서');
  assert.ok(shape.glyphs.includes('바라.'), 'map 108:49 production layout serves 바라.');
  assert.ok(!shape.glyphs.includes('바래.'), 'map 108:49 production layout drops 바래.');
  const before = layoutGlyphs(shipped, 108, 49, 2);
  assert.equal(shape.pages, before.pages, 'map 108:49 page count unchanged');
  assert.deepEqual(shape.lines, before.lines, 'map 108:49 lines per page unchanged');
});

test('ROP1-B316 (S20-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_108']?.[49];
  assert.ok(o, 'mf/_FILE_M_108#49 must be declared');
  assert.equal(o.vfs, mapText(108, 49), 'mf/_FILE_M_108#49 vfs must equal the served JSON string');
  assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId: 108, textId: 49 }),
    'mf/_FILE_M_108#49 port must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B316 + ROP1-B321', 'mf/_FILE_M_108#49 approved id');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b317-misspellings.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b317-misspellings", async () => {
/**
 * Approved ROP1-B317 (S20-03, round 28): plain misspellings.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves mf/_FILE_M_* strings verbatim, so the APK prints the
 * shipped misspellings. The port serves the standard spellings for
 * those map/text ids only (src/render/text.js). '말예요'->'말이에요'
 * adds one glyph; '되뇌이며'->'되뇌며' removes one; the box keeps its
 * lines and pages (production layout 218/3 measured).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const B317 = [
  [10, 49, '배개', '베개'],
  [10, 50, '배개', '베개'],
  [10, 51, '배개', '베개'],
  [28, 24, '배개', '베개'],
  [102, 31, '헤메려면', '헤매려면'],
  [47, 13, '쳐박혀', '처박혀'],
  [110, 35, '되뇌이며', '되뇌며'],
  [103, 45, '뭉게질', '뭉개질'],
  [5, 55, '요컨데', '요컨대'],
  [1, 72, '말예요', '말이에요'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B317 (S20-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  // Strings later extended by ROP1-B319/B321 carry more than this fix, so
  // the exact-equality pin only applies to the single-fix ids.
  const COMPOSED = new Set(['102:31', '47:13', '103:45', '1:72']);
  for (const [mapId, textId, oldWord, newWord] of B317) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
  }
  // map 47 #13 also carries ROP1-B321 ('저 쪽') and map 1 #72 ROP1-B319
  // ('운건데'); those ids compose at their own commits.
});

test('ROP1-B317 (S20-03): production path keeps every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B317) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const before = layoutGlyphs(mapText(mapId, textId), mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B317 (S20-03): SERVED_TEXT_OVERRIDES declare the ten overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  // Four strings were later extended by ROP1-B319 ('할 거야',
  // '질 때까지', '운 건데') / B321 ('저쪽'); their declarations carry both ids.
  const COMBINED = new Map([
    ['102:31', 'ROP1-B317 + ROP1-B319'],
    ['103:45', 'ROP1-B317 + ROP1-B319'],
    ['1:72', 'ROP1-B317 + ROP1-B319'],
    ['47:13', 'ROP1-B317 + ROP1-B321'],
  ]);
  for (const [mapId, textId] of B317.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, COMBINED.get(`${mapId}:${textId}`) ?? 'ROP1-B317', `${bank}#${textId} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b318-loanwords.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b318-loanwords", async () => {
/**
 * Approved ROP1-B318 (S20-04, round 28): non-standard loanwords.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280, CSV_getText 0x4a7a4 (ItemData_getName 0x4a8cc,
 * ItemData_getDsc 0x4a8b8, CharListInfo_getDsc 0x4a868,
 * KeywordData_getDsc 0x4a840) and MiniGame_DrawPopUp 0x5390c (via
 * getLinkedText on t/_T_M_TOUCH) all serve shipped text verbatim.
 * The port serves the standard spellings (캐비닛, 메시지, 블록, 리모컨,
 * 알코올, 도어록, 에어컨, 플래시, 콘셉트, 오마주, 달걀프라이, 사이코) for
 * exactly the approved ids: map dialogue via APPROVED_OPENING_TEXT,
 * items/characters/keywords via catalogs.js getters, minigame popups
 * via src/minigames/constants.js. Keyword 64 is unreachable in the
 * shipped APK (no op56(64,*)) and port-reachable via ROP1-B126; the
 * port corrects it there too. '도어록' with no space keeps every box,
 * including map 25 #31 (production layout 218/3 measured).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const B318_MAPS = [
  [1, 34, '캐비넷', '캐비닛'], [1, 37, '캐비넷', '캐비닛'], [1, 57, '캐비넷', '캐비닛'],
  [1, 58, '캐비넷', '캐비닛'], [1, 63, '캐비넷', '캐비닛'],
  [5, 9, '캐비넷', '캐비닛'], [5, 14, '캐비넷', '캐비닛'], [5, 34, '캐비넷', '캐비닛'],
  [5, 75, '캐비넷', '캐비닛'], [5, 77, '캐비넷', '캐비닛'], [5, 78, '캐비넷', '캐비닛'],
  [5, 79, '캐비넷', '캐비닛'], [5, 82, '캐비넷', '캐비닛'], [5, 85, '캐비넷', '캐비닛'],
  [5, 91, '캐비넷', '캐비닛'], [5, 92, '캐비넷', '캐비닛'], [5, 95, '캐비넷', '캐비닛'],
  [5, 97, '캐비넷', '캐비닛'],
  [5, 102, '메세지', '메시지'], [5, 105, '메세지', '메시지'], [12, 42, '메세지', '메시지'],
  [19, 26, '메세지', '메시지'], [110, 23, '메세지', '메시지'],
  [20, 0, '블럭', '블록'], [20, 12, '블럭', '블록'],
  [30, 2, '리모콘', '리모컨'], [31, 35, '리모콘', '리모컨'], [31, 73, '리모콘', '리모컨'],
  [31, 90, '리모콘', '리모컨'], [31, 91, '리모콘', '리모컨'],
  [12, 22, '알콜', '알코올'], [12, 25, '알콜', '알코올'], [104, 46, '알콜', '알코올'],
  [118, 32, '에어콘', '에어컨'], [51, 11, '플래쉬', '플래시'],
  [51, 129, '컨셉', '콘셉트'], [50, 35, '오마쥬', '오마주'],
  [50, 11, '계란후라이', '달걀프라이'], [4, 19, '싸이코', '사이코'],
  [22, 48, '도어락', '도어록'], [25, 31, '도어락', '도어록'],
  [25, 37, '도어락', '도어록'], [25, 40, '도어락', '도어록'],
  [25, 42, '도어락', '도어록'], [26, 85, '도어락', '도어록'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B318 (S20-04): loanword corrections are scoped to Pack 1 and the exact map ids', () => {
  // Strings later extended by ROP1-B319/B320/B322/B358 carry more than this
  // fix, so the exact-equality pin only applies to the single-fix ids.
  const COMPOSED = new Set(['5:97', '26:85', '104:46', '51:11', '50:35', '50:11', '118:32', '20:12', '5:77', '5:14']);
  for (const [mapId, textId, oldWord, newWord] of B318_MAPS) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
  }
  // Map 25 string 31 now serves '도어록' (no space, same glyph count as
  // shipped '도어락'): 1 line at width 218, identical to shipped.
});

test('ROP1-B318 (S20-04): production path keeps every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B318_MAPS) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const before = layoutGlyphs(mapText(mapId, textId), mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B318 (S20-04): item, character and keyword rows serve standard spellings through catalogs', () => {
  // Item names reach every consumer (bag, popups, transfer list).
  for (const id of [49, 50]) {
    assert.equal(getItemName(catalogs, id), '리모컨', `item ${id} name serves 리모컨`);
    assert.ok(catalogs.groups['0'].rows[id].name.includes('리모콘'), `item ${id} raw keeps 리모콘`);
  }
  assert.equal(getItemDsc(catalogs, 48), '리모컨을 꺼내고 남은 비닐 뭉치', 'item 48 dsc serves 리모컨 (ROP1-B372 spacing)');
  assert.equal(getCharacterDsc(catalogs, 17), '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'char 17 serves 알코올 (ROP1-B372 spacing)');
  assert.equal(getCharacterDsc(catalogs, 18), '질식사. 알코올 중독자였을 가능성 있음.', 'char 18 serves 알코올');
  assert.ok(getKeywordDsc(catalogs, 64).includes('알코올중독'), 'kw64 serves 알코올중독');
  assert.ok(!getKeywordDsc(catalogs, 64).includes('알콜중독'), 'kw64 drops 알콜중독');
  // Production paths: transfer list, acquisition popup, keyword page.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(0);
  const snap = { ...session.snapshot(), inventory: [49] };
  const transfer = describeTransfer(snap, catalogs, { slot: 0 });
  assert.equal(transfer.name, '리모컨', 'transfer list serves 리모컨');
  const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: 49 } }, catalogs);
  assert.equal(popup.subject, '리모컨', 'acquisition popup serves 리모컨');
  assert.equal(popup.text, getItemDsc(catalogs, 49), 'acquisition popup serves item 49 dsc');
  const popup48 = describePopup({ wait: 'popup', popup: { type: 0, itemId: 48 } }, catalogs);
  assert.equal(popup48.text, '리모컨을 꺼내고 남은 비닐 뭉치', 'acquisition popup serves 리모컨 dsc for item 48');
  const detail = createKeywordDetail({ id: 64, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('알코올중독'), 'keyword 64 page serves 알코올중독');
  assert.ok(!detail.text.includes('알콜중독'), 'keyword 64 page drops 알콜중독');
});

test('ROP1-B318 (S20-04): minigame popups serve 블록 / 도어록 with unchanged rows', () => {
  assert.equal(INSTRUCTION_TEXTS[8], '흩어진 블록을 순서대로 배열하라', 'minigame 8 serves 블록');
  assert.equal(INSTRUCTION_TEXTS[9], '화면터치:블록이동;확인:완료', 'minigame 9 serves 블록');
  assert.equal(INSTRUCTION_TEXTS[18], '도어록 해제', 'minigame 18 serves 도어록');
  assert.equal(instructionFor(2), '흩어진 블록을 순서대로 배열하라', 'puzzle instruction serves 블록');
  assert.equal(successTextFor(5), '도어록 해제', 'lock success serves 도어록');
  const mg = readAssetJson('minigames');
  for (const [i, oldWord, newWord] of [[8, '블럭', '블록'], [9, '블럭', '블록'], [18, '도어락', '도어록']]) {
    const shipped = mg.entries[i].text;
    const rows = (t) => new Set(layoutMiniPopupText(t, 0, 0, 85).map((g) => g.y)).size;
    assert.equal(rows(INSTRUCTION_TEXTS[i]), rows(shipped), `minigame ${i} popup rows unchanged`);
    assert.ok(INSTRUCTION_TEXTS[i].includes(newWord), `minigame ${i} serves ${newWord}`);
  }
});

test('ROP1-B318 (S20-04): SERVED_TEXT_OVERRIDES declare the map, catalog and minigame overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  // Strings later extended by B319/B320/B322/B358 carry both ids.
  const COMBINED = new Map([
    ['5:97', 'ROP1-B318 + ROP1-B322'], ['26:85', 'ROP1-B318 + ROP1-B320'],
    ['104:46', 'ROP1-B318 + ROP1-B322'], ['51:11', 'ROP1-B318 + ROP1-B322'],
    ['50:35', 'ROP1-B318 + ROP1-B319'], ['50:11', 'ROP1-B318 + ROP1-B319'],
    ['118:32', 'ROP1-B318 + ROP1-B319'], ['20:12', 'ROP1-B318 + ROP1-B321'],
    ['5:77', 'ROP1-B318 + ROP1-B358'],
    ['5:14', 'ROP1-B318 + ROP1-B365'],
  ]);
  for (const [mapId, textId] of B318_MAPS.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, COMBINED.get(`${mapId}:${textId}`) ?? 'ROP1-B318', `${bank}#${textId} approved id`);
  }
  const catCases = [
    ['i/RDI0', 48, catalogs.groups['0'].rows[48].dsc, getItemDsc(catalogs, 48)],
    ['i/RDI0', 49, catalogs.groups['0'].rows[49].name, getItemName(catalogs, 49)],
    ['i/RDI0', 50, catalogs.groups['0'].rows[50].name, getItemName(catalogs, 50)],
    ['i/RDI5', 17, catalogs.groups['5'].rows[17].dsc, getCharacterDsc(catalogs, 17)],
    ['i/RDI5', 18, catalogs.groups['5'].rows[18].dsc, getCharacterDsc(catalogs, 18)],
    ['i/RDI6_touch', 64, catalogs.groups['6'].rows[64].dsc, getKeywordDsc(catalogs, 64)],
  ];
  const catalogIds = new Map([
    ['i/RDI0#48', 'ROP1-B318 + ROP1-B372'],
    ['i/RDI5#17', 'ROP1-B318 + ROP1-B372'],
    // Keyword 64 also carries ROP1-B389 (그만두었을) and ROP1-B391 (오래전에).
    ['i/RDI6_touch#64', 'ROP1-B318 + ROP1-B389 + ROP1-B391'],
  ]);
  for (const [bank, id, vfs, port] of catCases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, catalogIds.get(`${bank}#${id}`) ?? 'ROP1-B318', `${bank}#${id} approved id`);
  }
  const mg = readAssetJson('minigames');
  for (const i of [8, 9, 18]) {
    const o = overrides['t/_T_M_TOUCH']?.[i];
    assert.ok(o, `t/_T_M_TOUCH#${i} must be declared`);
    assert.equal(o.vfs, mg.entries[i].text, `t/_T_M_TOUCH#${i} vfs must equal minigames.json`);
    assert.equal(o.port, INSTRUCTION_TEXTS[i], `t/_T_M_TOUCH#${i} port must equal bundled constants`);
    assert.equal(o.approvedId, 'ROP1-B318', `t/_T_M_TOUCH#${i} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b319-depnouns.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b319-depnouns", async () => {
/**
 * Approved ROP1-B319 (S20-05, round 28): dependent/unit nouns joined
 * or split against the standard.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280, CSV_getText 0x4a7a4 and MiniGame_DrawPopUp 0x5390c serve
 * shipped text verbatim. The port serves the standard spacing for
 * exactly the approved ids (map dialogue via APPROVED_OPENING_TEXT,
 * ending/keyword rows via catalogs.js getters, minigame 16 via
 * constants.js). A box that would add lines/pages or push
 * punctuation to a line start is left as shipped (measured at
 * production geometry: dialogue 218x3, keyword 177, char 218x3,
 * minigame popup 85). Map 50 #31 removes a line with both joins
 * together and no punctuation line start, so it is applied.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
/** [mapId, textId, shipped fragment, standard fragment] (one row per noun). */
const B319 = [
  [102, 31, '할거야', '할 거야'], [103, 45, '질때까지', '질 때까지'],
  [1, 72, '운건데', '운 건데'], [50, 35, '어느정도', '어느 정도'],
  [50, 11, '그정도', '그 정도'], [12, 68, '이럴수가', '이럴 수가'],
  [50, 44, '이럴수가', '이럴 수가'], [50, 44, '한건데', '한 건데'],
  [112, 61, '그럴수가', '그럴 수가'], [4, 26, '갈때까지', '갈 때까지'],
  [16, 16, '을때부터', '을 때부터'], [16, 19, '을때', '을 때'],
  [24, 7, '을때까지', '을 때까지'], [24, 7, '할텐데', '할 텐데'],
  [24, 88, '럴때일수록', '럴 때일수록'], [102, 72, '울때까지', '울 때까지'],
  [104, 24, '할때', '할 때'], [109, 95, '을때는', '을 때는'],
  [116, 7, '설때', '설 때'], [2, 26, '너나할것', '너나 할 것'],
  [3, 52, '다른것', '다른 것'], [3, 98, '이런것', '이런 것'],
  [51, 9, '같은것', '같은 것'], [116, 118, '그런것', '그런 것'],
  [118, 90, '놀랄것', '놀랄 것'], [50, 58, '나올줄', '나올 줄'],
  [1, 10, '는거야', '는 거야'], [1, 46, '질거라', '질 거라'],
  [1, 46, '이정도', '이 정도'], [3, 26, '린거야', '린 거야'],
  [3, 36, '을거야', '을 거야'], [4, 2, '는거지', '는 거지'],
  [4, 5, '된거지', '된 거지'], [4, 87, '런거다', '런 거다'],
  [7, 0, '는거야', '는 거야'], [7, 28, '은거예요', '은 거예요'],
  [7, 46, '는거예요', '는 거예요'], [7, 46, '들어올릴테니', '들어올릴 테니'],
  [9, 50, '는거지', '는 거지'], [13, 16, '는거야', '는 거야'],
  [13, 27, '인거야', '인 거야'],
  [16, 10, '은거죠', '은 거죠'], [16, 13, '는거지', '는 거지'],
  [16, 45, '는거니', '는 거니'],
  [18, 4, '일거라', '일 거라'], [19, 33, '을거야', '을 거야'],
  [19, 33, '어느정도', '어느 정도'], [20, 1, '는거야', '는 거야'],
  [21, 30, '한건가', '한 건가'], [21, 50, '을거예요', '을 거예요'],
  [22, 7, '을거라', '을 거라'], [22, 17, '쁠거야', '쁠 거야'],
  [22, 26, '할거라', '할 거라'], [26, 59, '온거지', '온 거지'],
  [30, 4, '는건가', '는 건가'], [32, 23, '는거야', '는 거야'],
  [33, 46, '한거야', '한 거야'], [50, 128, '들거야', '들 거야'],
  [51, 55, '런건가', '런 건가'], [51, 61, '린거야', '린 거야'],
  [51, 68, '말거예요', '말 거예요'], [51, 102, '할거라', '할 거라'],
  [101, 43, '을거야', '을 거야'], [102, 18, '을거라', '을 거라'],
  [107, 5, '는거야', '는 거야'], [112, 4, '는거야', '는 거야'],
  [114, 26, '는거야', '는 거야'], [116, 78, '을거야', '을 거야'],
  [116, 163, '한거야', '한 거야'], [117, 109, '린거야', '린 거야'],
  [118, 10, '는거야', '는 거야'], [118, 34, '는거지', '는 거지'],
  [118, 41, '인거야', '인 거야'], [118, 47, '는거야', '는 거야'],
  [118, 49, '는거예요', '는 거예요'], [118, 51, '는거예요', '는 거예요'],
  [118, 32, '있는거예요', '있는 거예요'],
  [112, 66, '는거죠', '는 거죠'], [0, 36, '두번째', '두 번째'],
  [5, 46, '첫번째', '첫 번째'], [9, 0, '두번째', '두 번째'],
  [12, 55, '다섯번째', '다섯 번째'], [12, 61, '다섯번째', '다섯 번째'],
  [51, 138, '첫번째', '첫 번째'], [100, 5, '첫번째', '첫 번째'],
  [102, 45, '두번째', '두 번째'], [102, 48, '두번째', '두 번째'],
  [102, 74, '두번째', '두 번째'], [102, 76, '두번째', '두 번째'],
  [109, 32, '첫번째', '첫 번째'], [117, 98, '두번째', '두 번째'],
  [1, 55, '어느정도', '어느 정도'], [1, 55, '할텐데', '할 텐데'],
  [3, 15, '이정도', '이 정도'], [4, 70, '이정도', '이 정도'],
  [7, 48, '어느정도', '어느 정도'], [16, 54, '이정도', '이 정도'],
  [18, 20, '아래정도', '아래 정도'], [19, 40, '어느정도', '어느 정도'],
  [28, 23, '절반정도', '절반 정도'], [50, 43, '무서울정도', '무서울 정도'],
  [50, 45, '이정도', '이 정도'], [103, 11, '어느정도', '어느 정도'],
  [1, 36, '할테니', '할 테니'], [102, 38, '할텐데', '할 텐데'],
  [103, 33, '않았을텐데', '않았을 텐데'], [104, 53, '보았을텐데', '보았을 텐데'],
  [16, 35, '있을텐데', '있을 텐데'], [24, 11, '말테니', '말 테니'],
  [118, 66, '할테니', '할 테니'], [18, 2, '걸테지', '걸 테지'],
  [51, 7, '수 밖에', '수밖에'],
  [101, 14, '수 밖에', '수밖에'], [116, 105, '수 밖에', '수밖에'],
  [118, 61, '수 밖에', '수밖에'], [1, 5, '진행중인', '진행 중인'],
  [9, 55, '심증 뿐,', '심증뿐,'],
  [18, 6, '허강민 뿐', '허강민뿐'], [20, 42, '셋 뿐', '셋뿐'],
  [112, 47, '심증 뿐', '심증뿐'],
  [51, 107, '린거라', '린 거라'], [51, 111, '된거야', '된 거야'],
  [51, 118, '진거야', '진 거야'], [51, 123, '할거야', '할 거야'],
  [51, 184, '싼거야', '싼 거야'], [51, 206, '간거야', '간 거야'],
  [102, 49, '닐거야', '닐 거야'], [104, 58, '는걸까', '는 걸까'],
  [108, 34, '간거야', '간 거야'], [109, 59, '른건가', '른 건가'],
  [109, 60, '된거야', '된 거야'], [109, 89, '른건가', '른 건가'],
  [109, 93, '런거야', '런 거야'], [110, 34, '될거야', '될 거야'],
  [114, 34, '된걸까', '된 걸까'], [116, 137, '할거지', '할 거지'],
  [118, 2, '닌거같', '닌 거 같'], [118, 69, '할거면', '할 거면'],
  [22, 24, '필요해질 지 모', '필요해질지 모'], [33, 60, '시도할 지 모', '시도할지 모'],
  [7, 16, '다섯개의', '다섯 개의'], [117, 51, '한명은', '한 명은'],
  [0, 10, '일행중에', '일행 중에'], [24, 26, '셋중에', '셋 중에'],
  [116, 7, '할거지', '할 거지'],
  [50, 31, '두 개 뿐', '두 개뿐'], [50, 31, '수 밖', '수밖'],
];
const B319_LEFT = [
  [50, 8, '드릴수도'], [115, 9, '이럴수가'], [2, 37, '는거야'],
  [13, 31, '인거야'], [17, 61, '는거야'],
  // Map 20:38 '우리들 뿐' is corrected under ROP1-B364 (with ROP1-B363).
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B319 (S20-05): dependent-noun spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B319) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Left as shipped (layout): each keeps the shipped fragment through pack 1.
  for (const [mapId, textId, word] of B319_LEFT) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B319 (S20-05): production path keeps every dialogue box within its lines', () => {
  const seen = new Set();
  for (const [mapId, textId] of B319.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (key === '50:31') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Map 50 #31: both joins together remove a line (3 -> 2) with no
  // punctuation line start; the review proved either join alone does
  // not reach the 2-line shape.
  {
    const shipped = mapText(50, 31);
    const before = textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId: 2, mapId: 50, textId: 31,
    });
    const after = textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId: 1, mapId: 50, textId: 31,
    });
    const lineTexts = (laid) => laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    assert.deepEqual(lineTexts(before), [
      '하긴, 선택지가 두 개 뿐이니 이거 아니',
      '면 저걸 택할 수 밖엔 없었겠지요. 하하',
      '하.',
    ], 'map 50:31 shipped 3 lines');
    assert.deepEqual(lineTexts(after), [
      '하긴, 선택지가 두 개뿐이니 이거 아니면',
      '저걸 택할 수밖엔 없었겠지요. 하하하.',
    ], 'map 50:31 serves 2 lines');
    for (const line of lineTexts(after)) {
      assert.ok(!'.,!?;:'.includes(line[0]), 'map 50:31 no punctuation line start');
    }
  }
  // Left-as-shipped strings are still reachable through the session.
  for (const [mapId, textId] of B319_LEFT.map(([m, t]) => [m, t])) {
    const fresh = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    fresh.loadMap(mapId);
    assert.equal(fresh.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
  }
});

test('ROP1-B319 (S20-05): catalog rows and minigame 16 serve standard spacing', () => {
  assert.ok(getEndingDsc(catalogs, 1).includes('두 번째'), 'ending 1 serves 두 번째');
  assert.ok(!getEndingDsc(catalogs, 1).includes('두번째'), 'ending 1 drops 두번째');
  assert.ok(getKeywordDsc(catalogs, 8).includes('진행 중인'), 'kw8 serves 진행 중인');
  assert.ok(!getKeywordDsc(catalogs, 8).includes('진행중인'), 'kw8 drops 진행중인');
  // Keyword 42: subject and page heading together (B265 rule).
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.ok(getKeywordDsc(catalogs, 42).startsWith('}두 사람의 죽음;'), 'kw42 heading follows subject');
  assert.ok(getKeywordDsc(catalogs, 42).includes('수수께끼의 방'), 'kw42 body unchanged apart from 두사람 and 천장');
  assert.ok(getKeywordDsc(catalogs, 42).includes('천장에 깔려'), 'kw42 body serves 천장 (ROP1-B336)');
  assert.ok(!getKeywordDsc(catalogs, 42).includes('천정'), 'kw42 drops 천정 (ROP1-B336)');
  // Keyword 34: '취침 전' (ROP1-B388) is served; '다섯번째' stays as
  // shipped (keyword page at 177 would gain a line, the added line
  // starting with '.') — same layout holding as before.
  // Whole-row equality: only '취침전' -> '취침 전' over the shipped row.
  const raw34 = readAssetJson('catalogs').groups['6'].rows[34].dsc;
  const expected34 = raw34.replaceAll('취침전', '취침 전');
  assert.equal(getKeywordDsc(catalogs, 34), expected34, 'kw34 whole row serves 취침 전 only');
  assert.ok(getKeywordDsc(catalogs, 34).includes('[취침 전 점호를 다시 실시하라]'), 'kw34 serves 취침 전');
  assert.ok(getKeywordDsc(catalogs, 34).includes('[다섯번째 침상]'), 'kw34 keeps 다섯번째 (layout)');
  assert.ok(!getKeywordDsc(catalogs, 34).includes('취침전'), 'kw34 drops 취침전');
  // Production paths: ending detail and keyword detail.
  const ending = createEndingDetail({ id: 1, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending.text.includes('두 번째'), 'ending 1 page serves 두 번째');
  const detail = createKeywordDetail({ id: 42, keywordState: 2, catalogs, category: 1 });
  assert.equal(detail.subject, '두 사람의 죽음', 'kw42 page serves 두 사람');
  assert.ok(detail.text.startsWith('}두 사람의 죽음;'), 'kw42 page heading follows subject');
  // Minigame 16 popup keeps its rows at width 85.
  assert.equal(INSTRUCTION_TEXTS[16], '세 자리 숫자로 된 암호를 입력하라', 'minigame 16 serves 세 자리');
  assert.equal(instructionFor(4), '세 자리 숫자로 된 암호를 입력하라', 'lock instruction serves 세 자리');
  const mg = readAssetJson('minigames');
  const rows = (t) => new Set(layoutMiniPopupText(t, 0, 0, 85).map((g) => g.y)).size;
  assert.equal(rows(INSTRUCTION_TEXTS[16]), rows(mg.entries[16].text), 'minigame 16 popup rows unchanged');
});

test('ROP1-B319 (S20-05): SERVED_TEXT_OVERRIDES declare the map, catalog and minigame overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const keys = new Set(B319.map(([m, t]) => `${m}:${t}`));
  for (const key of keys) {
    const [mapId, textId] = key.split(':').map(Number);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B319'), `${bank}#${textId} approved id`);
  }
  for (const [bank, id, vfs, port] of [
    ['i/RDI1', 1, catalogs.groups['1'].rows[1].dsc, getEndingDsc(catalogs, 1)],
    ['i/RDI6_touch', 8, catalogs.groups['6'].rows[8].dsc, getKeywordDsc(catalogs, 8)],
    ['i/RDI6_touch', 42, catalogs.groups['6'].rows[42].dsc, getKeywordDsc(catalogs, 42)],
  ]) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    // Keyword 42 also carries ROP1-B336 ('천정' -> '천장'); keyword 8
    // also carries ROP1-B388 ('단 한번이라도' -> '단 한 번이라도').
    const expectedId = id === 42 ? 'ROP1-B319 + ROP1-B336' : id === 8 ? 'ROP1-B319 + ROP1-B388' : 'ROP1-B319';
    assert.equal(o.approvedId, expectedId, `${bank}#${id} approved id`);
  }
  const mg = readAssetJson('minigames');
  const o = overrides['t/_T_M_TOUCH']?.[16];
  assert.ok(o, 't/_T_M_TOUCH#16 must be declared');
  assert.equal(o.vfs, mg.entries[16].text, 't/_T_M_TOUCH#16 vfs must equal minigames.json');
  assert.equal(o.port, INSTRUCTION_TEXTS[16], 't/_T_M_TOUCH#16 port must equal bundled constants');
  assert.equal(o.approvedId, 'ROP1-B319', 't/_T_M_TOUCH#16 approved id');
});

test('ROP1-B319 (S20-05): unlisted strings stay as shipped (no orphan overrides)', () => {
  // Map 33#85 was not in the dep-noun list; ROP1-B375 (S10-V04) now corrects
  // its spacing, so it left the unlisted set and is pinned under its new id.
  // 15#41 and 28#2 are corrected by ROP1-B353 (S09-V01).
  const shipped = mapText(33, 85);
  assert.equal(shipped, '}분하지만 아무것도 모른다고 밖에 말할 수 없었다.&', 'map 33:85 ships raw');
  const corrected = '}분하지만 아무것도 모른다고밖에 말할 수 없었다.&';
  assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 33, textId: 85 }), corrected,
    'map 33:85 serves ROP1-B375');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]?.['mf/_FILE_M_33']?.[85];
  assert.ok(o, 'mf/_FILE_M_33#85 must be declared');
  assert.equal(o.vfs, shipped, 'mf/_FILE_M_33#85 vfs');
  assert.equal(o.port, corrected, 'mf/_FILE_M_33#85 port');
  assert.ok(o.approvedId.includes('ROP1-B375'), 'mf/_FILE_M_33#85 approved id');
});

function runMap24ToSelect() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(24);
  const m24 = mapsJson.maps.find((m) => m.id === 24);
  session.funcQueue = [{ id: 6, pc: 0, instructions: session.decodeFunction(m24, 6) }];
  session.wait = null;
  session.dialogue = null;
  session.tick(50);
  for (let steps = 0; steps < 200; steps += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'select') return snap;
    if (snap.error) throw new Error(`map 24 select run halted: ${JSON.stringify(snap.error)}`);
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'effect' || snap.wait === 'mapEffect' || snap.wait === 'blind'
      || snap.wait === 'camera' || snap.wait === 'animation' || snap.wait === 'yield') session.tick(500);
    else session.tick(50);
  }
  throw new Error('map 24 select run did not reach select');
}

test('ROP1-B319 (S20-05): choice option 24:26 serves the approved label on the production path', () => {
  // Native rule: the opcode 50 label is drawn by EventMgr_drawSelectBar
  // 0x3594c via EventMgr_getString 0x35280 at EventMgr_getSelectBarLine
  // 0x3564c (width B-14 = CHOICE_WIDE_B - 14), never through dialogue
  // layout; the port serves the approved correction from the VM seam.
  const snap = runMap24ToSelect();
  assert.equal(snap.select.opcode, 50, 'map 24 chunk 6 is opcode 50');
  assert.equal(snap.select.options[1].labelTextId, 26, 'option 1 is text 26');
  assert.equal(snap.select.options[1].labelText, '범인은 셋 중에', 'VM serves the approved label');
  const req = choiceRequestFor(snap);
  assert.equal(req.labels[1], '범인은 셋 중에', 'choiceRequestFor carries the approved label');
  const plan = buildNativeChoicePlan(createNativeChoice(req).snapshot());
  assert.equal(plan.rows[1].label, '범인은 셋 중에', 'native choice plan draws the approved label');
  assert.equal(plan.rows[1].lines.length, 1, 'approved label keeps 1 line in the 162px bar');
  assert.equal(plan.rows[1].text.width, CHOICE_WIDE_B - 14, 'choice bar text width is 162px');
  assert.deepEqual(plan.rows[1].lines, ['범인은 셋 중에'], 'choice bar line text');
});

test('ROP1-B319 (S20-05): choice-label declaration agrees with the dialogue table and overrides', () => {
  // One drift pin across the three records of the same correction: the
  // vm.js choice table, text.js APPROVED_OPENING_TEXT and SERVED_TEXT_OVERRIDES.
  const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.filter((c) => c.approved === 'ROP1-B319');
  assert.equal(declared.length, 1, 'exactly one B319 choice-label correction is declared');
  assert.deepEqual({ ...declared[0] }, { mapId: 24, textId: 26, shipped: '범인은 셋중에', served: '범인은 셋 중에', approved: 'ROP1-B319' });
  const shipped = mapText(24, 26);
  assert.equal(shipped, declared[0].shipped, 'declared shipped equals the VFS string');
  assert.equal(textModule.approvedOpeningText(shipped, { packId: 1, mapId: 24, textId: 26 }), declared[0].served,
    'dialogue table serves the same corrected label');
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['mf/_FILE_M_24']?.[26];
  assert.ok(o, 'mf/_FILE_M_24#26 must be declared');
  assert.equal(o.vfs, shipped, 'override vfs equals the shipped string');
  assert.equal(o.port, declared[0].served, 'override port equals the declared served string');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b320-deut.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b320-deut", async () => {
/**
 * Approved ROP1-B320 (S20-06, round 28): join split '듯하다'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim, so the
 * APK prints '듯 하다' / '듯 한' / '듯 해' / '듯 했' / '듯 합니다' split.
 * The port serves the joined '듯하다' forms for exactly the approved
 * map ids and keyword rows (src/render/text.js, catalogs.js). Removing
 * a space never adds a line; map 14 #27 / 17 #47 lose a shipped lone
 * punctuation line as the improvement; map 103 #24 stays as shipped
 * because the join would put a lone '.' on a line.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const B320 = [
  [26, 85, '듯 하다', '듯하다'], [0, 88, '듯 하다', '듯하다'],
  [3, 44, '듯 하다', '듯하다'], [3, 66, '듯 하다', '듯하다'],
  [4, 80, '듯 하군', '듯하군'], [5, 109, '듯 하다', '듯하다'],
  [7, 2, '듯 하군', '듯하군'], [7, 11, '듯 하다', '듯하다'],
  [10, 45, '듯 하다', '듯하다'], [14, 2, '듯 하다', '듯하다'],
  [14, 4, '듯 합니다', '듯합니다'], [16, 38, '듯 하군', '듯하군'],
  [16, 44, '듯 합니다', '듯합니다'], [16, 56, '듯 하다', '듯하다'],
  [17, 67, '듯 해', '듯해'], [17, 75, '듯 한', '듯한'],
  [22, 20, '듯 했다', '듯했다'], [22, 58, '듯 한데', '듯한데'],
  [22, 68, '듯 한', '듯한'], [24, 37, '듯 하더니', '듯하더니'],
  [24, 40, '듯 한', '듯한'], [25, 3, '듯 하다', '듯하다'],
  [26, 80, '듯 했다', '듯했다'], [28, 12, '듯 하지만', '듯하지만'],
  [29, 34, '듯 하다', '듯하다'], [50, 101, '듯 하다', '듯하다'],
  [51, 71, '듯 하다', '듯하다'], [51, 135, '듯 하군', '듯하군'],
  [100, 7, '듯 한', '듯한'], [102, 5, '듯 하다', '듯하다'],
  [108, 43, '듯 한', '듯한'], [111, 27, '듯 했다', '듯했다'],
  [118, 7, '듯 했다', '듯했다'],
  [14, 27, '듯 한', '듯한'], [17, 47, '듯 하다', '듯하다'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B320 (S20-06): join corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B320) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Map 103 #24 would put a lone '.' on a line, so it stays as shipped.
  for (const [mapId, textId, word] of [[103, 24, '듯 하']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B320 (S20-06): production path keeps every dialogue box within its lines', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const seen = new Set();
  for (const [mapId, textId] of B320.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (key === '14:27' || key === '17:47') continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Map 14 #27 / 17 #47 lose a shipped lone punctuation line (2 -> 1)
  // as the improvement.
  for (const [mapId, textId, shippedLines, servedLines] of [
    [14, 27, ['벽에서 떨어져 나온 듯 한 작은 조각이다', '.'], ['벽에서 떨어져 나온 듯한 작은 조각이다.']],
    [17, 47, ['가스가 나오면서 문이 잠겨진 듯 하다..', '!'], ['가스가 나오면서 문이 잠겨진 듯하다..!']],
  ]) {
    const shipped = mapText(mapId, textId);
    const lineTexts = (packId) => textModule.layoutText(shipped, {
      font, width: 218, maxLines: 3, iconWidths: rpt1Icons.map((img) => img.width),
      packId, mapId, textId,
    }).pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    assert.deepEqual(lineTexts(2), shippedLines, `map ${mapId}:${textId} shipped 2 lines`);
    assert.deepEqual(lineTexts(1), servedLines, `map ${mapId}:${textId} serves 1 line`);
  }
  for (const [mapId, textId] of [[103, 24]]) {
    const fresh = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    fresh.loadMap(mapId);
    assert.equal(fresh.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
  }
});

test('ROP1-B320 (S20-06): keyword rows serve joined forms through catalogs', () => {
  const raw = catalogs.groups['6'].rows;
  for (const [id, oldWord, newWord] of [[5, '듯 하다', '듯하다'], [43, '듯 한데', '듯한데'], [74, '듯 하다', '듯하다'], [75, '듯 한데', '듯한데']]) {
    assert.ok(raw[id].dsc.includes(oldWord), `kw${id} raw keeps ${oldWord}`);
    assert.ok(getKeywordDsc(catalogs, id).includes(newWord), `kw${id} serves ${newWord}`);
    assert.ok(!getKeywordDsc(catalogs, id).includes(oldWord), `kw${id} drops ${oldWord}`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${id} page serves ${newWord}`);
  }
  // Keyword 17/48 carry earlier approvals too (combined cases).
  assert.ok(getKeywordDsc(catalogs, 17).includes('여러 가지'), 'kw17 keeps the ROP1-B301 fix');
  assert.ok(getKeywordDsc(catalogs, 17).includes('듯하다'), 'kw17 serves 듯하다');
  assert.ok(!getKeywordDsc(catalogs, 17).includes('듯 하다'), 'kw17 drops 듯 하다');
  assert.ok(getKeywordDsc(catalogs, 48).includes('[5층 시작의 관]'), 'kw48 keeps the ROP1-B310 fix');
  assert.ok(getKeywordDsc(catalogs, 48).includes('듯하다'), 'kw48 serves 듯하다');
  assert.ok(!getKeywordDsc(catalogs, 48).includes('듯 하다'), 'kw48 drops 듯 하다');
});

test('ROP1-B320 (S20-06): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B320.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B320'), `${bank}#${textId} approved id`);
  }
  for (const id of [5, 17, 43, 48, 74, 75]) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, catalogs.groups['6'].rows[id].dsc, `i/RDI6_touch#${id} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, id), `i/RDI6_touch#${id} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B320'), `i/RDI6_touch#${id} approved id`);
  }
  // Keyword 17 also carries ROP1-B338 ('질 나쁜') and ROP1-B390 ('서류 뭉치에').
  assert.equal(overrides['i/RDI6_touch'][17].approvedId, 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390', 'kw17 combined id');
  assert.equal(overrides['i/RDI6_touch'][48].approvedId, 'ROP1-B310 + ROP1-B320', 'kw48 combined id');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b321-oneword.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b321-oneword", async () => {
/**
 * Approved ROP1-B321 (S20-07, round 28): join split single words.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim. The
 * port serves the joined standard forms (이곳, 아무것, 그날, 그쪽 /
 * 저쪽 / 이쪽 / 한쪽, 그중, 그동안, 그다음, 군데군데, 눈앞, -어하다
 * verbs) for exactly the approved map ids and keyword rows.
 * Keyword descriptions 0 / 39 / 47 are included; keyword 0 loses its
 * shipped lone '.' line (7 -> 6 lines at width 177) as the improvement.
 * Map 25 #32 / 23 #6 are left as shipped (the join would push '...' /
 * '.' onto a line start at 218/3).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
/** [mapId, textId, split form, joined form] (one row per line). */
const B321 = [
  [108, 49, '고통스러워 하길', '고통스러워하길'], [47, 13, '저 쪽', '저쪽'],
  [20, 12, '한 쪽', '한쪽'], [24, 11, '이 곳', '이곳'],
  [111, 27, '아무 것', '아무것'], [24, 28, '이 곳', '이곳'],
  [26, 54, '이 곳', '이곳'], [47, 4, '이 곳', '이곳'],
  [101, 6, '이 곳', '이곳'], [101, 32, '이 곳', '이곳'],
  [101, 38, '이 곳', '이곳'], [102, 52, '이 곳', '이곳'],
  [102, 95, '이 곳', '이곳'], [103, 18, '이 곳', '이곳'],
  [103, 35, '이 곳', '이곳'], [109, 33, '이 곳', '이곳'],
  [113, 8, '이 곳', '이곳'], [3, 56, '아무 것', '아무것'],
  [8, 21, '아무 것', '아무것'], [9, 12, '아무 것', '아무것'],
  [10, 42, '아무 것', '아무것'], [11, 12, '아무 것', '아무것'],
  [12, 21, '아무 것', '아무것'], [15, 77, '아무 것', '아무것'],
  [24, 2, '아무 것', '아무것'], [26, 36, '아무 것', '아무것'],
  [109, 13, '아무 것', '아무것'], [0, 17, '그 날', '그날'],
  [113, 10, '그 날', '그날'], [117, 58, '그 날', '그날'],
  [0, 72, '그 쪽', '그쪽'], [100, 21, '그 쪽', '그쪽'],
  [33, 32, '저 쪽', '저쪽'], [31, 95, '이 쪽', '이쪽'],
  [109, 6, '이 쪽', '이쪽'], [19, 55, '한 쪽', '한쪽'],
  [111, 4, '한 쪽', '한쪽'], [111, 46, '한 쪽', '한쪽'],
  [24, 77, '그 중에', '그중에'], [118, 72, '그 중 ', '그중 '],
  [113, 15, '그 동안', '그동안'], [117, 107, '그 다음', '그다음'],
  [31, 16, '군데 군데', '군데군데'], [0, 84, '눈 앞', '눈앞'],
  [21, 0, '눈 앞', '눈앞'], [31, 56, '눈 앞', '눈앞'],
  [50, 140, '눈 앞', '눈앞'], [101, 54, '눈 앞', '눈앞'],
  [102, 118, '눈 앞', '눈앞'], [108, 78, '눈 앞', '눈앞'],
  [109, 46, '눈 앞', '눈앞'], [109, 63, '눈 앞', '눈앞'],
  [109, 68, '눈 앞', '눈앞'], [109, 76, '눈 앞', '눈앞'],
  [109, 88, '눈 앞', '눈앞'], [109, 102, '눈 앞', '눈앞'],
  [114, 52, '눈 앞', '눈앞'], [116, 33, '눈 앞', '눈앞'],
  [116, 50, '눈 앞', '눈앞'], [116, 180, '눈 앞', '눈앞'],
  [24, 9, '무서워 하는', '무서워하는'], [50, 30, '궁금해 하는', '궁금해하는'],
  [33, 16, '함께 일 해볼', '함께 일해 볼'], [2, 19, '그 때', '그때'],
  [100, 19, '그 때', '그때'], [103, 36, '그 때', '그때'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B321 (S20-07): join corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B321) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Lines whose box shape would break are left as shipped (25:32).
  for (const [mapId, textId, word] of [[25, 32, '저 쪽']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(word), `map ${mapId}:${textId} keeps ${word} (B321 join left as shipped)`);
    assert.equal(served, shipped, `map ${mapId}:${textId} stays as shipped (layout)`);
  }
  // Map 23:6 now serves both the ROP1-B358 '살기 어린' fix and ROP1-B362 '눈앞'.
  {
    const shipped = mapText(23, 6);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: 23, textId: 6 }),
      shipped.replace('살기어린', '살기 어린').replace('눈 앞', '눈앞'), 'map 23:6 serves ROP1-B358 + ROP1-B362');
  }
  // Keyword 0 loses its shipped lone '.' line (7 -> 6 lines at 177).
  assert.ok(catalogs.groups['6'].rows[0].dsc.includes('이 곳'), 'kw0 raw keeps 이 곳');
  assert.ok(getKeywordDsc(catalogs, 0).includes('이곳'), 'kw0 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 0).includes('이 곳'), 'kw0 drops 이 곳');
});

test('ROP1-B321 (S20-07): production path keeps every dialogue box within its lines', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const seen = new Set();
  for (const [mapId, textId] of B321.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
  // Left-as-shipped strings keep the shipped text through the render
  // pipeline (reachability itself is proven by the opcode scan in the
  // generator: every listed string is referenced by a text opcode).
  for (const [mapId, textId] of [[25, 32]]) {
    assert.equal(textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      mapText(mapId, textId), `map ${mapId}:${textId} stays as shipped`);
  }
  // 23:6 serves the ROP1-B358 '살기 어린' fix and the ROP1-B362 '눈앞' fix.
  assert.equal(textModule.servedDialogueText(mapText(23, 6), { packId: 1, mapId: 23, textId: 6 }),
    mapText(23, 6).replace('살기어린', '살기 어린').replace('눈 앞', '눈앞'), 'map 23:6 serves ROP1-B358 + ROP1-B362');
});

test('ROP1-B321 (S20-07): keyword rows 0 / 39 / 47 serve joined forms through catalogs', () => {
  assert.ok(catalogs.groups['6'].rows[0].dsc.includes('이 곳'), 'kw0 raw keeps 이 곳');
  assert.ok(getKeywordDsc(catalogs, 0).includes('이곳'), 'kw0 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 0).includes('이 곳'), 'kw0 drops 이 곳');
  assert.ok(catalogs.groups['6'].rows[39].dsc.includes('한 쪽'), 'kw39 raw keeps 한 쪽');
  assert.ok(getKeywordDsc(catalogs, 39).includes('한쪽'), 'kw39 serves 한쪽');
  assert.ok(!getKeywordDsc(catalogs, 39).includes('한 쪽'), 'kw39 drops 한 쪽');
  // Keyword 47 carries ROP1-B294 too (combined case).
  assert.ok(getKeywordDsc(catalogs, 47).includes('[2회차 재도전]'), 'kw47 keeps the ROP1-B294 fix');
  assert.ok(getKeywordDsc(catalogs, 47).includes('이곳'), 'kw47 serves 이곳');
  assert.ok(!getKeywordDsc(catalogs, 47).includes('이 곳'), 'kw47 drops 이 곳');
  const detail0 = createKeywordDetail({ id: 0, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail0.text.includes('이곳'), 'kw0 page serves 이곳');
  assert.ok(!detail0.text.includes('이 곳'), 'kw0 page drops 이 곳');
  const detail39 = createKeywordDetail({ id: 39, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail39.text.includes('한쪽'), 'kw39 page serves 한쪽');
  const detail47 = createKeywordDetail({ id: 47, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail47.text.includes('이곳'), 'kw47 page serves 이곳');
  // Keyword 0 production layout at width 177: 7 -> 6 lines, the shipped
  // lone '.' line disappears and no new punctuation line starts.
  const lineTexts = (txt) => textModule.layoutText(txt, {
    font, width: 177, maxLines: 99, packId: 1,
  }).pages.flatMap((p) => p.lines)
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  const raw0 = catalogs.groups['6'].rows[0].dsc;
  const shippedLines = lineTexts(raw0);
  const servedLines = lineTexts(getKeywordDsc(catalogs, 0));
  assert.equal(shippedLines.length, 7, 'kw0 shipped 7 lines at 177');
  assert.equal(servedLines.length, 6, 'kw0 serves 6 lines at 177');
  assert.equal(shippedLines[6], '.', 'kw0 shipped lone dot line');
  assert.equal(servedLines[5], '는 해명을 위해 이곳에 찾아왔다.', 'kw0 served last line');
  for (const line of servedLines) {
    assert.ok(!'.,!?;:'.includes(line[0]), 'kw0 no punctuation line start');
  }
});

test('ROP1-B321 (S20-07): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B321.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B321'), `${bank}#${textId} approved id`);
  }
  for (const id of [0, 39, 47]) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, catalogs.groups['6'].rows[id].dsc, `i/RDI6_touch#${id} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, id), `i/RDI6_touch#${id} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B321'), `i/RDI6_touch#${id} approved id`);
  }
  assert.equal(overrides['i/RDI6_touch'][47].approvedId, 'ROP1-B294 + ROP1-B321', 'kw47 combined id');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b322-adjectives.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b322-adjectives", async () => {
/**
 * Approved ROP1-B322 (S20-08, round 28): split '같다' / '없다'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 and CSV_getText 0x4a7a4 serve shipped text verbatim, so the
 * APK prints '스위치같은' / '재수없는' / '이상없어요' joined. The port
 * serves '스위치 같은' / '재수 없는' / '이상 없어요' for exactly the
 * approved map ids and keyword 27 (src/render/text.js, catalogs.js).
 * Map 111 #44 already carries ROP1-B304 (계단이에요); both apply.
 * Map 3 #97 / 18 #16 / 113 #25 are left as shipped (the added space
 * would add a line / push '.' to a line start at 218/3).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const catalogs = loadCatalogs(readAssetJson('catalogs'));
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({ ...imageById.get(id), index }));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
/** [mapId, textId, joined form, split form] (one row per line). */
const B322 = [
  [5, 97, '장대같은', '장대 같은'], [104, 46, '냄새같다', '냄새 같다'],
  [51, 11, '재수없는', '재수 없는'], [51, 9, '쌍심지같은', '쌍심지 같은'],
  [9, 50, '열쇠같은', '열쇠 같은'], [1, 90, '종이같은', '종이 같은'],
  [1, 104, '종이같은', '종이 같은'], [2, 13, '스위치같은', '스위치 같은'],
  [15, 18, '스위치같은', '스위치 같은'], [18, 11, '돌기같은', '돌기 같은'],
  [19, 14, '의미같다', '의미 같다'], [27, 28, '뭉치같은', '뭉치 같은'],
  [29, 24, '핵심같은', '핵심 같은'], [50, 122, '닭똥같은', '닭똥 같은'],
  [51, 84, '힌트같은', '힌트 같은'], [104, 3, '비밀통로같은', '비밀통로 같은'],
  [104, 54, '비밀통로같은', '비밀통로 같은'], [111, 44, '도구같은', '도구 같은'],
  [113, 22, '자네같은', '자네 같은'], [117, 71, '쓰레기같은', '쓰레기 같은'],
  [1, 64, '특징없는', '특징 없는'], [5, 28, '대꾸없이', '대꾸 없이'],
  [32, 24, '이상없어', '이상 없어'], [32, 38, '이상없어', '이상 없어'],
  [32, 51, '이상없어', '이상 없어'], [51, 6, '이의없이', '이의 없이'],
  [117, 69, '반성없이', '반성 없이'], [118, 84, '양심없는', '양심 없는'],
  [118, 85, '양심없는', '양심 없는'],
];
function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    glyphs: laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
      .filter((it) => it.kind === 'glyph').map((it) => it.char).join(''),
  };
}

test('ROP1-B322 (S20-08): adjective splits are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B322) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(served.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!served.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
  }
  // Map 111 #44 keeps the ROP1-B304 fix as well (combined entry).
  assert.equal(textModule.servedDialogueText(mapText(111, 44), { packId: 1, mapId: 111, textId: 44 }),
    '내려가는 계단이에요. 이리로 가야 할 거 같은데.. 가진 열쇠나 도구 같은 건?',
    'map 111:44 serves both 계단이에요 and 도구 같은');
  // Lines whose box shape would break are left as shipped.
  for (const [mapId, textId, word] of [[3, 97, '낙서같은'], [18, 16, '돌기같은'], [113, 25, '재수없는']]) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(word), `map ${mapId}:${textId} ships ${word}`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
      `map ${mapId}:${textId} stays as shipped (layout)`);
  }
});

test('ROP1-B322 (S20-08): production path keeps every dialogue box within its lines', () => {
  const seen = new Set();
  for (const [mapId, textId] of B322.map(([m, t]) => [m, t])) {
    const key = `${mapId}:${textId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const shipped = mapText(mapId, textId);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${key} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${key} lines per page unchanged`);
  }
});

test('ROP1-B322 (S20-08): keyword 27 serves split 장대 같은 through catalogs', () => {
  assert.ok(catalogs.groups['6'].rows[27].dsc.includes('장대같은'), 'kw27 raw keeps 장대같은');
  assert.ok(getKeywordDsc(catalogs, 27).includes('장대 같은'), 'kw27 serves 장대 같은');
  assert.ok(!getKeywordDsc(catalogs, 27).includes('장대같은'), 'kw27 drops 장대같은');
  // The row keeps its ROP1-B263 fix too (combined case).
  assert.ok(getKeywordDsc(catalogs, 27).includes('발견했다. 손이'), 'kw27 keeps the ROP1-B263 fix');
  const detail = createKeywordDetail({ id: 27, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('장대 같은'), 'kw27 page serves 장대 같은');
});

test('ROP1-B322 (S20-08): SERVED_TEXT_OVERRIDES declare the map and keyword overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B322.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B322'), `${bank}#${textId} approved id`);
  }
  const o = overrides['i/RDI6_touch']?.[27];
  assert.ok(o, 'i/RDI6_touch#27 must be declared');
  assert.equal(o.vfs, catalogs.groups['6'].rows[27].dsc, 'i/RDI6_touch#27 vfs must equal the raw row');
  assert.equal(o.port, getKeywordDsc(catalogs, 27), 'i/RDI6_touch#27 port must equal the served correction');
  // Keyword 27 also carries ROP1-B338 ('방 안에서').
  assert.equal(o.approvedId, 'ROP1-B263 + ROP1-B322 + ROP1-B338', 'i/RDI6_touch#27 combined id');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b362-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b362-text", async () => {
/**
 * Approved ROP1-B362 (S20-01): one-word nouns and adverbs.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) and KeywordData_getDsc
 * 0x4a840 (via CSV_getText 0x4a7a4), ItemData_getName 0x4a8cc /
 * ItemData_getDsc 0x4a8b8 and CharListInfo_getDsc 0x4a868 serve the
 * shipped text verbatim through EventMgr_setTextBox 0x36b9c /
 * KeywrodDscMenu_drawText 0x4be0c. The port serves the standard
 * spelling for exactly those ids (src/render/text.js,
 * src/resources/catalogs.js), keeping the drawn pages/lines.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const fallbackDims = Object.values(imageDimensions)[0];
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = fallbackDims;
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawName = (id) => raw.groups['0'].rows[id].name;
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;
const rawChar = (id) => raw.groups['5'].rows[id].dsc;

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}
function keywordShape(text) {
  const laid = textModule.layoutText(text, { font, width: 177, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}
function detailShape(text) {
  const laid = textModule.layoutText(text, { font, width: 218, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}

const DIALOGUE = [[23,6,"}돌연 눈 앞에 살기어린 인기척이 느껴졌다.&","}돌연 눈앞에 살기 어린 인기척이 느껴졌다.&"],[23,4,"}겨우 눈을 뜨고 한 마디 하는 찰나,&","}겨우 눈을 뜨고 한마디 하는 찰나,&"],[31,57,"}..그대로 한 마디 남기지도 못하고 숨이 끊어지고 말았다.&","}..그대로 한마디 남기지도 못하고 숨이 끊어지고 말았다.&"],[109,74,"}마지막 힘을 쥐어짜 한 마디를 내뱉었다.&","}마지막 힘을 쥐어짜 한마디를 내뱉었다.&"],[2,19,"}한 순간의 잘못으로 모든 게 잘못될 수 있다.;그 때의 그 일 처럼..&","}한순간의 잘못으로 모든 게 잘못될 수 있다.;그때의 그 일처럼..&"],[34,1,"}돌아가려고 했지만, 어느 새 문이 사라져 있었다.&","}돌아가려고 했지만, 어느새 문이 사라져 있었다.&"],[9,51,"우리는 여러 방을 돌아다녔어. 그 사이에 이런 짓을 할 수 있을 기회는 많지.","우리는 여러 방을 돌아다녔어. 그사이에 이런 짓을 할 수 있을 기회는 많지."],[116,136,"대화를 나누듯 녹음 테이프를 틀어놓고, 그 사이에 지애씨를 죽인 겁니다.","대화를 나누듯 녹음 테이프를 틀어놓고, 그사이에 지애씨를 죽인 겁니다."],[108,82,"누가 등 뒤에서 습격해서..기절했다 일어나니 그림자가 있기에 그 놈이라고 생각했는데...","누가 등 뒤에서 습격해서..기절했다 일어나니 그림자가 있기에 그놈이라고 생각했는데..."],[118,53,"[하무열] 그건 저 놈에게 물어봐!!","[하무열] 그건 저놈에게 물어봐!!"]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B362 (S20-01): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.equal(served, standard, `map ${mapId}:${textId} serves corrected`);
    assert.equal(textModule.approvedOpeningText(shipped), standard, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped`);
  }
});

test('ROP1-B362 (S20-01): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of DIALOGUE) {
    const after = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(after.pages, before.pages, `map ${mapId}:${textId} pages unchanged`);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const afterTotal = after.lines.reduce((a, b) => a + b, 0);
    assert.ok(afterTotal <= beforeTotal, `map ${mapId}:${textId} adds no line`);
    const beforeTexts = before.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    const afterTexts = after.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    afterTexts.forEach((text, i) => {
      const wasPunct = beforeTexts[i] && beforeTexts[i].length > 0 && '.,!?;:'.includes(beforeTexts[i][0]);
      const isPunct = text.length > 0 && '.,!?;:'.includes(text[0]);
      assert.ok(!isPunct || wasPunct, `map ${mapId}:${textId} no new punct-start line`);
    });

  }
});

test('ROP1-B362 (S20-01): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B362 (S20-01): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B362 (S20-01): item and character rows serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of ITEM_NAMES) {
    assert.equal(rawName(id), shipped, `item ${id} raw name`);
    assert.equal(getItemName(catalogs, id), standard, `item ${id} serves corrected name`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.subject, standard, `item ${id} popup serves corrected name`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} name shape unchanged`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    assert.equal(rawDsc(id), shipped, `item ${id} raw dsc`);
    assert.equal(getItemDsc(catalogs, id), standard, `item ${id} serves corrected dsc`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.text, standard, `item ${id} popup serves corrected dsc`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} dsc shape unchanged`);
  }
  for (const [id, shipped, standard] of CHARS) {
    assert.equal(rawChar(id), shipped, `char ${id} raw`);
    assert.equal(getCharacterDsc(catalogs, id), standard, `char ${id} serves corrected`);
    const detail = createCharacterDetail({ row: id, catalogs });
    assert.equal(detail.dsc, standard, `char ${id} page serves corrected`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `char ${id} shape unchanged`);
  }
});

test('ROP1-B362 (S20-01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B362'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B362'), `i/RDI6_touch#${id} approved id`);
  }
  for (const [id, shipped, standard] of ITEM_NAMES) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B362'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B362'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B362 (S20-01): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B362 (S20-01):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-01): merged entries carry their own local marker.
  // 2:19 fix '한 순간'->'한순간' must sit beside its B362 comment while the
  // '그 일 처럼'->'그 일처럼' fix keeps its B353 comment.
  const lines = textSrc.split('\n');
  const i19 = lines.findIndex((l, idx) => l.includes('mapId: 2,') && lines[idx + 1]?.includes('textId: 19,'));
  assert.ok(i19 >= 0, 'map 2:19 entry found');
  const block219 = lines.slice(i19, i19 + 12).join('\n');
  assert.ok(block219.includes("// Approved ROP1-B362 (S20-01):"), '2:19 carries local B362 marker');
  assert.ok(block219.includes("// Approved ROP1-B353 (S09-V01):"), '2:19 keeps B353 marker beside 그 일 처럼 fix');
  assert.ok(lines.slice(i19, i19 + 12).some((l) => l.includes('한 순간') && l.includes('한순간')), '2:19 한 순간 fix present');
  // 23:6 fix '눈 앞'->'눈앞' must sit beside its B362 comment.
  const i236 = lines.findIndex((l, idx) => l.includes('mapId: 23,') && lines[idx + 1]?.includes('textId: 6,'));
  assert.ok(i236 >= 0, 'map 23:6 entry found');
  const block236 = lines.slice(i236, i236 + 12).join('\n');
  assert.ok(block236.includes("// Approved ROP1-B362 (S20-01):"), '23:6 carries local B362 marker');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-b363-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-b363-text", async () => {
/**
 * Approved ROP1-B363 (S20-02): negation spacing.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) and KeywordData_getDsc
 * 0x4a840 (via CSV_getText 0x4a7a4), ItemData_getName 0x4a8cc /
 * ItemData_getDsc 0x4a8b8 and CharListInfo_getDsc 0x4a868 serve the
 * shipped text verbatim through EventMgr_setTextBox 0x36b9c /
 * KeywrodDscMenu_drawText 0x4be0c. The port serves the standard
 * spelling for exactly those ids (src/render/text.js,
 * src/resources/catalogs.js), keeping the drawn pages/lines.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const fallbackDims = Object.values(imageDimensions)[0];
for (const map of mapsJson.maps) {
  if (!imageDimensions[map.imageId]) imageDimensions[map.imageId] = fallbackDims;
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawName = (id) => raw.groups['0'].rows[id].name;
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;
const rawChar = (id) => raw.groups['5'].rows[id].dsc;

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}
function keywordShape(text) {
  const laid = textModule.layoutText(text, { font, width: 177, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}
function detailShape(text) {
  const laid = textModule.layoutText(text, { font, width: 218, maxLines: 32, packId: 2 });
  return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
}

const DIALOGUE = [[2,16,"안돼..! 이러다간 못 나갈지도 모른다구요!!..","안 돼..! 이러다간 못 나갈지도 모른다구요!!.."],[20,38,"..이건 말도 안돼... 이제 우리들 뿐이야?..","..이건 말도 안 돼... 이제 우리들뿐이야?.."],[20,42,"..이건 말도 안돼... 이제 우리 셋 뿐이라는 거야?..","..이건 말도 안 돼... 이제 우리 셋뿐이라는 거야?.."],[5,38,"아니..그냥 4도라면 힌트가 말이 안되잖아. 무슨 4도라는 거야.","아니..그냥 4도라면 힌트가 말이 안 되잖아. 무슨 4도라는 거야."],[109,116,"그래도 칼질 안한게 어디야, 너무 신경쓰지 말게.","그래도 칼질 안 한 게 어디야, 너무 신경 쓰지 말게."],[0,50,"}하지만 봉해진 부분에 발라진 접착제가 묻어 커터칼은 못쓰게 되어버렸다.&","}하지만 봉해진 부분에 발라진 접착제가 묻어 커터칼은 못 쓰게 되어버렸다.&"],[21,32,"}못쓰게 된 드라이어의 전원선을 뽑고 수조에서 꺼냈다.&","}못 쓰게 된 드라이어의 전원선을 뽑고 수조에서 꺼냈다.&"]];
const KEYWORDS = [];
const ITEM_NAMES = [];
const ITEM_DSCS = [];
const CHARS = [];

test('ROP1-B363 (S20-02): dialogue lines serve the corrected text on Pack 1 only', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    assert.equal(mapText(mapId, textId), shipped, `map ${mapId}:${textId} ships raw`);
    const served = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.equal(served, standard, `map ${mapId}:${textId} serves corrected`);
    assert.equal(textModule.approvedOpeningText(shipped), standard, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped`);
  }
});

test('ROP1-B363 (S20-02): dialogue layout keeps pages and lines at width 218', () => {
  for (const [mapId, textId, shipped] of DIALOGUE) {
    const after = layoutShape(shipped, mapId, textId, 1);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(after.pages, before.pages, `map ${mapId}:${textId} pages unchanged`);
    const beforeTotal = before.lines.reduce((a, b) => a + b, 0);
    const afterTotal = after.lines.reduce((a, b) => a + b, 0);
    assert.ok(afterTotal <= beforeTotal, `map ${mapId}:${textId} adds no line`);
    const beforeTexts = before.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    const afterTexts = after.laid.pages.flatMap((p) => p.lines)
      .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
    afterTexts.forEach((text, i) => {
      const wasPunct = beforeTexts[i] && beforeTexts[i].length > 0 && '.,!?;:'.includes(beforeTexts[i][0]);
      const isPunct = text.length > 0 && '.,!?;:'.includes(text[0]);
      assert.ok(!isPunct || wasPunct, `map ${mapId}:${textId} no new punct-start line`);
    });

  }
});

test('ROP1-B363 (S20-02): production path - session serves raw, layout serves corrected', () => {
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves raw`);
    const shape = layoutShape(shipped, mapId, textId, 1);
    assert.equal(shape.sourceText, standard, `map ${mapId}:${textId} layout serves corrected`);
  }
});

test('ROP1-B363 (S20-02): keyword pages serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of KEYWORDS) {
    assert.equal(rawKw(id), shipped, `kw${id} raw`);
    assert.equal(getKeywordDsc(catalogs, id), standard, `kw${id} serves corrected`);
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.text, standard, `kw${id} page serves corrected`);
    assert.deepEqual(keywordShape(standard), keywordShape(shipped), `kw${id} shape unchanged at 177`);
  }
});

test('ROP1-B363 (S20-02): item and character rows serve the corrected text with the same shape', () => {
  for (const [id, shipped, standard] of ITEM_NAMES) {
    assert.equal(rawName(id), shipped, `item ${id} raw name`);
    assert.equal(getItemName(catalogs, id), standard, `item ${id} serves corrected name`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.subject, standard, `item ${id} popup serves corrected name`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} name shape unchanged`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    assert.equal(rawDsc(id), shipped, `item ${id} raw dsc`);
    assert.equal(getItemDsc(catalogs, id), standard, `item ${id} serves corrected dsc`);
    const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: id } }, catalogs);
    assert.equal(popup.text, standard, `item ${id} popup serves corrected dsc`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `item ${id} dsc shape unchanged`);
  }
  for (const [id, shipped, standard] of CHARS) {
    assert.equal(rawChar(id), shipped, `char ${id} raw`);
    assert.equal(getCharacterDsc(catalogs, id), standard, `char ${id} serves corrected`);
    const detail = createCharacterDetail({ row: id, catalogs });
    assert.equal(detail.dsc, standard, `char ${id} page serves corrected`);
    assert.deepEqual(detailShape(standard), detailShape(shipped), `char ${id} shape unchanged`);
  }
});

test('ROP1-B363 (S20-02): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId, shipped, standard] of DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs`);
    assert.equal(o.port, standard, `${bank}#${textId} port`);
    assert.ok(o.approvedId.includes('ROP1-B363'), `${bank}#${textId} approved id`);
  }
  for (const [id, shipped, standard] of KEYWORDS) {
    const o = overrides['i/RDI6_touch']?.[id];
    assert.ok(o, `i/RDI6_touch#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI6_touch#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI6_touch#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B363'), `i/RDI6_touch#${id} approved id`);
  }
  for (const [id, shipped, standard] of ITEM_NAMES) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
  }
  for (const [id, shipped, standard] of ITEM_DSCS) {
    const o = overrides['i/RDI0']?.[id];
    assert.ok(o, `i/RDI0#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI0#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI0#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B363'), `i/RDI0#${id} approved id`);
  }
  for (const [id, shipped, standard] of CHARS) {
    const o = overrides['i/RDI5']?.[id];
    assert.ok(o, `i/RDI5#${id} must be declared`);
    assert.equal(o.vfs, shipped, `i/RDI5#${id} vfs`);
    assert.equal(o.port, standard, `i/RDI5#${id} port`);
    assert.ok(o.approvedId.includes('ROP1-B363'), `i/RDI5#${id} approved id`);
  }
});

test('ROP1-B363 (S20-02): markers sit on their sites', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/dialogue-overlay.js'), 'utf8');
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/catalog-overlay.js'), 'utf8');
  const marker = '// Approved ROP1-B363 (S20-02):';
  assert.ok(textSrc.includes(marker) || catalogsSrc.includes(marker), 'marker present in text.js or catalogs.js');
  // Review round 2 (S20-02): merged 20:42 carries its own local B363 marker.
  const lines = textSrc.split('\n');
  const i = lines.findIndex((l, idx) => l.includes('mapId: 20,') && lines[idx + 1]?.includes('textId: 42,'));
  assert.ok(i >= 0, 'map 20:42 entry found');
  const block = lines.slice(i, i + 12).join('\n');
  assert.ok(block.includes("// Approved ROP1-B363 (S20-02):"), '20:42 carries local B363 marker');
  assert.ok(lines.slice(i, i + 12).some((l) => l.includes('안돼') && l.includes('안 돼')), '20:42 안돼 fix present');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
