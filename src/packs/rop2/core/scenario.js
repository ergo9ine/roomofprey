// @ts-check
/** GAME-PACK 2 (RoP2) scenario join: `mf/FILE_M_%d` room cores +
 * `ms/SCR_M_%d` per-scene script banks → scene-keyed rooms.
 *
 * RoP2 splits RoP1's monolithic `mf` record (`.analysis/rop2/PORT_PLAN.md`
 * §3.2): the 47 `maps[]` carry the exact RoP1 room grammar (musicId, imageId,
 * floor, name, imageResources, 3 object groups, doors, spriteResources,
 * sprites-with-event-flag) and the 156 `scenes[]` carry the per-scene
 * conditions/functions/strings plus a presentation header whose byte[3]
 * (`header.scene`) selects the owning room. Several scenes share one room
 * (header.scene value counts 1..17), so the runtime unit is the SCENE and the
 * room core is looked through it.
 *
 * This module is pack-scoped: game 1 keeps using `src/resources/maps.js`
 * unchanged. Nothing here decodes bytecode (see `src/game/rop2/opcode.js` +
 * the VM) or reads the DOM.
 */
import { ScriptDecodeError } from '../../../platform/classic/script.js';
import { rop2GeometryFor } from './opcode.js';

/**
 * @typedef {{ id: number, path?: string, consumedBytes?: number, byteLength?: number, objects?: unknown, doors?: unknown[], sprites?: unknown[], [key: string]: any }} Rop2RoomCore
 * @typedef {{ id: number, exactEof?: boolean, consumedBytes?: number, byteLength?: number, header: { scene: number }, conditions?: unknown, functions?: { chunks?: Array<{ id: number, hex: string }> }, strings?: unknown, [key: string]: any }} Rop2SceneBank
 * @typedef {{ format: string, maps: Rop2RoomCore[], scenes: Rop2SceneBank[], mapCount: number, sceneCount: number, [key: string]: any }} Rop2MapsJson
 * @typedef {{ sceneId: number, scene: Rop2SceneBank, roomId: number, header: { scene: number }, [key: string]: any }} Rop2JoinedScene
 * @typedef {{ mapCount: number, sceneCount: number, byRoom: Map<number, Rop2RoomCore>, byScene: Map<number, Rop2JoinedScene>, firstSceneId: number }} Rop2Scenario
 * @typedef {{ opcode: number, offset: number, byteOffset: number, operands: Uint8Array }} Rop2Instruction
 * @typedef {{ mapId?: number | null, chunkId?: number | null }} Rop2ChunkContext
 * @typedef {{ total: number, exact: number, failures: Array<{ sceneId: number, chunkId: number, opcode: number | null }> }} Rop2WalkResult
 */

/**
 * @param {number} id numeric id
 * @returns {string} zero-padded two-digit id text
 */
const pad2 = (id) => String(id).padStart(2, '0');

/** Background image record name for a RoP2 room core (`mt/IMG_M_%d`).
 * @param {number} imageId room image id
 * @returns {string} record name
 */
export function backgroundName(imageId) {
  return `mt/IMG_M_${pad2(imageId)}`;
}

/** Object/event image container name (`ino/IMG_NO_%d`, frame art deferred).
 * @param {number} imageId object image id
 * @returns {string} container name
 */
export function objectImageName(imageId) {
  return `ino/IMG_NO_${pad2(imageId)}`;
}

/** Sprite definition container name (`sno/SPR_NO_%d`).
 * @param {number} id sprite definition id
 * @returns {string} container name
 */
export function spriteName(id) {
  return `sno/SPR_NO_${pad2(id)}`;
}

/**
 * @param {Rop2RoomCore} room room core to validate
 * @returns {void}
 */
