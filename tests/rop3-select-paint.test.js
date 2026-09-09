/** Pack-3 select PAINT contract: draw-loop decode + row-rect paint plan.
 *
 *  Pins the draw-side read (head @0x48874, row measure @0x48958 with the
 *  @0x4896c `bl getSelectBarLine`, paint continuations @0x47444/@0x47b88)
 *  against instruction words in .analysis/rop4/native/libroomofprey3.arm32
 *  (base-0 image; no image is ever opened), and pins the ported plan
 *  (describeRoP3SelectDraw + adapter drawPlan/rop3SelectPaint) against the
 *  pinned geometry. Settles contentH as structure-with-one-refused-value,
 *  keeps the rowH factor bytes and record stride refused, and asserts the
 *  fail-closed paths produce NO paint rather than defaults.
 *
 *  EXTENDS the build contract — it does not edit or weaken it: every one
 *  of tests/rop3-select-build.test.js's 26 assertions still passes
 *  (plan()/paint() still return null; this file only adds drawPlan()).
 *  Run individually: `node --test tests/rop3-select-paint.test.js`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP3_SELECT,
  ROP3_PAINT,
  rop3SelectGeometry,
  rop3DrawClampValue,
  rop3DrawRowH,
  rop3DrawWrapWidth,
  rop3ContentH,
  describeRoP3SelectDraw,
  validateRoP3SelectAssets,
  paintRoP3SelectPlan,
} from '../src/render/rop3/select.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const BIN3 = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', 'rop3-select-paint', 'paint.json'), 'utf8'));

const w3 = (hexAddr) => BIN3.readUInt32LE(parseInt(hexAddr, 16));
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w3(e.addr), parseInt(e.word, 16), `p3 ${e.addr} ${e.asm} (${label}: ${e.role})`);
  }
}

/* ---------------- draw-loop words: head + row measure + contentH ---------------- */
test('paint: draw dispatcher head words @0x48874 (dispatch, H-75 idiom)', () => {
  checkWords(FIX.head, 'head');
  assert.equal(w3('0x488a4'), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x488a4 (jump table; +4 slot is DEFAULT)');
});

test('paint: row-measure case words @0x48958 (W, clamp, x5)', () => {
  checkWords(FIX.rowMeasure, 'rowMeasure');
  checkWords([FIX.sharedCallee], 'wrap');
  assert.equal(w3('0x4896c'), 0xebffe4b0, 'bl getSelectBarLine @0x4896c');
});

test('paint: layout contentH block words @0x43200 (12E, Hb, side-effect tail)', () => {
  checkWords(FIX.contentH, 'contentH');
});

test('paint: paint-continuation heads classified, not ported (@0x47444/@0x47b88)', () => {
  checkWords(FIX.classified.continuations, 'continuations');
});

test('paint: Hb struct literal is ONE shared struct (draw @0x48a74 == layout @0x43408)', () => {
  assert.equal(BIN3.readUInt32LE(0x48a74), 0x7b4, 'draw metric literal');
  assert.equal(BIN3.readUInt32LE(0x43408), 0x7b4, 'layout metric literal');
  assert.equal(ROP3_PAINT.hanStructOff, 0x7b4);
});

/* ---------------- draw-side formulas: clamp, rowH, wrap ---------------- */
test('paint: rop3DrawClampValue is min(v,5) (cmp #5 @0x48990 / movge #5 @0x48994)', () => {
  const pairs = FIX.vectors.drawClamp;
  for (let i = 0; i < pairs.length; i += 2) {
    assert.equal(rop3DrawClampValue(pairs[i]), pairs[i + 1], `clamp(${pairs[i]})`);
  }
  assert.equal(ROP3_PAINT.clampMin, 5);
});

test('paint: rop3DrawRowH = 5(C-1)+C*Hb with C = min(lines-5F,5)', () => {
  for (const v of FIX.vectors.drawRowH) {
    assert.equal(rop3DrawRowH({ lines: v.lines, factor: v.factor, hanByte: v.Hb }), v.rowH,
      `lines=${v.lines} F=${v.factor} Hb=${v.Hb} (${v.C})`);
  }
  // The clamp bites inside the formula: lines 7 clamps to 5, not 7 wide.
  assert.equal(rop3DrawRowH({ lines: 7, factor: 0, hanByte: 11 }), 75);
  assert.notEqual(rop3DrawRowH({ lines: 7, factor: 0, hanByte: 11 }),
    5 * (7 - 1) + 7 * 11, 'unclamped height is NOT produced');
});

test('paint: rop3DrawRowH fails closed without factor or hanByte (never guesses)', () => {
  assert.throws(() => rop3DrawRowH({ lines: 3, factor: 0 }), /hanByte required/);
  assert.throws(() => rop3DrawRowH({ lines: 3, hanByte: 11 }), /factor required/);
  assert.throws(() => rop3DrawRowH({}), /lines required/);
});

test('paint: draw wrap is live W-29, layout wrap stays 135 (never unified)', () => {
  const [W0, want0, W1, want1] = FIX.vectors.drawWrap;
  assert.equal(rop3DrawWrapWidth(W0), want0);
  assert.equal(rop3DrawWrapWidth(W1), want1);
  assert.equal(ROP3_SELECT.box.measureWidth - ROP3_PAINT.wrapDelta, FIX.vectors.layoutWrap135);
  assert.notEqual(rop3DrawWrapWidth(240), 135, 'draw width at W=240 is NOT the layout 135');
});

/* ---------------- contentH: settled structure, refused value ---------------- */
test('paint: rop3ContentH = 12E-15+8(E-1)+5TL+Hb*TL (E == rowCount)', () => {
  for (const v of FIX.vectors.contentH) {
    assert.equal(rop3ContentH({ entryCount: v.E, totalLines: v.TL, hanByte: v.Hb }), v.contentH,
      `E=${v.E} TL=${v.TL} Hb=${v.Hb}`);
  }
});

test('paint: rop3ContentH fails closed without hanByte (writer unlocated)', () => {
  assert.throws(() => rop3ContentH({ entryCount: 3, totalLines: 4 }), /hanByte required/);
  assert.throws(() => rop3ContentH({ entryCount: 3, totalLines: 4, hanByte: null }), /hanByte required/);
});

/* ---------------- plan: row rects + selection, placed:false text ---------------- */
test('paint: plan rects ARE the pinned geometry rows (shared stored constants)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 1 });
  assert.equal(plan.kind, 'rop3-select');
  assert.deepEqual(plan.rows.map((r) => [r.x, r.y, r.w, r.h]), g.rows.map((r) => [r.x, r.y, r.w, r.h]));
  assert.deepEqual(plan.rows.map((r) => r.selected), [false, true, false]);
  assert.equal(plan.boxX, g.boxX);
  assert.equal(plan.boxY, g.boxY);
  // frame: null WITHOUT the live screen (placement refused, not guessed);
  // the backdrop itself is pinned (bl @0x38fb0 @0x47658 / 0x4B4A4A @0x479ac)
  // and lands as `frame.kind === 'backdrop'` once {W,H,CX} are supplied.
  // MOVE-BACK-MEANS the whole frame line only if those words regress.
  assert.equal(plan.frame, null, 'no live screen supplied: no frame, not a baked one');
  assert.ok(plan.refused.length >= 5, 'refusals listed on the plan');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.rows) && Object.isFrozen(plan.draws));
});

