/** Finite B1–B4 source-faithfulness regression (native secondary audit fix). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordCategory, getKeywordDsc } from '../src/resources/catalogs.js';
import {
  advanceOwner,
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterList,
  createKeywordDetail,
  createKeywordMenu,
  createMenuOwner,
  createOptionsMenu,
  characterListKey,
  nativeTextWidth,
  restampState,
} from '../src/ui/native-secondary-menu.js';
import {
  createRecordingAdapter,
  keywordDetailComposedPlan,
  keywordDetailPlan,
  keywordMenuPlan,
  optionsPlan,
  paintPlan,
} from '../src/render/native-secondary-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const RTCM = JSON.parse(
  fs.readFileSync(new URL('./fixtures/native-rtcm.json', import.meta.url), 'utf8'),
).entries.map((e) => e.text);

function charFixture() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2;
  return s;
}

// B1: browser ArrowLeft/semantic left (app code 4) must close to overview.
test('B1 character Left alias 4 closes to overview like native -3', () => {
  const rows = buildCharacterRows(charFixture(), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 0, revision: 1 });
  const viaNative = characterListKey(list, -3);
  const viaAscii = characterListKey(list, 4);
  assert.equal(viaNative.effect.type, 'close');
  assert.equal(viaNative.effect.reason, 'notebook-overview');
  assert.equal(viaAscii.effect.type, 'close');
  assert.equal(viaAscii.effect.reason, 'notebook-overview');
  // Cancel stays distinct; other keys intact.
  assert.equal(characterListKey(list, -16).effect.reason, 'cancel');
  assert.equal(characterListKey(list, -2).effect, null);
  assert.equal(characterListKey(list, -5).effect.type, 'open-character-detail');
  assert.equal(characterListKey(list, 6).effect, null);
  assert.equal(characterListKey(list, -4).effect, null);
});

// B2 missing state1: retained grid/footer behind detail, current owner.
test('B2 missing detail composes retained grid, footer and exclusive input', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const target = cat1[5];
  const st = new Array(80).fill(0);
  st[target] = 1;
  st[cat1[6]] = 1;
  const owner = createMenuOwner('b2-missing');
  let leaf = restampState(createKeywordMenu({
    keywordStates: st, catalogs, category: 1, focus: 'grid',
    selectedIndex: 0,
  }), owner);
  advanceOwner(owner);
  leaf = restampState(leaf, owner);
  const detail = (() => {
    const d = restampState(createKeywordDetail({
      id: target, keywordState: 1, catalogs, category: 1, listIndex: 0,
    }), owner);
    advanceOwner(owner);
    return restampState(d, owner);
  })();
  const ctx = { keywordStates: [...st], catalogs };
  const composed = keywordDetailComposedPlan(leaf, detail, ctx);
  // Background retained: category art, scrollbar metadata when present,
  // lower frame + selected subject, then upper overlay + final cancel.
  assert.ok(composed.ops.some((op) => op.op === 'image' && op.art === 'p/RMKW'));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323 && op.w === 238 && op.h === 57));
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.x === 11 && op.y === 332));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 10 && op.y === 10 && op.w === 220 && op.h === 304));
  assert.equal(detail.missing, true);
  assert.equal(detail.marksRead, false);
  assert.equal(detail.text, catalogs.rtgm.entries[24].text);
  // Single detail input owner: full-screen dismiss + cancel zone only.
  const zones = composed.ops.filter((op) => op.op === 'touch-zone');
  assert.ok(zones.some((op) => op.action === 'detail-any-touch'));
  assert.ok(!zones.some((op) => op.action === 'select' || op.action === 'confirm'));
  // Current-owner coherence: composed is live, stale leaf plan is not.
  assert.equal(paintPlan(createRecordingAdapter(), composed, owner), 'painted');
  const staleLeafPlan = keywordMenuPlan(leaf, ctx);
  assert.equal(paintPlan(createRecordingAdapter(), staleLeafPlan, owner), 'stale');
  // Old detail-only plan is incomplete (negative control).
  const alone = keywordDetailPlan(detail);
  assert.ok(!alone.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  assert.ok(!alone.ops.some((op) => op.op === 'image' && op.art === 'p/RMKW'));
});

// B2 acquired 2->3: one host mutation, frozen order, no second mutation.
test('B2 acquired detail preserves order/selection with one 2->3 mutation', () => {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const target = cat1[20];
  const other = cat1[10];
  const low = cat1[0];
  const before = new Array(80).fill(0);
  before[low] = 1; before[target] = 2; before[other] = 2;
  const leafIds = buildKeywordEnabledIds(before, 1, catalogs);
  const owner = createMenuOwner('b2-acquired');
  let leaf = restampState(createKeywordMenu({
    keywordStates: before, catalogs, category: 1, focus: 'grid',
    selectedIndex: leafIds.indexOf(target), enabledIds: leafIds,
  }), owner);
  advanceOwner(owner);
  leaf = restampState(leaf, owner);
  // Host applies 2->3 once before drawing.
  const after = [...before];
  after[target] = 3;
  const detail = (() => {
    const d = restampState(createKeywordDetail({
      id: target, keywordState: 2, catalogs, category: 1, listIndex: leaf.selectedIndex,
    }), owner);
    advanceOwner(owner);
    return restampState(d, owner);
  })();
  assert.equal(detail.marksRead, true);
  assert.equal(detail.missing, false);
  const composed = keywordDetailComposedPlan(leaf, detail, { keywordStates: after, catalogs });
  assert.deepEqual([...leaf.enabledIds], [...leafIds]);
  assert.equal(leaf.selectedIndex, leafIds.indexOf(target));
  assert.ok(composed.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.text === catalogs.groups['6'].rows[target].subject));
  // Review round 2 (S20-03): B2 target is keyword 50 (cat1[20]); pin the exact
  // ROP1-B364 delta (몇달간->몇 달간) instead of deriving it from the getter.
  assert.equal(target, 50, 'B2 target is keyword 50');
  assert.ok(composed.ops.some((op) => op.op === 'text' && op.text === '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.'));
  assert.equal(paintPlan(createRecordingAdapter(), composed, owner), 'painted');
  // Closing keeps the exact frozen list without reorder.
  advanceOwner(owner);
  const closed = restampState(leaf, owner);
  assert.deepEqual([...closed.enabledIds], [...leafIds]);
  assert.equal(closed.selectedIndex, leaf.selectedIndex);
});

// B3: active help suppresses overview, uses RMNT5 + leaf marker2.
test('B3 active help keeps outer tab chrome without Quit rows', () => {
  const overview = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {});
  assert.equal(overview.draws.filter((d) => d.op === 'quit-row').length, 4);
  assert.equal(overview.draws.find((d) => d.op === 'tab-marker').child, 0);
  assert.equal(overview.draws.find((d) => d.op === 'tab-title').child, 4);
  assert.equal(overview.draws.filter((d) => d.op === 'tab-icon').length, 5);

  const help = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {
    activeSecondary: { kind: 'help' },
  });
  assert.equal(help.draws.filter((d) => d.op === 'quit-row').length, 0);
  assert.equal(help.draws.filter((d) => d.op === 'slot').length, 0);
  assert.equal(help.draws.find((d) => d.op === 'tab-marker').child, 2);
  assert.deepEqual(
    [help.draws.find((d) => d.op === 'tab-marker').x, help.draws.find((d) => d.op === 'tab-marker').y],
    [17, 97 + 22 * 4],
  );
  assert.equal(help.draws.find((d) => d.op === 'tab-title').child, 5);
  assert.equal(help.draws.filter((d) => d.op === 'tab-icon').length, 5);
  assert.ok(help.draws.some((d) => d.op === 'tab-icon' && d.child === 9));
  // Logical menu state untouched: caller still passes tab4/leaf false.
  assert.equal(help.tab, 4);
  assert.equal(help.leaf, false);

  const other = describeNativeMenuDraw({ open: true, tab: 4, leaf: false }, { inventory: [] }, null, {
    activeSecondary: { kind: 'char' },
  });
  assert.equal(other.draws.find((d) => d.op === 'tab-title').child, 4);
  assert.equal(other.draws.find((d) => d.op === 'tab-marker').child, 2);
  assert.equal(other.draws.filter((d) => d.op === 'quit-row').length, 0);

  // Help base requires RMNT child5; overview needs only child4.
  const baseAssets = {
    noteImages: [{}, {}], noteParts: new Array(81).fill({}),
    rmni: new Array(10).fill({}), rmnt: new Array(5).fill({}),
    rmgm: new Array(7).fill({}), rmi: [], rmgc: [], rpt1: new Array(10).fill({}),
  };
  assert.doesNotThrow(() => validateNativeMenuAssets(overview, baseAssets));
  assert.throws(() => validateNativeMenuAssets(help, baseAssets), /native menu art unavailable/);
  assert.doesNotThrow(() => validateNativeMenuAssets(help, { ...baseAssets, rmnt: new Array(6).fill({}) }));
});

// B4: exact native widths and game/title coordinates.
test('B4 exact option widths place game/title rows on native pixels', () => {
  // HF_GetWidth2 initial1 proof: nonempty plain widths start at 1.
  assert.equal(nativeTextWidth('ON'), 15);
  assert.equal(nativeTextWidth('기본'), 23);
  assert.equal(nativeTextWidth('/'), 8);
  assert.equal(nativeTextWidth(''), 0);
  const ingame = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', revision: 1 });
  const prow = optionsPlan(ingame, RTCM).ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual([prow[0].left.x, prow[0].slash.x, prow[0].right.x], [117, 137, 150]);
  assert.equal(prow[3].left.x, 109);
  const nogame = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 1 });
  const nrow = optionsPlan(nogame, RTCM).ops.filter((op) => op.op === 'lr-select');
  assert.deepEqual([nrow[0].left.x, nrow[0].slash.x, nrow[0].right.x], [120, 140, 153]);
  assert.equal(nrow[3].left.x, 112);
  // Wrong 0-based accumulator coordinates must not match (negative control).
  assert.notDeepEqual([prow[0].left.x, prow[0].right.x], [118, 149]);
});
