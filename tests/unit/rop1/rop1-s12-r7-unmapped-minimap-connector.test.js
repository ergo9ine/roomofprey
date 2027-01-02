// Approved ROP1-B40 (S12-R7-03): shipped map27 function10 carries opcode 57
// bytes 39 02 07 (VFS 0x4e478). Native EventMgr_setSwitch 0x38204..0x38240
// tail-calls setSwitchMiniMapFloor 0x3b9a8, which writes bit 27
// (floor*10+room, mla at 0x3b9ac). MiniMap_Render 0x565b8 loads the s/RCF2
// sequence count (6) and 0x565ec..0x56650 only draws sequences 0..5, so
// bit 27 never appears. The approved improvement remaps that one instruction
// (pack 1, map 27, floor 2, room 7) to connector bit 25 (sequence 5). This
// test pins bit 25 on, bit 27 off, and draw list [3, 5].

import { buildMinimapModel, minimapAddress, readMinimapBit } from '../../../src/platform/classic/minimap.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { loadMaps } from '../../../src/resources/maps.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const mapsById = loadMaps(mapsJson);
const spriteDefinitions = loadSprites(readJson('../public/assets/sprites.json'));
const manifest = loadManifest(readJson('../public/assets/manifest.json'), { base: '/' });

const map27 = mapsJson.maps.find((entry) => entry.id === 27);
const function10 = map27.functions.chunks.find((chunk) => chunk.id === 10);

test('ROP1-B40 (S12-R7-03) shower-room reveal writes second-floor connector bit 25 and draws the connector', () => {
  assert.ok(function10, 'map27 function chunk 10 must exist in the shipped data');
  // Shipped map27 function chunk 10 authors opcode 57 with operands (2, 7) at offset 25.
  const instructionOffset = Buffer.from(function10.hex, 'hex')
    .indexOf(Buffer.from([0x39, 0x02, 0x07]));
  assert.equal(instructionOffset, 25, '39 02 07 is the shipped opcode57 opcode and operands');

  const session = new GameSession({
    mapsJson: { maps: [{
      id: 27, musicId: 0, imageId: 0, floor: '2층', name: '샤워실',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: function10.hex }] },
      strings: { entries: [] },
    }] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(27);
  assert.equal(session.error, null);
  assert.deepEqual(minimapAddress(27), { floor: 2, room: 3, bit: 23 });

  const model = (bytes) => buildMinimapModel({
    mapId: 27, mapsById, minimapBytes: bytes, spriteDefinitions, manifest,
  });
  const before = model(session.snapshot().switches.minimap);
  // loadMiniMap auto-visits the current room (bit23 -> sequence 3).
  assert.deepEqual([...before.visitedSequenceIds], [3]);
  assert.deepEqual(before.drawList.map((entry) => entry.sequence), [3]);
  assert.equal(before.currentRoomDraw.sequence, 3);

  const entry = { id: 1, pc: 0, instructions: session.decodeFunction(session.mapsById.get(27), 1) };
  const reveal = entry.instructions.find((instruction) =>
    instruction.opcode === 57 && instruction.operands[0] === 2 && instruction.operands[1] === 7);
  assert.ok(reveal, 'the authored 57(2,7) instruction decodes');
  assert.equal(session.execute(entry, reveal), 1);

  const snapped = session.snapshot();
  assert.equal(readMinimapBit(snapped.switches.minimap, 25), 1, 'connector bit 25 is set');
  assert.equal(readMinimapBit(snapped.switches.minimap, 27), 0, 'unmapped bit 27 is not set');
  const after = model(snapped.switches.minimap);
  // s/RCF2 sequence 5 is drawn for the revealed connector bit 25.
  assert.deepEqual([...after.visitedSequenceIds], [3, 5]);
  assert.deepEqual(after.drawList.map((entry) => entry.sequence), [3, 5]);
  assert.equal(after.currentRoomDraw.sequence, 3);
});

function chunkHex(mapId, chunkId) {
  const map = mapsJson.maps.find((entry) => entry.id === mapId);
  const chunk = map?.functions?.chunks?.find((item) => item.id === chunkId);
  assert.ok(chunk, `shipped map ${mapId} function chunk ${chunkId}`);
  return chunk.hex;
}

