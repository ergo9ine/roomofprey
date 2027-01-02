// Consolidated unit suite (17 source files): tests/unit/rop1/rop1-host-input-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { CHOICE_SOFTKEY_ZONE as __imp_4_CHOICE_SOFTKEY_ZONE, choiceRequestFor, isChoiceSoftkeyPoint, isSkipSoftkeyPoint, shortMenuLeafFor, SKIP_SOFTKEY_ZONE as __imp_5_SKIP_SOFTKEY_ZONE } from '../../../src/packs/rop1/domain/native-choice-state.js';
import * as choiceHost from '../../../src/packs/rop1/domain/native-choice-state.js';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { dismissAcquisition, isRoomIdle, movePlayerCursor } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, getGamePack, setActiveGamePack } from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController as __imp_2_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { createMiniGame, createMiniGameController as __imp_1_createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { HUD_LOGICAL_W, planHudForSnapshot, rightBackingRows } from '../../../src/platform/classic/native-hud.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { groupChildren, loadManifest, rgb565Of } from '../../../src/resources/assets.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createGestureGate } from '../../../src/ui/gesture-gate.js';
import { acquisitionIdentityOf, isOrdinaryPopupAckEvent, popupAckStillValid } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { createNativeChoice } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeNetworkMenu, keyForEvent as __imp_3_keyForEvent, mountNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { isPhoneKeyEvent as __imp_0_isPhoneKeyEvent } from '../../../src/packs/rop1/presentation/ui/native-phone-keys.js';
import { QUICKSAVE_PHASE_DONE, quickSaveHashKeyRoute } from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { createStartupSplash, SPLASH_COUNTER_LIMIT, splashRawKeyRoute } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createNativeTitleMenu, isEditingTarget, isNativeActivatableTarget, keyForEvent as titleKeyForEvent, mountNativeTitleMenu, TITLE_INPUT_GATE_MS } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { toggleFullscreen } from '../../../src/packs/rop1/adapters/chrome-frame.js';
import { combineInstructionHashKeyRoute, keyActionFor } from '../../../src/packs/rop1/adapters/input-router.js';
import { deleteNoticeBodyKeyRoute, deleteNoticeHostKeyAction } from '../../../src/packs/rop1/adapters/title-front.js';
import { eventZoneTapDecision, isLeftSoftkeyPoint } from '../../../src/packs/rop1/adapters/world-input.js';
import { LEFT_SOFTKEY_ZONE } from '../../../src/packs/rop1/adapters/state.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCtx, makeStubRenderer, pointer, readRop1HostFile, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { button, menuDocument } from '../../helpers/s07-dom.js';
import { appBrowser } from '../../helpers/s21-app-browser.js';
import { chromePath as resolveChromePath } from '../../helpers/chrome-path.mjs';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import test, { describe, it } from 'node:test';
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

// --- tests/rop1-s22-k02-numpad-owner-parity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k02-numpad-owner-parity", async () => {
/**
 * S22-K02: the two NumLock forms of one numpad key act as the same phone key.
 *
 * Native EventMgr_KeyPressed 0x378fc, non-select branch 0x37994..0x379ac:
 * 0x37998 isOkKey 0x51628 (-5 / 0x35) -> 0x379d0, 0x379a4 `cmn r6, #2`
 * (raw DPAD_DOWN -2) -> 0x379d0, 0x379ac `cmp r6, #0x23` ('#') -> skip or
 * closeEvtPopup; every other code returns at 0x37920. MainActivity.toWipiKey
 * (classes.dex code_off 0x3d634) maps Android KEYCODE_2/4/6/8 to WIPI
 * 50/52/54/56 and has no NumLock concept, so a numpad digit reported as
 * ArrowDown/Left/Right/Up with NumLock off is the same delivered digit.
 *
 * The test drives the real modular Pack-1 keydown listener and the real GameSession
 * for the three owners (dialogue, script delay, acquisition popups).
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const BODY = { tagName: 'BODY' };

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function createSession(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  return session;
}

function makeHost(command) {
  const session = createSession(command);
  const notices = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    token: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    doc: { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} },
    notify: message => notices.push(message),
    syncChrome: () => {},
    unlockAudio: () => {},
  });
  // The boot lane replaces a partial gate (no `issue`) with its generation
  // gate; install a complete generation-1 gate matching `request: 1` so the
  // dialogue-proceed guard observes the current token.
  let generation = 1;
  c.gate = {
    issue: () => { generation += 1; return generation; },
    current: () => generation,
    isCurrent: token => token === generation,
  };
  const keydown = event => c.handleDocumentKeyDown(event);
  const press = (key, code, extra = {}) => {
    const event = {
      type: 'keydown', key, code, repeat: false,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      shiftKey: false, target: BODY, activeElement: null,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
      ...extra,
    };
    keydown(event);
    return event;
  };
  return { session, press, notices };
}

const OWNERS = [
  { name: 'dialogue', command: [34, 7, 34, 8], acked: s => s.hasPendingNativeWaitAck() && s.nativeWaitAck?.kind === 'dialogue' },
  { name: 'delay', command: [14, 4], acked: s => s.delayTicks === 0 },
  { name: 'acquisition type0', command: [23, 0], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type1', command: [53, 0, 1], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type2', command: [56, 0, 2], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
];

// Chrome's NumLock-off .key for each numpad digit (US layout).
const OFF_KEY = ['Insert', 'End', 'ArrowDown', 'PageDown', 'ArrowLeft', 'Clear', 'ArrowRight', 'Home', 'ArrowUp', 'PageUp'];

test('S22-K02 real ArrowDown still acknowledges every dialogue/delay/popup owner', () => {
  for (const owner of OWNERS) {
    const h = makeHost(owner.command);
    h.press('ArrowDown', 'ArrowDown');
    assert.equal(owner.acked(h.session), true, owner.name);
  }
});

test('S22-K02 NumLock-on and NumLock-off forms of every numpad digit agree in each owner', () => {
  for (const owner of OWNERS) {
    for (let digit = 0; digit <= 9; digit += 1) {
      const on = makeHost(owner.command);
      const off = makeHost(owner.command);
      on.press(String(digit), `Numpad${digit}`);
      off.press(OFF_KEY[digit], `Numpad${digit}`);
      assert.equal(owner.acked(off.session), owner.acked(on.session),
        `${owner.name}: Numpad${digit} NumLock-on=${on.session.snapshot().wait} off=${off.session.snapshot().wait}`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-k03-numpadsubtract-hash.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k03-numpadsubtract-hash", async () => {
      const isPhoneKeyEvent = __imp_0_isPhoneKeyEvent;
      const createMiniGameController = __imp_1_createMiniGameController;
/**
 * S22-K03: one physical key is one phone key everywhere. MainActivity has a
 * single KEYCODE_POUND (18) that toWipiKey (classes.dex code_off 0x3d634)
 * forwards as ASCII35; every owner sees the same code. MiniGame_KeyProc's
 * ID3 table at 0x5446c sends 35 to 0x54c38 (slate layer 2), EventMgr_KeyPressed
 * 0x379ac..0x379c4 sets _bSkipEvent or closes the acquisition popup, and the
 * browser adapter already mapped NumpadSubtract to that '#' in the minigames.
 * This test pins the same NumpadSubtract alias in every pack-1 '#' owner.
 * Packs 2-6 keep the event.key-only '#' rule.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const BODY = { tagName: 'BODY' };
const HASH = { key: '#', code: 'Digit3', target: BODY };
const NUMPAD_MINUS = { key: '-', code: 'NumpadSubtract', target: BODY };
const guarded = extra => ({
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  defaultPrevented: false, repeat: false, target: BODY, activeElement: null, ...extra,
});

function ensureAppDom() {
  const element = () => ({
    hidden: false, disabled: false, textContent: '', innerHTML: '', style: {},
    addEventListener() {}, removeEventListener() {}, append() {}, click() {},
    setAttribute() {}, removeAttribute() {}, querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  });
  const canvas = () => ({ width: 0, height: 0, addEventListener() {}, getContext: () => ({ imageSmoothingEnabled: false }) });
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: id => (id === 'game' ? canvas() : element()),
    querySelector: () => null,
    addEventListener() {},
    createElement: tag => (tag === 'canvas' ? canvas() : element()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
}
ensureAppDom();

test('S22-K03 keyActionFor: NumpadSubtract is the same skip key as # in pack 1', () => {
  assert.deepEqual(keyActionFor(guarded(HASH)), { action: 'skip', allowRepeat: false });
  assert.deepEqual(keyActionFor(guarded(NUMPAD_MINUS)), { action: 'skip', allowRepeat: false });
});

test('S22-K03 phone-key gate, popup ack, quicksave, splash and combine instruction agree', () => {
  assert.equal(isPhoneKeyEvent(guarded(HASH)), true);
  assert.equal(isPhoneKeyEvent(guarded(NUMPAD_MINUS)), true);
  assert.equal(isOrdinaryPopupAckEvent(guarded(HASH), true, true), true);
  assert.equal(isOrdinaryPopupAckEvent(guarded(NUMPAD_MINUS), true, true), true);
  assert.equal(quickSaveHashKeyRoute(guarded(HASH), { phase: QUICKSAVE_PHASE_DONE, allowRepeat: true }), 'ack');
  assert.equal(quickSaveHashKeyRoute(guarded(NUMPAD_MINUS), { phase: QUICKSAVE_PHASE_DONE, allowRepeat: true }), 'ack');
  assert.equal(splashRawKeyRoute(guarded(HASH), true), 'consume');
  assert.equal(splashRawKeyRoute(guarded(NUMPAD_MINUS), true), 'consume');
  assert.equal(combineInstructionHashKeyRoute(guarded(HASH), { noticeKind: 'combine-instruction', allowRepeat: true }), 'ack');
  assert.equal(combineInstructionHashKeyRoute(guarded(NUMPAD_MINUS), { noticeKind: 'combine-instruction', allowRepeat: true }), 'ack');
});

test('S22-K03 packs 2-6 keep the event.key-only # rule', () => {
  const other = { ...guarded(NUMPAD_MINUS) };
  assert.equal(isOrdinaryPopupAckEvent(other), false);
  assert.equal(splashRawKeyRoute(other, false), null);
  assert.equal(splashRawKeyRoute(other), null);
});

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function makeHost(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  let generation = 1;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    token: 1,
    gate: { issue: () => { generation += 1; return generation; }, current: () => generation, isCurrent: token => token === generation },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    doc: { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} },
    notify: () => {},
    syncChrome: () => {},
    unlockAudio: () => {},
  });
  c.gate = { issue: () => { generation += 1; return generation; }, current: () => generation, isCurrent: token => token === generation };
  const keydown = event => c.handleDocumentKeyDown(event);
  const press = event => {
    const built = {
      type: 'keydown', key: event.key, code: event.code, repeat: false,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      shiftKey: false, target: BODY, activeElement: null,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };
    keydown(built);
    return built;
  };
  return { session, press };
}

test('S22-K03 dialogue and delay: NumpadSubtract sets _bSkipEvent exactly like #', () => {
  for (const command of [[34, 7, 34, 8], [14, 4]]) {
    for (const event of [HASH, NUMPAD_MINUS]) {
      const h = makeHost(command);
      h.press(event);
      assert.equal(h.session.snapshot().skipping, true, `${event.code} skips ${h.session.snapshot().wait}`);
    }
  }
});

test('S22-K03 room idle: both keys are consumed without a skip or a cursor move', () => {
  for (const event of [HASH, NUMPAD_MINUS]) {
    const h = makeHost([]);
    assert.equal(h.session.snapshot().wait, null);
    const before = h.session.snapshot().cursor;
    const pressed = h.press(event);
    assert.equal(pressed.defaultPrevented, true, event.code);
    assert.equal(h.session.snapshot().skipping, false);
    assert.deepEqual(h.session.snapshot().cursor, before);
  }
});

test('S22-K03 slate minigame: # and NumpadSubtract both select layer 2', () => {
  const clock = () => {
    let time = 0, next = 0;
    const callbacks = new Map();
    return {
      now: () => time,
      scheduler: {
        requestFrame(callback) { callbacks.set(++next, callback); return next; },
        cancelFrame(id) { callbacks.delete(id); },
      },
      frame(dt = 55) {
        time += dt;
        const due = [...callbacks.values()];
        callbacks.clear();
        for (const callback of due) callback(time);
      },
    };
  };
  for (const event of [{ key: '#', code: 'Digit3' }, { key: '-', code: 'NumpadSubtract' }]) {
    const time = clock(), session = createMiniGame(3);
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, { nativeKeyRender: true, now: time.now, scheduler: time.scheduler });
    try {
      time.frame();
      controller.routeKeyEvent({ key: '5', code: 'Digit5' });
      time.frame();
      controller.routeKeyUp({ key: '5', code: 'Digit5' });
      controller.routeKeyEvent(event);
      time.frame();
      assert.equal(session.snapshot().selectedLayer, 2, event.code);
    } finally { controller.destroy(); }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-k04-shift-keyup-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k04-shift-keyup-release", async () => {
/**
 * S22-K04: a key-up is matched to the held key by its physical code.
 *
 * Native:
 * - MainActivity.dispatchKeyEvent (classes.dex code_off 0x3d574) forwards the
 *   UP with toWipiKey (0x3d634) alone; the only KeyEvent accessors used are
 *   getKeyCode, getAction and getRepeatCount. Shift (getMetaState /
 *   getUnicodeChar) never changes the WIPI code, so the browser keyup
 *   { key: '*', code: 'Digit8' } (Shift pressed after the 8 went down) is the
 *   same KEYCODE_8 UP as an unshifted release.
 * - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode 0x8bdf0
 *   (0x3d03c..0x3d048, 0x3d058..0x3d064), so any UP ends the held direction.
 *
 * The test drives the real modular Pack-1 keydown/keyup listeners and the real
 * GameSession cursor latch; it fails while the release path sees '*' (42)
 * instead of the physical Digit8 (50) and leaves the direction held.
 */

function makeFixture() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let now = 1000;
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
  });
  // The S05 host already installs the real modular stack: drive its real
  // document keydown/keyup owners directly.
  const keydown = event => c.handleDocumentKeyDown(event);
  const keyup = event => c.handleDocumentKeyUp(event);
  return {
    ...h,
    setNow(t) { now = t; },
    down(key, code, extra = {}) {
      keydown({
        type: 'keydown', key, code, repeat: false, shiftKey: false,
        target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
      });
    },
    up(key, code, extra = {}) {
      keyup({
        type: 'keyup', key, code, repeat: false, shiftKey: false,
        target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
      });
    },
  };
}

const held = h => h.session.nativeCursorInput?.key ?? null;
const cursorY = h => h.session.snapshot().cursor.y;

test('S22-K04 Shift-changed top-row 8 UP releases the held UP direction', () => {
  const h = makeFixture();
  const y0 = cursorY(h);
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  const y1 = cursorY(h);
  assert.ok(y1 < y0, 'the held 8 moved the cursor up');
  assert.equal(held(h).nativeKey, 50, 'the held slot is the physical Digit8 (WIPI 50)');
  // Shift went down after the key; the browser reports the UP as '*'.
  h.setNow(1020); h.up('*', 'Digit8', { shiftKey: true });
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'the physical Digit8 UP ends the hold');
  const y2 = cursorY(h);
  h.setNow(1200); h.c.processNativeCursorInput();
  h.setNow(1400); h.c.processNativeCursorInput();
  assert.equal(cursorY(h), y2, 'a released direction never keeps moving');
});

test('S22-K04 control: an unshifted 8 UP still releases', () => {
  const h = makeFixture();
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50);
  h.setNow(1020); h.up('8', 'Digit8');
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});

test('S22-K04 a different physical key UP still leaves the held direction', () => {
  const h = makeFixture();
  h.setNow(1000); h.down('8', 'Digit8');
  h.setNow(1010); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50);
  // Shift+3 is the browser '#' alias; it is not the physical Digit8 key.
  h.setNow(1020); h.up('#', 'Digit3', { shiftKey: true });
  h.setNow(1030); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50, 'the # key-up must not release Digit8');
  // NumpadSubtract is the other '#' form; it is not the held key either.
  h.setNow(1040); h.up('-', 'NumpadSubtract');
  h.setNow(1050); h.c.processNativeCursorInput();
  assert.equal(held(h).nativeKey, 50, 'the NumpadSubtract key-up must not release Digit8');
  h.setNow(1060); h.up('8', 'Digit8');
  h.setNow(1070); h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-k05-pad-down-digit-ack.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-k05-pad-down-digit-ack", async () => {
/**
 * S22-K05 / Approved ROP1-B198: the keypad DOWN digit acknowledges a
 * dialogue, a script delay and an ordinary acquisition popup like DPAD_DOWN.
 *
 * Native EventMgr_KeyPressed 0x378fc accepts in its non-select branch only
 * OK (-5 / 0x35 via isOkKey 0x51628), raw DPAD_DOWN (-2, `cmn r6,#2` at
 * 0x379a4) and '#' (0x379ac); ASCII '8' (0x38) returns at 0x37920. Every
 * sibling owner pairs the two direction codes in key_UpDown 0x515f0:
 * -1/0x32 and -2/0x38. The APK therefore ignores the keypad DOWN digit here.
 * Owner decision 2026-10-28 (all pack-1 original bugs improved): the port
 * reproduces the APK today and now accepts the keypad DOWN digit as well.
 * Under the approved PC numpad map digit 2 is DOWN, so Digit2 and Numpad2
 * (both NumLock forms) acknowledge; the UP digit and all other digits keep
 * their native behaviour. The test drives the real modular Pack-1 keydown listener
 * and the real GameSession.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const BODY = { tagName: 'BODY' };

function map(id, command) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function makeHost(command) {
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  let generation = 1;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    token: 1,
    gate: { issue: () => { generation += 1; return generation; }, current: () => generation, isCurrent: token => token === generation },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    doc: { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} },
    notify: () => {},
    syncChrome: () => {},
    unlockAudio: () => {},
  });
  c.gate = { issue: () => { generation += 1; return generation; }, current: () => generation, isCurrent: token => token === generation };
  const keydown = event => c.handleDocumentKeyDown(event);
  const press = (key, code) => keydown({
    type: 'keydown', key, code, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    shiftKey: false, target: BODY, activeElement: null,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  });
  return { session, press };
}

const OWNERS = [
  { name: 'dialogue', command: [34, 7, 34, 8], acked: s => s.hasPendingNativeWaitAck() && s.nativeWaitAck?.kind === 'dialogue' },
  { name: 'delay', command: [14, 4], acked: s => s.delayTicks === 0 },
  { name: 'acquisition type0', command: [23, 0], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type1', command: [53, 0, 1], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
  { name: 'acquisition type2', command: [56, 0, 2], acked: s => s.popup === null && s.hasPendingNativeWaitAck() },
];

const DOWN_DIGIT_FORMS = [
  ['Digit2', '2', 'Digit2'],
  ['Numpad2 NumLock-on', '2', 'Numpad2'],
  ['Numpad2 NumLock-off', 'ArrowDown', 'Numpad2'],
  // Shift changes .key but not the physical Digit2 code: still the digit.
  ['Shift+Digit2', '@', 'Digit2'],
];

test('S22-K05 keypad DOWN digit acknowledges dialogue, delay and acquisition popups', () => {
  for (const owner of OWNERS) {
    for (const [label, key, code] of DOWN_DIGIT_FORMS) {
      const h = makeHost(owner.command);
      h.press(key, code);
      assert.equal(owner.acked(h.session), true, `${owner.name}: ${label}`);
    }
  }
});

test('S22-K05 real ArrowDown still acknowledges and the UP digit still does not', () => {
  for (const owner of OWNERS) {
    const down = makeHost(owner.command);
    down.press('ArrowDown', 'ArrowDown');
    assert.equal(owner.acked(down.session), true, `${owner.name}: ArrowDown`);
    for (const [key, code] of [['ArrowUp', 'ArrowUp'], ['ArrowUp', 'Numpad8'], ['8', 'Numpad8'], ['8', 'Digit8']]) {
      const up = makeHost(owner.command);
      up.press(key, code);
      assert.equal(owner.acked(up.session), false, `${owner.name}: ${key}/${code}`);
    }
  }
});

test('S22-K05 no other digit acknowledges (OK digit 5 keeps its native OK role)', () => {
  for (const owner of OWNERS) {
    for (const digit of ['0', '1', '3', '4', '6', '7', '9']) {
      for (const code of [`Digit${digit}`, `Numpad${digit}`]) {
        const h = makeHost(owner.command);
        h.press(digit, code);
        assert.equal(owner.acked(h.session), false, `${owner.name}: ${code}`);
      }
    }
    const ok = makeHost(owner.command);
    ok.press('5', 'Digit5');
    assert.equal(owner.acked(ok.session), true, `${owner.name}: Digit5 is native OK 0x35`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s22-r8-queued-resize-gesture.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-r8-queued-resize-gesture", async () => {
      const createMiniGameController = __imp_2_createMiniGameController;
/** S22-R8-02: a resize touch-up queued behind a busy frame must not close or
 * erase a newer touch gesture when that frame finishes.
 *
 * APK ground truth (classes.dex + libroomofprey1.arm32):
 * - GameSurface.onSizeChanged (DEX code_item 0x3d070 pc 0x03) calls
 *   GameSurface.cancelActiveTouches (DEX code_item 0x3cad0) on the UI thread:
 *   pc 0x1f invokes queueTouch(20, x, y, id) per active id, pc 0x25 clears
 *   activeTouches, and pc 0x28 sets acceptingGesture = false immediately.
 * - GameSurface.onTouchEvent (DEX code_item 0x3c878): pc 0x26..0x2b ACTION_DOWN
 *   runs cancelActiveTouches and sets acceptingGesture = true; pc 0x2e..0x32
 *   drops non-DOWN events while acceptingGesture is false; pc 0x67..0xa4
 *   admits up to two pointers into activeTouches and queues touch19/20/21.
 * - GameSurface.lambda$queueTouch$3 (DEX code_item 0x3cef8 pc 0x00..0x0d)
 *   checks started/failed/guestPaused and calls NativeBridge.touch; it never
 *   reads or mutates activeTouches or acceptingGesture on the GL drain.
 * - MenuFrame_checkTouchPoint (0x51eb0) -> Menu_ProcessTouchMenuList (0x51c64)
 *   tests the five main-menu rows at y = 99 + 37 * i, height = 30: first touch
 *   at (120, 200) selects row 2, and a second finger at (125, 275) after that
 *   point is consumed selects row 4 (0 -> 2 -> 4).
 * - MainFrame_setTouchReleaseTime (0x4e0c8) -> MiniGame_KeyReleased (0x53f20)
 *   releases an active ID1 hold on touch20 (UP).
 */

