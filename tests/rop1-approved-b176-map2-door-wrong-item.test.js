/**
 * Approved ROP1-B176 (S02-V06): Map 2 (5층 / 복도) event 3 (door 0) — the
 * APK lists COND 11(16) -> fn 7, the glass-key branches COND 6(1) & COND 7
 * & COND 14(8) -> fn 8, COND 6(1) & COND 14(8) -> fn 9 and bare-examine
 * fn 10, omitting the COND 6(1) -> fn 20 wrong-item fallback that sibling
 * door 1 (event 8, VFS 0x27494) includes right after its key branch. A wrong
 * item therefore runs the camera pan / screen shake / examine line of fn 10.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_02 event 3 (payload 0x273de, chunk
 * @ 0x2745c, 24 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 14. The port inserts COND 6(1) -> fn 20 before the bare-examine fn 10
 * for pack 1; Approved ROP1-B183 later inserts the item-cursor guard at index 0.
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
  const map = session.mapsById.get(2);
  session.mapId = 2;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B176 (S02-V06): wrong items on door 0 play fn 20', () => {
  assert.deepEqual(queueFor({ item: 1 }), [20]);
  assert.deepEqual(queueFor({ item: 5 }), [20]);
  // Bare-hand examine keeps the camera/shake line fn 10.
  assert.deepEqual(queueFor({ cursorType: 0 }), [10]);
  // Controls: the glass-key branches and the opened-door branch.
  assert.deepEqual(queueFor({ item: 8 }), [9]);
  assert.deepEqual(queueFor({ item: 8, clearCount: 1 }), [8]);
  // Approved ROP1-B183 adds the COND 11(16) & COND 6(1) -> fn 20 item guard
  // ahead of the opened-door branch, so a held item plays fn 20.
  assert.deepEqual(queueFor({ item: 1, switches: [16] }), [20]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [16] }), [7]);
});

test('Approved ROP1-B176 (S02-V06): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 2);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    assert.equal(table.branches.length, 4, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[3].at(-1).id, 10, `pack ${id} keeps bare-examine fn 10`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf8 && edited[index + 1] === 0x01
    && edited[index + 2] === 0xf0 && edited[index + 3] === 0x08 && edited[index + 4] === 0x09);
  assert.ok(at > 0, 'COND 6(1) & COND 14(8) -> fn 9 bytes present');
  edited[at + 4] = 0x0a;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  assert.equal(table.branches.length, 4, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B176 \(S02-V06\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V06/);
});
