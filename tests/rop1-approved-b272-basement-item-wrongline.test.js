/**
 * Approved ROP1-B272 (S02-06): rotating room and basement maze reject the
 * item cursor with the standard wrong-item line.
 * Native evidence: EventMgr_onConditions case 6 (0x38e88) returns
 * (operand == Cursor_getCursorType()); mf for maps 18, 23 and 35..49 contain
 * no COND 6(1) and no "}별다른 반응을 얻을 수 없었다.&" function. Open
 * sentinel door 0 (loadEvtObj 0x3a4c8) keeps the menu-armed item cursor
 * (Cursor_ChangeFootCursor 0x2fd04 returns early while +0x34 != -1), and
 * Cursor_doingOkKey dispatches the door/edge event with cursor type 1.
 * The port synthesizes o37(255, 250) per map and guards each listed chunk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

const WRONG = '}별다른 반응을 얻을 수 없었다.&';
const SYNTHETIC = 90;

// [mapId, chunkId, bare/clear0, bare/clear1 (or null)]
const CASES = [
  [18, 2, 4],
  [18, 3, 6],
  [18, 4, 8],
  [23, 2, 3],
  [45, 3, 3],
  [35, 2, 1],
  [36, 3, 2],
  [37, 2, 1],
  [38, 2, 1],
  [39, 2, 1],
  [40, 2, 1],
  [41, 2, 1],
  [42, 2, 1],
  [47, 2, 4],
  [35, 4, 3],
  [36, 5, 4],
  [37, 4, 3],
  [38, 4, 3],
  [39, 4, 3],
  [40, 3, 2],
  [41, 5, 4],
  [42, 4, 3],
  [43, 2, 1],
  [44, 2, 1],
  [45, 2, 2],
  [46, 2, 1],
  [47, 3, 5],
  [48, 2, 1],
  [49, 2, 1],
];

function queueFor({ mapId, chunkId, cursorType = 1, clearCount = 0, foot = false }) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  if (foot) session.nativeCursorInput = { contact: { mode: 'foot' } };
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session;
}

test('Approved ROP1-B272 (S02-06): an item cursor plays the synthetic wrong-item line', () => {
  for (const [mapId, chunkId, bareFn] of CASES) {
    const item = queueFor({ mapId, chunkId, cursorType: 1 });
    const map = item.mapsById.get(mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(item.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id), [SYNTHETIC], `M${mapId} C${chunkId} item`);
    item.pump();
    assert.equal(item.wait, 'dialogue', `M${mapId} C${chunkId} dialogue wait`);
    assert.equal(item.dialogue.rawText, WRONG, `M${mapId} C${chunkId} text`);
    assert.equal(item.mapId, mapId, `M${mapId} C${chunkId} map unchanged`);
    const bare = queueFor({ mapId, chunkId, cursorType: 0 });
    const bareMap = bare.mapsById.get(mapId);
    const bareChunk = bareMap.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(bare.evaluateAndQueue(bareMap, bareChunk, chunkId).map((entry) => entry.id), [bareFn], `M${mapId} C${chunkId} bare`);
  }
});

test('Approved ROP1-B272 (S02-06): the foot cursor keeps the shipped transition', () => {
  for (const [mapId, chunkId, bareFn] of [[35, 2, 1], [35, 4, 3], [18, 2, 4]]) {
    const session = queueFor({ mapId, chunkId, cursorType: 1, foot: true });
    const map = session.mapsById.get(mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id), [bareFn], `M${mapId} C${chunkId} foot`);
  }
});

test('Approved ROP1-B272 (S02-06): packs 2-6 keep the shipped streams', () => {
  for (const [mapId, chunkId] of CASES) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const isTable = (mapId === 18 && (chunkId === 3 || chunkId === 4)) || (mapId === 47 && chunkId === 2);
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const nodes = session.loadConditionChunk(map, bytes, chunkId);
      if (isTable) {
        const table = nodes.find((node) => node.kind === 'branch');
        assert.ok(table, `pack ${id} M${mapId} C${chunkId} parses`);
        assert.equal(table.branches[0][0]?.code, isTable && mapId === 47 ? 12 : 7, `pack ${id} M${mapId} C${chunkId} keeps shipped arms`);
      } else {
        assert.equal(nodes.length, 1, `pack ${id} M${mapId} C${chunkId} keeps bare stream`);
        assert.equal(nodes[0].kind, 'func', `pack ${id} M${mapId} C${chunkId} keeps bare stream`);
      }
    }
  }
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B272 \(S02-06\):/);
});
