import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { buildLockDrawList, lockHitFromPoint } from '../src/minigames/lock.js';

const key = value => ({ key: value, code: value });

// MiniGame_Render 0x54ed8..0x54f04 uses LOCK_X 0x6e67c = [40,56,72].
// Approved ROP1-B47 (S14-07): aligns digit touch rect with LOCK_X,
// making the leftmost visible pixel (100,183) selectable.
for (const id of [4, 5, 6]) {
  test(`Approved ROP1-B47 (S14-07): ID${id} first digit's visible left pixel selects it`, () => {
    let h;
    h = harness(id, {
      onNativeLockPoint: point => lockHitFromPoint(point.x, point.y, h.session.snapshot().selectedDigit),
    });
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      h.at(10);
      h.controller.routeKeyEvent(key('ArrowRight'));
      h.frame(50);
      h.controller.routeKeyUp(key('ArrowRight'));
      assert.equal(h.session.snapshot().selectedDigit, 1);
      const draw = buildLockDrawList(h.session.snapshot());
      assert.deepEqual(draw.glyphs.map(({ x, y, child }) => [x, y, child]),
        [[100, 178, 3], [116, 178, 3], [132, 178, 3]]);
      assert.deepEqual(lockHitFromPoint(100, 183, 1), { kind: 'digit', index: 0 });
      h.at(60);
      h.controller.queueNativeLockPoint({ x: 100, y: 183 });
      h.frame(100);
      assert.equal(h.session.snapshot().selectedDigit, 0, 'visible leftmost column selects the first digit');
    } finally {
      h.controller.destroy();
    }
  });
}

function harness(id, extra = {}) {
  let time = 2000, next = 0;
  const callbacks = new Map();
  const session = new MiniGameSession({ id });
  const controller = createMiniGameController(session, {
    nativeKeyRender: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
    ...extra,
  });
  return {
    session, controller,
    at(at) { time = 2000 + at; },
    frame(at) {
      time = 2000 + at;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

// MiniGame_Lock_set_LockFrm 0x52c0c..0x52c10 initializes signed16 -1.
// Approved ROP1-B46 (S14-06): port cycles 0..99 so repeat interval is always 4 renders.
for (const id of [4, 5]) {
  test(`Approved ROP1-B46 (S14-06): ID${id} held lock arrow maintains regular 4-render repeat at counter wrap`, () => {
    let h;
    h = harness(id, {
      onNativeLockPoint: point => lockHitFromPoint(point.x, point.y, h.session.snapshot().selectedDigit),
      onPaint: (_snapshot, { advance }) => { if (advance) h.controller.repeatNativeLockAfterPaint(); },
    });
    try {
      h.controller.routeKeyEvent(key('Enter'));
      h.frame(0);
      h.controller.routeKeyUp(key('Enter'));
      h.at(50);
      h.controller.queueNativeLockPoint({ x: 107, y: 171 });
      h.frame(50);
      assert.deepEqual(h.session.snapshot().digits, [1, 0, 0]);
      h.frame(1050);
      assert.equal(h.session.snapshot().digits[0], 1, 'elapsed exactly 1000ms does not repeat');
      const updates = [];
      for (let index = 0; index <= 105; index++) {
        const before = h.session.snapshot().digits[0];
        h.frame(1100 + index * 50);
        if (h.session.snapshot().digits[0] !== before) updates.push(index);
      }
      assert.deepEqual(updates, Array.from({ length: 27 }, (_, i) => i * 4));
      assert.equal(updates.at(-2) - updates.at(-3), 4, 'repeat interval remains 4 renders at counter wrap');
      h.controller.releaseNativeLockPoint();
      const digits = h.session.snapshot().digits;
      h.frame(6450);
      assert.deepEqual(h.session.snapshot().digits, digits, 'release stops repeat');
    } finally {
      h.controller.destroy();
    }
  });
}

// MiniGame_KeyPressed 0x54010..0x5403c only latches; KeyReleased 0x53f5c..0x53f60
// in APK cleared time/key before render. Approved ROP1-B45 preserves unconsumed tap.
for (const id of [2, 3, 4, 5, 6]) {
  test(`Approved ROP1-B45 (S14-05): ID${id} preserves a supported OK tap between scheduled renders`, () => {
    const h = harness(id);
    try {
      h.frame(0);
      h.at(10);
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.session.snapshot().popup, 0, 'key-down does not process the popup');
      h.at(30);
      assert.equal(h.controller.routeKeyUp(key('Enter')), true);
      h.frame(50);
      assert.equal(h.session.snapshot().popup, -1, 'short tap is consumed by the next render');
    } finally {
      h.controller.destroy();
    }
  });
}
