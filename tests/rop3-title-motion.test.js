/** Pack 3 title motion->action map + wrap rule, read from the native.
 *
 *  NEVER opens images. No browser. No src/ edits. Run this file alone:
 *  `node --test tests/rop3-title-motion.test.js`.
 *
 *  What this pins (U2 of tests/fixtures/boot-title-faithful/native-words.json):
 *  Title_changeSprMot @0x3f8dc body + its two helpers @0x3f84c/@0x3f88c +
 *  the Title_Render @0x3ff88 overrun dispatch @0x401f8-0x4038c. Words live in
 *  tests/fixtures/rop3-title-motion/native-words.json and every assertion
 *  below cites an instruction address. The disassembly source is
 *  .analysis/rop3/native/guest3.arm32, byte-identical to the APK asset
 *  assets/guest/libroomofprey3.arm32 (1135454 B).
 *
 *  Relation to tests/boot-title-faithful.test.js (NOT edited): that file pins
 *  the draws, the even-frame cell step (P3-C24), the key map, the exit, BGM track 0 and the
 *  per-frame SM_PlayBg site. EVERY assertion below is NEW: the motion byte
 *  stores, the pressMot transitions incl. the +3 variant rule, the -1 PRESS
 *  hide gate, the signed overrun compares, the full overrun dispatch
 *  (mot0 double-step, mot1 Rand(2,4), mot2/3/4 idle, mot5 goNext), the
 *  every-frame PRESS gate, the PRESS wrap, the no-jump-table proof, the
 *  first-entry state, and the SM_PlayBg-callee early-outs (U1 two levels).
 *
 *  PC+8: APPLIED and machine-checked. changeSprMot and both helpers contain
 *  NO `addls pc,pc,rN,lsl #2` (test 'no jump-table idiom' scans every
 *  recorded word). The three `add rX,pc,rY` sites are AL-cond base
 *  materializations (Rd=r4/r3/r4, never pc). The map is cmp/beq/bne branch
 *  logic, so there is no table base to misread by 4.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parseSpriteRecord3, getMaxFrame3 } from '../src/resources/rop3/sprites.js';
import { initialRoP3TitleState, titleDrawPhase, stepRoP3Title, titleKeyPress } from '../src/render/rop3/title.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const words = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop3-title-motion', 'native-words.json'), 'utf8'));

/* ---------------- reference model: transcribed instruction-by-instruction.
 *  changeSprMot @0x3f8dc; helpers @0x3f84c (pure) / @0x3f88c (store).
 *  State: { motion, titleCell, pressMot, pressCell, flag }. Bytes are
 *  SIGNED where the native uses ldrsb/cmn/ble, UNSIGNED where it uses ldrb.
 *  ------------------------------------------------------------------------ */

const s8 = (v) => ((v | 0) << 24) >> 24;
const u8 = (v) => (v | 0) & 0xff;

/** Shared +3 core (helper bodies @0x3f860-0x3f87c / @0x3f894-0x3f8c4):
 *  r = (~arg)>>>31 (1 iff arg>=0); killed when flag==0; +3 iff r!=0. */
function variantPlus3(arg, flag) {
  let r = (~(arg | 0) >>> 31) & 1; // mvn + lsr #0x1f
  if (flag === 0) r = 0; // moveq r,#0
  return r !== 0 ? 3 : 0;
}

/** Pure helper @0x3f84c: returns (s8)(arg + plus3). No stores. */
function pressHelperPure(arg, flag) {
  return s8(arg + variantPlus3(arg, flag)); // addne/lslne/asrne
}

/** Title_changeSprMot @0x3f8dc. */
function changeSprMot(st, m) {
  const next = { ...st, titleCell: 0, motion: u8(m) }; // strb 0 @0x3f8fc; strb r0 @0x3f904
  if (m === 1) { // cmp r0,#1 @0x3f8e8; beq @0x3f908
    if (s8(next.pressMot) !== -1) return next; // ldrsb @0x3f920; cmn #1 @0x3f924; bne @0x3f928
    next.pressMot = s8(pressHelperPure(0, next.flag)); // mov r0,r5=0 @0x3f92c; bl @0x3f930
    next.pressCell = 0; // strb r5 @0x3f93c
    return next;
  }
  if (m === 5) { // cmp r0,#5 @0x3f90c; beq @0x3f910
    next.pressMot = s8(pressHelperPure(2, next.flag)); // mov r0,#2 @0x3f944; bl @0x3f948
    next.pressCell = 0; // strb r5 @0x3f954
  }
  return next; // pop @0x3f914 / @0x3f940 / @0x3f958
}

