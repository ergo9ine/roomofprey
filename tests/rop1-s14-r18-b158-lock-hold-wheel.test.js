/**
 * Approved ROP1-B158 (S14-01): the APK hold repeat steps the wheel that is
 * selected at repeat time, not the wheel whose arrow is held, after a
 * keyboard LEFT/RIGHT selection change.
 *
 * MiniGame_Lock_ReleaseTouch 0x52b38 reads lock[6] (direction, 0x52b4c) and
 * writes the digit byte at lock[lock[0]+1]: up path 0x52bb0..0x52be4 does
 * (+1)%10, down path 0x52b70..0x52ba8 does (+9)%10; it never writes lock[0].
 * MiniGame_Render 0x54f74..0x54ffc calls it every 4th frame while the touch
 * is held >1000 ms (0x557f4 cmp #0x3e8). MiniGame_KeyProc 0x54b2c ('4'/LEFT)
 * and 0x54b50 ('6'/RIGHT) change only lock[0].
 *
 * The improvement keeps the wheel whose arrow started the hold, so the
 * repeat keeps stepping it while the keyboard moves the selection.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { lockHitFromPoint } from '../src/minigames/lock.js';

const key = value => ({ key: value, code: value });

function harness(id) {
  let time = 2000, next = 0;
  const frames = new Map();
  const session = new MiniGameSession({ id });
  let controller;
  controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { frames.set(++next, fn); return next; },
      cancelFrame(n) { frames.delete(n); },
    },
    onNativeLockPoint: point => lockHitFromPoint(
      point.x, point.y, session.snapshot().selectedDigit,
    ),
    onPaint: (_snap, { advance }) => { if (advance) controller.repeatNativeLockAfterPaint(); },
  });
  return {
    session, controller,
    frame(at) { time = at; const due = [...frames.values()]; frames.clear(); for (const fn of due) fn(); },
  };
}

function startHold(h) {
  h.controller.routeKeyEvent(key('Enter'));
  h.frame(2000);
  h.controller.routeKeyUp(key('Enter'));
  h.frame(2010);
  assert.equal(h.session.snapshot().popup, -1, 'intro dismissed');
  h.controller.queueNativeLockPoint({ x: 107, y: 171 }); // UP arrow of wheel 0
  h.frame(2050);
  assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
  assert.equal(h.session.snapshot().selectedDigit, 0);
}

for (const id of [4, 5, 6]) {
  for (const selector of [key('ArrowRight'), key('6')]) {
    test(`Approved ROP1-B158 (S14-01): ID${id} ${selector.key} keeps the held wheel repeating`, () => {
      const h = harness(id);
      try {
        startHold(h);
        // Keyboard selection change while the UP arrow is still held. The
        // caret moves to wheel 1; wheel 1 itself must not step.
        h.controller.routeKeyEvent(selector);
        h.frame(2100);
        h.controller.routeKeyUp(selector);
        assert.equal(h.session.snapshot().selectedDigit, 1);
        assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);

        // >1000 ms since the touch: repeats on the 2nd, 6th and 10th rendered
        // frame, still on wheel 0, with the selection left on wheel 1.
        const seen = [];
        for (let i = 1; i <= 12; i += 1) {
          h.frame(3000 + i * 10);
          seen.push([...h.session.snapshot().digits]);
        }
        assert.deepEqual(seen[1], [2, 0, 0], 'first repeat steps the held wheel');
        assert.deepEqual(seen[5], [3, 0, 0], 'every 4th frame keeps stepping the held wheel');
        assert.deepEqual(seen[9], [4, 0, 0], 'repeat does not move to the selected wheel');
        for (const digits of seen) assert.equal(digits[1], 0, 'wheel 1 never steps');
        assert.equal(h.session.snapshot().selectedDigit, 1, 'repeat does not re-select the held wheel');

        // Touch release closes the repeat gate.
        h.controller.releaseNativeLockPoint();
        const held = [...h.session.snapshot().digits];
        for (let i = 0; i < 8; i += 1) h.frame(4000 + i * 10);
        assert.deepEqual(h.session.snapshot().digits, held, 'release stops the repeat');
      } finally {
        h.controller.destroy();
      }
    });
  }
}