const menuProbe = `
globalThis.s22 = {
  evictRmmCache: () => {
    const srcs = groupChildren(manifest, 's/RMM').map(i => i.src);
    for (const key of renderer.cache.keys()) {
      if (srcs.some(src => key.startsWith(src))) renderer.cache.delete(key);
    }
  },
  state: () => ({
    screen,
    view: titleMenu?.state?.view ?? null,
    mainSelected: titleMenu?.state?.mainSelected ?? null,
    accepting: pack1Gesture?.accepting ?? null,
    trackedIds: pack1Gesture?.trackedIds ?? [],
    busy: pack1FrameDelivery?.busy ?? false,
    bgmKey: audioOwner?.snapshot?.()?.bgmKey ?? null,
    bgmOk: audioOwner?.snapshot?.()?.ok ?? false,
    halt: !!halt,
  }),
};`;

async function canvasPointForLogical(page, lx, ly) {
  return page.evaluate(({ x, y }) => {
    const r = globalThis.document.getElementById('game').getBoundingClientRect();
    return {
      clientX: r.left + r.width * ((x + 0.5) / 240),
      clientY: r.top + r.height * ((y + 0.5) / 400),
    };
  }, { x: lx, y: ly });
}

test('S22-R8-02: shipped title-to-main busy callback keeps a fresh touch gesture open across a queued resize release', async t => {
  const h = await appBrowser(t, { extraProbe: menuProbe });
  const { page } = h;
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => globalThis.s21App.snapshot().screen === 'splash', undefined, { polling: 10 });

  // Advance startup splash through normal ticks until the title owner is live.
  let boot;
  do {
    await h.pump(1);
    boot = await page.evaluate(() => globalThis.s22.state());
    assert.equal(boot.halt, false);
  } while (boot.screen === 'splash');
  assert.equal(boot.screen, 'title');
  assert.equal(boot.view, 'title');

  // Open TitleFrame's >9 frame input gate (TitleFrame_KeyPressed 0x5e1e8).
  await h.pump(12);

  // Approved ROP1-B109 (S16-03, round 9) keeps live BG08 playing across title
  // dismissal without reloading _S_BG_08.ogg; LoadFrame_Process case 4 (0x4d768 ->
  // MenuFrame_Initialize 0x521fc -> SS_LoadSprite 0x5dacc at 0x52234) decodes
  // s/RMM main-menu sprites synchronously on this transition. S07-V01 preloads
  // those sprites at boot (preflightStartupMainSprites), so evict the cached
  // children here to recreate the cold state, and hold those shipped responses
  // below so the real loader4 callback stays busy. The title finger stays held
  // into that busy window: native nativeLoop 0x6533c / nativeKeyHandleEvent
  // 0x653d4 share midas_mutex, so the queued touch waits and then reaches
  // MenuFrame_checkTouchPoint 0x51eb0 after frame 0 (S07-V01 base release
  // runs before pack1FrameDelivery.finish drains the queue).
  const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')));
  const rmmPaths = new Set(groupChildren(manifest, 's/RMM').map(img => img.src));
  const titleReady = await page.evaluate(() => globalThis.s22.state());
  assert.equal(titleReady.bgmKey, 'bgm:8');
  assert.equal(titleReady.bgmOk, true);
  await page.evaluate(() => { globalThis.s22.evictRmmCache(); });

  let releaseAssets;
  const assetsGate = new Promise(resolve => { releaseAssets = resolve; });
  t.after(() => releaseAssets());
  let heldRequests = 0;
  const heldPaths = [];
  await page.route('**/assets/**', async route => {
    heldRequests++;
    heldPaths.push(new URL(route.request().url()).pathname);
    await assetsGate;
    await route.fallback();
  });

  // Touch the title (id=3) and keep the finger held into the busy loader4 frame.
  const titlePt = await canvasPointForLogical(page, 120, 200);
  await page.evaluate(pt => {
    globalThis.document.getElementById('game').dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 3, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
  }, titlePt);

  // Pump one tick: processNativeTitleDismiss transitions to main and awaits cold menu assets.
  await page.evaluate(() => globalThis.s21App.pump());
  await page.waitForFunction(
    () => globalThis.s22.state().busy === true && globalThis.s22.state().view === 'main',
    undefined,
    { polling: 10 },
  );
  for (let i = 0; i < 50 && heldRequests === 0; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.ok(heldRequests > 0, 'the real title-to-main callback is awaiting shipped assets');
  assert.equal(
    heldPaths.some(path => path.includes('_S_BG_08.ogg')),
    false,
    'Approved ROP1-B109 (S16-03) keeps live BG08 without reloading _S_BG_08.ogg',
  );
  assert.ok(
    heldPaths.every(path => rmmPaths.has(path)),
    'loader4 awaits the evicted s/RMM menu sprites',
  );
  assert.deepEqual(await page.evaluate(() => globalThis.s22.state().trackedIds), [3]);

  // Resize while the callback is busy: observeHostLayout -> boundary.flush()
  // clears UI-thread tracking immediately and queues UP(3) into pack1FrameDelivery.
  await page.setViewportSize({ width: 361, height: 640 });
  await page.waitForFunction(
    () => globalThis.s22.state().accepting === false && globalThis.s22.state().trackedIds.length === 0,
    undefined,
    { polling: 10 },
  );

  // Old finger lifts (dropped at ingress because acceptingGesture is false),
  // then a fresh primary touch (id=4) presses main-menu row 2 (120, 200) while still busy.
  const row2Pt = await canvasPointForLogical(page, 120, 200);
  const beforeFinish = await page.evaluate(pt => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 3, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 0,
    }));
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
    return globalThis.s22.state();
  }, row2Pt);
  assert.equal(beforeFinish.busy, true);
  assert.equal(beforeFinish.accepting, true);
  assert.deepEqual(beforeFinish.trackedIds, [4]);

  // Finish the busy title-to-main callback: queued UP(3) then DOWN(4) drain in FIFO order.
  releaseAssets();
  await page.waitForFunction(() => globalThis.s22.state().busy === false, undefined, { polling: 10 });

  const afterDrain = await page.evaluate(() => globalThis.s22.state());

  // MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
  // the admitted touch(120, 200) selected row 2; pump one render so the menu consumes it.
  await h.pump(1);
  assert.equal(await page.evaluate(() => globalThis.s22.state().mainSelected), 2);

  // Second finger (id=5, non-primary) over main-menu row 4 (125, 275) must be admitted.
  const row4Pt = await canvasPointForLogical(page, 125, 275);
  const afterSecondDown = await page.evaluate(pt => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 5, pointerType: 'touch', isPrimary: false,
      clientX: pt.clientX, clientY: pt.clientY, button: 0, buttons: 1,
    }));
    return globalThis.s22.state();
  }, row4Pt);
  await h.pump(1);
  const row4Selected = await page.evaluate(() => globalThis.s22.state().mainSelected);

  // Lifting both fingers closes the gesture cleanly without leaking tracked ids.
  const afterAllUp = await page.evaluate(({ p2, p4 }) => {
    const canvas = globalThis.document.getElementById('game');
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 5, pointerType: 'touch', isPrimary: false,
      clientX: p4.clientX, clientY: p4.clientY, button: 0, buttons: 1,
    }));
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', {
      bubbles: true, cancelable: true, composed: true,
      pointerId: 4, pointerType: 'touch', isPrimary: true,
      clientX: p2.clientX, clientY: p2.clientY, button: 0, buttons: 0,
    }));
    return globalThis.s22.state();
  }, { p2: row2Pt, p4: row4Pt });

  assert.equal(row4Selected, 4, 'selection advances 0 -> 2 -> 4');
  assert.equal(afterDrain.accepting, true, 'draining old resize UP(3) must not close the new gesture');
  assert.deepEqual(afterDrain.trackedIds, [4]);
  assert.equal(afterDrain.bgmKey, 'bgm:8');
  assert.equal(afterDrain.bgmOk, true);
  assert.equal(afterSecondDown.accepting, true);
  assert.deepEqual(afterSecondDown.trackedIds, [4, 5]);
  assert.equal(afterAllUp.accepting, false);
  assert.deepEqual(afterAllUp.trackedIds, []);
  assert.deepEqual(h.errors, []);
});

class HostPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

test('S22-R8-02: queued resize release does not erase a reused mouse pointerId or drop its ID1 hold release', t => {
  // Desktop mouse reuses pointerId 1 across gestures. With the old queued
  // gesture.up(1, true) in deliverRelease, draining the resize UP deleted the
  // newly admitted pointerId 1 from trackedIds and closed accepting, causing
  // the real pointerup to be dropped and leaving Dry heating unattended.
  const savedWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const win = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: win });
  t.after(() => {
    if (savedWindow) Object.defineProperty(globalThis, 'window', savedWindow);
    else delete globalThis.window;
  });

  let nowMs = 1000;
  let rect = { left: 0, top: 0, width: 240, height: 400 };
  const gesture = createGestureGate();
  const frame = createBusyFrame({ ready: () => true });

  const session = new MiniGameSession({ id: 1 });
  const ctl = createMiniGameController(session, {
    gesture,
    busyFrame: frame,
    nativeDryerInput: true,
    autoStart: false,
    now: () => nowMs,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  t.after(() => ctl.destroy());
  // Enter interactive Dry play (popup 0 -> -1).
  session.dispatch({ type: 'confirm' });
  ctl.step();
  assert.equal(session.snapshot().popup, -1);

  // Wire the real production bindPackHostInput + installBusyFrameInput on one DOM-like parent->canvas path.
  const doc = new EventTarget();
  doc.hidden = false;
  doc.tagName = 'DOCUMENT';
  doc.defaultView = { PointerEvent: HostPointerEvent, KeyboardEvent: HostPointerEvent };
  let stopped = false;
  const origAdd = doc.addEventListener.bind(doc);
  doc.addEventListener = (type, fn, opts) => origAdd(type, event => {
    if (stopped) return;
    const origStop = event.stopImmediatePropagation?.bind(event);
    event.stopImmediatePropagation = () => { stopped = true; origStop?.(); };
    fn(event);
  }, opts);
  const canvas = {
    tagName: 'CANVAS',
    dataset: {},
    getBoundingClientRect: () => rect,
    closest: () => null,
    dispatchEvent(event) {
      stopped = false;
      Object.defineProperty(event, 'target', { configurable: true, value: canvas });
      doc.dispatchEvent(event);
      if (!stopped && !event.defaultPrevented && event.type === 'pointerdown') {
        const pt = event.rop1GuestPoint ?? { x: event.clientX, y: event.clientY };
        const adm = ctl.notePointerDown(event.pointerId ?? 1, {
          x: pt.x, y: pt.y, isPrimary: true, event,
        });
        if (adm.admitted) {
          // Dry cell press latches point + OK (MiniGame_checkTouchRegion 0x52c20 -> KeyPressed 0x53ff0).
          // S24-01: the queued point carries its admitting pointer id, and
          // the OK hold it starts belongs to that pointer.
          ctl._pendingNativeDryerPoint = { x: pt.x, y: pt.y, pointerId: event.pointerId ?? 1 };
          ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
          ctl.step();
          if (session.snapshot().holding !== null) ctl._dryerHoldPointerId = event.pointerId ?? 1;
        }
      }
      return !event.defaultPrevented;
    },
  };

  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    doc,
    canvas,
    screen: 'game',
    paused: false,
    halt: null,
    appHidden: false,
  });
  // The boundary lane resolves its frame-delivery/gesture handles through
  // the host api/ports cells; point them at this test's busy frame + gate.
  context.api.pack1Gesture = gesture;
  context.api.pack1FrameDelivery = frame;
  context.ports.pack1Gesture = gesture;
  context.ports.pack1FrameDelivery = frame;
  context.runtime.pack1Gesture = gesture;
  context.runtime.pack1FrameDelivery = frame;
  context.pack1Gesture = gesture;
  context.pack1FrameDelivery = frame;
  canvas.ownerDocument = doc;
  installBusyFrameInput({
    owner: doc,
    frame,
    isGuestKey: () => false,
    pointerTarget: () => canvas,
    gesture,
  });
  context.bindPackHostInput(
    gesture,
    context.pack1InputLive,
    event => event.rop1GuestPoint ?? {
      x: Math.floor((event.clientX - rect.left) * 240 / rect.width),
      y: Math.floor((event.clientY - rect.top) * 400 / rect.height),
    },
    entry => ctl.deliverTouchUp(entry.id),
  );

  // 1. Busy callback begins; mouse (id=1) presses Dry cell 3 (120, 175).
  const lock = frame.begin();
  canvas.dispatchEvent(new HostPointerEvent('pointerdown', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 120, clientY: 175,
  }));
  assert.deepEqual(gesture.trackedIds, [1]);

  // 2. Canvas resizes during the busy callback: observeHostLayout flushes at ingress.
  rect = { left: 0, top: 0, width: 480, height: 800 };
  win.dispatchEvent(new Event('resize'));
  assert.equal(gesture.accepting, false);
  assert.deepEqual(gesture.trackedIds, []);

  // 3. Old mouse press lifts (dropped at ingress), then a fresh mouse press (id=1)
  //    lands on Dry cell 0 (logical 90, 151 -> client 180, 302) before the frame ends.
  canvas.dispatchEvent(new HostPointerEvent('pointerup', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 240, clientY: 350,
  }));
  canvas.dispatchEvent(new HostPointerEvent('pointerdown', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 180, clientY: 302,
  }));
  assert.equal(gesture.accepting, true);
  assert.deepEqual(gesture.trackedIds, [1]);

  // 4. Busy callback finishes: old DOWN(1) + resize UP(1) release cell 3, then
  //    fresh DOWN(1) starts holding cell 0 without erasing the new mouse tracking.
  frame.finish(lock);
  const afterFinish = { accepting: gesture.accepting, trackedIds: gesture.trackedIds };
  assert.equal(session.snapshot().holding?.index, 0);

  nowMs += 550;
  ctl.step();
  assert.equal(session.snapshot().heat[0], 550);

  // 5. Real mouse release (id=1) must be admitted and release the Dry hold with 3000ms grace.
  canvas.dispatchEvent(new HostPointerEvent('pointerup', {
    bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse',
    isPrimary: true, button: 0, clientX: 180, clientY: 302,
  }));
  assert.equal(session.snapshot().holding, null, 'fresh mouse UP must reach MiniGame_KeyReleased');
  assert.equal(afterFinish.accepting, true, 'draining old UP(1) must not close the fresh mouse gesture');
  assert.deepEqual(afterFinish.trackedIds, [1], 'draining old UP(1) must not delete the fresh mouse id');
  assert.equal(gesture.accepting, false);
  assert.deepEqual(gesture.trackedIds, []);

  nowMs += 1000;
  ctl.step();
  assert.equal(session.snapshot().heat[0], 550, '3000ms warm grace freezes the released cell');
});

