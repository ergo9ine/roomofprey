import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { findRecipe, combineItems } from '../src/game/player-actions.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function sessionWith(items) {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...items];
  return session;
}

// processItemMerge 0x4b4b0 reads candidates from the first item's mixCode only (0x4b4d0, 0x4b510).
// In the original APK, item 52 (driver) has mixCode 6 (combination 6: 48+52 -> 53),
// while item 55 (loose chip) has mixCode 7 (combination 7: 52+55 -> 56).
// In the APK, 55 then 52 succeeded, but 52 then 55 failed.
// Approved ROP1-B31 (S11-03) improves recipe lookup to search both items' candidate recipes,
// making combination order-independent.
test('S11-03 (ROP1-B31): findRecipe finds recipe 7 regardless of selection order between 52 and 55', () => {
  const forward = findRecipe(catalogs, 55, 52);
  assert.notEqual(forward, null);
  assert.equal(forward.mixId, 7);
  assert.equal(forward.result, 56);

  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): returned null because 52 only lists mixCode 6
  const reverse = findRecipe(catalogs, 52, 55);
  assert.notEqual(reverse, null);
  assert.equal(reverse.mixId, 7);
  assert.equal(reverse.result, 56);
});

test('S11-03 (ROP1-B31): combineItems production path combines 52 and 55 regardless of slot order', () => {
  // Order 1: slot 0 has 55, slot 1 has 52
  const session1 = sessionWith([55, 52]);
  const result1 = combineItems(session1, catalogs, 0, 1);
  assert.equal(result1.mixId, 7);
  assert.equal(result1.result, 56);
  assert.equal(session1.game.itemSlots[0], 56);

  // Order 2: slot 0 has 52, slot 1 has 55
  // Failed at base (73f521ea75325cc8fc42b581e2e0be4832d36652): threw 'combineItems: no native recipe for 52+55'
  const session2 = sessionWith([52, 55]);
  const result2 = combineItems(session2, catalogs, 0, 1);
  assert.equal(result2.mixId, 7);
  assert.equal(result2.result, 56);
  assert.equal(session2.game.itemSlots[0], 56);
});
