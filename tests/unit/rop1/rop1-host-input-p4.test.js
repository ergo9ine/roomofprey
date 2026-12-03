// Consolidated unit suite (15 source files): tests/unit/rop1/rop1-host-input-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { CHOICE_SOFTKEY_ZONE, choiceRequestFor, isChoiceSoftkeyPoint, isSkipSoftkeyPoint, isUnconfirmedChoiceSnapshot, SKIP_SOFTKEY_ZONE } from '../../../src/game/native-choice-host.js';
import { cycleUseItem, inspectAt, isRoomIdle, resetUseActor } from '../../../src/game/player-actions.js';
import * as registry from '../../../src/game/registry.js';
import { GameSession } from '../../../src/game/vm.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { hitTestHudBottom, HUD_HIT_RANGES, HUD_TOUCH_Y0, HUD_TOUCH_Y1, ROP2_HUD_DESCRIPTOR, ROP2_HUD_EVENT_ZONES } from '../../../src/render/native-hud.js';
import { dialogueLayout, exactIconAdvances } from '../../../src/render/scene.js';
import * as textModule from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { bgmAudio, loadManifest } from '../../../src/resources/assets.js';
import { getKeywordDsc, loadCatalogs } from '../../../src/resources/catalogs.js';
import { INITIAL_BG_RESOLUTION } from '../../../src/resources/maps.js';
import { createProfile, PROFILE_KEY, storeProfile } from '../../../src/storage/profile.js';
import { RUN_SLOT, slotKey } from '../../../src/storage/saves.js';
import { createBusyFrame } from '../../../src/ui/busy-frame.js';
import { frameErrorText } from '../../../src/ui/frame-shell.js';
import { createNativeChoice, pointInRowInclusive } from '../../../src/ui/native-choice.js';
import { createNativeMenu, resolveMenuAction } from '../../../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import * as quick from '../../../src/ui/native-quicksave.js';
import { advanceOwner, createKeywordDetail, createMenuOwner, createOptionsMenu, OPTION_FPS, optionsKey, optionsTouch, restampState } from '../../../src/ui/native-secondary-menu.js';
import { SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/ui/native-startup-splash.js';
import { createNativeTitleMenu, isEditingTarget, isNativeActivatableTarget, keyForEvent, mountNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../../../src/ui/native-title-transaction.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { exprSource, fnSource, installHostInputState, listenerSource, loadExpressions, loadFunctions, pointer } from '../../helpers/host-input-source.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { hostContext, settle as __imp_2_settle } from '../../helpers/s07-host.js';
import { parse as __imp_0_parse } from 'acorn';
import { parse as __imp_1_parse } from 'espree';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop1-s15-03-camera-tap-drop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-03-camera-tap-drop", async () => {
// S15-03: a room key pressed and released while the camera pans does nothing
// in the APK, while a key still held at the end of the pan is processed.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyPressed 0x3dc44 stores the key only while _iKeyCode holds
//   -9999 (0x3dc70..0x3dc80 -> 0x3dc8c).
// - GameFrame_KeyProcess 0x3d784 checks the camera state at 0x3d7ac
//   (getCameraState 0x4e60c), 0x3d7b0, and returns at 0x3d7b4 while it is
//   nonzero, leaving the stored key in place. Every command arm (0x3d7cc CLR,
//   0x3d990 OK, 0x3d8f4 menu, 0x3da00 minimap, 0x3da18 quicksave, 0x3da40
//   key 1, 0x3da58 key 3) is below that gate.
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 unconditionally at
//   0x3d038..0x3d048 and 0x3d054..0x3d064, so a key released during the pan
//   is gone before the first Process that could accept it.
// Approved ROP1-B90 keeps only a press whose key-up arrives before ANY Process
// has seen it; S05-01: even that latched press dies in the first camera-gated
// Process, because GameFrame_KeyReleased 0x3cfe4 already stored -9999.

const EVENTS = {
  quicksave: { key: '0', code: 'Digit0' },
  cancel: { key: 'Escape', code: 'Escape' },
  confirm: { key: 'Enter', code: 'Enter' },
  chars: { key: '7', code: 'Digit7' },
  keywords: { key: '9', code: 'Digit9' },
  'cursor-reset': { key: '1', code: 'Digit1' },
  'cycle-item': { key: '3', code: 'Digit3' },
  minimap: { key: '*', code: 'NumpadMultiply' },
};

const ACTIONS = Object.keys(EVENTS);

function host() {
  const h = makeS05Host({ hud: true });
  // Real pack-1 quicksave admission (the harness default stubs it out).
  loadFunctions(h.c, ['requestQuickSave', 'pendingQuickSaveIsCurrent',
    'processQuickSaveOpen', 'quickSaveOwnsInput']);
  const effects = { resets: 0, cycles: 0, opens: 0, writes: 0 };
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const realOpen = h.c.processQuickSaveOpen;
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.processQuickSaveOpen = (...args) => { effects.opens += 1; return realOpen(...args); };
  h.c.saveGame = () => { effects.writes += 1; };
  return { ...h, effects };
}

/** Drive the real key-down owner the keydown switch reaches for `action`. */
function press(h, action) {
  switch (action) {
    case 'quicksave': h.c.requestQuickSave({ keyboard: true }); break;
    case 'cancel': assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true); break;
    case 'confirm': h.c.advanceInput(-5); break;
    case 'chars': assert.equal(h.c.openReferenceShortcut('chars', { keyboard: true }), true); break;
    case 'keywords': assert.equal(h.c.openReferenceShortcut('keywords', { keyboard: true }), true); break;
    case 'cursor-reset': h.c.resetActorAction(); break;
    case 'cycle-item': h.c.cycleItemAction(); break;
    case 'minimap': h.c.toggleMinimap({ keyboard: true }); break;
    default: assert.fail(`no press route for ${action}`);
  }
  assert.notEqual(h.session.nativeCursorInput?.key, null, `${action} occupies the native key slot`);
}

/** True when `action` produced its native effect after the pan. */
function acted(h, action) {
  switch (action) {
    case 'quicksave': return h.c.quickSaveState !== null || h.effects.opens > 0 || h.effects.writes > 0;
    case 'cancel': case 'chars': case 'keywords': return h.menu.isOpen();
    case 'confirm': return h.session.nativeCursorInput.confirmation !== null;
    case 'cursor-reset': return h.effects.resets > 0;
    case 'cycle-item': return h.effects.cycles > 0;
    case 'minimap': return h.minimapOpen.value === true;
    default: return false;
  }
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

for (const action of ACTIONS) {
  test(`S15-03 ${action} tapped during the camera pan is dropped like the APK`, () => {
    const h = host();
    assert.notEqual(h.reserve(), null);
    const before = h.session.snapshot().cursor;
    press(h, action);
    h.step(); // GameFrame_KeyProcess returns at 0x3d7b4, having seen the key
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    assert.notEqual(h.session.nativeCursorInput.key, null, 'the gated Process left the key in the slot');
    h.c.releaseNativeRoomKey(action, EVENTS[action]);
    assert.equal(h.session.nativeCursorInput.key, null,
      'KeyReleased 0x3d038..0x3d048 clears a key the gated Process has seen');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
    finishPan(h);
    assert.equal(acted(h, action), false, `the released ${action} tap does nothing after the pan`);
    if (action === 'confirm' || action === 'cancel' || action === 'chars' || action === 'keywords') {
      assert.deepEqual(h.session.snapshot().cursor, before, 'no cursor step is replayed');
    }
  });

  test(`S15-03 ${action} held through the camera pan is processed when it ends`, () => {
    const h = host();
    assert.notEqual(h.reserve(), null);
    press(h, action);
    h.step();
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    assert.notEqual(h.session.nativeCursorInput.key, null, 'a held key stays in the slot');
    finishPan(h);
    assert.equal(acted(h, action), true, `the held ${action} key acts after the pan`);
  });
}

test('S05-01 a tap released before any camera-gated Process is dropped by that Process', () => {
  const h = host();
  assert.notEqual(h.reserve(), null);
  press(h, 'cancel');
  h.c.releaseNativeRoomKey('cancel', EVENTS.cancel);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'no Process has seen this press, so the sub-frame tap is still latched');
  h.step(); // the first Process runs and returns at the camera gate
  assert.equal(h.session.nativeCursorInput.key, null,
    'KeyReleased 0x3cfe4 already stored -9999, so the gate Process drops the latch');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  finishPan(h);
  assert.equal(h.menu.isOpen(), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-quicksave-alias-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-quicksave-alias-keys", async () => {
// S15-V01: QuikSave_KeyPressed 0x5b73c..0x5b754 dismisses save step 1 for
// any key that reaches the guest. MainActivity.toWipiKey (classes.dex
// code_off 0x3d634) returns 0 for KEYCODE_I/T/C/M/F (37/48/31/41/34), and
// dispatchKeyEvent 0x3d574 insn 0x19 (if-eqz) sends those to super instead
// of queueKey. This drives the production document keydown listener.

function host({ pack = 1 } = {}) {
  const acks = [];
  const chrome = [];
  const c = vm.createContext({
    ...quick,
    GAME_PACK: { id: pack },
    document: { activeElement: null },
    session: { gamePack: { id: pack }, snapshot: () => ({ error: null, wait: null, mapId: 1 }) },
    lastSnap: { error: null, wait: null, mapId: 1 },
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    request: 7, gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ noticeKind: null }) },
    minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    quickSaveState: { phase: quick.QUICKSAVE_PHASE_DONE, nativePack1: pack === 1 },
    frameErrorOwnsGameplay: () => false, keyContextAllows: () => true, isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    ackQuickSave: () => { acks.push('quicksave'); c.quickSaveState = null; return true; },
    unlockAudio() {}, toggleSoundMuted() { chrome.push('sound'); },
    toggleFullscreen() { chrome.push('fullscreen'); },
    lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'quickSaveOwnsInput', 'quickSavePhase']
    .map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, c);
  return {
    c, acks, chrome,
    send(key, code, extras = {}) {
      const event = {
        key, code, repeat: false, target: { tagName: 'BODY' }, cancelable: true,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        ...extras,
      };
      keydown(event);
      return event;
    },
  };
}

test('S15-V01 DONE quicksave ignores browser-only aliases and keeps phone keys', () => {
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['q', 'KeyQ']]) {
    const h = host();
    h.send(key, code);
    assert.deepEqual(h.acks, [], `${key} must not acknowledge`);
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, `${key} leaves the popup`);
    assert.deepEqual(h.chrome, []);
  }
  const mute = host();
  mute.send('m', 'KeyM');
  assert.deepEqual(mute.acks, [], 'M does not acknowledge');
  assert.equal(mute.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, 'M leaves the popup');
  assert.deepEqual(mute.chrome, ['sound'], 'M still toggles mute');
  const full = host();
  full.send('f', 'KeyF');
  assert.deepEqual(full.acks, [], 'F does not acknowledge');
  assert.equal(full.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, 'F leaves the popup');
  assert.deepEqual(full.chrome, ['fullscreen'], 'F still toggles fullscreen');
  for (const [key, code] of [['Enter', 'Enter'], ['Escape', 'Escape'], ['ArrowDown', 'ArrowDown'],
    ['5', 'Digit5'], ['#', 'Digit3']]) {
    const h = host();
    h.send(key, code);
    assert.deepEqual(h.acks, ['quicksave'], `${key} acknowledges once`);
    assert.equal(h.c.quickSaveState, null, `${key} closes the popup`);
  }
});

