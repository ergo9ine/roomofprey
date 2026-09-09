import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { combineItems, recipesForItem } from '../src/game/player-actions.js';
import { getCombinationInput, getCombinationResult, getItemMixIdx, loadCatalogs } from '../src/resources/catalogs.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// ItemData_getMixIdx 0x4aa30 reads i/RDI0 byte +2 through CSV_getByte
// 0x4a8e0. The APK has 52 -> 6 and 55 -> 7; i/RDI2[6] is (48,52)->53
// and i/RDI2[7] is (52,55)->56. ItemData_getCountMixedNote 0x4a550 and
// ItemData_getMixedNoteIdx 0x4a56c each expose only that one recipe here.
test('S11-03: the shipped screwdriver and loose-chip rows list different recipes', () => {
  assert.deepEqual([getItemMixIdx(catalogs, 52), getItemMixIdx(catalogs, 55)], [6, 7]);
  assert.deepEqual(recipesForItem(catalogs, 52), [6]);
  assert.deepEqual(recipesForItem(catalogs, 55), [7]);
  const recipe = id => [getCombinationInput(catalogs, id, 0), getCombinationInput(catalogs, id, 1), getCombinationResult(catalogs, id)];
  assert.deepEqual(recipe(6), [48, 52, 53]);
  assert.deepEqual(recipe(7), [52, 55, 56]);
});

// processItemMerge 0x4b4b0 reads only the originally selected mix code
// at 0x4b4d0/0x4b510 and fails at 0x4b55c without searching the second
// item's list. Approved ROP1-B31 (S11-03) searches both lists. These
// valid catalog bags are synthetic.
test('S11-03: selecting loose chip first succeeds regardless of physical bag order', () => {
  for (const items of [[52, 55], [55, 52]]) {
    const session = sessionWith(items);
    const result = combineItems(session, catalogs, items.indexOf(55), items.indexOf(52));
    assert.equal(result.mixId, 7);
    assert.equal(result.result, 56);
    assert.deepEqual(result.consumed.map(input => input.type), [55, 52]);
    assert.deepEqual(session.game.itemSlots, [56]);
  }
});

test('S11-03 (ROP1-B31): selecting screwdriver first succeeds and consumes both inputs', () => {
  for (const items of [[52, 55], [55, 52]]) {
    const session = sessionWith(items);
    const result = combineItems(session, catalogs, items.indexOf(52), items.indexOf(55));
    assert.equal(result.mixId, 7);
    assert.equal(result.result, 56);
    assert.deepEqual(session.game.itemSlots, [56]);
  }
});
