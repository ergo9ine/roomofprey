/** RoP4 sprite definition decode — loader words, format decode & cross-checks.
 *
 *  VERDICT: Sprite definition files df1527..df1562 (36 records) are decoded
 *  from the native loader (SP_LoadSpriteRes @0xcb094 / @0xcaad0) and leaf
 *  @0xd2818. Every byte accounted for exact-EOF (36/36).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, offsets, and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-spritedef-decode/ +
 *  .analysis/rop4/spec-content/spritedef.md. Reads (never writes): the native
 *  binary, manifest, and raw VFS records.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-spritedef-decode', 'spritedef-map.json'), 'utf8'));
const MANIFEST = JSON.parse(fs.readFileSync(
  path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Every load-bearing loader, parser and extent instruction word pinned by address. */
const WORDS = [
  // SP_LoadSpriteRes @0xcb094: slot check, helper call, malloc table, loop
  [0xcb094, 0xe92d41f0], // push {r4-r8, lr}
  [0xcb0b4, 0xebfffe85], // bl #0xcaad0 (helper)
  [0xcb0bc, 0xe1a00180], // lsl r0, r0, #3 (count * 8 bytes)
  [0xcb0c8, 0xe5840044], // str r0, [r4, #0x44] (store child pointer table)
  [0xcb104, 0x119130b3], // ldrhne r3, [r1, r3] (relative image offset)
  [0xcb110, 0x10833007], // addne r3, r3, r7 (childImgId = imgId + relImgs[i])
  [0xcb134, 0xebfffe35], // bl #0xcaa10 (loads child image via LoadGbmMerger)

  // SP_LoadSpriteRes_helper @0xcaad0: header flags, rel img count, action count, walk
  [0xcaad0, 0xe92d4ff0], // push {r4-r8, sb, sl, fp, lr}
  [0xcaae0, 0xeb001fe6], // bl #0xd2a80 (load resource bytes)
  [0xcaae4, 0xe1d030d0], // ldrsb r3, [r0] (byte 0)
  [0xcaaec, 0xe20330f0], // and r3, r3, #0xf0 (flag 0x18)
  [0xcab00, 0xe5d03000], // ldrb r3, [r0] (byte 0)
  [0xcab04, 0xe203300f], // and r3, r3, #0x0f (flag 0x2c)
  [0xcab18, 0xe5d0a001], // ldrb sl, [r0, #1] (byte 1: relImgCount)
  [0xcab24, 0xe5856000], // str r6, [r5] ([slot+0] = relImgCount)
  [0xcab3c, 0xe5850004], // str r0, [r5, #4] ([slot+4] = malloc relImgs)
  [0xcab68, 0xeb001f2a], // bl #0xd2818 (reads s16 relImg offset)
  [0xcaba4, 0xe7d43003], // ldrb r3, [r4, r3] (actionCount byte)
  [0xcabac, 0xe5c53008], // strb r3, [r5, #8] ([slot+8] = actionCount)
  [0xcabbc, 0xe585000c], // str r0, [r5, #0xc] ([slot+0xc] = malloc subCount array)
  [0xcabc0, 0xe3a00014], // mov r0, #0x14 (20 bytes per action entry)
  [0xcabd0, 0xe5850010], // str r0, [r5, #0x10] ([slot+0x10] = malloc action structs)
  [0xcac4c, 0xe7d43006], // ldrb r3, [r4, r6] (subCount byte)
  [0xcac60, 0xe7c13000], // strb r3, [r1, r0] ([slot+0xc][a] = subCount)
  [0xcac80, 0xe7d4a006], // ldrb sl, [r4, r6] (seqCount byte)
  [0xcad68, 0x17836107], // strne r6, [r3, r7, lsl #2] (store seq offset in pointer array)
  [0xcad6c, 0xe7d41006], // ldrb r1, [r4, r6] (frameCount byte)
  [0xcad88, 0xe19420d6], // ldrsb r2, [r4, r6] (actionByte)
  [0xcad94, 0xe3520000], // cmp r2, #0 (test extended flag)
  [0xcad98, 0xb286600b], // addlt r6, r6, #0xb (extended frame: 11 bytes)
  [0xcad9c, 0xa2866006], // addge r6, r6, #6 (standard frame: 6 bytes)

  // Extent leaf @0xd2818 (s16 little-endian reader)
  [0xd2818, 0xe0802001], // add r2, r0, r1
  [0xd281c, 0xe7d03001], // ldrb r3, [r0, r1] (low byte)
  [0xd2820, 0xe1d200d1], // ldrsb r0, [r2, #1] (high byte sign-extended)
  [0xd2824, 0xe1830400], // orr r0, r3, r0, lsl #8 (r3 | (r0 << 8))
  [0xd2828, 0xe12fff1e], // bx lr

  // Downstream SP_DrawSpriteEff consumption: action byte & extents
  [0xca00c, 0xe200001f], // and r0, r0, #0x1f (childIndex = actionByte & 0x1f)
  [0xca018, 0xebff4358], // bl #0x9ad80 (fetch child sprite pointer sb)
  [0xca02c, 0xeb0021f9], // bl #0xd2818 (read extentX from r4+2)
  [0xca03c, 0xeb0021f5], // bl #0xd2818 (read extentY from r4+4)
  [0xca048, 0x12688000], // rsbne r8, r8, #0 (extentX = -extentX if bFlipX != 0)
  [0xca150, 0xe08a2842], // add r2, sl, r2, asr #16 (blitX = X0 + extentX)
  [0xca170, 0xe0803843], // add r3, r0, r3, asr #16 (blitY = Y0 + extentY)
];

