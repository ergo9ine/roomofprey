// @ts-check
/** GAME-PACK 4 (RoP4) MINIMAP (2,15) MODEL — the two CSV map tables and the
 *  visited bank, exact to the NATIVE READERS in `libroomofprey4.arm32`
 *  (MiniMap::Init 0xb47b8 / MiniMap::PostRender 0xb4368 /
 *  GameData::SetMiniMapSwitch 0x92dfc). Pure over Uint8Array / u8-bank
 *  input: no DOM, no fs, no VM import. No image is ever opened.
 *
 *  Table 9 (df1591_0, `CSVData::Set_Room`, [pCSVData+0x3c]): 75 rows, RAM
 *  pitch 12 (`mov ip,#0xc 0xb47d0`, `mul r3,ip,r3 0xb47ec`): +0x00 mapId
 *  (ldrb 0xb47f4 -> [this+0x84] 0xb47fc; s8 guard `cmp r1,#0 / ble
 *  0xb48e4` — mapId <= 0 opens with NO map image), +0x04 room-name string
 *  (PostRender 0xb43f8 arm), +0x08 markerX s16, +0x0a markerY s16 (the
 *  marker reader `ldr r3,[r2,#8] / cmn r3,#1 0xb45c8` -> skip when -1;
 *  `ldrsh r3,[r2,#0xa] 0xb45d8`). Disk framing is the pack-4 catalog
 *  row family: [u8 mapId][u8 nameLen][CP949 name][s16 markerX][s16 markerY]
 *  (row tokens 'b t s s' — the committed `walkRoP4Row(group 9)` framing).
 *
 *  Table 10 (df1592_0, `CSVData::Set_Goal`, [pCSVData+0x38]): 94 rows, RAM
 *  pitch 8 (`lsl r0,r0,#3 0x4e6e0`), +0 map title / +4 description —
 *  indexed by saveByte4 (gd+0x187E, op113) at PostRender 0xb4480/0xb4518.
 *  Disk framing 't t' (two [u8 len][CP949] fields).
 *
 *  Visited bank: gd+0x16AE, 10 bytes, 1 bit per room LSB-first (SetBitSwitch
 *  0x8ff2c reached `add r1,r0,#0x1680 / add #0x2e 0x92e14-0x92e1c`, guard
 *  `cmp r1,#0x4a / ble 0x92e0c` — ids above 74 SILENT-DROP, replicated as
 *  `wrote:false`, never a throw: the native pop-return 0x92e10 is a drop).
 *  THE ONLY writer is MiniMap::Init stamping the current room on open
 *  (`bl SetMiniMapSwitch 0x92dfc 0xb4804`); the ONLY reader is the
 *  all-complete check inside SetMiniMapSwitch that arms SetMissionSwitch
 *  (19,1) 0x92a48 (`mov r1,#0x13 0x92ee8`). The draw NEVER reads the bank
 *  — effect, not state (whole-binary BL sweep, tests/rop4-minimap.test.js).
 *  The all-complete check is FOUR post-increment-exit loops (capstone
 *  re-decode 2026-09-19, 0x92e28-0x92ed8): each loop calls
 *  GetMiniMapSwitch 0x90f60 for r6, THEN `add r6,r6,#1` and exits when the
 *  incremented value hits the compare constant — so the checked ids are
 *  start..exit-1: {1..6 0x92e2c/#7 0x92e48}, {10..12 0x92e58/#13
 *  0x92e74}, {15..35 0x92e84/#36 0x92ea0}, {70..72 0x92eb0/#73 0x92ecc}
 *  — 33 ids, accumulated by `and r5,r0,r5` (any zero skips the award). The
 *  prose sets {1..7, 10..13, 15..36, 70..73} in minimap-frame.md are the
 *  START..EXIT reading of the same loops and are off by one AT THE TOP:
 *  the READER decides (trap: "effect vs. state is decided by the READER").
 *  Rooms 7, 13, 36 and 73 never gate the award; the wired suite re-derives
 *  the loops from the guest words, not from this module.
 *
 *  Map pictures: MiniMap::LoadMiniMapImg 0xb41d8 (`add r0,r1,#0x880` +
 *  `add r0,#0xc` -> id = r1+0x88c, `b GrpMgr::LoadGbm 0x9ead8 0xb41e0`);
 *  Init loads mapId-1 into [this+0x7c] (0xb48e8-0xb48f4) and the fixed 7
 *  into [this+0x80] (0xb48fc-0xb4904): images df2188_0..df2194_0 (1..7,
 *  178x116 raw singles) and marker df2195_0 (24x18, drawn with frame
 *  argument 4 `mov r4,#4 0xb45f0`, store 0xb45fc — a single-child gbm,
 *  so the blit reads child 0; scale 100 (`#0x64` 0xb45f4), alpha 255,
 *  mode 9 0xb4604).
 */

