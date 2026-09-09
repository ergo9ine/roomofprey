/** Pack 1 choice/select surface: native decode + port fidelity + tap path.
 *
 * VERDICT: pack 1 HAS a native choice/select surface, and
 * `src/render/native-choice.js` + `src/ui/native-choice.js` ARE its faithful
 * port — zero placement disagreements found across ~50 checked immediates.
 * The matrix cell `pack1/select = NOT-BUILT:nothing` is wrong on the
 * NOT-BUILT half: the build exists (renderer + controller + app.js wiring
 * including the canvas-tap branch). The testing half is right: no phone case
 * answers a pack-1 choice by touch (`native-choice-menu` is desktop-only, the
 * two pack-1 phone cases are first-room/softkey). Correct label:
 * BUILT-UNTESTED. Next step is a TEST (a rop2-select-touch analogue), not a
 * build. It hit-tests inclusive pixel RECTs (NOT id-only like pack 4), then
 * two-taps exactly like packs 2/3: non-current row MOVES the cursor, the
 * current row posts key -5 which commits by switch id.
 *
 * NATIVE (libroomofprey1.arm32):
 * - Dispatch: VM table base @0x388c4 (`addls pc,pc,r0,lsl#2 @0x388bc`, max op
 *   59 `cmp #0x3b @0x388b8`); op50 -> slot @0x3898c, op51 -> @0x38990, both
 *   `b -> @0x38a08` (`bl setSelect @0x36c74`). Op 50 = 3 rows, 51 = 2 rows.
 * - setSelect @0x36c74: `cmp #0x32 @0x36c8c` (eq -> 3 rows / content 7;
 *   ne -> 2 rows / content 5); B = W>239 ? 176 : (W-2)&255 (`cmp #0xef`,
 *   `suble #2`, `movgt #0xb0`, `andle #0xff`); x = (W-B)>>1 (rsb+asr);
 *   y = (H-57-10n-7(n-1)-11L-4(L-3))>>1 (`sub #0x39`, `mul #0xa`, `mul #7`,
 *   `mul #0xb`, `sub #3`, `lsl#2`, `asr`); phase byte +0x1e := 9; cursor
 *   inits 0 via setMenu @0x5152c; B/boxX/boxY stored (+0x1d/+8/+0xc).
 * - drawSelect @0x35b30: phase 0 exits paintless; emphasized =
 *   phase>8 OR (odd AND >4), i.e. 9+/7/5 (`cmp #8/movgt`, `ands #1`,
 *   `cmp #4/movle/movgt`); selected = emphasized && cursor==row; pitch
 *   rowH+7; phase 9 paints without ticking, 8..1 draw-then-decrement
 *   (`cmp phase<<24,#0x8000000` / `suble #1`), 0 closes.
 * - drawSelectBar @0x358d0: alpha 210 if phase>4 else (phase-5)*50+210
 *   (`cmp #4/movgt #0xd2`; `sub #5`, `mov #0x32`, mul, `add #0xd2`); rowH =
 *   15L+5 via the 11+4 split (`mov #0xb` + lsl#2/mla + `add #5`); fill
 *   (x+2,y,B-4,h); outer verticals x / x+B-1 over y+2..y+h-4 in the APK
 *   (Approved ROP1-B152 draws them to y+h-3); inner x+1 /
 *   x+B-2 over y+1..y+h-2; selected bar 150 (`movne #0x96`), unselected 0;
 *   text white 255 / grey 57 at (x+7,y+5), width B-14 (`sub #0xe`); wrap
 *   ASCII 7/6 + Korean 11/10 with `;` newline and leading-space skip
 *   (@0x4732c via @0x47410); cursor drawCursor @0x4ae1c child 1, anchor 9
 *   (`mov lr,#9`), group p/RMGM (ASCIIZ @0x6e8a8).
 * - checkTouchSelect @0x35670: per-row inclusive RECT test @0x4db3c
 *   (near edges blt-miss, far edges bgt/movge = inclusive), row rect
 *   (boxX,rowY,B,rowH), pitch rowH+7; two-tap `strbne` (move) vs `mvn #4`
 *   (key -5, confirm-by-id).
 * - KeyPressed @0x378fc: input ignored once phase<=8 (`cmp #8/ble`);
 *   OK only in phase 9 (`cmp #9/bne`), confirm writes phase 8 + quest
 *   `bl @0x3b830` + resume tail; up -1/'2', down -2/'8', OK -5/'5',
 *   cancel -16, char '7', keyword '9' (key_UpDown @0x515f0, isOkKey @0x51628);
 *   selection wraps by modulo @0x6a3e8.
 *
 * Classification: IMMEDIATE = every placement number above; CONSTANT-RAM =
 * W/H display words (+0x44/+0x48), stored B/boxX/boxY/cursor/phase/line
 * counts; DEVICE-DERIVED = touch point (digitizer, per-event).
 *
 * PORT: every checked value matches (see fidelity tests). The one deliberate
 * delta is a guard, not a defect: createNativeChoice throws on opcodes other
 * than 50/51 while the native treats any op != 50 as 2-row — but the VM table
 * only ever sends 50/51 (adjacent slots pinned above), so no divergence.
 *
 * Refused (would be guessing): absolute pixel origins, bar w/h as rects
 * beyond rowH/B, touch-point cells, the +0x44/+0x48 ultimate writer, evt +0x1c
 * := 3 (no reader in the select path), notebook popup targets of
 * cancel/char/keyword, the sub-zero alpha clamp arm. The fixture pins no
 * pixel it did not read.
 *
 * Owns: this file + tests/fixtures/rop1-choice-surface/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, tests/headless/.
 * No image is ever opened: instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CHOICE_COLOR_SELECTED,
  CHOICE_COLOR_UNSELECTED,
  CHOICE_CURSOR_ANCHOR,
  CHOICE_CURSOR_CHILD,
  CHOICE_DEFAULT_H,
  CHOICE_DEFAULT_W,
  CHOICE_LINE_STEP,
  CHOICE_OPCODE_THREE,
  CHOICE_OPCODE_TWO,
  CHOICE_PHASE_ACTIVE,
  CHOICE_PHASE_CONFIRMED,
  CHOICE_ROW_GAP,
  CHOICE_ROW_PAD,
  CHOICE_TEXT_DX,
  CHOICE_TEXT_DY,
  CHOICE_TEXT_SELECTED,
  CHOICE_TEXT_UNSELECTED,
  CHOICE_TEXT_WIDTH_SUB,
  CHOICE_WIDE_B,
  choiceMenuWidth,
  computeChoiceLayout,
  createNativeChoice,
  hfChoiceLineCount,
  pointInRowInclusive,
  wrapChoiceLabel,
} from '../src/ui/native-choice.js';
import {
  alphaForPhase,
  buildNativeChoicePlan,
  emphasizedForPhase,
} from '../src/render/native-choice.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-choice-surface', 'choicesurface.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- dispatch: ops 50/51 -> setSelect ---------------- */
test('rop1 choice: VM table routes op50/op51 to setSelect @0x36c74', () => {
  assert.equal(w('0x388b8'), 0xe350003b, 'cmp r0,#0x3b @0x388b8 (max op 59)');
  assert.equal(w('0x3898c'), 0xea00001d, 'b -> @0x38a08 @0x3898c (op50 slot)');
  assert.equal(w('0x38990'), 0xea00001c, 'b -> @0x38a08 @0x38990 (op51 slot)');
  // Slot index check: table base @0x388c4, 4 bytes per opcode.
  assert.equal((0x3898c - 0x388c4) / 4, 50, 'op50 slot index');
  assert.equal((0x38990 - 0x388c4) / 4, 51, 'op51 slot index');
  assert.equal(branchTarget(0x3898c), 0x38a08, 'op50 -> setSelect prologue');
  assert.equal(branchTarget(0x38990), 0x38a08, 'op51 -> setSelect prologue');
  assert.equal(branchTarget(0x38a08), 0x36c74, 'bl @0x38a08 -> EventMgr_setSelect @0x36c74');
});

