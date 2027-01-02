// Consolidated unit suite (12 source files): tests/unit/rop3/rop3-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP3Boot, rop3DialoguePageView } from '../../../src/packs/rop3/adapters/boot.js';
import { rop3SkipZone } from '../../../src/packs/rop3/adapters/state.js';
import { parseRoP3ConditionChunk } from '../../../src/packs/rop3/domain/cond.js';
import { createEvtLayers3, evtDrawParEff3, evtFocusLineCell3, evtFreeFocusLine3, evtFreeParEff3, evtLoadFocusLine3, evtLoadParEff3, evtParEffOrigin3, evtReleaseLayers3, evtStepFocusLine3 } from '../../../src/packs/rop3/domain/event-layers.js';
import { CONDITION_NAMES_ROP3, decodeRoP3FunctionChunk, FUNCTION_WIDTHS_ROP3, ROP3_GEOMETRY } from '../../../src/packs/rop3/domain/opcode.js';
import { createRoP3PatchPolicy, setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/domain/scenario.js';
import { rop3RealCharImgIdx } from '../../../src/packs/rop3/application/vm.js';
import * as W from '../../../src/packs/rop3/domain/world.js';
import { describeEndDscDraw as __imp_2_describeEndDscDraw, describeEndingGalleryDraw, endDscTapOutcome, endingCellXY, endingGridOrigin, endingHitAct, endingPanelRect, endingPercentXY, endingScrollbar, endingTapOutcome, endingWindow, paintEndDscDetailPlan, paintEndingPlan, ROP3_ENDDSC, ROP3_ENDING_MENU } from '../../../src/packs/rop3/presentation/render/collection.js';
import { createRoP3CreditsState, describeRoP3CreditsDraw, paintRoP3CreditsPlan, ROP3_CREDITS_TIMING } from '../../../src/packs/rop3/presentation/render/credits.js';
import { createPageText, describeCharDscDraw, describeCharInfoDraw as __imp_3_describeCharInfoDraw, describeEndDscDraw as __imp_5_describeEndDscDraw, describeKeywordDscDraw, paintCharDscPlan, paintCharInfoPlan as __imp_4_paintCharInfoPlan, paintEndDscPlan, paintKeywordDscPlan, ROP3_CHAR_DSC_DETAIL, ROP3_CHARINFO_DETAIL, ROP3_ENDDSC_DETAIL, ROP3_KEYWORD_DSC_DETAIL } from '../../../src/packs/rop3/presentation/render/details.js';
import { ROP3_NATIVE_METRICS } from '../../../src/packs/rop3/presentation/render/font.js';
import * as fm from '../../../src/packs/rop3/presentation/render/front-menu.js';
import { describeKeywordDraw, paintKeywordDetailPlan, paintKeywordPlan } from '../../../src/packs/rop3/presentation/render/keyword.js';
import { createPaperMachine } from '../../../src/packs/rop3/presentation/render/menu.js';
import { rop3Css565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { charInfoTapOutcome, charPercentXY, charTapOutcome, describeCharDraw, describeCharInfoDraw as __imp_1_describeCharInfoDraw, describeMissionDraw, describeTimeLineDraw, paintCharInfoPlan as __imp_0_paintCharInfoPlan, paintCharPlan, ROP3_CHAR_ACTS, ROP3_CHAR_MENU, ROP3_CHARINFO_ACTS, timelineSetCurPage } from '../../../src/packs/rop3/presentation/render/secondary.js';
import { paintRoP3SelectBar, rop3SelectDrawPlan, rop3SelectPopup } from '../../../src/packs/rop3/presentation/render/select-bar.js';
import { drawRoP3Page, layoutRoP3Text, LINE_HEIGHT, ROP3_BATTLE_WRAP_WIDTH, ROP3_TEXTBOX_MARKER, ROP3_TEXTBOX_SHEET, rop3BattleWrapWidth, rop3DialogueLinesPerPage, rop3Mode0WrapWidth, rop3Mode2WrapWidth, rop3Mode4WrapWidth, rop3WrapWidthForDialogue } from '../../../src/packs/rop3/presentation/render/text.js';
import { rop3Cells, rop3DrawWalk } from '../../../src/packs/rop3/presentation/render/textbox.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3CollectionAdapter, createRoP3FrontAdapter, createRoP3NetAdapter, createRoP3OfflineService, createRoP3SavesAdapter, createRoP3TitleAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';
import { createRoP3KeywordAdapter, keywordDscTapOutcome, ROP3_KEYWORD_DSC_ACTS, ROP3_KEYWORD_DSC_PAGES } from '../../../src/packs/rop3/presentation/ui/keyword.js';
import { MAPS_FILE } from '../../fixtures/rop3-routes/chain-paths.mjs';
import { buildDoc, cascadeFor } from '../../fixtures/rop3-routes/extract-invariants.mjs';
import { guardHolds } from '../../fixtures/rop3-routes/guards.mjs';
import { changedBox, decodePngRgba, decodeStaged, LCD_H, LCD_W, makeSoftwareCanvas } from '../../helpers/rop2-pixel-oracle.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop3-cash-status-row-faithful.test.js ---
await __suiteDescribe("rop3-cash-status-row-faithful", async () => {
/** S09-17 — purchase prices/status labels sit on their row's title origin.
 *
 *  CashMain_drawCashMain @0x6ebd4 uses one textY sb per 0x16 row. The
 *  unselected calls @0x6ed54 (title) and @0x6ed80 (status), and the selected
 *  calls @0x6eeec / @0x6ef10, all receive the SAME sb: Y=160,182,204,226,248.
 *  The status is centred at X=191 (@0x6eca8). The port used the background
 *  fill's rowY-4, five pixels too high.
 */


const LCD = { CX: 120, CY: 200, W: 240, H: 400 };

test('cash rows: title and status share Y=rowY+1, status centred at X=191', () => {
  const st = fm.createCashMain();
  fm.openCashMain(st, 1);
  const labels = ['a', 'b', 'c', 'd', 'e'];
  const descs = ['da', 'db', 'dc', 'dd', 'de'];
  const data = {
    mainSel: 0, title: 'buy', labels, descs,
    switches: [0, 0, 0, 0, 0], won: '원', purchased: ['구매완료', '구매불가', '적용'],
  };
  for (const cur of [0, 3]) {
    st.menu.curSel = cur;
    const plan = fm.describeRoP3Cash(st, data, () => 3, LCD);
    const rows = plan.draws.filter((d) => d.kind === 'hftext' && d.anchor === 1);
    const titles = labels.map((t) => plan.draws.find((d) => d.kind === 'hftext' && d.text === t));
    assert.deepEqual(titles.map((d) => d.y), [160, 182, 204, 226, 248], 'title origins');
    assert.deepEqual(rows.map((d) => d.y), [160, 182, 204, 226, 248], `status origins, curSel=${cur}`);
    assert.deepEqual(rows.map((d) => d.x), [191, 191, 191, 191, 191], 'status anchor X=191');
    assert.deepEqual(titles.map((d) => d.y), rows.map((d) => d.y), 'title/status share one textY sb');
  }
});
});

// --- tests/rop3-collchildren-proof.test.js ---
await __suiteDescribe("rop3-collchildren-proof", async () => {
  const paintCharInfoPlan = __imp_0_paintCharInfoPlan;
  const describeCharInfoDraw = __imp_1_describeCharInfoDraw;
  const describeEndDscDraw = __imp_2_describeEndDscDraw;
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
 *    (src/packs/rop3/presentation/render/details.js, proven in tests/rop3-detail-paints-built).
 *    What still fails closed here is the malformed-input guard (missing sink).
 */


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

    // 2. Cursor on locked cell (id 1) — summary + section footer STILL emit (@0x8d178 -> @0x8d030)
    const planLockedCursor = describeEndingGalleryDraw({
      CX, CY, cursor: 1, getEndSwitch, getEndTitle,
      getEndSection: () => 2, getEndSummary: (id) => `Sum ${id}`,
    });
    const footerTitleLocked = planLockedCursor.ops.find((o) => o.kind === 'title');
    assert.ok(footerTitleLocked, 'footer title exists for locked cursor');
    assert.deepEqual(footerTitleLocked.text, { bank: 5, id: 0x12 }, 'footer displays locked Text(5,0x12)');
    assert.equal(footerTitleLocked.locked, true);
    const footerSummaryLocked = planLockedCursor.ops.find((o) => o.kind === 'summary');
    assert.deepEqual([footerSummaryLocked.section, footerSummaryLocked.text], [2, 'Sum 1'], 'locked ending still emits summary footer @0x8d178 -> @0x8d030');

    const subtitleOp = planUnlockedCursor.ops.find((o) => o.kind === 'text');
    assert.deepEqual([subtitleOp.x, subtitleOp.y], [CX - 0x11, CY - 0x44], 'subtitle at (CX-0x11, CY-0x44 @0x6eb98)');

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
});

// --- tests/rop3-credits-fade-bands-faithful.test.js ---
await __suiteDescribe("rop3-credits-fade-bands-faithful", async () => {
// Native EventMgr_drawStaff @ 0x46150:
// 0x46290-0x46304 draws 4 interleaved top/bottom black fade bands through
// DM_FillRectAlphaRGB @ 0x39260 (at 0x462b4 and 0x462f8).
// Top percentages: [100, 90, 80, 70] at y = [0, 26, 52, 78] (height 26).
// Bottom percentages: [50, 60, 70, 80] at y = [296, 322, 348, 374] (height 26).
//
// Native DM_FillRectAlphaRGB @ 0x39260 (format 1 branch 0x39418-0x39498):
// Unpacks stored 565 channels, weights with (255 - alpha), shifts and repacks into RGB565.
// For credits frame 200 (0-based, scrollY = -203), pixel (103, 101) with pre-band
// text RGB[196, 194, 185, 255] in band 3 (y=78, alpha 70%) evaluates to RGB565 word 0x39c6.
// Canvas 8-bit float alpha compositing produces RGBA[59, 58, 56, 255] which quantizes to 0x39c7.

test('credits fade bands use DM_FillRectAlphaRGB RGB565 blend (EventMgr_drawStaff 0x46150, DM_FillRectAlphaRGB 0x39260)', () => {
  const W = 240;
  const H = 400;
  const buf = new Uint8ClampedArray(W * H * 4);

  // Pixel (103, 101) sits in top band 3 (y=78..103, alpha 70%)
  const idx = (101 * W + 103) * 4;
  buf[idx] = 196;
  buf[idx + 1] = 194;
  buf[idx + 2] = 185;
  buf[idx + 3] = 255;

  let globalAlpha = 1;
  let fillStyle = '#000000';
  const ctx = {
    save() {},
    restore() {},
    set globalAlpha(v) { globalAlpha = v; },
    get globalAlpha() { return globalAlpha; },
    set fillStyle(v) { fillStyle = v; },
    get fillStyle() { return fillStyle; },
    fillRect(x, y, w, h) {
      if (globalAlpha < 1) {
        // Standard 8-bit browser canvas compositing with black
        for (let r = 0; r < h; r += 1) {
          for (let c = 0; c < w; c += 1) {
            const i = ((y + r) * W + (x + c)) * 4;
            buf[i] = Math.round(buf[i] * (1 - globalAlpha));
            buf[i + 1] = Math.round(buf[i + 1] * (1 - globalAlpha));
            buf[i + 2] = Math.round(buf[i + 2] * (1 - globalAlpha));
          }
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let r = 0; r < h; r += 1) {
        for (let c = 0; c < w; c += 1) {
          const si = ((y + r) * W + (x + c)) * 4;
          const di = (r * w + c) * 4;
          data[di] = buf[si];
          data[di + 1] = buf[si + 1];
          data[di + 2] = buf[si + 2];
          data[di + 3] = buf[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData({ width: w, height: h, data }, x, y) {
      for (let r = 0; r < h; r += 1) {
        for (let c = 0; c < w; c += 1) {
          const si = (r * w + c) * 4;
          const di = ((y + r) * W + (x + c)) * 4;
          buf[di] = data[si];
          buf[di + 1] = data[si + 1];
          buf[di + 2] = data[si + 2];
          buf[di + 3] = data[si + 3];
        }
      }
    },
  };

  const state = createRoP3CreditsState({ text: 'Line 0;Line 1', lineCount: 2 });
  state.scrollY = -203;
  state.frame = 200;
  const plan = describeRoP3CreditsDraw(state);
  const fontAssets = {
    font: {
      font: {},
      layout: () => ({
        pages: [{
          lines: [
            { text: 'Line 0', width: 20, lineIndex: 0 },
            { text: 'Line 1', width: 20, lineIndex: 1 },
          ],
        }],
      }),
      drawPage: () => {},
    },
  };

  paintRoP3CreditsPlan(ctx, plan, fontAssets);

  const r5 = buf[idx] >> 3;
  const g6 = buf[idx + 1] >> 2;
  const b5 = buf[idx + 2] >> 3;
  const rgb565 = (r5 << 11) | (g6 << 5) | b5;

  assert.equal(
    `0x${rgb565.toString(16)}`,
    '0x39c6',
    'credits fade band must blend through DM_FillRectAlphaRGB RGB565 integer math (0x39c6), not canvas float alpha (0x39c7)',
  );
});
});

// --- tests/rop3-credits-fade-rgb565.test.js ---
await __suiteDescribe("rop3-credits-fade-rgb565", async () => {
// Native EventMgr_drawStaff @ 0x46150 (0x46280-0x46318):
// Paints eight fade bands using DM_FillRectAlphaRGB @ 0x39260 (top 100, 90, 80, 70
// and bottom 50, 60, 70, 80). LCD format 1 branches to the RGB565 leaf @ 0x39418-0x394b8,
// blending directly into the 16-bit framebuffer via integer channel arithmetic
// rather than standard floating-point Canvas alpha.
test('S17-01: credits fade bands blend via RGB565 DM_FillRectAlphaRGB (EventMgr_drawStaff 0x46150, DM_FillRectAlphaRGB 0x39260)', () => {
  const W = 240;
  const H = 400;
  const buffer = new Uint8ClampedArray(W * H * 4);
  // Fill framebuffer with white (RGB565 0xFFFF -> RGBA 255, 255, 255, 255)
  buffer.fill(255);

  let putImageDataCalls = 0;
  const fakeCtx = {
    canvas: { width: W, height: H },
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const srcStart = ((y + row) * W + x) * 4;
        const srcEnd = srcStart + w * 4;
        out.set(buffer.subarray(srcStart, srcEnd), row * w * 4);
      }
      return { width: w, height: h, data: out };
    },
    putImageData(img, x, y) {
      putImageDataCalls += 1;
      for (let row = 0; row < img.height; row += 1) {
        const dstStart = ((y + row) * W + x) * 4;
        const srcStart = row * img.width * 4;
        buffer.set(img.data.subarray(srcStart, srcStart + img.width * 4), dstStart);
      }
    },
  };

  const fontAssets = {
    font: {
      font: {},
      layout: () => ({ pages: [{ lines: [{ text: 'Credit', width: 60, lineIndex: 0 }] }] }),
      drawPage() {},
    },
  };

  const state = createRoP3CreditsState({ text: 'Credit', lineCount: 1 });
  const plan = describeRoP3CreditsDraw(state);
  paintRoP3CreditsPlan(fakeCtx, plan, fontAssets);

  // 8 bands must be blended through dmFillRectAlphaRGB committing via putImageData
  assert.equal(putImageDataCalls, 8, 'all 8 fade bands must execute via 565 primitive with putImageData');

  // Verify RGB565 quantization on white background for the 80% black band at y=52..77:
  // Native integer math: pct 80 -> alpha = floor(80*255/100) = 204, inv = 51.
  // R5 = (51 * 248) >> 11 = 6 -> up5(6) = 49.
  // G6 = (51 * 252) >> 10 = 12 -> up6(12) = 48.
  // B5 = 6 -> up5(6) = 49.
  // Resulting pixel in 565 expanded RGBA is [49, 48, 49, 255].
  const idx = (55 * W + 100) * 4;
  assert.deepEqual(
    [buffer[idx], buffer[idx + 1], buffer[idx + 2]],
    [49, 48, 49],
    'band pixel must match native RGB565 integer blended channels [49, 48, 49]',
  );
});
});

// --- tests/rop3-credits-pitch-faithful.test.js ---
await __suiteDescribe("rop3-credits-pitch-faithful", async () => {
// Native HF_DrawTextAnchorH2 @ 0x67d78 (called by EventMgr_drawStaff @ 0x46150 at 0x46274):
// 0x68284: ldrsb r3, [r3] (reads HEIGHT_HAN = 11)
// 0x68290: add r3, r3, #5 (11 + 5 = 16)
// 0x68294: add r2, r2, r3 (y += 16)
// Native staff-roll pitch is exactly 16 pixels per row.
test('staff credits use native 16-pixel row pitch (EventMgr_drawStaff 0x46150, HF_DrawTextAnchorH2 0x67d78)', () => {
  assert.equal(
    ROP3_CREDITS_TIMING.lineStride,
    16,
    'ROP3_CREDITS_TIMING.lineStride must be 16 (HEIGHT_HAN 11 + 5)',
  );

  const text = 'Line 0;Line 1;Line 2;Line 3;Line 4;Line 5';
  const state = createRoP3CreditsState({ text, lineCount: 6 });
  state.scrollY = 100;
  const plan = describeRoP3CreditsDraw(state);
  const textOp = plan.draws.find((d) => d.kind === 'roll-text');
  assert.ok(textOp, 'roll-text draw op must exist');
  assert.equal(textOp.lineStride, 16, 'plan draw op lineStride must be 16');

  const drawnLines = [];
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
  };
  const fakeFontAssets = {
    font: {
      font: {},
      layout(str, opts) {
        const parts = str.split(';');
        return {
          pages: [
            {
              lines: parts.map((t, idx) => ({
                text: t,
                width: 100,
                lineIndex: idx,
              })),
            },
          ],
        };
      },
      drawPage(_ctx, _font, page, x, y, opts) {
        drawnLines.push({ text: page.lines[0].text, x, y, lineHeight: opts?.lineHeight });
      },
    },
  };

  paintRoP3CreditsPlan(fakeCtx, plan, fakeFontAssets);
  assert.equal(drawnLines.length, 6);
  assert.equal(drawnLines[0].y, 100);
  assert.equal(drawnLines[1].y, 116);
  assert.equal(drawnLines[3].y, 148); // 100 + 3 * 16
  assert.equal(drawnLines[5].y, 180); // 100 + 5 * 16
});
});

// --- tests/rop3-detail-paints-built.test.js ---
await __suiteDescribe("rop3-detail-paints-built", async () => {
  const describeCharInfoDraw = __imp_3_describeCharInfoDraw;
  const paintCharInfoPlan = __imp_4_paintCharInfoPlan;
  const describeEndDscDraw = __imp_5_describeEndDscDraw;
  const paintCharInfoAlias = __imp_0_paintCharInfoPlan;
/** RoP3 detail paints BUILT — CharInfoMenu, EndDscMenu, KeywordDscMenu.
 *
 *  Spec: tests/rop3-detail-paints-words.test.js + its fixture words.json
 *  (native addresses below are THAT fixture's; nothing here trusts prose over
 *  the fixture). Port: src/packs/rop3/presentation/render/details.js (single engine owner) wired
 *  through collection.js / secondary.js / keyword.js, touches in
 *  src/packs/rop3/presentation/ui/keyword.js + secondary.js (charInfoTapOutcome) and the
 *  collection adapter (src/packs/rop3/presentation/ui/index.js dsc arms).
 *
 *  Proof discipline (the traps this project paid for):
 *  - NO image is ever opened — panels are proven by PIXEL COUNTS and SAMPLED
 *    COLOUR on a 240x400 AND a 320x480 framebuffer (live CX/CY at 120/200 vs
 *    160/240 — a baked constant fails the second size), plus the fixture's
 *    audit words quoted per op cite.
 *  - Every panel rect: 0xdfdfdf sampled at the four corners and one pixel
 *    OUTSIDE each edge must NOT be 0xdfdfdf.
 *  - The page-text helper is ONE function (createPageText) with
 *    lines/spacing/scrollbar/len as parameters: EndDsc 4/2/47,
 *    KeywordDsc 6/2/79 — a known 9-line string pages 3 vs 2.
 *  - READ mark (GameData_setSwitchKeywordRead @0x4cda0, bl @0x6ae6c) is a
 *    STATE WRITE ON OPEN; the tests show it fires on open/re-open and never
 *    on close or on a bare detail tap.
 *  - "Any touch closes" is DELETED: unlisted acts answer 'none' (the jump-
 *    table DEFAULT slot -> initTouchPoint tail), never a dismissal.
 *  - Blank canvas scores 0; art children are origin markers, never guessed.
 */


const LCD_A = { W: 240, H: 400, CX: 120, CY: 200 }; // the native halves
const LCD_B = { W: 320, H: 480, CX: 160, CY: 240 }; // a second device — bakes die here
const SIZES = [LCD_A, LCD_B];
const DFDFDF = '#dfdfdf';
const NINE = 'l0;l1;l2;l3;l4;l5;l6;l7;l8'; // nine hard lines (';' is the tokenized newline)

const texts = (bank, id) => `B${bank}:${id}`;

/* ------------------------------ framebuffer sink ---------------------------- */
function framebuffer(W, H) {
  const px = new Array(W * H).fill(null);
  const sink = {
    calls: 0,
    fillRect(x, y, w, h, rgb) {
      sink.calls += 1;
      for (let j = 0; j < h; j += 1) {
        for (let i = 0; i < w; i += 1) {
          const X = x + i; const Y = y + j;
          if (X >= 0 && X < W && Y >= 0 && Y < H) px[Y * W + X] = rgb ?? '#marker';
        }
      }
    },
  };
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? null : px[y * W + x]);
  return { sink, at, blank: () => px.every((v) => v === null) };
}

function corners(fb, r) {
  return [
    fb.at(r.x, r.y), fb.at(r.x + r.w - 1, r.y),
    fb.at(r.x, r.y + r.h - 1), fb.at(r.x + r.w - 1, r.y + r.h - 1),
  ];
}
function outside(fb, r) {
  return [
    fb.at(r.x - 1, r.y), fb.at(r.x + r.w, r.y),
    fb.at(r.x, r.y - 1), fb.at(r.x, r.y + r.h),
  ];
}

/* --------------------------- the three plan builders ------------------------- */
function charPlan(CX, CY, { inGame = false, selected = 0, state = (pid) => (pid === 2 ? 2 : 1) } = {}) {
  return describeCharInfoDraw({
    CX, CY, inGame, selected, charId: 0, // pid = char*10 + trait (catalogs3 g1) -> pids 0..9 here
    getCharName: (id) => `NAME${id}`, getCharSex: () => 1, getCharAge: () => 30,
    getCharJob: () => 'JOB', getCharHeight: () => 175, getProfileSubect: () => 'PROF',
    getSwitchProfile: state, texts,
  });
}
function endPlan(CX, CY, { unlocked = true, page = 0 } = {}) {
  return describeEndDscDraw({
    CX, CY, endingId: 7, page,
    getEndSwitch: () => (unlocked ? 1 : 0),
    getEndTitle: (id) => `ETITLE${id}`, getEndDsc: () => NINE,
    getEndHint: () => 'HINT', texts,
  });
}
function keyPlan(CX, CY, { inGame = false, sw = 2, page = 0, isKeyImgShow = false } = {}) {
  return describeKeywordDscDraw({
    CX, CY, inGame, keywordId: 9, page, isKeyImgShow,
    getSwitchKeyword: () => sw, getKeywordSubject: (id) => `SUBJ${id}`,
    getKeywordDsc: () => NINE, texts,
  });
}

/* =========================== CharInfoMenu (@0x32bd0) ======================== */

test('charinfo: both #dfdfdf panels land at the spec offsets — corners + one px outside, two sizes, IG vs OOG -12', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const inGame of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = charPlan(CX, CY, { inGame });
      const a = paintCharInfoPlan(fb.sink, plan);
      const shift = inGame ? 0 : ROP3_CHARINFO_DETAIL.oogShift; // -12
      const top = { x: CX - 0x70, y: CY - 0x26 + shift, w: 153, h: 39 };
      const bottom = { x: CX - 0x70, y: CY + 0x76 + shift, w: 153, h: 20 };
      assert.deepEqual(plan.top, Object.freeze(top), `top panel CX-0x70 @0x32c18, CY-0x26 @0x32c1c (153 @0x32c5c, 39 @0x32c10)`);
      assert.deepEqual(plan.bottom, Object.freeze(bottom), 'bottom panel @0x32ed0/@0x32ecc (153 @0x32ef4, 20 @0x32ee4)');
      assert.deepEqual(corners(fb, top), Array(4).fill(DFDFDF), `top corners @0x3327c (size ${W}x${H} inGame=${inGame})`);
      assert.ok(outside(fb, top).every((v) => v !== DFDFDF), 'top outside edges are not panel fill');
      assert.deepEqual(corners(fb, bottom), Array(4).fill(DFDFDF), 'bottom corners');
      assert.ok(outside(fb, bottom).every((v) => v !== DFDFDF), 'bottom outside edges');
      assert.equal(a.panels, 2);
      assert.equal(a.dividers, 4, '1x11 #474138 dividers @0x33284 x2 per row');
      assert.equal(a.portrait, 1);
    }
  }
});

test('charinfo: rows at panel y0+7 / y0+23, grid 2x5 pitch 27/30, portrait +0xb only when OOG', () => {
  for (const { CX, CY } of SIZES) {
    const ig = charPlan(CX, CY, { inGame: true });
    const oog = charPlan(CX, CY, { inGame: false });
    assert.equal(ig.row0, ig.top.y + 7, 'Name/Sex/Age row @0x32c84-adjacent');
    assert.equal(ig.row1, ig.top.y + 23, 'Job/Height row add #0x17 @0x32e0c');
    const name = ig.ops.find((o) => o.kind === 'outlineText' && String(o.text).startsWith('NAME'));
    const job = ig.ops.find((o) => o.kind === 'text' && o.text === 'JOB');
    assert.deepEqual([name.x, name.y], [CX - 0x63, ig.row0], 'name text CX-0x63 @0x32cf8');
    assert.deepEqual([job.x, job.y], [CX - 0x63, ig.row1], 'job CX-0x63 (row 1)');
    const age = ig.ops.find((o) => o.kind === 'textAnchor' && o.y === ig.row0);
    assert.deepEqual([age.x, age.w, age.anchor], [CX + 0x20, 50, 2], 'age CX+0x20 @0x32dbc, w #0x32 @0x32de4, right anchor');
    assert.equal(age.text, 'B0:21', 'Text(0,0x15) format @0x32d84 via MC_knlSprintk @0x32dc0');
    const sex = ig.ops.find((o) => o.kind === 'gbm' && o.x === CX - 0x3d);
    assert.deepEqual([sex.child, sex.y], [3, ig.row0], 'sex icon child 2+sex @0x32d30/#0x2c');
    // grid: first cell origin + col-4 sentinel (row break `add sb,r7,#7 @0x33028`)
    const grid = (o) => o.kind === 'gbm' && Number.isInteger(o.cell);
    const cells = oog.ops.filter(grid);
    assert.equal(cells[0].x, CX - 0x65, 'grid x0 = CX-0x65 @0x33030');
    assert.equal(cells[0].y, CY + 0x10 - 12, 'grid y0 = CY+0x10 + OOG');
    assert.equal(cells.filter((o) => !o.overlay).length, 10, 'ten cells drawn (state 1/2/3)');
    assert.equal(charPlan(CX, CY, { state: () => 0 }).ops.filter((o) => o.kind === 'gbm' && Number.isInteger(o.cell)).length, 0,
      'state0 cells draw NOTHING (empty/locked @0x33068) — the sex icon (no cell index) is unaffected');
    assert.equal(cells.filter((o) => o.overlay).length, 1, 'state-2 overlay child 0x10 at (x-3,y+9)');
    const xs = [...new Set(cells.filter((o) => !o.overlay).map((o) => o.x))].sort((a, b) => a - b);
    assert.deepEqual(xs, [CX - 0x65, CX - 0x65 + 27, CX - 0x65 + 54, CX - 0x65 + 81, CX + 7], 'col pitch 27 @0x330c8, sentinel CX+7 @0x33028');
    const ys = [...new Set(oog.ops.filter(grid).filter((o) => !o.overlay).map((o) => o.y))].sort((a, b) => a - b);
    assert.deepEqual(ys, [CY + 0x10 - 12, CY + 0x10 - 12 + 30], 'row pitch 30 @0x33110');
    // portrait: CY+0x28 IG / +0xb more OOG (addeq @0x331b4)
    const pIg = ig.ops.find((o) => o.kind === 'sprite');
    const pOg = oog.ops.find((o) => o.kind === 'sprite');
    assert.deepEqual([pIg.x, pIg.y, pIg.record, pIg.flags], [CX + 0xf, CY + 0x28, '_sprCharMenu', 0x12]);
    assert.equal(pOg.y, CY + 0x28 + 0xb, 'portrait +0xb when out-of-game');
  }
});

test('charinfo touch: cancel/profile acts only — every listed act -> result; the any-touch-close arm is DEAD', () => {
  // OOG: cancel 15000 (0x3a80+0x18), buttons 15001..15010; IG: +4 (15004 / 15005..15014)
  assert.deepEqual([ROP3_CHARINFO_ACTS.outGame.cancel, ROP3_CHARINFO_ACTS.outGame.button0, ROP3_CHARINFO_ACTS.inGame.cancel], [15000, 15001, 15004]);
  for (const [inGame, cancel, base] of [[false, 15000, 15001], [true, 15004, 15005]]) {
    assert.equal(charInfoTapOutcome(cancel, { inGame }).key, -16, `${cancel} -> -16 (mvn r0,#0xf @0x324d4)`);
    assert.equal(charInfoTapOutcome(cancel, { inGame }).to, 'CharMenu_OnMsgOpen @0x34064');
    for (let idx = 0; idx < 10; idx += 1) {
      const onSel = charInfoTapOutcome(base + idx, { inGame, selected: idx });
      assert.equal(onSel.key, -5, `${base + idx} on selection -> -5 (mvn r0,#4 @0x324e0)`);
      assert.equal(onSel.to, 'CharDscMenu_OnMsgOpen @0x320e4');
      const off = charInfoTapOutcome(base + idx, { inGame, selected: (idx + 1) % 10 });
      assert.deepEqual([off.kind, off.to], ['select', idx], `${base + idx} off-selection moves _charInfoMenu[0] + cursor eff @0x324c8`);
    }
    // REFUTATION: an unlisted act does NOTHING — it never closes the detail.
    for (const dead of [14999, 15000, 15004, base + 10, 15024, 15999]) {
      if (dead === cancel || (dead >= base && dead < base + 10)) continue;
      assert.equal(charInfoTapOutcome(dead, { inGame }).kind, 'none', `${dead} is the initTouchPoint tail, not a close`);
    }
  }
  // and the LIST parent still pages/returns -16 exactly as before (unchanged)
  assert.equal(charTapOutcome(15000, { cursor: 0, inGame: false }).key, -16);
});

test('charinfo text sources fail closed BY NAME (no invented string) and paint markers only', () => {
  assert.throws(() => describeCharInfoDraw({ CX: 120, CY: 200, texts, getCharSex: () => 0, getCharAge: () => 1, getCharJob: () => '', getCharHeight: () => 1, getProfileSubect: () => '', getSwitchProfile: () => 0 }), /getCharName.*FAIL CLOSED/s);
  assert.throws(() => charPlan(120, 200, { state: () => 9 }), /not 0\.\.3/);
  const fb = framebuffer(240, 400);
  const plan = charPlan(120, 200);
  paintCharInfoPlan(fb.sink, plan);
  // art children are origin markers, never guessed pixels: no marker carries a colour
  const markers = fb.sink.calls;
  assert.ok(markers > 0);
  const title = plan.ops.find((o) => o.kind === 'outlineText' && String(o.text).startsWith('01.'));
  assert.equal(title.text, '01.PROF', 'CharInfoMenu_drawTitle "%02d." prefix lit @0x9fb58 (add #1 @0x32500)');
  assert.deepEqual([title.x, title.y], [120 - 0x70 + 0xa, 200 + 0x76 - 12 + 5], 'subject at panel2+(0xa @0x32f44, 5 @0x32f3c) OOG');
  assert.throws(() => paintCharInfoAlias(), /CharInfoMenu/, 'a missing sink still fails closed');
});

/* ============================== EndDscMenu (@0x8bd08) ======================= */

test('enddsc: title + hint panels at the spec offsets — corners + outside, two sizes; NO OOG shift exists here', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const unlocked of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = endPlan(CX, CY, { unlocked });
      paintEndDscPlan(fb.sink, plan);
      const title = { x: CX - 0x70, y: CY - 0x0e, w: 225, h: 20 };
      const hint = { x: CX - 0x71, y: CY + 0x5d, w: 226, h: 40 };
      assert.deepEqual(corners(fb, title), Array(4).fill(DFDFDF), `title panel @0x8bf38/0x8bf3c/#0xe1 @0x8bf40/20 @0x8bf18 lit @0x8c104 (u=${unlocked} ${W}x${H})`);
      assert.ok(outside(fb, title).every((v) => v !== DFDFDF), 'title outside');
      assert.deepEqual(corners(fb, hint), Array(4).fill(DFDFDF), 'hint panel @0x8c028/0x8c02c/226 @0x8c030/40 @0x8c004');
      assert.ok(outside(fb, hint).every((v) => v !== DFDFDF), 'hint outside');
      const hintIcon = plan.ops.find((o) => o.kind === 'gbm' && o.record === '_cMMImage');
      assert.deepEqual([hintIcon.child, hintIcon.x, hintIcon.y], [3, CX - 0x6f, CY + 0x53], 'hint icon _cMMImage child 3 @0x8c04c/0x8c054');
      const hintText = plan.ops.find((o) => o.text === 'HINT');
      assert.deepEqual([hintText.x, hintText.y, hintText.w], [CX - 0x69, CY + 0x62, 210], 'hint text @0x8c090/0x8c08c/w @0x8c094');
    }
  }
  // EndDsc is collection-only (T_D_MM): NO inGame parameter exists on the
  // builder (the -12/+OOG arms belong to CharInfo/KeywordDsc only), and the
  // geometry is size-identical between the two arms of the same size.
  assert.equal(describeEndDscDraw.length, 0, 'one defaulted options object — no inGame knob exists')
});

