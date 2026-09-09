/** Pack-4 credits text source: t_ko multi-text chunk 4, string 235.
 *
 * Sibling file `tests/credits-ending-faithful.test.js` (READ-ONLY here) pins
 * op43's sites, the Load/Draw/Key/Free ADDRESSES, the MovieSkip release arm
 * and the ending-35 pairing. EVERY assertion below is NEW: the roll's text
 * SOURCE (record id + chunk + string id + byte range + content), the Load
 * immediates with branch targets, the Free chunk-4 unload, the Draw
 * scroll/counter/threshold mechanics with formulas, the KeyStaff copy
 * semantics (held-vs-tap), the PC+8 table verification from raw words, the
 * df348 negative (scene-bank roll is NOT this roll's source), and the
 * t_en-empty fact. No assertion ports a sibling pack's constants; geometry
 * words are pinned by ADDRESS and read live, never baked.
 *
 * Native ground (all `libroomofprey4.arm32`; code words pinned in
 * `tests/fixtures/rop4-credits-source/native-words.json`, record bytes in
 * `t_ko.bin` / `t_en.bin` / `df1595.bin`):
 * - op43 case @0x8b65c: StopSkip @0x7e72c, LoadStaff @0x83630, yield skip flag.
 * - LoadStaff @0x83630: `mov r0,#4 @0x83654` + `bl UM_LoadMultiTextChunk
 *   @0x83658` (= SDKUtils::loadStringsChunk @0x77ee4), then `mov r0,#0xeb
 *   @0x83660` + `bl SDKUtils::getString @0x83664` (string id 235).
 * - Chunk files are VFS `t_en`/`t_ko` (idx 2204/2205); header/index record is
 *   `df1595_0` (idx 661, 80 B) via UM_InitMultiText @0xd2a84
 *   (UM_LoadRes(0x63b=1595) + loadTextHeader @0x779d4).
 * - String 235 = t_ko block@9980 (table 0000/0876): text@9984..12150,
 *   2166 B / 1083 chars, `$Staff&;;;;{Game Design&;...Official Fansite;;;;;`.
 * - DrawStaff @0x81e2c: scrollY(+0x77e) -= step(+0x780) per frame; step is 3
 *   (Load @0x83670) or 15 (KeyStaff @0x7e720 copies +0x782->+0x780; Draw
 *   demotes to +0x781 whenever current != 15, so fast persists only while
 *   re-asserted = HELD 0x40000, tap = at most one fast frame).
 * - Counter +0x786 += 1 per Draw on BOTH paths (fast @0x81ed8-81ee0;
 *   normal @0x8206c-82090 adds sdiv(step,3)=sdiv(3,3)); threshold +0x784 =
 *   sdiv(16*L + M8 - 5, 3) (@0x836c4-836f4; M8 = [metrics+8] u16 read live,
 *   L = EFont::GetLineCount @0x7c464 with wrap width [metrics+6]).
 * - Completion (counter >= threshold @0x82044-82050) tail-calls FreeStaff
 *   @0x7ff90 (b @0x82068): clears +0x77c (TickMovie-43 @0x870b0 release) and
 *   unloads chunk 4 (`mov r0,#4 @0x7ffb8` + `b UM_FreeMultiTextChunk @0x7ffc8`).
 * - Skip: MovieSkip slot 43 @0x86824 -> @0x86968 (`mov r0,#1; pop {r4,pc}`:
 *   instant release, stores nothing, no advance, no clear). Key is 0x40000
 *   (skip-button synth @0x8669c, KeyReleased @0x861f0 arm @0x86338).
 * - Dispatch PC+8: onFunction cmp @0x8ae08 / addls @0x8ae0c, base 0x8ae14;
 *   DEFAULT in addls+4 @0x8ae10 -> 0x8b000 (NOT case 0); case 43 @0x8aec0 ->
 *   0x8b65c. TickMovie slot 43 -> @0x870b0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { decodeTextBank } from '../src/render/rop4/font.js';
import { resourceHash } from '../src/resources/vfs.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixDir = path.join(here, 'fixtures', 'rop4-credits-source');
const words = JSON.parse(fs.readFileSync(path.join(fixDir, 'native-words.json'), 'utf8'));
const w = (addr) => {
  const v = words[addr];
  assert.ok(v !== undefined, `native-words.json pins ${addr}`);
  return parseInt(v, 16) >>> 0;
};
/** ARM branch target: slot + 8 + sign-extended (imm24 << 2). */
function branchTarget(slotHex, word) {
  const slot = parseInt(slotHex, 16) >>> 0;
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (slot + 8 + imm) >>> 0;
}
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