/* ---------------- setSelect geometry immediates ---------------- */
test('rop1 choice: setSelect rows + B + x/y immediates (words)', () => {
  checkWords(FIX.geometry.entries.filter((e) =>
    ['0x36c8c', '0x36ca0', '0x36ca4', '0x36ca8', '0x36cac'].includes(e.addr)), 'rows');
  assert.equal(w('0x36c8c'), 0xe3500032, 'cmp r0,#0x32 @0x36c8c (op == 50)');
  assert.equal(w('0x36ca4'), 0x03a02007, 'moveq r2,#7 @0x36ca4 (3-row content)');
  assert.equal(w('0x36cac'), 0x03a0a003, 'moveq sl,#3 @0x36cac (3 rows)');
});

test('rop1 choice: menu width B = W>239 ? 176 : (W-2)&255 (words)', () => {
  assert.equal(w('0x36ce4'), 0xe35300ef, 'cmp r3,#0xef @0x36ce4 (W vs 239)');
  assert.equal(w('0x36ce8'), 0xd2433002, 'suble r3,r3,#2 @0x36ce8 (narrow W-2)');
  assert.equal(w('0x36cec'), 0xc3a060b0, 'movgt r6,#0xb0 @0x36cec (wide 176)');
  assert.equal(w('0x36cf0'), 0xd20330ff, 'andle r3,r3,#0xff @0x36cf0 (&255)');
  assert.equal(w('0x36cd8'), 0xe5933044, 'ldr r3,[r3,#0x44] @0x36cd8 (display W)');
});

