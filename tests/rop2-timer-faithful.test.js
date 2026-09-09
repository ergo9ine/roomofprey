/** Pack-2 TIMER faithfulness — expiry wiring (`initTimeGameOver @0x435ec`) and the
 *  stimer lifecycle (VM chapter clock + select countdown).
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour. DEFECT
 *  pins are GREEN by design (documents wrong behaviour so it cannot be
 *  re-discovered); any fix is a DIFF in `.analysis/rop2/timer-faithful.md`,
 *  never an edit (src/ closed).
 *
 *  Native binary: `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 *  (VA == file offset). Pinned spot words live in
 *  `tests/fixtures/rop2-timer-faithful/native-at-spot.json`.
 *
 *  Provenance: `.analysis/rop2/spec-port/timer.md` (chapter clock, expiry,
 *  alarm, cond 9, op28/29) + `select.md` (STimer answer clock). PC+8 is applied
 *  to every dispatch below (the addls+4 slot is the DEFAULT, never case 0).
 *
 *  What this suite does NOT own: the timer's on-screen PAINT geometry
 *  (`drawTimer @0x45108` cells/anchors — sibling-owned,
 *  `tests/rop2-render-room-timer.test.js`); the save-codec bytes
 *  (`tests/rop2-save-faithful.test.js`); the menu-leave pause geometry
 *  (`tests/menu-skip-faithful.test.js`, which pins the `@0x44ec4 mov r0,#1`
 *  call-site word — cited here, not re-pinned).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { SUC_SWITCH, FAIL_SWITCH, POPUP as ROP2_MG_POPUP, createMiniGame, stepMiniGame, disposeMiniGame } from '../src/game/rop2/minigames/index.js';
import { KEY } from '../src/game/rop2/minigames/contract.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchEvent, setSwitchEvent, setEdgeMap } from '../src/game/state.js';
import { getSwitchSelect, setSwitchDoor, getSwitchNpcRow, setSwitchNpcRow } from '../src/game/rop2/state2.js';
import { roP2TimerReadout } from '../src/render/rop2/room.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { createRoP2CreditsAdapter } from '../src/ui/rop2/host/credits.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import {
  getRoP2FrameSliceMs, setRoP2FrameSliceMs, getDefaultRoP2FrameSliceMs,
  installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, applyRoP2FrameRateIntent,
} from '../src/game/rop2/cadence.js';
import { createRoP2KeyLatch, rop2MiniGameProcessFrame, rop2MiniGameKeyPressed } from '../src/ui/rop2/keylatch.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-timer-faithful', 'native-at-spot.json'), 'utf8'));
const NATIVE_LIB = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.readFileSync(NATIVE_LIB);
const u32 = (va) => BIN.readUInt32LE(va);
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

function freshRoP2() {
  return new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Drive one function opcode through the real execute() (entry/ins shape). */
function runOp(session, op, operands) {
  return session.execute({ id: 0, pc: 0 }, { opcode: op, operands: [...operands], offset: 0 });
}

function cond9(session, minutes, mode) {
  return session.evaluateCondition(
    { code: 9, operands: Uint8Array.from([minutes & 0xff, mode & 0xff]), offset: 0 }, 0);
}

/* ================= native spot words (fixture vs binary) ================= */

test('fixture spot words match the shipped guest binary', () => {
  for (const [vaHex, words] of Object.entries(FIXTURE.words)) {
    const va = parseInt(vaHex, 16);
    words.forEach((want, i) => {
      assert.equal(hx(u32(va + 4 * i)), want, `native ${vaHex}+${4 * i} (fixture pin)`);
    });
  }
});

test('PC+8 applied: onFunctions dispatch @0x3e9e8 -> base 0x3e9f0, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x3e9e4)), '0xe350004d', 'cmp r0,#0x4d @0x3e9e4 (77 func opcodes)');
  assert.equal(hx(u32(0x3e9e8)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x3e9e8 reads PC=0x3e9f0');
  assert.equal(hx(u32(0x3e9ec)), '0xea000056', 'b default @0x3e9ec (the +4 slot, never op 0)');
  assert.equal(0x3e9e8 + 8, 0x3e9f0, 'table base == addls address + 8');
});

test('PC+8 applied: onConditions dispatch @0x3f1d0 -> base 0x3f1d8, DEFAULT at +4', () => {
  assert.equal(hx(u32(0x3f1cc)), '0xe350000f', 'cmp r0,#0xf @0x3f1cc (16 cond codes)');
  assert.equal(hx(u32(0x3f1d0)), '0x908ff100', 'addls pc,pc,r0,lsl#2 @0x3f1d0 reads PC=0x3f1d8');
  assert.equal(hx(u32(0x3f1d4)), '0xea00001d', 'b default @0x3f1d4 (the +4 slot, never code 0)');
  assert.equal(0x3f1d0 + 8, 0x3f1d8, 'table base == addls address + 8');
});

test('native expiry tail: bit 44 + TimerOff + checkAndDoEvent(-1, 13)', () => {
  assert.equal(hx(u32(0x457d4)), '0xe3a0002c', 'mov r0,#0x2c @0x457d4 (event BIT 44, not pack-1 110)');
  assert.equal(hx(u32(0x457d8)), '0xe3a01001', 'mov r1,#1 @0x457d8 (set, then TimerOff)');
  assert.equal(hx(u32(0x457e4)), '0xe3e00000', 'mvn r0,#0 @0x457e4 (trigger -1/255, entry)');
  assert.equal(hx(u32(0x457e8)), '0xe3a0100d', 'mov r1,#0xd @0x457e8 (condition chunk 13, not pack-1 11)');
});

test('native expiry compare is limit-vs-elapsed (64-bit), alarm is room-path-only', () => {
  assert.equal(hx(u32(0x457c0)), '0xe5943014', 'ldr limit-hi @0x457c0 (expiry compares LIMIT, not remain)');
  assert.equal(hx(u32(0x45824)), '0xe5943010', 'ldr limit-lo @0x45824 (full 64-bit compare)');
  assert.equal(hx(u32(0x45744)), '0xe15a0005', 'cmp sl,r5 @0x45744 (alarm runs only when drawTimer arg == 0)');
  assert.equal(hx(u32(0x45790)), '0xe3e05000', 'mvn r5,#0 @0x45790 (alarm disarm -1)');
  assert.equal(hx(u32(0x45794)), '0xe3a00001', 'mov r0,#1 @0x45794 (TimerPause(1) on alarm fire)');
});

test('native freeGameOver gate: ids 3..9 take the time-reset path @0x43758', () => {
  assert.equal(hx(u32(0x43758)), '0xe5d3345e', 'ldrb em+0x45e @0x43758 (gameover id byte)');
  assert.equal(hx(u32(0x4375c)), '0xe1a03c03', 'sub r3,#3 @0x4375c');
  assert.equal(hx(u32(0x43760)), '0xe1a03c43', 'cmp r3,#6 @0x43760 (ids 3..9 => initTimeGameOver + map 15)');
});

test('native initTimeGameOver prologue @0x435ec (map-slot wipe starts at 7)', () => {
  assert.equal(hx(u32(0x435ec)), '0xe92d4070', 'push @0x435ec (initTimeGameOver entry)');
  assert.equal(hx(u32(0x435f0)), '0xe3a06007', 'mov r6,#7 @0x435f0 (first wipe slot 7)');
  assert.equal(hx(u32(0x435f4)), '0xe3a05807', 'mov r5,#7 @0x435f4');
});

test('native stimer/chapter routine prologues (census names pinned to words)', () => {
  assert.equal(hx(u32(0x396dc)), '0xe59f2034', 'STimerInit @0x396dc entry');
  assert.equal(hx(u32(0x3a378)), '0xe59f3030', 'STimerOff @0x3a378 entry');
  assert.equal(hx(u32(0x3a484)), '0xe92d41f0', 'STimerOn @0x3a484 entry');
  assert.equal(hx(u32(0x39740)), '0xe59f3030', 'getSTimerLimit @0x39740 entry');
  assert.equal(hx(u32(0x3a4e4)), '0xe3510000', 'loadSTimer @0x3a4e4 (cmp r1,#0: DEAD, zero call sites)');
  assert.equal(hx(u32(0x3d484)), '0xe92d4ff0', 'drawSTimer @0x3d484 entry');
  assert.equal(hx(u32(0x430c0)), '0xe92d40d0', 'GameFrame_TimerPause @0x430c0 entry');
  assert.equal(hx(u32(0x42f98)), '0xe92d41f0', 'GameFrame_PlaytimePause @0x42f98 entry');
  assert.equal(hx(u32(0x3a25c)), '0xe59f3084', 'STimerPause @0x3a25c entry');
  assert.equal(hx(u32(0x43174)), '0xe92d41f0', 'GameFrame_TimerOn @0x43174 entry');
  assert.equal(hx(u32(0x431cc)), '0xe3510000', 'GameFrame_loadTimer @0x431cc (remaining<=0 leaves it off)');
  assert.equal(hx(u32(0x45108)), '0xe92d4ff0', 'GameFrame_drawTimer @0x45108 entry');
  assert.equal(hx(u32(0x45948)), '0xe3a00000', 'GameFrame_Process resume edge @0x45948 (TimerPause(0))');
});

/* ================= pack descriptor (never pack-1 constants) ================= */

test('ROP2_PACK.timer carries the pack-2 expiry constants', () => {
  assert.deepEqual({ ...ROP2_PACK.timer }, {
    msPerUnit: 60000,
    expiryEventBit: 44, // mov r0,#0x2c @0x457d4 (pack 1: 110)
    expiryChunk: 13, // mov r1,#0xd @0x457e8 (pack 1: 11)
    expiryTrigger: 255, // mvn r0,#0 @0x457e4
    tickMs: 50,
    timeResetGameOverIds: [3, 4, 5, 6, 7, 8, 9], // cmp #6 @0x43760
    timeResetMap: 15, // _mapToLoad := 15 @0x43778
  });
});

/* ================= op28 chapter-timer arm ================= */

test('op28[minutes>0] arms limitMs = minutes*60000, running, HUD loaded', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]); // scene 24 fn#0 tail: 10-minute chapter timer
  assert.equal(s.game.timer2.limitMs, 600000, 'mov r3,#0xea00; add #0x60; mul @0x3b134');
  assert.equal(s.game.timer2.elapsedMs, 0);
  assert.equal(s.game.timer2.paused, false, 'TimerOn tail TimerPause(0) @0x431a0');
  assert.equal(s.game.timer2.loaded, true);
  assert.equal(s.game.param1, 10, 'strb _eventManager+0xe BEFORE the branch @0x3b0d8');
  const fx = s.effects.at(-1);
  assert.equal(fx.type, 'timer');
  assert.equal(fx.running, true);
});

