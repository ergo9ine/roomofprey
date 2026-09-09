import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { decodeFunctionChunk } from '../src/game/script.js';

// APK GameFrame_TimerOn 0x3d144 writes limit/anchor, calls TimerPause(0),
// and NEVER clears [GameFrame+0x18]. TimerPause(1) 0x3d10c-0x3d128 banks
// now-anchor once; TimerInit 0x3d1c0 (via TimerOff 0x3d200) clears that bank.
// drawTimer 0x3d650-0x3d684 subtracts bank AND current running elapsed.
// These expectations were also re-derived by executing those real ARM
// functions with clock/resource I/O doubles in scratch/fix/native-contracts.py.
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const names = new Set(['startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
  'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint']);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const functions = ast.body.map(n => n.declaration ?? n)
  .filter(n => n.type === 'FunctionDeclaration' && names.has(n.id.name));
assert.equal(functions.length, names.size, 'test must execute every actual clock function');
const clockSource = functions.map(n => source.slice(n.start, n.end)).join('\n');

function fixture(pack = 1) {
  let now = 1000000;
  const conds = Array.from({ length: 12 }, () => '');
  conds[0] = '01'; conds[11] = '02';
  const session = new GameSession({ mapsJson: { maps: [{ id: 900, imageId: 0,
    sprites: [], doors: [], zones: [], conditions: { chunks: conds.map((hex, id) => ({ id, hex })) },
    functions: { chunks: ['', '', '372701'].map((hex, id) => ({ id, hex })) } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
  session.loadMap(900); session.drainEffects();
  const c = vm.createContext({
    GAME_PACK: { id: pack }, Date: { now: () => now },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, secondary: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    halt: null, paused: false, mg: null, session, request: 1, gate: { isCurrent: t => t === 1 },
    isRoomIdle, lastSnap: null, syncPlacedBank() {}, ensureTrack() {}, trackKeyFor: () => null,
    syncChrome() {}, paintOwner: { busy: () => false }, renderGame() {},
  });
  vm.runInContext(clockSource, c);
  return { c, now: () => now, advance: ms => { now += ms; },
    arm(minutes) {
      session.execute({ id: 1, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(minutes) });
      const timers = session.drainEffects().filter(e => e.type === 'timer');
      assert.equal(timers.length, 1);
      const e = timers[0];
      if (e.running) c.startTimer(e.minutes, 1); else c.stopTimer();
    },
    receipt: () => ({ session, request: 1, timer: c.timerRun, mapId: 900,
      remainingMs: c.timerRemainingMs(true), consumed: false }),
  };
}

test('S24-13: TimerOn retains 60 seconds banked by TimerPause(1)', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer();
  assert.equal(h.c.timerRemainingMs(), 540000);
  h.advance(20000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 240000);
  assert.equal(h.c.timerRun.endsAt, h.now() + 240000);
  assert.equal(h.c.timerRun.running, true);
  h.advance(1000);
  assert.equal(h.c.timerRemainingMs(), 239000);
});

test('S24-13: repeated pause and paused dwell never double-charge the bank', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer();
  h.advance(20000); h.c.pauseTimer();
  h.c.resumeTimer(); h.advance(5000); h.c.pauseTimer();
  h.advance(40000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000);
});

test('S24-13: running TimerOn discards the unbanked span while retaining prior bank', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer(); h.arm(5);
  h.advance(10000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 240000, 'TimerOn replaces anchor without TimerPause(1)');
  h.advance(5000); h.c.pauseTimer(); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000);
});

test('S24-13: initial running time is not banked by a direct running rearm', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 300000);
});

test('S24-13: opcode22(0) resets the bank through TimerOff', () => {
  const h = fixture();
  h.arm(10); h.advance(60000); h.c.pauseTimer(); h.arm(0);
  h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 300000);
});

test('S24-13: a restored millisecond remainder banks only its new running span', () => {
  const h = fixture();
  // The existing restore path rounds minutes for the armed HUD marker;
  // the real clock limit is the saved remainder, not that rounded marker.
  h.c.timerRun = { running: false, endsAt: 0, minutes: 6, remainingMs: 315123 };
  h.c.resumeTimer(); h.advance(1000); h.c.pauseTimer(); h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 299000, 'no phantom 44877ms from the rounded minute marker');
});

for (const bank of [60000, 65000]) {
  test(`S24-13: bank ${bank} reaches expiry only after the existing zero-paint receipt`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1);
    assert.equal(h.c.timerRun.running, true);
    assert.equal(h.c.timerRemainingMs(), 0);
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'rearm does not dispatch expiry early');
    h.c.tickTimer(1);
    assert.equal(h.c.timerExpired, true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'tick still waits for the strip paint');
    const receipt = h.receipt();
    assert.equal(h.c.finishNativeRoomTimerPaint({ ...receipt, timer: {} }), false);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 1);
    assert.equal(getSwitchEvent(h.c.session.game, 39), 1, 'real chunk11 dispatched');
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), false, 'receipt consumed once');
    // drawTimer 0x3d62c calls TimerOff before dispatching event11.
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000, 'expiry cleared bank before retry');
  });
}