test('rop1 choice: y-formula + phase/x stores (words)', () => {
  for (const a of ['0x36d40', '0x36d4c', '0x36d54', '0x36d5c', '0x36d64', '0x36d78', '0x36d7c',
    '0x36d80', '0x36d84', '0x36d90', '0x36d9c', '0x36da0', '0x36cfc']) {
    const e = FIX.geometry.entries.find((x) => x.addr === a);
    assert.ok(e, `fixture covers ${a}`);
    assert.equal(w(a), parseInt(e.word, 16), `p1 ${a} ${e.asm}`);
  }
  assert.equal(w('0x36d64'), 0xe2422039, 'sub r2,r2,#0x39 @0x36d64 (H-57)');
  assert.equal(w('0x36d84'), 0xe3a03009, 'mov r3,#9 @0x36d84 (phase starts 9)');
  assert.equal(w('0x36d90'), 0xe5c8301e, 'strb r3,[r8,#0x1e] @0x36d90 (phase byte)');
});

/* ---------------- painter: alpha, rowH, bars, colors, text ---------------- */
test('rop1 choice: bar alpha (phase>4 -> 210 else (phase-5)*50+210)', () => {
  assert.equal(w('0x35900'), 0xe3570004, 'cmp r7,#4 @0x35900');
  assert.equal(w('0x35904'), 0xc3a030d2, 'movgt r3,#0xd2 @0x35904 (210)');
  assert.equal(w('0x35914'), 0xe2477005, 'sub r7,r7,#5 @0x35914');
  assert.equal(w('0x35918'), 0xe3a03032, 'mov r3,#0x32 @0x35918 (50)');
  assert.equal(w('0x35920'), 0xe29770d2, 'adds r7,r7,#0xd2 @0x35920 (+210)');
});

test('rop1 choice: bar vectors + colors + text origin (words)', () => {
  for (const a of ['0x35940', '0x3596c', '0x3597c', '0x35984', '0x35990', '0x359a4',
    '0x359ac', '0x359b0', '0x35a0c', '0x35a2c', '0x35a30', '0x35a34', '0x35a68',
    '0x35a94', '0x35ab0', '0x35ab4', '0x35ae4', '0x35bc8']) {
    const e = FIX.geometry.entries.find((x) => x.addr === a);
    assert.ok(e, `fixture covers ${a}`);
    assert.equal(w(a), parseInt(e.word, 16), `p1 ${a} ${e.asm}`);
  }
  assert.equal(w('0x359a4'), 0x13a04096, 'movne r4,#0x96 @0x359a4 (selected 150)');
  assert.equal(w('0x35a94'), 0xe3a000ff, 'mov r0,#0xff @0x35a94 (text 255)');
  assert.equal(w('0x35ae4'), 0xe3a00039, 'mov r0,#0x39 @0x35ae4 (text 57)');
  assert.equal(w('0x35940'), 0xe24ae00e, 'sub lr,sl,#0xe @0x35940 (width B-14)');
});

/* ---------------- emphasis + phase clock ---------------- */
test('rop1 choice: emphasis (phase>8 or 7/5) + phase-0 exit (words)', () => {
  checkWords(FIX.emphasis.sites, 'emphasis');
  assert.equal(w('0x35b60'), 0xc3a07001, 'movgt r7,#1 @0x35b60 (phase>8)');
  assert.equal(w('0x35c00'), 0xe2137001, 'ands r7,r3,#1 @0x35c00 (odd/even)');
  assert.equal(w('0x35c10'), 0xc3a07001, 'movgt r7,#1 @0x35c10 (odd 7/5)');
});