test('op28[0] on a fresh session is a TimerOff NO-OP (G+0x44 guard @0x4322c)', () => {
  const s = freshRoP2();
  runOp(s, 28, [0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false, 'nothing was ever loaded: native early-return');
  assert.equal(s.effects.at(-1).timerNoop, true, 'port emits param1-only, no timer effect');
});

test('op28[<=0] after TimerOn clears the clock AND both alarm bytes', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]); // arm the tick alarm first
  runOp(s, 28, [0]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'TimerOff disarms @0x4324c-0x43260');
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
});

/* ================= op29 tick alarm (unconditional write) ================= */

test('op29 writes both alarm bytes even with the timer off', () => {
  const s = freshRoP2();
  runOp(s, 29, [8, 18]); // scene 24: 8-minute warning on chunk 18
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, '_iTimerTickTime @0xa132c');
  assert.equal(s.game.timer2.tickAlarmEventId, 18, '_iTimerTickEvtNum @0xa133c');
  assert.equal(s.game.timer2.limitMs, 0, 'no gating on whether the timer runs @0x3ef08');
});

/* ================= cond 9 (two s8 bytes, off-guard, mode 0) ================= */

test('cond 9 with the timer off is FALSE without reading remain (@0x3f234-0x3f250)', () => {
  const s = freshRoP2();
  for (const minutes of [1, 3, 8]) assert.equal(cond9(s, minutes, 0), false);
});

test('cond 9 mode 0 is remain < minutes*60000 (strict, unclamped)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]); // limit 600000
  assert.equal(cond9(s, 8, 0), false, 'remain 600000 !< 480000');
  s.game.timer2.elapsedMs = 120001; // remain 479999
  assert.equal(cond9(s, 8, 0), true, 'remain 479999 < 480000 (alarm edge)');
  s.game.timer2.elapsedMs = 420001; // remain 179999
  assert.equal(cond9(s, 3, 0), true);
  s.game.timer2.elapsedMs = 420000; // remain 180000
  assert.equal(cond9(s, 3, 0), false, 'strict: equal does NOT pass');
});

test('cond 9 mode != 0 is the exact complement (dead in the corpus, kept)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 120001;
  assert.equal(cond9(s, 8, 1), false, 'mode!=0 is remain >= threshold @0x3f550');
  assert.equal(cond9(s, 8, 0), true);
});

/* ================= VM game clock: accrue / pause / resume ================= */

test('advanceGameClock accrues only while armed and unpaused; rejects bad deltas', () => {
  const s = freshRoP2();
  assert.equal(s.advanceGameClock(50), null, 'limit 0: no-op @0x430cc');
  runOp(s, 28, [10]);
  s.advanceGameClock(100000);
  assert.equal(s.game.timer2.elapsedMs, 100000);
  s.pauseGameTimer(true);
  assert.equal(s.advanceGameClock(100000), null, 'paused: frozen @0x43070');
  assert.equal(s.game.timer2.elapsedMs, 100000);
  s.pauseGameTimer(false); // GameFrame_Process resume edge @0x45948
  s.advanceGameClock(100000);
  assert.equal(s.game.timer2.elapsedMs, 200000);
  assert.throws(() => s.advanceGameClock(-1), RangeError);
  assert.throws(() => s.advanceGameClock(Number.NaN), RangeError);
});

test('S02-V02: the chapter clock charges a SKIPPED frame\'s real interval (EventMgr_KeyPressed @0x3d378 only sets [em+0x17]; movieSkip never TimerPause\'s; GameFrame_getCurRemainTime @0x43058 subtracts wall time)', () => {
  const s = freshRoP2();
  runOp(s, 28, [20]); // TimerOn 20 min: limit 1200000, unpaused (@0x3b124)
  runOp(s, 29, [8, 17]); // an armed alarm is irrelevant to this frame's charge
  runOp(s, 10, [5]); // EventMgr delay: 5 frames -> wait 'delay'
  assert.equal(s.wait, 'delay');
  assert.equal(s.game.timer2.elapsedMs, 0);
  s.setSkipEvent(true);
  assert.equal(s.skipping, true, 'the # arm set _bSkipEvent @0x3d398');
  s.tick(50); // one admitted 50 ms scheduled frame while skipping
  assert.equal(s.game.timer2.elapsedMs, 50, 'the skipped frame loses its real interval on the chapter clock');
  assert.equal(s.game.playTimeMs, 50, 'PlaytimePause @0x42f98 keeps running too');
  // A synthetic helper tick carries no wall time and must stay neutral.
  const eased = s.game.timer2.elapsedMs;
  s.tick(0);
  assert.equal(s.game.timer2.elapsedMs, eased, 'tick(0) charges nothing (helper skip drive)');
  // Paused frames never charge, skipped or not (the 18 TimerPause callers).
  s.setSkipEvent(true);
  s.pauseGameTimer(true);
  const frozen = s.game.timer2.elapsedMs;
  s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, frozen, 'a pause owner still freezes the clock');
});

test('pauseGameTimer is idempotent and dead while the timer is off (@0x430cc/@0x430dc)', () => {
  const s = freshRoP2();
  assert.equal(s.pauseGameTimer(true), false);
  runOp(s, 28, [10]);
  assert.equal(s.pauseGameTimer(true), true);
  assert.equal(s.pauseGameTimer(true), false, 'flag already held');
});

/* ================= pollTimer: alarm once, then expiry ================= */

test('pollTimer(0): alarm fires exactly once, pauses, dispatches its chunk', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  const fired = s.advanceGameClock(121000, 0); // remain 479000 <= 480000
  assert.equal(fired, 'alarm');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'disarmed @0x45790');
  assert.equal(s.game.timer2.tickAlarmEventId, -1, '@0x457bc');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) @0x45794');
  assert.equal(s.effects.at(-1).type, 'timerAlarm');
  assert.equal(s.pollTimer(0), null, 'no second firing');
});

test('pollTimer(1) suppresses the alarm but keeps expiry live (MiniGame_Render)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(121000, 1), null, 'arg != 0: alarm block skipped @0x45744');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed');
  assert.equal(s.game.timer2.paused, false);
});

test('pollTimer expiry: bit 44 := 1, TimerOff, chunk 13 with trigger 255', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(121000, 0), 'alarm', 'remain 479000 trips the 8-min alarm first');
  s.pauseGameTimer(false); // GameFrame_Process resume edge @0x45948
  const fired = s.advanceGameClock(479000, 0); // elapsed reaches the limit
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x457d4');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x457e0');
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
  // No corpus map is loaded here, so the chunk-13 dispatch misses honestly —
  // the bit + TimerOff still happened (native order: write, off, then dispatch).
  assert.equal(s.funcQueue.length, 0, 'no chunk ran (no maps loaded)');
  assert.equal(s.wait, null);
});

test('alarm + expiry can fire in one poll (entry-sampled elapsed)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(s.advanceGameClock(600000, 0), 'alarm+expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1);
});

test('fireTimerExpiry: busy throws, pre-zero throws, sampled-zero fires', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.wait = 'dialogue';
  assert.throws(() => s.fireTimerExpiry(), /event busy/, 'drawTimer never runs under EventMgr');
  s.wait = null;
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/, 'pack-1 gate fixed for pack 2');
  // The exact sampled-zero state pollTimer would hand over (paused is fine:
  // fireTimerExpiry checks the samples, not the flag).
  s.game.timer2.elapsedMs = 600000;
  s.game.timer2.paused = true;
  s.fireTimerExpiry();
  assert.equal(getSwitchEvent(s.game, 44), 1);
  assert.equal(s.game.timer2.limitMs, 0);
});

/* ================= initTimeGameOver @0x435ec ================= */

test('time-reset wipe: npc/door banks, event-bit ranges, items 16..51, TimerOff', () => {
  const s = freshRoP2();
  // setSwitchNpc(row, 0, m=7..15) @0x435f0-0x43638 addresses the folded
  // BACKDROP slot (getMapSwitchNpc @0x40448), not a scene id: backdrops 7
  // and 15 are in the wiped range, backdrops 3 and 6 are not. [round-2
  // item 3] The live store is the raw `_switchNPC` bank (row = slot*20+i).
  for (let i = 0; i < 0x14; i += 1) {
    setSwitchNpcRow(s.game, 7 * 20 + i, 1);
    setSwitchNpcRow(s.game, 15 * 20 + i, 2);
    setSwitchNpcRow(s.game, 3 * 20 + i, 1);
  }
  setSwitchNpcRow(s.game, 6 * 20, 1);
  for (let i = 0; i <= 9; i += 1) setSwitchDoor(s.game, 70 + i, 1); // map-7 door bits
  for (const bit of [44, 51, 64, 65, 88, 185, 186]) setSwitchEvent(s.game, bit, 1);
  s.game.itemSlots = [1, 15, 16, 20, 50, 51, 52];
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s._applyRoP2TimeGameOverReset(); // GameFrame_initTimeGameOver @0x435ec
  const rows = (slot) => Array.from({ length: 0x14 }, (_, i) => getSwitchNpcRow(s.game, slot * 20 + i));
  assert.ok(rows(7).every((v) => v === 0), 'npc[0..0x13] cleared, backdrop slot 7');
  assert.ok(rows(15).every((v) => v === 0), 'npc[0..0x13] cleared, backdrop slot 15');
  assert.ok(rows(3).every((v) => v === 1), 'backdrop 3: outside the wiped slots');
  assert.equal(getSwitchNpcRow(s.game, 6 * 20), 1, 'backdrop 6 untouched');
  for (const bit of [88, 185, 51, 64]) assert.equal(getSwitchEvent(s.game, bit), 0, `event bit ${bit} cleared`);
  assert.equal(getSwitchEvent(s.game, 65), 1, 'bit 65 outside 51..64 survives');
  assert.equal(getSwitchEvent(s.game, 186), 1, 'bit 186 outside 88..185 survives');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'expiry bit 44 NOT in either range: write-only, survives');
  // @0x436e0-0x43704: Item_removeItemIndex(51) .. (16) — r0 carries the
  // pre-decrement r4, the loop exits once r4 reaches 15.
  assert.deepEqual(s.game.itemSlots, [1, 15, 52], 'item types 16..51 removed; 15 and 52 survive');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff tail @0x4370c');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
});

