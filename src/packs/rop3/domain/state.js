// @ts-check
/* GAME-PACK 3 (RoP3) run-state extension — the banks and address-tagged
 *  operand bindings of the runtime guard.
 *
 * All bank encodings are the native ones (conditions.md steps 4..22 +
 * "bank encoding rules" step 23), and they MATTER FOR SAVE PARITY:
 *   - TWO-BIT banks are MSB-FIRST: `value = (bank[i>>2] >> ((3-(i&3))*2)) & 3`
 *     (`GameData_getSwitch @0x4c5e8`) — char (16 rows), keyword (212),
 *     select (284), profile (104), passChar (16);
 *   - ONE-BIT banks are LSB-FIRST: `bit = (bank[i>>3] >> (i&7)) & 1`
 *     (`GameData_getBitSwitch @0x4c674`) — end (32, setter guards <=0x1d),
 *     event (752, setter guards <=0x2ed), situ (64), mission (24).
 * The asymmetry is real: one shared helper would silently corrupt a family,
 * so both live here as two distinct primitives and the unit test asserts
 * they are NOT interchangeable.
 *
 * `NATIVE_ADDR` + `createOperandBindings` are guard part B: the VM's
 * condition interpreter may only read/write through the OperandSource
 * (cond-probe.js), so every evaluation records the ABSOLUTE guest address it
 * touched and the frozen source table can be asserted against it.
 *
 * Pure platform helper reused VERBATIM (pack-neutral): the C-truncating door
 * index mod-100 reduction `doorIndexMod100` (`src/platform/primitives/bitbank.js`).
 */
import { doorIndexMod100 } from '../../../platform/primitives/bitbank.js';
import { ROP3_CAPACITIES } from './cond-sources.js';

export { doorIndexMod100 };

/** Guest addresses the VM can read/write (conditions.md step 25). String
 *  forms are the pointer/relative natives (`*(0xb2ce0)+0x12` = the cursor
 *  type byte behind the _iIDCursor pointer; `frame+0x10` = GameFrame timer
 *  limit field through MainFrame_Get()+8). */
export const NATIVE_ADDR = Object.freeze({
  switchChar: 0xb2d10,
  switchKeyword: 0xb2d4c,
  switchSelect: 0xb2fa0,
  switchSitu: 0xb2f8c,
  switchEnd: 0xb2f28,
  switchEvent: 0xb2f2c,
  switchMission: 0xb331c,
  switchProfile: 0xb3296, // kg_h +0x19..0x32 (26 B) — exact VA not re-proven, per-record offset is
  passChar: 0xb2d20,      // _switchPassCharIdx (GameData_getSwitchPassChar @0x4c714 / setSwitchPassChar @0x4c810); dg_u +0x2A..0x2D (saveDGameData strh @0x4e550/@0x4e548). 0xb3292 was _switchDoor+6.
  charHp: 0xbcad4,
  bag: 0xbe1b0,
  useItemId: 0xbcad0,
  useItemMode: 0xbcad2,
  useChar: 0xbcad3,
  cursorType: '*(0xb2ce0)+0x12',
  eventKind: 0xbc3e0,
  edgeMap: 0xbc7f8, // _eventManager + 0x418
  timerLimit: 'frame+0x10',
  timerRemaining: 'frame+0x10',
  rTimerLimit: 'frame+0x30',
  rTimerRemaining: 'frame+0x30',
  rTimerOn: 'frame+0x58',
  doorRec: 0xbead4,
  zoneRec: 0xbebf0,
  parRec: 0xbea70,
  mapObj: '*(0xbe368)',
});

/** Two countdown clocks (chapter + R), identical GameFrame shape
 *  {limit,+start,+accum} folded to {limitMs, elapsedMs, paused} as in the
 *  RoP2 port (the port owns its VM clock, no wall time). RoP3 unit is
 *  SECONDS at the script boundary (op31/op33 arm seconds*1000 ms). */
export function createRoP3Timer() {
  return { limitMs: 0, elapsedMs: 0, paused: true, loaded: false, style: 0 };
}

/** Falsy-tolerant switch-bank cells installed empty (see extendRoP3State). */
const ROP3_STATE_EMPTY_CELLS = Object.freeze([
  'swCharBytes',    // 2-bit (16 rows)
  'swKeywordBytes', // 2-bit (212)
  'swSelectBytes',  // 2-bit (284)
  'swSituBytes',    // 1-bit (64)
  'swEventBytes',   // 1-bit (752)
  'swProfileBytes', // 2-bit (104)
  'passCharBytes',  // 2-bit (16)
]);

/** Integer cells installed at their native init when absent/non-integer. */
const ROP3_STATE_INT_CELLS = Object.freeze([
  ['heroChar', 0],      // _iCurPlayerIdx
  ['useDataChar', 0],   // _useData+3 (mirrors hero)
  ['eventKind', 0],     // _eventManager+0 trigger kind
  ['tickTimeS', -1],    // _iTimerTickTime (s16 SECONDS)
  ['tickEvtNum', -1],   // _iTimerTickEvtNum
  ['goalIdx', -1],      // op97 MiniMap_setGoalIdx
  ['leaveToScene', 0],  // interp[0x502] (op28)
  ['frameDelay', 0],    // _eventManager+4 (op13 counter)
  ['latchedOpcode', -1], // interp+8 (wait key / deferred ops)
  ['miniIdx', -1],      // _iCurMiniIdx @0xbe424: the minigame SLOT, never the minimap room
  ['backImgIdx', -1],   // _iBackImgIdx @0xbe430 (LoadMiniGame @0x7d0b0)
  ['isMiniMapOn', 0],   // op22 *_isMipimapOn
  ['miniMapIdx', 0],    // [P3-C31] raw SCR[5] byte; readers go through rop3MiniMapIdxS8
]);

/** @param {any} state */
function ensureRoP3MissionBytes(state) {
  if (!Array.isArray(state.swMissionBytes) || state.swMissionBytes.length !== 3) {
    state.swMissionBytes = state.swMissionBytes ?? [0, 0, 0];
    while (state.swMissionBytes.length < 3) state.swMissionBytes.push(0);
  }
}

