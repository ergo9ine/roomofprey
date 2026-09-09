import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { slateLimitsFromAssets } from '../src/minigames/index.js';
import { createMiniGameController } from '../src/minigames/controller.js';

// MiniGame_Initialize 0x55f98/0x55fb8/0x55fd4 reads widths of children
// 3/5/7 for Y too in APK; Approved ROP1-B44 (S14-02) uses heights for Y.
test('Approved ROP1-B44 (S14-02): slate limits subtract piece height for vertical limit', () => {
  const session = new MiniGameSession({ id: 3 });
  const limits = [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }];
  const dimensions = [[7, 7], [7, 7], [120, 146], [43, 24], [43, 24],
    [51, 49], [51, 49], [97, 94], [97, 94]].map(([w, h]) => ({ w, h }));
  assert.deepEqual(slateLimitsFromAssets(dimensions), limits);
  assert.deepEqual(session.snapshot().positions, limits);
  assert.deepEqual(session.snapshot().limits, limits);
  session.dispatch({ type: 'confirm' });
  for (let layer = 0; layer < 3; layer++) {
    session.dispatch({ type: 'slateMove', layer, dx: -1000, dy: -1000 });
    assert.deepEqual(session.snapshot().positions[layer], { x: 0, y: 0 });
    session.dispatch({ type: 'slateMove', layer, dx: 1000, dy: 1000 });
    assert.deepEqual(session.snapshot().positions[layer], limits[layer]);
  }
});

// MainFrame_setTouchPointTime 0x4e194..0x4e1a8 in APK omitted ID6 from the
// timestamp gate. Approved ROP1-B48 (S14-08) enables hold-repeat for ID6 too.
test('Approved ROP1-B48 (S14-08): ID6 repeats the held arrow like ID4/5', () => {
  for (const id of [4, 5, 6]) {
    let time = 2000, next = 0;
    const frames = new Map();
    const session = new MiniGameSession({ id });
    session.dispatch({ type: 'confirm' });
    const controller = createMiniGameController(session, {
      nativeKeyRender: true, now: () => time,
      scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(n) { frames.delete(n); } },
      onNativeLockPoint: () => ({ kind: 'up', index: 0 }),
      onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
    });
    const frame = ms => { time = ms; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); };
    controller.queueNativeLockPoint({ x: 100, y: 175 });
    frame(2000);
    assert.equal(session.snapshot().digits[0], 1);
    for (let i = 0; i < 5; i++) frame(3101 + i);
    assert.equal(session.snapshot().digits[0], 3, `ID${id}`);
    controller.destroy();
  }
});