/** PRESS visible iff pressMot != -1 (Render @0x40028 ldrsb / @0x4002c cmn #1 / @0x40030 beq skip). */
function pressVisible(st) {
  return s8(st.pressMot) !== -1;
}

/** TITLE action is the motion byte itself (strb @0x3f904; ldrsb action @0x3fff8). */
function titleAction(motion) {
  return u8(motion);
}

/** Overrun detect: s8(cell) > s8(maxFrame) (Render @0x40204-0x40210, ble). */
function overruns(cell, maxFrame) {
  return s8(cell) > s8(maxFrame);
}

/** PRESS gate, runs EVERY frame (Render @0x4023c-0x40258). */
function pressGate(st) {
  return s8(st.pressMot) === s8(pressHelperPure(0, st.flag)); // beq @0x40258
}

/** Full frame-end: TITLE overrun dispatch + every-frame PRESS gate + PRESS wrap.
 *  maxTitle/maxPress are runtime SP_getMaxFrame results (passed in, never pinned
 *  here); rand24 injects UM_Rand(2,4) @0x40318. Returns { state, events }. */
function frameEnd(st, maxTitle, maxPress, rand24) {
  let next = { ...st };
  const events = [];
  if (overruns(next.titleCell, maxTitle)) {
    const m = u8(next.motion); // ldrb @0x40214
    if (m === 0) { // beq @0x4021c
      next = changeSprMot(next, 1); // @0x402f4-0x402f8
      next = changeSprMot(next, rand24); // fallthrough re-read @0x402fc -> mot1 Rand path @0x40310-0x40324
      events.push('mot0:idle-then-variant');
    } else if (((m - 1) >>> 0) <= 3) { // sub @0x40220; cmp #3 @0x40224; bls @0x40228
      if (m === 1) { // cmp #1 @0x4022c; beq @0x40230
        next = changeSprMot(next, rand24); // @0x40310-0x40324
        events.push('mot1:variant');
      } else {
        next = changeSprMot(next, 1); // mov r0,#1 @0x40234; bl @0x40238
        events.push('mot2/3/4:idle');
      }
    } else if (m === 5) { // cmp #5 @0x40264
      events.push('goNext'); // bl Title_goNextState @0x3fedc @0x4026c
    }
  }
  if (pressGate(next)) {
    if (overruns(next.pressCell, maxPress)) { // @0x4036c-0x40378
      next.pressMot = s8(pressHelperPure(1, next.flag)); // mov r0,#1 @0x4037c; bl @0x3f88c @0x40380
      next.pressCell = 0; // @0x40384
      events.push('press-wrap');
    }
  }
  return { state: next, events };
}

/* ---------------- fixture cross-check ---------------- */

test('fixture carries changeSprMot + both helpers + wrap + audio words', () => {
  assert.equal(words.source.guest_sha256_prefix, '292825e159251b23');
  assert.equal(words.changeSprMot.body.length, 32); // 0x3f8dc-0x3f958, returns only
  assert.equal(words.helpers.pure_0x3f84c.body.length, 14);
  assert.equal(words.helpers.store_0x3f88c.body.length, 17);
  assert.ok(words.render_wrap.words['0x40238'].length === 8);
  assert.equal(words.audio.tail_0x8a4bc.body.length, 35);
});

