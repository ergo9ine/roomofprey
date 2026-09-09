/**
 * Approved ROP1-B270 (S02-04): Map 3 (hospital room) wall-numbers zone 4
 * (event 8, F16) and placed sprite 1 (event 18, the wall tile "4").
 * Native evidence: Cursor_CheckObject 0x30510 scans placed sprites
 * (0x30648..0x30738) before zones (0x30740..), so sprite 1 wins inside zone 4.
 * Shipped C18 = BR[c13(1) c11(18,19) f30 | c13(1) c6(1) f7 |
 * c13(1) c11(18) f31]: before bit 18 the bare hand queues nothing. F11/F12
 * hide zone 4 with o33(6,4,0) when bit 18 is set, but C0 re-hides only
 * through BR[c11(17,18,19) f0 | ...], so re-entry with bit 18 = 1 and bit 19 = 0
 * resurrects zone 4. The port appends c13(1) -> f16 to C18 and hides zone 4
 * whenever switch 18 is on in C0 through a separate trailing node, leaving
 * the shipped 4-arm table (F0/F1/F2 door[0].state and NG+ o55/o56) native:
 * EventMgr_doInterpreteSubEvent 0x391a0..0x39290 stops at the first branch
 * queuing a function, so splicing c11(18) -> f0 into the table would divert
 * F1/F2 and open door 0 early.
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

function queueFor({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 18);
  return session.evaluateAndQueue(map, chunk, 18).map((entry) => entry.id);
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

function enteredWith(switches, clearCount = 0) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(3);
  drain(session);
  return session;
}

test('Approved ROP1-B270 (S02-04): bare-hand OK on sprite 1 plays F16 before switch 18', () => {
  assert.deepEqual(queueFor({ cursorType: 0, switches: [] }), [16]);
  // The item cursor still gets the wrong-item line F7.
  assert.deepEqual(queueFor({ cursorType: 1, switches: [] }), [7]);
  // Controls: the completed states keep their shipped targets.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18, 19] }), [30]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18] }), [31]);
  assert.deepEqual(queueFor({ cursorType: 1, switches: [18, 19] }), [7]);
});

test('Approved ROP1-B270 (S02-04): zone 4 stays hidden on re-entry once switch 18 is on', () => {
  const drained = enteredWith([18]);
  assert.equal(drained.game.objShow['6:4'], false);
  // The shipped C0 branches stay native: F1 (not F0) runs at clearCount 0,
  // so door 0 stays closed until tile "4" (F31) sets switch 19.
  assert.equal(drained.game.doors[0].state, 0);
  drained.game.cursor = { x: 175, y: 25 };
  const drainedInput = new NativeCursorInput();
  const drainedContact = checkNativeCursorContact(drainedInput, drained.snapshot(), drained.mapsById.get(3), drained.nativeCursorSpriteDefs);
  assert.equal(drainedContact.mode, 'examine');
  // NG+ entry keeps F2 (o55/o56) and still hides through the separate node.
  const ngPlus = enteredWith([18], 1);
  assert.equal(ngPlus.game.objShow['6:4'], false);
  assert.equal(ngPlus.game.doors[0].state, 0);
  drained.game.cursor = { x: 120, y: 20 };
  const input = new NativeCursorInput();
  const contact = checkNativeCursorContact(input, drained.snapshot(), drained.mapsById.get(3), drained.nativeCursorSpriteDefs);
  assert.equal(contact.hit, null);
  // Full state still hides, and the untouched room still answers F16's zone.
  assert.equal(enteredWith([17, 18, 19]).game.objShow['6:4'], false);
  const fresh = enteredWith([]);
  assert.equal(fresh.game.objShow['6:4'], undefined);
  fresh.game.cursor = { x: 120, y: 20 };
  const freshInput = new NativeCursorInput();
  const freshContact = checkNativeCursorContact(freshInput, fresh.snapshot(), fresh.mapsById.get(3), fresh.nativeCursorSpriteDefs);
  assert.deepEqual(freshContact.hit, { kind: 'zone', index: 4, eventId: 8 });
});

test('Approved ROP1-B270 (S02-04): packs 2-6 keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk18 = map.conditions.chunks.find((entry) => entry.id === 18);
  const bytes18 = Uint8Array.from(Buffer.from(chunk18.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes18, 18).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 3 chunk 18`);
    assert.equal(table.branches.length, 3, `pack ${id} keeps shipped branches`);
  }
  const chunk0 = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes0 = Uint8Array.from(Buffer.from(chunk0.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes0, 0).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 3 chunk 0`);
    assert.equal(table.branches.length, 4, `pack ${id} keeps shipped branches`);
  }
  // Pack 1 keeps the shipped 4-arm table byte-for-byte and re-hides through a
  // trailing node instead of splicing c11(18) -> f0 into the table.
  {
    const session = new GameSession({ mapsJson, spritesJson });
    const nodes = session.loadConditionChunk(map, bytes0, 0);
    const tables = nodes.filter((node) => node.kind === 'branch');
    assert.equal(tables.length, 2, 'pack 1 chunk 0 has the shipped table plus the re-hide node');
    assert.equal(tables[0].branches.length, 4, 'pack 1 chunk 0 keeps the shipped 4-arm table');
    assert.equal(tables[1].branches.length, 1, 'the re-hide node has one arm');
    const arm = tables[1].branches[0];
    assert.equal(arm[0].kind, 'cond');
    assert.equal(arm[0].code, 11);
    assert.deepEqual(Array.from(arm[0].operands), [18, 255, 255]);
    assert.deepEqual(arm[1], { kind: 'func', id: 90 });
  }
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B270 \(S02-04\):/);
});