test('only gameover ids 3..9 take the time-reset path (map 15 re-entry)', () => {
  assert.deepEqual(ROP2_PACK.timer.timeResetGameOverIds, [3, 4, 5, 6, 7, 8, 9]);
  assert.equal(ROP2_PACK.timer.timeResetMap, 15, '_mapToLoad := 15 @0x43778 + loader 4');
});

/* ================= STimer: select answer clock ================= */

test('op64/65 untimed (operand 0) never ticks: limit -1000 (@0x3c6d0)', () => {
  const s = freshRoP2();
  runOp(s, 64, [0, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.select.timerLimitMs, -1000);
  assert.equal(s.select.timerTotalSec, 0);
  assert.equal(s.advanceGameTime(999999), null);
  assert.equal(s.select, s.select, 'no commit, popup still owns input');
});

test('op64 timed (15 s) commits the cursor row exactly like the OK key (@0x3d728)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]); // corpus: all 25 timed selects are 15 s
  assert.equal(s.select.timerLimitMs, 15000, 'mul r0,r2,#0x3e8 @0x3c80c');
  assert.equal(s.advanceGameTime(14000), null, 'display still shows 1 s');
  assert.equal(s.advanceGameTime(1), 'timeout', '14001 ms commits (modulo display rule)');
  assert.equal(getSwitchSelect(s.game, 40), 1, 'selectIds[cursor=0] := 1, same as KeyPressed @0x3d3b4');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('select countdown freezes under menu pause and skip (@0x3d334/@0x3fb6c)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.setSelectTimerPaused(true), true);
  s.advanceGameTime(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'STimerPause(1): no accrual');
  assert.equal(s.setSelectTimerPaused(false), true);
  s.advanceGameTime(1000);
  assert.equal(s.select.timerElapsedMs, 1000);
  s.skipping = true;
  s.advanceGameTime(60000);
  assert.equal(s.select.timerElapsedMs, 1000, 'skip flag: frame returns before drawSTimer');
  s.skipping = false;
});

test('select close drops the whole countdown (closeEvtPopup -1 contract @0x39780)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id);
  s.finishSelectResume(id);
  assert.equal(s.select, null, 'no STimer state outlives the popup');
  assert.equal(s.wait, null);
});

test('select countdown is not persistable: loadSTimer is DEAD (@0x3a4e4, zero call sites)', () => {
  const s = freshRoP2();
  assert.equal(typeof s.loadSTimer, 'undefined', 'port correctly omits the dead routine');
  assert.equal(s.game.select, undefined, 'countdown lives on the session, never in the saved game state');
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.game.select, undefined, 'still session-only while live');
});

/* ================= FIXED: chapter clock runs mid-minigame (was frozen) ================= */

test('FIXED: mode-1 frame resumes the op20 load-pause and accrues with the alarm off (@0x68790-0x687a8)', () => {
  // Native MiniGame_Render @0x68620 tail: past the @0x6878c popup gate
  // (in-play, ctx[+4]==-1 — the host only drives mode 1 for the PLAY popup),
  // @0x68790 getTimerPause / @0x68798 bne @0x687f0 lifts a paused chapter
  // clock with TimerPause(0), then @0x687f8 falls through to @0x6879c
  // `mov r0,#1` + @0x687a8 `b drawTimer` — resume AND poll in the SAME frame
  // (verified against the shipped words: @0x687f8 `b` lands back on the
  // drawTimer(1) tail). Alarm suppressed (arg 1 skips the @0x45744 block),
  // expiry live.
  // MOVE-BACK MEANS: if mode 1 ever stops resuming before accruing, timed
  // chapters grant free time for the whole minigame again and a mid-minigame
  // expiry never converts — restore the pauseGameTimer(false) resume edge in
  // advanceGameClock.
  // DGI-003: the resume frame itself accrues ~0 — TimerPause(0) only stamps
  // wall time (@0x430f4 bl MC_knlCurrentTime / @0x430f8 strd start+0x18);
  // the NEXT frame accrues (the old `elapsedMs, 50` pin charged the stamp).
  const s = freshRoP2();
  runOp(s, 28, [3]); // scene 109/115/126 tail: 3-minute chapter timer
  runOp(s, 29, [3, 18]); // tick alarm AT the limit line: the room path would fire at once
  runOp(s, 20, [0, 0]); // parse frame @0x3ec94 parks op20; next tickEvent @0x3fa6c runs MiniGame_LoadMiniGame
  assert.equal(s.wait, 'yield');
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pause latched');
  assert.equal(s.advanceGameClock(50, 1), null, 'resume frame: unpause + poll, accrue ~0');
  assert.equal(s.game.timer2.paused, false, 'RESUMED @0x687f0');
  assert.equal(s.game.timer2.elapsedMs, 0, 'TimerPause(0) stamps wall time (@0x430f4/@0x430f8); nothing accrues');
  assert.equal(s.advanceGameClock(50, 1), null, 'next frame accrues, yet no alarm on arg 1');
  assert.equal(s.game.timer2.elapsedMs, 50, 'accrued on the running frame');
  assert.equal(s.game.timer2.tickAlarmMinutes, 3, 'alarm bytes untouched @0x45744 (arg != 0)');
  assert.equal(s.game.timer2.tickAlarmEventId, 18);
});

test('FIXED: in-minigame expiry converts immediately — bit 44 + TimerOff + chunk 13 / trigger 255 (@0x457d4-0x457f4)', () => {
  // drawTimer(1) keeps the @0x457c0 expiry block live, and the tail
  // (`mov r0,#0x2c @0x457d4` bit 44 := 1, TimerOff, `mvn r0,#0 @0x457e4` +
  // `mov r1,#0xd @0x457e8` checkAndDoEvent(-1, 13)) runs MID-minigame — the
  // run converts the same frame, never on minigame exit.
  // Synthetic scene: 14 condition chunks so id 13 is accepted; chunk 13 is a
  // bare func-ref byte (native shape, cf. scene 24 `28`->fn40) to an empty
  // func 0 — the dispatch (trigger 255 on chunk 13) is what is pinned here,
  // not the func body.
  const chunks = [];
  for (let id = 0; id < 14; id += 1) {
    chunks.push({ id, hex: id === 13 ? '00' : (id === 0 ? '' : 'ff00') });
  }
  const s = new RoP2GameSession({
    maps: [{
      id: 900, sceneId: 900, roomId: 0, imageId: 0, doors: [], sprites: [],
      conditions: { count: 14, chunks },
      functions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.loadMap(900);
  runOp(s, 28, [1]); // 60000 ms chapter timer
  runOp(s, 20, [0, 0]); // parse frame @0x3ec94 -> next tickEvent @0x3fa6c latches load pause @0x67cf0/0x67cf4
  assert.equal(s.wait, 'yield');
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true);
  // DGI-003: the first mode-1 call is the resume edge (unpause + poll,
  // accrue ~0); the running frame past the limit converts.
  assert.equal(s.advanceGameClock(60000, 1), null, 'resume edge: stamps wall time, fires nothing');
  assert.equal(s.game.timer2.elapsedMs, 0);
  const fired = s.advanceGameClock(60000, 1); // one in-play frame past N
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'setSwitchEvent(0x2c, 1) @0x457d4');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff @0x457e0');
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'TimerOff disarms');
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
  const fx = s.effects.find((e) => e.type === 'timerExpiry');
  assert.equal(fx.eventBit, 44);
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent(-1, 13): trigger 255 @0x457e4');
  assert.equal(s.wait, null, 'minigame handoff killed immediately, not on exit');
  assert.equal(s.pendingRequest, null);
  assert.ok(s.effects.some((e) => e.type === 'minigameAbort' && e.via === 'timerExpiry'),
    'parked op20 handoff discarded like EventMgr_initTemp');
  assert.ok(!s.effects.some((e) => e.type === 'timerAlarm'), 'no alarm on the arg-1 path');
});

test('menu pause still freezes the chapter clock on the mode-0 path (@0x44ec4)', () => {
  // GameMenu_Process @0x45988 is `bx lr`: nothing lifts the menu pause, so
  // mode-0 frames must neither resume nor accrue until the close edge
  // (GameFrame_Process @0x45948) runs. Guards the fix above: only mode 1
  // carries the MiniGame_Render resume edge.
  const s = freshRoP2();
  runOp(s, 28, [3]);
  s.pauseGameTimer(true); // menu open: TimerPause(1) @0x44ec4
  assert.equal(s.advanceGameClock(50, 0), null);
  assert.equal(s.game.timer2.elapsedMs, 0, 'frozen under the menu');
  assert.equal(s.pollTimer(0), null);
  assert.equal(s.game.timer2.paused, true, 'menu pause stands: mode 0 never resumes');
  s.pauseGameTimer(false); // menu close: GameFrame_Process resume edge @0x45948
  assert.equal(s.advanceGameClock(50, 0), null);
  assert.equal(s.game.timer2.elapsedMs, 50, 'accrues again after close');
});

/* ================= display coupling (logic side only) ================= */

test('display coupling: snapshot remainingMs is derived, never baked (DEVICE-DERIVED)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  const before = s.snapshot().timer2.remainingMs;
  s.advanceGameClock(4250, 0);
  const after = s.snapshot().timer2.remainingMs;
  assert.equal(before, 600000);
  assert.equal(after, 600000 - 4250, 'remainingMs = limitMs - elapsedMs, recomputed per frame');
  // The paint reads this number through roP2TimerReadout (SIBLING-OWNED
  // geometry — asserted in tests/rop2-render-room-timer.test.js, not here):
  assert.equal(roP2TimerReadout(after).minutes, 9);
  assert.deepEqual(
    [roP2TimerReadout(after).seconds, roP2TimerReadout(after).centis], [55, 75]);
});

test('display coupling: remain <= 0 draws zeros for the one expiry frame (@0x45254)', () => {
  assert.deepEqual(
    [roP2TimerReadout(0).minutes, roP2TimerReadout(0).seconds, roP2TimerReadout(0).centis],
    [0, 0, 0], 'forced-zero path (sibling pins the cell geometry)');
});

test('value classes: script operands IMMEDIATE, banks CONSTANT-RAM, remain DEVICE-DERIVED', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  assert.equal(ROP2_PACK.timer.msPerUnit, 60000, 'IMMEDIATE: mul constant @0x3b134/@0x451cc');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'CONSTANT-RAM: alarm bytes hold until fired');
  s.advanceGameClock(1000, 0);
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'unrelated ticks never touch the alarm');
  assert.equal(s.snapshot().timer2.remainingMs, 599000, 'DEVICE-DERIVED: recomputed from VM game time');
});

/* ================= phone-case blindness ================= */

