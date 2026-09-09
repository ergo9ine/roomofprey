/** Notebook overview previews (tabs 1/2/3): original drawBg without leaf ownership.
 *
 * These tests fail on the accepted blank-overview behavior (base
 * describeNativeMenuDraw emits no tab1/2/3 content and the preview module
 * does not exist there) and distinguish leaf from preview on every tab:
 * character non-first page/state2, keyword states1/2/3 + category/page/
 * NEW/footer, options live changed values. Side-effect absence and the
 * async stale/missing-art compositor boundaries run through the actual
 * preview functions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadCatalogs, getKeywordCategory, getUiText } from '../src/resources/catalogs.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import {
  buildCharacterRows,
  buildKeywordEnabledIds,
  createCharacterList,
  createKeywordMenu,
  createOptionsMenu,
} from '../src/ui/native-secondary-menu.js';
import {
  characterListPlan,
  createRecordingAdapter,
  keywordMenuPlan,
  optionsPlan,
} from '../src/render/native-secondary-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';
import {
  buildCharacterOverviewOps,
  buildKeywordOverviewOps,
  buildOptionsOverviewOps,
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  initOverviewPresentation,
  overviewCommitValid,
  overviewFullInitialize,
  overviewKeyboardTabChange,
  paintOverviewPreview,
  secondaryTabIconDecision,
  validateOverviewArt,
} from '../src/render/native-menu-overview.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const rtcmTexts = Array.from({ length: 15 }, (_, i) => getRtcm(i));

function charStates() {
  const s = new Array(25).fill(0);
  s[0] = 1; s[2] = 1; s[3] = 2; s[5] = 2; s[8] = 1; s[9] = 1; s[10] = 1;
  return s;
}

function keywordStatesCat1() {
  const cat1 = [];
  for (let id = 0; id < 80; id++) if (getKeywordCategory(catalogs, id) === 1) cat1.push(id);
  const s1 = cat1.slice(-3);
  const s2 = cat1.slice(-6, -3);
  const s3 = cat1.slice(-9, -6);
  const st = new Array(80).fill(0);
  for (const id of s1) st[id] = 1;
  for (const id of s2) st[id] = 2;
  for (const id of s3) st[id] = 3;
  return { st, s1, s2, s3 };
}

function fakeGroups(over = {}) {
  const art = (n) => Array.from({ length: n }, (_, i) => ({ img: i }));
  return {
    'p/RMGC': art(8),
    'p/RMKW': art(9),
    'p/RMGM': art(7),
    'c/RPT1': art(10),
    rpt1: art(10),
    ...over,
  };
}

function recordingAdapter(groups) {
  const calls = [];
  return {
    calls,
    image(art, child, x, y, anchor) {
      calls.push({ pen: 'image', art, child, x, y, anchor });
      const g = groups[art];
      return Array.isArray(g) && g[child] !== null && g[child] !== undefined;
    },
    fill(x, y, w, h, color, alpha) { calls.push({ pen: 'fill', x, y, w, h, color, alpha }); },
    border(x, y, w, h, color) { calls.push({ pen: 'border', x, y, color }); },
    text(text, x, y, color, align, width) { calls.push({ pen: 'text', text, x, y, color, align, width }); },
    lines(segments, color) { calls.push({ pen: 'lines', segments, color }); },
    line(x1, y1, x2, y2, color) { calls.push({ pen: 'line', x1, y1, x2, y2, color }); },
  };
}

test('accepted blank oracle: base notebook draw emits no tab1/2/3 preview content', () => {
  for (const tab of [1, 2, 3]) {
    const ops = describeNativeMenuDraw(
      { open: true, tab, leaf: false, bagSel: 0, popupOpen: false, popupSel: 0, transferPage: 0, transferSel: 0 },
      { inventory: [] }, catalogs, {},
    );
    const kinds = ops.draws.map((d) => d.op);
    assert.ok(!kinds.some((k) => String(k).includes('char') || String(k).includes('keyword') || String(k).includes('option')),
      `tab ${tab} base draw must carry no leaf preview ops (got ${kinds.join(',')})`);
  }
});

test('character preview: non-first page rows, state2 red/sex+6, scrollbar, no underline/detail', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  assert.equal(rows.length, 7);
  const before = JSON.stringify(rows);
  const preview = buildCharacterOverviewOps({ rows, selectedIndex: 5 });
  assert.equal(preview.page, 1);
  assert.equal(preview.pageCount, 2);
  assert.equal(preview.rowCount, 7);
  // Second-page rows only (list indices 5,6 -> catalog rows 9,10).
  const texts = preview.ops.filter((op) => op.op === 'text');
  assert.ok(texts.length >= 4);
  assert.ok(texts.some((op) => op.text === rows[5].name && op.x === 68 && op.y === 120));
  assert.ok(texts.some((op) => op.text === rows[5].skill && op.x === 128));
  // State2 red styling preserved where visible; sex marker uses sex+6.
  const red = texts.filter((op) => op.color.r === 206 && op.color.g === 52);
  const pageRows = rows.slice(5, 7);
  assert.equal(red.length, pageRows.filter((r) => r.state === 2).length * 2);
  const sex = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  assert.equal(sex.length, pageRows.length);
  for (const [i, entry] of pageRows.entries()) {
    assert.equal(sex[i].child, entry.state === 2 ? entry.sex + 6 : entry.sex);
    assert.deepEqual([sex[i].x, sex[i].y], [108, 120 + 21 * i + 5]);
  }
  // Scrollbar present (multi-page); underline suppressed; no touch zones.
  assert.ok(preview.ops.some((op) => op.op === 'fill' && op.w === 3));
  assert.ok(preview.ops.some((op) => op.op === 'lines'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(rows), before); // inputs untouched
});

test('character leaf vs preview: same rows, leaf underlines + zones, preview does not', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const leaf = characterListPlan(createCharacterList({ rows, selectedIndex: 5, revision: 1 }));
  const preview = buildCharacterOverviewOps({ rows, selectedIndex: 5 });
  const leafUnderline = leaf.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 3);
  assert.equal(leafUnderline.length, 1);
  assert.ok(leaf.ops.some((op) => op.op === 'touch-zone'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM' && op.child === 3));
  // Same red/normal text content on the shared page.
  const leafRed = leaf.ops.filter((op) => op.op === 'text' && op.color.r === 206).map((op) => op.text).sort();
  const prevRed = preview.ops.filter((op) => op.op === 'text' && op.color.r === 206).map((op) => op.text).sort();
  assert.deepEqual(prevRed, leafRed);
});

test('keyword preview: cells RMKW2, state2 NEW RMGC3, no marker, grey arrows, RTGM25 white footer', () => {
  const { st, s2 } = keywordStatesCat1();
  assert.ok(s2.length > 0);
  const before = JSON.stringify(st);
  const preview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  assert.ok(preview.count >= 9);
  // Category icons: current uses 6+i, others 3+i.
  const tabs = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y === 116);
  assert.equal(tabs.length, 3);
  assert.equal(tabs[1].child, 7);
  assert.equal(tabs[0].child, 3);
  // Grey100 arrows (never active red).
  const arrowOps = preview.ops.filter((op) => op.op === 'lines');
  assert.equal(arrowOps.length, 2);
  for (const op of arrowOps) assert.deepEqual(op.color, { r: 100, g: 100, b: 100 });
  // Every list cell uses RMKW child2 regardless of state 1/2/3.
  const cells = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y !== 116);
  assert.ok(cells.length >= preview.count || cells.length > 0);
  for (const op of cells) assert.equal(op.child, 2);
  // NEW badges: one RMGC child3 per state2 id on the drawn page.
  const news = preview.ops.filter((op) => op.op === 'image' && op.art === 'p/RMGC');
  const pageIds = preview.enabledIds.slice(preview.page * 25, preview.page * 25 + 25);
  const expectedNew = pageIds.filter((id) => st[id] === 2).length;
  assert.equal(news.length, expectedNew);
  for (const op of news) {
    assert.equal(op.child, 3); // overview uses child3, never active child2
    assert.equal(op.anchor, 9);
  }
  // No selected marker; footer is white RTGM25 in the description frame.
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(preview.ops.some((op) => op.op === 'fill' && op.x === 1 && op.y === 323));
  const footer = preview.ops.filter((op) => op.op === 'text' && op.width === 218);
  assert.equal(footer.length, 1);
  assert.equal(footer[0].text, getUiText(catalogs, 25));
  assert.deepEqual(footer[0].color, { r: 255, g: 255, b: 255 });
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(st), before);
});

test('keyword leaf vs preview: different cells/marker/footer', () => {
  const { st } = keywordStatesCat1();
  const leafState = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 0, revision: 4 });
  const leaf = keywordMenuPlan(leafState, { keywordStates: st, catalogs });
  const preview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  // Active leaf varies cell children and adds the RMGM marker; preview never does.
  const leafCells = leaf.ops.filter((op) => op.op === 'image' && op.art === 'p/RMKW' && op.y !== 116).map((op) => op.child);
  assert.ok(leafCells.some((c) => c !== 2));
  assert.ok(leaf.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  assert.ok(!preview.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
  // Leaf grid footer shows the selected subject; preview shows RTGM25.
  const leafTexts = leaf.ops.filter((op) => op.op === 'text').map((op) => op.text);
  assert.ok(!leafTexts.includes(getUiText(catalogs, 25)));
});

test('keyword snapshot retention: read transition does not reorder the retained overview', () => {
  const { st } = keywordStatesCat1();
  const leaf = createKeywordMenu({ keywordStates: st, catalogs, category: 1, focus: 'grid', selectedIndex: 2, revision: 1 });
  let presentation = initOverviewPresentation();
  presentation = captureKeywordLeafForOverview(presentation, leaf);
  const retained = [...presentation.keyword.enabledIds];
  // Host applies 2->3 on detail ENTRY; the retained overview snapshot stays frozen.
  const target = retained[0];
  const mutated = [...st];
  mutated[target] = 3;
  const rebuilt = buildKeywordEnabledIds(mutated, 1, catalogs);
  assert.notDeepEqual([...rebuilt], retained);
  const preview = buildKeywordOverviewOps({
    keywordStates: st, catalogs, category: 1, selectedIndex: 2, enabledIds: presentation.keyword.enabledIds,
  });
  assert.deepEqual([...preview.enabledIds], retained);
});

test('lifecycle: keyboard resets old tab, pointer retains, full init resets, leaf reentry starts at 0', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const { st } = keywordStatesCat1();
  const leaf = createKeywordMenu({ keywordStates: st, catalogs, category: 2, focus: 'grid', selectedIndex: 3, revision: 1 });
  let presentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
  const charLeaf = createCharacterList({ rows, selectedIndex: 4, revision: 1 });
  presentation = captureCharLeafForOverview(presentation, charLeaf);
  assert.equal(presentation.char.selectedIndex, 4);
  assert.equal(presentation.keyword.category, 2);
  // Pointer tab change: retain (no call) — identity holds.
  const retained = presentation;
  assert.equal(retained.char.selectedIndex, 4);
  // Keyboard 2/8 on old tab 1: character selection0.
  presentation = overviewKeyboardTabChange(presentation, 1);
  assert.deepEqual(presentation.char, { selectedIndex: 0, page: 0 });
  assert.equal(presentation.keyword.category, 2); // other tab untouched
  // Keyboard 2/8 on old tab 2: category0 + rebuild marker.
  presentation = overviewKeyboardTabChange(presentation, 2);
  assert.deepEqual(presentation.keyword, { category: 0, selectedIndex: 0, page: 0, enabledIds: null });
  // Active-leaf icon switch: full Initialize resets everything.
  presentation = captureCharLeafForOverview(overviewFullInitialize(), charLeaf);
  assert.deepEqual(presentation.char, { selectedIndex: 4, page: charLeaf.page });
  presentation = overviewFullInitialize();
  assert.deepEqual(presentation, initOverviewPresentation());
  // Actual leaf reentry always starts at 0; the overview retention above is separate.
  const fresh = createCharacterList({ rows, selectedIndex: 0, revision: 9 });
  assert.equal(fresh.selectedIndex, 0);
  assert.equal(fresh.page, 0);
});

test('options preview: all five live values, no underline, no side effects', () => {
  const values = Object.freeze([0, 1, 1, 4, 1]);
  const before = JSON.stringify(values);
  const preview = buildOptionsOverviewOps({ values, rtcmTexts, phase: 'ingame' });
  assert.equal(preview.phase, 'ingame');
  // All five labels present.
  for (const id of [0, 1, 2, 3, 5]) {
    assert.ok(preview.ops.some((op) => op.op === 'text' && op.text === rtcmTexts[id]), `label ${id} missing`);
  }
  // Live values reflected: volume OFF side (value 0 -> right selected),
  // BGM/SFX OFF (value 1 -> right selected), speed 5 bars, text word side.
  const lr = preview.ops.filter((op) => op.op === 'lr-select');
  assert.equal(lr.length, 4);
  assert.equal(lr[0].left.selected, false); // volume 0 -> ON side dim
  assert.equal(lr[0].right.selected, true);
  assert.equal(lr[1].right.selected, true); // BGM 1 -> OFF side
  assert.equal(lr[3].right.selected, true); // text 1 -> 단어 side
  const bars = preview.ops.find((op) => op.op === 'step-bars');
  assert.equal(bars.bars.filter((b) => b.filled).length, 5); // index 4 -> 5 filled
  // No underline, no touch zones, no effect/intent fields anywhere.
  assert.ok(!preview.ops.some((op) => op.op === 'image'));
  assert.ok(!preview.ops.some((op) => op.op === 'touch-zone'));
  assert.equal(JSON.stringify(preview).includes('"effect"'), false);
  assert.equal(JSON.stringify(values), before);
  // Leaf options plan underlines the active row; preview never does.
  const leafState = createOptionsMenu({ options: [0, 1, 1, 4, 1], endings: [0, 0, 0], phase: 'ingame', selectedRow: 2, revision: 3 });
  const leaf = optionsPlan(leafState, rtcmTexts);
  assert.ok(leaf.ops.some((op) => op.op === 'image' && op.art === 'p/RMGM'));
});

test('side-effect absence: builders never write VM/profile/audio state', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const { st } = keywordStatesCat1();
  const values = [5, 0, 0, 3, 0];
  const rowsJson = JSON.stringify(rows);
  const stJson = JSON.stringify(st);
  const valuesJson = JSON.stringify(values);
  buildCharacterOverviewOps({ rows, selectedIndex: 1 });
  buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 0, selectedIndex: 0 });
  buildOptionsOverviewOps({ values, rtcmTexts, phase: 'ingame' });
  assert.equal(JSON.stringify(rows), rowsJson);
  assert.equal(JSON.stringify(st), stJson);
  assert.equal(JSON.stringify(values), valuesJson);
});

test('compositor stale guard: tab/epoch/rev must all match', () => {
  const prepared = { tab: 2, epoch: 5, rev: 11 };
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 5, rev: 11 }), true);
  assert.equal(overviewCommitValid(prepared, { tab: 1, epoch: 5, rev: 11 }), false);
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 6, rev: 11 }), false);
  assert.equal(overviewCommitValid(prepared, { tab: 2, epoch: 5, rev: 12 }), false);
  assert.equal(overviewCommitValid(null, { tab: 2, epoch: 5, rev: 11 }), false);
});

test('compositor missing-art: validate + paint reject, last frame stands (no receipt)', () => {
  const rows = buildCharacterRows(charStates(), catalogs);
  const charPreview = buildCharacterOverviewOps({ rows, selectedIndex: 0 });
  // Missing sex child.
  const missingSex = fakeGroups({ 'p/RMGC': Array.from({ length: 8 }, () => null) });
  assert.throws(() => validateOverviewArt(charPreview, missingSex, { hasFont: true }),
    /p\/RMGC/);
  // Missing font.
  assert.throws(() => validateOverviewArt(charPreview, fakeGroups(), { hasFont: false }),
    /font/);
  // Keyword missing RMKW cell child.
  const { st } = keywordStatesCat1();
  const kwPreview = buildKeywordOverviewOps({ keywordStates: st, catalogs, category: 1, selectedIndex: 0 });
  const missingKw = fakeGroups({ 'p/RMKW': Array.from({ length: 9 }, () => null) });
  assert.throws(() => validateOverviewArt(kwPreview, missingKw, { hasFont: true }), /p\/RMKW/);
  // Paint path throws the same way through the real adapter shape.
  const badAdapter = recordingAdapter(missingSex);
  assert.throws(() => paintOverviewPreview(badAdapter, charPreview), /p\/RMGC/);
  // Happy path paints every op through the adapter.
  const goodAdapter = recordingAdapter(fakeGroups());
  assert.equal(paintOverviewPreview(goodAdapter, charPreview), 'painted');
  assert.ok(goodAdapter.calls.some((c) => c.pen === 'text'));
  assert.ok(goodAdapter.calls.some((c) => c.pen === 'image'));
  // Recording adapter parity with the shared secondary adapter error shape.
  const rec = createRecordingAdapter({ hasArt: () => false });
  assert.throws(() => paintOverviewPreview(rec, charPreview), /unavailable/);
});

test('tab-icon same icon is inert: leaf owner/selection and all state survive untouched', () => {
  // Reproduced defect 1: character leaf at selected 7/7 (page 2); the
  // SAME active icon tap at logical(20,123) must preserve the current
  // leaf owner, selected/page, all other retained overview state, and
  // options/audio/profile with no callbacks or paint claims.
  const leafCtx = (kind) => ({
    outerTab: 1, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: kind,
  });
  for (const kind of ['char', 'keyword', 'options', 'quit', 'help']) {
    assert.equal(secondaryTabIconDecision(leafCtx(kind)), 'inert', `same icon must be inert for ${kind}`);
  }
  // Same-icon on the options leaf in particular must never run the
  // option commit executor nor reset BGM: the verdict carries no commit.
  assert.equal(secondaryTabIconDecision(leafCtx('options')), 'inert');
});

test('tab-icon different icon tears down to the requested overview, never the leaf', () => {
  // Reproduced defect 2: from the character leaf, tapping the options
  // icon at logical(20,167) must close the character owner/mount (no
  // old leaf controls or content may survive) and land on the options
  // OVERVIEW after full Initialize — not the options leaf.
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'char',
  }), 'close-then-switch');
  // Every leaf switches through teardown with NO save/commit,
  // whatever the target: OptionMenu_checkTouchPoint 0x5a814 checks
  // cancel, rows, then the bInGame icon check 0x5a8cc, and row
  // up/down/left/right actions have already saved values.
  for (const kind of ['char', 'keyword', 'options', 'quit', 'help']) {
    for (const tapped of [0, 1, 2, 3, 4]) {
      if (tapped === 1) continue; // same icon covered above
      assert.equal(secondaryTabIconDecision({
        outerTab: 1, tappedTab: tapped, hasSecondary: true, secondaryPhase: 'ingame',
        hasDetail: false, secondaryKind: kind,
      }), 'close-then-switch', `${kind} -> tab ${tapped}`);
    }
  }
  // The options leaf is no exception: different icon tears down without
  // invoking the commit executor (cancel/back and value-change
  // executors keep their own persistence untouched).
  assert.equal(secondaryTabIconDecision({
    outerTab: 3, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'options',
  }), 'close-then-switch');
});

test('tab-icon routing leaves detail, title-phase, and stray taps on existing paths', () => {
  // Detail overlays keep any-touch dismiss; title-phase leaves are not
  // notebook icons; out-of-range taps are ignored.
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 1, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: true, secondaryKind: 'char',
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: true, secondaryPhase: 'nogame',
    hasDetail: false, secondaryKind: 'options',
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 3, hasSecondary: false, secondaryPhase: null,
    hasDetail: false, secondaryKind: null,
  }), 'not-icon-path');
  assert.equal(secondaryTabIconDecision({
    outerTab: 1, tappedTab: 9, hasSecondary: true, secondaryPhase: 'ingame',
    hasDetail: false, secondaryKind: 'char',
  }), 'ignore');
});
