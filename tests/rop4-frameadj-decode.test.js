/** RoP4 frameAdjX chain decode — whole-chain pins (no build, no image views).
 *
 *  VERDICT: BLOCKED. `@0xca144` is caller X (= X0, already modelled), not an
 *  adjustment — and the ops 20/21 chain never reaches it: `SP_DrawSpriteEff
 *  @0xc9f2c` returns at `@0xc9f60/@0xc9f64` because `SP_DrawSprite_Res
 *  @0xca404` hardwires the enable slot `Res[sp+0x20] := 0`
 *  (`@0xca440/@0xca450`), and the only 1-writing wrapper `@0xca464` has zero
 *  callers. The single unsourcable word is the Eff enable byte `[sp+0xa8]`.
 *  Full decode + writer tables + build plan:
 *  `.analysis/rop4/spec-content/frameadj-chain.md`.
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-frameadj-decode/. Reads (never
 *  writes): the native binary, src/** (text scans only), the staged group.
 *  Builds nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const CHAIN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-frameadj-decode', 'chain-map.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
/** All whole-image BL callers of `target` (PC+8; AL-only scan). */
function blCallers(target) {
  const out = [];
  for (let at = 0; at + 4 <= BIN.length; at += 4) {
    const w = BIN.readUInt32LE(at);
    if (((w >>> 24) & 0xf) !== 0xb) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if ((((at + 8 + imm) >>> 0) === target)) out.push(at);
  }
  return out;
}

/* ---------------- 1. fixture tag ---------------- */

test('rop4 frameadj-decode: fixture tag + endpoint ids', () => {
  assert.equal(CHAIN.format, 'roomofprey4-frameadj-chain-v1', 'fixture format tag');
  assert.equal(CHAIN.blits.blit, '@0x9e6d4', 'chain stops only at the blit');
  assert.deepEqual(CHAIN.frame_math, {
    eff_frame: 136, eff_frame_hex: '0x88', res_frame: 56, res_frame_hex: '0x38',
  }, 'stack frames (Eff 0x88, Res 0x38)');
});

/* ---------------- 2. function frames + the enable cut ---------------- */

test('rop4 frameadj-decode: Eff/Res frames and the enable-byte cut', () => {
  assert.equal(guestW32(0xc9f2c), 0xe92d4ff0, '@0xc9f2c push {r4-r8,sb,sl,fp,lr} (9 regs = 0x24)');
  assert.equal(guestW32(0xc9f30), 0xe24dd064, '@0xc9f30 sub sp,#0x64 (frame 0x88)');
  assert.equal(guestW32(0xca1b0), 0xe28dd064, '@0xca1b0 epilogue mirrors the frame');
  assert.equal(guestW32(0xca404), 0xe92d4030, '@0xca404 push {r4,r5,lr} (3 regs = 0x0c)');
  assert.equal(guestW32(0xca408), 0xe24dd02c, '@0xca408 sub sp,#0x2c (frame 0x38)');
  // The cut: Eff[sp+0xa8] == Res[sp+0x20] (0xa8 - 0x88 = 0x20).
  assert.equal(0xa8 - 0x88, 0x20, 'Eff frame bias maps [sp+0xa8] onto Res[sp+0x20]');
  assert.equal(guestW32(0xc9f60), 0xe5dd70a8, '@0xc9f60 ldrb r7,[sp+0xa8] (the enable read)');
  assert.equal(guestBranchTarget(0xc9f64), 0xca1b0, '@0xc9f64 beq @0xca1b0 (epilogue return, zero pixels)');
  assert.equal(guestW32(0xca440), 0xe3a0c000, '@0xca440 mov ip,#0');
  assert.equal(guestW32(0xca450), 0xe58dc020, '@0xca450 str ip,[sp+0x20] (sole write: hardwired 0)');
  assert.equal(guestBranchTarget(0xca458), 0xc9f2c, '@0xca458 bl Eff @0xc9f2c');
  // Single entry each (predecessors return, no fall-through).
  assert.equal(guestW32(0xc9f28), 0xe8bd8030, '@0xc9f28 pop pc (no fall-through into Eff)');
  assert.equal(guestW32(0xca45c), 0xe28dd02c, '@0xca45c Res epilogue');
});

