/** Pack-3 TIMER + MAP-CHANGE faithfulness — expiry wiring (`GameFrame_TimerGameOver
 *  @0x502e8`), the drawTimer poll (`GameFrame_drawTimer @0x5129c`, alarm block
 *  @0x51334), the stimer/select lifecycle, and the op61 deferred-map driver.
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour. DEFECT
 *  pins are GREEN by design (documents wrong behaviour so it cannot be
 *  re-discovered); any fix is a DIFF in `.analysis/rop3/timer-map-faithful.md`,
 *  never an edit (src/ closed).
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset;
 *  byte-identical to `.analysis/rop4/native/libroomofprey3.arm32`). Pinned spot
 *  words live in `tests/fixtures/rop3-timer-map-faithful/native-words.json`.
 *
 *  Provenance: `.analysis/rop3/spec-port/vm-runtime.md` steps 20-26 (timers,
 *  teardown, op61), `.analysis/rop3/spec-port/shell-surfaces.md` (Render order
 *  with drawTimer(0) @0x51e30), `.analysis/rop3/spec-minigames/README.md`
 *  (LoadMiniGame pause set, MiniGame_Render forces timers running +
 *  drawTimer(1)). PC+8 is applied to every dispatch below (the addls+4 slot is
 *  the DEFAULT, never case 0).
 *
 *  Census correction this suite owns: the `timer-display` row names drawTimer
 *  @0x51334, but 0x51334 is the MID-ROUTINE alarm block — the routine ENTRY is
 *  @0x5129c (`push`, sole room bl-caller @0x51e30, minigame tail-branch @0x7dff4).
 *
 *  What this suite does NOT own: digit paint geometry (no spec, no port
 *  planner — pinned as a HOLE here, geometry owned by nobody yet); the
 *  save-codec timer bytes (`tests/rop3-save-audio-twin.test.js`); the
 *  menu-leave pause geometry; per-ending timer-gate reachability
 *  (`tests/rop3-ending-invariants.test.js`, which names @0x502e8 but pins zero
 *  guest bytes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession, ROP3_TIMER_EVENT_BIT, ROP3_TIMER_EXPIRY_CHUNK } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';
import { createMiniGame, miniKeyPressed, miniFrame, POPUP as MG_POPUP } from '../src/game/rop3/minigames/index.js';
import { createRoP3QuickSaveMachine } from '../src/ui/rop3/quicksave3.js';
import * as rop3Hud from '../src/render/rop3/hud.js';
import * as rop3Room from '../src/render/rop3/room.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop3-timer-map-faithful', 'native-words.json'), 'utf8'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${(n >>> 0).toString(16).padStart(8, '0')}`;
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

function freshRoP3() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

/** Two scenes with an empty entry chunk (parses to [], dispatches nothing). */
function navMaps() {
  const mk = (id) => ({
    id, sceneId: id, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
    functions: { count: 0, chunks: [] },
    strings: { entries: [] },
  });
  return [mk(92), mk(93)];
}

function freshNavRoP3() {
  const s = new RoP3GameSession({
    maps: navMaps(), sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(92);
  return s;
}

/** Map 0 with an entry chunk (cond 0 -> func 0) and an alarm chunk (cond 1 ->
 *  func 1): dispatchEvent(255, 1) HITS and runs the funcs[1] handler. Function
 *  bytes are [opcode, ...operands] (opcode.js); op34 = 0x22 + [lo, hi, evt]. */
function hitRoP3(funcs) {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: {
      count: 2,
      chunks: [
        { id: 0, position: 0, length: 1, hex: '00' },
        { id: 1, position: 0, length: 1, hex: '01' },
      ],
    },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

/** op34 re-arm bytes: tick seconds (s16 LE) + event id. */
function op34Rearm(seconds, evt) {
  const lo = seconds & 0xff;
  const hi = (seconds >> 8) & 0xff;
  return `22${lo.toString(16).padStart(2, '0')}${hi.toString(16).padStart(2, '0')}${evt.toString(16).padStart(2, '0')}`;
}

/** Drive one function opcode through the real execute() (entry/ins shape). */
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

/* ================= native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest3 binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

test('PC+8 applied: onFunctions dispatch @0x4ac80 -> base 0x4ac88, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4ac7c)), '0xe350006a', 'cmp r2,#0x6a @0x4ac7c (107 function opcodes)');
  assert.equal(hx(u32(0x4ac80)), '0x908ff100', 'addls pc,pc,r2,lsl#2 @0x4ac80 reads PC=0x4ac88');
  assert.equal(hx(u32(0x4ac84)), '0xea00006e', 'b default @0x4ac84 (the +4 slot, never op 0)');
  assert.equal(0x4ac80 + 8, 0x4ac88, 'table base == addls address + 8');
});

test('PC+8 applied: onConditions dispatch @0x4b560 -> base 0x4b568, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x4b55c)), '0xe3500012', 'cmp r0,#0x12 @0x4b55c (19 condition codes)');
  assert.equal(hx(u32(0x4b560)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x4b560 reads PC=0x4b568');
  assert.equal(hx(u32(0x4b564)), '0xea00001b', 'b default @0x4b564 (the +4 slot, never code 0)');
  assert.equal(0x4b560 + 8, 0x4b568, 'table base == addls address + 8');
});

/* ================= expiry terminus @0x502e8 ================= */

test('native TimerGameOver @0x502e8: bit 44 + TimerOff + checkAndDoEvent(0xFF, 3)', () => {
  assert.equal(hx(u32(0x502e8)), '0xe92d4010', 'push @0x502e8 (TimerGameOver entry)');
  assert.equal(hx(u32(0x502ec)), '0xe3a0002c', 'mov r0,#0x2c @0x502ec (event BIT 44, not pack-1 110)');
  assert.equal(hx(u32(0x502f0)), '0xe3a01001', 'mov r1,#1 @0x502f0 (set, then TimerOff)');
  assert.equal(hx(u32(0x502f8)), '0xebffffe5', 'bl TimerOff @0x502f8');
  assert.equal(hx(u32(0x502fc)), '0xe3e00000', 'mvn r0,#0 @0x502fc (trigger -1/255, entry)');
  assert.equal(hx(u32(0x50300)), '0xe3a01003', 'mov r1,#3 @0x50300 (condition chunk 3, not pack-1 11)');
  assert.equal(branchTarget(0x502f8), 0x50294, 'TimerOff callee @0x50294');
  assert.equal(branchTarget(0x50308), 0x4be10, 'tail b @0x50308 -> checkAndDoEvent @0x4be10');
});

test('native TimerOff @0x50294 disarms the tick-alarm pair to -1', () => {
  assert.equal(hx(u32(0x50294)), '0xe92d4010', 'push @0x50294 (TimerOff entry)');
  assert.equal(hx(u32(0x502c0)), '0xe3e03000', 'mvn r3,#0 @0x502c0 (disarm -1)');
  assert.equal(hx(u32(0x502c4)), '0xe5c13000', 'strb @0x502c4 (tickEvtNum byte)');
  assert.equal(hx(u32(0x502c8)), '0xe1c230b0', 'strh @0x502c8 (tickTime halfword)');
});

test('native initTimeGameOver @0x4194c is a bx-lr NO-OP (pack-2 wipe NOT ported)', () => {
  assert.equal(hx(u32(0x4194c)), '0xe12fff1e', 'bx lr @0x4194c: the name is a stub, implement nothing');
  assert.equal(typeof freshRoP3()._applyRoP3TimeGameOverReset, 'undefined',
    'port correctly has no time-reset wipe (pack-2 @0x435ec machinery does not apply)');
});

test('port expiry constants are pack-3 (44 / chunk 3), never pack-1/2', () => {
  assert.equal(ROP3_TIMER_EVENT_BIT, 0x2c, 'mov r0,#0x2c @0x502ec');
  assert.equal(ROP3_TIMER_EXPIRY_CHUNK, 3, 'mov r1,#3 @0x50300');
  assert.notEqual(ROP3_TIMER_EVENT_BIT, 110, 'never RoP1 bit 110');
  assert.notEqual(ROP3_TIMER_EXPIRY_CHUNK, 13, 'never RoP2 chunk 13');
});

/* ================= the detector is the drawTimer poll ================= */

test('drawTimer ENTRY is @0x5129c (census @0x51334 is the mid-routine alarm block)', () => {
  assert.equal(hx(u32(0x5129c)), '0xe92d4ff0', 'push @0x5129c (drawTimer entry)');
  assert.equal(hx(u32(0x51334)), '0xe59f69dc', 'GOT _iTimerTickTime load @0x51334 (alarm block head)');
  assert.equal(hx(u32(0x5134c)), '0xe3a02ffa', 'mov r2,#0x3e8 @0x5134c (tick seconds * 1000 ms)');
});

test('room-idle calls drawTimer(0) once per frame from GameFrame_Render @0x51e30', () => {
  assert.equal(hx(u32(0x51e2c)), '0xe3a00000', 'mov r0,#0 @0x51e2c (room arg)');
  assert.equal(hx(u32(0x51e30)), '0xebfffd19', 'bl drawTimer @0x51e30');
  assert.equal(branchTarget(0x51e30), 0x5129c, 'room caller lands on the @0x5129c entry');
});

test('minigame play tail-calls drawTimer(1) @0x7dff4 (native mid-minigame poll)', () => {
  assert.equal(hx(u32(0x7dfe8)), '0xe3a00001', 'mov r0,#1 @0x7dfe8 (minigame arg)');
  assert.equal(hx(u32(0x7dff4)), '0xeaff4ca8', 'b drawTimer @0x7dff4 (tail, inside MiniGame_Render)');
  assert.equal(branchTarget(0x7dff4), 0x5129c, 'minigame tail lands on the @0x5129c entry');
});

test('only drawTimer and TimePlus reach TimerGameOver (two firers, both byte-pinned)', () => {
  assert.equal(hx(u32(0x51ce8)), '0xeafff97e', 'b TimerGameOver @0x51ce8 (drawTimer expiry tail)');
  assert.equal(branchTarget(0x51ce8), 0x502e8, 'drawTimer expiry -> @0x502e8');
  assert.equal(hx(u32(0x51df0)), '0xeafff93c', 'b TimerGameOver @0x51df0 (TimePlus negative-limit path)');
  assert.equal(branchTarget(0x51df0), 0x502e8, 'TimePlus expiry -> @0x502e8');
});

test('drawTimer and TimePlus share one paint tail @0x511fc', () => {
  assert.equal(hx(u32(0x511fc)), '0xe92d4010', 'push @0x511fc (shared countdown-paint subroutine)');
  assert.equal(hx(u32(0x513e4)), '0xeaffff84', 'b paint @0x513e4 (drawTimer tail)');
  assert.equal(branchTarget(0x513e4), 0x511fc, 'drawTimer tail -> @0x511fc');
  assert.equal(hx(u32(0x51ddc)), '0xeafffd06', 'b paint @0x51ddc (TimePlus tail)');
  assert.equal(branchTarget(0x51ddc), 0x511fc, 'TimePlus tail -> @0x511fc');
});

/* ================= op31 chapter-timer arm (SECONDS, not minutes) ================= */

test('op31[secs>0] arms limitMs = secs*1000, paused-loaded (TimerOn tail)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // 60 s chapter timer, style 0
  assert.equal(s.game.timer2.limitMs, 60000, 'smulbb *0x3e8 @0x45ba0 (SECONDS, never RoP2 60000)');
  assert.equal(s.game.timer2.elapsedMs, 0);
  assert.equal(s.game.timer2.paused, true, 'TimerOn arms PAUSED (TimerPause(0)-then-(1) tail)');
  assert.equal(s.game.timer2.loaded, true);
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'timer');
  assert.equal(fx.limitMs, 60000);
});

test('op31[<=0] on a fresh session is a TimerOff NO-OP', () => {
  const s = freshRoP3();
  runOp(s, 31, [0, 0, 0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false, 'nothing was ever loaded: native ble TimerOff');
});

test('op31[<=0] after arming clears the clock AND both alarm bytes', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 18]); // arm the tick alarm first
  runOp(s, 31, [0, 0, 0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.tickTimeS, -1, 'TimerOff disarms @0x502c4/0x502c8');
  assert.equal(s.game.tickEvtNum, -1);
});

