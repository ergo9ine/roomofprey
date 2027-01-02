// @ts-check
/** RoP4 COMMON (global collection) record + the collection switch writers.
 *
 * Native `CommonDGameData` (file `cdg_h`, 0x6a bytes, DES-wrapped; NOT per slot — one global file):
 *   save `FileSystem::FS_SaveCommonDGameData 0x8e26c`, load `FS_LoadCommonDGameData 0x8d4a4`,
 *   zero-init `FS_InitCommonDGameData 0x8ced0`. Layout (record offset <- gd offset, all pinned by
 *   Unicorn vectors in tests/fixtures/rop4-parity-saves/common-vectors.json, harness
 *   tools/rop-audit/rop4-common-cpu.py):
 *
 *     +0x00 u8   <- gd+0x192a   completion percent        (GameStart::SetCompPercent 0x9a138)
 *     +0x01 11 B <- gd+0x100    ending bank (2-bit MSB x 40)  memcpy 0x8e2c4
 *     +0x0c u16  <- gd+0x167a   mission bits 0..15        strh 0x8e2e0
 *     +0x0e u16  <- gd+0x167c   mission bits 16..31       strh 0x8e2ec
 *     +0x10 u16  <- gd+0x50     char mirror (op110 2-bit bank) strh 0x8e2f4
 *     +0x12 u8   <- gd+0x52                               strb 0x8e304
 *     +0x13 0x17 <- gd+0x2ce    profile bank (op117 2-bit x 90) memcpy 0x8e308
 *     +0x2a 0x33 <- gd+0x10b    keyword bank (op114 2-bit)    memcpy 0x8e320
 *     +0x5d 0xa  <- gd+0x16ae   minimap visited bank          memcpy 0x8e338
 *     +0x67 u8   <- gd+0x192b   system-menu open counter   (GameFrame::SelectMenu 0x97418)
 *     +0x68 u8   <- gd+0x192c   save counter               (QuickSave::Init 0xc6198)
 *     +0x69 u8   <- gd+0x192d   OK-press counter           (Cursor::PressOkKey 0x5f198)
 *
 * The record is WHOLE-FILE-GLOBAL: every slot save / ending popup / collection save rewrites it, the
 * Continue load overlays it AFTER the per-slot DGame record (`FS_LoadDataType 0x8fcf4` mode 1 calls
 * `FS_LoadCommonDGameData 0x8fdc0` fifth), New Game never loads it (mode 0 keeps the in-memory copy),
 * and it is wiped (`FS_InitCommonDGameData`) only when NO slot file exists
 * (`NewLoad::onReleasedComponent 0xb9f84-0xb9fb0`: the `FS_isExistDGData` x3 probe loop).
 *
 * The collection writers modelled here are the native `GameData::SetMissionSwitch 0x92a48`,
 * `SetSwitchEnd 0x92f7c` and `SetMiniMapSwitch 0x92dfc` (vector-verified including the
 * all-0..22 -> mission 23, all-40-endings -> mission 22 and the 33-room -> mission 19 chains).
 */

export const ROP4_COMMON_RECORD_BYTES = 0x6a;

export const ROP4_COMMON_LAYOUT = Object.freeze({
  compPercent: Object.freeze({ off: 0x00, width: 1, gd: 0x192a }),
  endings: Object.freeze({ off: 0x01, width: 11, gd: 0x100 }),
  mission: Object.freeze({ off: 0x0c, width: 4, gd: 0x167a }),
  charMirror: Object.freeze({ off: 0x10, width: 3, gd: 0x50 }),
  profile: Object.freeze({ off: 0x13, width: 0x17, gd: 0x2ce }),
  keyword: Object.freeze({ off: 0x2a, width: 0x33, gd: 0x10b }),
  miniMap: Object.freeze({ off: 0x5d, width: 10, gd: 0x16ae }),
  counters: Object.freeze({ off: 0x67, width: 3, gd: 0x192b }),
});

/** `SetMissionSwitch 0x92a48` guard `cmp r3,#0x170000; bhi 0x92b00`: ids above 23 drop. */
export const ROP4_MISSION_MAX_ID = 23;
/** Missions 0..22 all set -> mission 23 (the `cmp r5,#0x17` AND-loop 0x92aac-0x92ad4). */
export const ROP4_MISSION_ALL_ID = 23;
/** `SetSwitchEnd 0x92f7c` 40-loop (`cmp r1,#0x280000 0x92ffc`) -> `SetMissionSwitch(0x16,1) 0x93010`. */
export const ROP4_MISSION_ALL_ENDINGS = 22;
/** `SetMiniMapSwitch 0x92dfc` all-rooms award `mov r1,#0x13 0x92ee8`. */
export const ROP4_MISSION_ALL_ROOMS = 19;
/** The op111 head `SetMissionSwitch(5,1) 0x87eb0` (`mov r1,#5 0x87ea4`). */
export const ROP4_MISSION_ENDING_SEEN = 5;
/** Counter lanes (record +0x67..0x69) with their saturation caps + mission awards. */
export const ROP4_COUNTER_MENU = Object.freeze({ index: 0, cap: 30, mission: 7 });      // 0x97430-0x974b8
export const ROP4_COUNTER_SAVE = Object.freeze({ index: 1, cap: 50, mission: 8 });      // 0xc61b4-0xc61d0
export const ROP4_COUNTER_OK = Object.freeze({ index: 2, cap: 100, mission: 9 });       // 0x5f1b8-0x5f244

