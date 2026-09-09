/**
 * Approved ROP1-B283 (S02-V01): fourteen open door chunks omit the
 * COND 6(1) wrong-item guard, so an armed item walks through instead of
 * answering with the room wrong-item line.
 *
 * Native evidence: the door chunks for maps 7 (chunks 4..7), 19 (chunk 3)
 * and 35..42 ship no COND 6(1) (EventMgr_onConditions 0x38cc8 case 6 at
 * 0x38e88 returns 1 only for cursor type 1), so EventMgr_doInterpreteEvent
 * (0x390b4) selects the walk function (opcode 25) for the item cursor
 * exactly as for the bare hand; the doors are open (state 1) on entry.
 * The port answers the room wrong-item function (f18 on map 7, f7 on
 * map 19, the synthetic standard line f90 on maps 35..42) for the item
 * cursor, leaving the bare-hand/walk arms unchanged.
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

const WRONG = '}별다른 반응을 얻을 수 없었다.&';
const SYNTHETIC = 90;

// [mapId, chunkId, bareFn, wrongFn]
const CASES = [
  [7, 4, 11, 18],
  [7, 5, 12, 18],
  [7, 6, 13, 18],
  [19, 3, 10, 7],
  [35, 3, 2, SYNTHETIC],
  [36, 2, 1, SYNTHETIC],
  [36, 4, 3, SYNTHETIC],
  [37, 3, 2, SYNTHETIC],
  [38, 3, 2, SYNTHETIC],
  [39, 3, 2, SYNTHETIC],
  [41, 3, 2, SYNTHETIC],
  [41, 4, 3, SYNTHETIC],
  [42, 3, 2, SYNTHETIC],
];

function queueFor({ mapId, chunkId, cursorType = 1, foot = false, sw53 = null, gamePack }) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  if (sw53 !== null) setSwitchEvent(session.game, 53, sw53);
  if (foot) session.nativeCursorInput = { contact: { mode: 'foot' } };
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return { session, map, chunk };
}

function queued({ mapId, chunkId, ...rest }) {
  const { session, map, chunk } = queueFor({ mapId, chunkId, ...rest });
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B283 (S02-V01): an item cursor answers the wrong-item line on every listed door', () => {
  for (const [mapId, chunkId, bareFn, wrongFn] of CASES) {
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 1 }), [wrongFn], `M${mapId} C${chunkId} item`);
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 0 }), [bareFn], `M${mapId} C${chunkId} bare`);
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 1, foot: true }), [bareFn], `M${mapId} C${chunkId} foot`);
  }
});

test('Approved ROP1-B283 (S02-V01): the M7 conditional arm answers the wrong-item line either way', () => {
  for (const sw53 of [0, 1]) {
    assert.deepEqual(queued({ mapId: 7, chunkId: 7, cursorType: 1, sw53 }), [18], `M7 C7 item sw53=${sw53}`);
    assert.deepEqual(queued({ mapId: 7, chunkId: 7, cursorType: 0, sw53 }), [sw53 ? 14 : 15], `M7 C7 bare sw53=${sw53}`);
  }
});

test('Approved ROP1-B283 (S02-V01): the synthetic line plays through the real queue', () => {
  const { session, map, chunk } = queueFor({ mapId: 35, chunkId: 3, cursorType: 1 });
  session.evaluateAndQueue(map, chunk, 3);
  session.pump();
  assert.equal(session.wait, 'dialogue', 'the wrong-item line waits for the player');
  assert.equal(session.dialogue.rawText, WRONG, 'the standard wrong-item line');
  assert.equal(session.mapId, 35, 'no map change');
});

test('Approved ROP1-B283 (S02-V01): packs 2-6 keep the shipped walks', () => {
  for (const [mapId, chunkId, bareFn] of CASES) {
    const packSession = queued({ mapId, chunkId, cursorType: 1,
      gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } });
    assert.deepEqual(packSession, [bareFn], `pack 2 M${mapId} C${chunkId} walks`);
  }
});
