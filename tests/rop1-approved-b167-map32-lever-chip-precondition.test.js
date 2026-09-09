/**
 * Approved ROP1-B167 (S02-01): Map 32 (1층 / 배전반의방) event 7 (main lever
 * switch) — the APK's Muyeol (profile 8) and Seonho (profile 2) transferred
 * screwdriver branches omit the three-chips-inserted precondition
 * COND 11(18,19,20).
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 iterates branch
 * alternatives in file order (loop 0x39228..0x3925c) and stops at the first
 * one whose EventMgr_doInterpreteEvent 0x390b4 call enqueues a function.
 * VFS mf/_FILE_M_32 condition chunk 7 (payload 0x51483, chunk @ 0x5165a,
 * byte-equal to public/assets/maps.json) has sub[3] c6(1) c9(8) c14(52) fn37
 * and sub[4] c6(1) c9(2) c14(52) fn38 without f3 12 13 14 (COND 11 switches
 * 18,19,20 all on), while sibling sub[1]/sub[2]/sub[5] require it.
 *
 * The port normalizes the parsed chunk for pack 1 at load time (vm.js
 * PACK1_CONDITION_PATCHES) so the two transferred branches fall through to
 * sub[6] -> fn 40 (switch 21) or sub[7] -> fn 2 when the panels are closed.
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

function queueFor({ profile, item = 52, cursorType = 1, switches = [] }, gamePack) {
  const session = new GameSession({
    mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile],
  });
  const map = session.mapsById.get(32);
  session.mapId = 32;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  return session.evaluateAndQueue(map, chunk, 7).map((entry) => entry.id);
}

test('Approved ROP1-B167 (S02-01): transferred screwdriver needs all three chips before Ending 14', () => {
  // Before the panels are unscrewed/filled: Muyeol and Seonho no longer reach
  // fn 37 / fn 38; they hit the normal no-reaction fallback fn 2.
  assert.deepEqual(queueFor({ profile: 8 }), [2]);
  assert.deepEqual(queueFor({ profile: 2 }), [2]);
  // A removed chip (switch 21) reaches the "insert the chips first" line fn 40.
  assert.deepEqual(queueFor({ profile: 8, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ profile: 2, switches: [21] }), [40]);

  // With all three chips inserted the transferred branches stay reachable
  // exactly as shipped (Muyeol -> fn 37, Seonho -> fn 38).
  assert.deepEqual(queueFor({ profile: 8, switches: [18, 19, 20] }), [37]);
  assert.deepEqual(queueFor({ profile: 2, switches: [18, 19, 20] }), [38]);

  // Controls: the Seung-ah branches, the empty-hand examine branch and the
  // bare screwdriver branch keep their shipped targets.
  assert.deepEqual(queueFor({ profile: 5 }), [2]);
  assert.deepEqual(queueFor({ profile: 5, switches: [21] }), [40]);
  assert.deepEqual(queueFor({ profile: 5, switches: [18, 19, 20] }), [36]);
  assert.deepEqual(queueFor({ profile: 8, cursorType: 0 }), [44]);
  assert.deepEqual(queueFor({ profile: 0 }), [2]);
});

test('Approved ROP1-B167 (S02-01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  // The real pack-2..6 grammars cannot parse RoP1 map data at all, so pin the
  // loader's pack-1 guard with the same RoP1 grammar under another pack id and
  // the exact non-matching-table guard with one edited function id.
  const map = mapsJson.maps.find((entry) => entry.id === 32);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 7);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 7);
    const table = nodes.find((node) => node.kind === 'branch' && node.branches.length === 12);
    assert.ok(table, `pack ${id} parses Map 32 chunk 7`);
    assert.equal(table.branches[3].length, 4, `pack ${id} leaves sub[3] unpatched`);
    assert.equal(table.branches[4].length, 4, `pack ${id} leaves sub[4] unpatched`);
  }

  // A different asset (sub[3] targeting fn 36 instead of fn 37) is untouched.
  const edited = Uint8Array.from(bytes);
  const needle = [0xf0, 0x34, 0x25];
  const at = edited.findIndex((byte, index) => byte === needle[0]
    && edited[index + 1] === needle[1] && edited[index + 2] === needle[2]);
  assert.ok(at > 0, 'sub[3] fn 37 bytes present');
  edited[at + 2] = 0x24;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const editedNodes = p1.loadConditionChunk(map, edited, 7);
  const editedTable = editedNodes.find((node) => node.kind === 'branch' && node.branches.length === 12);
  assert.equal(editedTable.branches[3].length, 4, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B167 \(S02-01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-01/);
});