test('L24c-01: Pack 1 preflightStartupTitleArt defers MenuFrame s/RMM until loader4 while Packs 2-6 preload all groups', async () => {
  // LoadFrame_Process 0x4d6d4 cases 2/3 (0x4d808 -> loadCommon 0x5bf24, 0x4d820 ->
  // LoadFrame_loadtitleBack 0x4d4a0 + TitleFrame_Initialize 0x5e23c) load common +
  // title art; s/RMM (0x6e610) is loaded in case 4 (0x4d768 -> MenuFrame_Initialize
  // 0x521fc -> SS_LoadSprite 0x5dacc at 0x52234).
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const loads = [];
    // The real lane imports `singleImage`/`groupChildren` directly, so give
    // it a synthetic manifest with one image per title record (src = name,
    // matching the former stubbed helpers' urls) instead of stubbing them.
    const recordNames = ['i/RTBP', 's/RPA', 's/RMT', 's/RMM', 's/RMNO', 'p/RMMT', 'p/RMGM', 'p/RMKW', 'c/RPT1'];
    const manifest = {
      recordByName: new Map(recordNames.map((name, index) => [name, { imageIds: [index + 1] }])),
      imageById: new Map(recordNames.map((name, index) => [index + 1, { src: name, format: 'png' }])),
    };
    let generation = 0;
    const gate = {
      issue: () => { generation += 1; return generation; },
      current: () => generation,
      isCurrent: token => Number.isInteger(token) && token === generation && token > 0,
    };
    const context = createRop1HostContext({
      GAME_PACK: { id: pack },
      gate,
      manifest,
      screen: 'splash',
      renderer: {
        loadImage: async (url, format, options) => {
          loads.push({ url, format, options });
          return {};
        },
      },
    });
    context.gate = gate;
    const token = gate.issue();
    context.splash = { retired: false, token };
    context.screen = 'splash';
    await context.preflightStartupTitleArt(token);
    const startupUrls = loads.map(entry => entry.url);
    if (pack === 1) {
      assert.equal(startupUrls.includes('s/RMM'), false, 'Pack 1 startup preflight must not load MenuFrame s/RMM');
      for (const expected of ['i/RTBP', 's/RPA', 's/RMT', 's/RMNO', 'p/RMMT', 'p/RMGM', 'p/RMKW', 'c/RPT1']) {
        assert.equal(startupUrls.includes(expected), true, `Pack 1 startup preflight still loads ${expected}`);
      }
      loads.length = 0;
      await context.resolveTitleArt();
      const menuRmm = loads.find(entry => entry.url === 's/RMM');
      assert.ok(menuRmm, 'MenuFrame resolveTitleArt loads s/RMM in loader4');
      assert.equal(menuRmm.options?.discardGamma, true);
    } else {
      assert.equal(startupUrls.includes('s/RMM'), true, `Pack ${pack} keeps existing startup preflight`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-01-ranking-code-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-01-ranking-code-keys", async () => {
      const keyForEvent = __imp_3_keyForEvent;
      const isPhoneKeyEvent = __imp_0_isPhoneKeyEvent;
// S23-01: the Pack-1 ranking menu must accept the physical phone keys that
// the Android host forwards, not only the browser's typed event.key.
//
// Native ground truth (libroomofprey1.arm32, re-derived):
// - MainActivity.toWipiKey (classes.dex code_item 0x3d634) forwards
//   KEYCODE_4/5/6 as WIPI ASCII '4'/'5'/'6' (0x34/0x35/0x36),
//   KEYCODE_DPAD_LEFT/RIGHT as -3/-4, KEYCODE_ENTER/DPAD_CENTER as -5 and
//   KEYCODE_BACK as -16 to every guest owner.
// - NetMenu_KeyPressed 0x5939c: page 0 at 0x593f4..0x593fc accepts -5 and
//   0x35 -> NetMenu_ChangeNetState(1) 0x58254. Pages 1/2 at
//   0x5946c..0x5948c accept -3/0x34 and -4/0x36 to toggle _iNetworkSel
//   0x8f960, and -5/0x35 at 0x594a4..0x594a8 / 0x594e4..0x5950c calls
//   Network_Rank_Use 0x57648 (sel 0) or MenuFrame_SetElementFunc 0x51ee4
//   (sel 1).
// - MenuFrame_KeyPressed 0x51fdc -> 0x51ff0 compares ASCII '5' and enters
//   NetMenu_OnMsgOpen(0) 0x586f8 from main row 3.
// A browser numeric keypad with NumLock off reports key 'Clear' for Numpad5,
// and a non-US layout types '(' on Digit5; both still carry the physical
// phone key. Packs 2-6 keep the event.key-only mapping.

const NUMPAD5_NUMLOCK_OFF = { key: 'Clear', code: 'Numpad5', location: 3 };
const AZERTY_DIGIT5 = { key: '(', code: 'Digit5' };
const AZERTY_DIGIT4 = { key: "'", code: 'Digit4' };
const AZERTY_DIGIT6 = { key: '-', code: 'Digit6' };
const CODE_ONLY_LEFT = { key: 'Unidentified', code: 'ArrowLeft' };
const CODE_ONLY_RIGHT = { key: 'Unidentified', code: 'ArrowRight' };
const CODE_ONLY_ESCAPE = { key: 'Unidentified', code: 'Escape' };

test('S23-01: Pack-1 ranking keyForEvent normalizes physical Digit/Numpad codes', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 queues exactly the nonzero
  // toWipiKey 0x3d634 results, so the phone-key gate and the ranking router
  // must agree on the same physical keys.
  assert.equal(isPhoneKeyEvent(NUMPAD5_NUMLOCK_OFF), true);
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF, true), 'ok',
    'Numpad5 with NumLock off is the phone digit 5');
  assert.equal(keyForEvent(AZERTY_DIGIT5, true), 'ok',
    'unshifted AZERTY Digit5 is the phone digit 5');
  assert.equal(keyForEvent(AZERTY_DIGIT4, true), 'left',
    'the phone digit 4 toggles _iNetworkSel (0x5946c..0x59470)');
  assert.equal(keyForEvent(AZERTY_DIGIT6, true), 'right',
    'the phone digit 6 toggles _iNetworkSel (0x59478..0x5947c)');
  assert.equal(keyForEvent(CODE_ONLY_LEFT, true), 'left');
  assert.equal(keyForEvent(CODE_ONLY_RIGHT, true), 'right');
  assert.equal(keyForEvent(CODE_ONLY_ESCAPE, true), 'back');

  // KEYCODE_STAR ('*') and KEYCODE_POUND ('#') are separate native keys;
  // Shift+8 on Digit8 and Shift+3 on Digit3 must not become digits.
  assert.equal(keyForEvent({ key: '*', code: 'Digit8', shiftKey: true }, true), null);
  assert.equal(keyForEvent({ key: '#', code: 'Digit3', shiftKey: true }, true), null);

  // Packs 2-6 keep the event.key-only mapping.
  for (const event of [NUMPAD5_NUMLOCK_OFF, AZERTY_DIGIT5, AZERTY_DIGIT4,
    AZERTY_DIGIT6, CODE_ONLY_LEFT, CODE_ONLY_RIGHT, CODE_ONLY_ESCAPE]) {
    assert.equal(keyForEvent(event, false), null);
  }
  assert.equal(keyForEvent({ key: '5', code: 'Numpad5' }), 'ok',
    'NumLock-on numpad 5 already typed the phone digit');
  assert.equal(keyForEvent({ key: 'Escape', code: 'Escape' }), 'back');
});

function mounted(packId) {
  const doc = menuDocument();
  const root = doc.createElement('div');
  const intents = [];
  const controller = createNativeNetworkMenu({ packId });
  const mount = mountNativeNetworkMenu(doc, root, controller, {
    onIntent: (intent) => intents.push(intent),
  });
  return { doc, root, intents, controller, mount };
}

test('S23-01: mounted Pack-1 ranking stage runs pages 0/1 from Clear/Numpad5 and AZERTY digits', () => {
  const h = mounted(1);
  try {
    const first = h.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 1, 'Numpad5 advances summary page 0 -> consent page 1');
    assert.equal(h.controller.state.sel, 0);

    const right = h.mount.element.fire('keydown', { ...AZERTY_DIGIT6 });
    assert.equal(right.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 1, 'AZERTY Digit6 selects No (0x59478)');
    const left = h.mount.element.fire('keydown', { ...AZERTY_DIGIT4 });
    assert.equal(left.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 0, 'AZERTY Digit4 selects Yes (0x5946c)');

    const codeOnlyRight = h.mount.element.fire('keydown', { ...CODE_ONLY_RIGHT });
    assert.equal(codeOnlyRight.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 1);
    const codeOnlyLeft = h.mount.element.fire('keydown', { ...CODE_ONLY_LEFT });
    assert.equal(codeOnlyLeft.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 0);

    const confirmYes = h.mount.element.fire('keydown', { ...AZERTY_DIGIT5 });
    assert.equal(confirmYes.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 3, 'sel 0 confirm runs Network_Rank_Use (0x594a8)');

    // Shift+8 / Shift+3 are the native wildcard keys, never digits.
    for (const event of [{ key: '*', code: 'Digit8', shiftKey: true },
      { key: '#', code: 'Digit3', shiftKey: true }]) {
      const before = h.controller.state;
      const ev = h.mount.element.fire('keydown', event);
      assert.equal(ev.defaultPrevented, false);
      assert.equal(h.controller.state, before);
    }
  } finally {
    h.mount.unmount();
  }

  const no = mounted(1);
  try {
    no.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    no.mount.element.fire('keydown', { ...AZERTY_DIGIT6 });
    assert.equal(no.controller.state.sel, 1);
    no.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(no.controller.state.netState, 1, 'sel 1 confirm returns to main, not connecting');
    assert.deepEqual(no.intents.at(-1), {
      type: 'return-main', selection: 3, restoreBgm: 8, reason: 'select-no',
    });
  } finally {
    no.mount.unmount();
  }

  const back = mounted(1);
  try {
    const ev = back.mount.element.fire('keydown', { ...CODE_ONLY_ESCAPE });
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(back.intents.at(-1), {
      type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel',
    });
  } finally {
    back.mount.unmount();
  }

  // Packs 2-6 keep their event.key-only mount mapping.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = mounted(packId);
    try {
      const ev = other.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
      assert.equal(ev.defaultPrevented, false);
      assert.equal(other.controller.state.netState, 0);
      assert.equal(other.controller.state.sel, 0);
    } finally {
      other.mount.unmount();
    }
  }
});

// The real modular Pack-1 document keydown owner, its real keyActionFor gate and the
// real routeRankingKey function (extracted from the production source).
function appRankingKeyHarness(packId = 1) {
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
  const tracks = [];
  const overlay = { controller, layer, token: 7, painted: false, mount: null };
  overlay.mount = mountNativeNetworkMenu(doc, layer, controller, {
    isSuspended: () => context.rankingOverlay !== overlay,
  });
  button(overlay.mount.element, 'network-ok').focus();

  let generation = 7;
  const gate = {
    issue: () => { generation += 1; return generation; },
    current: () => generation,
    isCurrent: (token) => token === generation,
  };
  const context = createRop1HostContext({
    doc,
    GAME_PACK: { id: packId },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    splash: null,
    session: null,
    lastSnap: null,
    request: 7,
    token: 7,
    lastPanelSig: 'sig',
    gate,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent: titleKeyForEvent,
    rankingKeyForEvent: keyForEvent,
    isNativeActivatableTarget,
    isEditingTarget,
    isPhoneKeyEvent,
    unlockAudio() {},
    toggleSoundMuted() {},
    toggleFullscreen() {},
    rankingOverlay: overlay,
    exitOverlay: null,
    secondary: null,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    ensureTrack: (...args) => tracks.push(args),
    paintRankingOverlay() {},
    refreshTitleMount() {},
    syncChrome() {},
    syncTitleDestinationMusic() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    handleTitleIntent() { return null; },
  });
  context.gate = gate;
  context.doc = doc;
  // The choice-terminal lane resolves its pack through the process-wide
  // registry (`getActiveGamePack()`), not `c.GAME_PACK`; publish this
  // harness's pack for the synchronous dispatch, then restore pack 1.
  const packDescriptor = getGamePack(packId) ?? ROP1_PACK;
  const handleKeyDown = event => {
    try { setActiveGamePack(packDescriptor); } catch { /* registry seam */ }
    try {
      context.handleDocumentKeyDown(event);
    } finally {
      try { setActiveGamePack(ROP1_PACK); } catch { /* registry seam */ }
    }
  };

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

  return { doc, controller, overlay, context, tracks, dispatchDocKey };
}