import { walkRoP4Row } from '../resources/catalogs.js';

/** Table 9 = catalog group 9 (asset 1582+9 = 1591); Table 10 = group 10. */
export const ROP4_MAP_TABLE9 = Object.freeze({
  record: 'df1591_0',
  csvGroup: 9,
  setter: 'Set_Room',
  ramSlot: '+0x3c',
  ramPitch: 12,
  rowCount: 75,
  fields: Object.freeze({ mapId: 0x00, roomName: 0x04, markerX: 0x08, markerY: 0x0a }),
});
export const ROP4_MAP_TABLE10 = Object.freeze({
  record: 'df1592_0',
  csvGroup: 10,
  setter: 'Set_Goal',
  ramSlot: '+0x38',
  ramPitch: 8,
  rowCount: 94,
  fields: Object.freeze({ mapTitle: 0x00, mapDesc: 0x04 }),
});

/** MiniMap::LoadMiniMapImg 0xb41d8: image id = argument + 0x88c (= 2188). */
export const ROP4_MINIMAP_IMG_BASE = 0x88c; // 2188
export const ROP4_MINIMAP_MAP_COUNT = 7; // mapId 1..7 -> df2188_0..df2194_0
export const ROP4_MINIMAP_MAP_RECORD_FIRST = 'df2188_0';
export const ROP4_MINIMAP_MAP_RECORD_LAST = 'df2194_0';
/** `mov r1,#7 0xb48fc` -> 2188+7: the 24x18 room-marker single. */
export const ROP4_MINIMAP_MARKER_RECORD = 'df2195_0';
export const ROP4_MINIMAP_MARKER_FRAME_ARG = 4; // `mov r4,#4 0xb45f0`, store 0xb45fc (single child -> index 0)

/** Visited bank (gd+0x16AE..0x16B7) — reader input, caller-owned bytes. */
export const ROP4_MINIMAP_VISITED_BASE = 0x16ae;
export const ROP4_MINIMAP_VISITED_BYTES = 10;
export const ROP4_MINIMAP_ROOM_ID_MAX = 0x4a; // 74 — guard `cmp r1,#0x4a 0x92dfc` (ble 0x92e0c)

/** The four all-complete loops inside SetMiniMapSwitch (post-increment exit,
 *  checked ids = start..exitAt-1; words cited in the header). */
export const ROP4_MINIMAP_MISSION19_LOOPS = Object.freeze([
  Object.freeze({ start: 1, exitAt: 7, firstAddr: 0x92e2c, cmpAddr: 0x92e48 }),
  Object.freeze({ start: 10, exitAt: 13, firstAddr: 0x92e58, cmpAddr: 0x92e74 }),
  Object.freeze({ start: 15, exitAt: 36, firstAddr: 0x92e84, cmpAddr: 0x92ea0 }),
  Object.freeze({ start: 70, exitAt: 73, firstAddr: 0x92eb0, cmpAddr: 0x92ecc }),
]);
export const ROP4_MINIMAP_MISSION19_IDS = Object.freeze(
  ROP4_MINIMAP_MISSION19_LOOPS.flatMap((l) => Array.from({ length: l.exitAt - l.start }, (_, i) => l.start + i)),
); // 33 ids: {1..6, 10..12, 15..35, 70..72}

/**
 * @param {any} msg
 * @returns {any}
 */
function fail(msg) {
  throw new Error(`rop4 minimap: ${msg}`);
}

/**
 * @param {any} raw
 * @param {any} what
 * @returns {any}
 */
function asBytes(raw, what) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  fail(`${what} must be a Uint8Array of raw record bytes`);
}

/**
 * @param {any} row
 * @param {any} k
 * @param {any} kind
 * @returns {any}
 */
