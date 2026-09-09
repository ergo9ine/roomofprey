/** Pack 3 select tap zones: RECT hit-test proven, three boxY arms with selector.
 *
 * VERDICT: pack 3 DOES hit-test pixel RECTs (it is NOT id-only like pack 4).
 * The row-zone loop @0x41dc4 tests each row rect (boxX, y_i, 193, rowH) with the
 * inclusive core @0x6dd80 (`bgt @0x6ddb8` — the same inclusive-far-edge idiom as
 * pack 2's `bgt @0x5ba64`), then two-taps exactly like pack 2: a non-current
 * row MOVES the cursor (`strhne @0x41f10`), the current row posts key -5
 * (`mvn r0,#4 @0x41f24`) which commits by switch id (`sub #0x59 @0x48d00` ->
 * `setSelectSwitch @0x4ee54`, already pinned by packs23-selectrects).
 *
 * Fingerprinted differences from pack 2 (NOT ported): measure width 164 comes
 * from `sub #0x1d @0x41e90` (pack 2: `sub #0xe @0x39a4c`); row gap is 8
 * (`add r7,#8 @0x41e50`, pack 2: 5); rowH base is +11 (`add #0xb @0x41ecc`,
 * pack 2: +5); only the x5 idiom (`@0x41ed0`) is shared.
 *
 * THREE boxY arms (pack 2 has one formula). Selector: op == 90 -> arm B;
 * op == 89 -> arm C; op in {87,88} -> arm A. The flag `[sp,#4] = (op==89)`
 * is written once (`str @0x430dc`) and read back at `@0x432bc`; op survives in
 * r5 (`mov r5,r0 @0x43108`) for the `cmp #0x5a @0x432a8` select.
 *   A: boxY = H-121 (`sub #0x79 @0x432cc`), no centering.
 *   B: boxY = M1+((H-75-contentH-M2)>>1) (`sub #0x4b @0x433a4`).
 *   C: boxY = M1+16+((H-75-contentH-M2)>>1) (`add #0x10 @0x433e8`).
 * M1/M2 both come from @0x72378 (`ldrsh r0,[r3,#0xa]`), a live global
 * halfword whose writer is unlocated — the port must treat it as live state.
 *
 * Classification: IMMEDIATE = 193/164-derivation/121/75/16/51/18/53/20/8/11/x5/
 * row bytes; DEVICE-DERIVED (live at tap time) = W/H halfwords (read fresh in
 * the tap callees @0x6dde8/@0x6de58 AND re-read from layout-stored boxX/boxY at
 * @0x41dec/@0x41e04) and the touch point (digitizer ldrsh pair); RAM-RESIDENT
 * with unlocated writer = global halfword M; STATE = stored boxX/boxY/width,
 * cursor, answered guard. Consequence: the port must read live W/H (+M source)
 * at tap time and apply the same op-selected arm — never bake pixels.
 *
 * Owns: this file + tests/fixtures/rop3-selectzones/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey3.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN3 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-selectzones', 'selectzones.json'), 'utf8'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN3.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- inclusive zone core @0x6dd80 ---------------- */
test('rop3 selectzones: inclusive rect core words (@0x6dd80)', () => {
  checkWords(FIX.zoneCore, 'zoneCore');
  // The load-bearing word: far edges are INCLUSIVE (bgt misses only strictly-greater).
  assert.equal(w3('0x6ddb8'), 0xca000005, 'bgt @0x6ddb8 (inclusive far edge, cf pack2 bgt @0x5ba64)');
  assert.equal(w3('0x6ddcc'), 0xa3a00001, 'movge r0,#1 @0x6ddcc (inside -> hit)');
});

/* ---------------- corner zones (back/gate buttons) ---------------- */
test('rop3 selectzones: right-corner zone words (x=W-53, y=H-20, 51x18)', () => {
  checkWords(FIX.cornerRight, 'cornerRight');
  assert.equal(w3('0x6de30'), 0xe2422035, 'sub r2,r2,#0x35 @0x6de30 (x = W-53)');
  assert.equal(w3('0x6de28'), 0xe2433014, 'sub r3,r3,#0x14 @0x6de28 (y = H-20)');
  assert.equal(branchTarget(0x6de38), 0x6dd80, 'bl @0x6de38 -> zone core @0x6dd80');
});

test('rop3 selectzones: left-corner zone words (x=0, y=H-20, 51x18)', () => {
  checkWords(FIX.cornerLeft, 'cornerLeft');
  assert.equal(w3('0x6de8c'), 0xe3a02000, 'mov r2,#0 @0x6de8c (x = 0, not W-derived)');
  assert.equal(branchTarget(0x6dea4), 0x6dd80, 'bl @0x6dea4 -> zone core @0x6dd80');
  assert.equal(branchTarget(0x6deec), 0x6de58, 'bl @0x6deec -> left zone @0x6de58');
});

/* ---------------- touch head: select-live gate, back zone, row entry ---------------- */
test('rop3 selectzones: touch head words + BL closure', () => {
  checkWords(FIX.touchHead, 'touchHead');
  assert.equal(branchTarget(0x4987c), 0x41a30, 'bl @0x4987c -> isSelectPopup @0x41a30');
  assert.equal(branchTarget(0x498c4), 0x6dde8, 'bl @0x498c4 -> right-corner zone @0x6dde8');
  assert.equal(branchTarget(0x4990c), 0x41dc4, 'miss -> bl @0x4990c -> row loop @0x41dc4');
  assert.equal(branchTarget(0x498f4), 0x6dec4, 'non-select path bl @0x498f4 -> gate @0x6dec4');
  assert.equal(w3('0x498d0'), 0xe3e0000f, 'mvn r0,#0xf @0x498d0 (key -16 = back)');
  assert.equal(w3('0x49900'), 0xe3e00004, 'mvn r0,#4 @0x49900 (key -5 = confirm arm)');
});