test('paint: text placement — live screen places the pinned x-arms; without it stays unplaced', () => {
  // MOVE-BACK-MEANS: the placed half goes back to the all-unplaced pin only
  // if the x-arm words stop standing — live-CX centring `ldrh [r3,#0x48]
  // @0x47520` -> @0x6631c r1 @0x47580, popup `sub #0x42 @0x47740` (CX-66),
  // inset `mov r8,#0x1e @0x47b28` (= boxX+7 on W=240). The unplaced half
  // NEVER goes back: it proves the painter refuses to bake when the caller
  // supplies no live {W,H,CX}. Pack-2 +7/+3 is still NOT ported.
  const g = rop3SelectGeometry({ op: 88, W: 240, H: 400, rowHs: [26, 26] });
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['x', 'y'], sel: 0 });
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.equal(texts.length, 2);
  for (const t of texts) {
    assert.equal(t.placed, false);
    assert.equal(t.x, null);
    assert.equal(t.y, null);
  }
  const rows = plan.draws.filter((d) => d.kind === 'row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].selected, true);
  // With the live screen: popup arm places BOTH rows at CX-66, colours
  // follow the cursor (selected white, popup-unselected 0xC6BEAF).
  const placed = describeRoP3SelectDraw({ geometry: g, texts: ['x', 'y'], sel: 0, screen: { W: 240, H: 400, CX: 120 } });
  assert.equal(placed.xArm, 'popup');
  const pt = placed.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(pt.map((t) => [t.placed, t.x, t.y, t.color]), [
    [true, 54, 279, '#ffffff'],
    [true, 54, 313, '#c6beaf'],
  ], 'CX-66 @0x47740 on row-rect tops; white @0x47754 / 0xC6BEAF @0x477d4');
});

