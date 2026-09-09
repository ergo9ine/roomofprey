/** RoP4 collect-popup position: struct decode replacing the (187,164) labelled fallback.
 *
 *  HEADLINE FIRST AND LOUDLY: with the fixture halves (W=400,H=240, the
 *  ROP4_PACK.logical playfield) the decoded native formula gives icon
 *  (20,55) — NOT the port fallback (187,164). No term is missing: both
 *  writers into the struct fields are pinned below and both store literal
 *  0 (re-applied per scene load); the u16/s16 wraps do not move 20/55;
 *  an X/Y swap would give (55,20), still not the fallback. The fallback
 *  was never a measurement — it is host-invented centering (26-wide icon
 *  over the invented x60/w280 chrome bar: 60+(280-26)/2=187,
 *  196-28-4=164). Do NOT reconcile by adjusting.
 *
 *  Decode (all `libroomofprey4.arm32`, ARM, file-virtual addresses):
 *  - Draw routine: collect-popup draw @0x9544c (sole BL caller binary-wide:
 *    bl @0x962f4 -> @0x9544c, unconditional).
 *  - Struct S = [P+0xc0], P = [GOT+0x328] (cGVar global; same GOT base
 *    0xf1b58 + index 0x328 as InitVar's Camera base — proven, not assumed).
 *    S is the 0x188 heap layout object: operator new(0x188) @0x986f8
 *    (mov r0,#0x188 @0x986f4) -> ctor @0x9784c @0x98700 ->
 *    str r8,[r2,#0xc0] @0x98710 ([P+0xc0] := S).
 *  - Reads: @0x9563c ldr r3,[sp,#0x54] (X) + @0x95640 ldr r5,[sp,#0x50]
 *    (Y), feeding bl @0x9e63c @0x95694 as r2=(s16)X / r3=(s16)Y.
 *    The slots hold X=(u16)(S+0x7c + 0x14), Y=(u16)(S+0x80 + 0x37):
 *    arithmetic FOLLOWS (add #0x14 @0x955fc / add #0x37 @0x955f8, u16
 *    truncation lsl#16/lsr#16 @0x95600-0x9560c, s16 sign-extend at use
 *    @0x9564c-0x9566c) — never used as-is.
 *  - Writers into S+0x7c/S+0x80 (every store with an S-traced base):
 *    ctor @0x9784c (str r5,[r4,#0x7c] @0x97888 + [r4,#0x80] @0x97870,
 *    r5=0) and init @0x968c8 (str r5,[r0,#0x7c] @0x968d4 + [r0,#0x80]
 *    @0x968d0, r5=0) — both IMMEDIATE-zero -> CONSTANT-RAM. The init
 *    reaches S provably: [P+0xc0] @0x970f8 -> dispatcher @0x96d00 ->
 *    LoadGameRes @0x96b54 (@0x96e20) -> @0x968c8 (@0x96bbc), and
 *    @0x96944 (@0x96e48) -> @0x968c8 (@0x96974). SetCollectPopup
 *    @0x95d6c stores NOTHING at +0x7c/+0x80 (census pinned).
 *    Same-body DEVICE-DERIVED siblings: S+0x8c := W-0x28 (@0x968e8),
 *    S+0x90 := H (@0x96918), S+0x84 := (W-40)>>1 (@0x96910),
 *    S+0x88 := H>>1 (@0x96914), via getGraphics @0x97c1c <-
 *    framebuffer <- JNI nativeInitDisplay @0xdbf34. Never bake W/H.
 *  - Dispatch PC+8 applied: addls pc,pc,r1,lsl#2 @0x95594 -> base
 *    PC+8 = @0x9559c (case 0 -> @0x958f0); the addls+4 slot @0x95598 is
 *    the DEFAULT (b @0x95618), NOT case 0. Cases: 1 -> @0x95968,
 *    2 -> @0x95a3c. All four arms compute IDENTICAL (X,Y) slots (pinned
 *    store triples); only icon gating + child slot differ. Kind-3 adds a
 *    device-derived second-phase box @0x95b14: X=(S7c+S8c)-0x88 = W-176,
 *    Y=(S80+S90)-0x7c = H-124 (u16 wrap).
 *  - Text: x = S7c+0x5a = 90 ALWAYS; y = S80+0x28 = 40 (image path,
 *    @0x956c0) or S80+0x3a = 58 (text-only, @0x95760/@0x958b8); pair
 *    travels intact (r1,r2) through @0x7dad8 -> @0x7d310 -> @0x7c6d8.
 *  - VERDICT: POSITION BUILDABLE, SIZE/TEXT-BOX BLOCKED (no box w/h
 *    immediates exist on the blit paths — 0x12/0x12 vs 0x64/0x64 select
 *    the @0x9e63c backend, dims come from the child struct; no line
 *    word identified in the @0x7c6d8 chain).
 *
 *  Owns: this file + tests/fixtures/rop4-popup-position/. Reads (never
 *  writes): .analysis/rop4/native/libroomofprey4.arm32. No image opened:
 *  instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-popup-position', 'popup-position.json'), 'utf8'));

import { layoutRoP4ItemPopup, popupIconPlacement } from '../src/render/rop4/itempopup.js';

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const w = (hexAddr) => guestW32(parseInt(hexAddr, 16));

/* ---------------- the two reads + their slot arithmetic ---------------- */

