// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-native-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { setSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { buildKeywordOverviewOps, captureKeywordLeafForOverview, initOverviewPresentation } from '../../../src/render/native-menu-overview.js';
import { networkMenuPlan, prepareAndPaintNetwork } from '../../../src/render/native-network-menu.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { createRankData, loadRank, PACK1_NATIVE_MAX_RANK_SECONDS, RANK_FORMAT, RANK_KEY, RANK_VERSION, recordHappyEndClear, storeRank } from '../../../src/storage/profile.js';
import { createBusyFrame } from '../../../src/ui/busy-frame.js';
import { createNativeCredits } from '../../../src/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { createNativeNetworkMenu, describeControls, isEditingTarget, isNativeActivatableTarget, keyForEvent as rankingKeyForEvent, mountNativeNetworkMenu, selectedControlId } from '../../../src/ui/native-network-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import { createKeywordMenu, keywordKey } from '../../../src/ui/native-secondary-menu.js';
import { shouldInterceptGameAction } from '../../../src/ui/native-terminal-host.js';
import { keyForEvent } from '../../../src/ui/native-title-menu.js';
import { listenerSource, loadExpressions, loadFunctions, settle as __imp_0_settle } from '../../helpers/host-input-source.js';
import { button, menuDocument } from '../../helpers/s07-dom.js';
import { hostContext, settle as __imp_1_settle } from '../../helpers/s07-host.js';
import { downWhenIdle, followupBrowser } from '../../helpers/s08-followup-browser.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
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

// --- tests/rop1-s12-keyword-overview-pending.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s12-keyword-overview-pending", async () => {
const root = fileURLToPath(new URL('..', __TESTS_URL));
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const env = { ...process.env };
delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s12-native-keyword-overview.py'],
  { cwd: root, env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
const opening = Array(80).fill(0);
for (const id of [0, 1, 2, 79]) opening[id] = 2;

test('S12-R3-03 APK defers raw-category rebuild through CLR to overview drawBg', () => {
  // KeyPressedInTab 0x4c870..0x4c8a4 writes only raw type; CLR 0x4c8d0
  // returns to GMenu. drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0 calls init(0).
  const { before, pending, rendered, repeated } = native.opening;
  assert.deepEqual(before.enabledIds, [79, 2]);
  assert.equal(pending.rawCategory, 0);
  assert.deepEqual(pending.enabledIds, before.enabledIds);
  assert.equal(pending.selectedIndex, 1);
  assert.equal(rendered.rawCategory, 10);
  assert.deepEqual(rendered.enabledIds, []);
  assert.equal(rendered.selectedIndex, 0);
  assert.equal(rendered.page, 0);
  // getKeywordType 0x3c150..0x3c15c overwrites only the enabled prefix.
  assert.deepEqual(rendered.enabledSlots, before.enabledSlots);
  assert.deepEqual(repeated, rendered);
});

for (const [name, keywordStates, category, selectedIndex, keys] of [
  ['opening', opening, 2, 1, [-4, -16]],
  ['nonempty', Array(80).fill(2), 1, 31, [-4, -4, -16]],
  ['wrapped', Array(80).fill(2), 1, 31, [-4, -4, -4, -16]],
]) {
  test(`Approved ROP1-B125 (S12-01) ${name}: closing handoff applies category rebuild immediately`, () => {
    // Approved ROP1-B125 (S12-01, round 14): keyboard category change normalizes immediately,
    // so CLR passes an already-normalized category into overview.
    const context = { catalogs, keywordStates, packId: 1 };
    let leaf = createKeywordMenu({ ...context, category, selectedIndex,
      enabledSlots: Array(81).fill(77) });
    assert.deepEqual(leaf.enabledIds, native[name].before.enabledIds);
    for (const key of keys) leaf = keywordKey(leaf, key, context).state;
    const presentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
    assert.equal(presentation.keyword.pendingCategory, undefined);
    assert.deepEqual(presentation.keyword.enabledIds, native[name].rendered.enabledIds);
    assert.deepEqual(leaf.enabledSlots, native[name].rendered.enabledSlots);
    assert.equal(presentation.keyword.selectedIndex, 0);
    const preview = buildKeywordOverviewOps({ ...context, ...presentation.keyword });
    const expected = native[name].rendered;
    assert.deepEqual(preview.enabledIds, expected.enabledIds);
    assert.equal(preview.selectedIndex, expected.selectedIndex);
    assert.equal(preview.page, expected.page);
    assert.equal(preview.renderState, undefined);
    assert.equal(preview.ops.filter(op => op.art === 'p/RMKW' && op.child === 2).length,
      Math.min(25, expected.count));
    const committed = captureKeywordLeafForOverview(presentation, preview.renderState ?? presentation.keyword);
    const changed = [...keywordStates];
    if (expected.count) changed[expected.enabledIds[0]] = 3;
    else changed[5] = 2;
    const next = buildKeywordOverviewOps({ catalogs, keywordStates: changed, ...committed.keyword });
    assert.deepEqual(next.enabledIds, expected.enabledIds, 'normalized category retains the rendered snapshot');
    assert.equal(next.renderState, undefined, 'the rebuild is consumed exactly once');
  });
}

test('S12-R3-03 an already drawn category retains its IDs and selection through CLR', () => {
  // drawBg 0x4cb10 skips init for normalized type12; no pending change.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  const leaf = createKeywordMenu({ ...context, category: 2, selectedIndex: 7 });
  const closing = keywordKey(leaf, -16, context);
  const presentation = captureKeywordLeafForOverview(initOverviewPresentation(), closing.state);
  keywordStates[79] = 3;
  const preview = buildKeywordOverviewOps({ ...context, ...presentation.keyword });
  assert.deepEqual(preview.enabledIds, native.retained.repeated.enabledIds);
  assert.equal(preview.selectedIndex, native.retained.repeated.selectedIndex);
  assert.equal(preview.renderState, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-storage-failures-native.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-storage-failures-native", async () => {
function nativeProbe() {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's15-native-storage.py'], {
    cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true,
  });
  return JSON.parse(output);
}
const native = nativeProbe();

test('S15-V02: APK confirmation reserves loader6 after preview, and a later failed read selects map105', () => {
  // NewGameSub_LoadFile 0x59d64, NewGameSub_KeyPressed 0x5a254..0x5a270,
  // GameData_LoadGame 0x3bd00..0x3bd08 / 0x3be20..0x3be30.
  assert.deepEqual(native.checkpoint, {
    savedBytes: 276, preview: 1, reserved: true, readDuringConfirm: false,
    mapToLoad: 105, playtime: 98765, readFailureBranch: true,
  });
});

test('S15-V03: APK failed-open write returns -1106 yet publishes the latest record as present', () => {
  // MX_sdSaveData 0x2c2e4 / failure 0x2c37c..0x2c398;
  // Network_WriteMyRank 0x57294..0x572ac; NetMenu_Render 0x59328.
  assert.deepEqual(native.rank.failedOpen, {
    before: 0, after: 1, result: -1106, records: [100, 100, -1, -1],
    opens: 1, failureBranch: true, formattedLatest: '00:01:40',
  });
  assert.deepEqual(native.rank.writeResults, [0, 1].flatMap(before => [-1, -2, -1106, 0, 32].map(result => ({
    before, result, after: result === -1 ? before : 1,
  }))));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-credits-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-credits-audio", async () => {
      const settle = __imp_0_settle;
function fixture(pack = 1) {
  const players = [], events = [];
  const lastSnap = { wait: 'credits', bgm: { id: 7, enabled: 1 } };
  const session = { gamePack: { id: pack }, wait: 'credits', snapshot: () => lastSnap };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 7, session, lastSnap,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: (_manifest, id) => ({ src: `bgm${id}.ogg` }),
    gate: { isCurrent: token => token === 7 }, nativeTitleDismissOwnsInput: () => false,
    isOptionsAudioHeld: () => false, notify() {},
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    pack1HostBoundary: null, mg: null, paused: false, bgmHiddenLive: false,
    lastPlaytimeTick: 0, secondary: null,
    appHidden: false, now: 1000, Date: { now: () => c.now },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => c.now,
    gameTickMs: 55, lastTick: 1000, gameFrame: 10, halt: false,
    nativeMenu: { isOpen: () => false }, retainedNativePlaytimePaused: true,
    lastTerminalReceipts: [],
    terminalCredits: { ready: true, sessionRef: session, sessionToken: 1, occurrenceBound: 1, paintSerial: 0 },
    paintOwner: { busy: () => false, begin: () => true, finish() {} },
    processNativeTitleReturn: () => false, requestAnimationFrame() {},
    ensureCreditsOwner: () => c.terminalCredits,
    stepCreditsOwner() {
      events.push('flush');
      if (c.terminalCredits) {
        c.terminalCredits.paintSerial++;
        c.lastTerminalReceipts.push({
          family: 'credits',
          request: c.request,
          sessionToken: c.terminalCredits.sessionToken ?? 1,
          occurrence: c.terminalCredits.occurrenceBound ?? 1,
          paintSerial: c.terminalCredits.paintSerial,
          wait: 'credits',
          pending: { type: 'credits', gameOverId: 2 },
        });
      }
    },
    drainCreditsCompletion() {}, syncChrome() {},
  });
  loadFunctions(c, ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'desiredTrackKey', 'unlockAudio', 'trackKeyFor',
    'frameLoop', 'serviceNativeMapBgm']);
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; events.push('pause'); },
      removeAttribute() { this.src = ''; events.push('release'); }, load() {},
    };
    players.push(player); return player;
  } });
  loadExpressions(c, ['onAppHidden', 'onAppVisible']);
  return { c, players, events };
}

test('S17-03 rejected: credits Null Hide still clears the guest playing byte through common Hide', () => {
  // GameOver_SetElementFunc 0x3e5f0..614 installs Null in BOTH notification
  // slots. MainFrame_HideNotify's unconditional tail 0x4e2e0 -> Stop0x5c644
  // -> StopBgmSound0x5c5e4 -> timeBgmInit0x5c398 clears _bBgmPlaying0x87051.
  // timerCB 0x568c4 flushes, then 0x568c8 calls CheckPlayBGM0x5cabc ->
  // CheckAndPlayBGM0x5c9f0; 0x5ca54 replays the retained clip after failed
  // ResumeSound. The Null OWNER Hide does not bypass this common tail.
  // DEX playMusic code_off0x3bbd4 units2c..53 rebuilds and starts the player.
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 's17-native-credits.py', '--audio'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000 });
  const { callbacks, null: nullOwner, trace, androidReleaseVerified } = JSON.parse(output);
  assert.equal(nullOwner, 0x4d974);
  assert.deepEqual(callbacks, { nBASE_HideNotify: nullOwner, nBASE_ShowNotify: nullOwner });
  assert.equal(androidReleaseVerified, true);
  assert.deepEqual(trace.map(row => [row.player, row.playing]), [[false, 0], [false, 0], [true, 1], [true, 1]]);
  assert.deepEqual(trace[1].events, [{ call: 'clipStopMusic', handle: 123 }, { call: 'clipResumeMusic', result: -1 }]);
  assert.deepEqual(trace[2].events.slice(-2), [{ call: 'flush' },
    { call: 'clipPlayMusic', handle: 123, repeat: 1, recreated: true }]);
  assert.equal(trace[3].events.filter(event => event.call === 'clipPlayMusic').length, 1);
});

