/**
 * Approved ROP1-B199 (S02-X01): Map 5 (5층 / 창고안쪽) event 8 -> function 17
 * (the floor scratch marks) leaves event 12's gap zone (zone index 9) shown
 * and event 10's cabinet zone (zone index 7) hidden, although the cabinet has
 * not been pulled out yet (bit 34 clear). The player can then use the antenna
 * (item 17) on the gap and fish the key out of it before the cabinet scene
 * (function 24) and the intended key discovery (function 29) happen; a
 * re-entry in the same switch state loads entry function 2 which writes the
 * opposite (zone 7 shown, zone 9 hidden).
 *
 * Native evidence: EventMgr_setObjScript 0x384ac case 33 (0x384d8) reads three
 * bytes and tail-calls Objects_setShow 0x5a5d4; kind 6 writes the show byte at
 * _cEvtZone[index*0x28+0x10] (0x5a604), the byte Cursor_CheckObject reads at
 * 0x307bc. The shipped function 17 (VFS 0x2b2f7,
 * 25001f030086005d000e020425ff2025ff2125ff222106070021060901381a02372101)
 * ends with 21 06 07 00 / 21 06 09 01. EventMgr_doInterpreteEvent 0x390b4 /
 * EventMgr_doInterpreteSubEvent 0x391a0 pick the first branch that queues:
 * chunk 12 (VFS 0x2b14f, ff0405050305f324ffff1bf801f0111cf80107f322ffff1d)
 * branch 1 C6(1) & C14(17) -> F28 has no COND 11(34), unlike its sibling
 * branch 3 C11(34) -> F29.
 *
 * The port (pack 1 only) writes the entry function 2 form 21 06 07 01 /
 * 21 06 09 00 into function 17 and adds COND 11(34) to the antenna branch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent } from '../src/game/state.js';
import { NativeCursorInput, checkNativeCursorContact } from '../src/game/player-actions.js';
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

function eventQueue(mapId, chunkId, { item = 0, profile = 0, cursorType = 1, triggerType = 1, switches = [], clearCount = 0, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, profile], clearCount });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

function inspectAtPile(session, x, y) {
  session.game.cursor = { x, y };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(session.mapId), session.nativeCursorSpriteDefs);
}

test('Approved ROP1-B199 (S02-X01): the scratch marks keep the cabinet zone and hide the gap until bit 34', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  for (const sw of [29, 30, 31, 32]) setSwitchEvent(session.game, sw, 1);
  session.loadMap(5);
  drain(session);
  const map = session.mapsById.get(5);

  // Event 8 (the floor marks) queues function 17 through the shipped table.
  const queued = session.evaluateAndQueue(map, map.conditions.chunks.find((entry) => entry.id === 8), 8);
  assert.deepEqual(queued.map((entry) => entry.id), [17]);
  drain(session);
  assert.equal(session.game.objShow['6:7'], true, 'cabinet zone (index 7, event 10) stays shown');
  assert.equal(session.game.objShow['6:9'], false, 'gap zone (index 9, event 12) stays hidden');
  assert.equal(session.game.eventBytes[33 >> 3] & (1 << (33 & 7)), 1 << (33 & 7), 'bit 33 is set');

  // The cabinet is selectable and the real event 10 queues function 24.
  const cabinet = inspectAtPile(session, 118, 30);
  assert.deepEqual(cabinet.hit, { kind: 'zone', index: 7, eventId: 10 });
  assert.equal(session.inspect(10), true);
  drain(session);
  assert.equal(session.game.objShow['6:7'], false, 'function 24 hides the cabinet zone');
  assert.equal(session.game.objShow['6:9'], true, 'function 24 shows the gap zone');
  assert.equal(session.game.eventBytes[34 >> 3] & (1 << (34 & 7)), 1 << (34 & 7), 'bit 34 is set');

  // With the cabinet pulled, the antenna on the gap hands out the key.
  session.game.cursorType = 1;
  session.game.useData = [17, 0, 0];
  const gap = session.evaluateAndQueue(map, map.conditions.chunks.find((entry) => entry.id === 12), 12);
  assert.deepEqual(gap.map((entry) => entry.id), [28]);
  drain(session);
  assert.ok(session.game.itemSlots.includes(18), 'the key (item 18) was acquired');
  assert.equal(session.game.eventBytes[36 >> 3] & (1 << (36 & 7)), 1 << (36 & 7), 'bit 36 is set');
});

test('Approved ROP1-B199 (S02-X01): the antenna branch requires bit 34', () => {
  const before = { item: 17, switches: [29, 30, 31, 32, 33, 35] };
  const after = { item: 17, switches: [29, 30, 31, 32, 33, 34, 35] };
  // Controls: the bare hand keeps its shipped empty-gap and completed-gap lines.
  assert.deepEqual(eventQueue(5, 12, before), [7]);
  assert.deepEqual(eventQueue(5, 12, after), [28]);
  assert.deepEqual(eventQueue(5, 12, { ...before, cursorType: 0 }), []);
  assert.deepEqual(eventQueue(5, 12, { ...after, cursorType: 0 }), [29]);
  // A wrong item on the opened gap still plays the wrong-item line.
  assert.deepEqual(eventQueue(5, 12, { item: 12, switches: [36] }), [7]);
});

test('Approved ROP1-B199 (S02-X01): packs 2-6 and a non-matching chunk keep the shipped bytes', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 12);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 17);
    assert.deepEqual(Array.from(fn.find((ins) => ins.offset === 21).operands), [6, 7, 0], `pack ${id} function 17 zone 7 write`);
    assert.deepEqual(Array.from(fn.find((ins) => ins.offset === 25).operands), [6, 9, 1], `pack ${id} function 17 zone 9 write`);
    const table = session.loadConditionChunk(map, bytes, 12)
      .find((node) => node.kind === 'branch' && node.branches.length === 4);
    const antenna = table.branches.find((branch) => branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`).join(' ') === 'c6 c14 f28');
    assert.deepEqual(antenna.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`),
      ['c6[1]', 'c14[17]', 'f28'], `pack ${id} keeps the shipped antenna branch`);
  }

  // A different asset (the sibling branch's function id) is left untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0xf3 && edited[index + 1] === 0x22
    && edited[index + 2] === 0xff && edited[index + 3] === 0xff && edited[index + 4] === 0x1d);
  assert.ok(at > 0, 'shipped sibling branch bytes present');
  edited[at + 4] = 0x1e;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 12)
    .find((node) => node.kind === 'branch' && node.branches.length === 4);
  const antenna = table.branches.find((branch) => branch.at(-1).kind === 'func' && branch.at(-1).id === 28);
  assert.deepEqual(antenna.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}`), ['c6', 'c14', 'f28'],
    'a non-matching chunk keeps the shipped antenna branch');
});
