// Consolidated unit suite (14 source files): tests/unit/rop1/rop1-native-apk-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { combineItems, disassembleItem, hitTest, inspectAt, isRoomIdle, movePlayerCursor, NativeCursorInput, resolveSceneLayout, transferItemTo, tryRoomEdge, useItemOn, useTransferredItemOn } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK } from '../../../src/game/registry.js';
import { mapSpriteDraws } from '../../../src/packs/rop1/adapters/dialogue-reveal.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop4InputBridge } from '../../../src/packs/rop4/adapters/input-bridge.js';
import { createHostShell, isPrimaryPointerButton } from '../../../src/platform/shell/host-shell.js';
import { getSwitchEvent, getSwitchKeyword, insertItem, setSwitchChar, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { APPROVED_POPUP_TEXT_OVERRIDES, INSTRUCTION_TEXTS } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { layoutMiniPopupText, paintMiniPopup } from '../../../src/packs/rop1/domain/minigames/popup.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { invertCountForSnapshot } from '../../../src/platform/classic/background.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { nativePlacedSpriteOrder } from '../../../src/packs/rop1/domain/native-placed-order.js';
import { flashlightRadiusFor, titleBannerPlan } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { dialogueLayout, effectImagePlacement, overlayForSnapshot, portraitPlacement, STANDARD_BORDER, STANDARD_FILL_ALPHA } from '../../../src/platform/classic/scene.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { INITIAL_BG_RESOLUTION, loadMaps, resolveInitialBg } from '../../../src/resources/maps.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { frameSizeForViewport } from '../../../src/ui/frame-shell.js';
import { createGestureGate, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { nameHash, readAssetVfs } from '../../../tools/rop-audit/rop1-assets-fast-audit.mjs';
import { CAMERA_INPUT_CASES, cameraInputCommands, cameraInputHost } from '../../../tools/rop-audit/rop1-camera-input-cpu-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { cursorCameraCommands, cursorCameraPlans, readCursorCameraStates } from '../../../tools/rop-audit/rop1-cursor-camera-cpu-audit.mjs';
import { dispatchMiniPanelKey, miniActionCases, miniActionCommands, miniIdleCases, verifyNativeCommands } from '../../../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import { createMiniExitDom, createMiniExitHost, loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createDexBridgeFactory } from '../../../tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs';
import { cp949BytesOfText, layoutMiniPopupBytes, readMiniPopupTexts } from '../../../tools/rop-audit/rop1-mini-popup-fast-audit.mjs';
import { verifyPopupPrimitive } from '../../../tools/rop-audit/rop1-mini-popup-pixel-cpu-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { readPack1ApkMember, readPack1Dex, replayFit } from '../../../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { nativeInitialOrder, readRoomEffectContract } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { roomTitleCommands, TITLE_MAPS } from '../../../tools/rop-audit/rop1-room-title-cpu-audit.mjs';
import { decodeVisibilityPng } from '../../../tools/rop-audit/rop1-room-visibility-fast-audit.mjs';
import { decodeSlatePacked } from '../../../tools/rop-audit/rop1-slate-render-fast-audit.mjs';
import { FIRST_CHAPTER_ROUTE } from '../../headless/first-chapter-data.mjs';
import { createRop1HostContext, pointer, settle } from '../../helpers/rop1-host-test-harness.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { inflateRawSync } from 'node:zlib';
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

// --- tests/host-input-browser-adaptive.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("host-input-browser-adaptive", async () => {
// Controlled DOM/clock replays of actual owners and pinned DEX; no physical browser claim.

class Surface {
  hidden = false;
  listeners = new Map();
  addEventListener(type, fn) { const list = this.listeners.get(type) ?? []; list.push(fn); this.listeners.set(type, list); }
  removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter(f => f !== fn)); }
  emit(type, event, target = () => {}) {
    let stopped = false;
    event.type = type;
    event.stopImmediatePropagation = () => { stopped = true; };
    for (const fn of this.listeners.get(type) ?? []) { fn(event); if (stopped) break; }
    if (!stopped) target(event);
    return stopped;
  }
}
const BOUNDARY_CANVAS_RECT = Object.freeze({ left: 0, top: 0, width: 240, height: 400 });

/** Pack 4 owns its gate inside the real input bridge (`host.rop4Gesture`). */
function createRop4FixtureBoundary({ owner, canvas, point, release }) {
  const host = {
    gate: { isCurrent: () => true }, token: 1, canvas, doc: owner, win: null,
    rop4AppHidden: false, rop4Boot: { session: null }, rop4Frontend: null, scope: null,
    frontMount: null,
    rop4Mini: null, rop4Event: null, rop4Press: null, worldGesture: false, rop4Cursor: null,
    hudInput: () => false, hudTick() {}, hudLift: () => false,
    miniPointer() {}, eventPointer: () => false,
    audioPlayer: { retryBlocked() {} }, uiSfx: () => {}, paintPressHighlight() {},
    gestureFor: () => ({ owner: 'world', element: null, rect: null }),
    maybeReanchorCursor() {}, isEditableKeyTarget: () => false,
  };
  createRop4InputBridge(host);
  host.canvasPoint = point;
  host.canvasRelease = (event, entry) => release(entry);
  return { boundary: host.bindHostBoundary(), gesture: host.rop4Gesture };
}

/** Bind each pack's REAL production input boundary through its installed host. */
function bindFixtureBoundary(pack, { owner, canvas, point, release, isLive, gesture }) {
  if (pack === 1) {
    const c = createRop1HostContext({
      GAME_PACK: { id: 1 },
      doc: owner,
      screen: 'game',
      canvas: { ...canvas, ownerDocument: owner },
    });
    return { boundary: c.bindPackHostInput(gesture, isLive, point, release), gesture };
  }
  if (pack === 4) return createRop4FixtureBoundary({ owner, canvas, point, release });
  const shell = createHostShell({ pack: { id: pack }, doc: owner, win: null });
  return {
    boundary: shell.bindPackHostInput({ owner, canvas, gesture, isLive, point, release }),
    gesture,
  };
}

function boundaryFixture(pack) {
  const owner = new Surface(), trace = [];
  let live = true;
  const rect = pack === 4
    ? { left: 0, top: 0, width: 400, height: 240 }
    : BOUNDARY_CANVAS_RECT;
  const canvas = pack === 4
    ? { dataset: {}, width: 400, height: 240, addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => rect }
    : { getBoundingClientRect: () => rect };
  const point = event => ({ x: event.clientX, y: event.clientY });
  const release = entry => trace.push([20, entry.x, entry.y, entry.id]);
  const { boundary, gesture } = bindFixtureBoundary(pack, {
    owner, canvas, point, release, isLive: () => live, gesture: createGestureGate(),
  });
  const down = event => owner.emit('pointerdown', event, e => {
    // The target owner shares the capture gate; the SAME event cannot flush twice.
    const result = gesture.pointerDown(e, e.clientX, e.clientY);
    assert.deepEqual(result.flushed, []);
    if (result.admitted) trace.push([19, e.clientX, e.clientY, e.pointerId]);
  });
  const move = event => owner.emit('pointermove', event, e => trace.push([21, e.clientX, e.clientY, e.pointerId]));
  return { owner, gesture, trace, boundary, down, move, setLive: value => { live = value; } };
}
let dexFactory;
function dexBridge() {
  dexFactory ??= createDexBridgeFactory(readPack1Dex(readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL))));
  return dexFactory();
}

for (const pack of [1, 2, 3, 4]) test(`pack-${pack} shared host admits across canvas/menu/minigame; physical final lift matches DEX`, () => {
  const h = boundaryFixture(pack), b = dexBridge();
  const points = [{ id: 7, x: 10, y: 20 }, { id: 8, x: 30, y: 40 }, { id: 9, x: 50, y: 60 }];
  h.down({ ...pointer(7, 10, 20, true), target: { owner: 'canvas' } });
  h.down({ ...pointer(8, 30, 40, false), target: { owner: 'menu' } });
  h.down({ ...pointer(9, 50, 60, false), target: { owner: 'minigame' } });
  b.touch(0, { pointers: points.slice(0, 1) });
  b.touch(5, { index: 1, pointers: points.slice(0, 2) });
  b.touch(5, { index: 2, pointers: points });
  h.owner.emit('pointerup', pointer(7, 10, 20, true));
  b.touch(6, { pointers: points });
  assert.equal(h.gesture.accepting, true, 'isPrimary remains true on an early lift');
  h.owner.emit('pointerup', pointer(8, 30, 40, false));
  b.touch(6, { pointers: points.slice(1) });
  assert.equal(h.gesture.accepting, true, 'the rejected third finger is still physically down');
  h.owner.emit('pointerup', pointer(9, 50, 60, false));
  b.touch(1, { pointers: points.slice(2) });
  assert.equal(h.gesture.accepting, false, 'untracked final UP closes admission');
  h.down(pointer(10, 70, 80, false));
  b.touch(5, { index: 1, pointers: [points[2], { id: 10, x: 70, y: 80 }] });
  assert.deepEqual(h.trace, b.native.filter(e => e.name === 'touch').map(e => e.args));
  assert.equal(h.trace.length, 4);
});

test('shared host CANCEL/stale DOWN use ascending ids and stored coordinates, before hide effects', () => {
  const h = boundaryFixture(1), b = dexBridge();
  const points = [{ id: 9, x: 10, y: 20 }, { id: 2, x: 30, y: 40 }];
  h.down(pointer(9, 10, 20, true)); h.down(pointer(2, 30, 40, false));
  h.move(pointer(999, 200, 200)); // never admitted
  h.move(pointer(9, 15, 25));
  b.touch(0, { pointers: points.slice(0, 1) }); b.touch(5, { index: 1, pointers: points });
  b.touch(2, { pointers: [{ id: 9, x: 15, y: 25 }, { id: 999, x: 200, y: 200 }] });
  h.owner.emit('pointercancel', pointer(999, 200, 200));
  b.touch(3, { pointers: [{ id: 999, x: 200, y: 200 }] });
  assert.deepEqual(h.trace, b.native.filter(e => e.name === 'touch').map(e => e.args));
  h.down(pointer(9, 10, 20, true)); h.down(pointer(2, 30, 40, false));
  h.down(pointer(10, 70, 80, true));
  assert.deepEqual(h.trace.slice(-3), [[20, 30, 40, 2], [20, 10, 20, 9], [19, 70, 80, 10]]);
  h.owner.hidden = true; h.setLive(false);
  h.boundary.flush(); // pre-pause delivery is separate from the keyboard gate
  h.trace.push(['timer'], ['BGM'], ['pause']);
  h.owner.emit('pointerup', pointer(10, 200, 200));
  assert.deepEqual(h.trace.slice(-4), [[20, 70, 80, 10], ['timer'], ['BGM'], ['pause']]);
});

test('shared host suppresses a rejected pointer click; keyboard activation stays independent', () => {
  const h = boundaryFixture(1);
  h.down(pointer(7, 10, 20, true)); h.down(pointer(8, 30, 40, false)); h.down(pointer(9, 50, 60, false));
  h.owner.emit('pointercancel', pointer(9));
  let activations = 0;
  const click = { pointerId: 9, detail: 0, preventDefault() {}, stopPropagation() {} };
  const clickDetail1 = { pointerId: 9, detail: 1, preventDefault() {}, stopPropagation() {} };
  h.owner.emit('click', click, () => activations++);
  h.owner.emit('click', clickDetail1, () => activations++);
  h.owner.emit('click', { ...click }, () => activations++);
  assert.equal(activations, 2);
  h.setLive(false);
  const keyEvent = { key: 'Enter', preventDefault() {}, stopPropagation() {} };
  for (const type of ['keydown', 'keyup']) assert.equal(h.owner.emit(type, { ...keyEvent }), true);
});

for (const route of ['capture', 'direct']) test(`D01 pack-1 paused chrome aliases work through the ${route} keydown gate`, () => {
  const owner = new Surface(), chrome = [], guest = [];
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) },
    // TitleFrame_KeyPressed 0x5e1e8 owns title input; no room session is loaded.
    screen: 'title', paused: true, halt: false, session: null,
    titleMenu: { state: { view: 'main' } },
    minimapController: { isOpen: () => false },
    nativeTitleReturnOwnsInput: () => false, deleteNoticeBodyKeyRoute: () => 'pass',
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    unlockAudio() {}, dispatchTitleKey: key => guest.push(['down', key]),
    releaseNativeRoomKey: action => guest.push(['up', action]),
    toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
  });
  const down = event => context.handleDocumentKeyDown(event);
  const up = event => context.handleDocumentKeyUp(event);
  const fire = (type, event) => {
    if (route === 'capture') return owner.emit(type, event, e => (type === 'keydown' ? down(e) : up(e)));
    if (type === 'keydown') down(event); else up(event);
  };
  const key = (key, code, extra = {}) => ({ key, code, target: { tagName: 'BODY' }, preventDefault() {}, ...extra });
  const aliases = [key('m', 'KeyM'), key('f', 'KeyF'), key('ㅡ', 'KeyM'), key('ㄹ', 'KeyF')];
  assert.equal(context.pack1InputLive(), false, 'the real host gate is paused');
  for (const event of aliases) fire('keydown', { ...event });
  assert.deepEqual(chrome, ['sound', 'fullscreen', 'sound', 'fullscreen']);
  assert.deepEqual(guest, [], 'chrome aliases never dispatch guest keys');
  for (const event of [key('Enter', 'Enter'), key('ArrowLeft', 'ArrowLeft')]) fire('keydown', event);
  for (const event of [...aliases, key('ArrowLeft', 'ArrowLeft')]) fire('keyup', { ...event });
  assert.deepEqual(guest, [], 'paused guest DOWN and UP remain blocked');
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { repeat: true }]) {
    for (const event of aliases) fire('keydown', { ...event, ...extra });
  }
  assert.equal(chrome.length, 4, 'mapping and repeat guards still apply to chrome');
  context.paused = false;
  fire('keydown', key('Enter', 'Enter'));
  fire('keyup', key('ArrowLeft', 'ArrowLeft'));
  assert.deepEqual(guest, [['down', 'ok'], ['up', 'left']], 'live guest keys still reach their owners');
});

/** Real modular Pack-2 host: state + the installed input-router lane. */
function createRop2TapContext() {
  const c = {
    canvas: { dataset: {}, width: 240, height: 400, getBoundingClientRect: () => BOUNDARY_CANVAS_RECT },
    state: createRop2HostState(),
    patchPolicy: null,
    gate: { isCurrent: () => true },
    token: 7,
    doc: null, win: null, ports: null,
    renderer: { ctx: {} },
    isPrimaryPointerButton,
    eventLogicalPoint: event => ({ x: event.clientX, y: event.clientY }),
    locationHref: () => 'http://localhost/?game=2',
    locationSearch: () => '',
    mkButton: () => null, notify: () => {}, reportError: () => {}, restoreActivePolicy: () => {},
    rop2Status: () => {}, rop2Hud: { eventZonesOf: () => ({}) }, setMarginTapHandler: () => {},
    rop2: {
      appHidden: false,
      menuLoading: null,
      session: {
        wait: null, game: {}, gameFrameCount: 0, pendingLoader: null,
        snapshot: () => ({ wait: null, queue: [], error: null }),
      },
    },
    booted: true,
  };
  c.sessionSignal = new AbortController().signal;
  c.state.session.gameStarted = true;
  c.state.input.softkeyStarted = true;
  installRop2HostStack(c);
  return c;
}

/** Real modular Pack-3 host: state + the installed input-router lane. */
function createRop3TapContext(release) {
  const { c } = createRop3HostContext();
  c.isPrimaryPointerButton = isPrimaryPointerButton;
  c.eventLogicalPoint = event => ({ x: event.clientX, y: event.clientY });
  c.state.input.softkeyTapBusy = true;
  c.rop3DeliverTouchUp = entry => release(entry);
  return c;
}

for (const pack of [2, 3]) test(`D02 pack-${pack} non-primary buttons cannot occupy or flush gesture slots`, async () => {
  const calls = [], releases = [];
  const context = pack === 2 ? createRop2TapContext() : createRop3TapContext(entry => releases.push(entry.id));
  const gesture = context.state.input.gesture;
  const admit = gesture.pointerDown.bind(gesture);
  gesture.pointerDown = (event, x, y) => {
    const result = admit(event, x, y);
    if (result.admitted) calls.push(event.pointerId);
    return result;
  };
  // A busy dispatch slot keeps the async tap body out of this admission test.
  context.state.input.softkeyTapBusy = true;
  const tap = async event => { context[`runRoP${pack}SoftkeyTap`](event); await settle(); };
  for (const button of [1, 2]) {
    await tap({ ...pointer(10 + button, 10, 20, true), pointerType: 'mouse', button });
    assert.equal(gesture.accepting, false, 'a non-primary button cannot open a gesture');
    assert.deepEqual(gesture.trackedIds, []);
    assert.deepEqual(gesture.contactIds, []);
  }
  await tap(pointer(7, 10, 20, true));
  for (const isPrimary of [false, true]) for (const button of [1, 2]) {
    await tap({ ...pointer(10 + button, 30, 40, isPrimary), pointerType: 'mouse', button });
    assert.deepEqual(gesture.trackedIds, [7], 'held contacts survive non-primary buttons');
    assert.deepEqual(gesture.contactIds, [7], 'non-primary buttons never consume contact slots');
    assert.deepEqual(releases, [], 'non-primary buttons never cause stale-gesture UPs');
  }
  await tap(pointer(8, 30, 40, false));
  assert.deepEqual(calls, [7, 8], 'both primary-button slots remain available');
  assert.deepEqual(gesture.trackedIds, [7, 8]);
  await tap(pointer(9, 50, 60, false));
  assert.deepEqual(calls, [7, 8], 'the two-contact cap still rejects a third touch');
  assert.deepEqual(gesture.contactIds, [7, 8, 9], 'rejected touch contacts still retain their lifetime');
});

test('visibility flag before lifecycle delivery cannot discard the tracked pre-pause UP flush', () => {
  const h = boundaryFixture(1);
  h.down(pointer(9, 10, 20, true)); h.down(pointer(2, 30, 40, false));
  h.owner.hidden = true; h.setLive(false);
  h.owner.emit('pointerup', pointer(9, 200, 200));
  assert.deepEqual(h.gesture.trackedIds, [2, 9], 'hidden lift cannot erase a touch waiting for the lifecycle flush');
  h.owner.emit('pointercancel', pointer(999, 200, 200));
  h.boundary.flush(); // the subsequent lifecycle callback is idempotent
  assert.deepEqual(h.trace.slice(2), [[20, 30, 40, 2], [20, 10, 20, 9]]);
});

test('native controller drops hidden DOWN/UP even before the lifecycle callback; touch flush still releases', () => {
  const env = createMiniExitDom(__TESTS_DIR + '/..');
  let ctl;
  try {
    const s = new MiniGameSession({ id: 1 }); s.dispatch({ type: 'confirm' });
    ctl = createMiniGameController(s, { nativeDryerInput: true, autoStart: false, now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    ctl.routeKeyEvent({ key: 'Enter' }); ctl.step();
    assert.notEqual(s.holding, null);
    ctl.notePointerDown(9, { x: 10, y: 20 });
    const before = s.snapshot();
    env.dom.document.hidden = true;
    assert.equal(ctl.routeKeyUp({ key: 'Enter' }), false);
    assert.equal(ctl.routeKeyEvent({ key: 'ArrowRight' }).handled, false);
    assert.deepEqual(s.snapshot(), before);
    ctl.setActive(false, { appNotification: true });
    assert.equal(s.holding, null, 'synthetic pre-pause UP bypasses only the keyboard gate');
  } finally { ctl?.destroy(); env.restore(); }
});

test('pack-1 room/title keys drop at every not-started/paused/hidden boundary', () => {
  const blocked = [{ appHidden: true }, { paused: true }, { doc: { hidden: true } }, { halt: true }, { screen: 'loading' }];
  for (const state of blocked) {
    const input = new NativeCursorInput(); input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: 1000 });
    let titleKeys = 0;
    const testDoc = state.doc ?? { hidden: false, addEventListener() {} };
    globalThis.document = testDoc;
    const context = createRop1HostContext({
      GAME_PACK: { id: 1 },
      doc: testDoc,
      appHidden: false, paused: false, halt: false, screen: 'game',
      session: {
        gamePack: { id: 1 }, nativeCursorInput: input,
        snapshot: () => ({ error: null, wait: null, queue: [], cursor: { x: 0, y: 0 } }),
      },
      mg: null,
      nativeMenu: { isOpen: () => false },
      minimapController: { isOpen: () => false },
      quickSaveOwnsInput: () => false,
      pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
      titleMenu: { state: { view: 'main' }, pressKey: () => { titleKeys++; return {}; } },
      ...state,
    });
    context.releaseNativeRoomKey('left');
    assert.equal(input.key.dx, -1, 'dropped UP preserves the real cursor latch');
    if (state.screen !== 'loading') context.screen = 'title';
    context.dispatchTitleKey('Enter');
    assert.equal(titleKeys, 0);
    // A live positive control uses exactly the same guest release function.
    context.appHidden = false; context.paused = false; context.halt = false; context.doc.hidden = false; context.screen = 'game';
    context.releaseNativeRoomKey('left');
    // Approved ROP1-B90 (S05-12): the live key-up reaches the slot and, because
    // KeyProcess has not seen the press yet, is latched for the next Process.
    assert.equal(input.pendingRelease, true);
    input.directionMove(1050);
    assert.equal(input.key, null);
    Object.assign(context, { screen: 'title', nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
      syncChrome() {}, syncTitleDestinationMusic() {}, requestTitlePaint() {}, request: 1 });
    context.dispatchTitleKey('Enter');
    assert.equal(titleKeys, 1);
  }
});

