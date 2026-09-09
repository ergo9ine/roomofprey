/**
 * Approved ROP1-B182 (S02-W03): Map 1 event 9 (completed-state object) —
 * the completed-state branch sub[0] COND 11(10) -> fn 16 has no COND 6(1), so any held item plays the examine line. The port inserts COND 11(10) & COND 6(1) -> fn 10 before it, so a held item plays the wrong-item line while the bare hand keeps fn 16.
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
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  return session.evaluateAndQueue(map, chunk, 9).map((entry) => entry.id);
}

test('Approved ROP1-B182 (S02-W03): a held item in the completed state plays the fn 10 wrong-item line', () => {
  assert.deepEqual(queueFor({ item: 7, switches: [10] }), [10]);
  // Bare hand in the completed state keeps the shipped examine line; under
  // Approved ROP1-B277 (S02-02) that line is the synthetic cabinet function
  // 90 (APK shipped function 16 with the bookshelf camera target).
  assert.deepEqual(queueFor({ cursorType: 0, switches: [10] }), [90]);
  // Controls: the shipped item and examine branches keep their targets.
  assert.deepEqual(queueFor({ item: 6 }), [19]);
  assert.deepEqual(queueFor({ item: 7 }), [10]);
});

test('Approved ROP1-B182 (S02-W03): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 9)
      .find((node) => node.kind === 'branch' && node.branches.length === 9);
    assert.ok(table, `pack ${id} parses Map 1 chunk 9`);
    assert.equal(table.branches[0].at(-1).id, 16, `pack ${id} keeps shipped sub[0]`);
  }

  // A different asset (sub[0] targeting another function) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf3, 0x0a, 0xff, 0xff, 0x10];
  const at = edited.findIndex((byte, index) => needle.every((value, offset) => edited[index + offset] === value));
  assert.ok(at > 0, 'shipped sub[0] bytes present');
  edited[at + needle.length - 1] = 0x11;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 9)
    .find((node) => node.kind === 'branch' && node.branches.length === 9);
  assert.equal(table.branches[0].at(-1).id, 17, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B182 \(S02-W03\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-W03/);
});