test('rop4 popup-position: @0x9563c/@0x95640 read struct-driven slots, arithmetic follows', () => {
  assert.equal(w('0x9563c'), 0xe59d3054, '@0x9563c ldr r3,[sp,#0x54] (X)');
  assert.equal(w('0x95640'), 0xe59d5050, '@0x95640 ldr r5,[sp,#0x50] (Y)');
  // Slot fills: X base +0x14, Y base +0x37, then u16 truncation.
  assert.equal(w('0x955fc'), 0xe2811014, 'add r1,r1,#0x14 @0x955fc (X +20)');
  assert.equal(w('0x955f8'), 0xe2833037, 'add r3,r3,#0x37 @0x955f8 (Y +55)');
  assert.equal(w('0x95600'), 0xe1a0c801, 'lsl ip,r1,#0x10 @0x95600 (u16 trunc hi)');
  assert.equal(w('0x95604'), 0xe1a03803, 'lsl r3,r3,#0x10 @0x95604 (u16 trunc hi)');
  assert.equal(w('0x95608'), 0xe1a0c82c, 'lsr ip,ip,#0x10 @0x95608 (u16 trunc lo)');
  assert.equal(w('0x9560c'), 0xe1a03823, 'lsr r3,r3,#0x10 @0x9560c (u16 trunc lo)');
  assert.equal(w('0x95610'), 0xe58dc054, 'str ip,[sp,#0x54] @0x95610 (X slot)');
  assert.equal(w('0x95614'), 0xe58d3050, 'str r3,[sp,#0x50] @0x95614 (Y slot)');
  // s16 sign-extend at the blit use (NOT as-is).
  assert.equal(w('0x9564c'), 0xe1a02803, 'lsl r2,r3,#0x10 @0x9564c (s16 hi)');
  assert.equal(w('0x95650'), 0xe1a03805, 'lsl r3,r5,#0x10 @0x95650 (s16 hi)');
  assert.equal(w('0x95668'), 0xe1a02842, 'asr r2,r2,#0x10 @0x95668 (s16 lo)');
  assert.equal(w('0x9566c'), 0xe1a03843, 'asr r3,r3,#0x10 @0x9566c (s16 lo)');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, 'bl @0x95694 -> image blit @0x9e63c');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, 'bl @0x95630 -> child fetch @0x9ad80');
  // Draw routine + sole unconditional caller.
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, 'bl @0x962f4 -> popup draw @0x9544c');
});

