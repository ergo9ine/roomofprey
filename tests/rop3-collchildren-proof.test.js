/** RoP3 CollMain children PROOF suite — ending gallery paint proof at two
 *  CX/CY values + char tap resolution and arrow page transitions.
 *
 *  Specifications:
 *  - Ending gallery: per unlocked cell draws gbm art child 0xb / 0xd from _cGMImage;
 *    per locked cell draws 4x4 #565149 dot at (+6,+8); native draw grid (CX-0x61, CY-0x12)
 *    pitch (27,30); footer title for cursor cell; blank canvas scores 0.
 *  - Char child: row tap selects/confirms per native @0x33c0c, next arrow lands absolute at 7,
 *    prev arrow lands absolute at 6, page follows curSel (0x10 <-> 0x11).
 *  - Detail paints (PINS MOVED): CharInfoMenu/EndDscMenu paint was fail-closed
 *    by name — now BUILT from tests/fixtures/rop3-detail-paints-words
 *    (src/render/rop3/details.js, proven in tests/rop3-detail-paints-built).
 *    What still fails closed here is the malformed-input guard (missing sink).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP3_ENDING_MENU, endingGridOrigin, endingCellXY, endingPercentXY,
  endingPanelRect, endingScrollbar, endingWindow, endingTapOutcome,
  endingHitAct, describeEndingGalleryDraw, paintEndingPlan, paintEndDscDetailPlan,
} from '../src/render/rop3/collection.js';
import {
  ROP3_CHAR_MENU, ROP3_CHAR_ACTS, charPercentXY, charTapOutcome,
  describeCharDraw, paintCharPlan, paintCharInfoPlan, describeCharInfoDraw,
  describeMissionDraw,
} from '../src/render/rop3/secondary.js';
import { describeEndDscDraw } from '../src/render/rop3/collection.js';

const LCD_A = { CX: 120, CY: 200 };
const LCD_B = { CX: 180, CY: 240 };

function makeRecorder() {
  return {
    calls: [],
    fillRect(x, y, w, h) {
      this.calls.push({ x, y, w, h });
    },
  };
}

/* ============================ Ending Gallery Paint Proof ============================ */