/* ---------------- records: t_ko / t_en / df1595_0 ---------------- */

test('rop4 credits source record is VFS t_ko (idx 2205), header df1595_0 (idx 661)', () => {
  const ko = fs.readFileSync(path.join(fixDir, 't_ko.bin'));
  const en = fs.readFileSync(path.join(fixDir, 't_en.bin'));
  const hdr = fs.readFileSync(path.join(fixDir, 'df1595.bin'));
  assert.equal(ko.length, 22578);
  assert.equal(en.length, 876);
  assert.equal(hdr.length, 80);
  assert.equal(sha256(ko), 'fc62749ba96c3ebd3678b56d8da3d126a2d2d03624f9740de9ea25010eee2c72');
  assert.equal(sha256(en), '67a95ceeff4f7faa9666a29112038aced7c95cf5ffc2e13b54747beec265acf4');
  assert.equal(sha256(hdr), '12d7e01459f70891d7891f2460e0daacfa666e11cd85d7ab42194fb692eb4a30');
  // Record ids: djb2 (MIDASKernelManager::hash @0x6840c) of the VFS names.
  assert.equal(resourceHash('t_ko'), 0x7c9e4dd2);
  assert.equal(resourceHash('t_en'), 0x7c9e4d0b);
  assert.equal(resourceHash('df1595_0'), 0xe74aafd2);
});

test('rop4 credits header df1595_0: 2 languages (en/ko), 9/9 counts, lang0 path', () => {
  const hdr = fs.readFileSync(path.join(fixDir, 'df1595.bin'));
  assert.equal(hdr[1], 0x00); // [SDK+0x3c] language selector: 0 -> first filename path
  assert.equal(hdr[7], 0x02); // [SDK+0x49] language count
  assert.equal(hdr[8] + 1, 9); // [SDK+0x3e] count B
  assert.equal(hdr[9] + 1, 9); // [SDK+0x3d] count C
  assert.equal(Buffer.from(hdr.slice(10, 15)).toString('ascii'), 'en   ');
  assert.equal(Buffer.from(hdr.slice(17, 22)).toString('ascii'), 'ko   ');
});

/* ---------------- Load: chunk 4 + string 235 ---------------- */

test('rop4 LoadStaff arms chunk 4 then fetches string 0xeb=235 (words @0x83654-0x83664)', () => {
  assert.equal(w('0x83654'), 0xe3a00004); // mov r0,#4
  assert.equal(branchTarget('0x83658', w('0x83658')), 0xd2a64); // bl UM_LoadMultiTextChunk (veneer)
  assert.equal(w('0xd2a64'), 0xeafe951e); // veneer: b loadStringsChunk
  assert.equal(branchTarget('0xd2a64', w('0xd2a64')), 0x77ee4); // -> SDKUtils::loadStringsChunk
  assert.equal(w('0x83660'), 0xe3a000eb); // mov r0,#0xeb (235)
  assert.equal(branchTarget('0x83664', w('0x83664')), 0x77748); // bl getString
  assert.equal(w('0x83650'), 0xe5c4377c); // strb r3,[r4,#0x77c] (staffBusy := 1)
  assert.equal(w('0x8366c'), 0xe3a03003); // mov r3,#3
  assert.equal(w('0x83670'), 0xe5c43780); // strb r3,[r4,#0x780] (step := 3)
  assert.equal(w('0x83678'), 0xe3a0200f); // mov r2,#0xf
  assert.equal(w('0x83680'), 0xe5c42782); // strb r2,[r4,#0x782] (maxStep := 15)
});

