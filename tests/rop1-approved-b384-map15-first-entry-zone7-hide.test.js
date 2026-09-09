/**
 * Approved ROP1-B384 (S02-V02): Map 15 (3층 / 곁방) first entry
 * (event switches 60 and 61 both 0) picks C0 branch F3 (clear count >= 1)
 * or F4 (clear count 0). Both hide zone 6 (op 33(6,6,0)) but omit
 * op 33(6,7,0), so zone 7 (event 10, 52,146 13x20) stays live while the
 * mannequin still hangs. Zone 7 is one pixel wider than zone 5, so 35
 * cursor points fit zone 7 without fitting zone 5, and confirming there
 * dispatches F21. Re-entry (F2) hides both zones.
 *
 * Native evidence: EvtObject_makeZoneObj 0x3a3dc via EventMgr_onConditions
 * c3 appends zones 5/6/7 enabled; Objects_setShow 0x5a5d4 kind 6 writes
 * _cEvtZone[idx*0x28+0x10]; shipped Map 15 F2 is
 * 2905210606002106070020641c, F3/F4 carry 21 06 06 00 with no 21 06 07 00.
 * The port (pack 1 only) hides zone 7 with a side effect after the shipped
 * op 33(6,6,0) and declares it in APPROVED_SIDE_EFFECTS
 * (src/game/vm.js); the decoded instruction list stays shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPROVED_SIDE_EFFECTS, GameSession } from '../src/game/vm.js';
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

function drain(session, limit = 2000) {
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

function firstEntry(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  setSwitchEvent(session.game, 60, 0);
  setSwitchEvent(session.game, 61, 0);
  session.loadMap(15);
  drain(session);
  return session;
}

function zone7HitCount(session) {
  let hits = 0;
  for (let x = 40; x <= 80; x++) {
    for (let y = 120; y <= 175; y++) {
      session.refreshNativeCursorContact({ x, y, type: 0 });
      const hit = session.nativeCursorInput.contact.hit;
      if (hit?.kind === 'zone' && hit.index === 7) hits++;
    }
  }
  return hits;
}

test('Approved ROP1-B384 (S02-V02): the first entry hides zone 7 like the re-entry branch', () => {
  for (const clearCount of [0, 1]) {
    const session = firstEntry(clearCount);
    assert.equal(session.game.objShow['6:6'], false, `clear count ${clearCount}: zone 6 is hidden`);
    assert.equal(session.game.objShow['6:7'], false, `clear count ${clearCount}: zone 7 is hidden`);
    assert.equal(zone7HitCount(session), 0, `clear count ${clearCount}: zone 7 takes no cursor point`);
  }
});

test('Approved ROP1-B384 (S02-V02): the decoded stream stays shipped and the side effect hides zone 7 after op 33(6,6,0)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(15);
  for (const funcId of [3, 4]) {
    const fn = session.decodeFunction(map, funcId);
    assert.equal(fn.length, 38, `function ${funcId} keeps the shipped instruction count (no insertion)`);
    const tail = fn.filter((ins) => ins.opcode === 33 || ins.opcode === 55 || ins.opcode === 32);
    assert.deepEqual(tail.map((ins) => [ins.opcode, Array.from(ins.operands)]), [
      [33, [6, 6, 0]],
      [55, [60, 1]],
      [32, [100]],
    ], `function ${funcId} ships op 33(6,6,0) with no op 33(6,7,0)`);
  }
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B384');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.zoneKind, side.zoneIndex, side.zoneVisible]),
    [[15, 3, 99, 33, [6, 6, 0], 'zone', 6, 7, 0], [15, 4, 99, 33, [6, 6, 0], 'zone', 6, 7, 0]]);
  assert.equal(firstEntry(1).game.objShow['6:7'], false, 'the production entry still hides zone 7 after the anchor');
});

test('Approved ROP1-B384 (S02-V02): the lowered mannequin still shows zone 7', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 60, 1);
  setSwitchEvent(session.game, 61, 1);
  session.loadMap(15);
  drain(session);
  assert.equal(session.game.objShow['6:7'], true, 'zone 7 is shown once the mannequin is lowered');
});

test('Approved ROP1-B384 (S02-V02): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 15);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const funcId of [3, 4]) {
      const hides = session.decodeFunction(map, funcId).filter((ins) => ins.opcode === 33 && ins.operands[0] === 6 && ins.operands[1] === 7 && ins.operands[2] === 0);
      assert.equal(hides.length, 0, `pack ${id} fn ${funcId} keeps the shipped stream`);
    }
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk4 = mutated.maps.find((entry) => entry.id === 15).functions.chunks.find((entry) => entry.id === 4);
  const bytes = Buffer.from(chunk4.hex, 'hex');
  bytes[1] = 0x00;
  chunk4.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 0 });
  const hides = session.decodeFunction(session.mapsById.get(15), 4)
    .filter((ins) => ins.opcode === 33 && ins.operands[1] === 7 && ins.operands[2] === 0);
  assert.equal(hides.length, 0, 'a non-matching function keeps the shipped stream');
  setSwitchEvent(session.game, 60, 0);
  setSwitchEvent(session.game, 61, 0);
  session.loadMap(15);
  drain(session);
  assert.notEqual(session.game.objShow['6:7'], false, 'a non-matching function runs no side effect and leaves zone 7 live');
  assert.equal(zone7HitCount(session), 35, 'a non-matching function still exposes the 35 zone-7 contacts');
});
