// @ts-check
/**
 * Native minimap pure model (no DOM, no canvas, no state writes).
 *
 * Evidence: `.analysis/opencode/minimap-collision-shortcut-contract.md`
 * (native `FLOOR_IDX` 0x6e460, `getFloor` 0x3b9c4, `getRoomIdx` 0x3ba30,
 * `loadMiniMap` 0x5bd94..bcc, `MiniMap_Render` 0x56598..66b8).
 *
 * This module owns ONLY the address math and the exact draw plan:
 * - `minimapAddress(mapId)` -> `{ floor, room, bit }` (bit = floor*10+room)
 *   or null when the map has no minimap (mapId >= 34, including the
 *   opening 105/106 range). Only nonnegative integer map IDs participate.
 * - `buildMinimapModel({ mapId, mapsById, minimapBytes, spriteDefinitions,
 *   manifest })` -> validated availability, floor/room/bit, title texts,
 *   visited sequence IDs, the note draw, per-room draw list (frame 0,
 *   direction 1 at 120,200), and the current-room draw (frame 0,
 *   direction 2 at 120,200).
 *
 * Native draw order (MiniMap_Render): underlying room (host paints it),
 * full-screen black 200/255 dimmer, note skin s/RCNO+s/RMNO seq 1 frame 0
 * dir 1 at (120,200), every visited sequence frame 0 dir 1 at (120,200),
 * current room sequence frame 0 dir 2 at (120,200), then floor/name titles
 * in black. The renderer owns the pixels; the host owns input/pause/mount
 * and the VM owns visitation writes. This module never writes
 * `minimapBytes` and never mutates its inputs.
 *
 * Title layout (exact, binary-proven): the contract records the native
 * title calls as `Map_drawMapTitle(0,120,124,2)` then `(1,190,124,2)`
 * (kept verbatim in `TITLE_CALLS_RAW`): the floor line is right-aligned
 * ending at (120,124), the room-name line right-aligned ending at
 * (190,124), both black. `HF_DrawTextAnchorH` 0x48f68..88 proves anchor
 * 2 means RIGHT alignment (subtract the full text width), so the
 * renderer draws both lines with right alignment — no provisional
 * centering, no stacked layout.
 *
 * Browser-safe: plain data in, frozen plain data out.
 */

import { directionParts, sequenceCount } from '../../resources/sprites.js';
import { groupChildren } from '../../resources/assets.js';

/** Native FLOOR_IDX bytes at 0x6e460 (22 1d 18 0f 07 00). */
export const FLOOR_INDEX_BYTES = Object.freeze([34, 29, 24, 15, 7, 0]);

/**
 * Original minimap common-cancel touch zone (MainFrame_ElementPointCancel
 * 0x4dad0: frameW-52/frameH-32, width50/height30 at 240x400).
 * Approved ROP1-B136 (S08-01): the port uses a strict upper bound
 * (188..237, 368..397) so the zone matches the drawn cancel art.
 * The visible cancel artwork (c/RPT1 child9, 20x20 at (220,380)) is
 * smaller than the touch zone; never invent an any-touch close, a left
 * *MAP close hitbox, or a generic web close button. Outside the zone map
 * taps are consumed without moving the hidden world cursor. Pure.
 */
export const MINIMAP_CANCEL_RECT = Object.freeze([188, 368, 50, 30]);
/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function isMinimapCancelPoint(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const [rx, ry, w, h] = MINIMAP_CANCEL_RECT;
  return x >= rx && x < rx + w && y >= ry && y < ry + h;
}

/**
 * Map-ID ranges per floor (getFloor 0x3b9c4 / getRoomIdx 0x3ba30).
 * Maps >= 34 (including opening 105/106) are unavailable (-1).
 */
export const FLOOR_RANGES = Object.freeze([
  Object.freeze({ min: 0, max: 6, floor: 5 }),
  Object.freeze({ min: 7, max: 14, floor: 4 }),
  Object.freeze({ min: 15, max: 23, floor: 3 }),
  Object.freeze({ min: 24, max: 28, floor: 2 }),
  Object.freeze({ min: 29, max: 33, floor: 1 }),
]);

/**
 * Ordinary room count is NOT the sequence cap: floors carry extra
 * connector sequences (and opcode 57 can reveal their bits).
 * Floor -> sequence count, matching s/RCF{floor} definitions.
 */
export const FLOOR_SEQUENCE_COUNTS = Object.freeze({ 1: 5, 2: 6, 3: 10, 4: 9, 5: 7 });

