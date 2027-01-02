// @ts-check
/** GAME-PACK 2 (RoP2) run-state extension: the switch banks RoP1 never had.
 *
 * RoP2's renumbered opcode/predicate space adds three persistent banks the
 * RoP1 `state.js` does not model — `GameData_get/setSwitchSelect` (choice
 * result, op64/65 confirm + cond7 + op76), `GameData_get/setSwitchSitu`
 * (situational switch, op77 + cond8) and `GameData_get/setSwitchProfile` (a
 * *run-local* profile switch, op74/75; the persistent ENDING bank lives in
 * `profile.js`).
 *
 * Select and situ are BIT-PACKED banks, byte-for-byte per the native
 * accessors in `libroomofprey2.arm32`:
 *  - `GameData_getSwitchSelect 0x406cc`  `(bank[id>>3] >> (id&7)) & 1`
 *  - `GameData_setSelectSwitch 0x406f8`  value==1 → set bit, else CLEAR bit
 *    (the same shape the `op76[14,0]` death-tail clears and the
 *    `selectSwitchEq → 1` gates read).
 *  - `GameData_getSwitchSitu 0x4073c` / `GameData_setSwitchSitu 0x41b8c`
 *    identical LSB-first packing, value==1 → set, else clear.
 * `.dynsym` bank sizes: `_switchSelect` = 11 bytes (ids 0..87),
 * `_switchSitu` = 5 bytes (ids 0..39); the corpus only ever addresses
 * select ids ≤ 78 and situ ids ≤ 30 (op77 store scan), so the capacity
 * guards below can never reject a legal script write.
 *
 * G7 (cond-6 determination, `.analysis/rop2/spec-blocked/cond6-determination.md`)
 * adds the CHARACTER-SWITCHING run state cond 6 reads:
 *  - `useDataChar` — the item-use ACTOR byte `_useData+3 0xa1613`
 *    (`EventMgr_onConditions` case 6 0x3f360 compares `u8(operand)` against
 *    `ldrb [_useData,#3]`; `GameData_getCurUserIsHero 0x40054` is its only
 *    other reader). Writers: `GameData_initUseChar 0x400ac` (op16 tail +
 *    loader), `GameData_setUseChar 0x400d0` (CharSelMenu OK 0x2ffdc /
 *    equip 0x5897c / pass 0x6f8f0), `GameData_initUseData 0x42018` and
 *    `GameData_changeUseItem 0x42068` — all mirror `_iCurPlayerIdx 0x97fa4`
 *    (the hero char) unless a menu diverts it.
 *  - `passCharBytes` — the `_switchPassCharIdx 0xa1460` 3-byte 2-bit
 *    (MSB-first, `GameData_getSwitch 0x3fec0` packing) bank: op22
 *    `GameData_setSwitchPassChar 0x40b90` writes `bank[id%100] = 1` and it
 *    is the roster `getCountEnableChar 0x40a20` (mode 0, the path the
 *    CharSelMenu takes via `CharMenu_init(0,0) 0x2ff0c`) enumerates; it
 *    survives map loads (only restart/initSwitch clears it).
 *  - `listUpCharBytes` — `_switchListUpChar 0xa145c`, the out-of-game /
 *    charReg-1 mirror bank: `GameData_setSwitchChar 0x3ffd40x40008-0x40028`
 *    mirrors value 1 into it whenever it writes a 1 to `_switchChar` and the
 *    row is not already 1.
 * Kept pack-scoped so game 1's `state.js` stays byte-identical.
 */
import { createCameraMoveCells } from './camera.js';

/**
 * @typedef {{ limitMs: number, elapsedMs: number, paused: boolean, loaded: boolean, tickAlarmMinutes: number, tickAlarmEventId: number }} Rop2Timer
 * @typedef {{ selectBytes: number[], situBytes: number[], profileSwitchBytes: number[], doorSwitchBytes: number[], passCharBytes: number[], listUpCharBytes: number[], useDataChar: number, eachMapSituBytes: number[], showHero: number, playTimeMs: number, rankTimeMs: number, timer2: Rop2Timer, titleBannerStep: number, analogKey0: number[], digitKey0: number[], npcBytes: number[], objMotion: Record<string, any>, [key: string]: any }} Rop2RunState
 */