function field(row, k, kind) {
  const f = row[k];
  if (!f || f[0] !== kind) fail(`catalog row token ${k} is not a '${kind}' field`);
  return f;
}

/**
 * Parse Table 9 (df1591_0) EXACT to the readers: [u8 mapId][u8 len][CP949
 * roomName][s16 markerX][s16 markerY] rows walked to exact EOF, named to
 * the RAM fields (+0x00/+0x04/+0x08/+0x0a, pitch 12). Fail-closed: any
 * overrun, residue or count drift throws naming the record.
 */
/**
 * @param {any} bytes
 * @returns {any}
 */
export function parseRoP4MapTable9(bytes) {
  const raw = asBytes(bytes, 'table 9');
  if (raw.length < 2) fail(`${ROP4_MAP_TABLE9.record}: too short for the s16 row count`);
  const header = raw[0] | (raw[1] << 8);
  const rowCount = header > 32767 ? header - 65536 : header;
  if (rowCount !== ROP4_MAP_TABLE9.rowCount) {
    fail(`${ROP4_MAP_TABLE9.record}: header declares ${rowCount} rooms, the readers index 0..74 (${ROP4_MAP_TABLE9.rowCount})`);
  }
  const rows = [];
  let off = 2;
  for (let id = 0; id < rowCount; id += 1) {
    const { fields, next } = walkRoP4Row(raw, off, 9, id);
    const mapId = field(fields, 0, 'b')[1];
    const roomName = field(fields, 1, 't')[1];
    const markerX = field(fields, 2, 's')[1];
    const markerY = field(fields, 3, 's')[1];
    rows.push(Object.freeze({
      id,
      mapId, // RAM +0x00 (`ldrb 0xb47f4`; Init reads it back s8 for the <=0 guard 0xb48dc-0xb48e4)
      roomName, // RAM +0x04 (string pointer; PostRender room-name arm 0xb43f8)
      markerX, // RAM +0x08 s16 (0xb45c4/0xb45dc; -1 -> marker omitted 0xb45c8)
      markerY, // RAM +0x0a s16 (0xb45d8)
      ramOff: id * ROP4_MAP_TABLE9.ramPitch, // `mul r3,ip,r3 0xb47ec`, ip = #0xc 0xb47d0
    }));
    off = next;
  }
  if (off !== raw.length) fail(`${ROP4_MAP_TABLE9.record}: ${raw.length - off} B residue after ${rowCount} rows (exact EOF required)`);
  return Object.freeze({
    kind: 'rop4-map-table9',
    ...ROP4_MAP_TABLE9,
    headerCount: rowCount,
    rows: Object.freeze(rows),
    consumed: off,
    byteLength: raw.length,
    exactEof: true,
  });
}

/**
 * Parse Table 10 (df1592_0) EXACT to the readers: 94 rows of
 * [u8 len][CP949 mapTitle][u8 len][CP949 mapDesc], RAM pitch 8
 * (`lsl #3 0x4e6e0`), indexed by saveByte4 (gd+0x187E, op113).
 */
/**
 * @param {any} bytes
 * @returns {any}
 */
export function parseRoP4MapTable10(bytes) {
  const raw = asBytes(bytes, 'table 10');
  if (raw.length < 2) fail(`${ROP4_MAP_TABLE10.record}: too short for the s16 row count`);
  const header = raw[0] | (raw[1] << 8);
  const rowCount = header > 32767 ? header - 65536 : header;
  if (rowCount !== ROP4_MAP_TABLE10.rowCount) {
    fail(`${ROP4_MAP_TABLE10.record}: header declares ${rowCount} entries, PostRender indexes 0..93 (${ROP4_MAP_TABLE10.rowCount})`);
  }
  const rows = [];
  let off = 2;
  for (let id = 0; id < rowCount; id += 1) {
    const { fields, next } = walkRoP4Row(raw, off, 10, id);
    const mapTitle = field(fields, 0, 't')[1];
    const mapDesc = field(fields, 1, 't')[1];
    rows.push(Object.freeze({
      id,
      mapTitle, // RAM +0x00 (0xb4480 arm)
      mapDesc, // RAM +0x04 (0xb4518 arm)
      ramOff: id * ROP4_MAP_TABLE10.ramPitch,
    }));
    off = next;
  }
  if (off !== raw.length) fail(`${ROP4_MAP_TABLE10.record}: ${raw.length - off} B residue after ${rowCount} rows (exact EOF required)`);
  return Object.freeze({
    kind: 'rop4-map-table10',
    ...ROP4_MAP_TABLE10,
    headerCount: rowCount,
    rows: Object.freeze(rows),
    consumed: off,
    byteLength: raw.length,
    exactEof: true,
  });
}

