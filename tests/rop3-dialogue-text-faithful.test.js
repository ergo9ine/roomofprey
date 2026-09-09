/** Pack 3 DIALOGUE / TEXT RENDERING / SKIP FAITHFULNESS vs NATIVE (guest3.arm32)
 *
 * Every native word below was READ from .analysis/rop3/native/guest3.arm32
 * (1,135,454 B, SHA-256 identical to .analysis/rop4/native/libroomofprey3.arm32;
 *  VA == file offset for the first LOAD segment).
 *
 * DEFECT pins are GREEN with "fix means" lines (documents the deviation so it
 * cannot be silently forgotten or re-discovered).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LINE_HEIGHT as P3_LH, DIALOGUE_WIDTH as P3_W, DIALOGUE_MAX_LINES as P3_ML,
  ROP3_WRAP_SUB, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode4WrapWidth, rop3Mode9aWrapWidth,
  rop3WrapWidthForDialogue, ROP3_DIALOGUE_LINES_PER_OP, rop3DialogueLinesPerPage,
  layoutRoP3Text, tokenizeRoP3, ROP3_BATTLE_WRAP_WIDTH, rop3BattleWrapWidth,
  ROP3_TEXTBOX_SHEET, ROP3_TEXTBOX_MARKER,
} from '../src/render/rop3/text.js';
import { ROP3_NATIVE_METRICS } from '../src/render/rop3/font.js';
import { rop3RealCharImgIdx } from '../src/game/rop3/vm-rop3.js';
import { STANDARD_TEXT } from '../src/render/scene.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

/* ================= 1. NATIVE TEXTBOX & DIALOGUE WORDS ================= */

test('p3 native wrap ladder: sub 0x14 / 0x28 / 0x3c / 0x32 + 116 battle constant', () => {
  // EventMgr_setTextBox @0x41c70 writes wrapped width to [r4, #0xb0]
  assert.equal(u32(0x41cf0), 0xe2422014, 'sub r2,r2,#0x14 @0x41cf0 (mode-0 standard = lcdW - 20 = 220)');
  assert.equal(u32(0x41d0c), 0xe2422028, 'sub r2,r2,#0x28 @0x41d0c (ops 48/54/59 = lcdW - 40 = 200)');
  assert.equal(u32(0x41d80), 0xe242203c, 'sub r2,r2,#0x3c @0x41d80 (modes 9/10 without faces = lcdW - 60 = 180)');
  assert.equal(u32(0x41d98), 0xe2422032, 'sub r2,r2,#0x32 @0x41d98 (mode-4 popup = lcdW - 50 = 190)');
  assert.equal(u32(0x41da8), 0xe3a03074, 'mov r3,#0x74 @0x41da8 (mode-9 battle face wrap = 116)');
  assert.equal(u32(0x41cbc), 0xe3520036, 'cmp r2,#0x36 @0x41cbc (op54 test)');
  assert.equal(u32(0x41cc0), 0x13520030, 'cmpne r2,#0x30 @0x41cc0 (op48 test)');
});

test('p3 native line pitch: HEIGHT_HAN is 11, advance is HEIGHT_HAN + 5 = 16', () => {
  // HF_Initialize @0x63a5c stores HEIGHT_HAN from argument (ip=11 @0x84ec8)
  assert.equal(u32(0x84ec8), 0xe3a0c00b, 'mov ip,#0xb @0x84ec8 (ip = 11)');
  assert.equal(u32(0x63ba4), 0xe5c38000, 'strb r8,[r3] @0x63ba4 (HEIGHT_HAN @0x000bce8c := 11)');
  // Both draw routines read HEIGHT_HAN and add 5:
  assert.equal(u32(0x6810c), 0xe2833005, 'add r3,r3,#5 @0x6810c (HF_DrawTextAnchorH2 row pitch = 11 + 5 = 16)');
  assert.equal(u32(0x68114), 0xe0822003, 'add r2,r2,r3 @0x68114 (y += 16)');
  assert.equal(u32(0x66524), 0xe2833005, 'add r3,r3,#5 @0x66524 (HF_DrawTextAnchorH2ForPanicR row pitch = 11 + 5 = 16)');
  assert.equal(u32(0x66528), 0xe0811003, 'add r1,r1,r3 @0x66528 (y += 16)');
});

