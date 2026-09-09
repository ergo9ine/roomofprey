/** Approved ROP1-B150 (S01-V01): shipped scripts address object slots the map never loaded.
 *
 * Native: loadEvtObj 0x3a470 stores the authored door count in _iIDMap[0x17]
 * (0x3a4a4), the placed-sprite count in _iIDMap[0x18] (0x3a6a8) and zeroes
 * the zone count _iIDMap[0x19] (0x3a778); only condition 3's
 * EvtObject_makeZoneObj 0x3a3dc appends zones. EventMgr_setObjScript 0x384ac
 * dispatches op30 to AniObject_SetMotion 0x39a58 (store [record+0x24]) plus
 * setSwitchNpc 0x3baf8, op32 to EvtObject_SetDoorState 0x3a1f4 (store
 * [record+0x10]) plus Cursor_CheckObject, and op33 kind 6 to Objects_setShow
 * 0x5a604 (store [record+0x10]) with no bounds check, so the APK only dirties
 * unused slots of its 30-entry static arrays. The approved port correction
 * skips those out-of-range stores for pack 1 while keeping every in-range
 * write and the opcode's pc/timing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { setSwitchEvent, setSwitchQuest } from '../src/game/state.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

const fresh = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

function drive(session, { stop = null, limit = 300000 } = {}) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.error) throw new Error(`drive halted: ${v.error.message}`);
    if (stop !== null && stop(v)) return v;
    if (v.wait === null && v.queue.length === 0) return v;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

/** Fresh NEW GAME driven through the real 105->106->0 opening to room idle. */
function opening() {
  const session = fresh();
  session.startNewGame();
  drive(session);
  session.drainEffects();
  return session;
}

test('map 22 op32 door slot 1 is skipped while door 0 in the same chunk still writes', () => {
  const session = opening();
  // Entry condition chunk 0 selects function 2 when event bit 98 is set and
  // bits 103/108 are clear; function 2 is 20 64 | 20 65 (op32 door 0, door 1).
  setSwitchEvent(session.game, 108, 0);
  setSwitchEvent(session.game, 103, 0);
  setSwitchEvent(session.game, 98, 1);
  session.loadMap(22);
  const end = drive(session);
  assert.equal(end.mapId, 22);
  assert.equal(end.wait, null);
  assert.equal(session.game.doors.length, 1);
  assert.equal(session.game.doors[0].state, 0, 'in-range op32[100] still stores door 0');
  assert.equal(session.game.doors[1], undefined, 'out-of-range op32[101] leaves slot 1 untouched');
  assert.equal(end.doors.length, 1);
  const fx = session.drainEffects();
  assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
  assert.ok(fx.some((e) => e.type === 'door' && e.index === 1 && e.state === 0), 'op32 still runs');
});

test('map 22 in-range op30 sprite writes still reach live motion and the NPC bank', () => {
  // Approved ROP1-B172 merges Map 22's two entry tables: switch 108 now
  // selects fn 0 alone, while the switch-108-clear path selects fn 4. Drive
  // both production branches; each carries one in-range op30 sprite write.
  const viaFn0 = opening();
  setSwitchEvent(viaFn0.game, 108, 1);
  setSwitchEvent(viaFn0.game, 103, 0);
  setSwitchEvent(viaFn0.game, 98, 0);
  viaFn0.loadMap(22);
  const end0 = drive(viaFn0);
  assert.equal(end0.mapId, 22);
  assert.equal(viaFn0.game.spriteMotions[0], 1);
  assert.deepEqual(viaFn0.game.npcSwitches[22], { 0: 1 });

  const viaFn4 = opening();
  setSwitchEvent(viaFn4.game, 108, 0);
  setSwitchEvent(viaFn4.game, 103, 0);
  setSwitchEvent(viaFn4.game, 98, 0);
  viaFn4.loadMap(22);
  const end4 = drive(viaFn4);
  assert.equal(end4.mapId, 22);
  assert.equal(viaFn4.game.spriteMotions[2], 1);
  assert.deepEqual(viaFn4.game.npcSwitches[22], { 2: 1 });
});