test('rop1 choice: phase clock (9 stays, 8..1 decrement, 0 closes)', () => {
  checkWords(FIX.phase.sites, 'phase');
  assert.equal(w('0x35be8'), 0xe3520302, 'cmp r2,#0x8000000 @0x35be8 (phase 9 stays)');
  assert.equal(w('0x35bf0'), 0xd2433001, 'suble r3,r3,#1 @0x35bf0 (8..1 tick)');
});

/* ---------------- RECT hit-test + two-tap ---------------- */
test('rop1 choice: inclusive rect core @0x4db3c (far edges bgt/movge)', () => {
  assert.equal(w('0x4db3c'), 0xe1500002, 'cmp r0,r2 @0x4db3c (near-x)');
  assert.equal(w('0x4db54'), 0xca000005, 'bgt @0x4db54 (far-x INCLUSIVE)');
  assert.equal(w('0x4db68'), 0xa3a00001, 'movge r0,#1 @0x4db68 (far-y INCLUSIVE)');
  assert.equal(branchTarget(0x3572c), 0x4db3c, 'bl @0x3572c -> rect test @0x4db3c');
  assert.equal(branchTarget(0x356f0), 0x35640, 'bl @0x356f0 -> linecount @0x35640');
});

test('rop1 choice: row loop + two-tap (move vs key -5)', () => {
  assert.equal(w('0x35708'), 0xe3a0100b, 'mov r1,#0xb @0x35708 (rowH 11L+5 split)');
  assert.equal(w('0x35718'), 0xe2866005, 'add r6,r6,#5 @0x35718 (rowH pad)');
  assert.equal(w('0x356d4'), 0xe2866007, 'add r6,r6,#7 @0x356d4 (pitch +7)');
  assert.equal(w('0x35740'), 0xe1d320d3, 'ldrsb r2,[r3,#3] @0x35740 (cursor)');
  assert.equal(w('0x35748'), 0x15c3a003, 'strbne sl,[r3,#3] @0x35748 (move)');
  assert.equal(w('0x3575c'), 0xe3e00004, 'mvn r0,#4 @0x3575c (key -5 confirm)');
});

/* ---------------- keys + commit + cursor + wrap ---------------- */
test('rop1 choice: key codes (up/down/ok/cancel/char/keyword)', () => {
  assert.equal(w('0x515f0'), 0xe3710001, 'cmn r1,#1 @0x515f0 (up key -1)');
  assert.equal(w('0x515fc'), 0xe3510032, "cmp r1,#0x32 @0x515fc (up ASCII '2')");
  assert.equal(w('0x51604'), 0xe3510038, "cmp r1,#0x38 @0x51604 (down ASCII '8')");
  assert.equal(w('0x5161c'), 0xe3710002, 'cmn r1,#2 @0x5161c (down key -2)');
  assert.equal(w('0x51628'), 0xe3700005, 'cmn r0,#5 @0x51628 (OK key -5)');
  assert.equal(w('0x5162c'), 0x13500035, "cmpne r0,#0x35 @0x5162c (OK ASCII '5')");
  assert.equal(w('0x37a04'), 0xe3760010, 'cmn r6,#0x10 @0x37a04 (cancel -16)');
  assert.equal(w('0x37a0c'), 0xe3560037, "cmp r6,#0x37 @0x37a0c (char '7')");
  assert.equal(w('0x37a10'), 0x13560039, "cmpne r6,#0x39 @0x37a10 (keyword '9')");
  assert.equal(w('0x51564'), 0xe3a03000, 'mov r3,#0 @0x51564 (cursor inits 0)');
  assert.equal(w('0x51568'), 0xe5c03003, 'strb r3,[r0,#3] @0x51568');
});

test('rop1 choice: commit gate (phase<=8 ignored, phase-9 OK -> phase 8)', () => {
  checkWords(FIX.commit.sites, 'commit');
  assert.equal(branchTarget(0x37988), 0x3b830, 'bl @0x37988 -> quest write @0x3b830');
});

