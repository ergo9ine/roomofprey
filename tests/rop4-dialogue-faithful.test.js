/** Pack-4 dialogue faithfulness vs the NATIVE (libroomofprey4.arm32).
 *
 *  Every native word below was READ from the shipped guest binary
 *  `.analysis/rop4/native/libroomofprey4.arm32` (ELF; first LOAD off==vaddr==0,
 *  so VA == file offset for every address below, same convention as
 *  tests/packs23-dialogue-faithful.test.js).
 *
 *  WHAT IS NEW HERE vs the committed suites (read, never edited):
 *  - tests/rop4-dialogue.test.js pins markup/measure/paging COUNTS and names
 *    lineHeight/boxRect/barRects UNKNOWN. It never reads DrawTextFrame,
 *    DrawText, DrawSDKString or the tap-advance immediates. Every placement /
 *    wrap / paging word below is NEW.
 *  - tests/rop4-mobiledialogue.test.js proves parks/captions by touch. It
 *    never compares a placement or wrap value to the native. Those are NEW.
 *  - .analysis/rop4/spec-content/portraits.md proves DrawTextFrame issues
 *    zero image loads. The zero-load BL-target closure is re-pinned here
 *    (NEW as executable assertions); the placement/wrap/paging words are NEW.
 *  - tests/rop1-dialogue-faithful.test.js / packs23-dialogue-faithful are
 *    models only (pack-1 verdict: faithful; packs 2/3: five defects).
 *
 *  VERDICT (disagreements first; DIFF-1/2/3 FIXED, pins rewritten forward):
 *  - DIFF-1 WRAP FIXED: native wraps at a width parameter; the display-W path feeds
 *    raw display W (400 at 400x240, NO margin subtraction @0x7d90c) while the
 *    one-shot path feeds a struct pointer (effectively never wraps). The port
 *    now breaks `;`-lines at a LIVE width (wrap check @0x7ca2c shape, single
 *    path, NO ladder) read per paint/tap — the 28 corpus lines that exceed
 *    400px grounded (max 840px) wrap instead of overflowing. No width is
 *    baked: callers without a live size keep the legacy no-wrap shape.
 *  - DIFF-2 PLACEMENT FIXED (arms pure, paint multi-line; absolute y still
 *    host fallback): the per-mode y arms live as separate pure functions
 *    (default D+4+D+8-0x27 @0x843b4; mode-1 D+12+5 @0x843dc;
 *    modes-3/5/6/7 D+16+D+12-0x39 @0x84324; mode-8 mvn-16 scaled @0x84374 +
 *    -0x13 @0x84388; mode-9 D+4+(D+8>>1) @0x844b4; mode-4 same -0x1d
 *    @0x844e0; mode-2 count-clamped-5 @0x84450/54 pitch-11 @0x84460), and the
 *    paint cites those addresses, paints every wrapped line at body pitch 21
 *    (@0x84108) with the 60-char slice gone. The op->mode mapping is still
 *    unsourced, so paint selects no arm and stays bottom-anchored (failed
 *    closed, not guessed).
 *  - DIFF-3 BOX FIXED: the port fills the DrawTextBackGround @0x8450c box at
 *    live size with the pinned 0x2a insets (@0x84664/74). Verticals hug the
 *    text block and the fill is opaque black (pack-4 black 0x0000 is OPAQUE);
 *    both are labelled host fallbacks — only the insets are native words.
 *  - PAGING MATCHES beyond page 0 (unlike pack 3's dismiss-all): native one
 *    tap consumes one pause-delimited stage (two-phase complete @0x85914-1c
 *    then advance @0x85920-50 via SetCurLineLength @0x848c4, bl @0x85940);
 *    the port turns one pause-page per tap and advances only on the last
 *    (app.js L17697-17728). Mechanism note (not a defect): the port is
 *    single-phase — it paints full text instantly, so the native
 *    complete-phase is vacuous.
 *  - IMAGES MATCH in both directions: DrawTextFrame issues zero image loads
 *    (12-target BL closure pinned below; image path SP_LoadSpriteImg
 *    @0xcaa10 -> LoadGbmMerger @0x9ea64 never called) and the port draws no
 *    portrait/frame art in dialogue (declared fallback-system-font paint).
 *
 *  REFUSED (would be guessing): which DrawText mode (1..9) each dialogue op
 *  selects (op->mode mapping unaudited); absolute box/text pixels (display
 *  struct at [D+#0x98] layout undecoded); line pitch of the dialogue body
 *  (0x15 @0x84108 and 0xb @0x84460 read, role by address only); which of the
 *  two width paths a given corpus string takes.
 *
 *  Owns: this file + tests/fixtures/rop4-dialogue-faithful/. No image is
 *  ever opened: instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { layoutRoP4Dialogue } from '../src/render/rop4/dialogue.js';
import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import {
  wrapRoP4TextToWidth,
  layoutRoP4CaptionLines,
  rop4DialogueTextY,
  rop4DialogueMode2Rows,
  rop4DialogueBoxInset,
  ROP4_DIALOGUE_BODY_PITCH,
  ROP4_DIALOGUE_MODE2_PITCH,
  ROP4_DIALOGUE_MODE2_MAXLINES,
  ROP4_DIALOGUE_BG_INSET,
} from '../src/render/rop4/dialogue.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const DIALOGUE_SRC = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'dialogue.js'), 'utf8');

function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  assert.ok(((word >>> 25) & 0x7) === 0x5, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ============ DrawTextFrame @0x83e40: entry, signature, sole caller ============ */