test('actual layout is seeded synchronously; element reflow, rotation and DPR flush, unchanged notifications do not', () => {
  const saved = new Map(['window', 'ResizeObserver', 'devicePixelRatio'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  let rect = { left: 0, top: 0, width: 480, height: 800 }, notify, changes = 0, disconnected = 0;
  const win = new Surface(), signal = new AbortController();
  try {
    globalThis.window = win; globalThis.devicePixelRatio = 1;
    globalThis.ResizeObserver = class { constructor(fn) { notify = fn; } observe() {} disconnect() { disconnected++; } };
    const layout = observeHostLayout({ getBoundingClientRect: () => rect }, () => changes++, { signal: signal.signal });
    rect = { ...rect, width: 320, height: 533 };
    notify(); assert.equal(changes, 1, 'the first deferred observation must not adopt resized geometry silently');
    win.emit('resize', {}); notify(); assert.equal(changes, 1);
    rect = { ...rect, width: 192, height: 320 }; win.emit('orientationchange', {}); assert.equal(changes, 2);
    rect = { ...rect, left: 12 }; notify(); assert.equal(changes, 3, 'element-only reflow changes mapping');
    globalThis.devicePixelRatio = 2; layout.sample(); assert.equal(changes, 4);
    signal.abort(); assert.equal(disconnected, 1);
    assert.equal(win.listeners.get('resize').length, 0);
    layout.sample(); assert.equal(changes, 4);
  } finally { for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});

test('retained Android geometry is an explicit adaptation; mounted browser hit follows current rendered frame', () => {
  const dex = readPack1Dex(readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)));
  const rows = replayFit({ frameSizeForViewport }, dex)[0].browser_adaptation;
  assert.deepEqual(rows[1].native_point, [57, 171]);
  assert.deepEqual(rows[1].browser_point, [64, 174]);
  const env = createMiniExitDom(__TESTS_DIR + '/..');
  let mounted;
  try {
    const container = new env.support.El('div');
    mounted = mountMiniGame(container, { id: 1, nativeDryerInput: true, now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    mounted.controller.confirm(); mounted.controller.step();
    const frame = mounted.currentCanvas(), fit = frameSizeForViewport(320, 568, 568);
    frame.getBoundingClientRect = () => ({ left: fit.marginX, top: fit.marginY, width: fit.width, height: fit.height });
    frame.dispatchEvent({ ...pointer(7, 86, 250, true), type: 'pointerdown', bubbles: true, stopPropagation() {} });
    assert.equal(mounted.session.holding?.index, 0, 'actual mounted touch hits the cell rendered by the current box');
    assert.equal(rows[1].parity_required, false, 'device-only retained-buffer history is not browser truth');
  } finally { mounted?.destroy(); env.restore(); }
});

for (const activation of ['click', 'Enter', ' ']) test(`mounted native puzzle: ${JSON.stringify(activation)} works after rejected third touch and CANCEL`, () => {
  const env = createMiniExitDom(__TESTS_DIR + '/..');
  let mounted;
  try {
    const container = new env.support.El('div'), gesture = createGestureGate();
    mounted = mountMiniGame(container, { id: 2, nativeKeyRender: true, gesture, now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} } });
    mounted.session.dispatch({ type: 'confirm' }); mounted.controller.sync();
    const buttons = env.support.walk(container, e => e.tagName === 'BUTTON' && e.getAttribute('aria-label') === '확인');
    const cell = buttons.find(e => (e.className ?? '').includes('mg-cell'));
    assert.ok(cell, 'native confirm cell exists');
    gesture.pointerDown(pointer(7, 10, 10, true), 10, 10); gesture.pointerDown(pointer(8, 20, 20, false), 20, 20);
    cell.dispatchEvent({ ...pointer(9, 130, 225, false), type: 'pointerdown', bubbles: true, stopPropagation() {} });
    cell.dispatchEvent({ ...pointer(9), type: 'pointercancel', bubbles: true });
    let confirms = 0;
    const dispatch = mounted.session.dispatch.bind(mounted.session);
    mounted.session.dispatch = (input, ...args) => { if (input.type === 'confirm') confirms++; return dispatch(input, ...args); };
    if (activation === 'click') cell.dispatchEvent({ type: 'click', detail: 0, bubbles: true });
    else {
      cell.dispatchEvent({ type: 'keydown', key: activation, bubbles: true, stopPropagation() {} });
      mounted.controller.step();
    }
    assert.equal(confirms, 1);
  } finally { mounted?.destroy(); env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b138-skip-cover-pair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b138-skip-cover-pair", async () => {
/**
 * Approved ROP1-B138 (S04-02, round 16): skipping during a blind/cover-out or
 * during the dialogue/delay between it and its matching blind/cover-in must not
 * leave the room covered (black) after the event.
 *
 * Native APK evidence (libroomofprey1.arm32):
 * - EventMgr_setScreenEffect 0x38264: 0x3827c..0x38288 loads _bSkipEvent
 *   (0x8bbd8) and branches to 0x382c0 (return) when non-zero before the
 *   op 41..49 switch, leaving the skip arms of Map_setBlind, Map_SetEffCoverIn,
 *   and Map_SetEffCoverOut unreachable while skipping.
 * - procCamera 0x50cd4: active-skip arm 0x50e94..0x50ee0 (reached via
 *   EventMgr_movieSkip 0x37a5c -> 0x37b64 -> 0x37c08) sets camera+0x4c = 1 for
 *   states 5/7 (0x50edc) and 0 for states 6/8 (0x50ec8).
 * - drawMap 0x4f71c: clears black at 0x4f764, then checks camera+0x4c at
 *   0x4f7a8..0x4f7b0 and returns early while non-zero.
 * - Approved ROP1-B138 applies only the Map in-skip arms in pack 1
 *   (Map_setBlind mode 0 0x4e7cc, Map_SetEffCoverIn 0x4e85c: packed <= 99 clears
 *   covered = false) without painting effect frames, keeping newly skipped
 *   out-effects (packed > 99), flash (0x4e99c..0x4e9a0), shake (0x4f57c..0x4f580),
 *   ops 44/47, event timing, and packs 2-6 unchanged.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

/** Drive Renderer.prototype.paintMap with the host's covered option (room-paint lane, legacy-canvas2d-renderer.js). */
function paintRoomCount(snap) {
  let drawImageCalls = 0;
  const noop = () => {};
  const renderer = Object.create(Renderer.prototype);
  renderer.ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    drawImage: () => { drawImageCalls += 1; },
  };
  renderer.derivedBackground = (bg) => bg;
  const dims = imageDimensions[snap.mapId] ?? { w: 240, h: 206 };
  const geometry = viewportGeometry(dims.w, dims.h, snap.camera?.x ?? 0, snap.camera?.y ?? 0);
  renderer.paintMap(geometry, { width: dims.w, height: dims.h }, [], [], [], {
    cursor: null,
    covered: snap.covered === true,
  });
  return drawImageCalls;
}

function stepOneWait(session) {
  const v = session.snapshot();
  if (v.wait === 'dialogue') session.advanceDialogue();
  else if (v.wait === 'popup') session.dismissPopup();
  else if (v.wait === 'select') session.respondSelect(0);
  else if (v.wait === 'animation') {
    const sp = v.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick();
    else session.didRender();
  } else if (v.wait === 'title') {
    for (let i = 0; i < 24; i += 1) session.didRender();
    session.tick();
  } else {
    session.tick();
  }
}

function drainToIdle(session, limit = 5000) {
  for (let i = 0; i < limit; i += 1) {
    if (session.snapshot().status !== 'waiting') return session.snapshot();
    stepOneWait(session);
  }
  throw new Error(`drainToIdle stalled at wait=${session.wait}`);
}

/** Prepare map 3 (병실 5F) at idle and trigger event 17 -> chunk 27 via item 11 transfer to profile 2. */
function triggerMap3Chunk27() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
  session.loadMap(3);
  drainToIdle(session);
  insertItem(session.game, 11);
  setSwitchChar(session.game, 2, 1); // row 2 -> profile 2 (임선호)
  const tx = transferItemTo(session, session.snapshot(), catalogs, 0, 2);
  assert.equal(tx.type, 11);
  assert.equal(tx.profile, 2);
  const used = useTransferredItemOn(session, 17);
  assert.equal(used.dispatched, true);
  assert.equal(session.funcQueue[0]?.id, 27);
  return session;
}

test('Approved ROP1-B138 (S04-02): native binary pin for setScreenEffect gate and Map.c skip arms', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const word = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // EventMgr_setScreenEffect 0x3827c..0x38288: _bSkipEvent gate before switch
    [0x38280, 0xe5d33000], [0x38284, 0xe3530000], [0x38288, 0x1a00000c],
    // Map_setBlind 0x4e780..0x4e784 (mode!=0 skip arm: cam+0x4c = 1) & 0x4e7cc..0x4e7d8 (mode==0: cam+0x4c = 0)
    [0x4e780, 0xe3a03001], [0x4e784, 0xe5c4304c], [0x4e7cc, 0xe5c4004c], [0x4e7d8, 0x1affffea],
    // Map_SetEffCoverIn 0x4e858..0x4e870 (cam+0x4c = 0, return on _bSkipEvent != 0)
    [0x4e858, 0xe3a03000], [0x4e85c, 0xe5cc304c], [0x4e86c, 0x0a000000], [0x4e870, 0xe8bd81f0],
    // Map_SetEffCoverOut 0x4e8f4..0x4e910 (on _bSkipEvent != 0: cam+0x4c = 1, return)
    [0x4e8f4, 0xe3560000], [0x4e900, 0xe3a02001], [0x4e90c, 0xe5c3204c], [0x4e910, 0xe8bd81f0],
    // Map_SetEffFlash 0x4e99c..0x4e9a0 and Map_SetEffShake 0x4f57c..0x4f580 skip returns
    [0x4e99c, 0xe3530000], [0x4e9a0, 0x1a000008], [0x4f57c, 0xe3530000], [0x4f580, 0x1a000009],
    // drawMap 0x4f7a8..0x4f7b0: early return while cam+0x4c != 0
    [0x4f7a8, 0xe5d3104c], [0x4f7ac, 0xe3510000], [0x4f7b0, 0x1a0000b9],
  ]) {
    assert.equal(word(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B138 (S04-02): map 3 chunk 27 skip during blind-out or dialogue between ends with room painted', () => {
  // 1. No skip: blind-out covers dialogue 90, blind-in reveals, idle room is painted.
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 90)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true, 'dialogue 90 between 41(110) and 41(10) sits over a covered room');
    assert.equal(paintRoomCount(s.snapshot()), 0);
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'no-skip idle room is painted');
    assert.equal(getSwitchKeyword(s.game, 14), 2);
    assert.equal(getSwitchEvent(s.game, 17), 1);
  }

  // 2. Skip BEFORE blind-out 41(110) (at first dialogue 83): drains past 41(110) and 41(10) without effect frames.
  {
    const s = triggerMap3Chunk27();
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 83);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skip does not paint blind frames');
    assert.equal(atPopup.covered, false, 'skip-before-out drains past 41(110) and 41(10): the IN arm clears covered after the OUT arm sets it');
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-before-out idle room is painted');
  }

  // 3. Skip DURING blind-out 41(110): finishes blind-out, runs 41(10) skip arm, room is painted (not stuck black).
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'blind' && s.mapFx?.mode === 1)) {
      stepOneWait(s);
    }
    s.tick(); // mid-blind-out (counter decremented once)
    assert.equal(s.snapshot().mapEffect.kind, 'blind');
    assert.equal(s.snapshot().mapEffect.mode, 1);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skipped 41(10) paints no blind-in frames');
    assert.equal(atPopup.covered, false, 'skipped 41(10) clears covered after skipped blind-out');
    assert.ok(paintRoomCount(atPopup) >= 1);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-during-out idle room is painted');
  }

  // 4. Skip DURING dialogue 90 BETWEEN 41(110) and 41(10): 41(10) skip arm clears covered, room is painted.
  {
    const s = triggerMap3Chunk27();
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 90)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    assert.equal(paintRoomCount(s.snapshot()), 0);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 14);
    assert.equal(atPopup.mapEffect, null, 'skipped 41(10) paints no blind-in frames');
    assert.equal(atPopup.covered, false, 'skipped 41(10) clears covered during between-dialogue skip');
    assert.ok(paintRoomCount(atPopup) >= 1);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, 'skip-during-between-dialogue idle room is painted');
  }

  // 5. Skip DURING blind-in 41(10) and AFTER blind-in (at dialogue 91): room stays painted as before.
  for (const when of ['duringIn', 'afterIn']) {
    const s = triggerMap3Chunk27();
    if (when === 'duringIn') {
      while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'blind' && s.mapFx?.mode === 0)) {
        stepOneWait(s);
      }
      assert.equal(s.snapshot().covered, false);
    } else {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 91)) stepOneWait(s);
      assert.equal(s.snapshot().covered, false);
    }
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.covered, false);
    s.dismissPopup();
    const end = drainToIdle(s);
    assert.equal(end.covered, false);
    assert.ok(paintRoomCount(end) >= 1, `${when} idle room is painted`);
  }
});

test('Approved ROP1-B138 (S04-02): op 45 cover-out / cover-in pair clears covered across all skip windows', () => {
  // 34(1) -> 45(105,0) coverOut -> 34(2) -> 45(5,0) coverIn -> 34(3)
  const map = {
    id: 900,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '22012d690022022d05002203' }] },
    strings: {
      entries: [
        { id: 1, text: 'before' },
        { id: 2, text: 'between' },
        { id: 3, text: 'after' },
      ],
    },
  };
  const makeSession = () => {
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(900);
    return s;
  };

  for (const mode of ['none', 'beforeOut', 'duringOut', 'between', 'duringIn', 'afterIn']) {
    const s = makeSession();
    if (mode === 'beforeOut') {
      assert.equal(s.dialogue.textId, 1);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'duringOut') {
      s.advanceDialogue(); // starts coverOut
      assert.equal(s.snapshot().mapEffect.kind, 'coverOut');
      s.tick();
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'between') {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 2)) stepOneWait(s);
      assert.equal(s.snapshot().covered, true);
      assert.equal(paintRoomCount(s.snapshot()), 0);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'duringIn') {
      while (!(s.wait === 'mapEffect' && s.mapFx?.kind === 'coverIn')) stepOneWait(s);
      s.setSkipEvent(true);
      s.tick();
    } else if (mode === 'afterIn') {
      while (!(s.wait === 'dialogue' && s.dialogue?.textId === 3)) stepOneWait(s);
      s.setSkipEvent(true);
      s.tick();
    }
    const end = drainToIdle(s);
    assert.equal(end.status, 'done');
    assert.equal(end.covered, false, `cover pair mode=${mode} must end uncovered`);
    assert.ok(paintRoomCount(end) >= 1, `cover pair mode=${mode} must paint room`);
  }
});

test('Approved ROP1-B138 (S04-02): maps 101/102 chained events, flash/shake/fades, and packs 2-6 stay intact', () => {
  // Map 101 chunk 0 (clearCount >= 1): 41(110) 37 37 41(10) ... 51(...) 20(2) — skip during between-dialogue stops at select uncovered.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    s.loadMap(101);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 13)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    s.setSkipEvent(true);
    const atSelect = s.tick();
    assert.equal(atSelect.wait, 'select');
    assert.equal(atSelect.skipping, false, 'select stops skip');
    assert.equal(atSelect.covered, false, 'map 101 select and chained chunk are not left over a black room');
    s.respondSelect(0);
    s.tick(); // fire yieldTo op 20(2) -> chunk 2
    assert.equal(s.funcQueue[0]?.id, 2);
    assert.equal(s.snapshot().covered, false);
  }

  // Map 101 chunk 1 (clearCount === 0): 41(110) 37 37 41(10) ... 53(1,2) ... 47(1,10) 25(4) — popup & map transition stay intact.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(101);
    assert.equal(s.funcQueue[0]?.id, 1);
    while (!(s.wait === 'dialogue' && s.dialogue?.textId === 13)) stepOneWait(s);
    assert.equal(s.snapshot().covered, true);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.covered, false);
    s.dismissPopup();
    while (s.mapId === 101) stepOneWait(s);
    assert.equal(s.mapId, 4);
    assert.equal(s.snapshot().covered, false);
  }

  // Map 102 chunk 0 (clearCount >= 1, event 158): 41(105) 14(10) 41(5) ... 51(...) 20(2) — skip during delay between blind pair stops at select uncovered.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    setSwitchEvent(s.game, 158, 1);
    s.loadMap(102);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (!(s.wait === 'delay' && s.snapshot().covered === true)) stepOneWait(s);
    s.setSkipEvent(true);
    const atSelect = s.tick();
    assert.equal(atSelect.wait, 'select');
    assert.equal(atSelect.skipping, false);
    assert.equal(atSelect.covered, false, 'map 102 select and chained chunk are not left over a black room');
  }

  // Flash (48), shake (49), and fades (44, 47) keep their exact native skip behaviour in pack 1.
  {
    // 2201 (dlg 1) -> 3001 (48: flash) -> 3103 (49: shake) -> 2c0110203000 (44: fade clears skip) -> 2f0105 (47: fade clears skip)
    const fxMap = {
      id: 902,
      imageId: 0,
      doors: [],
      sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2201300131032c01102030002f0105' }] },
      strings: { entries: [{ id: 1, text: 'start' }] },
    };
    const s = new GameSession({
      mapsJson: { maps: [fxMap] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(902);
    s.setSkipEvent(true);
    const atFade44 = s.tick();
    assert.equal(s.game.flash, null, 'skipped op 48 stays gated (Map_SetEffFlash 0x4e99c..0x4e9a0)');
    assert.equal(s.effects.some((e) => e.type === 'flash' || e.type === 'shake'), false);
    assert.equal(atFade44.wait, 'fade44', 'op 44 clears skip via 0x38a54 and blocks');
    assert.equal(atFade44.skipping, false);
    while (s.wait === 'fade44') s.tick();
    assert.equal(s.wait, 'fade', 'op 47 blocks on fade');
  }

  // Packs 2-6 keep their existing case 41 and case 45 skip bookkeeping unchanged.
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const map = {
      id: 901,
      imageId: 0,
      doors: [],
      sprites: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '29692d0502' }] },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [map] },
      spritesJson: { sprites: [] },
      imageDimensions: { 0: { w: 240, h: 206 } },
    });
    s.loadMap(901);
    s.gamePack = pack;
    s.skipping = true;
    const entry = s.funcQueue[0];
    assert.equal(s.execute(entry, entry.instructions[0]), 1);
    assert.deepEqual(s.game.blind, { mode: 1, type: 5 });
    assert.equal(s.game.covered, true);
    assert.equal(s.execute(entry, entry.instructions[1]), 1);
    assert.deepEqual(s.game.cover, { inward: true, type: 5, speed: 3 });
    assert.equal(s.game.covered, false);
  }

  // Marker hygiene in src/game/vm.js.
  const vmSrc = fs.readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  const markers = vmSrc.match(/\/\/ Approved ROP1-B138 \(S04-02\):/g) ?? [];
  assert.equal(markers.length, 2, 'both case 41 and case 45 carry the Approved ROP1-B138 (S04-02) marker');
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S04-02/);
});

