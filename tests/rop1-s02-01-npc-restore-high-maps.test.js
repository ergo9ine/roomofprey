// Approved ROP1-B151 (S02-01): the APK's GameData_setNpcObjectIdx 0x3c070
// restores the per-map NPC motion bank only for (int8)map <= 52
// (0x3c08c ldrsb _curMapNum; 0x3c090 cmp #0x34; 0x3c094 ble), although
// EventMgr_setObjScript opcode 30 -> setSwitchNpc 0x3baf8 writes the bank for
// every map. getMapSwitchNpc 0x3bae8 maps maps 100..118 to their own slots
// 416..567 of the 143-byte _switchNPC bank, so the port restores those
// own-slot maps on every load instead of keeping the original dead store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { getGamePack } from '../src/game/registry.js';
import { readNpcSwitch } from '../src/game/state.js';

const map = id => ({
  id, imageId: 0, doors: [],
  sprites: [
    { resourceId: 39, x: 56, y: 173, eventId: null },
    { resourceId: 39, x: 80, y: 173, eventId: null },
  ],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0002' }] },
  strings: { entries: [] },
});
const mapIds = [16, 53, 100, 102, 118, 127];
const make = gamePack => new GameSession({
  mapsJson: { maps: mapIds.map(map) }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } }, gamePack,
});

// Real opcode 30 dispatch (EventMgr_setObjScript 0x384ac -> AniObject_SetMotion
// 0x385d4 and setSwitchNpc 0x3baf8).
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

for (const mapId of [100, 102, 118]) {
  test(`Approved ROP1-B151 (S02-01): map ${mapId} restores its own NPC bank slots on reload`, () => {
    const s = make();
    s.enterMap(mapId);
    storeMotion(s, 0, 1);
    storeMotion(s, 1, 2);
    assert.equal(s.game.spriteMotions[0], 1);
    assert.equal(s.game.spriteMotions[1], 2);
    assert.equal(readNpcSwitch(s.game, mapId, 0), 1);
    assert.equal(readNpcSwitch(s.game, mapId, 1), 2);
    s.drainEffects();

    // loadEvtObj 0x3a754 zeroes the live motions on the next load, then
    // GameData_setNpcObjectIdx's per-sprite loop re-applies the bank.
    s.enterMap(mapId);
    assert.equal(s.wait, 'fade');
    assert.equal(s.game.spriteMotions[0], 1);
    assert.equal(s.game.spriteMotions[1], 2);
    assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false,
      'the restore is not a scripted opcode 30');
  });
}

test('Approved ROP1-B151 (S02-01): maps 53..99 and 119..127 keep the APK skipped restore', () => {
  // The APK never reads those rows: 53..99 alias the slots of maps 5..51 and
  // 119+ would pass slot 567 (143 bytes = 572 two-bit slots), so the
  // improvement must not start restoring them.
  for (const mapId of [53, 127]) {
    const s = make();
    s.enterMap(mapId);
    storeMotion(s, 0, 2);
    s.enterMap(mapId);
    assert.equal(s.game.spriteMotions[0] ?? 0, 0, `map ${mapId} stays at the loadEvtObj zero`);
    assert.equal(readNpcSwitch(s.game, mapId, 0), 2, 'the bank write is preserved');
  }
});

test('Approved ROP1-B151 (S02-01): packs 2..6 keep restoring every map', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = make(getGamePack(packId));
    // Isolate the shared loader without feeding pack1 bytecode to another VM.
    s.evaluateAndQueue = () => {};
    s.pump = () => {};
    s.game.npcSwitches[118] = { 0: 3 };
    s.enterMap(118);
    assert.equal(s.game.spriteMotions[0], 3, `pack ${packId}`);
  }
});
