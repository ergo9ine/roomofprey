import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GameSession} from '../src/game/vm.js';
import {getSwitchChar, setSwitchChar} from '../src/game/state.js';
import {loadCatalogs, getCharacterProfile, getProfileName} from '../src/resources/catalogs.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const characterData = {
  profileOfRow: row => getCharacterProfile(catalogs, row),
  profileName: profile => getProfileName(catalogs, profile),
};
const emptyMap = id => ({id, imageId: 0, doors: [],
  conditions: {chunks: [{id: 0, hex: ''}]},
  functions: {chunks: [{id: 0, hex: ''}]}, strings: {entries: []}});

function retry(clearCount) {
  const session = new GameSession({mapsJson: {maps: [emptyMap(19), emptyMap(16)]},
    spritesJson: {sprites: []}, imageDimensions: {0: {w: 275, h: 206}}, characterData, clearCount});
  session.loadMap(19);
  for (const [row, state] of [[0, 2], [10, 2], [12, 1], [19, 1], [20, 3], [21, 1], [22, 2], [24, 2]]) {
    setSwitchChar(session.game, row, state);
  }
  session.fireYieldAction({op: 18, id: 0});
  session.resolveGameOver();
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader.targetMapId, 16);
  session.tick();
  assert.equal(session.mapId, 16);
  return session;
}

test('second-cycle GO0 retry restores original profile rows and clears their other notes', () => {
  const session = retry(1);
  // Approved ROP1-B279 (S02-04): 정은영 restores to row 11; row 12 (death
  // record) clears with the other profile-4 notes.
  assert.equal(getSwitchChar(session.game, 11), 1);
  assert.equal(getSwitchChar(session.game, 12), 0);
  assert.equal(getSwitchChar(session.game, 21), 1);
  for (const row of [10, 19, 20, 22]) assert.equal(getSwitchChar(session.game, row), 0, `row ${row}`);
  assert.equal(getSwitchChar(session.game, 0), 2);
  assert.equal(getSwitchChar(session.game, 24), 2);
});

test('first-cycle GO0 retry preserves character notes', () => {
  const session = retry(0);
  // Approved ROP1-B280 (S02-05): the first-cycle retry restores the rows
  // that were active before the timed segment instead of preserving the
  // armed rows.
  const expected = [[0, 2], [10, 1], [12, 0], [19, 0], [20, 0], [21, 1], [22, 0], [24, 2]];
  for (const [row, state] of expected) {
    assert.equal(getSwitchChar(session.game, row), state, `row ${row}`);
  }
});