test('Approved ROP1-B138 (S04-02) + ROP1-B346 (S04-V01): skip before an out-effect covers the outgoing room until the destination map clears it', () => {
  // 1. Real map 115 chunk 1: skip pressed at first dialogue 12 (before 45(105,2)) leaves the keyword-68 popup over black.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(115);
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 12);
    s.setSkipEvent(true);
    const atPopup = s.tick();
    assert.equal(atPopup.wait, 'popup');
    assert.equal(atPopup.popup.keywordId, 68);
    assert.equal(atPopup.mapEffect, null);
    assert.equal(atPopup.covered, true, 'Approved ROP1-B346: skipped 45(105,2) applies the 0x4e90c OUT arm');
    assert.equal(paintRoomCount(atPopup), 0, 'real map 115 keyword-68 popup frame leaves the room black');
    const atYield = s.dismissPopup();
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 17);
    assert.equal(atYield.covered, true);
    assert.equal(paintRoomCount(atYield), 0);
    const atLoader = s.tick();
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true);
    assert.equal(paintRoomCount(atLoader), 0);
    const dest = s.tick();
    assert.equal(dest.mapId, 17);
    assert.equal(dest.covered, false, 'enterMap clears covered on the destination map');
    assert.ok(paintRoomCount(dest) >= 1);
  }

  // 2. Real map 14 chunk 8 (쪽방 4F -> 3F hole): skip before 45(110,0) 25(15) leaves 4F covered through yield and loader.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.loadMap(14);
    drainToIdle(s);
    setSwitchEvent(s.game, 66, 1);
    assert.equal(s.inspect(5), true);
    assert.equal(s.funcQueue[0]?.id, 8);
    while (s.wait !== 'dialogue') stepOneWait(s);
    assert.equal(s.dialogue.textId, 20);
    s.setSkipEvent(true);
    const atYield = s.tick();
    assert.equal(atYield.mapId, 14);
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 15);
    assert.equal(atYield.covered, true, 'Approved ROP1-B346: skipped 45(110,0) applies the 0x4e90c OUT arm');
    assert.equal(paintRoomCount(atYield), 0, '4F room stays black at opcode 25 yield');
    const atLoader = s.tick();
    assert.equal(atLoader.mapId, 14);
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true, '4F room stays covered through loader reservation');
    assert.equal(paintRoomCount(atLoader), 0, '4F room stays black at loader reservation');
    const dest = s.tick();
    assert.equal(dest.mapId, 15);
    assert.equal(dest.covered, false);
    assert.ok(paintRoomCount(dest) >= 1);
  }

  // 3. Real map 102 chained chunk 4 (102/0 -> select -> 20(2) -> chunk 4): skip before trailing 45(105,1) 25(103) leaves yield and loader frames black.
  {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
    s.game.clearCount = 1;
    setSwitchEvent(s.game, 158, 1);
    s.loadMap(102);
    assert.equal(s.funcQueue[0]?.id, 0);
    while (s.wait !== 'select') stepOneWait(s);
    s.respondSelect(1);
    s.tick(); // yieldTo 20(2) -> chunk 4
    assert.equal(s.funcQueue[0]?.id, 4);
    assert.equal(s.wait, 'dialogue');
    s.setSkipEvent(true);
    const atYield = s.tick();
    assert.equal(atYield.mapId, 102);
    assert.equal(atYield.wait, 'yield');
    assert.equal(atYield.pendingMapId, 103);
    assert.equal(atYield.covered, true, 'Approved ROP1-B346: map 102 chained chunk 4 trailing 45(105,1) applies the OUT arm');
    assert.equal(paintRoomCount(atYield), 0, 'map 102 room stays black at opcode 25 yield');
    const atLoader = s.tick();
    assert.equal(atLoader.mapId, 102);
    assert.equal(atLoader.wait, 'loader');
    assert.equal(atLoader.covered, true, 'map 102 room stays covered through loader reservation');
    assert.equal(paintRoomCount(atLoader), 0, 'map 102 room stays black at loader reservation');
    const dest = s.tick();
    assert.equal(dest.mapId, 103);
    assert.equal(dest.covered, false);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b144-map12-f19-focus-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b144-map12-f19-focus-zone", async () => {
/**
 * Approved ROP1-B144 (S01-V01, round 17): Map 12 (침대방5) function chunk 19
 * (`00 55 42 25 ff 16`, the sole opcode-0 site across all 1017 shipped pack-1
 * function chunks) encodes an invalid focus target (kind 85, index 66), so
 * native Map_setFocusObject (0x4f3cc) falls into its default arm and focuses
 * world (0, 0). GameSession.loadFunctionChunk patches chunk 19's op-0 operands
 * to (kind 6, index 8) — the event-12 zone at (63, 47), 42x18 — while keeping
 * opcode 0 itself, its camera wait (effOn = 1), every frame and dialogue timing
 * of f19 on the non-scrolling 176x206 room, every other map/chunk, and packs
 * 2-6 unchanged.
 *
 * Native APK evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_onFunctions 0x388a0 (opcode 0 arm at 0x389d0..0x389f8):
 *     0x389d8: mov r2, #2             (reads 2 operand bytes via Token_get 0x5e338)
 *     0x389ec: ldrb r1, [r6, #1]      (index)
 *     0x389f0: ldrb r0, [r6]          (kind)
 *     0x389f4: bl 0x4f3cc             (Map_setFocusObject)
 * - Map_setFocusObject 0x4f3cc:
 *     0x4f3d4: sub r0, r0, #1
 *     0x4f3e0: cmp r0, #5
 *     0x4f3e4: addls pc, pc, r0, lsl #2
 *     0x4f3e8: b 0x4f470              (default arm: r0=0, r6=0 -> world (0, 0))
 *     0x4f3ec -> 0x4f47c (kind=1): _cTObj (0x9076c, stride 0x1c)
 *     0x4f3f0 -> 0x4f49c (kind=2): _cBObj (0x9030c, stride 0x1c)
 *     0x4f3f4 -> 0x4f4bc (kind=3): _cDObj (0x9053c, stride 0x1c)
 *     0x4f3f8 -> 0x4f4dc (kind=4): _cEvtObj (0x8f9ac, stride 0x28)
 *     0x4f3fc -> 0x4f4fc (kind=5): _cAniObj via getEvtObjX 0x3a114 / getEvtObjY 0x3a038 (0x9099c)
 *     0x4f400 -> 0x4f404 (kind=6): _cEvtZone (0x8fe5c, stride 0x28, ldrsh x @+0, ldrsh y @+2)
 *     0x4f444..0x4f450: target = (max(x - showW/2, 0), max(y - showH/2, 0))
 *     0x4f458..0x4f468 (_bSkipEvent == 0): setSmoothCamera (0x4eab0) + camera[+0x4b] = 1
 *     0x4f518..0x4f53c (_bSkipEvent != 0): moveCameraX (0x4ead4), moveCameraY (0x4eb28), Cursor_moveCenter(1) (0x30cfc)
 * - EventMgr_setEventZone 0x38c50 -> EvtObject_makeZoneObj 0x3a3dc:
 *     Appends to _cEvtZone[map->zoneCount++] with kind tag 6 (0x3a43c..0x3a440).
 *     Map 12 condition chunk 0 (VFS 0x40e63) defines 9 zones (indices 0..8);
 *     index 8 at chunk+96 (VFS 0x40ec3: fb 3f 00 2f 00 2a 12 0c) is eventId 12
 *     at (63, 47), 42x18 (also hidden as 33(6, 8, 0) in Map 12 chunks 3 and 4).
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const spriteDefs = loadSprites(spritesJson);

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) {
    imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
}

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i--) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i++) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
      });
    }
  }
  const word = (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
  return { word };
}

function branchTarget(va, insnWord) {
  return va + 8 + ((insnWord << 8) >> 8) * 4;
}

function drainToRoomIdle(session, limit = 1000) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drainToRoomIdle exceeded limit');
}

function frameRecord(session) {
  const s = session.snapshot();
  return {
    status: s.status,
    wait: s.wait,
    camera: s.camera,
    cameraEffOn: s.cameraEffOn,
    cursor: s.cursor,
    focus: s.focus,
    dialogue: s.dialogue ? {
      profileId: s.dialogue.profileId,
      mode: s.dialogue.mode,
      side: s.dialogue.side,
      textId: s.dialogue.textId,
      rawText: s.dialogue.rawText,
    } : null,
    queue: s.queue.map((q) => ({ id: q.id, pc: q.pc })),
  };
}

function traceActiveEvent(session, limit = 100) {
  const frames = [frameRecord(session)];
  for (let n = 0; n < limit; n++) {
    const s = session.snapshot();
    if (s.status !== 'waiting') return frames;
    if (s.wait === 'dialogue') session.advanceDialogue();
    else if (s.wait === 'popup') session.dismissPopup();
    else if (s.wait === 'select') session.respondSelect(0);
    else if (s.wait === 'animation' || s.wait === 'title') session.didRender();
    session.tick();
    frames.push(frameRecord(session));
  }
  throw new Error('traceActiveEvent exceeded limit');
}

test('Approved ROP1-B144 (S01-V01): ELF and VFS pin Map_setFocusObject kind table, EvtObject_makeZoneObj, and sole opcode-0 site', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const { word } = createElfReader(guest);

  // EventMgr_onFunctions 0x389d0..0x389f8: opcode 0 reads 2 bytes -> Map_setFocusObject(b0, b1).
  assert.equal(word(0x389d8), 0xe3a02002, '0x389d8: mov r2, #2');
  assert.equal(branchTarget(0x389e8, word(0x389e8)), 0x5e338, '0x389e8: bl Token_get');
  assert.equal(word(0x389ec), 0xe5d61001, '0x389ec: ldrb r1, [r6, #1] (index)');
  assert.equal(word(0x389f0), 0xe5d60000, '0x389f0: ldrb r0, [r6] (kind)');
  assert.equal(branchTarget(0x389f4, word(0x389f4)), 0x4f3cc, '0x389f4: bl Map_setFocusObject');

  // Map_setFocusObject 0x4f3cc: kinds 1..6 dispatch, default arm (0, 0), smooth camera + effOn = 1.
  const gotBase = 0x4f3dc + 8 + word(0x4f540);
  assert.equal(gotBase, 0x766b0);
  assert.equal(word(0x4f3d4), 0xe2400001, '0x4f3d4: sub r0, r0, #1');
  assert.equal(word(0x4f3e0), 0xe3500005, '0x4f3e0: cmp r0, #5');
  assert.equal(word(0x4f3e4), 0x908ff100, '0x4f3e4: addls pc, pc, r0, lsl #2');
  assert.equal(branchTarget(0x4f3e8, word(0x4f3e8)), 0x4f470, 'default arm -> 0x4f470 (x=0, y=0)');
  assert.equal(branchTarget(0x4f3ec, word(0x4f3ec)), 0x4f47c, 'kind=1 -> 0x4f47c (_cTObj)');
  assert.equal(branchTarget(0x4f3f0, word(0x4f3f0)), 0x4f49c, 'kind=2 -> 0x4f49c (_cBObj)');
  assert.equal(branchTarget(0x4f3f4, word(0x4f3f4)), 0x4f4bc, 'kind=3 -> 0x4f4bc (_cDObj)');
  assert.equal(branchTarget(0x4f3f8, word(0x4f3f8)), 0x4f4dc, 'kind=4 -> 0x4f4dc (_cEvtObj)');
  assert.equal(branchTarget(0x4f3fc, word(0x4f3fc)), 0x4f4fc, 'kind=5 -> 0x4f4fc (_cAniObj)');
  assert.equal(branchTarget(0x4f400, word(0x4f400)), 0x4f404, 'kind=6 -> 0x4f404 (_cEvtZone)');

  assert.equal(word(gotBase + word(0x4f550)), 0x9076c, 'kind=1 GOT -> _cTObj 0x9076c');
  assert.equal(word(gotBase + word(0x4f554)), 0x9030c, 'kind=2 GOT -> _cBObj 0x9030c');
  assert.equal(word(gotBase + word(0x4f558)), 0x9053c, 'kind=3 GOT -> _cDObj 0x9053c');
  assert.equal(word(gotBase + word(0x4f55c)), 0x8f9ac, 'kind=4 GOT -> _cEvtObj 0x8f9ac');
  assert.equal(branchTarget(0x4f500, word(0x4f500)), 0x3a114, 'kind=5 calls getEvtObjX');
  assert.equal(branchTarget(0x4f510, word(0x4f510)), 0x3a038, 'kind=5 calls getEvtObjY');
  assert.equal(word(0x4f404), 0xe3a03028, 'kind=6 stride 0x28 (40)');
  assert.equal(word(gotBase + word(0x4f544)), 0x8fe5c, 'kind=6 GOT -> _cEvtZone 0x8fe5c');
  assert.equal(word(0x4f418), 0xe19360f5, 'kind=6 ldrsh r6, [r3, r5] (zone.x)');
  assert.equal(word(0x4f41c), 0xe1d200f2, 'kind=6 ldrsh r0, [r2, #2] (zone.y)');

  assert.equal(branchTarget(0x4f45c, word(0x4f45c)), 0x4eab0, 'non-skip bl setSmoothCamera');
  assert.equal(word(0x4f468), 0xe5c3204b, 'non-skip strb #1, [camera, #0x4b] (effOn=1)');
  assert.equal(branchTarget(0x4f520, word(0x4f520)), 0x4ead4, 'skip bl moveCameraX');
  assert.equal(branchTarget(0x4f530, word(0x4f530)), 0x4eb28, 'skip bl moveCameraY');
  assert.equal(branchTarget(0x4f53c, word(0x4f53c)), 0x30cfc, 'skip tail b Cursor_moveCenter');

  // EvtObject_makeZoneObj 0x3a3dc writes kind=6 (+8), x (+0), y (+2), eventId (+0x1c), w (+0x20), h (+0x24).
  assert.equal(word(0x3a43c), 0xe3a03006, 'EvtObject_makeZoneObj 0x3a43c: mov r3, #6');
  assert.equal(word(0x3a428), 0xe18e00b7, 'EvtObject_makeZoneObj 0x3a428: strh x at +0');
  assert.equal(word(0x3a42c), 0xe1cc10b2, 'EvtObject_makeZoneObj 0x3a42c: strh y at +2');

  // Raw VFS bytes for Map 12 condition chunk 0 zone 8 and function chunk 19.
  assert.deepEqual(
    Array.from(vfs.subarray(0x40ec3, 0x40ec3 + 8)),
    [0xfb, 0x3f, 0x00, 0x2f, 0x00, 0x2a, 0x12, 0x0c],
    'Map 12 cond 0 +96: zone 8 = (63, 47), 42x18, eventId 12',
  );
  assert.deepEqual(
    Array.from(vfs.subarray(0x41072, 0x41072 + 6)),
    [0x00, 0x55, 0x42, 0x25, 0xff, 0x16],
    'Map 12 func 19 raw VFS bytes: 00 55 42 25 ff 16',
  );

  // Corpus scan: Map 12 chunk 19 is the sole opcode-0 site across all 1017 shipped chunks.
  const op0Sites = [];
  let chunkCount = 0;
  for (const map of mapsJson.maps) {
    for (const chunk of map.functions.chunks) {
      chunkCount += 1;
      for (const ins of decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: map.id, chunkId: chunk.id })) {
        if (ins.opcode === 0) {
          op0Sites.push({ mapId: map.id, chunkId: chunk.id, offset: ins.offset, operands: Array.from(ins.operands) });
        }
      }
    }
  }
  assert.equal(chunkCount, 1017);
  assert.deepEqual(op0Sites, [{ mapId: 12, chunkId: 19, offset: 0, operands: [85, 66] }]);
});

test('Approved ROP1-B144 (S01-V01): GameSession.loadFunctionChunk patches Map 12 chunk 19 op 0 to (6, 8) and resolves zone (63, 47)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  const map12 = mapsJson.maps.find((m) => m.id === 12);
  assert.equal(session.game.zones.length, 9, 'Map 12 condition chunk 0 creates 9 zones (0..8)');
  assert.deepEqual(session.game.zones[8], {
    x: 63, y: 47, w: 42, h: 18, eventId: 12, enabled: true,
  });
  assert.equal(resolveSceneLayout(map12, session.snapshot()).zones[8].enabled, false, 'default c0 -> f4 hides zone 8 via 33(6,8,0)');

  const decoded = session.decodeFunction(map12, 19);
  assert.equal(decoded.length, 2, 'op 0 is retained alongside op 37');
  assert.equal(decoded[0].opcode, 0);
  assert.equal(decoded[0].offset, 0);
  assert.deepEqual(Array.from(decoded[0].operands), [6, 8], 'op 0 operands patched from [85, 66] to [6, 8]');
  assert.equal(decoded[1].opcode, 37);
  assert.equal(decoded[1].offset, 3);
  assert.deepEqual(Array.from(decoded[1].operands), [255, 22]);

  // Resolve the decoded op-0 operands against the loaded Map 12 zones: (6, 8) -> (63, 47), not default (0, 0).
  assert.deepEqual(session.resolveSharedObject(decoded[0].operands[0], decoded[0].operands[1]), { x: 63, y: 47 });
  assert.deepEqual(session.resolveSharedObject(85, 66), { x: 0, y: 0 }, 'native invalid-kind fallback remains (0, 0)');

  // On a scrolling viewport (e.g. 80x60), the patched f19 op 0 scrolls to (63-40, 47-30) = (23, 17).
  const wideDims = { ...imageDimensions };
  const scrollingSession = new GameSession({ mapsJson, spritesJson, imageDimensions: wideDims });
  scrollingSession.loadMap(12);
  drainToRoomIdle(scrollingSession);
  scrollingSession.viewport = {
    dims: { w: 176, h: 206 },
    displayed: { w: 80, h: 60 },
    origin: { x: 0, y: 0 },
    maxscroll: { x: 96, y: 146 },
  };
  scrollingSession.funcQueue.push({ id: 19, pc: 0, instructions: scrollingSession.decodeFunction(map12, 19) });
  scrollingSession.pump();
  assert.deepEqual(scrollingSession.cameraTarget, { x: 23, y: 17 });
});

test('Approved ROP1-B144 (S01-V01): player repeat-examine on 침대방5 event-12 zone resolves (63, 47) while keeping every f19 frame and timing identical to base', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);

  function setupRepeatExamineSession(cursor = { x: 80, y: 50 }) {
    const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
    // Event bit 54 active on entering 침대방5 runs c0 -> f1, hiding zone 7 (33[6,7,0]) and leaving zone 8 enabled.
    setSwitchEvent(s.game, 54, 1);
    s.loadMap(12);
    drainToRoomIdle(s);
    const layout = resolveSceneLayout(map12, s.snapshot());
    assert.equal(layout.zones[7].enabled, false);
    assert.equal(layout.zones[8].enabled, true);

    // First player examination of zone 8 (63,47 42x18) runs f22 and sets event bit 55.
    const first = inspectAt(s, { x: 80, y: 50 }, s.snapshot(), map12, spriteDefs);
    assert.equal(first.dispatched, true);
    assert.deepEqual(first.hit, { kind: 'zone', index: 8, eventId: 12 });
    drainToRoomIdle(s);
    assert.equal(getSwitchEvent(s.game, 55), 1, 'first examination sets event bit 55');

    s.game.cursor = { ...cursor };
    s.effects.length = 0;
    return s;
  }

  // Build an unpatched base-behaviour reference session (chunk 19 kept as raw 00 55 42 25 ff 16)
  // driven through the exact same inspectAt / inspect production entry path.
  function runUnpatchedBaseReference(cursor = { x: 80, y: 50 }, skip = false) {
    const s = setupRepeatExamineSession(cursor);
    s.loadFunctionChunk = (chunk, mId, fId) => decodeFunctionChunk(
      Buffer.from(chunk.hex, 'hex'),
      { mapId: mId, chunkId: fId },
      s.scriptGeometry,
    );
    if (skip) {
      s.skipping = true;
      s.inspect(12);
    } else {
      const refRepeat = inspectAt(s, { x: 80, y: 50 }, s.snapshot(), map12, spriteDefs);
      assert.equal(refRepeat.dispatched, true);
    }
    const baseFocus = s.effects.find((e) => e.type === 'focus');
    assert.deepEqual(baseFocus, { type: 'focus', mapId: 12, kind: 85, index: 66, x: 0, y: 0 });
    return traceActiveEvent(s);
  }

  // 1. Normal repeat examination via production inspectAt() path (off-center cursor included).
  const session = setupRepeatExamineSession({ x: 12, y: 15 });
  const repeat = inspectAt(session, { x: 80, y: 50 }, session.snapshot(), map12, spriteDefs);
  assert.equal(repeat.dispatched, true);
  assert.deepEqual(repeat.hit, { kind: 'zone', index: 8, eventId: 12 });

  const focusEffect = session.effects.find((e) => e.type === 'focus');
  assert.deepEqual(focusEffect, {
    type: 'focus',
    mapId: 12,
    kind: 6,
    index: 8,
    x: 63,
    y: 47,
  });

  const improvedFrames = traceActiveEvent(session);
  const baseFrames = runUnpatchedBaseReference({ x: 12, y: 15 }, false);

  // Camera wait (2 frames in wait === 'camera') + dialogue frame + idle completion frame match base identically.
  assert.equal(improvedFrames[0].wait, 'camera');
  assert.equal(improvedFrames[0].cameraEffOn, true);
  assert.equal(improvedFrames[1].wait, 'camera');
  assert.equal(improvedFrames[1].cameraEffOn, false);
  assert.equal(improvedFrames[2].wait, 'dialogue');
  assert.equal(improvedFrames[2].dialogue?.textId, 22);
  assert.equal(improvedFrames[2].dialogue?.rawText, '}지애씨의 몸에서 알콜 냄새가 진동하고 있다.&');
  assert.equal(improvedFrames[3].status, 'done');
  assert.deepEqual(improvedFrames, baseFrames, 'every f19 frame, camera wait, recenter, and dialogue timing equals base');

  // 2. Skip-mode f19 execution also matches base frame-for-frame.
  const skipSession = setupRepeatExamineSession({ x: 12, y: 15 });
  skipSession.skipping = true;
  skipSession.inspect(12);
  const skipFocus = skipSession.effects.find((e) => e.type === 'focus');
  assert.deepEqual(skipFocus, { type: 'focus', mapId: 12, kind: 6, index: 8, x: 63, y: 47 });
  const improvedSkipFrames = traceActiveEvent(skipSession);
  const baseSkipFrames = runUnpatchedBaseReference({ x: 12, y: 15 }, true);
  assert.deepEqual(improvedSkipFrames, baseSkipFrames, 'skip-mode f19 frames equal base');
});

test('Approved ROP1-B144 (S01-V01): packs 2-6, other maps/chunks, deserialize, and marker hygiene', () => {
  const map12 = mapsJson.maps.find((m) => m.id === 12);
  const chunk19 = map12.functions.chunks.find((c) => c.id === 19);

  // Packs 2-6 keep raw [85, 66] untouched.
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    const otherSession = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: pack });
    const w0 = pack.opcodes?.functionWidths?.[0] ?? 2;
    const synthChunk = { id: 19, hex: `005542${'00'.repeat(Math.max(0, w0 - 2))}` };
    const ins = otherSession.loadFunctionChunk(synthChunk, 12, 19);
    assert.deepEqual(
      Array.from(ins[0].operands.subarray(0, 2)),
      [85, 66],
      `pack ${pack.id} must not patch Map 12 chunk 19`,
    );
  }

  // Pack 1 leaves other mapIds and other funcIds untouched.
  const p1 = new GameSession({ mapsJson, spritesJson, imageDimensions });
  assert.deepEqual(Array.from(p1.loadFunctionChunk(chunk19, 12, 1)[0].operands), [85, 66]);
  assert.deepEqual(Array.from(p1.loadFunctionChunk(chunk19, 11, 19)[0].operands), [85, 66]);

  // Serialize / deserialize while f19 is active preserves patched [6, 8] operands via decodeFunctionOrThrow.
  p1.loadMap(12);
  drainToRoomIdle(p1);
  setSwitchEvent(p1.game, 55, 1);
  p1.inspect(12);
  assert.equal(p1.snapshot().wait, 'camera');
  const saved = p1.serialize();
  const restored = GameSession.deserialize(saved, { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.funcQueue.length, 1);
  assert.equal(restored.funcQueue[0].id, 19);
  assert.deepEqual(Array.from(restored.funcQueue[0].instructions[0].operands), [6, 8]);

  // Marker hygiene in src/game/vm.js.
  const vmSrc = readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B144 \(S01-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S01-V01/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b346-skip-out-covered.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b346-skip-out-covered", async () => {
/**
 * Approved ROP1-B346 (S04-V01, round 30): skipping across a blind-out
 * (op 41 > 99) or cover-out (op 45 > 99) applies the OUT skip arm
 * (covered = true), the end state of the unskipped effect.
 *
 * Native evidence (libroomofprey1.arm32):
 * - EventMgr_setScreenEffect 0x38264: 0x3827c..0x38288 loads
 *   _bSkipEvent (0x8bbd8) and branches to 0x382c0 (return) when
 *   non-zero before the op 41..49 switch.
 * - Map_setBlind 0x4e748: the mode != 0 skip arm 0x4e760..0x4e784
 *   writes 1 to [camera+0x4c]; the mode == 0 arm 0x4e7cc writes 0.
 * - Map_SetEffCoverOut 0x4e8d4: the skip arm 0x4e8e8..0x4e910 writes
 *   1 to [camera+0x4c] and returns.
 * - The setScreenEffect gate makes both OUT arms dead code in the APK,
 *   so a skipped OUT leaves cam+0x4c = 0 and the next skip-stopper
 *   (op 44/47 fade or op 56 popup) shows the room that should be
 *   black. Approved ROP1-B346 applies the intended OUT arms in pack 1
 *   (covered = true for operands[0] > 99), symmetric to ROP1-B138's
 *   IN arms (covered = false for operands[0] <= 99).
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (profile) => getProfileName(catalogs, profile),
};

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

/** Drive Renderer.prototype.paintMap with the host's covered option. */
function paintRoomCount(snap) {
  let drawImageCalls = 0;
  const noop = () => {};
  const renderer = Object.create(Renderer.prototype);
  renderer.ctx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    drawImage: () => { drawImageCalls += 1; },
  };
  renderer.derivedBackground = (bg) => bg;
  const dims = imageDimensions[snap.mapId] ?? { w: 240, h: 206 };
  const geometry = viewportGeometry(dims.w, dims.h, snap.camera?.x ?? 0, snap.camera?.y ?? 0);
  renderer.paintMap(geometry, { width: dims.w, height: dims.h }, [], [], [], {
    cursor: null,
    covered: snap.covered === true,
  });
  return drawImageCalls;
}

function stepOneWait(session) {
  const v = session.snapshot();
  if (v.wait === 'dialogue') session.advanceDialogue();
  else if (v.wait === 'popup') session.dismissPopup();
  else if (v.wait === 'select') session.respondSelect(0);
  else if (v.wait === 'animation') {
    const sp = v.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick();
    else session.didRender();
  } else if (v.wait === 'title') {
    for (let i = 0; i < 24; i += 1) session.didRender();
    session.tick();
  } else {
    session.tick();
  }
}

function drainToIdle(session, limit = 5000) {
  for (let i = 0; i < limit; i += 1) {
    if (session.snapshot().status !== 'waiting') return session.snapshot();
    stepOneWait(session);
  }
  throw new Error(`drainToIdle stalled at wait=${session.wait}`);
}

// Synthetic map: 34(1) -> 41(110) blind-out -> 34(2) -> 41(10) blind-in -> 34(3)
// Opcodes are 1 byte; packed operands are 1 byte each (blind packed <= 255).
function blindMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [{ id: 1, text: 'before' }, { id: 2, text: 'between' }, { id: 3, text: 'after' }] },
  };
}

function makeSession(map) {
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  s.loadMap(map.id);
  return s;
}