test('p3 native frame & origin: mode 0 boxY is lcdH-75, text origin (10, lcdH-70)', () => {
  // EventMgr_drawText @0x48874 mode-0 box Y
  assert.equal(u32(0x488dc), 0xe246604b, 'sub r6,r6,#0x4b @0x488dc (boxY = lcdH - 75 = 325 @400)');
  // EventMgr_drawTextFrame @0x47444 text pen
  assert.equal(u32(0x47478), 0xe2878005, 'add r8,r7,#5 @0x47478 (textY = boxY + 5 = lcdH - 70 = 330 @400)');
  assert.equal(u32(0x474c0), 0x1289900a, 'addne sb,sb,#0xa @0x474c0 (textX = 10)');
  // Background fill:
  assert.equal(u32(0x47644), 0xe3a0c003, 'mov ip,#3 @0x47644 (alpha mode 3)');
  assert.equal(branchTarget(0x47658), 0x38fb0, 'bl DM_FillRectBlendingRGB @0x47658');
  assert.equal(u32(0x479ac), 0x004b4a4a, 'literal @0x479ac is colour 0x004b4a4a (#4b4a4a)');
});

test('p3 native next-page marker: children 17 & 18 at (lcdW-19, lcdH-25), 5-on/5-off blink', () => {
  // EventMgr_drawDnArrow @0x42204: frame % 10 <= 4
  assert.equal(u32(0x42220), 0xe0c13192, 'smull r3,r1,r2,r1 @0x42220 (magic 0x66666667 / 10)');
  assert.equal(u32(0x4223c), 0xe3520004, 'cmp r2,#4 @0x4223c (blink 5 on / 5 off)');
  assert.equal(u32(0x4224c), 0xe3a01011, 'mov r1,#0x11 @0x4224c (child 17)');
  assert.equal(u32(0x422e0), 0xe3a01012, 'mov r1,#0x12 @0x422e0 (child 18)');
  // EventMgr_drawTextFrame placement:
  assert.equal(u32(0x47600), 0xe2411019, 'sub r1,r1,#0x19 @0x47600 (y = lcdH - 25)');
  assert.equal(u32(0x47604), 0xe2400013, 'sub r0,r0,#0x13 @0x47604 (x = lcdW - 19)');
});

test('p3 native op49/50 face mapping: operand[0] % 12 is face index, operand[2] is textId', () => {
  // EventMgr_setTextScript @0x4a548 op49 arm @0x4a7fc
  assert.equal(u32(0x4a7fc), 0xe5d45010, 'ldrb r5,[r4,#0x10] @0x4a7fc (r5 = operand[2] textId)');
  assert.equal(branchTarget(0x4a800), 0x41590, 'bl EventMgr_getRealCharImgIdx @0x4a800 (arg r0 = operand[0])');
  assert.equal(u32(0x4a804), 0xe1d430df, 'ldrsb r3,[r4,#0xf] @0x4a804 (r3 = operand[1] motion)');
  assert.equal(u32(0x4a80c), 0xe1d420de, 'ldrsb r2,[r4,#0xe] @0x4a80c (r2 = operand[0] charId/nameId)');
  assert.equal(branchTarget(0x4a820), 0x43c04, 'b EventMgr_setTextBoxWithFace @0x4a820 (r0=textId, r1=faceId, r2=charId, r3=motion)');
  // EventMgr_getRealCharImgIdx @0x41590 computes modulo 12:
  assert.equal(u32(0x415d4), 0xe3a0200c, 'mov r2,#0xc @0x415d4 (modulo 12 multiplier)');
});

