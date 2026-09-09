/** RoP2 function/condition VM parity lock (vm-functions / vm-conditions).
 *
 *  Every assertion below is pinned to `libroomofprey2.arm32` (the APK guest
 *  library, full symbols): the native words are read straight from the ELF
 *  (.text VA == file offset) and decoded with tiny ARM encoders, and the same
 *  rule is then driven through the real `RoP2GameSession`:
 *
 *   1. op10 is a DELAY, not a one-frame latch — onFunctions case 10 stores
 *      s8(op) into [_eventManager+4] (@0x3ee20) and ends `b 0x3eb4c`
 *      (@0x3ee24); EventMgr_tickMovie case 10 (table @0x3dd54 → @0x3df9c)
 *      decrements it per event frame and stays busy while > 0 (@0x3dfb0 bgt).
 *   2. the "return 0 / yield" arms the port used to continue through:
 *      op24 @0x3efd0, op63 @0x3ebcc, op77 @0x3eb84, the setSwitch arms
 *      @0x3eba4 (69/70/73/75: `mov r0,#0`) and @0x3ebb4 (68/72/74: `b
 *      0x3eb4c`), ops 0-4/6-8 (`b 0x3eb4c` @0x3eee8/@0x3eec4/@0x3eeb8/
 *      @0x3ee88), op25 (@0x3efbc/@0x3f0e0), op31's >199 arm (@0x3eef4).
 *   3. tickMovie's Map_isEffOn arm @0x3dfe4-0x3dff4 (`bl Map_isEffOn; beq
 *      not-busy; bl Map_procCamera; mov r0,#1`) holds ops 0-4/6/49/50/52/54/
 *      58/60-62 until the camera block ends, reports BUSY on the terminal
 *      step, and is — with movieSkip — the only event-frame procCamera
 *      caller (GameFrame_Render @0x45854 is the room-idle one), so an effect
 *      left running under a non-camera park is frozen.
 *   4. op21: tickEvent case 0x15 (@0x3fa30) calls initTemp (@0x3fa4c, whose
 *      Queue_reset is @0x3bd04) BEFORE checkAndDoEvent (@0x3fa58): queued
 *      chunks behind the park are discarded.
 *   5. the condition stream: a byte that is not a function ref, `ff` or a
 *      0..15 predicate reaches onConditions via @0x3f620 (`mvn r0,#1; rsb`)
 *      and the unsigned `cmp r0,#0xf` (@0x3f1cc) default arm @0x3f250 `mov
 *      r0,#0`: a FALSE predicate that stops the window.
 *   6. text ops under skip prepare nothing (setTextScript @0x3e418 `ldrb
 *      [ev,#0x17]; bne @0x3e470`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { parseRoP2ConditionChunk } from '../src/game/rop2/cond.js';
import { ROP2_GEOMETRY, FUNCTION_WIDTH_VARIANTS_ROP2, rop2GeometryFor } from '../src/game/rop2/opcode.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { setSwitchProfile } from '../src/game/rop2/state2.js';
import { getSwitchEvent } from '../src/game/state.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { planCameraFxOverlays } from '../src/render/rop2/effects.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;

// ---- tiny ARM (A32, cond AL) encoders --------------------------------------
const word = (va) => ELF.readUInt32LE(va); // .text: VA == file offset (0x1d8c0)
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const MOV_R0 = (imm) => (0xe3a00000 | imm) >>> 0;

const EPILOGUE = 0x3eb4c; // ldrb r0,[em,#0x17]; subs; movne r0,#1
const FN_TABLE = 0x3e9f0; // onFunctions `addls pc,pc,r0,lsl #2` @0x3e9e8 → PC+8
const MOVIE_TABLE = 0x3dd2c; // tickMovie `addls pc,pc,r3,lsl #2` @0x3dd24 → PC+8
const CAMERA_ARM = 0x3dfe4; // tickMovie Map_isEffOn arm
const NOT_BUSY = 0x3deb0; // tickMovie `strb -1,[ev,#8]; mov r0,#0`

test('native words: the onFunctions return arms (epilogue = skip byte, mov r0,#0 = always yield)', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3eb50), 0xe5d30017, '@0x3eb50 ldrb r0,[r3,#0x17] — the epilogue reads the SKIP byte');
  assert.equal(word(0x3eb58), 0x13a00001, '@0x3eb58 movne r0,#1 — 1 only while skipping');
  for (const [va, why] of [[0x3eee8, 'op0 setFocusObject'], [0x3eec4, 'ops 1/2/3/7/8 setMovePos'],
    [0x3eeb8, 'op4 setZoomOut'], [0x3ee88, 'op6 setFlashLightZoom'], [0x3ee24, 'op10'],
    [0x3efbc, 'op25 freeSkyImg'], [0x3f0e0, 'op25 loadSkyImg'], [0x3eef4, 'op31 setItemScript'],
    [0x3ebb4, 'ops 68/72/74 setSwitch']]) {
    assert.equal(word(va), B(va, EPILOGUE), `@0x${va.toString(16)} ${why}: b 0x3eb4c`);
  }
  for (const [va, why] of [[0x3efd0, 'op24'], [0x3ebcc, 'op63'], [0x3eb84, 'op77'], [0x3eba4, 'ops 69/70/73/75'], [0x3ec8c, 'op21']]) {
    assert.equal(word(va), MOV_R0(0), `@0x${va.toString(16)} ${why}: mov r0,#0 (always 0)`);
  }
  assert.equal(word(0x3eb94), MOV_R0(1), '@0x3eb94 ops 71/76: mov r0,#1 (continue)');
  // jump-table spot checks (entry = FN_TABLE + 4*op)
  assert.equal(word(FN_TABLE + 4 * 24), B(FN_TABLE + 4 * 24, 0x3efc0), 'op24 → @0x3efc0');
  assert.equal(word(FN_TABLE + 4 * 63), B(FN_TABLE + 4 * 63, 0x3ebc8), 'op63 → @0x3ebc8');
  assert.equal(word(FN_TABLE + 4 * 77), B(FN_TABLE + 4 * 77, 0x3eb64), 'op77 → @0x3eb64');
  for (const op of [69, 70, 73, 75]) assert.equal(word(FN_TABLE + 4 * op), B(FN_TABLE + 4 * op, 0x3eb9c), `op${op} → @0x3eb9c`);
  for (const op of [68, 72, 74]) assert.equal(word(FN_TABLE + 4 * op), B(FN_TABLE + 4 * op, 0x3ebac), `op${op} → @0x3ebac`);
});

test('native words: tickMovie case 10 is the [ev+4] delay counter; OK key and movieSkip zero it', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3ee20), 0xe5863004, '@0x3ee20 op10: str r3,[r6,#4] (s8 operand → [ev+4])');
  assert.equal(word(MOVIE_TABLE + 4 * 10), B(MOVIE_TABLE + 4 * 10, 0x3df9c), 'tickMovie case 10 → @0x3df9c');
  assert.equal(word(0x3dfa0), 0xe5932004, '@0x3dfa0 ldr r2,[r3,#4]');
  assert.equal(word(0x3dfa4), 0xe2422001, '@0x3dfa4 sub r2,r2,#1');
  assert.equal(word(0x3dfac), 0xe5832004, '@0x3dfac str r2,[r3,#4]');
  assert.equal(word(0x3dfb0), 0xcaffffc6, '@0x3dfb0 bgt busy (@0x3ded0) while [ev+4] > 0');
  assert.equal(word(0x3d410), 0xe5863004, '@0x3d410 EventMgr_KeyPressed OK: str #0 → [ev+4] (the delay cut)');
  assert.equal(word(0x3b604), 0xe5832004, '@0x3b604 movieSkip case 10: str #0 → [ev+4]');
});

test('native words: the Map_isEffOn arm is busy on its terminal step and owns the camera ops', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(CAMERA_ARM), BL(CAMERA_ARM, 0x5cfc8), '@0x3dfe4 bl Map_isEffOn');
  assert.equal(word(0x3dfec), (0x0a000000 | (((NOT_BUSY - 0x3dfec - 8) >> 2) & 0xffffff)) >>> 0, '@0x3dfec beq not-busy');
  assert.equal(word(0x3dff0), BL(0x3dff0, 0x60698), '@0x3dff0 bl Map_procCamera');
  assert.equal(word(0x3dff4), MOV_R0(1), '@0x3dff4 mov r0,#1 — BUSY even when the step ended the effect');
  for (const op of [0, 1, 2, 3, 4, 6, 49, 50, 52, 54, 55, 58, 60, 61, 62]) {
    const va = MOVIE_TABLE + 4 * op;
    assert.equal(word(va), B(va, CAMERA_ARM), `tickMovie case ${op} → the Map_isEffOn arm`);
  }
  for (const op of [9, 19, 24, 46, 53, 56]) {
    const va = MOVIE_TABLE + 4 * op;
    assert.equal(word(va), B(va, NOT_BUSY), `tickMovie case ${op} → not busy (a one-frame yield)`);
  }
});

test('native words: op21 discards the queue first; out-of-range condition codes are FALSE', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3fa30), 0xe3530015, '@0x3fa30 tickEvent cmp r3,#0x15 (op21 park)');
  assert.equal(word(0x3fa4c), BL(0x3fa4c, 0x3bcbc), '@0x3fa4c bl EventMgr_initTemp BEFORE the dispatch');
  assert.equal(word(0x3fa58), BL(0x3fa58, 0x3f938), '@0x3fa58 bl EventMgr_checkAndDoEvent');
  assert.equal(word(0x3bd04), BL(0x3bd04, 0x56078), '@0x3bd04 initTemp: bl Queue_reset');
  assert.equal(word(0x3f620), 0xe3e00001, '@0x3f620 doInterpreteEvent: mvn r0,#1 (code = -2 - byte)');
  assert.equal(word(0x3f1cc), 0xe350000f, '@0x3f1cc onConditions: cmp r0,#0xf (unsigned bound)');
  assert.equal(word(0x3f1d4), B(0x3f1d4, 0x3f250), '@0x3f1d4 out-of-range → @0x3f250');
  assert.equal(word(0x3f250), MOV_R0(0), '@0x3f250 mov r0,#0 — FALSE, no operand consumed');
});

// ---- behaviour through the real session ------------------------------------

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
const ins = (opcode, operands = [], offset = 0) => ({ opcode, operands: Uint8Array.from(operands), offset });
function run(s, opcode, operands = []) {
  const i = ins(opcode, operands);
  return s.execute({ id: 0, pc: 0, instructions: [i] }, i);
}

test('op10[N] parks N frames on the [ev+4] delay, the OK cut resumes the next frame, skip continues', () => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [3]), ins(71, [7, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 3);
  s.tick();
  s.tick();
  assert.equal(s.wait, 'delay', 'frames 1..2: [ev+4] = 2, 1 → still busy');
  assert.equal(getSwitchEvent(s.game, 7), 0, 'the script tail has not run');
  s.tick();
  assert.equal(s.wait, null, 'frame 3: [ev+4] = 0 → not busy → the script resumes in that frame');
  assert.equal(getSwitchEvent(s.game, 7), 1, 'op71 behind the delay ran');

  const c = bare();
  c.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [55]), ins(71, [8, 0, 1])] }];
  c.pump();
  c.cutDelay(); // EventMgr_KeyPressed @0x3d3f8-0x3d410
  c.tick();
  assert.equal(getSwitchEvent(c.game, 8), 1, 'the OK cut zeroes [ev+4]; the next frame resumes');

  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 10, [20]), 1, 'skipping: the epilogue returns 1 (@0x3eb58 movne)');
  assert.equal(k.wait, null);
});

test('always-yield arms (mov r0,#0) park even while skipping; epilogue arms continue only while skipping', () => {
  const s = bare();
  setSwitchProfile(s.game, 3, 2); // op74 on an already-acquired profile: no write, no popup
  for (const [op, operands] of [[24, []], [69, [0, 1]], [70, [5]], [73, [5, 1]], [75, [3]], [77, [2, 1]]]) {
    for (const skipping of [false, true]) {
      s.wait = null;
      s.skipping = skipping;
      assert.equal(run(s, op, operands), 0, `op${op} returns 0 (skipping=${skipping})`);
      assert.equal(s.wait, 'yield', `op${op} parks one frame (skipping=${skipping})`);
    }
  }
  for (const [op, operands] of [[68, [1, 0]], [72, [5, 1]], [74, [3]], [25, [0]], [31, [200]], [7, [1, 0, 2, 0]]]) {
    s.wait = null;
    s.skipping = false;
    assert.equal(run(s, op, operands), 0, `op${op} yields while not skipping`);
    assert.equal(s.wait, 'yield', `op${op}: a one-frame park`);
    s.wait = null;
    s.skipping = true;
    assert.equal(run(s, op, operands), 1, `op${op} continues while skipping`);
  }
  // op8 (Cursor_setNextMove @0x31aa8) raises [cursor+0x1f]: the cursor arm
  // (tickMovie @0x3df84) holds the script while the walk runs.
  s.wait = null;
  s.skipping = false;
  assert.equal(run(s, 8, [1, 0, 2, 0, 5]), 0, 'op8 yields while not skipping');
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.cursorMoveWait, true, 'op8 parks on the Cursor_isCursorMoving arm');
  s.wait = null;
  s.cursorMoveWait = false;
  s.skipping = true;
  assert.equal(run(s, 8, [1, 0, 2, 0, 5]), 1, 'op8 continues while skipping (the move lands at once)');
  assert.equal(s.cursorBlock.moving, 0);
  s.wait = null;
  s.skipping = false;
  assert.equal(run(s, 71, [1, 0, 1]), 1, 'op71 continues (@0x3eb94 mov r0,#1)');
  assert.equal(run(s, 76, [1, 1]), 1, 'op76 continues (@0x3eb94 mov r0,#1)');
});

test('camera ops park on the Map_isEffOn arm: busy through the terminal step, resume the frame after', () => {
  const s = bare();
  // Frames until the script resumes on a map-less session (zero Map_initVar
  // words): op0's focus point is not modelled (nothing armed → 1 frame);
  // op1 state 2 / op2 state 1 end on their first procCamera (busy) → 2;
  // op3 zoom-in 2 + [+0x31]=2 + the latch step → 5; op4 counts 1..5 → 6;
  // op6 [+0x27]=5 down to the 0-count terminal → 7 (camera2.js, pinned
  // against the emulated guest in tests/rop2-parity-camera-moves.test.js).
  for (const [op, operands, frames] of [[0, [3, 1], 1], [1, [10, 0, 20, 0], 2], [2, [10, 0, 20, 0, 2], 2], [3, [10, 0, 20, 0, 2], 5], [4, [5], 6], [6, [1, 5], 7]]) {
    s.wait = null;
    s.skipping = false;
    assert.equal(run(s, op, operands), 0, `op${op} yields (@0x3eb4c)`);
    assert.equal(s.wait, 'screenFx');
    assert.equal(s.mapFadeWait, true, `op${op} parks on the Map_isEffOn arm`);
    for (let f = 1; f < frames; f += 1) {
      s.tick();
      assert.equal(s.wait, 'screenFx', `op${op} frame ${f}: busy (procCamera stepped, @0x3dff4)`);
    }
    s.tick();
    assert.equal(s.wait, null, `op${op}: Map_isEffOn == 0 → frame ${frames} resumes`);
    assert.equal(s.camFx.state, 0);
  }
  // op49 blind-in, type 5: [camera+0x27] = 5 → six procCamera steps (5..0).
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(49, [1, 5]), ins(71, [9, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.camFx.effOn, 1);
  for (let f = 1; f <= 6; f += 1) {
    s.tick();
    assert.equal(s.wait, 'screenFx', `frame ${f}: busy (step ${f}${f === 6 ? ' ends the ramp — still busy, @0x3dff4' : ''})`);
  }
  assert.equal(s.camFx.effOn, 0, 'the sixth step cleared [camera+0x2c]');
  assert.equal(getSwitchEvent(s.game, 9), 0, 'the script has not resumed on the terminal step');
  s.tick();
  assert.equal(s.wait, null, 'frame 7 starts with Map_isEffOn == 0 → resumes');
  assert.equal(getSwitchEvent(s.game, 9), 1);
});

test('a camera effect is FROZEN under a non-camera park and runs again on room-idle frames', () => {
  const s = bare();
  // op55 flash (continue arm @0x3ebf4) then op10[3]: tickMovie case 10 never
  // calls procCamera, so the flash count holds for the whole delay.
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(55, [4, 1]), ins(10, [3])] }];
  s.pump();
  assert.equal(s.camFx.state, 3, 'flash armed');
  assert.equal(s.camFx.count, 4);
  s.tick();
  s.tick();
  assert.equal(s.camFx.count, 4, 'no procCamera during the delay park');
  s.tick(); // delay ends, the script drains, the room is idle
  assert.equal(s.wait, null);
  assert.equal(s.camFx.count, 4, 'the resume frame is still an EventMgr_Render frame');
  s.tick(); // GameFrame_Render @0x45854: procCamera every frame
  assert.equal(s.camFx.count, 3, 'room-idle frame steps the camera block');
});

test('op21 drops the parked tail and every queued chunk before its dispatch', () => {
  const s = bare();
  s.funcQueue = [
    { id: 0, pc: 0, instructions: [ins(21, [5]), ins(71, [10, 0, 1])] },
    { id: 1, pc: 0, instructions: [ins(71, [11, 0, 1])] },
  ];
  s.pump();
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingEventDispatch, 5);
  // The op21 body @0x3ec78 (Token_get + mov r0,#0) touches NO queue: the
  // running chunk + its queued follower stay through the parked frame. The
  // NEXT tickEvent frame runs initTemp (Queue_reset @0x3bd04) BEFORE
  // checkAndDoEvent (@0x3fa30 cmp #0x15 → @0x3fa4c bl initTemp → @0x3fa58).
  assert.deepEqual(
    s.funcQueue.map((e) => ({ id: e.id, pc: e.pc })),
    [{ id: 0, pc: 1 }, { id: 1, pc: 0 }],
    'the park retains the queue; the reset lands on the next frame',
  );
  s.tick();
  assert.equal(s.pendingEventDispatch, null, 'the dispatch ran (checkAndDoEvent(-1, 5))');
  assert.equal(getSwitchEvent(s.game, 10), 0, 'same-chunk tail discarded');
  assert.equal(getSwitchEvent(s.game, 11), 0, 'queued chunk discarded');
});

test('condition stream: a non-ref / non-predicate byte is a FALSE predicate that stops the window', () => {
  // fc = 2: 0x00 = fn0, 0x05 (>= fc) and 0x90 both reach onConditions' default arm.
  const nodes = parseRoP2ConditionChunk(Uint8Array.from([0x00, 0x05, 0x01]), 2, {}, ROP2_GEOMETRY);
  assert.equal(nodes.length, 3);
  assert.equal(nodes[1].kind, 'cond');
  assert.equal(nodes[1].outOfRange, true);
  assert.equal(nodes[1].operands.length, 0, 'the default arm consumes no operand');
  assert.equal(nodes[1].code, -7, 's8(-2 - 5)');
  const hi = parseRoP2ConditionChunk(Uint8Array.from([0x90, 0x00]), 2, {}, ROP2_GEOMETRY);
  assert.equal(hi[0].outOfRange, true);
  assert.equal(hi[0].code, 110, 's8(-2 - s8(0x90)) = 110');

  const s = bare();
  const map = {
    id: 0,
    conditions: { chunks: [] },
    functions: { chunks: [{ id: 0, hex: '28' }, { id: 1, hex: '28' }] }, // op40 each
  };
  const refs = s.evaluateAndQueue(map, { id: 0, hex: '000501' }, 0).map((e) => e.id);
  assert.deepEqual(refs, [0], 'fn0 queued before the stop; fn1 after the FALSE byte never is');
  assert.equal(s.error, null, 'never a halt (@0x3f250 returns 0)');
  s.funcQueue = [];
  // Inside a branch window the FALSE only ends that window (the next window runs).
  const branched = s.evaluateAndQueue(map, { id: 1, hex: 'ff020101' + '90' + '01' }, 1).map((e) => e.id);
  assert.deepEqual(branched, [1], 'window 0 (0x90) fails without queueing; window 1 queues fn1');
});

test('text ops prepare NOTHING while skipping (setTextScript @0x3e418 skip guard)', () => {
  const s = bare();
  s.skipping = true;
  const before = s.effects.length;
  assert.equal(run(s, 43, [1, 5]), 1, 'the epilogue continues under skip');
  assert.equal(s.dialogue, null, 'no textbox is built');
  assert.equal(s.effects.slice(before).some((e) => e.type === 'textbox'), false);
  assert.equal(run(s, 39, [3, 0, 5]), 1);
  assert.equal(s.textDsc, 0, 'the NEW-FACE DSC arm (setTextBoxWithFace @0x3e1f8) never ran');
  assert.equal(s.textFaceByte, null);
});

// ---- decode byte model, busy refusal, SCR_M_90#53, op17 ---------------------

test('native words: default arm, ff marker, busy refusal, op33 width, op17 store', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3e9e4), 0xe350004d, '@0x3e9e4 onFunctions cmp r0,#0x4d (unsigned bound of the 78 cases)');
  assert.equal(word(0x3e9ec), B(0x3e9ec, EPILOGUE), '@0x3e9ec out-of-table opcode → the epilogue, no Token read');
  assert.equal(word(0x3f15c), 0xe35704ff, '@0x3f15c doInterpreteScript cmp r7,#0xff000000 (the ff marker)');
  assert.equal(word(0x3f190), 0xe31000ff, '@0x3f190 tst r0,#0xff on the THIRD byte');
  assert.equal(word(0x3f194), (0x0a000000 | (((0x3f164 - 0x3f194 - 8) >> 2) & 0xffffff)) >>> 0, '@0x3f194 beq → onFunctions(-1) only when it is 0');
  assert.equal(word(0x3f950), 0xe5c20000, '@0x3f950 checkAndDoEvent strb r0,[r2] — the trigger byte is written first');
  assert.equal(word(0x3f7d4), 0xe5942034, '@0x3f7d4 checkEvent ldr r2,[r4,#0x34] (current script)');
  assert.equal(word(0x3f7dc), 0x1a000007, '@0x3f7dc bne @0x3f800 while a script runs');
  assert.equal(word(0x3f800), MOV_R0(0), '@0x3f800 mov r0,#0 — a silent refusal, not an error');
  assert.equal(word(0x3ae48), 0xe3a02004, '@0x3ae48 setObjScript op33: mov r2,#4 — ONE width, no per-chunk path');
  assert.equal(word(0x3ed48), BL(0x3ed48, 0x58cec), '@0x3ed48 op17 → KeywordMenu_changeListStaus');
  assert.equal(word(0x58cfc), 0xe7c21000, '@0x58cfc strb r1,[r2,r0] into _iKeywordAccessStatus');
});

test('decode: out-of-table opcodes are zero-width, ff reads two more bytes, SCR_M_90#53 keeps op33[4]', () => {
  const dec = (hex) => decodeRoP2Function(hex, { mapId: 1, chunkId: 1 }).map((i) => [i.opcode, [...i.operands]]);
  assert.deepEqual(dec('4e0a05'), [[78, []], [10, [5]]], 'op78 reads no operand (@0x3e9ec)');
  assert.deepEqual(dec('fe0a05'), [[254, []], [10, [5]]], 'op254 reads no operand');
  assert.deepEqual(dec('ff0a05' + '0a03'), [[255, [10, 5]], [10, [3]]], 'ff consumes exactly two more bytes');
  assert.deepEqual(FUNCTION_WIDTH_VARIANTS_ROP2, {}, 'no per-chunk width exemption');
  assert.equal(rop2GeometryFor(90, 53).functionWidths[33], 4);
  // SCR_M_90 func#53 bytes 34..55 (the formerly exempted span, verbatim):
  // 21 03 0e 01 00 | 0a 02 | 2b 04 86 | 42 06 | 37 05 01 | 43 15 | 0a 02 | 37 05 01
  assert.deepEqual(dec('21030e0100' + '0a02' + '2b0486' + '4206' + '370501' + '4315' + '0a02' + '370501'), [
    [33, [3, 14, 1, 0]], [10, [2]], [43, [4, 134]], [66, [6]], [55, [5, 1]], [67, [21]], [10, [2]], [55, [5, 1]],
  ]);
});

test('a dispatch while a script runs is refused silently (checkEvent @0x3f7dc), leaving the event intact', () => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [5]), ins(71, [12, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  assert.equal(s.dispatchEvent(2, 0), false, 'refused, never thrown');
  assert.equal(s.game.triggerType, 2, 'the trigger byte was still written first (@0x3f950)');
  assert.equal(s.wait, 'delay', 'the running park is untouched');
  assert.equal(s.funcQueue.length, 1);
  for (let f = 0; f < 5; f += 1) s.tick();
  assert.equal(getSwitchEvent(s.game, 12), 1, 'the running event completed normally');
});

test('op17 writes _iKeywordAccessStatus[s8(op0)%100] = op1 (the notebook tab gate)', () => {
  const s = bare();
  assert.equal(run(s, 17, [0, 2]), 1, 'op17 continues (@0x3ed4c mov r0,#1)');
  assert.deepEqual(s.game.keywordAccessStatus, [2, 0, 0, 2], 'seeded with the new-run {0,0,0,2} (@0x4094c), then [0] := 2');
  run(s, 17, [1, 1]);
  run(s, 17, [102, 2]); // s8 102 % 100 = 2
  assert.deepEqual(s.game.keywordAccessStatus, [2, 1, 2, 2]);
  run(s, 17, [0x9c, 1]); // s8 -100 % 100 = 0 (C truncation)
  assert.deepEqual(s.game.keywordAccessStatus, [1, 1, 2, 2]);
});

test('op63 parks on the udada counter: 7 frames, EvtSpr id 2 loaded then freed (Map_setUdada/Map_drawMap)', (t) => {
  if (ELF) {
    assert.equal(word(0x3ebcc), MOV_R0(0), '@0x3ebcc op63 always returns 0');
    assert.equal(word(MOVIE_TABLE + 4 * 63), B(MOVIE_TABLE + 4 * 63, 0x3dec4), 'tickMovie case 63 → @0x3dec4 (Map_getUdada)');
    assert.equal(word(0x3dec8), 0xe3100080, '@0x3dec8 tst r0,#0x80 — busy while the counter is >= 0');
    assert.equal(word(0x5df5c), 0xe5cec03d, '@0x5df5c Map_setUdada strb 0 → [camera+0x3d]');
    assert.equal(word(0x5fa5c), 0xe3520006, '@0x5fa5c Map_drawMap cmp r2,#6 (the counter end)');
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(63), ins(71, [13, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'udada');
  assert.equal(s.camFx.udada, 1, 'this frame\'s drawMap pass already stepped 0 → 1');
  assert.equal(s.evtSpr[0]?.id, 2, 'loadEvtSpr(2,0,0,0x12) @0x5df60');
  assert.equal(s.evtSpr[0]?.pos, 0x12);
  assert.equal(s.evtSprFlag, 1, '[ev+0x459] := 1 @0x5df68');
  for (let f = 1; f <= 6; f += 1) {
    s.tick();
    assert.equal(s.wait, 'udada', `frame ${f}: busy`);
  }
  assert.equal(s.camFx.udada, -1, 'the sixth pass ran 6 → 7 > 6 → -1 (@0x5fa64)');
  assert.equal(getSwitchEvent(s.game, 13), 0);
  s.tick();
  assert.equal(s.wait, null, 'frame 7: Map_getUdada bit 0x80 set → resume');
  assert.equal(getSwitchEvent(s.game, 13), 1);

  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 63), 0, 'op63 still returns 0 under skip');
  assert.equal(k.camFx.udada, -1, 'Map_setUdada is a no-op under skip (@0x5df34 bne)');
  assert.equal(k.wait, 'yield');
});

test("ROP2-B01: a '#' skip raised inside the op63 udada window steps through (approved improvement; the original hangs)", async (t) => {
  // Approved ROP2-B01 (docs/rop2-original-bug-fixes.md).
  // THE ORIGINAL HANGS: under skip EventMgr_tickMovie hands the frame to
  // EventMgr_movieSkip (@0x3dd0c-0x3dd14, bl @0x3ded8), whose case 63 is the
  // default `mov r0,#0` (@0x3b58c, @0x3b5d8), so @0x3dee0 falls back into the
  // ordinary case-63 poll (busy while [camera+0x3d] >= 0, @0x3dec4). The same
  // skip byte makes EventMgr_Render return (@0x3fb6c-0x3fb74) BEFORE its
  // Map_drawMap call (@0x3fbb8), the only [camera+0x3d] stepper on an event
  // frame, and makes EventMgr_KeyPressed drop every key (@0x3d2b4-0x3d2cc):
  // nothing clears the byte, the counter never moves, the event never ends.
  // THE PORT: tick()'s udada arm runs stepUdada, which is Map_drawMap's own
  // skip arm (@0x5fa38-0x5fa4c counter := 7; @0x5fa5c-0x5fa78 7 > 6 → -1 and
  // EventMgr_freeEvtSprIdx(2)); that skip pass paints no flash fill (Render
  // paints nothing under skip), so udadaDrawn := -1 and the room painter's
  // planCameraFxOverlays has no 'udada' fill from the skip frame on. The next
  // frame's poll sees bit 0x80 and the still-raised skip keeps
  // fast-forwarding the event.
  if (ELF) {
    // One skip byte: each reader adds GOT slot 0x290 (_eventManager) to its
    // GOT base before its `ldrb [ev,#0x17]`.
    for (const [lit, fn] of [[0x3e000, 'EventMgr_tickMovie'], [0x3fe0c, 'EventMgr_Render'],
      [0x3d47c, 'EventMgr_KeyPressed'], [0x60048, 'Map_drawMap'], [0x5df74, 'Map_setUdada']]) {
      assert.equal(word(lit), 0x290, `${fn}: GOT slot literal @0x${lit.toString(16)} is 0x290 (_eventManager)`);
    }
    assert.equal(word(0x3dd0c), 0xe5d63017, '@0x3dd0c tickMovie: ldrb r3,[r6,#0x17] (the skip byte)');
    assert.equal(word(0x3dd14), 0x1a00006f, '@0x3dd14 bne @0x3ded8: skipping goes to movieSkip');
    assert.equal(word(0x3ded8), BL(0x3ded8, 0x3b46c), '@0x3ded8 bl EventMgr_movieSkip');
    assert.equal(word(0x3dee0), 0x0affff8c, '@0x3dee0 beq @0x3dd18: a 0 from movieSkip re-enters the ordinary switch');
    assert.equal(word(0x3b490 + 4 * 63), B(0x3b490 + 4 * 63, 0x3b5d8), 'movieSkip case 63 is the default arm');
    assert.equal(word(0x3b5d8), MOV_R0(0), '@0x3b5d8 mov r0,#0: no udada arm under skip');
    assert.equal(word(0x3fb6c), 0xe5d63017, '@0x3fb6c EventMgr_Render: ldrb r3,[r6,#0x17]');
    assert.equal(word(0x3fb74), 0x1a000047, '@0x3fb74 bne @0x3fc98: Render returns under skip ...');
    assert.equal(word(0x3fbb8), BL(0x3fbb8, 0x5f0a8), '... before its Map_drawMap call (the hazard)');
    assert.equal(word(0x3d2b4), 0xe5d21017, '@0x3d2b4 EventMgr_KeyPressed: ldrb r1,[r2,#0x17]');
    assert.equal(word(0x3d2bc), 0x1a000002, '@0x3d2bc bne @0x3d2cc ...');
    assert.equal(word(0x3d2cc), 0xe8bd8070, '@0x3d2cc pop {r4,r5,r6,pc}: every key is dropped while skipping');
    assert.equal(word(0x5fa38), 0xe5d33017, '@0x5fa38 Map_drawMap: ldrb r3,[r3,#0x17] (its own skip arm)');
    assert.equal(word(0x5fa44), 0x13a02007, '@0x5fa44 movne r2,#7');
    assert.equal(word(0x5fa4c), 0x15c3203d, '@0x5fa4c strbne r2,[r3,#0x3d]: counter := 7');
    assert.equal(word(0x5fa64), 0xe3e02000, '@0x5fa64 mvn r2,#0: 7 > 6 → -1');
    assert.equal(word(0x5fa68), MOV_R0(2), '@0x5fa68 mov r0,#2');
    assert.equal(word(0x5fa78), B(0x5fa78, 0x3e744), '@0x5fa78 b EventMgr_freeEvtSprIdx (EvtSpr id 2)');
    assert.equal(word(0x5df34), 0xe5d4c017, '@0x5df34 Map_setUdada: ldrb ip,[r4,#0x17]');
    assert.equal(word(0x5df3c), 0x1a00000a, '@0x5df3c bne @0x5df6c: no setter under an already-raised skip');
    // EventMgr_stopSkip @0x3960c clears that same byte ...
    assert.equal(word(0x3962c), 0x290, 'EventMgr_stopSkip: GOT slot literal @0x3962c is 0x290 (_eventManager)');
    assert.equal(word(0x3961c), 0xe3a03000, '@0x3961c mov r3,#0');
    assert.equal(word(0x39620), 0xe5c23017, '@0x39620 strb r3,[r2,#0x17]: stopSkip clears the skip byte');
    // ... op58 calls it before its setter (the shared @0x3ec04 arm detours
    // through @0x3f0f0 for op58 only) ...
    assert.equal(word(FN_TABLE + 4 * 58), B(FN_TABLE + 4 * 58, 0x3ec04), 'op58 → @0x3ec04');
    assert.equal(word(0x3ec04), 0xe350003a, '@0x3ec04 cmp r0,#0x3a (op58)');
    assert.equal(word(0x3ec08), 0x0a000138, '@0x3ec08 beq @0x3f0f0');
    assert.equal(word(0x3f0f8), BL(0x3f0f8, 0x3960c), '@0x3f0f8 bl EventMgr_stopSkip (op58)');
    assert.equal(word(0x3f104), B(0x3f104, 0x3ec0c), '@0x3f104 b @0x3ec0c: back to the setter');
    // ... and op13 calls it through EventMgr_setEffectImage case 13.
    assert.equal(word(FN_TABLE + 4 * 13), B(FN_TABLE + 4 * 13, 0x3edf4), 'op13 → @0x3edf4');
    assert.equal(word(0x3edf8), BL(0x3edf8, 0x3e8b0), '@0x3edf8 bl EventMgr_setEffectImage(op)');
    assert.equal(word(0x3e8b8), 0xe240300b, '@0x3e8b8 sub r3,r0,#0xb');
    assert.equal(word(0x3e8c8), 0x908ff103, '@0x3e8c8 addls pc,pc,r3,lsl #2 (ops 11..14)');
    assert.equal(word(0x3e8d8), B(0x3e8d8, 0x3e8e0), 'setEffectImage case 13 → @0x3e8e0');
    assert.equal(word(0x3e8e8), BL(0x3e8e8, 0x3960c), '@0x3e8e8 bl EventMgr_stopSkip (op13)');
    // The right softkey raises the same skip: EventMgr_checkTouchPoint →
    // MainFrame_checkPointSoftKey, whose right zone posts '#'.
    assert.equal(word(0x39b64), BL(0x39b64, 0x5bb2c), '@0x39b64 EventMgr_checkTouchPoint: bl MainFrame_checkPointSoftKey');
    assert.equal(word(0x5bb38), BL(0x5bb38, 0x5ba88), '@0x5bb38 bl MainFrame_checkPointSoftKey2 (the right zone)');
    assert.equal(word(0x5bb48), 0x1a00000c, '@0x5bb48 bne @0x5bb80 on a right-zone hit');
    assert.equal(word(0x5bb84), MOV_R0(0x23), "@0x5bb84 mov r0,#0x23: the right softkey posts '#'");
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }

  // The five shipped op63 sites (maps.json SCR_M function chunks). Each runs
  // op58 (stopSkip) before op63, so '#' can be pressed again inside the
  // window, and op13 (stopSkip) four ops after it, so the rest of the
  // cut-in plays at normal speed.
  const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
    .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
  if (mapsFile) {
    const corpus = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
    const roomName = new Map(corpus.maps.map((m) => [m.id, m.name]));
    const sites = [];
    for (const sc of corpus.scenes) {
      for (const ch of sc.functions?.chunks ?? []) {
        const ops = decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id }).map((i) => i.opcode);
        ops.forEach((op, k) => {
          if (op === 63) sites.push([`${sc.id}/${ch.id}`, roomName.get(sc.header.scene), ops.slice(0, k).includes(58), ops.slice(k, k + 5)]);
        });
      }
    }
    const tail = [63, 18, 10, 11, 13];
    assert.deepEqual(sites, [
      ['43/0', '엘리베이터', true, tail], ['54/0', '와인저장고', true, tail], ['84/0', '우3객실', true, tail],
      ['87/0', '좌3객실', true, tail], ['102/1', '우측브릿지', true, tail],
    ], 'exactly five op63 sites, each after an op58 and four ops before an op13');
  } else {
    t.diagnostic('op63 census skipped: maps.json not staged');
  }

  const fills = (w) => planCameraFxOverlays(w.camFx, { lcdW: 240, lcdH: 400 })
    .filter((o) => o.kind === 'udada').map((o) => [o.mode, o.color]);

  // op63, a switch, an op10[5] delay (returns 1 under skip), a second switch.
  const script = () => [ins(63), ins(71, [13, 0, 1]), ins(10, [5]), ins(71, [14, 0, 1])];
  const parked = (normalFrames) => {
    const s = bare();
    s.evtSprResolver = { loadable: () => true, maxFrame: () => 30 }; // a LIVE EvtSpr-2 handle: the free is observable
    s.funcQueue = [{ id: 0, pc: 0, instructions: script() }];
    s.pump(); // the op63 frame: setUdada, then this frame's own drawMap pass (0 → 1)
    for (let f = 0; f < normalFrames; f += 1) s.tick();
    return s;
  };

  // 1. Not skipping: the window holds the script.
  const s = parked(2);
  assert.equal(s.wait, 'udada', 'frames 1..2 without skip: still busy');
  assert.equal(s.camFx.udada, 3);
  assert.deepEqual([s.evtSpr[0]?.id, s.evtSpr[0]?.loaded, s.evtSprCount], [2, true, 1], 'loadEvtSpr(2,0,0,0x12) holds a live handle');
  assert.equal(getSwitchEvent(s.game, 13), 0, 'the script is parked behind op63');
  assert.deepEqual(fills(s), [[0xe, 0x16585f]], 'frame 2 painted v 2: the full-LCD flash fill is on screen');

  // 2. '#' lands mid-window (EventMgr_KeyPressed '#': [ev+0x17] := 1).
  s.setSkipEvent(true);
  s.tick(); // skip frame: the case-63 poll still sees 3 (busy), then the drawMap pass takes its skip arm
  assert.equal(s.camFx.udada, -1, 'counter := 7, and 7 > 6 gives -1');
  assert.equal(s.evtSpr[0].loaded, false, 'freeEvtSprIdx(2) released the EvtSpr-2 handle');
  assert.equal(s.evtSprCount, 0, '[ev+0x458] decremented');
  assert.equal(s.camFx.udadaDrawn, -1, 'the skip pass paints no flash ...');
  assert.deepEqual(fills(s), [], '... so the flash fill ends on the skip frame');
  assert.equal(s.wait, 'udada', 'the poll ran before the pass: the skip frame itself is still busy');
  assert.equal(getSwitchEvent(s.game, 13), 0, 'no script on the skip frame');
  assert.equal(s.skipping, true, 'the skip byte still stands');
  s.tick(); // next frame: Map_getUdada bit 0x80 → not busy → the skip drain resumes the script
  assert.equal(getSwitchEvent(s.game, 13), 1, 'the script resumed');
  assert.deepEqual(fills(s), [], 'the flash stays off');
  assert.ok(s.effects.some((e) => e.type === 'storeInterp4' && e.value === 5), 'op10 ran ...');
  assert.equal(s.delayTicks, 0, '... and returned 1 under skip: no delay park, the fast-forward continued');
  assert.equal(getSwitchEvent(s.game, 14), 1, 'the tail ran in the same frame');
  assert.deepEqual([s.wait, s.funcQueue.length, s.skipping], [null, 0, false], 'event terminus: initTemp cleared the skip byte');

  // 3. Every frame of the window steps through the same way. After the sixth
  //    pass the counter is already -1, so the skip lands on the ordinary
  //    resume frame (the original passes there too). No flash fill is left
  //    behind: udadaDrawn is not reset again before the next map load.
  for (let n = 0; n <= 6; n += 1) {
    const w = parked(n);
    assert.equal(w.wait, 'udada', `n=${n}: parked`);
    assert.equal(fills(w).length, [1, 2, 4, 5].includes(n) ? 1 : 0, `n=${n}: the fill this frame painted`);
    w.setSkipEvent(true);
    if (n < 6) {
      w.tick();
      assert.deepEqual([w.wait, w.camFx.udada, w.evtSpr[0].loaded, w.camFx.udadaDrawn], ['udada', -1, false, -1], `n=${n}: the skip frame ends the counter and paints no flash`);
      assert.deepEqual(fills(w), [], `n=${n}: no flash fill from the skip frame on`);
    }
    w.tick();
    assert.deepEqual([w.wait, w.skipping, getSwitchEvent(w.game, 14)], [null, false, 1], `n=${n}: resumed and drained`);
    for (let f = 0; f < 30; f += 1) w.tick();
    assert.deepEqual(fills(w), [], `n=${n}: no stale flash fill on the idle room`);
  }

  // 4. The live '#' path (key '#' or the right softkey: app.js rop2MovieSkipArm
  //    → driveRoP2MovieSkip): advances one batch per frame.
  const { driveRoP2MovieSkip } = await import('../src/ui/rop2/host/skip.js');
  const live = parked(1);
  assert.deepEqual(fills(live), [[0xe, 0x16585f]], 'the flash is on screen before the press');
  assert.deepEqual(driveRoP2MovieSkip(live), { steps: 1, wait: 'udada', skipping: true, idle: false });
  assert.deepEqual([live.camFx.udada, live.camFx.udadaDrawn, fills(live)], [-1, -1, []], 'the press ended the counter and the flash fill');
  live.tick();
  assert.deepEqual([live.wait, live.skipping, getSwitchEvent(live.game, 14)], [null, false, 1], 'subsequent frame resumes and drains');
  for (let f = 0; f < 30; f += 1) live.tick();
  assert.deepEqual(fills(live), [], 'no stale flash fill afterwards');

  // 5. Outside B01 the native no-op stays: '#' raised BEFORE op63.
  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 63), 0, 'op63 still returns 0 under skip');
  assert.equal(k.camFx.udada, -1, 'Map_setUdada is a no-op under skip (@0x5df34 bne)');
  assert.equal(k.evtSprCount, 0, 'no loadEvtSpr(2) under skip');
  assert.equal(k.wait, 'yield', 'a one-frame yield, never the udada park');
});

test('P2-DLG-04: skip-discarded dialogue and event end zero MainFrame[0] (blink/face phase)', (t) => {
  // EventMgr_initTextBox zeroes MainFrame[0] (`mov r5,#0` @0x3a3d8, `bl
  // MainFrame_Get` @0x3a408, `str r5,[r0]` @0x3a410). It runs for every
  // skip-discarded dialogue string (EventMgr_movieSkip `cmp #0x4a` @0x3b484 /
  // `addls pc` @0x3b488; the 37/38/39/41/42/43/44/45 table arms all target
  // @0x3b638 `bl initTextBox`) and for every event end (EventMgr_initTemp
  // @0x3bcbc `bl initTextBox` @0x3bcc8). The port's gameFrameCount is that
  // MainFrame[0] word (stepMainFrame @0x5bf9c).
  if (ELF) {
    assert.equal(word(0x3a3d8), 0xe3a05000, '@0x3a3d8 mov r5,#0');
    assert.equal(word(0x3a408), BL(0x3a408, 0x2e61c), '@0x3a408 bl MainFrame_Get');
    assert.equal(word(0x3a410), 0xe5805000, '@0x3a410 str r5,[r0] (MainFrame[0] := 0)');
    assert.equal(word(0x3b484), 0xe353004a, '@0x3b484 movieSkip cmp r3,#0x4a');
    assert.equal(word(0x3b488), 0x908ff103, '@0x3b488 addls pc,pc,r3,lsl #2');
    assert.equal(word(0x3b638), BL(0x3b638, 0x3a3b8), '@0x3b638 bl EventMgr_initTextBox');
    for (const op of [37, 38, 39, 41, 42, 43, 44, 45]) {
      assert.equal(word(0x3b490 + 4 * op), B(0x3b490 + 4 * op, 0x3b638), `movieSkip op${op} → @0x3b638`);
    }
    assert.equal(word(0x3bcc8), BL(0x3bcc8, 0x3a3b8), '@0x3bcc8 initTemp bl initTextBox');
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }
  // Skip-discard: a live dialogue wait discarded by '#' restarts the counter
  // at 0 (native movieSkip dispatches the opcode through initTextBox).
  const s = bare();
  s.dialogue = { rawText: '가나', mode: 0, opcode: 43 };
  s.wait = 'dialogue';
  s.gameFrameCount = 123;
  s.setSkipEvent(true);
  s.tick(50);
  assert.equal(s.wait, null, 'the skip discarded the dialogue wait');
  assert.equal(s.gameFrameCount, 0, 'skip-discarded dialogue zeroes MainFrame[0] (was left counting)');
  // Event end: initTemp runs initTextBox, so the counter restarts at 0 and
  // the next marker starts lit.
  const e = bare();
  e.gameFrameCount = 777;
  e.endEventToIdle();
  assert.equal(e.gameFrameCount, 0, 'event end zeroes MainFrame[0] (was left counting)');
});

test('P2-DLG-04/I5: an event end zeroes MainFrame[0], then idle ticks count on (an idle drain ends nothing)', () => {
  // Native initTemp runs at event end (@0x3bcbc → initTextBox @0x3bcc8), not
  // on every idle pump drain: the word restarts at 0 and keeps counting
  // (MainFrame_Process @0x5bf9c, stepMainFrame) until the next end.
  const e = bare();
  e.gameFrameCount = 777;
  e.endEventToIdle();
  assert.equal(e.gameFrameCount, 0, 'event end zeroes the word');
  e.tick(50);
  assert.equal(e.gameFrameCount, 1, 'the first idle tick counts (no idle-drain zero)');
  e.tick(50);
  assert.equal(e.gameFrameCount, 2, 'the second idle tick counts on');
  // A drain that consumed queue entries is a real event end: it zeroes again.
  e.funcQueue = [{ id: 0, pc: 0, instructions: [] }];
  e.pump();
  assert.equal(e.gameFrameCount, 0, 'a worked drain is an event end');
  e.tick(50);
  assert.equal(e.gameFrameCount, 1, 'counting resumes after the end');
});