test('Approved ROP1-B346 (S04-V01): native binary pin for setScreenEffect gate and OUT skip arms', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const word = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // EventMgr_setScreenEffect 0x3827c..0x38288: _bSkipEvent gate before switch
    [0x38280, 0xe5d33000], [0x38284, 0xe3530000], [0x38288, 0x1a00000c],
    // Map_setBlind 0x4e780..0x4e784 (mode!=0 skip arm: cam+0x4c = 1) & 0x4e7cc (mode==0: cam+0x4c = 0)
    [0x4e780, 0xe3a03001], [0x4e784, 0xe5c4304c], [0x4e7cc, 0xe5c4004c],
    // Map_SetEffCoverOut 0x4e8f4..0x4e910 (on _bSkipEvent != 0: cam+0x4c = 1, return)
    [0x4e8f4, 0xe3560000], [0x4e900, 0xe3a02001], [0x4e90c, 0xe5c3204c], [0x4e910, 0xe8bd81f0],
  ]) {
    assert.equal(word(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B346 (S04-V01): skipped blind-out 41(110) covers the room at the op 44 skip-stopper', () => {
  // 34(1) -> 41(110) OUT -> 44(1,73,54,32,255) stopper (44 clears skip)
  const s = makeSession(blindMap(901, '2201296e2c01493620ff'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 1)) stepOneWait(s);
  s.setSkipEvent(true);
  const atFade = s.tick();
  assert.equal(atFade.wait, 'fade44', 'op 44 is the skip-stopper after the skipped OUT');
  assert.equal(atFade.skipping, false, 'op 44 clears skip via 0x38a54');
  assert.equal(atFade.mapEffect, null, 'skipped OUT paints no blind frames');
  assert.equal(atFade.covered, true, 'skipped blind-out applies the 0x4e784 OUT arm (covered = true)');
  assert.equal(paintRoomCount(atFade), 0, 'the room behind the fade is black');
});

test('Approved ROP1-B346 (S04-V01): skipped cover-out 45(105,2) covers the room at the op 44 skip-stopper', () => {
  // 34(1) -> 45(105,2) OUT (packed 105, speedByte 2) -> 44 stopper
  const s = makeSession(blindMap(902, '22012d69022c01493620ff'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 1)) stepOneWait(s);
  s.setSkipEvent(true);
  const atFade = s.tick();
  assert.equal(atFade.wait, 'fade44');
  assert.equal(atFade.mapEffect, null, 'skipped cover-out paints no wipe frames');
  assert.equal(atFade.covered, true, 'skipped cover-out applies the 0x4e90c OUT arm (covered = true)');
  assert.equal(paintRoomCount(atFade), 0);
});

test('Approved ROP1-B346 (S04-V01): skipped in-effects keep ROP1-B138 covered = false', () => {
  // 34(1) -> 41(110) OUT -> 34(2) -> 41(10) IN -> 34(3): skip during the between-dialogue
  const s = makeSession(blindMap(903, '2201296e2202290a2203'));
  while (!(s.wait === 'dialogue' && s.dialogue?.textId === 2)) stepOneWait(s);
  assert.equal(s.snapshot().covered, true, 'unskipped blind-out holds covered');
  s.setSkipEvent(true);
  s.tick();
  const end = drainToIdle(s);
  assert.equal(end.covered, false, 'skipped blind-in keeps the 0x4e7cc IN arm (covered = false)');
  assert.ok(paintRoomCount(end) >= 1);
});

test('Approved ROP1-B346 (S04-V01): real map 115 keyword-68 popup sits over black after skipping across 45(105,2)', () => {
  const s = new GameSession({ mapsJson, spritesJson, imageDimensions, characterData });
  s.loadMap(115);
  while (s.wait !== 'dialogue') stepOneWait(s);
  assert.equal(s.dialogue.textId, 12);
  s.setSkipEvent(true);
  const atPopup = s.tick();
  assert.equal(atPopup.wait, 'popup');
  assert.equal(atPopup.popup.keywordId, 68);
  assert.equal(atPopup.mapEffect, null);
  assert.equal(atPopup.covered, true, 'skipped 45(105,2) applies the 0x4e90c OUT arm before the keyword-68 popup');
  assert.equal(paintRoomCount(atPopup), 0, 'the room behind the popup is black');
  const atYield = s.dismissPopup();
  assert.equal(atYield.wait, 'yield');
  assert.equal(atYield.pendingMapId, 17);
  assert.equal(atYield.covered, true, 'the OUT end state holds at the 25(17) yield');
  assert.equal(paintRoomCount(atYield), 0);
  const atLoader = s.tick();
  assert.equal(atLoader.wait, 'loader');
  assert.equal(atLoader.covered, true);
  const dest = s.tick();
  assert.equal(dest.mapId, 17);
  assert.equal(dest.covered, false, 'enterMap/loadResource clears covered on the destination map');
  assert.ok(paintRoomCount(dest) >= 1);
});

test('Approved ROP1-B346 (S04-V01): marker hygiene in src/game/vm.js', () => {
  const vmSrc = fs.readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  const markers = vmSrc.match(/\/\/ Approved ROP1-B346 \(S04-V01\):/g) ?? [];
  assert.equal(markers.length, 2, 'both case 41 and case 45 carry the Approved ROP1-B346 (S04-V01) marker');
  const b138 = vmSrc.match(/\/\/ Approved ROP1-B138 \(S04-02\):/g) ?? [];
  assert.equal(b138.length, 2, 'ROP1-B138 IN arms stay in place beside ROP1-B346');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b347-shake-clip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b347-shake-clip", async () => {
/**
 * Approved ROP1-B347 (S04-V03) + S04-V02 (round 30): placed sprites are
 * clipped to the show rect while a native shake is active.
 *
 * Native evidence (libroomofprey1.arm32):
 * - procCamera 0x50f04..0x50f14 calls UM_Rand(-5, 0) (r0 = ~4 = -5,
 *   r1 = 0) for shakeX, so the APK never shifts sprites right; the
 *   port's ROP1-B99 symmetric shakeX (dx +1..+5) pushes the
 *   flush-right M20 sp2 into the right pillarbox (S04-V02).
 * - drawMap 0x4f7b4..0x4f870 clips the shaken background blit
 *   (DM_DrawTileMirror) strictly to the show rect, and state-4
 *   blackout strips stay inside it; 0x4f9e4..0x4fa0c adds the shake
 *   offsets and calls drawAniObj (0x3a21c) with the full-LCD context
 *   and no show-rect clip, so zero-overhang sprites protrude up to
 *   5 px into the margins during shake (S04-V03).
 * - Approved ROP1-B347 clips placed sprites to the show rect while
 *   shake offsets are non-zero, matching the clipped background and
 *   strips; at rest the sprites keep the native overhang.
 * - Approved ROP1-B380 (S03-01, round 36) extends the clip to rest:
 *   the APK overhang is an original bug (drawMap 0x4f9e4..0x4fa0c with
 *   only the LCD clip), so rest and shake now clip identically.
 */

const WIDTH = 240, HEIGHT = 400;
// 206x206 room: show rect (17, 97, 206, 206).
const SHOW = { x: 17, y: 97, w: 206, h: 206 };

/** Recording canvas with real Canvas clip semantics (as in the B286 suite). */
function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([0, 0, 0, 255], i);
  let clip = { x: 0, y: 0, w: WIDTH, h: HEIGHT }, pending = null;
  const stack = [];
  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
  };
  const fill = (x, y, w, h, rgb) => {
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++) {
        if (col < clip.x || col >= clip.x + clip.w || row < clip.y || row >= clip.y + clip.h) continue;
        pixels.set(rgb, (row * WIDTH + col) * 4);
      }
  };
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() { stack.push(clip); }, restore() { clip = stack.pop() ?? { x: 0, y: 0, w: WIDTH, h: HEIGHT }; },
    beginPath() {}, rect(x, y, w, h) { pending = { x, y, w, h }; },
    clip() { if (pending) clip = intersect(clip, pending); pending = null; },
    fillRect(x, y, w, h) { fill(x, y, w, h, [0, 0, 0, 255]); },
    drawImage(source, x, y) { fill(x, y, source.width, source.height, [255, 255, 255, 255]); },
    strokeRect() {}, translate() {}, scale() {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4, ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return {
    renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    pixels,
    lit: (x, y) => pixels[(y * WIDTH + x) * 4] > 20,
  };
}

/** Bottom-flush 26px sprite (zero rest overhang) + a native overhang sprite. */
function flushSprites() {
  return [
    { nativeLcdClip: true, x: 65, y: 180, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

/** Right-flush 26px sprite (zero rest overhang), M20 sp2 analogue. */
function rightFlushSprites() {
  return [
    { nativeLcdClip: true, x: 180, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 180, y: 180, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

function paintShake(h, sprites, dx, dy) {
  const part = { width: 26, height: 26 };
  const geometry = viewportGeometry(206, 206, 0, 0);
  geometry.originX += dx;
  geometry.originY += dy;
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [],
    { nativeCursorBoundary: true, nativeShake: { dx, dy } });
}

function countLitOutside(h) {
  let total = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const inside = x >= SHOW.x && x < SHOW.x + SHOW.w && y >= SHOW.y && y < SHOW.y + SHOW.h;
      if (!inside && h.lit(x, y)) total += 1;
    }
  }
  return total;
}

test('Approved ROP1-B347 (S04-V03): shake dy +5 paints no non-black pixel below the show rect', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 5);
  assert.equal(countLitOutside(h), 0, 'no sprite pixel lands outside the show rect while shaking');
  assert.deepEqual(h.pixels.slice((308 * WIDTH + 90) * 4, (308 * WIDTH + 90) * 4 + 3),
    new Uint8ClampedArray([0, 0, 0]), 'row 308 stays black');
});

test('S04-V02: symmetric shake dx +1..+5 keeps the right pillarbox black', () => {
  for (const dx of [1, 2, 3, 4, 5]) {
    const h = host();
    paintShake(h, rightFlushSprites(), dx, 0);
    assert.equal(countLitOutside(h), 0, `dx +${dx} spills nothing past x = 223`);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 223; x < WIDTH; x++) assert.equal(h.lit(x, y), false, `pillarbox x=${x} y=${y} dx=+${dx}`);
    }
  }
});

test('Approved ROP1-B380 (S03-01): at rest the overhang is clipped (was native at B347)', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 0);
  assert.equal(h.lit(67, 303), false, 'rest bottom overhang is clipped');
  assert.equal(h.pixels[(303 * WIDTH + 67) * 4] > 200, false);
  assert.equal(h.lit(67, 302), true, 'last show-rect row still paints');
});

test('Approved ROP1-B347 (S04-V03): shake keeps painting inside the show rect', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 5);
  assert.equal(h.lit(90, 302), true, 'the flush sprite still covers the last show-rect row');
});

test('Approved ROP1-B380 (S03-01): callers without nativeShake also clip (was LCD rule at B347)', () => {
  const h = host();
  const part = { width: 26, height: 26 };
  const sprites = flushSprites();
  const geometry = viewportGeometry(206, 206, 0, 0);
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { nativeCursorBoundary: true });
  assert.equal(h.lit(67, 303), false, 'without nativeShake the overhang is clipped');
});

test('Approved ROP1-B347 (S04-V03): native binary pin for shake ranges and drawMap clip split', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const readWord = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // procCamera 0x50f04..0x50f14: UM_Rand(-5, 0) for shakeX
    [0x50f04, 0xe3a01000], [0x50f08, 0xe3e00004], [0x50f0c, 0xeb003579], [0x50f14, 0xe5c60042],
    // drawMap 0x4f7b4 (show-rect blit clip) and 0x4f9e4..0x4fa0c (shake-shifted drawAniObj)
    [0x4f7b4, 0xe5d30042], [0x4f9e4, 0xe59d0034], [0x4f9ec, 0xe1d134d3], [0x4f9f0, 0xe1d114d2], [0x4fa0c, 0xebffaa02],
  ]) {
    assert.equal(readWord(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B347 (S04-V03): marker hygiene in src/platform/classic/scene-plan.js', () => {
  const src = fs.readFileSync(new URL('../src/platform/classic/scene-plan.js', __TESTS_URL), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B347 \(S04-V03\):/, 'B347 marker at the shake clip site');
  assert.match(src, /\/\/ S04-V02:/, 'S04-V02 marker at the same clip site');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-camera-input-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-camera-input-guard", async () => {
test('original ARM rejects every key before dispatch when camera state is nonzero', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x3d7ac, 0xeb004396], [0x3d7b0, 0xe3500000], [0x3d7b4, 0x1a000066]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word);
  }
  for (const plan of CAMERA_INPUT_CASES) {
    const commands = cameraInputCommands(plan);
    assert.ok(commands.every(c => !c.write));
    assert.ok(commands.some(c => c.call === 'MainFrame_KeyPressed' && c.args[0] === plan.key));
    assert.ok(commands.some(c => c.call === 'GameFrame_KeyProcess'));
  }
});
// GameFrame_KeyPressed 0x3dc8c stores during scrolling; KeyProcess 0x3d7b4 defers dispatch.
test('earned reservation retains confirm/menu in their slot while ticks finish', () => {
  for (const kind of ['ok', 'menu']) {
    const h = makeS05Host(); h.reserve();
    h.c.paintOwner.busy = () => true;
    if (kind === 'ok') h.c.advanceInput(); else h.c.openNativeMenu();
    assert.equal(h.session.nativeCursorInput.key.kind, kind);
    assert.equal(h.c.pendingActions.length, 0);
    h.c.paintOwner.busy = () => false;
    for (let i = 0; i < 13; i++) h.step();
    assert.equal(h.session.cursorCameraTarget, null);
    assert.equal(h.menu.isOpen(), kind === 'menu');
    assert.equal(h.session.nativeCursorInput.confirmation !== null, kind === 'ok');
  }
});


test('a later menu key replaces the stored key during camera movement and still waits for the glide', () => {
  // Approved ROP1-B88 (S05-01): KeyPressed 0x3dc8c stores during the glide; KeyProcess 0x3d7b4 still defers the open.
  const h = makeS05Host(); h.reserve();
  h.c.paintOwner.busy = () => true;
  h.c.advanceInput();
  assert.equal(h.c.openNativeMenu(), true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  assert.equal(h.menu.isOpen(), false);
  h.c.paintOwner.busy = () => false;
  for (let i = 0; i < 13; i++) h.step();
  assert.equal(h.session.cursorCameraTarget, null);
  assert.equal(h.menu.isOpen(), true);
});


test('EventMgr delay/dialogue/popup and choice reference owners are not camera-gated', () => {
  const h = makeS05Host({ w: 301, h: 176 });
  h.session.moveCursorImmediate(249, 56, 'test');
  h.c.paintOwner.busy = () => false;
  const labels = [];
  h.c.api.runAction = label => { labels.push(label); };
  let cuts = 0;
  h.session.cutDelay = () => { cuts += 1; };
  let dismissals = 0;
  h.c.api.dismissPopupOfType = () => { dismissals += 1; };
  for (const [wait, expected] of [['delay', null], ['dialogue', 'dialogue'], ['popup', null]]) {
    labels.length = 0; cuts = 0; dismissals = 0;
    h.session.wait = wait;
    if (wait === 'popup') h.session.popup = { type: 2 };
    h.c.advanceInput(-5);
    if (expected) assert.ok(labels.includes(expected), `${wait} wait reaches its owner`);
    else if (wait === 'delay') assert.equal(cuts, 1, 'delay wait is cut by the OK owner');
    else assert.equal(dismissals, 1, 'popup wait is dismissed by the OK owner');
  }
  h.session.wait = 'select';
  h.session.select = { id: 1, confirmed: false, options: [{ id: 1, label: 'A' }] };
  h.c.choiceOwner = { session: h.session, id: 1 };
  assert.equal(h.c.openNativeMenu(0), true, 'choice reference opens without camera gating');
  assert.equal(h.c.nativeMenu.isOpen(), true);
  assert.equal(h.c.nativeMenu.snapshot().choiceRef, true);
});
test('existing modal/pause/mini owners stay authoritative; non-Pack1 snapshot stays interactive', () => {
  for (const options of ['paused', 'mini', 'menu']) {
    const h = makeS05Host({ w: 301, h: 176 });
    h.session.moveCursorImmediate(249, 56, 'test');
    h.c.paintOwner.busy = () => false;
    const labels = [];
    h.c.api.runAction = label => { labels.push(label); };
    if (options === 'paused') h.c.paused = true;
    else if (options === 'mini') h.c.mg = {};
    else h.c.nativeMenu.open(0, {});
    h.c.advanceInput(-5);
    assert.deepEqual(labels, [], `${options} owner blocks the generic advance`);
  }
  const h = makeS05Host({ w: 301, h: 176 });
  h.c.paintOwner.busy = () => false;
  const labels = [];
  h.c.api.runAction = label => { labels.push(label); };
  h.session.gamePack = ROP2_PACK;
  h.c.advanceInput(-5);
  assert.ok(labels.includes('inspect'), 'non-Pack1 snapshot stays interactive');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-cover-completion.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-cover-completion", async () => {
test('original normal-zero and active-skip branches converge on the same cover stores', () => {
  // 752e89ce9 repointed the native pin at the v6 APK member.
  const native = readReviewedNative(readPack1ApkMember(
    readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL)),
    'assets/guest/libroomofprey1.arm32'));
  const word = at => native.read(at, 4).readUInt32LE();
  // procCamera's PC-relative GOT points this byte test at _bSkipEvent.
  assert.equal(word(0x50cd8), 0xe59f4428);
  assert.equal(word(0x50ce0), 0xe08f4004);
  assert.equal(0x50ce0 + 8 + word(0x51108) + word(0x51114), 0x76fdc);
  assert.equal(word(0x76fdc), 0x8bbd8);
  for (const [at, expected] of [
    [0x50e94, 0xe59f3278], [0x50e98, 0xe7943003], [0x50e9c, 0xe5d33000],
    [0x50ea0, 0xe3530000], [0x50ea4, 0x0a00006a], // zero skip -> normal countdown
    [0x50eac, 0xe3e01000], [0x50eb8, 0xe5c31047], // active skip -> counter=0xff, fall through
    [0x51060, 0xe5d31047], [0x51064, 0xe3510000], [0x51068, 0xe2411001],
    [0x5106c, 0xe5c31047], [0x51070, 0x1affff37], [0x51074, 0xeaffff90],
    [0x50ebc, 0xe3520006], [0x50ec0, 0x13520008], [0x50ec4, 0xe3a01000],
    [0x50ec8, 0x05c3104c], [0x50ecc, 0xe3520005], [0x50ed0, 0x13520007],
    [0x50ed4, 0x03a02001], [0x50ed8, 0xe5c3104b], [0x50edc, 0x05c3204c],
  ]) assert.equal(word(at), expected, `ARM word @${at.toString(16)}`);
});

function map(id, hex) {
  return { id, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] } };
}

function make(hex) {
  const options = { mapsJson: { maps: [map(900, hex), map(5, '')] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(options);
  session.enterMap(900);
  return { session, options };
}

const cases = [
  { name: 'coverOut', hex: '2d6500', covered: true },
  { name: 'coverIn', hex: '2d0100', covered: false },
  { name: 'blindOut', hex: '2965', covered: true },
  { name: 'blindIn', hex: '2901', covered: false },
];

for (const spec of cases) {
  test(`Pack1 ${spec.name} completion writes the cover latch without advancing the next opcode`, () => {
    const { session: s, options } = make(`${spec.hex}1c`);
    assert.equal(s.snapshot().covered, false, 'normal setter does not cover the room');
    assert.equal(s.snapshot().mapEffect.counter, 1);
    s.tick();
    assert.equal(s.snapshot().mapEffect.counter, 0, 'zero counter is still an active drawing effect');
    assert.equal(s.snapshot().covered, false, 'completion has not run yet');
    s.tick();
    const settled = s.snapshot();
    assert.equal(settled.covered, spec.covered);
    assert.equal(settled.mapEffect, null);
    assert.equal(settled.wait, 'mapEffect');
    assert.equal(settled.titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    const saved = s.serialize();
    assert.equal(saved.mapFx.settle, true);
    const restored = GameSession.deserialize(saved, options);
    assert.equal(restored.snapshot().covered, spec.covered, 'settled save/import preserves the latch');
    for (const candidate of [s, restored]) {
      candidate.tick();
      assert.equal(candidate.snapshot().wait, 'title', 'only the next owner tick resumes bytecode');
      assert.equal(candidate.snapshot().titleCounter, 23);
      assert.equal(candidate.snapshot().covered, spec.covered);
      assert.equal(candidate.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
    }
  });
}

for (const spec of cases) {
  test(`Pack1 active skip ${spec.name} applies completion once`, () => {
    const { session: s } = make(`${spec.hex}1c`);
    s.drainEffects();
    s.setSkipEvent(true);
    s.tick();
    assert.equal(s.snapshot().covered, spec.covered);
    assert.equal(s.snapshot().mapEffect, null);
    // f273fda09 preserves the native process boundary: a newly dispatched
    // opcode-28 title wait is not drained on this same skip frame.
    assert.equal(s.snapshot().wait, 'title');
    assert.equal(s.snapshot().titleCounter, 23);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    s.tick();
    assert.equal(s.snapshot().wait, null);
    assert.equal(s.snapshot().titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
  });
}

test('Pack1 completed coverOut is held until the destination map loader clears it', () => {
  const { session: s } = make('2d65001905'); // CoverOut(101,0), map 5.
  s.tick(); s.tick();
  assert.equal(s.snapshot().covered, true);
  s.tick();
  assert.equal(s.snapshot().wait, 'yield', 'map-change opcode keeps its existing S-class yield');
  assert.equal(s.snapshot().mapId, 900);
  assert.equal(s.snapshot().covered, true);
  s.tick();
  assert.equal(s.snapshot().wait, 'loader');
  assert.equal(s.snapshot().mapId, 900);
  assert.equal(s.snapshot().covered, true, 'loader reservation still renders the old covered room');
  s.tick();
  assert.equal(s.snapshot().mapId, 5);
  assert.equal(s.snapshot().covered, false, 'loadResource clears the destination latch');
});

test('Pack1 CoverIn and BlindIn clear the same-map latch set by completed CoverOut', () => {
  for (const reveal of ['2d0100', '2901']) {
    const { session: s } = make(`2d6500${reveal}1c`);
    s.tick(); s.tick();
    assert.equal(s.snapshot().covered, true);
    s.tick();
    assert.equal(s.snapshot().wait, 'mapEffect');
    assert.equal(s.snapshot().mapEffect.counter, 1);
    assert.equal(s.snapshot().covered, false, 'inward setter reveals the map immediately');
    s.tick(); s.tick();
    assert.equal(s.snapshot().covered, false, 'inward completion preserves the cleared latch');
  }
});

test('Pack1 flash preserves both cover latch values on normal and active-skip completion', () => {
  for (const covered of [false, true]) for (const skip of [false, true]) {
    const { session: s } = make(`${covered ? '2d6500' : ''}30011c`);
    if (covered) { s.tick(); s.tick(); s.tick(); }
    assert.equal(s.snapshot().mapEffect.kind, 'flash');
    assert.equal(s.snapshot().covered, covered);
    s.drainEffects();
    if (skip) s.setSkipEvent(true);
    s.tick();
    if (!skip) s.tick();
    assert.equal(s.snapshot().mapEffect, null);
    assert.equal(s.snapshot().covered, covered);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
  }
});

test('other packs retain their existing completion and skip behavior', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK, ROP5_PACK, ROP6_PACK]) {
    for (const skip of [false, true]) for (const covered of [false, true]) {
      const { session: s } = make('2d6500');
      // Share the existing map-effect execution seam without using another pack's opcode grammar.
      s.gamePack = pack;
      s.game.covered = covered;
      s.mapFx.counter = 0;
      let pumped = 0;
      s.pump = () => { pumped++; s.wait = null; s.skipping = false; };
      s.drainEffects();
      if (skip) { s.setSkipEvent(true); s.tickSkipping(); } else s.progressMapFx();
      assert.equal(s.snapshot().covered, covered, `pack ${pack.id}, skip ${skip}`);
      assert.equal(s.mapFx, null);
      assert.equal(pumped, skip ? 2 : 1,
        'other packs retain their post-skip tickNormal continuation as well as completion');
      assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 1);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-cursor-camera-reservation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-cursor-camera-reservation", async () => {
const map = (id, hex = '') => ({ id, imageId: 0, doors: [], sprites: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] }, functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } });
const context = hex => ({ mapsJson: { maps: [map(900, hex), map(901)] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 301, h: 176 } } });
const make = (hex = '') => { const s = new GameSession(context(hex)); s.enterMap(900); return s; };
const reserve = s => s.moveCursorImmediate(249, 56, 'test');

test('original ARM pins option-1 reservation, idle processing and no-error key refusal', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x4e9dc, 0xe3a00001], [0x311b4, 0xe3530001], [0x31334, 0xeb0075cb],
    [0x3dd8c, 0xeb004bd0], [0x3d7b4, 0x1a000066], [0x50e5c, 0xebff7fa6]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
  }
});