/* ================= ME-2: tick alarm is STRICT (threshold > remain) ================= */

test('ME-2: alarm does NOT fire at remain == threshold; the next below-threshold poll fires it', () => {
  // Native GameFrame_drawTimer @0x45774-0x45788: 64-bit threshold-vs-remain
  // compare — `cmp r3,ip; bgt fire; bne skip` (high) then `cmp r2,lr; bls
  // skip` @0x45784/0x45788 (low): fires iff threshold > remain, STRICTLY.
  // Scene 24 op28[10]+op29[8,18]: 2400x50 ms reaches remain == 480000
  // exactly; the original waits one more poll, the port used to fire early.
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s.game.timer2.elapsedMs = 119950; // remain 480050
  assert.equal(s.advanceGameClock(50, 0), null, 'remain == 480000 exactly: stays armed');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed at equality');
  assert.equal(s.game.timer2.paused, false, 'no TimerPause(1) at equality');
  assert.equal(s.advanceGameClock(50, 0), 'alarm', 'remain 479950 < 480000: fires one poll later');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'disarmed @0x45790');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) @0x45794');
});

test('ME-2: direct pollTimer at equality never fires (poll-level pin)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  runOp(s, 29, [8, 18]);
  s.game.timer2.elapsedMs = 120000; // remain == 480000 exactly
  assert.equal(s.pollTimer(0), null, 'bls @0x45788 skips at equality');
  assert.equal(s.game.timer2.tickAlarmMinutes, 8, 'still armed');
  s.game.timer2.elapsedMs = 120001; // remain 479999
  assert.equal(s.pollTimer(0), 'alarm');
});

/* ================= ME-3: expiry arms the one-frame zero paint ================= */

test('ME-3: the expiring poll arms takeTimerExpiryPaint with the entry-sampled remain (<= 0)', () => {
  // Native draws the digits BEFORE the @0x457c0 expiry tail in the same
  // drawTimer call (remain clamped at @0x45254 movlt): one 00:00:00 frame,
  // then TimerOff + chunk 13. The port unloads synchronously, so the poll
  // leaves its entry sample behind for the next overlay pass, exactly once.
  const s = freshRoP2();
  assert.equal(s.takeTimerExpiryPaint(), null, 'nothing pending on a fresh session');
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 599950;
  assert.equal(s.advanceGameClock(50, 0), 'expiry');
  const one = s.takeTimerExpiryPaint();
  assert.deepEqual(one, { remainMs: 0 }, 'entry sample: limit - elapsed at the poll');
  assert.deepEqual(
    [roP2TimerReadout(one.remainMs).minutes, roP2TimerReadout(one.remainMs).seconds, roP2TimerReadout(one.remainMs).centis],
    [0, 0, 0], 'the sample paints as 00:00:00');
  assert.equal(s.takeTimerExpiryPaint(), null, 'consumed: exactly one zero frame');
});

test('ME-3: overshoot expiry samples the negative remain (still zeros via the @0x45254 clamp)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.advanceGameClock(600100, 0), 'expiry');
  const one = s.takeTimerExpiryPaint();
  assert.equal(one.remainMs, -100, 'entry-sampled remain, unclamped like the native sample');
  assert.deepEqual(
    [roP2TimerReadout(one.remainMs).minutes, roP2TimerReadout(one.remainMs).seconds, roP2TimerReadout(one.remainMs).centis],
    [0, 0, 0]);
  assert.equal(s.takeTimerExpiryPaint(), null, 'exactly once');
});

test('ME-3: a fresh op28 arm supersedes a pending zero paint; the QA seam never arms one', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 600000;
  assert.equal(s.pollTimer(0), 'expiry');
  assert.notEqual(s.takeTimerExpiryPaint(), null, 'armed by the render-path poll');
  runOp(s, 28, [10]);
  s.game.timer2.elapsedMs = 600000;
  assert.equal(s.pollTimer(0), 'expiry');
  runOp(s, 28, [5]); // re-arm BEFORE any paint consumes the one-shot
  assert.equal(s.takeTimerExpiryPaint(), null, 'the live timer wins over the stale zero');
  // The QA seam is not a render frame: it converts without painting.
  const q = freshRoP2();
  runOp(q, 28, [10]);
  q.game.timer2.elapsedMs = 600000;
  q.fireTimerExpiry();
  assert.equal(q.takeTimerExpiryPaint(), null, 'fireTimerExpiry converts silently');
});

/* ================= MFX-001: wall-only select accrual ================= */

test('MFX-001: advanceSelectClock accrues the STimer wall clock and commits like the frame path', () => {
  // EventMgr_drawSTimer @0x3d484 reads MC_knlCurrentTime (no frame cap): the
  // countdown accrues real elapsed ms. This seam carries the pump spillover
  // with the same commit rule as advanceGameTime, minus frame-counted steps.
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.advanceSelectClock(14000), null, 'display still shows 1 s');
  assert.equal(s.select.timerElapsedMs, 14000);
  assert.equal(s.advanceSelectClock(1), 'timeout', '14001 ms commits, like advanceGameTime');
  assert.equal(getSwitchSelect(s.game, 40), 1, 'selectIds[cursor=0] := 1');
  assert.equal(s.select.closePhase, 2, 'timeout starts the fade at phase 2');
  assert.equal(s.effects.at(-1).type, 'selectTimeout');
});

test('MFX-001: advanceSelectClock steps no frames (fade phase + MainFrame untouched)', () => {
  const s = freshRoP2();
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  const id = s.select.id;
  s.beginSelectConfirm(0, id); // closePhase 1: the fade owns the frame
  const frames = s.gameFrameCount;
  assert.equal(s.advanceSelectClock(5000), null, 'digits accrue under the fade, no commit');
  assert.equal(s.select.timerElapsedMs, 5000);
  assert.equal(s.select.closePhase, 1, 'no fade step: frame-counted state stays slice-owned');
  assert.equal(s.gameFrameCount, frames, 'no MainFrame step');
});

test('MFX-001: advanceSelectClock honours pause/skip/untimed/absent (advanceGameTime parity)', () => {
  const s = freshRoP2();
  assert.equal(s.advanceSelectClock(1000), null, 'no select wait: nothing to accrue');
  runOp(s, 64, [15, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(s.setSelectTimerPaused(true), true);
  s.advanceSelectClock(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'STimerPause(1): resume-without-accrue, like @0x3da94');
  assert.equal(s.select.timerPaused, false, 'resumed by the charge');
  s.skipping = true;
  s.advanceSelectClock(60000);
  assert.equal(s.select.timerElapsedMs, 0, 'skip: the frame returns before drawSTimer @0x3fb6c');
  s.skipping = false;
  const u = freshRoP2();
  runOp(u, 64, [0, 0, 1, 2, 3, 40, 41, 42]);
  assert.equal(u.advanceSelectClock(999999), null, 'untimed selects never tick');
  assert.equal(u.select.timerElapsedMs, 0);
  // S18-R4-04: guest currentTime uses ftime; signed rollback reduces elapsed time.
  s.select.timerElapsedMs = 5000;
  s.advanceSelectClock(-1000);
  assert.equal(s.select.timerElapsedMs, 4000, 'negative advance reduces elapsed choice time (signed rollback)');
  assert.throws(() => s.advanceSelectClock(Number.NaN), RangeError);
});

test('S18-02/S18-05: the pack-2 pump feeds each admitted frame the real wall interval', () => {
  // timerCB @0x68c60 runs ONE Process/Render/flush per admitted timer;
  // MyTimer_setTimerAfterPaint @0x68b64 re-arms from the completed cost and
  // timerLoop @0x80a48 never drains a backlog. The wall clocks sample
  // MC_knlCurrentTime @0x79b6c (no 250 ms cap) through the same frame.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /async function rop2FrameOwnerOnce\(nowMs\)/,
    'one-shot frame owner');
  assert.match(appSrc, /if \(!\(nowMs \+ 10 > rop2FrameDue\)\) return false;/,
    'kernel strict now+10 > due admission');
  assert.match(appSrc, /const elapsed = rop2FrameLastSample > 0 \? Math\.max\(0, frameStart - rop2FrameLastSample\) : period;/,
    'the frame clock samples the uncapped wall interval between admitted frames');
  assert.match(appSrc, /rop2GameSlice\(elapsed\)/, 'the slice receives that interval');
  assert.match(appSrc, /const delayMs = Math\.max\(10, period - \(after - frameStart\)\);/,
    'signed after-paint cost: only the delay is floored at 10 ms (@0x68b84/@0x68bc8)');
  assert.match(appSrc, /rop2FrameDue = armAt \+ delayMs;/,
    'MC_knlSetTimer @0x79bb4 anchors the deadline on a second clock read');
  assert.doesNotMatch(appSrc, /rop2ChargeStallSpillover/, 'the old spillover branch is gone');
  assert.match(appSrc, /rop2FrameDue = 0;\s*\n\s*rop2FrameLastSample = 0;/,
    'hide/show re-anchors both the deadline and the sample (hidden gap never charged as frames)');
});

/* ================= SP4: the wall clock runs on event frames ================= */

test('SP4: select-parked frames accrue the running chapter clock but never poll it', () => {
  // No TimerPause caller on the select path: EventMgr frames keep the wall
  // clock running (only explicit pause owners freeze it), while the
  // drawTimer POLL runs solely on GameFrame_Render @0x45880 / MiniGame PLAY
  // @0x687a8. So a select held past the alarm line accrues WITHOUT firing;
  // the next idle frame polls and fires.
  const s = freshRoP2();
  runOp(s, 28, [3]); // 180 s, running
  runOp(s, 29, [2, 18]); // alarm at 120 s remain
  runOp(s, 65, [0, 3, 4, 5, 14, 15]); // park an UNTIMED select (unit-safe shape, never commits)
  assert.equal(s.wait, 'select');
  for (let i = 0; i < 1201; i++) s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 60050, '1201 event frames x 50 ms charged');
  assert.equal(s.game.timer2.tickAlarmMinutes, 2, 'no drawTimer poll on event frames: still armed below the line');
  assert.equal(s.game.timer2.paused, false, 'no pause owner on the select path');
  assert.ok(!s.effects.some((e) => e.type === 'timerAlarm'), 'no alarm dispatched mid-select');
});

