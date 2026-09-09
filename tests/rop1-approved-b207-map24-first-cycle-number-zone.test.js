/**
 * Approved ROP1-B207 (S02-X09): Map 24 (2층 복도) event 10 (the number painted
 * on the corridor wall, sprite 7, os/_SPR_ANI_70) — the first-cycle entry
 * functions 1 and 3 set motion 1, whose collision record is a mirrored frame
 * (SS_LoadSpriteDataColl 0x5d604: x 10, y 0, w -20, h -13); checkCollision
 * 0x2ff8c compares signed extents and can never hit it, so the first-cycle
 * arm F28 ("486") can never be selected. From the second cycle the entry sets
 * motion 2 (x -9, y -11, w 19, h 12) and F27 ("415") is selectable.
 *
 * Native evidence: EventMgr_doInterpreteEvent 0x390b4 / doInterpreteSubEvent
 * 0x391a0 pick chunk 10 (VFS 0x4b162, ff03030301f80108f7011b1c): branch 2
 * (no COND 7) -> F28; the entry chunk 0 (VFS 0x4b089) branches 1 and 3 queue
 * F1/F3 (motion 1) only in the first cycle. The port (pack 1 only) creates a
 * script-side event zone at the motion-2 box inside those two branches, so
 * later cycles keep the shipped sprite box and function 27.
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

function numberContact(session) {
  session.game.cursor = { x: 104, y: 91 };
  const input = new NativeCursorInput();
  return checkNativeCursorContact(input, session.snapshot(), session.mapsById.get(24), session.nativeCursorSpriteDefs);
}

function numberSession({ clearCount = 0, switches = [113, 114] } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(24);
  drain(session);
  return session;
}

function eventQueue(chunkId, { cursorType = 0, clearCount = 0, switches = [], gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount });
  const map = session.mapsById.get(24);
  session.mapId = 24;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

function signature(branch) {
  return branch.map((node) => node.kind === 'func' ? `f${node.id}` : `c${node.code}[${Array.from(node.operands).join(',')}]`).join(' ');
}

test('Approved ROP1-B207 (S02-X09): the first-cycle number stays selectable and plays function 28', () => {
  const session = numberSession();
  assert.equal(session.game.spriteMotions['7'], 1, 'first cycle sets the mirrored motion 1');
  assert.deepEqual(session.game.zones[0], { x: 100, y: 85, w: 19, h: 12, eventId: 10, enabled: true });
  const hit = numberContact(session).hit;
  assert.deepEqual(hit, { kind: 'zone', index: 0, eventId: 10 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 70),
    'function 28 ("486") played its line');
  assert.equal(session.select, null, 'no choice was opened');

  // Continue restores the first-cycle banks and re-runs the entry branch.
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(), { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  assert.equal(continued.game.spriteMotions['7'], 1);
  assert.deepEqual(numberContact(continued).hit, { kind: 'zone', index: 0, eventId: 10 });
});

test('Approved ROP1-B207 (S02-X09): the second cycle keeps the shipped sprite box and function 27', () => {
  const session = numberSession({ clearCount: 1 });
  assert.equal(session.game.spriteMotions['7'], 2, 'later cycles set motion 2');
  assert.equal(session.game.zones.some((zone) => zone.eventId === 10), false,
    'no first-cycle number zone is created');
  const hit = numberContact(session).hit;
  assert.deepEqual(hit, { kind: 'sprite', index: 7, eventId: 10 });
  assert.equal(session.inspect(hit.eventId), true);
  drain(session);
  assert.ok(session.effects.some((effect) => effect.type === 'textbox' && effect.textId === 69),
    'function 27 ("415") played its line');
  assert.deepEqual(eventQueue(10, { clearCount: 1, switches: [113, 114] }), [27]);
  assert.deepEqual(eventQueue(10, { clearCount: 0, switches: [113, 114] }), [28]);
});

test('Approved ROP1-B207 (S02-X09): branches 1 and 3 create the zone, other states do not', () => {
  // Branch 1 (bits 113, 119, 114 in the first cycle) also sets motion 1.
  const via119 = numberSession({ switches: [113, 114, 119] });
  assert.equal(via119.game.spriteMotions['7'], 1);
  assert.deepEqual(numberContact(via119).hit, { kind: 'zone', index: 0, eventId: 10 });
  // Before the number is shown (bits 113/114 clear) no zone is created.
  const early = numberSession({ switches: [] });
  assert.equal(early.game.zones.some((zone) => zone.eventId === 10), false,
    'no number zone exists before the number is shown');
  assert.equal(numberContact(early).hit, null);
});

test('Approved ROP1-B207 (S02-X09): re-entry and Continue keep the number zone before and after it is shown', () => {
  // Before the number is shown (bits 113/114 clear) the entry creates no zone.
  let early = numberSession({ switches: [] });
  const earlyState = () => {
    assert.equal(early.game.zones.some((zone) => zone.eventId === 10), false,
      'no number zone before the number is shown');
    assert.equal(numberContact(early).hit, null);
  };
  earlyState();
  early.loadMap(3);
  drain(early);
  early.loadMap(24);
  drain(early);
  earlyState();
  early = GameSession.importCheckpoint(early.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(early);
  earlyState();

  // After the number is shown, both first-cycle entry branches recreate it.
  let session = numberSession();
  const shownState = (target) => {
    assert.equal(target.game.spriteMotions['7'], 1);
    assert.deepEqual(numberContact(target).hit, { kind: 'zone', index: 0, eventId: 10 });
  };
  shownState(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  shownState(session);
  session = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(session);
  shownState(session);

  // The same lifecycle holds after function 28 (the "486" line).
  assert.equal(session.inspect(10), true);
  drain(session);
  session.loadMap(3);
  drain(session);
  session.loadMap(24);
  drain(session);
  shownState(session);
  const continued = GameSession.importCheckpoint(session.exportCheckpoint(),
    { mapsJson, spritesJson, imageDimensions });
  drain(continued);
  shownState(continued);
});

test('Approved ROP1-B207 (S02-X09): packs 2-6 and a non-matching chunk keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 24);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 0)[0];
    assert.deepEqual(table.branches.map(signature), [
      'c11[113,119,114] c7[1] f0',
      'c11[113,119,114] f1',
      'c11[113,114,255] c7[1] f2',
      'c11[113,114,255] f3',
      'c11[118,255,255] f4',
      'c11[111,255,255] f5',
      'c7[1] f6',
      'f7',
    ], `pack ${id} keeps the shipped entry table`);
  }

  const edited = Uint8Array.from(bytes);
  assert.equal(edited[11], 0x71, 'shipped first branch switch 113');
  edited[11] = 0x70;
  const session = new GameSession({ mapsJson, spritesJson });
  const table = session.loadConditionChunk(map, edited, 0)[0];
  assert.deepEqual(table.branches.map(signature)[0], 'c11[112,119,114] c7[1] f0', 'the edited branch is left as parsed');
  assert.deepEqual(table.branches.map(signature)[1], 'c11[113,119,114] f1', 'no zone is inserted into branch 1');
  assert.deepEqual(table.branches.map(signature)[3], 'c11[113,114,255] f3', 'no zone is inserted into branch 3');
});