test('S17-03 rejected: the actual credits host recovers BG07 after app return and coalesces gestures', async () => {
  const h = fixture(); h.c.ensureTrack('bgm:7', 7); await settle();
  assert.equal(h.players.length, 1); assert.equal(h.c.audioOwner.snapshot().ok, true);
  h.players[0].currentTime = 23; h.c.onAppHidden(); h.c.onAppHidden();
  assert.equal(h.players[0].paused, true);
  h.c.onAppVisible(); h.c.onAppVisible(); await settle();
  // MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
  // With Approved ROP1-B95, the retained BG07 player resumes inside ShowNotify.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 23);
  assert.equal(h.players[0].paused, false);
  h.c.unlockAudio(); await settle();
  assert.equal(h.players.length, 1, 'gesture coalesces with already resumed player');
  h.c.now = 2030; h.c.frameLoop(2030); await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 23);
  assert.equal(h.players[0].paused, false);
  assert.ok(h.events.lastIndexOf('play') < h.events.indexOf('flush'));
  h.c.unlockAudio(); h.c.unlockAudio(); await settle();
  assert.equal(h.players.length, 1); assert.equal(h.events.filter(event => event === 'play').length, 2);
});

test('S17-03: Packs2-6 keep the same visibility recovery', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack); h.c.ensureTrack('bgm:7', 7); await settle();
    h.c.onAppHidden(); h.c.onAppVisible(); await settle();
    assert.equal(h.players.length, 2); assert.equal(h.players[1].paused, false);
  }
});

test('S17-V01: resuming on the final credits fade plays BGM7 before loader5 menu BGM8', async () => {
  // GameOver_StepDraw 0x3e160..0x3e17c compares the painted phase2 counter with 10
  // and calls GameOver_StepRelease 0x3def4..0x3df1c after that paint.
  // GameOver_StepRelease reserves loader5 (0x4d548 LoadFrame_setLoadWhat) and unloads
  // linked text 6 (0x5dc98), freeing step data (0x5e528 UM_knlFree) without releasing
  // the loaded BGM clip (_pBgmClip).
  // timerCB 0x56894..0x568d0: after MainFrame_Render (0x56898), 0x568c4 flushes LCD
  // (CUSTOM_grpFlushLcd 0x2b808), then 0x568c8 calls CheckPlayBGM (0x5cabc -> 0x5c9f0)
  // unconditionally, which calls PlayBgmSound (0x5c6c4) with the retained clip.
  // MainFrame_HideNotify 0x4e294 / ShowNotify 0x4e234: Null Show leaves recovery
  // to timerCB 0x568c8 CheckPlayBGM (0x5ca28..0x5ca54) after flush.
  const h = fixture();
  h.c.ensureTrack('bgm:7', 7);
  await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.c.audioOwner.snapshot().ok, true);

  // Position the credits owner at phase 2 counter 9 (paintSerial 9)
  const owner = h.c.terminalCredits;
  owner.paintSerial = 9;

  // Background during phase 2 counter 9 and return
  h.players[0].currentTime = 42;
  h.c.onAppHidden();
  assert.equal(h.players[0].paused, true);
  h.c.onAppVisible();
  await settle();
  // MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
  // With Approved ROP1-B95, the retained BG07 player resumes inside ShowNotify.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].currentTime, 42);
  assert.equal(h.players[0].paused, false);

  // In the counter 9 -> 10 frame, stepCreditsOwner paints counter 10,
  // emits receipt, and drainCreditsCompletion retires credits into loader 5
  h.c.drainCreditsCompletion = function () {
    h.c.terminalCredits = null;
    h.c.session.resolveCredits();
  };
  h.c.session.resolveCredits = function () {
    this.wait = 'loader';
    this.pendingLoader = { kind: 5, reason: 'credits-menu', originMapId: 33, gameOverId: 2 };
  };

  // Run the final credits frame (counter 9 -> 10)
  h.c.now = 2030;
  h.c.frameLoop(2030);
  await settle();

  // Approved ROP1-B95 (S16-02): the held BG07 continues playing across the flush.
  // Pack 1 keeps the paused element at 42s.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 42);
  assert.equal(h.players[0].paused, false);
  assert.ok(h.events.lastIndexOf('play') < h.events.indexOf('flush'), 'replayed inside Show before final frame flush');
  assert.ok(!h.c.frameLoop.nativeBgmResume, 'no pending deferred resume');
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.pendingLoader.kind, 5);

  // Negative guards:
  // 1. A stopped clip cannot replay
  const hStopped = fixture();
  hStopped.c.ensureTrack('bgm:7', 7);
  await settle();
  hStopped.c.terminalCredits.paintSerial = 9;
  hStopped.c.onAppHidden();
  hStopped.c.audioOwner.stopBgm();
  hStopped.c.onAppVisible();
  await settle();
  hStopped.c.now = 2030;
  hStopped.c.frameLoop(2030);
  await settle();
  assert.equal(hStopped.players.filter(p => !p.paused && p.src === 'bgm7.ogg').length, 0);

  // 2. Replaced request generation cannot consume previous recovery
  const hReq = fixture();
  hReq.c.ensureTrack('bgm:7', 7);
  await settle();
  hReq.c.terminalCredits.paintSerial = 9;
  hReq.c.onAppHidden();
  hReq.c.onAppVisible();
  await settle();
  hReq.c.request = 999;
  hReq.c.now = 2030;
  hReq.c.frameLoop(2030);
  await settle();
  assert.equal(hReq.players.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s17-credits-repeat.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s17-credits-repeat", async () => {
const linked = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));
const keydown = listenerSource('keydown', 'nativeConfirmRepeat');
function fixture({ pack = 1, gameover = false } = {}) {
  const session = { gamePack: { id: pack } };
  const controller = gameover ? createNativeGameOver({ kind: 0 }) : createNativeCredits({ linked });
  const owner = { controller, sessionRef: session, ready: true, failed: false, retainedPlan: null };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', session, mg: null,
    terminalCredits: gameover ? null : owner,
    nativeMenu: { isOpen: () => false }, shouldInterceptGameAction,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => true, hasTypedTerminalPending: () => false,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
  });
  loadFunctions(c, ['keyActionFor', 'isEditableKeyTarget']);
  const handle = vm.runInContext(`(${keydown})`, c);
  return { c, owner, controller, press(key, repeat = true, code = key) {
    let prevented = 0;
    handle({ key, code, repeat, target: null, cancelable: true, preventDefault() { prevented++; } });
    assert.equal(prevented, 1);
  } };
}

test('S17-02: ARM re-arms step15 for every code and repeat, then restores step3 after drawing', () => {
  // GameOver_StepKeyPress 0x3de74..8c ignores the key and repeat arguments;
  // onHandleEvent 0x56974..90 and MainFrame_KeyPressed 0x4d924 forward them.
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's17-native-credits.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000 });
  const { keys } = JSON.parse(output);
  for (const rows of Object.values(keys)) {
    assert.equal(rows.length, 12);
    rows.forEach((row, index) => assert.deepEqual(row,
      { y: 400 - (index + 1) * 15, step: 3, counter: (index + 1) * 5, phase: 0 }));
  }
});

for (const [key, code] of [['ArrowDown', 'ArrowDown'], ['2', 'Digit2'], ['0', 'Digit0'],
  ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3'], ['Enter', 'Enter']]) {
  test(`S17-02: the actual host delivers every held ${key} to credits`, () => {
    const h = fixture();
    for (let index = 0; index < 12; index++) {
      h.press(key, index !== 0, code); h.controller.step();
      assert.equal(h.controller.state.y, 400 - (index + 1) * 15);
      assert.equal(h.controller.state.counter, (index + 1) * 5);
      assert.equal(h.controller.state.step, 3);
    }
    h.controller.step();
    assert.equal(h.controller.state.y, 217, 'a frame without another key uses step3');
  });
}

// MainActivity.toWipiKey 0x3d634 maps only BACK, ENTER, 0-9, STAR,
// POUND and DPAD; dispatchKeyEvent 0x3d574 calls queueKey only for a
// nonzero result, so Q/F5/Backspace/Slash/Tab/modifiers never reach
// GameOver_StepKeyPress 0x3de60 (the credits owner).
test('S22-06: unmapped browser keys never reach the credits owner', () => {
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['?', 'Slash'], ['Tab', 'Tab'], ['x', 'KeyX'], ['Shift', 'ShiftLeft'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC']]) {
    const h = fixture(), state = h.controller.state;
    h.press(key, false, code);
    assert.deepEqual(h.controller.state, state, `${key} must not arm the credits impulse`);
  }
});

test('S17-02: repeated non-confirm acknowledges only at THE END center, phase2 stays inert', () => {
  // GameOver_StepKeyPress 0x3de90..bc requires phase1/y==resource+0x50.
  const h = fixture();
  while (h.controller.state.phase === 0) { h.press('ArrowDown'); h.controller.step(); }
  h.press('ArrowDown');
  assert.equal(h.controller.state.phase, 1);
  while (h.controller.state.y !== 200) { h.press('ArrowDown'); h.controller.step(); }
  h.press('ArrowDown'); assert.equal(h.controller.state.phase, 2);
  const state = h.controller.state;
  h.press('ArrowDown'); h.press('?');
  assert.equal(h.controller.state, state);
});

test('S17-02: stale, unready and failed credits owners consume keys without advancing', () => {
  for (const change of [h => { h.owner.sessionRef = {}; }, h => { h.owner.ready = false; },
    h => { h.owner.failed = true; }, h => { h.owner.retainedPlan = {}; }]) {
    const h = fixture(), state = h.controller.state; change(h);
    h.press('ArrowDown'); h.press('?'); assert.equal(h.controller.state, state);
  }
});

test('S17-02: game over remains inert and Packs2-6 retain their existing repeat gates', () => {
  const go = fixture({ gameover: true }), state = go.controller.state;
  go.press('ArrowDown'); go.press('?'); assert.equal(go.controller.state, state);
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }), state = h.controller.state;
    h.press('ArrowDown'); h.press('?'); assert.equal(h.controller.state, state);
    h.press('ArrowDown', false); h.controller.step(); assert.equal(h.controller.state.y, 385);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s18-happy-rank-read-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s18-happy-rank-read-clock", async () => {
      const settle = __imp_1_settle;
/**
 * S18-V01 (round 10): Happy-end loader playtime banking vs local ranking read.
 *
 * Native evidence in libroomofprey1.arm32:
 * - GameOver_OnMsgOpen 0x3ded0..0x3dee8 reserves LoadFrame_setLoadWhat(9)
 *   without touching playtime.
 * - LoadFrame_Process 0x4d7f4..0x4d7fc calls GameOver_load 0x3e644; kind 2
 *   branches at 0x3e660..0x3e690 and calls Network_AfterHappyEnd 0x573d8 at
 *   0x3e694 before loading either sky sprite (SS_LoadSprite at 0x3e6b0/0x3e6c8).
 * - Network_AfterHappyEnd 0x573dc calls Network_ReadMyRank 0x572c8 (reading
 *   and decoding 32-byte rf at 0x572dc..0x57334) while playtime stays active;
 *   only at 0x573e4..0x573e8 does it call GameFrame_PlaytimePause(1) 0x3d6d8
 *   (sampling MC_knlCurrentTime at 0x3d714 and banking now - anchor into
 *   _lPlayTime at 0x3d718..0x3d738), then converts _lPlayTime to whole seconds
 *   at 0x57400..0x57414, sorts at 0x57418, and writes rf at 0x57420.
 */

const appSource = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const appAst = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
const unwrap = (node) => (node.type === 'ExportNamedDeclaration' ? node.declaration : node);
const fnNodes = new Map(
  appAst.body
    .map(unwrap)
    .filter((node) => node?.type === 'FunctionDeclaration')
    .map((node) => [node.id.name, node]),
);
const initNodes = new Map();
function collectInitializers(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && ['onAppHidden', 'onAppVisible'].includes(node.id?.name)) {
    initNodes.set(node.id.name, node.init);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(collectInitializers);
    else if (value && typeof value === 'object') collectInitializers(value);
  }
}
collectInitializers(appAst);

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

