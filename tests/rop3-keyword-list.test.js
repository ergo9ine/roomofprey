/** RoP3 keyword LIST build — the list behind pack 3's menu row.
 *
 *  Spec: tests/rop3-keyword-list-model.test.js + .analysis/rop3/keyword-list-model.md
 *  + tests/fixtures/rop3-keyword-list-model/table.json. No image opened anywhere.
 *
 *  What this pins (BUILD, not decode):
 *  - Geometry recomputes from LIVE CX/CY for two LCD sizes (never baked CX/CY).
 *  - Cells read the 2-bit switch bank (reader decides: 0 -> dot, !=0 -> art,
 *    2 -> overlay); in-game lists enabled-only, out-of-game all + dots.
 *  - Paint proof: N earned of 210 painting page 0 counts N art + (21-N) dots
 *    at the pinned origins; a blank sink scores 0.
 *  - Entry: CollMain row1 / GameMenu tab1 open it; the gate knows the row;
 *    the percent is (CX-0x6b, CY-0x32), never (13,150).
 *  - KeywordDscMenu detail paint: PIN MOVED — it used to refuse by name; the
 *    words are decoded (tests/fixtures/rop3-detail-paints-words) and the
 *    detail is built (src/render/rop3/details.js, proven in
 *    tests/rop3-detail-paints-built.test.js). What still fails closed here is
 *    the malformed-input guard: no sink, no paint.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP3_KEYWORD, keywordGridOrigin, keywordCellXY, keywordTabPositions,
  keywordPanelRect, keywordPercentXY, keywordScrollbar, keywordWindow,
  describeKeywordDraw, paintKeywordPlan, paintKeywordDetailPlan,
} from '../src/render/rop3/keyword.js';
import {
  buildKeywordList, keywordTapOutcome, keywordKeyOutcome, createRoP3KeywordAdapter,
} from '../src/ui/rop3/keyword.js';
import { bits2Get, bits2Set } from '../src/resources/rop3/catalogs3.js';
import { rop3MenuEntryAllows } from '../src/ui/rop3/menu.js';
import { ROP3_KEYWORD_ENTRY } from '../src/game/rop3/boot.js';
import { ROP3_MISSION, missionPercentXY } from '../src/render/rop3/secondary.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-keyword-list-model', 'table.json'), 'utf8'));
const CONTENT = { keywords: TABLE.keywords.map((k) => ({ id: k.id, category: k.category })) };
const { noteX, noteY } = TABLE.jitter;

// Two LCD halves: the native (240x400 -> CX 120 / CY 200) and a second size.
// Every absolute below recomputes — a baked CX/CY fails the second size.
const LCD_A = { CX: 120, CY: 200 };
const LCD_B = { CX: 180, CY: 240 };

function switchBank(sets) {
  const bank = new Array(53).fill(0);
  for (const [id, v] of sets) bits2Set(bank, id, v);
  return bank;
}
const readerOf = (bank) => (id) => bits2Get(bank, id);

function recorder() {
  return { calls: [], fillRect(x, y, w, h) { this.calls.push({ x, y, w, h }); } };
}

/* ================= geometry: live CX/CY, two sizes ================= */

test('keyword geometry recomputes from live CX/CY (never baked)', () => {
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    const out = keywordGridOrigin(CX, CY, { inGame: false });
    const ing = keywordGridOrigin(CX, CY, { inGame: true });
    assert.equal(out.x0, CX - 0x5f); // @0x6bfd0
    assert.equal(out.x0 + 6 * 0x1b, CX + 0x43); // row-break sentinel @0x6c008
    assert.equal(out.y0, CY - 11); // (CY+1)-12 out-of-game @0x6bf64..0x6bf83
    assert.equal(ing.y0, CY + 1); // in-game
    const panel = keywordPanelRect(CX, CY, { inGame: false });
    assert.deepEqual([panel.x, panel.y, panel.w, panel.h], [CX - 0x70, CY + 0x69 - 12, 0xe1, 0x27]);
    assert.deepEqual(keywordTabPositions(CX, CY, { inGame: true }).map((t) => t.x),
      [CX + 0x1a, CX + 0x3a, CX + 0x54]); // @0x6b3fc array
    assert.deepEqual(keywordPercentXY(CX, CY), { x: CX - 0x6b, y: CY - 0x32 });
    const bar = keywordScrollbar(CX, CY, { inGame: false, total: 210 });
    assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x69, CY + 7 - 12, 0x4f]);
    assert.equal(keywordScrollbar(CX, CY, { inGame: false, total: 21 }), null); // single page: no bar
  }
  // The two sizes disagree everywhere a baked constant would agree.
  assert.notEqual(keywordGridOrigin(LCD_A.CX, LCD_A.CY).x0, keywordGridOrigin(LCD_B.CX, LCD_B.CY).x0);
});

