/**
 * Approved ROP1-B177 (S02-V07): Map 5 (5층 / 창고안쪽) event 16 (cassette
 * player antenna sprite 2) — the APK has only two branches: COND 6(1) &
 * COND 13(1) & COND 14(12) -> fn 35 (spanner) and COND 13(1) -> fn 36 (the
 * antenna examine line), omitting the COND 13(1) & COND 6(1) -> fn 7
 * wrong-item fallback present on all 13 sibling object/prop events.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_05 event 16 (payload 0x2afe1, chunk
 * @ 0x2b1a9, 14 bytes, byte-equal to public/assets/maps.json) is
 * ff 02 07 03 f8 01 f1 01 f0 0c 23 f1 01 24. The port inserts
 * COND 6(1), COND 13(1) -> fn 7 at index 1 for pack 1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ item = 0, profile = 0, cursorType = 1, triggerType = 1 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B177 (S02-V07): wrong items on the antenna play fn 7', () => {
  assert.deepEqual(queueFor({ item: 1 }), [7]);
  assert.deepEqual(queueFor({ item: 16 }), [7]);
  assert.deepEqual(queueFor({ item: 39 }), [7]);
  // Bare-hand examine keeps the antenna description fn 36.
  assert.deepEqual(queueFor({ cursorType: 0 }), [36]);
  // Controls: the spanner branch and the non-OK trigger keep their targets.
  assert.deepEqual(queueFor({ item: 12 }), [35]);
  assert.deepEqual(queueFor({ item: 1, triggerType: 0 }), []);
  assert.deepEqual(queueFor({ cursorType: 0, triggerType: 0 }), []);
});

test('Approved ROP1-B177 (S02-V07): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 16)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[1].at(-1).id, 36, `pack ${id} keeps fn 36 examine`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf1 && edited[index + 1] === 0x01
    && edited[index + 2] === 0x24);
  assert.ok(at > 0, 'COND 13(1) -> fn 36 bytes present');
  edited[at + 2] = 0x25;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 16)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B177 \(S02-V07\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V07/);
});
