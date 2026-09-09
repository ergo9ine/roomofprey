import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { hostContext } from './helpers/s07-host.js';
import { nativeS18R3 } from './helpers/s18-r3-native.js';

function popupHost(id, prepare = () => {}) {
  let wall = 0;
  const events = [], paints = [];
  const c = hostContext(['startTimer', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs'], {
    GAME_PACK: { id: 1 }, timerRun: { minutes: 0 }, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    nativeMenu: { isOpen: () => false }, secondary: null, mg: null,
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
  });
  c.startTimer(1, 1); wall = 59995;
  const session = new MiniGameSession({ id });
  session.dispatch({ type: 'confirm' }); prepare(session); session.drainEffects();
  const controller = createMiniGameController(session, {
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1,
    now: () => wall, scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    onTimerPause(paused) {
      if (paused) { events.push('bank'); c.pauseTimer(); }
      else c.resumeTimer();
    },
    onEffects(effects) {
      for (const e of effects) if (e.type === 'sound') {
        events.push(e.id === 0 ? 'sound' : `sound${e.id}`);
        wall += e.id === 0 ? 10 : 2;
      }
    },
    onPaint(snap) { paints.push({ popup: snap.popup, remaining: c.timerRemainingMs(true) }); },
  });
  return { c, session, controller, events, paints, wall: () => wall };
}

// MiniGame_SetPop 0x53890/94 banks TimerPause(1) before writing popup
// at0x538a8 and calling SM_PlayEff at0x538c8. Paused drawTimer at0x3d268
// reads that bank; successful sound work cannot spend the frozen remainder.
for (const popup of [2, 3]) test(`S18-V03: ARM popup${popup} banks before its successful sound`, () => {
  assert.deepEqual(nativeS18R3('popup_order', popup), {
    order: ['bank', 'sound'], popup, remaining: 5, wall: 60005,
  });
});

for (const id of [2, 4, 5, 6]) test(`S18-V03: ID${id} wrong answer keeps its pre-sound gas remainder`, () => {
  const h = popupHost(id);
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.equal(h.session.snapshot().popup, 3);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.equal(h.wall(), 60005);
    assert.deepEqual(h.paints.at(-1), { popup: 3, remaining: 5 });
    assert.equal(h.c.timerRun.expiredWhilePaused ?? false, false);
    assert.equal(h.session.peekResult(), null);
  } finally { h.controller.destroy(); }
});

test('S18-V03: a correct puzzle answer has the same pause-before-sound rule', () => {
  const h = popupHost(2, session => { session.board = [0, 1, 2, 3, 4, 5, 6, 7, 99]; });
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: 5 });
  } finally { h.controller.destroy(); }
});

// MiniGame_Process wall0x53ecc/ed0 and steam0x53e9c/ea4 both call SetPop(2).
for (const id of [0, 1]) test(`S18-V03: ID${id} Process success banks before popup sound`, () => {
  const native = nativeS18R3('popup_order', 2, id);
  assert.deepEqual(native, { order: ['bank', 'sound'], popup: 2, remaining: 5, wall: 60005 });
  const h = popupHost(id, session => {
    if (id === 0) session.counters.fill(15);
    else session.stages.fill(2);
  });
  try {
    h.controller.step();
    assert.equal(h.session.snapshot().popup, 2);
    assert.deepEqual(h.events, ['bank', 'sound']);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: native.remaining });
  } finally { h.controller.destroy(); }
});

// MiniGame_Render 0x54dbc runs KeyProc before Process at0x54ddc.
test('S18-V03: the last wall-hit effect still runs before Process banks the result popup', () => {
  const h = popupHost(0, session => { session.counters.fill(15); session.counters[0] = 14; });
  try {
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.controller.step();
    assert.deepEqual(h.events, ['sound8', 'bank', 'sound']);
    assert.equal(h.wall(), 60007);
    assert.deepEqual(h.paints.at(-1), { popup: 2, remaining: 3 });
  } finally { h.controller.destroy(); }
});