function nativeHappyEndProbe() {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's18-happy-rank-native.py'], {
    cwd: new URL('helpers/', __TESTS_URL),
    env,
    encoding: 'utf8',
    timeout: 120000,
    windowsHide: true,
  });
  return JSON.parse(output);
}
const native = nativeHappyEndProbe();

function reachShippedHappyEndGameOver() {
  const session = new GameSession({
    mapsJson,
    spritesJson,
    imageDimensions: { 33: { w: 240, h: 206 } },
  });
  setSwitchEvent(session.game, 153, 1);
  session.loadMap(33);
  while (session.wait) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  session.drainEffects();
  assert.equal(session.inspect(2), true, 'Map 33 door event 2 selects happy-end function 2');
  for (let guard = 0; guard < 500 && session.wait && session.wait !== 'gameover'; guard += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  session.drainEffects();
  const snap = session.snapshot();
  assert.equal(snap.mapId, 33);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(snap.pendingRequest, { type: 'gameover', id: 2 });
  return session;
}

function createHappyEndHost({
  pack = 1,
  initialPlaytimeMs = 59935,
  startClock = 945,
  inheritedPaused = false,
  existingBestSeconds = 90,
  rawRankEnvelope = undefined,
  readLatencyMs = 25,
  decodeLatencyMs = 0,
  writeLatencyMs = 40,
  denyGetter = false,
  denyWrite = false,
} = {}) {
  const session = reachShippedHappyEndGameOver();
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  let now = startClock;
  const backing = new Map();
  const events = [];
  const notices = [];
  const paints = [];
  let resolveSkyAssets;
  const skyAssetsPromise = new Promise((resolve) => {
    resolveSkyAssets = resolve;
  });

  const seedStorage = {
    getItem: (key) => backing.get(key) ?? null,
    setItem: (key, value) => backing.set(key, String(value)),
    removeItem: (key) => backing.delete(key),
  };
  if (rawRankEnvelope !== undefined) {
    seedStorage.setItem(RANK_KEY, rawRankEnvelope);
  } else if (existingBestSeconds !== null) {
    storeRank(seedStorage, createRankData([existingBestSeconds, existingBestSeconds, -1, -1], true));
  }

  const c = {
    session,
    lastSnap: session.snapshot(),
    request: 1,
    screen: 'game',
    appHidden: false,
    halt: false,
    paused: false,
    retainedNativePlaytimePaused: inheritedPaused,
    retainedNativePlaytimeAnchor: startClock,
    pendingCheckpointPlaytimeResume: null,
    playtimeMs: initialPlaytimeMs,
    lastTick: startClock,
    lastPlaytimeTick: startClock,
    lastMenuTick: startClock,
    gameFrame: 10,
    gameTickMs: 55,
    terminalGo: null,
    terminalCredits: null,
    terminalOccurrence: 0,
    terminalSessionToken: 0,
    terminalSessionRef: null,
    menuRepaintWanted: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    processNativeTitleReturn: () => false,
    requestAnimationFrame: () => {},
    gate: { isCurrent: (token) => token === c.request },
    GAME_PACK: { id: pack },
    INSPECT: false,
    PACK1_NATIVE_MAX_RANK_SECONDS,
    createNativeGameOver,
    recordHappyEndClear,
    pack1FrameDelivery: createBusyFrame(),
    pack1HostBoundary: { flush() {} },
    bgmHiddenLive: false,
    audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm() {} },
    timerRun: { minutes: 10, running: true, endsAt: 601000, remainingMs: 600000 },
    pendingAppTimerResume: null,
    pendingNativeQuickSave: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    secondary: null,
    mg: null,
    sprites: new Map([
      ['s/REC0', { parsed: {} }],
      ['s/REC1', { parsed: { sequences: [{}, { frameCount: 8 }] } }],
    ]),
    resolveGameOverAssets: (kind) => {
      events.push({ op: 'sky_preflight_start', kind, t: now, paused: c.retainedNativePlaytimePaused });
      return skyAssetsPromise;
    },
    notify: (msg) => notices.push(msg),
    renderer: {},
    gameOverPlan: (display) => ({ ...display }),
    paintGameOverPlan: () => {},
    stageAndCommitTerminalPlan: (_renderer, _assets, plan, _paint, isCurrent) => {
      assert.equal(isCurrent(), true);
      paints.push({ frame: c.gameFrame, counter: plan.counter });
      return 'painted';
    },
    createTerminalReceipt: (value) => value,
    pushTerminalReceipt: () => {},
    syncChrome: () => {},
    drainGameOverCompletion: () => {},
    retryGameOverOwner: () => {
      throw new Error('Unexpected retry');
    },
    Date: { now: () => now },
    performance: { now: () => now },
  };

  const storageImpl = {
    getItem(key) {
      events.push({ op: 'read', key, t: now, paused: c.retainedNativePlaytimePaused });
      now += readLatencyMs;
      const raw = backing.get(key) ?? null;
      if (raw !== null && decodeLatencyMs > 0 && key === RANK_KEY) {
        let decoded = false;
        const coerce = () => {
          if (!decoded) {
            decoded = true;
            events.push({ op: 'decode', t: now, paused: c.retainedNativePlaytimePaused });
            now += decodeLatencyMs;
          }
          return raw;
        };
        return {
          toString: coerce,
          [Symbol.toPrimitive]: coerce,
        };
      }
      return raw;
    },
    setItem(key, value) {
      events.push({ op: 'write', key, t: now, paused: c.retainedNativePlaytimePaused });
      if (denyWrite) {
        now += writeLatencyMs;
        throw new Error('quota exhausted');
      }
      backing.set(key, String(value));
      now += writeLatencyMs;
    },
    removeItem(key) {
      backing.delete(key);
    },
  };

  Object.defineProperty(c, 'localStorage', {
    configurable: true,
    enumerable: true,
    get() {
      if (denyGetter) {
        events.push({ op: 'denied_getter', t: now, paused: c.retainedNativePlaytimePaused });
        now += readLatencyMs;
        throw new Error('storage denied');
      }
      return storageImpl;
    },
  });

  vm.createContext(c);

  for (const name of [
    'createPaintOwner',
    'terminalNoteSessionRef',
    'destroyTerminalGo',
    'destroyTerminalCredits',
    'ensureGameOverOwner',
    'nextTickAnchor',
    'stepGameOverOwner',
    'frameLoop',
    'renderGame',
    'gameTouchClock',
    'pauseTimer',
    'resumeTimer',
    'shouldResumeTimer',
    'pauseTimerForAppHide',
    'resumeTimerAfterAppShow',
    'onAppHidden',
    'onAppVisible',
  ]) {
    const node = fnNodes.get(name);
    assert.ok(node, `missing host function ${name}`);
    vm.runInContext(appSource.slice(node.start, node.end), c);
  }
  for (const [name, prop] of [
    ['onAppHidden', 'installedHide'],
    ['onAppVisible', 'installedShow'],
  ]) {
    const node = initNodes.get(name);
    assert.ok(node, `missing initializer ${name}`);
    c[prop] = vm.runInContext(`(${appSource.slice(node.start, node.end)})`, c);
  }
  c.paintOwner = c.createPaintOwner();
  c.rankOwner = vm.runInContext('globalThis', c);

  return {
    c,
    backing,
    seedStorage,
    events,
    notices,
    paints,
    now: () => now,
    setClock(next) {
      now = next;
    },
    frame(time) {
      now = time;
      c.frameLoop(time);
    },
    hide(time) {
      now = time;
      c.installedHide();
      c.onAppHidden();
    },
    show(time) {
      now = time;
      c.installedShow();
      c.onAppVisible();
    },
    finishSkyDecode(skyDecodeLatencyMs = 400) {
      now += skyDecodeLatencyMs;
      resolveSkyAssets({});
    },
  };
}

test('S18-V01: happy-end loader banks/pauses playtime after reading rankings, excludes write/sky-art, and keeps S17-01 pause across Hide/Show', async () => {
  // Confirm APK Unicorn baseline first: 59990 ms + 25 ms rf read = 60015 ms -> 60 s.
  assert.equal(native.existingRank.playtimeMs, 60015);
  assert.equal(native.existingRank.paused, 1);
  assert.deepEqual(native.existingRank.ramRecords, [60, 60, 90, -1]);
  assert.deepEqual(native.existingRank.diskRecords, [60, 60, 90, -1]);
  assert.deepEqual(native.existingRank.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1025 },
    { op: 'write', t: 1025, paused: 1 },
  ]);

  const h = createHappyEndHost({
    initialPlaytimeMs: 59935,
    startClock: 945,
    existingBestSeconds: 90,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });

  // GameOver_OnMsgOpen 0x3ded0 reservation frame: playtime remains running, no rank read/write yet.
  await h.c.renderGame(h.c.request, null, true);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);

  // Due loader9 Process at t=1000: 59935 + (1000 - 945) = 59990 ms at loader entry,
  // + 25 ms ranking read = 60015 ms banked -> 60 s ranked; +40 ms write excluded.
  h.frame(1000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, native.existingRank.playtimeMs);
  assert.deepEqual(
    h.events.filter((e) => e.op === 'read' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'write', key: RANK_KEY, t: 1025, paused: true },
    ],
  );
  assert.deepEqual(loadRank(h.seedStorage).records, native.existingRank.diskRecords);
  assert.deepEqual(
    loadRank(h.seedStorage, { retainNativeRank: true, nativeRankOwner: h.c.rankOwner }).records,
    native.existingRank.ramRecords,
  );

  // Sky-art decode (+400 ms) resolves after pause and is excluded from playtimeMs.
  h.finishSkyDecode(400);
  await settle();
  assert.equal(h.paints.length, 1);
  assert.equal(h.c.playtimeMs, 60015);
  assert.equal(h.c.retainedNativePlaytimePaused, true);

  // S17-01 / ROP1-B65 / ROP1-B80: stays paused across GO2 sky and credits Hide/Show.
  h.hide(2000);
  h.frame(3000);
  h.show(4000);
  h.frame(5000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60015);

  h.c.lastSnap.wait = 'credits';
  h.c.lastSnap.pendingRequest = { type: 'credits' };
  h.c.paintOwner.busy = () => true;
  h.hide(6000);
  h.frame(7000);
  h.show(8000);
  h.frame(9000);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60015);
  assert.deepEqual(h.notices, []);
});

