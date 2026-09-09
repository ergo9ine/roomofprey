/** RoP4 Eff enable decode — [sp+0xa8] debunked as bFlipX, cmp r3 gate pinned.
 *
 *  VERDICT: BLOCKED on the action byte @0xca00c / resource extents @0xca02c.
 *  The supposed "enable cut" at @0xc9f60/@0xc9f64 was a misread of ARM instruction
 *  scheduling:
 *  - @0xc9f44: `cmp r3, #0` sets CPSR flags.
 *  - @0xc9f60: `ldrb r7, [sp, #0xa8]` is a load; in ARMv7-A, LDRB NEVER updates flags!
 *  - @0xc9f64: `beq @0xca1b0` branches on Z=1 from `cmp r3, #0`, NOT [sp+0xa8]!
 *  - `r3` is `[slot+0x44]`, the pointer to the loaded sprite child table allocated
 *    by `SP_LoadSpriteRes @0xcb094` (@0xcb0c8).
 *  - `r7 = [sp+0xa8]` is `bFlipX` (horizontal mirror flag), used only at
 *    @0xca044 (`rsbne r8, r8, #0` negates width extent) and @0xca0c8.
 *  - Res passes 0 at [sp+0x20] because normal sprites are NOT flipped (flip=0).
 *  - Wrapper @0xca464 passes 1 (flip=1); wrapper @0xca4bc passes 0 (flip=0).
 *  - In normal rooms, s8[evm+0x320] is 0xFF (set by InitValue @0x873b0 / ReleaseBattle @0x80ca0);
 *    PostRender @0x8a6b8 permits 0xFF and calls EvtSpr @0x811ac.
 *  - In EvtSpr, the room gate is `s16[evm+0x3b0] != -1` (@0x81258-0x81268). In boot scene 163,
 *    battleId4 is -1, branching to @0x813f0 (exit without drawing).
 *  - Once battleId4 != -1 and the sprite resource is loaded, the next blocking words are
 *    the action byte @0xca00c and extent words @0xca02c/@0xca03c (parsed from def files).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-eff-enable-decode/. Reads (never writes):
 *  the native binary and fixtures. Builds nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-eff-enable-decode', 'enable-map.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);

function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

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

test('rop4 eff-enable-decode: fixture tag + structure', () => {
  assert.equal(MAP.format, 'roomofprey4-eff-enable-v1', 'fixture format tag');
  assert.equal(MAP.gate.tested_reg, 'r3', 'gate tests r3 (resource ptr), not r7');
  assert.equal(MAP.gate.r7_meaning, 'bFlipX horizontal mirror flag', 'r7 is mirror flag');
});

/* ---------------- 2. cmp r3 vs ldrb r7: CPSR flags and beq target ---------------- */

test('rop4 eff-enable-decode: @0xc9f44 cmp r3, #0 sets flags, ldrb @0xc9f60 does NOT', () => {
  // @0xc9f44: cmp r3, #0 (0xe3530000)
  assert.equal(guestW32(0xc9f44), 0xe3530000, '@0xc9f44 cmp r3, #0');

  // Intermediate instructions do NOT modify flags:
  // 0xc9f48: str r3, [sp, #0x54] (0xe58d3054)
  assert.equal(guestW32(0xc9f48), 0xe58d3054, '@0xc9f48 str r3, [sp, #0x54]');
  // 0xc9f4c: ldr r8, [sp, #0x90] (0xe59d8090)
  assert.equal(guestW32(0xc9f4c), 0xe59d8090, '@0xc9f4c ldr r8, [sp, #0x90]');
  // 0xc9f50: ldrsb r6, [sp, #0x88] (0xe1dd68d8)
  assert.equal(guestW32(0xc9f50), 0xe1dd68d8, '@0xc9f50 ldrsb r6, [sp, #0x88]');
  // 0xc9f54: ldrsb r4, [sp, #0x8c] (0xe1dd48dc)
  assert.equal(guestW32(0xc9f54), 0xe1dd48dc, '@0xc9f54 ldrsb r4, [sp, #0x8c]');
  // 0xc9f58: str r1, [sp, #0x48] (0xe58d1048)
  assert.equal(guestW32(0xc9f58), 0xe58d1048, '@0xc9f58 str r1, [sp, #0x48]');
  // 0xc9f5c: str r2, [sp, #0x44] (0xe58d2044)
  assert.equal(guestW32(0xc9f5c), 0xe58d2044, '@0xc9f5c str r2, [sp, #0x44]');

  // 0xc9f60: ldrb r7, [sp, #0xa8] (0xe5dd70a8)
  const ldrbWord = guestW32(0xc9f60);
  assert.equal(ldrbWord, 0xe5dd70a8, '@0xc9f60 ldrb r7, [sp, #0xa8]');
  // In ARMv7-A: LDRB immediate has bits [27:20] = 01011101 (0x5d). Bit 20 is L (1=load), no S bit.
  assert.equal((ldrbWord >>> 20) & 0xff, 0x5d, 'LDRB opcode has no S-bit (cannot modify flags)');

  // 0xc9f64: beq @0xca1b0 (0x0a000091)
  assert.equal(guestW32(0xc9f64), 0x0a000091, '@0xc9f64 beq @0xca1b0');
  assert.equal(guestBranchTarget(0xc9f64), 0xca1b0, '@0xc9f64 branches to epilogue @0xca1b0 on Z=1 (r3 == 0)');
});