test('enddsc body: shared page-text helper, 4 lines/page + scrollbar (CX+0x64, CY+0x1a, len 47) — 9 lines page 3', () => {
  for (const { W, H, CX, CY } of SIZES) {
    const plan = endPlan(CX, CY, { unlocked: true });
    const body = plan.ops.find((o) => o.kind === 'pageText');
    assert.deepEqual([body.x, body.y, body.w, body.h], [CX - 0x65, CY + 0x0f, 195, 94], 'rect @0x8bca0/0x8bc9c/#0xc3 @0x8bce0/#0x5e @0x8bce4');
    assert.deepEqual([body.linesPerPage, body.lineSpacing, body.color], [4, 2, '#37322a'], 'lpp #4 @0x8bcb4, spacing #2 @0x8bcd0, body lit @0x8c108');
    assert.equal(plan.body.pageCount, 3, 'nine hard lines at 4/page -> 3 pages');
    const bar = plan.ops.find((o) => o.kind === 'scrollbar');
    assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x64, CY + 0x1a, 47], 'scrollbar @0x8bc98/#0x64, @0x8bc90/#0x1a, len #0x2f @0x8bcbc');
    const fb = framebuffer(W, H);
    paintEndDscPlan(fb.sink, plan);
    for (let i = 0; i < 47; i += 1) assert.equal(fb.at(bar.x + 1, bar.y + 7 + i), '#ffffff', `track pixel ${i}`);
    assert.equal(fb.at(bar.x + 1, bar.y + 7 + 47), null, 'track ends exactly at len 47');
    const lines = plan.ops.filter((o) => o.kind === 'pageLine');
    assert.deepEqual(lines.map((l) => l.text), ['l0', 'l1', 'l2', 'l3'], 'page 0 = first 4 lines');
    const p2 = endPlan(CX, CY, { unlocked: true, page: 2 });
    assert.deepEqual(p2.ops.filter((o) => o.kind === 'pageLine').map((l) => l.text), ['l8'], 'page 2 holds the 9th line');
  }
  // single page: no scrollbar op at all
  const one = endPlan(120, 200, { unlocked: true });
  one.ops.find((o) => o.kind === 'pageText');
  const tiny = describeEndDscDraw({
    CX: 120, CY: 200, getEndSwitch: () => 1, getEndTitle: () => 'T',
    getEndDsc: () => 'short one', getEndHint: () => 'H', texts,
  });
  assert.equal(tiny.ops.some((o) => o.kind === 'scrollbar'), false, 'pages==1 draws no bar (MenuFrame gate @0x6c10c parity)');
});

