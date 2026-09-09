/**
 * Approved ROP1-B169 (S02-03): Map 19 (3층 / 거울의방) event 6 (bathroom
 * mirror) — after the steam minigame sets switch 80 = 1, the APK's sub[1] is
 * `f3 50 ff ff 10` (COND 11(80) -> fn 16) without f8 01 (COND 6(1)). It
 * catches every non-memo item use and plays the three-page dirty-mirror
 * examine monologue instead of the wrong-item chunk 7.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_19 condition chunk 6 (payload 0x4677b, chunk
 * @ 0x4688f, byte-equal to public/assets/maps.json) puts sub[1] above the
 * hairdryer branches sub[2..4] and the wrong-item fallback sub[5]
 * (f8 01 07 -> fn 7), while sub[6] (fn 16) already handles examine.
 * The port normalizes sub[1] for pack 1 to COND 6(1), COND 11(80) -> fn 7.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent, insertItem } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 5, cursorType = 1, switches = [], inventory = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(19);
  session.mapId = 19;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  for (const packed of inventory) insertItem(session.game, packed);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  return session.evaluateAndQueue(map, chunk, 6).map((entry) => entry.id);
}

test('Approved ROP1-B169 (S02-03): wrong items on the steamed mirror play fn 7, examine keeps fn 16', () => {
  // Any non-memo item after the steam minigame: wrong-item fallback fn 7.
  assert.deepEqual(queueFor({ item: 32, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 30, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 33, switches: [80] }), [7]);
  assert.deepEqual(queueFor({ item: 1, switches: [80] }), [7]);

  // Controls: memo 35 keeps fn 15, bare-hand examine keeps the monologue
  // fn 16, and the pre-steam hairdryer branch is unchanged.
  assert.deepEqual(queueFor({ item: 35, switches: [80] }), [15]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [80] }), [16]);
  assert.deepEqual(queueFor({ item: 32, switches: [] }), [18]);
  assert.deepEqual(queueFor({ item: 30, switches: [] }), [18]);
  assert.deepEqual(queueFor({ item: 32, switches: [79], inventory: [32] }), [17]);
});

test('Approved ROP1-B169 (S02-03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 19);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 6)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches[1].length, 2, `pack ${id} leaves sub[1] unpatched`);
    assert.equal(table.branches[1][1].id, 16, `pack ${id} keeps fn 16 target`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x50
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x10);
  assert.ok(at > 0, 'sub[1] COND 11(80) -> fn 16 bytes present');
  edited[at + 4] = 0x11;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 6)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches[1].length, 2, 'non-matching table is left untouched');
  assert.equal(table.branches[1][1].id, 17);

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B169 \(S02-03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-03/);
});