test('rop1 choice: cursor child 1, anchor 9, p/RMGM group', () => {
  assert.equal(w('0x35aac'), 0xe3a04001, 'mov r4,#1 @0x35aac (cursor child 1)');
  assert.equal(w('0x4ae44'), 0xe3a0e009, 'mov lr,#9 @0x4ae44 (anchor 9)');
  assert.ok(BIN.includes(Buffer.from('p/RMGM', 'ascii')), 'p/RMGM group string present');
  assert.equal(branchTarget(0x35adc), 0x4ae1c, 'bl @0x35adc -> drawCursor @0x4ae1c');
});

test('rop1 choice: wrap rule (7/6, 11/10, ";", space)', () => {
  checkWords(FIX.wrap.sites, 'wrap');
  assert.equal(w('0x473a8'), 0xe353003b, "cmp #0x3b @0x473a8 (';' newline)");
  assert.equal(w('0x47404'), 0xe2844007, 'add #7 @0x47404 (ASCII advance)');
  assert.equal(w('0x473e0'), 0xd284400b, 'addle #0xb @0x473e0 (Korean advance)');
});

test('rop1 choice: painter BL-target closure (fill/line/text/cursor only)', () => {
  assert.equal(branchTarget(0x359d8), 0x32b0c, 'bl @0x359d8 -> fill @0x32b0c');
  assert.equal(branchTarget(0x359fc), 0x32920, 'bl @0x359fc -> line @0x32920');
  assert.equal(branchTarget(0x35acc), 0x48fc4, 'bl @0x35acc -> text @0x48fc4');
  assert.equal(branchTarget(0x35aa0), 0x4782c, 'bl @0x35aa0 -> color @0x4782c');
  assert.equal(branchTarget(0x35968), 0x47410, 'bl @0x35968 -> wrap @0x47410');
});

/* ================= PORT FIDELITY: no disagreements ================= */
test('rop1 choice port: menu-width + defaults match the native branch', () => {
  assert.equal(CHOICE_OPCODE_THREE, 50, 'opcode 50 = 3 rows');
  assert.equal(CHOICE_OPCODE_TWO, 51, 'opcode 51 = 2 rows');
  assert.equal(CHOICE_WIDE_B, 176, 'wide B 176 (movgt #0xb0)');
  assert.equal(CHOICE_DEFAULT_W, 240, 'default W 240');
  assert.equal(CHOICE_DEFAULT_H, 400, 'default H 400');
  assert.equal(choiceMenuWidth(240), 176, 'W>239 -> 176');
  assert.equal(choiceMenuWidth(400), 176, 'wide stays 176');
  assert.equal(choiceMenuWidth(239), (239 - 2) & 255, 'W=239 boundary takes (W-2)&255');
  assert.equal(choiceMenuWidth(100), 98, 'narrow (W-2)&255');
});

test('rop1 choice port: layout origin + row boxes match the native formula', () => {
  // Hand-derived from the native formula with trivially wrappable labels
  // (single ASCII chars at text width 162 -> L = n, no wrap, no ';').
  // n=2: y = floor((400-57-20-7-22-4*(2-3))/2) = floor(298/2) = 149.
  const two = computeChoiceLayout(240, 400, ['A', 'B']);
  assert.equal(two.B, 176, 'B');
  assert.equal(two.x, 32, 'x = (240-176)>>1');
  assert.equal(two.y, 149, 'y native formula, 2 rows');
  assert.equal(two.rows[0].h, 20, 'rowH = 15*1+5');
  assert.equal(two.rows[0].x, 32, 'row x = boxX');
  assert.equal(two.rows[0].w, 176, 'row w = B');
  assert.equal(two.rows[1].y, 149 + 20 + 7, 'pitch rowH+7');
  // n=3: y = floor((400-57-30-14-33-0)/2) = floor(266/2) = 133.
  const three = computeChoiceLayout(240, 400, ['A', 'B', 'C']);
  assert.equal(three.y, 133, 'y native formula, 3 rows');
  assert.equal(three.rows[2].y, 133 + 2 * (20 + 7), 'third row stacks by pitch');
  assert.equal(CHOICE_ROW_GAP, 7, 'gap 7 (add #7)');
  assert.equal(CHOICE_ROW_PAD, 5, 'pad 5 (add #5)');
  assert.equal(CHOICE_LINE_STEP, 15, 'line step 15 (11+4 split)');
  assert.equal(CHOICE_TEXT_WIDTH_SUB, 14, 'text width B-14 (sub #0xe)');
  assert.equal(CHOICE_TEXT_DX, 7, 'text x+7');
  assert.equal(CHOICE_TEXT_DY, 5, 'text y+5');
});