test('S15-V01 packs 2-6 still acknowledge a mapped alias on the DONE popup', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host({ pack });
    h.send('i', 'KeyI');
    assert.deepEqual(h.acks, ['quicksave'], `pack ${pack} keeps the alias ack`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-title-dismiss-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-title-dismiss-gate", async () => {
/** S15-V01 round 2: the B10 dismiss report is modal on the title.
 *
 * Native OptionMenu_SaveFile (0x5b0bc, UM_FileWrite at 0x5b140) ignores the
 * write result and closes; Approved ROP1-B10 keeps the RAM options and reports
 * once after the close. secondaryOptionsCommit reports that kept-RAM failure in
 * the frame (dismiss-only), but on the title nothing gated input beneath the
 * report: ArrowDown moved the main-menu cursor, Enter opened Options, and a
 * rim tap drove the title. This drives the real secondaryOptionsCommit,
 * showFrameError, dispatchTitleKey/dispatchTitleTouch, routeCanvasPointer and
 * the real document keydown owner: while the dismiss report is visible the
 * title state and secondary are unchanged, and OK closes the report.
 *
 * Reachability: open Options from the title main menu and close it while
 * localStorage.setItem throws.
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focused: false,
    focus() { this.focused = true; },
    click() { this.listeners.click?.(); },
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

const HOST_NAMES = ['sanitizeOptionValues', 'applyOptionsLive', 'setGameFps', 'unionEndingBytes',
  'commitOptionsTransaction', 'secondaryOptionsCommit',
  'showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership', 'frameErrorResaveDecision',
  'dispatchTitleKey', 'dispatchTitleTouch', 'routeCanvasPointer',
  'keyActionFor', 'isEditableKeyTarget', 'hostKeyDeliveryAllowed', 'pack1InputLive'];

function fixture() {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0] }));
  const live = createProfile({ options: [...saved.options] });
  const events = [];
  const dom = frameErrorDocument();
  const paints = [];
  const intents = [];
  const titleMenu = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 0 });
  titleMenu.skipTitleGate();
  const c = hostContext(HOST_NAMES, {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, profile: saved, localStorage: storage, storeProfile,
    session: { getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: (value) => { c.volume = value; } },
    setBgmEnabled: (on) => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: 'title', muted: false, appHidden: false, paused: false, halt: null,
    secondary: { kind: 'options', phase: 'nogame', returnTo: { type: 'title-main' },
      leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } },
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    openSecondary: () => events.push('reopen-quit'),
    titleMenu,
    handleTitleIntent: (intent) => { intents.push(intent); return null; },
    refreshTitleMount: () => {}, syncTitleDestinationMusic: () => {},
    nativeMenu: { isOpen: () => false }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => paints.push('menu'),
    requestTitlePaint: () => paints.push('title'), unlockAudio: () => events.push('title-bgm'),
    notify: (message) => events.push(message),
    lastPanelSig: null, bgmEnabled: true,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: () => paints.push('game'),
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick: () => {},
    backGestureInstalled: false, backGestureScreen: null,
    pack1Gesture: { pointerDown: () => ({ flushed: [], admitted: true }) }, mg: null,
    rankingOverlay: null, exitOverlay: null,
    secondaryTouchAt: () => { events.push('secondary-touch'); },
    enterGame: () => { events.push('enter-game'); },
    terminalOwnsCanvas: () => false, terminalCredits: null,
    quickSaveOwnsInput: () => false, quickSavePhase: () => 0, quickSaveTouchDecision: () => 'ignore',
    quickSaveState: {}, isQuickSaveAckReady: () => false, ackQuickSave: () => {},
    minimapController: { isOpen: () => false }, isMinimapCancelPoint: () => false,
    queueOverviewMenuPoint: () => false, queueItemMenuPoint: () => false, queueCharSelPoint: () => false,
    handleNativeMenuPointer: () => {}, transferDraft: null,
    focusPanelButton: () => {}, panelTransfer: null,
    isRoomIdle: () => false, eventZoneTapDecision: () => null,
    isNativeActivatableTarget, isEditingTarget, keyForEvent, isPhoneKeyEvent,
    splash: null, splashRawKeyRoute: () => null, splashKeyDecision: () => 'consume',
    toggleSoundMuted: () => events.push('sound'), toggleFullscreen: () => events.push('fullscreen'),
    ensureSecondaryLayer: () => null, ensureNativeMenuLayer: () => null,
    deleteNoticeBodyKeyRoute: () => null,
    menuAcquireQueue: [], isAcquisitionConfirmEvent: () => false, ackMenuAcquire: () => {},
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false, dismissPopupOfType: () => {},
    combineInstructionHashKeyRoute: () => null, handleMenuEffect: () => {},
    hasTypedTerminalPending: () => false, shouldInterceptGameAction: () => false,
    quickSaveHashKeyRoute: () => 'consume', routeRankingKey: () => {},
    choiceOwner: null,
  });
  storage.setItem = () => { throw Error('quota'); };
  return { c, live, events, storage, dom, paints, titleMenu, intents };
}

function keydownOwner(c) {
  const script = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);
  return script.runInContext(c);
}
test('S15-V01 round 2: failed title option write shows a period-terminated dismiss report and focuses Continue', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다\./);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.cont.focused, true, 'Continue is focused even from the page body');
});

test('S15-V01 round 2: title keys, touches and canvas taps beneath the dismiss report stay inert', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.isFrameErrorVisible(), true);
  const before = JSON.stringify(h.titleMenu.state);
  h.c.dispatchTitleKey('down');
  h.c.dispatchTitleKey('ok');
  h.c.dispatchTitleTouch(120, 150);
  h.c.routeCanvasPointer({ x: 120, y: 150 }, { preventDefault() {}, rop1GestureOutcome: { admitted: true } });
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'titleMenu.state is unchanged beneath the report');
  assert.equal(h.c.secondary, null, 'secondary is unchanged beneath the report');
  assert.equal(h.intents.length, 0, 'no title intent fires beneath the report');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the report stays up');
});

test('S15-V01 round 2: real keydown consumes title input beneath the report and OK/Escape closes it', () => {
  const h = fixture();
  h.c.secondaryOptionsCommit('ok');
  const keydown = keydownOwner(h.c);
  const before = JSON.stringify(h.titleMenu.state);
  keydown(keyEvent('ArrowDown', 'ArrowDown'));
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'ArrowDown does not move the title cursor');
  assert.equal(h.c.secondary, null, 'secondary is unchanged');
  assert.equal(h.c.isFrameErrorVisible(), true, 'ArrowDown stays inert and leaves the report up');
  // S15-V02: Escape (CLR) chooses Continue and closes the dismiss report.
  keydown(keyEvent('Escape', 'Escape'));
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'Escape does not move the title cursor');
  assert.equal(h.c.isFrameErrorVisible(), false, 'Escape activates Continue and closes the report');
  // Reopen for the Enter check.
  h.c.secondaryOptionsCommit = () => {};
  // The report is closed; Enter now does nothing on the title behind a closed panel.
  // Re-show to verify Enter also closes.
  h.c.secondary = { kind: 'options', phase: 'nogame', returnTo: { type: 'title-main' }, leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } };
  h.c.storage = h.storage;
  h.c.localStorage = h.storage;
  h.storage.setItem = () => { throw Error('quota'); };
  // Second dismiss
  const h2 = fixture();
  h2.c.secondaryOptionsCommit('ok');
  const keydown2 = keydownOwner(h2.c);
  const before2 = JSON.stringify(h2.titleMenu.state);
  keydown2(keyEvent('Enter', 'Enter'));
  assert.equal(h2.c.isFrameErrorVisible(), false, 'Enter activates Continue and closes the report');
  assert.equal(JSON.stringify(h2.titleMenu.state), before2, 'Enter does not also confirm the title beneath');
  assert.equal(h2.c.screen, 'title', 'dismiss stays on the title');
  assert.deepEqual(Array.from(h2.c.profile.options), [0, 1, 1, 4, 1], 'the kept-RAM options stay active');
});

function keyEvent(key, code) {
  return { type: 'keydown', key, code, target: { tagName: 'BODY', isConnected: true, disabled: false },
    cancelable: true, repeat: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v02-quitsave-alias-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-quitsave-alias-keys", async () => {
// S15-V02: QuitMenu_KeyPressed 0x5bc08 calls QuitMenu_KeyPressForSave
// 0x5ba1c first. At save step 1 (0x5ba34 cmp #1, beq 0x5ba50) it calls
// QuitMenu_Select(1) 0x5b958, which at 0x5b9fc..0x5ba08 runs
// keyPressPopupMsg(-5) and stores step 0. The key value is never read.
// MainActivity.toWipiKey 0x3d634 returns 0 for I/T/C, so those aliases
// never reach the guest. This drives the production document keydown
// listener and the real notebook confirm().

function host({ pack = 1 } = {}) {
  const menu = createNativeMenu({
    isPack1: () => pack === 1,
    getSnapshot: () => ({ inventory: [] }),
  });
  menu.open(4);
  menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  const chrome = [];
  const effects = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    document: { activeElement: null },
    session: { gamePack: { id: pack }, snapshot: () => ({ error: null, wait: null, mapId: 1 }) },
    lastSnap: { error: null, wait: null, mapId: 1 },
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    request: 7,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: menu, minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    quickSaveState: null,
    frameErrorOwnsGameplay: () => false, isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    handleMenuEffect: effect => effects.push(effect?.effect ?? null),
    unlockAudio() {}, toggleSoundMuted() { chrome.push('sound'); },
    toggleFullscreen() { chrome.push('fullscreen'); },
    lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'isAcquisitionConfirmEvent',
    'quickSaveOwnsInput', 'quickSavePhase', 'combineInstructionHashKeyRoute',
    'itemNoticeKeyDecision'].map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, c);
  return {
    c, menu, chrome, effects,
    send(key, code) {
      keydown({
        key, code, repeat: false, target: { tagName: 'BODY' }, cancelable: true,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
      });
    },
  };
}

test('S15-V02 quit save-done ignores browser-only aliases and keeps phone keys', () => {
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['q', 'KeyQ']]) {
    const h = host();
    h.send(key, code);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done', `${key} leaves the notice`);
    assert.deepEqual(h.effects, [], `${key} does not confirm`);
    assert.deepEqual(h.chrome, []);
  }
  const mute = host();
  mute.send('m', 'KeyM');
  assert.equal(mute.menu.snapshot().noticeKind, 'save-done', 'M leaves the notice');
  assert.deepEqual(mute.chrome, ['sound']);
  const full = host();
  full.send('f', 'KeyF');
  assert.equal(full.menu.snapshot().noticeKind, 'save-done', 'F leaves the notice');
  assert.deepEqual(full.chrome, ['fullscreen']);
  for (const [key, code] of [['Enter', 'Enter'], ['Escape', 'Escape'], ['ArrowDown', 'ArrowDown'],
    ['5', 'Digit5'], ['#', 'Digit3']]) {
    const h = host();
    h.send(key, code);
    assert.equal(h.menu.snapshot().noticeKind, null, `${key} dismisses the notice`);
    assert.deepEqual(h.effects, ['dismiss-notice'], `${key} confirms once`);
  }
});

test('S15-V02 packs 2-6 still dismiss save-done on a mapped alias', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host({ pack });
    h.send('i', 'KeyI');
    assert.equal(h.menu.snapshot().noticeKind, null, `pack ${pack} keeps the alias ack`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v02-title-dismiss-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-title-dismiss-gate", async () => {
/** S15-V02 round 2: the B56 dismiss report is modal on the title.
 *
 * Native GameData_LoadGame (0x3bcdc, UM_FileRead 0x5e60c at 0x3bd00, blt
 * 0x3bd08 to 0x3be20 storing map 105) falls back to the opening on a failed
 * read. Approved ROP1-B56 refuses that fallback and keeps the Continue
 * confirmation for a retry, reported once in the frame (dismiss-only). On the
 * title the report was not modal: Enter retried beneath it, a successful
 * retry loaded beneath a stale panel, and a rim tap cancelled the
 * confirmation. This drives the real titleContinueFlow, showFrameError, the
 * real document keydown owner, routeCanvasPointer, dispatchTitleTouch and
 * loadFromSlot: while the report is visible no read, title move or cancel
 * happens; closing then retrying loads with the panel hidden; a stale
 * dismiss retires on a successful load; a reload-mode error leaves title
 * focus alone.
 *
 * Reachability: a title screen with a saved checkpoint, then Continue while
 * localStorage.getItem throws.
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focused: false,
    focus() { this.focused = true; },
    click() { this.listeners.click?.(); },
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument(active = null) {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false, contains: (node) => node === active };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: active,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

const HOST_NAMES = ['nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue',
  'processNativeTitleContinue', 'titleContinueFlow', 'loadFromSlot',
  'showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
  'syncFrameErrorOwnership', 'frameErrorResaveDecision',
  'dispatchTitleKey', 'dispatchTitleTouch', 'routeCanvasPointer',
  'keyActionFor', 'isEditableKeyTarget', 'hostKeyDeliveryAllowed', 'pack1InputLive'];

function memoryStorage() {
  const data = new Map();
  return {
    data,
    reads: 0,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function fixture({ throwRead = true } = {}) {
  const storage = memoryStorage();
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
  const titleMenu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: { mapTitle: 'fixture title', playtime: '', route: 0 },
    endings: [], createdAt: 0, now: () => 0 });
  titleMenu.skipTitleGate();
  // Step to the Continue confirmation (confirm view, fresh choice).
  titleMenu.pressKey('ok'); titleMenu.pressKey('ok'); titleMenu.pressKey('ok');
  assert.equal(titleMenu.state.view, 'confirm', 'fixture starts on the Continue confirmation');
  const loadedSession = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17, clearCount: 1 }) };
  const state = {
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'title',
    request: 1,
    halt: null,
    session: previousRun,
    titleCheckpoint: checkpoint,
    titleMenu,
    pendingNativeTitleContinue: null,
    titlePaintBusy: false,
    paintOwner: { busy: () => false },
    renderer: { invalidate() {} },
    refreshTitleMount() {},
    localStorage: storage,
    fingerprint: undefined,
    decideCheckpointContinue,
    decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false,
    currentProfile: () => createProfile(),
    loadGame: () => { throw new Error('unreadable: SecurityError'); },
    nativeUseDataForSession: () => [0, 0, 0],
    mapsJsonRaw: { records: [] }, spritesJsonRaw: { records: [] }, imageDimensions: {},
    characterData: null,
    swapSession: (next) => { state.session = next; },
    gameTouchClock: () => 123456,
    enterGame: async (route) => { openings.push(route); },
    buildTitleMenu: () => {},
    notify: (text) => notices.push(String(text)),
    lastTick: 50,
    TITLE_CADENCE_MS: 50,
    nextTickAnchor: (_last, now) => now,
    lastPlaytimeTick: 12345,
    playtimeMs: 98765,
    timerRun: { running: false, remainingMs: 4567 },
    timerExpired: false,
    lastSnap: null,
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    requestTitlePaint: () => {},
    renderGame: () => {},
    requestMenuPaint: () => {},
    unlockAudio: () => {},
    syncChrome: () => {},
    lastPanelSig: null,
    titleBtn: { hidden: true }, startBtn: { hidden: false }, newcycleBtn: { hidden: false }, pauseBtn: { hidden: true },
    retainedNativePlaytimeAnchor: 0, retainedLiveRoute: 0,
    gameStep: () => undefined,
    minigameTimerStrip: () => null, mgTimerStripTask: null,
    handleTitleIntent: () => null,
    syncTitleDestinationMusic: () => {},
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick: () => {},
    backGestureInstalled: false, backGestureScreen: null,
    pack1Gesture: { pointerDown: () => ({ flushed: [], admitted: true }) }, mg: null,
    rankingOverlay: null, exitOverlay: null,
    secondaryTouchAt: () => {}, secondary: null,
    terminalOwnsCanvas: () => false, terminalCredits: null,
    quickSavePhase: () => 0, quickSaveTouchDecision: () => 'ignore',
    quickSaveState: {}, isQuickSaveAckReady: () => false, ackQuickSave: () => {},
    minimapController: { isOpen: () => false }, isMinimapCancelPoint: () => false,
    queueOverviewMenuPoint: () => false, queueItemMenuPoint: () => false, queueCharSelPoint: () => false,
    handleNativeMenuPointer: () => {}, transferDraft: null,
    focusPanelButton: () => {}, panelTransfer: null,
    isRoomIdle: () => false, eventZoneTapDecision: () => null,
    isNativeActivatableTarget, isEditingTarget, keyForEvent, isPhoneKeyEvent,
    splash: null, splashRawKeyRoute: () => null, splashKeyDecision: () => 'consume',
    toggleSoundMuted: () => {}, toggleFullscreen: () => {},
    ensureSecondaryLayer: () => null, ensureNativeMenuLayer: () => null,
    deleteNoticeBodyKeyRoute: () => null,
    menuAcquireQueue: [], isAcquisitionConfirmEvent: () => false, ackMenuAcquire: () => {},
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false, dismissPopupOfType: () => {},
    combineInstructionHashKeyRoute: () => null, handleMenuEffect: () => {},
    hasTypedTerminalPending: () => false, shouldInterceptGameAction: () => false,
    quickSaveHashKeyRoute: () => 'consume', routeRankingKey: () => {},
    choiceOwner: null, appHidden: false, paused: false,
  };
  const goodRead = storage.getItem.bind(storage);
  const c = hostContext(HOST_NAMES, state);
  if (throwRead) {
    storage.getItem = () => { storage.reads++; throw new Error('read denied'); };
  } else {
    storage.getItem = (key) => { storage.reads++; return goodRead(key); };
  }
  return { c, state, storage, notices, openings, dom, checkpoint, previousRun, titleMenu, loadedSession, goodRead };
}

function keydownOwner(c) {
  const script = new vm.Script(`(${listenerSource('keydown', 'ackFocusedItemNoticeEnter')})`);
  return script.runInContext(c);
}
test('S15-V02 round 2: Enter, arrows, Escape and a rim tap beneath the dismiss report do not retry or cancel', async () => {
  const h = fixture();
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B56 reason is visible');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.state.screen, 'title');
  const reads = h.storage.reads;
  const before = JSON.stringify(h.titleMenu.state);
  const keydown = keydownOwner(h.c);
  keydown(keyEvent('ArrowDown', 'ArrowDown'));
  keydown(keyEvent('Escape', 'Escape'));
  keydown(keyEvent('Enter', 'Enter'));
  assert.equal(h.storage.reads, reads, 'no hidden Continue retry runs beneath the report');
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'titleMenu.state is unchanged beneath the report');
  assert.equal(h.c.isFrameErrorVisible(), false, 'Enter closes the report via Continue');
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'closing does not cancel the confirmation');
  // Rim tap on the cancel zone stays inert while the report is visible.
  h.c.showFrameError('불러오기 실패: unreadable: read denied 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.c.dispatchTitleTouch(220, 397);
  h.c.routeCanvasPointer({ x: 220, y: 397 }, { preventDefault() {}, rop1GestureOutcome: { admitted: true } });
  assert.equal(JSON.stringify(h.titleMenu.state), before, 'the rim tap leaves the Continue confirmation in place');
  assert.equal(h.state.screen, 'title');
});

test('S15-V02 round 2: closing then retrying loads the save with the panel hidden', async () => {
  const h = fixture();
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.titleMenu.state.view, 'confirm', 'closing returns to the Continue confirmation');
  // Reads now succeed; the retry reserves and the deferred load commits.
  h.storage.getItem = h.goodRead;
  h.state.loadGame = () => ({ session: h.loadedSession, timerRemainingMs: 0, playtimeMs: 7890, mapTitle: 'fixture title', routeFlag: 0, mapId: 17, fallback: false });
  await h.c.titleContinueFlow();
  assert.ok(h.state.pendingNativeTitleContinue, 'the retry reserves the same checkpoint');
  h.c.processNativeTitleContinue(100);
  assert.equal(h.state.screen, 'game', 'the save loads');
  assert.equal(h.state.session, h.loadedSession);
  assert.equal(h.c.isFrameErrorVisible(), false, 'no stale failure panel covers the loaded game');
});

test('S15-V02 round 2: a stale dismiss retires when a load commits', () => {
  const h = fixture({ throwRead: false });
  h.c.showFrameError('불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(h.c.isFrameErrorVisible(), true);
  h.state.loadGame = () => ({ session: h.loadedSession, timerRemainingMs: 0, playtimeMs: 7890, mapTitle: 'fixture title', routeFlag: 0, mapId: 17, fallback: false });
  h.c.loadFromSlot(RUN_SLOT);
  assert.equal(h.state.screen, 'game', 'the load commits');
  assert.equal(h.c.isFrameErrorVisible(), false, 'the stale dismiss is retired');
});

test('S15-V02 round 2: a reload-mode error leaves title focus alone', () => {
  const active = { tagName: 'BUTTON' };
  const dom = frameErrorDocument(active);
  const c = hostContext(['showFrameError', 'hideFrameError', 'isFrameErrorVisible', 'frameErrorOwnsGameplay',
    'syncFrameErrorOwnership', 'frameErrorResaveDecision'], {
    document: dom.document, frameWrap: dom.frameWrap, frameErrorText, GAME_PACK: { id: 1 },
    screen: 'title', request: 1, session: {}, gate: { isCurrent: () => true },
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    nativeMenu: { isOpen: () => false }, secondary: null,
    paintOwner: { busy: () => false }, renderGame: () => {}, requestTitlePaint: () => {},
  });
  c.showFrameError('asset load failed');
  assert.equal(c.isFrameErrorVisible(), true);
  assert.equal(dom.retry.focused, false, '다시 불러오기 does not steal title focus in reload mode');
});

function keyEvent(key, code) {
  return { type: 'keydown', key, code, target: { tagName: 'BODY', isConnected: true, disabled: false },
    cancelable: true, repeat: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v03-title-alias-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v03-title-alias-keys", async () => {
// S15-V03: TitleFrame_KeyPressed 0x5e1e8 ignores the key once MainFrame's
// counter (0x5e1f0..0x5e204) is greater than 9. MainActivity.toWipiKey
// 0x3d634 returns 0 for browser-only aliases, and dispatchKeyEvent 0x3d574
// never queues them. The focused title stage is the other production
// keydown owner (mountNativeTitleMenu). Pack 1 passes pack1DeleteNoticeAnyKey.

function keyDispatchDoc() {
  const doc = {
    activeElement: null,
    createElement(tag) {
      const el = {
        tag,
        tagName: String(tag).toUpperCase(),
        children: [],
        parent: null,
        attrs: {},
        listeners: {},
        textContent: '',
        style: {},
        append(child) { child.parent = el; el.children.push(child); return child; },
        appendChild(child) { return el.append(child); },
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        addEventListener(kind, fn) { el.listeners[kind] = fn; },
        removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
        replaceChildren() { el.children.length = 0; },
        removeChild(child) {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
        },
        get firstChild() { return el.children[0] ?? null; },
        focus() { doc.activeElement = el; },
        dispatchKey(event) {
          let node = el;
          while (node) {
            const fn = node.listeners?.keydown;
            if (typeof fn === 'function') fn(event);
            if (event.cancelBubble === true) break;
            node = node.parent;
          }
        },
      };
      return el;
    },
  };
  return doc;
}

function press(key, code, target) {
  let prevented = false;
  const event = {
    key, code, target, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    preventDefault() { prevented = true; },
    stopPropagation() { this.cancelBubble = true; },
  };
  target.dispatchKey(event);
  return { event, get prevented() { return prevented; } };
}

function mountedTitle(pack1) {
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({ endings: [], getProcessFrame: () => 100 });
  const intents = [];
  const container = doc.createElement('div');
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: intent => intents.push(intent?.type ?? null),
    pack1DeleteNoticeAnyKey: pack1,
  });
  return { controller, intents, mounted, stage: mounted.element };
}

test('S15-V03 focused title stage ignores browser-only aliases', () => {
  // The full-screen title-any button is the focused owner once the stage
  // has focus. Its keydown calls keyForEvent, which maps every non-modifier
  // to 'any', then pressKey. Pack 1 must drop keys toWipiKey would drop.
  const blocked = mountedTitle(true);
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'],
    ['m', 'KeyM'], ['f', 'KeyF'], ['q', 'KeyQ'], ['Tab', 'Tab'], ['F1', 'F1']]) {
    const hit = press(key, code, blocked.stage);
    assert.equal(hit.prevented, false, `${key} is not consumed`);
    assert.equal(blocked.controller.state.view, 'title', `${key} leaves the splash`);
    assert.deepEqual(blocked.intents, [], `${key} produces no intent`);
  }
  const phone = press('1', 'Digit1', blocked.stage);
  assert.equal(phone.prevented, true, 'digit 1 is a forwarded phone key');
  assert.equal(blocked.controller.state.view, 'main');
  assert.deepEqual(blocked.intents, ['title-dismissed']);
  blocked.mounted.unmount();
});

test('S15-V03 packs 2-6 keep title-stage any-key dismissal', () => {
  const h = mountedTitle(false);
  const hit = press('i', 'KeyI', h.stage);
  assert.equal(hit.prevented, true);
  assert.equal(h.controller.state.view, 'main');
  assert.deepEqual(h.intents, ['title-dismissed']);
  h.mounted.unmount();
});

test('S15-V03 document listener still dismisses the splash on a forwarded digit', () => {
  // 0/1/3/7/9 map to 'any' in keyForEvent and to a real action in
  // keyActionFor. toWipiKey forwards KEYCODE_0..9, so the splash leaves.
  const menu = createNativeTitleMenu({ endings: [], getProcessFrame: () => 100 });
  const intents = [];
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent, isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent(intent) { intents.push(intent?.type ?? null); return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
  handle({
    key: '1', code: 'Digit1', target: { tagName: 'BODY' }, cancelable: true, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false, defaultPrevented: false,
    preventDefault() { this.prevented = true; }, stopPropagation() {},
  });
  assert.deepEqual(intents, ['title-dismissed']);
  assert.equal(menu.state.view, 'main');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-01-options-suspended-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-01-options-suspended-bgm", async () => {
      const parse = __imp_0_parse;
// Native evidence (libroomofprey1.arm32 & classes.dex):
// - OptionMenu_KeyPressed 0x5b160: UP/DOWN calls SM_StopSound 0x5c648 at
//   0x5b2b0 (-> Stop 0x5c644 -> StopBgmSound 0x5c5e4..0x5c61c), moves selection
//   at 0x5b2c4, and tail-calls OptionMenu_SaveFile 0x5b0bc at 0x5b2d0.
//   StopBgmSound stops playback at 0x5c604 without freeing _pBgmClip (0x87054).
// - timerCB 0x56874: after MainFrame_Process (0x56894), MainFrame_Render
//   (0x56898), and MC_grpFlushLcd (0x568c4), CheckPlayBGM 0x5cabc (->
//   CheckAndPlayBGM 0x5c9f0 -> PlayBgmSound 0x5c6c4) runs unconditionally at
//   0x568c8 before timer rearm at 0x568d0 — there is no OptionMenu exclusion.
// - OptionMenu_OnMsgOpen 0x5a908 loads MainFrame_Null 0x4d974 at 0x5a940 (GOT
//   0x767f8) for Hide and Show via MainFrame_ElementAt 0x4da70 at 0x5a978;
//   MainFrame_ShowNotify 0x4e234 calls Show at 0x4e260, rearms the timer at
//   0x4e264, and tail-calls ResumeSound 0x5c3c8 at 0x4e280.
// - AudioBridge.playMusic (classes.dex 0x3bbd4) runs MediaPlayer.prepare at
//   0x3bc84 and start at 0x3bc8a synchronously before returning at 0x3bc90.
//
// S16-01: When the browser suspends an in-flight BGM preparation across Hide
// while Options is open (e.g. timerCB's CheckPlayBGM replay after UP/DOWN),
// both visibility wake handlers must allow replacing that suspended attempt
// before queueing Show, while keeping normal Options rules (generic gestures
// never initiate a new track, Options volume is preserved, and B95 held clips
// resume in place without restarting).

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function lifecycleBlockSource() {
  const marker = "addEventListener('pagehide'";
  const at = appSource.indexOf(marker);
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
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

function exportLifecycleBlockSource() {
  const node = ast.body.find(
    n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"),
  );
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const LIFECYCLE_BLOCK_SRC = lifecycleBlockSource();
const EXPORT_LIFECYCLE_BLOCK_SRC = exportLifecycleBlockSource();
const NATIVE_TITLE_OWNER_SRC = `nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`;
const EXTRACTED_FUNCTIONS_SRC = [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioOwner', 'pack1MinigameTrackKey', 'volumeLevelFromPercent',
  'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback', 'sanitizeOptionValues',
  'openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
  'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit',
  'titleTrackKeyForView', 'desiredTrackKey', 'syncTitleDestinationMusic',
  'ensureTrack', 'serviceNativeMapBgm', 'unlockAudio', 'installFirstGestureHooks',
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'awaitNativeFrameLoad', 'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
  'releaseNativeInputHold', 'nextTickAnchor', 'frameLoop',
  'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'shouldSkipVisibleBlurForFocusLoss',
  'shouldSkipKeyReleaseOnBlur',
].map(name => fnSource(name)).join('\n');

const settle = async () => {
  for (let i = 0; i < 32; i += 1) await Promise.resolve();
};

function createOptionsVisibilityFixture({
  screen = 'title',
  handlerMode = 'both', // 'both' | 'installed' | 'exported'
  webAudio = true,
} = {}) {
  let clock = 1000;
  const listeners = {};
  const events = [];
  const plays = [];
  const players = [];
  const gains = [];
  let savedOptions = [5, 0, 0, 3, 0];
  let menuOpen = screen === 'game';
  const noop = () => {};
  const addEventListener = (type, fn) => {
    (listeners[type] ??= []).push(fn);
  };
  const frame = createBusyFrame();
  const audioCtx = {
    state: 'running',
    destination: {},
    createMediaElementSource: () => ({ connect: noop }),
    createGain: () => {
      const node = { gain: { value: -1 }, connect: noop };
      gains.push(node);
      return node;
    },
    resume() {
      audioCtx.state = 'running';
      return Promise.resolve();
    },
  };
  const sessionObj = screen === 'game'
    ? {
        wait: null,
        gamePack: { id: 1 },
        snapshot: () => ({ wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } }),
      }
    : null;
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    NATIVE_EFFECT_HANDLES: 11,
    SFX_GATED_BY_SFX_OPTION: true,
    screen,
    request: 7,
    gate: { isCurrent: t => t === 7 },
    titleMenu: screen === 'title'
      ? {
          state: { view: 'main', anim: 1 },
          isCurrentPlan: () => true,
          paintIdentity: () => ({}),
          consumePaintIntent: () => null,
          commitPaint: () => c.titleMenu.state,
        }
      : null,
    rankingOverlay: null,
    exitOverlay: null,
    session: sessionObj,
    lastSnap: screen === 'game' ? { wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } } : null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    catalogs: {},
    titlePaintBusy: false,
    titlePaintWanted: false,
    lastPanelSig: null,
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    mg: null,
    charSelOwnsPoint: () => false,
    manifest: {},
    bgmAudio: (_manifest, id) => ({ src: `bgm${id}.ogg` }),
    muted: false,
    bgmEnabled: true,
    sfxEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    notify(message) { events.push({ op: 'notice', message }); },
    reportError(error) { throw error; },
    requestAnimationFrame: noop,
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { matchMedia: () => ({ matches: false }), addEventListener },
    pack1HostBoundary: { flush() { events.push({ op: 'flush', clock }); } },
    appHidden: false,
    lastTick: 950,
    lastMenuTick: 950,
    lastPlaytimeTick: 950,
    playtimeMs: 0,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 950,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    menuPaintIdentity: { seq: 1 },
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: noop,
    processNativeTitleReturn: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    gameFrame: 12,
    paintOwner: { busy: () => false, begin: () => true, finish: noop },
    paintTitleMenuOverlay: async () => {
      events.push({ op: 'paint-title-options', clock });
      return 'painted';
    },
    renderGame: async () => {
      c.menuPaintIdentity.seq += 1;
      events.push({ op: 'paint-game-options', clock });
      return 'painted';
    },
    revalidateMenuOwnership: noop,
    minimapController: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    nativeMenu: {
      isOpen: () => menuOpen,
      close: () => { menuOpen = false; },
    },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    optionsKey,
    optionsTouch,
    currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    secondarySourceIngame: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    requestTitlePaint: noop,
    requestMenuPaint: noop,
    refreshTitleMount: noop,
    syncChrome: noop,
    commitOptionsTransaction: (options) => {
      savedOptions = [...options];
      events.push({ op: 'save-options', options: [...options], clock });
      return { ok: true };
    },
    setGameFps: noop,
    textRevealMode: 'basic',
    previewMenuSound: () => { events.push({ op: 'preview-sfx', clock }); },
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    toggleFullscreen: noop,
  });

  vm.runInContext(EXTRACTED_FUNCTIONS_SRC, c);
  vm.runInContext(NATIVE_TITLE_OWNER_SRC, c);

  const origPause = c.pauseTimerForAppHide;
  const origResume = c.resumeTimerAfterAppShow;
  c.pauseTimerForAppHide = () => {
    events.push({ op: 'hide', clock });
    return origPause();
  };
  c.resumeTimerAfterAppShow = () => {
    events.push({ op: 'show', clock });
    return origResume();
  };

  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    ...(webAudio ? { createAudioContext: () => audioCtx } : {}),
    notify(message) { events.push({ op: 'notice', message }); },
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        volume: 1,
        readyState: 4,
        paused: true,
        removed: false,
        loop: false,
        play() {
          this.paused = false;
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const entry = {
            player,
            promise,
            resolved: false,
            rejected: false,
            resolve() {
              entry.resolved = true;
              resolve();
            },
            reject(err) {
              entry.rejected = true;
              reject(err);
            },
          };
          plays.push(entry);
          events.push({ op: 'play', src, clock, n: plays.length });
          return promise;
        },
        pause() {
          this.paused = true;
          events.push({ op: 'pause-media', src, clock });
        },
        removeAttribute() {
          this.removed = true;
          this.src = '';
          events.push({ op: 'free-media', src, clock });
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  c.frameLoop.nativeTimer = { epoch: 0, period: 50, deadline: 1000, busy: false };
  if (handlerMode === 'both' || handlerMode === 'installed') {
    vm.runInContext(LIFECYCLE_BLOCK_SRC, c);
  }
  if (handlerMode === 'both' || handlerMode === 'exported') {
    vm.runInContext(EXPORT_LIFECYCLE_BLOCK_SRC, c);
  }
  c.installFirstGestureHooks(c.audioOwner);

  const fire = (_target, type, hidden) => {
    if (hidden !== undefined) c.document.hidden = hidden;
    for (const fn of listeners[type] ?? []) {
      fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    }
  };

  return {
    c,
    frame,
    plays,
    players,
    gains,
    events,
    setClock(t) { clock = t; },
    hide(t) {
      clock = t;
      c.document.hidden = true;
      fire('document', 'visibilitychange', true);
      fire('window', 'pagehide');
    },
    show(t) {
      clock = t;
      c.document.hidden = false;
      fire('document', 'visibilitychange', false);
      fire('window', 'pageshow');
      frame.retry();
    },
    gesture(t) {
      clock = t;
      fire('document', 'pointerup');
      fire('document', 'click');
    },
  };
}

for (const handlerMode of ['both', 'installed', 'exported']) {
  test(`S16-01 (${handlerMode}): title Options wakes a Hide-suspended B96-kept BGM preparation, preserves Options volume, and unlocks guest input`, async () => {
    // Approved ROP1-B96 keeps an in-flight BGM preparation across Options entry
    // (openSecondary keepOptionsClip: bgm.pending === true). When the browser
    // suspends that play() across Hide while Options owns audio, visibility wake
    // must replace it once, preserve Options volume, keep generic gestures inert,
    // and release the held guest frame once settled.
    const h = createOptionsVisibilityFixture({ screen: 'title', handlerMode });

    // Start main-menu BG08 as a guest-input preparation and open Options while
    // Player 1's play() is in flight (kept per Approved ROP1-B96).
    h.c.ensureTrack('bgm:8', 7, { nativeGuestInput: true });
    assert.equal(h.players.length, 1);
    assert.equal(h.plays.length, 1);
    assert.equal(h.frame.busy, true, 'frame waits for guest-input BGM preparation');
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(h.c.isOptionsAudioHeld(), true);

    // Adjust Sound row inside Options to level 4 (80%) and navigate DOWN to row 1;
    // S08-V01 keeps the B96 clip untouched on navigation.
    h.c.secondaryKey('left');
    const expectedLevel = h.c.secondary.leaf.values[0];
    assert.equal(h.gains[0].gain.value, expectedLevel / 5);
    h.c.secondaryKey('down');
    assert.equal(h.c.secondary.leaf.selectedRow, 1);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');

    // Browser hides and wakes while Player 1's play() is suspended.
    h.hide(1070);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);
    h.show(1090);
    await settle();

    // Suspended Player 1 was replaced once with Player 2; suspension consumed.
    assert.equal(h.players.length, 2, 'visibility wake replaces suspended Player 1 once');
    assert.equal(h.plays.length, 2);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), false);
    assert.equal(h.gains[1].gain.value, expectedLevel / 5, 'replacement honors Options volume');
    assert.equal(h.frame.busy, true, 'frame stays held until replacement settles');

    // Generic user gestures inside Options coalesce / stay inert: no Player 3.
    h.gesture(1110);
    await settle();
    assert.equal(h.players.length, 2, 'generic gesture inside Options creates no extra player');
    assert.equal(h.plays.length, 2);

    // Late settlement of abandoned Player 1 is stale and must not unlock early.
    h.plays[0].resolve();
    await settle();
    h.frame.retry();
    await settle();
    assert.equal(h.frame.busy, true, 'stale settlement of Player 1 is ignored');

    // Settle active Player 2 (and any B95 in-place Show resume on the same Player 2).
    h.setClock(1150);
    h.plays[1].resolve();
    await settle();
    h.frame.retry();
    await settle();
    for (let i = 2; i < h.plays.length; i += 1) {
      h.plays[i].resolve();
    }
    await settle();
    h.frame.retry();
    await settle();

    assert.equal(h.players.length, 2, 'queued Hide/Show resumes Player 2 in place without Player 3');
    assert.equal(h.c.audioOwner.snapshot().ok, true);
    assert.equal(h.c.audioOwner.snapshot().pending, false);
    assert.equal(h.frame.busy, false, 'guest busy frame unlocks');
    assert.equal(h.c.frameLoop.nativeTimer.busy, false, 'nativeTimer unlocks');

    // Queued/subsequent guest input now delivers and closes Options cleanly.
    let closedViaGuestKey = false;
    h.frame.input('key', () => {
      h.c.secondaryKey('confirm');
      closedViaGuestKey = h.c.secondary === null;
    });
    await settle();
    assert.equal(closedViaGuestKey, true, 'Options closes through guest input');
  });
}

test('S16-01: in-game notebook Options wakes a Hide-suspended B96-kept room BGM preparation and unlocks the frame', async () => {
  const h = createOptionsVisibilityFixture({ screen: 'game', handlerMode: 'both' });

  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true, nativeGuestInput: true });
  assert.equal(h.players.length, 1);
  assert.equal(h.plays.length, 1);
  assert.equal(h.frame.busy, true);

  assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(h.c.isOptionsAudioHeld(), true);
  h.c.secondaryKey('down');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Suspend Player 1 across Hide/Show while Options owns audio.
  h.hide(1070);
  h.show(1090);
  await settle();
  assert.equal(h.players.length, 2, 'in-game Options replaces suspended room preparation');
  assert.equal(h.plays.length, 2);

  h.setClock(1150);
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  await settle();
  for (let i = 2; i < h.plays.length; i += 1) {
    h.plays[i].resolve();
  }
  await settle();
  h.frame.retry();
  await settle();

  assert.equal(h.players.length, 2);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  let closed = false;
  h.frame.input('key', () => {
    h.c.secondaryKey('cancel');
    closed = h.c.secondary === null;
  });
  await settle();
  assert.equal(closed, true);
});

test('S16-01: Options still suppresses new track initiation when no prepare is suspended and preserves B95 in-place resume', async () => {
  const h = createOptionsVisibilityFixture({ screen: 'title', handlerMode: 'both' });

  // 1. Live BG08 kept on Options entry (B96) -> normal Hide/Show (no suspended prepare)
  //    resumes the same element at 6.5s (B95), never restarting at 0.
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 6.5;
  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);

  h.hide(1100);
  h.show(1120);
  await settle();
  assert.equal(h.players.length, 1, 'B95 resumes the kept element in place without creating Player 2');
  assert.equal(h.plays.length, 2);
  h.plays[1].resolve();
  await settle();
  assert.equal(h.players[0].currentTime, 6.5);
  assert.equal(h.c.audioOwner.snapshot().ok, true);

  // 2. Stop BGM inside Options via DOWN (select BGM row; S08-V01 keeps the
  //    clip) then BGM OFF, and even BGM ON again: Hide/Show, timerCB ticks and
  //    generic gestures must NOT start a track while Options remains open.
  h.c.secondaryKey('down');
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  h.c.secondaryKey('right'); // BGM OFF releases the kept clip
  assert.equal(h.c.bgmEnabled, false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(h.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  h.hide(1200);
  h.show(1220);
  h.gesture(1230);
  await settle();
  assert.equal(h.players.length, 1, 'no new player started while BGM is OFF');

  h.c.secondaryKey('right'); // BGM ON inside open Options
  assert.equal(h.c.bgmEnabled, true);
  h.setClock(1290);
  h.c.frameLoop(1290);
  h.gesture(1300);
  await settle();
  assert.equal(h.players.length, 1, 'BGM OFF->ON stays silent while Options remains open');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-r23-same-track-rooms.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-r23-same-track-rooms", async () => {
      const parse = __imp_1_parse;
// Approved ROP1-B245 (S16-03): releaseMap 0x50b70 -> SM_ReleaseBgSnd 0x5c63c
// frees the clip unconditionally, so SM_CheckReloadBg 0x5c2e0 (called from
// EventMgr_onMsgMapEvent 0x397f4) can never keep an equal index in the APK;
// a different index reloads and plays at 0x3980c/0x39814. The port keeps the
// element and playhead when the destination selects the live clip, and keeps
// the old release+reload for a different or freed clip. A kept clip owns
// only the BGM decision: the entry batch's synchronous C0 record loads
// (Map_changeMapImg 0x4eff0 -> DM_LoadImage 0x34b70, called at 0x4f058,
// and friends, inside C0 before 0x3980c/0x39814) still join the pack-1
// native frame-load barrier
// on every mapEnter, the way the pre-B245 port queued them.

const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const functions = extractHostFunctions(source, [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
  'trackKeyFor', 'ensureTrack', 'processEffects', 'gameStep', 'consumeEntryEffects', 'afterCoreResume',
  'desiredTrackKey', 'unlockAudio', 'gameTouchClock', 'nativeMapBgmKey', 'serviceNativeMapBgm', 'mountMinigame',
]).source;
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const constants = ['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION'].map(name => {
  const declarations = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .filter(n => n?.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === name));
  assert.equal(declarations.length, 1); return source.slice(...declarations[0].range);
}).join('\n');
const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
const map = (id, musicId, entry, func = '') => ({
  id, musicId, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: entry }] }, functions: { chunks: [{ id: 0, hex: func }] }, strings: { entries: [] },
});
const maps = [map(105, 7, 'fd0701'), map(106, 7, '00', '2f00051c'), map(0, 2, 'fd0201'),
  map(1, 2, '00', '2f00051c'), map(2, 2, '00', '2f00051c')];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

// Shipped-data image dimensions for the barrier test (same derivation as the
// native replays: manifest mt/_IMG_M_* sizes plus INITIAL_BG_RESOLUTION).
let cachedShippedDims = null;
function shippedDims() {
  if (cachedShippedDims) return cachedShippedDims;
  const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
  const dims = {};
  for (const r of manifestJson.records) {
    if (!r.name?.startsWith('mt/_IMG_M_')) continue;
    const id = Number(r.name.slice(10));
    const f = manifest.imageById.get(r.imageIds[0]);
    if (Number.isInteger(id) && f) dims[id] = { w: f.width, h: f.height };
  }
  for (const [i, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[i] === undefined && dims[rule.raw] !== undefined) dims[i] = { ...dims[rule.raw] };
  }
  cachedShippedDims = dims;
  return dims;
}

function idleRoom(session) {
  for (let i = 0; i < 400; i++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(snap.error.message);
    if (isRoomIdle(snap)) return snap;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup(snap.popup?.type ?? 0);
    else { session.didRender(); session.tick(); }
    session.drainEffects();
  }
  throw new Error('room did not idle');
}

function fixture({ playMode = 'resolve', shipped = false } = {}) {
  let now = 100000, noticeSeq = 0;
  const calls = [], players = [], notices = [];
  const frameLoads = [], barrierTasks = [];
  const session = shipped ? new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')),
    spritesJson: JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')),
    imageDimensions: shippedDims(),
  }) : new GameSession({
    gamePack: registry.ROP1_PACK, mapsJson: { maps }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  const noop = () => {};
  const c = {
    ...(shipped ? {
      // Record the loads the entry batch queues into the pack-1 native
      // frame-load barrier. The map preflight is stubbed to null so only
      // the C0 record loads (bgImage/loadSprite/portrait) are observed.
      renderer: { loadImage: (src) => { frameLoads.push(src); return Promise.resolve(src); } },
      queueNativeFrameLoad: (_s, _t, task) => {
        if (task && typeof task.then === 'function') barrierTasks.push(task);
        return task;
      },
      preflightNativeMapLoad: () => null,
    } : {}),
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, isRoomIdle,
    request: 1, gate: { isCurrent: token => token === c.request }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { noticeSeq++; notices.push({ clock: now, message }); },
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderGame() { session.didRender(); },
    pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c); installHostInputState(c); vm.runInContext(functions + '\n' + constants, c);
  c.audioOwner = c.createAudioOwner({
    notify: c.notify, noticeSeqOf: () => noticeSeq,
    createPlayer(src) {
      let resolve, reject; const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      const player = {
        src, originalSrc: src, currentTime: 37, paused: true, loop: false, resolve, reject,
        play() { this.paused = false; calls.push({ clock: now, op: 'play', src }); if (playMode === 'resolve') return Promise.resolve(); return promise; },
        pause() { this.paused = true; calls.push({ clock: now, op: 'stop', src }); },
        removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; calls.push({ clock: now, op: 'free', src }); }, load() {},
      };
      players.push(player); calls.push({ clock: now, op: 'load', src }); return player;
    },
  });
  return {
    c, session, calls, players, notices, frameLoads, barrierTasks, set: time => { now = time; },
    enter(id, time) { now = time; session.enterMap(id); c.afterCoreResume(); assert.equal(session.error, null); },
    step(time) { now = time; c.gameStep(c.request); c.serviceNativeMapBgm(c.request); assert.equal(session.error, null); },
    at(time) { return calls.filter(row => row.clock === time).map(({ op, src }) => ({ op, src })); },
  };
}

const src = id => bgmAudio(manifest, id).src;
const events = (id, ...ops) => ops.map(op => ({ op, src: src(id) }));

test('ROP1-B245: same-index doors keep one element and its playhead across 0 -> 1 -> 2', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  assert.deepEqual(f.at(135915), events(2, 'load', 'play'));
  const live = f.players.at(-1);
  live.currentTime = 12.5;
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), [], 'room 1 selects the live BG02 clip');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 12.5);
  f.enter(2, 176120); await flush();
  assert.deepEqual(f.at(176120), [], 'room 2 selects the live BG02 clip');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 12.5);
  assert.equal(f.players.length, 1);
});

test('ROP1-B245: a different destination index still releases and reloads at entry', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  const live = f.players.at(-1); live.currentTime = 9.25;
  f.enter(105, 156155); await flush();
  assert.deepEqual(f.at(156155), [...events(2, 'stop', 'free'), ...events(7, 'load', 'play')],
    'releaseMap 0x50bdc frees BG02 and the different index plays at entry');
  assert.equal(f.players.at(-1).src, src(7));
  assert.equal(f.players.at(-1).currentTime, 0);
});

test('ROP1-B245: a same-index door after a Hide hold keeps the held element', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  const live = f.players.at(-1); live.currentTime = 21.5;
  assert.equal(f.c.audioOwner.pauseBgm({ holdPosition: true }), 'paused-held');
  f.set(156155);
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), [], 'the held BG02 clip is not released by the door');
  assert.equal(f.players.at(-1), live);
  assert.equal(f.c.audioOwner.snapshot().held, true);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  f.set(156210);
  f.c.ensureTrack('bgm:2', 1, { retry: true, nativeShow: true });
  await flush();
  assert.deepEqual(f.at(156210), events(2, 'play'), 'Show resumes the same element');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 21.5);
});

test('ROP1-B245: BGM off still stops at a same-index door and never plays', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  f.c.bgmEnabled = false;
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), events(2, 'stop', 'free'), 'BGM off releases the clip');
  assert.equal(f.players.at(-1).paused, true);
  const before = f.calls.length;
  f.set(156210); f.c.serviceNativeMapBgm(1, true); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.equal(f.calls.length, before, 'nothing starts while BGM stays off');
});

// A kept same-index door whose C0 emits a bgImage still queues that record
// into the pack-1 native frame-load barrier (C0 runs synchronously inside
// EventMgr_onMsgMapEvent 0x397d0 before the 0x3980c/0x39814 BGM load/play).
// Shipped-data walk: map 2 F13 sets background 6, then map 1 -> map 2 (both
// header BGM 2) keeps the live BG02 element and queues mt/_IMG_M_06.
test('ROP1-B245: a kept same-index door still queues the entry C0 bgImage load', async () => {
  const f = fixture({ shipped: true });
  f.enter(2, 135915); await flush();
  idleRoom(f.session);
  const snap = f.session.snapshot();
  const hit = inspectAt(f.session, { x: 166, y: 135 }, snap, f.session.mapsById.get(2));
  f.session.drainEffects();
  assert.equal(hit.dispatched, true, 'F13 inspect dispatches');
  assert.equal(idleRoom(f.session).bgImageId, 6, 'map 2 F13 sets background 6');
  f.enter(1, 156155); await flush();
  idleRoom(f.session);
  const live = f.players.at(-1);
  live.currentTime = 12.5;
  f.calls.length = 0; f.frameLoads.length = 0; f.barrierTasks.length = 0;
  f.enter(2, 176120); await flush();
  assert.deepEqual(f.at(176120), [], 'the live BG02 clip is not restarted by the door');
  assert.equal(f.players.at(-1), live);
  assert.equal(live.currentTime, 12.5);
  const record = manifest.recordByName.get('mt/_IMG_M_06');
  const expected = record.imageIds.map((id) => manifest.imageById.get(id).src);
  assert.deepEqual(f.frameLoads, expected, 'the C0 bgImage record joins the frame barrier');
  assert.ok(f.barrierTasks.length >= 1, 'the load is queued behind the native frame');
});

// The same decoupling for the other C0 record effects: a kept entry batch
// carrying bgImage/loadSprite/portrait queues every record (the pre-B245
// port queued them on every pack-1 mapEnter; queueEntryRecordLoad serves all
// four effect types through the one entry-batch window).
test('ROP1-B245: a kept entry batch queues bgImage/loadSprite/portrait records', async () => {
  const f = fixture({ shipped: true });
  f.c.audioOwner.startBgm('bgm:2', src(2));
  await flush();
  const live = f.players.at(-1);
  live.currentTime = 7.75;
  f.calls.length = 0; f.frameLoads.length = 0; f.barrierTasks.length = 0;
  // Shipped map 1 selects header BGM 2, the live clip: BGM restarts nothing.
  f.c.processEffects([
    { type: 'mapEnter', mapId: 1 },
    { type: 'bgImage', mapId: 1, imageId: 6, resource: 'mt/_IMG_M_06' },
    { type: 'loadSprite', spriteId: 0 },
    { type: 'portrait', faceId: 1 },
  ], 1);
  await flush();
  assert.deepEqual(f.calls.map(({ op, src }) => ({ op, src })), [], 'no BGM restart on a kept entry');
  assert.equal(f.players.at(-1), live);
  assert.equal(live.currentTime, 7.75);
  const names = ['mt/_IMG_M_06', 's/RMES0', 's/RMC1'];
  const expected = names.flatMap((name) => (manifest.recordByName.get(name)?.imageIds ?? [])
    .map((id) => manifest.imageById.get(id).src));
  assert.deepEqual(f.frameLoads, expected, 'every C0 record joins the frame barrier');
  assert.equal(f.barrierTasks.length, 3, 'one barrier task per record');
});

// Shipped-data rule for the BG03 basement (Approved ROP1-B245): maps 34..49
// all carry header BGM 3 (VFS mf/_FILE_M_34..49 byte 0 = 0x03), so walking
// the basement keeps the one live BG03 element and its playhead at every
// door: no stop/free/load/play after the first room's load.
test('ROP1-B245: the shipped BG03 basement walk keeps one element and its playhead', async () => {
  const f = fixture({ shipped: true });
  f.enter(34, 135915); await flush();
  assert.deepEqual(f.at(135915), events(3, 'load', 'play'));
  const live = f.players.at(-1);
  live.currentTime = 4.25;
  let now = 135915;
  for (const id of [35, 36, 37, 38, 39, 40, 41, 42, 47, 34]) {
    now += 20000;
    f.enter(id, now); await flush();
    assert.deepEqual(f.at(now), [], `map ${id} selects the live BG03 clip`);
    assert.equal(f.players.length, 1);
    assert.equal(f.players.at(-1), live);
    assert.equal(live.currentTime, 4.25);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-v01-keyboard-bgm-barrier.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-v01-keyboard-bgm-barrier", async () => {
// S16-V01: a keyboard menu return that starts a replacement BGM must keep the
// guest callback busy until the new clip is prepared, exactly like the APK.
//
// Native HelpMenu_KeyPressed 0x4a0dc -> -5/-16/2/5 select at 0x4a13c with
// _bInGame==0 branches to 0x4a1b0 (MenuFrame_SetElementFunc 0x51ee4); its
// 0x51f24..0x51f30 loads clip 8 and calls SM_PlayBg(1) before returning.
// Java_co_kr_eamobile_CletEntry_nativeKeyHandleEvent 0x653d4 takes
// midas_mutex at 0x653f8, runs handleCletEvent 0x6540c and unlocks only at
// 0x65418 (PLT GOT slots 0x7671c/0x767b8 resolve to pthread_mutex_lock/unlock).
// PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c -> AudioBridge.playMusic
// (classes.dex 0x3bbd4) prepares 0x3bc84 and starts 0x3bc8a inside that call,
// so no later timer/Render or queued key can run before it returns.
//
// The host owners below are the real app functions: syncTitleDestinationMusic
// (the keyboard return path), ensureTrack, createAudioOwner,
// queueNativeBgmPrepare, the sync-load barrier and frameLoop. Only the browser
// media player is the transport boundary used to hold the preparation.

const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };

function fixture() {
  const plays = [];
  const frame = createBusyFrame({ ready: () => true });
  const c = {
    GAME_PACK: { id: 1, audio: null }, screen: 'title', request: 7,
    titleMenu: { state: { view: 'main' } }, rankingOverlay: null, exitOverlay: null,
    session: null, mg: null, manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    gate: { isCurrent: token => token === c.request },
    notify() {}, requestAnimationFrame() {}, gameTickMs: 55,
    pack1FrameDelivery: frame, nativeFrameLoad: null,
    paintCount: 0,
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source, [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'titleTrackKeyForView', 'syncTitleDestinationMusic',
  ]).source, c);
  for (const name of ['queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
    'awaitNativeFrameLoad', 'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
    'frameLoop', 'nextTickAnchor']) {
    vm.runInContext(fnSource(name), c);
  }
  vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  c.audioOwner = c.createAudioOwner({ notify: () => {}, noticeSeqOf: () => 0,
    createPlayer(src) {
      return { src, originalSrc: src, currentTime: 0, paused: true, loop: false,
        play() {
          let release, reject;
          const promise = new Promise((res, rej) => { release = res; reject = rej; });
          plays.push({ src, promise, release, reject });
          return promise;
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {} };
    } });
  c.frameLoop.nativeTimer = { period: 50, deadline: 1000, busy: false, epoch: 0 };
  return { c, frame, plays };
}

test('S16-V01: a keyboard menu return holds the guest frame until the replacement BGM is prepared', async () => {
  const f = fixture();
  assert.equal(f.c.syncTitleDestinationMusic('secondary', 'main'), undefined);
  // The key callback started a new clip; native PlayBgmSound 0x5c6c4 cannot
  // return before AudioBridge.playMusic prepares/starts it.
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  assert.equal(f.frame.busy, true, 'the key callback owns the guest busy frame');
  assert.ok(f.c.nativeFrameLoadBarrier(f.c.nativeTitleFrameLoadOwner, 7),
    'the preparation joins the guest load barrier');

  // Queued key-up and later input wait for the callback, as the native GL
  // queue does while nativeKeyHandleEvent holds the mutex.
  const delivered = [];
  f.frame.input('key', () => delivered.push('keyup'));
  f.frame.input('key', () => delivered.push('next-key'));
  assert.deepEqual(delivered, [], 'queued input cannot overtake the preparation');

  // The next polling frame cannot run Process/Render while the callback owns
  // the guest; native timerLoop 0x6913c would block on the same mutex.
  f.c.frameLoop(1100);
  await flush();
  assert.equal(f.c.paintCount, 0, 'no menu paint precedes the clip start');
  assert.equal(f.c.frameLoop.nativeTimer.busy, false, 'the polling frame never started');
  assert.deepEqual(delivered, []);

  f.plays[0].release();
  await flush();
  assert.equal(f.c.audioOwner.snapshot().ok, true);
  assert.equal(f.frame.busy, false, 'the callback releases only after the clip started');
  assert.deepEqual(delivered, ['keyup', 'next-key'], 'queued input resumes in order');
});

test('S16-V01: a key replayed from the guest FIFO also holds its own frame', async () => {
  const f = fixture();
  const owner = f.frame.begin(); // a completed timer callback drains its queue
  const delivered = [];
  f.frame.input('key', () => {
    delivered.push('keydown');
    f.c.syncTitleDestinationMusic('secondary', 'main');
  });
  f.frame.input('key', () => delivered.push('keyup'));
  f.frame.finish(owner);
  await flush();
  assert.deepEqual(delivered, ['keydown'], 'the next queued key waits for the replacement clip');
  assert.equal(f.frame.busy, true);
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  f.plays[0].release();
  await flush();
  assert.deepEqual(delivered, ['keydown', 'keyup']);
});

test('S16-V01: refused autoplay on keyboard menu return settles the guest barrier cleanly without stalling', async () => {
  const f = fixture();
  f.c.syncTitleDestinationMusic('secondary', 'main');
  assert.equal(f.frame.busy, true);
  const delivered = [];
  f.frame.input('key', () => delivered.push('keyup'));
  const blocked = Object.assign(new Error('NotAllowedError'), { name: 'NotAllowedError' });
  f.plays[0].reject(blocked);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().blocked, true);
  assert.equal(f.frame.busy, false, 'refused autoplay settles and releases the frame');
  assert.deepEqual(delivered, ['keyup']);
});

test('S16-V01: non-guest host seams outside timerCB do not lock pack1FrameDelivery', () => {
  const f = fixture();
  f.c.ensureTrack('bgm:8', 7);
  assert.equal(f.c.audioOwner.snapshot().pending, true);
  assert.equal(f.frame.busy, false, 'host-only ensureTrack outside guest input never opens a guest busy frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s16-v01-suspended-resume-position.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s16-v01-suspended-resume-position", async () => {
      const parse = __imp_0_parse;
// Native evidence (libroomofprey1.arm32 & classes.dex):
// - GameFrame_HideNotify 0x3d768 calls SM_StopSound 0x5c648 at 0x3d76c before
//   PlaytimePause(1) at 0x3d774 and TimerPause(1) at 0x3d780; GameFrame_ShowNotify
//   0x3d748 calls SM_PlayBg(1) 0x5c76c at 0x3d750 before unpausing clocks.
// - MainFrame_HideNotify 0x4e294 calls Hide at 0x4e2c0, unsets the timer at
//   0x4e2c4, and tail-calls Stop 0x5c644 (-> StopBgmSound 0x5c5e4, which calls
//   MC_mdaStop at 0x5c604 without freeing _pBgmClip 0x87054) at 0x4e2e0.
//   MainFrame_ShowNotify 0x4e234 calls Show at 0x4e260 before rearming the timer
//   at 0x4e264 and tail-calling ResumeSound 0x5c3c8 at 0x4e280.
// - AudioBridge.stopMusic (classes.dex 0x3bf1c) stops at 0x3bf42 and releases
//   the MediaPlayer at 0x3bf48; AudioBridge.playMusic (0x3bbd4) synchronously
//   prepares/starts a new player at 0x3bc84/0x3bc8a, while its existing-player
//   branch at 0x3bc24..0x3bc34 calls start without seeking.
// - Approved ROP1-B95 (S16-02) replaces the APK's Hide/Show restart bug with
//   pause/resume at the same playback position.
//
// S16-V01: When the browser suspends an in-place B95 resume play() across a
// second Hide while the Show/timer frame is busy, the S21-01 replacement player
// created on the next visibility wake must restore that attempt-scoped resume
// position instead of resetting currentTime to 0, while preserving stale-settlement
// and single-replacement guards and still starting fresh loads and room reloads at 0.

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function lifecycleBlockSource() {
  const marker = "addEventListener('pagehide'";
  const at = appSource.indexOf(marker);
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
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

function exportLifecycleBlockSource() {
  const node = ast.body.find(
    n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"),
  );
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const LIFECYCLE_BLOCK_SRC = lifecycleBlockSource();
const EXPORT_LIFECYCLE_BLOCK_SRC = exportLifecycleBlockSource();
const NATIVE_TITLE_OWNER_SRC = `nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`;
const EXTRACTED_FUNCTIONS_SRC = [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioOwner', 'pack1MinigameTrackKey', 'volumeLevelFromPercent',
  'isOptionsAudioHeld', 'setBgmEnabled', 'stopBgmPlayback', 'sanitizeOptionValues',
  'openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
  'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit',
  'titleTrackKeyForView', 'desiredTrackKey', 'syncTitleDestinationMusic',
  'ensureTrack', 'serviceNativeMapBgm', 'unlockAudio', 'installFirstGestureHooks',
  'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad',
  'awaitNativeFrameLoad', 'nativeFrameLoadOwner', 'queueNativeBgmPrepare',
  'releaseNativeInputHold', 'nextTickAnchor', 'frameLoop',
  'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'shouldSkipVisibleBlurForFocusLoss',
  'shouldSkipKeyReleaseOnBlur',
].map(name => fnSource(name)).join('\n');

const settle = async () => {
  for (let i = 0; i < 32; i += 1) await Promise.resolve();
};

function createResumeVisibilityFixture({
  screen = 'game',
  handlerMode = 'both', // 'both' | 'installed'
  initialCurrentTimeOnCreate = 0,
  throwSeekBeforeMetadata = false,
} = {}) {
  let clock = 1000;
  const listeners = {};
  const plays = [];
  const players = [];
  let savedOptions = [5, 0, 0, 3, 0];
  const noop = () => {};
  const addEventListener = (type, fn) => {
    (listeners[type] ??= []).push(fn);
  };
  const frame = createBusyFrame();
  const sessionObj = screen === 'game'
    ? {
        wait: null,
        gamePack: { id: 1 },
        snapshot: () => ({ wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } }),
      }
    : null;
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    NATIVE_EFFECT_HANDLES: 11,
    SFX_GATED_BY_SFX_OPTION: true,
    screen,
    request: 7,
    gate: { isCurrent: t => t === 7 },
    titleMenu: screen === 'title'
      ? {
          state: { view: 'main', anim: 1 },
          isCurrentPlan: () => true,
          paintIdentity: () => ({}),
          consumePaintIntent: () => null,
          commitPaint: () => c.titleMenu.state,
        }
      : null,
    rankingOverlay: null,
    exitOverlay: null,
    session: sessionObj,
    lastSnap: screen === 'game' ? { wait: null, mapId: 17, bgm: { id: 2, enabled: 1 } } : null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titleMount: null,
    catalogs: {},
    titlePaintBusy: false,
    titlePaintWanted: false,
    lastPanelSig: null,
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    mg: null,
    charSelOwnsPoint: () => false,
    manifest: {},
    bgmAudio: (_manifest, id) => ({ src: `snd/_S_BG_0${id}.ogg` }),
    muted: false,
    bgmEnabled: true,
    sfxEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    notify: noop,
    reportError(error) { throw error; },
    requestAnimationFrame: noop,
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { matchMedia: () => ({ matches: false }), addEventListener },
    pack1HostBoundary: { flush: noop },
    appHidden: false,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    menuPaintIdentity: { seq: 1 },
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    processNativeTitleReturn: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    gameFrame: 0,
    paintOwner: { busy: () => false, begin: () => true, finish: noop },
    paintTitleMenuOverlay: async () => 'painted',
    renderGame: async () => 'painted',
    revalidateMenuOwnership: noop,
    minimapController: { isOpen: () => false },
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    nativeMenu: { isOpen: () => false, close: noop },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    optionsKey,
    optionsTouch,
    currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    secondarySourceIngame: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
    liveVmEndingBytes: () => [0, 0, 0],
    unionEndingBytes: () => [0, 0, 0],
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    requestTitlePaint: noop,
    requestMenuPaint: noop,
    refreshTitleMount: noop,
    syncChrome: noop,
    commitOptionsTransaction: (options) => {
      savedOptions = [...options];
      return { ok: true };
    },
    setGameFps: noop,
    textRevealMode: 'basic',
    previewMenuSound: noop,
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    toggleFullscreen: noop,
  });

  vm.runInContext(EXTRACTED_FUNCTIONS_SRC, c);
  vm.runInContext(NATIVE_TITLE_OWNER_SRC, c);

  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    notify: noop,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      let time = initialCurrentTimeOnCreate;
      const mediaListeners = {};
      const player = {
        src,
        readyState: throwSeekBeforeMetadata ? 0 : 4,
        paused: true,
        removed: false,
        loop: false,
        get currentTime() {
          return time;
        },
        set currentTime(next) {
          if (throwSeekBeforeMetadata && player.readyState === 0 && next > 0) {
            throw new Error('InvalidStateError: HAVE_NOTHING');
          }
          time = next;
        },
        addEventListener(type, fn, opts) {
          (mediaListeners[type] ??= []).push({ fn, once: Boolean(opts?.once) });
        },
        emitLoadedMetadata() {
          player.readyState = 4;
          const entries = [...(mediaListeners.loadedmetadata ?? [])];
          mediaListeners.loadedmetadata = entries.filter(e => !e.once);
          for (const e of entries) e.fn();
        },
        play() {
          this.paused = false;
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          plays.push({ player, promise, resolve, reject });
          return promise;
        },
        pause() {
          this.paused = true;
        },
        removeAttribute() {
          this.removed = true;
          this.src = '';
          time = 0;
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  c.frameLoop.nativeTimer = { epoch: 0, period: 55, deadline: 1055, busy: false };
  vm.runInContext(LIFECYCLE_BLOCK_SRC, c);
  if (handlerMode === 'both') {
    vm.runInContext(EXPORT_LIFECYCLE_BLOCK_SRC, c);
  }
  c.installFirstGestureHooks(c.audioOwner);

  const fire = (type, hidden) => {
    if (hidden !== undefined) c.document.hidden = hidden;
    for (const fn of listeners[type] ?? []) {
      fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    }
  };

  return {
    c,
    frame,
    plays,
    players,
    setClock(t) { clock = t; },
    hide(t) {
      clock = t;
      c.document.hidden = true;
      fire('visibilitychange', true);
      fire('pagehide');
    },
    show(t) {
      clock = t;
      c.document.hidden = false;
      fire('visibilitychange', false);
      fire('pageshow');
      frame.retry();
    },
    gesture(t) {
      clock = t;
      fire('pointerup');
      fire('click');
    },
  };
}

for (const handlerMode of ['both', 'installed']) {
  test(`S16-V01 (${handlerMode}): replacing a Hide-suspended room BGM resume preserves the B95 playback position instead of restarting at 0`, async () => {
    // GameFrame_HideNotify 0x3d768 / GameFrame_ShowNotify 0x3d748 + Approved ROP1-B95:
    // Hide pauses at 5.25s; first Show resumes in place at 5.25s while holding the
    // busy frame; second Hide suspends that resume and queues behind Show; second
    // Show replaces the suspended attempt and must restore 5.25s on Player 2.
    const h = createResumeVisibilityFixture({ screen: 'game', handlerMode });

    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
    assert.equal(h.plays.length, 1);
    h.plays[0].resolve();
    await settle();
    h.players[0].currentTime = 5.25;

    // First Hide/Show: resumes Player 1 in place at 5.25s; room Show holds busy frame.
    h.hide(6250);
    h.show(6500);
    await settle();
    assert.equal(h.players.length, 1);
    assert.equal(h.plays.length, 2);
    assert.equal(h.players[0].currentTime, 5.25);
    assert.equal(h.frame.busy, true);

    // Second Hide while Play 2 is still pending -> marks Play 2 suspended and queues Hide.
    h.hide(6520);
    assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);

    // Second Show -> replaces suspended Play 2 once with Player 2 at 5.25s.
    h.show(6540);
    await settle();
    assert.equal(h.players.length, 2, 'suspended resume replaced once');
    assert.equal(h.plays.length, 3);
    assert.equal(h.players[0].removed, true, 'abandoned Player 1 released');
    assert.equal(h.players[1].currentTime, 5.25, 'replacement restores held 5.25s position');

    // Single-replacement guard: extra gesture while replacement is pending coalesces.
    h.gesture(6550);
    await settle();
    assert.equal(h.players.length, 2, 'gesture coalesces onto active replacement');
    assert.equal(h.plays.length, 3);

    // Stale-settlement guard: late settlement of abandoned Player 1 is ignored.
    h.plays[1].resolve();
    await settle();
    h.frame.retry();
    await settle();
    assert.equal(h.frame.busy, true, 'stale settlement does not unlock Show barrier');
    assert.equal(h.players[1].currentTime, 5.25);

    // Settle active replacement and queued Hide 2 / Show 2 callbacks.
    for (let round = 0; round < 3; round += 1) {
      for (let i = 2; i < h.plays.length; i += 1) h.plays[i].resolve();
      await settle();
      h.frame.retry();
      await settle();
    }

    assert.equal(h.players.length, 2);
    assert.equal(h.players[1].currentTime, 5.25, 'final room position stays at 5.25s');
    assert.equal(h.frame.busy, false);
    assert.equal(h.c.frameLoop.nativeTimer.busy, false);
    assert.equal(h.c.audioOwner.snapshot().ok, true);

    // Control: main-menu Null-Show owner preserves 5.25s on Player 1 through the same notifications.
    const menu = createResumeVisibilityFixture({ screen: 'title', handlerMode });
    menu.c.ensureTrack('bgm:8', 7);
    menu.plays[0].resolve();
    await settle();
    menu.players[0].currentTime = 5.25;
    menu.hide(6250);
    menu.show(6500);
    await settle();
    menu.hide(6520);
    menu.show(6540);
    await settle();
    for (const p of menu.plays.slice(1)) p.resolve();
    await settle();
    menu.frame.retry();
    await settle();
    assert.equal(menu.players.length, 1);
    assert.equal(menu.players[0].currentTime, 5.25);
    assert.equal(menu.c.audioOwner.snapshot().ok, true);
  });
}

test('S16-V01: chained suspension of a replacement and HAVE_NOTHING loadedmetadata fallback both preserve the B95 resume offset', async () => {
  const h = createResumeVisibilityFixture({
    screen: 'game',
    handlerMode: 'both',
    throwSeekBeforeMetadata: true,
  });

  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
  h.players[0].emitLoadedMetadata();
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 5.25;

  // Hide 1 -> Show 1 (in-place resume on Player 1 at 5.25) -> Hide 2 -> Show 2 (Player 2).
  h.hide(2000);
  h.show(2100);
  await settle();
  h.hide(2120);
  h.show(2140);
  await settle();
  assert.equal(h.players.length, 2);
  // Player 2 threw on seek while readyState === 0; before metadata arrives currentTime is 0.
  assert.equal(h.players[1].currentTime, 0);

  // Hide 3 -> Show 3 while Player 2 is STILL pending: Player 3 replaces Player 2
  // and still carries the 5.25s B95 resume offset!
  h.hide(2160);
  h.show(2180);
  await settle();
  assert.equal(h.players.length, 3);
  h.players[2].emitLoadedMetadata();
  assert.equal(h.players[2].currentTime, 5.25, 'loadedmetadata applies preserved 5.25s offset on Player 3');

  for (let round = 0; round < 4; round += 1) {
    for (let i = 3; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players.length, 3);
  assert.equal(h.players[2].currentTime, 5.25);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
});

test('S16-V01 + S16-01: Options wakes a suspended B95 resume when a timer frame is busy and preserves its playback position', async () => {
  const h = createResumeVisibilityFixture({ screen: 'title', handlerMode: 'both' });

  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.players[0].currentTime = 5.25;
  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);

  // Hide 1 -> Show 1: Null-Show Options resumes Player 1 in place at 5.25s (Play 2 pending).
  h.hide(2000);
  h.show(2050);
  await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.plays.length, 2);
  assert.equal(h.players[0].currentTime, 5.25);

  // Hold pack1FrameDelivery busy during an async Options paint when Hide 2 arrives.
  let finishPaint;
  h.c.paintTitleMenuOverlay = () => new Promise((r) => { finishPaint = r; });
  h.setClock(2080);
  h.c.frameLoop(2080);
  await settle();
  assert.equal(h.frame.busy, true);

  // Hide 2 suspends Play 2; Show 2 wakes replacement Player 2 at 5.25s even in Options.
  h.hide(2100);
  assert.equal(h.c.audioOwner.nativeBgmPrepareSuspended(), true);
  h.show(2120);
  await settle();
  assert.equal(h.players.length, 2, 'Options wakes suspended B95 resume');
  assert.equal(h.players[1].currentTime, 5.25, 'Options replacement preserves 5.25s position');

  finishPaint('painted');
  await settle();
  for (let round = 0; round < 3; round += 1) {
    for (let i = 2; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players[1].currentTime, 5.25);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.audioOwner.snapshot().ok, true);
});

test('S16-V01: fresh track loads, cold suspended preparations, and approved room reloads still start at 0', async () => {
  // Even if createPlayer yields a non-zero initial currentTime, any fresh load,
  // cold suspended replacement, track switch, or markRoomTransition reload must seek to 0.
  const h = createResumeVisibilityFixture({
    screen: 'game',
    handlerMode: 'both',
    initialCurrentTimeOnCreate: 3.75,
  });

  // 1. Cold room load suspended across Hide/Show -> replacement starts at 0, not 3.75.
  h.frame.input('key', () => {
    const prepareBefore = h.c.audioOwner.nativeBgmPrepareProgress();
    h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
    h.c.queueNativeBgmPrepare(7, prepareBefore, true);
  });
  await settle();
  assert.equal(h.players[0].currentTime, 0, 'fresh map load seeks to 0');
  h.hide(1100);
  h.show(1150);
  await settle();
  assert.equal(h.players.length, 2);
  assert.equal(h.players[1].currentTime, 0, 'cold suspended replacement starts at 0');
  for (let round = 0; round < 3; round += 1) {
    for (let i = 1; i < h.plays.length; i += 1) h.plays[i].resolve();
    await settle();
    h.frame.retry();
    await settle();
  }
  assert.equal(h.players[1].currentTime, 0);

  // 2. Progress room BGM to 5.25s, then reload same key on room transition (Approved ROP1-B58/B75): starts at 0.
  h.players[1].currentTime = 5.25;
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  h.c.ensureTrack('bgm:2', 7, { nativeMapLoad: true });
  assert.equal(h.players.length, 3);
  assert.equal(h.players[2].currentTime, 0, 'same-key room transition reload starts at 0');
  h.plays[h.plays.length - 1].resolve();
  await settle();

  // 3. Switch to a different track after progressing to 5.25s: starts at 0.
  h.players[2].currentTime = 5.25;
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
  h.c.ensureTrack('bgm:3', 7, { nativeMapLoad: true });
  assert.equal(h.players.length, 4);
  assert.equal(h.players[3].currentTime, 0, 'track switch starts at 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-01-b145-softkey-hud-hit-boxes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-01-b145-softkey-hud-hit-boxes", async () => {
/**
 * Approved ROP1-B145 (S19-01, round 17): Strict upper bounds on Pack-1 in-game
 * soft-key and room HUD touch zones (with Approved ROP1-B92 and ROP1-B139 on
 * the same strict rule).
 *
 * Native APK reference (libroomofprey1.arm32):
 * - MainFrame_isPointInLine 0x4db1c..0x4db38:
 *   `cmp r0, r1; movlt r0, #0; bxlt lr; add r1, r2, r1; cmp r1, r0; movlt r0, #0; movge r0, #1`
 *   accepts `start <= p <= start + len` (len + 1 positions, upper edge inclusive).
 * - MainFrame_isPointInZone 0x4db3c..0x4db74:
 *   `cmp r0, r2; cmpge r1, r3; blt miss; add r2, ip, r2; cmp r0, r2; bgt miss; add r3, r0, r3; cmp r3, r1; movge r0, #1`
 *   accepts `zx <= x <= zx + zw && zy <= y <= zy + zh` (both upper edges inclusive).
 * - MainFrame_checkPointSoftKey2 0x4db78..0x4dbc0:
 *   declares `(W - 0x2a, H - 0x11, 0x28, 0x0f)` = `(198, 383, 40, 15)` on 240x400.
 * - MainFrame_checkPointSoftKey1 0x4dbcc..0x4dc10:
 *   declares `(0, H - 0x11, 0x28, 0x0f)` = `(0, 383, 40, 15)` on 240x400.
 * - MainFrame_checkPointSoftKey 0x4dc1c..0x4dc88:
 *   dispatches `'#'` (0x23) on softKey2 hit else `'*'` (0x2a) on softKey1 hit.
 * - EventMgr_checkTouchPoint 0x35788..0x3582c:
 *   non-select (`isSelectPopup == 0`) calls MainFrame_checkPointSoftKey at 0x357d4
 *   else sends OK (`-5` at 0x357e4); select phase 9 (`[em + 0x1e] == 9`) calls
 *   MainFrame_checkPointSoftKey2 at 0x35810 -> GMenuFrame_OnMsgGameMenu(1) (0x3b2b8)
 *   else EventMgr_checkTouchSelect (0x35670).
 * - GameFrame_checkTouchPoint 0x3c700..0x3c964:
 *   bottom band `MainFrame_isPointInLine(y, H - 0x14, 0x14)` = `(380, 20)`;
 *   x zones `[68, 89, 110, 131, 152, 0, 190]` with lengths `20` (`'1'`, `'3'`,
 *   `'7'`, `'9'`, `'0'`), `40` (`'*'`), and `50` (`CLR` `-16`).
 *
 * Approved ROP1-B145 (S19-01): Pack 1 uses strict upper bounds (`x < x0 + w`,
 * `y < y0 + h`), giving left MAP / B92 strip `x0..39, y383..397` and
 * room HUD band `y380..399` with `star 0..39`, icons `68..87`, `89..108`,
 * `110..129`, `131..150`, `152..171`, `CLR 190..239`. Packs 2-6 stay unchanged.
 *
 * Approved ROP1-B259 (S06-01): the drawn SKIP/MENU button is the 57x15
 * rounded backing at x183..239, y385..399 (GameFrame_drawGameSkip 0x3c9b4 /
 * GameFrame_drawGameRBack 0x3cac4, corner tables 0x6e46c/0x6e480). For those
 * two right-softkey zones Pack 1 now uses the drawn-button rule: x183..239,
 * y383..399 (the button plus the APK's two extra rows), superseding B145's
 * strict upper bounds and B139's x190 widening for them only. Every other
 * B145 zone above keeps its strict bounds.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ELF_PATH = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const MAPS_PATH = resolve(ROOT, 'public/assets/maps.json');
const SPRITES_PATH = resolve(ROOT, 'public/assets/sprites.json');
const HAVE_ELF = existsSync(ELF_PATH);
const HAVE_ASSETS = existsSync(MAPS_PATH) && existsSync(SPRITES_PATH);

const mapsJson = HAVE_ASSETS ? JSON.parse(readFileSync(MAPS_PATH, 'utf8')) : null;
const spritesJson = HAVE_ASSETS ? JSON.parse(readFileSync(SPRITES_PATH, 'utf8')) : null;

function makeOpeningHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  session.gamePack = { ...session.gamePack, id: pack };
  Object.assign(h.c, {
    session,
    lastSnap: session.snapshot(),
    lastGeometry: null,
    lastMapId: session.snapshot().mapId,
    isChoiceSoftkeyPoint,
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['isLeftSoftkeyPoint', 'eventZoneTapDecision', 'routeCanvasPointer']);
  let finger = 0;
  return {
    ...h,
    session,
    tap(x, y) {
      const ev = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, ev);
      h.c.pack1Gesture?.pointerUp(ev);
    },
  };
}

function makeEventHost({ pack = 1, script = '25ff070e02', strings = [{ id: 7, text: 'Line' }] } = {}) {
  const h = makeS05Host({ pack, script, strings });
  const tickSkip = [];
  const acks = [];
  const advances = [];
  const origTick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => {
    tickSkip.push(h.session.skipping);
    return origTick(...args);
  };
  const origAdvance = h.c.advanceInput;
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    backGestureInstalled: false,
    isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint,
    choiceOwnerLive: () => false,
    INSPECT: false,
    lastGeometry: null,
    dismissPopupOfType: type => acks.push(type),
    advanceInput: () => {
      advances.push(true);
      return origAdvance?.();
    },
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  let finger = 0;
  return {
    ...h,
    tickSkip,
    acks,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

function makeIdleHudHost(pack = 1) {
  const h = makeS05Host({ w: 275, h: 206, pack });
  const hudActions = [];
  const worldMoves = [];
  const origTouchMoveTo = h.session.touchMoveTo.bind(h.session);
  h.session.touchMoveTo = (x, y, opts) => {
    worldMoves.push({ x, y, axis: opts?.axis ?? null });
    return origTouchMoveTo(x, y, opts);
  };
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {},
    backGestureInstalled: false,
    backGestureScreen: null,
    isFrameErrorVisible: () => false,
    eventZoneTapDecision: () => null,
    hitTestHudBottom,
    viewportGeometry,
    isChoiceSoftkeyPoint,
    pointInRowInclusive,
    INSPECT: false,
    runAction: (_label, run) => run(h.c.request),
  });
  loadFunctions(h.c, [
    'routeCanvasPointer',
    'queueNativeWorldPoint',
    'consumeNativeWorldPoint',
    'choiceOwnerLive',
  ]);
  h.c.dispatchHudAction = action => hudActions.push(action);
  let finger = 0;
  return {
    ...h,
    hudActions,
    worldMoves,
    tapAndRender(x, y) {
      const ev = pointer(++finger, x, y);
      h.c.routeCanvasPointer({ x, y }, ev);
      if (pack === 1) h.c.consumeNativeWorldPoint();
    },
  };
}

test('ROP1-B145 ELF proof: MainFrame_isPointInLine/isPointInZone upper bounds and declared soft-key/HUD sizes', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  // MainFrame_isPointInLine 0x4db1c: add r1, r2, r1; cmp r1, r0; movlt r0, #0; movge r0, #1
  assert.equal(u32(0x4db28), 0xe0821001, 'add r1, r2, r1 @0x4db28');
  assert.equal(u32(0x4db2c), 0xe1510000, 'cmp r1, r0 @0x4db2c');
  assert.equal(u32(0x4db34), 0xa3a00001, 'movge r0, #1 (inclusive start+len) @0x4db34');
  // MainFrame_isPointInZone 0x4db3c: add r2, ip, r2; cmp r0, r2; bgt; add r3, r0, r3; cmp r3, r1; movlt #0; movge #1
  assert.equal(u32(0x4db50), 0xe1500002, 'cmp r0, r2 @0x4db50');
  assert.equal(u32(0x4db54), 0xca000005, 'bgt miss (inclusive x+w) @0x4db54');
  assert.equal(u32(0x4db68), 0xa3a00001, 'movge r0, #1 (inclusive y+h) @0x4db68');
  // MainFrame_checkPointSoftKey2 0x4db78: (W-0x2a, H-0x11, 0x28, 0x0f) = (198, 383, 40, 15)
  assert.equal(u32(0x4db90), 0xe3a0c028, 'softKey2 w = 40 @0x4db90');
  assert.equal(u32(0x4dba0), 0xe2433011, 'softKey2 y = H - 17 (383) @0x4dba0');
  assert.equal(u32(0x4dba4), 0xe3a0c00f, 'softKey2 h = 15 @0x4dba4');
  assert.equal(u32(0x4dba8), 0xe242202a, 'softKey2 x = W - 42 (198) @0x4dba8');
  // MainFrame_checkPointSoftKey1 0x4dbcc: (0, H-0x11, 0x28, 0x0f) = (0, 383, 40, 15)
  assert.equal(u32(0x4dbe4), 0xe3a0e028, 'softKey1 w = 40 @0x4dbe4');
  assert.equal(u32(0x4dbec), 0xe3a02000, 'softKey1 x = 0 @0x4dbec');
  assert.equal(u32(0x4dbf4), 0xe2433011, 'softKey1 y = H - 17 (383) @0x4dbf4');
  assert.equal(u32(0x4dbf8), 0xe3a0e00f, 'softKey1 h = 15 @0x4dbf8');
  // GameFrame_checkTouchPoint 0x3c700: band (H-0x14, 0x14) = (380, 20), icon len 0x14 (20), CLR len 0x32 (50), star len 0x28 (40)
  assert.equal(u32(0x3c7b0), 0xe3a02014, 'HUD band len = 20 @0x3c7b0');
  assert.equal(u32(0x3c7b8), 0xe2411014, 'HUD band y0 = H - 20 (380) @0x3c7b8');
  assert.equal(u32(0x3c7f4), 0xe3a02032, 'HUD CLR len = 50 @0x3c7f4');
  assert.equal(u32(0x3c880), 0xe3a02028, 'HUD star len = 40 @0x3c880');
});

test('Approved ROP1-B259 (S06-01): SKIP soft key covers the drawn box x183..239, y383..399; x182/y382 fall through to OK while (183,385), (238,398) and (239,399) start SKIP', () => {
  // Non-select dialogue EventMgr wait: outside the drawn button the ordinary
  // OK path still runs.
  for (const [x, y] of [[182, 398], [183, 382], [198, 382], [182, 383], [239, 382], [182, 399]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], false, `(${x},${y}) must NOT arm SKIP in Pack 1`);
    assert.equal(h.session.skipping, false);
    assert.equal(h.advances.length, 1, `(${x},${y}) falls through to ordinary OK advanceInput`);
  }
  for (const [x, y] of [[183, 385], [183, 399], [239, 385], [239, 399], [238, 398], [198, 383], [237, 397]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `(${x},${y}) inside the drawn SKIP button must arm SKIP`);
    assert.equal(h.advances.length, 0);
  }
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });

  // Shipped opening sequence (Surface S19): a tap outside the button (182,398)
  // cuts the initial delay as OK, while the drawn button corners start SKIP.
  // S06-01 (round 25): the opening phase is a script delay with no painted
  // button, so the grown B259 zone no longer applies there: the old button
  // corners (183,385), (238,398) and (239,399) now fall outside the pre-B259
  // B145 zone (x198..237, y383..397) and cut the delay as ordinary OK, while
  // (200,390) stays inside B145 and still starts SKIP.
  if (HAVE_ASSETS) {
    for (const [x, y] of [[182, 398], [183, 382], [183, 385], [238, 398], [239, 399]]) {
      const h = makeOpeningHost(1);
      h.tap(x, y);
      h.step();
      assert.equal(h.session.skipping, false, `opening tap at (${x},${y}) must not start SKIP`);
      assert.equal(h.session.effectSprite?.id, 1, `opening tap at (${x},${y}) falls through to OK`);
    }
    for (const [x, y] of [[200, 390]]) {
      const skipHit = makeOpeningHost(1);
      skipHit.tap(x, y);
      skipHit.step();
      assert.equal(skipHit.session.skipping, true, `opening tap at (${x},${y}) inside B145 still starts SKIP`);
    }
  }

  // Choice phase 0 (isSelectPopup == 0): the drawn-button SKIP zone applies to consumeNativeChoicePoint too.
  for (const [x, y, expected] of [
    [238, 398, true],
    [237, 398, true],
    [238, 397, true],
    [237, 397, true],
    [198, 383, true],
    [183, 385, true],
    [239, 399, true],
    [182, 398, false],
    [183, 382, false],
  ]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    h.tap(x, y);
    h.renderPoint();
    assert.equal(h.session.skipping, expected, `choice phase 0 tap at (${x},${y})`);
  }
});

test('Approved ROP1-B145 (S19-01) + ROP1-B92: left MAP soft key uses strict 40x15 (x0..39, y383..397); (40,390) misses while (39,397) hits, and events fall through to OK', () => {
  const probe = makeEventHost({ pack: 1 });
  assert.equal(probe.c.isLeftSoftkeyPoint(0, 383), true);
  assert.equal(probe.c.isLeftSoftkeyPoint(39, 397), true);
  assert.equal(probe.c.isLeftSoftkeyPoint(40, 390), false, '(40,390) no longer hits left soft key');
  assert.equal(probe.c.isLeftSoftkeyPoint(40, 398), false);
  assert.equal(probe.c.isLeftSoftkeyPoint(39, 398), false);
  assert.equal(probe.c.isLeftSoftkeyPoint(0, 398), false);
  assert.deepEqual({ ...probe.c.LEFT_SOFTKEY_ZONE }, { x0: 0, x1: 39, y0: 383, y1: 397 });

  // Approved ROP1-B92: both inside [0,40) x [383,398) and outside (40,390) / (40,398) fall through to OK during events.
  for (const [x, y] of [[0, 383], [39, 397], [40, 390], [40, 398], [39, 398]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.session.skipping, false);
    assert.equal(h.advances.length, 1, `event tap at (${x},${y}) falls through to OK`);
  }
});

test('Approved ROP1-B259 (S06-01): Pack-1 phase-9 choice MENU zone is the drawn button x183..239, y383..399', () => {
  // Tall 3-way choice whose bottom row spans x32..207 across y=383..398:
  // every pixel of the drawn box (183..239 x 383..399) opens
  // GMenuFrame_OnMsgGameMenu(1); (182,398) is outside the button and falls
  // through to EventMgr_checkTouchSelect (selecting row 2).
  const multi = Array.from({ length: 10 }, (_, i) => `L${i}`).join(';');
  const makeTallChoiceHost = () => {
    const base = makeS05Host({
      w: 275,
      h: 206,
      pack: 1,
      script: '320708090a030405',
      strings: [
        { id: 7, text: 'Choose' },
        { id: 8, text: multi },
        { id: 9, text: multi },
        { id: 10, text: multi },
      ],
    });
    const { c, session } = base;
    Object.assign(c, {
      nativeTitleReturnOwnsInput: () => false,
      noteGameTouchForGhostClick() {},
      backGestureInstalled: false,
      backGestureScreen: null,
      isFrameErrorVisible: () => false,
      eventZoneTapDecision: () => null,
      hitTestHudBottom,
      isChoiceSoftkeyPoint,
      pointInRowInclusive,
      INSPECT: false,
      runAction: (_label, run) => run(c.request),
      choiceOwner: {
        session,
        id: session.select.id,
        controller: createNativeChoice(choiceRequestFor(session.snapshot())),
        pendingPoint: null,
      },
    });
    loadFunctions(c, [
      'routeCanvasPointer', 'queueNativeChoicePoint', 'consumeNativeChoicePoint',
      'choiceOwnerLive', 'choiceTapRow', 'choiceConfirmRow',
    ]);
    let finger = 0;
    return {
      ...base,
      tapAndRender(x, y) {
        c.routeCanvasPointer({ x, y }, pointer(++finger, x, y));
        c.consumeNativeChoicePoint();
      },
    };
  };

  for (const [x, y] of [[183, 385], [190, 383], [197, 397], [198, 383], [237, 397], [239, 399]]) {
    const h = makeTallChoiceHost();
    h.tapAndRender(x, y);
    // S10-01: the Render-owned install commits after this tick's choice
    // paint; the notebook composes on the next 50 ms tick.
    assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true, `(${x},${y}) installs the choice reference notebook`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) composes the notebook from the next tick`);
    assert.equal(h.session.select.selected, 0);
  }

  const rowFallthrough = makeTallChoiceHost();
  const row2 = rowFallthrough.c.choiceOwner.controller.snapshot().rows[2];
  assert.ok(row2.y <= 398 && row2.y + row2.h - 1 >= 398, 'row 2 covers y=398');
  rowFallthrough.tapAndRender(182, 398);
  assert.equal(rowFallthrough.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,398) misses the drawn MENU button');
  assert.equal(rowFallthrough.menu.isOpen(), false, '(182,398) misses the drawn MENU button');
  assert.equal(rowFallthrough.session.select.selected, 2, '(182,398) falls through to checkTouchSelect on row 2');

  for (const [x, y] of [[182, 383], [182, 397], [198, 382], [239, 382], [20, 390], [5, 395]]) {
    const h = makeTallChoiceHost();
    h.tapAndRender(x, y);
    assert.equal(h.c.choiceOwner.pendingMenuOpen ?? null, null, `(${x},${y}) misses the drawn MENU button`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) misses the drawn MENU button`);
  }
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
});

test('Approved ROP1-B145 (S19-01): room HUD uses strict upper bounds (band y380..399; star 0..39; icons 68..87, 89..108, 110..129, 131..150, 152..171; CLR 190..239)', () => {
  // Right edges of star, the 5 shortcut icons (88, 109, 130, 151, 172), and CLR (240)
  // are consumed in-band gaps in Pack 1: neither HUD action nor world cursor runs.
  for (const x of [40, 88, 109, 130, 151, 172, 240]) {
    const h = makeIdleHudHost(1);
    h.tapAndRender(x, 390);
    assert.deepEqual(h.hudActions, [], `x=${x}, y=390 must not dispatch left HUD icon`);
    assert.deepEqual(h.worldMoves, [], `x=${x}, y=390 stays consumed in HUD band`);
  }

  // Declared inclusive interior edges (39, 87, 108, 129, 150, 171, 239 at y=380 and y=399) still dispatch.
  const expectedHits = [
    [39, 397, 'minimap'],
    [39, 399, 'minimap'],
    [87, 399, 'cursor-reset'],
    [108, 399, 'cycle-item'],
    [129, 399, 'chars'],
    [150, 399, 'keywords'],
    [171, 399, 'quicksave'],
    [239, 380, 'notebook'],
    [239, 399, 'notebook'],
  ];
  for (const [x, y, action] of expectedHits) {
    const h = makeIdleHudHost(1);
    h.tapAndRender(x, y);
    assert.deepEqual(h.hudActions, [action], `(${x},${y}) dispatches ${action}`);
  }

  // Band y=400 and y=379 are outside the HUD band.
  assert.equal(hitTestHudBottom(120, 379), null);
  assert.equal(hitTestHudBottom(120, 400), null);
  const y400Host = makeIdleHudHost(1);
  y400Host.tapAndRender(120, 400);
  assert.deepEqual(y400Host.hudActions, [], '(120,400) is outside HUD band y380..399');

  assert.equal(HUD_TOUCH_Y0, 380);
  assert.equal(HUD_TOUCH_Y1, 399);
  assert.deepEqual(HUD_HIT_RANGES.map(r => [r.x0, r.x1, r.action]), [
    [0, 39, 'minimap'],
    [68, 87, 'cursor-reset'],
    [89, 108, 'cycle-item'],
    [110, 129, 'chars'],
    [131, 150, 'keywords'],
    [152, 171, 'quicksave'],
    [190, 239, 'notebook'],
  ]);
});

test('Approved ROP1-B145 (S19-01): Packs 2-6 keep inclusive soft-key and HUD bounds unchanged', () => {
  // RoP2 dedicated HUD descriptors keep their inclusive APK bounds.
  assert.deepEqual(ROP2_HUD_EVENT_ZONES, {
    right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    left: { x0: 0, x1: 40, y0: 383, y1: 398 },
  });
  assert.deepEqual(hitTestHudBottom(238, 398, ROP2_HUD_DESCRIPTOR), { key: 'CLR', action: 'notebook' });

  // Shared-host Pack 2-6 paths keep (238,398) and HUD inclusive right edges unchanged.
  for (const pack of [2, 3, 4, 5, 6]) {
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack }), true);
    assert.equal(isChoiceSoftkeyPoint(238, 398, { skip: true, packId: pack }), true);

    const evt = makeEventHost({ pack });
    evt.tap(238, 398);
    assert.equal(evt.session.skipping, true, `pack ${pack} event (238,398) still starts SKIP`);

    const choice = makeS05TouchHost({ choice: true, pack });
    choice.tap(238, 398);
    assert.equal(choice.menu.isOpen(), true, `pack ${pack} choice (238,398) still opens softkey`);

    const hud = makeIdleHudHost(pack);
    hud.tapAndRender(88, 390);
    assert.deepEqual(hud.hudActions, ['cursor-reset'], `pack ${pack} shared-host HUD keeps x=88`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-approved-opening-reveal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-approved-opening-reveal", async () => {
/**
 * Round-26 review fix (S19-03 / S19-V01 / S19-V02 / S19-V03): the pack-1
 * typewriter must walk the corrected (served) text that layoutText laid out,
 * not the shipped rawText, because approved opening corrections (ROP1-B292,
 * ROP1-B293, ROP1-B295, ROP1-B296, ROP1-B297) change the served length and
 * every page rawStart/rawEnd and item rawIndex are offsets into the served
 * string.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 serves map strings verbatim, and the typewriter advances through
 * the served string with HF_GetNextLen 0x472c0 (char mode) / HF_GetNextWord
 * 0x47178 (word mode). The port's approved corrections are applied at
 * layout (tokenizeRawText); this test drives the real production host
 * (pagesForDialogue/tickDialogueReveal extracted from src/app.js) against a
 * live GameSession twice: production (shipped maps) vs expected (maps
 * patched so the entry already IS the corrected text, i.e. the native
 * reveal rule applied to the served string). Per-tick reveal sequences must
 * be identical, every page must end fully revealed (last glyph shown, page-
 * end arrow condition true), and 106:38 word mode must have no zero-glyph
 * tick (26 ticks).
 */

const { layoutText } = textModule;
// The production composition (tokenizeRawText): tutorial-icon corrections
// first, then opening-text corrections.
const servedDialogueText = (rawText, opts) => textModule.approvedOpeningText(
  textModule.approvedTutorialIconText(rawText, opts), opts,
);
const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);

const font = createBitmapFont(readAssetJson('font'));
const mapsJsonShipped = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');

const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));

