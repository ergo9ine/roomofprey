import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getGamePack } from '../src/game/registry.js';
import { resolveSceneLayout } from '../src/game/player-actions.js';
import { readNpcSwitch } from '../src/game/state.js';

// Approved ROP1-B151 (S02-01): the APK's GameData_setNpcObjectIdx 0x3c070
// reads _curMapNum with ldrsb at 0x3c08c, then cmp #52 / ble / return at
// 0x3c090..0x3c098 skips the restore for high maps, although setSwitchNpc
// 0x3baf8 stores it for every map. Maps 100..118 own slots 416..567 of the
// 143-byte _switchNPC bank (getMapSwitchNpc 0x3bae8: map > 51 ->
// (map-48)*8), so the port restores those own-slot maps too. Maps 53..99
// keep the skipped restore (their slots alias maps 5..51). Its low-map loop
// calls getSwitchNpc 0x3bac8 and AniObject_SetMotion 0x39a58.
const map = id => ({
  id, imageId: 0, doors: [], sprites: [{ resourceId: 39, x: 56, y: 173, eventId: null }],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0002' }] },
  strings: { entries: [] },
});
const mapIds = [0, 15, 51, 52, 53, 100, 113, 118, 127];
const restores = mapId => mapId <= 52 || (mapId >= 100 && mapId <= 118);
const make = gamePack => new GameSession({
  mapsJson: { maps: mapIds.map(map) }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } }, gamePack,
});

for (const mapId of mapIds) {
  test(`pack1 map ${mapId}: restore the NPC bank for own-slot maps (<=52, 100..118)`, () => {
    for (const gamePack of [undefined, getGamePack(1)]) {
      const s = make(gamePack);
      s.game.npcSwitches[mapId] = { 0: 2 };
      s.game.spriteMotions[0] = 3;
      s.enterMap(mapId);
      assert.equal(s.wait, 'fade', 'entry has not yet written any NPC motion');
      assert.equal(s.game.spriteMotions[0] ?? 0, restores(mapId) ? 2 : 0);
      assert.equal(readNpcSwitch(s.game, mapId, 0), 2, 'the saved bank is preserved');
      assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false);
      s.enterMap(mapId);
      assert.equal(s.game.spriteMotions[0] ?? 0, restores(mapId) ? 2 : 0, 'same-map reload uses the same gate');
    }
  });
}

test('high-map opcode30 still changes live motion and its persistent bank', () => {
  // EventMgr_setObjScript 0x384ac calls AniObject_SetMotion at 0x385d4;
  // setSwitchNpc 0x3baf8 / getMapSwitchNpc 0x3bae8 also accept high map IDs.
  const s = make();
  s.enterMap(113);
  const instruction = { opcode: 30, operands: [0, 2], offset: 0 };
  s.execute({ id: 2, pc: 0, instructions: [instruction] }, instruction);
  assert.equal(s.game.spriteMotions[0], 2);
  assert.equal(readNpcSwitch(s.game, 113, 0), 2);
  s.enterMap(113);
  assert.equal(s.game.spriteMotions[0] ?? 0, 2, 'the next load restores the saved motion (Approved ROP1-B151)');
  assert.equal(readNpcSwitch(s.game, 113, 0), 2, 'the bank survives the reload');
});

test('actual map113 restores its saved sprite motions before its first fade ends', () => {
  const read = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
  const mapsJson = read('maps');
  const spritesJson = read('sprites');
  const manifest = read('manifest');
  const images = new Map(manifest.images.map(image => [image.id, image]));
  const imageDimensions = {};
  for (const record of manifest.records) {
    const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name);
    const image = images.get(record.imageIds?.[0]);
    if (match && image) imageDimensions[Number(match[1])] = { w: image.width, h: image.height };
  }
  const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
  s.game.npcSwitches[113] = { 0: 1, 1: 2 };
  s.enterMap(113);
  assert.equal(s.wait, 'fade');
  assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false);
  const layout = resolveSceneLayout(s.mapsById.get(113), s.snapshot());
  assert.deepEqual(layout.sprites.map(sprite => sprite.seq), [1, 2]);
  assert.deepEqual(s.game.npcSwitches[113], { 0: 1, 1: 2 });
});

test('shared loader retains NPC restoration for every other pack context', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = make(getGamePack(packId));
    // Isolate the shared loader without feeding pack1 bytecode to another VM.
    s.evaluateAndQueue = () => {};
    s.pump = () => {};
    for (const mapId of [52, 53, 113]) {
      s.game.npcSwitches[mapId] = { 0: 2 };
      s.enterMap(mapId);
      assert.equal(s.game.spriteMotions[0], 2, `pack ${packId}, map ${mapId}`);
      assert.equal(readNpcSwitch(s.game, mapId, 0), 2);
    }
  }
});