/**
 * @param {any} v
 * @returns {any}
 */
const u8 = (v) => v & 0xff;

/**
 * @param {any} bank
 * @param {any} width
 * @returns {any}
 */
function padded(bank, width) {
  const out = new Array(width).fill(0);
  if (Array.isArray(bank)) for (let i = 0; i < width && i < bank.length; i += 1) out[i] = u8(bank[i] ?? 0);
  return out;
}

/** Fresh zero lanes = `FS_InitCommonDGameData 0x8ced0` (the gd+0x192e KGame byte is NOT a Common lane). */
export function emptyCommonLanes4() {
  return {
    compPercent: 0,
    endings: new Array(11).fill(0),
    mission: new Array(4).fill(0),
    charMirror: new Array(3).fill(0),
    profile: new Array(0x17).fill(0),
    keyword: new Array(0x33).fill(0),
    miniMap: new Array(10).fill(0),
    counters: [0, 0, 0],
  };
}

/** Encode the lanes into the native 0x6a-byte plaintext record (`FS_SaveCommonDGameData 0x8e26c`). */
/**
 * @param {any} lanes
 * @returns {any}
 */
export function encodeCommon4(lanes) {
  const l = { ...emptyCommonLanes4(), ...lanes };
  const rec = new Array(ROP4_COMMON_RECORD_BYTES).fill(0);
  /**
   * @param {any} spec
   * @param {any} bytes
   * @returns {any}
   */
  const put = (spec, bytes) => {
    const b = padded(bytes, spec.width);
    for (let i = 0; i < spec.width; i += 1) rec[spec.off + i] = b[i];
  };
  rec[0] = u8(Array.isArray(l.compPercent) ? l.compPercent[0] : l.compPercent);
  put(ROP4_COMMON_LAYOUT.endings, l.endings);
  put(ROP4_COMMON_LAYOUT.mission, l.mission);
  put(ROP4_COMMON_LAYOUT.charMirror, l.charMirror);
  put(ROP4_COMMON_LAYOUT.profile, l.profile);
  put(ROP4_COMMON_LAYOUT.keyword, l.keyword);
  put(ROP4_COMMON_LAYOUT.miniMap, l.miniMap);
  put(ROP4_COMMON_LAYOUT.counters, l.counters);
  return rec;
}

/** Decode a 0x6a-byte record into lanes (`FS_LoadCommonDGameData 0x8d4a4`). */
/**
 * @param {any} record
 * @returns {any}
 */
export function decodeCommon4(record) {
  if (!Array.isArray(record) || record.length !== ROP4_COMMON_RECORD_BYTES
    || record.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new TypeError(`decodeCommon4: expected ${ROP4_COMMON_RECORD_BYTES} u8 bytes`);
  }
  /**
   * @param {any} spec
   * @returns {any}
   */
  const take = (spec) => record.slice(spec.off, spec.off + spec.width);
  return {
    compPercent: record[0],
    endings: take(ROP4_COMMON_LAYOUT.endings),
    mission: take(ROP4_COMMON_LAYOUT.mission),
    charMirror: take(ROP4_COMMON_LAYOUT.charMirror),
    profile: take(ROP4_COMMON_LAYOUT.profile),
    keyword: take(ROP4_COMMON_LAYOUT.keyword),
    miniMap: take(ROP4_COMMON_LAYOUT.miniMap),
    counters: take(ROP4_COMMON_LAYOUT.counters),
  };
}

/** Validate a stored/imported record (shape only; the DES layer is the device's). */
/**
 * @param {any} record
 * @returns {any}
 */
export function isCommonRecord4(record) {
  return Array.isArray(record) && record.length === ROP4_COMMON_RECORD_BYTES
    && record.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);
}

/** `GetBitSwitch 0x8fefc` / `SetBitSwitch 0x8ff2c`: LSB-first 1-bit bank, `bit := (value == 1)`. */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
export function getBit4(bank, id) {
  return ((bank[id >> 3] ?? 0) >>> (id & 7)) & 1;
}

