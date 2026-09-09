import test from 'node:test';
import assert from 'node:assert/strict';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { hostContext } from './helpers/s07-host.js';
import { NativeCursorInput } from '../src/game/player-actions.js';

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [k, v] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(k)) Object.defineProperty(this, k, { value: v });
    }
  }
}
function surface(frame, target = null) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN'; // Model an admitted bezel target without a DOM.
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  installBusyFrameInput({ owner, frame, isGuestKey: () => true, pointerTarget: () => target ?? owner });
  return owner;
}

// nativeLoop 0x65354..0x65374 and nativeKeyHandleEvent 0x653f8 share
// midas_mutex. GameFrame_KeyPressed 0x3dc84..0x3dc98 samples AFTER Render;
// Cursor_MoveAndCheck 0x31a44..0x31a80 retains step6 through500ms.
test('S21-03: actual host direction acceptance samples completion, never DOM ingress', () => {
  let wall = 1020;
  const input = new NativeCursorInput();
  const frame = createBusyFrame();
  const owner = surface(frame);
  const c = hostContext(['moveSessionCursor'], {
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null }) },
    paused: false, halt: null, mg: null, pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    isRoomIdle: () => true, currentNativeCursorOwner: () => ({ input }),
    Date: { now: () => wall },
  });
  owner.addEventListener('keydown', () => c.moveSessionCursor(1, 0, false, -4));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight' }));
  assert.equal(input.key, null);
  wall = 1800; frame.finish(token);
  assert.equal(input.key.startedAt, 1800);
  assert.equal(input.directionKeys.directionMove(1840).step, 6);
});

// DEX queueKey201 0x3d1ee and queueTouch202 0x3d21c enqueue individual
// callbacks. A down/up before the next Process leaves no held guest key.
test('S21-03: keys and every pointer edge retain FIFO order and the new owner', () => {
  const frame = createBusyFrame(), delivered = [], target = new EventTarget();
  const owner = surface(frame, target);
  for (const type of ['keydown', 'keyup']) owner.addEventListener(type, e => delivered.push([type, e.key]));
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) target.addEventListener(type, e => delivered.push([type, e.clientX]));
  const token = frame.begin();
  for (const [type, init] of [['keydown', { key: 'Enter' }], ['pointerdown', { clientX: 12 }],
    ['pointermove', { clientX: 18 }], ['keyup', { key: 'Enter' }], ['pointerup', { clientX: 20 }]]) {
    owner.dispatchEvent(new InputEvent(type, init));
  }
  assert.deepEqual(delivered, []); frame.finish(token);
  assert.deepEqual(delivered, [['keydown', 'Enter'], ['pointerdown', 12], ['pointermove', 18], ['keyup', 'Enter'], ['pointerup', 20]]);
});

test('S21 shared delivery: queued OK stays a raw key after focus moves to a mini button', () => {
  const frame = createBusyFrame(), owner = surface(frame), actions = [];
  const c = hostContext(['keyActionFor', 'isEditableKeyTarget'], {
    document: { activeElement: { tagName: 'BUTTON' } },
  });
  owner.addEventListener('keydown', e => actions.push(c.keyActionFor(e)?.action));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('keydown', { key: 'Enter', code: 'Enter' }));
  frame.finish(token);
  assert.deepEqual(actions, ['confirm']);
});

test('S21 shared delivery: queued pointer edges suppress their trailing compatibility click', () => {
  const frame = createBusyFrame(), owner = surface(frame), seen = [];
  owner.addEventListener('pointerdown', () => seen.push('down'));
  owner.addEventListener('click', () => seen.push('click'));
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7 }));
  owner.dispatchEvent(new InputEvent('click', { pointerId: 7, detail: 1 }));
  frame.finish(token); assert.deepEqual(seen, ['down']);
});

// GameSurface.onTouchEvent (DEX 0x3c8c8..0x3c8d8) cancels the old
// gesture on CANCEL or a fresh DOWN. A browser click debt follows that lifetime.
for (const end of ['pointercancel', 'fresh-down']) {
  test(`S21-03: ${end} expires the prior gesture's compatibility click suppression`, () => {
    const frame = createBusyFrame(), owner = surface(frame), clicks = [];
    owner.addEventListener('click', () => clicks.push('click'));
    const token = frame.begin();
    owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7, button: 0 }));
    if (end === 'pointercancel') {
      owner.dispatchEvent(new InputEvent('pointercancel', { pointerId: 7 }));
    }
    frame.finish(token);
    if (end === 'fresh-down') {
      owner.dispatchEvent(new InputEvent('pointerdown', { pointerId: 7, button: 0 }));
    }
    owner.dispatchEvent(new InputEvent('click', { pointerId: 7, detail: 1 }));
    assert.deepEqual(clicks, ['click']);
  });
}
