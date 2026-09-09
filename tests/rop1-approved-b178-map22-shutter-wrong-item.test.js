/**
 * Approved ROP1-B178 (S02-V08): Map 22 (3층 / 계단) event 2 (stairwell
 * shutter door 0) — the APK lists the lit-flashlight branches sub[0..2]
 * (COND 6(1) & COND 11(129 or 103) & COND 14(41) -> fn 5..7), the unlit
 * flashlight branch sub[3] (COND 6(1) & COND 14(39) -> fn 8) and then the
 * bare-examine branches sub[4..6] (COND 7(1) & COND 11(103) -> fn 9,
 * COND 11(103) -> fn 10, fn 11), omitting the COND 6(1) -> fn 13 wrong-item
 * fallback present on all 11 other interactive object events on Map 22.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_22 event 2 (payload 0x49de0, chunk
 * @ 0x49e92, 56 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 0d. The port inserts COND 6(1) -> fn 13 at index 4 for pack 1.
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

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(22);
  session.mapId = 22;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B178 (S02-V08): wrong items on the shutter play fn 13', () => {
  // Before and after the shutter opens, a non-flashlight item gets the
  // no-reaction line fn 13 instead of the dark/examine lines.
  assert.deepEqual(queueFor({ item: 42 }), [13]);
  assert.deepEqual(queueFor({ item: 40 }), [13]);
  assert.deepEqual(queueFor({ item: 43 }), [13]);
  assert.deepEqual(queueFor({ item: 42, switches: [103] }), [13]);

  // Controls: the flashlight branches and the bare-examine branches keep the
  // shipped order and targets.
  assert.deepEqual(queueFor({ item: 41, switches: [103] }), [7]);
  assert.deepEqual(queueFor({ item: 41, switches: [129] }), [5]);
  assert.deepEqual(queueFor({ item: 39 }), [8]);
  assert.deepEqual(queueFor({ cursorType: 0 }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [103] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [103], clearCount: 1 }), [9]);
});

test('Approved ROP1-B178 (S02-V08): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 22);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches.length, 7, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[4].at(-1).id, 9, `pack ${id} keeps sub[4] at index 4`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf0 && edited[index + 1] === 0x27
    && edited[index + 2] === 0x08);
  assert.ok(at > 0, 'COND 6(1) & COND 14(39) -> fn 8 bytes present');
  edited[at + 2] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches.length, 7, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B178 \(S02-V08\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V08/);
});