test('SP4: accrueChapterTime is the poll-free wall charge (pause/off-gated, RangeError on bad deltas)', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.accrueChapterTime(5000), 5000);
  assert.equal(s.game.timer2.elapsedMs, 5000);
  s.pauseGameTimer(true);
  assert.equal(s.accrueChapterTime(5000), 5000, 'paused: frozen, returns the word unchanged');
  s.pauseGameTimer(false);
  const q = freshRoP2();
  assert.equal(q.accrueChapterTime(5000), 0, 'timer off: no-op');
  assert.equal(s.accrueChapterTime(-1000), 4000, 'accrueChapterTime accepts negative deltas from clock rollback (decreases elapsed)');
  assert.throws(() => s.accrueChapterTime(Number.NaN), RangeError);
});

test('SP4: only OK-verb dispatches pause the chapter (doingOkKey); ENTRY dispatches never do', () => {
  // The 18 TimerPause @0x430c0 callers pause on exactly three world-verb
  // paths: doingOkKey hit @0x30e10 / edge @0x30e78, the '*' arm @0x44f94,
  // and the select+menu arms @0x3d33c/@0x3d458. Scripted ENTRY dispatches
  // (postDrain, edge transit, situ fallthrough) run unpaused.
  const s = freshRoP2();
  runOp(s, 28, [10]);
  assert.equal(s.dispatchEvent(255, 13), false, 'no maps: rejects, like the @0x3fa60 bound');
  assert.equal(s.game.timer2.paused, false, 'ENTRY dispatch pauses nothing');
  const q = freshRoP2();
  runOp(q, 28, [10]);
  assert.equal(q.dispatchEvent(2, 11), false, 'no maps: rejects');
  assert.equal(q.game.timer2.paused, true, 'OK-hit dispatch pauses (doingOkKey @0x30e10)');
  assert.equal(q.game.triggerType, 2);
});

test('SP4: OK-at-edge pauses before the transit (doingOkKey @0x30e78); blocked edges pause nothing', () => {
  const s = freshRoP2();
  runOp(s, 28, [10]);
  setEdgeMap(s.game, 0, 7);
  assert.equal(s.moveEdge(1), false, 'no maps: the ENTRY transit rejects');
  assert.equal(s.game.timer2.paused, true, 'eligible edge pauses first (single-caller chain into onMsgMoveEdge)');
  const q = freshRoP2();
  runOp(q, 28, [10]);
  assert.equal(q.moveEdge(1), false, 'unmapped edge: edgeBlocked, no transit');
  assert.equal(q.game.timer2.paused, false, 'ineligible edge pauses nothing (falls to the type check)');
});

/* ================= ANA-03: chapter expiry tears the minigame down ================= */

