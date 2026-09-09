/**
 * Approved ROP1-B173 (S02-V03): Map 32 (1층 / 배전반의방) events 4, 5 and 6
 * (the three distribution panels) — each chunk starts with two sequential
 * 0xFF tables. Table 0 checks COND 11(22) -> fn 2 and then the occupied-panel
 * extraction branches COND 11(sw,13/12/9) -> chip-extraction functions
 * without COND 6(1), while table 1 starts with COND 11(sw) -> the empty fn 9.
 * Confirming any armed item on an occupied panel therefore extracts the chip
 * instead of playing the wrong-item response fn 2.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 evaluates both root
 * tables and EventMgr_doInterpreteSubEvent 0x391a0 stops at the first branch
 * that enqueues (loop 0x39228..0x3925c). VFS mf/_FILE_M_32 condition chunks 4
 * (@ 0x51546), 5 (@ 0x515a2) and 6 (@ 0x515fe) are byte-equal to
 * public/assets/maps.json. The port inserts COND 6(1), COND 11(18/19/20) ->
 * fn 2 at index 1 of table 0; cursorType 0 keeps extracting the chip.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor(chunkId, { item = 0, profile = 5, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B173 (S02-V03): item use on an occupied panel plays fn 2, examine still extracts', () => {
  // Panel 0 (switch 18): screwdriver 52 and a spare chip 60 no longer extract
  // the inserted chip; the wrong-item line fn 2 is queued instead.
  assert.deepEqual(queueFor(4, { item: 52, switches: [18, 13] }), [2, 9]);
  assert.deepEqual(queueFor(4, { item: 60, switches: [18, 9] }), [2, 9]);
  // Bare-hand examine keeps extracting the chip exactly as shipped
  // (table 0 extraction fn 6 + table 1 empty fn 9).
  assert.deepEqual(queueFor(4, { cursorType: 0, switches: [18, 13] }), [6, 9]);

  // Panels 1 and 2 behave the same way.
  assert.deepEqual(queueFor(5, { item: 60, switches: [19, 15] }), [2, 9]);
  assert.deepEqual(queueFor(5, { cursorType: 0, switches: [19, 15] }), [16, 9]);
  assert.deepEqual(queueFor(6, { item: 67, switches: [20, 17] }), [2, 9]);
  assert.deepEqual(queueFor(6, { cursorType: 0, switches: [20, 17] }), [25, 9]);

  // Controls: the empty-panel screwdriver line fn 13, the sw[22] line fn 2 and
  // the unoccupied-panel wrong-item branches keep their shipped queues.
  assert.deepEqual(queueFor(4, { item: 52 }), [13]);
  assert.deepEqual(queueFor(4, { item: 52, switches: [22] }), [2, 13]);
  assert.deepEqual(queueFor(4, { item: 52, switches: [6] }), [2]);
  assert.deepEqual(queueFor(4, { item: 60, switches: [13] }), [2]);
});

test('Approved ROP1-B173 (S02-V03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  for (const chunkId of [4, 5, 6]) {
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const table = session.loadConditionChunk(map, bytes, chunkId)
        .find((node) => node.kind === 'branch' && node.branches.length === 4);
      assert.equal(table.branches[1].at(-1).id, [6, 16, 25][chunkId - 4], `pack ${id} keeps chunk ${chunkId} table 0`);
    }

    const edited = Uint8Array.from(bytes);
    const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x16
      && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x02);
    assert.ok(at > 0, `chunk ${chunkId} COND 11(22) -> fn 2 bytes present`);
    edited[at + 4] = 0x03;
    const p1 = new GameSession({ mapsJson, spritesJson });
    const table = p1.loadConditionChunk(map, edited, chunkId)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.equal(table.branches.length, 4, 'non-matching table is left untouched');
  }

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B173 \(S02-V03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V03/);
});
