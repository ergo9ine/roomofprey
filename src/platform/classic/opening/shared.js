// @ts-check
/** Opening-session constants, decoding, normalization and clone helpers (leaf). */
import { PackError } from '../../primitives/errors.js';

/** Map id NEW GAME starts on (LoadFrame_Process 0x4d868). */
export const OPENING_MAP_ID = 105;

/** Condition chunk evaluated on map entry (onMsgMapEvent invokes (-1, 0)). */
export const OPENING_CONDITION_CHUNK = 0;

/** Effect sprite anchor: direction 1, base position. */
export const EFFECT_BASE_X = 120;

export const EFFECT_BASE_Y = 200;

export const EFFECT_DIRECTION = 1;

/** Native display window shared by all maps. */
export const VIEWPORT = Object.freeze({ x: 0, y: 52, w: 240, h: 296 });

/** Actual map-image 0 dimensions (275x206, verified for maps 105/106). */
export const DEFAULT_IMAGE_DIMENSIONS = Object.freeze({ 0: Object.freeze({ w: 275, h: 206 }) });

/** Fixed per-tick camera step for opcode 2 (each axis independently). */
export const CAMERA_SMOOTH_STEP = 5;

/** Bound on auto-executed instructions per pump; exceeding it halts. */
export const MAX_AUTO_STEPS = 10000;


/**
 * Halt factory (retained in snapshot().error) on unsupported opcodes.
 * @param {any} [options]
 * @returns {any}
 */
export function createOpeningHaltError(options = {}) {
  const { message, mapId = null, chunkId = null, offset = null, opcode = null, cause } = options;
  return new PackError(
    'OPENING_HALT',
    message ?? `Opening halt at map ${mapId} chunk ${chunkId} offset ${offset}`,
    {
      pack: 'rop1',
      ...(cause === undefined ? {} : { cause }),
      props: { mapId, chunkId, offset, opcode, isHaltBoundary: true },
    },
  );
}

/**
 * Browser-safe hex -> bytes (maps.json stores chunk payloads as hex).
 * @param {any} hex
 * @returns {Uint8Array}
 */