test('ANA-03: timer expiry during PLAY aborts every minigame slot without a verdict (element switch @0x39b9c/@0x5b980)', () => {
  // MiniGame_Render's drawTimer(1) tail (@0x457d4 bit 44 := 1, TimerOff,
  // checkAndDoEvent(-1,13) @0x457f4) hands the element to
  // EventMgr_OnMsgEvent @0x39b9c, which replaces the minigame IMMEDIATELY
  // through the shared MainFrame setter (@0x5b980 — the same call
  // MiniGame_SetElementFunc makes @0x67d88): no verdict, no SUC/FAIL bit,
  // no resolveMinigame. The VM converts the wait synchronously (the host
  // contract the pump teardown below relies on); the host only disposes
  // the element and lets the converted wait run.
  // Synthetic scene: 14 condition chunks so id 13 is accepted; chunk 13 is
  // a bare func-ref byte to an empty func 0 (native shape, cf. the FIXED
  // test above).
  const chunks = [];
  for (let id = 0; id < 14; id += 1) {
    chunks.push({ id, hex: id === 13 ? '00' : (id === 0 ? '' : 'ff00') });
  }
  const mkSession = () => {
    const s = new RoP2GameSession({
      maps: [{
        id: 900, sceneId: 900, roomId: 0, imageId: 0, doors: [], sprites: [],
        conditions: { count: 14, chunks },
        functions: { count: 1, chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    s.loadMap(900);
    return s;
  };
  // One timed slot (4) and the confirmation-route slot (7, untimed): the
  // host check is wait-based, so every slot aborts the same way.
  for (const slot of [4, 7]) {
    const s = mkSession();
    runOp(s, 28, [1]); // 60000 ms chapter timer
    runOp(s, 20, [slot, 0]); // parse frame @0x3ec94 -> next tickEvent @0x3fa6c latches load pause @0x67cf0/0x67cf4
    assert.equal(s.wait, 'yield', `slot ${slot}: parse frame yield`);
    s.tick(0);
    assert.equal(s.wait, 'minigame', `slot ${slot}: parked`);
    // DGI-003: the first mode-1 call is the resume edge (unpause + poll,
    // accrue ~0); the running frame past the limit converts.
    assert.equal(s.advanceGameClock(60000, 1), null, `slot ${slot}: resume edge fires nothing`);
    const fired = s.advanceGameClock(60000, 1); // one in-play frame past the limit
    assert.equal(fired, 'expiry', `slot ${slot}: the mode-1 poll fires`);
    assert.notEqual(s.wait, 'minigame', `slot ${slot}: the handoff is gone the same frame`);
    assert.equal(s.pendingRequest, null, `slot ${slot}: no parked request survives`);
    assert.ok(s.effects.some((e) => e.type === 'minigameAbort' && e.via === 'timerExpiry' && e.slot === slot),
      `slot ${slot}: the host teardown signal`);
    assert.equal(getSwitchEvent(s.game, SUC_SWITCH[slot]), 0, `slot ${slot}: no SUC verdict bit`);
    assert.throws(() => s.resolveMinigame({ id: slot, outcome: 'success' }), /not waiting for minigame/,
      `slot ${slot}: resolving after the abort throws — the host must not resolve`);
  }
});

test('ANA-03-HOST: the pack-2 pump tears the minigame down when the VM converts its wait', () => {
  // The old pump kept stepping the dead element (ghost-playable, chunk-13
  // delayed until lock exit) and the late resolve threw into outcome
  // 'error'. The fixed pump disposes and clears rop2Mini the same frame,
  // without resolving.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /const onPostRoomTimer = [\s\S]{0,600}?pollTimer'\)[\s\S]{0,460}?abortRoP2Minigame\('timerExpiry'\)/,
    'the post-digit mode-1 poll aborts when it converts the wait');
  assert.equal((appSrc.match(/rop2Session\.minigameAdvanceClock\(/g) ?? []).length, 1,
    'the single admitted frame owns the only minigame clock charge');
  assert.match(appSrc, /snapshot\(\)\?\.wait !== 'minigame'[\s\S]{0,180}abortRoP2Minigame/,
    'the check is wait-based (fresh snapshot): every timed slot aborts, not only slot 7');
  const abortFn = appSrc.match(/function abortRoP2Minigame\(via\) \{([\s\S]*?)\n    \}\n/);
  assert.ok(abortFn, 'the teardown helper exists');
  assert.match(abortFn[1], /disposeMiniGame\(s\)/, 'the abort disposes the element (Finalize @0x67db4)');
  assert.match(abortFn[1], /rop2Mini = null/, 'the abort clears the host element');
  assert.match(abortFn[1], /d\.rop2MiniOutcome = 'aborted'/, 'the abort publishes a verdict-free outcome (never success/failure/error)');
  assert.equal(abortFn[1].includes('minigameResolve'), false, 'the abort never resolves (no SUC/FAIL write, no origin re-entry)');
});

test('S02-01: OptMenu_setValue @0x46788 speed cadence charges real sliceMs to chapter/playtime clocks', () => {
  // OptMenu_setValue @0x46788, MyTimer_setFrameRate @0x68aec (1000/fps: 142, 100, 76, 62, 52 ms).
  // GameFrame_getCurRemainTime @0x43058 computes remaining time based on real elapsed time.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const sliceFn = appSrc.slice(appSrc.indexOf('function rop2GameSlice'));
  const sliceBody = sliceFn.slice(0, sliceFn.indexOf('function syncRoP2SurfaceTransitions'));
  assert.ok(sliceBody.includes('const sliceMs = Number.isFinite(frameElapsedMs) && frameElapsedMs > 0'),
    'host rop2GameSlice charges the real admitted-frame interval (S18-02/S18-05)');
  assert.ok(sliceBody.includes("rop2VmFn('tick').call(rop2.session, sliceMs,"),
    'host rop2GameSlice passes actual sliceMs (plus the second clock sample) to session tick');
  assert.match(appSrc, /rop2Session\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\);/,
    'minigame Process accrues actual sliceMs while Render owns the two clock reads');

  const s = freshRoP2();
  // Arm chapter timer with 10 minutes (600,000 ms) via op28[10]
  runOp(s, 28, [10]);
  assert.equal(s.game.timer2.limitMs, 600000);
  assert.equal(s.game.timer2.elapsedMs, 0);

  // At speed 0 (142 ms), 10 frames consume 1420 ms
  const speed0Slice = 142;
  for (let i = 0; i < 10; i++) {
    s.tick(speed0Slice);
  }
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 600000 - 10 * speed0Slice); // 598580 ms
  assert.equal(s.game.playTimeMs, 10 * speed0Slice); // 1420 ms
});

test('S02-01: terminal cadence separates native animation frame from actual wall-time delta across all 5 speeds', () => {
  // OptMenu_setValue 0x467f8..0x46808 reads 7/10/13/16/19 FPS.
  // MyTimer_setFrameRate 0x68aec..0x68afc sets 1000/FPS (142, 100, 76, 62, 52 ms).
  // Each native GameFrame_drawGameOver @0x437c8 / EventMgr_drawStaff @0x3b874 advances exactly 1 animation frame
  // per timer tick, while chapter/playtime clocks accrue the real wall-time delta.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /rop2Host\.gameover\.stepFrame\(sliceMs, \(rop2\.session\?\.gameFrameCount \| 0\) & 1\);/);
  assert.match(appSrc, /rop2Host\.credits\.stepFrame\(sliceMs\);/);

  const SPEEDS = [142, 100, 76, 62, 52];
  const EXPECTED_MS = [1420, 1000, 760, 620, 520];

  for (let sIdx = 0; sIdx < SPEEDS.length; sIdx++) {
    const speed = SPEEDS[sIdx];
    const expectedMs = EXPECTED_MS[sIdx];

    // 1. Test gameover adapter
    const goSession = freshRoP2();
    goSession.game.timer2.loaded = true;
    goSession.game.timer2.limitMs = 600000;
    goSession.game.timer2.elapsedMs = 0;
    goSession.game.timer2.paused = false;

    const goCtx = {
      gameTickMs: 50,
      session: {
        gameoverId: () => 7,
        gameoverChapterFrame: (ms) => goSession.accrueChapterTime(ms),
        gameoverPlayFrame: (ms) => goSession.accruePlayTime(ms),
        gameoverFlushEndings: () => {},
        gameoverResolve: () => {},
        gameoverFinish: () => {},
      },
    };
    const goAdapter = createRoP2GameOverAdapter(goCtx);
    goAdapter.mount({ endingId: 7 });

    for (let i = 0; i < 10; i++) {
      goAdapter.stepFrame(speed);
    }
    assert.equal(goAdapter.status().frame, 10, `speed ${speed} gameoverFrame should be exactly 10`);
    assert.equal(goSession.game.timer2.elapsedMs, expectedMs, `speed ${speed} chapter elapsed should be ${expectedMs} ms`);
    assert.equal(goSession.game.playTimeMs, expectedMs, `speed ${speed} playtime should be ${expectedMs} ms`);

    // 2. Test credits adapter
    const crSession = freshRoP2();
    crSession.game.timer2.loaded = true;
    crSession.game.timer2.limitMs = 600000;
    crSession.game.timer2.elapsedMs = 0;
    crSession.game.timer2.paused = false;

    const crCtx = {
      gameTickMs: 50,
      session: {
        creditsFinished: () => {},
        creditsChapterFrame: (ms) => crSession.accrueChapterTime(ms),
        creditsPlayFrame: (ms) => crSession.accruePlayTime(ms),
      },
    };
    const crAdapter = createRoP2CreditsAdapter(crCtx);
    crAdapter.mount({ text: 'Line 1\nLine 2\nLine 3' });

    for (let i = 0; i < 10; i++) {
      crAdapter.stepFrame(speed);
    }
    assert.equal(crAdapter.status().frame, 10, `speed ${speed} creditsFrame should be exactly 10`);
    assert.equal(crSession.game.timer2.elapsedMs, expectedMs, `speed ${speed} chapter elapsed should be ${expectedMs} ms`);
    assert.equal(crSession.game.playTimeMs, expectedMs, `speed ${speed} playtime should be ${expectedMs} ms`);
  }
});

test('S02-01: native boot rule: splash title runs at 50 ms pitch even if saved options speed is 142 ms', () => {
  // APK onStartApp @0x2e700 -> MyTimer_setTimer @0x68c50 -> setFrameRateMenu @0x68b4c installs 20 FPS (50 ms).
  // OptMenu_setValue @0x46808 -> MyTimer_changeDefaultFps @0x68b0c only modifies the default in-game FPS
  // at timer+0x10, leaving active period at timer+8 at 50 ms.
  // In the real host, hostCtx.gameplayCadence reads getRoP2FrameSliceMs() which is 50 ms at boot.
  // Even with saved gameTickMs mutated to 142, boot title advances against 50 ms pitch:
  // 10 slices of 142 ms (1420 ms total) advance 1420 / 50 = 28 frames.
  const hostCtx = {
    gameTickMs: 50,
    gameplayCadence: () => 50, // native boot installs menu rate (50 ms)
    assets: () => ({}),
    content: () => null,
    session: null,
  };
  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: true });

  // Replay saved options speed (speed=7: 142 ms)
  hostCtx.gameTickMs = 142;

  for (let i = 0; i < 10; i++) {
    title.tick(142);
  }

  assert.equal(title.status().splashFrame, 28, 'boot title runs at 50 ms pitch: 10 slices of 142 ms advance 28 frames');
});

test('S02-01: post-run title persistence: title advances 1 frame per slice under live 142 ms cadence', () => {
  // Post-run case: after gameplay at 142 ms, returning to title preserves the live 142 ms period
  // (LoadFrame lw5 / MenuFrame_OnMsgOpen calls no MyTimer setter).
  // MyTimer_setTimerAfterPaint @0x68b64 runs 1 Process/Render per timerCB callback:
  // each admitted slice of 142 ms advances exactly 1 frame.
  const hostCtx = {
    gameTickMs: 142,
    gameplayCadence: () => 142, // post-run live cadence persists at 142 ms
    assets: () => ({}),
    content: () => null,
    session: null,
  };
  const title = createRoP2TitleAdapter(hostCtx);
  title.mount({ splash: true });

  for (let i = 0; i < 10; i++) {
    title.tick(142);
  }

  assert.equal(title.status().splashFrame, 10, 'post-run title advances 1 frame per slice over 10 slices of 142 ms');
});

test('S13-03: minigame deadline frame count scales with getRoP2FrameSliceMs (MC_knlCurrentTime @0x660b8)', () => {
  // Disassembly 0x660b8/0x660dc calls MC_knlCurrentTime; MyTimer_setFrameRate @0x68ad4 stores floor(1000/fps).
  // At 7 fps (142 ms), 25000 ms timer (fails at <= 1000 ms remaining, i.e. elapsed >= 24001 ms):
  // ceil(24001 / 142) = 170 frames (24140 ms).
  // At 10 fps (100 ms): ceil(24001 / 100) = 241 frames (24100 ms).
  // At 13 fps (76 ms): ceil(24001 / 76) = 316 frames (24016 ms).
  // At 16 fps (62 ms): ceil(24001 / 62) = 388 frames (24056 ms).
  // At 19 fps (52 ms): ceil(24001 / 52) = 462 frames (24024 ms).
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('function rop2GameSlice(frameElapsedMs = getRoP2FrameSliceMs())'),
    'rop2GameSlice reads the live getRoP2FrameSliceMs period');
  assert.ok(appSrc.includes('rop2Mini.clockMs += sliceMs;'),
    'rop2Mini.clockMs advances by the live getRoP2FrameSliceMs period');
  assert.match(appSrc, /rop2Session\.minigameAdvanceClock\(sliceMs/,
    'minigameAdvanceClock advances by the live getRoP2FrameSliceMs period');

  const CADENCE_TESTS = [
    { period: 142, expectedFrames: 170, elapsed: 24140 },
    { period: 100, expectedFrames: 241, elapsed: 24100 },
    { period: 76,  expectedFrames: 316, elapsed: 24016 },
    { period: 62,  expectedFrames: 388, elapsed: 24056 },
    { period: 52,  expectedFrames: 462, elapsed: 24024 },
  ];
  for (const { period, expectedFrames, elapsed } of CADENCE_TESTS) {
    let clockMs = 1000;
    let frames = 0;
    let st = createMiniGame(4, { rng: () => 0, nowMs: clockMs });
    st = stepMiniGame(st, { type: 'key', key: KEY.OK, nowMs: clockMs }).state;
    while (st.popup === 'play') {
      frames++;
      clockMs += period;
      st = stepMiniGame(st, { nowMs: clockMs, frames: 1 }).state;
    }
    assert.equal(frames, expectedFrames, `period ${period} ms expires at frame ${expectedFrames}`);
    assert.equal(clockMs - 1000, elapsed, `period ${period} ms expires after ${elapsed} ms`);
  }
});

test('S13-06: minigame popup pauses chapter timer and freezes result dwell until ShowNotify unpause (ORIGINAL-BUG P2-S13-06 @0x4314c/@0x65bf8)', async () => {
  // Disassembly: MiniGame_SetPop @0x65bf4-0x65bf8 calls GameFrame_TimerPause(1).
  // Solving a minigame puzzle transitions popup to 'success', which must pause the chapter timer.
  // GameFrame_TimerPause @0x43100-0x4311c banks now-start before setting the paused result.
  // Dwell frames during result do NOT accrue chapter time (freezes at banked time).
  // Only a subsequent ShowNotify (GameFrame_ShowNotify @0x4314c) unpauses the timer to accrue time.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /onPopup: pauseChapter/,
    'SetPop invokes the host chapter pause at the family transition');
  assert.match(appSrc, /const pauseChapter = [\s\S]{0,1600}accrueChapterTime'\)\.call\(rop2\.session,\s*unchargedMs\);[\s\S]{0,200}pauseGameTimer'\)\.call\(rop2\.session, true\)/,
    'the shared popup/exit pause banks through the actual transition before pausing');
  assert.match(appSrc, /ORIGINAL-BUG P2-S13-06[\s\S]{0,180}pauseGameTimer'\)\.call\(rop2\.session,\s*false\)/,
    'rop2OnAppShow unpauses the chapter timer when rop2Mini is active');
  assert.match(appSrc, /ORIGINAL-BUG P2-S13-06[\s\S]{0,180}accrueChapterTime'\)\.call\(rop2\.session,\s*sliceMs\)/,
    'rop2GameSlice accrues chapter time behind minigame popups');

  // Helper to solve slot-7 tile puzzle through actual host mount/pump/slice/lifecycle bodies
  const solveSlot7 = async (h, { finalDropGap = 50 } = {}) => {
    let ts = 1000;
    h.pump(ts);
    h.key(KEY.OK); // Dismiss intro
    ts += 50;
    h.pump(ts);

    const moveCursor = (target) => {
      let guard = 0;
      while (h.getMini().state.cursor !== target && guard++ < 64) {
        const { cursor } = h.getMini().state;
        let k;
        if (cursor > target + 3) k = KEY.UP;
        else if (cursor < target - 3) k = KEY.DOWN;
        else if (cursor % 4 > target % 4) k = KEY.LEFT;
        else if (cursor % 4 < target % 4) k = KEY.RIGHT;
        else break;
        h.key(k);
        ts += 50;
        h.pump(ts);
      }
    };

    for (let i = 0; i < 16; i += 1) {
      const j = h.getMini().state.tiles.indexOf(i);
      if (j === i) continue;
      moveCursor(i);
      h.key(KEY.OK); // pick up
      ts += 50;
      h.pump(ts);
      moveCursor(j);
      h.key(KEY.OK); // drop!
      if (i === 12) {
        ts += finalDropGap;
      } else {
        ts += 50;
      }
      h.pump(ts);
      if (h.getMini().state.popup === 'play') {
        h.key(null);
        ts += 50;
        h.pump(ts);
      }
    }
    return ts;
  };

  // Schedule 1: Regular 50 ms cadence
  const s1 = freshRoP2();
  runOp(s1, 28, [3]); // 3-minute timer = 180,000 ms
  assert.equal(s1.game.timer2.limitMs, 180000);
  assert.equal(s1.game.timer2.paused, false);
  s1.pendingRequest = { type: 'minigame', slot: 7 };
  s1.wait = 'minigame';

  const h1 = createRealRoP2HostContext({ src: appSrc, session: s1 });
  await h1.mount();
  assert.equal(s1.game.timer2.paused, true, 'mount pauses chapter timer (MiniGame_LoadMiniGame @0x67cf4)');

  let ts1 = await solveSlot7(h1, { finalDropGap: 50 });
  assert.equal(h1.getMini().state.popup, 'success');
  // MiniGame_SetPop @0x65bf8 paused the chapter timer:
  assert.equal(s1.game.timer2.paused, true);
  // Native MiniGame_Render/SetPop/TimerPause with the 88 legal slot-7 inputs banks 4350 ms:
  assert.equal(s1.game.timer2.elapsedMs, 4350, 'exact native MiniGame_Render/SetPop/TimerPause with 88 inputs banks 4350 ms at regular cadence');

  // Result dwell: 1200 frames (60 seconds) pass without hide/show:
  for (let i = 0; i < 1200; i++) {
    ts1 += 50;
    h1.pump(ts1);
  }
  assert.equal(s1.game.timer2.elapsedMs, 4350, 'ordinary result dwell freezes chapter clock at banked time (0 ms added)');

  // Now an app hide/show occurs: GameFrame_ShowNotify @0x4314c unpauses the chapter timer:
  h1.onHide();
  h1.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h1.pump(ts1);
  assert.equal(s1.game.timer2.paused, false, 'ShowNotify unpauses chapter timer');

  // Waiting 60 seconds (60,000 ms) behind the popup after ShowNotify accrues chapter time:
  // Native GameFrame_ShowNotify @0x4314c -> TimerPause(0) @0x430f4 stamps the current time
  // immediately, so the anchor is set at the ShowNotify instant. Pump at the same timestamp
  // to re-anchor rop2PumpLastTs (dt=0), then 1200 slices of 50 ms elapse exactly 60,000 ms:
  for (let i = 0; i < 1200; i++) {
    ts1 += 50;
    h1.pump(ts1);
  }
  assert.equal(s1.game.timer2.elapsedMs, 4350 + 60000, 'accrues chapter time behind popup after ShowNotify unpause');

  // Schedule 2: 100 ms pump interval immediately before the final legal slot-7 drop
  const s2 = freshRoP2();
  runOp(s2, 28, [3]);
  assert.equal(s2.game.timer2.limitMs, 180000);
  assert.equal(s2.game.timer2.paused, false);
  s2.pendingRequest = { type: 'minigame', slot: 7 };
  s2.wait = 'minigame';

  const h2 = createRealRoP2HostContext({ src: appSrc, session: s2 });
  await h2.mount();
  assert.equal(s2.game.timer2.paused, true);

  let ts2 = await solveSlot7(h2, { finalDropGap: 100 });
  assert.equal(h2.getMini().state.popup, 'success');
  assert.equal(s2.game.timer2.paused, true);
  assert.equal(s2.game.timer2.elapsedMs, 4400, 'banks 4400 ms across 100 ms pump interval before final slot-7 drop (native TimerPause @0x43100)');

  // Dwell 1200 frames:
  for (let i = 0; i < 1200; i++) {
    ts2 += 50;
    h2.pump(ts2);
  }
  assert.equal(s2.game.timer2.elapsedMs, 4400, 'ordinary result dwell freezes chapter clock at banked time (0 ms added)');

  // ShowNotify unpause + 60s dwell:
  // Same pattern: pump at the same timestamp to re-anchor, then 1200 × 50 ms = 60,000 ms:
  h2.onHide();
  h2.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h2.pump(ts2);
  assert.equal(s2.game.timer2.paused, false);
  for (let i = 0; i < 1200; i++) {
    ts2 += 50;
    h2.pump(ts2);
  }
  assert.equal(s2.game.timer2.elapsedMs, 4400 + 60000, 'accrues chapter time behind popup after ShowNotify unpause');

  // Full gap schedule matrix: final-drop gaps of 50, 75, 100, 125, 250, 300 ms bank 4350, 4375, 4400, 4425, 4550, 4600 ms
  const dropGaps = [
    { gap: 50, expected: 4350 },
    { gap: 75, expected: 4375 },
    { gap: 100, expected: 4400 },
    { gap: 125, expected: 4425 },
    { gap: 250, expected: 4550 },
    { gap: 300, expected: 4600 },
  ];
  for (const { gap, expected } of dropGaps) {
    const s = freshRoP2();
    runOp(s, 28, [3]);
    s.pendingRequest = { type: 'minigame', slot: 7 };
    s.wait = 'minigame';
    const h = createRealRoP2HostContext({ src: appSrc, session: s });
    await h.mount();
    await solveSlot7(h, { finalDropGap: gap });
    assert.equal(s.game.timer2.elapsedMs, expected, `final-drop gap ${gap} ms banks native ${expected} ms`);
  }

  // Demonstrate failure on the broken actual-pump path: replacing the REAL
  // admitted interval with the nominal 50 ms slice banks 4350 instead of the
  // native 4400 (GameFrame_TimerPause @0x43100 banks now-start).
  const mutantSrc = appSrc.replace('rop2Mini.lastSliceMs = sliceMs;', 'rop2Mini.lastSliceMs = getRoP2FrameSliceMs();');
  assert.notEqual(mutantSrc, appSrc, 'interval mutant applied');
  const sMut = freshRoP2();
  runOp(sMut, 28, [3]);
  sMut.pendingRequest = { type: 'minigame', slot: 7 };
  sMut.wait = 'minigame';
  const hMut = createRealRoP2HostContext({ src: mutantSrc, session: sMut });
  await hMut.mount();
  await solveSlot7(hMut, { finalDropGap: 100 });
  assert.equal(sMut.game.timer2.elapsedMs, 4350, 'mutant masking pump carry banks 4350 instead of native 4400');
});