test('rop4 popup-position: struct base S = [P+0xc0], P = [GOT+0x328]', () => {
  // Shared position block: base register r1 holds S.
  assert.equal(w('0x955e0'), 0xe59510c0, 'ldr r1,[r5,#0xc0] @0x955e0 (S, base r1)');
  assert.equal(w('0x955ec'), 0xe5913080, 'ldr r3,[r1,#0x80] @0x955ec (Y base S+0x80)');
  assert.equal(w('0x955f0'), 0xe591107c, 'ldr r1,[r1,#0x7c] @0x955f0 (X base S+0x7c)');
  // P reloaded from the GOT by index; the index pool word is 0x328.
  assert.equal(w('0x955b8'), 0xe7975000, 'ldr r5,[r7,r0] @0x955b8 (P = [GOT+0x328])');
  assert.equal(guestW32(0x95d5c), 0x328, 'pool @0x95d5c = 0x328 ([sp,#0x44] const)');
  assert.equal(guestW32(0x98784), 0x328, 'factory pool @0x98784 = 0x328 (same P)');
  assert.equal(guestW32(0x97120), 0x328, 'dispatcher pool @0x97120 = 0x328 (same P)');
  // Fixture cross-pins every read word.
  for (const [a, word] of Object.entries(FIX.words)) {
    assert.equal(w(a), parseInt(word, 16), `fixture word @${a}`);
  }
});

/* ---------------- writers: ctor + init, both literal-zero ---------------- */

test('rop4 popup-position: S allocated once (new 0x188 + ctor @0x9784c -> [P+0xc0])', () => {
  assert.equal(w('0x986f4'), 0xe3a00f62, 'mov r0,#0x188 @0x986f4 (S size 392)');
  assert.equal(guestBranchTarget(0x986f8), 0x61514, 'bl @0x986f8 -> operator new @0x61514');
  assert.equal(guestBranchTarget(0x98700), 0x9784c, 'bl @0x98700 -> S ctor @0x9784c');
  assert.equal(w('0x98710'), 0xe58280c0, 'str r8,[r2,#0xc0] @0x98710 ([P+0xc0] := S)');
});

test('rop4 popup-position: ctor zeroes S+0x7c/S+0x80 (CONSTANT-RAM)', () => {
  assert.equal(w('0x9786c'), 0xe3a05000, 'mov r5,#0 @0x9786c (zero source)');
  assert.equal(w('0x97888'), 0xe584507c, 'str r5,[r4,#0x7c] @0x97888 (S+0x7c := 0)');
  assert.equal(w('0x97870'), 0xe5845080, 'str r5,[r4,#0x80] @0x97870 (S+0x80 := 0)');
});