test('S23-01: app document keydown router forwards Pack-1 Clear/Numpad5 and AZERTY digits to the ranking owner', () => {
  const h = appRankingKeyHarness(1);
  const first = h.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  assert.equal(first.defaultPrevented, true);
  assert.equal(h.controller.state.netState, 1, 'page 0 -> 1 through the real document router');
  assert.equal(h.controller.state.sel, 0);

  if (h.overlay.mount.element) button(h.overlay.mount.element, 'network-opt-0').focus();
  const selectNo = h.dispatchDocKey({ ...AZERTY_DIGIT6 });
  assert.equal(selectNo.defaultPrevented, true);
  assert.equal(h.controller.state.sel, 1);
  const selectYes = h.dispatchDocKey({ ...AZERTY_DIGIT4 });
  assert.equal(selectYes.defaultPrevented, true);
  assert.equal(h.controller.state.sel, 0);

  const confirmYes = h.dispatchDocKey({ ...AZERTY_DIGIT5 });
  assert.equal(confirmYes.defaultPrevented, true);
  assert.equal(h.controller.state.netState, 3, 'sel 0 confirm selects connecting page 3');

  const hNo = appRankingKeyHarness(1);
  hNo.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  hNo.dispatchDocKey({ ...AZERTY_DIGIT6 });
  assert.equal(hNo.controller.state.sel, 1);
  hNo.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  assert.equal(hNo.context.rankingOverlay, null, 'sel 1 confirm returns to main');
  assert.equal(hNo.tracks.length, 1);
  assert.equal(hNo.tracks[0][0], 'bgm:8');

  const hBack = appRankingKeyHarness(1);
  const back = hBack.dispatchDocKey({ ...CODE_ONLY_ESCAPE });
  assert.equal(back.defaultPrevented, true);
  assert.equal(hBack.context.rankingOverlay, null);

  // Packs 2-6 keep their event.key-only document mapping.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = appRankingKeyHarness(packId);
    other.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(other.controller.state.netState, 0);
    assert.equal(other.controller.state.sel, 0);
    other.overlay.mount.unmount();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-03-mapload-status.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-03-mapload-status", async () => {
/** S24-03: the map-load status announcement never names a cutscene map.
 * Native Map_drawMapTitle 0x4f65c (opcode 28, EvetMgr_drawMapTitle 0x35dd0)
 * is the only map-title draw; no function chunk of maps 100..118 has
 * opcode 28, so the floor-field developer labels ('주환사망' on map 101,
 * ...) are never drawn or spoken. The pack-1 status line has no
 * map-load announcement at all (no sentence, no fallback); it names a
 * room only with the drawn banner text, on the tick snap.titleCounter
 * first becomes >= 1 (the `title` effect of opcode 28).
 *
 * This test drives a real GameSession (fresh new game through drainEffects
 * plus the production map-change/banner block `syncRoomLabels` from the
 * modular frame-loop lane, the room-paint `mapLoad` effect handler, and
 * the real lane `mapTitleText` over the shipped maps).
 */

const appSource = readRop1HostSources();

function bracedBody(source, bodyStart) {
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error('unbalanced body');
}

function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains block: ${marker}`);
  const open = source.indexOf('{', start);
  assert.ok(open > start, 'block opens');
  return source.slice(start, open) + bracedBody(source, open);
}

const maps = new Map(
  JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps
    .map((m) => [m.id, m]),
);

// The production map-change/banner owner is the frame-loop lane's
// `syncRoomLabels` (map-change notice for packs 2-6, banner announce for
// pack 1); the drainEffects `mapLoad` handler lives in the room-paint lane
// as `handleMapLoadEffect`. Both are internal lane functions, so this
// suite executes their exact modular bodies against a fake state bucket
// while `mapTitleText` comes from a real host context over the shipped maps.
const syncRoomLabelsFn = extractBlock(
  readRop1HostFile('src/packs/rop1/adapters/frame-loop.js'),
  'function syncRoomLabels(c, token, snap, s) {',
);
const handleMapLoadFn = extractBlock(
  readRop1HostFile('src/packs/rop1/adapters/room-paint.js'),
  'function handleMapLoadEffect(c) {',
);
assert.match(handleMapLoadFn, /gamePack\?\.\id !== 1/, 'mapLoad is pack-1 gated');

let titleHost = null;
function getTitleHost() {
  if (!titleHost) {
    titleHost = createRop1HostContext({
      GAME_PACK: { id: 1 },
      maps: new Map(mapsJson.maps.map((m) => [m.id, m])),
    });
  }
  return titleHost;
}

function runProduction({ snap, effects = [], packId = 1, state }) {
  const notices = [];
  const host = getTitleHost();
  const fakeC = {
    state: {
      session: { lastMapId: state.lastMapId, session: { gamePack: { id: packId } } },
      screen: { pageIndex: 0, revealShown: 0 },
      title: { lastTitleMapId: state.lastTitleMapId, lastTitleCounter: state.lastTitleCounter },
    },
    gate: { isCurrent: () => true },
  };
  const factory = new Function(
    'sessionBucket', 'screenBucket', 'titleBucket', 'callLane', 'hostState', 'notifyVia',
    'fakeC', 'snap', 'effects', 'packId',
    `
    ${syncRoomLabelsFn}
    ${handleMapLoadFn}
    for (const effect of effects) {
      if (effect.type === 'mapLoad') handleMapLoadEffect(fakeC);
    }
    syncRoomLabels(fakeC, 1, snap, { session: { gamePack: { id: packId } }, nativeDialogueServiced: true });
    return {
      lastMapId: fakeC.state.session.lastMapId,
      lastTitleMapId: fakeC.state.title.lastTitleMapId,
      lastTitleCounter: fakeC.state.title.lastTitleCounter,
      pageIndex: fakeC.state.screen.pageIndex,
      revealShown: fakeC.state.screen.revealShown,
    };
    `,
  );
  const out = factory(
    (c) => c.state.session,
    (c) => c.state.screen,
    (c) => c.state.title,
    (c, name, ...args) => {
      if (name === 'notify') { notices.push(args[0]); return undefined; }
      if (name === 'mapTitleText') return host.mapTitleText(...args);
      return undefined;
    },
    (c) => c.state,
    (c, message) => notices.push(message),
    fakeC, snap, effects, packId,
  );
  return { notices, out };
}

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function freshGame() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
}

function advanceOne(session, snap) {
  switch (snap.wait) {
    case 'dialogue': session.advanceDialogue(); break;
    case 'popup': session.dismissPopup(); break;
    case 'animation': case 'title': session.didRender(); session.tick(); break;
    case 'select': throw new Error('unexpected blocking choice on opening path');
    case 'minigame': case 'gameover': throw new Error(`unexpected ${snap.wait} handoff`);
    default: session.tick(); break;
  }
}

describe('S24-03 map-load status labels', () => {
  it('loading maps 100..118 produces no #status write through drainEffects', () => {
    for (let id = 100; id <= 118; id += 1) {
      const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
      session.loadMap(id);
      assert.equal(session.snapshot().mapId, id, `loaded map ${id}`);
      const snap = session.snapshot();
      assert.equal(snap.titleCounter, null, `map ${id} has no banner counter`);
      const effects = session.drainEffects();
      const state = { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: null };
      const { notices } = runProduction({ snap, effects, packId: 1, state });
      assert.equal(notices.length, 0, `map ${id} loads silently (no mapLoad write, no banner)`);
    }
  });

  it('a cutscene map (101) announces nothing on load', () => {
    const map = maps.get(101);
    assert.equal(map.floor, '주환사망');
    assert.equal(map.name, '');
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
    session.loadMap(101);
    const snap = session.snapshot();
    const effects = session.drainEffects();
    const { notices } = runProduction({ snap, effects, packId: 1, state: { lastMapId: 2, lastTitleMapId: 2, lastTitleCounter: null } });
    assert.equal(notices.length, 0, 'no map-load announcement at all for pack 1');
  });

  it('driving a real GameSession to map 0: no write on the map-change tick, [시작의 관] on the first banner tick', () => {
    const session = freshGame();
    let state = { lastMapId: null, lastTitleMapId: null, lastTitleCounter: null };
    const log = [];
    let steps = 0;
    for (;;) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
      const effects = session.drainEffects();
      const { notices, out } = runProduction({ snap, effects, packId: 1, state });
      state = { lastMapId: out.lastMapId, lastTitleMapId: out.lastTitleMapId, lastTitleCounter: out.lastTitleCounter };
      log.push({ mapId: snap.mapId, wait: snap.wait, titleCounter: snap.titleCounter, notices, effectTypes: effects.map(e => e.type) });
      assert.ok(!notices.includes('맵을 이동합니다…'), `pack 1 never writes the map-load line (map ${snap.mapId})`);
      if (snap.mapId >= 100 && snap.mapId <= 118) {
        assert.equal(notices.length, 0, `cutscene map ${snap.mapId} is silent`);
      }
      if (isRoomIdle(snap)) break;
      if (steps++ > 30000) throw new Error('drive budget exceeded');
      advanceOne(session, snap);
    }
    assert.equal(session.snapshot().mapId, 0, 'reached map 0');
    const map0Entries = log.filter(e => e.mapId === 0);
    assert.ok(map0Entries.length > 0, 'saw map 0 snaps');
    const mapChangeEntry = map0Entries[0];
    assert.equal(mapChangeEntry.notices.length, 0, 'entering map 0 produces no write on the map-change tick');
    const bannerEntries = map0Entries.filter(e => Number.isInteger(e.titleCounter) && e.titleCounter >= 1);
    assert.ok(bannerEntries.length >= 1, 'saw a real banner counter on map 0');
    assert.deepEqual(bannerEntries[0].notices, ['시작의 관'], 'first banner tick announces exactly the drawn banner text');
    const bannerAnnounces = map0Entries.filter(e => e.notices.includes('시작의 관'));
    assert.equal(bannerAnnounces.length, 1, 'the banner is announced only once per banner');
  });

  it('opcode 28 re-arm on the same map (counter rises) is a fresh banner', () => {
    const session = freshGame();
    let state = { lastMapId: null, lastTitleMapId: null, lastTitleCounter: null };
    let bannerSnap = null;
    let steps = 0;
    for (;;) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(snap.error.message);
      const effects = session.drainEffects();
      const { out } = runProduction({ snap, effects, packId: 1, state });
      state = { lastMapId: out.lastMapId, lastTitleMapId: out.lastTitleMapId, lastTitleCounter: out.lastTitleCounter };
      if (snap.mapId === 0 && Number.isInteger(snap.titleCounter) && snap.titleCounter >= 1 && bannerSnap === null) {
        bannerSnap = snap;
        break;
      }
      if (isRoomIdle(snap)) break;
      if (steps++ > 30000) throw new Error('drive budget exceeded');
      advanceOne(session, snap);
    }
    assert.ok(bannerSnap, 'captured a real map-0 banner snap');
    const rising = runProduction({ snap: bannerSnap, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 5 } });
    assert.deepEqual(rising.notices, ['시작의 관'], 'a rising counter re-announces on the same map');
    const stillRunning = runProduction({ snap: { ...bannerSnap, titleCounter: 10 }, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 24 } });
    assert.equal(stillRunning.notices.length, 0, 'a still-running banner (counter falls) stays silent');
    const again = runProduction({ snap: bannerSnap, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 24 } });
    assert.equal(again.notices.length, 0, 'the same counter is silent');
  });

  it('packs 2-6 keep the previous map-load line', () => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
    session.loadMap(2);
    const snap = session.snapshot();
    const effects = [{ type: 'mapLoad', mapId: 2 }];
    const { notices } = runProduction({ snap, effects, packId: 2, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: null } });
    assert.ok(notices.some(n => n === '맵을 이동합니다…'), 'pack 2 keeps the mapLoad line');
    assert.ok(notices.some(n => /탐색 중:/.test(n)), 'pack 2 keeps the previous map-change line');
  });

  it('swapSession syncs the banner suppressor (source pin)', () => {
    const swapIdx = appSource.indexOf('function swapSessionAction');
    assert.ok(swapIdx >= 0, 'swapSession found');
    const swapBody = appSource.slice(swapIdx, swapIdx + 4000);
    assert.match(swapBody, /lastTitleMapId = snap\.mapId/, 'swapSession syncs lastTitleMapId');
    assert.match(swapBody, /lastTitleCounter = snap\.titleCounter/, 'swapSession syncs lastTitleCounter');
    assert.match(appSource, /snap\.titleCounter <= title\.lastTitleCounter/, 're-arm needs a rising counter');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-07-fullscreen-escape.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-07-fullscreen-escape", async () => {
/** S24-07: in element fullscreen Escape reaches the game as CLR.
 * Native MainActivity.dispatchKeyEvent (classes.dex 0x3d574) queues every
 * mapped key (toWipiKey 0x3d634: KEYCODE_BACK -> -16) and MainActivity
 * runs immersive (0x3d830), so BACK is CLR on every press; the room
 * dispatches -16 to GMenuFrame_OnMsgGameMenu(0) (GameFrame_KeyProcess
 * 0x3d784). The browser instead takes Escape to leave fullscreen.
 * The port keeps Escape for the page with Keyboard Lock while fullscreen
 * (navigator.keyboard.lock(['Escape']); a long press still leaves).
 */

const flush = () => new Promise((resolve) => setImmediate(resolve));

function makeFullscreenContext({ packId = 1, requestImpl, withKeyboard = true } = {}) {
  const calls = { request: 0, locked: [], notices: [], keyLocks: [], keyUnlocks: 0 };
  const listeners = [];
  let statusText = '';
  const statusEl = {};
  Object.defineProperty(statusEl, 'textContent', {
    configurable: true,
    enumerable: true,
    get: () => statusText,
    set: (value) => {
      statusText = String(value ?? '');
      if (statusText.length > 0) calls.notices.push(statusText);
    },
  });
  const win = {
    screen: {
      orientation: {
        lock: (mode) => { calls.locked.push(mode); return Promise.resolve(); },
      },
    },
    navigator: withKeyboard ? {
      keyboard: {
        lock: (codes) => { calls.keyLocks.push([...codes]); return Promise.resolve(); },
        unlock: () => { calls.keyUnlocks += 1; },
      },
    } : {},
  };
  const doc = {
    fullscreenElement: null,
    webkitFullscreenElement: undefined,
    fullscreenEnabled: true,
    exitFullscreen: () => Promise.resolve(),
    addEventListener: (type, fn) => { listeners.push({ type, fn }); },
    removeEventListener() {},
    defaultView: win,
    getElementById: (id) => (id === 'status' ? statusEl : null),
    documentElement: {
      requestFullscreen: () => {
        calls.request += 1;
        return requestImpl ? requestImpl() : Promise.resolve();
      },
    },
  };
  const canvas = {
    ownerDocument: doc,
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
    getContext: () => null,
  };
  const context = createRop1HostContext({
    GAME_PACK: { id: packId },
    doc,
    win,
    canvas,
    dom: { canvas, status: statusEl },
    notify: (message) => { calls.notices.push(String(message)); },
  });
  context.doc = doc;
  context.win = win;
  return {
    calls,
    context,
    doc,
    win,
    listeners,
    fireFullscreenChange() {
      for (const entry of listeners) {
        if (entry.type === 'fullscreenchange') entry.fn();
      }
    },
  };
}

function fullscreenFixture({ requestImpl, packId } = {}) {
  const fixture = makeFullscreenContext({ packId: packId ?? 1, requestImpl });
  fixture.context.__out = fixture.context.toggleFullscreen();
  return fixture;
}

function unlockListenerFixture(packId) {
  return makeFullscreenContext({ packId });
}

describe('S24-07 Escape in fullscreen via Keyboard Lock', () => {
  it('entering fullscreen locks Escape for the game; failure does not', async () => {
    const ok = fullscreenFixture();
    await ok.context.__out;
    await flush();
    assert.equal(ok.calls.request, 1);
    assert.deepEqual(ok.calls.keyLocks, [['Escape']], 'Escape is locked for the page');
    assert.deepEqual(ok.calls.notices, [], 'no error surface on success');

    const denied = fullscreenFixture({ requestImpl: () => Promise.reject(new Error('denied')) });
    await denied.context.__out.catch(() => {});
    await flush();
    assert.deepEqual(denied.calls.keyLocks, [], 'no lock when entry fails');
    assert.ok(denied.calls.notices.length >= 1, 'explicit failure still hints');
  });

  it('toggleFullscreen and the Escape-unlock listener are pack-1 only (packs 2-6 never call keyboard.lock/unlock)', async () => {
    for (const packId of [2, 3, 4, 5, 6]) {
      const entry = fullscreenFixture({ packId });
      await entry.context.__out;
      await flush();
      assert.equal(entry.calls.request, 1, `pack ${packId} still requests fullscreen`);
      assert.deepEqual(entry.calls.keyLocks, [], `pack ${packId} never locks Escape`);
      assert.deepEqual(entry.calls.notices, [], `pack ${packId} has no error surface`);
      const exit = unlockListenerFixture(packId);
      exit.fireFullscreenChange();
      assert.equal(exit.calls.keyUnlocks, 0, `pack ${packId} never unlocks on exit`);
    }
    const packOneEntry = fullscreenFixture({ packId: 1 });
    await packOneEntry.context.__out;
    await flush();
    assert.deepEqual(packOneEntry.calls.keyLocks, [['Escape']], 'pack 1 locks Escape');
    const packOneExit = unlockListenerFixture(1);
    packOneExit.fireFullscreenChange();
    assert.equal(packOneExit.calls.keyUnlocks, 1, 'pack 1 unlocks on exit');
  });

  it('no Keyboard Lock API keeps the browser behaviour (no throw)', async () => {
    const fixture = makeFullscreenContext({ withKeyboard: false });
    const { calls, context } = fixture;
    await context.toggleFullscreen();
    await flush();
    assert.equal(calls.request, 1);
    assert.deepEqual(calls.notices, []);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-08-loading-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-08-loading-text", async () => {
/** S24-08: a visible loading sentence in the frame until the splash.
 * Adaptation gap: the APK has everything on the device (onStartApp
 * 0x569e0 calls MainFrame_Initialize 0x4e444 at once); the web port
 * waits for modules/assets with a black frame and only a clipped
 * #status sentence. The frame now shows that sentence from the first
 * paint for pack 1 only; enterStartupSplash and the error panel remove
 * it when those take over, so packs 2-6 never see it.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function fileFor(urlPath) {
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath === '/') return join(PUB, 'index.html');
  if (urlPath.startsWith('/src/')) {
    const file = resolve(ROOT, urlPath.slice(1));
    return file.startsWith(join(ROOT, 'src') + sep) ? file : null;
  }
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const file = fileFor(path);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return server;
}

function chromePath() {
  return [
    process.env.ROP_CHROME,
    process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    resolveChromePath(),
  ].find(path => path && existsSync(path));
}

const htmlSource = readFileSync(new URL('../public/index.html', __TESTS_URL), 'utf8');
const cssSource = readFileSync(new URL('../public/styles.css', __TESTS_URL), 'utf8');

describe('S24-08 visible loading text', () => {
  it('the frame carries the loading sentence before the splash', () => {
    assert.match(htmlSource, /id="boot-loading"[^>]*>자료를 불러오는 중입니다/, 'boot element with the sentence');
    assert.match(htmlSource, /<canvas[^>]*id="game"/, 'game frame present');
    // The element sits inside the frame wrap, over the canvas.
    assert.ok(
      htmlSource.indexOf('id="boot-loading"') > htmlSource.indexOf('id="game"'),
      'the loading text follows the canvas in the frame wrap',
    );
    assert.ok(
      htmlSource.indexOf('id="boot-loading"') < htmlSource.indexOf('id="frame-error"'),
      'the loading text stays beneath the frame-error panel',
    );
  });

  it('the loading text is cross-pack (X-05) and hidden by default', () => {
    const at = cssSource.indexOf('#boot-loading');
    assert.ok(at > 0, 'boot-loading styles exist');
    const block = cssSource.slice(at, cssSource.indexOf('}', at));
    assert.match(block, /display:\s*none/, 'hidden by default (never visible before data-pack is set)');
    assert.match(cssSource, /#boot-loading\s*\{\s*display:\s*none/, 'default rule hides the boot text');
    // Shown only under html[data-pack] (X-05 generalized gate).
    assert.match(cssSource, /html\[data-pack\]\s+#boot-loading\s*\{/, 'cross-pack gate');
    assert.doesNotMatch(cssSource, /html\[data-pack="1"\]\s+#boot-loading\s*\{/, 'pack-1-only gate removed');
    const packBlockStart = cssSource.indexOf('html[data-pack] #boot-loading');
    const packBlock = cssSource.slice(packBlockStart, cssSource.indexOf('}', packBlockStart));
    assert.doesNotMatch(packBlock, /clip\s*:/, 'not clipped like #status');
    assert.doesNotMatch(packBlock, /width:\s*1px/, 'not shrunk to 1px');
    assert.match(packBlock, /inset:\s*0/, 'covers the frame');
    assert.match(packBlock, /place-items:\s*center/, 'centred text');
    assert.match(packBlock, /display:\s*grid/, 'visible grid once data-pack is set');
  });

  it('enterStartupSplash removes the boot text as the splash takes over', () => {
    let removed = 0;
    const bootEl = {
      remove() { removed += 1; },
    };
    const doc = {
      getElementById: (id) => (id === 'boot-loading' ? bootEl : null),
      addEventListener() {},
      removeEventListener() {},
    };
    const canvas = {
      ownerDocument: doc,
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
      getContext: () => null,
    };
    let generation = 1;
    const gate = {
      issue: () => { generation += 1; return generation; },
      current: () => generation,
      isCurrent: (token) => token === generation,
    };
    const context = createRop1HostContext({
      GAME_PACK: { id: 1 },
      gate,
      doc,
      canvas,
      dom: { canvas, startBtn: { disabled: false } },
      screen: 'loading',
      renderer: { ...makeStubRenderer(), invalidate() {}, present() {} },
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: () => {},
      syncChrome() {},
    });
    context.gate = gate;
    context.doc = doc;
    context.enterStartupSplash(1);
    assert.equal(removed, 1, 'the boot text is removed');
    assert.equal(context.screen, 'splash', 'the splash takes over');
  });

  it('the clipped #status live region is untouched as the spoken channel', () => {
    assert.match(htmlSource, /id="status"[^>]*role="status"/, '#status stays the live region');
    assert.match(htmlSource, /id="boot-loading"[^>]*aria-hidden="true"/, 'the visible text is presentational');
    assert.doesNotMatch(htmlSource, /id="boot-loading"[^>]*(role="status"|aria-live)/, 'no second live region');
  });

  it('the error panel also retires the boot text (every route out of loading)', () => {
    const appSource = readRop1HostSources();
    // Both the splash takeover and the error panel drop the element. The
    // modular lanes spell the seams differently (`docOf(c)?.getElementById?.`
    // in title-front, `layerById(doc, ...)` in chrome-frame), so pin the
    // `'boot-loading'` removal inside each distinct function body.
    const hits = [...appSource.matchAll(/['"]boot-loading['"]/g)];
    assert.ok(hits.length >= 2, `boot-loading removed from >=2 routes (found ${hits.length})`);
    assert.ok(appSource.includes('function enterStartupSplash'), 'splash function exists');
    assert.ok(appSource.includes('function showFrameError'), 'error function exists');
    // The two removals are in the two distinct functions.
    const splashIdx = appSource.indexOf('function enterStartupSplash');
    const errorIdx = appSource.indexOf('function showFrameError');
    const splashBody = appSource.slice(splashIdx, splashIdx + 3000);
    const errorBody = appSource.slice(errorIdx, errorIdx + 3000);
    assert.ok(splashBody.includes("'boot-loading'"), 'splash removes boot-loading');
    assert.ok(errorBody.includes("'boot-loading'"), 'error panel removes boot-loading');
  });

  it('data-pack="1" is set synchronously before module load for pack-1 URLs only', () => {
    // The inline script must run while parsing (classic script, before the
    // stylesheet link and the module entry), never after the module loads.
    const inlineIdx = htmlSource.indexOf('<script>');
    const cssIdx = htmlSource.indexOf('<link rel="stylesheet"');
    const moduleIdx = htmlSource.indexOf('<script type="module"');
    assert.ok(inlineIdx >= 0, 'inline pack-flag script exists');
    assert.ok(inlineIdx < cssIdx, 'the flag script parses before the stylesheet');
    assert.ok(inlineIdx < moduleIdx, 'the flag script parses before the module entry');
    assert.doesNotMatch(htmlSource.slice(inlineIdx, cssIdx), /async|defer|type="module"/, 'classic synchronous script');
    const inlineBody = htmlSource.slice(inlineIdx + '<script>'.length, htmlSource.indexOf('</script>', inlineIdx));
    const runInline = (search) => {
      const attrs = new Map();
      const sandbox = {
        URLSearchParams,
        location: { search },
        document: { documentElement: { setAttribute: (k, v) => attrs.set(k, v) } },
      };
      const context = vm.createContext(sandbox);
      vm.runInContext(inlineBody, context);
      return attrs.get('data-pack') ?? null;
    };
    for (const search of ['?game=1', '?game=1&inspect=1', '?inspect=1', '?inspect=1&game=1']) {
      assert.equal(runInline(search), '1', `${search} boots pack 1`);
    }
    for (const search of ['', '?select=1', '?select', '?game=2', '?game=3', '?game=4', '?game=5', '?game=6', '?game=7', '?game=99', '?inspect=1&game=2', '?game=abc', '?game=0', '?game=05', '?game=3.5']) {
      assert.equal(runInline(search), null, `${search || '/'} must not set data-pack`);
    }
  });

  it('first paint shows the sentence only for ?game=1 before modules load', async () => {
    // onStartApp 0x569ac calls MainFrame_Initialize 0x4e444 at once; the
    // web port must show the sentence while its modules are still loading.
    const executablePath = chromePath();
    assert.ok(executablePath, 'real Chromium required (set ROP_CHROME or install Chrome/Edge)');
    const { chromium } = await import('playwright-core');
    const server = await startServer();
    const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
    try {
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      for (const [search, expectedPack, expectedDisplay] of [
        ['?game=1', '1', 'grid'],
        ['', null, 'none'],
        ['?select=1', null, 'none'],
        ['?game=2', null, 'none'],
      ]) {
        const page = await browser.newPage({ viewport: { width: 390, height: 650 } });
        // Keep the module graph from loading at all: only the inline
        // script (parsed with the HTML) can set data-pack here, so the
        // boot-loading display proves first-paint visibility.
        await page.route('**/src/**', (route) => route.abort());
        await page.goto(`${baseUrl}/${search}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(150);
        const state = await page.evaluate(() => {
          const el = globalThis.document.getElementById('boot-loading');
          return {
            pack: globalThis.document.documentElement.getAttribute('data-pack'),
            display: el ? globalThis.getComputedStyle(el).display : 'missing',
          };
        });
        assert.equal(state.pack, expectedPack, `${search || '/'}: data-pack before module load`);
        assert.equal(state.display, expectedDisplay, `${search || '/'}: #boot-loading display at first paint`);
        await page.close();
      }
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  });

  it('the boot element is never visible before data-pack is set (X-05)', () => {
    // Every display-bearing rule for #boot-loading is either `display: none`
    // (the default, before any pack sets `data-pack`) or scoped to the
    // generalized `html[data-pack]` gate (X-05) once a pack boots.
    const occurrences = [...cssSource.matchAll(/#boot-loading/g)];
    assert.ok(occurrences.length >= 1);
    for (const m of occurrences) {
      const start = m.index;
      // Look back a little for the selector start (html[data-pack] if present).
      const before = cssSource.slice(Math.max(0, start - 60), start);
      const block = cssSource.slice(start, cssSource.indexOf('}', start));
      if (before.includes('html[data-pack]')) continue;
      assert.match(block, /display:\s*none/, `ungated rule at ${start} only hides`);
    }
    assert.match(cssSource, /html\[data-pack\]\s+#boot-loading\s*\{/, 'cross-pack gate present');
    assert.doesNotMatch(cssSource, /html\[data-pack="1"\]\s+#boot-loading/, 'pack-1-only gate removed');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-s06-01-b259-event-softkey-drawn-button.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-s06-01-b259-event-softkey-drawn-button", async () => {
      const CHOICE_SOFTKEY_ZONE = __imp_4_CHOICE_SOFTKEY_ZONE;
      const SKIP_SOFTKEY_ZONE = __imp_5_SKIP_SOFTKEY_ZONE;
/**
 * Approved ROP1-B259 (S06-01, round 24): the event SKIP / choice MENU soft key
 * follows the drawn button.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - GameFrame_drawGameSkip 0x3c9b4..0x3cab8: five 1-px rows
 *   DM_FillRectAlphaRGB(x = W-0x39 + t[i], y = H-0xf + i, w = 0x39 - t[i],
 *   h = 1, alpha 150, black) with t = [5,3,2,1,1] (rodata 0x6e46c), then
 *   DM_FillRectAlphaRGB(W-0x39, H-0xa, 0x39, 0xa, 150, black) at 0x3ca50,
 *   then MI_DrawImage(W-2, H-2, _imgGameUi child 5 'SKIP', anchor 0x24).
 *   On 240x400 that is the 57x15 rounded box x183..239, y385..399 (843 px).
 * - GameFrame_drawGameRBack 0x3cac4..0x3cbc8: same backing (table 0x6e480)
 *   plus child 2 'MENU CLR' at (W-2, H-2) anchor 0x24; drawn by
 *   EventMgr_drawTextFrame 0x36f2c while the select popup is up.
 * - MainFrame_checkPointSoftKey2 0x4db78 / MainFrame_isPointInZone 0x4db3c
 *   only accept x198..238, y383..398 in the APK, so the button's left 15
 *   columns, right column x239 and bottom row y399 fall through to OK (-5 at
 *   EventMgr_checkTouchPoint 0x357e4) or to EventMgr_checkTouchSelect
 *   (0x35828) instead of '#' / GMenuFrame_OnMsgGameMenu(1).
 *
 * Approved ROP1-B259: Pack 1 grows the SKIP and choice-MENU zones to the drawn
 * button plus the APK's two extra rows above it: x183..239, y383..399.
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ELF_PATH = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const HAVE_ELF = existsSync(ELF_PATH);

function blTarget(u32, va) {
  const word = u32(va);
  assert.equal((word >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
  return va + 8 + ((word << 8) >> 8) * 4;
}

test('ROP1-B259 ELF: the drawn SKIP and MENU CLR backing is the same 57x15 box x183..239, y385..399', { skip: !HAVE_ELF && 'guest binary not staged' }, () => {
  const bin = readFileSync(ELF_PATH);
  const u32 = va => bin.readUInt32LE(va);
  // Corner tables: both draws shave [5,3,2,1,1] pixels from the left edge.
  assert.deepEqual([0, 4, 8, 12, 16].map(i => u32(0x6e46c + i)), [5, 3, 2, 1, 1], 'drawGameSkip table @0x6e46c');
  assert.deepEqual([0, 4, 8, 12, 16].map(i => u32(0x6e480 + i)), [5, 3, 2, 1, 1], 'drawGameRBack table @0x6e480');

  // GameFrame_drawGameSkip 0x3c9b4: x0 = W - 0x39, y0 = H - 0xf.
  assert.equal(u32(0x3c9f0), 0xe597a044, 'ldr sl, [r7, #0x44] (W) @0x3c9f0');
  assert.equal(u32(0x3ca00), 0xe24aa039, 'sub sl, sl, #0x39 (57) @0x3ca00');
  assert.equal(u32(0x3ca04), 0xe241600f, 'sub r6, r1, #0xf (15) @0x3ca04');
  assert.equal(u32(0x3ca14), 0xe7981004, 'ldr r1, [r8, r4] (shave t[i]) @0x3ca14');
  assert.equal(u32(0x3ca20), 0xe2613039, 'rsb r3, r1, #0x39 (w = 57 - t[i]) @0x3ca20');
  assert.equal(u32(0x3ca28), 0xe08a1001, 'add r1, sl, r1 (x = W-57 + t[i]) @0x3ca28');
  assert.equal(blTarget(u32, 0x3ca40), 0x32b0c, 'bl DM_FillRectAlphaRGB (rows) @0x3ca40');
  assert.equal(u32(0x3ca58), 0xe1a0100a, 'mov r1, sl (x = W-57) @0x3ca58');
  assert.equal(u32(0x3ca5c), 0xe243200a, 'sub r2, r3, #0xa (y = H-10) @0x3ca5c');
  assert.equal(u32(0x3ca64), 0xe3a03039, 'mov r3, #0x39 (w = 57) @0x3ca64');
  assert.equal(blTarget(u32, 0x3ca7c), 0x32b0c, 'bl DM_FillRectAlphaRGB (body) @0x3ca7c');
  assert.equal(u32(0x3ca90), 0xe24c1002, 'sub r1, ip, #2 (y = H-2) @0x3ca90');
  assert.equal(u32(0x3ca94), 0xe2400002, 'sub r0, r0, #2 (x = W-2) @0x3ca94');
  assert.equal(u32(0x3ca9c), 0xe3a0c024, 'anchor 0x24 @0x3ca9c');
  assert.equal(u32(0x3caa0), 0xe3a03005, "child 5 ('SKIP') @0x3caa0");

  // GameFrame_drawGameRBack 0x3cac4: identical backing, child 2 ('MENU CLR').
  assert.equal(u32(0x3cb04), 0xe597a044, 'ldr sl, [r7, #0x44] (W) @0x3cb04');
  assert.equal(u32(0x3cb14), 0xe24aa039, 'sub sl, sl, #0x39 (57) @0x3cb14');
  assert.equal(u32(0x3cb1c), 0xe242600f, 'sub r6, r2, #0xf (15) @0x3cb1c');
  assert.equal(u32(0x3cb34), 0xe2613039, 'rsb r3, r1, #0x39 (w = 57 - t[i]) @0x3cb34');
  assert.equal(u32(0x3cb3c), 0xe08a1001, 'add r1, sl, r1 (x = W-57 + t[i]) @0x3cb3c');
  assert.equal(blTarget(u32, 0x3cb54), 0x32b0c, 'bl DM_FillRectAlphaRGB (rows) @0x3cb54');
  assert.equal(u32(0x3cb70), 0xe243200a, 'sub r2, r3, #0xa (y = H-10) @0x3cb70');
  assert.equal(u32(0x3cb78), 0xe3a03039, 'mov r3, #0x39 (w = 57) @0x3cb78');
  assert.equal(blTarget(u32, 0x3cb90), 0x32b0c, 'bl DM_FillRectAlphaRGB (body) @0x3cb90');
  assert.equal(u32(0x3cbb0), 0xe3a0c024, 'anchor 0x24 @0x3cbb0');
  assert.equal(u32(0x3cbb4), 0xe3a03002, "child 2 ('MENU CLR') @0x3cbb4");

  // The port's right corner panel paints exactly the 843 pixels of that box.
  const painted = new Set();
  for (const row of rightBackingRows()) {
    for (let y = row.y; y < row.y + row.h; y += 1) {
      for (let x = row.x; x < row.x + row.w; x += 1) painted.add(`${x},${y}`);
    }
  }
  assert.equal(painted.size, 843, 'the native backing paints 843 pixels');
  for (const key of painted) {
    const [x, y] = key.split(',').map(Number);
    assert.ok(x >= 183 && x <= HUD_LOGICAL_W - 1 && y >= 385 && y <= 399, `(${x},${y}) inside the drawn box`);
  }
});

function makeEventHost({ pack = 1 } = {}) {
  const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  const advances = [];
  const tickSkip = [];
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
    advanceInput: () => {
      advances.push(true);
      return origAdvance?.();
    },
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  // The S05 host already installs the real modular `routeCanvasPointer` and
  // `eventZoneTapDecision` lane methods on `h.c`.
  let finger = 0;
  return {
    ...h,
    advances,
    tickSkip,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('ROP1-B259 event dialogue: taps on the drawn box start SKIP, taps just outside still advance the text', () => {
  // S06-01 (round 25): the pure decision only sees the grown zone while the
  // framed SKIP button is painted, so its synthetic dialogue snaps carry the
  // framed (mode 0) dialogue the production host runs.
  const framedSnap = { error: null, wait: 'dialogue', dialogue: { mode: 0, face: null }, skipping: false };
  for (const [x, y] of [[183, 385], [190, 399], [239, 392], [238, 398]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.c.eventZoneTapDecision({ x, y }, framedSnap),
      'start-skip', `(${x},${y}) is inside the drawn SKIP button`);
    assert.equal(h.tickSkip[0], true, `(${x},${y}) arms the native skip byte`);
    assert.equal(h.advances.length, 0, `(${x},${y}) does not advance the dialogue`);
  }
  for (const [x, y] of [[182, 392], [200, 382]]) {
    const h = makeEventHost({ pack: 1 });
    h.tap(x, y);
    h.step();
    assert.equal(h.c.eventZoneTapDecision({ x, y }, framedSnap),
      null, `(${x},${y}) is outside the drawn SKIP button`);
    assert.equal(h.tickSkip[0], false);
    assert.equal(h.advances.length, 1, `(${x},${y}) falls through to the ordinary OK advanceInput`);
  }
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  // A popup over a framed textbox still dismisses through the grown zone.
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: { mode: 0, face: null }, skipping: false };
  const probe = makeEventHost({ pack: 1 });
  for (const [x, y] of [[183, 385], [239, 392], [200, 390]]) {
    assert.equal(probe.c.eventZoneTapDecision({ x, y }, popupSnap), 'dismiss-popup', `(${x},${y}) dismisses the popup`);
  }
  // S06-01 (round 25): a popup with no framed textbox paints no button, so the
  // pre-B259 zone (B145: x198..237, y383..397) decides.
  const barePopupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: null, skipping: false };
  assert.equal(probe.c.eventZoneTapDecision({ x: 183, y: 385 }, barePopupSnap), null, 'bare popup (183,385) stays ordinary OK');
  assert.equal(probe.c.eventZoneTapDecision({ x: 200, y: 390 }, barePopupSnap), 'dismiss-popup', 'bare popup (200,390) still dismisses inside B145');
});

test('ROP1-B259 choice phase 9: taps on the drawn MENU box route to GMenuFrame_OnMsgGameMenu(1) before row hit testing', () => {
  for (const [x, y] of [[183, 385], [190, 399], [239, 392], [238, 398]]) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    const selected = h.session.snapshot().select.selected;
    h.tap(x, y);
    h.renderPoint();
    const pending = h.c.choiceOwner.pendingMenuOpen;
    assert.equal(pending?.tab, 1, `(${x},${y}) installs the reference notebook tab`);
    assert.equal(pending?.refMode, true, `(${x},${y}) enters restricted choiceRef mode`);
    assert.equal(h.menu.isOpen(), false, `(${x},${y}) composes the notebook from the next tick`);
    assert.equal(h.session.snapshot().select.selected, selected, `(${x},${y}) does not move the choice selection`);
  }
  const miss = makeS05TouchHost({ choice: true, pack: 1 });
  const selected = miss.session.snapshot().select.selected;
  miss.tap(182, 392);
  miss.renderPoint();
  assert.equal(miss.c.choiceOwner.pendingMenuOpen ?? null, null, '(182,392) misses the drawn MENU button');
  assert.equal(miss.menu.isOpen(), false, '(182,392) does not open the reference notebook');
  assert.equal(miss.session.snapshot().select.selected, selected, '(182,392) does not open the menu or confirm');
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
});

test('ROP1-B259 packs 2-6 keep the APK softkey zone x198..238, y383..398', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    assert.equal(isSkipSoftkeyPoint(183, 385, { packId: pack }), false, `pack ${pack} x183 stays outside`);
    assert.equal(isSkipSoftkeyPoint(182, 390, { packId: pack }), false, `pack ${pack} x182 stays outside`);
    assert.equal(isSkipSoftkeyPoint(198, 383, { packId: pack }), true, `pack ${pack} native corner stays inside`);
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack }), true, `pack ${pack} inclusive upper edge stays inside`);
    assert.equal(isChoiceSoftkeyPoint(183, 385, { packId: pack }), false, `pack ${pack} choice x183 stays outside`);
    assert.equal(isChoiceSoftkeyPoint(198, 383, { packId: pack }), true, `pack ${pack} choice native corner stays inside`);
  }
  // The shared host router keeps that native zone for packs 2-6.
  for (const pack of [2, 3, 4]) {
    const outside = makeEventHost({ pack });
    outside.tap(183, 385);
    outside.step();
    assert.equal(outside.tickSkip[0], false, `pack ${pack} tap at (183,385) does not start SKIP`);
    const inside = makeEventHost({ pack });
    inside.tap(238, 398);
    inside.step();
    assert.equal(inside.tickSkip[0], true, `pack ${pack} tap at (238,398) still starts SKIP`);
  }
});

test('ROP1-B259 (S06-01): the retained B139 marker states that B259 now decides both Pack-1 right-softkey bounds', () => {
  // Annotation requirement of the approved item: the B139 marker at the
  // eventZoneTapDecision site must not keep asserting its superseded x0=198
  // (SKIP/popup) and x0=190 (phase-9 choice) bounds. B259 grows both zones to
  // the drawn 57x15 button (x183..239, y383..399) and leaves Packs 2-6 on the
  // APK's x198..238, y383..398.
  const source = readRop1HostFile('src/packs/rop1/adapters/world-input.js');
  const start = source.indexOf('export function eventZoneTapDecision(');
  assert.ok(start >= 0, 'the modular world-input lane defines eventZoneTapDecision');
  const end = source.indexOf('export function skipEntryAllows(', start);
  assert.ok(end > start, 'eventZoneTapDecision is followed by skipEntryAllows');
  // In the modular lane the retained B139 marker sits in the softkey helper
  // doc comment immediately above `eventZoneTapDecision`.
  const markerIdx = source.lastIndexOf('Approved ROP1-B139', start);
  assert.ok(markerIdx >= 0, 'B139 marker precedes eventZoneTapDecision');
  const marker = source.slice(source.lastIndexOf('\n', markerIdx) + 1, source.indexOf('\n', markerIdx));
  assert.ok(marker, 'the retained B139 marker is present at the eventZoneTapDecision site');
  assert.doesNotMatch(marker, /x0=198|x0=190/,
    'the B139 marker no longer claims the superseded x0=198/x0=190 bounds');
  assert.match(marker, /Approved ROP1-B259 \(S06-01\)/,
    'the B139 marker names the approved correction that supersedes it');
  assert.match(marker, /x183\.\.239/, 'the B139 marker states the drawn-button x bounds');
  assert.match(marker, /y383\.\.399/, 'the B139 marker states the drawn-button y bounds');
  assert.match(marker, /Packs 2-6 retain x198\.\.238, y383\.\.398/,
    'the B139 marker keeps the APK zone for Packs 2-6');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-v02-fullscreen-gesture.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-v02-fullscreen-gesture", async () => {
/** S24-V02: fullscreen retries run only inside a user gesture and stay
 * silent in #status. The APK maintains immersive mode natively
 * (MainActivity.enterImmersiveMode 0x3d830) with no browser gesture gate
 * and never overwrites game status text on failure. The port requested
 * fullscreen from visibilitychange/orientationchange (browser gesture
 * warnings) and wrote '전체화면을 사용할 수 없습니다.' over #status on
 * every automatic rejection. Automatic attempts are now gesture-only,
 * silent, and latched after a rejection.
 */

const flush = () => new Promise((resolve) => setImmediate(resolve));

function gestureFixture({ fullscreenImpl, packId = 1 } = {}) {
  const listeners = {};
  const winListeners = {};
  const calls = { full: 0, fullArgs: [], unlock: 0, resume: 0, lock: 0 };
  const doc = {
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    removeEventListener() {},
    fullscreenElement: null,
    webkitFullscreenElement: undefined,
    documentElement: {},
  };
  const win = {
    matchMedia: () => ({ matches: true }),
    addEventListener: (type, fn) => { (winListeners[type] ??= []).push(fn); },
    removeEventListener() {},
    navigator: {},
  };
  doc.defaultView = win;
  // Build the real modular stack with no document bound yet, so the audio
  // lane's own first-gesture registration stays inert; then bind this
  // fixture's doc/win and install the real hooks exactly once.
  const context = createRop1HostContext({ GAME_PACK: { id: packId } });
  context.doc = doc;
  context.win = win;
  const impl = fullscreenImpl ?? (() => null);
  context.toggleFullscreen = (opts) => { calls.full += 1; calls.fullArgs.push(opts); return impl(); };
  context.unlockAudio = () => { calls.unlock += 1; };
  context.lockActiveOrientation = () => { calls.lock += 1; return null; };
  const owner = { resumeAudio() { calls.resume += 1; return true; } };
  const installed = context.installFirstGestureHooks(owner);
  const fire = (type, event, target = 'doc') => {
    const fns = (target === 'doc' ? listeners : winListeners)[type] ?? [];
    for (const fn of fns) fn(event ?? { isTrusted: true });
  };
  return { calls, listeners, winListeners, context, doc, win, installed, fire };
}

describe('S24-V02 fullscreen retries only inside a user gesture', () => {
  it('visibility/orientation changes never request fullscreen', () => {
    const fix = gestureFixture();
    assert.equal(fix.installed, true);
    assert.equal(fix.listeners.orientationchange, undefined, 'no orientationchange immersive retry');
    assert.equal(fix.winListeners.orientationchange, undefined, 'no window orientationchange retry');
    assert.equal(fix.listeners.visibilitychange, undefined, 'no visibilitychange immersive retry');
    fix.fire('visibilitychange', { isTrusted: true });
    fix.fire('orientationchange', { isTrusted: true }, 'window');
    assert.equal(fix.calls.full, 0, 'background transitions make no request');
  });

  it('a gesture requests once and a rejection latches (no retry storm)', async () => {
    const fix = gestureFixture({
      fullscreenImpl: () => Promise.reject(new Error('denied')),
    });
    assert.equal(fix.installed, true);
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1, 'the gesture requests fullscreen');
    assert.equal(fix.calls.fullArgs[0]?.silent, true, 'automatic attempts are silent');
    await flush();
    fix.fire('pointerup', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 1, 'a rejection does not retry on the next tap');
    fix.fire('click', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 1, 'nor on a later click');
  });

  it('leaving fullscreen does not re-request without a gesture (S24-V02)', async () => {
    const fix = gestureFixture({ fullscreenImpl: () => Promise.resolve() });
    assert.equal(fix.installed, true);
    // First gesture grants fullscreen: the page is now in fullscreen.
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1, 'gesture requests fullscreen');
    await flush();
    // Simulate the player leaving fullscreen: the browser fires
    // fullscreenchange with fullscreenElement null, with no user activation.
    fix.doc.fullscreenElement = null; fix.doc.webkitFullscreenElement = undefined;
    fix.fire('fullscreenchange', { isTrusted: false });
    await flush();
    assert.equal(fix.calls.full, 1, 'fullscreenchange does not request fullscreen outside a gesture');
    // The next trusted gesture requests exactly once.
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 2, 'next trusted pointerup requests exactly once');
    await flush();
    fix.fire('pointerup', { isTrusted: true });
    await flush();
    assert.equal(fix.calls.full, 2, 'still latched after the second grant');
  });

  it('fullscreenchange while fullscreen is active does not exit or re-request (re-asserts orientation only)', async () => {
    const fix = gestureFixture({ fullscreenImpl: () => Promise.resolve() });
    assert.equal(fix.installed, true);
    fix.fire('pointerup', { isTrusted: true });
    assert.equal(fix.calls.full, 1);
    fix.doc.fullscreenElement = fix.doc.documentElement;
    fix.fire('fullscreenchange', { isTrusted: false });
    await flush();
    assert.equal(fix.calls.full, 1, 'still no extra request while active');
  });

  it('explicit toggleFullscreen still notifies on failure (status kept)', async () => {
    const notices = [];
    let statusText = '';
    const statusEl = {};
    Object.defineProperty(statusEl, 'textContent', {
      configurable: true,
      enumerable: true,
      get: () => statusText,
      set: (value) => {
        statusText = String(value ?? '');
        if (statusText.length > 0) notices.push(statusText);
      },
    });
    const win = {
      screen: { orientation: { lock: () => Promise.resolve() } },
      navigator: {},
    };
    const doc = {
      fullscreenElement: null,
      fullscreenEnabled: true,
      exitFullscreen: () => Promise.resolve(),
      addEventListener() {},
      removeEventListener() {},
      defaultView: win,
      getElementById: (id) => (id === 'status' ? statusEl : null),
      documentElement: {
        requestFullscreen: () => Promise.reject(new Error('denied')),
      },
    };
    const canvas = {
      ownerDocument: doc,
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
      getContext: () => null,
    };
    const context = createRop1HostContext({
      GAME_PACK: { id: 1 },
      doc,
      win,
      canvas,
      dom: { canvas, status: statusEl },
      notify: (message) => { notices.push(String(message)); },
    });
    context.doc = doc;
    context.win = win;
    await toggleFullscreen(undefined, context)?.catch?.(() => {});
    await flush();
    assert.ok(notices.length >= 1, 'explicit F failure still hints');

    // Automatic attempt: silent in #status (console only).
    notices.length = 0;
    await toggleFullscreen({ silent: true }, context)?.catch?.(() => {});
    await flush();
    assert.deepEqual(notices, [], 'automatic rejection leaves #status unchanged');
  });

  it('packs 2-6 obey the same gesture-only fullscreen rule with no background re-assert listeners (BUG-15)', () => {
    for (const packId of [2, 3, 4, 5, 6]) {
      const fix = gestureFixture({ packId });
      assert.equal(fix.installed, true);
      assert.equal(fix.winListeners.orientationchange, undefined, `pack ${packId} registers no background orientationchange retry`);
      assert.equal(fix.listeners.visibilitychange, undefined, `pack ${packId} registers no background visibilitychange retry`);
      fix.doc.fullscreenElement = null; fix.doc.webkitFullscreenElement = undefined;
      fix.fire('fullscreenchange', { isTrusted: false });
      assert.equal(fix.calls.full, 0, `pack ${packId} makes no fullscreen request on fullscreenchange`);
    }
  });

  it('packs 2-6 automatic attempts are silent and latch after a rejection (BUG-15)', async () => {
    for (const packId of [2, 3, 4, 5, 6]) {
      const fix = gestureFixture({
        packId,
        fullscreenImpl: () => Promise.reject(new Error('denied')),
      });
      assert.equal(fix.installed, true);
      fix.fire('pointerup', { isTrusted: true });
      assert.equal(fix.calls.full, 1, `pack ${packId} gesture requests fullscreen`);
      assert.equal(fix.calls.fullArgs[0]?.silent, true, `pack ${packId} automatic attempt is silent (never clobbers #status)`);
      await flush();
      fix.fire('pointerup', { isTrusted: true });
      await flush();
      assert.equal(fix.calls.full, 1, `pack ${packId} latches after rejection instead of retrying every tap`);
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s25-s06-01-skip-zone-only-while-drawn.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s25-s06-01-skip-zone-only-while-drawn", async () => {
/**
 * S06-01 (round 25): the grown Approved ROP1-B259 SKIP/MENU zone applies only
 * while the button is drawn.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_checkTouchPoint 0x35788 calls MainFrame_checkPointSoftKey
 *   0x4dc1c -> MainFrame_checkPointSoftKey2 0x4db78 unconditionally for
 *   every non-select event wait (x198..238, y383..398 inclusive); a miss
 *   sends ordinary OK (-5 at 0x357e4). The zone test never looks at the
 *   text state.
 * - EventMgr_drawText 0x371f4..0x37200 / EventMgr_drawTextFrame
 *   0x36dd8..0x36f7c draw GameFrame_drawGameSkip 0x3c9b4 only in the framed
 *   talk state with _talkPosition <= 1. Script delay, camera move, fade,
 *   image/animation waits and centred/caption text (opcode 34 mode 2,
 *   opcode 38 mode 3) draw no button.
 *
 * Approved ROP1-B259 (S06-01, round 24) grew the Pack-1 SKIP/MENU zone to
 * the drawn 57x15 button plus the APK's two extra rows (x183..239,
 * y383..399) in every non-select event wait; round 25 gates it on the
 * painted button: framed talk keeps x183..239/y383..399, every other
 * non-select event phase keeps the pre-B259 Pack-1 zone (Approved
 * ROP1-B145: x198..237, y383..397) and the strip outside it is ordinary
 * OK. The phase-9 choice MENU zone falls back to the pre-B259 Approved
 * ROP1-B139 zone (x190..238, y383..398) when no MENU button is painted.
 * Packs 2-6 keep x198..238, y383..398.
 */

const { CHOICE_SOFTKEY_ZONE, CHOICE_SOFTKEY_ZONE_NO_BUTTON, SKIP_SOFTKEY_ZONE, SKIP_SOFTKEY_ZONE_NO_BUTTON } = choiceHost;

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const MAPS_PATH = resolve(ROOT, 'public/assets/maps.json');
const SPRITES_PATH = resolve(ROOT, 'public/assets/sprites.json');
const HAVE_ASSETS = existsSync(MAPS_PATH) && existsSync(SPRITES_PATH);
const mapsJson = HAVE_ASSETS ? JSON.parse(readFileSync(MAPS_PATH, 'utf8')) : null;
const spritesJson = HAVE_ASSETS ? JSON.parse(readFileSync(SPRITES_PATH, 'utf8')) : null;

// Framed op37 textbox (mode 0, face null): planHudForSnapshot paints 'skip'.
const FRAMED = { mode: 0, face: null };
// Centred op34 textbox (mode 2): planHudForSnapshot paints no label.
const CENTRED = { mode: 2, face: null };
// Caption op38 textbox (mode 3): planHudForSnapshot paints no label.
const CAPTION = { mode: 3, face: null };

function pureDecision() {
  // Direct modular lane export (world-input): pack 1 decision over inputs.
  return (logical, snap) => eventZoneTapDecision(logical, snap, 1);
}

function makeEventHost({ pack = 1, script = '25ff070e02' } = {}) {
  const h = makeS05Host({ pack, script, strings: [{ id: 7, text: 'Line' }] });
  const tickSkip = [];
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
    advanceInput: () => {
      advances.push(true);
      return origAdvance?.();
    },
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
    dialogueLayout: () => null,
  });
  // The S05 host installs the real modular route/decision lanes on `h.c`.
  let finger = 0;
  return {
    ...h,
    tickSkip,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      h.c.routeCanvasPointer({ x, y }, event);
      h.c.pack1Gesture?.pointerUp(event);
    },
  };
}

function makeOpeningHost(pack = 1) {
  const h = makeS05TouchHost({ pack });
  const session = new GameSession({ mapsJson, spritesJson });
  session.startNewGame({ route: 0 });
  Object.assign(h.c, {
    session,
    lastSnap: session.snapshot(),
    lastGeometry: null,
    lastMapId: session.snapshot().mapId,
    isChoiceSoftkeyPoint,
    LEFT_SOFTKEY_ZONE,
    isLeftSoftkeyPoint,
    // The touch-host fixture stubs this decision to null; restore the real
    // modular lane decision (bound to this host) for the opening taps.
    eventZoneTapDecision: (logical, snap, packId, opts) => eventZoneTapDecision(logical, snap, packId, opts, h.c),
  });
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

test('S06-01: the grown B259 zones are used only with a drawn button; the pre-B259 Pack-1 zones apply without it', () => {
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE }, { x0: 183, x1: 239, y0: 383, y1: 399 });
  assert.deepEqual({ ...SKIP_SOFTKEY_ZONE_NO_BUTTON }, { x0: 198, x1: 237, y0: 383, y1: 397 },
    'Approved ROP1-B145 strict zone without the button');
  assert.deepEqual({ ...CHOICE_SOFTKEY_ZONE_NO_BUTTON }, { x0: 190, x1: 238, y0: 383, y1: 398 },
    'Approved ROP1-B139 choice zone without the MENU button');

  // Drawn (default): every pixel of the grown box still skips.
  assert.equal(isSkipSoftkeyPoint(183, 385), true);
  assert.equal(isSkipSoftkeyPoint(239, 399), true);
  assert.equal(isChoiceSoftkeyPoint(183, 385), true);
  assert.equal(isChoiceSoftkeyPoint(239, 399), true);

  // Not drawn: the grown-only strip (x183..197, x238..239, y398..399) is
  // outside; the B145/B139 cores still hit.
  for (const [x, y] of [[183, 385], [190, 390], [239, 390], [200, 399], [238, 398]]) {
    assert.equal(isSkipSoftkeyPoint(x, y, { buttonDrawn: false }), false, `SKIP (${x},${y}) outside B145`);
  }
  for (const [x, y] of [[198, 383], [237, 397], [200, 390]]) {
    assert.equal(isSkipSoftkeyPoint(x, y, { buttonDrawn: false }), true, `SKIP (${x},${y}) inside B145`);
  }
  for (const [x, y] of [[183, 385], [189, 390], [239, 399], [190, 399]]) {
    assert.equal(isChoiceSoftkeyPoint(x, y, { buttonDrawn: false }), false, `MENU (${x},${y}) outside B139`);
  }
  for (const [x, y] of [[190, 390], [238, 398], [200, 390]]) {
    assert.equal(isChoiceSoftkeyPoint(x, y, { buttonDrawn: false }), true, `MENU (${x},${y}) inside B139`);
  }

  // Packs 2-6 ignore buttonDrawn and keep x198..238, y383..398.
  for (const pack of [2, 3]) {
    assert.equal(isSkipSoftkeyPoint(183, 385, { packId: pack, buttonDrawn: false }), false);
    assert.equal(isSkipSoftkeyPoint(238, 398, { packId: pack, buttonDrawn: false }), true);
    assert.equal(isChoiceSoftkeyPoint(183, 385, { packId: pack, buttonDrawn: false }), false);
    assert.equal(isChoiceSoftkeyPoint(238, 398, { packId: pack, buttonDrawn: false }), true);
  }
});

test('S06-01 pure: eventZoneTapDecision gates the grown zone on the painted SKIP button', () => {
  const decide = pureDecision();
  // Framed talk (button drawn): the grown zone applies.
  const framedSnap = { error: null, wait: 'dialogue', dialogue: FRAMED, skipping: false, queue: [{ id: 1 }] };
  for (const [x, y] of [[183, 385], [239, 399], [200, 390]]) {
    assert.equal(decide({ x, y }, framedSnap), 'start-skip', `framed (${x},${y}) starts SKIP`);
  }
  // Centred (opcode 34 mode 2) and caption (mode 3) text: no button drawn.
  for (const [name, dialogue] of [['centred', CENTRED], ['caption', CAPTION]]) {
    const snap = { error: null, wait: 'dialogue', dialogue, skipping: false, queue: [{ id: 1 }] };
    assert.equal(planHudForSnapshot(snap).textRight, null, `${name} paints no SKIP button`);
    for (const [x, y] of [[190, 390], [183, 399], [239, 390]]) {
      assert.equal(decide({ x, y }, snap), null, `${name} (${x},${y}) is ordinary OK`);
    }
    assert.equal(decide({ x: 200, y: 390 }, snap), 'start-skip', `${name} (200,390) is inside B145 and still skips`);
  }
  // Delay/camera/fade/image waits: no dialogue, no button.
  for (const wait of ['delay', 'camera', 'fade', 'image', 'animation']) {
    const snap = { error: null, wait, dialogue: null, skipping: false, queue: [{ id: 1 }] };
    assert.equal(planHudForSnapshot(snap).textRight, null, `${wait} paints no SKIP button`);
    for (const [x, y] of [[190, 390], [183, 399], [238, 398]]) {
      assert.equal(decide({ x, y }, snap), null, `${wait} (${x},${y}) is ordinary OK`);
    }
    assert.equal(decide({ x: 200, y: 390 }, snap), 'start-skip', `${wait} (200,390) still skips`);
  }
  // Popup without a framed textbox: the B145 zone decides; zone hits still dismiss.
  const popupSnap = { error: null, wait: 'popup', popup: { type: 2, id: 7 }, dialogue: null, skipping: false, queue: [{ id: 1 }] };
  assert.equal(decide({ x: 183, y: 385 }, popupSnap), null, 'popup (183,385) no longer dismisses through the grown zone');
  assert.equal(decide({ x: 200, y: 390 }, popupSnap), 'dismiss-popup', 'popup (200,390) still dismisses inside B145');
  const framedPopup = { ...popupSnap, dialogue: FRAMED };
  assert.equal(decide({ x: 183, y: 385 }, framedPopup), 'dismiss-popup', 'popup over framed text dismisses through the grown zone');
});

test('S06-01 production path: centred text (opcode 34 mode 2) tap at (183,399) advances instead of skipping', () => {
  const h = makeEventHost({ script: '22070e02' });
  assert.equal(h.session.snapshot().dialogue?.mode, 2, 'host sits in centred text');
  assert.equal(planHudForSnapshot(h.session.snapshot()).textRight, null, 'no SKIP button is painted');
  h.tap(183, 399);
  h.step();
  assert.equal(h.tickSkip[0], false, '(183,399) must not arm SKIP');
  assert.equal(h.session.skipping, false);
  assert.equal(h.advances.length, 1, '(183,399) falls through to the ordinary OK advance');
});

test('S06-01 production path: framed talk keeps the grown B259 zone', () => {
  for (const [x, y] of [[183, 385], [239, 399], [200, 390]]) {
    const h = makeEventHost({ script: '25ff070e02' });
    assert.equal(planHudForSnapshot(h.session.snapshot()).textRight, 'skip', 'the SKIP button is painted');
    h.tap(x, y);
    h.step();
    assert.equal(h.tickSkip[0], true, `framed tap at (${x},${y}) arms SKIP`);
    assert.equal(h.advances.length, 0, `framed tap at (${x},${y}) does not advance the dialogue`);
  }
});

test('S06-01 production path: map 105 opening delay tap at (190,390) cuts the delay instead of skipping', { skip: !HAVE_ASSETS && 'pack-1 assets not staged' }, () => {
  const h = makeOpeningHost(1);
  const snap = h.session.snapshot();
  assert.equal(snap.wait, 'delay', 'the shipped opening starts with a script delay');
  assert.equal(planHudForSnapshot(snap).textRight, null, 'no SKIP button is painted on the opening delay');
  h.tap(190, 390);
  h.step();
  assert.equal(h.session.skipping, false, '(190,390) cuts the delay as ordinary OK, never SKIP');
  assert.equal(h.session.effectSprite?.id, 1, 'the OK cut the opening delay');

  const inside = makeOpeningHost(1);
  inside.tap(200, 390);
  inside.step();
  assert.equal(inside.session.skipping, true, '(200,390) is inside the pre-B259 zone and still starts SKIP');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s25-s06-01-yieldto-retired-skip-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s25-s06-01-yieldto-retired-skip-zone", async () => {
/**
 * S06-01 (round 25, follow-up): the grown Approved ROP1-B259 SKIP zone must
 * follow the painter in the one-frame opcode-20 yieldTo frame too.
 *
 * Native APK reference (libroomofprey1.arm32):
 * - EventMgr_checkTouchPoint 0x35788 -> MainFrame_checkPointSoftKey
 *   0x4dc1c -> MainFrame_checkPointSoftKey2 0x4db78 is
 *   isPointInZone(x, y, W-0x2a, H-0x11, 0x28, 0xf) with inclusive bounds at
 *   MainFrame_isPointInZone 0x4db3c (x198..238, y383..398); a miss sends
 *   ordinary OK (-5, mvn r0, #4 at 0x357e4). The zone test never looks at
 *   the text state.
 * - GameFrame_drawGameSkip 0x3c9b4 is drawn only from
 *   EventMgr_drawTextFrame 0x36f7c with the talkPosition <= 1 flag
 *   (EventMgr_drawText 0x371f4..0x37200) and isSelectPopup == 0
 *   (0x36f14); initTextBox retirement (drawText returns at 0x37114 unless
 *   EventMgr_isTalkState 0x353c0) takes the frame away. The port plans
 *   textRight 'skip' for the opcode-20 yield frame only when the kept
 *   choice textbox is NOT retired (renderGame: retiredChoiceTextbox plans
 *   dialogue null -> no frame); every shipped pack-1 choice (opcode 50/51)
 *   is directly followed by opcode 20, so every confirmed choice passes
 *   through this frame.
 *
 * Round-25 behaviour before this follow-up: eventZoneTapDecision counted
 * 'yieldTo' as drawn whenever the dialogue was framed, so in the retired
 * yield frame (no SKIP on screen) taps at x183..197 (also x238..239,
 * y398..399) still armed SKIP through the grown x183..239/y383..399 zone
 * while the APK sends OK for x190. The fix gates the yieldTo arm on the
 * same painter condition: retired (or non-opcode-20) yield frames keep the
 * pre-B259 Pack-1 zone (Approved ROP1-B145: x198..237, y383..397).
 */

const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;

/**
 * A pack-1 host on the shipped map-0 two-way choice (opcode 51) with its
 * opcode-20 suffix, confirmed and closed to phase 0, then stepped once so
 * gameStep performs finishSelectResume and lands in the opcode-20 yield
 * frame (wait 'yieldTo', yieldTo.op 20, dialogue restored). The tap is then
 * driven through the real routeCanvasPointer -> nativeEventPoint ->
 * gameStep -> eventZoneTapDecision path.
 */
function yieldHost({ retired }) {
  const h = makeS05TouchHost({ choice: true, pack: 1 });
  const c = h.c;
  const source = maps.find(map => map.id === 0);
  const chunk = source.functions.chunks.find(chunk =>
    decodeFunctionChunk(Buffer.from(chunk.hex, 'hex')).some(instruction => instruction.opcode === 51));
  const choice = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'))
    .find(instruction => instruction.opcode === 51);
  const map = h.session.mapsById.get(900);
  map.functions.chunks.find(entry => entry.id === 1).hex = chunk.hex.slice(choice.byteOffset * 2);
  map.strings = source.strings;
  h.session.enterMap(900);
  c.choiceOwner = { session: h.session, id: h.session.select.id,
    controller: createNativeChoice(choiceRequestFor(h.session.snapshot())), pendingPoint: null };
  c.lastSnap = h.session.snapshot();
  h.session.drainEffects();
  // Restore the real modular decision (the touch-host fixture stubs it to
  // null); `routeCanvasPointer` is already the real lane method on `c`.
  c.eventZoneTapDecision = (logical, snap, packId, opts) => eventZoneTapDecision(logical, snap, packId, opts, c);
  const skipCalls = [];
  const advances = [];
  const origSetSkip = h.session.setSkipEvent.bind(h.session);
  h.session.setSkipEvent = (flag) => { skipCalls.push(flag); return origSetSkip(flag); };
  const origAdvance = c.advanceInput;
  c.advanceInput = (...args) => { advances.push(true); return origAdvance?.(...args); };
  // Confirm and close to phase 0, then one game step resumes into op20.
  c.choiceConfirmRow(0, c.choiceOwner.id);
  while (c.choiceOwner.controller.snapshot().phase > 0) c.choiceOwner.controller.onPaintSuccess();
  assert.equal(c.choiceOwner.controller.snapshot().phase, 0);
  h.step();
  assert.equal(h.session.wait, 'yieldTo', 'the resumed choice lands in the one-frame opcode-20 yield');
  assert.equal(h.session.yieldTo?.op, 20);
  assert.notEqual(h.session.dialogue, null, 'gameStep restores the kept choice textbox for the yield frame');
  assert.equal(h.session.dialogue.mode, 0, 'the kept body is the framed mode-0 textbox');
  c.pagesCache = { textbox: h.session.dialogue, nativeTextboxRetired: retired };
  let finger = 100;
  return {
    ...h,
    skipCalls,
    advances,
    tap(x, y) {
      const event = pointer(++finger, x, y, true);
      c.routeCanvasPointer({ x, y }, event);
      c.pack1Gesture?.pointerUp(event);
    },
  };
}

test('S06-01 follow-up pure: the yieldTo arm follows the painter (retired/non-op20 yields keep the B145 zone)', () => {
  const decide = (logical, snap, packId, opts) => eventZoneTapDecision(logical, snap, packId, opts);
  assert.equal(typeof decide, 'function', 'the production decision is loaded');
  const yieldSnap = { error: null, wait: 'yieldTo', dialogue: { mode: 0, face: null }, skipping: false, queue: [{ id: 1 }] };
  // Kept (non-retired) opcode-20 textbox: the painter draws 'skip'.
  for (const [x, y] of [[183, 399], [239, 390], [190, 390]]) {
    assert.equal(decide({ x, y }, yieldSnap, 1, { yieldSkipDrawn: true }), 'start-skip',
      `kept yield (${x},${y}) starts SKIP through the grown zone`);
  }
  // Retired (or non-opcode-20) yield: no button is painted.
  assert.equal(planHudForSnapshot({ ...yieldSnap, dialogue: null }).textRight, null, 'retired yield plans no SKIP button');
  for (const [x, y] of [[190, 390], [183, 399], [239, 390], [238, 398]]) {
    assert.equal(decide({ x, y }, yieldSnap, 1, { yieldSkipDrawn: false }), null,
      `retired yield (${x},${y}) is ordinary OK`);
  }
  assert.equal(decide({ x: 200, y: 390 }, yieldSnap, 1, { yieldSkipDrawn: false }), 'start-skip',
    'retired yield (200,390) is inside the B145 core and still skips');
});

test('S06-01 follow-up production path: retired opcode-20 yield frame (no SKIP painted) keeps the B145 zone', () => {
  for (const [x, y] of [[190, 390], [183, 399], [239, 390], [238, 398]]) {
    const h = yieldHost({ retired: true });
    assert.equal(planHudForSnapshot({ ...h.session.snapshot(), dialogue: null }).textRight, null,
      'the retired yield frame paints no SKIP button');
    h.tap(x, y);
    h.step();
    assert.deepEqual(h.skipCalls, [], `retired yield tap at (${x},${y}) never arms SKIP`);
    assert.equal(h.advances.length, 1, `retired yield tap at (${x},${y}) falls through to ordinary OK`);
    assert.equal(h.session.skipping, false);
  }
  const inside = yieldHost({ retired: true });
  inside.tap(200, 390);
  inside.step();
  assert.deepEqual(inside.skipCalls, [true], 'retired yield (200,390) is inside B145 and still starts SKIP');
  assert.equal(inside.advances.length, 0, '(200,390) does not advance the dialogue');
});

test('S06-01 follow-up production path: kept opcode-20 yield textbox keeps the grown B259 zone', () => {
  const h = yieldHost({ retired: false });
  h.tap(183, 399);
  h.step();
  assert.deepEqual(h.skipCalls, [true], 'kept yield (183,399) arms SKIP through the drawn-button zone');
  assert.equal(h.advances.length, 0, 'kept yield (183,399) does not fall through to OK');
});

test('S06-01 follow-up phase-0 frame: the retired textbox keeps the B145 zone, the kept one the B259 zone', () => {
  function phase0Host(retired) {
    const h = makeS05TouchHost({ choice: true, pack: 1 });
    h.c.choiceConfirmRow(0, h.c.choiceOwner.id);
    while (h.c.choiceOwner.controller.snapshot().phase > 0) h.c.choiceOwner.controller.onPaintSuccess();
    assert.equal(h.c.choiceOwner.controller.snapshot().phase, 0);
    h.c.pagesCache = { textbox: h.session.dialogue, nativeTextboxRetired: retired };
    return h;
  }
  // Retired at phase 0: the grown-only strip (190,390) is ordinary choice
  // input (no skip), the B145 core (200,390) still skips.
  const retiredOut = phase0Host(true);
  retiredOut.c.choiceOwner.pendingPoint = { x: 190, y: 390 };
  retiredOut.c.consumeNativeChoicePoint();
  assert.equal(retiredOut.session.skipping, false, 'retired phase-0 (190,390) does not skip');
  const retiredIn = phase0Host(true);
  retiredIn.c.choiceOwner.pendingPoint = { x: 200, y: 390 };
  retiredIn.c.consumeNativeChoicePoint();
  assert.equal(retiredIn.session.skipping, true, 'retired phase-0 (200,390) is inside B145 and skips');
  // Kept at phase 0: the grown strip (183,385) skips.
  const kept = phase0Host(false);
  kept.c.choiceOwner.pendingPoint = { x: 183, y: 385 };
  kept.c.consumeNativeChoicePoint();
  assert.equal(kept.session.skipping, true, 'kept phase-0 (183,385) skips through the grown zone');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-title-delete-notice-any-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-title-delete-notice-any-key", async () => {
      const keyForEvent = titleKeyForEvent;
// The base revision has no phone-key gate module; its listener does not
// reference one, so the fallback is inert there.
let isPhoneKeyEvent = () => false;
try {
  ({ isPhoneKeyEvent } = await import("../../../src/packs/rop1/presentation/ui/native-phone-keys.js"));
} catch { /* base revision */ }

const storage = new Map();
const element = () => ({
  hidden: false,
  disabled: false,
  textContent: '',
  innerHTML: '',
  style: {},
  addEventListener() {},
  removeEventListener() {},
  append() {},
  click() {},
  setAttribute() {},
  removeAttribute() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const canvas = () => ({
  width: 0,
  height: 0,
  addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? canvas() : element()),
  querySelector: () => null,
  addEventListener() {},
  createElement: (tag) => (tag === 'canvas' ? canvas() : element()),
  exitFullscreen: () => Promise.resolve(),
  documentElement: { requestFullscreen: () => Promise.resolve() },
  fullscreenElement: null,
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {});
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

// Direct modular lane export (title-front) replaces the former app import.

function keyEvent(key, target, extra = {}) {
  return {
    key,
    target,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    defaultPrevented: false,
    repeat: false,
    ...extra,
  };
}

test('Pack 1 delete notice acknowledges only the phone keys the Android host forwards', () => {
  const body = { tagName: 'BODY' };
  // MainActivity.toWipiKey 0x3d634 / dispatchKeyEvent 0x3d574 deliver
  // BACK, ENTER, 0-9, STAR, POUND and DPAD to NewGameSub_KeyPressed
  // 0x59fac; its NewGameSub_keyPressDelete 0x596fc consumes the next key
  // without reading it.
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Enter', ' ', 'Escape', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#']) {
    assert.equal(deleteNoticeBodyKeyRoute(keyEvent(key, body), 'delete-notice', true), 'ack', key);
  }
  // toWipiKey returns 0 for these: dispatchKeyEvent falls through to
  // Activity.dispatchKeyEvent, so no guest owner can see them.
  for (const key of ['q', 'F5', 'Backspace', 'Tab', 'Delete', 'm', 'f', 'i', 't', 'c']) {
    assert.equal(deleteNoticeBodyKeyRoute(keyEvent(key, body), 'delete-notice', true), null, key);
  }
  assert.equal(deleteNoticeBodyKeyRoute(keyEvent('1', body), 'delete-notice'), 'ack', 'existing narrow key set remains available');
  assert.equal(deleteNoticeBodyKeyRoute(keyEvent('q', body), 'delete-notice'), null, 'other packs keep the narrow key set');

  const input = { tagName: 'INPUT' };
  const button = { tagName: 'BUTTON' };
  for (const event of [
    keyEvent('5', body, { ctrlKey: true }),
    keyEvent('5', body, { altKey: true }),
    keyEvent('5', body, { metaKey: true }),
    keyEvent('5', body, { isComposing: true }),
    keyEvent('5', body, { defaultPrevented: true }),
    keyEvent('5', body, { repeat: true }),
    keyEvent('5', input),
    keyEvent('Enter', button),
    keyEvent(' ', button),
    keyEvent('Shift', body),
  ]) {
    assert.equal(deleteNoticeBodyKeyRoute(event, 'delete-notice', true), null, `${event.key} guard`);
  }

  assert.equal(deleteNoticeBodyKeyRoute(keyEvent('5', body), 'main', true), null);
  assert.equal(deleteNoticeBodyKeyRoute(keyEvent('5', body), 'confirm', true), null);
});

/** Whole production keydown listener + real title owner + real dispatcher. */
function titleFixture({ notice = false } = {}) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  if (notice) {
    menu.showDeleteNotice('삭제완료');
    menu.armDeleteNotice();
  }
  const intents = [];
  // Record each intent the real controller produces, then let the real
  // lane dispatcher handle it (the modular `handleTitleIntent` is internal
  // and no longer routed through a context stub).
  const origPressKey = menu.pressKey.bind(menu);
  menu.pressKey = (key) => {
    const result = origPressKey(key);
    if (result?.intent) intents.push(result.intent.type ?? null);
    return result;
  };
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    doc: { activeElement: null, hidden: false, addEventListener() {}, removeEventListener() {} },
    deleteNoticeBodyKeyRoute,
    keyForEvent, isNativeActivatableTarget, isEditingTarget, isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {},
  });
  const handle = event => context.handleDocumentKeyDown(event);
  const fire = (key, code) => {
    const event = {
      key, code, target: { tagName: 'BODY' }, cancelable: true,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      defaultPrevented: false, repeat: false,
      preventDefault() { this.prevented = true; }, stopPropagation() {},
    };
    handle(event);
    return event;
  };
  return { menu, intents, fire };
}

test('S22-06: browser-only mapped keys never acknowledge the armed delete notice', () => {
  // MainActivity.toWipiKey 0x3d634 returns zero for Android key codes that
  // do not exist on the phone keypad; dispatchKeyEvent 0x3d574 then falls
  // through to Activity.dispatchKeyEvent, so the guest never sees them.
  // The host I/T/C/M/F shortcuts are browser conveniences with no phone
  // code: they must not reach NewGameSub_KeyPressed 0x59fac, whose first
  // call NewGameSub_keyPressDelete 0x596fc consumes the next delivered key
  // (there is no key test inside it). This drives the production keydown
  // listener and the real title controller, not a copy of the decision.
  const h = titleFixture({ notice: true });
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    h.fire(key, code);
    assert.deepEqual(h.intents, [], `${key} must not acknowledge the notice`);
    assert.equal(h.menu.state.view, 'delete-notice', `${key} leaves the notice armed`);
  }
  // Forwarded phone keys still hit the delete helper and produce exactly
  // one acknowledgement intent each.
  for (const [key, code] of [['ArrowUp', 'ArrowUp'], ['5', 'Digit5'], ['Enter', 'Enter'],
    [' ', 'Space'], ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3']]) {
    h.intents.length = 0;
    h.fire(key, code);
    assert.deepEqual(h.intents, ['ack-fresh-delete'], `${key} acknowledges once`);
  }
});

test('S15-V03 plain title ignores browser-only aliases and keeps forwarded phone keys', () => {
  // TitleFrame_KeyPressed 0x5e1e8 ignores the key value once the counter
  // at 0x5e1f0..0x5e204 is past 9, but MainActivity.toWipiKey 0x3d634
  // returns 0 for I/T/C and dispatchKeyEvent 0x3d574 never queues them.
  // The production document listener must not treat those aliases as the
  // splash's any-key. A forwarded phone key still dismisses.
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC']]) {
    const h = titleFixture();
    h.fire(key, code);
    assert.deepEqual(h.intents, [], `${key} must not dismiss the splash`);
    assert.equal(h.menu.state.view, 'title', `${key} leaves the splash up`);
  }
  const phone = titleFixture();
  phone.fire('Enter', 'Enter');
  assert.deepEqual(phone.intents, ['title-dismissed'], 'Enter still dismisses the splash');
  assert.equal(phone.menu.state.view, 'main');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-title-loader4-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-title-loader4-boundary", async () => {
// Actual host/controller boundaries. Native burst evidence lives under title-loader4-20261004-v1.
const settle=async()=>{for(let i=0;i<80;i++)await Promise.resolve();};
const loaderManifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')));
const loaderSprites=loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json',__TESTS_URL),'utf8')));
function fixture(pack=1){
 let now=103410,live=true;const log=[],errors=[];
 const menu=createNativeTitleMenu({createdAt:102805,now:()=>now,hasCheckpoint:false,endings:[],deferTitleDismiss:pack===1,
  getProcessFrame:pack===1?()=>c.gameFrame:undefined});
 // The real paint pipeline commits through the controller; log each commit
 // as the former stubbed prepareAndPaintMenu log entry did.
 const origCommitPaint=menu.commitPaint.bind(menu);
 menu.commitPaint=(plan)=>{const anim=menu.state.anim;const result=origCommitPaint(plan);log.push(['paint',now,plan.view,anim]);return result;};
 let generation=7;
 const gate={issue:()=>{generation+=1;return generation;},current:()=>generation,isCurrent:token=>live&&token===generation};
 const renderer={
  generation:0,invalidate:Renderer.prototype.invalidate,present(){},
  ctx:makeStubCtx(),clear(){},drawSpriteParts(){},drawAnchored(){},drawRunText(){},
  loadImage:async()=>({width:240,height:400}),
  render:async()=>{log.push(['title-paint',now]);return 'painted';},
 };
 const c=createRop1HostContext({
  GAME_PACK:{id:pack},gate,screen:'title',request:7,token:7,titleMenu:menu,
  pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,
  gameFrame:11,titleFrame:11,titleMount:null,lastTick:103410,lastPlaytimeTick:103410,appHidden:false,
  rankingOverlay:null,exitOverlay:null,secondary:null,lastPanelSig:null,
  playingBgmKey:'bgm:8',bgmPlayOk:true,
  gameTouchClock:()=>now,Date:{now:()=>now},performance:{now:()=>now},
  renderer,manifest:loaderManifest,sprites:loaderSprites,
  audioOwner:{stopBgm(){log.push(['stop',now]);}},
  ensureTrack:(key,token)=>log.push(['music',now,key,token]),
  // Destination-music seam: record the same ensureTrack call the former
  // extracted syncTitleDestinationMusic made through the stubbed ensureTrack.
  syncTitleDestinationMusic:(prevView,nextView)=>{if(prevView!==nextView)log.push(['music',now,'bgm:8',7]);},
  syncChrome(){},refreshTitleMount(){log.push(['mount',now]);},
  requestAnimationFrame(){},cancelAnimationFrame(){},notify(){},reportError:error=>errors.push(error),
 });
 c.gate=gate;
 return {c,menu,log,errors,set:value=>{now=value;},stale:()=>{live=false;},
  async frame(value){now=value;c.frameLoop(value);await settle();assert.deepEqual(errors,[]);}};
}
// Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
test('loader4 callback retains title and its last surface, keeps BG08 unstopped, and blocks rapid input',async()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');await settle();
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);
 assert.equal(f.c.lastTick,103410);assert.equal(f.c.renderer.generation,1);assert.equal(f.c.desiredTrackKey(),'bgm:8');
 assert.deepEqual(f.log.filter(x=>x[0]==='stop'),[]);assert.equal(f.log.some(x=>x[0]==='paint'||x[0]==='music'),false);
 for(const key of ['down','ok','up','any'])f.c.dispatchTitleKey(key);
 f.c.dispatchTitleTouch(120,150);await settle();
 assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);assert.equal(f.c.renderer.generation,1);
 assert.equal(f.log.filter(x=>x[0]==='stop').length,0);
});
test('loader4 is consumed only on next due Process then paints main0 once and accepts input',async()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');await f.frame(103450);
 assert.equal(f.menu.state.view,'title');assert.equal(f.log.some(x=>x[0]==='paint'),false);
 await f.frame(103465);assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.menu.state.view,'main');
 assert.equal(f.menu.state.mainSelected,0);assert.equal(f.menu.state.anim,1);assert.equal(f.c.titleFrame,11);
 assert.deepEqual(f.log.filter(x=>x[0]==='music'||x[0]==='paint'),[['music',103465,'bgm:8',7],['paint',103465,'main',0]]);
 f.c.dispatchTitleKey('down');assert.equal(f.menu.state.mainSelected,1);assert.equal(f.menu.state.anim,0);
 await f.frame(103520);assert.deepEqual(f.log.filter(x=>x[0]==='paint').map(x=>x.slice(1)),[[103465,'main',0],[103520,'main',0]]);
 assert.equal(f.log.filter(x=>x[0]==='music').length,1);
});
test('loader4 touch and mounted intent use the same pending owner without premature main controls',()=>{
 for(const route of ['touch','mounted']){
  const f=fixture();
  if(route==='touch')f.c.dispatchTitleTouch(120,200);
  else {const result=f.menu.pressKey('ok');assert.equal(result.changed,false);f.c.handleTitleIntent(result.intent);}
  assert.equal(f.menu.state.view,'title');assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.c.desiredTrackKey(),'bgm:8');
 }
});
for(const stale of ['request','controller','screen','gate'])test(`loader4 drops stale ${stale} owner without completing or starting music`,()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');
 if(stale==='request')f.c.request++;
 if(stale==='controller')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true});
 if(stale==='screen')f.c.screen='game';
 if(stale==='gate')f.stale();
 assert.equal(f.c.processNativeTitleDismiss(),false);assert.equal(f.c.pendingNativeTitleDismiss,null);
 assert.equal(f.menu.state.view,'title');assert.equal(f.log.some(x=>x[0]==='music'||x[0]==='paint'),false);
});
test('loader4 controller completion is idempotent and resets main animation exactly once',()=>{
 const f=fixture();f.c.dispatchTitleKey('ok');assert.equal(f.c.processNativeTitleDismiss(),true);
 f.menu.pressKey('down');const revision=f.menu.state.revision;
 assert.equal(f.c.processNativeTitleDismiss(),false);assert.equal(f.menu.completeTitleDismiss().changed,false);
 assert.equal(f.menu.state.mainSelected,1);assert.equal(f.menu.state.revision,revision);
});
for(const pack of [2,3,4,5,6])test(`loader4 Pack${pack} preserves immediate title dismissal and repaint`,async()=>{
 const f=fixture(pack);f.c.dispatchTitleKey('ok');await settle();
 assert.equal(f.menu.state.view,'main');assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.c.nativeTitleDismissOwnsInput(),false);
 // Legacy handleTitleIntent and dispatchTitleKey both request paint; its busy
 // drain paints the second frame. Keep that existing non-Pack1 behavior.
 assert.equal(f.log.filter(x=>x[0]==='music').length,1);assert.deepEqual(f.log.filter(x=>x[0]==='paint').map(x=>x[3]),[0,1]);
});