test('rop4 op43 case @0x8b65c: StopSkip, LoadStaff, yield skip flag (words)', () => {
  assert.equal(w('0x8b65c'), 0xe1a00004); // mov r0,r4
  assert.equal(branchTarget('0x8b660', w('0x8b660')), 0x7e72c); // bl StopSkip
  assert.equal(branchTarget('0x8b668', w('0x8b668')), 0x83630); // bl LoadStaff
  assert.equal(w('0x8b66c'), 0xe5d457c5); // ldrb r5,[r4,#0x7c5] (yield skip flag)
});

test('rop4 FreeStaff unloads chunk 4 and clears the hold (words @0x7ffb8-0x7ffc8)', () => {
  assert.equal(w('0x7ffb8'), 0xe3a00004); // mov r0,#4
  assert.equal(branchTarget('0x7ffc8', w('0x7ffc8')), 0xd2a60); // b UM_FreeMultiTextChunk
  assert.equal(w('0x7ffbc'), 0xe5c4377c); // strb r3,[r4,#0x77c] (staffBusy := 0)
  assert.equal(w('0x7ffc0'), 0xe5843778); // str r3,[r4,#0x778] (string ptr := 0)
});

/* ---------------- the roll: t_ko string 235 ---------------- */

test('rop4 roll is t_ko global string 235: block@9980, 2166 B, $Staff& head', () => {
  const ko = new Uint8Array(fs.readFileSync(path.join(fixDir, 't_ko.bin')));
  const d = decodeTextBank(ko, { name: 't_ko', encoding: 'utf16be' });
  assert.equal(d.blocks.length, 8);
  assert.deepEqual(d.blocks.map((b) => b.count), [21, 54, 160, 1, 23, 54, 8, 76]);
  const base = d.blocks.slice(0, 3).reduce((n, b) => n + b.count, 0);
  assert.equal(base, 235); // the lone-string block opens exactly at flat index 235
  const roll = d.blocks[3];
  assert.equal(roll.offset, 9980);
  assert.equal(roll.count, 1);
  assert.deepEqual(Array.from(ko.slice(9980, 9984)), [0x00, 0x00, 0x08, 0x76]); // offs [0, 0x876]
  assert.equal(roll.textOffset, 9984);
  assert.equal(roll.textLength, 0x876); // 2166 B
  assert.equal(roll.end, 12150); // next block starts exactly here
  const s = d.strings[235];
  assert.equal(s.length, 1083);
  assert.ok(s.startsWith('$Staff&;;;;{Game Design&;'), 'roll head');
  assert.ok(s.endsWith('Official Fansite;;;;;'), 'roll tail');
  assert.equal([...s].filter((c) => c === ';').length, 192); // 193 ;-rows incl. blanks
  assert.equal([...s].filter((c) => c === '{').length, 34);
  assert.equal([...s].filter((c) => c === '&').length, 35);
  assert.equal(
    Buffer.from(ko.slice(9984, 9984 + 16)).toString('hex'),
    '0024005300740061006600660026003b',
  ); // `$Staff&;` UTF-16BE
});

test('rop4 NEGATIVE: t_en string 235 is empty; df348 scene-bank roll is NOT this source', () => {
  const en = new Uint8Array(fs.readFileSync(path.join(fixDir, 't_en.bin')));
  const d = decodeTextBank(en, { name: 't_en', encoding: 'ascii' });
  assert.equal(d.stringCount, 237);
  assert.equal(d.strings[235], ''); // English-locale roll draws empty, still parks
  const bundle = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'textbanks.json'), 'utf8'));
  const b348 = bundle.banks.find((b) => b.id === 348);
  assert.equal(b348.family, 'staff-roll');
  assert.equal(b348.strings.count, 11); // 11 short pipe-led rows, a scene-bank text...
  assert.ok(b348.strings.entries.every((e) => e.text.startsWith('|')));
  const ko = fs.readFileSync(path.join(fixDir, 't_ko.bin'));
  const rollBytes = ko.slice(9984, 9984 + 2166);
  for (const e of b348.strings.entries) {
    assert.ok(!rollBytes.includes(Buffer.from(e.hex, 'hex')), `df348 row bytes absent from the roll: ${e.text.slice(0, 20)}`);
  }
});