/** Native minimap origin: every sequence draws at screen (120,200). */
export const MINIMAP_ORIGIN = Object.freeze({ x: 120, y: 200 });

/** Full-screen dimmer alpha over the normally rendered room (black 200/255). */
export const MINIMAP_DIMMER_ALPHA = 200 / 255;

/** Note skin: s/RCNO + s/RMNO, sequence 1, frame 0, direction 1 (73 parts). */
export const MINIMAP_NOTE = Object.freeze({
  resource: 's/RCNO',
  imageGroup: 's/RMNO',
  sequence: 1,
  frame: 0,
  direction: 1,
});

/** Raw contract title tuples (second tuple kept verbatim, see note above). */
export const TITLE_CALLS_RAW = Object.freeze([
  Object.freeze({ slot: 0, x: 120, y: 124, anchor: 2 }),
  Object.freeze({ slot: 1, x: 190, y: 124, anchor: 2 }),
]);

/**
 * Interpreted title lines (exact per binary proof): floor line
 * right-aligned ending at (120,124), room-name line right-aligned ending
 * at (190,124), black, anchor 2.
 */
export const MINIMAP_TITLES = Object.freeze([
  Object.freeze({ slot: 0, x: 120, y: 124, anchor: 2, color: '#000', align: 'right' }),
  Object.freeze({ slot: 1, x: 190, y: 124, anchor: 2, color: '#000', align: 'right' }),
]);

export const MINIMAP_UNAVAILABLE_FLOOR = -1;

/**
 * Pure address for a map ID: `{ floor, room, bit }` with
 * bit = floor * 10 + room, or null when unavailable. Only nonnegative
 * integer IDs participate; anything else yields null (never a throw,
 * never an invented floor).
 * @param {any} mapId
 */
export function minimapAddress(mapId) {
  if (!Number.isInteger(mapId) || mapId < 0) return null;
  for (const range of FLOOR_RANGES) {
    if (mapId >= range.min && mapId <= range.max) {
      const room = mapId - range.min;
      return { floor: range.floor, room, bit: range.floor * 10 + room };
    }
  }
  return null;
}

/**
 * LSB-first minimap bit read (getSwitchMiniMap packing); pure read.
 * @param {number[]} minimapBytes
 * @param {number} id
 * @returns {number}
 */
export function readMinimapBit(minimapBytes, id) {
  if (!Array.isArray(minimapBytes)) throw new TypeError('minimap: minimapBytes must be an array');
  if (!Number.isInteger(id) || id < 0) throw new RangeError(`minimap: expected non-negative integer bit id, got ${id}`);
  return ((minimapBytes[id >> 3] ?? 0) >>> (id & 7)) & 1;
}

/**
 * @param {any} mapsById
 * @returns {(function(any): any)}
 */
function requireMapsById(mapsById) {
  if (mapsById instanceof Map) return (id) => mapsById.get(id);
  if (mapsById !== null && typeof mapsById === 'object') return (id) => mapsById[id];
  throw new TypeError('minimap: mapsById must be a Map or plain object');
}

/**
 * @param {any} spriteDefinitions
 * @param {string} name
 * @returns {any}
 */
function requireSpriteDef(spriteDefinitions, name) {
  const def = spriteDefinitions instanceof Map
    ? spriteDefinitions.get(name)
    : spriteDefinitions?.[name];
  if (!def || !def.parsed || !Array.isArray(def.parsed.sequences)) {
    throw new Error(`minimap: sprite definition ${name} missing (no fakes)`);
  }
  return def;
}

/**
 * @param {any} manifest
 * @param {string} recordName
 */
function groupImages(manifest, recordName) {
  if (!manifest || !manifest.recordByName || !manifest.imageById) {
    throw new TypeError('minimap: manifest must be a loaded manifest handle (recordByName/imageById)');
  }
  return groupChildren(manifest, recordName).map((/** @type {any} */ image) => ({ url: image.src, format: image.format }));
}

/**
 * @param {any} entry
 */
function drawEntry(entry) {
  const { resource, imageGroup, images, sequence, frame, direction, parts } = entry;
  return Object.freeze({
    resource,
    imageGroup,
    images: Object.freeze(images.map((/** @type {any} */ item) => Object.freeze({ ...item }))),
    sequence,
    frame,
    direction,
    x: MINIMAP_ORIGIN.x,
    y: MINIMAP_ORIGIN.y,
    parts: Object.freeze(parts.map((/** @type {any} */ part) => Object.freeze({ ...part }))),
  });
}