/* ================= op34 tick alarm (unconditional write) ================= */

test('op34 writes both alarm bytes even with the timer off', () => {
  const s = freshRoP3();
  runOp(s, 34, [8, 0, 18]);
  assert.equal(s.game.tickTimeS, 8, '_iTimerTickTime s16 SECONDS @0x4b084');
  assert.equal(s.game.tickEvtNum, 18, '_iTimerTickEvtNum @0x4b098');
  assert.equal(s.game.timer2.limitMs, 0, 'no gating on whether the timer runs');
});

/* ================= cond 10 (two banks, off-guard, mode 0) ================= */

test('cond 10 with limit64 == 0 is FALSE without reading remain', () => {
  const s = freshRoP3();
  const cond = (secs, mode) => s.evaluateCondition(
    { code: 10, operands: Uint8Array.from([secs & 0xff, mode & 0xff]), offset: 0 }, 0);
  for (const secs of [1, 8, 44]) assert.equal(cond(secs, 0), false);
});

test('cond 10 mode 0 is remain < secs*1000 (strict); limit source is the script operand', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // limit 60000 ms
  const cond = (secs, mode) => s.evaluateCondition(
    { code: 10, operands: Uint8Array.from([secs & 0xff, mode & 0xff]), offset: 0 }, 0);
  assert.equal(cond(8, 0), false, 'remain 60000 !< 8000');
  s.game.timer2.elapsedMs = 52001; // remain 7999
  assert.equal(cond(8, 0), true, 'remain 7999 < 8000 (mov r4,#0x3e8 @0x4b838 threshold)');
  s.game.timer2.elapsedMs = 52000; // remain 8000
  assert.equal(cond(8, 0), false, 'strict: equal does NOT pass');
});

/* ================= VM clock: accrue / pause / resume ================= */

test('advanceGameClock accrues only while armed and unpaused; rejects bad deltas', () => {
  const s = freshRoP3();
  assert.equal(s.advanceGameClock(50), null, 'limit 0: no-op');
  runOp(s, 31, [60, 0, 0]);
  assert.equal(s.advanceGameClock(50), null, 'armed-but-paused: frozen (TimerOn tail)');
  s.pauseRoP3Timers(false); // room-idle resume edge (tick() @vm-rop3.js:1705)
  s.advanceGameClock(1000);
  assert.equal(s.game.timer2.elapsedMs, 1000);
  s.pauseRoP3Timers(true);
  assert.equal(s.advanceGameClock(1000), null, 'paused: frozen');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  // MC_knlCurrentTime / getCurRemainTime are signed: a backward wall step
  // lengthens the native remainder instead of being rejected.
  s.pauseRoP3Timers(false);
  s.advanceGameClock(-400);
  assert.equal(s.game.timer2.elapsedMs, 600, 'backward wall step rewinds elapsed');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 59400);
  assert.throws(() => s.advanceGameClock(Number.NaN), RangeError);
});

/* ================= poll: alarm once, then expiry ================= */

test('room-idle poll: an alarm MISS keeps the pair armed and held paused, retried every poll', () => {
  // Native @0x5138c dispatches with the pair intact and @0x51394 beq takes
  // the tail WITHOUT disarming on a miss (skips @0x51cb4); the pause from
  // @0x51368-78 stands, so the next room-idle poll retries. The expiry arm
  // is unreachable while armed: @0x51348 beq only enters it with tick -1 AT
  // POLL ENTRY, so even a past-limit clock reports the alarm, never expiry.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 18]);
  s.pauseRoP3Timers(false);
  const fired = s.advanceGameClock(53000); // remain 7000 < 8000
  assert.equal(fired, 'alarm-silent', 'alarm trips; silent = chunk 18 has no loaded map (honest miss)');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'miss keeps the pair (@0x51394 beq)');
  assert.equal(s.game.timer2.paused, true, 'active timer held paused on the miss (@0x51368 arm)');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(s.advanceGameClock(0), null, 'zero delta: no poll');
  s.pauseRoP3Timers(false); // room-idle resume edge
  assert.equal(s.advanceGameClock(1000), 'alarm-silent', 'retry: still armed, still trips');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'still armed after the retry');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(6000), 'alarm-silent', 'past the limit but armed at entry: alarm, NOT expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry while the tick is armed (@0x51348 gate)');
  assert.equal(s.game.timer2.limitMs, 60000, 'TimerOff has not run');
});

test('one poll fires ONE event: a frame crossing both lines reports the alarm; expiry waits for the next poll', () => {
  // Native alarm-hit tail @0x51cc8 branches to the @0x513d8 return (then the
  // @0x511fc paint tail) — it NEVER falls through to the expiry engine, and
  // the expiry engine has no other entry than the @0x51348 poll-start gate.
  // (The old pin asserted a same-poll 'alarm-silent+expiry'; the binary
  // refutes it. Pack 2 keeps its own sibling pin — different native.)
  const s = hitRoP3(['', '']); // cond 1 -> func 1 (empty handler: HIT, no re-arm)
  runOp(s, 31, [60, 0, 0]); // 60000 ms chapter timer
  runOp(s, 34, [8, 0, 1]); // 8 s tick alarm -> chunk 1
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1000), null, 'remain 59000: neither line crossed');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no early expiry while armed');
  assert.equal(s.advanceGameClock(59000), 'alarm', 'one poll trips both lines but reports ONE event');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1], 'hit with no re-arm consumes (@0x51cb4)');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 NOT set on the alarm poll (@0x51cc8 return)');
  assert.equal(s.game.timer2.limitMs, 60000, 'TimerOff has not run');
  assert.equal(s.wait, null);
  assert.equal(s.funcQueue.length, 0, 'empty handler drained synchronously');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1), 'expiry', 'elapsed already past the limit: expiry on the NEXT poll');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x502f8');
  assert.equal(s.game.timer2.loaded, false);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
});

test('R-timer expiry fires TimerGameOver on the selected R clock (R kept selected+loaded)', () => {
  // Native R arm @0x51c40-0x51c64 compares the R limit vs R elapsed and
  // branches to the SHARED TimerGameOver @0x502e8, which runs the CHAPTER
  // TimerOff (@0x502f8) and leaves the R selector/loaded bytes untouched.
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s selected
  assert.equal(s.game.rTimerOn, true);
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(4999), null, 'R elapsed below its limit: silent');
  assert.equal(s.advanceGameClock(1), 'expiry', 'R elapsed reaches its limit: TimerGameOver');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'chapter TimerOff terminus (@0x502f8, even for R expiry)');
  assert.equal(s.game.rTimerOn, true, 'R selector untouched by TimerGameOver');
  assert.equal(s.game.rTimer.loaded, true, 'R stays loaded (cells keep accruing until RTimerOff)');
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
});