test('enddsc reader arms: unlocked paints title+dsc, locked paints Text(5,0x13)+Text(5,0x12) and NO body', () => {
  const fb = framebuffer(240, 400);
  const locked = endPlan(120, 200, { unlocked: false });
  paintEndDscPlan(fb.sink, locked);
  assert.equal(locked.ops.some((o) => o.kind === 'pageText'), false);
  assert.equal(locked.ops.some((o) => o.text === 'B5:19'), true, 'Text(5,0x13) @0x8bf7c');
  const sub = locked.ops.find((o) => o.text === 'B5:18');
  assert.deepEqual([sub.x, sub.y, sub.rgb], [120 - 0x65, 200 + 0x0f, '#37322a'], 'Text(5,0x12) @0x8bfa4 at (CX-0x65 @0x8bfd8, CY+0xf @0x8bfd0)');
  assert.ok(locked.ops.some((o) => o.text === 'HINT'), 'hint draws in BOTH arms');
  const un = endPlan(120, 200, { unlocked: true });
  assert.equal(un.ops.find((o) => o.kind === 'outlineText').text, 'ETITLE7', 'getEndTitle @0x8c0ac');
  const arrows = un.ops.filter((o) => o.kind === 'gbm' && o.record === '_cCMImage');
  assert.deepEqual([arrows[0].child, arrows[0].x, arrows[0].y], [0xb, 120 - 0x2a, 200 - 0x27], '_cCMImage left arrow 0xb @0x8bd54/0x8bd40');
  assert.deepEqual([arrows[1].child, arrows[1].x, arrows[1].y], [0xc, 120 + 0x21, 200 - 0x27], '_cCMImage right arrow 0xc @0x8bdf0/0x8bd40');
  const mainArt = un.ops.find((o) => o.kind === 'gbm' && o.record === '_cGMImage');
  assert.deepEqual([mainArt.child, mainArt.x, mainArt.y], [0xd, 120, 200 - 0x29], 'top art @0x8be88/0x8be78');
  const cur = un.ops.find((o) => o.kind === 'cmEff');
  assert.deepEqual([cur.x, cur.y], [120 - 8, 200 - 0x2f], 'cursor @0x8bea8/0x8beb4');
});

test('enddsc touch: 15000 -> -16 (EndingMenu_OnMsgOpen), 15001 -> -3, 15002 -> -4; -1/-2 page the body', () => {
  const back = endDscTapOutcome(15000);
  assert.deepEqual([back.kind, back.key], ['key', -16]);
  assert.equal(back.to, 'EndingMenu_OnMsgOpen(0) @0x8c754');
  assert.equal(endDscTapOutcome(15001).key, -3, 'mvn r0,#2 @0x8bc4c');
  assert.equal(endDscTapOutcome(15002).key, -4, 'mvn r0,#3 @0x8bc40');
  assert.equal(endDscTapOutcome(15003).kind, 'none', 'unlisted act is NOT a close');
  assert.equal(ROP3_ENDDSC.page, 0xe);
  // -1/-2 page the body: the helper clamps pages (MenuFrame_keyPageText @0x77fec)
  const p0 = endPlan(120, 200, { page: 0 });
  assert.equal(p0.body.pageIndex, 0);
  const pNeg = endPlan(120, 200, { page: -1 });
  assert.equal(pNeg.body.pageIndex, 0, 'clamped');
  const pBig = endPlan(120, 200, { page: 99 });
  assert.equal(pBig.body.pageIndex, 2, 'clamped to the last page');
});

/* ============================ KeywordDscMenu (@0x6aec0) ===================== */

test('keydsc: header + title panel at the live offsets, every part shifted -12 when OOG, two sizes', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const inGame of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = keyPlan(CX, CY, { inGame });
      paintKeywordDscPlan(fb.sink, plan);
      const shift = inGame ? 0 : -12;
      const panel = { x: CX - 0x70, y: CY - 2 + shift, w: 225, h: 20 };
      assert.deepEqual(corners(fb, panel), Array(4).fill(DFDFDF), `title panel @0x6af24/0x6aefc/#0xe1 @0x6af20/20 @0x6af04 lit @0x6b114 (inGame=${inGame} ${W}x${H})`);
      assert.ok(outside(fb, panel).every((v) => v !== DFDFDF), 'title outside');
      const arrows = plan.ops.filter((o) => o.kind === 'gbm' && o.arrow);
      assert.deepEqual(arrows.map((a) => a.x), [CX - 0x2a, CX + 0x21], 'arrows @0x6b19c/@0x6b234');
      assert.deepEqual([...new Set(arrows.map((a) => a.y))], [CY - 0x1b + shift], 'arrows y @0x6b178 + OOG');
      assert.deepEqual(arrows.map((a) => [a.record, a.child]), [['_cCMImage', 0xb], ['_cCMImage', 0xc]]);
      const icon = plan.ops.find((o) => o.kind === 'gbm' && !o.arrow);
      assert.deepEqual([icon.child, icon.x, icon.y], [0xd, CX, CY - 0x1d + shift], 'centre icon @0x6b2c0/0x6b2b8');
      const cur = plan.ops.find((o) => o.kind === 'cmEff');
      assert.deepEqual([cur.x, cur.y], [CX - 8, CY - 0x23 + shift], 'cursor @0x6b2f4 / icon-6 @0x6b2f8');
      const body = plan.ops.find((o) => o.kind === 'pageText');
      assert.deepEqual([body.x, body.y, body.w, body.h, body.linesPerPage, body.lineSpacing], [CX - 0x65, CY + 0x1d + shift, 195, 94, 6, 2], 'body @0x6ae08/0x6ae04, lpp #6 @0x6ae1c, spacing #2 @0x6ae38');
      assert.equal(body.color, '#464646', 'body lit @0x6b120');
      const bar = plan.ops.find((o) => o.kind === 'scrollbar');
      assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x69, CY + 0x29 + shift, 79], 'scrollbar @0x6adf4/#0x69, @0x6adfc/#0x29, len #0x4f @0x6ae24');
      for (let i = 0; i < 79; i += 1) assert.equal(fb.at(bar.x + 1, bar.y + 7 + i), '#ffffff', `track pixel ${i} inGame=${inGame} ${W}x${H}`);
      assert.equal(fb.at(bar.x + 1, bar.y + 7 + 79), null, 'track ends exactly at len 79');
    }
  }
});

test('keydsc reader arms + close-up: sw0 locked Text(1,0x15) #464646, sw1 unearned Text(1,0x15) #677138 + Text(1,0x16) #464646, sw>1 subject+body; close-up 225x186', () => {
  const sw0 = keyPlan(120, 200, { sw: 0 });
  const title0 = sw0.ops.find((o) => o.kind === 'outlineText');
  assert.equal(title0.text, 'B1:21', 'Text(1,0x15) title @0x6af74');
  const note0 = sw0.ops.find((o) => o.kind === 'textAnchor');
  assert.deepEqual([note0.text, note0.x, note0.y, note0.rgb], ['B1:21', 120, 200 + 0x29 - 12, '#464646'], 'Text(1,0x15) @0x6afc8 (CX @0x6afec, CY+0x29 @0x6afb8) OOG');
  assert.equal(sw0.ops.some((o) => o.kind === 'pageText'), false, 'locked draws no body');
  const sw1 = keyPlan(120, 200, { sw: 1 });
  const title1 = sw1.ops.find((o) => o.kind === 'outlineText');
  assert.deepEqual([title1.text, title1.rgb], ['B1:21', '#677138'], 'Text(1,0x15) @0x6b09c via DrawOutlineTextAnchor @0x6b0dc, lit @0x6b124');
  const note1 = sw1.ops.find((o) => o.kind === 'textAnchor');
  assert.deepEqual([note1.text, note1.x, note1.y, note1.rgb], ['B1:22', 120, 200 + 0x29 - 12, '#464646'], 'Text(1,0x16) @0x6b0f4 lit @0x6b120');
  const sw3 = keyPlan(120, 200, { sw: 3 });
  assert.equal(sw3.ops.find((o) => o.kind === 'outlineText').text, 'SUBJ9', 'getKeywordSubject @0x6b024 (ItemData_getKeywordSubect @0x6a5c8)');
  assert.equal(sw3.body.pageCount, 2, 'nine hard lines at 6/page -> 2 pages (helper shared with EndDsc)');
  const fb = framebuffer(240, 400);
  const up = keyPlan(120, 200, { inGame: true, isKeyImgShow: true });
  paintKeywordDscPlan(fb.sink, up);
  assert.equal(up.switchState, 2);
  const panels = up.ops.filter((o) => o.kind === 'fillBlend');
  assert.equal(panels.length, 2);
  const close = panels[1];
  assert.deepEqual([close.x, close.y, close.w, close.h], [120 - 0x70, 200 - 0x26, 225, 186], 'close-up @0x6b68c/0x6b684 (225x186)');
  assert.deepEqual(corners(fb, close), Array(4).fill(DFDFDF));
  assert.ok(outside(fb, close).every((v) => v !== DFDFDF));
  const img = up.ops.find((o) => o.kind === 'image');
  assert.deepEqual([img.x, img.y], [120 - 0x3b, 200 - 0x3b], 'GameFrame_drawCloseUpImage @0x6b6a0');
});

test('keydsc touch: both jump tables (PC+8 @0x6ab50 / @0x6abd0) — every listed act, defaults never close', () => {
  const ig = (act, opts = {}) => keywordDscTapOutcome(act, { inGame: true, ...opts });
  assert.deepEqual([ig(15000).key, ig(15000).setPage], [-16, 0xa], 'IG 15000 -> -16, stuSetPage(0xa) @0x6ac60 when !isKeyImgShow');
  assert.equal(ig(15000, { isKeyImgShow: true }).setPage, null, 'page swap follows the flag');
  for (const act of [15001, 15002, 15003]) assert.equal(ig(act).kind, 'ignored', `IG ${act} ignored (b @0x6abac)`);
  assert.equal(ig(15004).key, -16);
  assert.equal(ig(15004).setPage, null, 'IG 15004 is a BARE -16 (mvn @0x6ac68, no stuSetPage — only 15000 swaps to 0xa)');
  assert.deepEqual([ig(15005).key, ig(15006).key], [-3, -4], 'IG left/right arrows');
  assert.equal(ig(15007).key, 0x30);
  assert.equal(ig(15007, { isKeyImgShow: true }).setPage, 0xb, '@0x6aba8');
  assert.deepEqual([ig(15008).key, ig(15009).key, ig(15010).key], [-2, -1, -2], 'IG page down/up/down');
  assert.equal(ig(15011).kind, 'none', 'past cmp #0xa @0x6ab44 -> DEFAULT slot @0x6ab4c — never a close');
  const og = (act, opts = {}) => keywordDscTapOutcome(act, { inGame: false, ...opts });
  assert.equal(og(15000).key, -16);
  assert.equal(og(15000).setPage, null, 'OOG 15000 swaps to 0xb ONLY from page 0xc (@0x6aba8)');
  assert.equal(og(15000, { page: 0xc }).setPage, 0xb, 'OOG 15000 from the close-up page swaps back to 0xb');
  assert.deepEqual([og(15001).key, og(15002).key], [-3, -4]);
  assert.equal(og(15003).key, 0x30);
  assert.equal(og(15003, { isKeyImgShow: true }).setPage, 0xc, '@0x6ac38');
  assert.deepEqual([og(15004).key, og(15005).key], [-1, -2]);
  assert.equal(og(15006).kind, 'none', 'past cmp #5 @0x6abc4 -> DEFAULT slot @0x6abcc');
  assert.deepEqual([ROP3_KEYWORD_DSC_PAGES.inGame, ROP3_KEYWORD_DSC_PAGES.outGame], [{ base: 0xa, closeUp: 0xb }, { base: 0xb, closeUp: 0xc }]);
  assert.equal(Object.keys(ROP3_KEYWORD_DSC_ACTS.inGame).length, 11);
});

/* ---------------------------- READ mark @ OPEN ------------------------------ */

function dscHarness(swMap) {
  const calls = [];
  const sw = { ...swMap };
  const session = {
    keywordState: () => ({
      inGame: false, category: 0, cursor: 0, ids: [7, 9],
      getSwitch: (id) => sw[id] ?? 0, subjectOf: (id) => `S${id}`,
    }),
    keywordConfirm: (idx, id) => calls.push(['confirm', idx, id]),
    keywordBack: () => calls.push(['back']),
    keywordMarkRead: (id) => { calls.push(['markRead', id]); sw[id] = 3; },
    keywordDscKey: (k, id) => calls.push(['dscKey', k, id]),
    keywordDscImage: (id) => calls.push(['dscImage', id]),
  };
  const adapter = createRoP3KeywordAdapter({ session, deviceSize: () => ({ CX: 120, CY: 200 }) });
  adapter.mount();
  return { adapter, calls, sw };
}

test('READ mark is a STATE WRITE ON OPEN (@0x6ae6c): confirm-opens and dscOpen mark sw==2; -3/-4 paging marks on the RE-OPEN; close and bare taps never mark', () => {
  const h = dscHarness({ 7: 2, 9: 3 });
  assert.equal(h.adapter.handlePointer(15006), 'confirm'); // OOG cell0, cursor 0
  assert.deepEqual(h.calls, [['confirm', 0, 7], ['markRead', 7]], 'the open (selectKeyword) writes the mark');
  assert.equal(h.sw[7], 3);
  h.calls.length = 0;
  // bare detail taps: paging left (-3 @ OOG act 15001) dispatches the key only
  assert.equal(h.adapter.dscHandlePointer(15001), 'key:-3');
  assert.deepEqual(h.calls, [['dscKey', -3, 7]], 'no mark on the tap itself');
  // the host re-opens the neighbour via dscOpen — THAT marks (when sw==2)
  h.adapter.dscOpen(9); // sw 9 == 3 -> never re-marks
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), [], 'state 3 opens do not write');
  h.adapter.dscOpen(11); // unknown id, sw 0
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), []);
  h.calls.length = 0;
  // page down/up (-1/-2), image toggle — none of them mark
  h.adapter.dscHandlePointer(15004); // OOG page-up -1
  h.adapter.dscHandlePointer(15003); // image 0x30
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), [], 'READ never rides a tap');
  // unlisted act: the detail STAYS OPEN (the deleted any-touch-close arm)
  assert.equal(h.adapter.dscHandlePointer(15999), 'none');
  assert.equal(h.adapter.dscState().id, 11, 'still open after an unlisted act');
  // close (-16) does NOT mark. The first -16 closes ONLY the close-up overlay
  // (@0x6aba8 stuSetPage(base)) and keeps the detail open; no state write.
  let before = h.calls.length;
  assert.equal(h.adapter.dscHandlePointer(15000), 'image', 'first 15000 closes the close-up overlay');
  assert.ok(h.calls.slice(before).some((c) => c[0] === 'dscImage' && c[1] === 11));
  assert.equal(h.calls.filter((c) => c[0] === 'markRead').length, 0, 'the READ mark is NOT on close');
  assert.equal(h.sw[7], 3, 'closing the overlay never rewrites the READ mark');
  const stillOpen = h.adapter.dscState();
  assert.deepEqual(
    [stillOpen.id, stillOpen.isKeyImgShow, stillOpen.page],
    [11, false, ROP3_KEYWORD_DSC_PAGES.outGame.base],
    'overlay exit resets isKeyImgShow/page but keeps the detail open',
  );
  // a second (-16) returns to the LIST (KeywordMenu_OnMsgOpen @0x6cbac)
  before = h.calls.length;
  assert.equal(h.adapter.dscHandlePointer(15000), 'back');
  assert.ok(h.calls.slice(before).some((c) => c[0] === 'back'));
  assert.equal(h.calls.filter((c) => c[0] === 'markRead').length, 0, 'the READ mark is NOT on close');
  assert.equal(h.adapter.dscState(), null);
});