/* ================= paint proof: N art + (21-N) dots at pinned origins ================= */

test('paint proof: N earned of 210 paints page 0 as N art + (21-N) dots at pinned origins (two LCD sizes)', () => {
  // Out-of-game tab-0 list: ALL cat-0 ids ascending (148 of them).
  const ids = buildKeywordList({ content: CONTENT, category: 0, inGame: false, getSwitch: () => 0 });
  assert.equal(ids.length, 148);
  // Earn pattern over page 0 (first 21 ids): even positions earned (11),
  // odd unearned (10); one earned is state 2 (overlay arm).
  const page0 = ids.slice(0, 21);
  const sets = page0.map((id, i) => [id, i % 2 === 0 ? (i === 0 ? 2 : 1) : 0]);
  const bank = switchBank(sets);
  const getSwitch = readerOf(bank);
  for (const { CX, CY } of [LCD_A, LCD_B]) {
    const plan = describeKeywordDraw({
      CX, CY, inGame: false, ids, cursor: 0, getSwitch,
      subjectOf: (id) => TABLE.keywords[id].subject,
      jx: noteX.values, jy: noteY.values,
    });
    const sink = recorder();
    const audit = paintKeywordPlan(sink, plan);
    assert.equal(audit.art, 11); // N earned cells
    assert.equal(audit.dots, 10); // (21-N) unearned dots
    assert.equal(audit.overlays, 1); // the state-2 cell @0x6bd64
    // Every marker sits at its pinned origin (cell + jitter; dots at +6/+8).
    const dots = plan.ops.filter((o) => o.kind === 'dot');
    const arts = plan.ops.filter((o) => o.kind === 'art');
    assert.equal(dots.length, 10);
    assert.equal(arts.length, 11);
    for (const art of arts) {
      const cellIdx = art.global; // page 0: global == cellIdx
      const want = keywordCellXY(CX, CY, {
        inGame: false, cellIdx, jx: noteX.values, jy: noteY.values,
      });
      assert.deepEqual([art.x, art.y], [want.x, want.y], `art origin global ${art.global}`);
    }
    for (const dot of dots) {
      const want = keywordCellXY(CX, CY, {
        inGame: false, cellIdx: dot.global, jx: noteX.values, jy: noteY.values,
      });
      assert.deepEqual([dot.x, dot.y, dot.w, dot.h],
        [want.x + 6, want.y + 8, 4, 4], `dot rect global ${dot.global}`);
      assert.equal(dot.rgb, '#565149');
    }
    // The sink actually received the markers (no silent plan).
    assert.equal(sink.calls.length, 11 + 10 + 1);
  }
});

test('paint proof: a blank sink scores 0; an empty list draws Text(1,0x17)', () => {
  const sink = recorder();
  assert.equal(sink.calls.length, 0); // blank canvas: nothing painted, nothing counted
  const plan = describeKeywordDraw({
    CX: LCD_A.CX, CY: LCD_A.CY, inGame: true, ids: [], cursor: 0,
    getSwitch: () => 0,
  });
  const audit = paintKeywordPlan(sink, plan);
  assert.deepEqual([audit.art, audit.dots, audit.overlays], [0, 0, 0]);
  const texts = plan.ops.filter((o) => o.kind === 'text');
  assert.deepEqual(texts.map((t) => t.text), [ROP3_KEYWORD.footer.emptyText]);
  assert.deepEqual(texts[0].text, { bank: 1, id: 0x17 });
});

/* ================= gate: reader decides, in-game pre-filtered ================= */