test('S24-13: pausing an already-overdue rearm preserves the signed paint and bank', () => {
  const h = fixture();
  h.arm(10); h.advance(65000); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
  assert.equal(h.c.timerRun.expiredWhilePaused, true);
  assert.equal(h.c.timerRemainingMs(true), -5000);
  h.arm(5);
  assert.equal(h.c.timerRemainingMs(), 235000, 'overdue remainder must not be charged twice');
});

for (const [bank, span, expected] of [[65000, 10000, 225000], [60000, 1000, 239000]]) {
  // GameFrame_TimerPause 0x3d0e0-0x3d140 checks the armed limit, not the
  // signed remainder. Resume reanchors at 0x3d100/0x3d104; the next pause
  // banks now-anchor at 0x3d10c-0x3d128. TimerOn 0x3d144 keeps that bank.
  test(`S24-13: armed remainder ${60000 - bank} resumes and banks ${span}ms exactly once`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
    assert.equal(h.c.timerRemainingMs(), 0, 'HUD/save duration stays clamped');
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank);
    h.advance(20000); h.c.resumeTimer();
    assert.equal(h.c.timerRun.running, true, 'an armed zero/negative timer can resume');
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank, 'paused dwell is not charged');
    const deadline = h.c.timerRun.endsAt;
    h.advance(span / 2); h.c.resumeTimer();
    assert.equal(h.c.timerRun.endsAt, deadline, 'same-state resume does not reanchor');
    h.advance(span / 2); h.c.pauseTimer();
    assert.equal(h.c.timerRun.bankedElapsedMs, bank + span);
    assert.equal(h.c.timerRemainingMs(), 0);
    assert.equal(h.c.timerRemainingMs(true), 60000 - bank - span);
    h.advance(30000); h.c.pauseTimer();
    assert.equal(h.c.timerRun.bankedElapsedMs, bank + span, 'same-state pause does not bank twice');
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0, 'pause/resume does not dispatch expiry');
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), expected);
    assert.equal(h.c.timerRemainingMs(true), expected);
  });

  // GameFrame_drawTimer 0x3d268-0x3d278 retains signed paused time;
  // only the paint tail at 0x3d620-0x3d64c performs TimerOff/event11.
  test(`S24-13: resumed remainder ${60000 - bank} still expires only through its paint receipt`, () => {
    const h = fixture();
    h.arm(10); h.advance(bank); h.c.pauseTimer(); h.arm(1); h.c.pauseTimer();
    h.c.resumeTimer(); h.advance(span); h.c.pauseTimer();
    h.c.tickTimer(1);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 0);
    const receipt = h.receipt();
    assert.equal(receipt.remainingMs, 60000 - bank - span);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), true);
    assert.equal(getSwitchEvent(h.c.session.game, 110), 1);
    assert.equal(getSwitchEvent(h.c.session.game, 39), 1);
    assert.equal(h.c.finishNativeRoomTimerPaint(receipt), false);
    h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000, 'paint-owned TimerOff reset the bank');
  });
}

test('S24-13: TimerOff stays disarmed when resume is requested', () => {
  // GameFrame_TimerInit 0x3d1d0-0x3d1e0 clears bank/limit/anchor/pause;
  // TimerPause 0x3d130-0x3d13c returns immediately for the zero limit.
  const h = fixture();
  h.arm(1); h.arm(0); h.c.resumeTimer();
  assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
});

test('S24-13: shipped gas timer arms and off match the freshly read raw VFS', () => {
  // EventMgr_setParam1 0x38860-0x38894: nonzero opcode22 minutes*60000
  // -> TimerOn; zero -> TimerOff. Raw mf/_FILE_M_17 and mf/_FILE_M_21
  // at VFS payload offsets 282440 and 297643 were re-read for this job.
  const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps;
  for (const [mapId, chunkId, offset, minutes] of [
    [17, 14, 161, 10], [17, 26, 118, 5], [17, 27, 131, 5], [21, 7, 41, 0],
  ]) {
    const chunk = maps.find(m => m.id === mapId).functions.chunks.find(c => c.id === chunkId);
    const i = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex')).find(i => i.offset === offset);
    assert.equal(i.opcode, 22);
    assert.deepEqual([...i.operands], [minutes]);
  }
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S24-13: shared host pack ${pack} retains the complete legacy timer state`, () => {
    const h = fixture(pack);
    h.arm(10); h.advance(60000); h.c.pauseTimer(); h.advance(20000); h.arm(5);
    assert.equal(h.c.timerRemainingMs(), 300000);
    assert.deepEqual({ ...h.c.timerRun }, { running: true, minutes: 5,
      endsAt: h.now() + 300000, remainingMs: 300000 });
    h.advance(1000); h.c.pauseTimer();
    assert.deepEqual({ ...h.c.timerRun }, { running: false, minutes: 5,
      endsAt: h.now() + 299000, remainingMs: 299000 });
    h.c.resumeTimer(); h.advance(300000); h.c.pauseTimer();
    const overdue = { ...h.c.timerRun };
    h.c.resumeTimer();
    assert.deepEqual({ ...h.c.timerRun }, overdue, 'legacy zero remainder still refuses resume');
  });
}