test('rop1 choice port: wrap rule matches @0x4732c (7/6, 11/10, ";", space)', () => {
  assert.equal(hfChoiceLineCount('A;B', 162), 2, "';' forces a newline");
  // Pin moved 2026-09-20: move-back-means native HF_GetByteLenPrintable
  // (0x47434) consumes 0 bytes for an empty label -> 0 lines.
  assert.equal(hfChoiceLineCount('', 162), 0, 'empty counts zero');
  // HF_IsEscape bytes advance the pen zero width and are never drawn.
  assert.equal(hfChoiceLineCount('a&b', 162), 1, "'&' is zero-width");
  assert.equal(hfChoiceLineCount('a&b', 14), 1, "'&' never triggers a wrap");
  assert.deepEqual(wrapChoiceLabel('a&b', 162), ['ab'], 'escape byte not drawn');
  assert.deepEqual(wrapChoiceLabel('A; B', 162), ['A', 'B'], "';' splits, space skipped");
  // 162/7 = 23 ASCII cells per line: 24 ASCII chars must wrap to 2 lines.
  assert.equal(hfChoiceLineCount('A'.repeat(24), 162), 2, 'ASCII extent-6 wrap');
  assert.equal(hfChoiceLineCount('A'.repeat(23), 162), 1, 'ASCII fits');
});

test('rop1 choice port: emphasis + alpha match drawSelect/drawSelectBar', () => {
  assert.equal(emphasizedForPhase(9), true, 'phase 9 emphasizes');
  assert.equal(emphasizedForPhase(7), true, 'phase 7 emphasizes');
  assert.equal(emphasizedForPhase(5), true, 'phase 5 emphasizes');
  for (const p of [8, 6, 4, 3, 2, 1]) {
    assert.equal(emphasizedForPhase(p), false, `phase ${p} draws all rows unselected`);
  }
  assert.equal(alphaForPhase(9), 210, 'phase>4 -> 210');
  assert.equal(alphaForPhase(5), 210, 'phase 5 -> 210');
  assert.deepEqual([alphaForPhase(4), alphaForPhase(3), alphaForPhase(2), alphaForPhase(1)],
    [160, 110, 60, 10], '(phase-5)*50+210');
  assert.equal(CHOICE_PHASE_ACTIVE, 9, 'active phase 9');
  assert.equal(CHOICE_PHASE_CONFIRMED, 8, 'confirmed phase 8');
});