test('gate: in-game lists enabled-only tiers 1,2,3 ascending; out-of-game all + dots', () => {
  const cat = 2; // 21 ids
  const tabIds = CONTENT.keywords.filter((k) => k.category === cat).map((k) => k.id);
  assert.equal(tabIds.length, 21);
  // Earn: one of each tier out of order — the list must tier 1,2,3 ascending.
  const bank = switchBank([[tabIds[5], 3], [tabIds[2], 1], [tabIds[8], 2]]);
  const getSwitch = readerOf(bank);
  assert.deepEqual(
    buildKeywordList({ content: CONTENT, category: cat, inGame: true, getSwitch }),
    [tabIds[2], tabIds[8], tabIds[5]],
  );
  const all = buildKeywordList({ content: CONTENT, category: cat, inGame: false, getSwitch });
  assert.deepEqual(all, [...tabIds].sort((a, b) => a - b)); // all listed, dots per cell
  const plan = describeKeywordDraw({
    CX: LCD_A.CX, CY: LCD_A.CY, inGame: false, ids: all, cursor: 0, getSwitch,
  });
  assert.equal(plan.ops.filter((o) => o.kind === 'dot').length, 18);
  assert.equal(plan.ops.filter((o) => o.kind === 'art').length, 3);
});

/* ================= input: two-tap, NoLoop clamp, exits ================= */

test('input: tap off-cursor moves, tap on-cursor confirms, tail is none', () => {
  const ids = Array.from({ length: 30 }, (_, i) => i);
  const base = 15006; // out-of-game cell0
  const start = 0;
  assert.equal(keywordTapOutcome(base + 5, base, start, ids.length, 0), 'move');
  assert.equal(keywordTapOutcome(base + 0, base, start, ids.length, 0), 'confirm');
  assert.equal(keywordTapOutcome(base + 21, base, 21, ids.length, 0), 'none'); // idx 42 >= 30: tail
  const win = keywordWindow(ids, 25);
  assert.deepEqual([win.page, win.pages, win.start], [2, 2, 21]); // setMenu(3,7)+setPage(21)
});

test('input: UDLR NoLoop-clamped (no wrap)', () => {
  const total = 30;
  assert.equal(keywordKeyOutcome('left', 0, total), 0); // clamped, never wraps
  assert.equal(keywordKeyOutcome('right', 29, total), 29);
  assert.equal(keywordKeyOutcome('up', 3, total), 0); // first-row UP guard: curSel <= 6 consumes
  assert.equal(keywordKeyOutcome('down', 29, total), 29);
  assert.equal(keywordKeyOutcome('right', 5, total), 6);
  assert.equal(keywordKeyOutcome('down', 5, total), 12);
});

test('adapter list input: arrows/tabs/strip route before the grid; native numeric keys work', () => {
  const mk = (kw) => {
    const calls = [];
    const session = {
      keywordState: () => kw,
      keywordMove: (idx) => calls.push(['move', idx]),
      keywordConfirm: (idx, id) => calls.push(['confirm', idx, id]),
      keywordBack: () => calls.push(['back']),
      keywordMarkRead: (id) => calls.push(['markRead', id]),
      keywordCategory: (t) => calls.push(['category', t]),
      keywordMenuTab: (t) => calls.push(['menutab', t]),
    };
    const adapter = createRoP3KeywordAdapter({ session, deviceSize: () => ({ CX: 120, CY: 200 }) });
    adapter.mount();
    return { adapter, calls };
  };
  const ids30 = Array.from({ length: 30 }, (_, i) => i);
  const sw0 = () => 0;
  // Out-of-game at page start 21: the UP arrow (15004) moves one ROW (21->14),
  // never a grid cell (the old grid-only routing misread it as move-to-19).
  const oog = mk({ inGame: false, category: 0, cursor: 21, ids: ids30, getSwitch: sw0, subjectOf: (id) => `S${id}` });
  assert.equal(oog.adapter.handlePointer(15004), 'move');
  assert.deepEqual(oog.calls, [['move', 14]], 'OOG 15004 UP(-1): 21 - 7 (keyUpDownRowNoLoop @0x777fc)');
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15005), 'move');
  assert.deepEqual(oog.calls, [['move', 28]], 'OOG 15005 DOWN(-2): 21 + 7');
  // Header tabs switch the category + rebuild (no cursor move).
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15002), 'tab:1');
  assert.deepEqual(oog.calls, [['category', 1]], 'OOG 15002: _keyWordType = act-15001 (@0x6c810)');
  // Grid + cancel still route; unlisted acts are the initTouchPoint tail.
  oog.calls.length = 0;
  assert.equal(oog.adapter.handlePointer(15006), 'confirm', 'OOG cell0 at cursor 21 confirms');
  assert.deepEqual(oog.calls, [['confirm', 21, 21]], 'sw 0 opens without a READ mark');
  assert.equal(oog.adapter.handlePointer(15000), 'back');
  assert.equal(oog.adapter.handlePointer(15999), 'none');
  // In-game: strip FIRST (15001 -> menu tab 2 @0x6c6d0), header 15005..15007,
  // arrows 15008/15009, cancel 15004, grid [15010,15030].
  const ig = mk({ inGame: true, category: 0, cursor: 0, ids: ids30, getSwitch: sw0, subjectOf: (id) => `S${id}` });
  assert.equal(ig.adapter.handlePointer(15001), 'menutab:2');
  assert.deepEqual(ig.calls, [['menutab', 2]], 'IG 15001 -> GameMenu_select(2)');
  ig.calls.length = 0;
  assert.equal(ig.adapter.handlePointer(15006), 'tab:1');
  assert.deepEqual(ig.calls, [['category', 1]], 'IG header 15006: type = act-15005');
  ig.calls.length = 0;
  assert.equal(ig.adapter.handlePointer(15008), 'arrow-hold', 'UP at cursor 0 holds (clamp, no wrap)');
  assert.deepEqual(ig.calls, [], 'a held arrow moves nothing');
  assert.equal(ig.adapter.handlePointer(15009), 'move');
  assert.deepEqual(ig.calls, [['move', 7]], 'IG 15009 DOWN: 0 + 7');
  assert.equal(ig.adapter.handlePointer(15004), 'back', 'IG cancel 15004 -> KeyClear');
  assert.equal(ig.adapter.handlePointer(15010), 'confirm', 'IG cell0 at cursor 0 confirms');
  // Native numeric keys ride the same arms; confirm needs total > 0 (@0x6cf84).
  assert.equal(oog.adapter.handleKey(-1), 'move:14');
  assert.equal(oog.adapter.handleKey(-5), 'confirm');
  assert.equal(oog.adapter.handleKey(-16), 'back');
  assert.equal(oog.adapter.handleKey(0x35), 'confirm');
  assert.equal(oog.adapter.handleKey(0x38), 'move:28');
  const empty = mk({ inGame: true, category: 0, cursor: 0, ids: [], getSwitch: sw0 });
  assert.equal(empty.adapter.handleKey(-5), 'none', 'empty list: no confirm target');
  assert.equal(empty.adapter.handleKey('OK'), 'none');
});