/**
 * @param {any} table
 * @param {any} spec
 * @returns {any}
 */
function tableRows(table, spec) {
  if (!table || table.kind !== `rop4-map-${spec}` || !Array.isArray(table.rows)) {
    fail(`need a parseRoP4MapTable${spec === 'table9' ? 9 : 10} parse result (raw ${spec === 'table9' ? ROP4_MAP_TABLE9.record : ROP4_MAP_TABLE10.record} bytes) — table data is never invented`);
  }
  return table;
}

/**
 * @param {any} table
 * @param {any} roomId
 * @param {any} spec
 * @returns {any}
 */
function rowOf(table, roomId, spec) {
  tableRows(table, spec);
  if (!Number.isInteger(roomId) || roomId < 0 || roomId >= ROP4_MAP_TABLE9.rowCount) {
    fail(`room id ${String(roomId)} outside 0..74 (Init ` + '`ldrh r1,[r5,#4] 0xb47d4`' + ` carries curRoomId; pitch-12 index 0xb47ec)`);
  }
  return table.rows[roomId];
}

/** Table 9 map slot: [this+0x84] mirror. 0 = off-map (Init 0xb48e4 skips
 *  the picture load; PostRender 0xb454c skips the blit on the null handle). */
/**
 * @param {any} table9
 * @param {any} roomId
 * @returns {any}
 */
export function mapOfRoom(table9, roomId) {
  return rowOf(table9, roomId, 'table9').mapId;
}

/** Staged map-picture record for a mapId (LoadMiniMapImg 0xb41d8 fold:
 *  0x88c + mapId - 1). mapId <= 0 -> null (no picture, named by the caller);
 *  mapId > 7 -> throw (image id beyond df2194_0 has no record). */
/**
 * @param {any} mapId
 * @returns {any}
 */
export function mapImageRecord(mapId) {
  if (!Number.isInteger(mapId)) fail(`mapId ${String(mapId)} is not an integer`);
  if (mapId <= 0) return null;
  if (mapId > ROP4_MINIMAP_MAP_COUNT) {
    fail(`mapId ${mapId} has no map picture (0x88c+${mapId}-1 = ${2188 + mapId - 1} beyond df2194_0)`);
  }
  return `df${ROP4_MINIMAP_IMG_BASE + mapId - 1}_0`;
}

/** The room's picture record straight from Table 9 (null when off-map). */
/**
 * @param {any} table9
 * @param {any} roomId
 * @returns {any}
 */
export function mapImageForRoom(table9, roomId) {
  return mapImageRecord(mapOfRoom(table9, roomId));
}

/** Table 9 marker slot: {markerX, markerY} or null when markerX === -1
 *  (`cmn r3,#1 / beq 0xb45cc` omits the marker). NEVER a guessed position. */
/**
 * @param {any} table9
 * @param {any} roomId
 * @returns {any}
 */
export function roomMarker(table9, roomId) {
  const row = rowOf(table9, roomId, 'table9');
  if (row.markerX === -1) return null;
  return Object.freeze({ markerX: row.markerX, markerY: row.markerY });
}

/** Table 10 text pair for a saveByte4 index (PostRender 0xb4480/0xb4518). */
/**
 * @param {any} table10
 * @param {any} saveByte4
 * @returns {any}
 */
export function goalTextFor(table10, saveByte4) {
  tableRows(table10, 'table10');
  if (!Number.isInteger(saveByte4) || saveByte4 < 0 || saveByte4 >= ROP4_MAP_TABLE10.rowCount) {
    fail(`saveByte4 ${String(saveByte4)} outside 0..93 (gd+0x187E is u8; only rows 0..93 exist)`);
  }
  const row = table10.rows[saveByte4];
  return Object.freeze({ mapTitle: row.mapTitle, mapDesc: row.mapDesc });
}