test('proof: ending page with N unlocked of 30 paints N art children + (21-N) dots at pinned grid (two CX/CY)', () => {
  // N = 6 unlocked endings on page 0 (out of 30 total): ids 0, 2, 4, 6, 8, 10
  const unlockedSet = new Set([0, 2, 4, 6, 8, 10]);
  const getEndSwitch = (idx) => (unlockedSet.has(idx) ? 1 : 0);
  const getEndTitle = (idx) => `Ending Title ${idx}`;

  for (const { CX, CY } of [LCD_A, LCD_B]) {
    // 1. Cursor on unlocked cell (id 2)
    const planUnlockedCursor = describeEndingGalleryDraw({
      CX, CY, cursor: 2, getEndSwitch, getEndTitle,
    });
    const sinkUnlocked = makeRecorder();
    const auditUnlocked = paintEndingPlan(sinkUnlocked, planUnlockedCursor);

    assert.equal(auditUnlocked.art, 6, `N = 6 art children on page 0 for CX=${CX}, CY=${CY}`);
    assert.equal(auditUnlocked.dots, 15, `21 - 6 = 15 dots on page 0 for CX=${CX}, CY=${CY}`);
    assert.equal(sinkUnlocked.calls.length, 21, 'all 21 cells accounted for in sink calls');

    // Verify art ops
    const artOps = planUnlockedCursor.ops.filter((o) => o.kind === 'gbm' && (o.child === 0xb || o.child === 0xd));
    assert.equal(artOps.length, 6);
    for (const art of artOps) {
      const cellIdx = art.idx; // on page 0, cellIdx === idx
      const expectedPos = endingCellXY(CX, CY, cellIdx);
      assert.deepEqual([art.x, art.y], [expectedPos.x, expectedPos.y], `art pos for cell ${cellIdx}`);
      assert.equal(art.record, '_cGMImage');
      assert.equal(art.anchor, 9);
      // Selected cursor cell gets child 0xd; others get 0xb
      assert.equal(art.child, cellIdx === 2 ? 0xd : 0xb, `art child for cell ${cellIdx}`);
    }

    // Verify dot ops
    const dotOps = planUnlockedCursor.ops.filter((o) => o.kind === 'dot');
    assert.equal(dotOps.length, 15);
    for (const dot of dotOps) {
      const cellIdx = dot.idx;
      const expectedPos = endingCellXY(CX, CY, cellIdx);
      assert.deepEqual([dot.x, dot.y, dot.w, dot.h],
        [expectedPos.x + 6, expectedPos.y + 8, 4, 4],
        `dot rect for locked cell ${cellIdx}`);
      assert.equal(dot.rgb, '#565149');
      assert.equal(dot.alpha, 100);
    }

    // Verify footer title for unlocked cursor cell
    const footerTitleUnlocked = planUnlockedCursor.ops.find((o) => o.kind === 'title');
    assert.ok(footerTitleUnlocked, 'footer title exists');
    assert.equal(footerTitleUnlocked.text, 'Ending Title 2', 'footer title displays unlocked ending title');
    assert.equal(footerTitleUnlocked.x, CX - 0x68);
    assert.equal(footerTitleUnlocked.y, CY + 0x5b);

    // 2. Cursor on locked cell (id 1)
    const planLockedCursor = describeEndingGalleryDraw({
      CX, CY, cursor: 1, getEndSwitch, getEndTitle,
    });
    const footerTitleLocked = planLockedCursor.ops.find((o) => o.kind === 'title');
    assert.ok(footerTitleLocked, 'footer title exists for locked cursor');
    assert.deepEqual(footerTitleLocked.text, { bank: 5, id: 0x12 }, 'footer displays locked Text(5,0x12)');
    assert.equal(footerTitleLocked.locked, true);

    // Verify chrome ops recompute live
    const pct = planUnlockedCursor.ops.find((o) => o.kind === 'percent');
    assert.deepEqual([pct.x, pct.y, pct.denom], [CX - 0x6b, CY - 0x32, 30]);

    const plate = planUnlockedCursor.ops.find((o) => o.kind === 'gbm' && o.child === 2);
    assert.deepEqual([plate.x, plate.y], [CX - 0x6e, CY - 0x50]);

    const panel = planUnlockedCursor.ops.find((o) => o.kind === 'fillBlend');
    assert.deepEqual([panel.x, panel.y, panel.w, panel.h], [CX - 0x70, CY + 0x56, 225, 39]);

    const scroll = planUnlockedCursor.ops.find((o) => o.kind === 'scrollbar');
    assert.deepEqual([scroll.x, scroll.y, scroll.len], [CX + 0x69, CY - 0xc, 81]);
  }

  // The two LCD sizes produce different coordinates everywhere
  const planA = describeEndingGalleryDraw({ CX: LCD_A.CX, CY: LCD_A.CY, cursor: 0, getEndSwitch, getEndTitle });
  const planB = describeEndingGalleryDraw({ CX: LCD_B.CX, CY: LCD_B.CY, cursor: 0, getEndSwitch, getEndTitle });
  assert.notEqual(planA.ops[0].x, planB.ops[0].x, 'plate x is live-derived');
  assert.notEqual(planA.ops[1].x, planB.ops[1].x, 'subtitle x is live-derived');
  assert.notEqual(planA.ops[2].x, planB.ops[2].x, 'percent x is live-derived');
});

test('proof: blank canvas scores 0; empty plan paints 0', () => {
  const blankSink = makeRecorder();
  assert.equal(blankSink.calls.length, 0, 'blank sink scores 0 initially');

  const audit = paintEndingPlan(blankSink, { ops: [] });
  assert.deepEqual(audit, { art: 0, dots: 0 }, 'empty plan audit is { art: 0, dots: 0 }');
  assert.equal(blankSink.calls.length, 0, 'blank sink receives 0 calls');
});

test('proof: ending touch hit-test shares the exact native draw grid (CX-0x61, CY-0x12)', () => {
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    // Top-left of cell 0
    const cell0 = endingCellXY(CX, CY, 0);
    assert.equal(endingHitAct(cell0.x, cell0.y, CX, CY), 15003, 'hit cell 0 top-left');
    assert.equal(endingHitAct(cell0.x + 26, cell0.y + 29, CX, CY), 15003, 'hit cell 0 bottom-right');
    assert.equal(endingHitAct(cell0.x - 1, cell0.y, CX, CY), -1, 'miss cell 0 left');

    // Cell 20 (row 2, col 6)
    const cell20 = endingCellXY(CX, CY, 20);
    assert.equal(endingHitAct(cell20.x + 10, cell20.y + 10, CX, CY), 15023, 'hit cell 20');

    // Cell 7 (row 1, col 0)
    const cell7 = endingCellXY(CX, CY, 7);
    assert.equal(endingHitAct(cell7.x + 5, cell7.y + 5, CX, CY), 15010, 'hit cell 7');
  }
});