test('scripted cursor reserves without jumping; event end retains it and idle ticks finish without recenter', () => {
  const s = make('06f9003800');
  assert.deepEqual(s.snapshot().camera, { x: 30, y: 0 });
  assert.deepEqual(s.snapshot().cursorCameraTarget, { x: 61, y: 0 });
  assert.equal(s.cameraEffOn, false);
  s.tick(); assert.equal(s.wait, null); assert.equal(s.camera.x, 30);
  for (const x of [35, 40, 45, 50, 55, 60, 61]) { s.tick(); assert.equal(s.camera.x, x); assert.notEqual(s.cursorCameraTarget, null); }
  s.tick(); assert.equal(s.cursorCameraTarget, null);
  assert.deepEqual(s.game.cursor, { x: 249, y: 56 });
});

test('reservation stays parked during fade and skip, but is released by a map load', () => {
  const s = make('06f90038002f0002');
  s.tick(); assert.equal(s.wait, 'fade');
  s.setSkipEvent(true); s.tick(); assert.equal(s.camera.x, 30);
  assert.deepEqual(s.cursorCameraTarget, { x: 61, y: 0 });
  s.enterMap(901); assert.equal(s.cursorCameraTarget, null); assert.equal(s.camera.x, 30);
});

test('actual player action seam ignores direction keys while reserved, then accepts after completion', () => {
  const s = make(); reserve(s); assert.equal(isRoomIdle(s.snapshot()), true);
  const before = s.snapshot();
  const result = movePlayerCursor(s, before, -1, 0);
  assert.deepEqual(result, { snapshot: before, atEdge: false });
  assert.deepEqual(s.snapshot(), before);
  for (let i = 0; i < 8; i++) s.tick();
  movePlayerCursor(s, s.snapshot(), -1, 0); assert.equal(s.game.cursor.x, 244);
});

test('reservation is copied in snapshots and JSON continuations, legacy saves default to none', () => {
  const s = make(); reserve(s); const snap = s.snapshot(); snap.cursorCameraTarget.x = 0;
  assert.equal(s.cursorCameraTarget.x, 61);
  const save = JSON.parse(JSON.stringify(s.serialize())), r = GameSession.deserialize(save, context(''));
  r.cursorCameraTarget.x = 0; assert.equal(s.cursorCameraTarget.x, 61);
  const resumed = GameSession.deserialize(save, context(''));
  assert.equal(Object.hasOwn(save, 'nativeCursorInput'), false, 'room input/contact is transient, not checkpoint data');
  for (let i = 0; i < 8; i++) {
    s.tick(); resumed.tick();
    const { nativeCursorInput: liveInput, ...live } = s.snapshot();
    const { nativeCursorInput: restoredInput, ...restored } = resumed.snapshot();
    assert.deepEqual(live, restored);
    assert.equal(s.nativeCursorInput?.pending ?? false, false);
    assert.equal(resumed.nativeCursorInput?.pending ?? false, false);
  }
  delete save.cursorCameraTarget; assert.equal(GameSession.deserialize(save, context('')).cursorCameraTarget, null);
  save.cursorCameraTarget = { x: 62, y: 0 }; assert.throws(() => GameSession.deserialize(save, context('')), /invalid cursor camera target/);
});

test('opposite direction replaces the pending destination; explicit camera and effect setters take ownership', () => {
  const s = make(); reserve(s); s.moveCursorImmediate(4, 56, 'test');
  assert.deepEqual(s.cursorCameraTarget, { x: 0, y: 0 }); assert.equal(s.camera.x, 30);
  reserve(s); s.startCamera('smooth', { x: 0, y: 0 }, [120, 0, 100, 0]); assert.equal(s.cursorCameraTarget, null);
  for (let i = 0; i < 6; i++) s.progressCamera();
  assert.equal(s.camera.x, 0); assert.equal(s.game.cursor.x, 249);
  s.progressCamera(); assert.equal(s.cameraEffOn, false); assert.equal(s.wait, 'camera');
  // Approved ROP1-B15 (S05-02): pack 1 omits DPY 52, so showH 176 centers at y 88.
  assert.deepEqual(s.game.cursor, { x: 120, y: 88 }, 'native effOn-clear call already recenters');
  s.progressCamera(); assert.equal(s.wait, null);
  reserve(s); s.execute({ id: 1, pc: 0 }, { opcode: 45, operands: Uint8Array.of(1, 0), offset: 0 });
  assert.equal(s.cursorCameraTarget, null); assert.equal(s.wait, 'mapEffect');
});

test('non-pack1 cursor follow and serialization shape remain unchanged', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack; reserve(s);
    assert.equal(s.camera.x, 61); assert.equal(s.cursorCameraTarget, null);
    assert.equal(Object.hasOwn(s.snapshot(), 'cursorCameraTarget'), false);
    assert.equal(Object.hasOwn(s.serialize(), 'cursorCameraTarget'), false);
  }
});

test('CPU plans use real owner calls, with no injected camera or cursor memory', () => {
  for (const plan of cursorCameraPlans()) {
    const commands = cursorCameraCommands(plan);
    assert.ok(commands.every(c => !c.write));
    assert.ok(commands.some(c => c.call === 'getCameraState'));
    const native = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
      observations: commands.map(c => c.call ? { call: c.call, r0: 0 }
        : c.read ? { ...c, hex: '00'.repeat(c.read.size) } : c), calls: [] };
    let time = 100000;
    for (const c of commands) { if (c.clock_ms != null) time = c.clock_ms; if (c.call) native.calls.push({ name: c.call, args: c.args ?? [], at_ms: time }); }
    assert.equal(readCursorCameraStates(native, plan).length, plan.steps.length);
    const bad = structuredClone(native); bad.calls[0].args = [99];
    assert.throws(() => readCursorCameraStates(bad, plan));
    const badTime = structuredClone(native); badTime.calls.at(-1).at_ms++;
    assert.throws(() => readCursorCameraStates(badTime, plan));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-dryer-key-release.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-dryer-key-release", async () => {
const root = resolve(__TESTS_DIR, '..');
const enter = { key: 'Enter', code: 'Enter' };
async function mounted(run) {
  const m = await loadMiniExitModules(root), env = createMiniExitDom(root);
  // The modular mini-exit host installs the real Pack-1 lanes itself; this
  // audit harness takes no legacy host source snapshot any more.
  const h = createMiniExitHost({}, m, env, 1);
  try { await run(h); } finally { h.close(); env.restore(); }
}

test('original keyup checks OK but not prior holding or popup; grace uses selected rendered stage', () => {
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'));
  const native = readReviewedNative(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x53f6c, 0xebffa142], [0x53f84, 0xe1d460d0], [0x53f94, 0xe1c406f8],
    [0x53f98, 0xe1d320d0], [0x53fa0, 0xe1d119de], [0x53fa4, 0xe3510002], [0x53fbc, 0xe1c303f8],
    [0x3c47c, 0xe3700005], [0x3c480, 0x13500035]]) {
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
  }
});

test('mounted instruction Enter keydown/frame/keyup records grace without a phantom heat hold or paint ack', async () => {
  await mounted(async h => {
    const s = h.mounted.session; h.advanceFrame(0);
    let acks = 0; const didRender = s.didRender.bind(s); s.didRender = () => { acks++; return didRender(); };
    dispatchMiniPanelKey(h, enter, 'keydown');
    assert.equal(s.popup, 0, 'keydown reserves the native key without closing the instruction popup');
    assert.equal(s.holding, null);
    assert.equal(acks, 0, 'input callback does not acknowledge a paint');
    h.advanceFrame(55);
    assert.equal(s.popup, -1, 'the next scheduled Render consumes the instruction key');
    assert.equal(s.holding, null);
    assert.equal(acks, 1);
    assert.deepEqual(s.decayDelay, [0, 0, 0, 0, 0, 0]);
    dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(acks, 1, 'key-up repaint does not advance the native render stage');
    assert.equal(s.releasedAt[0], null); assert.equal(s.decayDelay[0], 0);
    assert.deepEqual(s.heat, [0, 0, 0, 0, 0, 0]);
    const unchanged = s.snapshot(); dispatchMiniPanelKey(h, { key: 'ArrowRight', code: 'ArrowRight' }, 'keyup');
    assert.deepEqual(s.snapshot(), unchanged, 'non-OK releases cannot refresh dryer grace');
    h.advanceFrame(55); dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(s.releasedAt[0], null, 'a repeated OK key-up with no hold still does not stamp');
  });
});

test('native keyboard release is distinct from pointer cancel and uses the last painted stage', () => {
  const s = new MiniGameSession({ id: 1 });
  s.didRender();
  s.dispatch({ type: 'release', keyRelease: true, atMs: 1000 });
  // Approved ROP1-B42 (S13-R5-03): release without active hold does not stamp grace
  assert.equal(s.popup, 0); assert.equal(s.decayDelay[0], 0);
  s.onConfirm(); s.onPress({ atMs: 2000 }); s.tick(3500);
  assert.equal(s.heat[0], 1500); assert.equal(s.stages[0], -1);
  s.onRelease({ keyRelease: true, atMs: 3500 }); assert.equal(s.decayDelay[0], 3000);
  // Approved ROP1-B42 (S13-R5-03): release after holding ended does not re-stamp grace
  s.didRender(); s.onRelease({ keyRelease: true, atMs: 3501 }); assert.equal(s.decayDelay[0], 3000);
  const before = s.snapshot(); s.onRelease({ atMs: 3502 }); assert.deepEqual(s.snapshot(), before, 'stray pointer release remains a no-op');
  s.onPress({ atMs: 3600 }); s.onCancelPress();
  assert.equal(s.releasedAt[0], 3500); assert.equal(s.decayDelay[0], 3000);
});

test('instruction OK key-up with no hold does not stamp grace at the panel seam', async () => {
  await mounted(async h => {
    const s = h.mounted.session;
    h.advanceFrame(0); dispatchMiniPanelKey(h, enter, 'keydown'); h.advanceFrame(55);
    dispatchMiniPanelKey(h, enter, 'keyup');
    assert.equal(s.decayDelay[0], 0);
    assert.equal(s.releasedAt[0], null);
  });
});

test('ID1 cold preparation uses neutral release and old OK-release artifacts fail exact command validation', () => {
  for (const plan of [...miniActionCases(), ...miniIdleCases()]) {
    const commands = miniActionCommands(plan), first = commands.find(c => c.call === 'MiniGame_KeyReleased');
    assert.deepEqual(first.args, [plan.id === 1 ? -3 : 53]);
  }
  const commands = [{ call: 'MiniGame_KeyReleased', args: [-3] }];
  const old = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
    observations: [{ call: 'MiniGame_KeyReleased', r0: 0 }], calls: [{ name: 'MiniGame_KeyReleased', args: [53], at_ms: 100000 }] };
  assert.throws(() => verifyNativeCommands(old, commands));
});

// EventMgr_Render 0x39694..0x396a4 -> 0x39744 dispatches EventMgr_checkTouchPoint
// 0x35788 before EventMgr_tickEvent 0x39510; GameSurface.onTouchEvent (DEX 0x3c878)
// shares pack1Gesture with mountMiniGame; and LoadFrame_Process 0x4d7ec -> Finalize
// 0x4d69c mounts synchronously in non-raster hosts while invoking consumeNativeChoicePoint
// and attachRop1Display when bound.
test('minigame host slice guards consumeNativeChoicePoint and mounts cleanly in non-raster hosts while invoking bound hooks', async () => {
  const m = await loadMiniExitModules(root), env = createMiniExitDom(root);
  // Stage the fixture canvas so the real Pack-1 display adapter can attach:
  // attachRop1Display needs closest('.frame-wrap')/.stage, a computed-style
  // window and measured geometry. These are presentation seams only; the
  // mounted minigame controller and host lanes stay untouched.
  const elProto = env.support.El.prototype;
  const stagedDocument = {
    documentElement: { dataset: {} },
    defaultView: {
      devicePixelRatio: 1,
      getComputedStyle: () => ({}),
      addEventListener() {}, removeEventListener() {},
      matchMedia: () => ({ addEventListener() {}, removeEventListener() {} }),
    },
    querySelector: () => null,
  };
  Object.defineProperty(elProto, 'ownerDocument', { configurable: true, get: () => stagedDocument });
  elProto.closest = function closest() { return this; };
  elProto.getRootNode = function getRootNode() { return { host: null }; };
  elProto.getBoundingClientRect = function getBoundingClientRect() {
    return { left: 0, top: 0, width: 240, height: 400, right: 240, bottom: 400 };
  };
  const h = createMiniExitHost({}, m, env, 1);
  try {
    assert.equal(h.mounted.controller.ready, true, 'non-raster host slice starts ready without createImageBitmap deadlock');
    assert.equal(h.mounted.controller._gesture?.accepting, false, 'mountMinigame forwards pack1Gesture when bound');
    const miniCanvas = h.mounted.currentCanvas();
    assert.equal(typeof miniCanvas.rop1DisplayPoint, 'function', 'commitPresentation forwards the minigame canvas to attachRop1Display');
    assert.equal(miniCanvas.style.width, '100%', 'the attached canvas owns the staged frame width');
    let choiceChecks = 0;
    h.ctx.api.consumeNativeChoicePoint = () => { choiceChecks += 1; };
    h.ctx.gameStep(1);
    assert.ok(choiceChecks >= 1, 'pack-1 gameStep invokes consumeNativeChoicePoint when bound');
    h.advanceFrame(0);
    dispatchMiniPanelKey(h, enter, 'keydown');
    h.advanceFrame(55);
    assert.equal(h.mounted.session.popup, -1);
  } finally {
    h.close();
    env.restore();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-map-effect-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-map-effect-phase", async () => {
function make() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [], conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2d01001c' }] }, strings: { entries: [] } };
  return new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
}
test('original event owner returns waiting after procCamera clears the effect', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x37e74, 0xeb005bed], [0x37e80, 0xeb006393], [0x37e84, 0xe3a00001], [0x50ed8, 0xe5c3104b]])
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
});
test('completion stops painting immediately but next opcode waits one owner tick, including save/import', () => {
  const s = make(); s.enterMap(900); assert.equal(s.snapshot().wait, 'mapEffect');
  s.tick(); assert.equal(s.snapshot().mapEffect.counter, 0);
  s.tick(); const settled = s.snapshot();
  assert.equal(settled.wait, 'mapEffect'); assert.equal(settled.mapEffect, null); assert.equal(settled.titleCounter, null);
  const state = s.serialize(); assert.equal(state.mapFx.settle, true);
  const resumed = GameSession.deserialize(state, { mapsJson: { maps: [...s.mapsById.values()] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
  for (const candidate of [s, resumed]) { candidate.tick(); assert.equal(candidate.snapshot().wait, 'title'); assert.equal(candidate.snapshot().titleCounter, 23); }
});
test('settle delay is limited to pack1; unreviewed pack defaults do not change', () => {
  for (const pack of [ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack; s.mapFx = { kind: 'coverIn', counter: 0 }; s.wait = 'mapEffect';
    let pumped = 0; s.pump = () => { pumped++; }; s.progressMapFx();
    assert.equal(pumped, pack.id === 1 ? 0 : 1); assert.equal(s.snapshot().mapEffect, null);
    if (pack.id === 1) { s.progressMapFx(); assert.equal(pumped, 1); }
  }
});

test('skip emits completion once for active effects, not again after pack1 settlement', () => {
  for (const settled of [false, true]) {
    const s = make(); s.enterMap(900);
    if (settled) { s.tick(); s.tick(); }
    const before = s.drainEffects().filter(e => e.type === 'mapFxDone');
    assert.equal(before.length, settled ? 1 : 0);
    s.setSkipEvent(true); s.tick();
    const after = s.drainEffects().filter(e => e.type === 'mapFxDone');
    assert.equal(after.length, settled ? 0 : 1);
    assert.equal(before.length + after.length, 1, 'one completion per effect');
    // f273fda09 preserves the native process boundary: the newly dispatched
    // opcode-28 title wait survives this skip frame and drains on the next.
    assert.equal(s.snapshot().wait, 'title');
    assert.equal(s.snapshot().titleCounter, 23);
    assert.equal(s.snapshot().mapEffect, null);
    assert.equal(s.mapFx, null);
    s.tick();
    assert.equal(s.snapshot().wait, null);
    assert.equal(s.snapshot().titleCounter, null);
    assert.equal(s.drainEffects().filter(e => e.type === 'mapFxDone').length, 0);
  }
});

test('skip completion suppression does not change other packs', () => {
  for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
    const s = make(); s.gamePack = pack;
    s.mapFx = { kind: 'coverIn', counter: 0, settle: true }; s.wait = 'mapEffect';
    s.pump = () => { s.wait = null; s.skipping = false; };
    s.setSkipEvent(true); s.tick();
    assert.deepEqual(s.drainEffects().filter(e => e.type === 'mapFxDone'),
      [{ type: 'mapFxDone', mapId: null, via: 'skip' }]);
    assert.equal(s.mapFx, null);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-mini-popup-bitmap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-mini-popup-bitmap", async () => {
test('every production popup glyph position matches independently decoded original H2 layout', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const native = readMiniPopupTexts(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  // Declared approved differences (ROP1-B318/B319): bundled strings accept
  // exactly the APPROVED_POPUP_TEXT_OVERRIDES corrections, attributed.
  const expected = native.entries.map(e => e.text);
  for (const [i, d] of Object.entries(APPROVED_POPUP_TEXT_OVERRIDES ?? {})) {
    assert.equal(INSTRUCTION_TEXTS[Number(i)], d.corrected, `Declared popup ${i} (${d.approved}) is truthful`);
    expected[Number(i)] = d.corrected;
  }
  assert.deepEqual(INSTRUCTION_TEXTS, expected);
  for (const row of native.entries) {
    // Declared entries are laid out from the CP949 bytes of the
    // corrected string with the tool's independent byte model (never
    // skipped, never from the port's own layout function); other
    // entries use the VFS bytes.
    const declared = (APPROVED_POPUP_TEXT_OVERRIDES ?? {})[row.id];
    const servedText = INSTRUCTION_TEXTS[row.id];
    const bytes = declared ? cp949BytesOfText(servedText) : row.bytes;
    for (const y of [149, 182, 197]) {
      const expGlyphs = layoutMiniPopupBytes(bytes, 80, y, 85).glyphs.map(({ ch, x, y }) => ({ ch, x, y }));
      assert.deepEqual(layoutMiniPopupText(servedText, 80, y, 85), expGlyphs);
    }
  }
});

test('popup refuses missing original font/arrow before painting and never substitutes system text', () => {
  const ctx = { save() { assert.fail('missing art must fail before paint'); } };
  assert.equal(paintMiniPopup(ctx, { id: 0, popup: -1 }), false);
  assert.throws(() => paintMiniPopup(ctx, { id: 0, popup: 0 }), /bitmap font/);
  assert.throws(() => paintMiniPopup(ctx, { id: 0, popup: 0 }, { font: { drawGlyph() {} } }), /child4/);
});

test('popup draws integer border and original glyphs; arrow is one pixel up only on phase1 modulo6', () => {
  for (const frame of [0, 1, 2, 6, 7, 1000, 1001]) {
    const rectangles = [], glyphs = [], arrows = [], arrow = {};
    const ctx = { canvas: { width: 240, height: 400 }, globalAlpha: 1, save() {}, restore() {},
      getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }, putImageData() {},
      fillRect(...r) { rectangles.push(r); }, fillText() { assert.fail('system text is forbidden'); },
      drawImage(...args) { arrows.push(args); } };
    paintMiniPopup(ctx, { id: 4, popup: 0 }, { frame, arrow, font: { drawGlyph(ctx, ch, x, y, color) { glyphs.push({ ch, x, y, color }); } } });
    assert.deepEqual(rectangles, [[70, 137, 100, 1], [70, 256, 100, 1], [70, 138, 1, 118], [169, 138, 1, 118]]);
    assert.ok(glyphs.length > 30); assert.equal(glyphs.some(g => g.ch === ';'), false);
    assert.deepEqual(arrows, [[arrow, 158, 246 - (frame % 6 === 1 ? 1 : 0)]]);
  }
});

test('mounted popup announces missing font/arrow and arrow decode failure, not normal loading', async () => {
  const root = resolve(__TESTS_DIR, '..'), m = await loadMiniExitModules(root);
  for (const mode of ['font', 'arrow', 'decode']) {
    const env = createMiniExitDom(root); let h;
    try {
      if (mode === 'decode') globalThis.Image = class {
        set src(url) { Promise.resolve().then(() => this.onerror?.(new Error(url))); }
      };
      h = createMiniExitHost({}, m, env, 4, { beforeMount(c) {
        if (mode === 'font') c.bitmapFont = null;
        if (mode === 'decode') c.childItems = name => name === 'p/RMGC'
          ? [null, null, null, null, { url: '/synthetic-decode-failure', format: 'png' }] : [];
      } });
      const has = text => h.walk(e => e.textContent?.includes(text)).length > 0;
      if (mode === 'decode') {
        assert.equal(has('원본 팝업 화살표를 불러오지 못했습니다.'), false, 'pending image is not a load failure');
        for (let i = 0; i < 8; i++) await Promise.resolve();
      }
      h.advanceFrame(0);
      assert.equal(has(mode === 'font' ? '원본 팝업 글꼴이 없습니다.' : '원본 팝업 화살표를 불러오지 못했습니다.'), true);
    } finally { h?.close(); env.restore(); }
  }
});

test('popup CPU verifier resolves only an exact read-only framebuffer-pointer observation', () => {
  const commands = [{ read: { symbol: '_lcdG', size: 4 } },
    { call: 'DM_FillRectRGB', args: [{ indirect: { symbol: '_lcdG' } }, 0, 0, 240, 400, 56, 132, 216] }];
  const native = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {},
    calls: [{ name: 'DM_FillRectRGB', args: [0x30001000, 0, 0, 240, 400, 56, 132, 216], at_ms: 100000 }],
    observations: [{ read: commands[0].read, hex: '00100030' }, { call: 'DM_FillRectRGB', r0: 0 }] };
  verifyPopupPrimitive(native, commands);
  for (const mutate of [n => n.observations[0].hex = '00000000', n => n.observations[0].hex = '0010',
    n => n.calls[0].args[0]++, n => n.calls[0].at_ms++, n => n.observations.reverse()]) {
    const bad = structuredClone(native); mutate(bad); assert.throws(() => verifyPopupPrimitive(bad, commands));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-placed-draw-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-placed-draw-order", async () => {
/** Original ELF/asset-backed ROP1 initial node order regressions.
 * No browser or original ARM guest is executed. The 193px case below is
 * a seeded two-resource composition, not a full-route/frame parity claim.
 */

const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL))).maps;
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
const spriteDefs = spritesJson.sprites;
const map4 = maps.find((m) => m.id === 4);
const snapshot = (extra = {}) => ({ spriteMotions: {}, objPos: {}, objShow: {}, doors: [], zones: [], ...extra });
const ids = items => items.map((item) => item.resourceId);

test('original ELF uses signed original-node Y and stable equality scan', () => {
  const proof = readRoomEffectContract(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL)));
  for (const [address, word] of [
    [0x4d088, 0xe1d1c0f2], // ldrsh node Y (+2)
    [0x4d0a4, 0xe1d140f2], // ldrsh inserted node Y (+2)
    [0x4d0b0, 0xba00001d], // blt: equal nodes do not stay ahead
    [0x4d0e4, 0xda000003], // ble: scan past earlier equals
    [0x4d0f4, 0xca000007], // bgt: insert before first greater Y
    [0x4d200, 0xebffff97], // addNodes -> sort
  ]) assert.equal(proof.native.read(address, 4).readUInt32LE(), word, `ARM ${address.toString(16)}`);
});

test('map4 resource15 must paint before resource17, not file-definition order', () => {
  const layout = resolveSceneLayout(map4, snapshot());
  assert.deepEqual(ids(layout.sprites), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(ids(layout.spriteDrawOrder), [18, 13, 15, 19, 17, 14, 16]);
  assert.equal(layout.spriteDrawOrder.find((s) => s.resourceId === 17), layout.sprites[2]);
});

test('actual extracted app draw/phase owner consumes initial-Y order without new helper bindings', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL)));
  // Only the actual draw/phase functions and real resource inputs are
  // needed. No GameSession, untracked historical records, or game run.
  const childItems = (name) => {
    const record = manifest.records.find(r => r.name === name);
    assert.ok(record);
    return record.imageIds.map(id => {
      const image = manifest.images.find(im => im.id === id); assert.ok(image);
      return { url: image.src, format: image.format };
    });
  };
  const context = { sprites: loadSprites(spritesJson), childItems };
  const layout = resolveSceneLayout(map4, snapshot({ spriteMotions: { 3: 1 } }));
  const log = [], skipped = [];
  const draws = mapSpriteDraws(layout, skipped, { storedFor: () => 0 }, log, context);
  assert.deepEqual(skipped, []);
  assert.deepEqual(Array.from(log, entry => entry.resourceId), [18, 13, 15, 19, 17, 14, 16]);
  assert.deepEqual(Array.from(draws, entry => [entry.x, entry.y]), layout.spriteDrawOrder.map(item => [item.x, item.y]));
  assert.deepEqual(Array.from(log, entry => entry.rendered), Array(7).fill(0));
  const hidden = resolveSceneLayout(map4, snapshot({ objShow: { '5:2': false } }));
  const heldLog = [];
  mapSpriteDraws(hidden, [], { storedFor: () => 0 }, heldLog, context);
  assert.deepEqual(Array.from(heldLog, entry => entry.resourceId), [18, 13, 15, 19, 14, 16]);
});