/* ------------------------- the visited bank (effect) ------------------------- */

/**
 * @param {any} bank
 * @returns {any}
 */
function checkVisitedBank(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_MINIMAP_VISITED_BYTES) {
    fail(`need the live ${ROP4_MINIMAP_VISITED_BYTES}-byte gd+0x${ROP4_MINIMAP_VISITED_BASE.toString(16).toUpperCase()} bank, got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) fail(`gd+${ROP4_MINIMAP_VISITED_BASE.toString(16)} bytes must be u8`);
  }
  return bank;
}

/**
 * Port fold of `GameData::GetMiniMapSwitch 0x90f60` -> `GetBitSwitch
 * 0x8fefc` on the gd+0x16AE base: byte = id>>3, bit = id&7, LSB-first.
 */
/**
 * @param {any} bank
 * @param {any} roomId
 * @returns {any}
 */
export function getMiniMapSwitch(bank, roomId) {
  checkVisitedBank(bank);
  if (!Number.isInteger(roomId) || roomId < 0 || roomId > ROP4_MINIMAP_ROOM_ID_MAX) {
    fail(`room id ${String(roomId)} outside 0..74 (guard cmp #0x4a 0x92dfc)`);
  }
  return (bank[roomId >> 3] >> (roomId & 7)) & 1;
}

/**
 * Port fold of `GameData::SetMiniMapSwitch 0x92dfc(gd, roomId, 1)` — the
 * ONLY bank writer, fired by MiniMap::Init on open (0xb4804). The native
 * silent-drops ids above 74 (`ble 0x92e0c` else pop 0x92e10); this model
 * replicates the drop as `{ wrote: false }`, never a throw. In place — the
 * caller's array IS gd+0x16AE (effect, not state: the draw has no reader;
 * wiring the open stamp + the SetMissionSwitch(19,1) award is the VM/host
 * seam, .analysis/rop4/spec-content/minimap-build.md).
 */
/**
 * @param {any} bank
 * @param {any} roomId
 * @param {any} value
 * @returns {any}
 */
export function stampVisited(bank, roomId, value = 1) {
  checkVisitedBank(bank);
  if (!Number.isInteger(value) || value < 0 || value > 1) fail(`switch value ${String(value)} outside 1-bit 0..1 (0x8ff2c shape)`);
  if (!Number.isInteger(roomId) || roomId < 0) {
    fail('room id ' + String(roomId) + ' is not a non-negative integer (curRoomId is ldrh 0xb47d4 - a garbage id fails closed, not a native silent-drop)');
  }
  if (roomId > ROP4_MINIMAP_ROOM_ID_MAX) {
    return Object.freeze({
      wrote: false,
      roomId,
      base: 'gd+0x16AE',
      via: 'SetMiniMapSwitch 0x92dfc: cmp r1,#0x4a 0x92dfc / pop-return 0x92e10 — silent drop above 74 replicated, never a throw',
    });
  }
  const byte = roomId >> 3;
  const mask = 1 << (roomId & 7);
  bank[byte] = (value === 1 ? bank[byte] | mask : bank[byte] & ~mask) & 0xff;
  return Object.freeze({
    wrote: true,
    roomId,
    byte,
    bit: roomId & 7,
    value,
    base: 'gd+0x16AE',
    via: 'SetMiniMapSwitch 0x92dfc -> SetBitSwitch 0x8ff2c (add #0x1680 0x92e14 + add #0x2e 0x92e1c), LSB-first id&7',
    mission19Armed: value === 1 ? allVisitedForMission19(bank) : false,
  });
}

/** The four-loop all-complete check that arms `SetMissionSwitch(19,1)
 *  0x92a48` (0x92ee0 beq-return else fall through to 0x92ee8):
 *  TRUE iff every id of ROP4_MINIMAP_MISSION19_IDS is set in the bank. */
/**
 * @param {any} bank
 * @returns {any}
 */
export function allVisitedForMission19(bank) {
  checkVisitedBank(bank);
  for (const id of ROP4_MINIMAP_MISSION19_IDS) {
    if (((bank[id >> 3] >> (id & 7)) & 1) === 0) return false; // `and r5,r0,r5`, beq 0x92e10 on zero
  }
  return true;
}

