/**
 * Approved ROP1-B170 (S02-04): Map 4 (5층 / 창고) event 16 (lever switch
 * zone 7) — after Kang-min inserts the iron rod (switch 25 = 1), the APK's
 * sub[3] is `f3 19 ff ff 19` (COND 11(25) -> fn 25) without COND 6(1) and
 * precedes the item-use branches sub[4..5] and the wrong-item fallback
 * sub[6] (`f8 01 0a` -> fn 10). Confirming any wrong item on the lever
 * therefore replays the three-page examine monologue.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). Companion sprite event 9 on the same lever orders
 * COND 6(1) -> fn 10 before fn 25. VFS mf/_FILE_M_04 condition chunk 16
 * (payload 0x2973f, chunk @ 0x298a2, byte-equal to public/assets/maps.json)
 * has sub[3] before sub[6]. The port moves sub[3] immediately after sub[6]
 * (before the unconditional fn 33) for pack 1. Approved ROP1-B188 later inserts
 * the COND 11(26) & COND 6(1) -> fn 10 item guard at index 0.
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

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(4);
  session.mapId = 4;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B170 (S02-04): wrong items on the lever play fn 10, examine keeps fn 25', () => {
  // After the rod is inserted: wrong-item confirmation uses fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [25] }), [10]);
  assert.deepEqual(queueFor({ item: 12, switches: [25] }), [10]);
  // Bare-hand examine still plays the examine monologue fn 25.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [25] }), [25]);

  // Controls: the rod branch (fn 24), the open-door branch (fn 22) and the
  // rod-removal branches (fn 31/fn 32) keep their shipped order and targets.
  assert.deepEqual(queueFor({ item: 16, switches: [25] }), [24]);
  assert.deepEqual(queueFor({ item: 15, profile: 7, switches: [25] }), [31]);
  assert.deepEqual(queueFor({ item: 15, profile: 0, switches: [25] }), [32]);
  // Approved ROP1-B188 adds the COND 11(26) & COND 6(1) -> fn 10 item guard
  // ahead of the opened-door branch, so a held item plays fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [26] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [26] }), [22]);
  assert.deepEqual(queueFor({ item: 1, switches: [] }), [10]);
});

test('Approved ROP1-B170 (S02-04): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 4);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 16)
      .find((node) => node.kind === 'branch' && node.branches.length === 8);
    assert.equal(table.branches[3].at(-1).id, 25, `pack ${id} keeps sub[3] at index 3`);
    assert.equal(table.branches[6].at(-1).id, 10, `pack ${id} keeps sub[6] at index 6`);
  }

  // The reorder guard needs the exact shipped branch order; swapping two
  // function ids makes the table non-matching and leaves it untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x1a
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x16);
  assert.ok(at > 0, 'sub[0] COND 11(26) -> fn 22 bytes present');
  edited[at + 4] = 0x17;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 16)
    .find((node) => node.kind === 'branch' && node.branches.length === 8);
  assert.equal(table.branches[3].at(-1).id, 25, 'non-matching table keeps sub[3] in place');
  assert.equal(table.branches[0].at(-1).id, 23);

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B170 \(S02-04\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-04/);
});