test('every corpus room agrees with the independent original insertion algorithm', () => {
  for (const map of maps) {
    const layout = resolveSceneLayout(map, snapshot());
    assert.deepEqual(layout.spriteDrawOrder.map((s) => s.index), nativeInitialOrder(map.sprites ?? []), `map ${map.id}`);
    assert.deepEqual(layout.sprites.map((s) => s.index), (map.sprites ?? []).map((_, i) => i), 'local hit-test slots stay unchanged');
  }
});

test('moves change draw coordinates, never the initial ordering key', () => {
  const normal = resolveSceneLayout(map4, snapshot());
  const moved = resolveSceneLayout(map4, snapshot({ objPos: {
    '5:2': { x: 1, y: -300 }, '5:3': { x: 199, y: 300 }, '5:6': { x: 120, y: 142 },
  } }));
  assert.deepEqual(ids(moved.spriteDrawOrder), ids(normal.spriteDrawOrder));
  assert.deepEqual([moved.sprites[2].x, moved.sprites[2].y], [1, -300]);
  assert.deepEqual([moved.sprites[3].x, moved.sprites[3].y], [199, 300]);
  assert.deepEqual([moved.sprites[6].x, moved.sprites[6].y], [120, 142]);
});

test('equal-Y nodes retain original load slots even if the input subset is shuffled', () => {
  const definitions = [{ y: 100 }, { y: 100 }, { y: 50 }, { y: 100 }];
  const items = [3, 1, 0, 2].map(index => ({ index, x: 0, y: 999 - index }));
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions).map(s => s.index), [2, 0, 1, 3]);
});

test('native signed16 Y is respected for signed and raw unsigned map words', () => {
  const definitions = [{ y: 65535 }, { y: 0 }, { y: -32768 }, { y: 32768 }, { y: 32767 }];
  const items = definitions.map((_, index) => ({ index }));
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions).map(s => s.index), [2, 3, 0, 1, 4]);
});

test('NPC/character and ordinary art share one kind5 ordering and retain state/identity', () => {
  const definitions = [{ y: 210 }, { y: 80 }, { y: 210 }, { y: 160 }];
  const items = [
    { index: 0, resourceId: 16, role: 'prop', y: 1, seq: 3, visible: true },
    { index: 1, resourceId: 18, role: 'npc', y: 300, seq: 2, visible: true },
    { index: 2, resourceId: 19, role: 'npc', y: -1, seq: 1, visible: false },
    { index: 3, resourceId: 17, role: 'prop', y: 500, seq: 0, visible: true },
  ];
  const result = nativePlacedSpriteOrder(items, definitions);
  assert.deepEqual(result.map(s => s.index), [1, 3, 0, 2]);
  for (const item of result) assert.equal(item, items[item.index]);
  assert.equal(result[3].visible, false, 'ordering does not drop hidden slots or reset their phase');
});

test('motion/visibility changes do not reorder or mutate the definition/slot arrays', () => {
  const definitions = Object.freeze([Object.freeze({ y: 2 }), Object.freeze({ y: 1 })]);
  const items = Object.freeze([Object.freeze({ index: 0, seq: 7, visible: false }), Object.freeze({ index: 1, seq: 0, visible: true })]);
  assert.deepEqual(nativePlacedSpriteOrder(items, definitions), [items[1], items[0]]);
  assert.deepEqual(items.map(i => i.index), [0, 1]);
  assert.deepEqual(definitions.map(i => i.y), [2, 1]);
});

test('missing initial geometry fails openly, rather than sorting moved coordinates', () => {
  assert.throws(() => nativePlacedSpriteOrder([{ index: 4, y: 1 }], []), /original signed16 Y/);
  for (const y of [undefined, NaN, 0.5, -32769, 65536]) {
    assert.throws(() => nativePlacedSpriteOrder([{ index: 0, y: 1 }], [{ y }]), /original signed16 Y/);
  }
  assert.throws(() => nativePlacedSpriteOrder([], null), /arrays required/);
  assert.deepEqual(nativePlacedSpriteOrder([], []), []);
});

test('missing-Y synthetic hit tests retain resolved overrides and do not request draw order', () => {
  const map = { sprites: [{ resourceId: 17, eventId: 7 }] };
  const snap = snapshot({ objPos: { '5:0': { x: 20, y: 30 } } });
  const layout = resolveSceneLayout(map, snap);
  assert.deepEqual([layout.sprites[0].x, layout.sprites[0].y], [20, 30]);
  assert.deepEqual(hitTest({ x: 20, y: 30 }, snap, map, loadSprites(spritesJson)),
    { kind: 'sprite', eventId: 7, index: 0 });
  // An actual draw still fails closed: moved Y never replaces the
  // unknown native load-time Y as an invented ordering authority.
  assert.throws(() => layout.spriteDrawOrder, /original signed16 Y/);
});

test('JSON, deep equality, object keys and structured clone preserve legacy layout data', () => {
  const layout = resolveSceneLayout({ sprites: [{ resourceId: 17, eventId: 7 }] },
    snapshot({ objPos: { '5:0': { x: 20, y: 30 } } }));
  const expected = { sprites: [{ index: 0, x: 20, y: 30, seq: 0, visible: true,
    eventId: 7, resourceId: 17 }], doors: [], zones: [] };
  assert.deepEqual(Object.keys(layout), ['sprites', 'doors', 'zones']);
  assert.deepEqual(layout, expected);
  assert.equal(JSON.stringify(layout), JSON.stringify(expected));
  assert.deepEqual(structuredClone(layout), expected);
  assert.equal(Object.getOwnPropertyDescriptor(layout, 'spriteDrawOrder').enumerable, false);
  // Missing initial geometry would throw if any operation above had
  // enumerated/read the lazy render-only property.
  assert.throws(() => layout.spriteDrawOrder, /original signed16 Y/);
});

test('non-ROP1 snapshot canaries retain definition slots and serialized geometry without sorting', () => {
  const map = { sprites: [{ resourceId: 7, eventId: 1 }, { resourceId: 8, eventId: 2 }] };
  const positions = { '5:0': { x: 40, y: 200 }, '5:1': { x: 20, y: 10 } };
  for (const packId of [2, 3, 4]) {
    const layout = resolveSceneLayout(map, snapshot({ gamePack: { id: packId }, objPos: positions }));
    assert.deepEqual(ids(layout.sprites), [7, 8]);
    assert.deepEqual(layout.sprites.map(s => [s.x, s.y]), [[40, 200], [20, 10]]);
    const serialized = JSON.parse(JSON.stringify(layout));
    assert.deepEqual(Object.keys(serialized), ['sprites', 'doors', 'zones']);
    assert.deepEqual(ids(serialized.sprites), [7, 8]);
  }
});

test('render-only ordering is cached without mutating a frozen layout or local slots', () => {
  const layout = resolveSceneLayout(map4, snapshot());
  Object.freeze(layout);
  const first = layout.spriteDrawOrder;
  assert.equal(layout.spriteDrawOrder, first);
  assert.deepEqual(ids(first), [18, 13, 15, 19, 17, 14, 16]);
  assert.deepEqual(ids(layout.sprites), [16, 19, 17, 15, 14, 13, 18]);
  assert.deepEqual(Object.keys(structuredClone(layout)), ['sprites', 'doors', 'zones']);
});

function paintWords(list, images, width = 240, height = 400) {
  const out = new Uint16Array(width * height);
  for (const item of list) {
    const definition = spriteDefs.find(s => s.name === `os/_SPR_ANI_${String(item.resourceId).padStart(2, '0')}`);
    const sequence = definition.parsed.sequences[item.seq];
    assert.equal(sequence.frameCount, 1);
    const [part] = sequence.frames[0].directions[0].parts;
    const image = images.get(item.resourceId);
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const px = item.x + part.x + x, py = item.y + part.y + y + 97;
      if (px < 0 || px >= width || py < 0 || py >= height) continue;
      const p = (y * image.width + x) * 4;
      if (!image.rgba[p + 3]) continue;
      out[py * width + px] = (image.rgba[p] >> 3) << 11 | (image.rgba[p + 1] >> 2) << 5 | image.rgba[p + 2] >> 3;
    }
  }
  return out;
}