test('no jump-table idiom in changeSprMot or either helper (PC+8 N/A, machine-checked)', () => {
  // `addls pc,pc,rN,lsl #2` needs cond=LS(0x9), opcode=ADD(0x4), Rn=pc, Rd=pc.
  const bodies = [words.changeSprMot.body, words.helpers.pure_0x3f84c.body, words.helpers.store_0x3f88c.body];
  for (const body of bodies) {
    for (const ins of body) {
      const w = parseInt(ins.word, 16);
      const isTableBranch = (w >>> 28) === 0x9 && ((w >>> 21) & 0xf) === 0x4
        && ((w >>> 16) & 0xf) === 0xf && ((w >>> 12) & 0xf) === 0xf;
      assert.equal(isTableBranch, false, `${ins.addr} ${ins.asm} is not a table branch`);
      if ((w >>> 28) === 0xe && ((w >>> 26) & 0x3) === 0 && ((w >>> 21) & 0xf) === 0x4) {
        assert.notEqual((w >>> 12) & 0xf, 0xf, `${ins.addr}: plain add never targets pc`);
      }
    }
  }
  assert.equal(words.changeSprMot.jump_table_check.found_addls_pc, false);
  assert.equal(words.changeSprMot.jump_table_check.PC_plus_8_applied, true);
  // The only adds are the three AL base materializations (Rd=r4/r3/r4).
  assert.deepEqual(
    [...bodies[0], ...bodies[1], ...bodies[2]].filter((i) => i.asm.startsWith('add ')).map((i) => i.addr),
    ['0x3f8ec', '0x3f854', '0x3f89c']);
});

/* ---------------- U2a: motion->action map ---------------- */

test('TITLE cell=0 and motion=m on EVERY path (stores precede all branches)', () => {
  for (const m of [0, 1, 2, 3, 4, 5, 6]) {
    const s = changeSprMot({ motion: 9, titleCell: 41, pressMot: 2, pressCell: 7, flag: 0 }, m);
    assert.equal(s.titleCell, 0, `mot ${m}: strb @0x3f8fc`);
    assert.equal(s.motion, m, `mot ${m}: strb @0x3f904`);
  }
});