test('only the SELECTED clock expires: an expired chapter under a live R stays silent', () => {
  // Native reads the +0x58 selector ONCE at @0x51c34 and polls that clock
  // alone; both wall clocks accrue, but the unselected chapter crossing its
  // limit converts nothing.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // chapter 60 s
  runOp(s, 33, [0x58, 0x02]); // R 600 s (0x0258) selected
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(60000), null, 'chapter elapsed past its limit, R selected: silent');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry from the unselected clock');
  assert.equal(s.game.timer2.limitMs, 60000, 'chapter TimerOff has not run');
  assert.equal(s.advanceGameClock(540000), 'expiry', 'R reaches its own limit: expiry');
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
});

test('hit re-arm rule: keep iff the STALE remaining clears the new threshold (equality consumes)', () => {
  // Native hit path @0x51398-0xd4 re-reads the pair AFTER the handler: tick
  // <= 0 disarms (@0x513a8 -> @0x51cb4), otherwise the STALE remaining (read
  // before the dispatch) is compared against the NEW threshold — keep iff
  // strictly greater (@0x513c0 bgt), equality consumes (@0x513d4 bls).
  const s = hitRoP3(['', op34Rearm(5, 1)]); // handler re-arms (5 s, chunk 1)
  runOp(s, 31, [60, 0, 0]);
  runOp(s, 34, [8, 0, 1]);
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(52001), 'alarm', 'remain 7999 < 8000 trips');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [5, 1], 'stale 7999 > new 5000: KEEP');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(3000), 'alarm', 'remain 4999 < 5000 trips again');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1], 'stale 4999 < new 5000: CONSUME');
  const t = hitRoP3(['', op34Rearm(7, 1)]); // handler re-arms exactly the stale line
  runOp(t, 31, [60, 0, 0]);
  runOp(t, 34, [8, 0, 1]);
  t.pauseRoP3Timers(false);
  assert.equal(t.advanceGameClock(53000), 'alarm', 'remain 7000 < 8000 trips');
  assert.deepEqual([t.game.tickTimeS, t.game.tickEvtNum], [-1, -1], 'stale 7000 == new 7000: CONSUME');
});

/* ================= op32 TimePlus (chapter-only, strict-negative tails) ================= */

test('op32 adjusts the CHAPTER limit even while R is selected', () => {
  // Native @0x51d40 ldrd / @0x51d64 strd touch [frame,#0x10] (chapter)
  // unconditionally; the +0x58 selector gates ONLY the pause on the armed
  // negative path (@0x51d8c-0x51d9c).
  const s = freshRoP3();
  runOp(s, 31, [61, 0, 0]); // chapter 61 s
  runOp(s, 33, [0x58, 0x02]); // R 600 s selected
  runOp(s, 32, [3, 0, 0]); // -3 s
  assert.equal(s.game.timer2.limitMs, 58000, 'chapter moved by the delta');
  assert.equal(s.game.rTimer.limitMs, 600000, 'R untouched while selected');
  assert.equal(s.effects.at(-1).limitMs, 58000, 'timerPlus reports the chapter limit');
});

test('op32 to a negative limit with the tick disarmed game-overs; exact 0 stays silent', () => {
  // Native @0x51d6c blt proceeds ONLY on a strictly negative sum (exact 0
  // pops silent); disarmed takes @0x51d84 beq -> @0x51dec -> TimerGameOver
  // @0x51df0. TimePlus has NO loaded gate: even a fresh 0 - 3 s tail-fires
  // (TimerInit then zeroes the cells, so later polls stay silent).
  const s = freshRoP3();
  runOp(s, 31, [2, 0, 0]); // chapter 2 s, tick disarmed
  runOp(s, 32, [3, 0, 0]); // -3 s -> limit -1000
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'TimerGameOver bit (@0x502ec)');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerInit zeroed the cells (@0x50224)');
  assert.equal(s.game.timer2.loaded, false);
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44));
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(99999), null, 'zeroed clock: later polls stay silent');
  assert.equal(s.effects.filter((e) => e.type === 'timerExpiry').length, 1, 'fired exactly once');
  const f = freshRoP3();
  runOp(f, 32, [3, 0, 0]); // fresh 0 - 3 s, tick disarmed
  assert.equal(getSwitchEventRop3(f.game, 44), 1, 'no loaded gate: fresh TimePlus-negative game-overs');
  assert.equal(f.game.timer2.limitMs, 0, 'TimerInit zeroed the unloaded cells too');
  const z = freshRoP3();
  runOp(z, 31, [3, 0, 0]);
  runOp(z, 34, [8, 0, 18]); // armed tick must ALSO survive exact 0
  runOp(z, 32, [3, 0, 0]); // -3 s -> limit exactly 0
  assert.equal(z.game.timer2.limitMs, 0);
  assert.deepEqual([z.game.tickTimeS, z.game.tickEvtNum], [8, 18], 'exact 0: pair kept, nothing dispatched');
  assert.equal(getSwitchEventRop3(z.game, 44), 0);
  assert.equal(z.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  const zd = freshRoP3();
  runOp(zd, 31, [3, 0, 0]); // disarmed + exact 0: still silent (blt not taken)
  runOp(zd, 32, [3, 0, 0]);
  assert.equal(getSwitchEventRop3(zd.game, 44), 0, 'exact 0 with no alarm: no game-over');
});

test('S02-V02: twenty 6s penalties to 120s timer reach exact 0 and cancel countdown permanently', () => {
  // ORIGINAL-BUG P3-S02-R2-V02: GameFrame_TimerTimePlus @0x51d60 tests only high word;
  // exact zero returns at 0x51d70 without expiry, and GameFrame_drawTimer @0x513f4
  // treats limit 0 as stopped.
  const s = freshRoP3();
  runOp(s, 31, [120, 0, 0]); // scene 23 entry F0: 120s chapter timer
  runOp(s, 34, [1, 0, 3]); // 1s alarm
  assert.equal(s.game.timer2.limitMs, 120000);
  for (let i = 0; i < 20; i += 1) {
    runOp(s, 32, [6, 0, 0]); // scene 23 C8 -> F18: -6s penalty
  }
  assert.equal(s.game.timer2.limitMs, 0, '20 penalties reach exactly 0');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 NOT set on exact 0');
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(60000), null, 'countdown is permanently cancelled: wall clock does not expire');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'bit 44 remains clear');
});

test('op32 to a negative limit with the tick armed fires the alarm and KEEPS it (TimePlus rule)', () => {
  // Native armed tail @0x51d88-0xd0 pauses the SELECTED clock, dispatches
  // with the pair intact, keeps on a miss (@0x51db8) and disarms on a hit
  // ONLY iff the re-read tick is <= 0 (@0x51dbc-0xd0 strble/strhle — NO
  // threshold compare, unlike the drawTimer hit rule). Pause keeps its
  // limit guard (negative never pauses, @0x50140-0x5014c).
  const s = hitRoP3(['', '']); // empty handler: HIT, no re-arm
  runOp(s, 31, [2, 0, 0]); // chapter 2 s
  runOp(s, 34, [8, 0, 1]); // alarm armed
  s.pauseRoP3Timers(false); // running (limit still positive)
  runOp(s, 32, [3, 0, 0]); // -3 s -> limit -1000
  assert.equal(s.game.timer2.limitMs, -1000, 'chapter limit went negative');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 1], 'post-tick 8 > 0: KEEP (no threshold compare)');
  assert.equal(s.game.timer2.paused, false, 'negative chapter Pause(1) is a no-op: still running');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'armed tail never game-overs');
  const r = hitRoP3(['', '']); // R-selected twin: the pause follows the selector
  runOp(r, 31, [2, 0, 0]);
  runOp(r, 33, [0x58, 0x02]); // R 600 s selected
  runOp(r, 34, [8, 0, 1]);
  r.pauseRoP3Timers(false);
  runOp(r, 32, [3, 0, 0]); // chapter -> -1000, alarm armed
  assert.equal(r.game.timer2.limitMs, -1000, 'chapter moved, not R');
  assert.equal(r.game.rTimer.limitMs, 600000, 'R limit untouched');
  assert.deepEqual([r.game.tickTimeS, r.game.tickEvtNum], [8, 1], 'post-tick 8 > 0: KEEP');
  assert.equal(r.game.rTimer.paused, true, 'SELECTED R paused (@0x51d94 bne -> RTimerPause(1))');
  assert.equal(r.game.timer2.paused, false, 'negative chapter not paused');
});