test('rop4 frameadj-decode: the 1-writing wrapper is dead, Res callers pinned', () => {
  assert.deepEqual(blCallers(0xca464), [], '@0xca464 (flag=1 wrapper) has zero callers binary-wide');
  const resCallers = blCallers(0xca404);
  for (const at of [0x81328, 0x813bc, 0x81840, 0x818e8, 0x837a8]) {
    assert.ok(resCallers.includes(at), `Res @0xca404 caller includes @${at.toString(16)}`);
  }
  assert.deepEqual(
    blCallers(0xc9f2c).sort((a, b) => a - b),
    [0x81aa8, 0xbbcd4, 0xbbe2c, 0xca458, 0xca4b0, 0xca508].sort((a, b) => a - b),
    'Eff @0xc9f2c callers: eye-direct, two flag-0 directs, three wrappers (PC+8 scan)');
});

/* ---------------- 3. frameAdjX/Y are caller X/Y ---------------- */

test('rop4 frameadj-decode: final-add words + caller X/Y stores', () => {
  assert.equal(guestW32(0xca144), 0xe59da094, '@0xca144 ldr sl,[sp+0x94] (caller X)');
  assert.equal(guestW32(0xca150), 0xe08a2842, '@0xca150 r2 = X + (r8 asr 16)');
  assert.equal(guestW32(0xca158), 0xe59d0098, '@0xca158 ldr r0,[sp+0x98] (caller Y)');
  assert.equal(guestW32(0xca170), 0xe0803843, '@0xca170 r3 = Y + (r3 asr 16)');
  assert.equal(guestBranchTarget(0xca194), 0x9e6d4, '@0xca194 bl the blit @0x9e6d4 (chain endpoint)');
  // Caller side: Eff[0x94] == caller+0x08 == X, Eff[0x98] == caller+0x0c == Y.
  assert.equal(guestW32(0x81304), 0xe58d1008, '@0x81304 str r1,[sp+0x08] (X; r1 after @0x812f4 asr)');
  assert.equal(guestW32(0x81320), 0xe58de00c, '@0x81320 str lr,[sp+0x0c] (Y; lr from @0x812f0)');
  assert.equal(guestW32(0x81a98), 0xe58d900c, '@0x81a98 eye stores X at sp+0x0c (same 0x88-bias map)');
  assert.equal(guestW32(0x81a9c), 0xe58db010, '@0x81a9c eye stores Y at sp+0x10');
  // Eye aliveness cross-check: eye[sp+0x20] is lr (return address, nonzero).
  assert.equal(guestW32(0x81a90), 0xe58de020, '@0x81a90 eye stores lr at sp+0x20 (Eff enable != 0)');
  // Extent leaf + child words (unreachable on ops 20/21, pinned for the plan).
  assert.equal(guestW32(0xca00c), 0xe200001f, '@0xca00c action byte & 0x1f');
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 bl child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c bl extent leaf @0xd2818');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c bl extent leaf @0xd2818');
  assert.equal(guestW32(0xd2818), 0xe0802001, '@0xd2818 add r2,r0,r1 (action-data halfword leaf)');
  assert.equal(guestW32(0xca19c), 0xe2866001, '@0xca19c count gate ++r6');
  assert.equal(guestBranchTarget(0xca100), 0xca144, '@0xca100 beq @0xca144 (extent == 0x64 skips the math, PC+8)');
});

/* ---------------- 4. X0/Y0 words (already-modelled inputs) ---------------- */

