import test from 'node:test';
import assert from 'node:assert/strict';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { logicalPointForEvent } from '../src/ui/native-overlay-scale.js';
import { isSkipSoftkeyPoint } from '../src/game/native-choice-host.js';

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [k, v] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(k)) Object.defineProperty(this, k, { value: v });
    }
  }
}

// 601x800 at DPR1: scale 2, visible draw offset 60, Java float margin 60.5.
// S22-01: the port projects from the truncated integer margin 60, so an
// ingress touch is latched as (198,386) ((456-60)/2 = 198).
// FixedRenderGeometry.touchX DEX 0x3c4f8 / touchY 0x3c548 run before
// queueTouch DEX 0x3c9d0. EventMgr_checkTouchPoint 0x35788 dispatches OK
// (-5 at 0x357e4) outside MainFrame_checkPointSoftKey2 0x4db78
// (x198..238, y383..398); (198,386) would dispatch '#' (0x4dc74) and
// EventMgr_KeyPressed 0x379ac..0x379c0 sets the skip byte. The port's
// Pack-1 zone is grown to the drawn button (Approved ROP1-B259,
// x183..239), so the latched x198 lie inside it; the queued delivery must
// still keep the exact ingress guest point (198) instead of reprojecting
// it after the resize.
const GEOMETRY = rop1DisplayGeometry(601, 800);
const INGRESS = { clientX: 456, clientY: 772 };

function harness({ withAdapter = true } = {}) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN'; // Admitted bezel target without a DOM.
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  const canvas = new EventTarget();
  const state = {
    visible: { left: 60, top: 0, width: 480, height: 800 },
    content: { left: 0, top: 0, width: 601, height: 800 },
  };
  canvas.getBoundingClientRect = () => state.visible;
  if (withAdapter) {
    canvas.rop1DisplayPoint = event => rop1DisplayPoint(event, GEOMETRY, state.content, 1);
  }
  const frame = createBusyFrame();
  installBusyFrameInput({ owner, frame, isGuestKey: () => false, pointerTarget: () => canvas });
  const delivered = [];
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, e => delivered.push([type, e.rop1GuestPoint ?? null]));
  }
  return { owner, canvas, frame, state, delivered };
}

test('S09-R3-02: queued touches keep the ingress display-adapter point', () => {
  assert.deepEqual(rop1DisplayPoint(INGRESS, GEOMETRY,
    { left: 0, top: 0, width: 601, height: 800 }, 1), { x: 198, y: 386 });
  assert.equal(isSkipSoftkeyPoint(182, 386), false);
  assert.equal(isSkipSoftkeyPoint(183, 386), true);
  assert.equal(isSkipSoftkeyPoint(197, 386), true);
  assert.equal(isSkipSoftkeyPoint(198, 386), true);

  const { owner, frame, state, delivered } = harness();
  const token = frame.begin();
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    owner.dispatchEvent(new InputEvent(type,
      { ...INGRESS, pointerId: 7, pointerType: 'touch', button: 0 }));
  }
  assert.deepEqual(delivered, []);
  // Resize during the busy frame: neither the visible rect nor the live
  // adapter geometry at delivery may reproject the latched guest point.
  state.visible = { left: 0, top: 0, width: 240, height: 400 };
  state.content = { left: 0, top: 0, width: 240, height: 400 };
  frame.finish(token);
  assert.deepEqual(delivered, [
    ['pointerdown', { x: 198, y: 386 }],
    ['pointermove', { x: 198, y: 386 }],
    ['pointerup', { x: 198, y: 386 }],
  ]);
});

test('S09-R3-02: queued cancel keeps the ingress point and FIFO order', () => {
  const { owner, frame, delivered } = harness();
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown',
    { ...INGRESS, pointerId: 9, pointerType: 'touch', button: 0 }));
  owner.dispatchEvent(new InputEvent('pointercancel',
    { ...INGRESS, pointerId: 9, pointerType: 'touch', button: 0 }));
  frame.finish(token);
  assert.deepEqual(delivered, [
    ['pointerdown', { x: 198, y: 386 }],
    ['pointercancel', { x: 198, y: 386 }],
  ]);
});

test('S09-R3-02: surfaces without the display adapter keep the rect fallback', () => {
  const { owner, frame, state, delivered } = harness({ withAdapter: false });
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown',
    { ...INGRESS, pointerId: 3, pointerType: 'touch', button: 0 }));
  // queueTouch DEX 0x3c9d0 stores the integers before the GL wait; the
  // later nativeTouchHandleEvent 0x65380 delivery cannot reproject them
  // from a resized surface. Keep the ingress rect point even without the
  // FixedRenderGeometry.touchX 0x3c4f8 / touchY 0x3c548 adapter.
  state.visible = { left: 0, top: 0, width: 240, height: 400 };
  state.content = { left: 0, top: 0, width: 240, height: 400 };
  frame.finish(token);
  // floor((456-60)*240/480)=198: the pre-adapter visible-rect formula.
  assert.deepEqual(delivered, [['pointerdown', { x: 198, y: 386 }]]);
});

test('S09-R3-02: DOM guest owners honour the queued guest point', () => {
  // Title/menu/secondary/network owners read logicalPointForEvent; a
  // replayed event must not be reprojected from a delivery-time rect.
  const stage = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) };
  assert.deepEqual(logicalPointForEvent(
    { ...INGRESS, pointerType: 'touch', rop1GuestPoint: { x: 198, y: 386 } }, stage),
  { x: 198, y: 386 });
  // Unqueued events keep the stage-rect projection unchanged.
  assert.deepEqual(logicalPointForEvent(
    { clientX: 120, clientY: 200, pointerType: 'touch' }, stage),
  { x: 120, y: 200 });
});