test('paint: plan fails closed on bad shape (never a default plan)', () => {
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  assert.throws(() => describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0 }), /one text per row/);
  assert.throws(() => describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 3 }), RangeError);
  assert.throws(() => describeRoP3SelectDraw({ geometry: null, texts: [], sel: 0 }), /geometry/);
});

test('paint: canvas execution PAINTS the decoded plan (was: threw by design)', () => {
  // MOVE-BACK-MEANS: this block goes BACK to the unconditional
  // `no canvas painter committed` throw only if the words2 paint decode
  // stops standing — the backdrop call `bl @0x38fb0 @0x47658` with colour
  // 0x4B4A4A (@0x479ac) level 3 (@0x47644), the divider `bl @0x3e2b4
  // @0x47750` with 0x3B352C (@0x479b8), the colour words mvn @0x4746c/
  // @0x47754 + literals @0x479a4/@0x479bc, the x-arms @0x47520/@0x47740/
  // @0x47b28, Hb 11 (@0x84ec8 -> @0x63ba4), or the clock @0x47618/(W-19,
  // H-25) stop matching the shipped guest3.arm32 (re-pin
  // tests/rop3-select-paint-words2.test.js first). Until then:
  // backdrop -> divider -> cursor-coloured texts -> clock execute.
  const g = rop3SelectGeometry({ op: 87, W: 240, H: 400, rowHs: [26, 26, 26] });
  const screen = { W: 240, H: 400, CX: 120 };
  const plan = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen });
  assert.equal(validateRoP3SelectAssets(plan), true, 'structure validates');
  assert.equal(plan.placed, true);
  assert.equal(plan.frame.kind, 'backdrop');
  assert.deepEqual([plan.frame.x, plan.frame.y, plan.frame.w, plan.frame.h], [0, 279, 240, 121]);
  assert.throws(() => validateRoP3SelectAssets({ ...plan, draws: [{ kind: 'text', row: 0, text: '' }] }), /empty row label/);
  const calls = [];
  const sink = {
    globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '',
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', a, this.fillStyle, this.globalAlpha]); },
    fillText(...a) { calls.push(['fillText', a, this.fillStyle]); },
  };
  // Fail-closed halves SURVIVE the un-throw: blank canvas scores 0 BEFORE
  // any pixel work, and a plan built WITHOUT the live screen still refuses
  // to paint (nothing is baked to rescue it).
  assert.throws(() => paintRoP3SelectPlan(), /blank canvas scores 0/);
  assert.throws(() => paintRoP3SelectPlan(null, plan, {}), /blank canvas scores 0/);
  assert.equal(calls.length, 0, 'a blank canvas scored 0 — zero pixels');
  const audit = paintRoP3SelectPlan(sink, plan, {});
  assert.deepEqual(audit.backdrop, { x: 0, y: 279, w: 240, h: 121, rgb: '#4b4a4a', blendLevel: 3 });
  assert.deepEqual(audit.texts.map((t) => [t.row, t.color]), [[0, '#ffffff'], [1, '#c7c1b8'], [2, '#c7c1b8']]);
  assert.equal(audit.clock, null, 'no timer => no clock op (STimer not armed)');
  // MOVE-BACK-MEANS: the timed half below goes back to the pre-clock shape
  // (no `clock` field, nothing refused) only if the @0x47618 clock op stops
  // standing. The refusal text moves forward WITH the served bank: the old
  // "not staged for pack 3" string is dead — i/MGR_GUI (rec 82) children
  // 0x11/0x12 ARE staged (tests/rop3-select-paint-clock.test.js proves the
  // pixels); audit.clock.refused now only names the missing HOST SEAM.
  const timed = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0, screen, timer: { displaySeconds: 7 } });
  const timedSink = { globalAlpha: 1, fillStyle: '', textBaseline: '', textAlign: '', save() {}, restore() {}, fillRect() {}, fillText() {}, drawImage() { throw new Error('served cells must NOT paint without the host seam'); } };
  const timedAudit = paintRoP3SelectPlan(timedSink, timed, {});
  assert.match(String(timedAudit.clock.refused), /i\/MGR_GUI.*children 0x11\/0x12.*not supplied/s);
  assert.deepEqual(timedAudit.clock.at, { x: 221, y: 375 }, 'the refusal names the pinned (W-19, H-25) anchor');
  const degraded = describeRoP3SelectDraw({ geometry: g, texts: ['a', 'b', 'c'], sel: 0 });
  const lateCalls = [];
  const lateSink = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect() { lateCalls.push(1); }, fillText() { lateCalls.push(1); } };
  assert.throws(() => paintRoP3SelectPlan(lateSink, degraded, {}), /no live placement/);
  assert.equal(lateCalls.length, 0, 'the unplaced plan paints NOTHING, not a baked rescue');
});