// EventMgr_setSwitch 0x38204..0x38240 writes floor*10+(packed%100) when
// packed<=99. The remap in GameSession opcode 57 applies only to pack 1,
// map 27, floor 2, room 7.
function executeOpcode57(mapId, hex, floor, packed) {
  const session = new GameSession({
    mapsJson: { maps: [{
      id: mapId, musicId: 0, imageId: 0, floor: '2층', name: '경계',
      sprites: [], doors: [], spriteResources: [],
      conditions: { chunks: [{ id: 0, hex: '' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
      strings: { entries: [] },
    }] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(mapId);
  assert.equal(session.error, null);
  const entry = { id: 1, pc: 0, instructions: session.decodeFunction(session.mapsById.get(mapId), 1) };
  const instruction = entry.instructions.find((item) =>
    item.opcode === 57 && item.operands[0] === floor && item.operands[1] === packed);
  assert.ok(instruction, `opcode 57 (${floor},${packed}) on map ${mapId}`);
  assert.equal(session.execute(entry, instruction), 1);
  return session;
}

test('ROP1-B40 (S12-R7-03) opcode 57 remap stays on pack 1 map 27 floor 2 room 7', () => {
  const map2 = executeOpcode57(2, chunkHex(2, 19), 5, 6).snapshot();
  assert.equal(readMinimapBit(map2.switches.minimap, 56), 1, 'map2 shipped 57(5,6) still writes bit 56');

  const map16Hex = chunkHex(16, 11);
  const map16Room8 = executeOpcode57(16, map16Hex, 4, 8).snapshot();
  assert.equal(readMinimapBit(map16Room8.switches.minimap, 48), 1, 'map16 shipped 57(4,8) still writes bit 48');
  const map16Room9 = executeOpcode57(16, map16Hex, 3, 9).snapshot();
  assert.equal(readMinimapBit(map16Room9.switches.minimap, 39), 1, 'map16 shipped 57(3,9) still writes bit 39');

  const otherRoom = executeOpcode57(27, '390206', 2, 6).snapshot();
  assert.equal(readMinimapBit(otherRoom.switches.minimap, 26), 1, 'map27 57(2,6) still writes bit 26');
  assert.equal(readMinimapBit(otherRoom.switches.minimap, 25), 0, 'map27 57(2,6) does not write bit 25');

  const otherFloor = executeOpcode57(27, '390307', 3, 7).snapshot();
  assert.equal(readMinimapBit(otherFloor.switches.minimap, 37), 1, 'map27 57(3,7) still writes bit 37');
  assert.equal(readMinimapBit(otherFloor.switches.minimap, 35), 0, 'map27 57(3,7) is not remapped to room 5');

  const otherMap = executeOpcode57(26, '390207', 2, 7).snapshot();
  assert.equal(readMinimapBit(otherMap.switches.minimap, 27), 1, 'map26 57(2,7) still writes native bit 27');
  assert.equal(readMinimapBit(otherMap.switches.minimap, 25), 0, 'map26 57(2,7) is not remapped to bit 25');

  // packed 107 is room 7 with the off flag (107%100=7, 107>99). The remap
  // follows that room, so the off form clears connector bit 25.
  const offSession = executeOpcode57(27, '39020739026b', 2, 7);
  assert.equal(readMinimapBit(offSession.snapshot().switches.minimap, 25), 1);
  const offEntry = {
    id: 1,
    pc: 0,
    instructions: offSession.decodeFunction(offSession.mapsById.get(27), 1),
  };
  const clear = offEntry.instructions.find((item) =>
    item.opcode === 57 && item.operands[0] === 2 && item.operands[1] === 107);
  assert.ok(clear, 'decoded off form 57(2,107)');
  assert.equal(offSession.execute(offEntry, clear), 1);
  const turnedOff = offSession.snapshot();
  assert.equal(readMinimapBit(turnedOff.switches.minimap, 25), 0, 'off form clears remapped bit 25');
  assert.equal(readMinimapBit(turnedOff.switches.minimap, 27), 0, 'off form does not target bit 27');
});
