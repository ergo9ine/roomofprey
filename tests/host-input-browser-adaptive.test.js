// Controlled DOM/clock replays of actual owners and pinned DEX; no physical browser claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGestureGate, observeHostLayout } from '../src/ui/gesture-gate.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { frameSizeForViewport } from '../src/ui/frame-shell.js';
import { NativeCursorInput } from '../src/game/player-actions.js';
import { createMiniExitDom } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readPack1Dex, replayFit } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { createDexBridgeFactory } from '../tools/rop-audit/rop1-mini-lifecycle-fast-audit.mjs';
import { hostContext, invoke, listenerSource, loadFunctions, pointer, settle } from './helpers/host-input-source.js';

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
function boundaryFixture(pack) {
  const owner = new Surface(), gesture = createGestureGate(), trace = [];
  let live = true;
  const context = hostContext(pack, { document: owner,
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) } });
  loadFunctions(context, ['bindPackHostInput', 'isEditableKeyTarget', 'keyActionFor']);
  const boundary = context.bindPackHostInput(gesture, () => live,
    event => ({ x: event.clientX, y: event.clientY }), entry => trace.push([20, entry.x, entry.y, entry.id]));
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
  dexFactory ??= createDexBridgeFactory(readPack1Dex(readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url))));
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
  h.owner.emit('click', { pointerId: 9, detail: 0 }, () => activations++);
  h.owner.emit('click', { pointerId: 9, detail: 1 }, () => activations++);
  h.owner.emit('click', { pointerId: 9, detail: 0 }, () => activations++);
  assert.equal(activations, 2);
  h.setLive(false);
  for (const type of ['keydown', 'keyup']) assert.equal(h.owner.emit(type, { key: 'Enter' }), true);
});

for (const route of ['capture', 'direct']) test(`D01 pack-1 paused chrome aliases work through the ${route} keydown gate`, () => {
  const owner = new Surface(), chrome = [], guest = [];
  const context = hostContext(1, {
    // TitleFrame_KeyPressed 0x5e1e8 owns title input; no room session is loaded.
    document: owner, appHidden: false, paused: true, halt: false, screen: 'title', session: null,
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) },
    titleMenu: { state: { view: 'main' } }, minimapController: { isOpen: () => false },
    nativeTitleReturnOwnsInput: () => false, deleteNoticeBodyKeyRoute: () => 'pass',
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    rankingOverlay: null, exitOverlay: null, secondary: null,
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    keyForEvent: () => 'ok', unlockAudio() {}, dispatchTitleKey: key => guest.push(['down', key]),
    releaseNativeRoomKey: action => guest.push(['up', action]),
    toggleSoundMuted: () => chrome.push('sound'), toggleFullscreen: () => chrome.push('fullscreen'),
  });
  loadFunctions(context, ['bindPackHostInput', 'isEditableKeyTarget', 'keyActionFor']);
  context.bindPackHostInput(createGestureGate(), context.pack1InputLive, () => null, () => {});
  const down = listenerSource('keydown', 'ackFocusedItemNoticeEnter');
  const up = listenerSource('keyup', 'releaseNativeRoomKey');
  const fire = (type, event) => {
    const target = e => invoke(context, type === 'keydown' ? down : up, e);
    if (route === 'capture') return owner.emit(type, event, target);
    target(event);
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

for (const pack of [2, 3]) test(`D02 pack-${pack} non-primary buttons cannot occupy or flush gesture slots`, async () => {
  const calls = [], releases = [];
  const context = hostContext(pack, {
    [`rop${pack}SoftkeyTapBusy`]: false,
    eventLogicalPoint: event => ({ x: event.clientX, y: event.clientY }),
    [`handleRoP${pack}SoftkeyTap`]: async event => { calls.push(event.pointerId); },
    rop3DeliverTouchUp: entry => releases.push(entry.id),
  });
  loadFunctions(context, ['isPrimaryPointerButton', `runRoP${pack}SoftkeyTap`]);
  const gesture = context[`rop${pack}Gesture`];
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
  const env = createMiniExitDom(import.meta.dirname + '/..');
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
  const blocked = [{ appHidden: true }, { paused: true }, { document: { hidden: true } }, { halt: true }, { screen: 'loading' }];
  for (const state of blocked) {
    const input = new NativeCursorInput(); input.queueKey({ kind: 'direction', dx: -1, dy: 0, startedAt: 1000 });
    let titleKeys = 0;
    const context = hostContext(1, { appHidden: false, paused: false, halt: false, screen: 'game',
      session: { gamePack: { id: 1 }, nativeCursorInput: input, snapshot: () => ({ wait: null }) }, mg: null,
      nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
      isRoomIdle: () => true, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
      titleMenu: { state: { view: 'main' }, pressKey: () => { titleKeys++; return {}; } },
      ...state });
    loadFunctions(context, ['releaseNativeRoomKey', 'dispatchTitleKey']);
    context.releaseNativeRoomKey('left');
    assert.equal(input.key.dx, -1, 'dropped UP preserves the real cursor latch');
    if (state.screen !== 'loading') context.screen = 'title';
    context.dispatchTitleKey('Enter');
    assert.equal(titleKeys, 0);
    // A live positive control uses exactly the same guest release function.
    context.appHidden = false; context.paused = false; context.halt = false; context.document.hidden = false; context.screen = 'game';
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
  const dex = readPack1Dex(readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)));
  const rows = replayFit({ frameSizeForViewport }, dex)[0].browser_adaptation;
  assert.deepEqual(rows[1].native_point, [57, 171]);
  assert.deepEqual(rows[1].browser_point, [64, 174]);
  const env = createMiniExitDom(import.meta.dirname + '/..');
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
  const env = createMiniExitDom(import.meta.dirname + '/..');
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
