// Actual host keyup route against the APK keyboard bridge.
// MainActivity.dispatchKeyEvent (v6 classes.dex code_off 0x3d574,
// pc0x11..0x19 = 0x3d5a6..0x3d5b4) maps every key with toWipiKey (0x3d634)
// and queues ACTION_UP as event 3 (pc0x20..0x2f = 0x3d5c4..0x3d5e2) with no
// modifier, meta-state or focus test; only toWipiKey 0 and a null gameSurface
// fall back to super. The guest GameFrame_KeyReleased (0x3cfe4) then clears
// the shared key slot unconditionally: 0x3d00c..0x3d018 clears the hold flag,
// 0x3d020..0x3d024 zeroes _lMouseCTime and 0x3d038..0x3d048 stores -9999 into
// _iKeyCode (0x3d050..0x3d064 does the same after the motion==2 reset).
// This is a controlled host replay, not a physical-browser or pixel claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { callOptionSource, listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { keyForEvent } from '../src/ui/native-title-menu.js';
import { movePlayerCursor } from '../src/game/player-actions.js';

const BODY = { tagName: 'BODY' };

class InputEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.defaultPrevented = false;
    this.cancelBubble = false;
    this.immediateStopped = false;
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) this[key] = value;
    }
  }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.cancelBubble = true; }
  stopImmediatePropagation() { this.cancelBubble = true; this.immediateStopped = true; }
}

/** Minimal capture/bubble path: the production boundary listens on the
 * document ancestor, exactly like the browser it stands in for. */
function eventNode(tagName, parent = null) {
  const node = {
    tagName, parent, capture: new Map(), bubble: new Map(),
    addEventListener(type, fn, options = {}) {
      const store = typeof options === 'object' && options.capture === true ? node.capture : node.bubble;
      if (!store.has(type)) store.set(type, []);
      store.get(type).push(fn);
    },
    dispatchEvent(event) { dispatchEvent(node, event); return event.defaultPrevented !== true; },
  };
  return node;
}

function dispatchEvent(target, event) {
  Object.defineProperty(event, 'target', { value: target, configurable: true });
  const path = [];
  for (let node = target; node; node = node.parent) path.push(node);
  const fire = (node, store) => {
    const list = store.get(event.type);
    if (!list) return;
    for (const fn of [...list]) {
      if (event.immediateStopped) return;
      fn(event);
    }
  };
  for (let i = path.length - 1; i >= 1; i -= 1) {
    if (event.cancelBubble) return;
    fire(path[i], path[i].capture);
  }
  if (!event.cancelBubble) {
    fire(target, target.capture);
    if (!event.cancelBubble) fire(target, target.bubble);
  }
  for (let i = 1; i < path.length; i += 1) {
    if (event.cancelBubble) return;
    fire(path[i], path[i].bubble);
  }
}

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

const held = h => h.session.nativeCursorInput?.key ?? null;

test('S18-05 a different key UP leaves the occupied slot; the held key UP ends it at the next Process', () => {
  // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01): GameFrame_KeyReleased 0x3d048 clears any key; the port replaces on a different DOWN and matches the released code on UP.
  // Approved ROP1-B90 (S05-12): a key-up before KeyProcess 0x3d784 keeps the unprocessed press latched.
  const h = host();
  h.press(); // ArrowRight down
  assert.equal(held(h).dx, 1);
  h.c.moveSessionCursor(0, -1, false, -1); // ArrowUp replaces the occupied slot
  assert.equal(held(h).dy, -1);
  assert.equal(held(h).nativeKey, -1);
  const downTime = h.session.nativeDirectionKeys.currentDownTime;
  assert.ok(downTime > 0, 'the accepted up key owns a live timestamp');
  h.keyup({ key: 'Enter', code: 'Enter' });
  assert.equal(held(h).nativeKey, -1, 'Enter is raw -5 and must not clear arrow -1');
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, downTime);
  h.keyup({ key: 'ArrowUp', code: 'ArrowUp' });
  assert.equal(held(h).nativeKey, -1, 'the unprocessed press stays latched until Process sees it');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  h.c.processNativeCursorInput();
  assert.equal(held(h), null);
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, 0);
});

/**
 * Production capture route: the real app.js `isGuestKey` admission predicate,
 * the real `installBusyFrameInput` FIFO (src/ui/busy-frame.js) and the real
 * app.js keyup owner, over the real GameSession cursor latch. The keydown
 * listener is the production setter the app listener reaches for a direction.
 */