// Reuse the existing title DOM fixture, not a replacement mount implementation.
const domFixture=extractHostFunctions(readFileSync(new URL("./unit/rop1/native-title-menu-state.test.js",__TESTS_URL),'utf8'),['fakeDocument']).source;
const domContext=vm.createContext({});vm.runInContext(domFixture,domContext);
function mountedFixture(){
 const f=fixture();const {doc}=domContext.fakeDocument(),layer=doc.createElement('div');
 // Bind the fake document on every lane seam (c.doc plus the canvas
 // ownerDocument that docOf resolves through) before the real syncTitleLayer.
 f.c.doc=doc;
 if(f.c.state?.dom?.canvas)f.c.state.dom.canvas.ownerDocument=doc;
 f.c.dom.frameWrap=layer;
 Object.assign(f.c,{titleMount:null,titleMountSig:null});
 f.c.syncTitleLayer();assert.deepEqual(f.errors,[]);
 return {...f,doc,layer};
}
const control=(node,id)=>node.getAttribute?.('data-control')===id?node:(node.children??[]).map(child=>control(child,id)).find(Boolean);
const key=(target,value)=>({key:value,target,repeat:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.cancelBubble=true;}});
for(const route of ['stage-key','native-click'])test(`loader4 actual mounted ${route} reserves once and pending button/key input remains inert`,()=>{
 const f=mountedFixture(),stage=f.c.titleMount.element,button=control(stage,'title-any');assert.ok(button);
 if(route==='stage-key')stage.dispatchKey(key(stage,'Enter'));else button.click();
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.menu.state.view,'title');
 button.click();stage.dispatchKey(key(stage,'ArrowDown'));stage.dispatchKey(key(stage,'Enter'));
 assert.equal(f.menu.state.view,'title');assert.equal(f.menu.state.mainSelected,0);assert.equal(f.log.filter(x=>x[0]==='stop').length,0);
 assert.equal(f.c.renderer.generation,1);assert.equal(f.log.some(x=>x[0]==='music'||x[0]==='paint'),false);
});
for(const replaced of ['controller','screen'])test(`loader4 detached mounted button cannot mutate or reserve a replacement ${replaced}`,()=>{
 const f=mountedFixture(),oldStage=f.c.titleMount.element,oldButton=control(oldStage,'title-any');
 f.c.titleMount.unmount();f.c.titleMount=null;
 if(replaced==='controller')f.c.titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:true});
 else f.c.screen='game';
 f.c.syncTitleLayer();oldButton.click();oldStage.dispatchKey(key(oldStage,'Enter'));
 assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.menu.state.view,'title');assert.equal(f.c.titleMenu.state.view,'title');
 assert.equal(f.log.filter(x=>x[0]==='stop').length,0);assert.equal(f.c.renderer.generation,0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-title-process-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-title-process-gate", async () => {
// Controlled actual-function regressions. Not a native/Android or pixel replay.
// Native: MainFrame_Process compares OLD value to 1000, then +1; only OLD>1000 resets0.
// TitleFrame_KeyPressed accepts >9. HandsOnFrame_Finalize resets0 after installing Title.

const settle=async()=>{for(let i=0;i<80;i++)await Promise.resolve();};
const gateManifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')));
const gateSprites=loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json',__TESTS_URL),'utf8')));
function fixture(pack=1,initialFrame=0){
 let now=102805,live=true;
 const log=[],errors=[],control={result:'painted',block:null};
 // The real buildTitleMenu stamps the menu with the wall clock; pin that
 // clock to this fixture's controlled `now` (restored by the suite sweep).
 // The menu's elapsed gate reads global performance.now(), so pin both.
 Date.now=()=>now;
 try{globalThis.performance.now=()=>now;}catch{try{Object.defineProperty(globalThis.performance,'now',{configurable:true,value:()=>now});}catch{/* performance seam unavailable */}}
 try{globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){},key:()=>null,length:0};}catch{/* storage seam unavailable */}
 let generation=7;
 const gate={issue:()=>{generation+=1;return generation;},current:()=>generation,isCurrent:token=>live&&token===generation};
 const renderer={
  ctx:makeStubCtx(),clear(){},drawSpriteParts(){},drawAnchored(){},drawRunText(){},
  loadImage:async()=>({width:240,height:400}),
  invalidate(){log.push(['invalidate',now]);},present(){},async render(state){
   log.push(['title-paint',now,state.ops[0]?.frame,c.gameFrame]);
   if(control.block)await control.block();
   if(control.result==='reject')throw new Error('controlled title paint failure');
   return control.result;
  }};
 const c=createRop1HostContext({
  GAME_PACK:{id:pack},gate,screen:'title',request:7,token:7,gameFrame:initialFrame,titleFrame:0,titleMenu:null,titleMount:null,
  pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,titleCheckpoint:null,titleMountSig:null,lastPanelSig:null,
  secondary:null,rankingOverlay:null,exitOverlay:null,
  lastTick:102805,lastPlaytimeTick:102805,appHidden:false,
  catalogs:{},linkedText:[],fingerprint:'unit-fixture',maps:new Map(),
  manifest:gateManifest,sprites:gateSprites,
  renderer,
  notify(){},syncChrome(){},refreshTitleMount(){},
  audioOwner:{stopBgm(){log.push(['stop',now]);}},playingBgmKey:'bgm:8',bgmPlayOk:true,
  ensureTrack:key=>{log.push(['music',now,key]);},syncTitleDestinationMusic(){},
  dom:{startBtn:{disabled:true}},
  reportError:error=>errors.push(error),INSPECT:false,
  Date:{now:()=>now},gameTouchClock:()=>now,performance:{now:()=>now},
  requestAnimationFrame(){},cancelAnimationFrame(){},
 });
 c.gate=gate;
 assert.equal(c.buildTitleMenu(),true);
 return {c,log,errors,control,set:value=>{now=value;},stale:()=>{live=false;},
  async frame(value){now=value;c.frameLoop(value);await settle();},
  installSplash(ticks=51){
   const splash=createStartupSplash({token:7});splash.notePaintSuccess(0);
   for(let i=0;i<ticks;i++){splash.advance();splash.notePaintSuccess(splash.counter);}
   c.splash=splash;c.splashArt={};c.splashTitleReady=true;c.screen='splash';return splash;
  }};
}