/* ---------------- 3. r3 is [slot+0x44] loaded sprite table pointer ---------------- */

test('rop4 eff-enable-decode: r3 is [slot+0x44] loaded sprite resource table', () => {
  // In SP_DrawSprite_Res @0xca404:
  // 0xca410: ldr r5, [r2, #0x44]
  assert.equal(guestW32(0xca410), 0xe5925044, '@0xca410 ldr r5, [r2, #0x44]');
  // 0xca434: mov r3, r5
  assert.equal(guestW32(0xca434), 0xe1a03005, '@0xca434 mov r3, r5 (passes [slot+0x44] as r3 to Eff)');
  // 0xca458: bl @0xc9f2c
  assert.equal(guestBranchTarget(0xca458), 0xc9f2c, '@0xca458 bl SP_DrawSpriteEff');

  // In SP_LoadSpriteRes @0xcb094:
  // 0xcb098: ldr r5, [r1, #0x44] (checks if already loaded)
  assert.equal(guestW32(0xcb098), 0xe5915044, '@0xcb098 ldr r5, [r1, #0x44]');
  // 0xcb0c0: bl @0x74b74 (malloc)
  assert.equal(guestBranchTarget(0xcb0c0), 0x74b74, '@0xcb0c0 bl malloc');
  // 0xcb0c8: str r0, [r4, #0x44] (stores allocated buffer to [slot+0x44])
  assert.equal(guestW32(0xcb0c8), 0xe5840044, '@0xcb0c8 str r0, [r4, #0x44]');
});

/* ---------------- 4. r7 = [sp+0xa8] is bFlipX (mirror flag) ---------------- */

test('rop4 eff-enable-decode: r7 is bFlipX, used only for extent negation @0xca048', () => {
  // @0xca044: cmp r7, #0
  assert.equal(guestW32(0xca044), 0xe3570000, '@0xca044 cmp r7, #0');
  // @0xca048: rsbne r8, r8, #0 (negates width extent when r7 != 0)
  assert.equal(guestW32(0xca048), 0x12688000, '@0xca048 rsbne r8, r8, #0 (width negation iff flipped)');
  // @0xca0c8: cmp r7, #0
  assert.equal(guestW32(0xca0c8), 0xe3570000, '@0xca0c8 cmp r7, #0');

  // Zero stores to [sp+0xa8] inside SP_DrawSpriteEff (@0xc9f2c..0xca1b4)
  for (let at = 0xc9f2c; at < 0xca1b4; at += 4) {
    const w = guestW32(at);
    // STR/STRB/STRH to [sp, #0xa8]: Rn=13 (1101), offset=0xa8
    if (((w >>> 26) & 0x3f) === 0x19 && ((w >>> 16) & 0xf) === 13 && (w & 0xfff) === 0xa8) {
      assert.fail(`unexpected store to [sp+0xa8] at @0x${at.toString(16)}`);
    }
  }
});

/* ---------------- 5. Callers of SP_DrawSpriteEff @0xc9f2c ---------------- */

