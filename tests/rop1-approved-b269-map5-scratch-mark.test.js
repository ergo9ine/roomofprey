/**
 * Approved ROP1-B269 (S02-01): Map 5 (field hands) floor scratch mark event 13.
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 iterates branch
 * alternatives in file order (loop 0x39228..0x3925c) and stops at the first
 * one that enqueues a function. VFS mf/_FILE_M_05 C13 =
 * BR[c6(1) f7 | c11(37) f8 | c11(33) f30 | c11(32) f17 | f31]; with bit 37 the
 * bare hand queues F8, which is 0 bytes, so EventMgr_tick 0x39380 ends the
 * event with no dialogue. The port drops the c11(37) -> f8 arm from C13 only,
 * so the scratch mark keeps answering F30 after the shutter unlock; C3 (the
 * shutter spot) keeps its empty F8 guard.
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

function queueFor({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  return session.evaluateAndQueue(map, chunk, 13).map((entry) => entry.id);
}

function queueC3For({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B269 (S02-01): scratch mark answers F30 after the shutter unlock', () => {
  // Bit 37 implies bit 33, so the dropped arm lands on F30.
  assert.deepEqual(queueFor({ switches: [32, 33, 37] }), [30]);
  // An item on the scratch mark still plays the wrong-item line F7.
  assert.deepEqual(queueFor({ cursorType: 1, switches: [32, 33, 37] }), [7]);
  // Controls: the other arms keep their shipped targets.
  assert.deepEqual(queueFor({ switches: [] }), [31]);
  assert.deepEqual(queueFor({ switches: [32] }), [17]);
  assert.deepEqual(queueFor({ switches: [33] }), [30]);
});

test('Approved ROP1-B269 (S02-01): shutter spot C3 keeps its empty F8 guard', () => {
  assert.deepEqual(queueC3For({ switches: [37] }), [8]);
  assert.deepEqual(queueC3For({ switches: [] }), [6]);
  assert.deepEqual(queueC3For({ cursorType: 1, switches: [37] }), [7]);
});

test('Approved ROP1-B269 (S02-01): packs 2-6 keep the shipped arm', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 13).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 5 chunk 13`);
    assert.equal(table.branches.length, 5, `pack ${id} keeps shipped branches`);
    assert.equal(table.branches[1].at(-1).id, 8, `pack ${id} keeps c11(37) arm`);
  }
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B269 \(S02-01\):/);
});
