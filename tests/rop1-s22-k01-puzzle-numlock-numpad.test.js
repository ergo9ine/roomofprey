/**
 * S22-K01: a numpad key is the phone digit of its physical code whatever
 * NumLock says.
 *
 * Native:
 * - MainActivity.toWipiKey (classes.dex code_off 0x3d634) maps Android
 *   KEYCODE_2/4/6/8 (9/11/13/15) to WIPI 50/52/54/56 ('2'..'8') and the
 *   DPAD keys 19..22 to -1..-4. NumLock is a browser-only concept.
 * - MiniGame_KeyProc 0x542ac dispatches ID2 through the table at 0x5433c to
 *   0x548b0: 0x548bc `sub r2, r2, #0x31`, 0x548c0 `cmp r2, #8`, then
 *   0x548d0 `bl MiniGame_Puz_MovCheck(cell)`. Keys '1'..'9' are cells 0..8;
 *   -1..-4 are below 0x31 and fall to 0x54438 with no tile action.
 * The production controller path (createMiniGameController, nativeKeyRender,
 * routeKeyEvent -> scheduled Render) is exercised, not a mapper copy.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';

const CENTER = [0, 1, 2, 3, 99, 5, 6, 7, 8];
const SLIDE = { type: 'sound', id: 4, reason: 'slide' };

function clock() {
  let time = 0, next = 0;
  const callbacks = new Map();
  return {
    now: () => time,
    scheduler: {
      requestFrame(callback) { callbacks.set(++next, callback); return next; },
      cancelFrame(id) { callbacks.delete(id); },
    },
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback(time);
    },
  };
}

function harness({ id = 2, active = true, board = null } = {}) {
  const time = clock(), session = createMiniGame(id), effects = [];
  if (active) session.dispatch({ type: 'confirm' });
  if (board !== null) session.board = [...board];
  session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: true, now: time.now, scheduler: time.scheduler,
    onEffects(values) { effects.push(...values); },
  });
  return { time, session, controller, effects };
}

const swapped = (board, cell) => {
  const next = [...board];
  const blank = next.indexOf(99);
  next[blank] = next[cell];
  next[cell] = 99;
  return next;
};

describe('S22-K01 ID2 puzzle: physical numpad digits move cells whatever NumLock says', () => {
  // S24-06: PC-numpad positions (2 = bottom-middle, 8 = top-middle).
  const cases = [
    ['Numpad2', 'ArrowDown', '2', 7],
    ['Numpad4', 'ArrowLeft', '4', 3],
    ['Numpad6', 'ArrowRight', '6', 5],
    ['Numpad8', 'ArrowUp', '8', 1],
  ];
  for (const [code, offKey, onKey, cell] of cases) {
    it(`${code}: NumLock-off ${offKey} and NumLock-on ${onKey} both move cell ${cell}`, () => {
      for (const event of [{ key: offKey, code }, { key: onKey, code }]) {
        const h = harness({ board: CENTER });
        try {
          assert.deepEqual(h.controller.routeKeyEvent(event), { handled: true, action: null, pending: true });
          h.time.frame();
          assert.deepEqual(h.session.snapshot().board, swapped(CENTER, cell), `${event.key}/${code}`);
          assert.deepEqual(h.effects, [SLIDE]);
          h.controller.routeKeyUp(event);
        } finally { h.controller.destroy(); }
      }
    });
  }

  it('real arrow keys have no tile action in ID2', () => {
    for (const event of [{ key: 'ArrowDown', code: 'ArrowDown' }, { key: 'ArrowLeft', code: 'ArrowLeft' },
      { key: 'ArrowRight', code: 'ArrowRight' }, { key: 'ArrowUp', code: 'ArrowUp' }]) {
      const h = harness({ board: CENTER });
      try {
        h.controller.routeKeyEvent(event);
        h.time.frame();
        assert.deepEqual(h.session.snapshot().board, CENTER, `${event.code} must not move a tile`);
        assert.deepEqual(h.effects, []);
        h.controller.routeKeyUp(event);
      } finally { h.controller.destroy(); }
    }
  });

  it('the digit row keeps its cell action with Shift reported on the key', () => {
    const h = harness({ board: CENTER });
    try {
      // Shift+2 on a US layout still reports code Digit2; the physical digit
      // wins over the altered .key. (S24-06: digit 2 = bottom-middle, cell 7.)
      h.controller.routeKeyEvent({ key: '@', code: 'Digit2' });
      h.time.frame();
      assert.deepEqual(h.session.snapshot().board, swapped(CENTER, 7));
    } finally { h.controller.destroy(); }
  });
});

describe('S22-K01 other minigames keep their D-pad actions', () => {
  it('ID0 wall: real ArrowDown and NumLock-off Numpad2 both step the selection down', () => {
    for (const event of [{ key: 'ArrowDown', code: 'ArrowDown' }, { key: 'ArrowDown', code: 'Numpad2' }]) {
      const h = harness({ id: 0 });
      try {
        assert.equal(h.session.snapshot().selected, 0);
        h.controller.routeKeyEvent(event);
        h.time.frame();
        assert.equal(h.session.snapshot().selected, 2, `${event.code}/${event.key}`);
        h.controller.routeKeyUp(event);
      } finally { h.controller.destroy(); }
    }
  });

  it('ID3 slate: real arrows still move the selected layer', () => {
    const h = harness({ id: 3 });
    try {
      h.controller.routeKeyEvent({ key: '5', code: 'Digit5' });
      h.time.frame();
      h.controller.routeKeyUp({ key: '5', code: 'Digit5' });
      assert.equal(h.session.snapshot().popup, -1);
      const before = h.session.snapshot().positions;
      h.controller.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
      h.time.frame();
      assert.notDeepEqual(h.session.snapshot().positions, before);
    } finally { h.controller.destroy(); }
  });
});