test('rop4 frameadj-decode: X0/Y0 reads feeding caller X/Y', () => {
  assert.equal(guestW32(0x811dc), 0xe1d200b8, '@0x811dc ldrh [disp+8] (Y0 half)');
  assert.equal(guestW32(0x811e0), 0xe1d2c0b4, '@0x811e0 ldrh [disp+4] (Y0 half)');
  assert.equal(guestW32(0x81218), 0xe5941394, '@0x81218 ldr [evm+0x394] (X0 base)');
  assert.equal(guestW32(0x811f4), 0xe3a03fef, '@0x811f4 mov #0x3bc (stride pair)');
  assert.equal(guestW32(0x811f8), 0xe2833002, '@0x811f8 add #2 (-> 0x3be stride)');
  assert.equal(guestW32(0x81200), 0xe3a03fea, '@0x81200 mov #0x3a8 (second-variant X cell)');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 main blit -> Res');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc second blit -> Res');
});

/* ---------------- 5. [0x39a]/[0x3a0] writers + dead gate branches ---------------- */

test('rop4 frameadj-decode: [0x3a0] writers store 0/1 only (gate arm dead)', () => {
  assert.equal(guestW32(0x7e678), 0xe2522401, '@0x7e678 subs (SetPrintPDir toggle base)');
  assert.equal(guestW32(0x834a4), 0xe3a00000, '@0x834a4 mov r0,#0 (BattleStart [0x3a0] := 0)');
  assert.equal(guestW32(0x834b4), 0xe18400bc, '@0x834b4 strh r0,[r4+0x3a0]');
  assert.equal(guestW32(0x832c8), 0xe3a03000, '@0x832c8 mov r3,#0 ([0x3a0] := 0 arm)');
  assert.equal(guestW32(0x83198), 0xe3a03e3a, '@0x83198 mov #0x3a0 (0/1 store follows)');
  // Gate: [0x3a0] != 2 never exits (no writer stores 2).
  assert.equal(guestW32(0x8304c), 0x0a00008d, '@0x8304c beq (gate [0x3a0] != 2)');
  assert.equal(guestBranchTarget(0x8304c), 0x83288, '@0x8304c exits to @0x83288 (dead: values stay in {0,1})');
});

test('rop4 frameadj-decode: [0x39a] writer + dead -1 branch + live gate exits', () => {
  assert.equal(guestW32(0x833f8), 0xe3a03fe6, '@0x833f8 mov #0x398 (writer base)');
  assert.equal(guestW32(0x83410), 0xe2833002, '@0x83410 add #2 (-> 0x39a)');
  assert.equal(guestW32(0x83414), 0xe18490b3, '@0x83414 strh sb,[r4+0x39a] (op60 token byte 2)');
  assert.equal(guestW32(0x7e650), 0xe2855002, '@0x7e650 add #2 (SetPrintPDir 0x398 -> 0x39a)');
  assert.equal(guestW32(0x7e684), 0xe18460b5, '@0x7e684 strh r6 (direction byte)');
  // s16[0x39a] != -1 never exits (writers store 0..255).
  assert.equal(guestBranchTarget(0x83060), 0x832ac, '@0x83060 -1-exit -> @0x832ac (dead, PC+8)');
  // Live gate exits (need banked [0x39a]+face; [0x3b0] is banked as battleId4).
  assert.equal(guestBranchTarget(0x83078), 0x83144, '@0x83078 [0x3b0]==-1 skip -> @0x83144 (bypasses @0x83134)');
  assert.equal(guestBranchTarget(0x83088), 0x831bc, '@0x83088 [0x3b0]==face skip -> @0x831bc (bypasses @0x83134)');
  assert.equal(guestBranchTarget(0x83080), 0x832ec, '@0x83080 [0x39a]==face exit -> @0x832ec');
  assert.equal(guestW32(0x83134), 0xe5843394, '@0x83134 the op66 store (reached only past the live gate)');
  assert.equal(guestBranchTarget(0x8a3e0), 0x8301c, 'op66 slot @0x8a3e0 bl SetTextBoxWithFace @0x8301c');
});

/* ---------------- 6. [0x31d] writers + both 0x3BE arms ---------------- */