test('op32 inside a running event misses instead of throwing (busy)', () => {
  // Native checkAndDoEvent returns 0/1 and never throws; the TimePlus tails
  // run with the script still on the frame (op32 IS a function opcode), so a
  // busy dispatch is a MISS that keeps the pair — the script continues. The
  // busy gate is [em+0x34] != 0 (the live script cursor, refused before the
  // chunk lookup @0x4bcb4; sole writer tick @0x4bdb4, never cleared mid-wait).
  const s = hitRoP3(['', '']);
  runOp(s, 31, [2, 0, 0]);
  runOp(s, 34, [8, 0, 1]);
  s.pauseRoP3Timers(false);
  s.wait = 'dialogue'; // synthetic busy: an event owns the frame
  s.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  s.game.eventKind = 2; // stale trigger latch (OnEventMsgOkKey)
  assert.equal(runOp(s, 32, [3, 0, 0]), 1, 'op32 returns through the busy miss (never throws)');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 1], 'busy miss keeps the pair');
  assert.equal(s.game.timer2.limitMs, -1000, 'the limit move still applied');
  assert.equal(s.game.eventKind, 255, 'busy miss still latches the trigger (strb @0x4be24 precedes the check)');
  s.wait = null; // the event ends: the held alarm retries on the next poll
  s.funcQueue = [];
  s.pauseRoP3Timers(false);
  assert.equal(s.advanceGameClock(1), 'alarm', 'retry after the event: HIT, no re-arm -> consume');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [-1, -1]);
  const d = hitRoP3(['', '']); // disarmed twin: in-event TimePlus-negative game-overs, no throw
  runOp(d, 31, [2, 0, 0]);
  d.wait = 'dialogue';
  d.funcQueue.push({ id: 0, pc: 0, instructions: [] });
  d.game.eventKind = 2; // stale trigger latch
  assert.equal(runOp(d, 32, [3, 0, 0]), 1, 'TimerGameOver tail runs inside the event (never throws)');
  assert.equal(getSwitchEventRop3(d.game, 44), 1, 'bit 44 set');
  assert.equal(d.game.timer2.limitMs, 0, 'chapter TimerOff ran');
  assert.equal(d.game.eventKind, 255, 'expiry miss still latches the trigger (strb @0x4be24)');
});

/* ================= op33 R-stop (rank split, cells preserved) ================= */

test('op33 scored stop records the rank and preserves the R cells', () => {
  // Native RTimerOff(1) @0x4ff78: +0x4a = 1 (@0x4ffc0), +0x50 = remaining
  // (@0x4ffd0), RTimerInit(0) preserves limit/elapsed (@0x4fee4 beq), +0x58
  // off. The shipped completion opcode is op33[255,255] (i16 -1, scene 82).
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s
  runOp(s, 34, [8, 0, 18]); // armed tick must survive the stop untouched
  s.pauseRoP3Timers(false);
  s.advanceGameClock(700);
  runOp(s, 33, [0xff, 0xff]); // secs -1 -> score flag 1
  assert.equal(s.game.rankFlag, 1, 'GameFrame+0x4a = 1');
  assert.equal(s.game.rankFrameTimeMs, 4300, 'GameFrame+0x50 = remaining 5000 - 700');
  assert.equal(s.game.rTimer.limitMs, 5000, 'R limit preserved (Init(0))');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'R elapsed preserved (Init(0))');
  assert.equal(s.game.rTimer.loaded, false, '+0x49 cleared');
  assert.equal(s.game.rTimerOn, false, '+0x58 selector off');
  assert.deepEqual([s.game.tickTimeS, s.game.tickEvtNum], [8, 18], 'tick pair untouched by RTimerOff');
  assert.equal(s.effects.at(-1).on, false);
  s.pauseRoP3Timers(false); // resume edge must NOT revive the stopped R
  assert.equal(s.game.rTimer.paused, true, 'stopped R stays frozen');
  assert.equal(s.advanceGameClock(99999), null, 'no accrual, no poll after the stop');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'elapsed frozen');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry from the stopped clock');
});

test('op33 zero stop clears the rank word, keeps the flag, preserves the R cells', () => {
  // Native RTimerOff(0): ONLY the +0x50 word zeroes (@0x4ff9c — +0x4a is
  // UNTOUCHED on this path), Init(0) preserves the cells, selector off.
  const s = freshRoP3();
  runOp(s, 33, [5, 0]); // R 5 s
  s.game.rankFlag = 1; // stale scored stop
  s.game.rankFrameTimeMs = 4242;
  s.pauseRoP3Timers(false);
  s.advanceGameClock(700);
  runOp(s, 33, [0, 0]); // secs 0 -> score flag 0
  assert.equal(s.game.rankFrameTimeMs, 0, '+0x50 word cleared');
  assert.equal(s.game.rankFlag, 1, '+0x4a untouched on the flag-0 path');
  assert.equal(s.game.rTimer.limitMs, 5000, 'R limit preserved (Init(0))');
  assert.equal(s.game.rTimer.elapsedMs, 700, 'R elapsed preserved (Init(0))');
  assert.equal(s.game.rTimer.loaded, false, '+0x49 cleared');
  assert.equal(s.game.rTimerOn, false, '+0x58 selector off');
});

test('fireTimerExpiry: busy throws, pre-zero throws, sampled-zero fires', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.wait = 'dialogue';
  assert.throws(() => s.fireTimerExpiry(), /event busy/, 'drawTimer never runs under EventMgr');
  s.wait = null;
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/, 'clock must reach zero first');
  s.game.timer2.elapsedMs = 60000;
  s.fireTimerExpiry();
  assert.equal(getSwitchEventRop3(s.game, 44), 1);
  assert.equal(s.game.timer2.limitMs, 0);
});

/* ================= firing contexts: dialogue / select / menu freeze ================= */

test('chapter clock freezes under dialogue (EventMgr owns the frame, no drawTimer)', () => {
  const s = hitRoP3(['', '380000']);
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.dispatchEvent(255, 1); // dialogue event dispatch pauses both countdowns
  assert.equal(s.wait, 'dialogue', 'dialogue wait is active');
  assert.equal(s.game.timer2.paused, true, 'OnMsgEvent/checkAndDoEvent pauses Timer+RTimer');
  assert.equal(s.advanceGameClock(60000), null, 'frozen while the event owns the frame');
  assert.equal(s.game.timer2.elapsedMs, 1000);
});

test('chapter clock freezes under select (STimer owns the popup, chapter untouched)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  // EventMgr_OnMsgEvent @0x41f54 pauses Timer+RTimer when the event opens;
  // the select op runs inside that event, so its clocks are already paused.
  s.pauseRoP3Timers(true);
  runOp(s, 87, [15, 40, 41, 42, 7]); // 15 s select
  assert.equal(s.wait, 'select');
  s.tick(50); // event-frame advance touches ONLY the select countdown
  assert.equal(s.game.timer2.elapsedMs, 1000, 'chapter frozen while the select popup is up');
});

test('menu-equivalent pause freezes the chapter clock; room-idle tick resumes', () => {
  // The freeze is HOST-enforced: app.js never calls tick()/advanceGameClock
  // while a menu/leaf owns the frame (the native GameMenu element replaces the
  // room frame, so the GameFrame_Process resume edge never runs). tick()
  // itself always resumes on its room-idle branch, so it must never be called
  // under a menu — pinned here by calling only the pause seam while "open".
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.pauseRoP3Timers(true); // GameMenu_OnMsgOpen TimerPause(1)+RTimerPause(1); host stops ticking
  assert.equal(s.advanceGameClock(60000), null, 'frozen under the menu');
  assert.equal(s.game.timer2.elapsedMs, 1000, 'no accrual while paused');
  s.pauseRoP3Timers(false); // menu close: GameFrame_Process resume edge
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 1050, 'accrues again after close');
});

/* ================= D1 FIXED: the chapter clock runs mid-minigame ================= */