/** Attach the RoP2-only banks to a fresh run state (mutates, idempotent).
 * @param {Rop2RunState} state run state (mutated in place)
 * @returns {Rop2RunState} the same state object
 */
export function extendRoP2State(state) {
  if (!state.selectBytes) state.selectBytes = [];   // bit-packed (_switchSelect, 11B)
  if (!state.situBytes) state.situBytes = [];       // bit-packed (_switchSitu, 5B)
  if (!state.profileSwitchBytes) state.profileSwitchBytes = []; // 2-bit (_switchProfile, 23B = 92 rows)
  if (!state.doorSwitchBytes) state.doorSwitchBytes = [];       // bit-packed (_switchDoor, 63B = 10 bits/map)
  if (!state.pendingMap) state.pendingMap = null;   // op10 [interp+4] store
  if (!state.passCharBytes) state.passCharBytes = [];   // 2-bit (_switchPassCharIdx, 3B)
  if (!state.listUpCharBytes) state.listUpCharBytes = []; // 2-bit (_switchListUpChar, 3B)
  if (!Number.isInteger(state.useDataChar)) state.useDataChar = 0; // _useData+3 actor
  // D3 lane `_switchEachMapSitu @0xa1608` (7 bytes, LSB-first bits): the
  // per-map mirror written by the setSwitchSitu tails @0x41bdc/@0x41c08 and
  // read by GameData_getEachSituSwitch @0x409a8 ← checkSituSwOn @0x41b70.
  // A FULL seven-byte zero bank from the start: the native .bss memset
  // @0x41388 carries seven real bytes into the record, so the slice()
  // projection must see the bank, never an empty array.
  if (!Array.isArray(state.eachMapSituBytes)) state.eachMapSituBytes = [0, 0, 0, 0, 0, 0, 0];
  else while (state.eachMapSituBytes.length < 7) state.eachMapSituBytes.push(0);
  // D4 lane `_switchShowHero @0xa1350` — TWO BYTES ([0]=char0, [4]=char4,
  // setSwitchShowHeroOn @0x40b54 strb 1, NEVER clears, init 0 @0x408f4),
  // carried as a u16; read by CharInfoMenu_drawBg @0x2f3fc ← getSwitchShowHero
  // @0x40be8 and persisted at record+0x1E0 (@0x41970).
  if (!Number.isInteger(state.showHero)) state.showHero = 0;
  // D5 lanes `_lPlayTime @0x97fa8` / `_lRankTime @0x8d2e0` (ms, folded into
  // the save with the @0x42ad0 clamp and the clearCnt==1 rank copy in the
  // codec); the world-frame fold accrues in vm-rop2 tick().
  // ORIGINAL-BUG P2-S18-R4-01: GameData_LoadGame installs the signed play/rank words verbatim (UM_ByteToInt64 + strd @0x42858/@0x4287c, no floor) and PlaytimeStart @0x43008 leaves them alone, so a banked negative total survives Continue and room entry
  if (!Number.isFinite(state.playTimeMs)) state.playTimeMs = 0;
  if (!Number.isFinite(state.rankTimeMs)) state.rankTimeMs = 0;
  if (!state.timer2) state.timer2 = createRoP2Timer();
  if (state.liveCursorType === undefined) state.liveCursorType = null;
  // `_eventManager+0x370 @0xa1190` — SIGNED 8-bit map-title-banner animation
  // counter, NOT a boolean: -1 (0xFF, bit 0x80 set) = no banner = world cursor
  // visible and every key/tap ACCEPTED (EventMgr_initValue @0x3e708, the
  // map-entry default); 0..25 = banner animating (op48 writes 0,
  // GameFrame_drawTitle @0x44060 steps +1/frame, @0x43e20 ends at step 25).
  if (!Number.isInteger(state.titleBannerStep)) state.titleBannerStep = -1;
  // Persisted minigame answers (_iAnalogKey_0 @0x8d4bc / _iDigitKey_0
  // @0x8d4c4, .bss init FF = -1 cells; generated EXACTLY ONCE by the
  // GameData_setSwitchEvent(50) tail @0x41c90 and saved with the run).
  if (!Array.isArray(state.analogKey0) || state.analogKey0.length !== 4) state.analogKey0 = [-1, -1, -1, -1];
  if (!Array.isArray(state.digitKey0) || state.digitKey0.length !== 3) state.digitKey0 = [-1, -1, -1];
  // `_switchNPC @0xa1360` raw 2-bit bank (the live NPC store — see
  // setSwitchNpcRow below); the RoP1 `npcSwitches` container stays empty.
  if (!Array.isArray(state.npcBytes)) state.npcBytes = [];
  // Live op33 motion records, `Objects_setMotion @0x6d2b4` desc bytes by
  // `"kind:index"`: { action (s8, +0x17), hold (u8, +0x19), gen } — kinds 1/3
  // only (RoP3's `g.objMotion` shape). TRANSIENT interpreter RAM, not a save
  // bank: enterMap clears it (Objects_loadObject re-inits every object) and
  // the checkpoint codec never carries it (native quicksave holds banks
  // only, so a restore replays holds at the loader 1 — see the D1 replay).
  if (!state.objMotion) state.objMotion = Object.create(null);
  return state;
}