test('rop4 popup-position: init @0x968c8 re-zeroes S+0x7c/S+0x80, derives S+0x8c/90/84/88 live', () => {
  assert.equal(w('0x968cc'), 0xe3a05000, 'mov r5,#0 @0x968cc (zero source)');
  assert.equal(w('0x968d4'), 0xe580507c, 'str r5,[r0,#0x7c] @0x968d4 (S+0x7c := 0)');
  assert.equal(w('0x968d0'), 0xe5805080, 'str r5,[r0,#0x80] @0x968d0 (S+0x80 := 0)');
  assert.equal(guestBranchTarget(0x968dc), 0x97c1c, 'bl @0x968dc -> getGraphics @0x97c1c');
  assert.equal(guestBranchTarget(0x968ec), 0x97c1c, 'bl @0x968ec -> getGraphics @0x97c1c');
  assert.equal(w('0x968e0'), 0xe5903020, 'ldr r3,[r0,#0x20] @0x968e0 (W)');
  assert.equal(w('0x968e4'), 0xe2433028, 'sub r3,r3,#0x28 @0x968e4 (-40)');
  assert.equal(w('0x968e8'), 0xe584308c, 'str r3,[r4,#0x8c] @0x968e8 (S+0x8c := W-40, DEVICE)');
  assert.equal(w('0x968f4'), 0xe5903024, 'ldr r3,[r0,#0x24] @0x968f4 (H)');
  assert.equal(w('0x96904'), 0xe08220c3, 'add r2,r2,r3,asr#1 @0x96904 (H>>1)');
  assert.equal(w('0x96908'), 0xe08110c0, 'add r1,r1,r0,asr#1 @0x96908 ((W-40)>>1)');
  assert.equal(w('0x96910'), 0xe5841084, 'str r1,[r4,#0x84] @0x96910 (DEVICE)');
  assert.equal(w('0x96914'), 0xe5842088, 'str r2,[r4,#0x88] @0x96914 (DEVICE)');
  assert.equal(w('0x96918'), 0xe5843090, 'str r3,[r4,#0x90] @0x96918 (S+0x90 := H, DEVICE)');
  // S provably reaches the init: [P+0xc0] -> dispatcher -> LoadGameRes/init.
  assert.equal(guestBranchTarget(0x96974), 0x968c8, 'bl @0x96974 -> @0x968c8 (@0x96944 path)');
  assert.equal(guestBranchTarget(0x96bbc), 0x968c8, 'bl @0x96bbc -> @0x968c8 (LoadGameRes path)');
  assert.equal(guestBranchTarget(0x96e48), 0x96944, 'bl @0x96e48 -> @0x96944');
  // getGraphics shape + JNI root (never bake W/H).
  for (const [a, word] of [
    ['0x97c1c', 0xe59f3014], ['0x97c20', 0xe59f2014], ['0x97c24', 0xe08f3003],
    ['0x97c28', 0xe7932002], ['0x97c2c', 0xe5923000], ['0x97c30', 0xe5930038],
  ]) assert.equal(w(a), word, `getGraphics @0x97c1c word @${a}`);
  assert.equal(w('0xdbf84'), 0xeb000e0a, 'bl @0xdbf84 -> setWIPIDisplayInfo @0xdf7b4 (nativeInitDisplay @0xdbf34)');
  assert.equal(w('0xdbf7c'), 0xe59d1048, 'ldr r1,[sp,#0x48] @0xdbf7c (JNI width arg)');
  assert.equal(w('0xdbf80'), 0xe59d204c, 'ldr r2,[sp,#0x4c] @0xdbf80 (JNI height arg)');
});

test('rop4 popup-position: SetCollectPopup stores nothing at S+0x7c/+0x80', () => {
  // Negative census over 0x95d6c-0x95ea4: no word encodes
  // str [Rn,#0x7c] or str [Rn,#0x80] (STR word-imm, any base incl. sp).
  // Exact matcher: STR (word, immediate, offset mode): bits27-26=01,
  // I=0, P=1, B=0, W=0, L=0 -> (wd&0x0f700000)==0x05800000; U selects sign.
  const hits = [];
  for (let a = 0x95d6c; a < 0x95ea8; a += 4) {
    const wd = guestW32(a);
    if ((wd & 0x0f700000) !== 0x05800000) continue;
    const off = (wd & 0x00800000) ? (wd & 0xfff) : -(wd & 0xfff);
    if (off === 0x7c || off === 0x80) hits.push(a.toString(16));
  }
  assert.deepEqual(hits, [], 'no +0x7c/+0x80 store in SetCollectPopup @0x95d6c-0x95ea4');
  // Tail writers pinned (kind immediates + guards).
  assert.equal(w('0x886ec'), 0xe3a01000, 'mov r1,#0 @0x886ec (op48 kind 0)');
  assert.equal(guestBranchTarget(0x886fc), 0x95d6c, '@0x886fc -> SetCollectPopup');
  assert.equal(w('0x87dec'), 0xe3a01002, 'mov r1,#2 @0x87dec (keyword kind 2)');
  assert.equal(guestBranchTarget(0x87df4), 0x95d6c, '@0x87df4 -> SetCollectPopup');
  assert.equal(w('0x87e90'), 0xe3a01003, 'mov r1,#3 @0x87e90 (sibling kind 3)');
  assert.equal(guestBranchTarget(0x87e98), 0x95d6c, '@0x87e98 -> SetCollectPopup');
});

/* ---------------- dispatch PC+8 + per-kind arms ---------------- */