test('D1 (moved forward): MiniGame_Render forces the clocks running each PLAY frame; the drawTimer(1) arg gate sits ABOVE alarm+expiry', () => {
  // MOVE-BACK-MEANS: this block replaces the frozen-clock defect pin. It goes
  // back ONLY if the words below stop matching the shipped guest3 binary (the
  // force site mov r0,#0 @0x7dfe0 / bl TimerPause @0x7dfe4, or the arg gate
  // cmp @0x5132c / bne @0x51330), or if an engine entry ABOVE the @0x51330
  // gate is ever found — until then the clock runs and the engine waits.
  // Native, pack 3's OWN reading (the pack-2 mode-1 fix with its alarm-live
  // rule is NOT copied): MiniGame_Render @0x7dd98, PLAY arm past the popup
  // gate (@0x7dfc8 ldr r3,[r4,r5]; @0x7dfc8-ish ldrsb [ctx+4]; @0x7dfcc cmn
  // #1; @0x7dfd0 bne @0x7dff8 skips the block while a popup is up):
  // @0x7dfd4 bl @0x50064 (TimerIsPaused: @0x5006c ldrb [frame+0x28]); paused
  // -> @0x7dfe0 mov r0,#0 + @0x7dfe4 bl @0x500dc TimerPause(0) (resume, wall
  // rebase @0x50110/@0x50114); already running -> @0x7e044 bl @0x4fdd4
  // (RTimerIsPaused: @0x4fddc ldrb [frame+0x48]) -> @0x7e050 mov r0,r4(=0) +
  // @0x7e054 bl @0x4fde4 RTimerPause(0). Then @0x7dfe8 mov r0,#1 and the tail
  // @0x7dff4 b @0x5129c drawTimer(1). drawTimer stores the arg at @0x512a4
  // and gates on it at @0x5132c/@0x51330 (bne @0x513ec = plain return): the
  // alarm block (@0x51334 head, @0x5134c *1000, fire @0x51368/@0x51ca8) AND
  // the expiry engine (@0x51348 beq @0x51c34, @0x51ccc limit-vs-elapsed,
  // @0x51ce8 b @0x502e8) live BELOW that gate, and @0x51334 has no branch
  // entry (fall-through only) while @0x51c34 has exactly the @0x51348 one:
  // mid-play the clock ACCRUES and NOTHING FIRES. Expiry converts on exit
  // via the first room-idle drawTimer(0) (@0x51e2c/@0x51e30) poll.
  for (const [va, want, note] of [
    [0x7dfcc, '0xe3730001', 'cmn r3,#1 @0x7dfcc (popup gate: ctx+4 == -1 only)'],
    [0x7dfe0, '0xe3a00000', 'mov r0,#0 @0x7dfe0 (resume arg)'],
    [0x7dfe4, '0xebff483c', 'bl TimerPause @0x7dfe4'],
    [0x5006c, '0xe5d00028', 'ldrb [frame+0x28] @0x5006c (chapter paused byte)'],
    [0x500dc, '0xe92d40d0', 'GameFrame_TimerPause entry @0x500dc'],
    [0x7e050, '0xe1a00004', 'mov r0,r4(=0) @0x7e050 (R resume arg)'],
    [0x7e054, '0xebff4762', 'bl RTimerPause @0x7e054'],
    [0x4fddc, '0xe5d00048', 'ldrb [frame+0x48] @0x4fddc (R paused byte)'],
    [0x4fde4, '0xe92d40d0', 'GameFrame_RTimerPause entry @0x4fde4'],
    [0x512a4, '0xe58d0068', 'str r0,[sp,#0x68] @0x512a4 (drawTimer stores its arg)'],
    [0x5132c, '0xe35b0000', 'cmp fp,#0 @0x5132c (the arg test)'],
    [0x51330, '0x1a00002d', 'bne @0x51330 -> plain return @0x513ec'],
    [0x51348, '0x0a000239', 'beq @0x51348 -> expiry engine, UNDER the gate'],
    [0x51c34, '0xe5d53058', 'ldrb [frame+0x58] @0x51c34 (expiry engine head)'],
    [0x51ccc, '0xe5953014', 'ldr limit @0x51ccc (the only chapter expiry detector)'],
    [0x51e2c, '0xe3a00000', 'mov r0,#0 @0x51e2c (GameFrame_Render drawTimer(0) arg)'],
    [0x51e30, '0xebfffd19', 'bl GameFrame_drawTimer @0x51e30'],
  ]) assert.equal(hx(u32(va)), want, note);
  assert.equal(branchTarget(0x51e30), 0x5129c, 'GameFrame_Render+0x30 lands on GameFrame_drawTimer @0x5129c');
  assert.equal(branchTarget(0x7dfe4), 0x500dc, 'force site lands on GameFrame_TimerPause @0x500dc');
  assert.equal(branchTarget(0x7e044), 0x4fdd4, 'running-branch reads RTimerIsPaused @0x4fdd4');
  assert.equal(branchTarget(0x7e054), 0x4fde4, 'force site lands on GameFrame_RTimerPause @0x4fde4');
  assert.equal(branchTarget(0x7dfd0), 0x7dff8, 'popup up: bne skips force+tail entirely');
  assert.equal(branchTarget(0x51330), 0x513ec, 'arg!=0 returns ABOVE the @0x51334 alarm block');
  assert.equal(branchTarget(0x51348), 0x51c34, 'tickTime==-1 reaches expiry only below the gate');

  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // 60 s chapter timer
  runOp(s, 34, [8, 0, 18]); // tick alarm at 8 s remaining
  runOp(s, 23, [0, -1]);    // minigame slot 0 mount (pauses unless id 1/12)
  assert.equal(s.wait, 'yield');
  s.tick(50); // next-frame interception: LoadMiniGame + initTemp
  assert.equal(s.wait, 'minigame', 'request tears down to the minigame handoff');
  assert.equal(s.game.timer2.paused, true, 'load pause latched (@0x7d08c/@0x7d094)');
  assert.equal(s.game.timer2.elapsedMs, 0, 'the mount frame is a LOAD frame, never a PLAY frame');
  assert.equal(s.advanceGameClock(50), null, 'drawTimer(1) never returns a fire verdict');
  assert.equal(s.game.timer2.paused, false, 'the first PLAY frame lifts the pause at the native moment (@0x7dfe4)');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) @0x50114 re-anchors the first PLAY frame');
  s.advanceGameClock(50);
  assert.equal(s.game.timer2.elapsedMs, 50, 'every following running PLAY interval accrues');
  assert.equal(s.game.tickTimeS, 8, 'the alarm stays ARMED, unconsumed: @0x51334 is unreachable with arg 1');
  assert.equal(s.game.tickEvtNum, 18);
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry while the @0x51330 gate suppresses @0x51c34');
  assert.equal(s.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false,
    'nothing fires mid-play — the pack-2 alarm-live edge was correctly NOT ported');
});

test('D1 (moved forward): crossing the limit mid-minigame converts to expiry on the FIRST room-idle poll after exit (bit 44, TimerOff, trigger 255 / chunk 3)', () => {
  // The old pin promised this flip: the chapter time is SPENT while playing
  // and the native's only detector — the room-idle drawTimer(0) poll
  // (@0x51e2c/@0x51e30 -> @0x51ccc compare -> @0x51ce8 b TimerGameOver
  // @0x502e8) — converts it on the first frame back. Both halves: the gate
  // REJECTS mid-play (elapsed past limit, bit 44 still 0, clock still armed)
  // and ACCEPTS on exit (bit 44, TimerOff, checkAndDoEvent(0xFF, 3)).
  const s = freshNavRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.game.timer2.elapsedMs = 59900; // 100 ms of chapter time left
  runOp(s, 23, [0, -1]);
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  s.advanceGameClock(50); // first PLAY render restamps the load-paused anchor
  assert.equal(s.advanceGameClock(100), null, 'crossing the limit mid-play fires nothing (arg gate)');
  assert.equal(s.game.timer2.elapsedMs, 60000, 'the 100 ms accrued, not gifted');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no mid-play conversion (the gate rejects)');
  assert.equal(s.game.timer2.limitMs, 60000, 'still armed: TimerOff has not run');
  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 requests loader4');
  const seen = [];
  const origDispatch = s.dispatchEvent.bind(s);
  s.dispatchEvent = (trigger, eventId) => { seen.push([trigger, eventId]); return origDispatch(trigger, eventId); };
  s.tick(50); // loader frame: LoadFrame_Process + Finalize + destination Render (GameFrame_Render @0x51e30 drawTimer(0))
  assert.equal(s.wait, null, 'the destination room is now idle');
  assert.ok(seen.some(([t, e]) => t === 255 && e === 3),
    'the expiry tailed checkAndDoEvent(0xFF, 3) (mvn @0x502fc, mov r1,#3 @0x50300, b @0x50308)');
  assert.equal(getSwitchEventRop3(s.game, 44), 1, 'mov r0,#0x2c @0x502ec');
  assert.equal(s.game.timer2.limitMs, 0, 'bl TimerOff @0x502f8');
  assert.equal(s.game.timer2.loaded, false);
  assert.ok(s.effects.some((e) => e.type === 'timerExpiry' && e.eventBit === 44), 'timerExpiry effect surfaced');
});

test('D1 (scope): the resume edge is the minigame frame ONLY — quicksave/menu/dialogue pauses still freeze', () => {
  // The load pause lifts at the native moment (a PLAY frame of a mounted
  // minigame); every OTHER step-26 pause owner (QuickSave_OnMsgOpen seam,
  // GameMenu, EventMgr) keeps its freeze — the fix must not become a global
  // unpause.
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  s.pauseRoP3Timers(true); // quicksave/menu pause seam — the room frame owner is NOT the minigame
  assert.equal(s.advanceGameClock(60000), null, 'paused room clock still never accrues');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  s.wait = 'dialogue'; // EventMgr owns the frame: drawTimer never runs at all (A4)
  assert.equal(s.advanceGameClock(60000), null, 'no minigame-frame resume leaks into dialogue');
  assert.equal(s.game.timer2.paused, true, 'the quicksave pause stands');
  assert.equal(s.game.timer2.elapsedMs, 1000);
});

/* ================= SB-03 / P3-C04: modal clocks (minigame result + quicksave) ================= */

