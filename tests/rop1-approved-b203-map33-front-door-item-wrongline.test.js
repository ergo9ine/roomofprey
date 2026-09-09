/**
 * Approved ROP1-B203 (S02-X05): Map 33 (1층 현관) event 2 (the closed front
 * door, door 0) has only C11(153) -> F2 (door open / ending) and the
 * unconditional F3 (the 58-line final scene with the last choice). No branch
 * reads the cursor type, so using any held item on the closed door (where the
 * item cursor stays) starts the final scene instead of the wrong-item line F8
 * the neighbouring objects use.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11
 * (0x3911c -> EventMgr_onConditions 0x38cc8 / EventMgr_onCondDefaultSw
 * 0x386d8) and COND 6 (0x38e88 compares the byte read by COND 6 with
 * Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent 0x391a0 stops
 * at the first branch that queues. Chunk 2 of map 33 (VFS 0x52c32,
 * ff020501f399ffff0203) has no COND 6. The port (pack 1 only) inserts
 * COND 6(1) -> fn 8 before the shipped branches.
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
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const DOOR_STATE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21, 22, 23, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 69];

function doorSession({ item = 39, cursorType = 1, switches = DOOR_STATE } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [50] : [item, 50];
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(33);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue({ item = 0, cursorType = 1, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(33);
  session.mapId = 33;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  return session.evaluateAndQueue(map, chunk, 2).map((entry) => entry.id);
}

test('Approved ROP1-B203 (S02-X05): an item on the closed front door plays the wrong-item line', () => {
  const session = doorSession();
  assert.equal(session.inspect(2), true);
  assert.equal(session.dialogue?.textId, 119, 'fn 8 wrong-item text is playing');
  drain(session);
  assert.equal(session.select, null, 'the final scene and its last choice did not start');

  // Control: the bare hand keeps the shipped final scene F3 (it starts with
  // the camera move, before its first text).
  const bare = doorSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(2), true);
  assert.equal(bare.dialogue, null, 'fn 3 starts with its camera command, not fn 8 text');
  assert.equal(bare.wait, 'camera');
  drain(bare);
});

test('Approved ROP1-B203 (S02-X05): the opened-door ending and foot cursor keep their targets', () => {
  // An open sentinel door selects the foot cursor (Cursor_CheckObject
  // 0x30870 -> Cursor_ChangeFootCursor), so cursorType 2 reaches F2.
  assert.deepEqual(eventQueue({ item: 39, cursorType: 2, switches: [153] }), [2]);
  assert.deepEqual(eventQueue({ item: 39, switches: [153] }), [8]);
  assert.deepEqual(eventQueue({ cursorType: 0, switches: [153] }), [2]);
  assert.deepEqual(eventQueue({ cursorType: 0 }), [3]);
});

test('Approved ROP1-B203 (S02-X05): packs 2-6 and a non-matching chunk keep the shipped branch', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 33);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 2);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 2)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} keeps two shipped branches`);
    assert.equal(table.branches[0].at(-1).id, 2, `pack ${id} keeps the shipped opened-door branch`);
  }

  const edited = Uint8Array.from(bytes);
  edited[edited.length - 1] = 0x04;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 2)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'a non-matching chunk is left untouched');

  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 33).conditions.chunks.find((entry) => entry.id === 2).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [39, 0, 0] });
  const editedMap = editedSession.mapsById.get(33);
  editedSession.mapId = 33;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 2), 2)
    .map((entry) => entry.id), [4], 'the edited asset keeps the shipped bare branch');
});