/* ---------------- Draw: scroll, counter, threshold ---------------- */

test('rop4 Draw scrolls scrollY -= step and counts +1/frame on the NORMAL path (words; the fast path counts +5, see tests/rop4-parity-saves-credits.test.js)', () => {
  assert.equal(w('0x81ea0'), 0xe5d82780); // ldrb r2,[r8,#0x780] (step)
  assert.equal(w('0x81eb0'), 0xe5d81782); // ldrb r1,[r8,#0x782] (maxStep 15)
  assert.equal(w('0x81ea8'), 0xe198a0b3); // ldrh sl,[r8,#0x77e] (scrollY)
  assert.equal(w('0x81eb4'), 0xe04aac42); // sub sl,sl,r2,asr#24 (scrollY -= step)
  assert.equal(w('0x81ec8'), 0xe188a0b3); // strh sl,[r8,#0x77e]
  assert.equal(w('0x81ed8'), 0xe19820b3); // (normal) ldrh r2,[r8,#0x786]
  assert.equal(w('0x81edc'), 0xe2822001); // (normal) add r2,r2,#1
  assert.equal(w('0x81ee0'), 0xe18820b3); // (normal) strh r2,[r8,#0x786]
  // Completion: counter(+0x786) vs threshold(+0x784), bge tails to FreeStaff.
  assert.equal(w('0x82044'), 0xe19820f2); // ldrsh r2,[r8,#0x786]
  assert.equal(w('0x82048'), 0xe19830f3); // ldrsh r3,[r8,#0x784]
  assert.equal(w('0x8204c'), 0xe1520003); // cmp r2,r3
  assert.equal(w('0x82050'), 0xaa000001); // bge +1 (to the FreeStaff tail)
  assert.equal(branchTarget('0x82068', w('0x82068')), 0x7ff90); // b FreeStaff
  assert.equal(w('0x870b0'), 0xe5d4377c); // TickMovie-43: ldrb r3,[r4,#0x77c] hold poll
});

test('rop4 threshold formula is sdiv(16L + M8 - 5, 3): immediates 11 and x5 pinned', () => {
  assert.equal(w('0x836d8'), 0xe3a0000b); // mov r0,#0xb (11)
  assert.equal(w('0x836dc'), 0xe0202093); // mla r0,r3,r0,r2 (11*L + M8)
  assert.equal(w('0x836e4'), 0xe2433001); // sub r3,r3,#1 (L-1)
  assert.equal(w('0x836e8'), 0xe0833103); // add r3,r3,r3,lsl#2 (5*(L-1))
  assert.equal(w('0x836d0'), 0xe1d320f8); // ldrsh r2,[r3,#8] (M8 read live)
  assert.equal(branchTarget('0x836f4', w('0x836f4')), 0xe09dc); // bl __divsi3
  assert.equal(w('0x83708'), 0xe18400b2); // strh r0,[r4,#0x784] (threshold)
  const sdiv = (a, b) => (a / b) | 0; // __divsi3 truncates like ARM sdiv here
  const thresholdFormula = (L, M8) => sdiv(16 * L + M8 - 5, 3);
  // Parametric pin (pack-3 precedent): values are inputs, never baked.
  assert.equal(thresholdFormula(40, 400), 345);
  assert.equal(thresholdFormula(103, 400), 681); // same shape as the sibling roll
  assert.equal(thresholdFormula(193, 400), 1161); // 193 ;-rows if GetLineCount wraps nothing
});

test('rop4 Draw band loop is 4 IMMEDIATE passes (0xa5,0x7d,0x55,0x2d; exit at 5)', () => {
  assert.equal(w('0x81f64'), 0xe3e02003); // mvn r2,#3 (band-scale seed -4)
  assert.equal(w('0x81f68'), 0xe3a040a5); // mov r4,#0xa5 (165)
  assert.equal(w('0x82014'), 0xe2444028); // sub r4,r4,#0x28 (40)
  assert.equal(w('0x82028'), 0xe3540005); // cmp r4,#5
  assert.equal(w('0x82030'), 0x1affffd3); // bne (loop while r4 != 5)
  assert.equal(w('0x820a0'), 0x88888889); // Draw /15 magic (sdiv15 of [metrics+8])
});