test('native: MiniGame_SetPop banks BEFORE the popup byte; QuickSave_OnMsgOpen pauses the trio', () => {
  // [SB-03/P3-C04] Read directly off guest3.arm32. SetPop @0x7b268: same-value
  // early return (@0x7b294 beq -> 0x7b2d0); the -1 (PLAY) arm stores the byte
  // ONLY (@0x7b29c beq -> 0x7b2d4, no pause calls = pure re-anchor); every
  // other value runs RTimerPause(1) @0x7b2a4, TimerPause(1) @0x7b2ac and the
  // ctx TimerPause(1) @0x7b2b4 BEFORE `strb [ctx+4]` @0x7b2c8. TimerPause(1)
  // banks (ldrd accum @0x5011c -> strd @0x50138); TimerPause(0) re-stamps the
  // start (strd @0x50114). Render's popup gate @0x7dfc8/0x7dfd0 sits AFTER the
  // slot renderer, so the transition frame is banked at the SetPop instant.
  assert.equal(hx(u32(0x7b294)), '0x0a00000d', 'beq same-popup -> early return @0x7b294');
  assert.equal(branchTarget(0x7b294), 0x7b2d0);
  assert.equal(hx(u32(0x7b298)), '0xe3700001', 'cmn r0,#1 @0x7b298');
  assert.equal(branchTarget(0x7b29c), 0x7b2d4, 'PLAY arm: store-only @0x7b2d4');
  assert.equal(branchTarget(0x7b2a4), 0x4fde4, 'SetPop -> RTimerPause(1) @0x7b2a4');
  assert.equal(branchTarget(0x7b2ac), 0x500dc, 'SetPop -> TimerPause(1) @0x7b2ac');
  assert.equal(branchTarget(0x7b2b4), 0x790f8, 'SetPop -> ctx TimerPause(1) @0x7b2b4');
  assert.equal(hx(u32(0x7b2c8)), '0xe5c34004', 'strb popup byte AFTER the pause trio @0x7b2c8');
  assert.equal(hx(u32(0x5011c)), '0xe1c462d0', 'TimerPause(1) ldrd accum @0x5011c');
  assert.equal(hx(u32(0x50138)), '0xe1c422f0', 'TimerPause(1) strd banked accum @0x50138');
  assert.equal(hx(u32(0x50114)), '0xe1c401f8', 'TimerPause(0) re-stamps start @0x50114');
  assert.equal(hx(u32(0x7dfc8)), '0xe1d330d4', 'Render popup gate ldrsb [ctx+4] @0x7dfc8');
  assert.equal(branchTarget(0x7dfd0), 0x7dff8, 'popup up: bne -> DrawPopUp (no drawTimer) @0x7dfd0');
  // QuickSave_OnMsgOpen @0x530cc mode-0 arm (mode 1 falls into the same trio):
  assert.equal(branchTarget(0x53128), 0x500dc, 'QuickSave -> TimerPause(1) @0x53128');
  assert.equal(branchTarget(0x53130), 0x4fde4, 'QuickSave -> RTimerPause(1) @0x53130');
  assert.equal(branchTarget(0x53138), 0x4fc94, 'QuickSave -> PlaytimePause(1) @0x53138');
  // Dismiss re-anchors on the GameFrame_Process room edge (resume trio):
  assert.equal(branchTarget(0x51f28), 0x4fde4, 'Process -> RTimerPause(0) @0x51f28');
  assert.equal(branchTarget(0x51f34), 0x4fc94, 'Process -> PlaytimePause(0) @0x51f34');
  assert.equal(branchTarget(0x51f40), 0x500dc, 'Process -> TimerPause(0) @0x51f40');
});

test('SB-03/P3-C04: the result transition banks the final PLAY frame, freezes the dwell, re-anchors on return', () => {
  // The reducer half (native.js SetPop): a real Press slot-6 timeout leaves
  // PLAY for the failure popup and records the pause trio's effect.
  let mini = createMiniGame(6, { nowMs: 0 });
  mini = miniKeyPressed(mini, -5, 0); // intro OK -> PLAY
  assert.equal(mini.popup, MG_POPUP.PLAY);
  let nowMs = 0;
  while (mini.popup === MG_POPUP.PLAY && nowMs < 30000) { nowMs += 50; mini = miniFrame(mini, nowMs).state; }
  assert.equal(mini.popup, MG_POPUP.FAILURE, 'timeout earns the failure popup');
  assert.equal(mini.roomTimersPaused, true, 'SetPop banked + paused the room clocks at the transition');
  // The VM half, driven exactly as the fixed host drives it: PLAY frames
  // accrue through advanceGameClock; the transition frame banks its wallMs
  // and pauses; the dwell is never called; PLAY/exit re-anchors only.
  const s = freshNavRoP3();
  runOp(s, 31, [100, 0, 0]); // 100 s chapter clock
  runOp(s, 23, [6, -1]); // Press slot 6 launch (load pause)
  s.tick(50);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  s.advanceGameClock(50); // first PLAY render: resume only (fresh anchor)
  assert.equal(s.game.timer2.elapsedMs, 0);
  for (let i = 0; i < 199; i += 1) s.advanceGameClock(50); // running PLAY intervals
  s.bankRoP3Timers(50); // the transition frame: banked without resume/poll
  s.pauseRoP3Timers(true); // SetPop's pause trio
  assert.equal(s.game.timer2.elapsedMs, 10000, '200 PLAY frames banked in full (the old host lost the 200th)');
  assert.equal(s.game.timer2.paused, true, 'VM clocks frozen for the result dwell');
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'no expiry converts behind the popup (arg-1 gate)');
  s.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(s.wait, 'loader', 'ExitMiniGame @0x7d5a0 requests loader4');
  const banked = s.game.timer2.elapsedMs;
  s.tick(50); // loader frame: LoadFrame_Process + Finalize + destination Render
  assert.equal(s.game.timer2.elapsedMs, banked, 'the load frame does not bank or resume the clocks');
  // [audit fix, codex A-03] The first room-idle frame is the resume edge:
  // TimerPause(0) @0x50114 restamps the anchor — it POLLS but accrues
  // ~nothing; accrual starts with the next frame. The dwell is never charged.
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, banked, 'the resume frame accrues nothing (fresh anchor)');
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, banked + 50, 'accrual resumes from the new anchor');
});

test('SB-03/P3-C04: in-room quicksave freezes chapter/R until dismiss (real session + machine)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  assert.equal(s.game.timer2.paused, false, 'running at room idle');
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun: () => true },
    session: s, // the real VM: pauseRoP3Timers(flag) with flag === true pauses
  });
  const open = machine.requestQuickSave({ mode: 0 });
  assert.equal(open.ok, true);
  assert.equal(s.game.timer2.paused, true, 'QuickSave_OnMsgOpen pause trio reached the VM (flag = true)');
  // Even a stray room-path advance cannot accrue or expire while paused:
  assert.equal(s.advanceGameClock(60000), null, 'frozen: no accrual, no poll');
  assert.equal(s.game.timer2.elapsedMs, 1000);
  assert.equal(getSwitchEventRop3(s.game, 44), 0, 'expiry cannot fire into the open notice');
  machine.tick(50); machine.tick(50); // BUSY -> PROCESS -> DONE (write)
  assert.equal(machine.saveStep, 1);
  const rel = machine.handleKey(-5); // OK dismisses (QuickSave_KeyPressed @0x53020)
  assert.equal(rel.closed, true);
  assert.equal(machine.popup, null, 'dismissed: the room-idle resume edge owns the clocks again');
});

