/**
 * Approved ROP1-B174 (S02-V04): Map 0 (5층 / 시작의 관) event 2 (locked room
 * door) — the APK lists sub[0] COND 11(4) -> fn 4, the hairpin item-use
 * branches sub[1..3] (COND 11(1,2,3) & COND 6(1) & COND 14(0)) -> fn 5..7,
 * then straight to bare-examine sub[4] (COND 11(2) -> fn 8), sub[5]
 * (COND 7(1) -> fn 9) and sub[6] fn 10, omitting the COND 6(1) -> fn 11
 * wrong-item fallback that all ten sibling object events (3..7 and 9..13)
 * carry. Using item 13 (주환의 DNA) on the door therefore replays the examine
 * line instead of the no-reaction line.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_00 event 2 (payload 0x24005, chunk
 * @ 0x240ab, byte-equal to public/assets/maps.json) lacks f8 01 0b. The port
 * inserts COND 6(1) -> fn 11 before the bare-examine sub[4] for pack 1;
 * Approved ROP1-B180 later inserts the item-cursor guard at index 0.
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
  const map = session.mapsById.get(0);
  session.mapId = 0;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B174 (S02-V04): item 13 on the locked door plays the fn 11 wrong-item line', () => {
  // After the door was examined (switch 2) and before the hairpin is used.
  assert.deepEqual(queueFor({ item: 13, switches: [2] }), [11]);
  assert.deepEqual(queueFor({ item: 1, switches: [2] }), [11]);
  // Bare-hand examine keeps the locked-door line fn 8.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [2] }), [8]);

  // Controls: the hairpin branches and the other cycles keep their targets.
  assert.deepEqual(queueFor({ item: 0, profile: 1, switches: [1, 2, 3] }), [5]);
  assert.deepEqual(queueFor({ item: 0, profile: 0, switches: [1, 2, 3] }), [7]);
  assert.deepEqual(queueFor({ item: 0, profile: 1, switches: [1, 2, 3], clearCount: 1 }), [5]);
  assert.deepEqual(queueFor({ cursorType: 0, profile: 1, clearCount: 1, switches: [] }), [9]);
  // Approved ROP1-B180 adds the COND 11(4) & COND 6(1) -> fn 11 item guard
  // ahead of this branch, so a held item on the open door plays fn 11.
  assert.deepEqual(queueFor({ item: 4, switches: [4] }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [4] }), [4]);
  assert.deepEqual(queueFor({ cursorType: 0, profile: 1, switches: [] }), [10]);
});

test('Approved ROP1-B174 (S02-V04): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 0);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 7);
    assert.equal(table.branches.length, 7, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[4].at(-1).id, 8, `pack ${id} keeps sub[4] at index 4`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x02
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x08);
  assert.ok(at > 0, 'sub[4] COND 11(2) -> fn 8 bytes present');
  edited[at + 4] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 7);
  assert.equal(table.branches.length, 7, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B174 \(S02-V04\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V04/);
});