const imageDimensions = {};
for (const map of mapsJsonShipped.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}

const mapText = (mapsJson, mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

/**
 * Targets: [mapId, textId]. Each covers one review item's length-changing
 * correction: 106:54/105:10 lengthen (S19-03), 106:52 shortens (S19-03),
 * 106:63 shortens (S19-V01), 106:36 shortens by 2 (S19-V02), 105:20/106:8
 * lengthen (S19-V03), 106:38 removes '; ' after 표시됨. (S19-V03 word mode).
 */
const TARGETS = [
  [106, 54],
  [105, 10],
  [106, 52],
  [106, 63],
  [106, 36],
  [105, 20],
  [106, 8],
  [106, 38],
];

function patchedMaps() {
  const clone = JSON.parse(JSON.stringify(mapsJsonShipped));
  for (const [mapId, textId] of TARGETS) {
    const ids = { packId: 1, mapId, textId };
    const entry = clone.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId);
    entry.text = servedDialogueText(entry.text, ids);
  }
  return clone;
}
const mapsJsonExpected = patchedMaps();

function createHost(session, mode) {
  const ctx = vm.createContext({
    session, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: mode,
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext([
    'advanceRevealOnce', 'flatPageItems', 'slicePageForReveal',
    'pagesForDialogue', 'tickDialogueReveal',
  ].map((n) => fnSource(n)).join('\n'), ctx);
  return ctx;
}

function stateOf(ctx) {
  const pages = ctx.pagesCache.pages;
  const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
  const items = ctx.flatPageItems(page);
  return {
    page: ctx.pageIndex,
    shown: ctx.revealShown,
    of: items.length,
    offset: ctx.pagesCache.nativeRawOffset,
    rawEnd: page.rawEnd,
    full: ctx.revealShown >= items.length && ctx.pagesCache.nativeRawOffset >= page.rawEnd,
    text: items.slice(0, ctx.revealShown)
      .map((it) => (it.kind === 'glyph' ? it.char : `[${it.letter}]`)).join(''),
  };
}

/** Run the typewriter of one textbox through every page; returns the trace. */
function traceTextbox(session, mode) {
  const ctx = createHost(session, mode);
  const snap0 = session.snapshot();
  const layout = dialogueLayout(snap0, snap0.effectSprite !== null);
  assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
  ctx.pagesForDialogue(snap0, layout); // birth frame primes pagesCache
  const trace = [];
  for (let guard = 0; guard < 2000; guard += 1) {
    const moved = ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    const st = stateOf(ctx);
    if (moved) {
      trace.push({ kind: 'tick', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full });
      continue;
    }
    trace.push({ kind: 'idle', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full, text: st.text });
    const proceed = { textbox: session.dialogue, result: 'pending' };
    ctx.tickDialogueReveal(session.snapshot(), session.dialogue, proceed);
    if (proceed.result === 'retire' || ctx.pagesCache.nativeTextboxRetired === true) break;
    assert.ok(proceed.result === 'serviced' || proceed.result === 'pending',
      `unexpected proceed result ${proceed.result}`);
  }
  return trace;
}

/** Drain a session to the target textbox; returns the trace (or null). */
function runTarget(mapsJson, clearCount, mapId, textId, mode) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(mapId);
  for (let guard = 0; guard < 20000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      if (snap.mapId === mapId && snap.dialogue?.textId === textId) {
        assert.equal(session.gamePack?.id, 1, 'session must be pack 1 for the native reveal branch');
        return traceTextbox(session, mode);
      }
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  return null;
}

/** First clearCount (0 then 1) at which the target is reached. */
function findClearCount(mapId, textId) {
  for (const cc of [0, 1]) {
    const session = new GameSession({ mapsJson: mapsJsonShipped, spritesJson, imageDimensions, clearCount: cc });
    session.loadMap(mapId);
    for (let guard = 0; guard < 20000 && session.snapshot().status === 'waiting'; guard += 1) {
      const snap = session.snapshot();
      if (snap.wait === 'dialogue') {
        if (snap.mapId === mapId && snap.dialogue?.textId === textId) return cc;
        session.advanceDialogue();
      } else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'select') session.respondSelect(0);
      else if (snap.wait === 'animation' || snap.wait === 'title') {
        session.didRender();
        session.tick();
      } else session.tick();
    }
  }
  return null;
}

for (const [mapId, textId] of TARGETS) {
  for (const mode of ['basic', 'word']) {
    test(`opening reveal walks the served text: map ${mapId}:${textId} ${mode} mode`, () => {
      const cc = findClearCount(mapId, textId);
      assert.ok(cc === 0 || cc === 1, `map ${mapId}:${textId} must be reached in the opening`);
      const shipped = mapText(mapsJsonShipped, mapId, textId);
      assert.notEqual(servedDialogueText(shipped, { packId: 1, mapId, textId }), shipped,
        `map ${mapId}:${textId} must carry a length-changing correction`);
      const prod = runTarget(mapsJsonShipped, cc, mapId, textId, mode);
      const exp = runTarget(mapsJsonExpected, cc, mapId, textId, mode);
      assert.ok(prod && exp, `map ${mapId}:${textId} must trace in both variants`);
      // The whole per-tick sequence (page, shown, offset, full) must equal
      // the native rule applied to the served string.
      assert.deepEqual(prod, exp,
        `map ${mapId}:${textId} ${mode}: production reveal must match the served-text reveal`);
      const idle = [...prod].reverse().find((r) => r.kind === 'idle');
      assert.ok(idle, `map ${mapId}:${textId} ${mode}: must idle on the last page`);
      assert.equal(idle.shown, idle.of, `map ${mapId}:${textId} ${mode}: last glyph revealed`);
      assert.ok(idle.offset >= idle.rawEnd, `map ${mapId}:${textId} ${mode}: nativeRawOffset reaches rawEnd`);
      assert.equal(idle.full, true, `map ${mapId}:${textId} ${mode}: page fully revealed (arrow condition)`);
      assert.ok(idle.text.endsWith('.'), `map ${mapId}:${textId} ${mode}: final '.' is typed`);
      if (mapId === 106 && textId === 38 && mode === 'word') {
        const ticks = prod.filter((r) => r.kind === 'tick');
        assert.equal(ticks.length, 26, '106:38 word mode must take exactly 26 ticks');
        for (let i = 1; i < ticks.length; i += 1) {
          assert.ok(ticks[i].shown > ticks[i - 1].shown,
            `106:38 word mode: tick ${i} must reveal at least one glyph (no empty tick)`);
        }
      }
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s19-b331-b332-approved-spelling.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s19-b331-b332-approved-spelling", async () => {
/**
 * Approved ROP1-B331 (S19-V01) and ROP1-B332 (S19-V02): spacing and naming
 * corrections in the pack-1 opening and first-room tutorials.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - EventMgr_getString 0x35280 (0x35284 bl 0x35218; 0x35298 ldr r3,[r2,#4];
 *   0x3529c add r0,r0,r3) returns the shipped map string byte-for-byte, so
 *   the APK prints the spacing slips '짜증난다. 짜증나.', '털어넣었다',
 *   '입수방법' and the spaced '단축 아이콘' as shipped. The strings below
 *   are those VFS copies.
 * - The port (src/render/text.js APPROVED_OPENING_TEXT) serves the standard
 *   spaced forms for ROP1-B331 and the solid '단축아이콘' for ROP1-B332 for
 *   those map/text ids only; the same words elsewhere stay as shipped.
 *
 * Each pair is applied only where its box keeps its pages and lines and no
 * wrapped line starts with punctuation (measured at production geometry,
 * dialogueLayout wrapWidth 218; '-' only on explicit ;- bullets). The
 * one-glyph break move of 105:7 and the unchanged breaks of 0:86 are pinned
 * exactly; pages and line counts never change.
 */

const { layoutText, approvedOpeningText: approvedOpeningTextFn, approvedTutorialIconText, servedDialogueText } = textModule;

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
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));
const iconWidths = rpt1Icons.map((img) => img.width);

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

/** B331 entries: [mapId, textId, shipped phrase, standard phrase]. */
const B331 = [
  [105, 3, '짜증난다. 짜증나.', '짜증 난다. 짜증 나.'],
  [105, 7, '털어넣었다', '털어 넣었다'],
  [106, 37, '입수방법', '입수 방법'],
];

/** B332: spaced phrase is served solid; icon letter for 0:86 stays approved. */
const SPACED = '단축 아이콘';
const SOLID = '단축아이콘';

function drainDialoguePairs(session) {
  const pairs = [];
  for (let guard = 0; guard < 6000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      pairs.push(snap);
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
  return pairs;
}

function drainSession(session) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  assert.equal(session.snapshot().status, 'done');
}

function drainUntilDialogue(session, predicate) {
  for (let guard = 0; guard < 5000 && session.snapshot().status === 'waiting'; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') {
      if (predicate(snap)) return snap;
      session.advanceDialogue();
    } else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') {
      session.didRender();
      session.tick();
    } else session.tick();
  }
  return null;
}

function glyphsOf(laid) {
  return laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items)
    .filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
}