/* ------------------------ one helper, two bodies, blanks ------------------- */

test('MenuFrame_drawPageText is ONE helper: same 9-line text pages 3/47 (EndDsc) vs 2/79 (KeywordDsc)', () => {
  const eb = endPlan(120, 200).body;
  const kb = keyPlan(120, 200).body;
  assert.deepEqual([eb.linesPerPage, eb.pageCount, eb.scrollbar.len], [4, 3, 47]);
  assert.deepEqual([kb.linesPerPage, kb.pageCount, kb.scrollbar.len], [6, 2, 79]);
  const shared = createPageText({
    x: 0, y: 0, w: 195, h: 94, linesPerPage: 4, lineSpacing: 2,
    text: NINE, color: '#000000', scrollbar: { x: 0, y: 0, len: 47 },
  });
  assert.deepEqual([shared.pageCount, shared.lineCount], [3, 9]);
  assert.throws(() => createPageText({ x: 0, y: 0, w: 0, h: 94, linesPerPage: 4, lineSpacing: 2, text: 'a' }), /pageText w/);
});

test('blank canvas 0 + the parents still fail closed on malformed paints', () => {
  const fb = framebuffer(240, 400);
  assert.equal(fb.blank(), true, 'a fresh canvas carries no pixels');
  const empties = [
    [paintCharInfoPlan, { ops: [] }],
    [paintEndDscPlan, { ops: [] }],
    [paintKeywordDscPlan, { ops: [] }],
  ];
  for (const [paint, emptyPlan] of empties) {
    const audit = paint(fb.sink, emptyPlan);
    assert.equal(Object.values(audit).reduce((s, n) => s + n, 0), 0, 'empty plan audit is all-zero');
  }
  assert.equal(fb.sink.calls, 0, 'the empty plans touched nothing');
  assert.equal(fb.blank(), true, 'still 0 pixels — blank canvas scores 0');
  paintCharInfoPlan(fb.sink, charPlan(120, 200));
  assert.ok(fb.sink.calls > 0, 'a built plan does paint (then the proof tests above measure it)');
  assert.throws(() => paintEndDscDetailPlan(), /EndDscMenu/);
  assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/);
});

/* ------------------------- census paint-case comparisons ------------------- */

test('census `keyword-percent-pos` now has a paint case: (CX-0x6b, CY-0x32) live at both sizes', () => {
  for (const { W, H, CX, CY } of SIZES) {
    const plan = describeKeywordDraw({
      CX, CY, inGame: false, ids: [1, 2, 3], cursor: 0, getSwitch: () => 1,
    });
    const pct = plan.ops.find((o) => o.kind === 'percent');
    assert.deepEqual([pct.x, pct.y], [CX - 0x6b, CY - 0x32], `percent @0x6c8d8 derives from LIVE halves (${W}x${H})`);
    const audit = paintKeywordPlan(framebuffer(W, H).sink, plan);
    assert.equal(audit.art + audit.dots, 3);
  }
});

test('census `coll-children-char-endmenu` child touch now compared through the collection adapter dsc arms', () => {
  const calls = [];
  const adapter = createRoP3CollectionAdapter({
    session: { collectionActivate: (act, info) => calls.push([act, info]) },
  });
  adapter.mount();
  assert.deepEqual([adapter.dscTap('charInfo', 15000, { inGame: false }).key], [-16]);
  assert.deepEqual([adapter.dscTap('charInfo', 15005, { inGame: true, selected: 0 }).key], [-5]);
  assert.deepEqual([adapter.dscTap('charDsc', 15000, { inGame: false }).key, adapter.dscTap('charDsc', 15006, { inGame: true }).key], [-16, -4]);
  assert.equal(adapter.dscTap('endDsc', 15002).key, -4);
  assert.equal(adapter.dscTap('keywordDsc', 15005, { inGame: false }).key, -2);
  assert.equal(adapter.dscHandlePointer('charInfo', 15000, { inGame: false }).key, -16);
  assert.deepEqual(calls[0], [15000, { key: -16, detail: 'charInfo' }], '-16 rides the parents collectionActivate seam');
  assert.throws(() => adapter.dscTap('nonsense', 15000), /unknown detail/);
});

test('collection adapter forwards EVERY answering detail outcome; CharDsc decoded (@0x31ebc/@0x326e0)', () => {
  const calls = [];
  const adapter = createRoP3CollectionAdapter({
    session: { collectionActivate: (act, info) => calls.push([act, info]) },
  });
  adapter.mount();
  // Paging keys ride the seam with their key (EndDsc 15001 -> -3 @0x8bc4c).
  assert.equal(adapter.dscHandlePointer('endDsc', 15001).key, -3);
  assert.deepEqual(calls[0], [15001, { key: -3, detail: 'endDsc' }], '-3 reaches the host (was swallowed: only -16/-5 forwarded)');
  // A CharInfo slot select rides the seam with the new selection (@0x324c8).
  const sel = adapter.dscHandlePointer('charInfo', 15003, { inGame: false, selected: 0 });
  assert.deepEqual([sel.kind, sel.to], ['select', 2]);
  assert.deepEqual(calls[1], [15003, { detail: 'charInfo', select: 2 }], 'slot select reaches the host');
  // KeywordDsc page swaps ride along when the entry carries one (IG 15000).
  assert.equal(adapter.dscHandlePointer('keywordDsc', 15000, { inGame: true }).key, -16);
  assert.deepEqual(calls[2], [15000, { key: -16, detail: 'keywordDsc', setPage: 0xa }]);
  // CharDsc touch (@0x31ebc) rides collectionActivate cleanly for IG & OOG.
  assert.equal(adapter.dscHandlePointer('charDsc', 15005, { inGame: true }).key, -3);
  assert.deepEqual(calls[3], [15005, { key: -3, detail: 'charDsc' }]);
  // The jump-table DEFAULT stays silent (initTouchPoint tail, never a close).
  assert.equal(adapter.dscHandlePointer('endDsc', 15003).kind, 'none');
  assert.equal(calls.length, 4, 'unlisted acts forward nothing');
  // CharDsc paint (@0x326e0/@0x321e0/@0x32634): verified corners, arrows, body, sink guard.
  for (const { W, H, CX, CY } of SIZES) {
    for (const inGame of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = describeCharDscDraw({
        CX, CY, inGame, profileId: 4, selected: 2, profileCount: 3, page: 0,
        getProfileSubect: (id) => `PS${id}`, getProfileDsc: () => NINE, texts,
      });
      const audit = paintCharDscPlan(fb.sink, plan);
      const shift = inGame ? 0 : ROP3_CHAR_DSC_DETAIL.oogShift;
      const panel = { x: CX - 0x70, y: CY - 9 + shift, w: 224, h: 20 };
      assert.deepEqual(corners(fb, panel), Array(4).fill(DFDFDF), `CharDsc panel (${inGame} ${W}x${H})`);
      assert.ok(outside(fb, panel).every((v) => v !== DFDFDF));
      assert.deepEqual([audit.panels, audit.arrows, audit.icon, plan.body.pageCount], [1, 2, 1, 2]);
    }
  }
  assert.throws(() => paintCharDscPlan(), /CharDscMenu/);
});

test('selectbar paints choice option labels without PanicR escapes while prompt textbox preserves them (@0x42df4 -> @0x68ac0)', () => {
  const label = "`#1'A";
  const pop = rop3SelectPopup({ op: 88, labels: [label, 'B'], lcdW: 240, lcdH: 400 });
  const plan = rop3SelectDrawPlan(pop, [label, 'B'], { cursor: 0, CX: 120 });
  const drawn = [];
  const stubFont = { glyphForChar: () => true };
  paintRoP3SelectBar({}, plan, { font: stubFont }, {
    dmFillRectBlendingAlphaRGB3: () => {},
    dmFillRectAlphaRGB: () => {},
    drawGlyph: (_ctx, _f, ch) => drawn.push(ch),
    cells: rop3Cells,
    walk: rop3DrawWalk,
    css: rop3Css565,
  });
  assert.deepEqual(drawn, ['`', '#', '1', "'", 'A', 'B'], 'choice labels draw `, #, and apostrophe literally');
  const promptWalk = rop3DrawWalk(rop3Cells(label), { width: 200, pauseSkip: 0x7f });
  assert.deepEqual(promptWalk.controls.map((c) => c.kind), ['motion', 'speed'], 'prompt textbox still parses #1 look + apostrophe speed');
  assert.deepEqual(promptWalk.glyphs.map((g) => g.char), []);
});

test('keyword dscDrawPlan supplies real texts + getKeywordDsc; secondary honors CharMenu notShow/sw & ROP3-B10 gating', () => {
  const kwSession = {
    keywordState: () => ({
      inGame: false, category: 0, cursor: 0, ids: [7],
      getSwitch: () => 2, subjectOf: (id) => `SUBJ${id}`, dscOf: (id) => `DSC${id}`, texts,
    }),
  };
  const kwAdapter = createRoP3KeywordAdapter({ session: kwSession, deviceSize: () => ({ CX: 120, CY: 200 }) });
  kwAdapter.mount();
  kwAdapter.dscOpen(7);
  const kwPlan = kwAdapter.dscDrawPlan();
  assert.equal(kwPlan.ops.find((o) => o.kind === 'pageLine').text, 'DSC7');

  const faceAction = (opts) => describeCharDraw({ CX: 120, CY: 200, inGame: true, cursor: 0, ...opts }).ops.find((o) => o.kind === 'face').action;
  assert.equal(faceAction({ charIds: [4], notShow: () => true }), 1, 'notShow char 4 uses action 1');
  assert.equal(faceAction({ charIds: [2], notShow: () => true }), 0, 'notShow other char uses action 0');
  assert.equal(faceAction({ charIds: [1], notShow: () => false, getSwitchChar: () => 1 }), 20, 'sw=1 uses action 20');
  assert.equal(faceAction({ charIds: [1], notShow: () => false, getSwitchChar: () => 2 }), 21, 'sw=2 uses action 21');

  const strict = timelineSetCurPage('time', { sel: 31 }, { init: true, charCurIdx: 0, policy: STRICT_ROP3_PATCH_POLICY });
  assert.equal(strict.start, 29, 'strict ROP3-B10 keeps unclamped charCurIdx<=0x1b bug');
  const patched = timelineSetCurPage('time', { sel: 31 }, { init: true, charCurIdx: 0 });
  assert.equal(patched.start, 27, 'patched ROP3-B10 clamps start to 27');
  const bank = new Array(132).fill(0xff);
  const commonTl = { quick: false, charStart: 1, timeStart: 27, charSel: 4, timeSel: 1, bank, getCharName: (c) => `C${c}`, isTabUnlocked: () => true, getDsc: (id) => `D${id}`, texts, paperMot: 0xd };
  const tlStrict = describeTimeLineDraw({ ...commonTl, policy: STRICT_ROP3_PATCH_POLICY });
  assert.equal(tlStrict.ops.find((o) => o.kind === 'textAnchor').text, 'D13', 'strict ROP3-B10 reads OOB idx=133 paperMot=13');
  const tlPatched = describeTimeLineDraw({ ...commonTl });
  assert.equal(tlPatched.ops.some((o) => o.kind === 'textAnchor'), false, 'patched ROP3-B10 blocks OOB idx=133');
});
});

// --- tests/rop3-dialogue-text-built.test.js ---
await __suiteDescribe("rop3-dialogue-text-built", async () => {
/** Pack 3 DIALOGUE / TEXT / SKIP — BUILT proof (was the faithful DEFECT pins).
 *
 * Every value here is checked against a native word already pinned in
 * `tests/rop3-dialogue-text-faithful.test.js` (guest3.arm32, VA == file
 * offset) OR against the committed real-string fixture. No image is ever
 * opened: pixels are counted through a stub 2D sink.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-dialogue-text-faithful', 'page-splits.json'), 'utf8'));

/* ---- a stub 2D sink: counts every fillRect/drawImage, never a real canvas ---- */
function makeSink(w, h) {
  const ops = [];
  const lit = new Set();
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1, fillStyle: '#000', font: '',
    save() {}, restore() {},
    fillRect(x, y, rw, rh) {
      ops.push({ op: 'fillRect', x, y, w: rw, h: rh, alpha: this.globalAlpha, fill: this.fillStyle });
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(h, Math.ceil(y + rh)); yy += 1) {
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(w, Math.ceil(x + rw)); xx += 1) lit.add(yy * w + xx);
      }
    },
    drawImage(img, x, y) { ops.push({ op: 'drawImage', x, y, img }); },
    fillText() {},
  };
  return { ctx, ops, lit };
}
const stubFont = { drawGlyph(ctx, ch, x, y) { ctx.fillRect(x, y, 1, 2); } };

/* ============ 1. the three real strings split into the fixture pages ============ */

test('built: real fixture strings page-split exactly (modes 0/2/4 at 240 and 320)', () => {
  // mode/opcode -> live width via the native ladder (never a fixture constant).
  const arms = {
    mode0: { mode: 0, opcode: null, lines: rop3DialogueLinesPerPage(null) },
    mode2: { mode: 2, opcode: 48, lines: rop3DialogueLinesPerPage(48) },
    mode4: { mode: 4, opcode: 57, lines: rop3DialogueLinesPerPage(57) },
  };
  for (const [key, split] of Object.entries(fixture.splits)) {
    const mode = key.split('_')[0];
    const device = Number(key.split('_')[1]);
    assert.equal(split.device, device, `${key}: fixture device`);
    const arm = arms[mode];
    assert.ok(arm, `${key}: known mode`);
    const width = rop3WrapWidthForDialogue({ mode: arm.mode, opcode: arm.opcode }, device);
    assert.equal(width, split.width, `${key}: port ladder width == fixture width`);
    for (const [sn, expected] of Object.entries(split.results)) {
      const raw = fixture.strings[sn].raw;
      const layout = layoutRoP3Text(raw, { width, maxLines: split.maxLines });
      assert.equal(layout.pages.length, expected.pageCount, `${key}/${sn}: pageCount`);
      const totalLines = layout.pages.reduce((a, p) => a + p.lines.length, 0);
      assert.equal(totalLines, expected.lineCount, `${key}/${sn}: lineCount`);
      for (let i = 0; i < expected.pages.length; i += 1) {
        const page = layout.pages[i];
        const want = expected.pages[i];
        assert.equal(page.lines.length, want.lines.length, `${key}/${sn} p${i}: line count`);
        for (let j = 0; j < want.lines.length; j += 1) {
          const line = page.lines[j];
          const text = line.items.map((it) => it.char).join('');
          assert.equal(text, want.lines[j].text, `${key}/${sn} p${i} l${j}: text`);
          assert.equal(line.width, want.lines[j].width, `${key}/${sn} p${i} l${j}: advance width`);
        }
      }
    }
  }
});

/* ============ 2. pitch 16 ============ */

test('built: line pitch is 16 (HEIGHT_HAN+5), op60 budget follows', () => {
  assert.equal(LINE_HEIGHT, 16, 'LINE_HEIGHT @0x6810c / @0x66524');
  assert.equal(ROP3_NATIVE_METRICS.lineAdvance, 16, 'font.js metric');
  assert.equal(rop3DialogueLinesPerPage(60, { lcdH: 400 }), 21, '(400-19)/((16-5)+7) = 381/18');
  assert.equal(rop3DialogueLinesPerPage(60, { lcdH: 480 }), 25, '(480-19)/18 at the live height');
});

/* ============ 3. origin + backdrop rect/colour/alpha at both sizes ============ */

test('built: text origin + backdrop rect/colour/50-50 at 240x400 and 320x480', () => {
  for (const [w, h] of [[240, 400], [320, 480]]) {
    assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.textOrigin(h) }, { x: 10, y: h - 70 }, `origin @${w}x${h}`);
    assert.deepEqual({ ...ROP3_TEXTBOX_SHEET.backdrop(w, h) }, { x: 0, y: h - 75, w, h: 75 }, `backdrop @${w}x${h}`);
    assert.equal(ROP3_TEXTBOX_SHEET.boxY(h), h - 75, `boxY @${w}x${h}`);
  }
  assert.equal(ROP3_TEXTBOX_SHEET.rgb, '#4b4a4a', 'literal @0x479ac');
  assert.equal(ROP3_TEXTBOX_SHEET.rgbWord, 0x004b4a4a, 'native word');
  assert.equal(ROP3_TEXTBOX_SHEET.blendLevel, 3, 'mov ip,#3 @0x47644');
  assert.equal(ROP3_TEXTBOX_SHEET.blendPct, 50, 'full-coverage level-3 LUT approximation');
  assert.equal(ROP3_TEXTBOX_SHEET.call, 0x38fb0, 'bl DM_FillRectBlendingRGB @0x47658');
});