test('actual Pack1 buildTitleMenu reads live MainFrame, not walltime or title sprite',()=>{
 const f=fixture(1,0);
 // Source pin for the wiring the former options stub recorded: the modular
 // buildTitleMenu passes a live gameFrame getter only for pack 1.
 assert.match(readRop1HostFile('src/packs/rop1/adapters/title-front.js'),/getProcessFrame: packId === 1 \? \(\) => screenBucket\(c\)\?\.gameFrame : undefined/,'buildTitleMenu passes getProcessFrame only for pack 1');
 f.set(999999);f.c.titleFrame=40;
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.dispatchTitleKey('ok');f.c.dispatchTitleTouch(120,200);
 assert.equal(f.c.pendingNativeTitleDismiss,null);assert.equal(f.c.titleMenu.state.view,'title');
 assert.equal(f.c.gameFrame,0);assert.equal(f.log.some(x=>x[0]==='stop'),false);
});

for(const value of [-1,0,9,9.5,NaN,Infinity,undefined,null])test('Process getter rejects invalid/early '+String(value),()=>{
 const menu=createNativeTitleMenu({hasCheckpoint:false,endings:[],createdAt:0,now:()=>999999,getProcessFrame:()=>value});
 assert.equal(menu.isTitleInputOpen(),false);assert.equal(menu.pressKey('ok').intent,null);
 assert.equal(menu.touch(120,200).intent,null);assert.equal(menu.state.view,'title');
});
for(const value of [10,1000,1001])test('Process getter admits native frame '+value+' independent of elapsed clock',()=>{
 const menu=createNativeTitleMenu({hasCheckpoint:false,endings:[],createdAt:0,now:()=>0,getProcessFrame:()=>value,deferTitleDismiss:true});
 assert.equal(menu.isTitleInputOpen(),true);assert.equal(menu.pressKey('ok').intent.type,'title-dismissed');
 assert.equal(menu.state.view,'title');
});

