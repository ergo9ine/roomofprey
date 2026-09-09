/** RoP4 reader sweep: gd+0x50 (char mirror) and gd+0x376 (situ-B).
 *
 * Whole-binary sweep to the transition-cell bar (cf. spec-scene/params.md):
 * every BL *and* B (tail-call) in libroomofprey4.arm32 was enumerated
 * (12758 BL + 21954 B sites) and every caller of the dedicated getters,
 * the four generic bit accessors, and the wrapper entries was classified
 * by decoding the base offset at each call site. Direct LDR/STR-imm
 * offsets were swept too (zero `#0x376` hits binary-wide).
 *
 * What this pins (all green, read-only, no src/ writes):
 * - gd+0x50 reader = ONLY `bl @0x90260` at @0x9031c + @0x90404 (2 sites,
 *   no B-callers), plus the save-serialize halfword read @0x8e2f0 and the
 *   init/load writes. No cond, no TickMovie arm, no scenario-bank consumer.
 *   The @0x9031c site fires only for helper-arg 1 (render-side callers);
 *   ops 13/15 reach the helper @0x9027c with arg 0 (gd+5 arm), never the
 *   mirror-bit arm. Verdict: EFFECT, committed write-only model SURVIVES
 *   with a one-clause comment narrowing (see readers.md).
 * - gd+0x376 reader = ONLY `bl @0x90aa8` at @0x93604 (single caller,
 *   proven by BL+B), reached only via @0x935d4 <- @0xa7ba8, both
 *   unreachable in-guest (zero BL/B, one data-word ref each — the dead-
 *   helper shape of params.md section 2), plus save persistence
 *   (SlotEvent+0x02/DGame+0x106, 0x17 B). No cond, no TickMovie, no op.
 *   Verdict: EFFECT for gameplay; committed "port does not bank it"
 *   SURVIVES for gameplay, save already round-trips it opaquely.
 * - UNKNOWN conversions: keyword gd+0x10b -> STATE (cond-7 reader @0x90474,
 *   in-guest writer op114 arm @0x87dc0 + 5 BL callers of @0x90494);
 *   buy bits gd+0x1845..47 -> STATE (cond-0 reader @0x8bbec -> @0x91404,
 *   indexed writers @0x913d0/@0x913ec/@0x91400 + bulk loop @0x9134c);
 *   use-char gd+0x1855 -> STATE (cond-9 reader, SetUseChar @0x90234 with
 *   in-guest callers incl. op13/15 porch @0x88a5c); ins-timer words ->
 *   STATE (cond-12 @0x8bde0, ProcInsTimer @0x91EDC, DrawTimer @0x92314,
 *   writers op45 @0x8b5f0 / op46 @0x8b0e0). Remain UNKNOWN: gd+0x1852
 *   writer provenance (ChangeUseItem @0x937cc has zero callers) and
 *   ctx+0x0f (cond-4) writer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'rop4-readers', 'blmap.json'), 'utf8'));

function sweep() {
  const buf = fs.readFileSync(BIN);
  const bl = new Map();
  const br = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if ((w >>> 28) === 0xf) continue;
    const top = (w >>> 24) & 0xff;
    if (top === 0xeb || top === 0xfa) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      let t = (a + 8 + off * 4) >>> 0;
      if (top === 0xfa) t &= 0xfffffffe;
      push(bl, t, a);
    } else if (((w >>> 25) & 7) === 5 && ((w >>> 24) & 1) === 0) {
      let off = w & 0xffffff;
      if (off & 0x800000) off -= 0x1000000;
      push(br, (a + 8 + off * 4) >>> 0, a);
    }
  }
  return { bl, br, bytes: buf.length };
}

const hex = (n) => `0x${n.toString(16)}`;

test('rop4 readers: live BL/B resweep matches the fixture totals', () => {
  const { bl, br, bytes } = sweep();
  assert.equal(bytes, FIX.binaryBytes);
  const blN = [...bl.values()].reduce((n, v) => n + v.length, 0);
  const brN = [...br.values()].reduce((n, v) => n + v.length, 0);
  assert.equal(blN, FIX.totalBlSites);
  assert.equal(brN, FIX.totalBSites);
});

for (const [target, wantBl, wantB] of [
  ['0x90260', ['0x9031c', '0x90404'], []],
  ['0x90aa8', ['0x93604'], []],
  ['0x90a88', ['0x8bdc8'], []],
  ['0x93620', ['0x8b154'], []],
  ['0x93604', [], []],
  ['0x93578', [], ['0x93688']],
  ['0x903c8', ['0x87e64'], []],
  ['0x903ac', [], ['0x90424']],
  ['0x93e1c', [], ['0x935c8', '0x93614']],
  ['0x9027c', ['0x50ce4', '0x58f68', '0x88930', '0x9a03c', '0xa389c'], []],
  ['0x935d4', [], ['0xa7c0c']],
  ['0xa7ba8', [], []],
  ['0x90234', ['0x88a5c', '0xa1c3c'], []],
  ['0x937cc', [], []],
]) {
  test(`rop4 readers: callers of ${target} (BL ${JSON.stringify(wantBl)} / B ${JSON.stringify(wantB)})`, () => {
    const { bl, br } = sweep();
    const t = parseInt(target, 16);
    assert.deepEqual((bl.get(t) || []).map(hex), wantBl);
    assert.deepEqual((br.get(t) || []).map(hex), wantB);
    assert.deepEqual(FIX.blCallers[target].map(hex), wantBl);
    assert.deepEqual(FIX.bCallers[target].map(hex), wantB);
  });
}

test('rop4 readers: generic bit-accessor fan-out is fully classified, none touches 0x50/0x376 except the wrappers', () => {
  const { bl, br } = sweep();
  const at = (t) => [...(bl.get(t) || []), ...(br.get(t) || [])].map(hex).sort();
  // Get2BitSwitch @0x8fe70: 10 BL (bases gd+5/gd+2/gd+0x50-in-wrapper/gd+0x100/
  // gd+0x10b/gd+0x2ce/gd+0x309/computed ending+keyword loops); zero B.
  assert.equal(at(0x8fe70).length, 10);
  assert.deepEqual(at(0x8fe70).filter((s) => s === '0x9026c'), ['0x9026c']);
  // Set2BitSwitch @0x8fea8: 3 BL + 4 B (gd+5/gd+2/gd+0x50-mirror/gd+0x100/
  // gd+0x10b/gd+0x2ce/gd+0x309) — the only 0x50 writer is the mirror tail @0x903c4.
  assert.deepEqual(at(0x8fea8).sort(), ['0x900d8', '0x903c4', '0x903f0', '0x909a0', '0x90a28', '0x92fa8', '0x904b4'].sort());
  // GetBitSwitch @0x8fefc: 5 BL + 11 B (situ-A/B wrappers, event, objscript
  // banks, timer/UI flags, computed loops) — the only 0x376 read is @0x90ab4.
  assert.equal(at(0x8fefc).length, 16);
  assert.ok(at(0x8fefc).includes('0x90ab4'));
  // SetBitSwitch @0x8ff2c: 5 BL + 10 B — 0x376 writers @0x935a8, 0x36e @0x93658.
  assert.equal(at(0x8ff2c).length, 15);
  assert.ok(at(0x8ff2c).includes('0x935a8'));
  assert.ok(at(0x8ff2c).includes('0x93658'));
});

test('rop4 readers: no reader call site lives in onCondition/onFunction/TickMovie ranges', () => {
  const { bl, br } = sweep();
  const inRanges = (a) =>
    (a >= 0x8ba6c && a < 0x8c000) || // onCondition bodies
    (a >= 0x86c00 && a < 0x87400); // TickMovie
  for (const t of [0x90260, 0x90aa8, 0x935d4, 0xa7ba8]) {
    for (const s of [...(bl.get(t) || []), ...(br.get(t) || [])]) {
      assert.ok(!inRanges(s), `${hex(t)} caller ${hex(s)} inside cond/tick range`);
    }
  }
  // The op119 writer call @0x8b154 is in onFunction range (a WRITE, expected);
  // no onFunction case BL-calls the mirror or situ-B getters.
  for (const t of [0x90260, 0x90aa8]) {
    for (const s of [...(bl.get(t) || []), ...(br.get(t) || [])]) {
      assert.ok(!(s >= 0x8aff0 && s < 0x8b800), `${hex(t)} caller ${hex(s)} is a script-op case`);
    }
  }
});

test('rop4 readers: zero direct LDR/STR-imm with disp #0x376 binary-wide', () => {
  const buf = fs.readFileSync(BIN);
  const hits = [];
  for (let a = 0; a + 4 <= buf.length; a += 4) {
    const w = buf.readUInt32LE(a);
    if (((w >>> 26) & 3) === 1 && ((w >>> 25) & 1) === 0) {
      if ((w & 0xfff) === 0x376 && ((w >>> 23) & 1) === 1 && ((w >>> 24) & 1) === 1) {
        hits.push(a);
      }
    }
  }
  assert.deepEqual(hits, []);
});

test('rop4 readers: keyword writer has in-guest callers incl. the op114 arm', () => {
  const { bl, br } = sweep();
  assert.deepEqual((bl.get(0x90494) || []).map(hex),
    ['0x53fa8', '0x87dc0', '0x99dd4', '0xa62c4', '0xa631c']);
  assert.deepEqual((br.get(0x90494) || []).map(hex), ['0x904bc']);
});

test('rop4 readers: buy-flag reader has 20 in-guest callers incl. cond-0', () => {
  const { bl } = sweep();
  const callers = (bl.get(0x91404) || []).map(hex);
  assert.equal(callers.length, 20);
  assert.ok(callers.includes('0x8bbec'));
});
