/** Pack-3 timer alarm releases the held input — GameFrame_drawTimer @0x5129c
 *  alarm block and GameFrame_TimerTimePlus @0x51d2c.
 *
 *  Native: the alarm dispatch at 0x5138c is followed by BOTH of its exits
 *  (the silent `beq` at 0x51394 and the consumed path) converging on
 *  `mvn r0,#4` at 0x513d8 and the tail `b GameFrame_KeyReleased @0x511fc`
 *  at 0x513e4. TimerTimePlus has the same tail at 0x51dd4-0x51ddc.
 *  GameFrame_KeyReleased 0x511fc puts a walking cursor into standby
 *  (0x51210/0x51284), clears _isFastMotionSet (0x51224-0x51230), zeroes the
 *  64-bit _lMouseCTime anchor (0x51234-0x5123c) and stores -9999 into
 *  _iKeyCode (0x51250-0x51260). GameFrame_SetElementFunc independently
 *  clears _iKeyCode at 0x503d0-0x503e8 when the room element returns.
 *
 *  Port defect: _fireTimerAlarm returned after the dispatch without calling
 *  world3KeyUp(), and situReenter (the SetElementFunc seam) kept the latch,
 *  so a direction held across the alarm resumed on the next room frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: both alarm arms tail-call KeyReleased(-5)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x5138c, 0xebffea9f, 'drawTimer: bl EventMgr_checkAndDoEvent (alarm dispatch)'],
    [0x51394, 0x0a00000f, 'drawTimer: beq 0x513d8 (silent alarm)'],
    [0x513d8, 0xe3e00004, 'drawTimer: mvn r0,#4 (-5)'],
    [0x513e4, 0xeaffff84, 'drawTimer: b GameFrame_KeyReleased'],
    [0x51dd4, 0xe3e00004, 'TimerTimePlus: mvn r0,#4 (-5)'],
    [0x51ddc, 0xeafffd06, 'TimerTimePlus: b GameFrame_KeyReleased'],
    [0x503d0, 0xe59f10c0, 'SetElementFunc: ldr r1,=_iKeyCode'],
    [0x503e8, 0xe5813000, 'SetElementFunc: str -9999,[_iKeyCode]'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Map 0 with condition chunk 1 -> function 1 (empty handler: the alarm HITS);
 *  evt ids without a loaded chunk are honest misses. */
function alarmSession(funcs = ['', '']) {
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
  s.pauseRoP3Timers(false);
  return s;
}

function armAlarm(s, secs, evt) {
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [60, 0, 0], offset: 0 }); // chapter 60 s
  s.execute({ id: 0, pc: 0 }, { opcode: 34, operands: [secs & 0xff, (secs >> 8) & 0xff, evt], offset: 0 });
  s.pauseRoP3Timers(false);
}

/** A held direction with its hold anchor and fast-motion latch armed. */
function holdDirection(s) {
  assert.equal(s.world3KeyDown(-4, 12345), true, 'GameFrame_KeyPressed latched the direction');
  s.world3.isFastMotionSet = 1; // Cursor_moveAndCheck fast-motion latch
  s.world3.mouseCTime = 12345; // _lMouseCTime hold anchor
  assert.equal(s._world3Key, -4);
  assert.equal(s.world3.mouseCTime, 12345);
}

test('a HIT alarm releases the direction: key -9999, hold anchor 0, fast latch 0', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 1);
  assert.equal(s.advanceGameClock(53000), 'alarm', 'remain 7000 < 8000: the alarm trips and its chunk runs');
  assert.equal(s._world3Key, null, 'GameFrame_KeyReleased stores -9999 into _iKeyCode');
  assert.equal(s.world3.mouseCTime, 0, 'the 64-bit hold anchor is zeroed');
  assert.equal(s.world3.isFastMotionSet, 0, 'the fast-motion latch is cleared');
});

test('a SILENT alarm (dispatch miss) still releases the direction', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 18); // no condition chunk 18: honest miss
  assert.equal(s.advanceGameClock(53000), 'alarm-silent');
  assert.equal(s._world3Key, null, 'the miss arm @0x51394 beq still reaches 0x513d8');
  assert.equal(s.world3.mouseCTime, 0);
  assert.equal(s.world3.isFastMotionSet, 0);
});

test('the TimerTimePlus alarm tail releases too (0x51dd4-0x51ddc)', () => {
  const s = alarmSession();
  holdDirection(s);
  armAlarm(s, 8, 1);
  // op32 [secs=65][sign=0]: s8(-65) -> limit 60000 - 65000 = -5000 (< 0)
  s.execute({ id: 0, pc: 0 }, { opcode: 32, operands: [65, 0, 0], offset: 0 });
  assert.equal(s._world3Key, null, 'TimePlus shares the KeyReleased tail');
  assert.equal(s.world3.mouseCTime, 0);
  assert.equal(s.world3.isFastMotionSet, 0);
});

test('the room-return boundary (GameFrame_SetElementFunc) clears a held key latch', () => {
  const s = alarmSession();
  holdDirection(s);
  // A held direction when an ordinary event starts; the empty handler drains
  // in the dispatch, ending the event -> postDrain -> SetElementFunc.
  assert.equal(s.dispatchEvent(255, 1), true);
  assert.equal(s.wait, null, 'the empty event drained');
  assert.equal(s._world3Key, null, 'SetElementFunc @0x503e8 cleared _iKeyCode');
  // With no latch the next room frame must not move the cursor from it.
  const before = s.world3.cur[0x14] ?? null;
  s.tick(50);
  assert.equal(s._world3Key, null);
  assert.equal(s.world3.cur[0x14] ?? null, before, 'no resumed movement from the old direction');
});
