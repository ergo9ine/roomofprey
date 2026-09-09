/** S18 round 2: timer/connection clocks are sampled at the native calls.
 *
 * Native:
 *  - GameFrame_TimerOn @0x501a8 samples at 0x501c4, then the TimerPause(0)
 *    and TimerPause(1) calls sample again (@0x50110-@0x50114,
 *    @0x50120-@0x50138): the construction interval is accumulated.
 *  - GameFrame_drawTimer @0x5129c calls getCurRemainTime (sample @0x500b0)
 *    for the strip/alarm remaining, then independently samples at 0x51c9c
 *    before the elapsed/expiry compare.
 *  - MiniGame_TimerSet @0x79180 samples at 0x7919c and TimerPause(1) samples
 *    again at 0x79138.
 *  - Network_checkConnTime @0x7fca0 samples at 0x7fcc0 when called from
 *    NetMenu_Render @0x81b7c/@0x81c64, after the frame's awaited art work.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createNative } from '../src/game/rop3/minigames/native.js';
import { createRoP3FrontAdapter } from '../src/ui/rop3/index.js';
import { exportRoP3Checkpoint } from '../src/game/rop3/checkpoint3.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { functionSource, objectMethodSource, hostContext } from './helpers/rop3-s18-host.js';

const ROOT = new URL('../', import.meta.url);

function quietSession() {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

function sequence(values, fallback) {
  let i = 0;
  return () => (i < values.length ? values[i++] : fallback);
}

test('S18-08: GameFrame_TimerOn banks the interval between its two clock calls', () => {
  const s = quietSession();
  s.setWallClock(sequence([1000, 1007], 1007));
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [10, 0, 0] }); // TimerOn 10 s
  assert.equal(s.game.timer2.limitMs, 10000);
  assert.equal(s.game.timer2.elapsedMs, 7,
    'TimerOn @0x501c4 -> Pause(0)/Pause(1) @0x50110/0x50120 leaves the 7 ms construction interval');
  assert.equal(s.game.timer2.paused, true, 'the clock is armed paused');
});

test('S18-08: drawTimer expiry uses the second clock sample of the same draw', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 59998, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  // advanceGameClock adds 1 ms -> remainder 1 ms at the first sample; the
  // second sample crosses 60000 and the same draw expires.
  s.setWallClock(sequence([59999, 60000], 60000));
  const fired = s.advanceGameClock(1);
  assert.equal(fired, 'expiry', 'getCurRemainTime @0x500b0 sees 1 ms, 0x51c9c sees 0 ms -> TimerGameOver');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff disarmed the chapter clock');
});

test('S18-08: MiniGame_TimerSet accumulates the interval between its two samples', () => {
  const state = createNative(6, { nowMs: 1000, clock: sequence([1000, 1007], 1007), rng: (lo) => lo, touch: 0 });
  assert.ok(state.timer, 'slot 6 armed its 10 s Press timer');
  assert.equal(state.timer.durationMs, 10000);
  assert.equal(state.timer.startMs, 1000);
  assert.equal(state.timer.accumMs, 7,
    'TimerSet @0x7919c start 1000 -> TimerPause(1) @0x79138 end 1007');
  assert.equal(state.timer.paused, true, 'construction leaves the timer paused');
});

function makeNet(clockRef) {
  const adapter = createRoP3FrontAdapter({
    publish() {},
    now: () => clockRef.t,
    content: () => ({ textBanks: {} }),
    session: {
      frontPaper: () => ({ paperMot: 0x11, changePaperState() {} }),
      frontMainSel: () => 0,
    },
  }, { net: { setOutcomeSink() {}, requestCommon() {}, requestRank() {}, requestPurchase() {} } });
  adapter.mount();
  adapter.enterNet({ conn: 7, init: 0, state: 34, connect: 7 });
  adapter.enterNet({ conn: 7, init: 0, state: 34 });
  return adapter;
}

test('S18-08: NetMenu_Render samples the connection check inside describe, after the awaited art', () => {
  const clock = { t: 1000 };
  const adapter = makeNet(clock);
  clock.t += 50000;
  const frame = adapter.frame(); // frame() must NOT sample the deadline yet
  clock.t += 1; // 50001 elapses while the host awaits the connecting art
  const calls = frame.describe({ paperMot: 0x11, lcd: { CX: 120, CY: 200, W: 240, H: 400 }, maxFrame: () => 0, frameNo: 0, text: () => '' });
  assert.equal(adapter.status().netState, 43,
    'Network_checkConnTime @0x7fcc0 samples at Render time (50001 > 50000)');
  assert.equal(calls.some((c) => c.includes('T6:16')), false,
    'the current draw still paints the connecting screen; T_SKL16 waits for the next render');
});

// GameFrame_drawTimer @0x51c94-0x51ca4: elapsed = bank + (currentTime - start)
// is evaluated at the second sample into a stack temporary (strd [sp,#0x70]
// @0x51c8c) and the bank is NOT written: each poll observes the sample gap
// exactly once. The port's elapsedMs IS that per-poll elapsed observable,
// so the current poll's gap replaces the previous one. Fresh ARM polls at
// 1050/1051 then 1100/1101 after a resume at 1000 read 51 then 101 ms.
test('S18-08: a drawTimer sample gap lands in elapsedMs exactly once, never stacked or dropped', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 102, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1100, 1101], 1101));
  assert.equal(s.advanceGameClock(50), null, 'poll 1: 51 ms < 102');
  assert.equal(s.game.timer2.elapsedMs, 51, 'poll 1 charges the 1 ms sample gap once');
  assert.equal(s.advanceGameClock(50), null, 'poll 2: native elapsed is 101 ms (< 102), not 102');
  assert.equal(s.game.timer2.elapsedMs, 101, 'poll 2 replaces the first gap with its own');
  assert.equal(s.game.timer2.limitMs, 102, 'the chapter clock did not expire one millisecond early');
});

test('S18-08: the same two polls expire exactly when the native temporary reaches the limit', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 101, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1100, 1101], 1101));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.advanceGameClock(50), 'expiry', '101 >= 101 at the second poll');
});

// GameFrame_drawTimer evaluates bank + (currentTime - start) into a STACK
// temporary (@0x51c94-0x51ca4, R twin @0x51c68-0x51c90) and never writes the
// bank back: a draw's sample gap must not be banked again at pause, must not
// be saved, and must not leak into the next draw's first-sample strip read
// ([sp,#0x78] @0x512e4). Fresh ARM draws at 1050/1051 then 1100/1101 after a
// resume at 1000 read remaining 59950 then 59900 with bank 0; a pause at 1075
// banks 75 and saves 59925.
test('S18-08: a stored draw gap is not banked again at pause and not saved', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the draw still observes its 1 ms sample gap');
  const playClock = createRoP3PlayClock();
  const context = hostContext(vm, {
    rop3: { session: s },
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlayClock: playClock,
    playtimeAdvanceRoP3, playtimePauseRoP3,
    rop3WallNow: () => 1075,
    rop3MonotonicNow: () => 1075,
    rop3PumpPerfLastMs: 1050,
    rop3PumpWallLastMs: 1050,
  }, [
    `globalThis.__seam = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`,
    functionSource('projectRoP3RunRecord'),
  ]);
  assert.equal(context.__seam.pauseRoP3Timers(true), true);
  assert.equal(s.game.timer2.elapsedMs, 75,
    'TimerPause(1) @0x5011c banks 50 + boundary 25; the draw gap stays out of the bank');
  assert.equal(s.game.timer2.paused, true);
  assert.equal(exportRoP3Checkpoint(s).timerLimitMs, 59925,
    'getTimerLimit @0x50040 saves limit - bank');
  assert.equal(context.projectRoP3RunRecord().timerLimitMs, 59925,
    'the host run record saves the same bank');
});

test('S18-08: consecutive room-idle ticks paint the first-sample remaining', () => {
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 59950, 'first draw paints 60000 - 50');
  s.setWallClock(sequence([1100, 1101], 1101));
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 59900,
    'second draw paints 60000 - 100, not 59899 from the previous draw gap');
  assert.equal(s.game.timer2.elapsedMs, 101, 'the per-poll elapsed observable is preserved');
});

test('S18-08: an R score-stop records limit minus bank, with the draw gap committed', () => {
  // Native RTimerOff @0x4ff78 banks through RTimerPause(1) @0x4ff84 BEFORE
  // storing getRTimerLimit @0x4ffd0, and the pause takes its OWN wall sample
  // (@0x4fe28) and banks now - start (@0x4fe40): with resume 1000, draw
  // 1050/1051 and stop clock 1051 the bank is 51 and +0x50 is 4949.
  const s = quietSession();
  s.game.timer2 = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimer = { limitMs: 5000, elapsedMs: 0, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = true;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  assert.equal(s.advanceGameClock(50), null);
  assert.equal(s.game.rTimer.elapsedMs, 51, 'the R draw observes its sample gap');
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [0xff, 0xff] }); // secs -1 -> score flag 1
  assert.equal(s.game.rankFlag, 1, 'GameFrame+0x4a = 1');
  assert.equal(s.game.rankFrameTimeMs, 4949, 'GameFrame+0x50 = 5000 - bank 51');
});

test('S18-08: an R score-stop banks through a later pause sample', () => {
  // Same ARM rule as above with the stop clock past the second draw sample:
  // RTimerPause(1) @0x4fe28 samples 1053 and banks 53, so +0x50 is 4947.
  const s = quietSession();
  s.game.timer2 = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimer = { limitMs: 5000, elapsedMs: 0, paused: false, loaded: true, style: 0 };
  s.game.rTimerOn = true;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051, 1053], 1053));
  assert.equal(s.advanceGameClock(50), null);
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [0xff, 0xff] }); // secs -1 -> score flag 1
  assert.equal(s.game.rankFrameTimeMs, 4947, 'GameFrame+0x50 = 5000 - bank 53');
});

test('S18-08: a record load clears the stored draw gap before the next poll', () => {
  // Native loadTimer arms a FRESH elapsed (TimerOn(limit) + Pause(1)): a draw
  // gap stored before the load must not survive into the next poll's replace
  // math (50 + (1 - 1) = 50 instead of 51).
  const s = quietSession();
  s.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
  s.game.rTimerOn = false;
  s.game.tickTimeS = -1;
  s.setWallClock(sequence([1050, 1051], 1051));
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the pre-load draw stores its gap');
  const context = hostContext(vm, { rop3: { session: s } }, [functionSource('importRoP3RunRecord')]);
  context.importRoP3RunRecord({ run: {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 0,
    timerLimitMs: 60000, rTimerLimitMs: 0,
  } }, { full: true });
  assert.equal(s.game.timer2.elapsedMs, 0, 'the load arms a fresh elapsed');
  s.pauseRoP3Timers(false); // room-idle resume edge
  s.setWallClock(sequence([2050, 2051], 2051));
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 51, 'the fresh poll charges its own gap once');
});

// GameFrame_drawTimer's alarm block calls TimerPause(1) (@0x51ca8-0x51cac),
// which takes a THIRD wall sample (@0x50120) and banks now - start (@0x50138):
// the draw's sample gap is committed, not transient, and the shipped rearm
// handler preserves the bank. Shipped SCR_M_88 F4 arms the 60 s chapter clock
// with a 20 s tick; its event-3 F11 rearms the tick at 1 s without touching
// the bank. Save and HUD readers see the committed bank whole.
let shippedMaps = null;
function alarmRearmSession() {
  shippedMaps ??= JSON.parse(fs.readFileSync(new URL('public/assets3/maps.json', ROOT), 'utf8'));
  const realMap = loadRoP3Scenario(shippedMaps).byScene.get(88);
  const quiet = {
    id: 0, imageId: 0, doors: [], conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [quiet, { ...realMap, id: 88 }], sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.mapId = 88;
  // The shipped scene 85 entry sets event 202; scene 88's event 3 takes
  // function 11 while event 615 is clear. No condition/function is replaced.
  s.execute({ id: 0, pc: 0 }, { opcode: 96, operands: [202, 0, 1] });
  // Shipped SCR_M_84 F16 sets event 606 (the 60-second tier).
  const scene84 = shippedMaps.scenes.find((v) => v.id === 84);
  for (const ins of decodeRoP3FunctionChunk(scene84.functions.chunks[16].hex)) {
    s.execute({ id: 16, pc: ins.offset }, ins);
  }
  s.setWallClock(() => 1000);
  assert.equal(s.dispatchReserved(22), true, 'shipped scene 88 timer-tier condition dispatches');
  assert.equal(s.game.timer2.limitMs, 60000, 'shipped scene 88 selects F4 (60 s tier)');
  s.pauseRoP3Timers(false);
  s.setWallClock(() => 40999);
  s.advanceGameClock(39999);
  return s;
}

function alarmRearmReads(s) {
  const context = hostContext(vm, { rop3: { session: s } }, [functionSource('projectRoP3RunRecord')]);
  return {
    checkpoint: exportRoP3Checkpoint(s).timerLimitMs,
    runRecord: context.projectRoP3RunRecord().timerLimitMs,
  };
}

test('S18-08: a shipped SCR_M_88 alarm pause commits its sample gap to the bank', () => {
  // Resume 1000, alarm draw 41049/41050, pause sample 41050: ARM banks 40050
  // and getTimerLimit @0x50040 saves 19950; the F11 rearm keeps the bank, so
  // the first resumed draw paints 19950 too.
  const s = alarmRearmSession();
  s.setWallClock(sequence([41049, 41050], 41050));
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 40050, 'TimerPause(1) @0x50138 banks 41050 - 1000');
  assert.equal(s.game.timer2.paused, true, 'the alarm holds the clock paused');
  assert.equal(s.game.tickTimeS, 1, 'shipped F11 rearmed the tick at 1 s');
  const reads = alarmRearmReads(s);
  assert.equal(reads.checkpoint, 19950, 'getTimerLimit @0x50040 saves limit - committed bank');
  assert.equal(reads.runRecord, 19950, 'the host run record saves the same bank');
  s.setWallClock(() => 41100);
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 19950, 'the first resumed draw paints the committed bank');
});

test('S18-08: a shipped SCR_M_88 alarm pause banks a later third sample', () => {
  // Same shipped path with the pause sample past the second draw sample:
  // ARM banks 41053 - 1000 = 40053 and saves 19947.
  const s = alarmRearmSession();
  s.setWallClock(sequence([41049, 41050, 41053], 41053));
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 40053, 'TimerPause(1) @0x50138 banks 41053 - 1000');
  const reads = alarmRearmReads(s);
  assert.equal(reads.checkpoint, 19947, 'getTimerLimit @0x50040 saves limit - committed bank');
  assert.equal(reads.runRecord, 19947, 'the host run record saves the same bank');
  s.setWallClock(() => 41100);
  s.tick(50);
  assert.equal(s.timerHudFrame?.remainingMs, 19947, 'the first resumed draw paints the committed bank');
});
