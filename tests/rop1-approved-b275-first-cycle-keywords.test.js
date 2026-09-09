/**
 * Approved ROP1-B275 (S12-V01): five unguarded first-entry registrations.
 * Native evidence: EventMgr_setSwitch 0x381b0..0x381dc (opcode 56) stores
 * the operand silently whenever the old keyword state is <= 1 (bl 0x3b784
 * getSwitchKeyword, bgt 0x38184; bl 0x3b7b4 setSwitchKeyword) and reaches
 * the acquisition popup (bl 0x35570, bl 0x35d3c) only for value 2.
 * EventMgr_onConditions 0x38eb4..0x38edc makes condition 7 the signed clear
 * count >= operand test (cmp, movlt 0, movge 1). 35 of the 40 op56(id,1)
 * sites sit behind C7(1) (e.g. map 1 chunk 0 `c7[1] f4`, map 24 chunk 0
 * `c7[1] f6`), but maps 27 chunk 0 (default f5), 28 chunk 0 (default f1),
 * 30 chunk 0 (default f2) and 31 chunk 0 (default f2) carry no condition 7,
 * so the APK registers keywords 45/74/75/76/77 as state 1 on first entry.
 * Keyword 53 itself (granted only with clear count >= 1) presents the
 * registration as a second-cycle feature. The port suppresses the five
 * registration writes while the clear count is 0 (S12-01 keeps the op56
 * instructions and their frame yields).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { getSwitchKeyword, getSwitchEvent } from '../src/game/state.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 2000) {
  let sawPopup = null;
  for (let n = 0; n < limit; n++) {
    if (session.popup) sawPopup = { ...session.popup };
    const v = session.snapshot();
    if (v.status !== 'waiting') return { sawPopup, status: v.status };
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drain did not finish');
}

test('Approved ROP1-B275 (S12-V01): first entry leaves the five keywords absent at clear count 0, registered at 1', () => {
  const expected = new Map([
    [28, [74]], [27, [45]], [30, [75]], [31, [76, 77]],
  ]);
  for (const [mapId, ids] of expected) {
    for (const clearCount of [0, 1]) {
      const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
      session.loadMap(mapId);
      drain(session);
      for (const id of ids) {
        assert.equal(getSwitchKeyword(session.game, id), clearCount === 0 ? 0 : 1,
          `map ${mapId} keyword ${id} at clear count ${clearCount}`);
      }
    }
  }
});

test('Approved ROP1-B275 (S12-V01): the functions keep every other shipped opcode', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(28);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 164), 1, 'map 28 event 164 still set by first-entry function');
  assert.equal(getSwitchKeyword(session.game, 74), 0, 'only the registration is skipped');
  const map31 = session.mapsById.get(31);
  const decoded = session.decodeFunction(map31, 2);
  assert.ok(decoded.some((ins) => ins.opcode === 55 && ins.operands[0] === 166), 'map 31 keeps op55(166,1)');
  // S12-01: the op56 registrations stay so their frame yields stay; only
  // the store is skipped while the clear count is 0.
  const registrations = decoded.filter((ins) => ins.opcode === 56);
  assert.equal(registrations.length, 2, 'map 31 function 2 keeps both keyword registrations (yields kept)');
  assert.ok(registrations.every((ins) => ins.b275SuppressWrite === true), 'both registrations skip only the store');
});

test('Approved ROP1-B275 (S12-V01): acquiring keyword 45 still raises the acquisition popup in both cycles', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(27);
    const entry = drain(session);
    assert.equal(entry.sawPopup, null, `first entry is silent at clear count ${clearCount}`);
    assert.equal(getSwitchKeyword(session.game, 45), clearCount === 0 ? 0 : 1);
    const map = session.mapsById.get(27);
    session.funcQueue.push({ id: 9, pc: 0, instructions: session.decodeFunction(map, 9) });
    const acquired = drain(session);
    assert.equal(getSwitchKeyword(session.game, 45), 2, `keyword 45 acquired at clear count ${clearCount}`);
    assert.ok(acquired.sawPopup && acquired.sawPopup.keywordId === 45, `acquisition popup for keyword 45 at clear count ${clearCount}`);
  }
});

test('Approved ROP1-B275 (S12-V01): guarded controls and packs 2-6 are unchanged', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(1);
    drain(session);
    for (const id of [9, 10, 11, 12]) {
      assert.equal(getSwitchKeyword(session.game, id), clearCount === 0 ? 0 : 1, `map 1 keyword ${id} unchanged`);
    }
    const session24 = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session24.loadMap(24);
    drain(session24);
    assert.equal(getSwitchKeyword(session24.game, 46), clearCount === 0 ? 0 : 1, 'map 24 keyword 46 unchanged');
  }
  const vmSrc = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B275 \(S12-V01\):/);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    session.loadMap(28);
    drain(session);
    assert.equal(getSwitchKeyword(session.game, 74), 1, `pack ${id} keeps the shipped registration`);
  }
});
