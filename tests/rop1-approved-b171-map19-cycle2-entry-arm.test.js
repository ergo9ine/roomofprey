/**
 * Approved ROP1-B171 (S02-V01): Map 19 (3층 / 거울의방) event 0 (room entry
 * after Minigame 1) — the APK's entry table omitted the cycle >= 1 arm that
 * the orphaned legacy event 10 carries: sub[0] COND 7(1) -> fn 28 (VFS
 * 0x46bb4, Muyeol str[58] "일단 어디다 적어 둬!"), with sub[1] fn 2 for
 * cycle 0. Event 0 at VFS mf/_FILE_M_19 +0x53 (0x467ce) instead goes straight
 * from CONST 11(80) -> fn 1 to CONST 11(76,105,255) -> fn 2, so fn 28 and
 * str[58] were unreachable on every cycle.
 *
 * Native evidence: MiniGame_ExitMiniGame 0x54234 sets MINIGAME_SUC_SWITCH[1]
 * (switch 105) and reloads the room, which dispatches event 0
 * (EventMgr_onMsgMapEvent 0x39380); EventMgr_doInterpreteSubEvent 0x391a0
 * picks the first branch that enqueues (loop 0x39228..0x3925c). The port
 * inserts COND 7(1) & COND 11(76,105,255) -> fn 28 before sub[2] for pack 1.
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

function queueFor({ clearCount = 0, switches = [] }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(19);
  session.mapId = 19;
  session.game.triggerType = 255;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  return session.evaluateAndQueue(map, chunk, 0).map((entry) => entry.id);
}

test('Approved ROP1-B171 (S02-V01): Map 19 entry plays fn 28 on cycle >= 1 and fn 2 on cycle 0', () => {
  assert.deepEqual(queueFor({ clearCount: 1, switches: [76, 105] }), [28]);
  assert.deepEqual(queueFor({ clearCount: 2, switches: [76, 105] }), [28]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [76, 105] }), [2]);

  // Controls: the other entry arms keep their shipped order and targets.
  assert.deepEqual(queueFor({ clearCount: 1, switches: [84] }), [0]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [80] }), [1]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [75] }), [3]);
  assert.deepEqual(queueFor({ clearCount: 1, switches: [] }), [4]);
  assert.deepEqual(queueFor({ clearCount: 0, switches: [] }), [5]);
});

test('Approved ROP1-B171 (S02-V01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 19);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 0)
      .find((node) => node.kind === 'branch' && node.branches.length === 6);
    assert.equal(table.branches[2].at(-1).id, 2, `pack ${id} keeps sub[2] first`);
    assert.equal(table.branches.length, 6, `pack ${id} has no inserted cycle arm`);
  }

  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x54
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x00);
  assert.ok(at > 0, 'sub[0] COND 11(84) -> fn 0 bytes present');
  edited[at + 4] = 0x06;
  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, edited, 0)
    .find((node) => node.kind === 'branch' && node.branches.length === 6);
  assert.equal(table.branches.length, 6, 'non-matching table is left untouched');

  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B171 \(S02-V01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-V01/);
});
