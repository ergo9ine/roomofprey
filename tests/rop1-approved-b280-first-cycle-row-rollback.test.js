/**
 * Approved ROP1-B280 (S02-05): the first-cycle retry restores the character
 * rows that were active before the timed segment.
 *
 * Native evidence: GameOver_initGame (0x3e32c..0x3e33c) loads the signed
 * clear count and returns early when it is 0, so the only character writes
 * (0x3e384..0x3e39c) never run in the first cycle while event bits
 * 70..97/112/128, items 29..43, sprite motions of maps 17..20 and keywords
 * 37..44 are rolled back. After the arming scene (map 17 F14/F26/F27
 * o53(11,2)/o53(21,2)) or the map-20 ceiling scene (F21 o53(12,2)/o53(22,2))
 * the retry leaves the rows in state 2 although the player is back in map
 * 16 where both are alive. The port restores map 102 (정은영 row 10 state 1)
 * and map 103 (허강민 row 21 state 1) and clears the armed rows.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchChar, setSwitchChar } from '../src/game/state.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (id) => getProfileName(catalogs, id),
};

function firstCycleSession(before) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0, characterData });
  for (const [row, state] of before) setSwitchChar(session.game, row, state);
  session.applyGameOverRetryReset();
  return session;
}

test('Approved ROP1-B280 (S02-05): after the arming scene the retry restores rows 10 and 21', () => {
  const session = firstCycleSession([[10, 1], [11, 2], [21, 2]]);
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 active again');
  assert.equal(getSwitchChar(session.game, 11), 0, 'the separated row is cleared');
  assert.equal(getSwitchChar(session.game, 12), 0, 'row 12 cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B280 (S02-05): after the ceiling scene the retry restores rows 10 and 21', () => {
  const session = firstCycleSession([[10, 1], [12, 2], [22, 2]]);
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 active again');
  assert.equal(getSwitchChar(session.game, 11), 0, 'row 11 cleared');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});
