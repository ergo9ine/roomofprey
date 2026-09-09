/**
 * Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
 * row 11 (the row map 16 registered before the timed segment), not to
 * row 12 (her death record).
 *
 * Native evidence: GameOver_initGame's second-cycle arm (0x3e384..0x3e398,
 * taken only when (s8)_cntClear > 0) runs mov r0,#0xc; mov r1,#1;
 * bl setSwitchChar and mov r0,#0x15; mov r1,#1; b setSwitchChar (rows 12
 * and 21 = 1), so the notebook lists her with the death page although she
 * is alive in the replayed scenes. The port restores row 11 instead
 * (state 1), keeping row 21 for 허강민.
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

function secondCycleSession(before) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 1, characterData });
  for (const [row, state] of before) setSwitchChar(session.game, row, state);
  session.applyGameOverRetryReset();
  return session;
}

test('Approved ROP1-B279 (S02-04): after the map-20 ceiling scene the retry restores row 11', () => {
  const session = secondCycleSession([[12, 2], [22, 2]]);
  assert.equal(getSwitchChar(session.game, 11), 1, 'row 11 active again');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 kept for 허강민');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B279 (S02-04): after the arming scene the retry restores row 11', () => {
  const session = secondCycleSession([[11, 2], [21, 2]]);
  assert.equal(getSwitchChar(session.game, 11), 1, 'row 11 active again');
  assert.equal(getSwitchChar(session.game, 12), 0, 'row 12 cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B279 (S02-04): the first cycle rolls back via B280, not B279', () => {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0, characterData });
  setSwitchChar(session.game, 12, 2);
  setSwitchChar(session.game, 22, 2);
  session.applyGameOverRetryReset();
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 restored by B280');
  assert.equal(getSwitchChar(session.game, 11), 0, 'row 11 not restored by B279 in the first cycle');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared by B280');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 restored by B280');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared by B280');
});