/**
 * RoP2 chapter timer — the GameFrame struct (MainFrame_Get()+8) timer half:
 * +0x10 durationMs, +0x20 accumulatedMs (+ the live run folded at each pause;
 * the port accrues via VM-owned game time, so start/accum are one number),
 * +0x28 pausedFlag, +0x44 HUD-image present (mirrored as `loaded`, the
 * TimerOff/drawTimer gate 0x4322c/0x45140), plus the two tick-alarm globals
 * _iTimerTickTime 0xa132c / _iTimerTickEvtNum 0xa133c (-1 = disarmed).
 * TimerInit 0x431fc zeroes the duration fields + pause flag but NEVER the
 * alarm bytes (only TimerOff 0x4324c and initValue do).
 * @returns {Rop2Timer} fresh chapter timer
 */
export function createRoP2Timer() {
  return {
    limitMs: 0,
    elapsedMs: 0,
    paused: false,
    loaded: false,
    tickAlarmMinutes: -1,
    tickAlarmEventId: -1,
  };
}

/** Native bank capacities (`.dynsym` sizes of _switchSelect/_switchSitu). */
export const SELECT_BANK_CAPACITY = 88;
export const SITU_BANK_CAPACITY = 40;

/** RoP2 live bag cap: 12 slots — `Item_findBlankSlot 0x56e40` rejects index
 *  > 0xB (`cmp r0,#0xb 0x56e44`), the "ia" record carries 12 s16
 *  (Item_getSaveData 0x5787c `cmp r4,#0x18` loop), and `ItemMenu_init
 *  0x58850` draws ONE page of 12 (`setMenu(2,6,12)`). NOT RoP1's shared
 *  `INVENTORY_MAX_SLOTS` 15 — the VM and the collection grant both read
 *  THIS. */
export const ROP2_ITEM_SLOT_COUNT = 12;

/**
 * @param {number} id switch row id
 * @param {number} capacity bank capacity in rows
 * @param {string} label bank label for the error message
 * @returns {number} the validated id
 */
function requireId(id, capacity, label) {
  if (!Number.isInteger(id) || id < 0 || id > capacity - 1) {
    throw new RangeError(`rop2 ${label}: id ${id} outside 0..${capacity - 1}`);
  }
  return id;
}

/**
 * @param {number[]} bank bit-packed bank bytes
 * @param {number} id bit row id
 * @returns {number} bit value 0 or 1
 */