/* ---------------- adapter: drawPlan + rop3SelectPaint publish ---------------- */
function makePaintHost({ opcode = 87, selected = 0, closePhase = 0, deviceSize = { W: 240, H: 400 }, M = null, contentH = null, rowHs = [26, 26, 26] } = {}) {
  const calls = [];
  const published = [];
  const session = {
    selectState: () => ({
      options: Array.from({ length: rowHs === null ? 3 : rowHs.length }, (_, i) => ({ labelText: `opt${i}` })),
      selected, closePhase, id: 'select:1:2:3', opcode,
    }),
    selectShift: (d) => { calls.push(['selectShift', d]); return {}; },
    selectConfirm: (r, id) => { calls.push(['selectConfirm', r, id]); return {}; },
    selectBack: () => { calls.push(['selectBack']); return true; },
  };
  const ctx = {
    ctx: null, canvas: null,
    publish: (k, v) => published.push([k, String(v)]),
    session,
    deviceSize: deviceSize === null ? null : () => ({ ...deviceSize }),
    selectM: () => M,
    selectContentH: () => contentH,
    selectRowHs: rowHs === null ? null : () => [...rowHs],
  };
  const adapter = createRoP3SelectAdapter(ctx);
  adapter.mount();
  return { adapter, calls, published };
}

// [rop3-parity-select] the adapter now plans drawSelect @0x491e0 itself
// (src/render/rop3/selectbar.js, replayed against the guest on every corpus
// select by tests/rop3-parity-select.test.js): native single-line rows are
// 22 px (HEIGHT_HAN 11 + 0xb), the close fade (phase 1..7) is a plan, and
// the row heights need no host measurement.
test('paint: adapter drawPlan exposes the native row rects for arm A', () => {
  const { adapter, calls } = makePaintHost();
  const out = adapter.drawPlan();
  assert.ok(out.plan, 'plan builds');
  assert.equal(out.plan.kind, 'rop3-select-bar');
  assert.deepEqual(out.plan.rows.map((r) => [r.x, r.y, r.w, r.h]), [[23, 279, 193, 22], [23, 309, 193, 22], [23, 339, 193, 22]]);
  assert.deepEqual(calls, [], 'planning fires no VM verb');
});

test('paint: adapter paint() publishes the rop3SelectPaint audit and returns null', () => {
  const { adapter, published } = makePaintHost({ selected: 2 });
  assert.equal(adapter.paint(), null);
  const entry = published.find(([k]) => k === 'rop3SelectPaint');
  assert.ok(entry, 'rop3SelectPaint published');
  const audit = JSON.parse(entry[1]);
  assert.equal(audit.sel, 2);
  assert.equal(audit.rows.length, 3);
  assert.deepEqual(audit.rows[2], { i: 2, x: 23, y: 339, w: 193, h: 22, selected: true });
});

test('paint: adapter drawPlan fails closed only on a missing live M; the close fade is planned', () => {
  const noM = makePaintHost({ opcode: 90, M: null, contentH: 24, rowHs: [26, 26] });
  assert.equal(noM.adapter.drawPlan().failure, 'need-m');
  const answered = makePaintHost({ closePhase: 6, selected: 0 });
  const plan = answered.adapter.drawPlan().plan;
  assert.ok(plan, 'phase 6 draws (fade bytes @0x9fd90.. a2=50, a3=0)');
  assert.deepEqual(plan.calls[0], ['blendA', 28, 284, 193, 22, 3, 50, 0xa69d90]);
  assert.equal(plan.texts.length, 1, 'other rows fade to alpha 0: no text');
  for (const h of [noM, answered]) assert.deepEqual(h.calls, [], 'no verb on planning');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('paint: fixture records refused unknowns and table stays separate from ROP3_SELECT', () => {
  assert.ok(FIX.refused.length >= 7, 'refused list present');
  assert.ok(Object.isFrozen(ROP3_PAINT));
  assert.equal(ROP3_PAINT.factorOffDraw, 0xd4, 'draw factor offset is NOT the touch +0xd0');
});
