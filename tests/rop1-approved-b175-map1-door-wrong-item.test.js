/**
 * Approved ROP1-B175 (S02-V05): Map 1 (5층 / 사무실) event 3 (barricaded
 * office door) — the APK lists three branches: COND 11(9,10,11) -> fn 7,
 * COND 6(1) & COND 14(7) -> fn 8 (assembled handsaw) and fn 9, omitting the
 * COND 6(1) -> fn 10 wrong-item fallback used by ten sibling object events
 * (4, 5, 8, 9, 11..15, 17). Any other held item replays the four-line
 * examine dialogue instead of the no-reaction line.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch that EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_01 event 3 (payload 0x25974, chunk
 * @ 0x25a49, 16 bytes, byte-equal to public/assets/maps.json) lacks
 * f8 01 0a. The port inserts COND 6(1) -> fn 10 before the examine fallback
 * for pack 1; Approved ROP1-B181 later inserts the item-cursor guard at index 0.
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
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B175 (S02-V05): wrong items on the barricaded door play fn 10', () => {
  assert.deepEqual(queueFor({ item: 1 }), [10]);
  assert.deepEqual(queueFor({ item: 2 }), [10]);
  assert.deepEqual(queueFor({ item: 5 }), [10]);
  assert.deepEqual(queueFor({ item: 6 }), [10]);
  // Bare-hand examine keeps the four-line dialogue fn 9.
  assert.deepEqual(queueFor({ cursorType: 0 }), [9]);
  // Controls: the assembled handsaw branch and the opened-door branch.
  assert.deepEqual(queueFor({ item: 7 }), [8]);
  // Approved ROP1-B181 adds the COND 11(9,10,11) & COND 6(1) -> fn 10 item
  // guard ahead of the opened-door branch, so a held item plays fn 10.
  assert.deepEqual(queueFor({ item: 1, switches: [9, 10, 11] }), [10]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [9, 10, 11] }), [7]);
});

test('Approved ROP1-B175 (S02-V05): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 3)
      .find((node) => node.kind === 'branch' && node.branches.length === 3);
    assert.equal(table.branches.length, 3, `pack ${id} has no inserted fallback`);
    assert.equal(table.branches[2].at(-1).id, 9, `pack ${id} keeps fn 9 fallback`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf8 && edited[index + 1] === 0x01
    && edited[index + 2] === 0xf0 && edited[index + 3] === 0x07 && edited[index + 4] === 0x08);
  assert.ok(at > 0, 'handsaw branch bytes present');
  edited[at + 4] = 0x09;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 3)
    .find((node) => node.kind === 'branch' && node.branches.length === 3);
  assert.equal(table.branches.length, 3, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B175 \(S02-V05\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V05/);
});