/** @param {any} state */
function ensureRoP3CharCells(state) {
  if (!Array.isArray(state.charHp) || state.charHp.length !== ROP3_CAPACITIES.charHp) {
    state.charHp = [0, 0, 0, 0, 0]; // _iCharHp: ZEROED at new game
  }
  if (!Array.isArray(state.useData) || state.useData.length < 2) state.useData = [-1, -1];
}

/** @param {any} state */
function ensureRoP3TimerCells(state) {
  if (!state.timer2) state.timer2 = createRoP3Timer();             // chapter Timer (frame+0x10)
  if (!state.rTimer) state.rTimer = createRoP3Timer();             // R Timer (frame+0x30)
  if (typeof state.rTimerOn !== 'boolean') state.rTimerOn = false; // frame+0x58 selector
}

/** @param {any} state */
function ensureRoP3SideCells(state) {
  // _isNoSave @0xbcc1c: op25 sets it (@0x4b1b8); only GameFrame_loadRes
  // @0x50e80 (LoadFrame lw3) clears it; SysMenu_select row 1 @0x5677c reads it
  if (state.noSave !== true && state.noSave !== false) state.noSave = false;
  if (!state.battle) state.battle = null;   // op46/47 Gbm data presence
  if (!state.mapBgi) state.mapBgi = null;   // cond 13 side-effect fields
  if (!state.mapFgi) state.mapFgi = null;   // cond 14 side-effect fields
  if (!Array.isArray(state.parObjs)) state.parObjs = [];     // cond 18 records (max 5/map)
  if (!Array.isArray(state.timeline)) state.timeline = [];   // op106 TimeLine records
}

/** Attach the RoP3-only state to a run state (mutates, idempotent). @param {any} state */
export function extendRoP3State(state) {
  for (const name of ROP3_STATE_EMPTY_CELLS) {
    if (!state[name]) state[name] = [];
  }
  ensureRoP3MissionBytes(state);
  ensureRoP3CharCells(state);
  for (const [name, init] of ROP3_STATE_INT_CELLS) {
    if (!Number.isInteger(state[name])) state[name] = init;
  }
  ensureRoP3TimerCells(state);
  ensureRoP3SideCells(state);
  ensureRoP3SaveBanks(state); // dg_u/kg_h record cells (save-lanes build: D1-D8)
  return state;
}

/* [P3-C31] `_iMiniMapIdx @0xbe365` as every native reader sees it: the raw
 *  byte (`state.miniMapIdx`) read SIGNED — `ldrsb` in Map_drawMapTitle @0x74b54,
 *  MiniMap_OnMsgOpen @0x86e94, MiniMap_Render @0x86c00, KeywordMenu_drawIcon
 *  @0x6bba8 / drawBg @0x6c3b8, RestartMenu_drawReadData @0x8e78c,
 *  StartMenu_initVal @0x8ef68 and GameFrame_loadTitleImg @0x4fc44. SCR[5] = 255
 *  (ten scenes) reads -1, the "no minimap here" sentinel. A missing cell reads 0. */
/**
 * @param {any} state
 */
export function rop3MiniMapIdxS8(state) {
  const raw = Number.isInteger(state?.miniMapIdx) ? state.miniMapIdx & 0xff : 0;
  return raw > 0x7f ? raw - 0x100 : raw;
}

/*
 * NATIVE-INIT values for the save-record cells (save-lanes build, D1-D8).
 * Every width is the record width from `saves3.js` (never re-typed here at the
 * read sites — the checkpoint and the seams import the codec table); the fill
 * is what `initDGameData @0x4d87c` / `initKGameData @0x4d5dc` install on a new
 * game: zeros everywhere except the 132 `_iTimeLData` empties (0xFF).
 */
/** @type {Readonly<Record<string, number>>} */
export const ROP3_SAVE_BANK_WIDTHS = Object.freeze({
  analogKey0: 4,          // dg_u+0x013 _iAnalogKey
  eachMapSituBytes: 7,    // dg_u+0x094 _switchEachMapSitu
  norObjBytes: 276,       // dg_u+0x09B _switchNorObj
  doorBytes: 69,          // dg_u+0x1AF _switchDoor
  doorExistBytes: 69,     // dg_u+0x1F4 _switchDoorExist
  topObjBytes: 69,        // dg_u+0x239 _switchTopObj
  topObjMotBytes: 138,    // dg_u+0x27E _switchTopObjMot
  parObjBytes: 35,        // dg_u+0x308 _switchParObj
  zoneObjBytes: 152,      // dg_u+0x32B _switchZoneObj
  timelineBytes: 132,     // dg_u+0x3C3 _iTimeLData (0xFF empties)
  timelineCharBytes: 4,   // dg_u+0x447 _switchTimeLineChar
  listUpCharBytes: 4,     // kg_h+0x15 _switchListUpChar
  showCharBytes: 4,       // kg_h+0xAF _switchShowChar
  miniMapBytes: 6,        // kg_h+0xB3 _switchMiniMap
});

/* Per-bank native fill for create/pad. `GameData_initDGameData @0x4d87c`
 *  (re-read this session) runs a memset block @0x4d9e0..@0x4da54 that installs
 *  0xFF into the four EXIST/SHOW banks — `mov r1,#0xff` + `bl 0x21010` on
 *  _switchDoorExist (r2=0x45 @0x4d9f0), _switchTopObj (0x45 @0x4da04),
 *  _switchParObj (0x23 @0x4da2c), _switchZoneObj (0x98 @0x4da40) and the 132
 *  0xFF `_iTimeLData` empties (r7=-1, r2=0x84 @0x4da68); the door STATE bank
 *  _switchDoor and the 2-bit action banks (_switchTopObjMot 0 @0x4da18,
 *  _switchNorObj 0 @0x4da54) zero-fill. So "all doors exist / all objects
 *  shown" is the bit-1 reading the entry replay (`GameData_setDoorObjectExist
 *  @0x4e9c8`, `Map_loadMap+0xfc`) consumes. */