/* ============ 4. next-page marker blink + geometry ============ */

test('built: marker (lcdW-19, lcdH-25) with the 5-on/5-off blink phase', () => {
  assert.equal(ROP3_TEXTBOX_MARKER.x(240), 221);
  assert.equal(ROP3_TEXTBOX_MARKER.y(400), 375);
  assert.equal(ROP3_TEXTBOX_MARKER.x(320), 301);
  assert.equal(ROP3_TEXTBOX_MARKER.y(480), 455);
  assert.deepEqual(ROP3_TEXTBOX_MARKER.cells.map((c) => [c.child, c.dx]), [[17, 3], [18, 0]], 'child 17 at x+3 first, then 18 at x');
  const phase = Array.from({ length: 10 }, (_, f) => ROP3_TEXTBOX_MARKER.visible(f));
  assert.deepEqual(phase, [true, true, true, true, true, false, false, false, false, false], 'frame%10 <= 4 on');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(13), true, 'period 10 (13 -> 3)');
  assert.equal(ROP3_TEXTBOX_MARKER.visible(null), false, 'no frame counter = no marker (fail closed)');
});

/* ============ 5. op49/50 decode on sample operands ============ */

test('built: op49/50 decode — face=op[0]%12, motion=op[1], charId=op[0], textId=op[2]', () => {
  // A representative line: operands[0]=14 (name/char base), [1]=5 (motion),
  // [2]=94 (text id). Native @0x4a7fc reads textId from +0x10 (op[2]); the
  // face comes from getRealCharImgIdx(op[0]) = 14 % 12 = 2.
  const operands = [14, 5, 94];
  assert.equal(rop3RealCharImgIdx(operands[0]), 2, 'face index = 14 % 12');
  assert.equal(operands[0] % 12, 2, 'audit word: mov r2,#0xc @0x415d4');
  assert.equal(operands[2], 94, 'textId is operand[2] (@0x4a7fc), NOT the face');
  // The VM source carries the fix end-to-end.
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');
  assert.ok(vmSrc.includes('rop3RealCharImgIdx(u8(operands[0]))'), 'op49/50 face from operand[0] % 12');
  assert.ok(vmSrc.includes('charId: s8(operands[0])'), 'charId/nameId = operand[0]');
  assert.ok(!vmSrc.includes('face: u8(operands[2])'), 'no textId-as-face');
});

/* ============ 6. skip zone is a function of lcdH ============ */

test('built: skip zone [0..51] x [lcdH-20..lcdH-2] is derived from the live height', () => {
  // Canonical definition lives in src/platform/classic/hud-descriptors.js
  // (re-exported by resources/hud-descriptor.js and host/state.js).
  const hudSrc = fs.readFileSync(path.join(ROOT, 'src', 'platform', 'classic', 'hud-descriptors.js'), 'utf8');
  const m = hudSrc.match(/export function rop3SkipZone\(lcdW = ROP3_HUD_LCD\.W, lcdH = ROP3_HUD_LCD\.H\) \{\s*void lcdW;\s*return Object\.freeze\(\{ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 \}\);\s*\}/);
  assert.ok(m, 'rop3SkipZone derives x1=51 / y0=lcdH-20 / y1=lcdH-2 from the live LCD');
  // Native words (SoftKey1 @0x6de58): width 51, height 18, y = lcdH-20.
  assert.deepEqual({ ...rop3SkipZone(240, 400) }, { x0: 0, x1: 51, y0: 380, y1: 398 }, '240x400');
  assert.deepEqual({ ...rop3SkipZone(320, 480) }, { x0: 0, x1: 51, y0: 460, y1: 478 }, '320x480 — a baked 380..398 misses this');
  assert.deepEqual({ ...rop3SkipZone(240, 320) }, { x0: 0, x1: 51, y0: 300, y1: 318 }, 'a third height proves the derivation');
  assert.equal(rop3SkipZone(320, 480).y0 - rop3SkipZone(240, 400).y0, 80, 'zone tracks the LCD height, never a device constant');
});

/* ============ 7. blank canvas 0 / real paint > 0 ============ */

test('built: a blank page paints 0 pixels; a real page + backdrop paint > 0', () => {
  const empty = makeSink(240, 400);
  const emptyPage = { pageIndex: 0, lines: [] };
  assert.equal(drawRoP3Page(empty.ctx, stubFont, emptyPage, 10, 330, { lineHeight: LINE_HEIGHT }), 0, 'no glyphs drawn');
  assert.equal(empty.lit.size, 0, 'blank sink stays black (0 lit)');

  const real = makeSink(240, 400);
  const rect = ROP3_TEXTBOX_SHEET.backdrop(240, 400);
  real.ctx.globalAlpha = ROP3_TEXTBOX_SHEET.blendPct / 100;
  real.ctx.fillStyle = ROP3_TEXTBOX_SHEET.rgb;
  real.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const glyphs = drawRoP3Page(real.ctx, stubFont, { lines: [{ items: [{ char: '가', drawX: 0, color: '#fff' }] }] }, 10, 330, { lineHeight: LINE_HEIGHT });
  assert.equal(glyphs, 1, 'one glyph drawn');
  assert.ok(real.lit.size > 0, 'real paint lands pixels');
  const fill = real.ops.find((o) => o.op === 'fillRect');
  assert.equal(fill.fill, '#4b4a4a');
  assert.equal(fill.alpha, 0.5, 'level-3 approximation = 50/50');
});

/* ============ 8. battle wrap 116 via the ladder ============ */

test('built: battle face wrap is the constant 116 (mode 9), mode 10 stays lcdW-60', () => {
  assert.equal(ROP3_BATTLE_WRAP_WIDTH, 116, 'mov r3,#0x74 @0x41da8');
  assert.equal(rop3BattleWrapWidth(), 116);
  assert.equal(rop3WrapWidthForDialogue({ mode: 9, battleFace: true }, 240), 116, 'mode 9 + face -> 116');
  assert.equal(rop3WrapWidthForDialogue({ mode: 9, battleFace: false }, 240), 180, 'mode 9 without face -> lcdW-60');
  assert.equal(rop3WrapWidthForDialogue({ mode: 10, battleFace: true }, 240), 180, 'mode 10 has no face arm');
  assert.equal(rop3Mode2WrapWidth(240), 200);
  assert.equal(rop3Mode4WrapWidth(240), 190);
  // battle page view reaches 116 through the live ladder
  const view = rop3DialoguePageView('가'.repeat(30), 0, { mode: 9, battleFace: true });
  assert.ok(view, 'battle page view resolves');
  assert.equal(view.pageCount >= 1, true);
});
});

