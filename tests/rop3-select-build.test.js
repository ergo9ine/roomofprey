/** Pack-3 select BUILD contract: layout + hit-test + tap wiring.
 *
 *  Pins the NEW build (src/render/rop3/select.js + src/ui/rop3/select.js)
 *  against the committed decode (tests/rop3-selectzones.test.js +
 *  tests/packs23-selectrects.test.js + tests/fixtures/rop3-select-build/
 *  select-build.json). Every number cites an instruction word in
 *  .analysis/rop4/native/libroomofprey3.arm32 (base-0 image); no image is
 *  ever opened. Run individually: `node --test tests/rop3-select-build.test.js`.
 *
 *  The load-bearing proof is the REJECTION half: selectRowAt must return -1
 *  for points in the 8 px gap, left/right/above/below every row, and the
 *  adapter must call NO seam for them. A gate nobody has seen reject
 *  anything is not known to be a gate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP3_SELECT,
  rop3SelectRowCount,
  rop3BoxX,
  rop3BoxYArm,
  rop3BoxY,
  rop3ContentHTerm,
  rop3RowH,
  rop3RowStride,
  rop3SelectGeometry,
  rop3SelectGeometryFromLines,
  selectRowAt,
  selectTapOutcome,
  selectBackZoneAt,
} from '../src/render/rop3/select.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'fixtures', 'rop3-select-build', 'select-build.json'), 'utf8'));

/* ---------------- frozen table pins the immediates ---------------- */
test('frozen table pins pack-3 immediates (NOT pack-2 numbers)', () => {
  const b = ROP3_SELECT.box;
  assert.equal(b.w, FIX.immediates.width); // mvn #0x3e @0x431f0 (pack 2: 161)
  assert.equal(b.measureWidth, FIX.immediates.measureWidth); // mov #0xa4 @0x43208
  assert.equal(b.measureDelta, FIX.immediates.measureDelta); // sub #0x1d @0x41e90
  assert.equal(b.rowGap, FIX.immediates.rowGap); // add #8 @0x41e50 (pack 2: 5)
  assert.equal(b.rowHBase, FIX.immediates.rowHBase); // add #0xb @0x41ecc (pack 2: +5)
  assert.equal(b.armA_H, FIX.immediates.armA_H); // sub #0x79 @0x432cc
  assert.equal(b.armBC_H, FIX.immediates.armBC_H); // sub #0x4b @0x433a4 (pack 2: H-74)
  assert.equal(b.armC_Delta, FIX.immediates.armC_Delta); // add #0x10 @0x433e8
  assert.equal(b.contentHFactor, FIX.immediates.contentHFactor); // mov #0xc @0x43230
  assert.equal(ROP3_SELECT.opBase, FIX.immediates.opBase); // cmp #0x59 @0x430cc
  const c = ROP3_SELECT.corner;
  assert.equal(c.w, FIX.immediates.cornerW); // mov ip,#0x33
  assert.equal(c.h, FIX.immediates.cornerH); // mov ip,#0x12
  assert.equal(c.xSub, FIX.immediates.cornerXSub); // sub #0x35 @0x6de30
  assert.equal(c.ySub, FIX.immediates.cornerYSub); // sub #0x14 @0x6de28
  assert.deepEqual(ROP3_SELECT.ops[87], FIX.ops[87]);
  assert.deepEqual(ROP3_SELECT.ops[88], FIX.ops[88]);
  assert.deepEqual(ROP3_SELECT.ops[89], FIX.ops[89]);
  assert.deepEqual(ROP3_SELECT.ops[90], FIX.ops[90]);
  assert.ok(Object.isFrozen(ROP3_SELECT) && Object.isFrozen(b) && Object.isFrozen(c));
});

/* ---------------- op -> rows + arm selector ---------------- */
test('row counts per op (87->3, 88->2, 89->3, 90->2; @0x430e4-0x430fc)', () => {
  assert.equal(rop3SelectRowCount(87), 3);
  assert.equal(rop3SelectRowCount(88), 2);
  assert.equal(rop3SelectRowCount(89), 3);
  assert.equal(rop3SelectRowCount(90), 2);
  assert.throws(() => rop3SelectRowCount(64), RangeError); // pack-2 op is not a pack-3 op
  assert.throws(() => rop3SelectRowCount(91), RangeError);
});