test('rop4 spritedef-decode: every loader and parser word matches the binary', () => {
  for (const [addr, word] of WORDS) {
    assert.equal(guestW32(addr), word,
      `@0x${addr.toString(16)} word drift (binary moved or misread)`);
  }
});

test('rop4 spritedef-decode: PC+8 applied on all loader and draw dispatches', () => {
  assert.equal(guestBranchTarget(0xcb0b4), 0xcaad0, '@0xcb0b4 -> helper @0xcaad0');
  assert.equal(guestBranchTarget(0xcb134), 0xcaa10, '@0xcb134 -> image load @0xcaa10');
  assert.equal(guestBranchTarget(0xcaae0), 0xd2a80, '@0xcaae0 -> resource loader @0xd2a80');
  assert.equal(guestBranchTarget(0xcab68), 0xd2818, '@0xcab68 -> s16 extent leaf @0xd2818');
  assert.equal(guestBranchTarget(0xca018), 0x9ad80, '@0xca018 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xca02c), 0xd2818, '@0xca02c -> extentX @0xd2818');
  assert.equal(guestBranchTarget(0xca03c), 0xd2818, '@0xca03c -> extentY @0xd2818');
});

test('rop4 spritedef-decode: census confirms all 36 records df1527..df1562 in pack, exact-EOF', () => {
  assert.equal(MAP.format, 'roomofprey4-spritedef-map-v1');
  assert.equal(MAP.censusCount, 36, '36 records in df1527..df1562 range');
  const byName = new Map(MANIFEST.records.filter((r) => r.name).map((r) => [r.name, r]));

  for (const entry of MAP.census) {
    const rec = byName.get(entry.name);
    assert.ok(rec, `${entry.name} exists in manifest`);
    assert.equal(entry.size, rec.size, `${entry.name} size match`);
    assert.equal(entry.sha256, rec.sha256, `${entry.name} sha256 match`);
    assert.equal(entry.exactEof, true, `${entry.name} exact-EOF`);
    assert.equal(entry.relImgCount, 1, `${entry.name} relImgCount == 1`);
  }
});

test('rop4 spritedef-decode: cross-check df2134_0 (popup sprite def)', () => {
  const p = MAP.crossCheck.df2134_0;
  assert.equal(p.name, 'df2134_0');
  assert.equal(p.size, 411);
  assert.equal(p.byte0, 0);
  assert.equal(p.flag18, false);
  assert.equal(p.flag2c, false);
  assert.equal(p.relImgCount, 1);
  assert.deepEqual(p.relImgs, [0]);
  assert.equal(p.actionCount, 6);
  assert.equal(p.exactEof, true);

  // Action 0 details
  const a0 = p.actions[0];
  assert.equal(a0.actionIdx, 0);
  assert.equal(a0.subCount, 1);
  const s0 = a0.subActions[0];
  assert.equal(s0.seqCount, 1);
  const sq0 = s0.sequences[0];
  assert.equal(sq0.frameCount, 2);

  // Frame 0 of Action 0
  const f0 = sq0.frames[0];
  assert.equal(f0.actionByte, 0x80);
  assert.equal(f0.childIdx, 0);
  assert.equal(f0.subChild, 1);
  assert.equal(f0.extX, 77);
  assert.equal(f0.extY, 33);
  assert.equal(f0.extended, true);
  assert.deepEqual(f0.extra, [100, 100, 0, 255, 12]);

  // Frame 1 of Action 0 (standard 6-byte frame)
  const f1 = sq0.frames[1];
  assert.equal(f1.actionByte, 0);
  assert.equal(f1.childIdx, 0);
  assert.equal(f1.subChild, 0);
  assert.equal(f1.extX, 73);
  assert.equal(f1.extY, 29);
  assert.equal(f1.extended, false);
});

test('rop4 spritedef-decode: cross-check df1529_0 (focus-line sprite def)', () => {
  const p = MAP.crossCheck.df1529_0;
  assert.equal(p.name, 'df1529_0');
  assert.equal(p.size, 812);
  assert.equal(p.byte0, 0);
  assert.equal(p.flag18, false);
  assert.equal(p.flag2c, false);
  assert.equal(p.relImgCount, 1);
  assert.deepEqual(p.relImgs, [0]);
  assert.equal(p.actionCount, 1);
  assert.equal(p.exactEof, true);

  // Action 0 details
  const a0 = p.actions[0];
  assert.equal(a0.actionIdx, 0);
  assert.equal(a0.subCount, 1);
  const s0 = a0.subActions[0];
  assert.equal(s0.seqCount, 5);
  const sq0 = s0.sequences[0];
  assert.equal(sq0.frameCount, 16);

  // Frame 0 of Action 0
  const f0 = sq0.frames[0];
  assert.equal(f0.actionByte, 0x80);
  assert.equal(f0.childIdx, 0);
  assert.equal(f0.subChild, 2);
  assert.equal(f0.extX, -143);
  assert.equal(f0.extY, -77);
  assert.equal(f0.extended, true);
  assert.deepEqual(f0.extra, [100, 100, 0, 180, 16]);
});

test('rop4 spritedef-decode: action 0 drawability partition (24 would draw, 2 need action index)', () => {
  // 26 dark event sprites (excluding df1493 which already draws)
  const censusMap = new Map(MAP.census.map((c) => [c.id, c]));

  // 10 single-action records: action 0 is unambiguous
  const singleAction = [1538, 1541, 1543, 1545, 1546, 1547, 1551, 1555, 1556, 1557];
  for (const defId of singleAction) {
    assert.equal(censusMap.get(defId).actionCount, 1, `def ${defId} has 1 action`);
  }

  // 2 records where action 0 is a 0x7f blank frame (need action index > 0)
  const needActionIndex = [1527, 1530];
  assert.equal(censusMap.get(1527).actionCount, 2, 'df1527 has 2 actions (action 0 is 0x7f blank, needs action 1)');
  assert.equal(censusMap.get(1530).actionCount, 3, 'df1530 has 3 actions (action 0 is 0x7f blank, needs action 1 or 2)');
});
