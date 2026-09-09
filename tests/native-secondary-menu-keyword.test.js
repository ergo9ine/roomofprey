/** Native keyword categories/list/detail: ordering, snapshot freeze, missing/read rules, ending mode. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import {
  buildKeywordEnabledIds,
  createEndingDetail,
  createKeywordDetail,
  createKeywordMenu,
  endingDetailKey,
  endingDetailTouch,
  isEndingUnlocked,
  keywordCategoryZone,
  keywordDetailKey,
  keywordDetailTouch,
  keywordKey,
  keywordTouch,
} from '../src/ui/native-secondary-menu.js';
import {
  createRecordingAdapter,
  endingCellPlan,
  endingDetailPlan,
  keywordDetailPlan,
  keywordMenuPlan,
  paintPlan,
} from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function statesWith(category, idsByState) {
  const s = new Array(80).fill(0);
  for (const [state, ids] of Object.entries(idsByState)) {
    for (const id of ids) {
      assert.equal(getKeywordCategory(catalogs, id), category, `fixture id ${id} must be category ${category}`);
      s[id] = Number(state);
    }
  }
  return s;
}

test('enabled order is state1 then 2 then 3, IDs descending within each', () => {
  // Category 1 has 43 rows; pick known members by scanning the catalog.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const s1 = cat1.slice(-3); // high ids, state1
  const s2 = cat1.slice(-6, -3); // next, state2
  const s3 = cat1.slice(-9, -6); // next, state3
  const st = statesWith(1, { 1: s1, 2: s2, 3: s3 });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  const desc = (a) => [...a].sort((x, y) => y - x);
  assert.deepEqual(ids, [...desc(s1), ...desc(s2), ...desc(s3)]);
});

test('read applies at OPEN, dismissal always closes; snapshot frozen (no slot jump)', () => {
  // Native entry `0x4bdd4..0x4bde4` calls setSwitchKeywordRead (2->3) when
  // OPENING; every dismissal returns KeywordMenu_OnMsgOpen(0) unchanged.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  // Low state1 id + high/mid state2 ids: rebuild after 2->3 visibly
  // reorders (target moves from the state2 pass to the state3 pass).
  const target = cat1[20];
  const other = cat1[10];
  const low = cat1[0];
  const st = statesWith(1, { 2: [target, other], 1: [low] });
  const before = buildKeywordEnabledIds(st, 1, catalogs);
  assert.deepEqual(before, [low, target, other]);
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: before.indexOf(target), revision: 5 });
  // Keyboard open carries the entry read intent for state2.
  const opened = keywordKey(menu, -5, { keywordStates: st, catalogs });
  assert.equal(opened.effect.type, 'open-keyword-detail');
  assert.equal(opened.effect.markRead, true);
  const detail = createKeywordDetail({ id: target, keywordState: 2, catalogs, category: 1, listIndex: menu.selectedIndex, revision: 5 });
  assert.equal(detail.marksRead, true); // provenance: host already applied 2->3 at open
  // Every dismissal closes; repeated OK never re-marks.
  assert.equal(keywordDetailKey(detail, -5).effect.type, 'close-keyword-detail');
  assert.equal(keywordDetailKey(detail, -16).effect.type, 'close-keyword-detail');
  assert.deepEqual(keywordDetailTouch(detail).effect, keywordDetailKey(detail, -5).effect);
  assert.deepEqual([...menu.enabledIds], before); // frozen, not re-sorted
  const after = statesWith(1, { 3: [target], 2: [other], 1: [low] });
  const rebuilt = buildKeywordEnabledIds(after, 1, catalogs);
  assert.ok(rebuilt.includes(target)); // still present, host rebuilds only on reinit
  assert.deepEqual(rebuilt, [low, other, target]); // order legitimately differs only after rebuild
  assert.notDeepEqual([...before], [...rebuilt]);
});

test('retouching the current category rebuilds read order and resets selection/page', () => {
  // Fresh native 0x4c1bc..0x4c1d4 records every category touch. The next
  // draw at 0x4cdc4..0x4cdd0 invokes init(0), rebuilding the current
  // switches and calling setMenu with selection 0 (0x51530..0x5153c).
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const before = statesWith(1, { 2: cat1.slice(0, 30) });
  const order = [...cat1.slice(0, 30)].reverse();
  const target = order[27];
  const after = [...before];
  after[target] = 3;
  const expectedOrder = [...order.filter((id) => id !== target), target];
  const zone = keywordCategoryZone(1);

  for (const focus of ['grid', 'category']) {
    const menu = createKeywordMenu({ keywordStates: before, catalogs,
      category: 1, focus, selectedIndex: 27, revision: 6 });
    assert.equal(menu.page, 1);
    const touched = keywordTouch(menu, zone.x + 1, zone.y + 1,
      { keywordStates: after, catalogs });
    assert.equal(touched.effect, null);
    assert.equal(touched.state.category, 1);
    assert.equal(touched.state.focus, 'category');
    assert.equal(touched.state.selectedIndex, 0);
    assert.equal(touched.state.page, 0);
    assert.equal(touched.state.pageCount, 2);
    assert.equal(touched.state.ownerRevision, 6);
    assert.deepEqual(touched.state.enabledIds, expectedOrder);
    assert.deepEqual(menu.enabledIds, order); // detail dismissal itself never reorders
    assert.equal(menu.selectedIndex, 27);

    const delegated = keywordTouch(menu, zone.x + 1, zone.y + 1);
    assert.deepEqual(delegated.effect, { type: 'keyword-category', category: 1 });
    assert.equal(delegated.state.selectedIndex, 0);
    assert.equal(delegated.state.page, 0);
  }
});

test('missing detail substitutes RTGM24 and never acquires', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const id = cat1[0];
  const detail = createKeywordDetail({ id, keywordState: 1, catalogs, revision: 2 });
  assert.equal(detail.missing, true);
  assert.equal(detail.marksRead, false);
  assert.equal(detail.text, catalogs.rtgm.entries[24].text);
  const closed = keywordDetailTouch(detail);
  assert.equal(closed.effect.type, 'close-keyword-detail'); // no mark-keyword-read
  const plan = keywordDetailPlan(detail);
  assert.equal(plan.ops[0].x, 10);
  assert.equal(plan.ops[0].w, 220);
});

test('category/grid back stack and up-from-first-list-row', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 2: [cat1[0], cat1[1]] });
  let menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', revision: 1 });
  ({ menu } = { menu: keywordKey(menu, -5).state }); // OK enters grid (count > 0)
  // Compatibility: keywordKey returns {state,effect}; re-drive explicitly.
  let m2 = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', revision: 1 });
  let out = keywordKey(m2, -5);
  assert.equal(out.state.focus, 'grid');
  // Up from whole-list indices 0..4 enters category focus (not page-up).
  out = keywordKey({ ...out.state, selectedIndex: 2 }, -1);
  assert.equal(out.state.focus, 'category');
  // Cancel in grid enters category focus; cancel there closes to overview.
  let g = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', revision: 1 });
  assert.equal(keywordKey(g, -16).state.focus, 'category');
  assert.equal(keywordKey(keywordKey(g, -16).state, -16).effect.type, 'close');
});

test('touch vs keyboard: category focus needs select, then OK-to-grid, then confirm', () => {
  // Native checkTouchPoint/ProcessTouchListPage at category focus: a
  // touch on a different cell only selects (stays category); touching
  // the already-selected cell sends OK and enters grid; a third touch
  // from grid focus confirms the detail.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  // 30 enabled ids -> 2 pages -> the display-only scrollbar is rendered.
  const st = statesWith(1, { 2: cat1.slice(0, 30) });
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'category', selectedIndex: 0, revision: 1 });
  assert.equal(menu.pageCount, 2);
  const plan = keywordMenuPlan(menu, { keywordStates: st, catalogs });
  const cellZone = plan.ops.find((op) => op.op === 'touch-zone' && op.action === 'select' && op.listIndex === 1);
  assert.ok(cellZone);
  const first = keywordTouch(menu, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(first.effect, null);
  assert.equal(first.state.focus, 'category'); // stays category, only selects
  assert.equal(first.state.selectedIndex, 1);
  const second = keywordTouch(first.state, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(second.effect, null);
  assert.equal(second.state.focus, 'grid'); // OK enters grid, no detail yet
  const third = keywordTouch(second.state, cellZone.x + 1, cellZone.y + 1, { keywordStates: st, catalogs });
  assert.equal(third.effect.type, 'open-keyword-detail');
  assert.equal(third.effect.markRead, true); // state2 entry marks on open
  // Normal owner renders a scrollbar but never wires dragging.
  assert.ok(plan.ops.some((op) => op.op === 'scrollbar-display-only'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 1), 'painted');
});

test('partial-row vertical navigation follows shiftRow, never modulo', () => {
  // 18 entries (4 rows, last row 15,16,17): down from 13 must reach 17;
  // plain modulo would wrap to 0. Native shiftRow@0x51850.
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 2: cat1.slice(0, 18) });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  assert.equal(ids.length, 18);
  let menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 13, enabledIds: ids, revision: 1 });
  menu = keywordKey(menu, 8).state; // down
  assert.equal(menu.selectedIndex, 17);
  menu = keywordKey(menu, 8).state; // down from last row wraps into content
  assert.ok(menu.selectedIndex >= 0 && menu.selectedIndex < 18);
  // Horizontal steps still wrap modulo N.
  menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 0, enabledIds: ids, revision: 1 });
  assert.equal(keywordKey(menu, 4).state.selectedIndex, 17);
  assert.equal(keywordKey(menu, 6).state.selectedIndex, 1);
});

test('grid icons: state1 child2, NEW marker only for state2, selected marker', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const st = statesWith(1, { 1: [cat1[5]], 2: [cat1[6]], 3: [cat1[7]] });
  const ids = buildKeywordEnabledIds(st, 1, catalogs);
  const menu = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: ids.indexOf(cat1[6]), enabledIds: ids, revision: 1 });
  const plan = keywordMenuPlan(menu, { keywordStates: st, catalogs });
  const bases = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && (op.y >= 138));
  assert.ok(bases.some((op) => op.child === 2)); // state1 base
  assert.ok(bases.some((op) => op.child === 1)); // selected state2/3
  const news = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC' && (op.child === 2 || op.child === 3));
  assert.equal(news.length, 1); // exactly the state2 cell
  assert.ok(plan.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 1));
});

test('ending detail is read-only, gated by packed bits, shares detail geometry', () => {
  const RTCM = JSON.parse(
    fs.readFileSync(new URL('./fixtures/native-rtcm.json', import.meta.url), 'utf8'),
  ).entries.map((e) => e.text);
  const endings = [0b00000010, 0, 0]; // only id 1 unlocked
  assert.equal(isEndingUnlocked(endings, 1), true);
  assert.equal(isEndingUnlocked(endings, 0), false);
  const open = createEndingDetail({ id: 1, endingsBytes: endings, catalogs, revision: 8 });
  assert.equal(open.unlocked, true);
  assert.equal(open.marksRead, false);
  assert.equal(open.frame.x, 10);
  assert.equal(open.body.x, 29);
  assert.equal(endingDetailKey(open, -5).effect.type, 'close-ending-detail');
  assert.equal(endingDetailTouch(open).effect.type, 'close-ending-detail');
  const locked = createEndingDetail({ id: 0, endingsBytes: endings, catalogs, revision: 8 });
  assert.equal(locked.unlocked, false);
  assert.equal(locked.title, null); // no leaked title; locked cell shows RTCM10
  const plan = endingDetailPlan(locked, RTCM);
  const lockedText = plan.ops.find((op) => op.op === 'text' && op.text === '미확인 엔딩');
  assert.ok(lockedText);
  assert.deepEqual([lockedText.x, lockedText.y], [120, 339]);
  const cell = endingCellPlan(0, false, true);
  assert.deepEqual([cell.x, cell.y], [65, 120]);
  assert.ok(cell.ops.some((op) => op.child === 2));
  assert.throws(() => isEndingUnlocked(endings, 18), RangeError); // padding bits never content
});