test('rop4 popup-position: kind dispatch applies PC+8 (DEFAULT is addls+4, not case 0)', () => {
  assert.equal(w('0x95590'), 0xe3510003, 'cmp r1,#3 @0x95590 (kind guard)');
  assert.equal(w('0x95594'), 0x908ff101, 'addls pc,pc,r1,lsl#2 @0x95594');
  // PC+8 = @0x9559c = case 0. The addls+4 slot @0x95598 runs ONLY when
  // LS fails (kind > 3): it is the DEFAULT.
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95598 -> @0x95618');
  assert.equal(guestBranchTarget(0x9559c), 0x958f0, 'case 0 -> @0x958f0 (item)');
  assert.equal(guestBranchTarget(0x955a0), 0x95968, 'case 1 -> @0x95968 (profile)');
  assert.equal(guestBranchTarget(0x955a4), 0x95a3c, 'case 2 -> @0x95a3c (keyword)');
  // Kind-3 entry falls into the shared position block, then the shared gate.
  assert.equal(w('0x955ac'), 0xe59d0044, 'kind-3 entry @0x955ac');
  assert.equal(w('0x955b0'), 0xe5d32002, 'kind-3 @0x955b0 ldrb r2,[r3,#2] (live byte)');
  assert.equal(w('0x955bc'), 0xe3a0a003, 'mov sl,#3 @0x955bc (kind-3 child slot)');
  assert.equal(w('0x955c0'), 0xe58da058, 'str sl,[sp,#0x58] @0x955c0');
  assert.equal(guestBranchTarget(0x955dc), 0x77748, 'bl @0x955dc (shared pre-position)');
  assert.equal(w('0x95618'), 0xe3520000, 'shared gate cmp r2,#0 @0x95618');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'beq @0x9561c -> text-only @0x957e4');
});

test('rop4 popup-position: every kind arm computes identical (X,Y) slots', () => {
  // Kind-0 @0x958f0: same S+0x7c/+0x80, same +0x14/+0x37, same slots.
  assert.equal(w('0x958f0'), 0xe59d0044, 'kind-0 @0x958f0');
  assert.equal(w('0x95918'), 0xe59510c0, 'kind-0 ldr r1,[r5,#0xc0] @0x95918 (S)');
  assert.equal(w('0x95928'), 0xe591c07c, 'kind-0 ldr ip,[r1,#0x7c] @0x95928');
  assert.equal(w('0x95924'), 0xe5913080, 'kind-0 ldr r3,[r1,#0x80] @0x95924');
  assert.equal(w('0x95938'), 0xe28cc014, 'kind-0 add ip,ip,#0x14 @0x95938');
  assert.equal(w('0x95930'), 0xe2833037, 'kind-0 add r3,r3,#0x37 @0x95930');
  assert.equal(w('0x95954'), 0xe58dc054, 'kind-0 str ip,[sp,#0x54] @0x95954');
  assert.equal(w('0x95958'), 0xe58d3050, 'kind-0 str r3,[sp,#0x50] @0x95958');
  // Kind-0 icon gate (CONDITIONAL on the live list flag).
  assert.equal(w('0x95950'), 0xe3520000, 'kind-0 cmp r2,#0 @0x95950');
  assert.equal(guestBranchTarget(0x95960), 0x95620, 'kind-0 bne @0x95960 -> image @0x95620');
  assert.equal(guestBranchTarget(0x95964), 0x957e4, 'kind-0 b @0x95964 -> text-only @0x957e4');
  // Kind-1 @0x95968: same slots; condition FORCED true.
  assert.equal(w('0x959ac'), 0xe59520c0, 'kind-1 ldr r2,[r5,#0xc0] @0x959ac (S)');
  assert.equal(w('0x959bc'), 0xe592c07c, 'kind-1 ldr ip,[r2,#0x7c] @0x959bc');
  assert.equal(w('0x959b8'), 0xe5923080, 'kind-1 ldr r3,[r2,#0x80] @0x959b8');
  assert.equal(w('0x959c0'), 0xe3a02001, 'kind-1 mov r2,#1 @0x959c0 (forced)');
  assert.equal(w('0x959c4'), 0xe2833037, 'kind-1 add r3,r3,#0x37 @0x959c4');
  assert.equal(w('0x959c8'), 0xe28cc014, 'kind-1 add ip,ip,#0x14 @0x959c8');
  assert.equal(w('0x959dc'), 0xe58d2058, 'kind-1 str r2,[sp,#0x58] @0x959dc (=1)');
  assert.equal(w('0x959e0'), 0xe58dc054, 'kind-1 str ip,[sp,#0x54] @0x959e0');
  assert.equal(w('0x959e4'), 0xe58d3050, 'kind-1 str r3,[sp,#0x50] @0x959e4');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne @0x95a34 -> image (always)');
  assert.equal(guestBranchTarget(0x95a38), 0x957e4, 'kind-1 b @0x95a38 -> text-only (dead)');
  // Kind-2 @0x95a3c: child slot 2, rejoins the shared gate.
  assert.equal(w('0x95a3c'), 0xe59da044, 'kind-2 @0x95a3c');
  assert.equal(w('0x95a44'), 0xe3a0c002, 'kind-2 mov ip,#2 @0x95a44');
  assert.equal(w('0x95a58'), 0xe58dc058, 'kind-2 str ip,[sp,#0x58] @0x95a58 (=2)');
  assert.equal(guestBranchTarget(0x95a68), 0x955dc, 'kind-2 b @0x95a68 -> shared @0x955dc');
  // Text-only path re-reads the SAME slots (no per-kind offset anywhere).
  assert.equal(w('0x957e8'), 0xe59d0054, '@0x957e8 ldr r0,[sp,#0x54] (text X)');
  assert.equal(w('0x957ec'), 0xe59d5050, '@0x957ec ldr r5,[sp,#0x50] (text Y)');
});