/* ============================ Char Tap Resolution & Page Proof ============================ */

test('proof: char row tap selects/confirms, arrow lands absolute 7 / 6, touch page 0x10 <-> 0x11', () => {
  const total = 10;
  let cursor = 0;
  // The stu touch page is NOT derived from the cursor: CharMenu_OnMsgOpen
  // @0x34110-@0x34144 fixes it at open, and only the two touch paging arms
  // move it (@0x33e0c next -> 0x11, @0x33d30 prev -> 0x10). Keyboard/row
  // moves leave it stale (the original S12-06 bug).
  let page = 0x10;

  // 1. Initial state: cursor = 0 on page 0x10
  assert.equal(cursor, 0);
  assert.equal(page, 0x10);

  // 2. Tap row 3 off-cursor (act 15004 -> index 3): moves cursor to 3
  const tapRow3 = charTapOutcome(15004, { cursor, total, inGame: false });
  assert.equal(tapRow3.kind, 'move-cursor');
  assert.equal(tapRow3.to, 3);
  cursor = tapRow3.to;
  assert.equal(cursor, 3);
  assert.equal(page, 0x10, 'a row tap never repages the touch table');

  // 3. Tap row 3 on-cursor: confirms -> key -5 to CharInfoMenu
  const confirmRow3 = charTapOutcome(15004, { cursor, total, inGame: false });
  assert.equal(confirmRow3.kind, 'key');
  assert.equal(confirmRow3.key, -5);
  assert.equal(confirmRow3.to, 'CharInfoMenu_OnMsgOpen(1) @0x329c4');

  // 4. Tap next arrow (act 15008): native lands at absolute selChar(7) @0x33db0
  const tapNext = charTapOutcome(15008, { cursor, total, inGame: false });
  assert.equal(tapNext.kind, 'page');
  assert.equal(tapNext.to, 7, 'next arrow lands absolute at 7');
  cursor = tapNext.to;
  page = tapNext.page;
  assert.equal(cursor, 7);
  assert.equal(page, 0x11, 'touch next stuSetPage(0x11) @0x33e0c');

  // 5. On page 2 (start = 7), tap row 1 (act 15002 -> index 7 + 1 = 8) off-cursor: moves cursor to 8
  const tapRow1Page2 = charTapOutcome(15002, { cursor, total, inGame: false });
  assert.equal(tapRow1Page2.kind, 'move-cursor');
  assert.equal(tapRow1Page2.to, 8);
  cursor = tapRow1Page2.to;
  assert.equal(cursor, 8);
  assert.equal(page, 0x11, 'a row tap never repages the touch table');

  // 6. Tap prev arrow (act 15009): native lands at absolute selChar(6) @0x33d10
  const tapPrev = charTapOutcome(15009, { cursor, total, inGame: false });
  assert.equal(tapPrev.kind, 'page');
  assert.equal(tapPrev.to, 6, 'prev arrow lands absolute at 6');
  cursor = tapPrev.to;
  page = tapPrev.page;
  assert.equal(cursor, 6);
  assert.equal(page, 0x10, 'touch previous stuSetPage(0x10) @0x33d30');

  // 7. Cancel tap (act 15000): returns -16
  const tapCancel = charTapOutcome(15000, { cursor, total, inGame: false });
  assert.equal(tapCancel.kind, 'key');
  assert.equal(tapCancel.key, -16);
  assert.equal(tapCancel.to, 'CollMain_OnMsgOpen @0x33f10');

  // 8. Out-of-bounds row tap (e.g. row 4 on page 2 -> index 7 + 3 = 10 >= total 10): ignored
  const tapOutOfBounds = charTapOutcome(15004, { cursor: 7, total: 10, inGame: false });
  assert.equal(tapOutOfBounds.kind, 'ignore');
});

/* ================= two-size chrome: char face + mission plate ============= */

