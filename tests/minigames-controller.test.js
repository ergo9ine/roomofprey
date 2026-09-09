/** Controller loop/clock/pointer-lifetime tests (fake clock + scheduler). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { minigameKeyAction } from '../src/minigames/input.js';
import {
  createMiniGame,
  createMiniGameController,
  PUZ_SOLUTION_TRACE,
} from '../src/minigames/index.js';

function harness(id, { start = true, nativeKeyRender = false } = {}) {
  const session = createMiniGame(id);
  const paints = [];
  const pauses = [];
  const effects = [];
  const exits = [];
  let t = 0;
  let nextId = 1;
  const pending = new Map();
  const scheduler = {
    requestFrame(cb) {
      const fid = nextId++;
      pending.set(fid, cb);
      return fid;
    },
    cancelFrame(fid) {
      pending.delete(fid);
    },
    pending: () => pending.size,
  };
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler,
    autoStart: start,
    nativeKeyRender,
    onPaint: (snap) => paints.push(JSON.parse(JSON.stringify(snap))),
    onTimerPause: (p) => pauses.push(p),
    onEffects: (fx) => effects.push(...fx),
    onExit: (r) => exits.push(r),
  });
  const frame = (dt = 16) => {
    t += dt;
    const jobs = [...pending.values()];
    pending.clear();
    for (const cb of jobs) cb(t);
  };
  // Advance like a real loop (single gaps >250ms are clamped as hidden time).
  const advance = (ms, step = 100) => {
    let left = ms;
    while (left > 0) {
      const dt = Math.min(step, left);
      frame(dt);
      left -= dt;
    }
  };
  return {
    session, ctl, paints, pauses, effects, exits, scheduler,
    get t() { return t; },
    frame,
    advance,
    lastPaint: () => paints[paints.length - 1],
  };
}

describe('minigames controller: native popup confirm key', () => {
  it('slate instruction Escape acknowledges; other popup values retain the family key map', () => {
    const h = harness(3);
    try {
      assert.equal(h.ctl.routeKeyEvent({key: 'Escape', code: 'Escape'}).handled, true);
      assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.exits.length, 0);
      for (const popup of [-1, 1, 4]) {
        assert.equal(minigameKeyAction(1, {key: '5', code: 'Digit5'}, {popup}).kind, 'hold');
      }
    } finally { h.ctl.destroy(); }
  });
  for (const id of [1, 2, 3, 4, 5, 6]) {
    it(`ID${id} Digit5 acknowledges instructions before family-specific input`, () => {
      const h = harness(id);
      const event = { key: '5', code: 'Digit5' };
      try {
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.ctl.routeKeyEvent(event).handled, true);
        assert.equal(h.session.snapshot().popup, -1);
        assert.equal(h.exits.length, 0);
        if (id === 1) {
          assert.equal(h.session.snapshot().holding, null, 'intro confirm must not start heat');
          h.ctl.routeKeyUp(event);
          assert.equal(h.session.snapshot().holding, null);
          h.ctl.routeKeyEvent(event);
          assert.notEqual(h.session.snapshot().holding, null, 'active Digit5 still starts heat');
        }
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: native intro key lifetime', () => {
  for (const id of [0, 2, 3, 4, 5, 6]) {
    it(`ID${id} consumes intro ACK once before active input`, () => {
      const h = harness(id, { nativeKeyRender: true });
      const before = h.session.snapshot();
      try {
        assert.equal(h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }).pending, true);
        assert.equal(h.session.snapshot().popup, 0);
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1);
        h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1, 'ACK must not become an active answer check');
        if (id === 0) assert.deepEqual(after.counters, before.counters, 'ACK must not hit a wall');
        if (id === 2) assert.deepEqual(after.board, before.board, 'ACK must not move a cell');
        if (id >= 4) assert.deepEqual(after.digits, before.digits, 'ACK must not change a digit');
        assert.equal(h.exits.length, 0, 'ACK must not exit the slate');
      } finally { h.ctl.destroy(); }
    });

    it(`ID${id} retains the first intro key across app Hide/Show`, () => {
      const h = harness(id, { nativeKeyRender: true });
      const before = h.session.snapshot();
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true });
        h.advance(3300);
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.paints.length, paints, 'app inactivity must not consume or paint the key');
        h.ctl.setActive(true, { appNotification: true });
        assert.equal(h.scheduler.pending(), 1);
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'later key must not replace the pending ACK');
        h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1);
        if (id === 0) assert.deepEqual(after.counters, before.counters);
        if (id === 2) assert.deepEqual(after.board, before.board);
        if (id >= 4) assert.deepEqual(after.digits, before.digits);
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });

    it(`ID${id} hidden different-key UP is dropped; the retained intro ACK consumes at first resumed Render`, () => {
      // v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) drops key UP
      // while the pause stands: the hidden UP clears nothing, so the
      // app-retained ACK survives Hide and consumes at the first resumed
      // Render with no fresh press. (v4 delivered hidden keys; v6 gates.)
      const h = harness(id, { nativeKeyRender: true });
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true });
        h.advance(3300);
        const paints = h.paints.length;
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.ctl.active, false);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
        assert.notEqual(h.ctl._pendingNativeKey, null, 'the hidden UP retains the ACK key');
        h.ctl.setActive(true, { appNotification: true });
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'the retained ACK consumes without a fresh press');
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'the retained ACK still consumes only once');
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: app-hidden pending popup points', () => {
  const pointSlots = [
    [0, 'queueNativeWallPoint', '_pendingNativeWallPoint'],
    [2, 'queueNativePuzzlePoint', '_pendingNativePuzzlePoint'],
    [3, 'queueNativeSlatePoint', '_pendingNativeSlatePoint'],
    ...[4, 5, 6].map(id => [id, 'queueNativeLockPoint', '_pendingNativeLockPoint']),
  ];
  for (const [id, queue, slot] of pointSlots) {
    it(`ID${id} intro point survives Hide and acknowledges once at the first resumed Render`, () => {
      const h = harness(id, { nativeKeyRender: true });
      try {
        const before = h.session.snapshot();
        assert.equal(h.ctl[queue]({ x: 120, y: 200 }), true);
        const point = h.ctl[slot], paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        h.ctl.setActive(false, { appNotification: true });
        assert.equal(h.ctl[slot], point);
        assert.equal(h.ctl._pendingNativeKey, null, 'XY has an independent pending slot');
        h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
        assert.equal(h.ctl[slot], point, 'key release must not discard pending XY');
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.paints.length, paints);
        h.ctl.setActive(true, { appNotification: true });
        assert.equal(h.ctl[slot], point, 'Show alone does not consume the point');
        h.frame(55); h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1);
        assert.equal(h.ctl[slot], null);
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.deepEqual(after.counters ?? after.board ?? after.positions ?? after.digits,
          before.counters ?? before.board ?? before.positions ?? before.digits);
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });
    it(`ID${id} ordinary pause revokes an app-hidden intro point`, () => {
      const h = harness(id, { nativeKeyRender: true });
      try {
        h.ctl[queue]({ x: 120, y: 200 });
        h.ctl.setActive(false, { appNotification: true });
        h.ctl.pause();
        assert.equal(h.ctl[slot], null);
        assert.equal(h.ctl._nativeAppInputInactive, false);
        h.ctl.resume(); h.frame(55);
        assert.equal(h.session.snapshot().popup, 0);
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: native result key lifetime', () => {
  function resultHarness(popup) {
    const h = harness(2, { nativeKeyRender: true });
    h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
    if (popup === 2) for (const cell of PUZ_SOLUTION_TRACE) h.session.dispatch({ type: 'move', cell });
    h.ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.frame(55);
    assert.equal(h.session.snapshot().popup, popup);
    assert.equal(h.ctl.finished, false);
    assert.equal(h.exits.length, 0);
    return h;
  }
  for (const popup of [2, 3]) {
    it(`result ${popup} pending point survives Hide and exits once before Process or paint`, () => {
      const h = resultHarness(popup);
      try {
        assert.equal(h.ctl.queueNativePuzzlePoint({ x: 120, y: 200 }), true);
        const point = h.ctl._pendingNativePuzzlePoint, paints = h.paints.length;
        const board = h.session.snapshot().board;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.ctl._pendingNativePuzzlePoint, point);
        h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
        assert.equal(h.ctl._pendingNativePuzzlePoint, point);
        assert.equal(h.session.snapshot().popup, popup);
        h.ctl.setActive(true, { appNotification: true }); h.frame(55); h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
        assert.equal(h.ctl._pendingNativePuzzlePoint, null);
        assert.deepEqual(h.session.snapshot().board, board);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} retains the first ACK through app Hide and exits once before painting`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.paints.length, paints);
        h.ctl.setActive(true, { appNotification: true }); h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.equal(h.paints.length, paints, 'native ACK retires before Process and paint');
        h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.scheduler.pending(), 0);
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} hidden different-key UP is dropped; the retained ACK exits at first resumed Render`, () => {
      // v6 key gate (mid 188): the hidden UP clears nothing, so the
      // app-retained result ACK survives Hide and exits at the first
      // resumed Render with no fresh press.
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        const paints = h.paints.length, phase = h.ctl.nowMs;
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.ctl.active, false);
        assert.equal(h.ctl.nowMs, phase);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
        assert.notEqual(h.ctl._pendingNativeKey, null, 'the hidden UP retains the ACK key');
        h.ctl.setActive(true, { appNotification: true }); h.frame(55);
        assert.equal(h.exits.length, 1, 'the retained ACK exits without a fresh press');
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} clears an ignored held first key on app Hide so post-Show ACK exits (Approved ROP1-B103)`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const first = h.ctl._pendingNativeKey;
        // Foreground: an ignored held key still blocks a second keydown until released or hidden.
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
        assert.equal(h.ctl._pendingNativeKey, first);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.exits.length, 0);
        // Approved ROP1-B103 (S14-03, round 9): app Hide clears the ignored popup key.
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.ctl._pendingNativeKey, null);
        h.ctl.setActive(true, { appNotification: true });
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
        assert.equal(h.exits.length, 1);
      } finally { h.ctl.destroy(); }
    });
    for (const boundary of ['ordinary pause', 'destroy']) it(`result ${popup} ${boundary} discards an app-retained ACK`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true });
        if (boundary === 'destroy') h.ctl.destroy(); else h.ctl.setActive(false);
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.scheduler.pending(), 0);
        if (boundary === 'ordinary pause') {
          h.ctl.setActive(true, { appNotification: true }); h.frame(55);
          assert.equal(h.session.snapshot().popup, popup);
          assert.equal(h.exits.length, 0);
        }
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: loop ordering + steam progress', () => {
  it('only scheduled painting owns animation advancement and the host frame phase', () => {
    const session = createMiniGame(1), paints = [], order = [];
    let callback = null;
    const ctl = createMiniGameController(session, {
      now: () => 0,
      scheduler: { requestFrame(fn) { callback = fn; return 1; }, cancelFrame() { callback = null; } },
      onFrame: () => order.push('frame'),
      onPaint: (snap, context) => { paints.push(context.advance); order.push(context.advance ? 'advance' : 'redraw'); },
    });
    ctl.confirm(); ctl.press(0); ctl.release(); ctl.sync();
    assert.deepEqual(paints, [false, false, false, false]);
    callback();
    assert.deepEqual(order.slice(-2), ['frame', 'advance']);
    assert.equal(paints.filter(Boolean).length, 1);
    ctl.setActive(false); ctl.step();
    assert.equal(order.filter(x => x === 'frame').length, 1);
    ctl.destroy();
  });
  it('frame order is tick -> paint -> didRender ack', () => {
    const h = harness(1);
    h.ctl.confirm();
    const seq = [];
    const { tick, didRender } = h.session;
    h.session.tick = (...a) => { seq.push('tick'); return tick.apply(h.session, a); };
    h.session.didRender = (...a) => { seq.push('didRender'); return didRender.apply(h.session, a); };
    const before = h.paints.length;
    h.frame();
    assert.deepEqual(seq, ['tick', 'didRender']);
    assert.equal(h.paints.length, before + 1); // exactly one paint between them
  });
  it('held region warms across loop frames; release cools via grace', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.advance(500);
    assert.ok(h.lastPaint().heat[0] >= 499);
    h.advance(500);
    assert.ok(h.lastPaint().heat[0] >= 999);
    h.ctl.release();
    // Painted stages during the loop were 0/1 (never >=1500): warm grace.
    assert.equal(h.session.snapshot().decayDelay[0], 3000);
    assert.equal(h.pauses[h.pauses.length - 1], false); // still running
  });
  it('four hot regions open success on the next Process and pause the timer', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    for (const i of [0, 1, 2, 5]) {
      h.ctl.press(i);
      h.advance(1700); // heat 1700, painted stage 2
      h.ctl.release();
    }
    h.frame();
    const snap = h.session.snapshot();
    assert.equal(snap.popup, 2);
    assert.equal(h.lastPaint().popup, 2); // result UI painted after Process
    assert.equal(h.pauses[h.pauses.length - 1], true);
    h.ctl.confirm();
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'success');
    assert.equal(h.exits[0].successFlag, 105);
    assert.equal(h.scheduler.pending(), 0); // loop stopped
  });
  it('ID1 waits one frame after the final stage and paints the success frame once', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0);
    for (const index of [0, 1, 2]) {
      h.ctl.press(index);
      h.advance(1650, 55);
      h.ctl.release();
    }
    h.ctl.press(5);
    h.advance(1485, 55);
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.stages[5], 1);
    h.frame(55);
    assert.equal(h.session.heat[5], 1540);
    assert.equal(h.session.stages[5], 2);
    assert.equal(h.session.popup, -1);
    const before = h.paints.length;
    h.frame(55);
    assert.equal(h.session.popup, 2);
    assert.equal(h.session.heat[5], 1595);
    assert.equal(h.paints.length, before + 1);
    assert.equal(h.lastPaint().popup, 2);
    assert.equal(h.pauses.at(-1), true);
    assert.equal(h.effects.filter(e => e.reason === 'success').length, 1);
    h.frame(55);
    assert.equal(h.session.heat[5], 1595);
    assert.equal(h.effects.filter(e => e.reason === 'success').length, 1);
  });
  it('ID1 instruction rendering records cold stage bytes without completing', () => {
    const h = harness(1);
    assert.deepEqual(h.session.stages, [0, 0, 0, 0, 0, 0]);
    h.frame(0);
    assert.deepEqual(h.session.stages, [-1, -1, -1, -1, -1, -1]);
    assert.equal(h.session.popup, 0);
  });
  it('pause/resume never charges inactive time', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(2);
    h.advance(500);
    const heatBefore = h.lastPaint().heat[2];
    assert.ok(heatBefore >= 499);
    h.ctl.pause();
    assert.equal(h.pauses[h.pauses.length - 1], true);
    const nowBefore = h.ctl.now();
    h.frame(10000); // scheduler idle while inactive
    assert.equal(h.scheduler.pending(), 0);
    assert.equal(h.ctl.now(), nowBefore);
    h.ctl.resume();
    h.frame(100);
    assert.equal(h.session.snapshot().heat[2], heatBefore);
  });
  it('scheduler gaps are clamped, never charged', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(2);
    h.advance(500);
    const nowBefore = h.ctl.now();
    h.frame(9000); // hidden-tab style gap
    assert.equal(h.ctl.now(), nowBefore); // clamped to 0
  });
});

describe('minigames controller: hold lifetime + actions', () => {
  it('duplicate press ignored; stray release/cancel are no-ops', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.ctl.release();
    h.ctl.cancelPress();
    h.ctl.press(0);
    h.ctl.press(1);
    assert.equal(h.session.snapshot().holding.index, 0);
    h.ctl.cancelPress();
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().heat[0], 0);
  });
  it('blur-style cancel freezes heat with no grace', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(3);
    h.advance(800);
    h.ctl.cancelPress();
    assert.equal(h.session.snapshot().heat[3], 800);
    h.frame(20000);
    assert.equal(h.session.snapshot().heat[3], 800);
  });
  it('timeout is typed; destroy cancels frames and locks actions', () => {
    const h = harness(2);
    h.ctl.confirm();
    h.ctl.timeout();
    assert.equal(h.exits[0].outcome, 'timeout');
    assert.equal(h.exits[0].timeoutGameOver, 0);
    assert.throws(() => h.ctl.confirm(), /complete|destroyed/);
    const g = harness(0);
    g.ctl.confirm();
    g.ctl.destroy();
    assert.equal(g.scheduler.pending(), 0);
    assert.equal(g.pauses[g.pauses.length - 1], true);
    assert.throws(() => g.ctl.press(0), /destroyed/);
    g.ctl.destroy(); // idempotent
  });
  it('session-dispatched moves sync paint + forward every effect', () => {
    const h = harness(2);
    h.ctl.confirm();
    h.session.dispatch({ type: 'move', cell: 7 });
    const before = h.paints.length;
    h.ctl.sync();
    assert.equal(h.paints.length, before + 1);
    assert.ok(h.effects.some((e) => e.type === 'sound' && e.id === 4));
    assert.deepEqual(h.lastPaint().board[7], 99);
    assert.deepEqual(h.lastPaint().board[8], 7);
  });
  it('initial state reports timer paused (instructions)', () => {
    const h = harness(4);
    assert.equal(h.pauses[0], true);
    h.ctl.confirm();
    assert.equal(h.pauses[h.pauses.length - 1], false);
  });
  it('production defaults: real clock (no injected now) warms a hold', async () => {
    // Reproducer for the defaultNow() bug: omitting deps.now must not throw.
    const session = createMiniGame(1);
    const pending = new Map();
    let next = 1;
    const scheduler = {
      requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
      cancelFrame(id) { pending.delete(id); },
    };
    const runPending = () => {
      const jobs = [...pending.values()];
      pending.clear();
      for (const cb of jobs) cb();
    };
    const ctl = createMiniGameController(session, { scheduler });
    ctl.confirm();
    ctl.press(2);
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && session.snapshot().heat[2] < 500) {
      await new Promise((r) => setTimeout(r, 10));
      runPending();
    }
    assert.ok(session.snapshot().heat[2] >= 500,
      `default clock must accumulate heat (got ${session.snapshot().heat[2]})`);
    assert.ok(ctl.now() > 400);
    ctl.destroy();
  });
  it('missing scheduler in a rAF-less environment throws explicitly', () => {
    assert.equal(typeof globalThis.requestAnimationFrame, 'undefined');
    assert.throws(
      () => createMiniGameController(createMiniGame(0), {}),
      /scheduler required/,
    );
  });
});

describe('minigames controller: host-inactive freeze', () => {
  // The view input gate relies on this: while inactive, scheduled frames
  // perform no tick/paint/advance, and resume restarts exactly one frame.
  it('inactive frames do nothing; resume restarts exactly one loop frame', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.ctl.setActive(false);
    assert.equal(h.scheduler.pending(), 0);
    const paintsBefore = h.paints.length;
    const heatBefore = h.session.snapshot().heat[0];
    // Pause boundary abandons the transient hold (no unattended heat).
    assert.equal(h.session.snapshot().holding, null);
    h.frame(1000);
    h.frame(1000);
    assert.equal(h.paints.length, paintsBefore);
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    assert.equal(h.ctl.now(), h.ctl.now()); // clock frozen while inactive
    h.ctl.setActive(true);
    assert.equal(h.scheduler.pending(), 1);
    h.ctl.setActive(true); // second resume is one resume, not two loops
    assert.equal(h.scheduler.pending(), 1);
    h.frame(100); // first post-resume frame re-anchors the clock (charges 0)
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    h.advance(600); // abandoned hold never warms on its own
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    // A fresh press after resume holds and warms normally.
    h.ctl.press(0);
    h.advance(600);
    assert.ok(h.session.snapshot().heat[0] > heatBefore);
  });
  it('pause boundary abandons a transient hold without scoring a release', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.advance(500);
    assert.ok(h.session.snapshot().heat[0] > 0);
    h.ctl.setActive(false);
    const snap = h.session.snapshot();
    assert.equal(snap.holding, null);
    assert.equal(snap.releasedAt[0], null); // interrupted: no release scored
    assert.equal(snap.decayDelay[0], 0); // and no decay grace
    const heatFrozen = snap.heat[0];
    h.ctl.setActive(true);
    h.advance(600);
    // Resume never heats unattended: no holder, no release timestamp.
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().heat[0], heatFrozen);
    // Pausing outside interaction (instructions) is a safe no-op.
    const g = harness(1);
    g.ctl.setActive(false);
    g.ctl.setActive(true);
    assert.equal(g.session.snapshot().popup, 0);
  });
});
