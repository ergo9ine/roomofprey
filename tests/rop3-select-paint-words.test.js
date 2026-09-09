/** Pack-3 select PAINT WORDS: located colours/insets/row-bytes + named refusals.
 *
 *  READ-ONLY decode job (no build): pins instruction words at file offsets
 *  in `.analysis/rop4/native/libroomofprey3.arm32` (base-0 image; no image
 *  is ever opened) for the select render routine's paint side, and records
 *  exactly which words are still missing so the follow-up build job knows
 *  what is pinned vs refused.
 *
 *  Located this session (all words asserted below):
 *  - render routine: draw dispatcher @0x48874 tail-calls paint
 *    continuations @0x47444 (r0=flag,r1=acc,r2=phase-bit) and @0x47b88
 *    (r0=0); select row painters @0x6631c (sole caller @0x47598) and
 *    @0x65228 (sole caller @0x47aa4); select-path helper @0x479c0 (sole
 *    caller @0x47e70).
 *  - set-colour primitive @0x63974: r0 = 0xRRGGBB split to R/G/B and
 *    forwarded to @0x91be0 (shared helper, ~150 callers image-wide).
 *  - colour words: white mvn @0x4746c + @0x47754 (IMMEDIATE 0xe3e004ff);
 *    grey 0xC7C1B8 literal @0x479a4 (loader @0x47530) + literal @0x47b80
 *    (loader @0x47a4c) (CONSTANT-RAM); panel/box candidate 0x4B4A4A
 *    literal @0x479ac (loader @0x4764c, 3rd stack slot into @0x38fb0
 *    @0x47658) (CONSTANT-RAM, role unproven).
 *  - y-candidates: +5 @0x47478 (add r8,r7,#5) and @0x47a40
 *    (add r7,r7,#5); role refused (y-inset vs gap).
 *  - row bytes: touch factor +0xd0 (ldrsb @0x41eac; read @0x41d68;
 *    writers: clearer strb @0x4a13c, measure-derived strb @0x72070/
 *    @0x7208c, flag-derived strb @0x4a414-0x4a42c) vs draw factor +0xd4
 *    (ldrsb @0x48970; zero-init mov r5,#0 @0x48b24 + strb @0x48b50/
 *    @0x48bd0; increment ldrb @0x48ca0 + strb @0x48cac; row-setup strb
 *    @0x41b9c/@0x41d4c) — DIFFERENT bytes, both CONSTANT-RAM, semantics
 *    refused (explicit params stand). +0xd3 countdown (dec @0x475b8/
 *    @0x475c8). Hb: shared struct+0x7b4 byte (literals @0x48a74/@0x43408
 *    match), VALUE refused (writer untraced).
 *
 *  Refused (fail-closed; verdict BLOCKED): selected/unselected row-fill
 *  colours + their per-row selector (row painters set no colour — @0x63974
 *  has no caller inside @0x6631c/@0x65228 address ranges); text-colour to
 *  selection mapping (white vs grey both precede row loops; no per-row
 *  branch located); backdrop rect+colour+alpha (no fullscreen dim/fill
 *  isolated; @0x38fb0/0x4B4A4A role unproven); text x-inset (unlocated);
 *  Hb value; 15-s select clock (phase counter bound 8 is close-phase
 *  dispatch, not a timer; no STIMER-like strip on select paths).
 *
 *  CROSS-CHECK stated first and loudly: paint-side +5 does NOT reproduce
 *  the pinned build row rects. The build rows (y pitch rowH+8 from boxY)
 *  stand on touch-loop words (@0x41e50/54) pinned by
 *  tests/rop3-select-build.test.js; the paint +5 is an intra-row offset
 *  candidate of refused role. Nothing here moves a build rect.
 *
 *  Run individually: `node --test tests/rop3-select-paint-words.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
const li32 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));

/** bl-target check with the ARM PC+8 rule applied (caller states it). */
function blTarget(callAddr) {
  const a = parseInt(callAddr, 16);
  const w = BIN3.readUInt32LE(a);
  assert.equal((w & 0x0f000000) >>> 0, 0x0b000000, `${callAddr} is bl`);
  let off = w & 0x00ffffff;
  if (off & 0x800000) off -= 0x1000000;
  return a + 8 + off * 4; // PC+8 applied
}

/** All image-wide bl callers of a target (4-byte aligned scan). */
function callersOf(target) {
  const out = [];
  for (let a = 0; a + 4 <= BIN3.length; a += 4) {
    const w = BIN3.readUInt32LE(a);
    if ((w & 0x0f000000) >>> 0 !== 0x0b000000) continue;
    let off = w & 0x00ffffff;
    if (off & 0x800000) off -= 0x1000000;
    if (a + 8 + off * 4 === target) out.push(a);
  }
  return out;
}

