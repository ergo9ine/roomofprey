/**
 * Approved ROP1-B200 (S02-X02): Map 1 (5층 사무실) event 6 (overturned waste
 * bin, zone 2) has only the shipped branches C11(7) -> F13 (already searched)
 * and the unconditional F14 (bare-hand action: lighter item 1 + bit 7). No
 * branch reads the cursor type, so using any held item on the bin queues the
 * bare-hand F14 and hands out the lighter instead of the wrong-item line F10
 * the neighbouring objects use.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 dispatches COND 11
 * (0x3911c -> EventMgr_onConditions 0x38cc8 / EventMgr_onCondDefaultSw
 * 0x386d8) and COND 6 (0x38e88 compares the byte read by COND 6 with
 * Cursor_getCursorType 0x300a4); EventMgr_doInterpreteSubEvent 0x391a0 stops
 * at the first branch that queues. Chunk 6 of map 1 (VFS 0x25a69,
 * ff020501f307ffff0d0e) has no COND 6. The port (pack 1 only) inserts
 * COND 6(1) -> fn 10 before the shipped branches.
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

const BIN_STATE = [1, 2, 3, 4, 6, 8];

function binSession({ item = 2, cursorType = 1, switches = BIN_STATE } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, nativeUseData: [item, 0, 0] });
  session.game.itemSlots = item === 0 ? [] : [item];
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(1);
  drain(session);
  session.game.cursorType = cursorType;
  return session;
}

function eventQueue(chunkId, { item = 0, cursorType = 1, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(1);
  session.mapId = 1;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B200 (S02-X02): an item on the waste bin plays the wrong-item line, not the lighter', () => {
  const session = binSession();
  assert.equal(session.inspect(6), true);
  drain(session);
  assert.equal(session.game.itemSlots.includes(1), false, 'the held item does not take the lighter');
  assert.equal(session.game.itemSlots.includes(2), true, 'the held candle is untouched');
  assert.equal(session.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 0, 'bit 7 stays clear');

  // Control: the bare hand keeps the shipped action branch and still takes
  // the lighter through the real event dispatch.
  const bare = binSession({ item: 0, cursorType: 0 });
  assert.equal(bare.inspect(6), true);
  drain(bare);
  assert.equal(bare.game.itemSlots.includes(1), true, 'the bare hand still takes the lighter');
  assert.equal(bare.game.eventBytes[7 >> 3] & (1 << (7 & 7)), 1 << (7 & 7), 'bit 7 is set');
});

test('Approved ROP1-B200 (S02-X02): after the bin is emptied the held item still gets fn 10', () => {
  // Branch selection through the real chunk evaluator: bit 7 selects F13 for
  // the bare hand and must select the wrong-item F10 for a held item.
  assert.deepEqual(eventQueue(6, { item: 2, switches: [...BIN_STATE, 7] }), [10]);
  assert.deepEqual(eventQueue(6, { cursorType: 0, switches: [...BIN_STATE, 7] }), [13]);
  assert.deepEqual(eventQueue(6, { cursorType: 0, switches: BIN_STATE }), [14]);
});

test('Approved ROP1-B200 (S02-X02): packs 2-6 and a non-matching chunk keep the shipped branch', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 6);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 6)
      .find((node) => node.kind === 'branch' && node.branches.length === 2);
    assert.equal(table.branches.length, 2, `pack ${id} keeps two shipped branches`);
    assert.equal(table.branches[0].at(-1).id, 13, `pack ${id} keeps the shipped first branch`);
  }

  const edited = Uint8Array.from(bytes);
  assert.equal(edited.at(-1), 0x0e, 'shipped F14 byte');
  edited[edited.length - 1] = 0x0f;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 6)
    .find((node) => node.kind === 'branch' && node.branches.length === 2);
  assert.equal(table.branches.length, 2, 'a non-matching chunk is left untouched');

  // The production evaluator on a different asset keeps the shipped action
  // branch (the correction is keyed by the complete shipped chunk bytes).
  const editedMaps = JSON.parse(JSON.stringify(mapsJson));
  editedMaps.maps.find((entry) => entry.id === 1).conditions.chunks.find((entry) => entry.id === 6).hex
    = Buffer.from(edited).toString('hex');
  const editedSession = new GameSession({ mapsJson: editedMaps, spritesJson, nativeUseData: [2, 0, 0] });
  const editedMap = editedSession.mapsById.get(1);
  editedSession.mapId = 1;
  editedSession.game.cursorType = 1;
  editedSession.game.triggerType = 1;
  for (const sw of BIN_STATE) setSwitchEvent(editedSession.game, sw, 1);
  assert.deepEqual(editedSession.evaluateAndQueue(editedMap, editedMap.conditions.chunks.find((entry) => entry.id === 6), 6)
    .map((entry) => entry.id), [15], 'the edited asset keeps the shipped action branch');
});
