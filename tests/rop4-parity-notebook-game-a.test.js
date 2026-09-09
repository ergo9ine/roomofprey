/** Pack-4 native-parity pins - the GameData routines of the Keyword / ProfileBase / CollectDetail frames (src/game/rop4/notebook-a4.js): the shipped
 *  keyword list / count readers and the keyword / profile bank writers run under Unicorn on seeded banks in both modes
 *  (tools/rop-audit/rop4-notebook-a-game-cpu.py -> tests/fixtures/rop4-parity-notebook-a/game-vectors.json). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { contentBundle } from './helpers/rop4-notebook-a-host.js';
import { createCollectGame } from '../src/game/rop4/collect4.js';
import { installNotebookA } from '../src/game/rop4/notebook-a4.js';
import { createCsvRowsA } from '../src/game/rop4/csvrows4-a.js';
import { emptyCommonLanes4 } from '../src/game/rop4/common4.js';

const vec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a', 'game-vectors.json'), 'utf8'));
const unhex = (h) => Array.from(Buffer.from(h, 'hex'));
const rows = createCsvRowsA(contentBundle());

function makeGame(bankHex, mode) {
  const lanes = emptyCommonLanes4();
  if (bankHex) lanes.keyword = unhex(bankHex);
  const game = createCollectGame({ lanes, inGame: () => mode !== 0 });
  installNotebookA(game, { rows, inGame: () => mode !== 0 });
  return game;
}

const listOf = (game, n) => Array.from({ length: Math.max(n, 0) }, (_, i) => game.keywordIdAt(i));

test('keyword list / count readers equal the shipped ones (28 seeded banks x 2 modes x 6 tabs)', () => {
  assert.equal(vec.reads.length, 28);
  for (const [k, rec] of vec.reads.entries()) {
    const game = makeGame(rec.bank, rec.mode);
    for (const [tabKey, want] of Object.entries(rec.tabs)) {
      const tab = Number(tabKey);
      const where = `vector ${k} mode ${rec.mode} tab ${tab}`;
      game.gd.kwList.fill(0);
      const ne = game.countEnableKeywordType(tab);
      assert.deepEqual([ne, listOf(game, ne)], want.enable, `${where}: GetCountEnableKeywordType`);
      game.gd.kwList.fill(0);
      const na = game.countAllKeywordType(tab);
      assert.deepEqual([na, listOf(game, na)], want.all, `${where}: GetCountAllKeywordType`);
      assert.equal(game.countOpenKeywordType(tab), want.open, `${where}: GetCountOpenKeywordType`);
    }
    assert.equal(game.countAllOpenKeyword(), rec.allOpen, `vector ${k}: GetCountAllOpenKeyword`);
    for (const [[start, type, sw], n, list] of rec.kwType) {
      game.gd.kwList.fill(0);
      const got = game.getKeywordType(start, type, sw);
      assert.deepEqual([got, listOf(game, got)], [n, list], `vector ${k} mode ${rec.mode}: GetKeywordType(${start}, ${type}, ${sw})`);
    }
  }
});

test('SetSwitchKeyword / SetSwitchProfile write the shipped 2-bit cells (guards and unmasked values included)', () => {
  assert.equal(vec.writes.length, 3);
  for (const w of vec.writes) {
    const game = makeGame(null, 0);
    for (const [id, v] of w.ops) (w.kind === 'keyword' ? game.setSwitchKeyword(id, v) : game.setSwitchProfile(id, v));
    const lanes = game.lanes[w.kind === 'keyword' ? 'keyword' : 'profile'];
    const width = w.kind === 'keyword' ? 0x33 : 0x17;
    assert.equal(Buffer.from(Array.from({ length: width }, (_, i) => lanes[i] ?? 0)).toString('hex'), w.after, `${w.kind} writes ${JSON.stringify(w.ops)}`);
  }
});