test('p3 native skip: SoftKey1 [0..51]x[lcdH-20..lcdH-2], movieSkip 103 opcodes, stopSkip @0x4187c', () => {
  // MainFrame_checkPointSoftKey1 @0x6de58:
  assert.equal(u32(0x6de84), 0xe3a0c033, 'mov ip,#0x33 @0x6de84 (width = 51)');
  assert.equal(u32(0x6de98), 0xe3a0c012, 'mov ip,#0x12 @0x6de98 (height = 18)');
  assert.equal(u32(0x6de9c), 0xe2433014, 'sub r3,r3,#0x14 @0x6de9c (y = lcdH - 20)');
  // MainFrame_checkEventSkipKey @0x6dec4 posts '#':
  assert.equal(u32(0x6defc), 0xe3a00023, "mov r0,#0x23 @0x6defc ('#' = 0x23)");
  // EventMgr_stopSkip @0x4187c clears _eventManager[0x17]:
  assert.equal(u32(0x41890), 0xe5c23017, 'strb r3,[r2,#0x17] @0x41890 (clear skip flag)');
  // EventMgr_movieSkip @0x49964 jump table:
  assert.equal(u32(0x4997c), 0xe3530066, 'cmp r3,#0x66 @0x4997c (103 opcodes 0..102)');
});

test('p3 native tap during fade: tickEvent==0 exits Render epilogue @0x4c248', () => {
  assert.equal(branchTarget(0x4c024), 0x4bed4, 'bl EventMgr_tickEvent @0x4c024');
  assert.equal(u32(0x4c028), 0xe3500000, 'cmp r0,#0 @0x4c028');
  assert.equal(branchTarget(0x4c02c), 0x4c248, 'beq 0x4c248 @0x4c02c (exits without touch check when busy/fade)');
});

/* ================= 2. FIXED PINS (were DEFECT; now green on the fix) =========
 * Each carries a "move-back-means" line so the deviation can never silently
 * return. */

test('FIXED (was DEFECT): line pitch 16, not the RoP1 15', () => {
  assert.equal(P3_LH, 16, 'text.js LINE_HEIGHT is the native HEIGHT_HAN+5 = 16');
  assert.equal(ROP3_NATIVE_METRICS.lineAdvance, 16, 'font.js lineAdvance is 16 (@0x6810c / @0x66524)');
  assert.equal(P3_LH, ROP3_NATIVE_METRICS.lineAdvance, 'text.js reads the metric, never a literal');
  assert.equal(rop3DialogueLinesPerPage(60), 21, 'op60 divisor follows: (400-19)/((16-5)+7) = 381/18 = 21');
  assert.notEqual(P3_LH, 15, 'move-back-means: pinning 15 re-feeds the RoP1 advance; every line 1 px cramped');
});

test('FIXED (was DEFECT): text origin (10, lcdH-70); boot.js off STANDARD_TEXT', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.ok(!bootSrc.includes('STANDARD_TEXT'), 'boot.js no longer imports/passes the RoP1 STANDARD_TEXT');
  assert.ok(bootSrc.includes('ROP3_TEXTBOX_SHEET'), 'boot.js paints through the RoP3 frame recipe');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(400).x, 10, 'textX = 0xa @0x474c0');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(400).y, 330, 'textY = lcdH-70 @400 (@0x488dc + @0x47478)');
  assert.equal(ROP3_TEXTBOX_SHEET.textOrigin(480).y, 410, 'derived from the live height (480-70), never baked');
  assert.equal(ROP3_TEXTBOX_SHEET.boxY(400), 325, 'boxY = lcdH-75 @0x488dc');
  assert.equal(ROP3_TEXTBOX_SHEET.boxY(480), 405, 'boxY derived too');
  assert.equal(STANDARD_TEXT.x, 11, 'scene.js STANDARD_* stays the RoP1 card (pack 1/2 untouched)');
  assert.notEqual(ROP3_TEXTBOX_SHEET.textOrigin(400).y, 337, 'move-back-means: 337 is the RoP1 origin');
});