test('rop4 frameadj-decode: [0x31d] writers (0 ctor / token / 2 teardown)', () => {
  assert.equal(guestW32(0x8c138), 0xe5c4531d, 'ctor @0x8c138 [0x31d] := r5 (zero-init)');
  assert.equal(guestW32(0x89cec), 0xe5c4231d, 'BattleTwo @0x89cec [0x31d] := r2 (op58 token byte)');
  assert.equal(guestW32(0x898e8), 0xe5c0231d, 'BattleEnd @0x898e8 [0x31d] := r2 (2, teardown)');
  assert.equal(guestW32(0x8755c), 0xe5c4131d, 'mode-setter @0x8755c [0x31d] := r1 (2, teardown pattern)');
  assert.equal(guestW32(0x81278), 0xe5d4331d, 'EvtSpr @0x81278 reads [0x31d]');
  assert.equal(guestBranchTarget(0x81280), 0x81494, '@0x81280 bne @0x81494 (!= 0 arm, PC+8)');
  assert.equal(guestW32(0x816e4), 0xe5d4e31d, 'tail @0x816e4 reads [0x31d]');
  assert.equal(guestBranchTarget(0x816ec), 0x81774, '@0x816ec bne @0x81774 (!= 0, PC+8)');
  assert.equal(guestBranchTarget(0x81778), 0x815c0, '@0x81778 bne @0x815c0 (!= 1 slow path, PC+8)');
});

test('rop4 frameadj-decode: normal arm +1 iff <= 4, decrement arm -1 iff >= -4', () => {
  assert.equal(guestW32(0x81700), 0xe3580701, '@0x81700 cmp (0x3be <= 4 test shape)');
  assert.equal(guestW32(0x81704), 0xd28ee001, '@0x81704 addle +1');
  assert.equal(guestW32(0x81708), 0xd184e0b1, '@0x81708 strhle (taken iff <= 4, saturates 5)');
  assert.equal(guestW32(0x8178c), 0xe3780701, '@0x8178c cmn (0x3be >= -4 test shape)');
  assert.equal(guestW32(0x81790), 0xa24ee001, '@0x81790 subge -1');
  assert.equal(guestW32(0x81794), 0xa184e0b1, '@0x81794 strhge (taken iff >= -4, floors -5)');
  // Per-iteration decrement in the state-4 multi-sprite arm.
  assert.equal(guestW32(0x81514), 0xe184a0b3, '@0x81514 strh (per-entry [0x3be]-1, state-4 arm)');
  assert.equal(guestW32(0x814e0), 0xe3a03fef, '@0x814e0 arm base (mov #0x3bc, PC+8 entry @0x811e4)');
  assert.equal(guestBranchTarget(0x811e4), 0x814e0, '@0x811e4 beq @0x814e0 (state == 4 only, PC+8)');
  assert.equal(guestBranchTarget(0x81524), 0x81218, '@0x81524 b @0x81218 (arm rejoins X recompute)');
});

/* ---------------- 7. [0x10C] confirmed unsourced on evm ---------------- */

test('rop4 frameadj-decode: eye draw gate reads [0x10C]; port fails closed by name', () => {
  assert.equal(guestW32(0x819ec), 0xe590310c, '@0x819ec ldr [evm+0x10c] (eye draw gate)');
  assert.equal(guestW32(0x819f8), 0xe3530000, '@0x819f8 cmp #0 (zero refuses)');
  // No evm writer binary-wide (whole-image scan in frameadj-chain.md §5:
  // every +0x10c store hits DSPMenu/Sound/UI/MiniGame/GameImpl/Network —
  // never evm), so the port can only fail closed, naming the word:
  const fx = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-sprites.js'), 'utf8');
  assert.ok(fx.includes("'cell10C', '@0x819ec'"), 'eyeRecordGate requires cell10C live, naming @0x819ec');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.ok(boot.includes('@0x819ec'), 'boot eye skip names @0x819ec');
});