test('actual due Process opens exactly at 9→10; early and duplicate RAFs do not advance',async()=>{
 const f=fixture(1,8);
 await f.frame(102845);assert.equal(f.c.gameFrame,8);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 await f.frame(102855);assert.equal(f.c.gameFrame,9);f.c.dispatchTitleKey('ok');assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(102855);assert.equal(f.c.gameFrame,9);
 await f.frame(102905);assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 f.c.dispatchTitleKey('ok');assert.equal(f.c.nativeTitleDismissOwnsInput(),true);assert.equal(f.c.gameFrame,10);
 await f.frame(102955);assert.equal(f.c.gameFrame,11);assert.equal(f.c.titleMenu.state.view,'main');
 assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(103005);assert.equal(f.c.gameFrame,12);assert.equal(f.c.titleMenu.state.view,'main');
 assert.deepEqual(f.errors,[]);
});

// MainFrame_Process 0x4e408 compares the old counter with 0x3e8, then stores old+1.
// 0x4e418 ble skips the reset; 0x4e420 stores 0, so 1001 becomes 0.
// TitleFrame_KeyPressed 0x5e1f8 compares that counter with 9 and 0x5e200 bgt accepts it.
// Approved ROP1-B21 (S07-02): the first observation of frame > 9 latches the gate,
// so the wrap to 0 and the following 1..10 stay open and ok is accepted at 0.
test('actual Process uses old-value wrap: 999→1000→1001→0; latched gate stays open through 0 and 1..10',async()=>{
 const opened=fixture(1,999);
 for(const [clock,frame] of [[102855,1000],[102905,1001],[102955,0]]){
  await opened.frame(clock);assert.equal(opened.c.gameFrame,frame);assert.equal(opened.c.titleMenu.isTitleInputOpen(),true);
 }
 assert.equal(opened.c.gameFrame,0);
 opened.c.dispatchTitleKey('ok');assert.equal(opened.c.nativeTitleDismissOwnsInput(),true);
 const held=fixture(1,999);
 for(const [clock,frame] of [[102855,1000],[102905,1001],[102955,0]]){
  await held.frame(clock);assert.equal(held.c.gameFrame,frame);assert.equal(held.c.titleMenu.isTitleInputOpen(),true);
 }
 for(let i=1;i<=10;i++){
  await held.frame(102955+50*i);assert.equal(held.c.gameFrame,i);assert.equal(held.c.titleMenu.isTitleInputOpen(),true);
 }
 assert.deepEqual(opened.errors,[]);assert.deepEqual(held.errors,[]);
});