test('arm selector: 87/88->A, 90->B, 89->C (cmp #0x5a @0x432a8 + flag @0x432bc)', () => {
  for (const [op, arm] of Object.entries(FIX.selector)) {
    assert.equal(rop3BoxYArm(Number(op)), arm, `op ${op}`);
  }
  assert.throws(() => rop3BoxYArm(65), RangeError);
});

test('boxY arms: A=H-121 content-independent; C=B+16 (@0x432cc/@0x433a4/@0x433e8)', () => {
  assert.equal(rop3BoxY(87, FIX.arms.A.H, null, null), FIX.arms.A.boxY);
  assert.equal(rop3BoxY(88, FIX.arms.A.H, 999, 999), FIX.arms.A.boxY, 'arm A ignores contentH and M');
  assert.equal(rop3BoxY(90, FIX.arms.B.H, FIX.arms.B.contentH, FIX.arms.B.M), FIX.arms.B.boxY);
  assert.equal(rop3BoxY(89, FIX.arms.C.H, FIX.arms.C.contentH, FIX.arms.C.M), FIX.arms.C.boxY);
  assert.equal(FIX.arms.C.boxY - FIX.arms.B.boxY, 16, 'C = B + 16');
});

test('boxY arms B/C fail closed without live M or contentH (writer unlocated)', () => {
  assert.throws(() => rop3BoxY(90, 400, 36, null), /live halfword M/);
  assert.throws(() => rop3BoxY(89, 400, 36, undefined), /live halfword M/);
  assert.throws(() => rop3BoxY(90, 400, null, 20), /contentH required/);
  assert.throws(() => rop3BoxY(89, 400, undefined, 20), /contentH required/);
});

test('contentH partial term 12xRC (mov #0xc @0x43230) — closed form refused', () => {
  assert.equal(rop3ContentHTerm(2), 24);
  assert.equal(rop3ContentHTerm(3), 36);
  assert.throws(() => rop3ContentHTerm(1), RangeError);
  assert.throws(() => rop3ContentHTerm(4), RangeError);
});

test('rowH = L*F+11+5*(L-1) (@0x41eac-0x41ed8); stride 89/90->3 else 1', () => {
  for (const s of FIX.rowH.samples) {
    assert.equal(rop3RowH(s.lines, s.factor), s.rowH, `L=${s.lines} F=${s.factor}`);
  }
  for (const [op, stride] of Object.entries(FIX.stride)) {
    assert.equal(rop3RowStride(Number(op)), stride, `op ${op}`);
  }
});

/* ---------------- geometry: boxX live, rows pitched rowH+8 ---------------- */
test('boxX = (W-193)>>1 evaluated at live W (sub #0xc1 @0x4329c, never baked)', () => {
  for (const v of FIX.boxX) {
    assert.equal(rop3BoxX(v.W), v.boxX, `W=${v.W}`);
  }
});

test('geometry rows: y pitch rowH+8, 193-wide, frozen (@0x41e50/54)', () => {
  const g = rop3SelectGeometry({
    op: FIX.geometry.op, W: FIX.geometry.W, H: FIX.geometry.H,
    M: FIX.geometry.M, contentH: FIX.geometry.contentH, rowHs: FIX.geometry.rowHs,
  });
  assert.equal(g.arm, 'A');
  assert.equal(g.rowCount, 3);
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), FIX.geometry.rows);
  assert.ok(Object.isFrozen(g) && Object.isFrozen(g.rows));
  assert.throws(() => rop3SelectGeometry({ op: 88, W: 240, H: 400, rowHs: [26, 26, 26] }), RangeError, 'op 88 needs 2 rowHs');
  assert.throws(() => rop3SelectGeometry({ op: 90, W: 240, H: 400, contentH: 24, M: null, rowHs: [26, 26] }), RangeError, 'arm B without M');
});

test('geometry FromLines maps (lines, factor) through rop3RowH', () => {
  const g = rop3SelectGeometryFromLines({
    op: 88, W: 240, H: 279 + 121, M: null, contentH: null,
    lineCounts: [1, 2], factors: [15, 15],
  });
  assert.deepEqual(g.rows.map((r) => r.h), [26, 46]);
  assert.deepEqual(g.rows.map((r) => r.y), [g.boxY, g.boxY + 34]);
});

