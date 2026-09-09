import test from 'node:test';
import assert from 'node:assert/strict';
import { frameHost } from './helpers/s18-host.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const scheduler = { requestFrame() { return 1; }, cancelFrame() {} };

// GameFrame_PlaytimePause 0x3d714..738 adds signed currentTime-anchor;
// MC_knlCurrentTime 0x620bc..c8 reaches ftime currentTime 0x690b8.
test('ROP1-B70: production frame playtime charges monotonic elapsed and excludes negative deltas', () => {
  const h = frameHost();
  Object.assign(h.c, {
    screen: 'game', session: { gamePack: { id: 1 }, snapshot: () => ({ wait: 'dialogue' }) },
    lastSnap: { wait: 'dialogue' }, retainedNativePlaytimePaused: false,
    lastPlaytimeTick: 100000, playtimeMs: 0, halt: null, paused: false, mg: null,
    paintOwner: { busy: () => true }, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, processNativeTitleReturn: () => false,
    pendingRoomTimerResume: null, quickSaveState: null,
  });
  h.poll(100100, 1);
  assert.equal(h.c.playtimeMs, 100);
  h.poll(100200, 999999);
  assert.equal(h.c.playtimeMs, 200);
  h.poll(100150, -100000);
  assert.equal(h.c.playtimeMs, 200, 'a negative elapsed sample cannot remove playtime');
});

// MiniGame_Sla_Move's hold and MiniGame_KeyProc use MC_knlCurrentTime.
// Approved B70 changes the default controller clock without changing gates.
test('ROP1-B70: native slate default clock ignores system-time corrections', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const originalNow = Date.now;
  let mono = 10000, wall = 70000, ctl;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => mono } });
  Date.now = () => wall;
  try {
    const session = new MiniGameSession({ id: 3 });
    session.dispatch({ type: 'confirm' });
    const moves = [], dispatch = session.dispatch.bind(session);
    session.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(session, { nativeKeyRender: true, autoStart: false, scheduler });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    mono = 11100; wall = 1; ctl.step();
    assert.equal(moves[0].heldMs, 1100);
    mono = 11200; wall = 999999; ctl.step();
    assert.equal(moves[1].heldMs, 1200);
  } finally {
    ctl?.destroy(); Date.now = originalNow;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
});

// MiniGame_Process 0x53e44..64 subtracts signed elapsed from heat, so
// backward time can increase it. Exercise earned heat through controller I/O.
test('ROP1-B70: native dryer elapsed never runs backwards or adds cooling heat', () => {
  let clock = 1000;
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(session, {
    nativeDryerInput: true, now: () => clock, autoStart: false, scheduler,
  });
  try {
    ctl.press(0); clock += 1000; ctl.step();
    assert.equal(session.heat[0], 1000);
    ctl.release(); clock += session.decayDelay[0]; ctl.step();
    clock += 100; ctl.step();
    const heat = session.heat[0], elapsed = ctl.now();
    clock -= 1000; ctl.step();
    assert.equal(ctl.now(), elapsed, 'negative callback elapsed is excluded');
    assert.equal(session.heat[0], heat, 'negative cooling elapsed cannot increase heat');
  } finally { ctl.destroy(); }
});