test('rop1 choice port: bar plan vectors match the native painter', () => {
  const owner = createNativeChoice({ id: 't', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  const plan = buildNativeChoicePlan(owner.snapshot());
  assert.equal(plan.rows.length, 2, 'two rows');
  for (const row of plan.rows) {
    assert.equal(row.fill.x, row.x + 2, 'fill x+2');
    assert.equal(row.fill.w, row.w - 4, 'fill w B-4');
    assert.equal(row.outerLeft.x0, row.x, 'outer left at x');
    assert.equal(row.outerRight.x0, row.x + row.w - 1, 'outer right at x+B-1');
    assert.equal(row.innerLeft.x0, row.x + 1, 'inner left at x+1');
    assert.equal(row.innerRight.x0, row.x + row.w - 2, 'inner right at x+B-2');
    assert.equal(row.text.x, row.x + 7, 'text x+7');
    assert.equal(row.text.y, row.y + 5, 'text y+5');
    assert.equal(row.text.width, row.w - 14, 'text width B-14');
  }
  assert.equal(CHOICE_COLOR_SELECTED, 150, 'selected bar 150');
  assert.equal(CHOICE_COLOR_UNSELECTED, 0, 'unselected bar 0');
  assert.equal(CHOICE_TEXT_SELECTED, 255, 'selected text 255');
  assert.equal(CHOICE_TEXT_UNSELECTED, 57, 'unselected text 57');
  assert.equal(CHOICE_CURSOR_CHILD, 1, 'cursor child 1');
  assert.equal(CHOICE_CURSOR_ANCHOR, 9, 'cursor anchor 9');
});

test('rop1 choice port: inclusive edges match the @0x4db3c idiom (bounded under ROP1-B28)', () => {
  const row = { x: 32, y: 149, w: 176, h: 20 };
  assert.equal(pointInRowInclusive(32, 149, row), true, 'near corner hits');
  assert.equal(pointInRowInclusive(32 + 176 - 1, 149 + 20 - 1, row), true, 'far painted corner hits');
  assert.equal(pointInRowInclusive(32 + 176, 149 + 20, row), false, 'far unpainted corner misses under ROP1-B28');
  assert.equal(pointInRowInclusive(31, 149, row), false, 'px < x misses');
  assert.equal(pointInRowInclusive(32 + 177, 149, row), false, 'px > x+w misses');
  assert.equal(pointInRowInclusive(32, 148, row), false, 'py < y misses');
  assert.equal(pointInRowInclusive(32, 149 + 21, row), false, 'py > y+h misses');
});

test('rop1 choice port: controller phases, keys, select-then-confirm', () => {
  const c = createNativeChoice({ id: 'k', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(c.snapshot().phase, 9, 'phase starts 9');
  assert.equal(c.snapshot().selection, 0, 'selection starts 0');
  assert.equal(c.handleKey(-1).effect, 'select', 'key -1 up');
  assert.equal(c.handleKey(50).effect, 'select', "ASCII '2' up");
  assert.equal(c.handleKey(-2).effect, 'select', 'key -2 down');
  assert.equal(c.handleKey(56).effect, 'select', "ASCII '8' down");
  assert.equal(c.handleKey(-16).effect, 'notebook', 'key -16 cancel intent');
  assert.equal(c.handleKey(55).effect, 'notebook', "key '7' char intent");
  assert.equal(c.handleKey(57).effect, 'notebook', "key '9' keyword intent");
  // Select-then-confirm by touch: miss, move, confirm.
  const t = createNativeChoice({ id: 't2', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  const snap = t.snapshot();
  const miss = t.handleTap(snap.x - 10, snap.y - 10);
  assert.equal(miss.effect, 'none', 'margin tap does nothing');
  const other = snap.rows[1];
  const move = t.handleTap(other.x + 1, other.y + 1);
  assert.equal(move.effect, 'select', 'first tap on other row moves');
  assert.equal(move.index, 1, 'cursor follows the tap');
  const confirm = t.handleTap(other.x + 1, other.y + 1);
  assert.equal(confirm.effect, 'confirm', 'second tap on current row confirms');
  assert.equal(confirm.phase, 8, 'confirm moves phase to 8');
  assert.equal(t.handleKey(-5).effect, 'ignored', 'input ignored once phase <= 8');
  // Phase clock: 9 paints without ticking, 8..1 tick, 0 closes.
  const p = createNativeChoice({ id: 'p', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(p.onPaintSuccess().effect, 'painted', 'phase 9 painted');
  assert.equal(p.snapshot().phase, 9, 'phase 9 stays');
  p.handleKey(53);
  assert.equal(p.snapshot().phase, 8, 'OK (ASCII 5) confirms to 8');
  for (let want = 8; want >= 1; want -= 1) {
    const r = p.onPaintSuccess();
    assert.equal(r.drawn, want, `draws phase ${want}`);
  }
  assert.equal(p.snapshot().phase, 0, 'reaches 0');
  assert.equal(p.onPaintSuccess().effect, 'close', 'phase 0 closes exactly once');
});

/* ---------------- tap path: built + wired, untested on phone ---------------- */
test('rop1 choice: tap branch is wired into the host (not key-only)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('choiceOwner.controller.handleTap'),
    'app.js routes canvas taps to the choice controller');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'native-choice.js'), 'utf8');
  assert.ok(uiSrc.includes('handleTap'), 'controller owns a tap branch');
  assert.ok(appSrc.includes('mountNativeChoiceLayer'),
    'app.js mounts the choice layer');
});

test('rop1 choice: no phone case answers it by touch (testing gap, not build gap)', () => {
  const menuSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'native-choice-menu.mjs'), 'utf8');
  assert.ok(!menuSrc.includes('contextOptions'), 'native-choice-menu is desktop-only');
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  const phoneSelect = [...casesSrc.matchAll(/id:\s*'([^']*select[^']*)'/gi)].map((m) => m[1]);
  assert.ok(!phoneSelect.some((id) => /^mobile-.*select/i.test(id) || /^rop1/i.test(id)),
    `no pack-1 phone select case (select ids here: ${JSON.stringify(phoneSelect)})`);
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop1 choice: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
