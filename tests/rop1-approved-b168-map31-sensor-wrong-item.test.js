/**
 * Approved ROP1-B168 (S02-02): Map 31 (1층 / 계단의방) event 7 (shutter
 * sensor) — after Seung-ah repairs the sensor (switch 3 = 1, kept by fn 12),
 * the APK's sub[2] is `f3 03 ff ff 0d` (COND 11(3) -> fn 13) without the
 * item-cursor guard f8 01 (COND 6(1)). It therefore intercepts every
 * wrong-item use with the examine line and permanently shadows sub[10]
 * (COND 11(4) -> fn 11) and sub[11] (COND 11(3) -> fn 11).
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch whose EventMgr_doInterpreteEvent 0x390b4 enqueues (loop
 * 0x39228..0x3925c). VFS mf/_FILE_M_31 condition chunk 7 (payload 0x4fceb,
 * chunk @ 0x4fdad, byte-equal to public/assets/maps.json) lists sub[2] above
 * item-use branches sub[3..8] and wrong-item fallback sub[9] (f8 01 03 ->
 * fn 3). The port normalizes sub[2] for pack 1 to COND 6(1), COND 11(3) ->
 * fn 3; examine (cursorType 0) now reaches sub[10]/sub[11] -> fn 11.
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

function queueFor({ item = 0, profile = 5, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(31);
  session.mapId = 31;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B168 (S02-02): repaired sensor plays fn 3 for wrong items and fn 11 for examine', () => {
  // Wrong-item uses after the mandatory repair: fn 3, not the examine line 13.
  assert.deepEqual(queueFor({ item: 52, switches: [3] }), [3]);
  assert.deepEqual(queueFor({ item: 51, switches: [3] }), [3]);
  assert.deepEqual(queueFor({ item: 1, switches: [3] }), [3]);
  // Bare-hand examine reaches the real examine branches (fn 11), before or
  // after the shutter is opened (switch 4).
  assert.deepEqual(queueFor({ cursorType: 0, switches: [3] }), [11]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [3, 4] }), [11]);

  // Controls: remote item 50 keeps fn 12; the item-specific repair/electrocution
  // branches and the unrepaired sensor branch keep their shipped targets.
  assert.deepEqual(queueFor({ item: 50, switches: [3] }), [12]);
  assert.deepEqual(queueFor({ item: 50, switches: [3, 4] }), [11]);
  assert.deepEqual(queueFor({ item: 53, switches: [1, 2] }), [14]);
  assert.deepEqual(queueFor({ item: 52, switches: [1, 2] }), [16]);
  assert.deepEqual(queueFor({ item: 52, switches: [] }), [3]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [] }), [19]);
});

test('Approved ROP1-B168 (S02-02): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 31);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 7)
      .find((node) => node.kind === 'branch' && node.branches.length === 14);
    assert.equal(table.branches[2].length, 2, `pack ${id} leaves sub[2] unpatched`);
    assert.equal(table.branches[2][1].id, 13, `pack ${id} keeps fn 13 target`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x03
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x0d);
  assert.ok(at > 0, 'sub[2] COND 11(3) -> fn 13 bytes present');
  edited[at + 4] = 0x0b;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 7)
    .find((node) => node.kind === 'branch' && node.branches.length === 14);
  assert.equal(table.branches[2].length, 2, 'non-matching table is left untouched');
  assert.equal(table.branches[2][1].id, 11);

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B168 \(S02-02\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-02/);
});