/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function setBit4(bank, id, value) {
  const index = id >> 3;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  const mask = 1 << (id & 7);
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : (bank[index] & ~mask) & 0xff;
}

/** `Get2BitSwitch 0x8fe70` / `Set2BitSwitch 0x8fea8`: MSB-first 2-bit bank (`& 3`). */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
export function get2Bit4(bank, id) {
  return ((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3;
}

/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function set2Bit4(bank, id, value) {
  const index = id >> 2;
  const shift = 2 * (3 - (id & 3));
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
}

/**
 * `GameData::SetMissionSwitch(id, value) 0x92a48`: ids > 23 drop; `value == 1` on an already-set bit
 * returns (no write, no popup); else the bit takes `(value == 1)`, a collect popup (kind 4, id) is
 * queued iff the in-game flag `[_cGVar+0xa]` is set (`GameFrame::Init 0x9773c` sets it, `Free
 * 0x96b20` clears it), and when missions 0..22 are all set the chain re-enters for id 23.
 * `mission` is the 4-byte bank (gd+0x167a..d); returns the ordered list of popups it queued.
 */
/**
 * @param {any} mission
 * @param {any} id
 * @param {any} value
 * @param {any} arg3
 * @returns {any}
 */
export function setMissionSwitch4(mission, id, value, { inGame = true } = {}) {
  const popups = [];
  let ident = id;
  let val = value;
  // Native is a loop over `bne 0x92a6c` (re-entry with r5 = 0x17 / sl = 1), never deeper than two turns.
  for (let turn = 0; turn < 2; turn += 1) {
    if (ident < 0 || ident > ROP4_MISSION_MAX_ID) break;
    if (val === 1 && getBit4(mission, ident) !== 0) break;
    setBit4(mission, ident, val);
    if (inGame) popups.push([4, ident]);
    let all = true;
    for (let i = 0; i < ROP4_MISSION_ALL_ID; i += 1) {
      if (getBit4(mission, i) === 0) all = false;
    }
    if (!all) break;
    ident = ROP4_MISSION_ALL_ID;
    val = 1;
  }
  return popups;
}

/**
 * `GameData::SetSwitchEnd(id, value) 0x92f7c` (`SetSwitchEndOn 0x93020` = value 1): ids > 39 drop;
 * the 2-bit field takes `value & 3` UNCONDITIONALLY (a re-reached ending re-latches 2 -> 1); id 36 with
 * value 1 stamps the all-clear byte (`gd+0x192e := 1 0x92fc4`); when all 40 fields are non-zero
 * mission 22 is set (`0x93010`). Returns `{ wrote, allClear, popups }`.
 */
/**
 * @param {any} endings
 * @param {any} mission
 * @param {any} id
 * @param {any} value
 * @param {any} arg4
 * @returns {any}
 */
export function setSwitchEnd4(endings, mission, id, value, { inGame = true } = {}) {
  if (id < 0 || id > 39) return { wrote: false, allClear: false, popups: [] };
  set2Bit4(endings, id, value & 0xff);
  const allClear = value === 1 && id === 36;
  let all = true;
  for (let i = 0; i < 40; i += 1) {
    if (get2Bit4(endings, i) <= 0) all = false;
  }
  const popups = all ? setMissionSwitch4(mission, ROP4_MISSION_ALL_ENDINGS, 1, { inGame }) : [];
  return { wrote: true, allClear, popups };
}

/** The four post-increment-exit loops of `SetMiniMapSwitch 0x92e28-0x92ed8` (33 gating rooms). */
export const ROP4_MINIMAP_GATING = Object.freeze([
  ...[1, 2, 3, 4, 5, 6], ...[10, 11, 12], ...Array.from({ length: 21 }, (_, i) => 15 + i), ...[70, 71, 72],
]);

/**
 * `GameData::SetMiniMapSwitch(id, value) 0x92dfc`: the guard `cmp r1,#0x4a; ble` lets ids <= 74
 * through (a larger id is the `pop 0x92e10` silent drop), the visited bit takes `(value == 1)`, and the
 * four loops over the gating rooms arm `SetMissionSwitch(19,1)`. Returns `{ wrote, popups }`.
 */
/**
 * @param {any} miniMap
 * @param {any} mission
 * @param {any} id
 * @param {any} value
 * @param {any} arg4
 * @returns {any}
 */
export function setMiniMapSwitch4(miniMap, mission, id, value, { inGame = true } = {}) {
  if (id < 0 || id > 0x4a) return { wrote: false, popups: [] };
  setBit4(miniMap, id, value);
  let all = true;
  for (const room of ROP4_MINIMAP_GATING) if (getBit4(miniMap, room) === 0) all = false;
  const popups = all ? setMissionSwitch4(mission, ROP4_MISSION_ALL_ROOMS, 1, { inGame }) : [];
  return { wrote: true, popups };
}