test('proof: char list face at (CX+0xf, CY+0x28 IG / CY+0x33 OOG); mission plate at (CX-0x6c, CY-0x51) — two CX/CY', () => {
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    const oog = describeCharDraw({ CX, CY, cursor: 0, inGame: false });
    const faceOog = oog.ops.find((o) => o.kind === 'face');
    assert.deepEqual([faceOog.x, faceOog.y], [CX + 0xf, CY + 0x33],
      `OOG face = CY+0x28 +0xb (@0x33808/@0x33818) for CX=${CX}, CY=${CY}`);
    assert.equal(faceOog.record, '_sprCharMenu');
    const ig = describeCharDraw({ CX, CY, cursor: 0, inGame: true });
    const faceIg = ig.ops.find((o) => o.kind === 'face');
    assert.deepEqual([faceIg.x, faceIg.y], [CX + 0xf, CY + 0x28], 'IG face = CY+0x28');
    const mp = describeMissionDraw({
      inGame: false, cursor: 0, CX, CY, getSwitch: () => 0, texts: (b, i) => `B${b}:${i}`,
    });
    const plate = mp.ops.find((o) => o.kind === 'gbm');
    assert.deepEqual([plate.child, plate.x, plate.y], [0x15, CX - 0x6c, CY - 0x51],
      `mission plate child 0x15 @0x878b4 at (CX-0x6c, CY-0x51) for CX=${CX}, CY=${CY}`);
    assert.equal(plate.anchor, 9);
  }
  // The two sizes disagree everywhere a baked constant would agree.
  const fa = describeCharDraw({ CX: LCD_A.CX, CY: LCD_A.CY, cursor: 0, inGame: false });
  const fb = describeCharDraw({ CX: LCD_B.CX, CY: LCD_B.CY, cursor: 0, inGame: false });
  assert.notEqual(fa.ops.find((o) => o.kind === 'face').y, fb.ops.find((o) => o.kind === 'face').y);
});

/* ==================== Detail Paints BUILT + malformed-input guards ========= */

test('detail paints are BUILT; only malformed input still fails closed (pins moved: was fail-closed BY NAME)', () => {
  // OLD pins (moved forward):
  //   assert.throws(() => paintCharInfoPlan(), /CharInfoMenu/);   // fail closed by name
  //   assert.throws(() => paintEndDscDetailPlan(), /EndDscMenu/); // fail closed by name
  // NEW: the paints build plans and execute them (full proofs live in
  // tests/rop3-detail-paints-built.test.js); the same call with NO SINK still
  // throws — the message just names the required sink, not a missing decode.
  const ci = describeCharInfoDraw({
    CX: 160, CY: 240, inGame: true, charId: 0, selected: 0,
    getCharName: () => 'N', getCharSex: () => 0, getCharAge: () => 30, getCharJob: () => 'J',
    getCharHeight: () => 175, getProfileSubect: () => 'P', getSwitchProfile: () => 1,
    texts: (b, i) => `B${b}:${i}`,
  });
  const calls = [];
  const sink = { fillRect: (x, y, w, h) => calls.push([x, y, w, h]) };
  const auditCi = paintCharInfoPlan(sink, ci);
  assert.deepEqual(auditCi, { panels: 2, dividers: 4, icons: 11, overlays: 0, cursorEff: 1, portrait: 1, text: 5 },
    'both #dfdfdf panels + 4 dividers paint at the LIVE 320x480 halves; 10 grid cells + the sex icon count as markers, never guessed pixels');
  const ed = describeEndDscDraw({
    CX: 160, CY: 240, getEndSwitch: () => 1, getEndTitle: () => 'T',
    getEndDsc: () => 'a;b;c;d', getEndHint: () => 'H', texts: (b, i) => `B${b}:${i}`,
  });
  const calls2 = [];
  const auditEd = paintEndDscDetailPlan({ fillRect: (x, y, w, h) => calls2.push([x, y, w, h]) }, ed);
  assert.equal(auditEd.panels, 2, 'title + hint panels');
  assert.equal(auditEd.lines, 4, 'single page paints its 4 lines');
  assert.equal(auditEd.scrollbar, 0, 'pages==1 draws no bar');
  assert.throws(() => paintCharInfoPlan(), /CharInfoMenu/); // malformed input: sink required
  assert.throws(() => paintEndDscDetailPlan(), /EndDscMenu/); // malformed input: sink required
  assert.throws(() => endingGridOrigin('bad', 200), /RangeError/);
  assert.throws(() => charPercentXY(120, 'bad'), /RangeError/);
  assert.throws(() => describeEndingGalleryDraw({ getEndSwitch: null }), /RangeError/);
});
