import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createKeywordMenu, keywordKey } from '../src/ui/native-secondary-menu.js';
import { initOverviewPresentation, captureKeywordLeafForOverview,
  buildKeywordOverviewOps } from '../src/render/native-menu-overview.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const env = { ...process.env };
delete env.PYTHONPATH;
const native = JSON.parse(execFileSync(process.execPath,
  ['scripts/run-python.mjs', 'tests/helpers/s12-native-keyword-overview.py'],
  { cwd: root, env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
const opening = Array(80).fill(0);
for (const id of [0, 1, 2, 79]) opening[id] = 2;

test('S12-R3-03 APK defers raw-category rebuild through CLR to overview drawBg', () => {
  // KeyPressedInTab 0x4c870..0x4c8a4 writes only raw type; CLR 0x4c8d0
  // returns to GMenu. drawBg 0x4cb0c -> 0x4cdc4..0x4cdd0 calls init(0).
  const { before, pending, rendered, repeated } = native.opening;
  assert.deepEqual(before.enabledIds, [79, 2]);
  assert.equal(pending.rawCategory, 0);
  assert.deepEqual(pending.enabledIds, before.enabledIds);
  assert.equal(pending.selectedIndex, 1);
  assert.equal(rendered.rawCategory, 10);
  assert.deepEqual(rendered.enabledIds, []);
  assert.equal(rendered.selectedIndex, 0);
  assert.equal(rendered.page, 0);
  // getKeywordType 0x3c150..0x3c15c overwrites only the enabled prefix.
  assert.deepEqual(rendered.enabledSlots, before.enabledSlots);
  assert.deepEqual(repeated, rendered);
});

for (const [name, keywordStates, category, selectedIndex, keys] of [
  ['opening', opening, 2, 1, [-4, -16]],
  ['nonempty', Array(80).fill(2), 1, 31, [-4, -4, -16]],
  ['wrapped', Array(80).fill(2), 1, 31, [-4, -4, -4, -16]],
]) {
  test(`Approved ROP1-B125 (S12-01) ${name}: closing handoff applies category rebuild immediately`, () => {
    // Approved ROP1-B125 (S12-01, round 14): keyboard category change normalizes immediately,
    // so CLR passes an already-normalized category into overview.
    const context = { catalogs, keywordStates, packId: 1 };
    let leaf = createKeywordMenu({ ...context, category, selectedIndex,
      enabledSlots: Array(81).fill(77) });
    assert.deepEqual(leaf.enabledIds, native[name].before.enabledIds);
    for (const key of keys) leaf = keywordKey(leaf, key, context).state;
    const presentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
    assert.equal(presentation.keyword.pendingCategory, undefined);
    assert.deepEqual(presentation.keyword.enabledIds, native[name].rendered.enabledIds);
    assert.deepEqual(leaf.enabledSlots, native[name].rendered.enabledSlots);
    assert.equal(presentation.keyword.selectedIndex, 0);
    const preview = buildKeywordOverviewOps({ ...context, ...presentation.keyword });
    const expected = native[name].rendered;
    assert.deepEqual(preview.enabledIds, expected.enabledIds);
    assert.equal(preview.selectedIndex, expected.selectedIndex);
    assert.equal(preview.page, expected.page);
    assert.equal(preview.renderState, undefined);
    assert.equal(preview.ops.filter(op => op.art === 'p/RMKW' && op.child === 2).length,
      Math.min(25, expected.count));
    const committed = captureKeywordLeafForOverview(presentation, preview.renderState ?? presentation.keyword);
    const changed = [...keywordStates];
    if (expected.count) changed[expected.enabledIds[0]] = 3;
    else changed[5] = 2;
    const next = buildKeywordOverviewOps({ catalogs, keywordStates: changed, ...committed.keyword });
    assert.deepEqual(next.enabledIds, expected.enabledIds, 'normalized category retains the rendered snapshot');
    assert.equal(next.renderState, undefined, 'the rebuild is consumed exactly once');
  });
}

test('S12-R3-03 an already drawn category retains its IDs and selection through CLR', () => {
  // drawBg 0x4cb10 skips init for normalized type12; no pending change.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  const leaf = createKeywordMenu({ ...context, category: 2, selectedIndex: 7 });
  const closing = keywordKey(leaf, -16, context);
  const presentation = captureKeywordLeafForOverview(initOverviewPresentation(), closing.state);
  keywordStates[79] = 3;
  const preview = buildKeywordOverviewOps({ ...context, ...presentation.keyword });
  assert.deepEqual(preview.enabledIds, native.retained.repeated.enabledIds);
  assert.equal(preview.selectedIndex, native.retained.repeated.selectedIndex);
  assert.equal(preview.renderState, undefined);
});
