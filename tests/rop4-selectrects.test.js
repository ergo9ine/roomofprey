/** RoP4 DrawSelect @0x85f54 bar-placement immediates: IMMEDIATE vs RAM-DERIVED.
 *
 * VERDICT: every bar coordinate splits cleanly. The pitch, the four
 * x-centering constants, the 106/107 y-base and the two y-biases are
 * instruction-stream IMMEDIATES (pinned below with words + addresses). The
 * four layout inputs (U16[S+2], U16[S+4], S16[S+6], U16[S+8],
 * S = [cGVar+#0x98]) are RAM reads — but two of them are constant-zero:
 * Scene::InitVar @0xa7a04 writes S+2 := 0 (@0xa7a9c) and S+4 := 0
 * (@0xa7a44) from `mov r5,#0 @0xa7a1c`, once per scene load (LoadScene tail
 * `b @0xa7a04 @0xab58c`). Only S+6/S+8 are live: S+6 := [graphics+#0x20] -
 * 0x28 (@0xa7a64), S+8 := [graphics+#0x24] (@0xa7a48), graphics =
 * GameImpl::getGraphics @0x97c1c. InitVar is the ONLY function image-wide
 * (3945 sized functions scanned) storing into the [cGVar+0x98] struct, and
 * S itself is allocated once per scene load (Camera, 0xf8 bytes, operator
 * new @0x61514 + ctor @0xa8f38, `str sl,[r6,#0x98] @0xab5dc` when null).
 *
 * Dispatch correction (vs drawselect-audit.md, which read the `bls` arms as
 * "ops <= 106"): `sub rN,op,#0x6a; lsl #0x10; cmp #0x10000; bls` is taken
 * iff (op-0x6a)<<16 <= 0x10000 unsigned, i.e. op in {106,107} — NOT
 * ops<=106. So ops 106/107 share the y0 = U16[S+4]+61 arm AND the sl-switch
 * x arm, while ops 104/105 share the y0 = U16[S+4]+U16[S+8]+bias arm AND
 * the single-constant (-0x3f) x arm. Both dispatch sites pinned.
 *
 * What this does NOT pin (refused — would be guessing): absolute pixel
 * origins (need live S+6/S+8 from the device graphics object); bar
 * width/height (DrawSelect paints text origins via DrawOutText only — the
 * BL-target scan below proves no fill-rect / image-clip callee exists, so
 * no height immediate exists to pin); touchable pixel rects (native touch
 * answers by component id + sub-index via onReleasedComponent, not pixels);
 * the graphics+0x20/+0x24 ultimate source (next hop below InitVar).
 *
 * Consequence: static tap rects stay underivable (fail-closed stands), but
 * the gap is now two live halfwords wide, not "everything": pitch 31,
 * C in {0x3f | 0x3b/0x36/0x39}, y-base 61, biases -88/-57 are exact.
 *
 * Owns: this file + tests/fixtures/rop4-selectrects/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32. No image is ever opened:
 * instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-selectrects', 'selectrects.json'), 'utf8'));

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

/* ---------------- immediates: x-centering constants ---------------- */
test('rop4 selectrects: x-centering immediates (C per op group / bar)', () => {
  for (const e of FIX.immediates.filter((x) => x.role.startsWith('x-centering'))) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.asm} (${e.role})`);
  }
  assert.equal(w('0x86098'), 0xe241303f, 'sub r3,r1,#0x3f @0x86098 (ops 104/105, every bar)');
  assert.equal(w('0x86154'), 0xe241303b, 'sub r3,r1,#0x3b @0x86154 (ops 106/107 sl=0)');
  assert.equal(w('0x861d0'), 0xe2413036, 'sub r3,r1,#0x36 @0x861d0 (ops 106/107 sl=1)');
  assert.equal(w('0x861ac'), 0xe2413039, 'sub r3,r1,#0x39 @0x861ac (ops 106/107 sl=2)');
  // Each centering sub feeds the same halving add (+(S16[S+6] asr 1)).
  for (const a of ['0x8609c', '0x86158', '0x861b0', '0x861d4']) {
    assert.equal(w(a), 0xe08330c2, `add r3,r3,r2,asr#1 @${a}`);
  }
});