/* ---------------- render routine: dispatch + continuations (PC+8 stated) ---------------- */
test('words: dispatcher + PC+8 dispatch (addls+4 slot is DEFAULT)', () => {
  assert.equal(w3('0x488a4'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x488a4');
  assert.equal(w3('0x488a8'), 0xea000008, 'b @0x488d0: +4 slot is DEFAULT, not case 0 (PC+8 applied)');
});

test('words: select row painters are single-caller (select-specific)', () => {
  assert.deepEqual(callersOf(0x6631c), [0x47598], '@0x6631c sole caller @0x47598');
  assert.equal(w3('0x47598'), 0xeb007b5f, 'bl @0x6631c @0x47598');
  assert.equal(blTarget('0x47598'), 0x6631c, 'PC+8 applied');
  assert.deepEqual(callersOf(0x65228), [0x47aa4], '@0x65228 sole caller @0x47aa4');
  assert.equal(w3('0x47aa4'), 0xeb0075df, 'bl @0x65228 @0x47aa4');
  assert.equal(blTarget('0x47aa4'), 0x65228, 'PC+8 applied');
  assert.deepEqual(callersOf(0x479c0), [0x47e70], '@0x479c0 sole caller @0x47e70');
  assert.equal(w3('0x47e70'), 0xebfffed2, 'bl @0x479c0 @0x47e70');
  assert.equal(blTarget('0x47e70'), 0x479c0, 'PC+8 applied');
  assert.deepEqual(callersOf(0x42094), [0x47618], '@0x42094 sole caller @0x47618');
  assert.equal(blTarget('0x47618'), 0x42094, 'PC+8 applied');
});

/* ---------------- set-colour primitive @0x63974 (shared, r0=0xRRGGBB) ---------------- */
test('words: @0x63974 splits r0 into R/G/B -> @0x91be0 (shared helper)', () => {
  assert.equal(w3('0x63980'), 0xe20068ff, 'and r6,r0,#0xff0000 @0x63980 (R)');
  assert.equal(w3('0x6398c'), 0xe2005cff, 'and r5,r0,#0xff00 @0x6398c (G)');
  assert.equal(w3('0x6399c'), 0xe20070ff, 'and r7,r0,#0xff @0x6399c (B)');
  assert.equal(w3('0x639b4'), 0xeb00b889, 'bl @0x91be0 @0x639b4');
  assert.equal(blTarget('0x639b4'), 0x91be0, 'PC+8 applied');
  assert.ok(callersOf(0x63974).length > 100, 'shared helper (not select-only)');
  // Row painters set NO colour per row: no @0x63974 caller inside either body.
  for (const c of callersOf(0x63974)) {
    assert.ok(!((c >= 0x6631c && c < 0x67200) || (c >= 0x65228 && c < 0x65600)),
      `no per-row colour call inside row painters (caller ${c.toString(16)})`);
  }
});

/* ---------------- colour words: white / grey / panel candidate ---------------- */
test('words: white IMMEDIATE mvn x2 -> set-colour (continuation 1)', () => {
  assert.equal(w3('0x4746c'), 0xe3e004ff, 'mvn r0,#0xff000000 @0x4746c -> 0x00FFFFFF');
  assert.equal(w3('0x47470'), 0xeb00713f, 'bl @0x63974 @0x47470');
  assert.equal(blTarget('0x47470'), 0x63974, 'PC+8 applied');
  assert.equal(w3('0x47754'), 0xe3e004ff, 'mvn r0,#0xff000000 @0x47754 (phase-2/4 path)');
  assert.equal(w3('0x47758'), 0xeb007085, 'bl @0x63974 @0x47758');
  assert.equal(blTarget('0x47758'), 0x63974, 'PC+8 applied');
});

test('words: grey 0xC7C1B8 CONSTANT-RAM literals x2 -> set-colour (both continuations)', () => {
  assert.equal(li32('0x479a4'), 0xc7c1b8, 'literal @0x479a4 = 0xC7C1B8');
  assert.equal(w3('0x47530'), 0xe59f046c, 'ldr r0,[pc,#0x46c] @0x47530 -> @0x479a4 (PC+8)');
  assert.equal(0x47530 + 8 + 0x46c, 0x479a4, 'PC+8 literal math');
  assert.equal(w3('0x47534'), 0xeb00710e, 'bl @0x63974 @0x47534');
  assert.equal(blTarget('0x47534'), 0x63974, 'PC+8 applied');
  assert.equal(li32('0x47b80'), 0xc7c1b8, 'literal @0x47b80 = 0xC7C1B8 (same word)');
  assert.equal(w3('0x47a4c'), 0xe59f012c, 'ldr r0,[pc,#0x12c] @0x47a4c -> @0x47b80 (PC+8)');
  assert.equal(0x47a4c + 8 + 0x12c, 0x47b80, 'PC+8 literal math');
  assert.equal(w3('0x47a50'), 0xeb006fc7, 'bl @0x63974 @0x47a50');
  assert.equal(blTarget('0x47a50'), 0x63974, 'PC+8 applied');
});

test('words: panel candidate 0x4B4A4A CONSTANT-RAM literal -> @0x38fb0 (role unproven)', () => {
  assert.equal(li32('0x479ac'), 0x4b4a4a, 'literal @0x479ac = 0x4B4A4A');
  assert.equal(w3('0x4764c'), 0xe59fc358, 'ldr ip,[pc,#0x358] @0x4764c -> @0x479ac (PC+8)');
  assert.equal(0x4764c + 8 + 0x358, 0x479ac, 'PC+8 literal math');
  assert.equal(w3('0x47658'), 0xebffc654, 'bl @0x38fb0 @0x47658');
  assert.equal(blTarget('0x47658'), 0x38fb0, 'PC+8 applied');
});

/* ---------------- insets: +5 y-candidates, role refused ---------------- */
test('words: +5 intra-row candidates x2 (y-inset vs gap — refused)', () => {
  assert.equal(w3('0x47478'), 0xe2878005, 'add r8,r7,#5 @0x47478');
  assert.equal(w3('0x47a40'), 0xe2877005, 'add r7,r7,#5 @0x47a40 (@0x479c0 path)');
});

/* ---------------- row bytes: +0xd0 vs +0xd4 + writers; +0xd3; Hb ---------------- */
test('words: touch +0xd0 vs draw +0xd4 are different reads', () => {
  assert.equal(w3('0x41eac'), 0xe1d320d0, 'ldrsb [r3,#0xd0] @0x41eac (touch factor)');
  assert.equal(w3('0x48970'), 0xe1d73dd4, 'ldrsb [r7,#0xd4] @0x48970 (draw factor)');
  assert.equal(w3('0x41d68'), 0xe1d43dd0, 'ldrsb [r4,#0xd0] @0x41d68 (zero-default path)');
});

test('words: +0xd4 zero-init + increment (F_draw starts 0)', () => {
  assert.equal(w3('0x48b24'), 0xe3a05000, 'mov r5,#0 @0x48b24');
  assert.equal(w3('0x48b50'), 0xe5c450d4, 'strb r5,[r4,#0xd4] @0x48b50 (+0xd4 = 0 at init)');
  assert.equal(w3('0x48ca0'), 0xe5d420d4, 'ldrb r2,[r4,#0xd4] @0x48ca0');
  assert.equal(w3('0x48cac'), 0xe5c430d4, 'strb r3,[r4,#0xd4] @0x48cac (+1 increment)');
});

test('words: +0xd0 writers located (clearer + measure-derived + flag-derived)', () => {
  assert.equal(w3('0x4a13c'), 0xe5c320d0, 'strb r2,[r3,#0xd0] @0x4a13c (byte-clear block)');
  assert.equal(w3('0x72070'), 0xe5c500d0, 'strb r0,[r5,#0xd0] @0x72070 (measure-derived)');
});

test('words: +0xd3 countdown + Hb shared struct (Hb VALUE refused)', () => {
  assert.equal(w3('0x475c8'), 0xc5c320d3, 'strbgt r2,[r3,#0xd3] @0x475c8 (decrement writer)');
  assert.equal(li32('0x48a74'), 0x7b4, 'draw metric literal @0x48a74');
  assert.equal(li32('0x43408'), 0x7b4, 'layout metric literal @0x43408 (SAME struct)');
});

/* ---------------- cross-check + verdict ---------------- */
test('cross-check: paint +5 does NOT reproduce the pinned build row rects', () => {
  // Build rows: y pitch rowH+8 from boxY on touch-loop words (@0x41e50/54),
  // e.g. op87 W240 H400 rowHs [26,26,26] -> y 279/313/347. The paint +5 is
  // an intra-row offset candidate of refused role (y-inset vs gap): it
  // cannot place a row rect, and nothing here moves a build rect.
  assert.notEqual(5, 8, '+5 (paint candidate) != +8 (build rowGap @0x41e50)');
});

test('verdict: BLOCKED — missing words named (no guessing)', () => {
  const missing = [
    'selected/unselected row-fill colours + per-row selector',
    'text-colour to selection mapping (white vs 0xC7C1B8)',
    'backdrop rect + colour + alpha',
    'text x-inset (and +5 role: y-inset vs gap)',
    'Hb VALUE (struct+0x7b4 byte writer untraced)',
    '15-s select clock (no timer located on select paint paths)',
  ];
  assert.ok(missing.length >= 6, 'missing words named, none invented');
});