/* ---------------- selectRowAt: the gate, proved by rejection ---------------- */
test('selectRowAt HITS inside rows on all four inclusive edges (@0x6dd80/bgt)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  // Row 0 rect is (23, 279, 193, 26): near corner, far corner, edge midpoints.
  assert.equal(selectRowAt(23, 279, g), 0);
  assert.equal(selectRowAt(23 + 193, 279 + 26, g), 0, 'far corner inclusive (bgt @0x6ddb8)');
  assert.equal(selectRowAt(100, 279, g), 0, 'top edge inclusive');
  assert.equal(selectRowAt(23, 290, g), 0, 'left edge inclusive');
  assert.equal(selectRowAt(100, 320, g), 1);
  assert.equal(selectRowAt(100, 360, g), 2);
});

test('selectRowAt REJECTS gap/left/right/above/below — the gate proof', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  // Rows: y 279..305, gap 306..312, y 313..339, gap 340..346, y 347..373.
  assert.equal(selectRowAt(100, 306, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(100, 312, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(100, 340, g), -1, 'gap pixel rejects');
  assert.equal(selectRowAt(22, 290, g), -1, 'one px left of boxX rejects');
  assert.equal(selectRowAt(23 + 193 + 1, 290, g), -1, 'one px past far edge rejects');
  assert.equal(selectRowAt(100, 278, g), -1, 'one px above boxY rejects');
  assert.equal(selectRowAt(100, 374, g), -1, 'one px below last row rejects');
  assert.equal(selectRowAt(0, 0, g), -1, 'far outside rejects');
  assert.equal(selectRowAt(100, 290, null), -1, 'no geometry rejects');
});

test('two-tap outcome: non-current moves, current confirms, miss is none', () => {
  assert.equal(selectTapOutcome(1, 0), 'move'); // strhne @0x41f10
  assert.equal(selectTapOutcome(1, 1), 'confirm'); // mvn #4 @0x41f24
  assert.equal(selectTapOutcome(-1, 0), 'none');
});

/* ---------------- back zone: live W/H, right corner only ---------------- */
test('back zone hits the live right corner (W-53, H-20, 51x18 @0x6dde8)', () => {
  // W=240,H=400 -> x 187..238, y 380..398.
  assert.equal(selectBackZoneAt(187, 380, 240, 400), 0);
  assert.equal(selectBackZoneAt(238, 398, 240, 400), 0, 'far corner inclusive');
  assert.equal(selectBackZoneAt(186, 390, 240, 400), -1, 'left of zone rejects');
  assert.equal(selectBackZoneAt(200, 379, 240, 400), -1, 'above zone rejects');
  assert.equal(selectBackZoneAt(200, 399, 240, 400), -1, 'below zone rejects');
  assert.equal(selectBackZoneAt(100, 100, 240, 400), -1, 'mid-screen rejects');
});

test('back zone follows live W/H — never a baked rect', () => {
  // Same logical tap is OUT at 240x400 but IN at 200x360 (zone x 147..198, y 340..358).
  assert.equal(selectBackZoneAt(150, 350, 240, 400), -1);
  assert.equal(selectBackZoneAt(150, 350, 200, 360), 0);
});

/* ---------------- adapter: tap branch over existing VM verbs ---------------- */
function makeAdapterHost({ opcode = 87, selected = 0, closePhase = 0, id = 'select:1:2:3', deviceSize = { W: 240, H: 400 }, M = null, contentH = null, rowHs = [26, 26, 26], optionCount = null } = {}) {
  const calls = [];
  const published = [];
  const nOptions = optionCount ?? (Array.isArray(rowHs) ? rowHs.length : 3);
  const session = {
    selectState: () => ({
      options: Array.from({ length: nOptions }, (_, i) => ({ labelText: `opt${i}` })),
      selected, closePhase, id, opcode,
    }),
    selectShift: (delta) => { calls.push(['selectShift', delta]); return { moved: true }; },
    selectConfirm: (row, occurrenceId) => { calls.push(['selectConfirm', row, occurrenceId]); return {}; },
    selectBack: () => { calls.push(['selectBack']); return true; },
  };
  const ctx = {
    ctx: null,
    canvas: null,
    publish: (key, value) => published.push([key, String(value)]),
    session,
    deviceSize: deviceSize === null ? null : () => ({ ...deviceSize }),
    selectM: M === null && opcode !== 87 && opcode !== 88 ? null : () => M,
    selectContentH: contentH === null && opcode !== 87 && opcode !== 88 ? null : () => contentH,
    selectRowHs: rowHs === null ? null : () => [...rowHs],
  };
  const adapter = createRoP3SelectAdapter(ctx);
  adapter.mount();
  return { adapter, calls, published, session };
}

test('adapter: back-zone tap routes selectBack FIRST (bl @0x498c4 before rows)', () => {
  const { adapter, calls } = makeAdapterHost(); // op87 arm A: rows y 279..373
  assert.equal(adapter.handlePointer(200, 390), 'back');
  assert.deepEqual(calls, [['selectBack']]);
});

test('adapter: non-current row MOVES via the existing move verb (delta = row-current)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 1 });
  assert.equal(adapter.handlePointer(100, 290), 'move'); // row 0, cursor on 1
  assert.deepEqual(calls, [['selectShift', -1]]);
});

