import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

function harness(id, pressedAt) {
  let time = pressedAt, next = 0;
  const frames = new Map();
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: () => time,
    scheduler: { requestFrame(fn) { frames.set(++next, fn); return next; }, cancelFrame(n) { frames.delete(n); } },
    onNativeLockPoint: () => ({ kind: 'up', index: 0 }),
    onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
  });
  return { session, controller,
    frame(at) { time = at; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); },
  };
}

// MC_knlCurrentTime 0x620bc -> currentTime 0x690b8 reads integer seconds
// and milliseconds (0x690c8..0x690e0). Sla_Move 0x52eac..0x52eb0 is >500.
test('S14-11: slate hold compares separately quantized absolute clock samples', () => {
  for (const [pressed, rendered, step] of [[2000.1, 2500.9, 1], [2000.9, 2501.1, 3]]) {
    const h = harness(3, pressed);
    h.controller.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft' });
    h.frame(rendered);
    assert.equal(h.session.snapshot().positions[0].x, 77 - step, `${pressed} -> ${rendered}`);
    h.controller.destroy();
  }
});

// MiniGame_Render 0x54fa4..0x54fb4 subtracts integer timestamps;
// 0x557f8..0x557fc requires strictly more than 1000ms before repeating.
for (const id of [4, 5]) {
  test(`S14-11: ID${id} lock does not repeat at fractional elapsed 1000.8ms`, () => {
    const h = harness(id, 2000.1);
    h.controller.queueNativeLockPoint({ x: 100, y: 175 });
    h.frame(2000.1);
    assert.equal(h.session.snapshot().digits[0], 1);
    h.frame(3000.9);
    assert.equal(h.session.snapshot().digits[0], 1, 'integer elapsed is 1000ms');
    h.frame(3001);
    assert.equal(h.session.snapshot().digits[0], 2, 'first eligible repeat at 1001ms');
    h.controller.destroy();
  });
}
