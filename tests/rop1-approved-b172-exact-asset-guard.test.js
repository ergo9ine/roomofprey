/**
 * Approved ROP1-B172 (S02-V02) review: every pack-1 correction of round 21
 * must apply only to the exact shipped asset chunk it was derived from.
 *
 * Map 22 functions 0 (VFS 0x49f9a, 50 bytes) and 25 (VFS 0x4a194, 64 bytes)
 * end with opcode 32 operand 0; prepending a valid zero-operand opcode (0x1d)
 * or editing an in-range operand changes the asset, so decodeFunction must
 * leave the trailing op 32(0) untouched. The same rule holds for the 14
 * condition chunks corrected on this branch: loadConditionChunk returns the
 * unmodified parse when the chunk is not byte-identical to the shipped VFS
 * chunk.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { parseConditionChunk } from '../src/game/script.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function mapsWithFunctionChunk(funcId, mutate) {
  const maps = JSON.parse(JSON.stringify(mapsJson));
  const map = maps.maps.find((entry) => entry.id === 22);
  const chunk = map.functions.chunks.find((entry) => entry.id === funcId);
  chunk.hex = mutate(Buffer.from(chunk.hex, 'hex')).toString('hex');
  return maps;
}

test('Approved ROP1-B172: Map 22 fn 0/25 op 32 rewrite needs the exact shipped chunk', () => {
  const shipped = new GameSession({ mapsJson, spritesJson });
  const shippedMap = shipped.mapsById.get(22);
  for (const funcId of [0, 25]) {
    const instructions = shipped.decodeFunction(shippedMap, funcId);
    assert.deepEqual(Array.from(instructions.at(-1).operands), [100],
      `shipped fn ${funcId} is rewritten to op 32(100)`);
  }

  for (const funcId of [0, 25]) {
    // Two different byte edits that still decode to a function ending in
    // opcode 32 operand 0: prepend the valid zero-operand opcode 0x1d, and
    // change the operand of the interior opcode 12 (fn 0 byte 41, fn 25 byte
    // 55) from 43 to 44.
    const mutations = [
      ['prepended 0x1d', (bytes) => Buffer.concat([Buffer.from([0x1d]), bytes])],
      ['interior opcode 12 operand', (bytes) => {
        const edited = Buffer.from(bytes);
        const at = funcId === 0 ? 41 : 55;
        assert.equal(edited[at], 43, `fn ${funcId} interior op 12 operand`);
        edited[at] = 44;
        return edited;
      }],
    ];
    for (const [label, mutate] of mutations) {
      const session = new GameSession({ mapsJson: mapsWithFunctionChunk(funcId, mutate), spritesJson });
      const map = session.mapsById.get(22);
      const instructions = session.decodeFunction(map, funcId);
      const last = instructions.at(-1);
      assert.equal(last.opcode, 32, `fn ${funcId} ${label}: trailing opcode stays 32`);
      assert.deepEqual(Array.from(last.operands), [0],
        `fn ${funcId} ${label}: a different asset keeps the shipped op 32(0)`);
    }
  }
});

test('Approved ROP1-B172: condition corrections need the complete shipped chunk', () => {
  // The 14 corrected chunks of Approved ROP1-B167..B178 and their VFS
  // addresses: map32/7 0x5165a, map31/7 0x4fdad, map19/6 0x4688f,
  // map4/16 0x298a2, map19/0 0x467ce, map22/0 0x49e27, map32/4 0x51546,
  // map32/5 0x515a2, map32/6 0x515fe, map0/2 0x240ab, map1/3 0x25a49,
  // map2/3 0x2745c, map5/16 0x2b1a9, map22/2 0x49e92.
  const patched = [
    [32, 7], [31, 7], [19, 6], [4, 16], [19, 0], [22, 0], [32, 4],
    [32, 5], [32, 6], [0, 2], [1, 3], [2, 3], [5, 16], [22, 2],
  ];
  const session = new GameSession({ mapsJson, spritesJson });
  for (const [mapId, chunkId] of patched) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const shipped = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const rawParse = (bytes) => parseConditionChunk(bytes, map.functions.chunks.length, { mapId, chunkId });

    assert.notDeepEqual(session.loadConditionChunk(map, Uint8Array.from(shipped), chunkId),
      rawParse(Uint8Array.from(shipped)),
      `map ${mapId} chunk ${chunkId}: shipped asset is corrected`);

    for (const [label, bytes] of [
      ['leading func 0', Buffer.concat([Buffer.from([0]), Buffer.from(shipped)])],
      ['trailing func 0', Buffer.concat([Buffer.from(shipped), Buffer.from([0])])],
    ]) {
      const edited = Uint8Array.from(bytes);
      assert.deepEqual(session.loadConditionChunk(map, edited, chunkId), rawParse(edited),
        `map ${mapId} chunk ${chunkId}: ${label} chunk is left untouched`);
    }
  }
});
