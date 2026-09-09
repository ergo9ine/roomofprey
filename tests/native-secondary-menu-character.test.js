/** Native secondary character list/detail: row identity, red state, same-selection return. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import {
  buildCharacterRows,
  characterDetailKey,
  characterDetailTouch,
  characterListKey,
  characterListTouch,
  characterVisibleRows,
  createCharacterDetail,
  createCharacterList,
  createSourceSnapshot,
} from '../src/ui/native-secondary-menu.js';
import { characterDetailPlan, characterListPlan, createRecordingAdapter, paintPlan } from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', import.meta.url), 'utf8'),
).entries.map((e) => e.text);

function charStates() {
  // Rows 0,2 state1; row 3 state2 (red); row 5 state2; rest 0.
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

test('normal list includes state1+2 ascending, preserves row->profile identity', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  assert.deepEqual(rows.map((r) => r.row), [0, 2, 3, 5, 8, 9, 10]);
  // Exact row->profile mapping (profile directly indexes RDI4, never row id).
  for (const r of rows) assert.equal(r.profile, getCharacterProfile(catalogs, r.row));
  // Catalog vector: row 0 -> profile 1 (김주환), row 2 -> profile 2.
  assert.equal(rows[0].profile, 1);
  assert.equal(rows[0].name, getProfileName(catalogs, 1));
  assert.equal(rows[1].row, 2);
  assert.equal(rows[1].profile, 2);
  // Five per page: 7 rows -> 2 pages.
  const list = createCharacterList({ rows, selectedIndex: 0, revision: 7 });
  assert.equal(list.pageCount, 2);
  assert.equal(list.page, 0);
});

test('state2 stays visible/red but transfer filtering is not conflated here', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const red = rows.filter((r) => r.state === 2);
  assert.deepEqual(red.map((r) => r.row), [3, 5]);
  const plan = characterListPlan(createCharacterList({ rows, revision: 1 }));
  const redTexts = plan.ops.filter((op) => op.op === 'text' && op.color.r === 206 && op.color.g === 52);
  assert.ok(redTexts.length >= 2);
  const normalTexts = plan.ops.filter((op) => op.op === 'text' && op.color.r === 65);
  assert.ok(normalTexts.length >= 2);
  // Sex marker child uses sex+6 for state2 (call-site rule, not asset guess).
  const sexImages = plan.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  assert.ok(sexImages.some((op) => op.child >= 6));
});

test('keyboard moves one entry with page follow; touch selects then confirms', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  let state = createCharacterList({ rows, selectedIndex: 0, revision: 3 });
  ({ state } = characterListKey(state, -2)); // down
  assert.equal(state.selectedIndex, 1);
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  ({ state } = characterListKey(state, -2));
  assert.equal(state.selectedIndex, 5);
  assert.equal(state.page, 1); // page follows selection
  // Touch a different visible row selects only.
  const visible = characterVisibleRows(state);
  const other = visible.find((e) => e.listIndex !== state.selectedIndex);
  let out = characterListTouch(state, other.zone.x + 1, other.zone.y + 1);
  assert.equal(out.effect, null);
  assert.equal(out.state.selectedIndex, other.listIndex);
  // Touch the already-selected row confirms (no double-tap timer).
  out = characterListTouch(out.state, other.zone.x + 1, other.zone.y + 1);
  assert.equal(out.effect.type, 'open-character-detail');
  assert.equal(out.effect.row, other.row);
  // Keyboard OK opens the same detail for the selected catalog row.
  const kb = characterListKey(out.state, -5);
  assert.equal(kb.effect.type, 'open-character-detail');
  assert.equal(kb.effect.row, other.row);
});

test('detail carries portrait profileId-1, exact fields, row description; any-touch returns same selection', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 2, revision: 9 });
  const entry = rows[2]; // catalog row 3, state2
  const detail = createCharacterDetail({ row: entry.row, listIndex: 2, page: 0, catalogs, revision: 9 });
  assert.equal(detail.profile, entry.profile);
  assert.equal(detail.portraitIndex, entry.profile - 1);
  assert.equal(detail.dsc, entry.dsc); // selected RDI5 row description, not generic profile text
  assert.match(detail.sexText, /여자|남자/);
  const plan = characterDetailPlan(detail);
  const portrait = plan.ops.find((op) => op.op === 'image' && op.art === 'p/RMPF');
  assert.equal(portrait.child, entry.profile - 1);
  assert.deepEqual([portrait.x, portrait.y], [98, 153]);
  // Any-touch / OK / cancel all close to the SAME list selection.
  assert.equal(characterDetailTouch(detail).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -5).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -16).effect.listIndex, 2);
  assert.equal(characterDetailKey(detail, -1).effect, null); // other keys ignored
});

test('scrollbar halves step one entry past one page; one-page lists ignore them (Approved ROP1-B105)', () => {
  // Approved ROP1-B105 (S12-V01, round 9): the APK CharMenu_checkTouchPoint@0x2f604
  // calls CharMenu_getScrollBarY@0x2f66c + MainFrame_checkScrollBar(175,y,88)@0x2f67c
  // without CharMenu_drawBg's pageCount>1 guard (@0x2f8e0..0x2f8e8); the port guards
  // scrollbar touch halves with pageCount > 1 so single-page blank space stays inert.
  const rows = buildCharacterRows(charStates(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 5, revision: 1 });
  assert.equal(list.pageCount, 2);
  // Native halves at (175,117,88): point(175,110) is the top half -> up one.
  const up = characterListTouch(list, 175, 110);
  assert.equal(up.effect, null);
  assert.equal(up.state.selectedIndex, 4);
  const down = characterListTouch(up.state, 175, 200);
  assert.equal(down.state.selectedIndex, 5);
  // Single page (pageCount === 1): no scrollbar drawn, halves stay inert.
  const few = createCharacterList({ rows: rows.slice(0, 3), revision: 1 });
  assert.equal(few.pageCount, 1);
  assert.equal(characterListTouch(few, 175, 110).state, few);
  assert.equal(characterListTouch(few, 175, 110).effect, null);
  assert.equal(characterListTouch(few, 175, 200).state, few);
  assert.equal(characterListTouch(few, 175, 200).effect, null);
});

test('unavailable portrait stays explicit, never fabricated', () => {
  // Profile 11 (row with profileId 11 -> portrait index 10) exceeds 8 portraits.
  const detail = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, portraitCount: 8, revision: 1 });
  assert.equal(typeof detail.portraitAvailable, 'boolean');
  const missing = createCharacterDetail({ row: 0, listIndex: 0, page: 0, catalogs, portraitCount: 0, revision: 1 });
  assert.equal(missing.portraitAvailable, false);
  const plan = characterDetailPlan(missing);
  assert.ok(plan.ops.some((op) => op.op === 'missing-portrait'));
  assert.ok(!plan.ops.some((op) => op.op === 'image' && op.art === 'p/RMPF'));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 1), 'painted');
  assert.ok(adapter.calls.some((c) => c.pen === 'missing-portrait'));
});

test('stale revision never repaints a replaced owner', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const plan = characterListPlan(createCharacterList({ rows, revision: 4 }));
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, plan, 999), 'stale');
  assert.equal(adapter.calls.length, 0);
  assert.equal(paintPlan(adapter, plan, 4), 'painted');
  assert.ok(adapter.calls.length > 0);
});

test('immutable snapshot is frozen; model never writes live state', () => {
  const snap = createSourceSnapshot({
    charStates: charStates(), keywordStates: new Array(80).fill(0),
    options: [5, 0, 0, 3, 0], endings: [0, 0, 0], catalogs, rtcmTexts: RTCM, revision: 1,
  });
  assert.ok(Object.isFrozen(snap));
  assert.throws(() => { snap.options[0] = 0; }, TypeError);
});