/**
 * Pure minimap plan for one map. Inputs are read-only:
 * - `mapId`: integer map ID.
 * - `mapsById`: Map (or plain object) of id -> `{ floor, name }`.
 * - `minimapBytes`: LSB-first visitation bank (read, never written).
 * - `spriteDefinitions`: Map (or object) of sprite name -> parsed audit
 *   entry (`s/RCF{floor}`, `s/RCNO` required when available).
 * - `manifest`: loaded manifest handle for `s/RMF{floor}` / `s/RMNO`
 *   image groups (exact order, duplicates preserved).
 *
 * Returns a frozen plan:
 * `{ available, floor, room, bit, title: { floorText, roomText },
 *   visitedSequenceIds, note, drawList, currentRoomDraw, titles }`.
 * When unavailable: `available` false, `floor` -1, empty lists, null draws.
 * The plan carries no background/inversion state: inversion isolation is
 * structural (there is nowhere to put it).
 * @param {any} input
 */
export function buildMinimapModel(input) {
  const { mapId, mapsById, minimapBytes, spriteDefinitions, manifest } = input;
  if (!Number.isInteger(mapId)) throw new TypeError(`minimap: mapId must be an integer, got ${mapId}`);
  if (!Array.isArray(minimapBytes)) throw new TypeError('minimap: minimapBytes must be an array');
  if (!spriteDefinitions) throw new TypeError('minimap: spriteDefinitions required');
  const address = minimapAddress(mapId);
  if (address === null) {
    return Object.freeze({
      available: false,
      floor: MINIMAP_UNAVAILABLE_FLOOR,
      room: null,
      bit: null,
      title: Object.freeze({ floorText: '', roomText: '' }),
      visitedSequenceIds: Object.freeze([]),
      note: null,
      drawList: Object.freeze([]),
      currentRoomDraw: null,
      titles: Object.freeze([]),
    });
  }
  const { floor, room, bit } = address;
  const lookup = requireMapsById(mapsById);
  const map = lookup(mapId);
  if (!map || typeof map.floor !== 'string' || typeof map.name !== 'string') {
    throw new Error(`minimap: map ${mapId} record with floor/name text missing (no fakes)`);
  }
  const floorDef = requireSpriteDef(spriteDefinitions, `s/RCF${floor}`);
  const noteDef = requireSpriteDef(spriteDefinitions, MINIMAP_NOTE.resource);
  const parsedCount = sequenceCount(floorDef);
  const expectedCount = FLOOR_SEQUENCE_COUNTS[floor];
  if (parsedCount !== expectedCount) {
    throw new Error(`minimap: s/RCF${floor} holds ${parsedCount} sequences, expected ${expectedCount}`);
  }
  const floorImages = groupImages(manifest, `s/RMF${floor}`);
  const noteImages = groupImages(manifest, MINIMAP_NOTE.imageGroup);

  const visitedSequenceIds = [];
  for (let seq = 0; seq < parsedCount; seq += 1) {
    if (readMinimapBit(minimapBytes, floor * 10 + seq) === 1) visitedSequenceIds.push(seq);
  }
  const drawList = visitedSequenceIds.map((seq) => drawEntry({
    resource: `s/RCF${floor}`,
    imageGroup: `s/RMF${floor}`,
    images: floorImages,
    sequence: seq,
    frame: 0,
    direction: 1,
    parts: directionParts(floorDef, seq, 0, 1),
  }));
  const note = drawEntry({
    resource: MINIMAP_NOTE.resource,
    imageGroup: MINIMAP_NOTE.imageGroup,
    images: noteImages,
    sequence: MINIMAP_NOTE.sequence,
    frame: MINIMAP_NOTE.frame,
    direction: MINIMAP_NOTE.direction,
    parts: directionParts(noteDef, MINIMAP_NOTE.sequence, MINIMAP_NOTE.frame, MINIMAP_NOTE.direction),
  });
  const currentRoomDraw = drawEntry({
    resource: `s/RCF${floor}`,
    imageGroup: `s/RMF${floor}`,
    images: floorImages,
    sequence: room,
    frame: 0,
    direction: 2,
    parts: directionParts(floorDef, room, 0, 2),
  });
  const titles = MINIMAP_TITLES.map((line, index) => Object.freeze({
    ...line,
    text: index === 0 ? map.floor : map.name,
  }));
  return Object.freeze({
    available: true,
    floor,
    room,
    bit,
    title: Object.freeze({ floorText: map.floor, roomText: map.name }),
    visitedSequenceIds: Object.freeze(visitedSequenceIds),
    note,
    drawList: Object.freeze(drawList),
    currentRoomDraw,
    titles: Object.freeze(titles),
  });
}