// --- tests/rop3-ending-invariants.test.js ---
await __suiteDescribe("rop3-ending-invariants", async () => {
/** RoP3 ending invariants — VM-INDEPENDENT static audit (no browser, no VM).
 *
 * Every oracle the route corpus trusts was produced BY replaying the VM, so a
 * VM-semantics bug can bake itself into both sides of the comparison (oracle
 * circularity). This test closes that hole from the OTHER direction: for every
 * ending it derives, from the NATIVE SCENARIO BYTES ALONE
 * (`extract-invariants.mjs` — it never imports the VM), the terminal site, its
 * profile-bank bit, its d/DI_05 section cascade, and every cond chunk that can
 * reach it — then locks the tracked fixture to a fresh derivation and checks
 * the structural facts. This stays green through a future route re-derivation
 * because it never reads a route to decide an invariant.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop3-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const INV = JSON.parse(read(path.join(FIX, 'invariants.json')));
const IDS = [...Array(30).keys()];
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

const scenario = loadRoP3Scenario(JSON.parse(read(MAPS_FILE)));
const funcBytes = (sceneId, funcChunk) => {
  const scene = scenario.byScene.get(sceneId);
  const chunk = scene?.functions?.chunks?.find((c) => c.id === funcChunk);
  return chunk ? hex(chunk.hex) : null;
};

test('the invariant fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  assert.deepEqual(fresh, INV,
    'invariants.json no longer matches a fresh static derivation — scenario data or the extractor moved; npm run rop3:regen');
});

test('every ending 0..29 has a real terminal site in the scenario bytes + the right bank bit/kind', () => {
  for (const id of IDS) {
    const inv = INV.endings[id];
    assert.ok(inv.sites.length > 0, `ending ${id} has no op18/op95 site`);
    assert.equal(inv.bankBit.byte, id >> 3);
    assert.equal(inv.bankBit.mask, 1 << (id & 7));
    assert.equal(inv.section, INV.endings[id].section, 'section recorded');
    assert.ok([0, 1, 2, 3, 4].includes(inv.section), `ending ${id} section ${inv.section}`);
    assert.deepEqual(inv.cascade, cascadeFor(inv.section), `ending ${id} cascade from section ${inv.section}`);
    for (const site of inv.sites) {
      assert.equal(site.arg, id, 'the terminal opcode carries exactly this ending id');
      assert.equal(site.terminalKind, site.op === 18 ? 'gameover' : 'unlock');
      assert.ok(site.opcodeMaxOk && site.withinChunk, `ending ${id}: site must lie wholly inside its function chunk`);
      const bytes = funcBytes(site.scene, site.funcChunk);
      assert.ok(bytes, `ending ${id}: scene ${site.scene} has F${site.funcChunk}`);
      const ins = decodeRoP3FunctionChunk(bytes, { mapId: site.scene, chunkId: site.funcChunk })
        .find((i) => i.byteOffset === site.byteOffset);
      assert.ok(ins, `ending ${id}: no instruction at ${site.scene}/F${site.funcChunk}@${site.byteOffset}`);
      assert.equal(ins.opcode, site.op, `ending ${id}: byte offset ${site.byteOffset} is not op${site.op}`);
      assert.equal(ins.operands[0], site.arg, `ending ${id}: byte offset ${site.byteOffset} arg mismatch`);
      assert.ok(site.byteOffset + 1 + FUNCTION_WIDTHS_ROP3[site.op] <= bytes.length, 'CHUNK-BOUNDS: instruction overruns the chunk');
    }
  }
});

test('which scenes can reach which endings: every ending has >=1 in-bounds cond chunk', () => {
  for (const id of IDS) {
    const inv = INV.endings[id];
    assert.ok(inv.triggerChunks.length > 0, `ending ${id} has no referencing cond chunk`);
    for (const t of inv.triggerChunks) {
      assert.ok(t.withinCondBank, `ending ${id}: cond chunk ${t.condChunk} outside scene ${t.scene}'s bank (CHUNK-BOUNDS)`);
      assert.ok(Number.isInteger(t.condChunk) && t.condChunk >= 0, `ending ${id}: cond chunk id must be a non-negative integer`);
    }
  }
});

test('the section cascade is exactly setSwitchEndOn -> getEndSection -> setMissionSwitch', () => {
  const bySection = { 0: [], 1: [], 2: [], 3: [], 4: [] };
  for (const id of IDS) bySection[INV.endings[id].section].push(id);
  for (const id of bySection[0]) assert.deepEqual(INV.endings[id].cascade, { mission: 4, clearCnt: false });
  for (const id of bySection[1]) assert.deepEqual(INV.endings[id].cascade, { mission: 5, clearCnt: false });
  for (const id of bySection[2]) assert.deepEqual(INV.endings[id].cascade, { mission: 0xe, clearCnt: true });
  for (const id of [...bySection[3], ...bySection[4]]) assert.deepEqual(INV.endings[id].cascade, { mission: null, clearCnt: false });
  assert.equal(bySection[2].length, 1, 'exactly one TRUE-END row cascades clearCnt (SIN, id 26)');
});

test('the timer-driven endings are exactly the ones whose only refs are cond chunk 3', () => {
  const timer = IDS.filter((id) => INV.endings[id].timerDriven);
  assert.deepEqual(timer, [5, 7, 17, 22, 25],
    'RoP3 chapter-timer endings dispatch the reserved chunk 3 (GameFrame_TimerGameOver @0x502e8)');
  for (const id of timer) {
    for (const t of INV.endings[id].triggerChunks) assert.equal(t.condChunk, 3);
  }
});

test('the invariant chain imports no VM (the circularity this file kills)', () => {
  for (const name of ['extract-invariants.mjs', 'chain-paths.mjs', 'guards.mjs']) {
    const text = read(path.join(FIX, name));
    assert.doesNotMatch(text, /vm-rop3(?:\.js)?|game\/vm(?:\.js)?/,
      `${name}: the invariant chain must never import the VM`);
    assert.doesNotMatch(text, /RoP3GameSession|new GameSession/, `${name}: no VM session may be constructed here`);
  }
});

test('the guard semantics evaluate every recorded gate predicate (no VM)', () => {
  // guards.mjs is the static per-code semantics; every predicate the extractor
  // recorded must evaluate to a boolean (or null for the two codes whose source
  // the bankView snapshot does not carry). The frozen route banks are NOT used
  // here: a terminal function may clear a switch it was gated on (F32 clears
  // select 74 before op18), so the final bank is not a reliable gate witness.
  const empty = { events: [], char: [], keyword: [], select: [], situ: [], mission: [], profile: [], passChar: [], inventory: [], useDataChar: 0, useData: [-1, -1], cursorType: 0, charHp: [0, 0, 0, 0, 0], profileEndings: [0, 0, 0, 0] };
  let count = 0;
  for (const id of IDS) {
    for (const t of INV.endings[id].triggerChunks) {
      for (const p of t.preds) {
        const r = guardHolds(p, empty);
        assert.ok(r === true || r === false || r === null, `ending ${id}: guard code ${p.code} returned ${String(r)}`);
        count += 1;
      }
    }
  }
  assert.ok(count > 0, 'the audit must record at least one gate predicate');
});

test('frozen routes agree with the static sites (cross-check, not an invariant source)', () => {
  for (const id of IDS) {
    const file = path.join(FIX, `ending-${id}.json`);
    if (!fs.existsSync(file)) continue;
    const route = JSON.parse(read(file));
    const inv = INV.endings[id];
    const site = inv.sites.find((s) => s.scene === route.site.scene && s.funcChunk === route.site.funcChunk && s.byteOffset === route.site.byteOffset);
    assert.ok(site, `ending ${id}: frozen site is not a static site`);
    // Twin-site guard: the recorded site must be the scene the route actually
    // terminates in (E4/E22/E26 each froze the wrong twin once — both twins
    // are listed static sites, so the membership check above cannot catch it).
    assert.equal(route.site.scene, route.terminal.mapId,
      `ending ${id}: frozen site scene ${route.site.scene} is not the terminal scene ${route.terminal.mapId} (twin mis-attribution)`);
    assert.equal(site.scene, route.terminal.mapId,
      `ending ${id}: static site scene ${site.scene} is not the terminal scene ${route.terminal.mapId}`);
    assert.equal(site.terminalKind, route.terminal.kind, `ending ${id}: frozen terminal kind`);
    assert.equal((route.terminal.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: frozen bank bit`);
  }
});

/**
 * Endings with NO honest route, recorded explicitly so they can never pass
 * the audit by accident (a stale pre-gate fixture satisfies the replay and
 * the static cross-check without ever justifying its terminal hop). Each
 * entry names the byte-level evidence; the test below asserts derived.json
 * still carries the UNREACHED finding with its blocking needs, so a later
 * successful derivation FAILS LOUDLY here and forces this record to be
 * revisited. There are no NOT-DERIVED endings left: the former gap
 * (1, 9, 18, 21) is settled below — all four proved unreachable from the
 * scenario bytes, each with the unsatisfiable gate named.
 */
const UNREACHABLE = {
  1: 'cond-12 arm item33 on 16/C6 -> F13 (the sole op24 tail dispatching chunk 19); item33 has no op37/38 producer in any scene and no minigame grant, so F13 never runs, C19 never fires, and the 118 (sole writers 16/F36+F37) -> 119 (sole writer 16/F4) -> 120 (sole writer 16/F5) cascade into terminal 16/F17 (sprite chunk 7) is unsettable',
  2: 'single chain select85 <- 31/F10 <- event144 <- 31/F9 <- cond-12 arm item36; item36 has no op37/38 producer in any scene and no minigame latch, so F9 is unsatisfiable and 144 unsettable',
  3: 'item40 <- 32/F40 <- cond-12 arm item63; item63 has no op37/38 producer in any scene, so F40 is unsatisfiable and 40 unacquirable',
  6: 'select200 <- 23/F23, gated SOLELY by cond-12 arm item64; item64 has no op37/38 producer (the slot-9 success latch writes event bit 64, a different namespace from the armed item), so F23 is unsatisfiable',
  7: 'timer chunk-3 gate needs event263 <- 23/F3 <- event62; 62 is latched ONLY by minigame slot-8 success and every requester scene (5/7/8/22/23) re-enters through an F3 that clears 62 (op96 val 0) on the mandatory post-resolve re-entry, so 62 is never observable and 263 unsettable',
  8: 'scene 39 is reachable in-engine only through 25/F15 op61(39), gated by event292 <- 25/F14 <- cond-12 arm item70; item70 has no op37/38 producer, so 292 is unsettable and 39 loader-only; the bare enter39 teleport is rejected by the terminal gate (F1 clears its own event-61 gate mid-drain after the slot-7 failure latches it)',
  9: 'terminal 94/F1 (chunk 1 via 94/F0 entry op24 tail) needs event104; sole writer 12/F31 (chunk 21, itself only reachable via 12/F18 sprite-14 op24 tail) needs select64 whose sole writer 12/F18 needs cond-12 arm item21; cond-12 needs cursorType 1, whose only two writers scenario-wide (2/F2 op10, 17/F6 op12) sit behind undispatched chunk-2 with arm-gated preds (arm7, arm62) — a closed circle no entry/door/sprite/edge/timer/op24 path enters; the 102 <- 101 feeder (12/F9 <- 12/F7) is arm21-gated the same way; no minigame latch for 101/102/104',
  18: 'terminal 74/F27 (chunk 21) needs select214; sole writer 74/F2 (entry chunk 0) needs event243 whose sole writer 75/F37 sits behind chunk 20; scene 75 chunks 4/19/20 have no entry/door/sprite/edge/timer dispatch and every op24 kicker (F34 -> 20 behind C19; F37/F38/F39 -> 19 behind C20/C20/C20; F40 -> 19 behind C4) sits behind those same chunks — a closed deadlock; no minigame latch for 243, and the terminal chunk 21 itself is only kicked by F2 never running',
  21: 'terminal 61/F22 (entry chunk 0) needs event65; the sole setter is minigame slot-9 failure, whose ungated requester 103/F27 (door 6) latches 65 but resolveMinigame re-enters scene 103 where entry 103/F39 (gated 65) clears it — verified live: post-minigame bank has bit 65 = 0, the E7 latch-then-clear shape, so 65 is never observable on that path; the other requester 61/F11 (door 5) needs cond-12 arm item123, dead via the cursorType-1 circle (see ending 9); no op96 val-1 writer for 65 exists anywhere (only clearers 61/F22, 103/F39)',
};

test('recorded-unreachable endings stay UNREACHED with blocking needs (loud on derive)', () => {
  const derived = JSON.parse(read(path.join(FIX, 'derived.json'))).endings;
  for (const [id, evidence] of Object.entries(UNREACHABLE)) {
    const d = derived[String(id)];
    assert.ok(d && d.status === 'UNREACHED',
      `ending ${id} is recorded unreachable (${evidence}), so derived.json must still say UNREACHED — if it now derives, DELETE this record and revisit the evidence`);
    assert.ok(Array.isArray(d.needs) && d.needs.length > 0,
      `ending ${id}: an UNREACHED finding must carry the gate needs that block it`);
    assert.ok(!fs.existsSync(path.join(FIX, `ending-${id}.json`)),
      `ending ${id} is recorded unreachable but a frozen ending-${id}.json exists — a stale fixture masquerading as fresh; remove it`);
  }
});

/**
 * VM-FREE static walk-hop index for the per-enter gate (parsers only, never
 * the VM — same sources extract-invariants.mjs uses). hopsOfScene(S) derives,
 * from the scenario bytes alone, every scripted op61 hop out of S attributed
 * to its dispatch chunk (door-container / placed-sprite / cond-15 edge /
 * loader entry / raw event) with the dominating gate pred variants, OR-ed
 * across the cond chunks that reference each op61 func. Mirrors the via
 * classification of tests/fixtures/rop3-routes/lib.mjs navGraph; only
 * door/sprite/edge hops are player-walkable (a raw `event`-via chunk is a
 * console verb no cursor can click — e.g. scene 76 chunk 25 has no dispatch
 * option at all — and `entry` is the loader itself). Admissibility is decided
 * per bank by the caller via guardHolds, exactly like derive.mjs.
 */
const SCENARIO = loadRoP3Scenario(JSON.parse(read(MAPS_FILE)));
const s8 = (b) => (b >= 0x80 ? b - 256 : b);
/** Was MISSING, and its absence was invisible: every `HEX(chunk.hex)` call below
 *  sits inside a try/catch that swallows decode failures as "defect chunk:
 *  never walks". So a bare ReferenceError made the hop index come out EMPTY for
 *  every scene, and R3 ("no scripted door/edge reaches the target") passed
 *  vacuously for every route — the exact shape of vacuous gate this corpus
 *  exists to catch. eslint flagged it as `HEX is not defined`; the suite stayed
 *  green because the catch hid it. Same definition as the RoP2 test's line 69. */
const HEX = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const HOP_INDEX = new Map(); // sceneId -> {hops:[{via,ev,slot,condId,func,target,preds}], targets:Map(funcId->[t])}
function hopsOfScene(sceneId) {
  if (HOP_INDEX.has(sceneId)) return HOP_INDEX.get(sceneId);
  const entry = { hops: [], targets: new Map(), refs: [] };
  const sc = SCENARIO.byScene.get(sceneId);
  if (sc) {
    for (const chunk of sc.functions.chunks) {
      try {
        const ins = decodeRoP3FunctionChunk(HEX(chunk.hex), { mapId: sceneId, chunkId: chunk.id });
        const t = new Set();
        for (const i of ins) if (i.opcode === 61) t.add(i.operands[0]);
        if (t.size) entry.targets.set(chunk.id, [...t].sort((a, b) => a - b));
      } catch { /* defect chunk: never walks */ }
    }
    const chunkHasTarget = new Map();
    const chunkMeta = new Map();
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP3ConditionChunk(HEX(chunk.hex), sc.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id }, ROP3_GEOMETRY);
      } catch { continue; }
      const targets = new Set();
      const edges = [];
      const refs = [];
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            for (const t of entry.targets.get(n.id) ?? []) targets.add(t);
            refs.push({ condChunk: chunk.id, func: n.id, preds: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })) });
          } else if (n.kind === 'cond') {
            preds.push({ code: n.code, operands: Array.from(n.operands) });
            if (n.code === 15) {
              const dir = s8(n.operands[0]);
              if (dir >= 0 && dir <= 3) edges.push([dir + 1, n.operands[1]]);
            }
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
      entry.refs.push(...refs);
      chunkMeta.set(chunk.id, { edges });
      if (targets.size) chunkHasTarget.set(chunk.id, targets);
    }
    const doorEvs = new Set((sc.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((sc.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    for (const [condId, targets] of chunkHasTarget) {
      for (const t of targets) {
        if (t === sceneId) continue;
        const via = condId === 0 ? 'entry' : doorEvs.has(condId) ? 'door' : spriteEvs.has(condId) ? 'sprite' : 'event';
        entry.hops.push({ via, ev: condId, target: t });
      }
    }
    for (const [condId, meta] of chunkMeta) {
      for (const [slot, ev] of meta.edges) {
        for (const t of chunkHasTarget.get(ev) ?? []) {
          if (t !== sceneId) entry.hops.push({ via: 'edge', slot, ev, condId, target: t });
        }
      }
    }
  }
  HOP_INDEX.set(sceneId, entry);
  return entry;
}
/** Static gate variants of every scripted door/sprite/edge op61 hop
 *  fromScene -> target (derive.mjs walkHopGateVariants, parser-only). */
function staticWalkHopVariants(fromScene, target) {
  const entry = hopsOfScene(fromScene);
  const edges = entry.hops.filter((e) => e.target === target
    && (e.via === 'door' || e.via === 'sprite' || e.via === 'edge'));
  if (!edges.length) return [];
  const out = [];
  const evs = new Set(edges.map((e) => (e.via === 'edge' ? null : e.ev)));
  const vios = new Map();
  for (const e of edges) vios.set(e.via === 'edge' ? null : e.ev, e.via);
  for (const r of entry.refs) {
    if (!(entry.targets.get(r.func) ?? []).includes(target)) continue;
    if (!evs.has(r.condChunk) && !evs.has(null)) continue;
    out.push({
      via: vios.get(r.condChunk) ?? vios.get(null) ?? edges[0].via,
      ev: r.condChunk, func: r.func, preds: r.preds,
    });
  }
  return out;
}

for (const id of IDS) {
  if (UNREACHABLE[id]) continue; // recorded-unreachable endings carry no fixture; the record test audits them
  const file = path.join(FIX, `ending-${id}.json`);
  if (!fs.existsSync(file)) continue; // NOT-DERIVED endings (1, 9, 18, 21): no fixture, nothing to audit
  test(`ending ${id}: every loader enter is a documented genuinely-unreachable hop (per-enter gate, static)`, () => {
    const route = JSON.parse(read(file));
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    assert.ok(route.openingBank && Number.isInteger(route.openingBank.mapId),
      `route shape: ending ${id} has no recorded openingBank (re-freeze with freeze.mjs)`);
    // Transitions mirror the replay lock: a bank.mapId change with no `enter`
    // action is an in-engine op61 transition (vm-rop3.js case 61 @0x4af40).
    // The opening 0 -> 1 transit is credited from the recorded opening bank.
    const isTrans = (k) => k > 0 && route.steps[k].bank.mapId !== route.steps[k - 1].bank.mapId
      && route.steps[k].action.enter === undefined;
    const baseTrans = route.openingBank.mapId !== 0 ? 1 : 0;
    const bankAt = (k) => {
      assert.ok(route.steps[k]?.bank, `route shape: ending ${id} step ${k} is missing a frozen bank snapshot`);
      return route.steps[k].bank;
    };
    const demonstratedBefore = (k) => {
      const set = new Set([0, route.openingBank.mapId]);
      for (let j = 1; j < k; j++) if (isTrans(j)) set.add(route.steps[j].bank.mapId);
      return set;
    };
    const holdsBank = (preds, bank) => preds.every((p) => guardHolds({ code: p.code, operands: p.operands }, bank) !== false);
    const fmtHop = (h) => `${h.via}${h.ev ?? ''}/F${h.func}[${h.preds.map((p) => `${CONDITION_NAMES_ROP3[p.code] ?? `cond${p.code}`}(${p.operands})`).join('&') || 'ungated'}]`;
    let prevEnter = -1;
    for (let k = 0; k < route.steps.length; k++) {
      const a = route.steps[k].action;
      if (!a || a.enter === undefined) continue;
      const S = k === 0 ? route.openingBank.mapId : bankAt(k - 1).mapId;
      const T = a.enter;
      assert.equal(route.steps[k].beforeMap, S, `route shape: ending ${id} step ${k} beforeMap disagrees with the frozen bank`);
      if (prevEnter === -1) {
        let nPrev = baseTrans;
        for (let j = 1; j < k; j++) if (isTrans(j)) nPrev += 1;
        assert.ok(nPrev >= 1,
          `ending ${id} step ${k}: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine op61 transitions (R1 walk-first: teleport out of the opening)`);
      } else {
        let between = 0;
        for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
        assert.ok(between >= 1,
          `ending ${id} steps ${prevEnter}->${k}: enters with ${between} in-engine op61 transitions between them (R2 no-chain: teleport chain)`);
      }
      const comp = demonstratedBefore(k);
      comp.add(S);
      const preBank = k === 0 ? route.openingBank : bankAt(k - 1);
      const reached = [];
      for (const from of comp) {
        for (const h of staticWalkHopVariants(from, T)) {
          if (holdsBank(h.preds, preBank)) reached.push(`${from}-${fmtHop(h)}`);
        }
      }
      assert.equal(reached.length, 0,
        `ending ${id} step ${k}: enter ${S}->${T} is a shortcut — walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${reached.join('; ')} (R3 no-satisfied-door/sprite/edge)`);
      prevEnter = k;
    }
  });
}
});

// --- tests/rop3-event-focus-line.test.js ---
await __suiteDescribe("rop3-event-focus-line", async () => {
/** RoP3 op-74 concentration line (EventMgr focus line) — pack 3.
 *
 *  Native: EventMgr_onFunctions' op-74 arm @0x4aef8 reads one signed operand
 *  (@0x4af00-@0x4af0c): 1 -> EventMgr_stopSkip @0x4187c + EventMgr_loadFocusLine
 *  @0x43a48 (@0x4b46c-@0x4b470); any other value -> EventMgr_freeFocusLine
 *  @0x435d4 (@0x4af18). The load latches [em+0x506] := 1, stages
 *  s/SPR_CCTR + i/MGR_CCTR when the slot is empty and zeroes the cell
 *  [em+0x548] (@0x43a64/@0x43a70-@0x43a94). EventMgr_Render calls
 *  EventMgr_drawFocusLine @0x43e14 from @0x4c348 (after drawText, before the
 *  pTone/mosaic fills): action 0, dir 0, s8([em+0x548]) at
 *  (_lcdG half W, half H) (ldrsh [lcd+0x48]/[lcd+0x4a] @0x43e50-@0x43e60),
 *  flags 0x12 (@0x43e64), and SP_drawSprite's returned frame + 1 is stored
 *  back (@0x43e74-@0x43e78).
 *
 *  The test drives the real VM opcode (a synthetic SCR_M_216 function chunk)
 *  and the real boot.renderRoom/paintEventTop paint path on the software
 *  canvas; the control boot runs the same script with operand 0.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op74 [operand], op13 delay 10, op74 [0] (frees / no-op). */
async function bootWithFocusScript(operand) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const fnHex = `4a${operand.toString(16).padStart(2, '0')}0d0a4a00`;
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);
  return { boot, canvas };
}

test('evtlayers3 focus cells: load zeroes the frame, step stores returned+1, free keeps the frame', () => {
  const layers = createEvtLayers3();
  assert.deepEqual(layers.focus, { active: false, frame: 0 });
  evtLoadFocusLine3(layers);
  assert.deepEqual(layers.focus, { active: true, frame: 0 }, 'EventMgr_loadFocusLine @0x43a94: cell := 0');
  assert.equal(evtFocusLineCell3(layers), 0);
  evtStepFocusLine3(layers, 3);
  assert.equal(layers.focus.frame, 4, '@0x43e74: stored = SP_drawSprite returned + 1');
  evtLoadFocusLine3(layers);
  assert.equal(layers.focus.frame, 0, 'a reload restarts the animation');
  layers.focus.frame = 0xfe;
  assert.equal(evtFocusLineCell3(layers), -2, 'the draw reads the cell as s8 (ldrb + lsl/asr #24)');
  evtStepFocusLine3(layers, 0);
  assert.equal(layers.focus.frame, 1, 'the stored byte wraps through 0xff');
  layers.focus.frame = 9;
  evtFreeFocusLine3(layers);
  assert.deepEqual(layers.focus, { active: false, frame: 9 }, '@0x435d4 clears only the latch');
  evtReleaseLayers3(layers);
  assert.deepEqual(layers.focus, { active: false, frame: 0 }, 'EventMgr_releaseRes frees the layer on map load');
});

test('[P3-S03-06] opcode 74 operand 1 paints the centred CCTR cell and advances it every event frame', async () => {
  const { boot, canvas } = await bootWithFocusScript(1);
  const control = await bootWithFocusScript(0);
  const room = await boot.renderRoom();
  const controlRoom = await control.boot.renderRoom();
  assert.deepEqual(room.focusLine, { cell: 0, drawn: 8, drawnCell: 0 },
    'EventMgr_drawFocusLine: s/SPR_CCTR action 0 dir 0 cell 0 -> eight parts at the LCD centre');
  assert.equal(controlRoom.focusLine, null, 'operand 0 frees the line (nothing is painted)');
  assert.ok(room.mapFx.overlays.includes('focusLine:0'), 'the focus layer paints after the fills');
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the focus line changes the frame');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box, 'the focus line painted pixels');
  assert.equal(box[0], 0, 'CCTR spans the full LCD width (the native sprite box is wider than the screen)');
  assert.equal(box[0] + box[2], LCD_W, 'CCTR reaches the right LCD edge');
  assert.ok(box[1] <= LCD_H / 2 && box[1] + box[3] >= LCD_H / 2, 'the draw is centred on the LCD');

  // One EventMgr_Render per paint: the counter advances 0,1,2,3,4,5 (the
  // native stores SP_drawSprite's returned frame + 1), while the DRAWN cell
  // clamps an out-of-range request to 0 (cell 4 of SPR_CCTR is empty).
  const cells = [room.focusLine.drawnCell];
  const requests = [room.focusLine.cell];
  for (let i = 0; i < 5; i += 1) {
    const frame = (await boot.renderRoom()).focusLine;
    cells.push(frame.drawnCell); requests.push(frame.cell);
  }
  assert.deepEqual(requests, [0, 1, 2, 3, 4, 5], 'the stored cell byte walks 0..5');
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 0], 'the drawn cell clamps the out-of-range request to 0');
  assert.equal((await control.boot.renderRoom()).focusLine, null, 'the control stays free');

  // The scripted delay runs out: op74 [0] frees the line (@0x4af18).
  let guard = 0;
  while (boot.session.evtLayers.focus.active && guard < 40) {
    boot.tick(50); control.boot.tick(50);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.focus.active, false, 'op74 [0] cleared the latch');
  const after = await boot.renderRoom();
  assert.equal(after.focusLine, null, 'no focus layer once freed');
  assert.equal(sha(canvas.px), sha(control.canvas.px), "the freed frame matches the control's room exactly");
});
});