function nospaceLines(laid) {
  return laid.pages.map((p) => p.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '')));
}

function firstGlyphOfEachLine(laid) {
  return laid.pages.flatMap((p) => p.lines.map((l) => {
    const chars = l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
    return chars[0] || '';
  }));
}

const PUNCT_START = new Set(['.', ',', '?', '!', ':', ';', '-', ')', ']', '}', '”', '’']);

function assertNoPunctStart(laid, label) {
  const served = laid.sourceText ?? '';
  for (const page of laid.pages) {
    for (const line of page.lines) {
      const chars = line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, '');
      const first = chars[0] || '';
      if (!PUNCT_START.has(first)) continue;
      if (first === '-') {
        // '-' is allowed only on an explicit ;- bullet line already in
        // shipped text, never on a wrapped continuation line.
        const firstItem = line.items.find((it) => it.kind === 'glyph');
        const idx = firstItem ? firstItem.rawIndex : -1;
        const bullet = idx > 0 && served[idx - 1] === ';' && served.includes(';-');
        if (bullet) continue;
      }
      assert.ok(false, `${label} line starts with punctuation: ${JSON.stringify(first)}`);
    }
  }
}

test('ROP1-B331 correction is scoped to Pack 1 and the exact shipped map/text ids', () => {
  for (const [mapId, textId, oldPhrase, newPhrase] of B331) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldPhrase), `map ${mapId}:${textId} ships ${oldPhrase}`);
    assert.ok(!shipped.includes(newPhrase) || oldPhrase === newPhrase, `map ${mapId}:${textId} does not already carry ${newPhrase}`);
    const corrected = servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newPhrase), `map ${mapId}:${textId} serves ${newPhrase}`);
    assert.ok(!corrected.includes(oldPhrase), `map ${mapId}:${textId} drops ${oldPhrase}`);
    assert.equal(servedDialogueText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    // 105:3 also keeps its ROP1-B293 fix.
    if (mapId === 105 && textId === 3) {
      assert.ok(corrected.includes('인적 없는'), 'map 105:3 keeps ROP1-B293 인적 없는');
      assert.ok(!corrected.includes('인적없는'), 'map 105:3 drops 인적없는');
    }
    assert.equal(servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped`);
    assert.equal(servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong textId keeps shipped`);
  }
  // These out-of-opening lines keep their own approved corrections (ROP1-B366 and Approved ROP1-B407 (S20-05)).
  const map47 = mapText(47, 20);
  if (map47.includes('짜증나는데')) {
    assert.equal(servedDialogueText(map47, { packId: 1, mapId: 47, textId: 20 }),
      map47.replace('짜증나는데', '짜증 나는데'),
      'map 47:20 짜증나는데 serves the ROP1-B366 correction');
  }
  const map24 = mapText(24, 18);
  if (map24.includes('털어넣고')) {
    assert.equal(servedDialogueText(map24, { packId: 1, mapId: 24, textId: 18 }),
      map24.replace('털어넣고', '털어 넣고'),
      'map 24:18 털어넣고 serves the ROP1-B407 correction');
  }
  // 105:3 pins the exact combined served string.
  const s1053 = mapText(105, 3);
  assert.equal(servedDialogueText(s1053, { packId: 1, mapId: 105, textId: 3 }),
    '비는 쳐오고 인적 없는 길에서 차는 퍼지고.. 짜증 난다. 짜증 나.');
});

