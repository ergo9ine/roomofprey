/**
 * Approved ROP1-B274 (S12-01): keyword list lower box masks a state-1 keyword.
 * Native evidence: KeywordMenu_drawBg 0x4caac selects the grid-focus bottom
 * text at 0x4ccb4..0x4ccc8 with `ldrsb r0,[r3,r1]; bl 0x4a854
 * KeywordData_getSubject` and no `bl 0x3b784 getSwitchKeyword` state test,
 * drawn white at (11,332) through GMenuFrame_drawDscBoxFrameText
 * 0x4cd3c..0x4cd64, while KeywordMenu_drawIcon (0x4c314..0x4c318,
 * 0x4c3c4) paints the locked '?' child 2 and KeywrodDscMenu_drawText
 * (0x4be90..0x4bea0, bl 0x3b784; 0x4bee0) replaces the page text with
 * getLinkedText(0,24). KeywordDscMenu_Render (0x4bf64..0x4bf70) redraws
 * KeywordMenu_drawBg underneath, so the lower box is the same site. The
 * port shows the shipped '미입수 키워드' (RTGM 20) in that box for a
 * state-1 keyword, for the list and the detail underlay.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogs, getKeywordSubject, getUiText } from '../src/resources/catalogs.js';
import { buildKeywordEnabledIds, createKeywordMenu, createKeywordDetail } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan, keywordDetailComposedPlan } from '../src/render/native-secondary-menu.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function menuFor({ states, category = 0, selectId }) {
  const keywordStates = new Array(81).fill(0);
  for (const [id, value] of Object.entries(states)) keywordStates[Number(id)] = value;
  const enabledIds = buildKeywordEnabledIds(keywordStates, category, catalogs);
  const selectedIndex = enabledIds.indexOf(selectId);
  assert.ok(selectedIndex >= 0, `keyword ${selectId} is listed`);
  const state = createKeywordMenu({ keywordStates, catalogs, category, focus: 'grid', selectedIndex });
  return { keywordStates, state };
}

function lowerBox(plan) {
  const ops = plan.ops.filter((op) => op.op === 'text' && op.x === 11 && op.y === 332);
  assert.equal(ops.length, 1, 'exactly one lower-box text');
  return ops[0];
}

test('Approved ROP1-B274 (S12-01): state-1 keyword shows RTGM 20 in the lower box, not its real subject', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  assert.notEqual(getKeywordSubject(catalogs, 12), getUiText(catalogs, 20));
  const plan = keywordMenuPlan(state, { packId: 1, keywordStates, catalogs });
  const box = lowerBox(plan);
  assert.equal(box.text, getUiText(catalogs, 20), 'lower box shows 미입수 키워드 for a state-1 keyword');
  assert.deepEqual(box.color, { r: 255, g: 255, b: 255 }, 'white like the native draw');
});

test('Approved ROP1-B274 (S12-01): the detail page lower box underlay is masked the same way', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  const detail = createKeywordDetail({ id: 12, keywordState: 1, catalogs, category: 0, listIndex: state.selectedIndex });
  const composed = keywordDetailComposedPlan(state, detail, { packId: 1, keywordStates, catalogs });
  assert.equal(lowerBox(composed).text, getUiText(catalogs, 20), 'detail underlay shows 미입수 키워드');
});

test('Approved ROP1-B274 (S12-01): state-2 and state-3 keywords keep their real subject', () => {
  const forState2 = menuFor({ states: { 12: 1, 13: 2, 10: 3 }, selectId: 13 });
  assert.equal(lowerBox(keywordMenuPlan(forState2.state, { packId: 1, keywordStates: forState2.keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 13), 'state-2 keyword still shows its subject');
  const forState3 = menuFor({ states: { 12: 1, 13: 2, 10: 3 }, selectId: 10 });
  assert.equal(lowerBox(keywordMenuPlan(forState3.state, { packId: 1, keywordStates: forState3.keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 10), 'state-3 keyword still shows its subject');
});

test('Approved ROP1-B274 (S12-01): packs 2-6 keep the shipped subject', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(lowerBox(keywordMenuPlan(state, { packId, keywordStates, catalogs })).text,
      getKeywordSubject(catalogs, 12), `pack ${packId} keeps the shipped subject`);
  }
});

test('Approved ROP1-B274 (S12-01): the marker sits on the lower-box site', () => {
  const src = readFileSync(new URL('../src/render/native-secondary-menu.js', import.meta.url), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B274 \(S12-01\):/);
});