test('SB-03/P3-C04: host wiring banks the transition frame and never ticks under the quicksave notice', () => {
  // Supplemental seam inventory. The actual host branches and ordering
  // execute with the VM/reducers/save codec in rop3-sb03-boundaries.test.js.
  assert.match(appSrc, /miniStateAfter\.popup === ROP3_MG_POPUP\.PLAY && !miniStateAfter\.done\) \{\s*rop3Session\.minigameAdvanceClock\(sliceWallMs\);/,
    'PLAY frames still accrue through drawTimer(1), on the room slice wall');
  assert.match(appSrc, /!doneBeforeStep && \(s\.done \|\| \(popupBeforeStep === 'play' && s\.popup !== 'play'\)\)/,
    'rop3MiniStep banks at every SetPop/Exit instant (including result -> done)');
  assert.match(appSrc, /minigameBankClock\(deltaMs\) \{\s*try \{ rop3\.session\.bankRoP3Timers\(deltaMs\);/,
    'rop3Session exposes the TimerPause(1) bank lane for transitions');
  assert.match(appSrc, /pauseRoP3Timers\(flag\) \{\s*try \{[\s\S]{0,2000}?flag === true[\s\S]{0,800}?rop3\.session\.bankRoP3Timers\(wholeMs\)/,
    'the pause seam samples the boundary and banks pending running room time at modal opening');
  assert.match(appSrc, /else if \(snap\.wait === null && rop3Host\.saves\?\.quickSavePopup\) \{/,
    'room-idle slices do not tick (resume+accrue+poll) under the quicksave notice');
  const quicksaveSrc = fs.readFileSync(path.join(ROOT, 'src/ui/rop3/quicksave3.js'), 'utf8');
  assert.ok(quicksaveSrc.includes("callSeam(this.session, 'pauseRoP3Timers', true)"),
    'the machine passes flag = true (QuickSave_OnMsgOpen r0 = 1)');
  const stepBody = appSrc.slice(appSrc.indexOf('function rop3MiniStep('), appSrc.indexOf('async function resolveRoP3Minigame('));
  assert.ok(stepBody.indexOf('minigameBankClock') !== -1
    && stepBody.indexOf('minigameBankClock') < stepBody.indexOf('resolveRoP3Minigame(s)'),
    'the step banks before the resolver unmounts (ExitMiniGame banks @0x7d578, loads @0x7d5a0)');
});

test('native MiniGame_SetPop 0x7b268 freeze path pauses room timers without banking again or pausing playtime', () => {
  // MiniGame_SetPop @0x7b268 calls RTimerPause(1) @0x7b2a4, TimerPause(1) @0x7b2ac, MiniGame_TimerPause(1) @0x7b2b4,
  // but NEVER calls PlaytimePause. In the port, SetPop freezes the timers (rop3.session.pauseRoP3Timers(true))
  // without re-banking room pending time or invoking PlaytimePause.
  const s = freshNavRoP3();
  s.game.timer2 = { limitMs: 100000, elapsedMs: 100, paused: false, loaded: true, style: 1 };
  s.game.rTimer = { limitMs: 50000, elapsedMs: 50, paused: false, loaded: true, style: 0 };
  s.wait = 'minigame';
  s.pauseRoP3Timers(true);
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.rTimer.paused, true);
  assert.equal(s.game.timer2.elapsedMs, 100, 'freezes without banking');
  assert.equal(s.game.rTimer.elapsedMs, 50);
});

test('audit fix A-02: bankRoP3Timers collects only running clocks (paused banks zero, never polls)', () => {
  // Native TimerPause(1): the paused-byte compare (@0x500fc) returns at
  // @0x50100 BEFORE the banking arm — a result before the first PLAY render
  // (clocks still load-paused) accrues zero, exactly like a direct SetPop
  // on a paused clock.
  const s = freshNavRoP3();
  runOp(s, 31, [100, 0, 0]);
  runOp(s, 23, [6, -1]);
  s.tick(50); // minigame mount: load pause latched, never resumed
  assert.equal(s.game.timer2.paused, true);
  s.bankRoP3Timers(10001); // the first-render result frame's interval
  assert.equal(s.game.timer2.elapsedMs, 0, 'load-paused: banks zero');
  assert.equal(s.game.timer2.paused, true, 'and stays paused');
  // Running clocks bank in full, with no poll side effects:
  const r = freshRoP3();
  runOp(r, 31, [60, 0, 0]);
  runOp(r, 34, [8, 0, 18]); // alarm armed at 8 s remaining
  r.pauseRoP3Timers(false);
  r.advanceGameClock(1000);
  r.bankRoP3Timers(52000); // crosses the alarm line (53000 > 52000 mark)
  assert.equal(r.game.timer2.elapsedMs, 53000, 'running interval banked');
  assert.equal(r.game.tickTimeS, 8, 'banking never polls: the alarm stays armed');
  assert.equal(r.effects.some((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry'), false);
  // Signed wall arithmetic: a backward correction rewinds the banked time.
  r.bankRoP3Timers(-1000);
  assert.equal(r.game.timer2.elapsedMs, 52000, 'signed bank');
  assert.throws(() => r.bankRoP3Timers(Number.NaN), RangeError);
});

test('peek slots 1/12 skip the load pause and then play IDENTICALLY (the force block has no slot check)', () => {
  // MiniGame_LoadMiniGame @0x7d068: cmp #0xC @0x7d070 / cmpne #1 @0x7d074 /
  // beq @0x7d084 -> @0x7d098 skips TimerPause(1) @0x7d08c + RTimerPause(1)
  // @0x7d094. MiniGame_Render then treats every slot the same, so peek frames
  // accrue on an already-running clock and the arg gate still suppresses the
  // engine: the peek slots gain the SAME no-free-time (and same no-fire) rule.
  assert.equal(hx(u32(0x7d070)), '0xe350000c', 'cmp r0,#0xC @0x7d070');
  assert.equal(hx(u32(0x7d074)), '0x13500001', 'cmpne r0,#1 @0x7d074');
  assert.equal(hx(u32(0x7d084)), '0x0a000003', 'beq skip-pause @0x7d084');
  assert.equal(hx(u32(0x7d088)), '0xe3a00001', 'mov r0,#1 @0x7d088');
  assert.equal(hx(u32(0x7d08c)), '0xebff4c12', 'bl TimerPause(1) @0x7d08c');
  assert.equal(hx(u32(0x7d094)), '0xebff4b52', 'bl RTimerPause(1) @0x7d094');
  assert.equal(branchTarget(0x7d084), 0x7d098, 'ids {1,12} jump BOTH pauses');
  for (const id of [1, 12]) {
    const s = freshRoP3();
    runOp(s, 31, [60, 0, 0]);
    s.pauseRoP3Timers(false);
    runOp(s, 23, [id, -1]);
    s.tick(50);
    assert.equal(s.wait, 'minigame');
    assert.equal(s.game.timer2.paused, false, `slot ${id}: no TimerPause (cmp #1 / #0xC @0x7d068)`);
    assert.equal(s.advanceGameClock(50), null);
    // The launch frame is still a room GameFrame_Process frame (wait is set
    // during the tick), so it banks its slice; the first PLAY render adds 50.
    assert.equal(s.game.timer2.elapsedMs, 100, `slot ${id}: launch + PLAY frames accrue like every other slot`);
    assert.equal(getSwitchEventRop3(s.game, 44), 0, `slot ${id}: arg-1 gate still fires nothing`);
  }
});

/* ================= select countdown (STimer) ================= */

test('op87 untimed (operand 0) never ticks: limit -1000', () => {
  const s = freshRoP3();
  runOp(s, 87, [0, 40, 41, 42, 7]);
  assert.equal(s.select.timerLimitMs, -1000, '0 -> 0xFFFF unlimited (no STimer arm)');
  assert.equal(s.advanceGameTime(999999), null);
});

test('op87 timed (15 s) commits the cursor row on timeout like the OK key', () => {
  const s = freshRoP3();
  runOp(s, 87, [15, 40, 41, 42, 7]);
  assert.equal(s.select.timerLimitMs, 15000, 'secs*1000 (smulbb @0x431a0)');
  // [rop3-parity-select] armed PAUSED (STimerPause(1) @0x431b8): no countdown
  // while the cursor is "none"; drawSelect @0x49474 resumes it once a row is
  // under the cursor; drawSTimer @0x48d64 expires below one second (floor).
  assert.equal(s.advanceGameTime(20000), null, 'paused while no row is highlighted');
  s.moveSelectCursor(-s.select.selected); // row 0
  assert.equal(s.advanceGameTime(50), null, 'resume frame');
  assert.equal(s.advanceGameTime(14000), null, '1000 ms left -> 1 s');
  assert.equal(s.advanceGameTime(1), 'timeout', '14001 ms elapsed (999 ms left) commits');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('select close drops the whole countdown (closeEvtPopup -1 contract @0x419d8)', () => {
  const s = freshRoP3();
  runOp(s, 87, [15, 40, 41, 42, 7]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  assert.equal(s.select, null, 'no STimer state outlives the popup');
  assert.equal(s.wait, null);
});

/* ================= DEFECT: no countdown paint planner, no production caller ================= */

test('DEFECT PIN (green): the port has no chapter-countdown paint and calls none', () => {
  // Native paints every room-idle frame (Render @0x51e30 -> drawTimer(0) ->
  // paint tail @0x511fc) and mid-minigame (drawTimer(1) tail @0x7dff4); the
  // minigame renderer only emits a host-owned `roomTimer` placeholder.
  // Player impact: timed chapters show NO countdown — death by invisible clock.
  // (Pack 2 at least owns an uncalled planner; pack 3 owns nothing.)
  // FIX MEANS: a rop3 countdown planner (entry @0x5129c gate bytes, paint
  // @0x511fc digit source/origin) fed with derived remainingMs from a
  // production render path; this test then names its module.
  for (const [name, mod] of [['hud.js', rop3Hud], ['room.js', rop3Room]]) {
    const timerExports = Object.keys(mod).filter((k) => /timer/i.test(k));
    assert.deepEqual(timerExports, [], `${name} exports no timer readout (${Object.keys(mod).length} exports checked)`);
  }
  for (const file of ['src/render/rop3/hud.js', 'src/render/rop3/room.js']) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const needle of ['drawTimer', 'remainingMs', '0x5129c', '0x511fc', 'countdown']) {
      assert.equal(src.includes(needle), false, `${file} never mentions '${needle}'`);
    }
  }
  // FIXED for the minigame frame: drawTimer(1) (@0x7dff4 tail) now paints the
  // strip through timerhud.js from the host-read clock (move back means the
  // minigame frame drops the countdown again).
  const mini = fs.readFileSync(path.join(ROOT, 'src/render/rop3/minigame.js'), 'utf8');
  assert.ok(mini.includes("from './timerhud.js'") && mini.includes('paintRoP3TimerHud(ctx, plan.roomClock'), 'roomTimer paints the native strip');
});

test('display coupling: snapshot remainingMs is derived, never baked (DEVICE-DERIVED)', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]);
  s.pauseRoP3Timers(false);
  s.advanceGameClock(4250);
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 60000 - 4250,
    'remainingMs = limitMs - elapsedMs, recomputed per frame');
});

test('value classes: script operands IMMEDIATE, banks CONSTANT-RAM, remain DEVICE-DERIVED', () => {
  const s = freshRoP3();
  runOp(s, 31, [60, 0, 0]); // IMMEDIATE seconds operand -> *1000 (@0x45ba0/@0x4b838)
  runOp(s, 34, [8, 0, 18]); // CONSTANT-RAM alarm bytes hold until fired
  assert.equal(s.game.tickTimeS, 8, 'CONSTANT-RAM: alarm bytes hold');
  s.pauseRoP3Timers(false);
  s.advanceGameClock(1000);
  assert.equal(s.game.tickTimeS, 8, 'unrelated ticks never touch the alarm');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 59000,
    'DEVICE-DERIVED: recomputed from VM game time, never stored');
});

/* ================= map-change driver: op61 -> tickEvent -> loadWhat ================= */

test('native op61 body @0x4af40 takes Token_get(1) (width 1, deferred map)', () => {
  assert.equal(hx(u32(0x4af40)), '0xe7945005', 'op61 body @0x4af40 (Token_get path)');
});

test('native tickEvent map branch: _mapToLoad>=0 -> setLoadWhat(4), +5 when [0x502]', () => {
  assert.equal(hx(u32(0x4bf88)), '0xe59f3050', 'GOT _mapToLoad @0x4bf88');
  assert.equal(hx(u32(0x4bf90)), '0xe1d330f0', 'ldrsh (s16 compare) @0x4bf90');
  assert.equal(hx(u32(0x4bf94)), '0xe3530000', 'cmp >= 0 @0x4bf94');
  assert.equal(hx(u32(0x4bf9c)), '0xe3a00004', 'mov r0,#4 @0x4bf9c');
  assert.equal(hx(u32(0x4bfa0)), '0xeb0085ea', 'bl setLoadWhat @0x4bfa0');
  assert.equal(branchTarget(0x4bfa0), 0x6d750, '-> LoadFrame_setLoadWhat @0x6d750');
  assert.equal(hx(u32(0x4bfa8)), '0xe5d30502', 'ldrb interp[0x502] @0x4bfa8 (op28 flag)');
  assert.equal(hx(u32(0x4bfb4)), '0xe3a00005', 'mov r0,#5 @0x4bfb4 (override arm)');
  assert.equal(hx(u32(0x4bfb8)), '0xeb0085e4', 'bl setLoadWhat @0x4bfb8');
  assert.equal(branchTarget(0x4bfb8), 0x6d750, '-> LoadFrame_setLoadWhat @0x6d750');
});

test('port op61 parks pendingMapId and yields (deferred, never synchronous)', () => {
  const s = freshNavRoP3();
  runOp(s, 61, [93]);
  assert.equal(s.pendingMapId, 93, 'strh (u8 operand) -> _mapToLoad @0x4af40');
  assert.equal(s.wait, 'yield', 'return 0: hard yield to tickEvent');
  assert.equal(s.mapId, 92, 'no synchronous walk');
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'transition');
  assert.equal(fx.targetMapId, 93);
});

test('port postDrain: pendingMapId -> loadWhat 4 request, then the loader frame enters', () => {
  const s = freshNavRoP3();
  runOp(s, 61, [93]);
  s.tick(50); // yield -> deferred stage (none) -> pump -> postDrain
  // EventMgr_tickEvent @0x4bf90-@0x4bfa0 only requests the loader; the old
  // room stays live (native LoadFrame_Process runs on a later frame).
  assert.equal(s.mapId, 92, 'the request frame does not load the destination');
  assert.equal(s.wait, 'loader', 'LoadFrame_setLoadWhat(4) hands the frame to the loader');
  const mapLoad = s.effects.find((e) => e.type === 'mapLoad');
  assert.deepEqual([mapLoad.targetMapId, mapLoad.loadWhat], [93, 4], 'setLoadWhat(4) @0x4bfa0');
  s.tick(50); // LoadFrame_Process @0x6d8cc + Finalize @0x6d894
  assert.equal(s.mapId, 93, 'entered the deferred target on the loader frame');
  assert.ok(s.effects.some((e) => e.type === 'mapEnter'), 'arrival runs the map-enter tails');
  assert.deepEqual(s.game.edgeMap, [-1, -1, -1, -1], 'initEdgeMap reset on arrival');
});

test('port override honoured: op28 then op61 emits loadWhat 5 after 4', () => {
  // [rop3-parity-lifecycle] op28 and op61 inside ONE script: the drain end
  // sees _mapToLoad >= 0 -> setLoadWhat(4) @0x4bfa0, then the [0x502] test
  // -> setLoadWhat(5) @0x4bfb8.
  const s = freshNavRoP3();
  runOp(s, 28, []); // interp[0x502]=1 + SM_ReleaseBgSnd @0x4b12c
  assert.equal(s.game.leaveToScene, 1, 'op28 latches the leave flag');
  assert.equal(s.wait, 'yield');
  runOp(s, 61, [93]); // same script: the latch and the deferred map both stand at the drain
  s.tick(50);
  assert.equal(s.mapId, 92, 'the request frame keeps the old room');
  assert.equal(s.wait, 'loader');
  s.tick(50); // the loader frame
  assert.equal(s.mapId, 93);
  const kinds = s.effects.map((e) => e.type);
  const lw4 = kinds.indexOf('mapLoad');
  const lw5 = kinds.indexOf('sceneResources');
  assert.ok(lw4 !== -1 && lw5 !== -1 && lw4 < lw5, 'setLoadWhat(4) then (5), native order @0x4bfa0/@0x4bfb8');
  assert.equal(s.effects[lw5].loadWhat, 5);
});

test('[rop3-parity-lifecycle] op28 drained with NO pending map still hands off to the main menu (lw5)', () => {
  // EventMgr_tickEvent @0x4bf98 blt -> @0x4bfd0 SetElementFunc -> b @0x4bfa4:
  // the [em+0x502] test is reached on the _mapToLoad < 0 arm too.
  const s = freshNavRoP3();
  runOp(s, 28, []);
  s.tick(50); // the script ends here: no _mapToLoad
  assert.equal(s.mapId, 92, 'no map load');
  const lw5 = s.effects.filter((e) => e.type === 'sceneResources');
  assert.equal(lw5.length, 1, 'exactly one lw5 hand-off');
  assert.equal(lw5[0].loadWhat, 5);
  assert.equal(s.game.leaveToScene, 1, 'the RAM flag itself is untouched (only EventMgr_initValue @0x4a980 clears it)');
  s.tick(50);
  assert.equal(s.effects.filter((e) => e.type === 'sceneResources').length, 1, 'idle re-drains never re-raise it');
});

test('leaveToScene is sticky (matches the native initTemp clear list, which omits [0x502])', () => {
  // initTemp clears [0x50]/[8]/[4]/skip/[0x41c] (vm-runtime step 20) — [0x502]
  // is not among them, and no other clearer was found; the port mirrors the
  // stickiness. If a clearer is ever found natively, BOTH sides change here.
  const s = freshNavRoP3();
  runOp(s, 28, []);
  s.tick(50);
  runOp(s, 61, [93]);
  s.tick(50); // request frame
  assert.equal(s.mapId, 92);
  s.tick(50); // loader frame
  assert.equal(s.mapId, 93);
  assert.equal(s.game.leaveToScene, 1, 'STICKY: still set after the transition (caveat pin)');
});

test('arrival tails: cursorType resets on a real room change, _useData re-homes (initUseData @0x4f678)', () => {
  const s = freshNavRoP3();
  s.game.cursorType = 1;
  s.game.useData = [33, 1];
  runOp(s, 61, [93]);
  s.tick(50); // request frame (no load yet)
  s.tick(50); // loader frame
  assert.equal(s.mapId, 93);
  assert.equal(s.game.cursorType, 0, 'Cursor_InitCursorValue zeroes type on map load');
  assert.deepEqual(s.game.useData, [-1, -1], 'initUseData re-homes id/mode');
});

test('arrival deterministic: same door + point sequence walks the same target twice', () => {
  const walk = () => {
    const s = freshNavRoP3();
    s.dispatchEvent(2, 5); // door hotspot verb (trigger 2, OnEventMsgOkKey)
    runOp(s, 61, [93]);
    s.tick(50); // request frame
    s.tick(50); // loader frame
    return [s.mapId, s.effects.find((e) => e.type === 'mapLoad')?.loadWhat ?? null];
  };
  assert.deepEqual(walk(), walk(), 'same verb + op61 + drain: identical arrival');
  assert.deepEqual(walk(), [93, 4], '... and it is scene 93 via loadWhat 4');
});

test('no pack-2 op24 nav override exists here (op24 is a deferred EVENT, not a map cell)', () => {
  const s = freshNavRoP3();
  runOp(s, 24, [7]); // latches a deferred EVENT stage, touches no map cell
  assert.equal(s.pendingMapId, null, 'op24 never stores _mapToLoad (pack-2 [0x45a] does not apply)');
  assert.equal(s.game.leaveToScene, 0, 'op24 never sets the [0x502] leave flag');
});

/* ================= phone-case blindness ================= */

test('phone cases never drive the chapter/stimer clock or the map-load cells (blindness pin)', () => {
  const files = [
    'tests/headless/rop3-cases.mjs',
    'tests/headless/rop3-shell-cases.mjs',
    'tests/headless/rop3-surface-cases.mjs',
    'tests/headless/rop3-minigame-cases.mjs',
  ];
  const src = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const name of ['timer2', 'advanceGameClock', 'pollRoP3', 'fireTimerExpiry',
    'chapter-timer', 'timerAlarm', 'timerExpiry', 'drawTimer', 'TimerGameOver',
    'tickTimeS', 'TimerOff', 'TimerPause', 'pendingMapId', 'leaveToScene', 'loadWhat']) {
    assert.equal(code.includes(name), false, `rop3 phone cases execute no '${name}' (blind to this suite)`);
  }
});

test('nav phone cases assert port dispatch + arrival only (no driver words)', () => {
  const door = fs.readFileSync(path.join(ROOT, 'tests/headless/rop3-cases.mjs'), 'utf8');
  assert.ok(door.includes('rop3-world-tap-door-transition'), 'door case exists');
  assert.equal(/0x4af40|0x4bf88|0x6d750|_mapToLoad|interp\[0x502\]/.test(door), false,
    'door case names no native driver word (dispatch/arrival only)');
  const pump = fs.readFileSync(path.join(ROOT, 'tests/headless/rop3-shell-cases.mjs'), 'utf8');
  assert.ok(pump.includes('rop3-shell2-pump-resync'), 'pump case exists');
  assert.equal(/0x4af40|0x4bf88|0x6d750|_mapToLoad|interp\[0x502\]/.test(pump), false,
    'pump case names no native driver word (presence only)');
});