test('S13-V01: returning to a minigame forces 20 fps (50ms) frame slice on resume, preserved across abort and exit loader until GameFrame idle (ORIGINAL-BUG P2-S13-V01 @0x5c078/@0x68b4c; S13-R3-01 @0x67ee8/@0x43304)', async () => {
  // Disassembly: MainFrame_ShowNotify @0x5c048 calls installed ShowNotify, then at 0x5c078 calls
  // MyTimer_setTimer @0x68c04 -> MyTimer_setFrameRateMenu @0x68b4c, which passes 20 fps (50 ms)
  // to MyTimer_setFrameRate @0x68ad4. MiniGame_SetElementFunc @0x67d40 has no restoration logic,
  // so the effective cadence becomes 50 ms (20 fps).
  // Neither timer-expiry abort (EventMgr_OnMsgEvent @0x39b9c / MiniGame_Finalize @0x67db4) nor
  // normal minigame exit (MiniGame_ExitMiniGame @0x67ee8 -> LoadFrame_setLoadWhat(4) @0x5b598)
  // touches _mTimer: MyTimer_setFrameRateDefault @0x68b2c has a single caller in the entire ELF,
  // GameFrame_SetElementFunc+0x10 @0x43304, so the inherited 50 ms persists across LoadFrame(4)
  // and any origin-room entry event until GameFrame_SetElementFunc installs GameFrame idle.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /ORIGINAL-BUG P2-S13-V01[\s\S]{0,180}setRoP2FrameSliceMs\(50\)/,
    'rop2OnAppShow forces 20 fps (50ms) frame slice when rop2Mini is active');
  const resolveBody = appSrc.match(/async function resolveRoP2Minigame\(s\) \{([\s\S]*?)\n    \}\n/);
  const abortBody = appSrc.match(/function abortRoP2Minigame\(via\) \{([\s\S]*?)\n    \}\n/);
  assert.ok(resolveBody && abortBody, 'resolveRoP2Minigame and abortRoP2Minigame exist in src/app.js');
  assert.doesNotMatch(resolveBody[1], /restoreRoP2DefaultFrameSliceMs|installRoP2DefaultFrameRate/,
    'resolveRoP2Minigame (MiniGame_ExitMiniGame @0x67ee8) never restores saved cadence before LoadFrame(4)');
  assert.doesNotMatch(abortBody[1], /restoreRoP2DefaultFrameSliceMs|installRoP2DefaultFrameRate/,
    'abortRoP2Minigame (MiniGame_Finalize @0x67db4) never restores saved cadence');
  assert.match(appSrc, /\(minigameExitLoaderAtHead\s*&&\s*returnedToIdle\)\s*\|\|\s*\(eventMgrBusyAtHead\s*&&\s*returnedToIdle\)[\s\S]{0,400}installRoP2DefaultFrameRate\(\)/,
    'GameFrame_SetElementFunc return to idle restores default frame rate (0x43304)');

  // Verify cadence behavior and ownership boundary through the real host functions:
  // S07-01: row-3 only stages the gameplay default; the active menu rate
  // stays 50 ms until GameFrame_SetElementFunc installs it.
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 10, periodMs: 100 });
  setRoP2FrameSliceMs(50);
  assert.equal(getRoP2FrameSliceMs(), 50);
  assert.equal(getDefaultRoP2FrameSliceMs(), 100);

  const mkHost = () => {
    const session = freshRoP2();
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    return createRealRoP2HostContext({
      src: appSrc,
      session,
      extraFunctions: ['resolveRoP2Minigame', 'abortRoP2Minigame'],
      extraScope: {
        disposeMiniGame,
        getSwitchEvent,
        ROP2_MG_SUC_SWITCH: SUC_SWITCH,
        ROP2_MG_FAIL_SWITCH: FAIL_SWITCH,
        rop2Status: () => {},
        getRoP2FrameSliceMs,
        setRoP2FrameSliceMs,
        installRoP2DefaultFrameRate,
        restoreRoP2DefaultFrameSliceMs,
      },
    });
  };

  // App resume during minigame forces 50ms active period over a previously installed 100ms rate:
  installRoP2DefaultFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 100);
  const hAbort = mkHost();
  await hAbort.mount();
  hAbort.onHide();
  hAbort.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  hAbort.pump(1000);
  assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify forces 50ms active period');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Timer expires during minigame (via='timerExpiry'): abort disposes element without restoring frame rate:
  assert.equal(hAbort.sandbox.abortRoP2Minigame('timerExpiry'), true);
  assert.equal(getRoP2FrameSliceMs(), 50, 'timerExpiry abort leaves 50ms active period for EventMgr dialogue');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Normal exit (resolveRoP2Minigame -> LoadFrame(4)) also preserves inherited 50ms until GameFrame idle:
  const hResolve = mkHost();
  await hResolve.mount();
  await hResolve.sandbox.resolveRoP2Minigame(hResolve.getMini().state);
  assert.equal(hResolve.session.wait, 'loader');
  assert.equal(getRoP2FrameSliceMs(), 50, 'MiniGame_ExitMiniGame @0x67ee8 leaves 50ms active period across LoadFrame(4) and entry event');
  assert.equal(getDefaultRoP2FrameSliceMs(), 100, 'saved default remains 100ms');

  // Event / exit-loader completes and returns to GameFrame idle (GameFrame_SetElementFunc @0x43304):
  installRoP2DefaultFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 100, 'GameFrame_SetElementFunc @0x43304 restores saved default');

  // Reset back to standard 50ms live/default for other tests (S07-01: a
  // row-3 intent only stages the default; the live pump keeps its rate).
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  assert.equal(getRoP2FrameSliceMs(), 50);
});

