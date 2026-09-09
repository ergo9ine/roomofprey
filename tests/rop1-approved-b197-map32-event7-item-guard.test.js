/**
 * Approved ROP1-B197 (S02-W18): Map 32 event 7 (main lever switch) —
 * the thrown-main-lever branch sub[0] COND 11(22) -> fn 34 has no COND 6(1), so any held item replays the lever line. The port inserts COND 11(22) & COND 6(1) -> fn 2 before it on top of Approved ROP1-B167, so a held item plays the wrong-item line while the bare hand keeps fn 34.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11 at
 * 0x3911c -> EventMgr_onConditions 0x38cc8, whose entry 11 (0x38f70 ->
 * EventMgr_onCondDefaultSw 0x386d8) requires every non-255 switch operand and
 * whose entry 6 (0x38e88) compares the cursor type. EventMgr_doInterpreteSubEvent
 * 0x391a0 (loop 0x39228..0x3925c) stops at the first branch that enqueues a
 * function; the shipped branch never tests COND 6, so the item cursor takes it.
 * The VFS chunk is byte-equal to public/assets/maps.json.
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
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B197 (S02-W18): a held item in the completed state plays the fn 2 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 49, switches: [22] }), [2]);
  // Bare hand in the same completed state keeps the shipped fn 34.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [22] }), [34]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 52, profile: 8 }), [2]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, switches: [18, 19, 20] }), [37]);
  assert.deepEqual(queueFor({ item: 52, profile: 8, cursorType: 0 }), [44]);
});

test('Approved ROP1-B197 (S02-W18): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 7)
      .find((node) => node.kind === 'branch' && node.branches.length === 12);
    assert.ok(table, `pack ${id} parses Map 32 chunk 7`);
    assert.equal(table.branches[0].at(-1).id, 34, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x16, 0xff, 0xff, 0x22];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x23;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 7)
    .find((node) => node.kind === 'branch' && node.branches.length === 12);
  assert.equal(table.branches[0].at(-1).id, 35, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B197 \(S02-W18\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W18/);
});