test('S18-V01: ranking decode time inside Network_ReadMyRank is also included before PlaytimePause', () => {
  // 59980 ms at entry + 15 ms storage read (59995 ms < 60 s) + 10 ms decode = 60005 ms -> 60 s.
  const h = createHappyEndHost({
    initialPlaytimeMs: 59980,
    startClock: 1000,
    existingBestSeconds: 90,
    readLatencyMs: 15,
    decodeLatencyMs: 10,
    writeLatencyMs: 30,
  });
  const owner = h.c.ensureGameOverOwner({ loaderProcess: true });
  assert.ok(owner);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.playtimeMs, 60005);
  assert.deepEqual(
    h.events.filter((e) => e.op === 'read' || e.op === 'decode' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'decode', t: 1015, paused: false },
      { op: 'write', key: RANK_KEY, t: 1025, paused: true },
    ],
  );
  assert.deepEqual(loadRank(h.seedStorage).records, [60, 60, 90, -1]);
});

test('S18-V01: missing rf, denied/failed storage, inherited pause, ROP1-B52 and Packs 2-6 stay faithful', () => {
  // Missing rf (first clear): matches Unicorn missingRank (59990 + 25 = 60015 -> [60, 60, -1, -1]).
  assert.equal(native.missingRank.playtimeMs, 60015);
  assert.deepEqual(native.missingRank.diskRecords, [60, 60, -1, -1]);
  const missing = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });
  missing.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(missing.c.playtimeMs, 60015);
  assert.equal(missing.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(loadRank(missing.seedStorage).records, [60, 60, -1, -1]);

  // Denied localStorage getter (+25 ms) + ROP1-B57: still banks 60015 ms, pauses, publishes RAM, keeps existence false.
  const denied = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    denyGetter: true,
  });
  denied.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(denied.c.playtimeMs, 60015);
  assert.equal(denied.c.retainedNativePlaytimePaused, true);
  const deniedRam = loadRank(null, { retainNativeRank: true, nativeRankOwner: denied.c.rankOwner });
  assert.deepEqual(deniedRam.records, [60, 60, -1, -1]);
  assert.equal(deniedRam.isRankFileExist, false);
  // S15-V01 (round 28): the APK happy-end rank write (Network_WriteMyRank
  // 0x57238) ignores a failed write silently, so the port puts nothing in
  // #status (the error goes to the developer console only).
  assert.equal(denied.notices.length, 0);

  // Inherited pause=1: GameFrame_PlaytimePause(1) 0x3d6f0..0x3d6f8 keeps 59990 ms -> 59 s.
  assert.equal(native.inheritedPaused.playtimeMs, 59990);
  assert.deepEqual(native.inheritedPaused.diskRecords, [59, 59, 90, -1]);
  const paused = createHappyEndHost({
    initialPlaytimeMs: 59990,
    startClock: 1000,
    inheritedPaused: true,
    existingBestSeconds: 90,
    readLatencyMs: 25,
    writeLatencyMs: 40,
  });
  paused.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(paused.c.playtimeMs, 59990);
  assert.equal(paused.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(loadRank(paused.seedStorage).records, [59, 59, 90, -1]);

  // Approved ROP1-B52: nonnegative safe elapsed time past 2^31 - 1 ms + 25 ms read crosses 2147484 s cleanly.
  // Approved ROP1-B239 (S15-06): the stored clear record is capped at 359999 s.
  const b52 = createHappyEndHost({
    initialPlaytimeMs: 2147483990,
    startClock: 1000,
    existingBestSeconds: null,
    readLatencyMs: 25,
    writeLatencyMs: 10,
  });
  b52.c.ensureGameOverOwner({ loaderProcess: true });
  assert.equal(b52.c.playtimeMs, 2147484015);
  assert.deepEqual(loadRank(b52.seedStorage).records,
    [PACK1_NATIVE_MAX_RANK_SECONDS, PACK1_NATIVE_MAX_RANK_SECONDS, -1, -1]);

  // Packs 2-6 GO2 remain completely untouched.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createHappyEndHost({ pack, initialPlaytimeMs: 59990, startClock: 1000, existingBestSeconds: null });
    other.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(other.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);
    assert.equal(other.c.playtimeMs, 59990);
  }
});