test('rop4 eff-enable-decode: all 6 callers pass flip=0 (normal) or flip=1 (dead wrapper)', () => {
  const callers = blCallers(0xc9f2c).sort((a, b) => a - b);
  assert.deepEqual(callers, [0x81aa8, 0xbbcd4, 0xbbe2c, 0xca458, 0xca4b0, 0xca508]);

  // @0xca458: SP_DrawSprite_Res passes flip = 0
  assert.equal(guestW32(0xca440), 0xe3a0c000, '@0xca440 mov ip, #0');
  assert.equal(guestW32(0xca450), 0xe58dc020, '@0xca450 str ip, [sp, #0x20] (flip = 0)');

  // @0xca4b0: wrapper @0xca464 passes flip = 1 (dead: 0 callers)
  assert.equal(guestW32(0xca4a8), 0xe3a0e001, '@0xca4a8 mov lr, #1');
  assert.equal(guestW32(0xca4ac), 0xe58de020, '@0xca4ac str lr, [sp, #0x20] (flip = 1)');
  assert.deepEqual(blCallers(0xca464), [], '@0xca464 has zero callers');

  // @0xca508: wrapper @0xca4bc passes flip = 0 (live: 10 callers)
  assert.equal(guestW32(0xca500), 0xe3a0e000, '@0xca500 mov lr, #0');
  assert.equal(guestW32(0xca504), 0xe58de020, '@0xca504 str lr, [sp, #0x20] (flip = 0)');
  assert.equal(blCallers(0xca4bc).length, 10, '@0xca4bc has 10 callers');

  // @0x81aa8: DrawEyePlay path has lr == 0 from @0x81a08/@0x81a10
  assert.equal(guestW32(0x81a08), 0xe5d0e140, '@0x81a08 ldrb lr, [r0, #0x140]');
  assert.equal(guestBranchTarget(0x81a10), 0x81b0c, '@0x81a10 bne @0x81b0c (if lr != 0, skips @0x81aa8)');
  assert.equal(guestW32(0x81a90), 0xe58de020, '@0x81a90 str lr, [sp, #0x20] (lr is 0 on this path)');
});

/* ---------------- 6. Room state, PostRender gate, and EvtSpr room gate ---------------- */

test('rop4 eff-enable-decode: normal room sits in battleBusy4=0xFF, gated in EvtSpr by battleId4', () => {
  // InitValue @0x873b0 sets battleBusy4 := 0xFF
  assert.equal(guestW32(0x87364), 0xe3e0c000, '@0x87364 mvn ip, #0 (0xffffffff)');
  assert.equal(guestW32(0x873b0), 0xe5c4c320, '@0x873b0 strb ip, [r4, #0x320]');

  // ReleaseBattle @0x80ca0 sets battleBusy4 := 0xFF
  assert.equal(guestW32(0x80c9c), 0xe3e03000, '@0x80c9c mvn r3, #0');
  assert.equal(guestW32(0x80ca0), 0xe5c43320, '@0x80ca0 strb r3, [r4, #0x320]');

  // PostRender gate @0x8a69c-0x8a6ac: s8[0x320] not in {0, 1, 4, 5} passes 0xFF
  assert.equal(guestW32(0x8a690), 0xe5d43320, '@0x8a690 ldrb r3, [r4, #0x320]');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 bl EvtSpr @0x811ac');

  // EvtSpr room gate @0x81258-0x81268: s16[0x3b0] == -1 exits to @0x813f0
  assert.equal(guestW32(0x81258), 0xe3a03e3b, '@0x81258 mov r3, #0x3b0');
  assert.equal(guestW32(0x8125c), 0xe194a0b3, '@0x8125c ldrh sl, [r4, r3]');
  assert.equal(guestW32(0x81264), 0xe37a0801, '@0x81264 cmn sl, #0x10000 (tests == -1)');
  assert.equal(guestBranchTarget(0x81268), 0x813f0, '@0x81268 beq @0x813f0 (exit path when battleId4 == -1)');
});

/* ---------------- 7. Downstream chain and next blocking words ---------------- */

test('rop4 eff-enable-decode: next blocking words are action byte @0xca00c and extents @0xca02c', () => {
  // @0xc9fc0: frame count
  assert.equal(guestW32(0xc9fc0), 0xe19530d4, '@0xc9fc0 ldrsb r3, [r5, r4] (frame count)');

  // @0xca00c: action byte & 0x1f
  assert.equal(guestW32(0xca00c), 0xe200001f, '@0xca00c and r0, r0, #0x1f (child index from action byte)');
  // @0xca018: child fetch
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 bl @0x9ad80');

  // @0xca02c / @0xca03c: extent leaf @0xd2818
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c bl @0xd2818 (extent width)');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c bl @0xd2818 (extent height)');

  // @0xca144 / @0xca158: caller X/Y
  assert.equal(guestW32(0xca144), 0xe59da094, '@0xca144 ldr sl, [sp, #0x94] (caller X0)');
  assert.equal(guestW32(0xca158), 0xe59d0098, '@0xca158 ldr r0, [sp, #0x98] (caller Y0)');

  // @0xca194: blit
  assert.equal(guestBranchTarget(0xca194), 0x9e6d4, '@0xca194 bl @0x9e6d4 (blit)');
});