/* ---------------- formula evaluated at the fixture halves ---------------- */

function popupStructAtFixture(W, H) {
  // Both writers store literal 0 to +0x7c/+0x80; device fields from @0x968c8.
  return { s7c: 0, s80: 0, s84: (W - 40) >> 1, s88: H >> 1, s8c: W - 40, s90: H };
}
const u16 = (v) => v & 0xffff;
const s16 = (v) => { const u = v & 0xffff; return u >= 0x8000 ? u - 0x10000 : u; };

test('rop4 popup-position: formula says (20,55), port matches decoded rule', () => {
  const { W, H } = FIX.crossCheck.fixtureHalves;
  assert.deepEqual([W, H], [400, 240], 'fixture halves = ROP4 400x240 logical');
  const S = popupStructAtFixture(W, H);
  assert.deepEqual([S.s8c, S.s90, S.s84, S.s88], [360, 240, 180, 120], 'device fields at fixture halves');
  const X = s16(u16(S.s7c + 0x14));
  const Y = s16(u16(S.s80 + 0x37));
  assert.deepEqual([X, Y], [20, 55], 'native icon position at fixture halves');
  assert.deepEqual(FIX.crossCheck.evalAtFixtureHalves.icon, [20, 55], 'fixture pins (20,55)');
  // move back means: falling back to invented centering (187,164) over the chrome bar instead of decoded struct S (+0x14,+0x37).
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  const placed = popupIconPlacement(layout);
  assert.deepEqual([placed.x, placed.y], [20, 55], 'port icon placement matches decoded native rule (20,55)');
  assert.deepEqual([placed.x, placed.y], [X, Y], 'port matches native formula evaluated at fixture halves');
});

