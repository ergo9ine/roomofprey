// Approved ROP1-B127 (S13-V01, round 14):
// The APK MiniGame_KeyPressed 0x53ff0 latched any ACTION_DOWN where _iKeyCode==-9999,
// ignoring repeat count (MainActivity.dispatchKeyEvent getRepeatCount() > 0 ignored by
// onHandleEvent 0x56964). MiniGame_KeyProc 0x542ac acknowledges intro popup (popup 0)
// at 0x542f8..0x54390 and result popups (popups 2/3) at 0x54360..0x5438c on OK (-5/0x35)
// or CLR (-16). In Break (ID 0) and Dry (ID 1), holding OK to break the wall or heat the
// last cell caused the subsequent auto-repeat key-down to acknowledge the success popup
// one frame after opening, dismissing it unseen.
// Approved ROP1-B127 correction: auto-repeat acknowledge keys (Enter/Space/Digit5/Escape,
// KeyboardEvent.repeat === true) never acknowledge a minigame popup; only a fresh press
// or touch does. MiniGame_KeyPressed still latches every other key into the first-key
// slot (0x54010..0x5402c) and KeyProc 0x5430c / 0x54384..0x5438c leaves a non-ack key
// latched while it is down, so a fresh OK is not admitted until that key is released.
// The latch object stays {key, code}: repeat is decided on the raw event in routeKeyEvent.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMiniGame, createMiniGameController } from '../src/minigames/index.js';

const makeScheduler = () => {
  let nextId = 1;
  const pending = new Map();
  return {
    requestFrame: (cb) => {
      const id = nextId++;
      pending.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      pending.delete(id);
    },
    flush: (t) => {
      const jobs = [...pending.values()];
      pending.clear();
      for (const job of jobs) job(t);
    },
  };
};