test('original asset15/17 seeded composition fixes exactly 193px; reversed-order control remains red', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const records = readAssetVfs(readPack1ApkMember(apk, 'assets/data.vfs.mp3'));
  const resource = name => records.find(r => r.hash === nameHash(name)).bytes;
  const png15 = resource('o/_IMG_ANI_15').subarray(6);
  const rgba15 = decodeVisibilityPng(png15, 'png');
  const packed17 = decodeSlatePacked(resource('o/_IMG_ANI_17').subarray(8));
  assert.deepEqual([rgba15.width, rgba15.height, packed17.width, packed17.height], [60, 87, 43, 17]);
  const images = new Map([[15, rgba15], [17, { ...packed17, rgba: packed17.data }]]);
  const layout = resolveSceneLayout(map4, snapshot({ spriteMotions: { 3: 1 } }));
  const wanted = item => item.resourceId === 15 || item.resourceId === 17;
  const original = paintWords([layout.sprites[3], layout.sprites[2]], images);
  const fixed = paintWords(layout.spriteDrawOrder.filter(wanted), images);
  const wrong = paintWords(layout.sprites.filter(wanted), images);
  assert.deepEqual(fixed, original);
  let changed = 0; const bounds = [240, 400, -1, -1];
  for (let p = 0; p < original.length; p++) if (original[p] !== wrong[p]) {
    changed++; const x = p % 240, y = Math.floor(p / 240);
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
  }
  assert.equal(changed, 193, 'negative control preserves the exact layer defect without masking');
  assert.deepEqual(bounds, [205, 253, 235, 260]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-room-title.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-room-title", async () => {
test('room title half-screen coordinates and left-name selector are pinned to original ARM', () => {
  const native = readReviewedNative(readPack1ApkMember(readFileSync('roomofprey1_64bit_v6.apk'), 'assets/guest/libroomofprey1.arm32'));
  for (const [at, word] of [[0x34c2c, 0xe584e04c], [0x34c30, 0xe584c050], [0x35f28, 0xe1a070c9],
    [0x35f9c, 0xe1a0300a], [0x35fa0, 0xe287101a], [0x35fa8, 0xe3a00001], [0x4f68c, 0xe5936010], [0x38aa8, 0xe3a02017],
    [0x35edc, 0xe3a0c0ff], [0x35ee8, 0xe3a0c005], [0x3fb44, 0x104c20c2]])
    assert.equal(native.read(at, 4).readUInt32LE(), word, at.toString(16));
});

test('native room banner has all 24 phases and is independent of map dimensions', () => {
  const ys = [153, 157, ...Array(19).fill(161), 165, 169];
  for (let counter = 1; counter <= 23; counter++) {
    const p = titleBannerPlan(counter, 99, 303, 3, true);
    assert.deepEqual(p, titleBannerPlan(counter, 640, 348, 3, true));
    assert.equal(p.bandY, ys[counter - 1]); assert.equal(p.half, 60);
    assert.equal(p.bandAlpha, [1, 23].includes(counter) ? 50 : [2, 22].includes(counter) ? 130 : 190);
    if (counter >= 3 && counter <= 21) {
      assert.deepEqual(p.decor.icon, { art: 'p/RMFL3', child: 0, x: 60, y: 163, anchor: 0x21 });
      assert.deepEqual(p.decor.line1, { x: 66, y0: 161, y1: 183 });
      assert.deepEqual(p.decor.line2, { x: 77, y0: 172, y1: 191 });
      assert.deepEqual(p.decor.text, { x: 86, y: 176 });
    } else assert.equal(p.decor, null);
  }
  assert.equal(titleBannerPlan(0, 240, 348, 3, true), null);
  assert.equal(titleBannerPlan(10, 240, 348, 3).bandY, 309, 'other callers keep legacy policy');
});

test('only room-banner name drops floor; save/title notifications retain existing names', () => {
  const context = createRop1HostContext({ GAME_PACK: { id: 1 } });
  context.maps = new Map([[17, { floor: '3층', name: '액자의방' }]]);
  assert.equal(context.mapTitleText(17), '3층 액자의방');
  assert.equal(context.mapTitleText(17, { roomBanner: true }), '액자의방');
  assert.equal(context.mapTitleText(999, { roomBanner: true }), null);
});

test('CPU title oracle starts original opcode and never writes native counters/geometry', () => {
  const commands = roomTitleCommands();
  assert.equal(commands.filter(c => c.call === 'EventMgr_onFunctions').length, TITLE_MAPS.length);
  assert.ok(commands.filter(c => c.call === 'EventMgr_onFunctions').every(c => JSON.stringify(c.args) === '[28,0]'));
  assert.equal(commands.filter(c => c.frame).length, 24 * TITLE_MAPS.length);
  assert.equal(commands.filter(c => c.call === 'EvetMgr_drawMapTitle').length, 24 * TITLE_MAPS.length);
  assert.ok(commands.every(c => !c.write));
});

test('actual native title painter uses fading odd-width floor art, RGB font colors and left anchor', async () => {
  const env = createSoftwareCanvas(process.cwd());
  try {
    for (const width of [22, 25, 26]) for (const counter of [21, 20, 19, 4, 3]) {
      const canvas = env.createCanvas(240, 400), badge = env.createCanvas(width, 16);
      badge.getContext('2d').fillStyle = '#fff'; badge.getContext('2d').fillRect(0, 0, width, 16);
      const renderer = new Renderer(canvas), glyphs = [];
      renderer.setFont({ drawLine(ctx, text, x, y, opts) { glyphs.push({ text, x, y, color: opts.color, alpha: ctx.globalAlpha }); } });
      await renderer.render({ screen: 'scene', map: null, overlay: { opacity: 1, color: 'rgb(112,80,144)' },
        title: { counter, nativeRgb565: true, showW: 240, showBottom: 348, floor: 3, text: 'X', badgeImage: badge } });
      // Approved ROP1-B155 (S04-V01): the APK double-halves the width
      // (GM_CalcAnchorR 0x3fb44 + GM_CalcAnchor 0x3fabc), putting odd-width
      // badges one pixel right; the port right-anchors every badge at x=60.
      // Approved ROP1-B268 (S04-01): native badge fades to a/255 and left divider to round(163*a/255).
      const left = 60 - width, context = canvas.getContext('2d');
      const intensity = [3, 21].includes(counter) ? 50 : [4, 20].includes(counter) ? 150 : 255;
      const bg = [...context.getImageData(left - 1, 163, 1, 1).data];
      const badgePx = [...context.getImageData(left, 163, 1, 1).data];
      assert.deepEqual(bg, [24, 20, 32, 255], 'pixel left of badge is the overlay background');
      assert.deepEqual(badgePx, intensity === 255 ? [255, 255, 255, 255] : bg.map((c, i) => i === 3 ? 255 : Math.round(c + (255 - c) * intensity / 255)), 'badge blends the overlay background by exactly intensity/255');
      assert.deepEqual(glyphs, [{ text: 'X', x: 86, y: 176, color: `rgb(${intensity},${intensity},${intensity})`, alpha: 1 }]);
      const gray = Math.round(163 * intensity / 255);
      assert.deepEqual([...context.getImageData(66, 161, 1, 1).data], [gray, gray, gray, 255]);
    }
  } finally { env.restore(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s01-01-b141-sprite-hide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s01-01-b141-sprite-hide", async () => {
/**
 * Approved ROP1-B141 (S01-01, round 16): eight shipped Map 4 / Map 14 opcode-33
 * kind-4 hide commands address animated sprites (kind 5) instead of unused
 * _cEvtObj door slots (kind 4), while Packs 2-6 stay native. Map 7 F22@39's
 * opcode-33 kind-4 show is corrected by Approved ROP1-B247 (S03-01) to
 * animated sprite 0 (kind 5).
 *
 * Native evidence in libroomofprey1.arm32 and assets/data.vfs.mp3:
 * - EventMgr_setObjScript 0x384ac (opcode 33 arm at 0x384d4..0x3850c):
 *     0x384e0: mov r2, #3             (reads 3 operand bytes via Token_get 0x5e338)
 *     0x384f0: ldrb r2, [r4, #2]      (visible byte)
 *     0x384f4: ldrb r1, [r4, #1]      (index)
 *     0x384f8: ldrb r0, [r4]          (kind)
 *     0x384fc..0x38504: r2 = (r2 == 1 ? 1 : 0)
 *     0x3850c: b 0x5a5d4              (tail branch to Objects_setShow)
 * - Objects_setShow 0x5a5d4:
 *     0x5a5d8..0x5a5e4: sub r0, r0, #1; cmp r0, #5; addls pc, pc, r0, lsl #2
 *     0x5a5f8 -> 0x5a664..0x5a678 (kind=4): stride 0x28, GOT+0x1ec -> _cEvtObj
 *       (0x8f9ac, 30 door slots), strb r2, [r1, #0x10] at 0x5a674.
 *     0x5a5fc -> 0x5a67c..0x5a690 (kind=5): stride 0x2c, GOT+0xa48 -> _cAniObj
 *       (0x9099c, 30 animated-sprite slots), strb r2, [r1, #0x10] at 0x5a68c.
 *     0x5a600 -> 0x5a604..0x5a618 (kind=6): stride 0x28, GOT+0x5f8 -> _cEvtZone
 *       (0x8fe5c, 30 zone slots), strb r2, [r1, #0x10] at 0x5a614.
 * - drawAniObj 0x3a21c (0x3a23c: ldrb r4, [r3, #0x10]; 0x3a244: cmp r4, #0;
 *   0x3a248: beq 0x3a328) and Cursor_CheckObject 0x30510 (door loop stops at
 *   map+0x17 at 0x30638; sprite loop tests ldrb r3, [r6, #0x10] == 0 at
 *   0x306c4..0x306d4) read _cAniObj+0x10, initialized to 1 by loadEvtObj 0x3a744.
 * - Nine shipped opcode-33 kind-4 sites across all 71 maps:
 *   - Map 4 (mf/_FILE_M_04, VFS 0x2973f, 1 door, 7 sprites):
 *       0x29939 (F0@0,   rec+0x1fa): 21 04 05 00 -> 33(4, 5, 0) [live]
 *       0x29976 (F3@0,   rec+0x237): 21 04 04 00 -> 33(4, 4, 0) [proved safe]
 *       0x2997a (F3@4,   rec+0x23b): 21 04 01 00 -> 33(4, 1, 0) [proved safe]
 *       0x29984 (F4@0,   rec+0x245): 21 04 04 00 -> 33(4, 4, 0) [proved safe]
 *       0x29988 (F4@4,   rec+0x249): 21 04 01 00 -> 33(4, 1, 0) [proved safe]
 *       0x29a69 (F17@18, rec+0x32a): 21 04 04 00 -> 33(4, 4, 0) [live]
 *   - Map 7 (mf/_FILE_M_07, VFS 0x2c9ea, 6 doors):
 *       0x2cce3 (F22@39, rec+0x2f9): 21 04 00 01 -> 33(4, 0, 1) [corrected by Approved ROP1-B247 to kind 5]
 *   - Map 14 (mf/_FILE_M_14, VFS 0x42753, 0 doors, 1 sprite):
 *       0x427f8 (F0@0,   rec+0x0a5): 21 04 00 00 -> 33(4, 0, 0) [live]
 *       0x428b2 (F11@22, rec+0x15f): 21 04 00 00 -> 33(4, 0, 0) [live]
 */

function readZipEntry(zipBytes, entryName) {
  let eocd = -1;
  for (let i = zipBytes.length - 22; i >= Math.max(0, zipBytes.length - 65558); i--) {
    if (zipBytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD present');
  const cdCount = zipBytes.readUInt16LE(eocd + 10);
  let ptr = zipBytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(zipBytes.readUInt32LE(ptr), 0x02014b50);
    const method = zipBytes.readUInt16LE(ptr + 10);
    const compSize = zipBytes.readUInt32LE(ptr + 20);
    const nameLen = zipBytes.readUInt16LE(ptr + 28);
    const extraLen = zipBytes.readUInt16LE(ptr + 30);
    const commentLen = zipBytes.readUInt16LE(ptr + 32);
    const localOffset = zipBytes.readUInt32LE(ptr + 42);
    const name = zipBytes.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    if (name === entryName) {
      assert.equal(zipBytes.readUInt32LE(localOffset), 0x04034b50);
      const localNameLen = zipBytes.readUInt16LE(localOffset + 26);
      const localExtraLen = zipBytes.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = zipBytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) return inflateRawSync(raw);
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`Missing ZIP entry ${entryName}`);
}

function createElfReader(elf) {
  assert.equal(elf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = elf.readUInt32LE(28);
  const phentsize = elf.readUInt16LE(42);
  const phnum = elf.readUInt16LE(44);
  const segments = [];
  for (let i = 0; i < phnum; i++) {
    const base = phoff + i * phentsize;
    if (elf.readUInt32LE(base) === 1) {
      segments.push({
        offset: elf.readUInt32LE(base + 4),
        vaddr: elf.readUInt32LE(base + 8),
        filesz: elf.readUInt32LE(base + 16),
        flags: elf.readUInt32LE(base + 24),
      });
    }
  }
  const word = (va) => {
    for (const seg of segments) {
      if (va >= seg.vaddr && va + 4 <= seg.vaddr + seg.filesz) {
        return elf.readUInt32LE(seg.offset + (va - seg.vaddr));
      }
    }
    throw new Error(`Unmapped VA 0x${va.toString(16)}`);
  };
  return { word, segments };
}

function branchTarget(va, insnWord) {
  return va + 8 + ((insnWord << 8) >> 8) * 4;
}

function createSoftwareFramebuffer(width = 240, height = 400) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const parseRgb = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(String(style));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  let clip = { x0: 0, y0: 0, x1: width, y1: height };
  let pendingRect = null;
  const stack = [];
  const ctx = {
    canvas: null,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    save() {
      stack.push({ clip: { ...clip }, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha });
    },
    restore() {
      const prev = stack.pop();
      if (prev) {
        clip = prev.clip;
        this.fillStyle = prev.fillStyle;
        this.globalAlpha = prev.globalAlpha;
      }
    },
    beginPath() { pendingRect = null; },
    rect(x, y, w, h) { pendingRect = { x0: x, y0: y, x1: x + w, y1: y + h }; },
    clip() {
      if (!pendingRect) return;
      clip = {
        x0: Math.max(clip.x0, pendingRect.x0),
        y0: Math.max(clip.y0, pendingRect.y0),
        x1: Math.min(clip.x1, pendingRect.x1),
        y1: Math.min(clip.y1, pendingRect.y1),
      };
    },
    fillRect(x, y, w, h) {
      const [r, g, b] = parseRgb(this.fillStyle);
      const x0 = Math.max(clip.x0, Math.round(x));
      const y0 = Math.max(clip.y0, Math.round(y));
      const x1 = Math.min(clip.x1, Math.round(x + w));
      const y1 = Math.min(clip.y1, Math.round(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const at = (py * width + px) * 4;
          pixels[at] = r;
          pixels[at + 1] = g;
          pixels[at + 2] = b;
          pixels[at + 3] = 255;
        }
      }
    },
    strokeRect() {},
    drawImage(...args) {
      const img = args[0];
      if (!img?.rgba) return;
      let sx0 = 0;
      let sy0 = 0;
      let sw = img.width;
      let sh = img.height;
      let dstX = args[1];
      let dstY = args[2];
      let dstW = img.width;
      let dstH = img.height;
      if (args.length === 5) {
        dstW = args[3];
        dstH = args[4];
      } else if (args.length === 9) {
        sx0 = Math.round(args[1]);
        sy0 = Math.round(args[2]);
        sw = Math.round(args[3]);
        sh = Math.round(args[4]);
        dstX = args[5];
        dstY = args[6];
        dstW = args[7];
        dstH = args[8];
      }
      const ox = Math.round(dstX);
      const oy = Math.round(dstY);
      const wClip = Math.min(Math.round(dstW), sw);
      const hClip = Math.min(Math.round(dstH), sh);
      const x0 = Math.max(clip.x0, ox);
      const y0 = Math.max(clip.y0, oy);
      const x1 = Math.min(clip.x1, ox + wClip);
      const y1 = Math.min(clip.y1, oy + hClip);
      for (let py = y0; py < y1; py++) {
        const sy = sy0 + (py - oy);
        if (sy < 0 || sy >= img.height) continue;
        for (let px = x0; px < x1; px++) {
          const sx = sx0 + (px - ox);
          if (sx < 0 || sx >= img.width) continue;
          const si = (sy * img.width + sx) * 4;
          if (img.rgba[si + 3] === 0) continue;
          const di = (py * width + px) * 4;
          pixels[di] = img.rgba[si];
          pixels[di + 1] = img.rgba[si + 1];
          pixels[di + 2] = img.rgba[si + 2];
          pixels[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) {
        const srcRow = (y + row) * width * 4 + x * 4;
        data.set(pixels.subarray(srcRow, srcRow + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) {
        const dstRow = (y + row) * width * 4 + x * 4;
        pixels.set(
          image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          dstRow,
        );
      }
    },
  };
  const canvas = { width, height, getContext: () => ctx };
  ctx.canvas = canvas;
  return {
    canvas,
    pixels,
    countColor(r, g, b) {
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b && pixels[i + 3] === 255) {
          count += 1;
        }
      }
      return count;
    },
  };
}

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const catalogsJson = JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const linkedTextJson = JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8'));

function makeProductionRoomHost(gamePack = ROP1_PACK) {
  const manifest = loadManifest(manifestJson);
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const catalogs = loadCatalogs(catalogsJson);

  const imageDimensions = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (imageDimensions[initialId] === undefined && imageDimensions[rule.raw] !== undefined) {
      imageDimensions[initialId] = { ...imageDimensions[rule.raw] };
    }
  }

  const rng = createPack1NativeRandom();
  const session = new GameSession({
    mapsJson,
    spritesJson,
    catalogsJson,
    linkedTextJson,
    imageDimensions,
    gamePack,
    nativeRandom: rng,
  });

  const c = createRop1HostContext({
    GAME_PACK: gamePack,
    INSPECT: false,
    session,
    maps,
    sprites,
    manifest,
    catalogs,
    imageDimensions,
    iconItems: [],
    gameFrame: 0,
    pageIndex: 0,
    revealShown: 0,
    choiceOwner: null,
    mg: null,
    pagesCache: { textbox: null, nativeTextboxRetired: false, nativeRawOffset: 0, nativePagePending: false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    timerRun: { running: false, remainingMs: 0, expiredWhilePaused: false },
    syncChoiceOwner: () => null,
    acquireModelForPopup: () => null,
    popupForSnapshot: () => null,
    timerRemainingMs: () => 0,
    getProfileName: () => null,
    roomFloorForMap: () => null,
    mapTitleText: () => '',
  });
  c.placedSprites = c.createPlacedSpriteTracker();

  const fb = createSoftwareFramebuffer(240, 400);
  const renderer = new Renderer(fb.canvas);
  const dimsByUrl = new Map(
    manifestJson.images.map((img) => [
      manifest.imageById.get(img.id).src,
      { w: img.width, h: img.height },
    ]),
  );
  const urlColorByRecord = new Map();
  const markAtlas = (recordName, rgb) => {
    for (const id of manifest.recordByName.get(recordName)?.imageIds ?? []) {
      urlColorByRecord.set(manifest.imageById.get(id).src, [...rgb, 255]);
    }
  };
  // Distinct non-black opaque colors for the target sprite atlases and room backgrounds.
  markAtlas('o/_IMG_ANI_13', [30, 210, 90]);   // Map 4 sprite 5 (wedged box)
  markAtlas('o/_IMG_ANI_14', [230, 140, 20]);  // Map 4 sprite 4 (cutter pickup)
  markAtlas('o/_IMG_ANI_19', [60, 150, 240]);  // Map 4 sprite 1 (cut portrait)
  markAtlas('o/_IMG_ANI_38', [210, 50, 200]);  // Map 14 sprite 0 (pickup)
  markAtlas('mt/_IMG_M_04', [20, 20, 20]);
  markAtlas('mt/_IMG_M_14', [24, 24, 24]);

  const cachedImages = new Map();
  renderer.loadImage = async (url) => {
    if (cachedImages.has(url)) return cachedImages.get(url);
    const dims = dimsByUrl.get(url);
    assert.ok(dims, `known manifest asset ${url}`);
    const rgba = new Uint8ClampedArray(dims.w * dims.h * 4);
    const fill = urlColorByRecord.get(url) ?? [0, 0, 0, 0];
    for (let i = 0; i < rgba.length; i += 4) rgba.set(fill, i);
    const img = {
      width: dims.w,
      height: dims.h,
      rgba,
      getContext: () => ({ getImageData: () => ({ width: dims.w, height: dims.h, data: rgba }) }),
    };
    cachedImages.set(url, img);
    return img;
  };

  return { session, maps, sprites, catalogs, imageDimensions, c, renderer, fb };
}

function advanceOneWait(session) {
  const snap = session.snapshot();
  if (snap.status !== 'waiting' || snap.wait === 'select') return false;
  if (snap.wait === 'dialogue') session.advanceDialogue();
  else if (snap.wait === 'popup') session.dismissPopup();
  else if (snap.wait === 'title') {
    for (let i = 0; i < 24; i++) session.didRender();
    session.tick();
  } else if (snap.wait === 'animation') {
    const sp = snap.effectSprite;
    if (sp !== null && sp.counter >= sp.frameCount) session.tick();
    else session.didRender();
  } else {
    session.tick();
    session.didRender();
  }
  return true;
}

function driveUntilIdleOrSelect(session, limit = 50000) {
  for (let steps = 0; steps < limit; steps++) {
    const snap = session.snapshot();
    if (snap.status !== 'waiting' || snap.wait === 'select') return snap;
    advanceOneWait(session);
  }
  throw new Error('driveUntilIdleOrSelect exceeded step limit');
}

function stepDownEdge(host) {
  const snap = host.session.snapshot();
  const dims = host.imageDimensions[ host.maps.get(snap.mapId).imageId ];
  host.session.setCursorPos(dims.w >> 1, dims.h - 10);
  const res = tryRoomEdge(host.session);
  assert.equal(res.edge, 2);
  assert.equal(res.dispatched, true);
  return driveUntilIdleOrSelect(host.session);
}

function executeEarnedStep(host, step) {
  const { session, maps, sprites, catalogs } = host;
  const snap = session.snapshot();
  assert.equal(snap.mapId, step.mapId, `step ${step.n} expected map ${step.mapId}`);
  const mapRecord = maps.get(snap.mapId);
  const act = step.action;
  if (act.combine) {
    const slotA = snap.inventory.indexOf(act.combine[0]);
    const slotB = snap.inventory.indexOf(act.combine[1]);
    combineItems(session, catalogs, slotA, slotB);
  } else if (act.disassemble !== undefined) {
    const slot = snap.inventory.indexOf(act.disassemble);
    disassembleItem(session, catalogs, slot);
  } else if (act.transfer) {
    const slot = snap.inventory.indexOf(act.transfer.item);
    transferItemTo(session, snap, catalogs, slot, act.transfer.row);
  } else if (act.edge !== undefined) {
    assert.equal(act.edge, 2);
    return stepDownEdge(host);
  } else if (act.use !== undefined && act.transferRow !== undefined) {
    const slot = snap.inventory.indexOf(act.use);
    transferItemTo(session, snap, catalogs, slot, act.transferRow);
    const afterSnap = session.snapshot();
    // Approved ROP1-B342 (S05-03): the route point (118.8,146.3) is already corrected in the shared route data for the icon rect; use it directly.
    const hit = hitTest(step.world, afterSnap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} transferred hit`);
    useTransferredItemOn(session, hit.eventId);
  } else if (act.use !== undefined && act.transferred) {
    const hit = hitTest(step.world, snap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} transferred hit`);
    useTransferredItemOn(session, hit.eventId);
  } else if (act.use !== undefined) {
    const slot = snap.inventory.indexOf(act.use);
    const hit = hitTest(step.world, snap, mapRecord, sprites);
    assert.equal(hit?.eventId, step.eventId, `step ${step.n} use hit`);
    useItemOn(session, slot, hit.eventId);
  } else if (act.inspect !== undefined) {
    const res = inspectAt(session, step.world, snap, mapRecord, sprites);
    assert.equal(res.hit?.eventId, step.eventId, `step ${step.n} inspect hit`);
  } else {
    throw new Error(`Unhandled route step ${step.n}`);
  }
  return driveUntilIdleOrSelect(session);
}

function getEventBit(snap, bit) {
  return ((snap.switches.events[bit >> 3] ?? 0) >>> (bit & 7)) & 1;
}

test('ROP1-B141 (S01-01): ELF and raw data.vfs.mp3 pin opcode-33 Objects_setShow tables, draw/hit-test gates, and all nine kind-4 sites', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const vfs = readZipEntry(apk, 'assets/data.vfs.mp3');
  const { word } = createElfReader(guest);

  // EventMgr_setObjScript 0x384ac -> opcode 33 arm at 0x384d4..0x3850c.
  assert.equal(word(0x384e0), 0xe3a02003, '0x384e0: mov r2, #3 (3 operand bytes)');
  assert.equal(branchTarget(0x384ec, word(0x384ec)), 0x5e338, '0x384ec: bl Token_get');
  assert.equal(word(0x384f0), 0xe5d42002, '0x384f0: ldrb r2, [r4, #2] (visible)');
  assert.equal(word(0x384f4), 0xe5d41001, '0x384f4: ldrb r1, [r4, #1] (index)');
  assert.equal(word(0x384f8), 0xe5d40000, '0x384f8: ldrb r0, [r4] (kind)');
  assert.equal(word(0x384fc), 0xe3520001, '0x384fc: cmp r2, #1');
  assert.equal(word(0x38500), 0x13a02000, '0x38500: movne r2, #0');
  assert.equal(word(0x38504), 0x03a02001, '0x38504: moveq r2, #1');
  assert.equal(branchTarget(0x3850c, word(0x3850c)), 0x5a5d4, '0x3850c: tail branch to Objects_setShow');

  // Objects_setShow 0x5a5d4: kind 1..6 dispatch writing [elem + 0x10].
  const gotBase = 0x5a5dc + 8 + word(0x5a694);
  assert.equal(gotBase, 0x766b0);
  assert.equal(word(0x5a5d8), 0xe2400001, '0x5a5d8: sub r0, r0, #1');
  assert.equal(word(0x5a5e0), 0xe3500005, '0x5a5e0: cmp r0, #5');
  assert.equal(word(0x5a5e4), 0x908ff100, '0x5a5e4: addls pc, pc, r0, lsl #2');
  assert.equal(branchTarget(0x5a5f8, word(0x5a5f8)), 0x5a664, 'kind=4 jump -> 0x5a664 (_cEvtObj)');
  assert.equal(branchTarget(0x5a5fc, word(0x5a5fc)), 0x5a67c, 'kind=5 jump -> 0x5a67c (_cAniObj)');
  assert.equal(branchTarget(0x5a600, word(0x5a600)), 0x5a604, 'kind=6 jump -> 0x5a604 (_cEvtZone)');
  assert.equal(word(0x5a66c), 0xe3a00028, 'kind=4 stride 0x28 (40)');
  assert.equal(word(0x5a674), 0xe5c12010, 'kind=4 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a6a8)), 0x8f9ac, 'GOT+0x1ec -> _cEvtObj 0x8f9ac');
  assert.equal(word(0x5a684), 0xe3a0002c, 'kind=5 stride 0x2c (44)');
  assert.equal(word(0x5a68c), 0xe5c12010, 'kind=5 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a6ac)), 0x9099c, 'GOT+0xa48 -> _cAniObj 0x9099c');
  assert.equal(word(0x5a60c), 0xe3a00028, 'kind=6 stride 0x28 (40)');
  assert.equal(word(0x5a614), 0xe5c12010, 'kind=6 strb r2, [r1, #0x10]');
  assert.equal(word(gotBase + word(0x5a698)), 0x8fe5c, 'GOT+0x5f8 -> _cEvtZone 0x8fe5c');

  // drawAniObj 0x3a21c, Cursor_CheckObject 0x30510, and loadEvtObj 0x3a470 gates on +0x10.
  assert.equal(word(0x3a23c), 0xe5d34010, 'drawAniObj 0x3a23c: ldrb r4, [r3, #0x10]');
  assert.equal(word(0x3a244), 0xe3540000, 'drawAniObj 0x3a244: cmp r4, #0');
  assert.equal(branchTarget(0x3a248, word(0x3a248)), 0x3a328, 'drawAniObj 0x3a248: beq skip draw');
  assert.equal(word(0x30638), 0xe1d321d7, 'Cursor_CheckObject 0x30638: ldrsb r2, [r3, #0x17] (door count)');
  assert.equal(word(0x306c4), 0xe5d63010, 'Cursor_CheckObject 0x306c4: ldrb r3, [r6, #0x10]');
  assert.equal(branchTarget(0x306d4, word(0x306d4)), 0x30670, 'Cursor_CheckObject 0x306d4: beq next sprite');
  assert.equal(word(0x3a508), 0xe547100c, 'loadEvtObj 0x3a508: strb #1, [door+0x1c, #-0xc] (+0x10 := 1)');
  assert.equal(word(0x3a744), 0xe5461014, 'loadEvtObj 0x3a744: strb #1, [sprite+0x24, #-0x14] (+0x10 := 1)');

  // Raw VFS door/sprite counts and all nine opcode-33 kind-4 byte sequences.
  assert.equal(vfs[0x2973f + 0x10], 1, 'mf/_FILE_M_04 door count = 1');
  assert.equal(vfs[0x2973f + 0x1f], 7, 'mf/_FILE_M_04 placed sprite count = 7');
  assert.equal(vfs[0x2c9ea + 0x0e], 6, 'mf/_FILE_M_07 door count = 6');
  assert.equal(vfs[0x42753 + 0x0f], 0, 'mf/_FILE_M_14 door count = 0');
  assert.equal(vfs[0x42753 + 0x12], 1, 'mf/_FILE_M_14 placed sprite count = 1');

  const expectedRawKind4Sites = [
    [0x2973f, 0x29939, 0x1fa, '21040500'],
    [0x2973f, 0x29976, 0x237, '21040400'],
    [0x2973f, 0x2997a, 0x23b, '21040100'],
    [0x2973f, 0x29984, 0x245, '21040400'],
    [0x2973f, 0x29988, 0x249, '21040100'],
    [0x2973f, 0x29a69, 0x32a, '21040400'],
    [0x2c9ea, 0x2cce3, 0x2f9, '21040001'],
    [0x42753, 0x427f8, 0x0a5, '21040000'],
    [0x42753, 0x428b2, 0x15f, '21040000'],
  ];
  for (const [recBase, vfsOff, relOff, hex] of expectedRawKind4Sites) {
    assert.equal(vfsOff - recBase, relOff);
    assert.equal(vfs.subarray(vfsOff, vfsOff + 4).toString('hex'), hex);
  }

  // Whole-corpus opcode-33 histogram across all 71 shipped maps: { 4: 9, 5: 1, 6: 67 }.
  const kindHist = {};
  const decodedKind4Sites = [];
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 33) {
          const k = ins.operands[0];
          kindHist[k] = (kindHist[k] ?? 0) + 1;
          if (k === 4) {
            decodedKind4Sites.push([map.id, ch.id, ins.offset, ...ins.operands]);
          }
        }
      }
    }
  }
  assert.deepEqual(kindHist, { 4: 9, 5: 1, 6: 67 });
  assert.deepEqual(decodedKind4Sites, [
    [4, 0, 0, 4, 5, 0],
    [4, 3, 0, 4, 4, 0],
    [4, 3, 4, 4, 1, 0],
    [4, 4, 0, 4, 4, 0],
    [4, 4, 4, 4, 1, 0],
    [4, 17, 18, 4, 4, 0],
    [7, 22, 39, 4, 0, 1],
    [14, 0, 0, 4, 0, 0],
    [14, 11, 22, 4, 0, 0],
  ]);
});

test('ROP1-B141 (S01-01): machine-checked safety proof that Map 4 F3 and F4 can never run before F17 pickup of item 13', () => {
  const apk = readFileSync(new URL('../roomofprey1_64bit_v6.apk', __TESTS_URL));
  const guest = readZipEntry(apk, 'assets/guest/libroomofprey1.arm32');
  const { word, segments } = createElfReader(guest);

  // 1. EventMgr_onCondDefaultSw 0x386d8 calls getSwitchEvent 0x3b858 at 0x38710 directly on each non-255 operand.
  assert.equal(branchTarget(0x386f8, word(0x386f8)), 0x5e338, 'onCondDefaultSw 0x386f8 -> Token_get');
  assert.equal(branchTarget(0x38710, word(0x38710)), 0x3b858, 'onCondDefaultSw 0x38710 -> getSwitchEvent');
  const map4 = mapsJson.maps.find((m) => m.id === 4);
  const map4C0 = parseConditionChunk(Buffer.from(map4.conditions.chunks[0].hex, 'hex'), map4.functions.chunks.length);
  const entryBranches = map4C0[0].branches;
  // Branch 0 -> F0 (bit 38), Branch 1 -> F1 (bit 37), Branch 2 -> F2 (bit 26), Branch 3 -> F3 (bit 25), Branch 4 -> F4 (bit 28).
  assert.deepEqual(entryBranches[0].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 38], ['func', 0, undefined]]);
  assert.deepEqual(entryBranches[1].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 37], ['cond', 1, 3], ['func', 1, undefined]]);
  assert.deepEqual(entryBranches[2].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 26], ['func', 2, undefined]]);
  assert.deepEqual(entryBranches[3].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 25], ['func', 3, undefined]]);
  assert.deepEqual(entryBranches[4].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 28], ['func', 4, undefined]]);

  // 2. Scan the executable PT_LOAD segment for all direct ARM b/bl callers of setSwitchEvent (0x3b884)
  // and Item_insertItem (0x4a3b8).
  const execSeg = segments.find((s) => (s.flags & 1) !== 0);
  const setSwitchEventCallers = [];
  const insertItemCallers = [];
  for (let va = execSeg.vaddr; va + 4 <= execSeg.vaddr + execSeg.filesz; va += 4) {
    const insn = word(va);
    const top = (insn >>> 24) & 0x0f;
    if (top === 0x0a || top === 0x0b) {
      const target = branchTarget(va, insn);
      if (target === 0x3b884) setSwitchEventCallers.push(va);
      if (target === 0x4a3b8) insertItemCallers.push(va);
    }
  }
  // Only EventMgr_setSwitch (0x381ac, op 55), GameFrame_drawTimer (0x3d628, bit 110),
  // GameOver_initGame (0x3e29c..0x3e36c, clearing >=70), and MiniGame_ExitMiniGame (0x54264, bits 104..109).
  assert.deepEqual(setSwitchEventCallers, [0x381ac, 0x3d628, 0x3e29c, 0x3e31c, 0x3e328, 0x3e36c, 0x54264]);
  // Only EventMgr_increaseItem (0x36514, ops 23/24), processItemMerge (0x4b5ac), processItemDisAsm (0x4b6e0).
  assert.deepEqual(insertItemCallers, [0x36514, 0x4b5ac, 0x4b6e0]);

  // 3. Whole-corpus scan of event-bit writes to 25/28 and item grants for 0/13/14/15.
  const bit25Setters = [];
  const bit28Setters = [];
  const itemGrants = { 0: [], 13: [], 14: [], 15: [] };
  for (const map of mapsJson.maps) {
    for (const ch of map.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 55) {
          const val = (ins.operands[1] << 24) >> 24;
          if (val === 1 && ins.operands[0] === 25) bit25Setters.push(`${map.id}:F${ch.id}@${ins.offset}`);
          if (val === 1 && ins.operands[0] === 28) bit28Setters.push(`${map.id}:F${ch.id}@${ins.offset}`);
        }
        assert.notEqual(ins.opcode, 24, 'opcode 24 absent across all 71 maps');
        if (ins.opcode === 23 && ins.operands[0] <= 99) {
          const id = ins.operands[0];
          if (Object.hasOwn(itemGrants, id)) itemGrants[id].push(`${map.id}:F${ch.id}@${ins.offset}`);
        }
      }
    }
  }
  assert.deepEqual(bit28Setters, ['4:F18@68', '4:F19@70']);
  assert.deepEqual(bit25Setters, ['4:F31@124']);
  assert.deepEqual(itemGrants[15], [], 'item 15 has zero script op23 grants');
  assert.deepEqual(itemGrants[14], ['4:F18@63', '4:F19@65']);
  assert.deepEqual(itemGrants[13], ['0:F25@25', '0:F26@25', '4:F17@16']);
  assert.deepEqual(itemGrants[0], ['0:F22@87', '0:F29@49']);

  // 4. Catalog merge (i/RDI2) and disassemble (i/RDI3) outputs for items 0, 13, 14, 15.
  //    Zero merges produce 0, 13, or 15; the sole merge row naming result 14 requires inputs 15 + 16,
  //    while 15 comes solely from disassembling disAsmIdx-0 item 14, so {14, 15} can only enter via F18/F19.
  const mixRows = catalogsJson.groups['2'].rows;
  const disRows = catalogsJson.groups['3'].rows;
  assert.deepEqual(mixRows.filter((r) => [0, 13, 15].includes(r.result)), []);
  assert.deepEqual(
    mixRows.filter((r) => r.result === 14).map((r) => [r.in0, r.in1, r.result]),
    [[15, 16, 14]],
  );
  assert.deepEqual(
    disRows
      .filter((r) => [r.slot0, r.slot1, r.raw2].some((v) => [0, 13, 14, 15].includes(v)))
      .map((r) => [r.id, r.slot0, r.slot1, r.raw2]),
    [[0, 15, 16, -1]],
    'item 15 comes solely from disassembling disAsmIdx-0 item 14 (row 0)',
  );
  assert.deepEqual(
    catalogsJson.groups['0'].rows.filter((r) => r.disAsmIdx === 0).map((r) => r.id),
    [14],
    'item 14 is the sole item referencing disAsmIdx 0',
  );

  // 5. Map 4 C8 -> F18/F19 require C14(13) and remove item 13; Map 4 C16 -> F31 requires C14(15).
  const map4C8 = parseConditionChunk(Buffer.from(map4.conditions.chunks[8].hex, 'hex'), map4.functions.chunks.length);
  for (const br of map4C8[0].branches.slice(0, 2)) {
    assert.ok(br.some((n) => n.kind === 'cond' && n.code === 14 && n.operands[0] === 13));
  }
  const map4C16 = parseConditionChunk(Buffer.from(map4.conditions.chunks[16].hex, 'hex'), map4.functions.chunks.length);
  assert.ok(map4C16[0].branches[4].some((n) => n.kind === 'cond' && n.code === 14 && n.operands[0] === 15));

  // 6. Map 0 item 13 cannot leave {0, 105, 106, 110} to reach Map 4:
  //    Map 0's op25 transitions are F3@2->105 (prologue 105->106->0), F4@3->1, and F28@21->110;
  //    Map 110 C0 gates F0 (0@90->21) on bit 127 (set solely at 21:F27@25) and otherwise runs F1@85 op18(3);
  //    thus from startNewGame (bit 127 == 0) the sole exit out of {0, 105, 106, 110} is Map 0 F4@3 -> Map 1
  //    (requires bit 4, set only in F5@29 with C11(1,2,3)+C14(0)), and both item-0/bit-3 producers (F22, F29)
  //    execute op12(13) removing item 13 while C13 branch 3 shadows F25/F26.
  const exitsFrom = (id) => {
    const m = mapsJson.maps.find((x) => x.id === id);
    const out = [];
    for (const ch of m.functions.chunks) {
      for (const ins of decodeFunctionChunk(Buffer.from(ch.hex, 'hex'))) {
        if (ins.opcode === 25) out.push(`${ch.id}@${ins.offset}->${ins.operands[0]}`);
      }
    }
    return out;
  };
  assert.deepEqual(exitsFrom(0), ['3@2->105', '4@3->1', '28@21->110']);
  assert.deepEqual(exitsFrom(105), ['0@98->106', '1@88->106']);
  assert.deepEqual(exitsFrom(106), ['0@198->0', '1@152->0']);
  assert.deepEqual(exitsFrom(110), ['0@90->21']);
  const map110 = mapsJson.maps.find((m) => m.id === 110);
  const map110C0 = parseConditionChunk(Buffer.from(map110.conditions.chunks[0].hex, 'hex'), map110.functions.chunks.length);
  assert.deepEqual(map110C0[0].branches[0].map((n) => [n.kind, n.code ?? n.id, n.operands?.[0]]), [['cond', 11, 127], ['func', 0, undefined]]);
  const map110F1 = decodeFunctionChunk(Buffer.from(map110.functions.chunks[1].hex, 'hex'));
  assert.ok(map110F1.some((i) => i.opcode === 18 && i.operands[0] === 3), 'Map 110 F1 ends in GameOver(3)');
  const map0 = mapsJson.maps.find((m) => m.id === 0);
  for (const fid of [22, 29]) {
    const fn = decodeFunctionChunk(Buffer.from(map0.functions.chunks.find((c) => c.id === fid).hex, 'hex'));
    assert.ok(fn.some((i) => i.opcode === 12 && i.operands[0] === 13), `Map 0 F${fid} removes item 13`);
  }

  // 7. Zone 1 on Map 4 C0@56 covers (44, 113) 50x53 -> eventId 8, preserving post-cut examine/use when sprite 1 is hidden.
  const zone1Node = map4C0.find((n) => n.kind === 'cond' && n.code === 3 && n.offset === 56);
  assert.deepEqual(Array.from(zone1Node.operands), [44, 0, 113, 0, 50, 53, 8]);
});