test('ROP1-B331 layout keeps pages and lines with identical wraps except the pinned one-glyph moves', () => {
  // Production geometry: dialogueLayout wrapWidth 218, maxLines 3 for standard boxes.
  const session1 = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session1.loadMap(105);
  const pairs = drainDialoguePairs(session1);
  for (const [mapId, textId, oldPhrase, newPhrase] of B331) {
    const snap = pairs.find((s) => s.mapId === mapId && s.dialogue?.textId === textId);
    assert.ok(snap, `second-cycle opening must reach map ${mapId}:${textId}`);
    assert.equal(snap.dialogue.rawText, mapText(mapId, textId), 'session serves the shipped rawText');
    const layout = dialogueLayout(snap, snap.effectSprite !== null);
    assert.ok(layout, `dialogue layout must exist for map ${mapId}:${textId}`);
    const opts = {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      iconWidths, mapId, textId,
    };
    const laid = layoutText(snap.dialogue.rawText, { ...opts, packId: 1 });
    const shippedLaid = layoutText(snap.dialogue.rawText, { ...opts, packId: 2 });
    assert.equal(laid.pages.length, shippedLaid.pages.length, `map ${mapId}:${textId} page count`);
    assert.deepEqual(laid.pages.map((p) => p.lines.length),
      shippedLaid.pages.map((p) => p.lines.length), `map ${mapId}:${textId} lines per page`);
    // No line starts with punctuation ('-' only on explicit ;- bullets).
    assertNoPunctStart(laid, `map ${mapId}:${textId}`);
    // Pin the moved breaks exactly (one-glyph moves measured at production geometry).
    const nospace = (page) => page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    if (mapId === 105 && textId === 7) {
      assert.deepEqual(nospace(laid.pages[0]), ['대신가져온금연껌을몇개쥐고털어', '넣었다.'], '105:7 corrected lines');
      assert.deepEqual(nospace(shippedLaid.pages[0]), ['대신가져온금연껌을몇개쥐고털어넣', '었다.'], '105:7 shipped lines');
    }
    if (mapId === 105 && textId === 3) {
      // Both lines keep the same no-space glyphs; only spaces differ.
      assert.deepEqual(nospace(laid.pages[0]), nospace(shippedLaid.pages[0]), '105:3 no-space glyphs unchanged');
    }
    if (mapId === 106 && textId === 37) {
      laid.pages.forEach((page, pi) => {
        assert.deepEqual(nospace(page), nospace(shippedLaid.pages[pi]), `106:37 page ${pi} no-space glyphs`);
      });
    }
  }
});