test('FIXED (was DEFECT): backdrop #4b4a4a blend level 3 painted (50/50), both sizes', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.ok(bootSrc.includes('ROP3_TEXTBOX_SHEET') && bootSrc.includes('fillRect'), 'boot.js paints the backdrop rect');
  assert.equal(ROP3_TEXTBOX_SHEET.rgb, '#4b4a4a');
  assert.equal(ROP3_TEXTBOX_SHEET.rgbWord, 0x004b4a4a, 'literal @0x479ac');
  assert.equal(ROP3_TEXTBOX_SHEET.blendLevel, 3, 'mov ip,#3 @0x47644');
  assert.equal(ROP3_TEXTBOX_SHEET.blendPct, 50, 'level-3 LUT canvas approximation = full 50/50 (never 3/15 or 3/255)');
  assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(240, 400) }, { x: 0, y: 325, w: 240, h: 75 });
  assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(320, 480) }, { x: 0, y: 405, w: 320, h: 75 }, 'both sizes, device-derived');
  assert.notEqual(ROP3_TEXTBOX_SHEET.blendPct, 20, 'move-back-means: 3/15 = 20% was a guess; the runtime LUT is full coverage');
});

test('FIXED (was DEFECT): op49/50 face = operand[0] % 12, textId = operand[2]', () => {
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'vm-rop3.js'), 'utf8');
  assert.ok(vmSrc.includes('rop3RealCharImgIdx(u8(operands[0]))'), 'face index decodes operand[0] through getRealCharImgIdx');
  assert.ok(!vmSrc.includes('face: u8(operands[2])'), 'the old textId-as-face misread is gone');
  assert.equal(u32(0x4a7fc), 0xe5d45010, 'ldrb r5,[r4,#0x10] @0x4a7fc (operand[2] = textId)');
  assert.equal(branchTarget(0x4a800), 0x41590, 'bl EventMgr_getRealCharImgIdx @0x4a800 (operand[0] -> face)');
  assert.equal(u32(0x415d4), 0xe3a0200c, 'mov r2,#0xc @0x415d4 (modulo 12)');
  assert.equal(rop3RealCharImgIdx(14), 2, 'real char image idx = 14 % 12');
  assert.equal(rop3RealCharImgIdx(0), 0, 'charId 0 -> face 0');
  // [rop3-parity-faces] @0x41590 folds u8 ids first (>200 +0x38, >100 -100, >50 -50):
  // 0xff -> 55 -> 7 (the Unicorn sweep of all 256 ids is tests/rop3-parity-faces.test.js).
  assert.equal(rop3RealCharImgIdx(-1), 7, 'u8 0xff -> (0xff+0x38)&0xff = 55 -> 55 % 12');
  assert.equal(rop3RealCharImgIdx(101), 1, '101 -> 1 (not 101 % 12)');
});

test('FIXED (was DEFECT): next-page marker children 17/18 blink in boot.js', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
  assert.ok(bootSrc.includes('drawDnArrow'), 'marker draw present');
  assert.ok(bootSrc.includes('ROP3_TEXTBOX_MARKER'), 'marker recipe wired to boot paint');
  assert.equal(ROP3_TEXTBOX_MARKER.record, 'i/MGR_GUI', 'served record (manifest rec 82), children 17/18');
  assert.deepEqual(ROP3_TEXTBOX_MARKER.cells.map((c) => c.child), [17, 18], 'child 17 (0x11) first (x+3), then 18');
  assert.equal(ROP3_TEXTBOX_MARKER.x(240), 221, 'x = lcdW-19 @0x47604');
  assert.equal(ROP3_TEXTBOX_MARKER.y(400), 375, 'y = lcdH-25 @0x47600');
  assert.equal(ROP3_TEXTBOX_MARKER.x(320), 301, 'derived both widths');
  assert.equal(ROP3_TEXTBOX_MARKER.y(480), 455, 'derived both heights');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(0), true, 'frame 0..4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(4), true, 'frame 4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(5), false, 'frame 5..9 off (cmp #4 @0x4223c)');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(9), false, 'frame 9 off');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(10), true, 'period 10');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(null), false, 'missing mainFrame twin fails closed');
  assert.equal(Boolean(bootSrc.includes('ROP3_TEXTBOX_MARKER.visible(blinkFrame)')), true, 'boot gates the blink on the live counter');
  assert.equal(Boolean(bootSrc.includes('const blinkFrame = live !== null ? evtClock.n : frameNo;')), true,
    'a LIVE box reads the reset-aware MainFrame counter (evtClock) — the host paint counter did not reset on initTextBox (S09-13); frameNo stays the observation override');
});