test('S18-V01: corrupt/incompatible rank envelopes and failed repair writes do not write before pause or inflate ranked playtime', async () => {
  // Native Network_ReadMyRank 0x572c8 -> UM_FileRead 0x5e60c -> MX_sdLoadData 0x2bc0c:
  // unreadable/corrupt rf returns < 0 (0x2bc48..0x2bc4c -> -1102) and branches to
  // 0x57374..0x57394 without calling Network_WriteMyRank (0x57238). Network_AfterHappyEnd
  // then pauses/banks at 0x573e8 (59950 + 10 = 59960 ms -> 59 s) and writes once at 0x57420.
  assert.equal(native.corruptRank.playtimeMs, 59960);
  assert.equal(native.corruptRank.paused, 1);
  assert.deepEqual(native.corruptRank.ramRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRank.diskRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRank.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1010 },
    { op: 'write', t: 1010, paused: 1 },
  ]);
  assert.equal(native.corruptRankFailedWrite.playtimeMs, 59960);
  assert.equal(native.corruptRankFailedWrite.paused, 1);
  assert.deepEqual(native.corruptRankFailedWrite.ramRecords, [59, 59, -1, -1]);
  assert.deepEqual(native.corruptRankFailedWrite.events.slice(0, 3), [
    { op: 'read', t: 1000, paused: 0 },
    { op: 'clock', t: 1010 },
    { op: 'write', t: 1010, paused: 1 },
  ]);

  // Full reservation + due frameLoop loader9 path with corrupt JSON:
  // 59895 + (1000 - 945) = 59950 ms at loader entry + 10 ms read = 59960 ms -> 59 s;
  // +40 ms write runs only once, after pause.
  const framed = createHappyEndHost({
    initialPlaytimeMs: 59895,
    startClock: 945,
    rawRankEnvelope: '{corrupt',
    readLatencyMs: 10,
    writeLatencyMs: 40,
  });
  await framed.c.renderGame(framed.c.request, null, true);
  assert.equal(framed.c.retainedNativePlaytimePaused, false);
  assert.equal(framed.events.filter((e) => e.op === 'read' || e.op === 'write').length, 0);

  framed.frame(1000);
  assert.equal(framed.c.playtimeMs, 59960);
  assert.equal(framed.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(
    framed.events.filter((e) => e.op === 'read' || e.op === 'write'),
    [
      { op: 'read', key: RANK_KEY, t: 1000, paused: false },
      { op: 'write', key: RANK_KEY, t: 1010, paused: true },
    ],
  );
  assert.deepEqual(loadRank(framed.seedStorage).records, [59, 59, -1, -1]);
  assert.deepEqual(
    loadRank(framed.seedStorage, { retainNativeRank: true, nativeRankOwner: framed.c.rankOwner }).records,
    [59, 59, -1, -1],
  );

  const badEnvelopes = [
    '{broken-json',
    'null',
    '42',
    '[1,2,3,4]',
    JSON.stringify({ format: 'legacy-rank-v0', version: RANK_VERSION, isRankFileExist: true, records: [90, 90, -1, -1] }),
    JSON.stringify({ format: RANK_FORMAT, version: 999, isRankFileExist: true, records: [90, 90, -1, -1] }),
    JSON.stringify({ format: RANK_FORMAT, version: RANK_VERSION, isRankFileExist: true, records: ['bad'] }),
  ];

  for (const rawRankEnvelope of badEnvelopes) {
    const okWrite = createHappyEndHost({
      initialPlaytimeMs: 59950,
      startClock: 1000,
      rawRankEnvelope,
      readLatencyMs: 10,
      writeLatencyMs: 40,
    });
    okWrite.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(okWrite.c.playtimeMs, 59960, `banked ms for ${rawRankEnvelope}`);
    assert.equal(okWrite.c.retainedNativePlaytimePaused, true);
    assert.deepEqual(
      okWrite.events.filter((e) => e.op === 'read' || e.op === 'write'),
      [
        { op: 'read', key: RANK_KEY, t: 1000, paused: false },
        { op: 'write', key: RANK_KEY, t: 1010, paused: true },
      ],
      `no repair write before pause for ${rawRankEnvelope}`,
    );
    assert.deepEqual(loadRank(okWrite.seedStorage).records, [59, 59, -1, -1]);

    // Failed write (+40 ms throw) on corrupt/incompatible envelopes must also not run before pause.
    const failedWrite = createHappyEndHost({
      initialPlaytimeMs: 59950,
      startClock: 1000,
      rawRankEnvelope,
      readLatencyMs: 10,
      writeLatencyMs: 40,
      denyWrite: true,
    });
    failedWrite.c.ensureGameOverOwner({ loaderProcess: true });
    assert.equal(failedWrite.c.playtimeMs, 59960, `failed-write banked ms for ${rawRankEnvelope}`);
    assert.equal(failedWrite.c.retainedNativePlaytimePaused, true);
    assert.deepEqual(
      failedWrite.events.filter((e) => e.op === 'read' || e.op === 'write'),
      [
        { op: 'read', key: RANK_KEY, t: 1000, paused: false },
        { op: 'write', key: RANK_KEY, t: 1010, paused: true },
      ],
      `only post-pause write attempted for ${rawRankEnvelope}`,
    );
    const ram = loadRank(null, { retainNativeRank: true, nativeRankOwner: failedWrite.c.rankOwner });
    assert.deepEqual(ram.records, [59, 59, -1, -1]);
    assert.equal(ram.isRankFileExist, false);
    // S15-V01 (round 28): a failed rank write emits no status notice.
    assert.equal(failedWrite.notices.length, 0);
  }

  // Non-happy-end loadRank callers (direct and title ranking reload) still self-heal corrupt envelopes.
  for (const raw of ['{broken-json', JSON.stringify({ format: 'other', version: 999, records: [1, 2, 3, 4] })]) {
    const data = new Map([[RANK_KEY, raw]]);
    let writes = 0;
    const storage = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { writes += 1; data.set(key, String(value)); },
      removeItem: (key) => data.delete(key),
    };
    const direct = loadRank(storage);
    assert.deepEqual(direct.records, [-1, -1, -1, -1]);
    assert.equal(direct.isRankFileExist, false);
    assert.equal(writes, 1);
    assert.equal(JSON.parse(data.get(RANK_KEY)).format, RANK_FORMAT);

    data.set(RANK_KEY, raw);
    const owner = {};
    const retained = loadRank(() => storage, { retainNativeRank: true, reload: true, nativeRankOwner: owner });
    assert.deepEqual(retained.records, [-1, -1, -1, -1]);
    assert.equal(writes, 2);
  }

  // Direct recordHappyEndClear callers with samplePlaytimeMs also exclude repair writes before pause.
  for (const nativeRankSlots of [true, false]) {
    let clock = 1000;
    let paused = false;
    const ops = [];
    const data = new Map([[RANK_KEY, '{corrupt']]);
    const storage = {
      getItem: (key) => {
        ops.push({ op: 'read', t: clock, paused });
        clock += 10;
        return data.get(key) ?? null;
      },
      setItem: (key, value) => {
        ops.push({ op: 'write', t: clock, paused });
        clock += 40;
        data.set(key, String(value));
      },
      removeItem: (key) => data.delete(key),
    };
    let banked = 59950;
    const updated = recordHappyEndClear(storage, banked, {
      nativeRankSlots,
      maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
      samplePlaytimeMs: () => {
        banked += clock - 1000;
        paused = true;
        return banked;
      },
    });
    assert.equal(banked, 59960);
    assert.deepEqual(updated.records, [59, 59, -1, -1]);
    assert.deepEqual(ops, [
      { op: 'read', t: 1000, paused: false },
      { op: 'write', t: 1010, paused: true },
    ]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-01-ranking-connect-fail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-01-ranking-connect-fail", async () => {
// Approved ROP1-B118 (S23-01, round 10): Ranking connect failure reaches native
// connection-failed/retry page 2 instead of animating connecting page 3 forever.
//
// Native ground truth (libroomofprey1.arm32 + libmidas_bridge.so):
// - MenuFrame_select (0x51f54, row 3 at 0x51fb0..0x51fcc) -> NetMenu_OnMsgOpen(0)
//   (0x586f8): opens initial local-read page 5 (_isMustRankRead != 0) or summary
//   page 0; NetMenu_Render (0x587e8 -> Network_RankMenuEnter 0x573a8) reads rf
//   and transitions 5 -> 0.
// - NetMenu_KeyPressed (0x5939c): OK on page 0 -> NetMenu_ChangeNetState(1)
//   (0x58254); OK on page 1/2 with _iNetworkSel == 0 (0x59484..0x594a8) ->
//   Network_Rank_Use (0x57648, _iNetworkType = 1) -> Network_Connect(1) (0x57478).
// - Network_Connect(1) (0x57478..0x57514): selects page 3 via NetMenu_ChangeNetState(3),
//   sets _bNetConnecting = 1, writes MC_knlCurrentTime() to netSocket at 0x8f708
//   via GOT slot 0x769e8 (R_ARM_RELATIVE; connectInfo is separate at 0x8f794, and
//   _iNetConTime at 0x77ee8 remains -1), and calls MX_netConnect(Network_netConnectCB, 0, 0)
//   (0x238f8 -> MX_smartConnect 0x23844 -> _midas_funcLibConnect 0x2377c), which
//   stores Network_netConnectCB (0x578f0) in _midas_internalLibConnCB (0x8704c) and
//   arms _midas_internalLibConnTimer (0x83a70, _midas_funcLibConnectTimerCB 0x2d9e4)
//   for 100 ms (0x237c0..0x237d0). For deferred touch Yes, NetMenu_Render
//   (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint 0x58360..0x58370)
//   dispatches Yes and arms that 100 ms timer BEFORE drawing page 3.
// - MC_netConnect (0x62598 -> AndroidService::isNetworkAvailable 0x65a98 ->
//   CallStaticIntMethod 0x65920 slot 130 -> libmidas_bridge.so 0x1b5a44..0x1b8774
//   `str wzr, [x27]`): bridge reports availability 0 and MC_netConnect returns -1.
// - APK bug: _midas_funcLibConnectTimerCB (0x2d9e4..0x2da14) invokes the callback
//   only for -10 and drops -1, while Network_CheckConnTime (0x57954..0x579a4) skips
//   _iNetConTime == -1, leaving page 3 forever.
// - Approved ROP1-B118 repair: surface the negative MC_netConnect result at the
//   100 ms connect callback (admitted by MIDASKernelManager::timerLoop 0x6913c..0x69224
//   when (now + 10) > deadline) and arm the 60,000 ms rank-use timeout, routing
//   through Network_netConnectCB(-1) (0x578f0) -> Network_Error (0x57698) ->
//   Network_Close (0x57434) + NetMenu_ChangeNetState(2) (0x58254) to retry page 2.

const env = { ...process.env };
delete env.PYTHONPATH;
const nativeProof = JSON.parse(execFileSync(
  process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s23-01-native-ranking-connect.py'],
  { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true },
));

const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const stubSprites = { rcno: { parsed: { sequences: [sequence, sequence, sequence] } } };
const planFor = controller => networkMenuPlan(
  controller.paintState,
  stubSprites,
  { networkText: getNetworkText, rtcm: getRtcm },
);

const browserProbe = `
  globalThis.s2301 = (() => {
    const transitions = [];
    let lastRecordedSig = null;
    const readControls = () => {
      const stage = globalThis.document.querySelector('[data-native-network-menu="stage"]');
      return stage
        ? Array.from(stage.querySelectorAll('button[data-control]')).map(el => el.getAttribute('data-control'))
        : [];
    };
    const recordTransition = () => {
      const open = rankingOverlay !== null;
      const netState = rankingOverlay?.controller?.state?.netState ?? null;
      const controls = readControls();
      const sig = JSON.stringify({ open, netState, controls });
      if (sig !== lastRecordedSig) {
        lastRecordedSig = sig;
        transitions.push({
          open,
          netState,
          controls,
          t: Math.trunc(typeof gameTouchClock === 'function' ? gameTouchClock() : globalThis.performance.now()),
        });
      }
    };
    const obs = new globalThis.MutationObserver(() => recordTransition());
    obs.observe(globalThis.document.documentElement, { childList: true, subtree: true, attributes: true });
    const poll = () => {
      recordTransition();
      globalThis.requestAnimationFrame(poll);
    };
    globalThis.requestAnimationFrame(poll);
    const snapshot = () => {
      recordTransition();
      const networkReceipts = lastTerminalReceipts.filter(r => r?.family === 'network');
      const lastReceipt = networkReceipts.at(-1) ?? null;
      const controls = readControls();
      return {
        screen,
        gameFrame,
        titleView: titleMenu?.state?.view ?? null,
        mainSelected: titleMenu?.state?.mainSelected ?? null,
        playingBgmKey,
        rankingOpen: rankingOverlay !== null,
        painted: rankingOverlay?.painted ?? false,
        netState: rankingOverlay?.controller?.state?.netState ?? null,
        progressCount: rankingOverlay?.controller?.state?.progressCount ?? null,
        sel: rankingOverlay?.controller?.state?.sel ?? null,
        controls,
        activeControl: globalThis.document.activeElement?.getAttribute?.('data-control') ?? null,
        lastReceiptNetState: lastReceipt?.pending?.netState ?? null,
        lastReceiptSel: lastReceipt?.pending?.sel ?? null,
        networkReceiptPages: networkReceipts.map(r => r.pending?.netState),
        transitions: transitions.slice(),
      };
    };
    const dispatchKeyDown = (key, code = key) => {
      const target = globalThis.document.activeElement ?? globalThis.document.body;
      target.dispatchEvent(new globalThis.KeyboardEvent('keydown', {
        key,
        code,
        bubbles: true,
        cancelable: true,
      }));
      recordTransition();
    };
    return {
      state: snapshot,
      clearTransitions: () => {
        transitions.length = 0;
        lastRecordedSig = null;
        recordTransition();
      },
      pressKeyInTask: (key, code = key) => {
        dispatchKeyDown(key, code);
        return snapshot();
      },
      enterConnectingAndEscapeInTask: () => {
        dispatchKeyDown('Enter', 'Enter');
        const duringConnecting = snapshot();
        dispatchKeyDown('Escape', 'Escape');
        const afterEscape = snapshot();
        return { duringConnecting, afterEscape };
      },
      optionCenterClient: (index) => {
        const stage = globalThis.document.querySelector('[data-native-network-menu="stage"]');
        const btn = stage?.querySelector(\`[data-control="network-opt-\${index}"]\`);
        if (!btn) return null;
        const box = btn.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      },
    };
  })();
`;

async function reachMainMenu(page) {
  await page.waitForFunction(() => globalThis.s2301?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s2301.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(120);
  }
  assert.fail('title screen did not advance to 5-row main menu');
}

async function selectMainRow3(page) {
  for (let guard = 0; guard < 8; guard += 1) {
    const selected = await page.evaluate(() => globalThis.s2301.state().mainSelected);
    if (selected === 3) return;
    await page.keyboard.press(selected < 3 ? 'ArrowDown' : 'ArrowUp');
  }
  assert.equal(await page.evaluate(() => globalThis.s2301.state().mainSelected), 3);
}

async function waitForRetryPage2(page, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  let latest = await page.evaluate(() => globalThis.s2301.state());
  while (Date.now() < deadline) {
    latest = await page.evaluate(() => globalThis.s2301.state());
    if (latest.rankingOpen
      && latest.netState === 2
      && latest.painted === true
      && latest.lastReceiptNetState === 2) {
      return latest;
    }
    await page.waitForTimeout(40);
  }
  return latest;
}

test('ROP1-B118 (S23-01): native ARM32/AArch64 proof of dropped -1 connect failure and Network_Error -> page 2 repair', () => {
  assert.deepEqual(nativeProof.bridgeFallbackAt1b8774, ['str wzr, [x27]', 'b #0x1b850c']);
  // Network_Connect 0x574c4..0x574d8 loads GOT slot 0x769e8 -> netSocket at 0x8f708 (R_ARM_RELATIVE = 23),
  // distinct from connectInfo at 0x8f794 and _iNetConTime at 0x77ee8.
  assert.deepEqual(nativeProof.got769e8, {
    slot: '0x769e8',
    target: '0x8f708',
    relocType: 23,
    symbols: ['netSocket'],
    connectInfo: '0x8f794',
    netConTime: '0x77ee8',
  });
  assert.equal(nativeProof.apkBug.afterOpen.netState, 5);
  assert.equal(nativeProof.apkBug.afterLocalRead.netState, 0);
  assert.equal(nativeProof.apkBug.afterRecordOk.netState, 1);
  assert.deepEqual(nativeProof.apkBug.afterYes, {
    netState: 3,
    sel: 0,
    progress: 0,
    connecting: 1,
    netType: 1,
    netConTime: -1,
  });
  assert.equal(nativeProof.apkBug.netSocketTimeAfterYes, 1000);
  assert.equal(nativeProof.apkBug.connectInfoTimeAfterYes, 0);
  assert.equal(nativeProof.apkBug.registeredCb, nativeProof.symbols.Network_netConnectCB);
  assert.deepEqual(nativeProof.apkBug.timers, [{
    timer: '0x83a70',
    cb: nativeProof.symbols._midas_funcLibConnectTimerCB,
    delayMs: 100,
    registeredAt: 1000,
  }]);
  assert.deepEqual(nativeProof.apkBug.mcNetConnectReturns, [-1]);
  // Unmodified APK stays on connecting page 3 after 100 ms, 60,001 ms and 24 hours.
  assert.equal(nativeProof.apkBug.afterTimerCb.netState, 3);
  assert.equal(nativeProof.apkBug.timeoutChecks['60001'].netState, 3);
  assert.equal(nativeProof.apkBug.timeoutChecks['86400000'].netState, 3);

  // Surfacing MC_netConnect's -1 to Network_netConnectCB invokes Network_Error -> retry page 2.
  assert.equal(nativeProof.repairedCallback.afterRender1.netState, 3);
  assert.deepEqual(nativeProof.repairedCallback.afterTimerCb, {
    netState: 2,
    sel: 0,
    progress: 0,
    connecting: 0,
    netType: 1,
    netConTime: -1,
  });
  // Arming _iNetConTime also enables the > 60,000 ms Network_CheckConnTime fallback.
  assert.equal(nativeProof.repairedTimeoutOnly.timeoutChecks['60000'].netState, 3);
  assert.equal(nativeProof.repairedTimeoutOnly.timeoutChecks['60001'].netState, 2);

  // Deferred touch Yes in NetMenu_Render (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint
  // 0x58360..0x58370) registers the 100 ms timer at Render start (t=5000) BEFORE drawing page 3;
  // after 100 ms Render work (t=5100), the approved failed callback is already due.
  assert.equal(nativeProof.touchTiming.afterLatch.timerCount, 0);
  assert.equal(nativeProof.touchTiming.afterLatch.state.netState, 1);
  assert.equal(nativeProof.touchTiming.afterTouchRender.clockAfterRender, 5100);
  assert.deepEqual(nativeProof.touchTiming.afterTouchRender.state, {
    netState: 3,
    sel: 0,
    progress: 2,
    connecting: 1,
    netSocketTime: 5000,
  });
  assert.deepEqual(nativeProof.touchTiming.afterTouchRender.timers, [{
    timer: '0x83a70',
    cb: nativeProof.symbols._midas_funcLibConnectTimerCB,
    delayMs: 100,
    registeredAt: 5000,
    deadline: 5100,
  }]);
  assert.deepEqual(nativeProof.touchTiming.timerLoopAdmissions, {
    '5090': false,
    '5091': true,
    '5100': true,
  });
  assert.deepEqual(nativeProof.touchTiming.afterDueCbAt5100, {
    netState: 2,
    sel: 0,
    progress: 0,
    connecting: 0,
    netSocketTime: 5000,
  });
});

test('ROP1-B118 (S23-01): fresh process production path opens ranking, acknowledges record, and Yes while offline reaches page 2', async () => {
  const externalRequests = [];
  await followupBrowser(async (page, errors) => {
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.hostname !== 's08.test') externalRequests.push(req.url());
    });

    await reachMainMenu(page);
    await selectMainRow3(page);

    // Open ranking from ordinary row 3: stops BGM, runs local-read page 5 -> record summary page 0.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 0 && st.painted && st.lastReceiptNetState === 0;
    });
    const atSummary = await page.evaluate(() => globalThis.s2301.state());
    assert.equal(atSummary.playingBgmKey, 'stop');
    assert.ok(atSummary.networkReceiptPages.includes(5), 'first entry paints local-read page 5 before page 0');
    assert.deepEqual(atSummary.controls, ['network-ok']);

    // Acknowledge record page 0 -> consent page 1 (예 selected).
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 1 && st.sel === 0 && st.lastReceiptNetState === 1;
    });

    // Choose Yes while offline: capture initial page 3 and Cancel controls within the same
    // browser input task (no unbounded RPC race), then independently await painted page 2.
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const immediatelyAfterYes = await page.evaluate(() => globalThis.s2301.pressKeyInTask('Enter'));
    assert.equal(immediatelyAfterYes.netState, 3);
    assert.deepEqual(immediatelyAfterYes.controls, ['cancel']);

    const atRetry = await waitForRetryPage2(page);
    assert.equal(atRetry.netState, 2, 'offline ranking Yes must reach native connection-failed/retry page 2 instead of waiting forever on page 3');
    assert.equal(atRetry.sel, 0);
    assert.equal(atRetry.painted, true);
    assert.equal(atRetry.lastReceiptNetState, 2);
    assert.deepEqual(atRetry.controls, ['network-opt-0', 'network-opt-1', 'cancel']);
    assert.deepEqual(
      atRetry.transitions.map(entry => entry.netState),
      [1, 3, 2],
    );

    // Retry Yes on page 2 re-enters connecting page 3 (captured in-task) and fails cleanly back to page 2.
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const immediatelyAfterRetry = await page.evaluate(() => globalThis.s2301.pressKeyInTask('Enter'));
    assert.equal(immediatelyAfterRetry.netState, 3);
    assert.deepEqual(immediatelyAfterRetry.controls, ['cancel']);
    const retried = await waitForRetryPage2(page);
    assert.equal(retried.netState, 2);
    assert.equal(retried.sel, 0);
    assert.deepEqual(
      retried.transitions.map(entry => entry.netState),
      [2, 3, 2],
    );

    // Approved ROP1-B09 remains intact: enter page 3 and press Escape atomically during page 3.
    const b09 = await page.evaluate(() => globalThis.s2301.enterConnectingAndEscapeInTask());
    assert.equal(b09.duringConnecting.netState, 3);
    assert.deepEqual(b09.duringConnecting.controls, ['cancel']);
    assert.equal(b09.afterEscape.rankingOpen, false);
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3 && st.playingBgmKey === 'bgm:8';
    });

    // Subsequent open skips page 5 -> summary 0 (focused network-ok) -> touch Yes -> retry page 2 -> select No -> main row 3.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 0 && st.lastReceiptNetState === 0;
    });
    assert.equal(await page.evaluate(() => globalThis.s2301.state().activeControl), 'network-ok');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return st.rankingOpen && st.netState === 1 && st.lastReceiptNetState === 1;
    });
    assert.equal(await page.evaluate(() => globalThis.s2301.state().activeControl), 'network-opt-0');
    await page.evaluate(() => globalThis.s2301.clearTransitions());
    const yesPt = await page.evaluate(() => globalThis.s2301.optionCenterClient(0));
    assert.ok(yesPt);
    await downWhenIdle(page, yesPt.x, yesPt.y, 81);
    await page.evaluate(({ x, y }) => globalThis.s08Menus.release(x, y, 81), yesPt);
    const touchRetry = await waitForRetryPage2(page);
    assert.equal(touchRetry.netState, 2);
    assert.equal(touchRetry.sel, 0);
    assert.equal(touchRetry.activeControl, 'network-opt-0');
    assert.deepEqual(
      touchRetry.transitions.map(entry => entry.netState),
      [1, 3, 2],
    );

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const st = globalThis.s2301.state();
      return !st.rankingOpen && st.titleView === 'main' && st.mainSelected === 3 && st.playingBgmKey === 'bgm:8';
    });

    assert.deepEqual(externalRequests, []);
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});