test('rop4 popup-position: kind-3 box + all text pairs evaluated (device parts parametric)', () => {
  const { W, H } = FIX.crossCheck.fixtureHalves;
  const S = popupStructAtFixture(W, H);
  // Kind-3 second-phase box @0x95b14 (u16 wrap): X=(S7c+S8c)-0x88, Y=(S80+S90)-0x7c.
  assert.equal(w('0x95b40'), 0xe24cc088, 'sub ip,ip,#0x88 @0x95b40');
  assert.equal(w('0x95b44'), 0xe243307c, 'sub r3,r3,#0x7c @0x95b44');
  assert.deepEqual([u16(S.s7c + S.s8c - 0x88), u16(S.s80 + S.s90 - 0x7c)], [224, 116], 'kind-3 box at fixture halves');
  // Text pairs: x = S7c+0x5a always; y = S80+0x28 (image) / +0x3a (text-only).
  assert.equal(w('0x956c0'), 0xe2822028, 'add r2,r2,#0x28 @0x956c0 (image-path y)');
  assert.equal(w('0x956c4'), 0xe281105a, 'add r1,r1,#0x5a @0x956c4 (x)');
  assert.equal(w('0x95760'), 0xe282203a, 'add r2,r2,#0x3a @0x95760 (text-only y)');
  assert.equal(w('0x95774'), 0xe285505a, 'add r5,r5,#0x5a @0x95774 (x)');
  assert.deepEqual([S.s7c + 0x5a, S.s80 + 0x28], [90, 40], 'image-path text at fixture halves');
  assert.deepEqual([S.s7c + 0x5a, S.s80 + 0x3a], [90, 58], 'text-only origin at fixture halves');
  // Text backend chain preserves (r1,r2) to @0x7c6d8.
  assert.equal(guestBranchTarget(0x95790), 0x7dad8, 'bl @0x95790 -> @0x7dad8');
  assert.equal(guestBranchTarget(0x958e8), 0x7dad8, 'bl @0x958e8 -> @0x7dad8');
  assert.equal(guestBranchTarget(0x9571c), 0x7c6d8, 'bl @0x9571c -> @0x7c6d8');
  // Fixture evaluations pinned.
  const ev = FIX.crossCheck.evalAtFixtureHalves;
  assert.deepEqual([ev.textImage, ev.textOnly, ev.kind3Box, ev.kind3Text],
    [[90, 40], [90, 58], [224, 116], [305, 118]], 'fixture text/box evaluations');
});

/* ---------------- BL-target closure: no box w/h, no line word ---------------- */

test('rop4 popup-position: draw BL-target closure (box w/h + line budget refused)', () => {
  const lo = 0x9544c;
  const hi = 0x95c80;
  const targets = new Set();
  for (let a = lo; a < hi; a += 4) {
    const word = guestW32(a);
    if ((word & 0x0f000000) === 0x0b000000) targets.add(guestBranchTarget(a));
  }
  const want = Object.keys(FIX.closure.blTargets)
    .map((s) => parseInt(s, 16)).sort((x, y) => x - y);
  // @0x7d310 is reached only via @0x7dad8 (one hop out; FIX.closure.secondHop).
  assert.deepEqual([...targets].sort((x, y) => x - y), want, 'only BL callees, no fill-rect/height');
  // Backend-select words (NOT dims): 0x12/0x12 vs 0x64/0x64.
  assert.equal(w('0x95658'), 0xe3a0c012, 'mov ip,#0x12 @0x95658 (icon blit mode word)');
  assert.equal(w('0x95b88'), 0xe3a0c064, 'mov ip,#0x64 @0x95b88 (kind-3 box mode word)');
  // @0x9e63c dispatches backends on exactly these words.
  assert.equal(guestW32(0x9e658), 0xe3540064, 'cmp r4,#0x64 @0x9e658');
  assert.equal(guestW32(0x9e65c), 0x035c0064, 'cmpeq ip,#0x64 @0x9e65c');
});

test('rop4 popup-position: fixture pins no pixel outside the evaluated-formula section', () => {
  assert.ok(Array.isArray(FIX.refused) && FIX.refused.length >= 4, 'refused list present');
  // Numerals named x/y/W/H/icon may ONLY appear under evaluation keys
  // (eval*, fallback*, *Halves) — never as standalone pinned geometry.
  const bad = [];
  const walk = (node, trail) => {
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${trail}[${i}]`));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, `${trail}.${k}`);
      return;
    }
    if (typeof node === 'number' && /^(x|y|w|h|W|H|icon)$/.test(trail.split('.').pop().replace(/\[\d+\]$/, ''))) {
      if (!/eval|fallback|halves/i.test(trail)) bad.push(`${trail}=${node}`);
    }
  };
  walk(FIX, '$');
  assert.deepEqual(bad, [], 'all x/y/W/H/icon numerals live under eval/fallback/halves keys');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
