// @ts-check
/** GAME-PACK 3 (RoP3) scenario join: `mf/FILE_M_%02d` room cores +
 * `ms/SCR_M_%02d` per-scene script banks → scene-keyed rooms.
 *
 * Pack-scoped sibling of src/game/rop2/scenario.js. Two differences, both
 * native-evidenced (.analysis/rop3/PORT_PLAN.md §4.3):
 *  - the mf room grammar is BYTE-FOR-BYTE the RoP1/RoP2 one (50/50
 *    exact-EOF), so the room-core validation below is the RoP2 validator
 *    unchanged, and the staged maps.json carries the identical room shape;
 *  - the SCR framing is a 7-byte header
 *      [wCond][wFunc][d2][room][music][b5][b6]   (RoP2: 8 bytes)
 *    then banks [cond][func][text]; header.room (SCR[3]) selects the owning
 *    room and header.music (SCR[4]) carries the BGM id (music moved out of
 *    mf — Map_eventSceneInfo). Byte d2's role is an open P1 item, so this
 *    module NEVER interprets it, and scene banks decode with the per-bank
 *    widths declared in header bytes 0/1.
 *
 * Like RoP2 several scenes share one room; the runtime unit is the SCENE and
 * the room core is looked through it. Nothing here decodes bytecode (see
 * src/game/rop3/opcode.js + the VM job) or reads the DOM.
 
 * @param {any} id
 */

const pad2 = (id) => String(id).padStart(2, '0');

/** Background image record name for a RoP3 room core (`mt/IMG_M_%02d`).  @param {any} imageId*/
export function backgroundName(imageId) {
  return `mt/IMG_M_${pad2(imageId)}`;
}

/** Object/event image container name — RoP3 renamed the family from RoP2's
 *  `ino/IMG_NO_%02d` to `ino/MGR_NO_%02d` (measured in the manifest). 
 * @param {any} imageId
 */
export function objectImageName(imageId) {
  return `ino/MGR_NO_${pad2(imageId)}`;
}

/** Sprite definition container name (`sno/SPR_NO_%02d`, same family as RoP2;
 *  the third-generation wire grammar is the sprite job's, not this module's). 
 * @param {any} id
 */
export function spriteName(id) {
  return `sno/SPR_NO_${pad2(id)}`;
}

/** Overlay sprite family (`sao/SPR_AO_%02d`) and popup family (`po/SPR_PO_%02d`).  @param {any} id*/
export function overlaySpriteName(id) {
  return `sao/SPR_AO_${pad2(id)}`;
}

/**
 * @param {any} id
 */
export function popupSpriteName(id) {
  return `po/SPR_PO_${pad2(id)}`;
}

/**
 * @param {any} room
 */
function validateRoomCore(room) {
  if (!room || typeof room !== 'object') throw new Error('rop3 scenario: room core must be an object');
  if (!Number.isInteger(room.id)) throw new Error('rop3 scenario: room core needs an integer id');
  if (room.consumedBytes !== room.byteLength) {
    throw new Error(`rop3 scenario: ${room.path ?? `room ${room.id}`} has unparsed bytes`);
  }
  if (!room.objects || !Array.isArray(room.doors) || !Array.isArray(room.sprites)) {
    throw new Error(`rop3 scenario: room ${room.id} missing object/door/sprite groups`);
  }
}

/**
 * @param {any} scene
 */
function validateScene(scene) {
  if (!scene || typeof scene !== 'object') throw new Error('rop3 scenario: scene must be an object');
  if (!Number.isInteger(scene.id)) throw new Error('rop3 scenario: scene needs an integer id');
  if (scene.exactEof !== true || scene.consumedBytes !== scene.byteLength) {
    throw new Error(`rop3 scenario: scene ${scene.id} is not an exact-EOF bank`);
  }
  const header = scene.header;
  if (!header || !Number.isInteger(header.room)) {
    throw new Error(`rop3 scenario: scene ${scene.id} missing header.room link`);
  }
}

/**
 * Load and join a parsed `public/assets3/maps.json` (format
 * `roomofprey3-map-audit-v1`). Returns `{ mapCount, sceneCount, byRoom,
 * byScene, firstSceneId }` where `byRoom` maps room id → validated room core
 * and `byScene` maps scene id → the room core fields (spread) plus
 * `{ sceneId, scene, roomId, header }` and the script banks (`conditions`,
 * `functions`, `strings`). The join is proven by the 7-byte SCR header's
 * room byte (SCR[3]); unknown scene room links throw rather than silently
 * booting another room. Empty scenes (the 7 10-byte banks: three zero-count
 * banks) join like every other scene — they carry no scripts, not no room.
 
 * @param {any} mapsJson
 */
export function loadRoP3Scenario(mapsJson) {
  if (!mapsJson || mapsJson.format !== 'roomofprey3-map-audit-v1'
    || !Array.isArray(mapsJson.maps) || !Array.isArray(mapsJson.scenes)) {
    throw new Error('rop3 scenario: unexpected maps.json format');
  }
  if (mapsJson.mapCount !== mapsJson.maps.length || mapsJson.sceneCount !== mapsJson.scenes.length) {
    throw new Error('rop3 scenario: map/scene count mismatch');
  }
  const byRoom = new Map();
  for (const room of mapsJson.maps) {
    validateRoomCore(room);
    if (byRoom.has(room.id)) throw new Error(`rop3 scenario: duplicate room id ${room.id}`);
    byRoom.set(room.id, room);
  }
  const byScene = new Map();
  for (const scene of mapsJson.scenes) {
    validateScene(scene);
    if (byScene.has(scene.id)) throw new Error(`rop3 scenario: duplicate scene id ${scene.id}`);
    const room = byRoom.get(scene.header.room);
    if (room === undefined) {
      throw new Error(`rop3 scenario: scene ${scene.id} links unknown room ${scene.header.room}`);
    }
    byScene.set(scene.id, {
      ...room,
      // [rop3-parity-room] the room image is the SCENE's byte 6, not the mf
      // room file's field (0 in every pack-3 room): Map_eventSceneInfo
      // @0x7230c `ldrb r3,[r0,#6]; strb r3,[map,#5]`, then Map_loadMap
      // @0x7718c `ldrsb r1,[map,#5]` -> Map_loadMapImage(map+0x10, id).
      imageId: ((scene.header.b6 & 0xff) << 24) >> 24,
      roomImageId: room.imageId,
      conditions: scene.conditions,
      functions: scene.functions,
      strings: scene.strings,
      sceneId: scene.id,
      scene,
      roomId: room.id,
      header: scene.header,
    });
  }
  return {
    mapCount: mapsJson.maps.length,
    sceneCount: mapsJson.scenes.length,
    byRoom,
    byScene,
    firstSceneId: 0,
  };
}

/** Count the room core's painted placements (doors + static objects +
 *  sprites) — the honest WAVE-1 first-room marker oracle (no VM, no sprite
 *  decoding: these are raw parsed record counts from the exact-EOF room). 
 * @param {any} room
 */
export function roomPlacements(room) {
  const statics = ['default', 'top', 'bottom'].reduce(/** @param {any} n @param {any} k */ (n, k) => n + (room.objects?.[k]?.length ?? 0), 0);
  const doors = room.doors?.length ?? 0;
  const sprites = room.sprites?.length ?? 0;
  return { doors, statics, sprites, markers: doors + statics + sprites };
}