function bitGet(bank, id) {
  const byte = bank[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

/** `GameData_setSelectSwitch 0x406f8` shape: v==1 sets the bit, any other
 *  value clears it (native `cmp r1,#1` → set branch, else bic-clear).
 * @param {number[]} bank bit-packed bank bytes (padded on write)
 * @param {number} id bit row id
 * @param {number} value 1 sets the bit, any other value clears it
 * @returns {void}
 */
function bitSet(bank, id, value) {
  const index = id >> 3;
  const mask = 1 << (id & 7);
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : bank[index] & ~mask & 0xff;
}

/**
 * @param {Rop2RunState} state run state
 * @param {number} id select-switch row id (0..87)
 * @returns {number} bit value 0 or 1
 */
export function getSwitchSelect(state, id) { requireId(id, SELECT_BANK_CAPACITY, 'select'); return bitGet(state.selectBytes, id); }
/**
 * @param {Rop2RunState} state run state
 * @param {number} id select-switch row id (0..87)
 * @param {number} value 1 sets the bit, else clears it
 * @returns {void}
 */
export function setSwitchSelect(state, id, value) { requireId(id, SELECT_BANK_CAPACITY, 'select'); bitSet(state.selectBytes, id, value); }
/**
 * @param {Rop2RunState} state run state
 * @param {number} id situ-switch row id (0..39)
 * @returns {number} bit value 0 or 1
 */
export function getSwitchSitu(state, id) { requireId(id, SITU_BANK_CAPACITY, 'situ'); return bitGet(state.situBytes, id); }
/**
 * @param {Rop2RunState} state run state
 * @param {number} id situ-switch row id (0..39)
 * @param {number} value 1 sets the bit, else clears it
 * @returns {void}
 */
export function setSwitchSitu(state, id, value) { requireId(id, SITU_BANK_CAPACITY, 'situ'); bitSet(state.situBytes, id, value); }

/** `_switchEachMapSitu 0xa1608` (7 bytes = 56 LSB-first bit rows, the
 *  save-side memset-zero init 0x41388): the `setEachSituSwitch(mapIndex, v)`
 *  tail of GameData_setSwitchSitu 0x41b8c (0x41bdc v==1 arm, 0x41c08
 *  clear arm) keeps the LAST situ write value per map; index =
 *  Map_getMapIndex 0x5d204 = s8(_iMapTitleIdx). Rows past the bank (index
 *  < 0 or > 55) are unaddressable: the native reads/writes beyond the .bss
 *  symbol and the corpus scene byte can reach 155 — the caller skips those
 *  (named fail closed, never a silent clamp). */
export const EACH_MAP_SITU_CAPACITY = 56;
/**
 * @param {Rop2RunState} state run state
 * @param {number} index per-map situ row index (0..55)
 * @param {number} value 1 sets the bit, else clears it
 * @returns {boolean} false when the row is unaddressable
 */
export function setEachMapSitu(state, index, value) {
  if (!Number.isInteger(index) || index < 0 || index >= EACH_MAP_SITU_CAPACITY) return false;
  bitSet(state.eachMapSituBytes, index, value === 1 ? 1 : 0);
  return true;
}
/**
 * @param {Rop2RunState} state run state
 * @param {number} index per-map situ row index (0..55)
 * @returns {number} bit value 0 or 1 (0 for unaddressable rows)
 */
export function getEachMapSitu(state, index) {
  if (!Number.isInteger(index) || index < 0 || index >= EACH_MAP_SITU_CAPACITY) return 0;
  return bitGet(state.eachMapSituBytes, index);
}
/** 2-bit MSB-first row read/write, byte-for-byte `GameData_getSwitch
 *  0x3fec0` / `GameData_setSwitch 0x3ff58` (`ldrb [bank,id>>2]` shifted
 *  `6-2*(id&3)`, masked write) — the same packing RoP1's state.js uses.
 * @param {number[]} bank 2-bit bank bytes
 * @param {number} id 2-bit row id
 * @returns {number} row value 0..3
 */
function bits2Get(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> (6 - 2 * (id & 3))) & 3;
}

/**
 * @param {number[]} bank 2-bit bank bytes (padded on write)
 * @param {number} id 2-bit row id
 * @param {number} value row value (masked to 2 bits)
 * @returns {void}
 */
function bits2Set(bank, id, value) {
  const index = id >> 2;
  const shift = 6 - 2 * (id & 3);
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = (bank[index] & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
}

/** Char ids enumerated by `getCountEnableChar 0x40a20` (loop `cmp r4,#9`). */
export const CHAR_ROSTER_IDS = 9;
/** Native `_switchPassCharIdx`/`_switchListUpChar` sizes (3B = 12 rows). */
export const CHAR_BANK_CAPACITY = 12;

/**
 * @param {number} id character row id
 * @param {string} label accessor label for the error message
 * @returns {number} the validated id
 */
function requireCharId(id, label) {
  if (!Number.isInteger(id) || id < 0 || id > CHAR_BANK_CAPACITY - 1) {
    throw new RangeError(`rop2 ${label}: id ${id} outside 0..${CHAR_BANK_CAPACITY - 1}`);
  }
  return id;
}

/** `GameData_getSwitchPassChar 0x409f0` (`_switchPassCharIdx 0xa1460`).
 * @param {Rop2RunState} state run state
 * @param {number} id character row id (0..11)
 * @returns {number} row value 0..3
 */
export function getSwitchPassChar(state, id) {
  requireCharId(id, 'getSwitchPassChar');
  return bits2Get(state.passCharBytes, id);
}

/** `GameData_setSwitchPassChar 0x40b90` (`_switchPassCharIdx 0xa1460`);
 *  the 0x40bb8-0x40bdc tail feeds `_switchShowHero 0xa1350`: for id 0/4 and
 *  value==1 it runs `bl setSwitchShowHeroOn 0x40b54` (`strb 1,[bank,0|4]`).
 *  The byte IS read (CharInfoMenu_drawBg 0x2f3fc ← getSwitchShowHero 0x40be8),
 *  IS persisted (record+0x1E0 0x41970) and IS restart-carried (0x427e4) —
 *  the old "render-only, no predicate reads it, stays out" note predated the
 *  D4 decode and is REFUTED. Never clears; init 0 0x408f4. */
/**
 * @param {Rop2RunState} state run state
 * @param {number} id character row id (0..11)
 * @param {number} value row value (masked to 2 bits)
 * @returns {void}
 */
export function setSwitchPassChar(state, id, value) {
  requireCharId(id, 'setSwitchPassChar');
  bits2Set(state.passCharBytes, id, value);
  if (value === 1 && (id === 0 || id === 4)) {
    state.showHero = (state.showHero | 0) | (id === 0 ? 0x01 : 0x100); // byte [0] / byte [4] of the u16
  }
}

/** `GameData_getSwitchListUpChar 0x3fef8` (`_switchListUpChar 0xa145c`).
 * @param {Rop2RunState} state run state
 * @param {number} id character row id (0..11)
 * @returns {number} row value 0..3
 */
export function getSwitchListUpChar(state, id) {
  requireCharId(id, 'getSwitchListUpChar');
  return bits2Get(state.listUpCharBytes, id);
}

/** `GameData_setSwitchListUpChar 0x3ffac` (`_switchListUpChar 0xa145c`).
 * @param {Rop2RunState} state run state
 * @param {number} id character row id (0..11)
 * @param {number} value row value (masked to 2 bits)
 * @returns {void}
 */
export function setSwitchListUpChar(state, id, value) {
  requireCharId(id, 'setSwitchListUpChar');
  bits2Set(state.listUpCharBytes, id, value);
}

/**
 * Profile run-switch: `_switchProfile 0xa15c4` is 23 bytes of 2-bit
 * MSB-first rows (`GameData_getSwitch 0x3fec0` packing, capacity 92),
 * NOT a plain byte bank. Value domain 0..3: 2 = acquired-unread (the op74/75
 * constant 0x3a9e0 `mov r1,#2`), 3 = read (setSwitchProfileRead 0x40404) —
 * the `cur > 1` guard needs the exact 2-bit domain.
 */
export const PROFILE_BANK_CAPACITY = 92;
export const KEYWORD_BANK_CAPACITY = 168;

/**
 * @param {Rop2RunState} state run state
 * @param {number} id profile row id (0..91)
 * @returns {number} row value 0..3
 */
export function getSwitchProfile(state, id) {
  if (!Number.isInteger(id) || id < 0 || id > PROFILE_BANK_CAPACITY - 1) {
    throw new RangeError(`rop2 profile: bad id ${id}`);
  }
  return bits2Get(state.profileSwitchBytes, id);
}
/**
 * @param {Rop2RunState} state run state
 * @param {number} id profile row id (0..91)
 * @param {number} value row value (masked to 2 bits)
 * @returns {void}
 */
export function setSwitchProfile(state, id, value) {
  if (!Number.isInteger(id) || id < 0 || id > PROFILE_BANK_CAPACITY - 1) {
    throw new RangeError(`rop2 profile: bad id ${id}`);
  }
  bits2Set(state.profileSwitchBytes, id, value);
}

/**
 * Door switch bank `_switchDoor 0xa165c` (63 bytes, LSB-first bits, 10 bits
 * per map): the bit for door `index` of the map whose (int8) backdrop image id
 * is `m` is `mapDoorSwitchBase(m) + index` with getMapSwitchDoor 0x404f8
 * = `(m > 0x31 ? m - 0x32 : m) * 10`. op34 writes it (0x3afa0) and
 * `GameData_setDoorObjectIdx 0x41ca4` replays it into the runtime door states
 * at every map entry.
 */
export const DOOR_BANK_CAPACITY = 63 * 8;

/**
 * @param {number} m backdrop image id (int8 domain)
 * @returns {number} door-switch bit base for the map
 */
export function mapDoorSwitchBase(m) {
  return (m > 0x31 ? m - 0x32 : m) * 10;
}

/**
 * @param {Rop2RunState} state run state
 * @param {number} id door-switch bit id (0..503)
 * @returns {number} bit value 0 or 1
 */
export function getSwitchDoor(state, id) {
  if (!Number.isInteger(id) || id < 0 || id > DOOR_BANK_CAPACITY - 1) {
    throw new RangeError(`rop2 door switch: bad id ${id}`);
  }
  return bitGet(state.doorSwitchBytes, id);
}

/**
 * @param {Rop2RunState} state run state
 * @param {number} id door-switch bit id (0..503)
 * @param {number} value 1 sets the bit, else clears it
 * @returns {void}
 */
export function setSwitchDoor(state, id, value) {
  if (!Number.isInteger(id) || id < 0 || id > DOOR_BANK_CAPACITY - 1) {
    throw new RangeError(`rop2 door switch: bad id ${id}`);
  }
  bitSet(state.doorSwitchBytes, id, value);
}

/** op34 effective door index: `(int8)byte % 100` with C-truncating division
 *  (the native smull magic 0x51EB851F / `asr #5` path 0x3af38-0x3af50).
 * @param {number} rawSignedByte signed byte value
 * @returns {number} C-truncating remainder modulo 100
 */
export function doorIndexMod100(rawSignedByte) {
  return rawSignedByte - 100 * Math.trunc(rawSignedByte / 100);
}

/**
 * `_switchNPC 0xa1360` — the RAW 251-byte bank IS the live store (round-2
 * item 3). The native keys every row by the map's BACKDROP slot, never by the
 * scene: `GameData_setSwitchNpc 0x4046c(index, value, m)` writes row
 * `getMapSwitchNpc(m) + index` with m = s8 `Map_getMapBackImgIdx 0x5d2a0`
 * (0x3afac), getMapSwitchNpc 0x40448 = `(m > 0x31 ? m - 0x32 : m) * 0x14`,
 * so two scenes drawn on the same room share their NPC rows, and the entry
 * replay `GameData_setNpcObjectIdx 0x41d30` reads them back the same way.
 * 2-bit MSB-first rows (1004 of them). Bytes past the array read 0 (the
 * memset-zero init); the array is padded on write.
 */
export const NPC_SWITCH_BYTES = 0xfb;

/** `GameData_getSwitchNpc 0x40428` → `GameData_getSwitch 0x3fec0`.
 * @param {Rop2RunState} state run state
 * @param {number} row NPC 2-bit row id
 * @returns {number} row value 0..3 (0 outside the bank)
 */
export function getSwitchNpcRow(state, row) {
  if (!Number.isInteger(row) || row < 0 || row >= NPC_SWITCH_BYTES * 4) return 0;
  return bits2Get(state.npcBytes ?? [], row);
}

/** `GameData_setSwitch 0x3ff58` as `GameData_setSwitchNpc 0x4046c` calls it
 *  (`and r2,r5,#0xff` 0x40498): `bic byte, 0xc0 >> 2*(row&3)` then `orr
 *  (value & 0xff) << 2*(3-(row&3))` (0x3ff90/0x3ff9c) — the value is NOT
 *  masked to 2 bits, so a byte > 3 spills into the lower rows of the same
 *  byte exactly like the device. Rows outside the 251-byte bank are the
 *  neighbouring .bss (unaddressable here; returns false). */
/**
 * @param {Rop2RunState} state run state
 * @param {number} row NPC 2-bit row id
 * @param {number} value row value byte (not masked to 2 bits, native shape)
 * @returns {boolean} false when the row is outside the 251-byte bank
 */
export function setSwitchNpcRow(state, row, value) {
  if (!Number.isInteger(row) || row < 0 || row >= NPC_SWITCH_BYTES * 4) return false;
  if (!Array.isArray(state.npcBytes)) state.npcBytes = [];
  const bank = state.npcBytes;
  const index = row >> 2;
  const rem = row & 3;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(0xc0 >> (2 * rem))) | ((value & 0xff) << (2 * (3 - rem)))) & 0xff;
  return true;
}