/** @type {Readonly<Record<string, number>>} */
export const ROP3_SAVE_BANK_FILL = Object.freeze({
  doorExistBytes: 0xff, topObjBytes: 0xff, parObjBytes: 0xff, zoneObjBytes: 0xff,
  timelineBytes: 0xff,
});

/** u8 scalar record cells carried on `game` (native init 0). */
export const ROP3_SAVE_U8_CELLS = Object.freeze([
  'timeCharCurIdx', // dg_u+0x01E _iTimeCharCurIdx
  'timeTimeCurIdx', // dg_u+0x01F _iTimeTimeCurIdx
  'saveCnt',        // kg_h+0x01 _iSaveCnt
  'invenCnt',       // kg_h+0x02 _iInvenCnt
  'timeLCnt',       // kg_h+0x03 _iTimeLCnt
  'compPercent',    // kg_h+0x04 _iCompPercent
  'rankFlag',       // kg_h+0x05 GameFrame+0x4a
]);

/** i64 scalar record cells carried on `game` (native init 0). */
export const ROP3_SAVE_I64_CELLS = Object.freeze([
  'rankFrameTimeMs', // kg_h+0x06 GameFrame+0x50
  'playTimeMs',      // kg_h+0xB9 _lPlayTime
  'rankTimeMs',      // kg_h+0xC1 _lRankTime
]);

/**
 * Attach the save-record cells to a run state (mutates, idempotent, NON-WIPING:
 * creates missing banks at native init, pads short banks with the native fill,
 * installs missing scalars at 0 — and never touches a present value, so the
 * per-enterMap `extendRoP3State` call cannot clobber live run knowledge).
 
 * @param {any} state
 */
export function ensureRoP3SaveBanks(state) {
  for (const [name, width] of Object.entries(ROP3_SAVE_BANK_WIDTHS)) {
    const fill = ROP3_SAVE_BANK_FILL[name] ?? 0;
    if (!Array.isArray(state[name])) {
      state[name] = new Array(width).fill(fill);
    } else {
      while (state[name].length < width) state[name].push(fill);
    }
  }
  for (const name of ROP3_SAVE_U8_CELLS) {
    if (!Number.isInteger(state[name])) state[name] = 0;
  }
  for (const name of ROP3_SAVE_I64_CELLS) {
    if (!Number.isInteger(state[name]) && typeof state[name] !== 'bigint') state[name] = 0;
  }
  return state;
}

/**
 * @param {any} name
 */
function requireSaveBankName(name) {
  if (!Object.hasOwn(ROP3_SAVE_BANK_WIDTHS, name)) {
    throw new RangeError(`rop3 save bank: unknown bank ${String(name)} (expected one of ${Object.keys(ROP3_SAVE_BANK_WIDTHS).join(', ')})`);
  }
  return ROP3_SAVE_BANK_WIDTHS[name];
}

/** Read a save-record bank (returns a copy — the live bank is never aliased).  @param {any} state @param {any} name*/
export function getRoP3SaveBank(state, name) {
  requireSaveBankName(name);
  return Array.isArray(state[name]) ? [...state[name]] : [];
}

/** Wholesale install a save-record bank (exact native width, u8 bytes).  @param {any} state @param {any} name @param {any} values*/
export function setRoP3SaveBank(state, name, values) {
  const width = requireSaveBankName(name);
  const arr = Array.isArray(values) ? values : (values instanceof Uint8Array ? [...values] : null);
  if (arr === null || arr.length !== width) {
    throw new RangeError(`rop3 save bank: ${name} must hold exactly ${width} bytes, got ${Array.isArray(values) || values instanceof Uint8Array ? values.length : typeof values}`);
  }
  for (let i = 0; i < arr.length; i += 1) {
    if (!Number.isInteger(arr[i]) || arr[i] < 0 || arr[i] > 255) {
      throw new RangeError(`rop3 save bank: ${name}[${i}] must be a u8 byte, got ${String(arr[i])}`);
    }
  }
  state[name] = [...arr];
  return state[name];
}

/** Single-cell write into a save-record bank (bounds-checked, u8 domain).  @param {any} state @param {any} name @param {any} index @param {any} value*/
export function setRoP3SaveBankByte(state, name, index, value) {
  const width = requireSaveBankName(name);
  if (!Number.isInteger(index) || index < 0 || index >= width) {
    throw new RangeError(`rop3 save bank: ${name} index ${String(index)} outside 0..${width - 1}`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`rop3 save bank: ${name}[${index}] must be a u8 byte, got ${String(value)}`);
  }
  ensureRoP3SaveBanks(state);
  state[name][index] = value;
  return value;
}

// ---- native encodings (step 23: MSB-first 2-bit vs LSB-first 1-bit) ----

/**
 * @param {any} id
 * @param {any} capacity
 * @param {any} label
 */
function requireId(id, capacity, label) {
  if (!Number.isInteger(id) || id < 0 || id > capacity - 1) {
    throw new RangeError(`rop3 ${label}: id ${id} outside 0..${capacity - 1}`);
  }
  return id;
}

/* GameData_getSwitch @0x4c5e8 — 2-BIT, MSB-FIRST, values 0..3. */
/**
 * @param {any} bank
 * @param {any} id
 */
