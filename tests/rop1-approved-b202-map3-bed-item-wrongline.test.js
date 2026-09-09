/**
 * Approved ROP1-B202 (S02-X04): Map 3 (5층 병실) event 16 (bed sheet sprite 4)
 * is the bare stream C13(1) -> F25 with no cursor branch, so using any held
 * item on the bed queues the bare-hand action F25 and hands out the spanner
 * (item 12, bit 21) instead of the wrong-item line F7 the neighbouring
 * pick-ups use (event 15 here and map 4 event 7 carry COND 6(1)).
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 13
 * (trigger-type equality) and COND 6 (0x38e88 compares the byte read by
 * COND 6 with Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent
 * 0x391a0 stops at the first branch that queues. Chunk 16 of map 3
 * (VFS 0x2803c, f10119) is the stream C13(1) F25. The port (pack 1 only)
 * replaces it with the two-branch form C13(1) & C6(1) -> F7 / C13(1) -> F25.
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
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

const BED_STATE = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20];

function bedSession({ item = 9, cursorType = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [] : [item, 10];
  for (const sw of BED_STATE) setSwitchEvent(session.game, sw, 1);
  session.loadMap(3);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue({ item = 0, cursorType = 1, triggerType = 1, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  return session.evaluateAndQueue(map, chunk, 16).map((entry) => entry.id);
}

test('Approved ROP1-B202 (S02-X04): an item on the bed does not take the spanner', () => {
  const session = bedSession();
  assert.equal(session.inspect(16), true);
  drain(session);
  assert.equal(session.game.itemSlots.includes(12), false, 'the held item does not take the spanner');
  assert.equal(session.game.eventBytes[21 >> 3] & (1 << (21 & 7)), 0, 'bit 21 stays clear');

  // Control: the bare hand keeps the shipped action and still takes the spanner.
  const bare = bedSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(16), true);
  drain(bare);
  assert.equal(bare.game.itemSlots.includes(12), true, 'the bare hand still takes the spanner');
  assert.equal(bare.game.eventBytes[21 >> 3] & (1 << (21 & 7)), 1 << (21 & 7), 'bit 21 is set');
});

test('Approved ROP1-B202 (S02-X04): the cursor and trigger branches keep their shipped targets', () => {
  assert.deepEqual(eventQueue({ item: 9 }), [7]);
  assert.deepEqual(eventQueue({ cursorType: 0 }), [25]);
  assert.deepEqual(eventQueue({ item: 9, triggerType: 0 }), []);
  assert.deepEqual(eventQueue({ cursorType: 0, triggerType: 0 }), []);
});

test('Approved ROP1-B202 (S02-X04): packs 2-6 and a non-matching chunk keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 16);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const nodes = session.loadConditionChunk(map, bytes, 16);
    assert.deepEqual(nodes.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`),
      ['c13', 'f25'], `pack ${id} keeps the shipped stream`);
  }

  const edited = Uint8Array.from(bytes);
  edited[2] = 0x1a;
  const session = new GameSession({ mapsJson, spritesJson });
  const nodes = session.loadConditionChunk(map, edited, 16);
  assert.deepEqual(nodes.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`),
    ['c13', 'f26'], 'a non-matching chunk keeps the shipped stream');

  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 3).conditions.chunks.find((entry) => entry.id === 16).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [9, 0, 0] });
  const editedMap = editedSession.mapsById.get(3);
  editedSession.mapId = 3;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 16), 16)
    .map((entry) => entry.id), [26], 'the edited asset keeps the shipped bare stream');
});
