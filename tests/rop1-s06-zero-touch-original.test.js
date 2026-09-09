import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeCursorInput } from '../src/game/player-actions.js';
import { isChoiceSoftkeyPoint } from '../src/game/native-choice-host.js';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadExpressions, loadFunctions, pointer } from './helpers/host-input-source.js';

// MainFrame_setTouchPoint 0x4df20/0x4df24 and the timed variant
// 0x4e15c..0x4e164 refuse replacement only for stored X > 0 in APK.
// Approved ROP1-B20 (S06-07): port refuses replacement for stored X >= 0.
for (const firstX of [0, 1, 50]) {
  test(`Approved ROP1-B20 (S06-07): room first X=${firstX} refuses subsequent touch replacement`, () => {
    const input = new NativeCursorInput();
    assert.equal(input.queuePoint({ x: firstX, y: 390 }), true);
    assert.equal(input.queuePoint({ x: 99, y: 200 }), false);
    assert.deepEqual(input.takePoint(), { x: firstX, y: 390 });
    assert.equal(input.takePoint(), null);
    const zero = new NativeCursorInput();
    zero.queuePoint({ x: 0, y: 200 });
    assert.deepEqual(zero.takePoint(), { x: 0, y: 200 }, 'X=0 alone is a consumable point');
  });

  for (const [id, name] of [[0, 'Wall'], [2, 'Puzzle'], [3, 'Slate'], [4, 'Lock'], [5, 'Lock'], [6, 'Lock']]) {
    test(`Approved ROP1-B20 (S06-07): mini${id} first X=${firstX} refuses subsequent touch replacement`, () => {
      const controller = createMiniGameController(createMiniGame(id), {
        nativeKeyRender: true, now: () => 1000,
        scheduler: { requestFrame: () => 1, cancelFrame() {} },
      });
      assert.equal(controller[`queueNative${name}Point`]({ x: firstX, y: 390 }), true);
      assert.equal(controller[`queueNative${name}Point`]({ x: 99, y: 200 }), false);
      // S24-01: lock queued points carry their admitting pointer id. One
      // normalisation (missing pointerId is 1, as in the gesture gate).
      const expected = [4, 5, 6].includes(id) ? { x: firstX, y: 390, pointerId: 1 } : { x: firstX, y: 390 };
      assert.deepEqual(controller[`_pendingNative${name}Point`], expected);
      controller.destroy();
    });
  }
}

// EventMgr_checkTouchPoint stores one MainFrame point. routeCanvasPointer
// (app.js, the production ingress) keeps pending X>=0. MainFrame_setTouchPoint
// 0x4df20/0x4df24 protects only X>0.
function eventHost() {
  const h = makeS05Host({ pack: 1, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick() {},
    backGestureInstalled: false, isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint, choiceOwnerLive: () => false, INSPECT: false,
    lastGeometry: null, dismissPopupOfType() {},
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  return h;
}

test('Approved ROP1-B20 (S06-07): EventMgr routeCanvasPointer keeps pending X=0', () => {
  const h = eventHost();
  const tap = (x, y) => h.c.routeCanvasPointer({ x, y }, pointer(7, x, y, true));
  tap(0, 100);
  assert.equal(h.session.nativeEventPoint.x, 0);
  assert.equal(h.session.nativeEventPoint.y, 100);
  tap(50, 150);
  assert.equal(h.session.nativeEventPoint.x, 0, 'routeCanvasPointer rejects replacement of X=0');
  assert.equal(h.session.nativeEventPoint.y, 100);
});

// MiniGame ID1 queueNativeDryerPoint (controller.js). MainFrame_setTouchPointTime
// 0x4e15c stores while X<=0. Approved ROP1-B20 keeps the first X>=0 point.
for (const firstX of [0, 1, 50]) {
  test(`Approved ROP1-B20 (S06-07): dryer first X=${firstX} refuses subsequent touch replacement`, () => {
    const controller = createMiniGameController(createMiniGame(1), {
      nativeDryerInput: true, now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      assert.equal(controller.queueNativeDryerPoint({ x: firstX, y: 390 }), true);
      assert.equal(controller.queueNativeDryerPoint({ x: 99, y: 200 }), false);
      // S24-01: queued points carry their admitting pointer id (missing is 1, as in the gate).
      assert.deepEqual(controller._pendingNativeDryerPoint, { x: firstX, y: 390, pointerId: 1 });
    } finally { controller.destroy(); }
  });
}