test('ROP1-B332 correction is scoped to Pack 1 and composes with ROP1-B163 icon letter', () => {
  const raw036 = mapText(0, 36);
  const raw086 = mapText(0, 86);
  assert.ok(raw036.includes('단축 아이콘 f'), 'map 0 string 36 ships 단축 아이콘 f');
  assert.ok(raw036.includes('b단축아이콘'), 'map 0 string 36 also ships solid b단축아이콘');
  assert.ok(raw086.includes('단축 아이콘 f:'), 'map 0 string 86 ships 단축 아이콘 f:');
  assert.ok(raw086.includes('단축 아이콘 e:'), 'map 0 string 86 ships 단축 아이콘 e:');

  const served036 = servedDialogueText(raw036, { packId: 1, mapId: 0, textId: 36 });
  assert.ok(!served036.includes(SPACED), '0:36 drops 단축 아이콘');
  assert.ok(served036.includes('단축아이콘 f;'), '0:36 serves 단축아이콘 f');
  assert.ok(served036.includes('b단축아이콘'), '0:36 keeps b단축아이콘');
  assert.equal(servedDialogueText(raw036), served036, '0:36 omitted ids match');
  assert.equal(servedDialogueText(raw036, { packId: 2, mapId: 0, textId: 36 }), raw036,
    '0:36 pack 2 keeps shipped spacing');

  // 0:86: tutorial ROP1-B163 makes the first icon d; ROP1-B332 solidifies
  // only the second pair ('단축 아이콘 e:' -> '단축아이콘 e:') because
  // solidifying '단축 아이콘 d:' wraps '-조사' (hyphen at line start) at
  // width 218. The tutorial-only result is the intermediate spaced string;
  // the served dialogue text keeps '단축 아이콘 d:' spaced as shipped.
  const mid086 = approvedTutorialIconText(raw086, { packId: 1, mapId: 0, textId: 86 });
  assert.ok(mid086.includes('단축 아이콘 d:'), '0:86 tutorial-only still spaced d (ROP1-B163)');
  assert.ok(mid086.includes('단축 아이콘 e:'), '0:86 tutorial-only still spaced e');
  const served086 = servedDialogueText(raw086, { packId: 1, mapId: 0, textId: 86 });
  assert.ok(served086.includes('단축 아이콘 d:'), '0:86 keeps 단축 아이콘 d spaced as shipped (wraps -조사 at width 218)');
  assert.ok(!served086.includes('단축아이콘 d:'), '0:86 does not solidify 단축아이콘 d');
  assert.ok(!served086.includes('단축 아이콘 e:'), '0:86 drops 단축 아이콘 e');
  assert.ok(served086.includes('단축아이콘 e:'), '0:86 serves 단축아이콘 e (B332 solid second pair only)');
  assert.ok(!served086.includes('단축아이콘 f:'), '0:86 does not carry f');
  assert.equal(servedDialogueText(raw086), served086, '0:86 omitted ids match');
  assert.equal(servedDialogueText(raw086, { packId: 2, mapId: 0, textId: 86 }), raw086,
    '0:86 pack 2 keeps shipped (both f and spaced)');
  // Pin the exact final served strings.
  assert.equal(served086,
    '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.');
  // 0:36 composes with ROP1-B319 '두번째' -> '두 번째' on L81.
  assert.equal(served036,
    '{[SYSTEM : 인물 파일]&;;등장인물의 프로필이 등록 및 갱신된다. b단축아이콘으로 메뉴를 연 뒤 두 번째 [인물 파일] 항목으로 들어가서 확인할 수 있다.;단축아이콘 f;-위 내용은 키워드로 다시 확인할 수 있습니다.');
});