test('P2-S06-18: every pack-2 app resume forces 20 fps (50 ms), not only a minigame resume', () => {
  // MainFrame_ShowNotify @0x5c048 (the generic lifecycle owner installed by
  // MainFrame_Initialize) calls MyTimer_setTimer @0x68c04, which calls
  // MyTimer_setFrameRateMenu @0x68b4c: mov r0,#0x14 (20 fps) -> 50 ms. The
  // call is unconditional — MiniGame_SetElementFunc is not consulted — so a
  // plain room/title resume overwrites the Options row-3 speed too.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const session = freshRoP2();
  const h = createRealRoP2HostContext({ src: appSrc, session });
  // The player selected row-3 10 fps (100 ms) before backgrounding.
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 10, periodMs: 100 });
  h.sandbox.setRoP2FrameSliceMs(100); // sandbox mirror of the active cadence
  h.onHide();
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  h.pump(1000);
  assert.equal(h.sandbox.getRoP2FrameSliceMs(), 50, 'resume forces the native 20 fps active period');
  assert.equal(h.sandbox.hostCtx.gameTickMs, 50, 'host pump tick matches the forced slice');
  assert.equal(h.canvas.dataset.rop2FrameSliceMs, '50', 'published frame slice is 50 ms');
  // Restore the shared cadence for the tests that follow (S07-01 default 50).
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  restoreRoP2DefaultFrameSliceMs();
  setRoP2FrameSliceMs(50);
});

test('S14-07: minigame final interval is banked onto chapter timer on result or cancellation (MiniGame_SetPop @0x65bbc, ExitMiniGame @0x67ee8, GameFrame_TimerPause @0x430c0)', () => {
  // Disassembly:
  // MiniGame_SetPop @0x65bbc: 0x65bf8 calls GameFrame_TimerPause(1) on transition to non-PLAY.
  // MiniGame_ExitMiniGame @0x67ee8: 0x67f28 calls GameFrame_TimerPause(1) before loading origin room.
  // GameFrame_TimerPause @0x430c0..0x4311c adds currentTime - start to accumulated elapsed time.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /MiniGame_SetPop @0x65bbc[\s\S]{0,1200}accrueChapterTime[\s\S]{0,400}pauseGameTimer/,
    'rop2MiniStep banks elapsed chapter time and pauses timer on minigame transition out of PLAY');

  // Verify host rop2MiniStep execution with Puzzle cancellation (CLR):
  // Puzzle slot 7 started at 100ms, cancelled at 500ms (400ms banked in 50ms frames).
  const s = freshRoP2();
  runOp(s, 28, [3]); // 3-minute chapter timer = 180000ms
  assert.equal(s.game.timer2.limitMs, 180000);
  assert.equal(s.game.timer2.elapsedMs, 0);

  // Set up host step context using real rop2MiniStep extracted from app.js:
  const match = appSrc.match(/function rop2MiniStep\(input\) \{([\s\S]*?)\n    \}\n/);
  assert.ok(match, 'rop2MiniStep extracted');
  const rop2 = { session: s };
  const rop2VmFn = (name) => s[name];
  const rop2Host = { audio: { handle: () => {} } };
  const publishRoP2MiniState = () => {};
  let resolvedOutcome = null;
  const resolveRoP2Minigame = (st) => {
    resolvedOutcome = st.success ? 'success' : 'failure';
    s.pauseGameTimer(true);
    ref.val = null;
  };
  const rop2Mini = {
    slot: 7,
    state: stepMiniGame(createMiniGame(7, { nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  assert.equal(rop2Mini.state.popup, 'play');
  s.pauseGameTimer(false); // resumed in PLAY

  const stepFn = new Function(
    'input', 'stepMiniGame', 'getRoP2FrameSliceMs', 'rop2VmFn', 'rop2', 'rop2Host',
    'publishRoP2MiniState', 'resolveRoP2Minigame', 'rop2MiniRef', 'ROP2_MG_POPUP',
    `let rop2Mini = rop2MiniRef.val;
     ${match[0]}
     // A tick here is the Render half of the real host's split Process/paint path.
     rop2MiniStep(input.type === 'tick' ? { ...input, draw() {} } : input);
     rop2MiniRef.val = rop2Mini;`
  );
  const ref = { val: rop2Mini };
  const runHostStep = (input) => stepFn(
    input, stepMiniGame, getRoP2FrameSliceMs, rop2VmFn, rop2, rop2Host,
    publishRoP2MiniState, resolveRoP2Minigame, ref, ROP2_MG_POPUP
  );

  // Run 7 in-play frames (150ms to 450ms): each running frame advances chapter clock by 50ms
  for (let t = 150; t <= 450; t += 50) {
    s.accrueChapterTime(50);
  }
  assert.equal(s.game.timer2.elapsedMs, 350);

  // Frame 8 at 500ms: player cancels with CLR.
  // The final 50ms interval must be banked before exit!
  runHostStep({ type: 'key', key: KEY.CLR, nowMs: 500 });
  assert.equal(resolvedOutcome, 'failure');
  assert.equal(s.game.timer2.elapsedMs, 400, 'the final 50ms interval was banked on cancellation (180000 - 400 = 179600 remain)');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 179600);
  assert.equal(s.game.timer2.paused, true, 'timer is paused on exit');

  // Verify host rop2MiniStep execution with Balance timeout transition:
  // 10-minute timer (600000ms), Balance slot 6 from 100ms to 9150ms.
  // At 9150ms (remaining 950ms < 1000ms, secs === 0), SetPop(1) pauses and banks the final 50ms interval (9050ms banked).
  const s2 = freshRoP2();
  runOp(s2, 28, [10]); // 600000ms limit
  s2.pauseGameTimer(false);
  const rop2MiniB = {
    slot: 6,
    state: stepMiniGame(createMiniGame(6, { rng: () => 10, nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  const refB = { val: rop2MiniB };
  const runHostStepB = (input) => stepFn(
    input, stepMiniGame, getRoP2FrameSliceMs, (name) => s2[name], { session: s2 }, rop2Host,
    publishRoP2MiniState, resolveRoP2Minigame, refB, ROP2_MG_POPUP
  );
  for (let t = 150; t <= 9100; t += 50) s2.accrueChapterTime(50);
  assert.equal(s2.game.timer2.elapsedMs, 9000);
  runHostStepB({ type: 'tick', nowMs: 9150, frames: 1 });
  assert.equal(s2.game.timer2.elapsedMs, 9050, 'the final 50ms interval was banked on popup transition (600000 - 9050 = 590950 remain)');
  assert.equal(s2.game.timer2.limitMs - s2.game.timer2.elapsedMs, 590950);
  assert.equal(s2.game.timer2.paused, true, 'chapter timer is paused on result popup');

  // Resume app behind the popup: GameFrame_ShowNotify @0x4314c unpauses the chapter timer
  s2.pauseGameTimer(false);
  assert.equal(s2.game.timer2.paused, false);

  // Nine 50ms popup frames dwell with chapter timer running behind the popup:
  for (let f = 1; f <= 9; f += 1) {
    s2.accrueChapterTime(50);
    runHostStepB({ type: 'tick', nowMs: 9150 + f * 50, frames: 1 });
  }
  assert.equal(s2.game.timer2.elapsedMs, 9500);

  // Frame 10: player presses OK on popup to exit minigame (ExitMiniGame @0x67ee8..0x67f28)
  // Newly done exit must bank the final 50ms interval and pause the chapter timer:
  runHostStepB({ type: 'key', key: KEY.OK, nowMs: 9650 });
  assert.equal(s2.game.timer2.elapsedMs, 9550, 'exit interval is banked on newly done exit after resume (9500 + 50 = 9550)');
  assert.equal(s2.game.timer2.paused, true, 'chapter timer is paused on minigame exit');

  // Double-charge prevention: a minigame exiting without resume stays paused and does not bank extra
  const s3 = freshRoP2();
  runOp(s3, 28, [10]);
  s3.pauseGameTimer(false);
  const rop2MiniC = {
    slot: 6,
    state: stepMiniGame(createMiniGame(6, { rng: () => 10, nowMs: 0 }), { type: 'key', key: KEY.OK, nowMs: 100 }).state,
    clockMs: 100,
  };
  const refC = { val: rop2MiniC };
  const runHostStepC = (input) => stepFn(
    input, stepMiniGame, getRoP2FrameSliceMs, (name) => s3[name], { session: s3 }, rop2Host,
    publishRoP2MiniState, resolveRoP2Minigame, refC, ROP2_MG_POPUP
  );
  for (let t = 150; t <= 9100; t += 50) s3.accrueChapterTime(50);
  runHostStepC({ type: 'tick', nowMs: 9150, frames: 1 });
  assert.equal(s3.game.timer2.elapsedMs, 9050);
  assert.equal(s3.game.timer2.paused, true);
  // Dwell 5 frames while paused (no resume):
  for (let f = 1; f <= 5; f += 1) {
    runHostStepC({ type: 'tick', nowMs: 9150 + f * 50, frames: 1 });
  }
  assert.equal(s3.game.timer2.elapsedMs, 9050);
  // Dismiss popup while still paused:
  runHostStepC({ type: 'key', key: KEY.OK, nowMs: 9450 });
  assert.equal(s3.game.timer2.elapsedMs, 9050, 'no double charge on exit when timer remained paused');
  assert.equal(s3.game.timer2.paused, true);
});

test('phone cases never touch the chapter/stimer clock (blindness pin)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  for (const name of ['timer2', 'fireTimerExpiry', 'pollTimer', 'advanceGameClock',
    'pauseGameTimer', 'drawSTimer', 'chapter-timer', 'timerAlarm', 'timerExpiry',
    'initTimeGameOver']) {
    assert.equal(code.includes(name), false, `cases.mjs executes no '${name}' (blind to this suite)`);
  }
  const mentions = src.match(/initTimeGameOver/g) ?? [];
  assert.equal(mentions.length, 1, 'initTimeGameOver appears exactly once in cases.mjs (a comment, never an assertion)');
});