/* ---------------- immediates: pitch, y-base, y-biases ---------------- */
test('rop4 selectrects: pitch + y-base + y-bias immediates', () => {
  assert.equal(w('0x860ec'), 0xe288801f, 'add r8,r8,#0x1f @0x860ec (row pitch 31)');
  assert.equal(w('0x86118'), 0xe288803d, 'add r8,r8,#0x3d @0x86118 (y0 base +61, ops 106/107)');
  assert.equal(w('0x85fe4'), 0xe3a02cff, 'mov r2,#0xff00 @0x85fe4');
  assert.equal(w('0x85ff4'), 0xe28220a8, 'add r2,r2,#0xa8 @0x85ff4 (-> 0xffa8 = -88)');
  assert.equal(w('0x85fe8'), 0xe3a03801, 'mov r3,#0x10000 @0x85fe8');
  assert.equal(w('0x85ffc'), 0xe2433039, 'sub r3,r3,#0x39 @0x85ffc (-> 0xffc7 = -57)');
  assert.equal(w('0x85ff8'), 0xe3510068, 'cmp r1,#0x68 @0x85ff8 (op == 104)');
  assert.equal(w('0x86004'), 0x01a03002, 'moveq r3,r2 @0x86004 (op104 takes -88, else -57)');
});

/* ---------------- dispatch: {106,107} vs the rest ---------------- */
test('rop4 selectrects: op dispatch words (both sites)', () => {
  for (const e of FIX.dispatch.sites) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.meaning}`);
  }
  assert.equal(guestBranchTarget(0x85fdc), 0x8610c, 'y-dispatch bls @0x85fdc -> @0x8610c');
  assert.equal(guestBranchTarget(0x86088), 0x86128, 'x-dispatch bls @0x86088 -> @0x86128');
});

test('rop4 selectrects: dispatch idiom selects exactly {106,107}', () => {
  // (op-0x6a)<<16 <= 0x10000 unsigned  <=>  op-0x6a in {0,1}.
  const taken = (op) => (((op - 0x6a) << 16) >>> 0) <= 0x10000;
  assert.deepEqual([104, 105, 106, 107].map(taken), [false, false, true, true]);
  for (const op of [0, 0x67, 0x6c, 0xff]) assert.equal(taken(op), false, `op ${op} falls through`);
});

/* ---------------- RAM reads: the four layout cells ---------------- */
test('rop4 selectrects: RAM read words (S = [cGVar+#0x98])', () => {
  for (const e of FIX.ramReads) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `${e.addr} ${e.asm} (${e.role})`);
  }
});

/* ---------------- writers: S+2/S+4 are constant zero ---------------- */
test('rop4 selectrects: InitVar zeroes S+2 and S+4 (constants, not device data)', () => {
  assert.equal(w('0xa7a1c'), 0xe3a05000, 'mov r5,#0 @0xa7a1c (zero source)');
  assert.equal(w('0xa7a9c'), 0xe1c250b2, 'strh r5,[r2,#2] @0xa7a9c (S+2 := 0)');
  assert.equal(w('0xa7a44'), 0xe1c650b4, 'strh r5,[r6,#4] @0xa7a44 (S+4 := 0)');
  assert.equal(w('0xa7a34'), 0xe5947098, 'ldr r7,[r4,#0x98] @0xa7a34 (S base, r4=cGVar)');
  assert.equal(w('0xa7a3c'), 0xe5946098, 'ldr r6,[r4,#0x98] @0xa7a3c (S base)');
  assert.equal(w('0xa7a58'), 0xe5942098, 'ldr r2,[r4,#0x98] @0xa7a58 (S base)');
});

test('rop4 selectrects: InitVar S+6/S+8 come from the live graphics object', () => {
  assert.equal(guestBranchTarget(0xa7a38), 0x97c1c, 'bl @0xa7a38 -> GameImpl::getGraphics @0x97c1c');
  assert.equal(guestBranchTarget(0xa7a4c), 0x97c1c, 'bl @0xa7a4c -> GameImpl::getGraphics @0x97c1c');
  assert.equal(w('0xa7a40'), 0xe1d002b4, 'ldrh r0,[r0,#0x24] @0xa7a40 (graphics+0x24)');
  assert.equal(w('0xa7a48'), 0xe1c700b8, 'strh r0,[r7,#8] @0xa7a48 (S+8 := live)');
  assert.equal(w('0xa7a54'), 0xe5901020, 'ldr r1,[r0,#0x20] @0xa7a54 (graphics+0x20)');
  assert.equal(w('0xa7a60'), 0xe2411028, 'sub r1,r1,#0x28 @0xa7a60 (-40)');
  assert.equal(w('0xa7a64'), 0xe1c610b6, 'strh r1,[r6,#6] @0xa7a64 (S+6 := live)');
});

test('rop4 selectrects: S allocated once per scene load (Camera 0xf8)', () => {
  const alloc = FIX.writers.alloc;
  for (const [a, word] of Object.entries(alloc.words)) {
    assert.equal(w(a), parseInt(word, 16), `alloc word @${a}`);
  }
  assert.equal(guestBranchTarget(0xab5d0), 0x61514, 'bl @0xab5d0 -> operator new @0x61514');
  assert.equal(guestBranchTarget(0xab5d8), 0xa8f38, 'bl @0xab5d8 -> Camera ctor @0xa8f38');
  assert.equal(guestBranchTarget(0xab58c), 0xa7a04, 'LoadScene tail b @0xab58c -> InitVar @0xa7a04');
});

/* ---------------- callee closure: no rect/height exists to pin ---------------- */
test('rop4 selectrects: DrawSelect BL-target closure (no fill-rect, no blit, no height)', () => {
  const lo = 0x85f54;
  const hi = 0x861e8;
  const targets = new Set();
  for (let a = lo; a < hi; a += 4) {
    const word = guestW32(a);
    if ((word & 0x0f000000) === 0x0b000000) targets.add(guestBranchTarget(a)); // BL any-cond
  }
  const want = FIX.blTargets.targets.map((s) => parseInt(s, 16)).sort((x, y) => x - y);
  assert.deepEqual([...targets].sort((x, y) => x - y), want,
    'only BL callees: GetCurSel/GetMaxSel/getString/SetOutColorType/DrawOutText/DrawSTimer/STimerPause/CloseEvtPopup');
  assert.equal(guestBranchTarget(0x86018), 0xab748, 'count: bl @0x86018 -> GetMaxSel @0xab748');
  assert.equal(guestBranchTarget(0x86060), 0xa00c8, 'string: bl @0x86060 -> getString @0xa00c8');
  assert.equal(guestBranchTarget(0x86074), 0x7c068, 'color: bl @0x86074 -> SetOutColorType @0x7c068');
  assert.equal(guestBranchTarget(0x860cc), 0x7d570, 'paint: bl @0x860cc -> DrawOutText @0x7d570 (sole text sink)');
});

/* ---------------- reduced origin model (derivation, not pixels) ---------------- */
function selectTextOrigin(op, sl, S6, S8) {
  // S+2/S+4 read 0 per the InitVar writer pins above; S6/S8 stay symbolic.
  const half = (v) => (v << 16) >> 16; // asr#1 input is s16 (ldrsh)
  const cx = (S6 >> 1);
  void half;
  if (op === 106 || op === 107) {
    const C = [0x3b, 0x36, 0x39][sl];
    return { x: cx - C, y: 61 + 31 * sl };
  }
  return { x: cx - 0x3f, y: S8 + (op === 104 ? -88 : -57) + 31 * sl };
}

test('rop4 selectrects: reduced origin model matches the decoded formulas', () => {
  assert.deepEqual(selectTextOrigin(106, 0, 0, 0), { x: -0x3b, y: 61 });
  assert.deepEqual(selectTextOrigin(106, 1, 0, 0), { x: -0x36, y: 92 });
  assert.deepEqual(selectTextOrigin(106, 2, 0, 0), { x: -0x39, y: 123 });
  assert.deepEqual(selectTextOrigin(107, 1, 100, 200), { x: 50 - 0x36, y: 92 });
  assert.deepEqual(selectTextOrigin(104, 0, 100, 200), { x: 50 - 0x3f, y: 200 - 88 });
  assert.deepEqual(selectTextOrigin(104, 2, 100, 200), { x: 50 - 0x3f, y: 200 - 88 + 62 });
  assert.deepEqual(selectTextOrigin(105, 1, 100, 200), { x: 50 - 0x3f, y: 200 - 57 + 31 });
});

test('rop4 selectrects: fixture pins no pixel it did not read', () => {
  assert.deepEqual(FIX.refused.length >= 4, true, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"w"\s*:\s*\d+/.test(blob), 'no width in fixture');
  assert.ok(!/"h"\s*:\s*\d+/.test(blob), 'no height in fixture');
});