test('adapter: current row CONFIRMS via beginSelectConfirm(row, id)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0, id: 'select:9:9:9' });
  assert.equal(adapter.handlePointer(100, 290), 'confirm');
  assert.deepEqual(calls, [['selectConfirm', 0, 'select:9:9:9']]);
});

test('adapter REJECTS: gap/left-corner/far taps call NO seam', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0 });
  // [rop3-parity-select] native single-line rows are 22 px (HEIGHT_HAN 11 + 0xb):
  // 279..301 | gap 302..308 | 309..331 — the old 26 px rows put 310 in a gap.
  assert.equal(adapter.handlePointer(100, 305), 'none', 'gap pixel');
  assert.equal(adapter.handlePointer(10, 390), 'none', 'left-corner zone is NOT a select back zone (@0x6de58 never called live)');
  assert.equal(adapter.handlePointer(10, 100), 'none', 'far miss');
  assert.deepEqual(calls, [], 'a rejected tap touches no VM verb');
});

test('adapter fails closed without live W/H (never bakes a rect)', () => {
  const { adapter, calls } = makeAdapterHost({ deviceSize: null });
  assert.equal(adapter.handlePointer(200, 390), 'no-device-size');
  assert.deepEqual(calls, []);
});

test('adapter fails closed on op90 without live M (writer unlocated, no guess)', () => {
  const { adapter, calls } = makeAdapterHost({ opcode: 90, M: null, contentH: 24, rowHs: [26, 26] });
  assert.equal(adapter.handlePointer(100, 200), 'need-m');
  assert.deepEqual(calls, [], 'no verb fires on a misplaced-by-guess layout');
});

test('adapter measures the rows itself: the "factor byte" is HEIGHT_HAN (GOT+0x7b4 = 11), no host rowHs needed', () => {
  // [rop3-parity-select] checkTouchSelect @0x41e98-0x41ed8: rowH = L*HEIGHT_HAN + 0xb + 5(L-1),
  // L = HF_GetLineCount(label, 0xc1-0x1d); proven on every corpus select by
  // tests/rop3-parity-select.test.js. The old fail-closed refusal is gone.
  const { adapter, calls } = makeAdapterHost({ rowHs: null, selected: 0 });
  assert.equal(adapter.handlePointer(100, 290), 'confirm');
  assert.deepEqual(calls, [['selectConfirm', 0, 'select:1:2:3']]);
});

test('adapter swallows taps once answered (closePhase != 0)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 0, closePhase: 1 });
  assert.equal(adapter.handlePointer(100, 290), 'answered');
  assert.deepEqual(calls, []);
});

test('adapter keys: up/down shift, OK confirms, CLR backs (seam-only)', () => {
  const { adapter, calls } = makeAdapterHost({ selected: 1 });
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(adapter.handleKey('down'), 'shift:1');
  assert.equal(adapter.handleKey('OK'), 'confirm');
  assert.equal(adapter.handleKey('CLR'), 'back');
  assert.deepEqual(calls, [
    ['selectShift', -1],
    ['selectShift', 1],
    ['selectConfirm', 1, 'select:1:2:3'],
    ['selectBack'],
  ]);
});

test('adapter lifecycle: mount/paint/status/unmount publish without paint', () => {
  const { adapter, published } = makeAdapterHost();
  assert.equal(adapter.paint(), null, 'layout-only: no canvas painter committed yet');
  const status = adapter.status();
  assert.equal(status.open, true);
  assert.equal(status.opcode, 87);
  assert.equal(adapter.plan(), null, 'no draw plan (@0x4896c not ported)');
  assert.equal(adapter.unmount(), true);
  assert.ok(published.some(([k]) => k === 'rop3Select'), 'state published');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('build fixture records its refused unknowns and labels vectors as evaluated', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  assert.match(FIX.note, /never baked|sample/i, 'vectors labeled as evaluated-at-sample-inputs');
});