function validateRoomCore(room) {
  if (!room || typeof room !== 'object') throw new Error('rop2 scenario: room core must be an object');
  if (!Number.isInteger(room.id)) throw new Error('rop2 scenario: room core needs an integer id');
  if (room.consumedBytes !== room.byteLength) {
    throw new Error(`rop2 scenario: ${room.path ?? `room ${room.id}`} has unparsed bytes`);
  }
  if (!room.objects || !Array.isArray(room.doors) || !Array.isArray(room.sprites)) {
    throw new Error(`rop2 scenario: room ${room.id} missing object/door/sprite groups`);
  }
}

/**
 * @param {Rop2SceneBank} scene scene bank to validate
 * @returns {void}
 */
function validateScene(scene) {
  if (!scene || typeof scene !== 'object') throw new Error('rop2 scenario: scene must be an object');
  if (!Number.isInteger(scene.id)) throw new Error('rop2 scenario: scene needs an integer id');
  if (scene.exactEof !== true || scene.consumedBytes !== scene.byteLength) {
    throw new Error(`rop2 scenario: scene ${scene.id} is not an exact-EOF bank`);
  }
  const header = scene.header;
  if (!header || !Number.isInteger(header.scene)) {
    throw new Error(`rop2 scenario: scene ${scene.id} missing header.scene room link`);
  }
}

/**
 * Load and join a parsed `public/assets2/maps.json`. Returns
 * `{ mapCount, sceneCount, byRoom, byScene, firstSceneId }` where `byRoom`
 * maps room id → validated room core and `byScene` maps scene id → the room
 * core fields (spread) plus `{ sceneId, scene, roomId, header }` and the
 * decoded-function-ready script banks (`conditions`, `functions`, `strings`).
 * The join is proven by the header.scene byte (PORT_PLAN §3.2); unknown scene
 * room links throw rather than silently booting another room.
 * @param {Rop2MapsJson} mapsJson parsed maps.json document
 * @returns {Rop2Scenario} scene-keyed joined scenario
 */
