/**
 * Approved ROP1-B284 (S02-V02): three unlockable doors test COND 11(opened)
 * before COND 6(1), so an unlocked door walks through with an armed wrong
 * item.
 *
 * Native evidence: map 2 chunk 8 = BR(c11[39] f18 | c6[1] c14[18] f19 |
 * c6[1] f20 | f21), map 7 chunk 8 = BR(c11[50] f16 | c6[1] c14[24] f17 |
 * c6[1] f18 | f19), map 21 chunk 3 = BR(c11[97] f6 | c6[1] c14[38] f7 |
 * c6[1] f8 | f9). EventMgr_onConditions 0x38cc8 case 6 (0x38e88) returns 1
 * only for cursor type 1 and case 14 the selected item, so with the door
 * unlocked sub[0] walks with any armed item; the sibling map 2 chunk 3 was
 * corrected by Approved ROP1-B183. The port inserts the wrong-item guard
 * [c11(opened), c6(1)] ahead of sub[0] on all three; the correct-item
 * unlock arm (c6 c14) still wins while locked.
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

// [mapId, chunkId, openedSwitch, unlockItem, walkFn, unlockFn, wrongFn, bareFn]
const CASES = [
  [2, 8, 39, 18, 18, 19, 20, 21],
  [7, 8, 50, 24, 16, 17, 18, 19],
  [21, 3, 97, 38, 6, 7, 8, 9],
];

function queueFor({ mapId, chunkId, item = 0, cursorType = 1, switches = [], gamePack }) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B284 (S02-V02): an unlocked door answers the wrong-item line with a wrong item', () => {
  for (const [mapId, chunkId, opened, , walkFn, , wrongFn, bareFn] of CASES) {
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9, switches: [opened] }), [wrongFn],
      `M${mapId} C${chunkId} unlocked wrong item`);
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9 }), [wrongFn],
      `M${mapId} C${chunkId} locked wrong item`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0, switches: [opened] }), [walkFn],
      `M${mapId} C${chunkId} unlocked bare hand walks`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0 }), [bareFn],
      `M${mapId} C${chunkId} locked bare hand`);
  }
});

test('Approved ROP1-B284 (S02-V02): the correct item still unlocks and walks', () => {
  for (const [mapId, chunkId, opened, unlockItem, walkFn, unlockFn] of CASES) {
    assert.deepEqual(queueFor({ mapId, chunkId, item: unlockItem }), [unlockFn],
      `M${mapId} C${chunkId} locked correct item unlocks`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0, switches: [opened], item: unlockItem }), [walkFn],
      `M${mapId} C${chunkId} unlocked bare hand keeps the walk`);
  }
});

test('Approved ROP1-B284 (S02-V02): packs 2-6 and a non-matching table keep the shipped walk', () => {
  for (const [mapId, chunkId, opened, , walkFn, , wrongFn] of CASES) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const table = session.loadConditionChunk(map, bytes, chunkId)
        .find((node) => node.kind === 'branch' && node.branches.length === 4);
      assert.equal(table.branches[0].at(-1).id, walkFn, `pack ${id} M${mapId} C${chunkId} keeps sub[0]`);
    }
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9, switches: [opened],
      gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } }), [walkFn],
      `pack 2 M${mapId} C${chunkId} unlocked wrong item still walks`);
  }
});