test('ROP1-B118 (S23-01): exact 100 ms timer admission, 60,000 ms timeout fallback, and Packs 2-6 isolation', () => {
  // MIDASKernelManager::timerLoop 0x6913c..0x69224 admits strictly when (now + 10) > deadline (t0 + 100).
  let now = 5000;
  const c = createNativeNetworkMenu({ packId: 1, now: () => now });
  c.pressKey('ok');
  c.pressKey('ok');
  assert.equal(c.state.netState, 3);
  assert.equal(selectedControlId(c.state), 'cancel');

  now = 5050;
  c.commitPaint(planFor(c));
  assert.equal(c.state.netState, 3);
  assert.equal(c.state.progressCount, 2);

  now = 5090; // 5090 + 10 === 5100: equality still waits.
  assert.equal(c.stepConnect().changed, false);
  assert.equal(c.state.netState, 3);

  now = 5091; // 5091 + 10 > 5100: _midas_funcLibConnectTimerCB -> Network_Error -> page 2.
  const failed = c.stepConnect();
  assert.equal(failed.changed, true);
  assert.equal(failed.intent, null);
  assert.equal(c.state.netState, 2);
  assert.equal(c.state.sel, 0);
  assert.equal(c.state.progressCount, undefined);
  assert.deepEqual(describeControls(c.state).map(ctrl => ctrl.id), ['network-opt-0', 'network-opt-1', 'cancel']);
  const page2Plan = planFor(c);
  assert.equal(page2Plan.ops.find(op => op.textId === 'net:2').text, getNetworkText(2));

  // Network_CheckConnTime 0x57954..0x579a4 (> 60,000 ms) fallback inside NetMenu_Render commitPaint.
  let renderClock = 1000;
  const timeoutCtrl = createNativeNetworkMenu({ packId: 1, now: () => renderClock });
  timeoutCtrl.pressKey('ok');
  timeoutCtrl.pressKey('ok');
  renderClock = 61000; // dt === 60,000: not yet > 0xea60
  timeoutCtrl.commitPaint(planFor(timeoutCtrl));
  assert.equal(timeoutCtrl.state.netState, 3);
  renderClock = 61001; // dt === 60,001 > 0xea60 -> Network_Error -> page 2
  timeoutCtrl.commitPaint(planFor(timeoutCtrl));
  assert.equal(timeoutCtrl.state.netState, 2);
  assert.equal(timeoutCtrl.state.sel, 0);

  // Packs 2-6 remain identical: immediate offline-result to page 2, stepConnect is a no-op.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = createNativeNetworkMenu({ packId, now: () => 1000 });
    other.pressKey('ok');
    const res = other.pressKey('ok');
    assert.equal(res.next.netState, 2);
    assert.equal(res.intent?.type, 'offline-result');
    assert.deepEqual(other.stepConnect(5000), { next: other.state, intent: null, changed: false });
  }
});