// --- tests/rop3-event-particles.test.js ---
await __suiteDescribe("rop3-event-particles", async () => {
/** RoP3 op-78 event particle effect — pack 3.
 *
 *  Native: EventMgr_setScreenEffect's op-78 slice @0x45438 tests b0; 1 runs
 *  EventMgr_loadParEff @0x43768 (@0x45700) and any other value runs
 *  EventMgr_freeParEff @0x434fc (@0x45454). loadParEff:
 *    [em+0x5f9] := 1 (@0x4378c);
 *    position table at 0x4379c (s8 b3): 0 (0,0), 1 (W,0), 2 (0,H), 3 (W,H),
 *    4 (halfW,halfH), 5 (halfW,0), default (0,0) — stored at [em+0x644]/
 *    [em+0x646] (@0x437e8-@0x437ec);
 *    ParticleOpen of po/PAR_PO_%02d (b1) + the first ParticleGenerate at the
 *    anchor (@0x437fc-@0x43838);
 *    SP_loadSprite(po/SPR_PO_%02d, po/MGR_PO_%02d) from b2 (@0x43844-@0x4388c).
 *  EventMgr_Render calls EventMgr_drawParEff @0x43488 from @0x4c360 (after the
 *  close-up, before drawScreenEffect): ParticleOnIdle, a 0 live count re-bursts
 *  at the saved anchor (@0x434c0-@0x434e8). Each emitter-0 particle draws
 *  through EventMgr_drawEffParticle @0x4340c: SP_drawSpriteEffSimple(action 0,
 *  dir 0, the shared cell [em+0x63c] clamped to SP_getMaxFrame, flags 0x12,
 *  effect -1, the particle alpha) and stores drawn+1 (@0x4346c-@0x43474).
 *
 *  The integration test drives the real VM opcode (a synthetic SCR_M_216 entry
 *  chunk) and the real boot.renderRoom paint path on the software canvas.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');
const PARTICLES = JSON.parse(fs.readFileSync(path.join(BASE, 'particles.json'), 'utf8'));

function lcg(seed) {
  const st = { rng: seed >>> 0 };
  st.rand = (lo, hi) => {
    st.rng = (Math.imul(st.rng, 1664525) + 1013904223) >>> 0;
    const v = st.rng >>> 16;
    const m = (hi - lo + 1) >>> 0;
    return (lo + (m === 0 ? v : v % m)) | 0;
  };
  return st;
}

/** A minimal particle set in the particle3 layout: `n` live particles, all on
 *  the given emitter, no pending emission and a frozen clock. */
function liveSet(emitter, n, alpha = 77) {
  const hdr = new Uint8Array(0x40);
  const parts = new Uint8Array(n * 0x28);
  const wr32 = (a, o, v) => { a[o] = v & 0xff; a[o + 1] = (v >>> 8) & 0xff; a[o + 2] = (v >>> 16) & 0xff; a[o + 3] = (v >>> 24) & 0xff; };
  wr32(hdr, 0x20, n);
  wr32(hdr, 0x30, 1); // the callback slot is live
  wr32(hdr, 0x34, 0);
  wr32(hdr, 4, 0); // no emitter fires (internalGenerate stays out)
  for (let i = 0; i < n; i += 1) {
    const p = parts.subarray(i * 0x28, i * 0x28 + 0x28);
    wr32(p, 0, 1000); // life
    wr32(p, 4, 1000); // interpolation duration
    p[0x23] = emitter;
    p[0x24] = alpha;
  }
  const em0 = new Uint8Array(0x48);
  em0[0x3f] = alpha; // the "arrived" fade byte (p[0x24] takes it on a zero-age draw)
  return { hdr, em: [em0, null, null], parts };
}

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op78 [a,po,spr,pos], op13 delay, op78 [0,0,0,0]. */
async function bootWithParScript(a, po, spr, pos, delay) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const hex2 = (v) => v.toString(16).padStart(2, '0');
  const fnHex = `4e${hex2(a)}${hex2(po)}${hex2(spr)}${hex2(pos)}0d${hex2(delay)}4e00000000`;
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);
  return { boot, canvas };
}

test('evtlayers3 par effector: the native position table', () => {
  assert.deepEqual(evtParEffOrigin3(0, 240, 400), { x: 0, y: 0 });
  assert.deepEqual(evtParEffOrigin3(1, 240, 400), { x: 240, y: 0 });
  assert.deepEqual(evtParEffOrigin3(2, 240, 400), { x: 0, y: 400 });
  assert.deepEqual(evtParEffOrigin3(3, 240, 400), { x: 240, y: 400 });
  assert.deepEqual(evtParEffOrigin3(4, 240, 400), { x: 120, y: 200 }, 'position 4 = LCD centre');
  assert.deepEqual(evtParEffOrigin3(5, 240, 400), { x: 120, y: 0 }, 'position 5 = top centre');
  assert.deepEqual(evtParEffOrigin3(9, 240, 400), { x: 0, y: 0 }, 'any other operand falls to (0,0)');
});

test('evtlayers3 par effector: load/free cells and the emitter-0 / cell-byte draw rule', () => {
  const layers = createEvtLayers3();
  const env = { rand: lcg(1).rand, now: () => 0n };
  const res = Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_15'], 'hex'));
  evtLoadParEff3(layers, {
    pos: 4, lcdW: 240, lcdH: 400, res,
    definition: 'po/SPR_PO_07', container: 'po/MGR_PO_07', env,
  });
  assert.deepEqual(
    { on: layers.par.on, x: layers.par.x, y: layers.par.y, def: layers.par.definition, container: layers.par.container, frame: layers.par.frame },
    { on: 1, x: 120, y: 200, def: 'po/SPR_PO_07', container: 'po/MGR_PO_07', frame: 0 },
  );
  assert.ok(layers.par.set, 'ParticleOpen(po/PAR_PO_15) built a live set');
  assert.equal(evtFreeParEff3(layers), true, 'EventMgr_freeParEff @0x434fc ran');
  assert.deepEqual([layers.par.on, layers.par.set, layers.par.loaded], [0, null, false]);

  // Emitter 0 draws; emitters 1/2 never reach EventMgr_drawEffParticle
  // (`cmp r1,#0; bne` @0x4342c).
  const st = createEvtLayers3();
  st.par.on = 1;
  st.par.set = liveSet(1, 2);
  assert.equal(evtDrawParEff3(st, env, { maxFrame: 0, push: () => { throw new Error('emitter 1 must not draw'); } }), 0);
  st.par.set = liveSet(0, 2, 77);
  const drawn = [];
  assert.equal(evtDrawParEff3(st, env, { maxFrame: 0, push: (d) => drawn.push(d) }), 2);
  assert.deepEqual(drawn.map((d) => d.alpha), [77, 77], 'the particle alpha byte is forwarded');
  assert.deepEqual(drawn.map((d) => d.frame), [0, 0], 'SP clamps to maxFrame 0');

  // The shared cell [em+0x63c] stores drawn+1 and feeds the next clamp.
  const s2 = createEvtLayers3();
  s2.par.on = 1;
  s2.par.set = liveSet(0, 1);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 1);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 2);
  evtDrawParEff3(s2, env, { maxFrame: 2 });
  assert.equal(s2.par.frame, 3, 'drawn 2 -> stored 3');
  const last = [];
  evtDrawParEff3(s2, env, { maxFrame: 2, push: (d) => last.push(d.frame) });
  assert.deepEqual(last, [0], 'a stored cell past maxFrame clamps to 0 in the next draw');
  assert.equal(s2.par.frame, 1);

  evtReleaseLayers3(s2);
  assert.deepEqual([s2.par.on, s2.par.set], [0, null], 'EventMgr_releaseRes frees the particle layer');
});

test('[P3-S03-02] opcode 78 [1,15,7,4] runs the electrocution particles over the event frames', async () => {
  const { boot, canvas } = await bootWithParScript(1, 15, 7, 4, 0x7f);
  const control = await bootWithParScript(0, 15, 7, 4, 0x7f);
  const par = boot.session.evtLayers.par;
  assert.deepEqual({ on: par.on, x: par.x, y: par.y, definition: par.definition, container: par.container },
    { on: 1, x: 120, y: 200, definition: 'po/SPR_PO_07', container: 'po/MGR_PO_07' },
    'loadParEff: position 4 anchor, po/PAR_PO_15 set, SPR_PO_07 pair');

  const first = await boot.renderRoom();
  const flat = await control.boot.renderRoom();
  assert.equal(flat.evtPar, null, 'operand 0 frees the layer');
  assert.deepEqual(first.evtPar, { draws: 3, painted: 3, cell: 1, definition: 'po/SPR_PO_07', anchor: { x: 120, y: 200 } },
    'the first ParticleOnIdle paints the initial burst (emitter 0, all art resolved)');
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the event particles change the frame');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box && box[1] < LCD_H / 2 && box[1] + box[3] > LCD_H / 2, `particles land around the anchor (${JSON.stringify(box)})`);

  // 127 scripted frames at the native 33 ms tick: the config re-bursts every
  // 1000 ms with a 800-1000 ms life, so hundreds of draws appear.
  const raw = Uint8Array.from(Buffer.from(PARTICLES.records['po/PAR_PO_15'], 'hex'));
  const alphas = new Set([raw[0x13], raw[0x14], raw[0x16], raw[0x17]]); // PAR_PO_15 alpha bytes [em+0x3c..0x3f]
  const draws = [];
  const painted = [];
  let xMin = Infinity; let xMax = -Infinity; let yMin = Infinity; let yMax = -Infinity;
  const orig = boot.session.drawEventParEff3.bind(boot.session);
  boot.session.drawEventParEff3 = (maxFrame, push) => orig(maxFrame, (d) => {
    draws.push(d);
    xMin = Math.min(xMin, d.x); xMax = Math.max(xMax, d.x);
    yMin = Math.min(yMin, d.y); yMax = Math.max(yMax, d.y);
    assert.ok(alphas.has(d.alpha), `alpha ${d.alpha} is one of the PAR_PO_15 fade bytes`);
    assert.equal(d.frame, 0, 'SPR_PO_07 action 0 has maxFrame 0');
    if (push) push(d);
  });
  for (let frame = 0; frame < 128; frame += 1) {
    const r = await boot.renderRoom();
    painted.push(r.evtPar?.painted ?? 0);
    boot.tick(33);
  }
  assert.ok(draws.length > 300, `the interlude emits hundreds of particles (${draws.length} draws)`);
  assert.ok(xMax - xMin > 100 && yMax - yMin > 20, `particles spread over the LCD (${xMin}..${xMax}, ${yMin}..${yMax})`);
  assert.equal(painted.reduce((a, b) => a + b, 0), draws.length, 'every draw resolves to painted sprite parts');
  assert.equal(par.frame, (draws.at(-1).frame + 1) & 0xff, 'the shared cell stores the last drawn cell + 1');

  // The scripted delay ends and op78 [0,...] frees the layer.
  let guard = 0;
  while (boot.session.evtLayers.par.on && guard < 40) {
    boot.tick(33); control.boot.tick(33);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.par.on, 0, 'freeParEff cleared the latch');
  const after = await boot.renderRoom();
  assert.equal(after.evtPar, null, 'no particle layer once freed');
  assert.ok(after.mapFx.ops.length > 0, 'the room frame still paints');
});
});

// --- tests/rop3-front-host.test.js ---
await __suiteDescribe("rop3-front-host", async () => {
/** GAME-PACK 3 (RoP3) front-surface host adapter proofs (SB-19, node only).
 *
 *  Drives createRoP3FrontAdapter + createRoP3NetAdapter + the D1 local
 *  offline service end to end against the decoded td/T_D_MM pages and the
 *  staged content banks. Every expectation is native-derived (addresses
 *  in the test titles); the session seams are recorded, never faked into
 *  adapter internals.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(read('public/assets3/shell-records.json')));
const content = JSON.parse(read('public/assets3/content.json'));

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeWorld({ live = { playTimeMs: 0, clearCnt: 0, percent: 0, rankTimer: 600, rankFlag: 0 }, kg = false, mainSel0 = 4, drop = false } = {}) {
  const published = {};
  const publish = (k, v) => { published[k] = String(v); };
  const calls = [];
  const paper = createPaperMachine({ inGame: () => false });
  const storage = fakeStorage();
  let nowMs = 1_000_000;
  let mainSel = mainSel0;
  const session = {
    frontPaper: () => paper,
    frontAudio: (kind) => calls.push(['audio', kind]),
    frontExit: (to, arg) => calls.push(['exit', to, arg]),
    frontCashBank: () => ({ ...saves.loadCashData(), itemSlots: [] }),
    frontRankLoad: () => calls.push(['rankLoad']),
    frontRankLive: () => live,
    frontKgExists: () => kg,
    frontMainSel: () => mainSel,
    frontResetMainFrame: () => calls.push(['resetMainFrame']),
    netPurchaseBank: () => ({ itemSlots: front.cashBag() }),
  };
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish });
  const queue = [];
  const service = createRoP3OfflineService({
    storage,
    defer: drop ? () => {} : (fn) => queue.push(fn),
    now: () => new Date(2026, 9, 17),
  });
  // This fixture explicitly models the local service while exercising native UI behavior.
  const policy = createRoP3PatchPolicy('strict-original', { 'ROP3-D1': true });
  const net = createRoP3NetAdapter({ publish, session, policy }, { saves, service });
  net.mount();
  const front = createRoP3FrontAdapter(
    { publish, session, touch: () => layouts, content: () => content, now: () => nowMs },
    { net },
  );
  const flush = () => { while (queue.length) queue.shift()(); };
  return {
    published, calls, paper, saves, service, net, front, flush,
    advance: (ms) => { nowMs += ms; },
    setMainSel: (v) => { mainSel = v; },
    setKg: (v) => { kg = v; },
    setLive: (v) => { live = v; },
  };
}

/** NetMenu_Render's frame: the DSP timeout is applied inside the render
 *  (Network_checkConnTime @0x81b7c inside the state-34 draw), so tests that
 *  expect the timed-out state must run the describe step, not only frame(). */
const NET_ENV = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };
function renderNet(w) {
  const plan = w.front.frame();
  if (plan) plan.describe(NET_ENV);
  return plan;
}

function toRankState0(w) {
  w.front.open('comm', 1);
  w.front.handleKey(-5); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
}

test('1. Comm -> Rank -> board -> back (@0x701c0/@0x70044/@0x6f898/@0x825f4/@0x82f14/@0x7fa1c/@0x82efc/@0x71524)', () => {
  const w = makeWorld();
  w.front.mount();
  assert.equal(w.published.rop3Front, 'closed');
  assert.equal(w.front.status().mounted, true);
  const bare = createRoP3FrontAdapter({ publish: () => {}, session: {} }, { net: null });
  assert.throws(() => bare.open('comm', 1), /open before mount/);

  w.front.open('comm', 1);
  assert.equal(w.paper.paperMot, 0x0f);
  assert.ok(w.calls.some((c) => c[0] === 'audio' && c[1] === 'release'));
  assert.equal(w.front.status().page, 0x2c);
  w.front.handleKey(-5);
  assert.equal(w.front.status().surface, 'rankmain');
  assert.ok(w.calls.some((c) => c[0] === 'rankLoad'), 'full arm loads KGameData');
  const releasesBefore = w.calls.filter((c) => c[0] === 'audio' && c[1] === 'release').length;
  w.front.handleKey(-5);
  let st = w.front.status();
  assert.deepEqual([st.surface, st.netState, st.connType, st.page, st.menuSel], ['net', 0, 0, 0x1e, 1]);
  assert.equal(w.paper.paperMot, 0x11);
  assert.ok(w.calls.filter((c) => c[0] === 'audio' && c[1] === 'release').length > releasesBefore, 'SetElementFunc releases the BGM');
  w.front.handleKey(-5); // menuSel 1 = 예 -> Connect(0)
  st = w.front.status();
  assert.deepEqual([st.netState, st.pending, st.armed], [1, true, true]);
  assert.equal(w.paper.paperMot, 0x12);
  assert.ok(w.calls.some((c) => c[0] === 'resetMainFrame'));
  w.flush();
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed, st.pending], [3, false, false]);
  assert.equal(w.net.globals.rankCount, 0);
  assert.equal(w.net.globals.records[0].rankNum, 0);
  w.front.handleKey(-5); // state 3: only cancel acts
  assert.equal(w.front.status().netState, 3);
  w.front.handleKey(-16);
  assert.equal(w.front.status().surface, 'rankmain');
  w.front.handleKey(-16);
  assert.equal(w.front.status().surface, 'comm');
  w.front.handleKey(-16);
  assert.deepEqual(w.calls.slice(-2), [['audio', 'restore'], ['exit', 'mainmenu', 0]]);
  assert.equal(w.front.status().surface, null);
});

test('2. Played record: one board entry, records[0] is my row (@0x7fb98, D1)', () => {
  const w = makeWorld({ live: { playTimeMs: 3661000, clearCnt: 1, percent: 55, rankTimer: 600, rankFlag: 0 } });
  w.front.mount();
  toRankState0(w);
  w.front.handleKey(-5);
  w.flush();
  assert.equal(w.front.status().netState, 3);
  assert.equal(w.net.globals.rankCount, 1);
  assert.deepEqual(w.net.globals.records[0], { rankNum: 1, playTime: 3661, percent: 55, clearCnt: 1, phone: '', timer: 600 });
  assert.deepEqual(w.net.globals.records[1], { rankNum: 1, playTime: 3661, percent: 55, clearCnt: 1, phone: '', timer: 600 });
  // second submission (clearCnt 3 -> playTime 359999) replaces the entry
  w.setLive({ playTimeMs: 3661000, clearCnt: 3, percent: 55, rankTimer: 600, rankFlag: 0 });
  w.front.handleKey(-16); // -> rankmain
  w.front.handleKey(-5); // -> net state 0
  w.front.handleKey(-5); // -> connect
  w.flush();
  assert.equal(w.service.rankingStore.read(0).length, 1);
  assert.equal(w.net.globals.records[0].playTime, 359999);
});