function captureHost() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { keyForEvent, movePlayerCursor });
  const isGuestKey = vm.runInContext(`(${callOptionSource('installBusyFrameInput', 'isGuestKey')})`, h.c);
  const keyup = vm.runInContext(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`, h.c);
  const frame = createBusyFrame({ ready: () => true });
  h.c.pack1FrameDelivery = frame;
  const owner = eventNode('DOCUMENT');
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  const body = eventNode('BODY', owner);
  const seen = { phase: 'during', during: [], after: [] };
  owner.addEventListener('keyup', event => {
    (seen.phase === 'during' ? seen.during : seen.after).push(event.key);
  });
  owner.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') h.c.moveSessionCursor(1, 0, false);
  });
  owner.addEventListener('keyup', keyup);
  installBusyFrameInput({
    owner, frame, isGuestKey,
    pointerTarget: () => ({ tagName: 'CANVAS', closest: () => null }),
  });
  return { h, owner, body, frame, seen, isGuestKey };
}

test('mapped physical UP releases a latched direction despite Ctrl/Alt/Meta', () => {
  // The native UP is admitted by toWipiKey alone; the delivered GameFrame
  // key-up ends the hold in the next Process (Approved ROP1-B90 leaves an
  // unprocessed press latched until then).
  for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    const h = host();
    h.press();
    assert.equal(held(h).kind, 'direction');
    assert.equal(held(h).dx, 1);
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight', ...modifier });
    h.c.processNativeCursorInput();
    assert.equal(held(h), null, `release with ${Object.keys(modifier)[0]}`);
    h.press();
    assert.notEqual(held(h), null, 'the next DOWN still latches');
  }
});

test('mapped physical UP releases even when the UP targets an editable or focused control', () => {
  for (const target of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' },
    { tagName: 'BUTTON' }, { tagName: 'DIV', isContentEditable: true }]) {
    const h = host();
    h.press();
    assert.notEqual(held(h), null);
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight', target });
    h.c.processNativeCursorInput();
    assert.equal(held(h), null, `release over ${target.tagName}`);
    h.keyup({ key: 'Enter', code: 'Enter', target, activeElement: target });
    assert.equal(held(h), null, 'confirm UP is delivered and has no key hold');
  }
  const h = host();
  h.press();
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight', activeElement: { tagName: 'BUTTON' } });
  h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'a focused button never blocks the UP');
});

test('unmapped UP still cannot release (toWipiKey 0)', () => {
  const h = host();
  h.press();
  for (const event of [{ key: 'z', code: 'KeyZ' }, { key: 'Control', code: 'ControlLeft' },
    { key: 'F5', code: 'F5' }, { key: 'Shift', code: 'ShiftLeft' }]) {
    h.keyup(event);
    assert.equal(held(h).dx, 1, `${event.code} has no phone key`);
  }
});

test('the hidden/paused owner gate still blocks delivery', () => {
  const h = host();
  h.press();
  h.c.paused = true;
  assert.equal(h.c.pack1InputLive(), false);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true });
  assert.notEqual(held(h), null, 'a paused host never delivers the UP');
  h.c.paused = false;
  h.c.processNativeCursorInput();
  assert.notEqual(held(h), null, 'the blocked UP left the press latched');
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  h.c.processNativeCursorInput();
  assert.equal(held(h), null);
});

test('keydown admission guards are unchanged', () => {
  const h = host();
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true },
    { target: { tagName: 'INPUT' } }, { target: { tagName: 'TEXTAREA', isContentEditable: true } }]) {
    assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY, ...extra }), null);
  }
  assert.equal(h.c.keyActionFor({ key: 'Enter', code: 'Enter', target: BODY,
    activeElement: { tagName: 'BUTTON' } }), null);
  assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY }).action, 'right');
  assert.equal(h.c.keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: BODY }).allowRepeat, true);
});

// MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..0x3d5b4)
// admits every ACTION_UP through toWipiKey 0x3d634 before queueKey 0x3d1ee
// (pc0x20..0x2f = 0x3d5c4..0x3d5e2) with no modifier/focus test. nativeLoop
// 0x6533c and nativeKeyHandleEvent 0x653d4 share the same mutex, so the UP
// waits behind the busy frame's queued DOWN and GameFrame_KeyReleased
// 0x3cfe4 clears the slot when the guest delivers it, never at DOM ingress.
test('S22-R6-01 busy-frame FIFO carries a mapped modified UP after its DOWN', () => {
  const { h, body, frame, seen } = captureHost();
  const token = frame.begin();
  body.dispatchEvent(new InputEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
  assert.equal(held(h), null, 'the DOWN waits for the busy frame');
  body.dispatchEvent(new InputEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true }));
  assert.deepEqual(seen.during, [], 'a modified UP must not bypass the frame FIFO');
  seen.phase = 'after';
  frame.finish(token);
  assert.deepEqual(seen.after, ['ArrowRight'], 'the UP is delivered after the DOWN');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'Approved ROP1-B90 latches the queued UP until KeyProcess consumes the DOWN');
  h.c.processNativeCursorInput();
  assert.equal(held(h), null, 'the queued DOWN then UP leaves no held direction after Process');
});

test('S22-R6-01 focused Enter/Space UP waits for the busy frame instead of firing early', () => {
  const { owner, frame, seen } = captureHost();
  const button = eventNode('BUTTON', owner);
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    seen.phase = 'during';
    seen.during.length = 0;
    seen.after.length = 0;
    const token = frame.begin();
    button.dispatchEvent(new InputEvent('keyup', { key, code }));
    assert.deepEqual(seen.during, [], `focused ${code} UP must wait for the frame`);
    seen.phase = 'after';
    frame.finish(token);
    assert.deepEqual(seen.after, [key], `focused ${code} UP is delivered after the frame`);
  }
});

test('S22-R6-01 capture admission uses the physical UP route only for keyup', () => {
  const { isGuestKey } = captureHost();
  assert.equal(isGuestKey({ type: 'keyup', key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true,
    target: BODY }), true, 'modified UP is a guest key');
  assert.equal(isGuestKey({ type: 'keyup', key: 'ArrowRight', code: 'ArrowRight',
    target: { tagName: 'INPUT' }, isComposing: true }), true, 'editable/composing UP is a guest key');
  assert.equal(isGuestKey({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true,
    target: BODY }), false, 'modified DOWN keeps its browser-chord guard');
  assert.equal(isGuestKey({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight',
    target: { tagName: 'INPUT' } }), false, 'editable DOWN keeps its guard');
  assert.equal(isGuestKey({ type: 'keyup', key: 'q', code: 'KeyQ', target: BODY }), true,
    'the S17 unmapped-key queue admission is unchanged');
});
