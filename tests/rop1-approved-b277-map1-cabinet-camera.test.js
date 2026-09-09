/**
 * Approved ROP1-B277 (S02-02): Map 1 event 9 (the cabinet) keeps its own
 * camera target after the weight is moved (switch 10).
 *
 * Native evidence: map 1 condition chunk 9 routes the bare hand to F16 once
 * switch 10 is set (c11(10) -> f16). F16 = 02 a5 00 56 00 25 ff 17 is
 * o2(165,86) o37(255,23) (EventMgr_setMovePos 0x380d0 ->
 * Map_setEvtSmoothCamera 0x4f250 clamps a centred camera to the map, so
 * (165,86) ends at camera x 9), while every other cabinet function F17..F23
 * starts with o2(98,87) (camera x 0). (165,86) is the centre of the
 * bookshelf zone of event 13, which uses F16 as well. The port plays a
 * synthetic equivalent of F16 with the cabinet target o2(98,87) (hex
 * 02 62 00 57 00 25 ff 17) on that arm; the bookshelf keeps F16.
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

function inspectSession({ switches = [], cursorType = 0, eventId = 9, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.enterMap(1);
  drainToCamera(session);
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  return session;
}

function drainToCamera(session, limit = 600) {
  const textIds = [];
  for (let i = 0; i < limit; i++) {
    if (session.dialogue) textIds.push(session.dialogue.textId);
    if (!session.busy) return textIds;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

test('Approved ROP1-B277 (S02-02): with switch 10 the cabinet keeps camera x 0 on text 23', () => {
  const session = inspectSession({ switches: [10] });
  assert.ok(session.inspect(9), 'the cabinet queues its event');
  const queued = session.funcQueue.map((entry) => entry.id);
  assert.deepEqual(queued, [90], 'the completed-state arm plays the synthetic cabinet function');
  drainToCamera(session);
  assert.deepEqual(session.camera, { x: 0, y: 0 }, 'the camera stays on the cabinet');
});

test('Approved ROP1-B277 (S02-02): the bookshelf still scrolls to x 9 and pre-switch state is unchanged', () => {
  const shelf = inspectSession({ switches: [10], eventId: 13 });
  assert.ok(shelf.inspect(13), 'the bookshelf queues its event');
  assert.deepEqual(shelf.funcQueue.map((entry) => entry.id), [16], 'the bookshelf keeps F16');
  drainToCamera(shelf);
  assert.deepEqual(shelf.camera, { x: 9, y: 0 }, 'the bookshelf scrolls to x 9');

  const before = inspectSession({ eventId: 9 });
  assert.ok(before.inspect(9), 'the cabinet queues its event before switch 10');
  assert.deepEqual(before.funcQueue.map((entry) => entry.id), [23], 'before switch 10 the bare hand keeps F23');
  drainToCamera(before);
  assert.deepEqual(before.camera, { x: 0, y: 0 }, 'the camera stays on the cabinet before switch 10');
});

test('Approved ROP1-B277 (S02-02): packs 2-6 keep the shipped F16 arm', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 9)
      .find((node) => node.kind === 'branch' && node.branches.length === 9);
    assert.equal(table.branches[0].at(-1).id, 16, `pack ${id} keeps shipped sub[0]`);
  }
});