for(const receipt of ['stale','failed',null,'reject'])test('Process gate opens at10 even when actual drawTitle returns '+String(receipt),async()=>{
 const f=fixture(1,9);f.control.result=receipt;
 await f.frame(102855);assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleFrame,0);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),true);f.c.dispatchTitleKey('ok');
 assert.equal(f.c.nativeTitleDismissOwnsInput(),true);
 assert.equal(f.errors.length,receipt==='reject'?1:0);
});

// MIDASKernelManager::currentTime 0x690c4 reads ftime; timerLoop
// 0x6913c/0x69220..0x69224 admits only when wallNow+10>deadline.
// Approved ROP1-B133 (S21-V01): period-50 owners admit when wallNow >= deadline (102855 here).
test('S18-02: direct title RAF polls wait for the wall clock, including deadline equality',async()=>{
 const f=fixture(1,9);f.control.result='stale';
 f.c.frameLoop(102855);assert.equal(f.c.gameFrame,9);
 assert.equal(f.log.some(x=>x[0]==='title-paint'),false);
 f.set(102854);f.c.frameLoop(102855);assert.equal(f.c.gameFrame,9);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.set(102855);f.c.frameLoop(102855);assert.equal(f.c.gameFrame,10);
 assert.equal(f.log.filter(x=>x[0]==='title-paint').length,1);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 await settle();assert.deepEqual(f.errors,[]);
});

test('in-flight draw cannot delay Process advancement or gate opening',async()=>{
 const f=fixture(1,9);let release;
 f.control.block=()=>new Promise(resolve=>{release=resolve;});
 f.set(102855);
 f.c.frameLoop(102855);
 assert.equal(f.c.gameFrame,10);assert.equal(f.c.titleFrame,0);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 release();await settle();assert.equal(f.c.titleFrame,1);assert.equal(f.c.gameFrame,10);
});

test('hidden RAF does not consume Process; wake advances only one despite a long stall',async()=>{
 const f=fixture(1,0);f.c.appHidden=true;
 await f.frame(110000);assert.equal(f.c.gameFrame,0);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.appHidden=false;await f.frame(110050);
 assert.equal(f.c.gameFrame,1);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
});

test('only accepted HandsOn handoff resets Pack1 MainFrame and a duplicate handoff is inert',()=>{
 const f=fixture(1,77),splash=f.installSplash();f.set(200000);
 assert.equal(f.c.handoffSplashToTitle(7),true);assert.equal(splash.retired,true);
 assert.equal(f.c.gameFrame,0);assert.equal(f.c.titleFrame,0);assert.equal(f.c.lastTick,200000);
 assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.c.gameFrame=12;assert.equal(f.c.handoffSplashToTitle(7),false);assert.equal(f.c.gameFrame,12);
});
for(const cause of ['early','preflight','stale'])test('rejected '+cause+' handoff never resets MainFrame',()=>{
 const f=fixture(1,77);f.installSplash(cause==='early'?50:51);
 if(cause==='preflight')f.c.splashTitleReady=false;if(cause==='stale')f.stale();
 assert.equal(f.c.handoffSplashToTitle(7),false);assert.equal(f.c.gameFrame,77);
 assert.equal(f.c.screen,'splash');
});

test('menu rebuild and direct loader5-style completion preserve global counter',async()=>{
 const f=fixture(1,42);const old=f.c.titleMenu;f.c.buildTitleMenu();
 assert.notEqual(f.c.titleMenu,old);assert.equal(f.c.gameFrame,42);
 f.c.titleMenu.completeTitleDismiss();assert.equal(f.c.gameFrame,42);assert.equal(f.c.pendingNativeTitleDismiss,null);
 await f.frame(102855);assert.equal(f.c.gameFrame,43);assert.equal(f.c.titleMenu.state.view,'main');
});

for(const pack of [2,3,4,5,6])test('Pack'+pack+' keeps elapsed gate and no title-Process gameFrame mutation',async()=>{
 const f=fixture(pack,77);assert.equal(f.c.titleMenu.isTitleInputOpen(),false,'no Process getter: elapsed gate starts closed despite gameFrame 77');
 f.set(103304);assert.equal(f.c.titleMenu.isTitleInputOpen(),false);
 f.set(103305);assert.equal(f.c.titleMenu.isTitleInputOpen(),true);
 await f.frame(103355);assert.equal(f.c.gameFrame,77);
 f.installSplash();assert.equal(f.c.handoffSplashToTitle(7),true);assert.equal(f.c.gameFrame,77);
 await settle();assert.deepEqual(f.errors,[]);
});

// Actual mount, same existing fake DOM fixture; controlled timer is not a game clock.
const domSource=extractHostFunctions(readFileSync(new URL("./unit/rop1/native-title-menu-state.test.js",__TESTS_URL),'utf8'),['fakeDocument']).source;
const domContext=vm.createContext({});vm.runInContext(domSource,domContext);
test('actual refreshGate and its 500ms timer cannot open a stalled Process gate or rebuild focus',async(t)=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {doc}=domContext.fakeDocument(),container=doc.createElement('div');
 const f=fixture(1,0);
 const mount=mountNativeTitleMenu(doc,container,f.c.titleMenu);f.c.titleMount=mount;
 const stage=mount.element,button=stage.children[0];button.focus();
 const created=doc.created.length;
 try {
  assert.equal(stage.getAttribute('data-title-gate'),'closed');
  f.set(103410);t.mock.timers.tick(TITLE_INPUT_GATE_MS+105);
  assert.equal(stage.getAttribute('data-title-gate'),'closed');assert.equal(f.c.gameFrame,0);
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
  f.c.gameFrame=9;await f.frame(103410);
  assert.equal(f.c.gameFrame,10);assert.equal(stage.getAttribute('data-title-gate'),'open');
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
  // Approved ROP1-B21 (S07-02): refreshGate already observed frame 10, so 1001 -> 0 stays open.
  f.c.gameFrame=1001;await f.frame(103460);
  assert.equal(f.c.gameFrame,0);assert.equal(stage.getAttribute('data-title-gate'),'open');
  assert.equal(stage.children[0],button);assert.equal(doc.activeElement,button);assert.equal(doc.created.length,created);
 } finally {mount.unmount();}
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-title-render-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-title-render-boundary", async () => {
// Original ARM counter observations: _mainSprite+12 in menu-current v3.
// Enter 0 -> render 1; down resets 0 -> render 1; a no-game options leaf
// freezes 1; closing it retains 1 until the next render advances to 2.
// These host boundary regressions do not substitute for the actual pixel run.
const settle=async()=>{for(let i=0;i<80;i++)await Promise.resolve();};
const renderCatalogs=loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json',__TESTS_URL),'utf8')));
const renderManifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')));
const renderSprites=loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json',__TESTS_URL),'utf8')));

function harness(pack=1){
  let clock=100000;
  const titleMenu=createNativeTitleMenu({hasCheckpoint:false,endings:[],deferTitleDismiss:pack===1});titleMenu.skipTitleGate();
  const paints=[],paintOptions=[],errors=[];
  const control={blockPromise:null};
  // Paint-cycle logging on the real pipeline seams: a paint cycle opens at
  // its first asset load (prepareAndPaintMenu resolving title art), records
  // nativeAlpha at the background draw, and closes at commitPaint.
  let cycleOpen=false,cycleOptionsLogged=false;
  const origCommitPaint=titleMenu.commitPaint.bind(titleMenu);
  titleMenu.commitPaint=(plan)=>{const result=origCommitPaint(plan);cycleOpen=false;cycleOptionsLogged=false;return result;};
  const renderer={
    ctx:makeStubCtx(),invalidate(){},present(){},clear(){},
    drawSpriteParts(){},
    drawAnchored:(...args)=>{if(cycleOpen&&!cycleOptionsLogged){cycleOptionsLogged=true;paintOptions.push({nativeAlpha:args[5]});}},
    drawRunText(){},
    loadImage:async()=>{
      if(!cycleOpen){cycleOpen=true;paints.push(titleMenu.state.anim);}
      if(control.blockPromise)await control.blockPromise;
      return {width:240,height:400};
    },
    render:async()=>'painted',
  };
  let generation=7;
  const gate={issue:()=>{generation+=1;return generation;},current:()=>generation,isCurrent:token=>token===generation};
  const c=createRop1HostContext({
    GAME_PACK:{id:pack},gate,screen:'title',titleMenu,pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,titleMount:null,secondary:null,
    request:7,token:7,rankingOverlay:null,exitOverlay:null,
    lastPanelSig:null,lastTick:100000,gameFrame:11,titleFrame:0,
    Date:{now:()=>clock},
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock:()=>clock,performance:{now:()=>clock},appHidden:false,
    renderer,manifest:renderManifest,sprites:renderSprites,catalogs:renderCatalogs,
    audioOwner:{stopBgm(){}},playingBgmKey:'bgm:8',bgmPlayOk:true,ensureTrack(){},
    refreshTitleMount(){},syncChrome(){},syncTitleDestinationMusic(){},
    requestAnimationFrame(){},cancelAnimationFrame(){},
    reportError:error=>errors.push(error),notify:()=>{},
  });
  c.gate=gate;
  return {c,paints,paintOptions,errors,control,async frame(now){clock=now;c.frameLoop(now);await settle();assert.deepEqual(errors,[]);}};
}

test('Pack1 Enter and direction callbacks preserve the canvas until one due render',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');await settle();
  // The title key reserves loader4; its next Process installs main before paint.
  assert.equal(h.c.titleMenu.state.view,'title');assert.equal(h.c.nativeTitleDismissOwnsInput(),true);assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[]);
  await h.frame(100020);assert.deepEqual(h.paints,[]);
  await h.frame(100055);assert.deepEqual(h.paints,[0]);assert.equal(h.c.titleMenu.state.anim,1);
  h.c.dispatchTitleKey('down');await settle();
  assert.equal(h.c.titleMenu.state.mainSelected,1);assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[0]);
  await h.frame(100110);assert.deepEqual(h.paints,[0,0]);assert.equal(h.c.titleMenu.state.anim,1);
});

test('Pack1 no-game option close retains its counter until the next scheduled render',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');await h.frame(100055);
  h.c.dispatchTitleKey('down');await h.frame(100110);
  h.c.dispatchTitleKey('ok');await settle();
  assert.equal(h.c.secondary.kind,'options');assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0,0]);
  h.c.secondaryCloseReason('title-main');await settle();
  assert.equal(h.c.secondary,null);assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0,0]);
  await h.frame(100165);assert.deepEqual(h.paints,[0,0,1]);assert.equal(h.c.titleMenu.state.anim,2);
});

test('Pack1 busy title painter waits for a later cadence instead of recursively advancing',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');let release;
  // Block the real asset resolution inside prepareAndPaintMenu.
  h.control.blockPromise=new Promise(resolve=>{release=()=>resolve({width:240,height:400});});
  await h.frame(100055);await h.frame(100110);assert.equal(h.c.titlePaintBusy,true);
  assert.equal(h.c.titlePaintWanted,false);assert.deepEqual(h.paints,[0]);
  release('painted');await settle();assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0]);
  h.control.blockPromise=null;
  await h.frame(100165);assert.deepEqual(h.paints,[0,1]);assert.equal(h.c.titleMenu.state.anim,2);
});

test('Pack1 duplicate input paint requests cannot advance a main label',async()=>{
  const h=harness();h.c.dispatchTitleKey('ok');
  for(let i=0;i<5;i++)h.c.requestTitlePaint(7);await settle();
  assert.equal(h.c.titleMenu.state.anim,0);assert.deepEqual(h.paints,[]);
  await h.frame(100055);assert.equal(h.c.titleMenu.state.anim,1);assert.deepEqual(h.paints,[0]);
});

test('other pack ids retain the existing immediate request behavior',async()=>{
  for(const pack of [2,3,4,5,6]){
    const h=harness(pack);h.c.titleMenu.pressKey('ok');h.c.requestTitlePaint(7);await settle();
    assert.deepEqual(h.paints,[0]);assert.equal(h.c.titleMenu.state.anim,1);
  }
});

test('the actual title painter opts into native alpha only for Pack1',async()=>{
  for(const pack of [1,2,3,4,5,6]){
    const h=harness(pack);
    if(pack===1)h.c.dispatchTitleKey('ok');
    else {h.c.titleMenu.pressKey('ok');h.c.requestTitlePaint(7);}
    await settle();
    if(pack===1)await h.frame(100055);
    assert.equal(h.paintOptions.length,1);
    assert.deepEqual(Object.keys(h.paintOptions[0]),['nativeAlpha']);
    assert.equal(h.paintOptions[0].nativeAlpha,pack===1);
  }
});

test('actual title asset resolution removes gamma only for Pack1 RMM and i/RTBP',async()=>{
  for(const pack of [1,2,3,4,5,6]){
    const loads=[];
    // Synthetic one-image-per-record manifest so the real lane resolver
    // issues exactly the seven loads the former stubbed helpers issued.
    const recordNames=['i/RTBP','s/RMM','s/RMNO','p/RMMT','p/RMGM','p/RMKW','c/RPT1'];
    const manifest={
      recordByName:new Map(recordNames.map((name,index)=>[name,{imageIds:[index+1]}])),
      imageById:new Map(recordNames.map((name,index)=>[index+1,{src:name,format:'png'}])),
    };
    const c=createRop1HostContext({GAME_PACK:{id:pack},manifest,
      renderer:{loadImage:async(url,format,options)=>{loads.push({url,format,options});return {};}}});
    await c.resolveTitleArt();assert.equal(loads.length,7);
    for(const load of loads){
      if(pack===1&&(load.url==='s/RMM'||load.url==='i/RTBP')){assert.equal(load.options?.discardGamma,true);assert.equal(Object.keys(load.options).join(),'discardGamma');}
      else if(load.url==='i/RTBP'){assert.equal(load.options?.discardGamma,false);assert.equal(Object.keys(load.options).join(),'discardGamma');}
      else assert.equal(load.options,undefined);
    }
  }
});

test('Pack1 selected option pixel retains its original PNG sample before RGB565 conversion',async()=>{
  // Saved actual original (100,146) = RMM[3] local (22,0), word4226.
  // Canvas gAMA changes sample16 to7, producing the observed wrong word32.
  const env=createSoftwareCanvas(process.cwd());
  try{
    const renderer=new Renderer(env.createCanvas(240,400));
    const url='/assets/images/5f08da048aac41c43d405025e6d3c22f3ae19ff2fdd169c89f4e0a2e2a12427e.png';
    const ordinary=await renderer.loadImage(url,'png');
    const native=await renderer.loadImage(url,'png',{discardGamma:true});
    const sample=image=>[...image.getContext('2d').getImageData(22,0,1,1).data];
    assert.deepEqual(sample(native),[16,16,16,255]);
    assert.equal(rgb565Of(...sample(native)),4226);
    assert.equal(rgb565Of(...sample(ordinary)),32);
  }finally{env.restore();}
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
