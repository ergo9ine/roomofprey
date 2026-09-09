import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { nativeS18 } from './helpers/s18-native.js';

// MiniGame_Render 0x54f74..0x54ffc repeats before its popup gate at 0x55008;
// MiniGame_SetPop 0x53860 retains the hold. Keep this APK evidence even though
// approved ROP1-B04 deliberately freezes the port's digits and repeat counter.
for (const id of [4, 5]) {
  test(`ROP1-B04 evidence: APK ID${id} keeps repeating behind its failure popup`, () => {
    assert.deepEqual(nativeS18(id === 4 ? 'lock_popup' : 'lock_popup_5'), {
      popup: 3, frames: [
        { counter: 1, digit: 2 }, { counter: 2, digit: 2 },
        { counter: 3, digit: 2 }, { counter: 4, digit: 3 },
      ], release: -1,
    });
  });
}

test('ROP1-B04 evidence: APK ID4 repeats past the solved digits behind its success popup', () => {
  assert.deepEqual(nativeS18('lock_popup_success'), {
    popup: 2, frames: [
      { counter: 1, digit: 9 }, { counter: 2, digit: 9 },
      { counter: 3, digit: 9 }, { counter: 4, digit: 0 },
    ], release: -1,
  });
});

for (const id of [4, 5]) for (const direction of ['up', 'down']) {
  test(`ROP1-B04: ID${id} freezes a held ${direction} arrow during failure`, () => {
    let wall = 100000;
    const paints = [];
    const session = new MiniGameSession({ id });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      nativeKeyRender: true, now: () => wall,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
      onNativeLockPoint: () => ({ kind: direction }),
      onPaint: snapshot => { paints.push([...snapshot.digits]); },
    });
    const frame = () => { controller.step(); controller.repeatNativeLockAfterPaint(); };
    try {
      controller.queueNativeLockPoint({ x: 107, y: direction === 'up' ? 171 : 208 });
      frame();
      wall = 101001;
      frame();
      const digits = direction === 'up' ? [2, 0, 0] : [8, 0, 0];
      assert.deepEqual(session.digits, digits, 'the active hold repeats after 1000ms');
      assert.equal(controller._nativeLockCounter, 0);
      wall = 101002;
      controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
      for (let index = 0; index < 8; index++) {
        wall++;
        frame();
        assert.equal(session.popup, 3);
        assert.deepEqual(session.digits, digits, 'ROP1-B04 freezes digits from the first popup frame');
        assert.equal(controller._nativeLockCounter, 0, 'ROP1-B04 also freezes the repeat phase');
        assert.deepEqual(paints.at(-1), digits);
      }
      assert.throws(() => session.dispatch({ type: 'digit', dir: direction }), /requires interaction/);
      controller.releaseNativeLockPoint();
      for (let index = 0; index < 8; index++) { wall++; frame(); }
      assert.deepEqual(session.digits, digits);
      assert.equal(controller._nativeLockCounter, 0);
    } finally { controller.destroy(); }
  });
}

test('ROP1-B04: ID4 freezes the held arrow behind its success popup until acknowledgement', () => {
  let wall = 100000;
  const paints = [], exits = [];
  const session = new MiniGameSession({ id: 4 });
  session.dispatch({ type: 'confirm' });
  session.dispatch({ type: 'setDigits', digits: [7, 3, 1] });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => wall,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onNativeLockPoint: () => ({ kind: 'up' }),
    onPaint: snapshot => { paints.push([...snapshot.digits]); },
    onExit: result => { exits.push(result); },
  });
  const frame = () => { controller.step(); controller.repeatNativeLockAfterPaint(); };
  try {
    controller.queueNativeLockPoint({ x: 107, y: 171 });
    frame();
    wall = 101001;
    frame();
    assert.deepEqual(session.digits, [9, 3, 1]);
    assert.equal(controller._nativeLockCounter, 0);
    wall = 101002;
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    for (let index = 0; index < 8; index++) {
      wall++;
      frame();
      assert.equal(session.popup, 2);
      assert.deepEqual(session.digits, [9, 3, 1], 'ROP1-B04 preserves the solved combination');
      assert.equal(controller._nativeLockCounter, 0);
      assert.deepEqual(paints.at(-1), [9, 3, 1]);
      assert.equal(exits.length, 0);
    }
    controller.routeKeyEvent({ key: 'Enter', code: 'Enter' });
    wall++;
    frame();
    assert.equal(exits.length, 1);
    assert.equal(exits[0].outcome, 'success');
    assert.deepEqual(session.digits, [9, 3, 1]);
  } finally { controller.destroy(); }
});