test('p4 native text frame: DrawTextFrame @0x83e40 entry + stack-byte signature', () => {
  assert.equal(u32(0x83e40), 0xe92d4ff0, 'push {r4-r11,lr} @0x83e40');
  assert.equal(u32(0x83e48), 0xe5ddc058, 'ldrb ip,[sp,#0x58] @0x83e48 (5th arg byte)');
  assert.equal(u32(0x83e4c), 0xe59f5444, 'ldr r5,[pc,#0x444] @0x83e4c (global struct base)');
  assert.equal(u32(0x83e58), 0xe08f5005, 'add r5,pc,r5 @0x83e58');
});

test('p4 native text frame: sole caller is DrawText @0x8435c', () => {
  assert.equal(u32(0x8435c), 0xebfffeb7, 'bl DrawTextFrame @0x8435c');
  assert.equal(branchTarget(0x8435c), 0x83e40, 'bl @0x8435c -> DrawTextFrame');
  assert.equal(u32(0x84354), 0xe3a02000, 'mov r2,#0 @0x84354 (DrawText always passes r2=0)');
});

/* ============ zero image loads across @0x83e40..@0x84360 ============ */

test('p4 native text frame: external BL closure has no image loader', () => {
  // Pin the draw-call words (read, not inferred).
  assert.equal(u32(0x83fb0), 0xebffe513, 'bl @0x83fb0 -> text path A');
  assert.equal(branchTarget(0x83fb0), 0x7d404, 'bl @0x83fb0 -> 0x7d404');
  assert.equal(u32(0x840cc), 0xebffe606, 'bl @0x840cc -> text path B (line 1)');
  assert.equal(branchTarget(0x840cc), 0x7d8ec, 'bl @0x840cc -> 0x7d8ec');
  assert.equal(u32(0x84138), 0xebffe5eb, 'bl @0x84138 -> text path B (line 2)');
  assert.equal(branchTarget(0x84138), 0x7d8ec, 'bl @0x84138 -> 0x7d8ec');
  // Full external-target closure over the frame path (B and BL decoded;
  // intra-function branch targets excluded by range): no image loader.
  const tgts = new Set();
  for (let off = 0x83e40; off < 0x84360; off += 4) {
    const w = u32(off);
    if ((w >>> 28) !== 0xe) continue;
    if (((w >>> 25) & 0x7) !== 0x5) continue;
    let imm = (w & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (off + 8 + imm) >>> 0;
    if (t < 0x83e40 || t >= 0x84360) tgts.add(t);
  }
  const IMAGE_LOADERS = [0x9ea64, 0xcaa10, 0xcaa2c, 0xcb014, 0x9e63c];
  for (const loader of IMAGE_LOADERS) {
    assert.ok(!tgts.has(loader), `image loader @${loader.toString(16)} not called from the frame path`);
  }
  for (const callee of [0x49274, 0x492b0, 0x7bd94, 0x7bffc, 0x7c068, 0x7d404, 0x7d8ec, 0x7e6c4, 0x7ee5c, 0x83c10, 0x97c1c, 0xa00c8]) {
    assert.ok(tgts.has(callee), `frame path calls @${callee.toString(16)}`);
  }
});

test('p4 dialogue images: port draws no portrait/frame art (matches native)', () => {
  // [p4-H2 move-back] the old pin demanded the report carry the exact
  // `text: 'fallback-system-font ...'` literal. The paint now walks the
  // native metrics grid (per-glyph advance @0x7bd2c/@0x7bf9c, markup ink
  // @0x7bd34, pitch @0x84108) through `nativefont.js`, so the report
  // declares `ROP4_NATIVE_FONT_STATUS` instead — which still states the
  // load-bearing truth this test protects: the MXFont FACE is unresolved
  // and the paint composites NO portrait/frame art (the assertions below
  // on the paint body are untouched).
  assert.ok(BOOT_SRC.includes('ROP4_NATIVE_FONT_STATUS'),
    'port paint report declares the native-metrics host-face text status (no native art)');
  assert.ok(BOOT_SRC.includes("from '../../render/rop4/nativefont.js'"),
    'the native-metrics walker is the wired text path');
  const paintStart = BOOT_SRC.indexOf('async function paintSceneFrame');
  const paintEnd = BOOT_SRC.indexOf('paintSceneFrame,', paintStart);
  const paintBody = BOOT_SRC.slice(paintStart, paintEnd);
  assert.ok(!/portrait|frame art|drawImage/.test(paintBody), 'dialogue paint draws no portrait/frame art');
});

/* ============ DrawText @0x842a0: mode jump table (PC+8 rule) ============ */

test('p4 native DrawText @0x842a0: mode dispatch sub#1/cmp#8/addls', () => {
  assert.equal(u32(0x842a0), 0xe92d40f0, 'push {r4-r6,lr} @0x842a0');
  assert.equal(u32(0x842d8), 0xe2433001, 'sub r3,r3,#1 @0x842d8 (mode-1 index)');
  assert.equal(u32(0x842dc), 0xe3530008, 'cmp r3,#8 @0x842dc');
  assert.equal(u32(0x842e0), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x842e0');
  // addls+4 slot is the out-of-range DEFAULT, not case 0 (ARM trap note).
  assert.equal(branchTarget(0x842e4), 0x8439c, 'DEFAULT -> @0x8439c (mode 0 / >9)');
  assert.equal(branchTarget(0x842e8), 0x843c4, 'case 0 (mode 1) -> @0x843c4');
  assert.equal(branchTarget(0x842ec), 0x84408, 'case 1 (mode 2) -> @0x84408');
  assert.equal(branchTarget(0x842f0), 0x8430c, 'case 2 (mode 3) -> @0x8430c');
  assert.equal(branchTarget(0x842f8), 0x8430c, 'case 4 (mode 5) -> @0x8430c');
  assert.equal(branchTarget(0x842fc), 0x8430c, 'case 5 (mode 6) -> @0x8430c');
  assert.equal(branchTarget(0x84300), 0x8430c, 'case 6 (mode 7) -> @0x8430c');
  assert.equal(branchTarget(0x84304), 0x84368, 'case 7 (mode 8) -> @0x84368');
  assert.equal(branchTarget(0x84308), 0x844a0, 'case 8 (mode 9) -> @0x844a0');
  // So: modes 3/5/6/7 share @0x8430c; 1->@0x843c4; 2->@0x84408; 4->@0x844c4; 8->@0x84368; 9->@0x844a0.
});

/* ============ per-arm y formulas (IMMEDIATE vs CONSTANT-RAM vs DEVICE) ============ */

test('p4 native DrawText arms: y immediates with addresses', () => {
  assert.equal(u32(0x84324), 0xe2444039, 'sub r4,r4,#0x27 @0x84324 (modes 3/5/6/7: D+16+D+12-39)');
  assert.equal(u32(0x84374), 0xe3e0400f, 'mvn r4,#0xf @0x84374 (mode 8: factor -16)');
  assert.equal(u32(0x84388), 0xe2433013, 'sub r3,r3,#0x13 @0x84388 (mode 8: D+12+D+16-19)');
  assert.equal(u32(0x843b4), 0xe2444027, 'sub r4,r4,#0x27 @0x843b4 (default: D+4+D+8-39)');
  assert.equal(u32(0x843d0), 0xe352004e, 'cmp r2,#0x4e @0x843d0 (mode-1 selector)');
  assert.equal(u32(0x843dc), 0xe2844005, 'add r4,r4,#5 @0x843dc (mode 1: D+12+5)');
  assert.equal(u32(0x84450), 0xe3530005, 'cmp r3,#5 @0x84450 (mode-2 count clamp)');
  assert.equal(u32(0x84454), 0xa3a03005, 'movge r3,#5 @0x84454 (clamp to 5)');
  assert.equal(u32(0x84460), 0xe3a0400b, 'mov r4,#0xb @0x84460 (mode-2 pitch 11)');
  assert.equal(u32(0x844e0), 0xe244401d, 'sub r4,r4,#0x1d @0x844e0 (mode 4: D+4+(D+8>>1)-29)');
  assert.equal(u32(0x8422c), 0xe247705a, 'sub r7,r7,#0x5a @0x8422c (mode-9 pre: -90)');
  assert.equal(u32(0x84020), 0xe2477016, 'sub r7,r7,#0x16 @0x84020 (mode-2/6 fast path: -22)');
  assert.equal(u32(0x84208), 0xe287785a, 'add r7,r7,#0x5a0000 @0x84208 (mode-4 pre: +0x5a halfword)');
  // Display-size inputs are DEVICE-DERIVED (getGraphics @0x97c1c), never immediates.
  assert.equal(branchTarget(0x83fe4), 0x97c1c, 'bl @0x83fe4 -> getGraphics');
  assert.equal(branchTarget(0x84240), 0x97c1c, 'bl @0x84240 -> getGraphics');
  assert.equal(branchTarget(0x84414), 0x97c1c, 'bl @0x84414 -> getGraphics');
});

test('p4 native frame: body line pitch 21 @0x84108', () => {
  assert.equal(u32(0x84108), 0xe2899015, 'add sb,sb,#0x15 @0x84108 (second body line = y+21)');
});

test('p4 native text background: DrawTextBackGround @0x8450c with 0x2a insets', () => {
  assert.equal(u32(0x8450c), 0xe92d47f0, 'push @0x8450c (DrawTextBackGround entry)');
  assert.equal(u32(0x84664), 0xe28e202a, 'add r2,lr,#0x2a @0x84664 (bg +42)');
  assert.equal(u32(0x84674), 0xe24cc02a, 'sub ip,ip,#0x2a @0x84674 (bg -42)');
  assert.equal(u32(0x84548), 0xe243303f, 'sub r3,r3,#0x3f @0x84548 (op dispatch base 63)');
  assert.equal(u32(0x8454c), 0xe353002c, 'cmp r3,#0x2c @0x8454c (ops 63..107 range)');
  assert.equal(u32(0x84550), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x84550 (bg jump table)');
});

/* ============ wrap: single value per path, NO ladder ============ */

test('p4 native wrap check: single width-vs-x site @0x7ca20-30', () => {
  assert.equal(u32(0x7ca20), 0xe59dc034, 'ldr ip,[sp,#0x34] @0x7ca20 (width param)');
  assert.equal(u32(0x7ca2c), 0xe15c0003, 'cmp ip,r3 @0x7ca2c (width vs x+advance)');
  assert.equal(u32(0x7ca30), 0xaa00005e, 'bge @0x7ca30 -> @0x7cbb0 (fits: stay on line)');
  assert.equal(0x7ca30 + 8 + 0x5e * 4, 0x7cbb0, 'bge target resolves to @0x7cbb0');
});

test('p4 native wrap width: display-W path feeds RAW display W (no subtraction, no ladder)', () => {
  assert.equal(u32(0x7d904), 0xeb0068c4, 'bl getGraphics @0x7d904 (inside 0x7d8ec)');
  assert.equal(branchTarget(0x7d904), 0x97c1c, 'bl @0x7d904 -> getGraphics');
  assert.equal(u32(0x7d90c), 0xe5903020, 'ldr r3,[r0,#0x20] @0x7d90c (width = display W, NO sub)');
  assert.equal(u32(0x7d910), 0xe594e008, 'ldr lr,[r4,#8] @0x7d910 (r3 untouched: no margin arm)');
  // The one-shot path passes a struct pointer as width (never wraps):
  assert.equal(u32(0x83f48), 0xe795500a, 'ldr r5,[r5,sl] @0x83f48 (pointer, not pixels)');
  assert.equal(u32(0x83f84), 0xe1a03005, 'mov r3,r5 @0x83f84 (pointer -> width slot of 0x7d404)');
  // So: single value per path (400 device-derived, or effectively infinite),
  // selected by path — NOT a mode-selected ladder like pack 3's
  // (lcdW-0x14/-0x28/-0x3c/-0x32); no such sub-ladder exists in the frame path.
});

/* ============ tap advance: two-phase, one tap = one stage ============ */

test('p4 native tap advance: KeyPressedInTextBox two-phase via SetCurLineLength', () => {
  assert.equal(u32(0x858b4), 0x1a000016, 'bne @0x858b4 -> @0x85914 (reveal running: complete it)');
  assert.equal(u32(0x85914), 0xe5953350, 'ldr r3,[r5,#0x350] @0x85914 (total)');
  assert.equal(u32(0x85918), 0xe585334c, 'str r3,[r5,#0x34c] @0x85918 (phase 1: complete stage)');
  assert.equal(u32(0x85920), 0xe5d52324, 'ldrb r2,[r5,#0x324] @0x85920 (phase 2 gate)');
  assert.equal(u32(0x8592c), 0xe5d52344, 'ldrb r2,[r5,#0x344] @0x8592c (stage counter)');
  assert.equal(u32(0x85930), 0xe5853334, 'str r3,[r5,#0x334] @0x85930');
  assert.equal(u32(0x85938), 0xe2823001, 'add r3,r2,#1 @0x85938 (counter +1: ONE stage per tap)');
  assert.equal(u32(0x8593c), 0xe5c53344, 'strb r3,[r5,#0x344] @0x8593c');
  assert.equal(u32(0x85940), 0xebfffbdf, 'bl SetCurLineLength @0x85940');
  assert.equal(branchTarget(0x85940), 0x848c4, 'bl @0x85940 -> SetCurLineLength @0x848c4');
  assert.equal(u32(0x85944), 0xe1a00005, 'mov r0,r5 @0x85944');
  assert.equal(u32(0x85948), 0xe585734c, 'str r7,[r5,#0x34c] @0x85948 (new reveal length)');
  assert.equal(u32(0x84954), 0xe3530047, "cmp r3,#0x47 @0x84954 (SetCurLineLength: op 71 'G'?)");
  assert.equal(u32(0x84958), 0x1353004e, "cmpne r3,#0x4e @0x84958 (op 78 'N'?)");
});

/* ============ port paging: turns beyond page 0, advances only last ============ */

test('p4 port paging: one tap turns one pause-page; advance only on the last', () => {
  assert.ok(APP_SRC.includes('rop4DialoguePaging.pageIndex += 1'), 'tap turns the page while pages remain');
  assert.ok(APP_SRC.includes("if (rop4DialoguePaging.pageIndex < laid.stats.pageCount - 1)"), 'turn gated on pages remaining');
  assert.ok(APP_SRC.includes('dialogue:page-'), 'page-turn published per tap');
  assert.ok(APP_SRC.includes('rop4Boot.session.advanceDialogue()'), 'last page advances the string');
  assert.ok(APP_SRC.includes('KeyPressedInTextBox @0x85874'), 'tap path cites the native advance');
  assert.ok(APP_SRC.includes('SetCurLineLength'), 'tap path cites SetCurLineLength');
});

/* ============ DIFFs (live defects; inequalities pin them green) ============ */

test('DIFF-1 p4 wrap: port breaks `;`-lines at live display W, no text lost', () => {
  // A move back to never-wrap would mean: the 28 overwide corpus lines run
  // as single overflowing lines again (native breaks them mid-line at the
  // wrap check @0x7ca2c) — text visually lost past the frame edge.
  const fix = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue-faithful', 'overwidth.json'), 'utf8'));
  assert.equal(fix.length, 28, '28 `;`-lines exceed 400px grounded (han x10/space x3/other x7)');
  assert.equal(fix[0].widthPx, 840, 'longest grounded line is 840px');
  assert.ok(fix.every((r) => r.widthPx > 400), 'every pinned line would wrap at native width 400');
  // W below is the OBSERVED device value at 400x240 (getGraphics @0x97c1c):
  // the literal lives in this test only — the product reads W live per
  // paint/tap and fail-closes without it (liveWidth), never baking a value.
  const W = 400;
  assert.ok(!/\b400\b/.test(DIALOGUE_SRC), 'no baked width literal lives in the dialogue module');
  const long = fix[0].text;
  const laid = layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth', { widthPx: W });
  assert.equal(laid.wrapWidthPx, W, 'layout records the live width it wrapped at');
  assert.ok(laid.lines.length > 1, 'the 840px line breaks at live display W');
  assert.ok(laid.lines.every((l) => l.widthPx <= W), 'every wrapped line fits the native width');
  assert.equal(laid.lines.map((l) => l.text).join(''), long, 'rejoining the pieces loses no text');
  assert.equal(laid.stats.pageCount, 1, 'wrap adds lines, never pages (pages stay pause-delimited)');
  assert.deepEqual(
    wrapRoP4TextToWidth(long, W, 'overwidth'),
    laid.lines.map((l) => l.text),
    'layout wrap and caption wrap agree glyph-for-glyph',
  );
  assert.deepEqual(
    layoutRoP4CaptionLines(laid.lines.map((l) => l.text).join('\n'), W, 'overwidth'),
    laid.lines.map((l) => l.text),
    'caption wrap is idempotent over layout-wrapped pages',
  );
  // Callers with no live size keep the legacy shape (no auto-wrap, no guess).
  const legacy = layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth');
  assert.equal(legacy.lines.length, 1, 'no width, no wrap (legacy shape preserved)');
  assert.equal(legacy.wrapWidthPx, null, 'unwrapped layout records a null wrap width');
  assert.throws(() => layoutRoP4Dialogue([{ t: 'text', s: long }], 'overwidth', { widthPx: 0 }), RangeError,
    'a non-live width fail-closes instead of baking');
});

test('DIFF-2 p4 placement: per-mode y arms pinned pure; paint multi-line at pitch 21', () => {
  // A move back to caption.slice(0,60) at (8, H-12) would mean: multi-line
  // pages collapse to one truncated line again and no native y word is
  // cited anywhere in the paint path.
  // The arms stay separate pure functions (never one formula) over
  // caller-supplied live halfwords; sample D exercises every arm:
  const D = { d4: 100, d8: 200, d12: 50, d16: 60 };
  assert.equal(rop4DialogueTextY(0, D), 100 + 200 - 0x27, 'default D+4+D+8-0x27 @0x843b4');
  assert.equal(rop4DialogueTextY(10, D), 100 + 200 - 0x27, 'mode >9 falls to DEFAULT @0x8439c');
  assert.equal(rop4DialogueTextY(1, D), 50 + 5, 'mode-1 D+12+5 @0x843dc');
  for (const m of [3, 5, 6, 7]) {
    assert.equal(rop4DialogueTextY(m, D), 60 + 50 - 0x39, `mode-${m} D+16+D+12-0x39 @0x84324`);
  }
  assert.equal(rop4DialogueTextY(4, D), 100 + (200 >> 1) - 0x1d, 'mode-4 D+4+(D+8>>1)-0x1d @0x844e0');
  assert.equal(rop4DialogueTextY(8, D, { count: 2 }), (50 + 60 - 0x13) - 16 * 2, 'mode-8 scaled -0x13 @0x84388');
  assert.equal(rop4DialogueTextY(9, D), 100 + (200 >> 1), 'mode-9 D+4+(D+8>>1) (pre -90 @0x8422c on r7)');
  assert.equal(ROP4_DIALOGUE_BODY_PITCH, 21, 'body pitch 21 (add sb,#0x15 @0x84108)');
  assert.equal(ROP4_DIALOGUE_MODE2_PITCH, 11, 'mode-2 pitch 11 (mov r4,#0xb @0x84460)');
  assert.equal(ROP4_DIALOGUE_MODE2_MAXLINES, 5, 'mode-2 clamp 5 (cmp#5 @0x84450 + movge#5 @0x84454)');
  assert.deepEqual([...rop4DialogueMode2Rows(10, 7)], [10, 21, 32, 43, 54], 'mode-2 rows clamp 7->5 at pitch 11');
  // Fail-closed where the audit refused: mode-2 anchor (centering
  // unaudited), mode-1 [ev+#0xc8]==0x4e selector, mode-8 without a count.
  assert.throws(() => rop4DialogueTextY(2, D), RangeError, 'mode-2 anchor fail-closes (no op->mode map sourced)');
  assert.throws(() => rop4DialogueTextY(1, D, { evC8: 0x4e }), RangeError, 'mode-1 0x4e selector fail-closes @0x843d0');
  assert.throws(() => rop4DialogueTextY(8, D), RangeError, 'mode-8 without a count fail-closes @0x84374');
  assert.throws(() => rop4DialogueTextY('1', D), RangeError, 'non-integer mode fail-closes');
  // The paint cites the native words, paints every wrapped line at pitch
  // 21, and truncates nothing. The absolute y stays a labelled host
  // fallback: the op->mode mapping is still unsourced, so no arm is
  // selected in paint (failed closed, not guessed).
  assert.ok(!BOOT_SRC.includes('caption.slice(0, 60)'), '60-char truncation is gone from the paint');
  assert.ok(!BOOT_SRC.includes('fillText(caption.slice(0, 60), 8, logical.height - 12)'),
    'invented single-line (8, H-12) paint is gone');
  assert.ok(BOOT_SRC.includes('ROP4_DIALOGUE_BODY_PITCH'), 'paint steps lines by body pitch 21 @0x84108');
  assert.ok(BOOT_SRC.includes('layoutRoP4CaptionLines(caption, liveW'), 'paint wraps at live W, paints all lines');
  for (const addr of ['@0x843b4', '@0x843dc', '@0x84324', '@0x84388', '@0x844e0', '@0x84460']) {
    assert.ok(BOOT_SRC.includes(addr), `paint cites the native y word ${addr} (origin inherited)`);
  }
});

test('DIFF-3 p4 box: background box painted at live size with 0x2a insets', () => {
  // A move back to no box would mean: bare caption text with no dialogue
  // frame again (native paints DrawTextBackGround @0x8450c next to DrawText
  // in the same UI flow, pinned below).
  assert.equal(branchTarget(0x8a688), 0x842a0, 'bl @0x8a688 -> DrawText');
  assert.equal(branchTarget(0x8a6c4), 0x8450c, 'bl @0x8a6c4 -> DrawTextBackGround');
  assert.equal(ROP4_DIALOGUE_BG_INSET, 0x2a, 'insets 0x2a (add @0x84664 / sub @0x84674)');
  assert.deepEqual(rop4DialogueBoxInset({ x: 0, y: 0, w: 400, h: 240 }, 'probe'),
    { x: 42, y: 42, w: 316, h: 156 }, 'inset helper cuts 42 per edge (native rect display-derived; host supplies its rect live)');
  assert.throws(() => rop4DialogueBoxInset({ x: 0, y: 0, w: 0, h: 10 }), RangeError, 'empty rect fail-closes');
  const paintStart = BOOT_SRC.indexOf('async function paintSceneFrame');
  const paintEnd = BOOT_SRC.indexOf('paintSceneFrame,', paintStart);
  const paintBody = BOOT_SRC.slice(paintStart, paintEnd);
  assert.ok(paintBody.includes('ROP4_DIALOGUE_BG_INSET'), 'dialogue paint cuts the pinned 0x2a insets');
  assert.ok(paintBody.includes('@0x8450c'), 'dialogue paint cites DrawTextBackGround @0x8450c');
  assert.ok(/fillRect\(inset/.test(paintBody), 'dialogue paint fills the inset box (opaque black: pack-4 black 0x0000 is OPAQUE)');
  assert.ok(!/drawImage|portrait/.test(paintBody), 'box+text paint still loads no images (DrawTextFrame zero-load rule kept)');
});