// NetMenu_Render (0x5881c / 0x589d4..0x589dc -> NetMenu_checkTouchPoint 0x58360..0x58370 ->
// Network_Rank_Use 0x57648 -> Network_Connect 0x57478 -> _midas_funcLibConnect 0x237c0..0x237d0)
// arms the 100 ms connect timer BEFORE drawing page 3. Async asset preparation inside
// paintRankingOverlay must not push the deadline/timeout to commitPaint completion time.
test('ROP1-B118 (S23-01): deferred touch Yes arms connect deadline and timeout from pre-paint Render start across async paintRankingOverlay', async () => {
  let now = 4900;
  let asyncPrepAdvanceMs = 0;
  let rejectNextLoad = false;
  let presents = 0;
  const notices = [];
  const receipts = [];
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const sprites = new Map([['s/RCNO', stubSprites.rcno]]);
  const renderer = {
    font: { drawGlyph() {} },
    async loadImage() {
      if (asyncPrepAdvanceMs > 0) {
        const delta = asyncPrepAdvanceMs;
        asyncPrepAdvanceMs = 0;
        await Promise.resolve();
        now += delta;
      }
      if (rejectNextLoad) {
        rejectNextLoad = false;
        throw new Error('transient asset failure');
      }
      return { width: 8, height: 8 };
    },
    clear() {},
    drawSpriteParts() {},
    drawAnchored() {},
    drawRunText() {},
    ctx: { save() {}, restore() {}, fillRect() {} },
    present() { presents += 1; },
  };
  const host = hostContext(['openRankingOverlay', 'paintRankingOverlay'], {
    GAME_PACK: { id: 1 },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    rankingOverlay: null,
    request: 7,
    gate: { isCurrent: tok => tok === 7 },
    nativeRankReadPending: false,
    localStorage: {},
    loadRank: () => null,
    gameTouchClock: () => now,
    createNativeNetworkMenu,
    mountNativeNetworkMenu,
    networkMenuPlan,
    prepareAndPaintNetwork,
    getNetworkText,
    getRtcm,
    sprites,
    childItems: () => Array.from({ length: 19 }, () => ({ url: 'stub.png', format: 'png' })),
    loadMenuImagesBounded: async (items, loader) => Promise.all(items.map(loader)),
    renderer,
    ensureRankingLayer: () => layer,
    document: doc,
    eventLogicalPoint: () => null,
    unlockAudio() {},
    closeExitOverlay() {},
    audioOwner: { stopBgm() {} },
    playingBgmKey: 'bgm:8',
    bgmPlayOk: true,
    lastPanelSig: null,
    syncChrome() {},
    ensureTrack() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    pushTerminalReceipt: r => receipts.push(r),
    createTerminalReceipt: x => x,
    notify: msg => notices.push(msg),
  });

  assert.equal(host.openRankingOverlay(), true);
  const { controller } = host.rankingOverlay;
  controller.pressKey('ok');
  assert.equal(controller.state.netState, 1);
  assert.equal(controller.state.sel, 0);

  // Touch Yes latched at t=4970; accepted Render starts at t=5000 and takes 100 ms async prep (ends at t=5100).
  now = 4970;
  controller.touch(90, 238);
  assert.equal(controller.state.netState, 1);

  now = 5000;
  asyncPrepAdvanceMs = 100;
  const paintedStatus = await host.paintRankingOverlay(7);
  assert.equal(paintedStatus, 'painted');
  assert.equal(now, 5100);
  assert.equal(presents, 1);
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 2);
  assert.deepEqual(describeControls(controller.state).map(ctrl => ctrl.id), ['cancel']);

  // At t=5100 (100 ms after Render start 5000), (5100 + 10) > 5100 is already due -> page 2.
  const dueAt5100 = controller.stepConnect();
  assert.equal(dueAt5100.changed, true, '100 ms timer armed at Render start t=5000 must be due at t=5100 after 100 ms async paint');
  assert.equal(controller.state.netState, 2);
  assert.equal(controller.state.sel, 0);

  // Exact +90 waiting / +91 admission boundary when async prep takes 50 ms (start 5200 -> end 5250).
  now = 5180;
  controller.touch(90, 238);
  now = 5200;
  asyncPrepAdvanceMs = 50;
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(now, 5250);
  assert.equal(controller.state.netState, 3);
  now = 5290;
  assert.equal(controller.stepConnect().changed, false, '5290 + 10 === 5300 still waits');
  assert.equal(controller.state.netState, 3);
  now = 5291;
  assert.equal(controller.stepConnect().changed, true, '5291 + 10 > 5300 transitions to retry page 2');
  assert.equal(controller.state.netState, 2);

  // Failed/uncommitted Render at t=6000 retains pendingTouch without locking in 6000, stale plans cannot
  // arm/commit, and accepted Render at t=7000..7100 anchors the >60,000 ms timeout to t=7000.
  now = 5970;
  controller.touch(90, 238);
  const staleBeforeInvalidate = planFor(controller);
  now = 6000;
  asyncPrepAdvanceMs = 20;
  rejectNextLoad = true;
  assert.equal(await host.paintRankingOverlay(7), 'failed');
  assert.equal(notices.length, 1);
  assert.equal(controller.state.netState, 2, 'failed paint does not consume pendingTouch');

  now = 7000;
  asyncPrepAdvanceMs = 100;
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(now, 7100);
  assert.equal(controller.state.netState, 3);
  // Stale plan from before the accepted transition is rejected by revision guard.
  controller.commitPaint(staleBeforeInvalidate);
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 2);

  // Network_CheckConnTime (> 60,000 ms) inside commitPaint uses Render start t=7000 (not 7100 or 6000).
  now = 67000; // 67000 - 7000 === 60000: equality keeps page 3
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(controller.state.netState, 3);
  assert.equal(controller.state.progressCount, 4);

  now = 67001; // 67001 - 7000 === 60001 > 60000: times out to retry page 2
  assert.equal(await host.paintRankingOverlay(7), 'painted');
  assert.equal(controller.state.netState, 2);
  assert.equal(controller.state.sel, 0);
  assert.equal(host.rankingOverlay.painted, false);

  host.rankingOverlay.mount.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-v01-focused-ranking-confirm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-v01-focused-ranking-confirm", async () => {
// S23-V01: Focused ranking buttons in Pack 1 must route physical Enter/Space
// directly to the ranking owner's pressKey('ok') without going through the
// deferred touch latch or firing a duplicate default DOM button click.
//
// Native ground truth:
// - MainActivity.dispatchKeyEvent / toWipiKey (classes.dex 0x3d574 / 0x3d634):
//   KEYCODE_ENTER (66) maps at code units +3..+6 -> +0x38 (0x3d6b4) to -5, and
//   dispatchKeyEvent queues every nonzero phone key (type 2/3 at 0x3d5e2,
//   repeats forwarded) with no browser focus concept.
// - Java_co_kr_eamobile_CletEntry_nativeKeyHandleEvent (0x653d4, mutex
//   0x653f8..0x65418) -> onHandleEvent (0x56964) -> NetMenu_KeyPressed (0x5939c):
//   page 0 (-5/'5' at 0x593f4..0x593fc -> 0x59510) immediately calls
//   NetMenu_ChangeNetState(1) (0x58254); a second confirm before NetMenu_Render
//   sees page 1 and branches through 0x59484..0x594a8 -> Network_Rank_Use
//   (0x57648) -> Network_Connect (0x57478), immediately selecting page 3;
//   page 3 (0x593cc -> 0x59408) ignores further OK confirms.
// - MainFrame_setTouchPoint (0x4df0c) / NetMenu_checkTouchPoint (0x582a0):
//   the one-point-per-Render latch belongs to POINT input only.

const env = { ...process.env };
delete env.PYTHONPATH;
const nativeTrace = JSON.parse(execFileSync(
  process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s23-v01-native-ranking-confirm.py'],
  { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true },
));

const browserProbe = `
  globalThis.s23v01Clicks = 0;
  globalThis.document.addEventListener('click', (event) => {
    const layer = globalThis.document.getElementById('native-ranking-layer');
    if (layer && event.target && layer.contains(event.target)) globalThis.s23v01Clicks += 1;
  }, true);
  let frozenClock = null;
  let frozenDate = null;
  const originalPerfNow = performance.now.bind(performance);
  const originalDateNow = Date.now.bind(Date);
  performance.now = () => (frozenClock !== null ? frozenClock : originalPerfNow());
  Date.now = () => (frozenDate !== null ? frozenDate : originalDateNow());
  globalThis.s23v01 = {
    freezeClock: () => { frozenClock = originalPerfNow(); frozenDate = originalDateNow(); return frozenClock; },
    advanceClock: (ms) => {
      if (frozenClock !== null) { frozenClock += ms; frozenDate += ms; }
      else { frozenClock = originalPerfNow() + ms; frozenDate = originalDateNow() + ms; }
      return frozenClock;
    },
    unfreezeClock: () => { frozenClock = null; frozenDate = null; },
    state: () => ({
      gameFrame,
      titleView: titleMenu?.state?.view ?? null,
      mainSelected: titleMenu?.state?.mainSelected ?? null,
      rankingOpen: rankingOverlay !== null,
      netState: rankingOverlay?.controller?.state?.netState ?? null,
      paintNetState: rankingOverlay?.controller?.paintState?.netState ?? null,
      sel: rankingOverlay?.controller?.state?.sel ?? null,
      busy: paintOwner.busy() || (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy === true),
      live: pack1InputLive(),
      clicks: globalThis.s23v01Clicks,
      activeTag: globalThis.document.activeElement?.tagName ?? null,
      activeControl: globalThis.document.activeElement?.getAttribute?.('data-control') ?? null,
    }),
  };
`;

async function toTitleMain(page) {
  await page.waitForFunction(() => globalThis.s23v01?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s23v01.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(120);
  }
  assert.fail('title did not hand off to the main menu');
}

async function selectRankingRow(page) {
  for (let guard = 0; guard < 6; guard += 1) {
    const selected = await page.evaluate(() => globalThis.s23v01.state().mainSelected);
    if (selected === 3) return;
    await page.keyboard.press(selected < 3 ? 'ArrowDown' : 'ArrowUp');
  }
  assert.equal(await page.evaluate(() => globalThis.s23v01.state().mainSelected), 3);
}

test('S23-V01: native NetMenu_KeyPressed advances 0 -> 1 -> 3 immediately without touching tPointX or Render', () => {
  for (const keyName of ['two_enter', 'two_enter_repeat', 'two_digit5']) {
    const trace = nativeTrace[keyName];
    assert.deepEqual(
      trace.steps.slice(0, 3).map(s => ({ page: s.page, sel: s.sel, tPointX: s.tPointX })),
      [
        { page: 0, sel: 0, tPointX: -1 },
        { page: 1, sel: 0, tPointX: -1 },
        { page: 3, sel: 0, tPointX: -1 },
      ],
    );
    assert.equal(trace.visits.includes('MainFrame_setTouchPoint'), false);
    assert.equal(trace.visits.includes('NetMenu_Render'), false);
    assert.equal(trace.visits.includes('NetMenu_checkTouchPoint'), false);
  }
  // Third OK on page 3 stays locked at page 3 (0x593cc -> 0x59408).
  assert.equal(nativeTrace.two_enter.steps[3].page, 3);
  // Enter -> Right -> Enter selects NO and returns immediately to MenuFrame_KeyPressed.
  assert.deepEqual(
    nativeTrace.enter_right_enter_no.steps.map(s => ({ page: s.page, sel: s.sel })),
    [
      { page: 0, sel: 0 },
      { page: 1, sel: 0 },
      { page: 1, sel: 1 },
      { page: 1, sel: 1 },
    ],
  );
  assert.equal(nativeTrace.enter_right_enter_no.visits.includes('MenuFrame_SetElementFunc'), true);
});