test('map 102 op32 door slot 5 is skipped while sprites 0/1 in the same chunk still write', () => {
  // Function 3 (clearCount 0) and function 1 (clearCount >= 1) both begin
  // 1e00 01 | 1e01 01 | 29 05 | 20 05 (op30 0, op30 1, blind 5, op32 door 5).
  for (const [clearCount, funcId] of [[0, 3], [1, 1]]) {
    const session = opening();
    session.game.clearCount = clearCount;
    setSwitchEvent(session.game, 157, 0);
    setSwitchEvent(session.game, 158, 0);
    session.loadMap(102);
    const at = drive(session, { stop: (v) => v.wait === 'dialogue' });
    assert.equal(at.mapId, 102);
    assert.equal(at.funcId, funcId);
    assert.equal(at.pc, 5);
    assert.equal(at.dialogue.textId, 22);
    assert.deepEqual(session.game.doors, [], 'out-of-range door 5 is not fabricated');
    assert.deepEqual({ ...session.game.spriteMotions }, { 0: 1, 1: 1 });
    assert.deepEqual({ ...session.game.npcSwitches[102] }, { 0: 1, 1: 1 });
    const fx = session.drainEffects();
    assert.equal(fx.some((e) => e.type === 'doorUnconfigured'), false);
    assert.ok(fx.some((e) => e.type === 'door' && e.index === 5 && e.state === 1), 'op32 still runs');
  }
});

for (const mapId of [35, 36, 37, 38, 39, 40, 41, 42]) {
  test(`map ${mapId} op30 sprite indices beyond the placed count are skipped`, () => {
    const map = mapsById.get(mapId);
    const session = opening();
    session.loadMap(mapId);
    const end = drive(session);
    assert.equal(end.mapId, mapId);
    assert.equal(end.wait, null);
    const placed = map.sprites.length;
    assert.ok(placed <= 2);
    // The map-entry function 0 always runs 1e00 01 | 1e01 01 | 1e02 01.
    for (let i = 0; i < placed; i++) {
      assert.equal(session.game.spriteMotions[i], 1, `in-range sprite ${i} still writes`);
      assert.equal(session.game.npcSwitches[String(mapId)]?.[i], 1, `in-range bank ${i} still writes`);
    }
    for (let i = placed; i < 3; i++) {
      assert.equal(i in session.game.spriteMotions, false, `sprite ${i} slot untouched`);
      assert.equal(session.game.npcSwitches[String(mapId)]?.[i], undefined, `bank ${i} untouched`);
    }
    const fx = session.drainEffects();
    assert.equal(fx.filter((e) => e.type === 'spriteMotion' && e.mapId === mapId).length, 3, 'all three op30 still run');
  });
}

for (const [quest, funcId] of [[21, 1], [20, 2]]) {
  test(`map 113 op33 kind-6 zones 5..7 are skipped in function ${funcId}`, () => {
    const session = opening();
    setSwitchQuest(session.game, 20, 0);
    setSwitchQuest(session.game, 21, 0);
    setSwitchQuest(session.game, quest, 1);
    session.loadMap(113);
    // Function 0 ends with op20[2] (event 2 -> condition chunk 2 -> function
    // 1/2 by quest 21/20); the function's op33[6,5..7] run before op25[15].
    const at = drive(session, { stop: (v) => v.pendingMapId === 15 || v.mapId !== 113 });
    assert.equal(at.mapId, 113);
    assert.equal(at.pendingMapId, 15);
    assert.equal(at.funcId, funcId);
    assert.equal(session.game.zones.length, 0);
    for (const index of [5, 6, 7]) {
      assert.equal(`6:${index}` in session.game.objShow, false, `zone ${index} show flag untouched`);
    }
    // In-range writes from the same chunk still happen: op30[0,1] on the two
    // placed sprites, and the op33 diagnostics still report each skipped store.
    assert.equal(session.game.spriteMotions[0], 1);
    assert.deepEqual({ ...session.game.npcSwitches[113] }, { 0: 1 });
    const fx = session.drainEffects();
    assert.equal(fx.filter((e) => e.type === 'objectShow' && e.mapId === 113 && e.kind === 6).length, 3);
  });
}
