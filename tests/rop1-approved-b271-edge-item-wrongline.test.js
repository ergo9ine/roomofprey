/**
 * Approved ROP1-B271 (S02-05): fifteen room map-edge exits omit the
 * COND 6(1) item-cursor rejection although each room ships the standard
 * wrong-item line "}별다른 반응을 얻을 수 없었다.&" (Maps 16 and 24..32 guard).
 * Native evidence: setUseCursorIdx 0x2fecc writes cursor+0x28 = 1 and leaves
 * +0x44 (canMoveEdge) and +0x34 untouched, so the item cursor stays on the
 * 15 px band; Cursor_doingOkKey -> Cursor_ChangeMapCursorDir 0x309b8 ->
 * EventMgr_onMsgMoveEdge 0x3949c dispatches the edge chunk with
 * _cursorType 1 and no cursor-type test; EventMgr_onConditions case 6
 * (0x38e88) is true only for the current cursor type.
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

// [mapId, chunkId, wrongFn, exitFn]
const CASES = [
  [1, 2, 10, 6],
  [2, 2, 20, 6],
  [3, 2, 7, 3],
  [4, 2, 10, 6],
  [7, 2, 18, 9],
  [8, 2, 5, 3],
  [9, 2, 8, 6],
  [10, 2, 6, 4],
  [11, 2, 4, 2],
  [12, 2, 7, 5],
  [13, 2, 10, 8],
  [14, 2, 3, 2],
  [22, 3, 13, 12],
  [34, 5, 1, 5],
];

function queueFor(mapId, chunkId, cursorType) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 255;
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B271 (S02-05): an armed item on each edge plays the wrong-item line', () => {
  for (const [mapId, chunkId, wrongFn, exitFn] of CASES) {
    assert.deepEqual(queueFor(mapId, chunkId, 1), [wrongFn], `M${mapId} C${chunkId} item`);
    assert.deepEqual(queueFor(mapId, chunkId, 0), [exitFn], `M${mapId} C${chunkId} bare`);
  }
});

test('Approved ROP1-B271 (S02-05): Map 33 edge keeps its shipped open-door transition for the bare hand', () => {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(33);
  session.mapId = 33;
  session.game.triggerType = 255;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  session.game.cursorType = 1;
  setSwitchEvent(session.game, 153, 1);
  assert.deepEqual(session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id), [8]);
  session.game.cursorType = 0;
  assert.deepEqual(session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id), [4]);
});

test('Approved ROP1-B271 (S02-05): packs 2-6 keep the shipped edge streams', () => {
  for (const [mapId, chunkId] of [...CASES, [33, 3]]) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const nodes = session.loadConditionChunk(map, bytes, chunkId);
      if (chunkId === 3 && mapId === 33) {
        const table = nodes.find((node) => node.kind === 'branch');
        assert.equal(table.branches.length, 2, `pack ${id} M33 keeps shipped branches`);
      } else {
        assert.equal(nodes.length, 1, `pack ${id} M${mapId} keeps bare stream`);
        assert.equal(nodes[0].kind, 'func', `pack ${id} M${mapId} keeps bare stream`);
      }
    }
  }
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B271 \(S02-05\):/);
});