test('S23-V01: live browser focused network-ok confirms Enter and Space twice before the next frame', async () => {
  await followupBrowser(async (page, errors) => {
    await toTitleMain(page);
    await selectRankingRow(page);

    // First entry consumes the one-time local rank read (page 5 -> page 0).
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
      && globalThis.s23v01.state().netState === 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);

    for (const key of ['Enter', ' ']) {
      await selectRankingRow(page);
      await page.keyboard.press('5');
      await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
        && globalThis.s23v01.state().activeControl === 'network-ok');

      // Align just after a 50-ms gameFrame boundary so two physical key presses
      // arrive between consecutive frames without mocking timers.
      let burst = null;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const anchor = await page.evaluate(() => globalThis.s23v01.state().gameFrame);
        await page.waitForFunction(prev => globalThis.s23v01.state().gameFrame > prev
          && !globalThis.s23v01.state().busy, anchor);
        const before = await page.evaluate(() => globalThis.s23v01.state());
        assert.equal(before.netState, 0);
        assert.equal(before.activeTag, 'BUTTON');
        assert.equal(before.activeControl, 'network-ok');

        await page.keyboard.press(key);
        await page.keyboard.press(key);
        const afterTwo = await page.evaluate(() => globalThis.s23v01.state());
        if (afterTwo.gameFrame === before.gameFrame || attempt === 3) {
          burst = { before, afterTwo };
          break;
        }
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);
        await selectRankingRow(page);
        await page.keyboard.press('5');
        await page.waitForFunction(() => globalThis.s23v01.state().rankingOpen
          && globalThis.s23v01.state().activeControl === 'network-ok');
      }

      assert.equal(burst.afterTwo.clicks, burst.before.clicks,
        `focused ${JSON.stringify(key)} must not synthesize a default DOM button click`);
      assert.equal(burst.afterTwo.netState, 3,
        `two rapid ${JSON.stringify(key)} presses on focused network-ok must advance 0 -> 1 -> 3 immediately`);
      assert.equal(burst.afterTwo.paintNetState, 3);
      assert.equal(burst.afterTwo.activeControl, 'cancel');

      // A third focused Enter/Space on page 3 (where cancel holds focus) stays
      // locked on connecting (NetMenu_KeyPressed 0x593cc -> 0x59408).
      // Bound the pre-deadline assertion with a frozen clock so awaited browser
      // operations cannot race the approved 100ms connection timer callback.
      await page.evaluate(() => globalThis.s23v01.freezeClock());
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      await page.keyboard.press(key);
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      const afterThird = await page.evaluate(() => globalThis.s23v01.state());
      assert.equal(afterThird.rankingOpen, true);
      assert.equal(afterThird.netState, 3,
        'third focused confirm before connection deadline stays locked on connecting page 3');
      assert.equal(afterThird.clicks, burst.before.clicks);

      // Separate due-callback assertion: advancing past the 100ms deadline triggers
      // the approved connect callback to select retry page 2.
      await page.evaluate(() => globalThis.s23v01.advanceClock(150));
      await page.waitForFunction(() => !globalThis.s23v01.state().busy
        && globalThis.s23v01.state().live
        && globalThis.s23v01.state().netState === 2);
      const dueRetry = await page.evaluate(() => {
        globalThis.s23v01.unfreezeClock();
        return globalThis.s23v01.state();
      });
      assert.equal(dueRetry.netState, 2, 'due connection callback selects retry page 2');
      assert.equal(dueRetry.sel, 0);

      // Lifecycle pagehide/pageshow on retry page 2 preserves retry state.
      await page.evaluate(() => {
        globalThis.dispatchEvent(new globalThis.Event('pagehide'));
        globalThis.dispatchEvent(new globalThis.Event('pageshow'));
      });
      await page.waitForFunction(() => !globalThis.s23v01.state().busy
        && globalThis.s23v01.state().live
        && globalThis.s23v01.state().netState === 2);
      const retry = await page.evaluate(() => globalThis.s23v01.state());
      assert.equal(retry.netState, 2);
      assert.equal(retry.sel, 0);

      // Tab focus on network-opt-1 while sel===0 still confirms sel===0 via pressKey.
      await page.evaluate(() => {
        globalThis.document.querySelector('[data-control="network-opt-1"]')?.focus();
      });
      assert.equal(await page.evaluate(() => globalThis.s23v01.state().activeControl), 'network-opt-1');
      await page.evaluate(() => globalThis.s23v01.freezeClock());
      await page.keyboard.press(key);
      await page.waitForFunction(() => !globalThis.s23v01.state().busy);
      const reconnected = await page.evaluate(() => {
        const state = globalThis.s23v01.state();
        globalThis.s23v01.unfreezeClock();
        return state;
      });
      assert.equal(reconnected.netState, 3, 'Tab focus on NO must not turn OK into a touch on NO');
      assert.equal(reconnected.clicks, burst.before.clicks);

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !globalThis.s23v01.state().rankingOpen);
    }

    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});

function appRankingKeyHarness(packId = 1) {
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
  const tracks = [];
  const chrome = [];
  const overlay = {
    controller,
    layer,
    token: 7,
    painted: false,
    mount: null,
  };
  overlay.mount = mountNativeNetworkMenu(doc, layer, controller, {
    isSuspended: () => context.rankingOverlay !== overlay,
  });
  const first = button(overlay.mount.element, 'network-ok');
  first.focus();

  const context = vm.createContext({
    document: doc,
    GAME_PACK: { id: packId },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    splash: null,
    session: null,
    lastSnap: null,
    request: 7,
    lastPanelSig: 'sig',
    gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent,
    rankingKeyForEvent,
    isNativeActivatableTarget,
    isEditingTarget,
    isPhoneKeyEvent,
    unlockAudio() {},
    toggleSoundMuted: () => chrome.push('sound'),
    toggleFullscreen: () => chrome.push('fullscreen'),
    rankingOverlay: overlay,
    exitOverlay: null,
    secondary: null,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    ensureTrack: (...args) => tracks.push(args),
    paintRankingOverlay() {},
    refreshTitleMount() {},
    syncChrome() {},
    syncTitleDestinationMusic() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    handleTitleIntent() { return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'routeRankingKey', 'dispatchTitleKey']);
  const handleKeyDown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);

  const dispatchDocKey = (init) => {
    const event = {
      key: 'Enter',
      code: 'Enter',
      target: doc.activeElement,
      cancelable: true,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      isComposing: false,
      defaultPrevented: false,
      repeat: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      ...init,
    };
    handleKeyDown(event);
    return event;
  };

  return { doc, layer, controller, overlay, context, tracks, chrome, dispatchDocKey };
}

test('S23-V01: app keydown route and mount handler share the Pack-1 focused-button policy while preserving pointer/assistive clicks and Packs 2-6', () => {
  // 1. Direct app.js document keydown route with focused ranking controls (including repeats & Space).
  {
    const h = appRankingKeyHarness(1);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'network-ok'));

    // Outside chrome button keeps its own browser activation when focused.
    const chromeButton = h.doc.createElement('button');
    chromeButton.focus();
    const chromeEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: chromeButton });
    assert.equal(chromeEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);

    // Detached ranking button stays inert.
    const detached = h.doc.createElement('button');
    detached.isConnected = false;
    const detachedEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: detached, activeElement: detached });
    assert.equal(detachedEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);

    // Focused network-ok routes Enter and repeated Space directly through routeRankingKey -> pressKey('ok').
    button(h.overlay.mount.element, 'network-ok').focus();
    const first = h.dispatchDocKey({ key: 'Enter', code: 'Enter' });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 1);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'network-opt-0'));

    const second = h.dispatchDocKey({ key: ' ', code: 'Space', repeat: true });
    assert.equal(second.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 3);
    assert.equal(h.doc.activeElement, button(h.overlay.mount.element, 'cancel'));

    // Selecting NO on page 1 and confirming via focused button immediately returns to main with bgm:8.
    const hReturn = appRankingKeyHarness(1);
    hReturn.dispatchDocKey({ key: 'Enter', code: 'Enter' });
    hReturn.dispatchDocKey({ key: 'ArrowRight', code: 'ArrowRight' });
    assert.equal(hReturn.controller.state.sel, 1);
    assert.equal(hReturn.doc.activeElement, button(hReturn.overlay.mount.element, 'network-opt-1'));
    const confirmNo = hReturn.dispatchDocKey({ key: ' ', code: 'Space' });
    assert.equal(confirmNo.defaultPrevented, true);
    assert.equal(hReturn.context.rankingOverlay, null);
    assert.equal(hReturn.tracks.length, 1);
    assert.equal(hReturn.tracks[0][0], 'bgm:8');
  }

  // 2. Mounted stage handler: Pack 1 focused Enter/Space uses pressKey; pointer & assistive click keep deferTouch.
  {
    const doc = menuDocument();
    const layer = doc.createElement('div');
    const c = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    const mounted = mountNativeNetworkMenu(doc, layer, c);
    const okBtn = button(mounted.element, 'network-ok');
    okBtn.focus();

    // Assistive semantic click (detail === 0, no keydown) preserves deferred touch latch.
    okBtn.fire('click', { detail: 0 });
    assert.equal(c.state.netState, 0, 'semantic assistive click stays on the deferred touch path');
    assert.equal(c.paintState.netState, 1);
    c.commitPaint(c.paintIdentity());
    assert.equal(c.state.netState, 1);
    mounted.refresh();

    // Physical Space on focused network-opt-0 prevents default click and confirms immediately.
    const opt0 = button(mounted.element, 'network-opt-0');
    opt0.focus();
    const keyEv = opt0.fire('keydown', { key: ' ', code: 'Space', repeat: true });
    assert.equal(keyEv.defaultPrevented, true);
    assert.equal(c.state.netState, 3);
    mounted.unmount();
  }

  // 3. Packs 2-6 keep their existing focused-button click activation unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = appRankingKeyHarness(packId);
    const okBtn = button(h.overlay.mount.element, 'network-ok');
    okBtn.focus();
    const stageEv = okBtn.fire('keydown', { key: 'Enter', code: 'Enter' });
    assert.equal(stageEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);
    const docEv = h.dispatchDocKey({ key: 'Enter', code: 'Enter', target: okBtn });
    assert.equal(docEv.defaultPrevented, false);
    assert.equal(h.controller.state.netState, 0);
    h.overlay.mount.unmount();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