test('3. Timeout -> Error state 2; cancel dead, OK clears to RankMain (@0x7fca0/@0x7f740/@0x82fc8/@0x82d00)', () => {
  const w = makeWorld();
  w.front.mount();
  toRankState0(w);
  w.front.handleKey(-5);
  assert.equal(w.front.status().netState, 1);
  w.advance(50000);
  renderNet(w);
  assert.equal(w.front.status().netState, 1, '50,000 ms is still armed');
  w.advance(1);
  renderNet(w);
  assert.deepEqual([w.front.status().netState, w.front.status().armed], [2, false]);
  w.flush(); // the late local answer is dropped by the accept gate
  assert.equal(w.published.rop3NetDropped, '0');
  assert.equal(w.front.status().netState, 2);
  w.front.handleKey(-16); // no cancel arm in state 2
  assert.equal(w.front.status().netState, 2);
  w.front.handleKey(-5); // KeyClear ct 0 -> RankMain
  assert.equal(w.front.status().surface, 'rankmain');
});

test('4. Cash purchase row 0: 9/10/11 -> Connect(1) -> grant + saveType(1) -> 12 (@0x7025c/@0x7f9d4/@0x4f1a4/@0x83150)', () => {
  const w = makeWorld({ mainSel0: 0 });
  w.front.mount();
  w.front.open('cash', 1);
  assert.deepEqual([w.paper.paperMot, w.front.status().page], [0x11, 0x20]);
  w.front.handleKey(-5);
  let st = w.front.status();
  assert.deepEqual([st.surface, st.netState, st.connType, st.page], ['net', 9, 2, 0x21]);
  w.front.handleKey(-5);
  assert.deepEqual([w.front.status().netState, w.front.status().page], [10, 0x22]);
  w.front.handleKey(-5);
  assert.deepEqual([w.front.status().netState, w.front.status().page], [11, 0x23]);
  w.front.handleKey(-5);
  assert.equal(w.front.status().netState, 1);
  w.flush();
  assert.equal(w.front.status().netState, 12);
  assert.deepEqual(w.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.deepEqual(w.saves.loadCashData().collItem, [0, 0, 0, 0]);
  w.front.handleKey(-5); // sel 0 <= 2 -> back to CashMain (bank reloaded)
  assert.equal(w.front.status().surface, 'cash');
  w.front.handleKey(-16); // main cursor 0 -> StartMenu_OnMsgOpen(0) @0x702f8
  assert.deepEqual(w.calls.at(-1), ['exit', 'startmenu', 0]);
});

test('5. Cash row 3: bundle grant, state 13 second card (@0x82138/@0x82288)', () => {
  const w = makeWorld({ mainSel0: 4 });
  w.front.mount();
  w.front.open('cash', 1);
  w.front.handleKey(-2); w.front.handleKey(-2); w.front.handleKey(-2); // cursor -> row 3
  w.front.handleKey(-5); // 9
  w.front.handleKey(-5); // 10
  w.front.handleKey(-5); // 11
  w.front.handleKey(-5); // connect
  w.flush();
  assert.equal(w.front.status().netState, 12);
  assert.deepEqual(w.saves.loadCashData().cash, [0, 1, 1, 1, 2]);
  assert.deepEqual(w.saves.loadCashData().collItem, [1, 1, 0, 0]);
  w.front.handleKey(-5); // sel 3 > 2 -> state 13
  assert.equal(w.front.status().netState, 13);
  w.front.handleKey(-5); // state 13 sel 3 -> goCashMenu
  assert.equal(w.front.status().surface, 'cash');
});

function buyToConnecting(w) {
  w.front.open('cash', 1);
  w.front.handleKey(-5); // 9
  w.front.handleKey(-5); // 10
  w.front.handleKey(-5); // 11
  w.front.handleKey(-5); // Connect(1) -> state 1
}

test('6. [R#15] A late purchase is still granted, like MTX_Result_CB (@0x7fefc/@0x9ab5c/@0x7f9d4/@0x7fa10)', () => {
  const w = makeWorld({ mainSel0: 0 });
  w.front.mount();
  buyToConnecting(w);
  assert.equal(w.front.status().netState, 1);
  w.advance(50001);
  renderNet(w);
  assert.deepEqual([w.front.status().netState, w.front.status().armed], [2, false], 'Network_Error ran');
  w.flush(); // the MTX callback outlives the timeout: no accept gate for kind 1
  assert.deepEqual(w.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.deepEqual([w.front.status().netState, w.front.status().surface], [12, 'net']);
  assert.equal(w.published.rop3NetDropped, undefined);

  // kind 0 keeps the gate under the same timing
  const w2 = makeWorld();
  w2.front.mount();
  toRankState0(w2);
  w2.front.handleKey(-5);
  w2.advance(50001);
  renderNet(w2);
  assert.equal(w2.front.status().netState, 2);
  w2.flush();
  assert.equal(w2.published.rop3NetDropped, '0');
  assert.equal(w2.front.status().netState, 2);

  // front closed: grant + persist only, publish rop3NetLate, never re-open
  const w3 = makeWorld({ mainSel0: 0 });
  w3.front.mount();
  buyToConnecting(w3);
  w3.advance(50001);
  renderNet(w3); // state 2
  w3.front.handleKey(-5); // ct 2 -> goCashMenu @0x82fc8
  assert.equal(w3.front.status().surface, 'cash');
  w3.front.handleKey(-16); // -> exit('startmenu', 0)
  assert.equal(w3.front.status().surface, null);
  w3.flush();
  assert.deepEqual(w3.saves.loadCashData().cash, [1, 0, 0, 0, 2]);
  assert.equal(w3.published.rop3NetLate, '12');
  assert.equal(w3.front.status().surface, null);
});

test('7. DSP from options: no local answer, 50 s -> state 43 (@0x55798/@0x83234/@0x8332c/@0x7fcec)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  let st = w.front.status();
  assert.deepEqual([st.netState, st.page, st.connType], [30, 0x2d, 7]);
  w.front.handleKey(-5); // kg false -> 32
  assert.equal(w.front.status().netState, 32);
  w.front.handleKey(-5);
  assert.deepEqual(w.calls.at(-1), ['exit', 'mainmenu', 1]);
  w.setKg(true);
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  w.front.handleKey(-5); // 31
  assert.equal(w.front.status().netState, 31);
  w.front.handleKey(-5); // 33
  assert.equal(w.front.status().netState, 33);
  w.front.handleKey(-5); // 34 + DSP_Connect arms the timer
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed], [34, true]);
  w.advance(50001);
  renderNet(w);
  st = w.front.status();
  assert.deepEqual([st.netState, st.armed], [43, false]);
  w.front.handleKey(-5);
  assert.deepEqual(w.calls.at(-1), ['exit', 'mainmenu', 1]);
  w.front.enterNet({ conn: 7, init: 1, state: 0x1e });
  w.front.handleKey(-16); // dspClear -> OptMainMenu(0)
  assert.deepEqual(w.calls.at(-1), ['exit', 'optmain', 0]);
});

test('8. Survey: local date, state 5, grid moves, back (@0x713fc/@0x7f77c/@0x82308/@0x83018)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.open('surveymain', 1);
  assert.ok(w.calls.some((c) => c[0] === 'audio' && c[1] === 'release'));
  w.front.handleKey(-5); // 예 -> changeNetState(1,1), connType 6, Connect(5)
  let st = w.front.status();
  assert.deepEqual([st.netState, st.connType], [1, 6]);
  w.flush();
  st = w.front.status();
  assert.deepEqual([st.netState, st.page], [5, 0x26]);
  assert.equal(w.net.globals.surveyA, 2026);
  assert.equal(w.net.globals.surveyB, 10);
  w.front.handleKey(-5); // answer 5: nothing opens
  assert.equal(w.front.status().netState, 5);
  const cursorAt = () => {
    const calls = w.front.frame().describe({ paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' });
    const b = calls.find((c) => c[0] === 'Constant_drawBorderRect');
    return [b[1], b[2]];
  };
  w.front.handleKey(-4); // surveyRow 0 -> 1 (cell x 102, y 177)
  assert.deepEqual(cursorAt(), [102, 177]);
  w.front.handleKey(-2); // surveyRow 1 -> 4 (cell x 102, y 205)
  assert.deepEqual(cursorAt(), [102, 205]);
  w.front.handleKey(-16);
  assert.deepEqual(w.calls.slice(-2), [['audio', 'restore'], ['exit', 'mainmenu', 0]]);
});

test('9. Touch gates: paper-moving, row cursor model, NetMenu 예 zone (@0x70a20/@0x81828/@0x6fdd0)', () => {
  const w = makeWorld();
  w.front.mount();
  w.front.open('comm', 1);
  assert.equal(w.front.handlePointer(120, 245), 'paper-moving'); // latched, Render @0x70848 returned early
  w.paper.drawPaper(1, () => 0); // cell 1 > max 0 -> settle 0xf -> 0x11
  assert.equal(w.paper.paperMot, 0x11);
  assert.equal(w.front.handlePointer(120, 245), 'touch-dropped', 'MainFrame_setTouchPoint keeps the FIRST point @0x6e11c');
  const env = { paper: w.paper, bgCell: 0, frameNo: 0, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, text: () => '' };
  w.front.frame().describe(env); // draws row 0, then CommMenu_checkTouchPoint moves the cursor @0x70920-@0x70934
  assert.equal(w.front.status().surface, 'comm', 'the move is applied at the render tail, not the tap');
  assert.equal(w.front.handlePointer(120, 245), 'touch-pending');
  w.front.frame().describe(env); // draws row 1 selected, then activate -> CashMain
  assert.equal(w.front.status().surface, 'cash');
  // NetMenu state 0 through RankMain: tap the 예 zone centre (page 0x1e, 15001)
  const w2 = makeWorld();
  w2.front.mount();
  toRankState0(w2);
  assert.equal(w2.front.status().netState, 0);
  assert.equal(w2.front.handlePointer(78, 289), 'touch-pending');
  assert.equal(w2.front.status().netState, 0, 'the tap waits for the NetMenu_Render tail @0x81a6c');
  w2.front.frame().describe({ paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' });
  assert.equal(w2.front.status().netState, 1);
});

test('10. Softkey: T_D_MM page 3 act 15005 is MainFrame_KeyPressed(0x23) (@0x70b18)', () => {
  const seen = [];
  const title = createRoP3TitleAdapter({
    publish: () => {},
    touch: () => layouts,
    content: () => content,
    assets: () => null,
    session: { titleActivate: (t) => seen.push(t), titleHasSave: () => false, titleOnPhase: () => {} },
  });
  title.mount();
  title.handleKey('OK'); // title -> menu
  assert.equal(title.status().phase, 'menu');
  assert.equal(title.handlePointer(206, 386), 'touch-pending');
  title.paint();
  assert.deepEqual(seen, ['surveymain']);
  assert.equal(title.nativeKey(0x23), 'activate:surveymain');
  assert.deepEqual(seen, ['surveymain', 'surveymain']);
  assert.equal(title.handlePointer(100, 386), 'touch-pending');
  title.paint();
});

test('12. [mfix A-02] a frame bound to a surface that closes during the art load is dropped, never described against the successor', () => {
  const w = makeWorld();
  w.front.mount();
  const opsEnv = () => ({ paper: w.paper, bgCell: 0, frameNo: 0, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, text: () => '' });
  // ops surface: start a Comm frame, cancel out before "art" arrives, then describe.
  w.front.open('comm', 1);
  const commPlan = w.front.frame();
  assert.equal(commPlan.surface, 'comm');
  w.front.handleKey(-16); // -> mainmenu exit; surface closed
  assert.equal(w.front.status().surface, null);
  let described;
  assert.doesNotThrow(() => { described = commPlan.describe(opsEnv()); });
  assert.equal(described.dropped, true);
  assert.deepEqual(described.draws, []);
  // net surface: start a NetMenu frame at state 0, cancel to RankMain, then describe.
  toRankState0(w);
  const netPlan = w.front.frame();
  assert.equal(netPlan.surface, 'net');
  w.front.handleKey(-16); // state 0 cancel -> RankMain
  assert.equal(w.front.status().surface, 'rankmain');
  const callsEnv = { paperMot: 0x11, maxFrame: () => 3, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [120, 30], frameNo: 0, text: () => '' };
  assert.equal(netPlan.describe(callsEnv), null);
  // a frame described while its surface is still current is unaffected
  const livePlan = w.front.frame();
  assert.equal(livePlan.surface, 'rankmain');
  assert.ok(livePlan.describe(opsEnv()).draws.length > 0);
});

test('11. returnToMainMenu mirrors MainMenu_OnMsgOpen(r0) @0x712e0 (silent, initVal only when full)', () => {
  const phases = [];
  const published = {};
  const title = createRoP3TitleAdapter({
    publish: (k, v) => { published[k] = String(v); },
    touch: () => layouts,
    content: () => content,
    assets: () => null,
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: (phase, opts) => phases.push([phase, opts]),
    },
  });
  title.mount();
  title.handleKey('OK');
  for (let i = 0; i < 4; i += 1) title.handleKey('down');
  assert.equal(title.status().menuSel, 4);
  title.returnToMainMenu({ full: 0 });
  assert.equal(title.status().menuSel, 4, 'OnMsgOpen(0) keeps the cursor');
  assert.equal(published.rop3TitlePhase, 'menu');
  assert.deepEqual(phases.at(-1), ['menu', { silent: true }]);
  title.returnToMainMenu({ full: 1 });
  assert.equal(title.status().menuSel, 0, 'OnMsgOpen(1) re-runs initVal');
  assert.deepEqual(phases.at(-1), ['menu', { silent: true }]);
});
});

// --- tests/rop3-offscreen-capture-step.test.js ---
await __suiteDescribe("rop3-offscreen-capture-step", async () => {
/** [P3-C06 / audit A-01] EventMgr_setBlur @0x42808 / EventMgr_setGrayScale @0x42748: the
 *  on-arm's Map_drawMap(0) (@0x42864 / @0x427b0) is a REAL draw — Map_drawMap calls
 *  Objects_drawObject (@0x83abc) for every kept node (@0x753e0), which steps the kind-1
 *  (MainFrame&1 gate @0x83c1c-@0x83c48) and kind-3 (@0x83dc0-@0x83dd0) cells. The retained
 *  picture is frozen afterwards, so the capture must consume exactly one object step and
 *  the room must resume after the off arm exactly where a plain extra Map_drawMap(0) would
 *  have left it. Real boot/VM/render modules, real staged art, a software canvas. */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets3');
const images = new Map();

async function setup(scene) {
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (n) => JSON.parse(fs.readFileSync(path.join(ASSETS, n), 'utf8')),
    href: 'http://localhost/',
  });
  boot.enterScene(scene);
  const s = boot.session;
  s.wait = 'popup'; s.funcQueue = []; s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 2; // an even MainFrame counter: the kind-1 gate is open
  W.mapSetCameraEffOff(s.world3);
  s._world3DrawMap(0);
  return { boot, s, c };
}
const diff = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n += 1;
  return n;
};

// 48: op76 (grayscale, mode 2) at entry; 41: op64 (blur, mode 1) — the opening alarm scene.
for (const [scene, kind] of [[48, 2], [41, 1]]) {
  test(`[P3-C06/A-01] scene ${scene}: the ${kind === 2 ? 'grayscale' : 'blur'} capture consumes one object step; the first live draw after off matches the native step control`, async () => {
    const control = await setup(scene);
    const actual = await setup(scene);
    await control.boot.renderRoom({ animate: true, eventLayers: false }); // the previous live Map_drawMap
    await actual.boot.renderRoom({ animate: true, eventLayers: false });
    // native control: setBlur/setGrayScale's Map_drawMap(0) == one more stepping draw
    control.s._world3DrawMap(0);
    await control.boot.renderRoom({ animate: true, eventLayers: false });
    // actual: the real on arm (capture), one offscreen frame, the real off arm
    actual.s._setOffscreen(kind, true);
    const snap = await actual.boot.renderRoom({ animate: true });
    assert.deepEqual([snap.offscreen?.mode, snap.offscreen?.captured, snap.spritesDrawn], [kind, true, 0], 'the offscreen frame replays the snapshot without drawing objects');
    actual.s._setOffscreen(kind, false);
    control.s._world3DrawMap(0); actual.s._world3DrawMap(0);
    await control.boot.renderRoom({ animate: true, eventLayers: false });
    await actual.boot.renderRoom({ animate: true, eventLayers: false });
    assert.equal(diff(control.c.px, actual.c.px), 0, 'the room resumes at the native object phase after the off arm');
  });
}

test('[P3-C06/A-01] snapshot re-blits after the capture never step the object cells', async () => {
  const a = await setup(48);
  const b = await setup(48);
  await a.boot.renderRoom({ animate: true, eventLayers: false });
  await b.boot.renderRoom({ animate: true, eventLayers: false });
  a.s._setOffscreen(2, true); b.s._setOffscreen(2, true);
  await a.boot.renderRoom({ animate: true }); // capture (+1 step) and the first offscreen frame
  await b.boot.renderRoom({ animate: true });
  for (let i = 0; i < 5; i += 1) await b.boot.renderRoom({ animate: true }); // 5 more offscreen frames
  a.s._setOffscreen(2, false); b.s._setOffscreen(2, false);
  a.s._world3DrawMap(0); b.s._world3DrawMap(0);
  await a.boot.renderRoom({ animate: true, eventLayers: false });
  await b.boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(diff(a.c.px, b.c.px), 0, 'only the capture steps; the held snapshot frames do not');
});
});