function bits2Get(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 */
function bits2Set(bank, id, value) {
  const index = id >> 2;
  const shift = (3 - (id & 3)) * 2;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = (bank[index] & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
}

/* GameData_getBitSwitch @0x4c674 — 1-BIT, LSB-FIRST, values 0..1. */
/**
 * @param {any} bank
 * @param {any} id
 */
function bitGet(bank, id) {
  const byte = bank[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

/* GameData_setBitSwitch @0x4c6a4 shape: v==1 sets the bit, else CLEARS it. */
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 */
function bitSet(bank, id, value) {
  const index = id >> 3;
  const mask = 1 << (id & 7);
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : (bank[index] & ~mask) & 0xff;
}

// ---- public bank accessors (capacity = the native .symtab sizes) ----

/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchCharRop3(state, id) { return bits2Get(state.swCharBytes, requireId(id, ROP3_CAPACITIES.switchChar, 'char')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchCharRop3(state, id, value) { bits2Set(state.swCharBytes, requireId(id, ROP3_CAPACITIES.switchChar, 'char'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchKeywordRop3(state, id) { return bits2Get(state.swKeywordBytes, requireId(id, ROP3_CAPACITIES.switchKeyword, 'keyword')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchKeywordRop3(state, id, value) { bits2Set(state.swKeywordBytes, requireId(id, ROP3_CAPACITIES.switchKeyword, 'keyword'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchSelectRop3(state, id) { return bits2Get(state.swSelectBytes, requireId(id, ROP3_CAPACITIES.switchSelect, 'select')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchSelectRop3(state, id, value) { bits2Set(state.swSelectBytes, requireId(id, ROP3_CAPACITIES.switchSelect, 'select'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchSituRop3(state, id) { return bitGet(state.swSituBytes, requireId(id, ROP3_CAPACITIES.switchSitu, 'situ')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchSituRop3(state, id, value) { bitSet(state.swSituBytes, requireId(id, ROP3_CAPACITIES.switchSitu, 'situ'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchEventRop3(state, id) { return bitGet(state.swEventBytes, requireId(id, ROP3_CAPACITIES.switchEvent, 'event')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchEventRop3(state, id, value) { bitSet(state.swEventBytes, requireId(id, ROP3_CAPACITIES.switchEvent, 'event'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchMissionRop3(state, id) { return bitGet(state.swMissionBytes, requireId(id, ROP3_CAPACITIES.switchMission, 'mission')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchMissionRop3(state, id, value) { bitSet(state.swMissionBytes, requireId(id, ROP3_CAPACITIES.switchMission, 'mission'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchProfileRop3(state, id) { return bits2Get(state.swProfileBytes, requireId(id, ROP3_CAPACITIES.profile, 'profile')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchProfileRop3(state, id, value) { bits2Set(state.swProfileBytes, requireId(id, ROP3_CAPACITIES.profile, 'profile'), value); }
/**
 * @param {any} state
 * @param {any} id
 */
export function getSwitchPassCharRop3(state, id) { return bits2Get(state.passCharBytes, requireId(id, ROP3_CAPACITIES.passChar, 'passChar')); }
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setSwitchPassCharRop3(state, id, value) { bits2Set(state.passCharBytes, requireId(id, ROP3_CAPACITIES.passChar, 'passChar'), value); }

/** The persistent 4-byte _switchEnd bank lives in the PROFILE (kg_h
 *  +0x0E..0x11, LSB-first 1-bit; setter guard id <= 0x1d, reader space 32).
 *  Kept as raw-bank helpers so the cond-3 reader can test ids 30/31 without
 *  the profile validator's setter guard throwing (native getSwitchEnd has no
 *  guard — the guard is in setSwitchEndOn). 
 * @param {any} profile
 * @param {any} id
 */
export function getEndBit(profile, id) {
  if (!Number.isInteger(id) || id < 0 || id > 31) return 0;
  return ((profile.endings[id >> 3] ?? 0) >>> (id & 7)) & 1;
}

/* GameData_setSwitchEndOn @0x4f458 bank write ONLY (the mission/clearCnt
 *  cascade is the session's, it needs the d/DI_05 section column).
 *  Returns true when the bit was newly set. */
/**
 * @param {any} profile
 * @param {any} id
 */
export function setEndBitOn(profile, id) {
  if (!Number.isInteger(id) || id < 0 || id > 0x1d) return false; // native guard cmp #0x1d
  const index = id >> 3;
  const mask = 1 << (id & 7);
  if (((profile.endings[index] ?? 0) & mask) !== 0) return false;
  profile.endings[index] = ((profile.endings[index] ?? 0) | mask) & 0xff;
  return true;
}

/** @param {any} state @param {any} addr @param {string} bank @param {number} capacity @param {string} label */
function bits2Binding(state, addr, bank, capacity, label) {
  return {
    addr,
    /** @param {any} index */
    read: (index) => (index >= 0 && index < capacity ? bits2Get(state[bank], index) : 0),
    /** @param {any} index @param {any} value */
    write: (index, value) => bits2Set(state[bank], requireId(index, capacity, label), value),
  };
}

/** @param {any} state @param {any} addr @param {string} bank @param {number} capacity @param {string} label */
function bitBinding(state, addr, bank, capacity, label) {
  return {
    addr,
    /** @param {any} index */
    read: (index) => (index >= 0 && index < capacity ? bitGet(state[bank], index) : 0),
    /** @param {any} index @param {any} value */
    write: (index, value) => bitSet(state[bank], requireId(index, capacity, label), value),
  };
}

/**
 * Timer and world-object operand bindings shared by `createOperandBindings`.
 * @param {any} state
 * @param {any} hooks
 */
function createTimerAndWorldBindings(state, hooks) {
  return {
    rTimerOn: { addr: NATIVE_ADDR.rTimerOn, read: () => (state.rTimerOn ? 1 : 0) },
    timerLimit: { addr: NATIVE_ADDR.timerLimit, read: () => state.timer2.limitMs },
    timerRemaining: { addr: NATIVE_ADDR.timerRemaining, read: () => state.timer2.limitMs - state.timer2.elapsedMs },
    rTimerLimit: { addr: NATIVE_ADDR.rTimerLimit, read: () => state.rTimer.limitMs },
    rTimerRemaining: { addr: NATIVE_ADDR.rTimerRemaining, read: () => state.rTimer.limitMs - state.rTimer.elapsedMs },
    doorRec: {
      addr: NATIVE_ADDR.doorRec,
      /** @param {any} index */
      read: (index) => state.doors[index] ?? null,
      /** @param {any} index @param {any} value */
      write: (index, value) => {
        const door = hooks.doorSlot ? hooks.doorSlot(index) : state.doors[index];
        if (door === null || door === undefined) return;
        door.w = value.w;
        door.h = value.h;
      },
    },
    zoneRec: {
      addr: NATIVE_ADDR.zoneRec,
      /** @param {any} index */
      read: (index) => state.zones[index] ?? null,
      /** @param {any} index @param {any} value */
      write: (index, value) => { state.zones[index] = { ...value, enabled: true }; },
    },
    parRec: {
      addr: NATIVE_ADDR.parRec,
      /** @param {any} index */
      read: (index) => state.parObjs[index] ?? null,
      /** @param {any} index @param {any} value */
      write: (index, value) => { state.parObjs[index] = value; },
    },
    mapObj: {
      addr: NATIVE_ADDR.mapObj,
      read: () => ({ bgi: state.mapBgi, fgi: state.mapFgi }),
      /** @param {any} _i @param {any} value */
      write: (_i, value) => {
        if (value.bgi !== undefined) state.mapBgi = value.bgi;
        if (value.fgi !== undefined) state.mapFgi = value.fgi;
      },
    },
  };
}

/**
 * Guard part B bindings: the ONLY door through which condition evaluation may
 * touch run state. Each symbol carries its NATIVE_ADDR address; the
 * OperandSource records {sym, addr, elemSize, signed, index, value} per
 * access so assertSources can diff it against COND_SOURCES.
 * @param {any} state
 * @param {any} profile
 * @param {any} hooks
 */
export function createOperandBindings(state, profile, hooks = {}) {
  return {
    switchChar: bits2Binding(state, NATIVE_ADDR.switchChar, 'swCharBytes', ROP3_CAPACITIES.switchChar, 'char'),
    switchKeyword: bits2Binding(state, NATIVE_ADDR.switchKeyword, 'swKeywordBytes', ROP3_CAPACITIES.switchKeyword, 'keyword'),
    switchSelect: bits2Binding(state, NATIVE_ADDR.switchSelect, 'swSelectBytes', ROP3_CAPACITIES.switchSelect, 'select'),
    switchSitu: bitBinding(state, NATIVE_ADDR.switchSitu, 'swSituBytes', ROP3_CAPACITIES.switchSitu, 'situ'),
    switchEvent: bitBinding(state, NATIVE_ADDR.switchEvent, 'swEventBytes', ROP3_CAPACITIES.switchEvent, 'event'),
    switchEnd: {
      addr: NATIVE_ADDR.switchEnd,
      /** @param {any} index */
      read: (index) => ((profile.endings[index >> 3] ?? 0) >>> (index & 7)) & 1,
    },
    charHp: {
      addr: NATIVE_ADDR.charHp,
      /** @param {any} index */
      read: (index) => state.charHp[index] ?? 0,
      /** @param {any} index @param {any} value */
      write: (index, value) => { state.charHp[index] = value & 0xff; },
    },
    bag: {
      addr: NATIVE_ADDR.bag,
      /** @param {any} index */
      read: (index) => state.itemSlots[index] ?? -1,
    },
    useItemId: {
      addr: NATIVE_ADDR.useItemId,
      read: () => state.useData[0],
      /** @param {any} _i @param {any} value */
      write: (_i, value) => { state.useData[0] = value; },
    },
    useItemMode: { addr: NATIVE_ADDR.useItemMode, read: () => state.useData[1] },
    useChar: {
      addr: NATIVE_ADDR.useChar,
      read: () => state.useDataChar,
      /** @param {any} _i @param {any} value */
      write: (_i, value) => { state.useDataChar = value; },
    },
    cursorType: {
      addr: NATIVE_ADDR.cursorType,
      read: () => state.cursorType,
      /** @param {any} _i @param {any} value */
      write: (_i, value) => { state.cursorType = value; },
    },
    eventKind: {
      addr: NATIVE_ADDR.eventKind,
      read: () => state.eventKind,
      /** @param {any} _i @param {any} value */
      write: (_i, value) => { state.eventKind = value; },
    },
    edgeMap: {
      addr: NATIVE_ADDR.edgeMap,
      /** @param {any} index */
      read: (index) => state.edgeMap[index] ?? 255,
      /** @param {any} index @param {any} value */
      write: (index, value) => { state.edgeMap[index] = value; },
    },
    ...createTimerAndWorldBindings(state, hooks),
  };
}

/** Timer condition selector (vm-runtime step 22): the ACTIVE clock —
 *  frame+0x58 (R-timer ON) selects the R-timer, else the chapter timer. 
 * @param {any} state
 */
export function activeTimer(state) {
  return state.rTimerOn ? state.rTimer : state.timer2;
}

// ---- transient MAP EFFECT state (fx-visuals-never-painted, [p3-G1]) ----
//
// The live mirror of the RoP3 Map struct's screen-effect cells (offsets name
// the native byte), driven by `_executeScreenEffect` (arm) and the per-frame
// `stepMapFx` (Map_procCamera @0x768f8 twin). It is RAM, NEVER persisted: the
// dg_u save record carries none of it, so it is reset on every enterMap
// (Map_initVar @0x71600 clears +0x76/+0xcc/+0xdc/... at every load). The
// painter (`src/render/rop3/effects.js`) reads `session.snapshot().mapFx`.

/* Map_SetEffCoverIn @0x7417c / CoverOut @0x74238 / setMapDelete @0x71eb0 /
 *  setFadeInOUt @0x71eec / setToneAlpha @0x71fb8 / SetEffShake @0x747b4 /
 *  SetEffShakeMove @0x71d60 cells. `covered` is the +0x76 terminal the room
 *  painter gates on; `mapDelete`/`deleteColor` the +0xcc/+0xdc black-room gate
 *  (op71); `fade`/`tone` the ramp overlays; `shakeX`/`shakeY` the s8 +0x6c/
 *  +0x6d added to every drawMap origin. Never a baked device value. */
export function createRoP3MapFx() {
  return {
    state: 0,        // camera/effect state byte (procCamera switch; 0 = idle)
    effOn: 0,        // map+0x75 Map_isEffOn — while non-zero tickMovie BUSY-parks
    count: 0,        // map+0x70 the per-frame ramp counter procCamera decrements
    covered: 0,      // map+0x76: !=0 -> Map_drawMap RETURN (black room,
                     // @0x75298). The Cover-OUT setter (@0x74238) terminal is
                     // 1, the Cover-IN/reveal setter (@0x7417c) terminal is 0
                     // (procCamera @0x7698c-@0x769b0) — polarity by the binary,
                     // not by the routine names.
    coverKind: 0,    // map+0x74 cover-in kind (op70 b1)
    coverProgress: 0,// map+0x6f the draw-side progress byte (cover ramp paint)
    mapDelete: 0,    // map+0xcc op71 black-room gate (1 = draw no room image)
    deleteColor: 0,  // map+0xdc op71 / fade colour word
    fade: { on: 0, level: 0, step: 0, color: 0 }, // map+0xe4/+0xe0/+0xe1/+0xdc
    tone: { on: 0, color: 0, alpha: 0, target: 0, step: 0, frames: 0 }, // map+0xcd/+0xd4/+0xd0/+0xd8
    toneRamp: null,   // { from, to } while an event/procEvt tone ramp is running
    flash: { mode: 0 }, // map+0x6e flash colour selector (state 3)
    shakeX: 0,       // map+0x6c s8 (random op84 / pattern op85)
    shakeY: 0,       // map+0x6d s8
    shakePattern: 0, // op85 pattern index (Map_SetEffShakeMove walker)
    shakeMoveAxis: 0, // map+0xe5 s8 (op85 b0: !=0 feeds the X cell, else Y)
    fire: 0,         // map+0x100 fire-effect flag (op81, Map_drawFireEffect @0x7638c)
    pinArt: false,   // op79 Map_setPinLight art slot (not rasterised)
    camX: 0,         // camera pan offset cells the op1..9 moves feed (map+0x8/0xa)
    camY: 0,
  };
}

/* MAP_SHAKE_PATTERN @0xa02e8 (12 s8 bytes, raw-read): op85 SetEffShakeMove
 *  walks one entry per frame into map+0x6c/0x6d (index wraps >0xb to 0).
 *  op84 SetEffShake (state 4) instead feeds a FRESH UM_Rand pair every frame
 *  (procCamera @0x768f8 `mvn r0,#4; UM_Rand(-5,0)`→+0x6c / `UM_Rand(-5,5)`→
 *  +0x6d), exactly as procCamera's state-4 arm reads. */
export const MAP_SHAKE_PATTERN_ROP3 = Object.freeze([
  -3, -6, -14, -7, -3, 0, 3, 6, 14, 7, 3, 0,
]);

// ---- the slot-0 dial answer generator (ana-random-key-never-generated) ----
//
// Faithful transliteration of MiniGame_Ana_CreateNumber @0x7a194: four 0..9
// digits written to _iAnalogKey with the native ranges + distinctness:
//   k0 = UM_Rand(0,1);
//   k1 = k0==1 ? UM_Rand(0,2)->flip(1=>2) : UM_Rand(1,9);
//   k2 : the (b0,b1) flip table, else UM_Rand(0,2) re-rolled while it equals
//        k0 or k1 (@0x7a208..@0x7a274 rejection loop);
//   k3 = UM_Rand(0,9) re-rolled while it equals ANY of k0,k1,k2 (the
//        @0x7a298 scan walks j = 0..2 and restarts after every re-roll; the
//        k2==2 arms use UM_Rand(0,8) @0x7a338 / @0x7a2f8).
// rng(lo,hi) is UM_Rand @0x8f698, INCLUSIVE both bounds.

/* k1/k2 flip table (the branch arms @0x7a1ec/@0x7a314/@0x7a330): when k1 is
 *  one of the small set the (b0,b1) pair forces k2 deterministically. */
/**
 * @param {any} k0
 * @param {any} k1
 */
function anaForcedK2(k0, k1) {
  if (k0 === 0 && k1 === 1) return 2;     // @0x7a1f4 beq 0x7a330 -> k2=2
  if (k0 === 0 && k1 === 2) return 1;     // @0x7a1fc moveq #1 -> k2=1
  if (k0 === 1 && k1 === 2) return 0;     // @0x7a31c moveq #0 -> k2=0
  if (k0 === 1 && k1 === 0) return 2;     // @0x7a328 fall -> @0x7a330 k2=2
  return null;                             // otherwise UM_Rand(0,2), distinct
}

/*
 * MiniGame_Ana_CreateNumber @0x7a194 over an INCLUSIVE rng(lo,hi). Returns the
 * four [0..9] digits. Rejection re-rolls terminate by range (the native loop is
 * a rejection sampler, not a pool splice — same disposition as RoP2 digi).
 */
/**
 * @param {any} rng
 */
export function roP3AnalogKeyFromRng(rng) {
  if (typeof rng !== 'function') throw new TypeError('rop3 analog key: rng(lo,hi) required (UM_Rand @0x8f698)');
  const k0 = rng(0, 1);
  let k1;
  if (k0 === 1) {
    k1 = rng(0, 2);
    if (k1 === 1) k1 = 2;               // @0x7a36c/@0x7a370 flip 1 -> 2 (k1 in {0,2})
  } else {
    k1 = rng(1, 9);
  }
  let k2 = anaForcedK2(k0, k1);
  if (k2 === null) {
    k2 = rng(0, 2);                      // @0x7a208
    while (k2 === k0 || k2 === k1) k2 = rng(0, 2); // @0x7a340 re-rolls
  }
  const k3hi = k2 === 2 ? 8 : 9;         // @0x7a338 arms UM_Rand(0,8)
  let k3 = rng(0, k3hi);                 // @0x7a27c/@0x7a284
  while (k3 === k0 || k3 === k1 || k3 === k2) k3 = rng(0, k3hi); // @0x7a298..@0x7a308 distinct vs all three
  return [k0, k1, k2, k3];
}

// ---- dg_u switch-bank cell math (obj-door-banks-never-written, [p3-G1]) ----
//
// Native cell addresses are NEVER the per-map object index: every
// `GameData_setSwitch*/getSwitch*` callee indexes
// `getMapSwitch*(Map_getMapFileIdx()) + index` with a `cmp id,cap; ble` guard.
// `Map_getMapFileIdx @0x72620`: s8 of the ROOM byte that Map_eventSceneInfo
// stores at map+4 (SCR header byte 3, @0x722c8/@0x722e0 — never the scene id);
// values > 0x63 fold to `(r % 100) + 0x1c` (@0x72684), so rooms 100..121 land
// at 28..49 (vm-rop3 `rop3MapGetMapFileIdx`). Each `GameData_getMapSwitch*`
// (@0x4d390 door, @0x4d148 topObj, @0x4d25c par, @0x4d2f4 zone, @0x4d0ac nor)
// applies `cmp r0,#0x36; subgt r0,#0x2d` then scales by the map's slot count
// (door/exist/top/mot ×10, par ×5 (`add r0,r0,r0,lsl #2` @0x4d26c), zone ×22
// (@0x4d300 mov #0x16), nor ×20 (@0x4d0b8 mov #0x14)). Setter caps (the literal
// before `add r2,...`): door/doorExist/topObj/topObjMot 0x224+1, par 0x110+2,
// zone 0x4b0+9, nor 0x440+0xb.

/* The dg_u cell id (1-bit index for the setBitSwitch banks, 2-bit slot index
 *  for the setSwitch banks), or -1 when the native `ble` guard would have
 *  returned without touching the bank. `fileIdx` is Map_getMapFileIdx() of the
 *  loaded scene (RoP3GameSession._mapFileIdx()); `index` is the U8 operand byte
 *  the native arms pass (`ldrb r4,[r4,#0xf]` @0x459e4 etc.). */
/**
 * @param {any} fileIdx
 * @param {any} index
 * @param {any} slotsPerMap
 * @param {any} cap
 */
export function rop3SwitchBankId(fileIdx, index, slotsPerMap, cap) {
  const f = fileIdx | 0;
  const base = (f > 0x36 ? f - 0x2d : f) * slotsPerMap;
  const id = base + (index & 0xff);
  return id >= 0 && id <= cap ? id : -1;
}

/** GameFrame_getCurRemainTime/getCurRemainRTime shape: remaining is NOT
 *  clamped at 0 (native lets it go negative between expiry frames). 
 * @param {any} state
 * @param {any} which
 */
export function timerRemainingMs(state, which) {
  const t = which === 'r' ? state.rTimer : state.timer2;
  return t.limitMs - t.elapsedMs;
}

// ---- [P3-C05] EventMgr effect-sprite slots (ops 14..17) ----
//
// _eventManager +0x470: two 0x48-byte slots (EventMgr_loadEvtSpr @0x4aa10,
// `mov r3,#0x48; mul` @0x4aab8/@0x4aabc). Slot bytes: +0 motion (b1, strb
// @0x4ab04), +1 play mode (b2, @0x4ab08), +2 position (b3, @0x4aafc), +3 id
// (b0, @0x4ab00), +4 the Gbm image (str @0x4aae8; 0 = free — UM_knlFree
// @0x8f724), +0xc the SP sprite (SP_loadSprite @0x4aaf8 -> @0x8b3d8), +0x44
// the cell counter (zeroed by SP_loadSprite `mov r3,#0; strb r3,[fp,#0x38]`
// @0x8ba48/@0x8ba4c, where fp = slot+0xc @0x4aaec/@0x8b3e0/@0x8ba34).
// +0x500 = load count, +0x501 = the one-shot latch (read only by movieSkip
// @0x49bd8, whose results both resume like class none).
// Session RAM: never serialized, never checkpointed.

export const ROP3_EVTSPR_SLOTS = 2;

/**
 * @param {any} v
 */
const evtS8 = (v) => ((v & 0xff) << 24) >> 24;

function rop3EvtSprSlot() {
  return { motion: 0, play: 0, pos: 0, id: 0, loaded: false, frame: 0, name: null, container: null };
}

/** A fresh EventMgr effect-sprite block (.bss: every byte 0, both images 0). */
export function createRoP3EvtSpr() {
  return { count: 0, flag: 0, slots: [rop3EvtSprSlot(), rop3EvtSprSlot()] };
}

/* The two names EventMgr_loadEvtSpr sprintf's (@0x969f0): the Gbm container
 *  "%s%02d" @0x9fb68 with "i/MGR_EVT_" @0x9fe50 (@0x4aa74), and the sprite
 *  "%s%02d" with "s/SPR_EVT_" @0x9fe40 — "%s%02d_400" @0x9feb8 when
 *  [lcd+0x4e] >= 0x190 and the s8 id is 9 (`cmp r3,#0x190; cmpge r7,#9`
 *  @0x4aa84/@0x4aa88). %02d of a negative s8 prints its sign ("-1"). */
/**
 * @param {any} idByte
 * @param {any} lcdH
 */
export function rop3EvtSprNames(idByte, lcdH) {
  const id = evtS8(idByte);
  const nn = String(id).padStart(2, '0');
  return {
    container: `i/MGR_EVT_${nn}`,
    sprite: (lcdH | 0) >= 0x190 && id === 9 ? `s/SPR_EVT_${nn}_400` : `s/SPR_EVT_${nn}`,
  };
}

/* EventMgr_loadEvtSpr(b0 id, b1 motion, b2 play, b3 position) @0x4aa10.
 *  s8 count > 1 refuses (`cmp r6,#0x1000000; ble` @0x4aa40/@0x4aa44); else
 *  the slot at index count takes the five fields, SP_loadSprite zeroes the
 *  cell counter (`slot+0xc+0x38 = slot+0x44` @0x8ba48/@0x8ba4c), and the
 *  count increments (@0x4ab0c-@0x4ab14) — also when the container is missing
 *  (the image stays 0: `loadable` false). Returns the slot index or -1. */
/**
 * @param {any} es
 * @param {any} bytes
 * @param {any} arg1
 */
export function rop3LoadEvtSpr(es, bytes, { lcdH = 400, loadable = () => true } = {}) {
  const index = evtS8(es.count);
  if (index > 1) return -1;
  const slot = es.slots[index];
  if (!slot) return -1; // a negative count: unreachable (no decrement below a load)
  const { container, sprite } = rop3EvtSprNames(bytes[0], lcdH);
  slot.name = sprite;
  slot.container = container;
  slot.loaded = loadable(sprite, container) === true;
  slot.frame = 0; // SP_loadSprite @0x8ba48/@0x8ba4c: strb 0,[fp,#0x38] (fp = slot+0xc)
  slot.pos = bytes[3] & 0xff;
  slot.id = bytes[0] & 0xff;
  slot.motion = bytes[1] & 0xff;
  slot.play = bytes[2] & 0xff;
  es.count = (es.count + 1) & 0xff;
  return index;
}

/* EventMgr_changeMotEvtSpr(id, motion, play) @0x40e74: every slot whose s8 id
 *  byte equals the s8 id (+0x473 @0x40e9c, +0x4bb @0x40eb0) — loaded or not —
 *  takes the motion, cell 0 and the play mode (@0x40ea4-@0x40eac,
 *  @0x40eb4-@0x40ec0). */
/**
 * @param {any} es
 * @param {any} id
 * @param {any} motion
 * @param {any} play
 */
export function rop3ChangeMotEvtSpr(es, id, motion, play) {
  for (const slot of es.slots) {
    if (evtS8(slot.id) !== evtS8(id)) continue;
    slot.motion = motion & 0xff;
    slot.frame = 0;
    slot.play = play & 0xff;
  }
}

/* EventMgr_freeAllSpr @0x4a8ac: nothing while the count is 0 (@0x4a8c8);
 *  else freeEvtSpr(0)/(1) release the live images (@0x4a8d0/@0x4a8d8 ->
 *  Gbm_ReleaseImage @0x4a87c nulls +0x474) and the count is 0 (@0x4a8e0).
 *  The id/motion/play/pos/cell bytes stay. */
/**
 * @param {any} es
 */
export function rop3FreeAllEvtSpr(es) {
  if ((es.count & 0xff) === 0) return false;
  for (const slot of es.slots) slot.loaded = false;
  es.count = 0;
  return true;
}

/* drawEffSprite's six position arms (@0x43eec table): x = fp, y = sb from
 *  the LCD block — W +0x4c, H +0x4e, CX +0x48 = W>>1, CY +0x4a = H>>1
 *  (DM_Initialize @0x3f644-@0x3f664). */
/**
 * @param {any} pos
 * @param {any} lcdW
 * @param {any} lcdH
 */
export function rop3EvtSprOrigin(pos, lcdW, lcdH) {
  const W = lcdW | 0;
  const H = lcdH | 0;
  switch (pos) {
    case 0: return { x: 0, y: 0 };            // @0x440e4
    case 1: return { x: W, y: 0 };            // @0x440f0 / @0x440fc
    case 2: return { x: 0, y: H };            // @0x44104 / @0x44110
    case 3: return { x: W, y: H };            // @0x44118
    case 4: return { x: W >> 1, y: H >> 1 };  // @0x4412c / @0x44134 / @0x44138
    case 5: return { x: W >> 1, y: 0 };       // @0x43f0c / @0x43f18
    default: return null;                     // `b 0x43f1c` @0x43ef0: keep the previous x/y
  }
}

/*
 * EventMgr_drawEffSprite @0x43e90 — ONE call per frame EventMgr_Render draws
 * (drawScreenEffect @0x44ed4 from @0x4c340 or @0x4c28c, mutually exclusive).
 * Mutates the slots exactly as the native walk does and returns the frame's
 * draw list `[{ slot, id, name, container, motion, cell, x, y }]`
 * (SP_drawSprite(spr, image, motion, dir 0, cell, x, y, flags 0x12) @0x43f94).
 * `maxFrame(name, motion)` = SP_getMaxFrame(spr, motion, 0) @0x8a930 (-1 for
 * an unstaged record).
 */
/**
 * @param {any} es
 * @param {any} arg1
 */
export function rop3DrawEffSpriteFrame(es, { lcdW = 240, lcdH = 400, maxFrame = () => -1 } = {}) {
  const draws = [];
  let x = 0; // fp @0x43eb8
  let y = 0; // sb @0x43eb4 — both carry from slot 0 to slot 1
  for (let i = 0; i < ROP3_EVTSPR_SLOTS; i += 1) {
    const slot = es.slots[i];
    if (!slot || !slot.loaded) continue;                 // image 0 @0x43ec0/@0x43ec8
    const play = evtS8(slot.play);
    if (play === -1) continue;                           // @0x43ed4/@0x43ed8
    const at = rop3EvtSprOrigin(evtS8(slot.pos), lcdW, lcdH);
    if (at) { x = at.x; y = at.y; }
    const motion = evtS8(slot.motion);
    const raw = maxFrame(slot.name, motion);
    const max = Number.isInteger(raw) ? evtS8(raw) : -1;
    // play 2 draws SP_getMaxFrame's cell (@0x44050-@0x440d8); else the s8
    // counter (@0x43f34). SP_drawSprite draws and RETURNS 0 for a cell outside
    // [0, max] (@0x8afc4-@0x8afe0); the return is stored (@0x43f98 / @0x440dc).
    const want = play === 2 ? max : evtS8(slot.frame);
    const cell = want < 0 || want > max ? 0 : want;
    slot.frame = cell & 0xff;
    draws.push({ slot: i, id: evtS8(slot.id), name: slot.name, container: slot.container, motion, cell, x, y });
    if (play === 2) continue;                            // @0x43fa8/@0x43fac
    slot.frame = (slot.frame + 1) & 0xff;                // @0x43fb0-@0x43fc0
    if (play !== 0) continue;                            // mode 1 loops (bne @0x43fc4)
    if (evtS8(slot.frame) > max) {                       // @0x43ff0-@0x43ffc
      slot.play = 2;                                     // @0x44004
      es.flag = 0;                                       // [em+0x501] := 0 @0x44008
    }
  }
  return draws;
}

/** A copy for snapshot() (never the live objects).  @param {any} es*/
export function rop3EvtSprView(es) {
  return { count: es.count, flag: es.flag, slots: es.slots.map(/** @param {any} s */ (s) => ({ ...s })) };
}