/** The raw bank at its full native width (record +0x90, memcpy 0xfb 0x418b4).
 * @param {Rop2RunState} state run state
 * @returns {number[]} 251-byte NPC bank copy
 */
export function npcSwitchBank(state) {
  const out = new Array(NPC_SWITCH_BYTES).fill(0);
  const src = Array.isArray(state?.npcBytes) ? state.npcBytes : [];
  for (let i = 0; i < Math.min(src.length, NPC_SWITCH_BYTES); i += 1) out[i] = src[i] & 0xff;
  return out;
}

/** The two-bit `GameData_getSwitch 0x3fec0` read over ANY byte source, with
 *  the guest's C-division addressing for negative ids (0x3fec4-0x3fef0:
 *  byte = trunc(id / 4), shift = 2 * (3 - C(id % 4))): a negative id reads
 *  a byte only when it is a multiple of -4 (shift 6); any other negative id
 *  shifts the byte out entirely (shift >= 8) and reads 0. */
/**
 * @param {(index: number) => number} readByte byte reader by bank index
 * @param {number} id 2-bit row id (C-division addressing)
 * @returns {number} row value 0..3
 */
export function nativeGetSwitch2(readByte, id) {
  const byteIndex = Math.trunc(id / 4);
  const rem = id - byteIndex * 4; // C remainder (sign of the dividend)
  const shift = 2 * (3 - rem);
  if (shift > 7) return 0;
  return (readByte(byteIndex) >>> shift) & 3;
}