/* ---------------- row-zone loop @0x41dc4: RECT pick + two-tap ---------------- */
test('rop3 selectzones: row loop words (193-wide rects, gap 8, +11 base)', () => {
  checkWords(FIX.rowLoop, 'rowLoop');
  assert.equal(w3('0x41e90'), 0xe242201d, 'sub r2,r2,#0x1d @0x41e90 (measure 164 = 193-29; pack2 used -0xe)');
  assert.equal(w3('0x41e50'), 0xe2877008, 'add r7,r7,#8 @0x41e50 (row gap 8; pack2: 5)');
  assert.equal(w3('0x41ecc'), 0xe282200b, 'add r2,r2,#0xb @0x41ecc (rowH base +11; pack2: +5)');
  assert.equal(w3('0x41ed0'), 0xe0833103, 'x5 idiom @0x41ed0 (only shared idiom with pack2)');
  assert.equal(branchTarget(0x41eec), 0x6dd80, 'bl @0x41eec -> zone core @0x6dd80');
  assert.equal(branchTarget(0x41e70), 0x40e44, 'bl @0x41e70 -> measure A @0x40e44');
  assert.equal(branchTarget(0x41e7c), 0x40e18, 'bl @0x41e7c -> measure B @0x40e18');
  assert.equal(branchTarget(0x41e94), 0x63250, 'bl @0x41e94 -> wrap @0x63250');
});

test('rop3 selectzones: two-tap (move vs key -5) mirrors pack 2', () => {
  assert.equal(w3('0x41f10'), 0x11c830b0, 'strhne @0x41f10 (non-current row MOVES cursor; pack2: strbne @0x39ac0)');
  assert.equal(w3('0x41f24'), 0xe3e00004, 'mvn r0,#4 @0x41f24 (current row posts -5; pack2: mvn @0x39ad4)');
  // Stored geometry is re-read at tap time (layout stores, tap loads — never recomputed):
  assert.equal(w3('0x41dec'), 0xe1d3b0fc, 'ldrsh fp,[r3,#0xc] @0x41dec (stored boxX)');
  assert.equal(w3('0x41e04'), 0xe1d360be, 'ldrh r6,[r3,#0xe] @0x41e04 (stored boxY)');
});

/* ---------------- three boxY arms + selector ---------------- */
test('rop3 selectzones: boxX + style-flag words', () => {
  checkWords(FIX.boxX, 'boxX');
  checkWords(FIX.styleFlag, 'styleFlag');
  assert.equal(w3('0x430d4'), 0x03a02001, 'moveq r2,#1 @0x430d4 (flag = (op==89))');
});

test('rop3 selectzones: boxY selector words (op==90 -> B; op==89 -> C; else A)', () => {
  checkWords(FIX.boxY.selector, 'boxY.selector');
  assert.equal(branchTarget(0x432b8), 0x4338c, 'beq @0x432b8 -> arm B @0x4338c');
  assert.equal(branchTarget(0x432c4), 0x433c0, 'bne @0x432c4 -> arm C @0x433c0 (fallthrough = arm A)');
});

test('rop3 selectzones: boxY arm words (H-121 / centered / centered+16)', () => {
  checkWords(FIX.boxY.armA, 'boxY.armA');
  checkWords(FIX.boxY.armB, 'boxY.armB');
  checkWords(FIX.boxY.armC, 'boxY.armC');
  assert.equal(w3('0x432cc'), 0xe2433079, 'sub #0x79 @0x432cc (arm A: H-121)');
  assert.equal(w3('0x433a4'), 0xe245304b, 'sub #0x4b @0x433a4 (arms B/C: H-75)');
  assert.equal(w3('0x433e8'), 0xe2844010, 'add #0x10 @0x433e8 (arm C only: +16)');
  assert.equal(branchTarget(0x4338c), 0x72378, 'bl @0x4338c -> global halfword reader @0x72378');
  assert.equal(w3('0x7238c'), 0xe1d300fa, 'ldrsh r0,[r3,#0xa] @0x7238c (M source)');
});

/* Selector model: pure function of (op) — derivation over pinned immediates, not pixels. */
function boxYArm(op) {
  if (op === 0x5a) return 'B';
  const flag = (op === 0x59) ? 1 : 0;
  return flag !== 0 ? 'C' : 'A';
}
function boxY(op, H, C, M) {
  const arm = boxYArm(op);
  if (arm === 'A') return H - 0x79;
  const base = M + (((H - 0x4b - C - M) >> 1));
  return arm === 'C' ? base + 0x10 : base;
}

test('rop3 selectzones: arm selector model (op -> arm)', () => {
  assert.equal(boxYArm(0x57), 'A', 'op87 -> arm A (H-121)');
  assert.equal(boxYArm(0x58), 'A', 'op88 -> arm A (H-121)');
  assert.equal(boxYArm(0x59), 'C', 'op89 -> arm C (centered +16)');
  assert.equal(boxYArm(0x5a), 'B', 'op90 -> arm B (centered)');
  // Arm A ignores content: H-121 regardless of rows.
  assert.equal(boxY(0x57, 400, 999, 999), 400 - 121, 'arm A is content-independent');
  assert.equal(boxY(0x58, 400, 999, 999), 400 - 121, 'arm A is content-independent');
  // Arms B/C center with the +16 delta between them.
  assert.equal(boxY(0x59, 400, 60, 20) - boxY(0x5a, 400, 60, 20), 16, 'C = B + 16');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop3 selectzones: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