/* ================= entry + percent un-bake ================= */

test('entry: CollMain row1 / GameMenu tab1 open KeywordMenu; gate knows the row', () => {
  assert.equal(ROP3_KEYWORD_ENTRY.collMainRow, 1);
  assert.equal(ROP3_KEYWORD_ENTRY.gameMenuTab, 1);
  assert.ok(ROP3_KEYWORD_ENTRY.native.includes('0x6c94c'));
  const idle = { error: null, skipping: false, wait: null, queue: [] };
  assert.equal(rop3MenuEntryAllows(idle), true);
  // The row-blind default still refuses over the collection hub ...
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true }), false);
  // ... but the keyword row opens over it (CollMain_select row1 arm).
  assert.equal(rop3MenuEntryAllows(idle, { collectionOpen: true, keywordRow: true }), true);
  // Every other refusal is unchanged for the keyword row.
  assert.equal(rop3MenuEntryAllows({ error: 'x', queue: [] }, { keywordRow: true }), false);
  assert.equal(rop3MenuEntryAllows(idle, { miniMounted: true, keywordRow: true }), false);
});

test('percent un-baked: (CX-0x6b, CY-0x32) live, never (13,150)', () => {
  assert.deepEqual(missionPercentXY(120, 200), { x: 13, y: 150 }); // halves agree here only
  assert.deepEqual(missionPercentXY(180, 240), { x: 73, y: 190 }); // baked (13,150) fails this
  assert.ok(!('x' in ROP3_MISSION.percent) && !('y' in ROP3_MISSION.percent),
    'no baked x/y survives on ROP3_MISSION.percent');
});

/* ================= fail closed (PIN MOVED: detail paint is built) ========== */

test('fail closed: KeywordDscMenu detail paint requires a sink (was: refuses by name)', () => {
  // OLD pin: assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/)
  //   with the message "paint words not in the model note" — moved forward:
  //   the paint is BUILT (tests/rop3-detail-paints-built.test.js), so the
  //   surviving throw is the malformed-input guard (same regex, new meaning).
  assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/);
  assert.throws(() => describeKeywordDraw({ CX: 120, CY: 200, ids: [1] }), /getSwitch/);
  assert.throws(() => buildKeywordList({ content: CONTENT }), /getSwitch/);
});