export function loadRoP2Scenario(mapsJson) {
  if (!mapsJson || mapsJson.format !== 'roomofprey2-map-audit-v1'
    || !Array.isArray(mapsJson.maps) || !Array.isArray(mapsJson.scenes)) {
    throw new Error('rop2 scenario: unexpected maps.json format');
  }
  if (mapsJson.mapCount !== mapsJson.maps.length || mapsJson.sceneCount !== mapsJson.scenes.length) {
    throw new Error('rop2 scenario: map/scene count mismatch');
  }
  const byRoom = new Map();
  for (const room of mapsJson.maps) {
    validateRoomCore(room);
    if (byRoom.has(room.id)) throw new Error(`rop2 scenario: duplicate room id ${room.id}`);
    byRoom.set(room.id, room);
  }
  const byScene = new Map();
  for (const scene of mapsJson.scenes) {
    validateScene(scene);
    if (byScene.has(scene.id)) throw new Error(`rop2 scenario: duplicate scene id ${scene.id}`);
    const room = byRoom.get(scene.header.scene);
    if (room === undefined) {
      throw new Error(`rop2 scenario: scene ${scene.id} links unknown room ${scene.header.scene}`);
    }
    byScene.set(scene.id, {
      ...room,
      conditions: scene.conditions,
      functions: scene.functions,
      // ORIGINAL-BUG P2-S01-R2-03: Interpreter_initialize @0x56548 copies Sum(len)+2*count text-bank bytes (count unindexed bytes past SCR EOF)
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

/** The `ff xx yy` script marker opcode (see decodeRoP2FunctionBytes). */
export const ROP2_SCRIPT_MARKER = 0xff;

/**
 * Decode one RoP2 function chunk with the NATIVE `EventMgr_doInterpreteScript
 * 0x3f120` byte model (the one decode contract the VM and the corpus tests
 * share):
 *  - opcode 0..77: `EventMgr_onFunctions 0x3e9c0` case, operands per the
 *    78-entry width table (every case's own Token_get);
 *  - opcode 0xff: 0x3f15c `cmp r7,#0xff000000; beq 0x3f180` reads TWO more
 *    bytes (0x3f184/0x3f18c Token_getByte) — `ff xx yy` is one 3-byte
 *    instruction (operands [xx, yy]); yy != 0 is a pure skip marker, yy == 0
 *    calls onFunctions(-1) (the VM executes both);
 *  - any other opcode (78..254): `cmp r0,#0x4d; addls pc` 0x3e9e4 falls to
 *    the default arm 0x3e9ec → 0x3eb4c, which reads NO operand — a
 *    zero-width instruction (the VM executes the arm), never a decode stop.
 * Truncated operands fail closed with `ScriptDecodeError` (native reads past
 * the chunk; the port never over-reads). The corpus never uses 0xff or
 * 78..254 as an opcode: 2595/2595 chunks walk to exact EOF on the table.
 * @param {Uint8Array} bytes function-chunk bytes
 * @param {Rop2ChunkContext} [context] map/chunk ids for errors and geometry variants
 * @returns {Rop2Instruction[]} decoded instructions
 */
export function decodeRoP2FunctionBytes(bytes, context = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('decodeRoP2FunctionBytes: expected Uint8Array');
  const mapId = context.mapId ?? null;
  const chunkId = context.chunkId ?? null;
  const g = rop2GeometryFor(mapId, chunkId);
  const instructions = [];
  let pos = 0;
  while (pos < bytes.length) {
    const byteOffset = pos;
    const opcode = bytes[pos];
    pos += 1;
    const width = opcode === ROP2_SCRIPT_MARKER ? 2
      : opcode <= g.functionOpcodeMax ? g.functionWidths[opcode] : 0;
    if (pos + width > bytes.length) {
      let hex = '';
      for (const b of bytes) hex += b.toString(16).padStart(2, '0');
      throw new ScriptDecodeError(/** @type {any} */ ({
        mapId, chunkId, byteOffset: pos, opcode, hex,
        message: `Function map ${mapId} chunk ${chunkId} truncated at offset ${pos}: opcode ${opcode} needs ${width} bytes, ${bytes.length - pos} remain`,
      }));
    }
    const operands = Uint8Array.from(bytes.subarray(pos, pos + width));
    pos += width;
    instructions.push({ opcode, offset: byteOffset, byteOffset, operands });
  }
  return instructions;
}

/** Hex front-end of `decodeRoP2FunctionBytes` (same contract).
 * @param {string} hex hex-encoded chunk bytes
 * @param {Rop2ChunkContext} [context] map/chunk ids for errors and geometry variants
 * @returns {Rop2Instruction[]} decoded instructions
 */
export function decodeRoP2Function(hex, context = {}) {
  return decodeRoP2FunctionBytes(hexToBytes(hex), context);
}

/** Decode every function chunk of a scene bank; reports the corpus walk.
 * @param {Rop2Scenario} scenario joined scenario
 * @param {number} sceneId scene id to walk
 * @returns {Rop2WalkResult} exact-EOF counts and decode failures
 */
export function walkSceneFunctions(scenario, sceneId) {
  const scene = scenario.byScene.get(sceneId);
  if (!scene) throw new Error(`rop2 scenario: unknown scene ${sceneId}`);
  const chunks = scene.functions?.chunks ?? [];
  /** @type {Rop2WalkResult} */
  const result = { total: chunks.length, exact: 0, failures: [] };
  for (const chunk of chunks) {
    try {
      decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id });
      result.exact += 1;
    } catch (error) {
      if (error instanceof ScriptDecodeError) {
        result.failures.push({ sceneId, chunkId: chunk.id, opcode: error.opcode ?? null });
      } else {
        throw error;
      }
    }
  }
  return result;
}

/**
 * @param {string} hex hex-encoded bytes
 * @returns {Uint8Array} decoded bytes
 */
function hexToBytes(hex) {
  if (typeof hex !== 'string') throw new TypeError('rop2 scenario: chunk hex must be a string');
  if (hex.length % 2 !== 0) throw new RangeError('rop2 scenario: odd hex length');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