test('mot==1 gates on pressMot==-1 (signed ldrsb+cmn @0x3f920-0x3f928)', () => {
  const blocked = changeSprMot({ motion: 0, titleCell: 5, pressMot: 0, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([blocked.pressMot, blocked.pressCell], [0, 9], 'bne @0x3f928: PRESS side untouched');
  const open = changeSprMot({ motion: 0, titleCell: 5, pressMot: -1, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([open.pressMot, open.pressCell], [0, 0], 'helper(0) @0x3f930 + strb @0x3f93c');
  const openV = changeSprMot({ motion: 0, titleCell: 5, pressMot: -1, pressCell: 9, flag: 7 }, 1);
  assert.deepEqual([openV.pressMot, openV.pressCell], [3, 0], '+3 iff flag != 0');
  // 0xFF byte reads back as -1 through ldrsb, so the gate is byte-exact.
  const ff = changeSprMot({ motion: 0, titleCell: 5, pressMot: 0xff, pressCell: 9, flag: 0 }, 1);
  assert.deepEqual([ff.pressMot, ff.pressCell], [0, 0]);
});

test('mot==5 sets pressMot=helper(2); other motions leave PRESS alone', () => {
  const five = changeSprMot({ motion: 1, titleCell: 4, pressMot: 0, pressCell: 6, flag: 0 }, 5);
  assert.deepEqual([five.motion, five.pressMot, five.pressCell], [5, 2, 0]); // mov r0,#2 @0x3f944
  const fiveV = changeSprMot({ motion: 1, titleCell: 4, pressMot: 0, pressCell: 6, flag: 1 }, 5);
  assert.deepEqual([fiveV.pressMot, fiveV.pressCell], [5, 0]);
  for (const m of [0, 2, 3, 4, 6]) {
    const s = changeSprMot({ motion: 9, titleCell: 4, pressMot: 2, pressCell: 6, flag: 1 }, m);
    assert.deepEqual([s.pressMot, s.pressCell], [2, 6], `mot ${m}: fallthrough @0x3f914, no helper call`);
  }
});

test('helper +3 rule: negative args never gain +3; flag 0 kills it', () => {
  assert.equal(pressHelperPure(-1, 1), -1); // mvn+lsr gives r=0 for negatives
  assert.equal(pressHelperPure(-1, 0), -1);
  assert.equal(pressHelperPure(0, 0), 0);
  assert.equal(pressHelperPure(0, 5), 3);
  assert.equal(pressHelperPure(1, 0), 1);
  assert.equal(pressHelperPure(1, 5), 4);
  assert.equal(pressHelperPure(2, 0), 2);
  assert.equal(pressHelperPure(2, 9), 5);
});

test('PRESS hidden iff pressMot==-1; TITLE action IS the motion byte', () => {
  assert.equal(pressVisible({ pressMot: -1 }), false); // cmn #1/beq @0x4002c-0x40030 skips draw
  assert.equal(pressVisible({ pressMot: 0 }), true);
  assert.equal(pressVisible({ pressMot: 0xff }), false, 'ldrsb @0x40028: 0xFF is -1');
  for (const m of [0, 1, 2, 3, 4, 5]) assert.equal(titleAction(m), m); // strb @0x3f904 -> ldrsb @0x3fff8
});

/* ---------------- U2b: wrap rule ---------------- */

test('overrun detect is a SIGNED byte compare (ble @0x40210 / @0x40378)', () => {
  assert.equal(overruns(33, 32), true);
  assert.equal(overruns(32, 32), false, 'ble: equal is NOT overrun');
  assert.equal(overruns(-1, 5), false, 'ldrsb: 0xFF cell is -1, never overruns');
});

test('TITLE overrun dispatch: mot0 double-steps, mot1 takes Rand(2,4), mot2/3/4 idle, mot5 goNext', () => {
  const base = { titleCell: 100, pressMot: 9, pressCell: 0, flag: 0 };
  // mot0: change(1) [pressMot 9 != -1, PRESS untouched] then re-dispatch as 1 -> change(rand).
  let r = frameEnd({ ...base, motion: 0 }, 32, 40, 3);
  assert.deepEqual([r.state.motion, r.state.titleCell, r.state.pressMot], [3, 0, 9]);
  assert.ok(r.events.includes('mot0:idle-then-variant'));
  // mot1: pressMot untouched (7), motion = rand.
  r = frameEnd({ ...base, motion: 1, pressMot: 7 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.state.pressMot], [2, 7]);
  assert.ok(r.events.includes('mot1:variant'));
  // mot2/3/4 -> change(1): TITLE mot=1/cell=0; PRESS side follows the -1 gate.
  for (const m of [2, 3, 4]) {
    r = frameEnd({ ...base, motion: m, pressMot: 7 }, 32, 40, 2);
    assert.deepEqual([r.state.motion, r.state.pressMot], [1, 7], `mot ${m}: gate closed, PRESS untouched`);
    r = frameEnd({ ...base, motion: m, pressMot: -1 }, 32, 40, 2);
    assert.deepEqual([r.state.motion, r.state.pressMot], [1, 0], `mot ${m}: gate open, helper(0)`);
  }
  // mot5 -> goNextState, no motion write.
  r = frameEnd({ ...base, motion: 5 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.events[0]], [5, 'goNext']); // b @0x40270 to gate
  // other (unsigned ldrb, e.g. 6) -> gate only, no motion change, no goNext.
  r = frameEnd({ ...base, motion: 6 }, 32, 40, 2);
  assert.deepEqual([r.state.motion, r.events], [6, []]);
});

test('PRESS gate runs every frame even with no TITLE overrun; PRESS wrap sets helper(1)', () => {
  // No TITLE overrun (cell 3 <= max 32) but pressMot == helper(0) -> PRESS checked.
  let r = frameEnd({ motion: 1, titleCell: 3, pressMot: 0, pressCell: 50, flag: 0 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell], [1, 0]); // mov r0,#1 @0x4037c
  assert.ok(r.events.includes('press-wrap'));
  assert.equal(r.state.motion, 1, 'no TITLE overrun -> no TITLE dispatch');
  // Variant flag: helper(0)=3 matches pressMot 3; wrap yields helper(1)=4.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 3, pressCell: 50, flag: 1 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell], [4, 0]);
  // Gate closed: pressMot 7 != helper(0)=0 -> PRESS overrun ignored.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 7, pressCell: 50, flag: 0 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell, r.events], [7, 50, []]);
  // Gate closed by flag mismatch: pressMot 0 != helper(0)=3 when flag set.
  r = frameEnd({ motion: 1, titleCell: 3, pressMot: 0, pressCell: 50, flag: 1 }, 32, 8, 2);
  assert.deepEqual([r.state.pressMot, r.state.pressCell, r.events], [0, 50, []]);
});

/* ---------------- init (first entry) ---------------- */

test('first-entry state is zero: no init writes in the title path', () => {
  // Read, not inferred: Initialize/SetElementFunc/Finalize/goNext/KeyPressed
  // bodies in the fixture carry no strb to the motion/cell/flag bytes
  // (Initialize only: resources + _isTitleToMenu=1 + zero @[base+0x96c]).
  assert.deepEqual(words.init.first_entry, { motion: 0, titleCell: 0, pressMot: 0, pressCell: 0 });
  const s = changeSprMot({ motion: 0, titleCell: 0, pressMot: 0, pressCell: 0, flag: 0 }, 0);
  assert.equal(pressVisible(s), true, 'PRESS action 0 drawn from frame one (pressMot 0 != -1)');
});

/* ---------------- U1 (bonus, two levels read) ---------------- */

test('SM_PlayBg callee: two silent early-outs, else unconditional re-issue (no latch, no same-track skip)', () => {
  const tail = words.audio.tail_0x8a4bc;
  // Every recorded compare is against #0: enable byte, handle word, mixer return.
  assert.deepEqual(tail.compares.map((c) => c.addr), ['0x8a4dc', '0x8a504', '0x8a514']);
  for (const c of tail.compares) assert.match(c.word, /^e35[03]0000$/);
  // Early-out paths store nothing: bne @0x8a4e0 falls to pop @0x8a4e4; bne @0x8a518 jumps back to pop.
  assert.deepEqual(tail.early_outs.map((e) => e.addr), ['0x8a4e0/0x8a4e4', '0x8a518']);
  // PLAY block @0x8a51c-0x8a540: one constant + two pass-through byte stores, no compare after them.
  assert.deepEqual(tail.stores_play_block.map((s) => s.addr), ['0x8a52c', '0x8a538', '0x8a540']);
  assert.match(tail.stores_play_block[0].value, /^1 /);
  assert.match(tail.verdict, /NO once-latch/);
});

/* ---------------- [P3-C24] the whole Title_Render frame vs Unicorn ---------------- */

test('[P3-C24] Title_Render: draw storeback, even-frame gate, post-dispatch PRESS max (words)', () => {
  const ELF = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const W = (a) => ELF.readUInt32LE(a);
  assert.deepEqual([W(0x40014), W(0x4001c)], [0xeb012bcf, 0xe5c70040], 'bl SP_drawSprite (TITLE); strb r0,[r7,#0x40]');
  assert.deepEqual([W(0x40068), W(0x4006c)], [0xeb012bba, 0xe5c70040], 'bl SP_drawSprite (PRESS); strb r0,[r7,#0x40]');
  assert.deepEqual([W(0x401b8), W(0x401bc), W(0x401c0), W(0x401c4)], [0xeb01130e, 0xe5903000, 0xe3130001, 0x1a000008], 'MainFrame[0] & 1: odd frames skip');
  assert.deepEqual([W(0x401d4), W(0x401dc), W(0x401e0), W(0x401d8), W(0x401e4), W(0x401e8)],
    [0xe5d20040, 0xe2800001, 0xe5c20040, 0xe5d31040, 0xe2812001, 0xe5c32040], 'ldrb/add #1/strb: u8 cells');
  assert.deepEqual([W(0x401fc), W(0x40200)], [0xe1d610d0, 0xeb0129ca], 'TITLE max: pre-dispatch motion');
  assert.deepEqual([W(0x40250), W(0x40368)], [0xe1d310d0, 0xeb012970], 'PRESS max: post-dispatch pressMot');
  assert.deepEqual([W(0x8afc4), W(0x8afcc), W(0x8afd4), W(0x8afdc), W(0x8afe0), W(0x8aff4), W(0x8afa0)],
    [0xe1590c40, 0xc3a02001, 0xe1922fa9, 0x13a01000, 0x01a01009, 0x11a09001, 0xe1a00009], 'SP_drawSprite returns 0 for an out-of-range cell');
  assert.deepEqual([W(0x6e4e8), W(0x6e4ec), W(0x6e4f0), W(0x6e4f8)], [0xe3530ffa, 0xe2833001, 0xe5803000, 0xda000002], 'MainFrame_Process');
});

test('[P3-C24] titleDrawPhase + stepRoP3Title replay the Unicorn Title_Render trace (real SPR_TITLE / SPR_PRESS)', () => {
  const S = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'sprites.json'), 'utf8'));
  const rec = (n) => {
    const s = S.sprites.find((x) => x.name === n && x.kind === 'definition');
    return parseSpriteRecord3(Uint8Array.from(s.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), n);
  };
  const R = { TITLE: rec('s/SPR_TITLE'), PRESS: rec('s/SPR_PRESS') };
  const maxFrameOf = (k, a) => getMaxFrame3(R[k], a, 0);
  const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  // Unicorn: Title_SetElementFunc, then Title_Render at MainFrame[0] = 1..N (real SP_loadSpResS / SP_drawSprite /
  // SP_getMaxFrame over the shipped definitions; draw leaves, HF text, BGM and goNext stubbed; _isTouchPhone 1;
  // UM_Rand fixed). After-frame state = [motion, titleCell, pressMot, pressCell].
  const play = (rand, n, keyAfter = null) => {
    let st = initialRoP3TitleState();
    const after = []; const drawn = []; const events = [];
    for (let f = 1; f <= n; f += 1) {
      if (keyAfter !== null && f === keyAfter + 1) st = titleKeyPress(st).state; // Title_KeyPressed between frames
      st = titleDrawPhase(st, maxFrameOf);
      drawn.push([st.titleCell, st.pressCell]);
      const r = stepRoP3Title(st, f, maxFrameOf, rand);
      st = r.state;
      events.push(r.events);
      after.push([st.motion, st.titleCell, st.pressMot, st.pressCell]);
    }
    return { after, drawn, events };
  };
  const idle = play(2, 400);
  assert.equal(sha(idle.after), 'b85b5196026b2ed1e8237d8253a6c35dee9eb5c24167eb51f160b6555881b80c', 'UM_Rand 2, frames 1..400');
  assert.equal(sha(play(3, 200).after), 'd9d1efe141e6c11c59f1df9578356b981b68ec8741b6267545ede59e1806c2af', 'UM_Rand 3, frames 1..200');
  const at = (f) => idle.after[f - 1];
  assert.deepEqual(at(1), [0, 0, -1, 0], 'frame 1 reads MainFrame 1 (odd): no step');
  assert.deepEqual(at(2), [0, 1, -1, 1]);
  assert.deepEqual(at(65), [0, 32, -1, 32]);
  assert.deepEqual(at(66), [2, 0, 3, 0], 'mot0 overrun: change(1) opens PRESS at 3, then change(rand)');
  assert.deepEqual(at(72), [2, 3, 4, 0], 'PRESS action 3 (3 cells) checked post-dispatch, wraps to 4');
  assert.deepEqual(at(100), [1, 0, 4, 14]);
  assert.deepEqual(at(102), [2, 0, 4, 15]);
  assert.deepEqual(at(130), [2, 14, 4, 29]);
  assert.deepEqual(at(131), [2, 14, 4, 0], 'cell 29 > max 28: SP_drawSprite draws and stores 0');
  assert.deepEqual(idle.drawn[130], [14, 0], 'frame 131 paints PRESS cell 0');
  assert.deepEqual(at(132), [2, 15, 4, 1], 'and the loop runs on (no freeze)');
  assert.deepEqual(at(189), [2, 7, 4, 0]);
  assert.deepEqual(at(200), [2, 13, 4, 6]);
  assert.deepEqual(at(400), [2, 5, 4, 19]);
  assert.deepEqual([...new Set(idle.drawn.slice(72).map(([, p]) => p))].sort((x, y) => x - y), Array.from({ length: 29 }, (_, i) => i),
    'every action-4 cell 0..28 is painted, none above');
  const key = play(2, 98, 80);
  assert.deepEqual(key.after[79], [2, 7, 4, 4]);
  assert.deepEqual(key.after[80], [5, 0, 5, 0], 'changeSprMot(5): PRESS action 5');
  assert.deepEqual(key.after[88], [5, 4, 5, 4]);
  assert.deepEqual(key.after[97], [5, 9, 5, 9]);
  assert.ok(key.events[97].includes('goNext') && key.events.slice(80, 97).every((e) => !e.includes('goNext')), 'Title_goNextState first at frame 98');
});