test('ROP1-B332 layout keeps pages and lines; production icons emit d/e with solid names', () => {
  // Map 0 string 36 (인물 파일 tutorial) is laid out at production geometry
  // mode1 (width 218, maxLines 22) — the same geometry the tutorial icon
  // test uses for map 0 text 36.
  const raw036 = mapText(0, 36);
  const opts36 = { font, width: 218, maxLines: 22, mode: 1, iconWidths, mapId: 0, textId: 36 };
  const laid36 = layoutText(raw036, { ...opts36, packId: 1 });
  const shipped36 = layoutText(raw036, { ...opts36, packId: 2 });
  assert.equal(laid36.pages.length, shipped36.pages.length, '0:36 page count');
  assert.deepEqual(laid36.pages.map((p) => p.lines.length), shipped36.pages.map((p) => p.lines.length), '0:36 lines per page');
  assertNoPunctStart(laid36, '0:36');
  // Same no-space glyphs (removing a space never adds a line; one line is one char shorter).
  laid36.pages.forEach((page, pi) => {
    const a = page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    const b = shipped36.pages[pi].lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
    assert.deepEqual(a, b, `0:36 page ${pi} no-space glyphs`);
  });
  const glyphs36 = glyphsOf(laid36);
  assert.ok(glyphs36.includes('단축아이콘'), '0:36 layout serves solid name');
  assert.ok(!glyphs36.includes(SPACED), '0:36 layout drops spaced name');
  const icons36 = laid36.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(icons36.map((it) => [it.iconIndex, it.letter]), [[1, 'b'], [5, 'f']], '0:36 icons are b,f (file icon kept)');

  // Map 0 string 86 is reached via door event 2 + sprite event 13 (function 26).
  const sess86 = new GameSession({ mapsJson, spritesJson, imageDimensions });
  sess86.loadMap(0);
  drainSession(sess86);
  assert.equal(sess86.inspect(2), true, 'door event 2 must fire');
  drainSession(sess86);
  assert.equal(sess86.inspect(13), true, 'sprite 0 event 13 must fire');
  const snap86 = drainUntilDialogue(sess86, (s) => s.dialogue?.textId === 86);
  assert.ok(snap86, 'map 0 func[26] must open textId 86');
  assert.equal(snap86.dialogue.rawText, mapText(0, 86));
  // Production host: real pagesForDialogue owners.
  const ctx = vm.createContext({
    session: sess86, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: 'basic',
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext(['advanceRevealOnce', 'flatPageItems', 'slicePageForReveal', 'pagesForDialogue', 'tickDialogueReveal']
    .map((n) => fnSource(n)).join('\n'), ctx);
  // Prime the host and read the fully revealed page via layoutText at production geometry.
  const snap = sess86.snapshot();
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  assert.ok(layout);
  const opts = { font, width: layout.wrapWidth, maxLines: layout.maxLines, iconWidths, mapId: 0, textId: 86 };
  const laid = layoutText(snap86.dialogue.rawText, { ...opts, packId: 1 });
  const shipped = layoutText(snap86.dialogue.rawText, { ...opts, packId: 2 });
  assert.equal(laid.pages.length, shipped.pages.length, '0:86 page count');
  assert.deepEqual(laid.pages.map((p) => p.lines.length), shipped.pages.map((p) => p.lines.length), '0:86 lines per page');
  assertNoPunctStart(laid, '0:86');
  const icons = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(icons.map((it) => [it.iconIndex, it.letter]), [[3, 'd'], [4, 'e']], '0:86 icons are d,e');
  const glyphs = glyphsOf(laid);
  assert.ok(glyphs.includes('단축아이콘'), '0:86 layout serves solid name (e pair)');
  assert.ok(glyphs.includes(SPACED), '0:86 layout keeps spaced name (d pair stays as shipped)');
  assert.equal(laid.sourceText, '{[SYSTEM : 아이템 사용(2/2)]&;;단축 아이콘 d: 아이템 사용 상태의 커서-조사 커서의 전환.;단축아이콘 e: 인벤토리에 소지한 아이템 순서대로 커서 전환.;-위 내용은 키워드로 다시 확인할 수 있습니다.', '0:86 layout serves spaced d and solid e');
  // Unchanged breaks: keeping '단축 아이콘 d:' spaced preserves every shipped
  // line break; only the second pair is solidified.
  const nospace = (page) => page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('').replace(/ /g, ''));
  const firstPage = laid.pages[0];
  const firstShipped = shipped.pages[0];
  assert.deepEqual(nospace(firstPage).slice(0, 5), [
    '[SYSTEM:아이템사용(2/2)]', '', '단축아이콘:아이템사용상태의커', '서-조사커서의전환.', '단축아이콘:인벤토리에소지한아이',
  ], '0:86 corrected first five lines (unchanged breaks)');
  assert.deepEqual(nospace(firstShipped).slice(0, 5), [
    '[SYSTEM:아이템사용(2/2)]', '', '단축아이콘:아이템사용상태의커', '서-조사커서의전환.', '단축아이콘:인벤토리에소지한아이',
  ], '0:86 shipped first five lines');
});

test('ROP1-B331/B332 SERVED_TEXT_OVERRIDES pin the shipped and served strings exactly', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['mf/_FILE_M_105', 3],
    ['mf/_FILE_M_105', 7],
    ['mf/_FILE_M_106', 37],
    ['mf/_FILE_M_00', 36],
    ['mf/_FILE_M_00', 86],
  ];
  for (const [bank, idx] of cases) {
    const o = overrides[bank]?.[idx];
    assert.ok(o, `${bank}#${idx} must be declared`);
    const mapId = parseInt(bank.slice('mf/_FILE_M_'.length), 10);
    assert.equal(o.vfs, mapText(mapId, idx), `${bank}#${idx} vfs must equal the served JSON string`);
    assert.equal(o.port, servedDialogueText(o.vfs, { packId: 1, mapId, textId: idx }),
      `${bank}#${idx} port must equal the served correction`);
    assert.notEqual(o.vfs, o.port, `${bank}#${idx} override must actually change the string`);
  }
  // 0:86 declares both approvals.
  assert.equal(overrides['mf/_FILE_M_00'][86].approvedId, 'ROP1-B163 + ROP1-B332');
  // 0:36 composes with ROP1-B319 on L81.
  assert.equal(overrides['mf/_FILE_M_00'][36].approvedId, 'ROP1-B319 + ROP1-B332');
  assert.equal(overrides['mf/_FILE_M_105'][3].approvedId, 'ROP1-B293 + ROP1-B331');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s20-approved-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s20-approved-text", async () => {
/**
 * Approved ROP1-B300..B309 (S20-01..S20-05, S20-V01..S20-V05, round 26):
 * owner-approved pack-1 text improvements (spelling, spacing, -이에요/-든가).
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_*
 * strings verbatim, and KeywordData_getDsc 0x4a840 (via CSV_getText
 * 0x4a7a4) serves i/RDI6_touch dsc strings verbatim; no text is changed on
 * the way to HF_DrawTextAnchorH3 0x47ccc/0x47f30. The port serves the
 * standard spellings/spacing for the named map/text ids and keyword rows
 * only (src/render/text.js APPROVED_OPENING_TEXT, src/resources/catalogs.js
 * getKeywordDsc); public/assets/maps.json and catalogs.json stay verbatim,
 * and every override is declared in SERVED_TEXT_OVERRIDES
 * (tools/asset-completeness-rop123.mjs) with its approved id.
 */

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
const { layoutText } = textModule;
const approvedOpeningText = (rawText, opts) => textModule.approvedOpeningText(rawText, opts);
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
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const iconAdvances = exactIconAdvances(rpt1Icons.map((img) => img.width));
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
const rawDsc = (id) => mapsJson && catalogs.groups['6'].rows[id].dsc;

function layoutGlyphs(rawText, mapId, textId, packId = 1) {
  const laid = layoutText(rawText, {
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
    laid,
  };
}

/** [mapId, textId, shipped word, standard word] for same-length swaps. */
const B300 = [
  [10, 13, '왠만하면', '웬만하면'],
  [31, 106, '왠만하면', '웬만하면'],
  [32, 68, '왠만한', '웬만한'],
  [51, 167, '왠 보드지', '웬 보드지'],
];

test('ROP1-B300 (S20-01): 웬/왠 mix-up corrections are scoped to Pack 1 and the exact map/text ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // The same word elsewhere belongs to other surfaces and stays as shipped:
  // map 50 string 101 uses '알텐데요'/'알 텐데요' correctly already; map 12
  // keeps its own '왠지' variants (only keywords 52/65/67 were corrected by B263).
  assert.equal(approvedOpeningText('마음이 든다.;이런 느낌은 왠만하면이다.', { packId: 1, mapId: 10, textId: 13 }),
    '마음이 든다.;이런 느낌은 왠만하면이다.', 'a different string under the same ids is never rewritten');
});

test('ROP1-B300 (S20-01): layout serves the corrected words with identical page breaks', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const shippedShape = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, shippedShape.pages, `map ${mapId}:${textId} page count`);
    assert.deepEqual(corrected.lines, shippedShape.lines, `map ${mapId}:${textId} lines per page`);
  }
});

test('ROP1-B300 (S20-01): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B300 (S20-01): SERVED_TEXT_OVERRIDES declare the four overrides', () => {
  for (const [mapId, textId, oldWord, newWord] of B300) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B300', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the dialogue spacing fixes. */
const B301_DIALOGUE = [
  [33, 97, '여러가지', '여러 가지'],
  [103, 12, '여러가지', '여러 가지'],
  [118, 71, '여러가지', '여러 가지'],
  [118, 72, '몇가지', '몇 가지'],
  [51, 121, '알수 없는', '알 수 없는'],
];
/** [keyword row, shipped word, standard word] for the keyword-page spacing fixes. */
const B301_KEYWORDS = [
  [17, '여러가지', '여러 가지'],
  [49, '여러가지', '여러 가지'],
];

test('ROP1-B301 (S20-02): spacing corrections are scoped to Pack 1 and the exact ids', () => {
  // Map 118 #72 also carries ROP1-B321 ('그 중 ' -> '그중 ').
  const expected301 = (mapId, textId, shipped) => {
    if (mapId === 118 && textId === 72) return shipped.replace('몇가지', '몇 가지').replace('그 중 ', '그중 ');
    return shipped;
  };
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, expected301(mapId, textId, shipped).replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  for (const [row, oldWord, newWord] of B301_KEYWORDS) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldWord), `kw${row} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} no longer serves ${oldWord}`);
    // Keyword 17 also carries ROP1-B320 ('듯 하다' -> '듯하다'),
    // ROP1-B338 ('질나쁜' -> '질 나쁜') and ROP1-B390 ('서류뭉치에' -> '서류 뭉치에').
    const expected = row === 17
      ? before.replaceAll(oldWord, newWord).replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에')
      : before.replaceAll(oldWord, newWord);
    assert.equal(after, expected, `kw${row} differs only by the correction`);
  }
  // Unrelated '여러가지' elsewhere (help texts aside, e.g. map 101, 109) stay as shipped.
  const other = mapText(101, 32);
  if (other.includes('여러가지')) {
    assert.equal(approvedOpeningText(other, { packId: 1, mapId: 101, textId: 32 }), other,
      'map 101:32 must stay as shipped');
  }
});

