/** Pack-4 native-parity pins - the GameData costume readers / writers behind the costume frames and the sprite loaders
 *  (GetCostume @0x9110c incl. the b != 0 branches, GetHaveCostume @0x9136c, SetHaveCostume @0x912c4, ChangeEventCostume @0x91040):
 *  seeded GameData called directly under Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py `gd-*` ->
 *  tests/fixtures/rop4-parity-notebook-c/gd-*.json) replayed against src/game/rop4/collect4.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { createCollectGame } from '../src/game/rop4/collect4.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));

test('GetCostume(b, c, k): every seeded vector (b 0 / 1, mode flags, event switch 107) equals the native result', () => {
  const doc = load('gd-getcostume.json');
  assert.ok(doc.vectors.length > 5000);
  let bad = 0;
  const first = [];
  for (const [b, c, k, flag, sw107, equip, event, want] of doc.vectors) {
    const g = createCollectGame();
    for (let i = 0; i < 4; i += 1) { g.gd.equip[c * 4 + i] = equip[i]; g.gd.eventCostume[c * 4 + i] = event[i]; }
    g.gd.eventCostumeFlag[c] = flag;
    g.gd.eventBits[107 >> 3] = sw107 ? 1 << (107 & 7) : 0;
    const got = g.getCostume(b, c, k);
    if (got !== want) { bad += 1; if (first.length < 4) first.push({ b, c, k, flag, sw107, equip, event, got, want }); }
  }
  assert.deepEqual(first, []);
  assert.equal(bad, 0);
});

test('GetHaveCostume bit addressing (c * 30 + set * 6 + part, LSB first) and SetHaveCostume bulk / single stores', () => {
  const doc = load('gd-have.json');
  for (const v of doc.gets) {
    const g = createCollectGame();
    v.have.forEach((x, i) => { g.gd.have[i] = x; });
    assert.equal(g.getHaveCostume(v.c, v.set, v.part), v.want, JSON.stringify([v.c, v.set, v.part]));
  }
  for (const v of doc.sets) {
    const g = createCollectGame();
    v.have.forEach((x, i) => { g.gd.have[i] = x; });
    g.setHaveCostume(v.c, v.set, v.part, v.v);
    assert.deepEqual(g.gd.have.slice(0, 35), v.after, JSON.stringify([v.c, v.set, v.part, v.v]));
  }
});

test('ChangeEventCostume: mode byte gd+0x187f+c and the event triple (d, b, a) -> parts 1..3; mode 1 copies the equipped parts', () => {
  const doc = load('gd-eventcostume.json');
  for (const v of doc.vectors) {
    const g = createCollectGame();
    v.equip.forEach((x, i) => { g.gd.equip[i] = x; });
    v.event.forEach((x, i) => { g.gd.eventCostume[i] = x; });
    v.flags.forEach((x, i) => { g.gd.eventCostumeFlag[i] = x; });
    g.changeEventCostume(v.c, v.mode, v.a, v.b, v.d);
    assert.deepEqual(g.gd.eventCostume.slice(0, 36), v.eventAfter, JSON.stringify([v.c, v.mode, v.a, v.b, v.d]));
    assert.deepEqual(g.gd.eventCostumeFlag.slice(0, 9), v.flagsAfter);
  }
});

test('the collect game over a VM session reads and writes the session banks (equip, event, mode bytes, unlock bits, event switch 107)', async () => {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  const session = new RoP4GameSession({
    maps: [{ id: 316, imageId: 0, doors: [], functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '11' }] }, conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] }, strings: { count: 0, entries: [] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(316);
  const game = createCollectGame({ vm: () => session.game });
  game.setUserCostume(2, 1, 3);
  assert.equal(session.game.costumeEquip4[9], 3, 'the equip bank is the session lane');
  game.setHaveCostume(1, 2, 3, 1);
  assert.equal(game.getHaveCostume(1, 2, 3), 1);
  assert.equal(session.game.costumeHave4.some((b) => b !== 0), true);
  game.changeEventCostume(0, 2, 5, 5, 5);
  assert.equal(session.costume4(3, 0), 5, 'the event frame reads what the page-side writer banked');
  session.game.eventBytes = new Array(0xa3).fill(0);
  session.game.eventBytes[107 >> 3] |= 1 << (107 & 7);
  assert.equal(game.getSwitchEvent(107), 1, 'the event switch bank is the session lane');
  assert.equal(game.getCostume(true, 0, 3), session.costume4(3, 0));
});