test('ROP1-B141 (S01-01): four live sites (Map 4 f17@18, Map 4 f0@0, Map 14 f11@22, Map 14 f0@0) hide animated sprites from Renderer draw and hitTest', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, c, renderer, fb } = host;
  const map4 = maps.get(4);
  const map14 = maps.get(14);

  session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(session);

  // Play earned steps 1..28 into Map 4 before F17 pickup.
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 28)) {
    executeEarnedStep(host, step);
  }
  const preF17 = session.snapshot();
  assert.equal(preF17.mapId, 4);
  assert.equal(preF17.objShow['5:4'], undefined);
  assert.equal(resolveSceneLayout(map4, preF17).sprites[4].visible, true);
  assert.deepEqual(hitTest({ x: 103.9, y: 188.5 }, preF17, map4, sprites), {
    kind: 'sprite',
    index: 4,
    eventId: 7,
  });
  await renderer.render(c.buildSceneState(preF17));
  assert.ok(fb.countColor(230, 140, 20) > 0, 'sprite 4 (o/_IMG_ANI_14) draws pixels before F17');

  // --- Live Site 1: Map 4 F17@18 33(4, 4, 0) ---
  session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[28]); // step 29: inspect event 7 -> F17
  const postF17 = session.snapshot();
  assert.equal(postF17.objShow['5:4'], false, 'Map 4 F17@18 hides animated sprite 4');
  assert.equal(postF17.objShow['4:4'], undefined, 'unused door 4 is not written');
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 4 && e.kind === 5 && e.index === 4 && e.visible === false),
  );
  // Even with seq 0 (visible art + active collider), objShow['5:4'] === false suppresses both draw and hitTest.
  const postF17Seq0Probe = { ...postF17, spriteMotions: { ...postF17.spriteMotions, '4': 0 } };
  assert.equal(resolveSceneLayout(map4, postF17Seq0Probe).sprites[4].visible, false);
  assert.equal(hitTest({ x: 103.9, y: 188.5 }, postF17Seq0Probe, map4, sprites), null);
  await renderer.render(c.buildSceneState(postF17Seq0Probe));
  assert.equal(fb.countColor(230, 140, 20), 0, 'hidden sprite 4 draws zero pixels even on seq 0');

  // Play earned steps 30..35 (step 35 dispatches F24, setting sprite 5 os/_SPR_ANI_13 motion = 1).
  for (const step of FIRST_CHAPTER_ROUTE.slice(29, 35)) {
    executeEarnedStep(host, step);
  }
  const postF24 = session.snapshot();
  assert.equal(postF24.mapId, 4);
  assert.equal(postF24.spriteMotions['5'], 1, 'F24 sets sprite 5 (os/_SPR_ANI_13) motion 1');
  await renderer.render(c.buildSceneState(postF24));
  const unhiddenSprite5Pixels = fb.countColor(30, 210, 90);
  assert.ok(unhiddenSprite5Pixels > 0, 'sprite 5 seq 1 (o/_IMG_ANI_13) draws visible wedged-box pixels when unhidden');

  // Play earned steps 36..45 (visits Map 5 setting bit 22, returns to Map 4 running F1 setting bit 38 = 1).
  for (const step of FIRST_CHAPTER_ROUTE.slice(35, 45)) {
    executeEarnedStep(host, step);
  }
  const afterF1 = session.snapshot();
  assert.equal(afterF1.mapId, 4);
  assert.equal(getEventBit(afterF1, 38), 1);

  // --- Live Site 2: Map 4 F0@0 33(4, 5, 0) on re-entry once bit 38 == 1 ---
  stepDownEdge(host); // Map 4 -> Map 3
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postMap4F0 = driveUntilIdleOrSelect(session);
  assert.equal(postMap4F0.mapId, 4);
  assert.equal(postMap4F0.objShow['5:5'], false, 'Map 4 F0@0 hides animated sprite 5');
  assert.equal(postMap4F0.objShow['4:5'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 4 && e.kind === 5 && e.index === 5 && e.visible === false),
  );
  const postMap4F0Seq1Probe = { ...postMap4F0, spriteMotions: { ...postMap4F0.spriteMotions, '5': 1 } };
  assert.equal(resolveSceneLayout(map4, postMap4F0Seq1Probe).sprites[5].visible, false);
  await renderer.render(c.buildSceneState(postMap4F0Seq1Probe));
  assert.equal(fb.countColor(30, 210, 90), 0, 'Map 4 F0@0 suppresses sprite 5 wedged-box pixels on framebuffer');

  // Continue earned steps 46..85 into Map 14 before F11 pickup.
  for (const step of FIRST_CHAPTER_ROUTE.slice(45, 85)) {
    executeEarnedStep(host, step);
  }
  const preMap14F11 = session.snapshot();
  assert.equal(preMap14F11.mapId, 14);
  assert.equal(preMap14F11.objShow['5:0'], undefined);
  assert.deepEqual(hitTest({ x: 117.9, y: 98.2 }, preMap14F11, map14, sprites), {
    kind: 'sprite',
    index: 0,
    eventId: 7,
  });
  await renderer.render(c.buildSceneState(preMap14F11));
  assert.ok(fb.countColor(210, 50, 200) > 0, 'Map 14 sprite 0 (o/_IMG_ANI_38) draws pixels before F11');

  // --- Live Site 3: Map 14 F11@22 33(4, 0, 0) ---
  session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[85]); // step 86: inspect event 7 -> F11
  const postMap14F11 = session.snapshot();
  assert.equal(getEventBit(postMap14F11, 59), 1);
  assert.equal(postMap14F11.objShow['5:0'], false, 'Map 14 F11@22 hides animated sprite 0');
  assert.equal(postMap14F11.objShow['4:0'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 14 && e.kind === 5 && e.index === 0 && e.visible === false),
  );
  const postMap14Seq0Probe = { ...postMap14F11, spriteMotions: { ...postMap14F11.spriteMotions, '0': 0 } };
  assert.equal(resolveSceneLayout(map14, postMap14Seq0Probe).sprites[0].visible, false);
  assert.equal(hitTest({ x: 117.9, y: 98.2 }, postMap14Seq0Probe, map14, sprites), null);
  await renderer.render(c.buildSceneState(postMap14Seq0Probe));
  assert.equal(fb.countColor(210, 50, 200), 0, 'Map 14 F11@22 suppresses sprite 0 pixels even on seq 0');

  // --- Live Site 4: Map 14 F0@0 33(4, 0, 0) on re-entry with bit 59 == 1 ---
  stepDownEdge(host); // Map 14 -> Map 13
  assert.equal(session.snapshot().mapId, 13);
  session.effects = [];
  inspectAt(session, { x: 185, y: 166.1 }, session.snapshot(), maps.get(13), sprites);
  const postMap14F0 = driveUntilIdleOrSelect(session);
  assert.equal(postMap14F0.mapId, 14);
  assert.equal(postMap14F0.objShow['5:0'], false, 'Map 14 F0@0 hides animated sprite 0');
  assert.equal(postMap14F0.objShow['4:0'], undefined);
  assert.ok(
    session.effects.some((e) => e.type === 'objectShow' && e.mapId === 14 && e.kind === 5 && e.index === 0 && e.visible === false),
  );
  const postMap14F0Seq0Probe = { ...postMap14F0, spriteMotions: { ...postMap14F0.spriteMotions, '0': 0 } };
  assert.equal(resolveSceneLayout(map14, postMap14F0Seq0Probe).sprites[0].visible, false);
  assert.equal(hitTest({ x: 117.9, y: 98.2 }, postMap14F0Seq0Probe, map14, sprites), null);
  await renderer.render(c.buildSceneState(postMap14F0Seq0Probe));
  assert.equal(fb.countColor(210, 50, 200), 0, 'Map 14 F0@0 suppresses sprite 0 pixels even on seq 0');
});

test('ROP1-B141 (S01-01): Map 4 F4 and F3 earned re-entry routes (bit 38 clear) hide sprites 4 and 1 while preserving Zone 1 event-8 inspection', async () => {
  const host = makeProductionRoomHost();
  const { session, maps, sprites, c, renderer, fb } = host;
  const map4 = maps.get(4);

  session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(session);

  // Play earned steps 1..30 (picks up item 13 in F17 and cuts portrait in F18, setting bit 28 = 1 while bit 38 == 0 and bit 25 == 0).
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 30)) {
    executeEarnedStep(host, step);
  }
  const afterF18 = session.snapshot();
  assert.equal(getEventBit(afterF18, 38), 0);
  assert.equal(getEventBit(afterF18, 25), 0);
  assert.equal(getEventBit(afterF18, 28), 1);
  // Before leaving Map 4, sprite 1 (o/_IMG_ANI_19 seq 2) is visible on the framebuffer.
  await renderer.render(c.buildSceneState(afterF18));
  assert.ok(fb.countColor(60, 150, 240) > 0, 'sprite 1 seq 2 (o/_IMG_ANI_19) draws pixels before F4 hide');

  // Step out to Map 3 and re-enter Map 4 via door 3 -> C0 dispatches F4 (F4@0 and F4@4).
  stepDownEdge(host);
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postF4 = driveUntilIdleOrSelect(session);
  assert.equal(postF4.mapId, 4);
  assert.equal(postF4.objShow['5:4'], false, 'Map 4 F4@0 hides sprite 4');
  assert.equal(postF4.objShow['5:1'], false, 'Map 4 F4@4 hides sprite 1');
  assert.equal(postF4.objShow['4:4'], undefined);
  assert.equal(postF4.objShow['4:1'], undefined);
  await renderer.render(c.buildSceneState(postF4));
  assert.equal(fb.countColor(60, 150, 240), 0, 'Map 4 F4@4 suppresses sprite 1 pixels on framebuffer');
  assert.equal(fb.countColor(230, 140, 20), 0, 'Map 4 F4@0 keeps sprite 4 hidden on framebuffer');

  // Zone 1 (eventId 8) remains hit-testable and interactive (C8 -> F20 dialogue).
  const zoneHitF4 = hitTest({ x: 89, y: 160.7 }, postF4, map4, sprites);
  assert.deepEqual(zoneHitF4, { kind: 'zone', index: 1, eventId: 8 });
  const inspectResF4 = inspectAt(session, { x: 89, y: 160.7 }, postF4, map4, sprites);
  assert.equal(inspectResF4.dispatched, true);
  driveUntilIdleOrSelect(session);

  // Play earned steps 31..34 (disassemble 14 -> 15+16, use transferred 15 on 16 -> F31 sets bit 25 = 1 while bit 38 == 0).
  for (const step of FIRST_CHAPTER_ROUTE.slice(30, 34)) {
    executeEarnedStep(host, step);
  }
  const afterF31 = session.snapshot();
  assert.equal(getEventBit(afterF31, 38), 0);
  assert.equal(getEventBit(afterF31, 25), 1);

  // Step out to Map 3 and re-enter Map 4 via door 3 -> C0 dispatches F3 (F3@0 and F3@4).
  stepDownEdge(host);
  assert.equal(session.snapshot().mapId, 3);
  session.effects = [];
  inspectAt(session, { x: 193.2, y: 69.1 }, session.snapshot(), maps.get(3), sprites);
  const postF3 = driveUntilIdleOrSelect(session);
  assert.equal(postF3.mapId, 4);
  assert.equal(postF3.objShow['5:4'], false, 'Map 4 F3@0 hides sprite 4');
  assert.equal(postF3.objShow['5:1'], false, 'Map 4 F3@4 hides sprite 1');
  assert.equal(postF3.objShow['4:4'], undefined);
  assert.equal(postF3.objShow['4:1'], undefined);
  await renderer.render(c.buildSceneState(postF3));
  assert.equal(fb.countColor(60, 150, 240), 0, 'Map 4 F3@4 suppresses sprite 1 pixels on framebuffer');
  assert.equal(fb.countColor(230, 140, 20), 0, 'Map 4 F3@0 keeps sprite 4 hidden on framebuffer');
  assert.deepEqual(hitTest({ x: 89, y: 160.7 }, postF3, map4, sprites), {
    kind: 'zone',
    index: 1,
    eventId: 8,
  });
});

test('ROP1-B141 (S01-01) + ROP1-B247 (S03-01): Map 7 f22@39 sprite show, non-matching Pack-1 instructions, and Packs 2-6 keep native kind=4', () => {
  // 1. Earned playthrough through Map 7 step 49 (C10 -> F22@39 33(4, 0, 1), corrected to kind 5 by ROP1-B247).
  const host = makeProductionRoomHost();
  host.session.startNewGame({ route: 0 });
  driveUntilIdleOrSelect(host.session);
  for (const step of FIRST_CHAPTER_ROUTE.slice(0, 48)) {
    executeEarnedStep(host, step);
  }
  assert.equal(host.session.snapshot().mapId, 7);
  host.session.effects = [];
  executeEarnedStep(host, FIRST_CHAPTER_ROUTE[48]); // step 49: use item 12 on event 10 -> Map 7 F22
  const postMap7F22 = host.session.snapshot();
  assert.equal(postMap7F22.objShow['5:0'], true, 'Map 7 F22@39 shows sprite 0 (Approved ROP1-B247)');
  assert.equal(postMap7F22.objShow['4:0'], undefined, 'Map 7 door 0 is not written (Approved ROP1-B247)');
  assert.ok(
    host.session.effects.some((e) => e.type === 'objectShow' && e.mapId === 7 && e.kind === 5 && e.index === 0 && e.visible === true),
  );

  // 2. Non-matching Pack-1 instructions keep native kind=4.
  const runEntryChunk = (mapId, funcId, funcHex, gamePack = ROP1_PACK) => {
    const customMap = {
      id: mapId,
      imageId: mapId,
      doors: [{ x: 10, y: 10, w: 20, h: 20, eventId: 3, imageIndex: 0, state: 1 }],
      sprites: [],
      zones: [],
      conditions: { chunks: [{ id: 0, hex: Buffer.from([funcId]).toString('hex') }] },
      functions: {
        chunks: Array.from({ length: funcId + 1 }, (_, i) => ({
          id: i,
          hex: i === funcId ? funcHex : '',
        })),
      },
      strings: { entries: [] },
    };
    const s = new GameSession({
      mapsJson: { maps: [customMap] },
      spritesJson: { sprites: [] },
      imageDimensions: { [mapId]: { w: 240, h: 206 } },
      gamePack,
    });
    s.loadMap(mapId);
    driveUntilIdleOrSelect(s);
    return s.snapshot();
  };

  // Map 4 F0@0 with door 0 (21 04 00 00) and F0@4 with index 5 visible=1 (21 04 05 01).
  const snapMap4Door0AndVis1 = runEntryChunk(4, 0, '2104000021040501');
  assert.equal(snapMap4Door0AndVis1.objShow['4:0'], false);
  assert.equal(snapMap4Door0AndVis1.objShow['4:5'], true);
  assert.equal(snapMap4Door0AndVis1.objShow['5:0'], undefined);
  assert.equal(snapMap4Door0AndVis1.objShow['5:5'], undefined);

  // Map 4 wrong chunk F1@0: 33(4, 5, 0).
  const snapMap4WrongChunk = runEntryChunk(4, 1, '21040500');
  assert.equal(snapMap4WrongChunk.objShow['4:5'], false);
  assert.equal(snapMap4WrongChunk.objShow['5:5'], undefined);

  // Map 5 F0@0: 33(4, 5, 0) and Map 14 F0@0 with index=1: 33(4, 1, 0).
  const snapMap5 = runEntryChunk(5, 0, '21040500');
  assert.equal(snapMap5.objShow['4:5'], false);
  assert.equal(snapMap5.objShow['5:5'], undefined);
  const snapMap14Idx1 = runEntryChunk(14, 0, '21040100');
  assert.equal(snapMap14Idx1.objShow['4:1'], false);
  assert.equal(snapMap14Idx1.objShow['5:1'], undefined);

  // 3. Packs 2..6 executing the exact shipped Map 4 and Map 14 byte offsets keep native kind=4.
  for (const id of [2, 3, 4, 5, 6]) {
    const pack = { ...ROP1_PACK, id };
    const pMap4F0 = runEntryChunk(4, 0, '21040500', pack);
    assert.equal(pMap4F0.objShow['4:5'], false, `Pack ${id} Map 4 F0@0 keeps kind=4`);
    assert.equal(pMap4F0.objShow['5:5'], undefined);

    const pMap4F3 = runEntryChunk(4, 3, '2104040021040100', pack);
    assert.equal(pMap4F3.objShow['4:4'], false, `Pack ${id} Map 4 F3@0 keeps kind=4`);
    assert.equal(pMap4F3.objShow['4:1'], false, `Pack ${id} Map 4 F3@4 keeps kind=4`);
    assert.equal(pMap4F3.objShow['5:4'], undefined);
    assert.equal(pMap4F3.objShow['5:1'], undefined);

    const pMap14F0 = runEntryChunk(14, 0, '21040000', pack);
    assert.equal(pMap14F0.objShow['4:0'], false, `Pack ${id} Map 14 F0@0 keeps kind=4`);
    assert.equal(pMap14F0.objShow['5:0'], undefined);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