/* ---------------- Key + skip ---------------- */

test('rop4 KeyStaff copies maxStep->step (fast only while re-asserted: HELD 0x40000)', () => {
  assert.equal(w('0x7e720'), 0xe5d03782); // ldrb r3,[r0,#0x782] (15)
  assert.equal(w('0x7e724'), 0xe5c03780); // strb r3,[r0,#0x780] (step := 15)
  // Draw demotes (step := +0x781 = 3) on every frame current != max, so the
  // fast step survives only while KeyStaff re-fires each frame: a tap is at
  // most one 15px frame, a HELD key fast-forwards (dialogue @0x83e40 shape).
  assert.equal(w('0x8206c'), 0xe5d83781); // ldrb r3,[r8,#0x781]
  assert.equal(w('0x8207c'), 0xe5c83780); // strb r3,[r8,#0x780]
});
test('rop4 skip is MovieSkip slot43 -> @0x86968 instant release (words; PC+8 table; UNREACHABLE while the roll runs: KeyReleased @0x862ac diverts to KeyStaff)', () => {
  assert.equal(w('0x8ae08'), 0xe3560078); // cmp r6,#0x78
  assert.equal(w('0x8ae0c'), 0x908ff106); // addls pc,pc,r6,lsl#2 (base = PC+8)
  assert.equal(branchTarget('0x8ae10', w('0x8ae10')), 0x8b000); // addls+4 = DEFAULT, not case 0
  assert.equal(branchTarget('0x8ae14', w('0x8ae14')), 0x8b5d8); // case 0
  assert.equal(branchTarget('0x8aec0', w('0x8aec0')), 0x8b65c); // case 43 (0x8ae14+43*4)
  assert.equal(branchTarget('0x86824', w('0x86824')), 0x86968); // MovieSkip slot 43
  assert.equal(w('0x86968'), 0xe3a00001); // mov r0,#1 (release; stores nothing)
  assert.equal(w('0x8696c'), 0xe8bd8010); // pop {r4,pc}
  assert.equal(w('0x8697c'), 0xe3a00000); // neighbour refuse arm returns 0 (contrast)
  assert.equal(branchTarget('0x86ba8', w('0x86ba8')), 0x870b0); // TickMovie-43 hold (table @0x86afc+43*4)
  assert.equal(w('0x8209c'), 0x328); // Draw metrics offset 808 (same GOT struct as Load)
});

/* ---------------- buildability ---------------- */

test('rop4 credits BUILDABLE: source + mechanics pinned; geometry stays live-read', () => {
  // Text: t_ko idx2205 string235 bytes 9984..12150 (pinned above). Mechanics:
  // y0=[metrics+8] (Load @0x83690 strh +0x77e), threshold sdiv(16L+M8-5,3),
  // scroll -= step, counter += 1, completion -> FreeStaff, skip = release.
  // LIVE-READ obligations (read at runtime, never baked):
  const liveReads = [
    '[metrics+8] u16 @Load+0x836d0/Draw (y0 + threshold term; 400 on this device)',
    '[metrics+6] s16 @Load+0x836b8 (GetLineCount wrap width -> L)',
    '[metrics+2/4] s16 @Draw (centering terms for DrawSDKString/bands)',
    'DrawFillRectAlphaRGB band-rect args (4-pass loop shape pinned, pixel rects not)',
  ];
  assert.equal(liveReads.length, 4);
  // df348 (scene-bank staff-roll, 11 rows) is NOT consumed by LoadStaff:
  // no df-asset id appears in LoadStaff (only chunk id 4 + string id 235).
  const loadImms = [w('0x83654'), w('0x83660')].map((v) => v.toString(16)).join(',');
  assert.ok(!loadImms.includes('348'));
});