export function hexToBytes(hex) {
  if (typeof hex !== 'string' || (hex.length % 2) !== 0) {
    throw new TypeError('hexToBytes: expected even-length hex string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const hi = hexChar(hex.charCodeAt(i * 2));
    const lo = hexChar(hex.charCodeAt(i * 2 + 1));
    if (hi < 0 || lo < 0) throw new TypeError(`hexToBytes: invalid hex at pair ${i}`);
    out[i] = (hi << 4) | lo;
  }
  return out;
}

/**
 * @param {number} code
 * @returns {number}
 */
function hexChar(code) {
  if (code >= 48 && code <= 57) return code - 48; // 0-9
  if (code >= 97 && code <= 102) return code - 97 + 10; // a-f
  if (code >= 65 && code <= 70) return code - 65 + 10; // A-F
  return -1;
}

/** @type {(v:number)=>number} */
export const toSigned8 = (v) => (v > 127 ? v - 256 : v);

/** @type {(lo:number,hi:number)=>number} */
export const toSigned16 = (lo, hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};

/** @type {(v:number,lo:number,hi:number)=>number} */
export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/**
 * @param {any} input
 * @returns {Map<any,any>}
 */
export function normalizeMaps(input) {
  if (input instanceof Map) return new globalThis.Map(input);
  const list = Array.isArray(input) ? input : input?.maps;
  if (!Array.isArray(list)) throw new TypeError('OpeningSession: mapsJson must be { maps: [...] }, an array, or a Map');
  const byId = new Map();
  for (const map of list) {
    if (map == null || !Number.isInteger(map.id)) throw new TypeError('OpeningSession: map record without integer id');
    if (byId.has(map.id)) throw new PackError('OPENING_ERROR', `OpeningSession: duplicate map id ${map.id}`);
    byId.set(map.id, map);
  }
  return byId;
}

/**
 * Copy exact per-sequence frameCounts for s/RCES{id} records.
 * @param {any} input
 * @returns {Map<any,any>}
 */
export function normalizeSpriteFrames(input) {
  const frames = new Map();
  const put = (/** @type {any} */ name, /** @type {any} */ record) => {
    const sequences = record?.parsed?.sequences;
    if (!Array.isArray(sequences)) return;
    frames.set(name, sequences.map((s) => s.frameCount));
  };
  if (input instanceof Map) {
    for (const [name, record] of input) put(name, record);
  } else if (Array.isArray(input)) {
    for (const record of input) put(record?.name, record);
  } else if (Array.isArray(input?.sprites)) {
    for (const record of input.sprites) put(record?.name, record);
  } else {
    throw new TypeError('OpeningSession: spritesJson must be { sprites: [...] }, an array, or a Map');
  }
  return frames;
}

/**
 * @param {any} input
 * @returns {Map<number,{w:number,h:number}>}
 */
export function normalizeImageDimensions(input) {
  if (input === undefined) return new Map([[0, { w: 275, h: 206 }]]);
  const dims = new Map();
  const entries = input instanceof Map ? input.entries() : Object.entries(input);
  for (const [key, value] of entries) {
    const id = Number(key);
    if (!Number.isInteger(id) || value == null || !Number.isInteger(value.w) || !Number.isInteger(value.h)) {
      throw new TypeError('OpeningSession: imageDimensions must map image id to {w,h} integers');
    }
    dims.set(id, { w: value.w, h: value.h });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

/**
 * Viewport geometry for a map image: displayed = min(map, viewport),
 * origin centers the smaller map in the window, maxscroll clamps the rest.
 */
/**
 * @param {number} mapW
 * @param {number} mapH
 */
export function computeViewport(mapW, mapH) {
  const displayed = { w: Math.min(mapW, VIEWPORT.w), h: Math.min(mapH, VIEWPORT.h) };
  const origin = {
    x: mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - mapW) >> 1),
    y: mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - mapH) >> 1),
  };
  const maxscroll = { x: Math.max(0, mapW - VIEWPORT.w), y: Math.max(0, mapH - VIEWPORT.h) };
  return { dims: { w: mapW, h: mapH }, displayed, origin, maxscroll };
}

/**
 * World-center target to clamped scroll (never treats the center as scroll).
 * @param {number} worldX
 * @param {number} worldY
 * @param {any} viewport
 */
export function targetScroll(worldX, worldY, viewport) {
  return {
    x: clamp(worldX - Math.floor(viewport.displayed.w / 2), 0, viewport.maxscroll.x),
    y: clamp(worldY - Math.floor(viewport.displayed.h / 2), 0, viewport.maxscroll.y),
  };
}

/**
 * Shallow-clone a nullable snapshot sub-object (null stays null).
 * @param {any} value
 * @returns {any}
 */
export function cloneOrNull(value) {
  return value === null ? null : { ...value };
}

/**
 * @param {any} face
 * @returns {any}
 */
export function cloneFace(face) {
  if (face === undefined) return undefined;
  return face === null ? null : { ...face };
}

/**
 * @param {any} dialogue
 * @returns {any}
 */
export function cloneDialogue(dialogue) {
  if (dialogue === null) return null;
  return { ...dialogue, face: cloneFace(dialogue.face) };
}

/**
 * @param {any} viewport
 * @returns {any}
 */
export function cloneViewport(viewport) {
  if (viewport === null) return null;
  return {
    dims: { ...viewport.dims },
    displayed: { ...viewport.displayed },
    origin: { ...viewport.origin },
    maxscroll: { ...viewport.maxscroll },
  };
}

/**
 * @param {any} session
 * @returns {string}
 */
export function snapshotStatus(session) {
  if (session.error !== null) return 'blocked';
  if (session.wait !== null) return 'waiting';
  return session.pc < session.instructions.length ? 'waiting' : 'done';
}