/** The one-bit LSB-first read (`GameData_getSwitchSelect 0x406cc` / `Situ
 *  0x4073c` / `End 0x40208`: `ldrb [bank, u8 id lsr #3]; asr id&7; and 1`). */
/**
 * @param {(index: number) => number} readByte byte reader by bank index
 * @param {number} id 1-bit row id
 * @returns {number} bit value 0 or 1
 */
export function nativeGetSwitch1(readByte, id) {
  return (readByte(id >>> 3) >>> (id & 7)) & 1;
}

/**
 * The RoP2 camera-effect block: a byte-for-byte mirror of the `[camera+…]`
 * cells the `EventMgr_setScreenEffect 0x3aad4` family writes (F4,
 * p2a-screen-effect-ops-unmodelled) and `Map_procCamera 0x60698` walks once
 * per game frame. Session-side interpreter struct (like the VM's mapDelete /
 * mapFade cells): the BLOCK is RAM-fresh per map load (`Map_loadMap 0x60fa8`
 * MC_knlCalloc(0x64), then `Map_initVar 0x5c334` — [0x3d] := -1, [0x3c]
 * tone-on, [0x36] reverse, [0x3b] delete, [0x2d] covered := 0, [0x4c] :=
 * -1) and NEVER persisted (the 508-byte `GameData_SaveGame 0x41750` record
 * stores none of it). `state` is NOT a block cell: it mirrors the separate
 * global `_iCameraState 0xa2d18` (Map_setCameraState 0x5c4a8 /
 * getCameraState 0x5d1e4), which no load path writes — the VM carries it
 * across map loads (vm-rop2 enterMap). Offsets name the native cell.
 */