describe('Approved ROP1-B127: auto-repeating keys never acknowledge minigame popups', () => {
  it('Break (ID 0): held repeating OK does not acknowledge intro or result popup; fresh press acknowledges', () => {
    const session = createMiniGame(0);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // 1. Intro popup (popup === 0): auto-repeat Enter must not dismiss
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'repeat Enter must not acknowledge intro popup');

    // Fresh press of Enter dismisses intro popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter acknowledges intro popup');

    // 2. Play Break: 1 hit left to break wall
    session.counters = [14, 15, 15, 15, 15, 15];
    session.selected = 0;

    // Hit the wall
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'breaking wall opens success popup 2');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // 3. User holds OK: auto-repeat keydown arrives with repeat: true
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeat Enter must not acknowledge result popup 2');
    assert.equal(ctl.finished, false, 'controller must not finish on repeat Enter');
    assert.equal(exited, null);

    // Another repeat event in next frame
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeatedly held Enter must leave result popup open');
    assert.equal(ctl.finished, false);

    // 4. Release key and fresh press acknowledges and exits
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges result popup and finishes');
    assert.equal(exited?.outcome, 'success');
  });

  it('Dry (ID 1): held repeating OK heats gameplay cell but never acknowledges intro or result popup', () => {
    const session = createMiniGame(1);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeDryerInput: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // 1. Intro popup: repeat Enter must not dismiss
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'repeat Enter must not dismiss Dry intro popup');

    // Fresh press dismisses intro popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter dismisses Dry intro popup');

    // 2. Setup 3 regions complete, 4th region heating
    session.stages = [2, 2, 2, 1];
    session.heat = [3000, 3000, 3000, 2700];
    session.selected = 3;

    // Start heating with held OK; a later auto-repeat DOWN while popup === -1
    // must keep heating (MiniGame_KeyPressed 0x53ff0, slot already occupied).
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 2900, 'held OK heats cell in gameplay');
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'all regions stage 2 opens success popup 2');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // 3. User was holding OK through the win: auto-repeat keydown arrives
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'repeat Enter must not acknowledge result popup 2');
    assert.equal(ctl.finished, false, 'controller must not finish on repeat Enter');
    assert.equal(exited, null);

    // 4. Release and fresh press acknowledges and exits
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges result popup and finishes');
    assert.equal(exited?.outcome, 'success');
  });

  it('Lock (ID 4): auto-repeating OK does not acknowledge failure popup 3; fresh press does', () => {
    const session = createMiniGame(4);
    let nowMs = 1000;
    const scheduler = makeScheduler();
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler,
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });

    // Dismiss intro with fresh Enter
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);

    // Confirm wrong lock combination -> failure popup 3 opens
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 3, 'wrong combination opens failure popup 3');
    assert.equal(ctl.finished, false);

    // Repeated OK must not acknowledge failure popup
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().popup, 3, 'repeat Enter must not acknowledge failure popup');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);

    // Fresh Enter acknowledges failure popup
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true, 'fresh Enter acknowledges failure popup and finishes');
    assert.equal(exited?.outcome, 'failure');
  });

  it('Touch continues to acknowledge popups immediately', () => {
    // Touch on Dry intro popup
    const sDry = createMiniGame(1);
    const ctlDry = createMiniGameController(sDry, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    assert.equal(sDry.snapshot().popup, 0);
    ctlDry.queueNativeDryerPoint({ x: 50, y: 50 });
    ctlDry.step();
    assert.equal(sDry.snapshot().popup, -1, 'touch acknowledges Dry intro popup');

    // Touch on Break result popup
    const sBreak = createMiniGame(0);
    let breakExited = null;
    const ctlBreak = createMiniGameController(sBreak, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { breakExited = r; },
    });
    ctlBreak.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctlBreak.step();
    sBreak.counters = [14, 15, 15, 15, 15, 15];
    sBreak.selected = 0;
    ctlBreak.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctlBreak.step();
    assert.equal(sBreak.snapshot().popup, 2);

    ctlBreak.queueNativeWallPoint({ x: 50, y: 50 });
    ctlBreak.step();
    assert.equal(ctlBreak.finished, true, 'touch acknowledges Break result popup');
    assert.equal(breakExited?.outcome, 'success');
  });

  it('fresh and repeating keys latch as {key, code} without a repeat field', () => {
    // MiniGame_KeyPressed 0x53ff0 stores only the raw key code; the port latch
    // is {key, code}. routeKeyEvent decides KeyboardEvent.repeat on the raw event.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(Object.hasOwn(ctl._pendingNativeKey, 'repeat'), false);
    ctl.routeKeyUp({ key: 'ArrowUp', code: 'ArrowUp' });
    ctl.step();
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'Enter', code: 'Enter' });
    assert.equal(Object.hasOwn(ctl._pendingNativeKey, 'repeat'), false);
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Break intro slot so a fresh OK does not acknowledge', () => {
    // KeyProc 0x542f8..0x54310: popup 0 returns at 0x5430c for any key other
    // than OK (-5), '5' (0x35) or CLR (-16), leaving _iKeyCode latched.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'repeating ArrowRight latches under intro popup 0');
    ctl.step();
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'fresh Enter is not latched while ArrowRight occupies the slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 0, 'intro stays open while the non-ack key is down');
    ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1, 'fresh Enter acknowledges after the slot is freed');
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Break result slot so a fresh OK does not acknowledge', () => {
    const session = createMiniGame(0);
    let exited = null;
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
      onExit: (r) => { exited = r; },
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    session.counters = [14, 15, 15, 15, 15, 15];
    session.selected = 0;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, 2);
    ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
    ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' });
    ctl.step();
    assert.equal(session.snapshot().popup, 2);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowRight', code: 'ArrowRight' },
      'fresh Enter is not latched while ArrowRight occupies the result slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 2, 'result popup stays open while the non-ack key is down');
    assert.equal(ctl.finished, false);
    assert.equal(exited, null);
    ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(ctl.finished, true);
    assert.equal(exited?.outcome, 'success');
    ctl.destroy();
  });

  it('repeating non-ack keys occupy the Dry intro slot so a fresh OK does not acknowledge', () => {
    const session = createMiniGame(1);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyEvent({ key: 'ArrowLeft', code: 'ArrowLeft', repeat: true });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowLeft', code: 'ArrowLeft' });
    ctl.step();
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    assert.deepEqual(ctl._pendingNativeKey, { key: 'ArrowLeft', code: 'ArrowLeft' },
      'fresh Enter is not latched while ArrowLeft occupies the Dry intro slot');
    ctl.step();
    assert.equal(session.snapshot().popup, 0);
    ctl.routeKeyUp({ key: 'ArrowLeft', code: 'ArrowLeft' });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    ctl.destroy();
  });

  it('Break (ID 0): repeating OK during gameplay (popup -1) still hits the wall', () => {
    // After KeyProc 0x54440..0x5444c stores -9999, the next ACTION_DOWN (including
    // an OS auto-repeat) latches at MiniGame_KeyPressed 0x53ff0 and hits again.
    const session = createMiniGame(0);
    const ctl = createMiniGameController(session, {
      now: () => 1000,
      scheduler: makeScheduler(),
      nativeKeyRender: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    session.counters = [10, 15, 15, 15, 15, 15];
    session.selected = 0;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().counters[0], 11);
    assert.equal(session.snapshot().popup, -1);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    ctl.step();
    assert.equal(session.snapshot().counters[0], 12, 'repeat Enter during play still hits');
    assert.equal(session.snapshot().popup, -1);
    ctl.destroy();
  });

  it('Dry (ID 1): repeating OK during gameplay (popup -1) keeps heating the cell', () => {
    const session = createMiniGame(1);
    let nowMs = 1000;
    const ctl = createMiniGameController(session, {
      now: () => nowMs,
      scheduler: makeScheduler(),
      nativeDryerInput: true,
      autoStart: false,
    });
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    ctl.step();
    assert.equal(session.snapshot().popup, -1);
    session.stages = [2, 2, 2, 1];
    session.heat = [3000, 3000, 3000, 2700];
    session.selected = 3;
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: false });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 2900);
    assert.equal(session.snapshot().popup, -1);
    ctl.routeKeyEvent({ key: 'Enter', code: 'Enter', repeat: true });
    nowMs += 200;
    ctl.step();
    assert.equal(session.snapshot().heat[3], 3100, 'repeat Enter during play still heats');
    assert.equal(session.snapshot().popup, 2);
    assert.equal(ctl.finished, false);
    ctl.destroy();
  });
});