test('ROP1-B301 (S20-02): length-changing corrections keep every dialogue box within its lines', () => {
  // Each space adds 7px; line breaks shift but no box gains a page or a line.
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // Keyword pages at width 177 (DETAIL_BODY.w): page count unchanged.
  for (const [row] of B301_KEYWORDS) {
    const beforeRaw = rawDsc(row);
    const afterRaw = getKeywordDsc(catalogs, row);
    const fit = (raw) => layoutText(raw, { font, width: 177, maxLines: 32, packId: 2 });
    const before = fit(beforeRaw);
    const after = fit(afterRaw);
    assert.equal(after.pages.length, before.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B301 (S20-02): production path - layout and keyword pages serve corrected spacing', () => {
  for (const [mapId, textId, oldWord, newWord] of B301_DIALOGUE) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
  for (const [row, oldWord, newWord] of B301_KEYWORDS) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
  }
});

test('ROP1-B301 (S20-02): SERVED_TEXT_OVERRIDES declare the seven overrides', () => {
  for (const [mapId, textId] of B301_DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    const expectedId = (mapId === 118 && textId === 72) ? 'ROP1-B301 + ROP1-B321' : 'ROP1-B301';
    assert.equal(o.approvedId, expectedId, `${bank}#${textId} approved id`);
  }
  for (const [row] of B301_KEYWORDS) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    // Keyword 17 also carries ROP1-B338 ('질 나쁜') and ROP1-B390 ('서류 뭉치에').
    const expectedId = row === 17 ? 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390' : 'ROP1-B301';
    assert.equal(o.approvedId, expectedId, `i/RDI6_touch#${row} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B302 dialogue fixes. */
const B302 = [
  [112, 2, '오랫만', '오랜만'],
  [102, 77, '안되.', '안돼.'],
  [7, 20, '윗층보다', '위층보다'],
  [7, 22, '윗층의', '위층의'],
  [24, 48, '윗층으로', '위층으로'],
  [
    9, 57, '감시카메라가 있다던지, 비밀통로가 있다던지',
    '감시카메라가 있다든지, 비밀통로가 있다든지',
  ],
  [111, 16, '열쇠라던지', '열쇠라든지'],
  [117, 87, '쏴 죽이시던지', '쏴 죽이시든지'],
  [50, 83, '맞추면', '맞히면'],
  [118, 19, '맞추면', '맞히면'],
];

test('ROP1-B302 (S20-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // Map 22 string 60 is unreachable (its C10->F25 branch has no caller): left as shipped.
  const orphan = mapText(22, 60);
  assert.ok(orphan.includes('된다던지'), 'map 22 string 60 ships 된다던지');
  assert.equal(approvedOpeningText(orphan, { packId: 1, mapId: 22, textId: 60 }), orphan,
    'map 22:60 stays as shipped (unreachable)');
});

test('ROP1-B302 (S20-03): corrections keep every dialogue box within its lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(corrected.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // M102#77 serves '안돼.' (same glyph count as shipped, so the shipped breaks
  // stay exactly; '안 돼.' with a space would push '.' to the start of line 2).
  const shipped102 = layoutGlyphs(mapText(102, 77), 102, 77, 2);
  const corrected102 = layoutGlyphs(mapText(102, 77), 102, 77, 1);
  const perLine = (laid) => laid.pages.flatMap((p) => p.lines)
    .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  assert.deepEqual(perLine(corrected102.laid),
    perLine(shipped102.laid).map((s) => s.replace('안되.', '안돼.')),
    'map 102:77 keeps the shipped line breaks exactly');
  assert.ok(perLine(corrected102.laid).every((s) => !s.startsWith('.')),
    'map 102:77 has no line starting with punctuation');
  assert.ok(corrected102.glyphs.includes('안돼.'), 'map 102:77 lays out 안돼.');
  assert.equal(corrected102.pages, 1, 'map 102:77 stays one page');
  assert.deepEqual(corrected102.lines, [3], 'map 102:77 keeps 3 lines');
});

test('ROP1-B302 (S20-03): production path - layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B302) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B302 (S20-03): SERVED_TEXT_OVERRIDES declare the ten overrides', () => {
  for (const [mapId, textId] of B302) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B302', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B303 sofa line. */
const B303 = [
  [0, 44, '헤어진', '해어진'],
];

test('ROP1-B303 (S20-04): sofa examine correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B303) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B303 (S20-04): production path and SERVED_TEXT_OVERRIDES entry', () => {
  for (const [mapId, textId, oldWord, newWord] of B303) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B303', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B304 fixes. */
const B304 = [
  [114, 29, '일이예요', '일이에요'],
  [16, 51, '일이예요', '일이에요'],
  [32, 36, '일이예요', '일이에요'],
  [33, 28, '일이예요', '일이에요'],
  [0, 70, '사실이예요', '사실이에요'],
  [111, 44, '계단이예요', '계단이에요'],
  [29, 2, '방이예요', '방이에요'],
  [16, 21, '정은영이예요', '정은영이에요'],
  [32, 88, '열던가 부수던가', '열든가 부수든가'],
  [50, 94, '총이라던가 칼이라던가', '총이라든가 칼이라든가'],
  [1, 55, '끼우던 말던', '끼우든 말든'],
];

test('ROP1-B304 (S20-05): -이에요/-든가 corrections are scoped to Pack 1 and the exact ids', () => {
  // Map 1 #55 also carries ROP1-B319 (어느정도/할텐데) and map 111 #44
  // carries ROP1-B322 (도구 같은).
  const laterFixes = new Map([
    ['111:44', [['도구같은', '도구 같은']]],
    ['1:55', [['어느정도', '어느 정도'], ['할텐데', '할 텐데']]],
  ]);
  for (const [mapId, textId, oldWord, newWord] of B304) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    let expected = shipped.replace(oldWord, newWord);
    for (const [o2, n2] of laterFixes.get(`${mapId}:${textId}`) ?? []) expected = expected.replace(o2, n2);
    assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(approvedOpeningText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
    // Space-containing phrases can lose the wrapped space in the glyph
    // join (the native skip), so pin the served sourceText layout works on.
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.laid.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.laid.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  // Map 109 string 110 '있다던가' (an example listing, so '-든가') is corrected by ROP1-B351 (S09-03).
  const keep = mapText(109, 110);
  assert.ok(keep.includes('있다던가'), 'map 109 string 110 ships 있다던가');
  assert.equal(approvedOpeningText(keep, { packId: 1, mapId: 109, textId: 110 }),
    keep.replace('있다던가', '있다든가'), 'map 109:110 serves 있다든가 (ROP1-B351)');
});

test('ROP1-B304 (S20-05): production path and SERVED_TEXT_OVERRIDES entries', () => {
  for (const [mapId, textId, oldWord, newWord] of B304) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.laid.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.laid.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    const expectedId = (mapId === 111 && textId === 44) ? 'ROP1-B304 + ROP1-B322' : (mapId === 1 && textId === 55) ? 'ROP1-B304 + ROP1-B319' : 'ROP1-B304';
    assert.equal(o.approvedId, expectedId, `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B305 speaker line. */
const B305 = [
  [20, 10, '불어 있다', '붙어 있다'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B306 bottle line. */
const B306 = [
  [111, 27, '꺼내에', '꺼내어'],
];

test('ROP1-B306 (S20-V02): bottle line correction keeps the 2-line wrap exactly', () => {
  for (const [mapId, textId, oldWord, newWord] of B306) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    // Map 111 #27 also carries ROP1-B320 ('듯 했다') and ROP1-B321 ('아무것').
    assert.equal(corrected, shipped.replace(oldWord, newWord).replace('듯 했다', '듯했다').replace('아무 것', '아무것'), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B306 + ROP1-B320 + ROP1-B321', `${bank}#${textId} approved id`);
  }
});

/** [mapId, textId, shipped phrase, standard phrase] for the B307 dialogue line. */
const B307_DIALOGUE = [
  [30, 9, '아랫쪽에', '아래쪽에'],
];
/** [keyword row, shipped word, standard word] for the B307 keyword page. */
const B307_KEYWORDS = [
  [69, '아랫쪽', '아래쪽'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B308 excited line. */
const B308 = [
  [33, 52, '열띈', '열띤'],
];

/** [mapId, textId, shipped phrase, standard phrase] for the B309 wish line. */
const B309 = [
  [118, 93, '바래요', '바라요'],
];

test('ROP1-B309 (S20-V05): wish line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B309) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B309', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B308 (S20-V04): excited line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B308) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    assert.equal(shape.pages, 1, `map ${mapId}:${textId} stays one page`);
    assert.deepEqual(shape.lines, [1], `map ${mapId}:${textId} stays one line`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B308', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B307 (S20-V03): 아래쪽 corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B307_DIALOGUE) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
  for (const [row, oldWord, newWord] of B307_KEYWORDS) {
    const beforeDsc = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(beforeDsc.includes(oldWord), `kw${row} raw keeps typo ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} no longer serves ${oldWord}`);
    // Approved ROP1-B310 also corrects the room tag on row 69; the expected
    // combined text is declared here next to the correction.
    // Keyword 69 also carries ROP1-B336 ('벽의 긁힌 자국' heading, '천장').
    const expected = row === 69
      ? beforeDsc.replaceAll(oldWord, newWord).replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장')
      : beforeDsc.replaceAll(oldWord, newWord);
    assert.equal(after, expected, `kw${row} differs only by the correction`);
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
    // Keyword page at width 177 keeps its line count (measured 6 -> 6).
    const beforeFit = layoutText(beforeDsc, { font, width: 177, maxLines: 32, packId: 2 });
    const afterFit = layoutText(after, { font, width: 177, maxLines: 32, packId: 2 });
    assert.equal(afterFit.pages.length, beforeFit.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(afterFit.pages.map((p) => p.lines.length), beforeFit.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B307 (S20-V03): SERVED_TEXT_OVERRIDES declare both overrides', () => {
  for (const [mapId, textId] of B307_DIALOGUE) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, approvedOpeningText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B307', `${bank}#${textId} approved id`);
  }
  for (const [row] of B307_KEYWORDS) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    // Keyword 69 carries three approved corrections (ROP1-B307 + ROP1-B310 + ROP1-B336).
    const expectedId = row === 69 ? 'ROP1-B307 + ROP1-B310 + ROP1-B336' : 'ROP1-B307';
    assert.equal(o.approvedId, expectedId, `i/RDI6_touch#${row} approved id`);
  }
});

test('ROP1-B305 (S20-V01): speaker line correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B305) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = approvedOpeningText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(approvedOpeningText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), shipped,
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutGlyphs(shipped, mapId, textId, 1);
    assert.ok(shape.glyphs.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!shape.glyphs.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutGlyphs(shipped, mapId, textId, 2);
    assert.equal(shape.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(shape.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = SERVED_TEXT_OVERRIDES[1][bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, shipped, `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, corrected, `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B305', `${bank}#${textId} approved id`);
  }
});

/**
 * Length-changing S20 corrections reveal completely in char and word mode.
 *
 * The typewriter host (pagesForDialogue/tickDialogueReveal in src/app.js,
 * extracted here like tests/rop1-s19-approved-opening-reveal.test.js)
 * walks the laid-out (served) string, whose length differs by one glyph
 * for these entries (an inserted space). Per tick the production reveal
 * (shipped mapsJson, corrections applied at layout) must equal the
 * expected reveal (mapsJson patched so the entry already IS the
 * corrected text), and every page must end fully revealed. The textbox
 * is opened through the session's own startText (the production VM
 * setter the event path calls, op37 standard mode) because these
 * trigger-zone dialogues cannot be reached by a bare loadMap drain.
 */
const REVEAL_TARGETS = [
  [33, 97],
  [103, 12],
  [118, 71],
  [118, 72],
  [51, 121],
  [102, 77],
];

const servedS20 = (rawText, opts) => textModule.approvedOpeningText(
  textModule.approvedTutorialIconText(rawText, opts), opts,
);

function patchedMapsS20() {
  const clone = JSON.parse(JSON.stringify(mapsJson));
  for (const [mapId, textId] of REVEAL_TARGETS) {
    const ids = { packId: 1, mapId, textId };
    const entry = clone.maps.find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId);
    entry.text = servedS20(entry.text, ids);
  }
  return clone;
}
const mapsJsonExpectedS20 = patchedMapsS20();

function createRevealHost(session, mode) {
  const ctx = vm.createContext({
    session, bitmapFont: font, iconAdvances, layoutText, dialogueLayout,
    textRevealMode: mode,
    pagesCache: { key: null, pages: [] }, pageIndex: 0, revealShown: 0,
    gameFrame: 0, choiceOwner: null, portraits: { reset() {} },
  });
  vm.runInContext([
    'advanceRevealOnce', 'flatPageItems', 'slicePageForReveal',
    'pagesForDialogue', 'tickDialogueReveal',
  ].map((n) => fnSource(n)).join('\n'), ctx);
  return ctx;
}

function revealStateOf(ctx) {
  const pages = ctx.pagesCache.pages;
  const page = pages[Math.min(ctx.pageIndex, pages.length - 1)];
  const items = ctx.flatPageItems(page);
  return {
    page: ctx.pageIndex,
    shown: ctx.revealShown,
    of: items.length,
    offset: ctx.pagesCache.nativeRawOffset,
    rawEnd: page.rawEnd,
    full: ctx.revealShown >= items.length && ctx.pagesCache.nativeRawOffset >= page.rawEnd,
    text: items.slice(0, ctx.revealShown)
      .map((it) => (it.kind === 'glyph' ? it.char : `[${it.letter}]`)).join(''),
  };
}

function traceTextboxS20(session, mode) {
  const ctx = createRevealHost(session, mode);
  const snap0 = session.snapshot();
  const layout = dialogueLayout(snap0, snap0.effectSprite !== null);
  assert.ok(layout, 'dialogue layout must exist while waiting on dialogue');
  ctx.pagesForDialogue(snap0, layout); // birth frame primes pagesCache
  const trace = [];
  for (let guard = 0; guard < 2000; guard += 1) {
    const moved = ctx.tickDialogueReveal(session.snapshot(), session.dialogue, null);
    const st = revealStateOf(ctx);
    if (moved) {
      trace.push({ kind: 'tick', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full });
      continue;
    }
    trace.push({ kind: 'idle', page: st.page, shown: st.shown, of: st.of, offset: st.offset, rawEnd: st.rawEnd, full: st.full, text: st.text });
    const proceed = { textbox: session.dialogue, result: 'pending' };
    ctx.tickDialogueReveal(session.snapshot(), session.dialogue, proceed);
    if (proceed.result === 'retire' || ctx.pagesCache.nativeTextboxRetired === true) break;
    assert.ok(proceed.result === 'serviced' || proceed.result === 'pending',
      `unexpected proceed result ${proceed.result}`);
  }
  return trace;
}

/** Open the target standard textbox through the production VM setter. */
function openTextbox(mapsJsonVariant, mapId, textId, mode) {
  const session = new GameSession({ mapsJson: mapsJsonVariant, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(mapId);
  assert.equal(session.gamePack?.id, 1, 'session must be pack 1 for the native reveal branch');
  session.startText(37, [255, textId], { chunkId: 0, offset: 0 });
  session.wait = 'dialogue'; // what the op-37 caller (vm.js case 37) sets after startText
  return traceTextboxS20(session, mode);
}

for (const [mapId, textId] of REVEAL_TARGETS) {
  for (const mode of ['basic', 'word']) {
    test(`S20 length-changing reveal walks the served text: map ${mapId}:${textId} ${mode} mode`, () => {
      const shipped = mapText(mapId, textId);
      assert.notEqual(servedS20(shipped, { packId: 1, mapId, textId }), shipped,
        `map ${mapId}:${textId} must carry a length-changing correction`);
      const prod = openTextbox(mapsJson, mapId, textId, mode);
      const exp = openTextbox(mapsJsonExpectedS20, mapId, textId, mode);
      assert.ok(prod && exp, `map ${mapId}:${textId} must trace in both variants`);
      assert.deepEqual(prod, exp,
        `map ${mapId}:${textId} ${mode}: production reveal must match the served-text reveal`);
      const idle = [...prod].reverse().find((r) => r.kind === 'idle');
      assert.ok(idle, `map ${mapId}:${textId} ${mode}: must idle on the last page`);
      assert.equal(idle.shown, idle.of, `map ${mapId}:${textId} ${mode}: last glyph revealed`);
      assert.ok(idle.offset >= idle.rawEnd, `map ${mapId}:${textId} ${mode}: nativeRawOffset reaches rawEnd`);
      assert.equal(idle.full, true, `map ${mapId}:${textId} ${mode}: page fully revealed (arrow condition)`);
    });
  }
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s21-01-floor-rearm-period-switch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s21-01-floor-rearm-period-switch", async () => {
      const settle = __imp_2_settle;
// Native evidence (libroomofprey1.arm32):
// - _ZN18MIDASKernelManager9timerLoopEv 0x690ec: 0x69114 ldrb active [r8+0x18],
//   0x69130..0x69138 now > alarm, 0x6913c adds 10 / 0x69144..0x69224 admits iff
//   (now + 10) > alarm (strict; equality waits). No period is read: an armed
//   MCTimer keeps its alarm across any owner-rate change.
// - MyTimer_setFrameRate 0x566e8: 0x5670c 1000/fps, 0x56710 strd r0,r1,[_mTimer+8];
//   MyTimer_setFrameRateDefault 0x56740: 0x56750 ldrd [_mTimer+0x10], 0x56754 tail-b
//   0x566e8. Neither touches the armed MCTimer at _mTimer+0x18 (MC_knlSetTimer
//   0x620cc only arms from 0x62104/0x62128).
// - MyTimer_setTimerAfterPaint 0x56778: 0x56798..0x567a8 rawDelay = period - elapsed;
//   0x567dc cmp r6,#0x1e / 0x567e4 mov r6,#0x1e -> delay = max(30, rawDelay).
// - Notebook cancel: GMenuFrame_KeyPressed 0x3b144, 0x3b1b0 cmn r4,#0x10 (key -16)
//   -> 0x3b1e4 bl 0x35534 == 0 -> 0x3b1fc b GMenuFrame_Finalize 0x3b140 ->
//   GameFrame_SetElementFunc 0x3dbbc, 0x3dbcc bl MyTimer_setFrameRateDefault 0x56740.
//   Input is dispatched between nativeLoop calls, so the alarm armed by the last
//   notebook callback survives the period switch and still fires at now + 10 > due.
// - The bag icon is a web host control (ADAPTATION) that calls the same ordinary
//   close (closeNativeMenu) as the cancel key.
const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);
const BAG_CLICK_SOURCE = listenerSource('click', 'isUnconfirmedChoiceSnapshot(session.snapshot())');

function createHarness({ fps = 18, readCost = 0 } = {}) {
  let clock = 0;
  let menuOpen = false;
  let busyUntil = -Infinity;
  let pendingResolve = null;
  let workMs = 2;
  const menuStamps = [];
  const gameStamps = [];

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

  const recordPaint = (bucket) => {
    bucket.push(clock);
    busyUntil = clock + workMs;
    return new Promise((resolve) => {
      pendingResolve = resolve;
    });
  };

  const c = hostContext([
    'setGameFps',
    'commitNativeMenuOpen',
    'closeNativeMenu',
    'handleMenuEffect',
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
    SPLASH_CADENCE_MS,
    SPLASH_COUNTER_LIMIT,
    TITLE_FRAME_COUNT: 41,
    splashTickDue,
    resolveMenuAction,
    isUnconfirmedChoiceSnapshot,
    screen: 'game',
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
    gameTouchClock: () => {
      const value = clock;
      clock += readCost;
      return value;
    },
    requestAnimationFrame() {},
    audioOwner: {
      setVolume() {},
      stopBgm() {},
      markNativeRoomReturn() {},
      snapshot: () => ({ nativeRenderIntent: null }),
    },
    nativeMenu: {
      isOpen: () => menuOpen,
      open() { menuOpen = true; return true; },
      close() { menuOpen = false; return true; },
      // Native GMenuFrame_KeyPressed key -16 at top level returns close-menu;
      // the host executor (handleMenuEffect) performs closeNativeMenu.
      cancel() { return { effect: menuOpen ? 'close-menu' : 'none' }; },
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
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    unlockAudio() {},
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
    drawTitle: () => recordPaint(menuStamps),
    paintTitleMenuOverlay: () => recordPaint(menuStamps),
    renderGame: () => recordPaint(menuOpen ? menuStamps : gameStamps),
  });

  c.setGameFps(fps);

  // The real DOM bag-button listener (src/app.js) drives the ordinary close.
  const bagBtn = new EventTarget();
  bagBtn.addEventListener('click', vm.runInContext(`(${BAG_CLICK_SOURCE})`, c));

  return {
    c,
    session,
    menuStamps,
    gameStamps,
    setWork(w) { workMs = w; },
    clickBag() { bagBtn.dispatchEvent(new Event('click')); },
    async flushUpTo(t) {
      if (pendingResolve && busyUntil <= t) {
        clock = busyUntil;
        const resolve = pendingResolve;
        pendingResolve = null;
        resolve('painted');
        await settle();
      }
    },
    async poll(t) {
      await this.flushUpTo(t);
      clock = t;
      c.frameLoop(t);
      await this.flushUpTo(t);
    },
  };
}

// One notebook callback that starts at 1000 and paints for `workMs`; the
// floor-clamped re-arm lands at 1000 + workMs + 30.
async function openNotebookFrame(h, { period, workMs }) {
  h.setWork(workMs);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  h.c.commitNativeMenuOpen('options', false);
  await h.poll(1000);
  await h.flushUpTo(1000 + workMs);
  return h.c.frameLoop.nativeTimer;
}

// One ordinary game callback under `period`, same start/paint/work-floor rule.
async function openGameFrame(h, { period, workMs }) {
  h.setWork(workMs);
  h.c.frameLoop.nativeTimer = { period, deadline: 1000, busy: false, epoch: 0 };
  await h.poll(1000);
  await h.flushUpTo(1000 + workMs);
  return h.c.frameLoop.nativeTimer;
}

function closeBy(h, kind) {
  if (kind === 'key') h.c.handleMenuEffect(h.c.nativeMenu.cancel());
  else h.clickBag();
}

test('S21-01: a floor-clamped notebook deadline keeps the native now+10>due admission after the cancel key or bag button switches the owner period to 55/45/71', async () => {
  for (const { fps, period } of [{ fps: 18, period: 55 }, { fps: 22, period: 45 }, { fps: 14, period: 71 }]) {
    for (const kind of ['key', 'bag']) {
      const h = createHarness({ fps });
      const timer = await openNotebookFrame(h, { period, workMs: 26 });
      assert.equal(timer.deadline, 1056, `${kind}/${period}: armNow 1026 + floor 30`);
      assert.equal(timer.floorDeadline, 1056, `${kind}/${period}: floor-clamped reservation`);
      assert.equal(timer.floorPeriod, 50, `${kind}/${period}: armed under the notebook period`);
      closeBy(h, kind);
      assert.equal(timer.period, period, `${kind}/${period}: GameFrame_SetElementFunc restores the game period`);
      // MIDASKernelManager::timerLoop 0x69144..0x69224: equality still waits.
      await h.poll(timer.deadline - 10);
      assert.deepEqual(h.gameStamps, [], `${kind}/${period}: now + 10 === due waits`);
      // Native fires at the first sample with now + 10 > due, regardless of the
      // period stored after the alarm was armed.
      await h.poll(timer.deadline - 9);
      assert.deepEqual(h.gameStamps, [timer.deadline - 9], `${kind}/${period}: now + 10 > due admits`);
    }
  }
});

test('S21-01: a non-floor notebook deadline after the same close still waits for now >= deadline (Approved ROP1-B111)', async () => {
  for (const { fps, period } of [{ fps: 18, period: 55 }, { fps: 22, period: 45 }, { fps: 14, period: 71 }]) {
    for (const kind of ['key', 'bag']) {
      const h = createHarness({ fps });
      const timer = await openNotebookFrame(h, { period, workMs: 2 });
      assert.equal(timer.deadline, 1050, `${kind}/${period}: 1002 + 48`);
      assert.equal(timer.floorDeadline, null, `${kind}/${period}: no work floor`);
      closeBy(h, kind);
      assert.equal(timer.period, period);
      await h.poll(timer.deadline - 1);
      assert.deepEqual(h.gameStamps, [], `${kind}/${period}: non-floor gameplay deadline waits at due - 1`);
      await h.poll(timer.deadline);
      assert.deepEqual(h.gameStamps, [timer.deadline], `${kind}/${period}: admitted at the deadline`);
    }
  }
});

test('S21-01/ROP1-B266: steady period-50 floor re-arms wait for the pace boundary; 55->50 keeps the native due-9 rule', async () => {
  for (const hz of [60, 90, 120, 144]) {
    const vsyncMs = 1000 / hz;
    const h = createHarness({ fps: 18 });
    const timer = await openNotebookFrame(h, { period: 55, workMs: 26 });
    assert.equal(timer.deadline, 1056);
    // Approved ROP1-B266: pace 1000 + max(50,56) = 1056, and every period-50 successor waits for it without look-ahead, so admission happens at the first rAF on or after the pace boundary.
    assert.equal(timer.paceDeadline, 1056);
    const held = h.menuStamps.length;
    const expected = Math.trunc(1000 + Math.ceil((1056 - 1000) / vsyncMs) * vsyncMs);
    for (let k = 1; k < 80; k += 1) {
      const t = Math.trunc(1000 + k * vsyncMs);
      if (t < 1026) continue;
      await h.poll(t);
      if (h.menuStamps.length > held) break;
    }
    assert.deepEqual(h.menuStamps.slice(held), [expected], `${hz} Hz: steady notebook floor admits at the first rAF on or after the pace boundary (1056)`);
  }

  // 55 -> 50 (notebook open): the same armed alarm keeps the due-9 rule.
  {
    const h = createHarness({ fps: 18 });
    const timer = await openGameFrame(h, { period: 55, workMs: 26 });
    assert.equal(timer.floorPeriod, 55, 'game-owner floor deadline');
    h.c.commitNativeMenuOpen('options', false);
    assert.equal(timer.period, 50);
    await h.poll(timer.deadline - 10);
    assert.deepEqual(h.menuStamps, [], '55 -> 50: equality waits');
    await h.poll(timer.deadline - 9);
    assert.deepEqual(h.menuStamps, [timer.deadline - 9], '55 -> 50: due - 9 admits');
  }

  // Same-period reassignment (quicksave ack 6067 / minimap restore 8000 style).
  // Approved ROP1-B266: the true floor now waits for its pace boundary instead of due - 9.
  {
    const h = createHarness({ fps: 18 });
    const timer = await openGameFrame(h, { period: 55, workMs: 26 });
    h.c.frameLoop.nativeTimer.period = h.c.gameTickMs;
    assert.equal(timer.period, 55);
    await h.poll(timer.deadline - 10);
    assert.deepEqual(h.gameStamps, [1000], 'same period: equality waits');
    await h.poll(timer.deadline - 9);
    assert.deepEqual(h.gameStamps, [1000], 'ROP1-B266: due - 9 waits for the pace boundary');
    await h.poll(timer.deadline);
    assert.deepEqual(h.gameStamps, [1000, timer.deadline], 'ROP1-B266: the pace boundary admits');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