/**
 * @param {any} [view] Map_initVar view words (a rop2MapViewRect), or null
 * @returns {Record<string, any>} fresh camera-effect block cells
 */
export function createRoP2CameraFx(view = null) {
  return {
    // The camera-MOVE cells (camera2.js): the Map_initVar view words, the
    // LIVE camera [+0x14]/[+0x16] (seeded from `view`, a rop2MapViewRect),
    // the smooth target/delta [+0x18]/[+0x1a], the zoom spotlight
    // [+0x1c]/[+0x1e]/[+0x28]/[+0x2e]/[+0x31]/[+0x32]/[+0x34], the flashlight
    // [+0x2f]/[+0x38]/[+0x3a] and the smooth speed [+0x30] — all zero in the
    // fresh calloc'd block (Map_loadMap @0x60fa8 `MC_knlCalloc(0x64)`).
    ...createCameraMoveCells(view),
    state: 0,          // _iCameraState @0xa2d18 (Map_setCameraState @0x5c4a8; procCamera switch) —
                       //   a global OUTSIDE the calloc'd block: carried across map loads
    shakeX: 0,         // [camera+0x22] s8 object-origin X offset (shake / shake-move X arm)
    shakeY: 0,         // [camera+0x23] s8 object-origin Y offset
    flashMode: 0,      // [camera+0x24] Map_SetEffFlash color selector 0 black / 1 white / 2 red
    step: 0,           // [camera+0x26] ramp step (blind: type>20?1:20/type; cover: idiv(span,count) at paint)
    count: 0,          // [camera+0x27] ramp frames remaining (procCamera @0x60d20 shared decrement)
    progress: 0,       // [camera+0x29] draw-side progress cell (blind-in @0x5fe00, cover-out @0x601c4,
                       //               circle-in procCamera @0x609c4, pin/shake-move index)
    covered: 0,        // [camera+0x2d] cover/blind/circle TERMINAL flag — drawMap @0x5f13c early-returns
                       //               while set (the pack-1 camera+0x4c `covered` twin)
    circleRadius: 0,   // [camera+0x2a] iris radius cell (constant 10 armed @0x5cbd0)
    coverSpeed: 0,     // [camera+0x2b] wipe direction byte (<=1 vertical, >1 horizontal; table @0x5fe50)
    effOn: 0,          // [camera+0x2c] Map_isEffOn @0x5cfc8 (also the cursor-recenter request consumed
                       //               by procCamera state 2 @0x60bcc)
    reverse: 0,        // [camera+0x36] Map_setMapReverse @0x5cc48 mirror byte (objects draw H-mirrored)
    tone: {
      on: 0,           // [camera+0x3c] tone-active / paint gate @0x5f954
      alpha: 0,        // [camera+0x3e] current tone alpha byte (ramps by step)
      step: 0,         // [camera+0x3f] s8 alpha delta per frame (sign picks the terminal)
      color: 0,        // [camera+0x40] RGB word (UM_ByteToInt32(ev+0xe,1) = operands[1..4])
      target: 0,       // [camera+0x44] s8(op5) ramp target
      tail: 0,         // [camera+0x4f] s8(op6) tail byte
    },
    shakeMoveAxis: 0,  // [camera+0x51] s8: !=0 -> pattern feeds the X offset, ==0 -> Y
    reveal: 0,         // [camera+0x50] fade reveal latch (Map_setFadeInOUt @0x5cce0);
                       //               EVERY termination re-applies it to [map+0x3b] @0x60978
    pinArt: false,     // [camera+0x54] Map_loadPinLight @0x5d368 handle (art slot)
    shakeSeed: 0,      // the MC_srand(500) @0x7196c LCG state (op60 reseeds at arm)
    udadaDrawn: -1,    // the [camera+0x3d] value the last Map_drawMap pass PAINTED (the
                       //   @0x5f9c0 switch reads it before the @0x5fa28 increment)
    udada: -1,         // [camera+0x3d] s8 udada flash counter: Map_initVar @0x5c424 := -1,
                       //               Map_setUdada @0x5df5c := 0 (op63), Map_drawMap
                       //               @0x5fa28-0x5fa6c walks 0..6 → -1 (vm-rop2 stepUdada)
  };
}

/** MAP_SHAKE_PATTERN 0x8630c (12 bytes, 11 walked entries + 0 wrap slot):
 *  s8 offsets fed to [camera+0x22]/[camera+0x23] one per frame by
 *  `Map_procCamera` state 19 (0x6078c, index 0x607d4 wraps >10 to 0). */
export const MAP_SHAKE_PATTERN_ROP2 = Object.freeze([
  -3, -6, -14, -7, -3, 0, 3, 6, 14, 7, 3, 0,
]);