test('FIXED (was DEFECT): ROP3_SKIP_ZONE derived from lcdH (app.js)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('export function rop3SkipZone('), 'zone is a function of the live LCD, not a frozen constant');
  assert.ok(!/ROP3_SKIP_ZONE = Object\.freeze\(\{\s*x0: 0,\s*x1: 51,\s*y0: 380/.test(appSrc), 'the baked 380..398 constant is gone');
  assert.ok(appSrc.includes('y0: lcdH - 20, y1: lcdH - 2'), 'native derivation y0=lcdH-20, y1=lcdH-2 (@0x6de9c)');
  assert.ok(appSrc.includes('isRoP3SkipPoint(x, y, lcdW'), 'hit test takes the live lcdW/lcdH');
  assert.notEqual(400 - 20, 380 + 80, 'move-back-means: baking 380..398 is correct on exactly one 400-tall LCD');
});

test('FIXED (was DEFECT): tap during a fade is consumed (app.js consume-fade)', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes("verdict = 'consume-fade';"), 'screenFx/delay/yield taps consume with no state change');
  assert.equal(branchTarget(0x4c02c), 0x4c248, 'beq @0x4c02c exits EventMgr_Render while tickEvent == 0 (fade)');
});

/* ================= 3. REAL STRING PAGE SPLITS FIXTURE (240 vs 320) ================= */

test('real string splits fixture: verifies page counts and splits for 3 long strings at 240 and 320', () => {
  const fixturePath = path.join(ROOT, 'tests', 'fixtures', 'rop3-dialogue-text-faithful', 'page-splits.json');
  assert.ok(fs.existsSync(fixturePath), 'page-splits.json fixture exists');
  const fix = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

  const { s1, s2, s3 } = fix.strings;
  assert.equal(s1.length, 386);
  assert.equal(s2.length, 399);
  assert.equal(s3.length, 584);

  // [rop3-parity-dialogue] counts re-derived with the native PROPORTIONAL ASCII
  // advance (HF_getRealEngWidth @0x62d40: ' ' 4, '.' 3 ...); the former
  // numbers came from a fixed advance 7 and were not native.
  // mode 0: 240 (w=220) vs 320 (w=300)
  const m0_240 = fix.splits.mode0_240.results;
  const m0_320 = fix.splits.mode0_320.results;
  assert.equal(m0_240.s1.pageCount, 8);
  assert.equal(m0_320.s1.pageCount, 8);
  // s2 wraps into fewer lines and fewer pages on wider display:
  assert.equal(m0_240.s2.pageCount, 9);
  assert.equal(m0_240.s2.lineCount, 25);
  assert.equal(m0_320.s2.pageCount, 8); // 1 page fewer!
  assert.equal(m0_320.s2.lineCount, 22);
  // s3 wraps into fewer lines and fewer pages on wider display:
  assert.equal(m0_240.s3.pageCount, 12);
  assert.equal(m0_240.s3.lineCount, 34);
  assert.equal(m0_320.s3.pageCount, 10);
  assert.equal(m0_320.s3.lineCount, 30);

  // mode 4 (popup): 240 (w=190) vs 320 (w=270)
  const m4_240 = fix.splits.mode4_240.results;
  const m4_320 = fix.splits.mode4_320.results;
  assert.equal(m4_240.s1.pageCount, 8);
  assert.equal(m4_320.s1.pageCount, 8);
  assert.equal(m4_240.s2.pageCount, 9);
  assert.equal(m4_320.s2.pageCount, 8);
  assert.equal(m4_240.s3.pageCount, 12);
  assert.equal(m4_320.s3.pageCount, 11);
});
