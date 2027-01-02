// @ts-check
/** GAME-PACK 4 (RoP4) costume banks — the CostumePageList (2,17) equip write.
 *
 *  SUPERSEDED (audit 2026-10-02, notebook agent C): the costume pages are ported frame by frame in src/ui/rop4/frames/costume.js and
 *  the value-resolution protocol marked UNDECODED below is decoded there: the four cells [this+0x755..0x758] are the part numbers
 *  (part 0 keeps the current value, a fully unlocked set button writes the set number 1..5 to parts 1..3, the default button zeroes
 *  them; CPL_ChangeCostume stores the cells). `roP4CostumeSlotParts` below is therefore NOT the native resolution (it folds all four
 *  parts to the slot); the live readers are `getCostume4` / `changeEventCostume4` at the end of this file. The old modules are kept
 *  for their existing tests only.
 *
 *  Pure model over the two native banks (no DOM, no VM import, no fs):
 *  - the EQUIP bank gd+0x2c: 36 plain u8 bytes = 9 chars x 4 parts
 *    (`GameData::SetUserCostume 0x91020`: `add r1,r0,r1,lsl#2 0x91020`,
 *    `add r2,r1,r2 0x91024`, `strb r3,[r2,#0x2c] 0x91028`), written by
 *    `CostumePageList::CPL_ChangeCostume 0x5d190` (parts 0..3 0x5d1e8/
 *    0x5d214/0x5d240/0x5d28c; conditional 5th part-3 write 0x5d330 on
 *    the [this,#0x758]==6 sentinel path), persisted to the cos_c satellite
 *    (`FS_SaveCostumeData 0x8e0c0`, 0x24 bytes), zero-initialised by
 *    `FS_InitCostumeData 0x8ce88` (9 words);
 *  - the HAVE (unlock) bank gd+0x1802: 1-bit LSB-first switches
 *    (`GameData::GetHaveCostume 0x9136c`: bitIndex =
 *    charIdx*30 + setIdx*6 + partIdx, `mov ip,#6 0x9136c`, `mov r2,#0x1e
 *    0x91374`, bank `add r1,r0,#0x1800 0x9137c; add r1,r1,#2 0x91380`,
 *    via `GetBitSwitch 0x8fefc` — the same worker as the mission fold),
 *    270 bits addressed (9 chars x 5 sets x 6 part slots), carried as the
 *    native 35-byte record (`mov r2,#0x23 0x8d014` load fn 0x8cfe8 /
 *    `0x8e77c` file fn 0x8e6c4; bits 270..279 are record slack, never
 *    addressed — the endings-40..43 precedent).
 *
 *  Set/slot mapping (decoded): CSV 12 is 9 chars x 6 slots (slot 0 =
 *  'default' names; slots 1..5 = the named sets). Buttons set01..set05
 *  (comps 7..11) select setIdx = comp-7 (0..4) -> slots 1..5 (the 0x5d680
 *  arm have-checks via GetHaveCostume, e.g. 0x5d6dc); `set06` (comp 12)
 *  is NOT a select — its arm 0x5d7c8 pushes ChangeFrame(2,18); `default`
 *  (comp 13) zeroes the selection cells (all-default values, slot-0 text).
 *  The equip path itself (0x5d898 -> 0x5d190) is unconditional — the port
 *  equips any selection and SHOWS locked/unlocked from the bank.
 *
 *  Value-resolution protocol UNDECODED (named gap): the 4 part bytes come
 *  from selection cells [this,#0x755..#0x758], resolved inside the 0x5d680
 *  extent (no direct strb to #0x754..#0x758 in 0x5d680..0x5d900). Port fold
 *  `roP4CostumeSlotParts`: slot 0 -> [0,0,0,0] (DECODED: the default arm
 *  zeroes #0x756..#0x758 0x5d814-0x5d81c), slots 1..5 -> uniform [s,s,s,s]
 *  (FOLD). Move-back means: swap that ONE function when the resolve
 *  protocol is decoded — offsets/width/mission-6/text are unaffected.
 *
 *  Mission-6 predicate DECODED (`roP4CostumeSetsMission6`): any(part != 0).
 *  The CPL_ChangeCostume head gates (`bics r2,r3,#0xff; bne 0x5d2b0
 *  0x5d1a0/0x5d1a8` over #0x755..#0x757; `ldrb #0x758; cmp #0; bne 0x5d2b0
 *  0x5d1ac-0x5d1b4`) divert every non-default equip to the mission-6
 *  blocks (`SetMissionSwitch(6,1) 0x92a48` via 0x5d2d4/0x5d308), while
 *  the all-default fall-through writes and returns 0x5d2a8 WITHOUT it.
 *  No GetUserCostume call in 0x5d190..0x5d340 (whole-binary caller sweep)
 *  — the bank is never compared, so the predicate is a pure function of
 *  the WRITTEN parts. Corner disclosed, not folded in: the char-0
 *  sub-branch (`tst r0,#0xff; beq 0x5d2dc 0x5d2b8`, r0 = charIdx via
 *  0x5ccc4 = s8([this,#0x754])) skips mission 6 when only part3 in 1..5
 *  is set — needs the #0x758 value-6-sentinel semantics to confirm.
 *
 *  Effect vs. state is decided by the READER: the equip is a WRITE whose
 *  readers are `LoadRouteChr 0x82b2c` / `LoadFace 0x82e6c` /
 *  `LoadCharSpr 0x502f8` through `GetCostume 0x9110c` (no such loader
 *  exists in-port yet — named gap in profile-costume-build.md §1.5), and
 *  the mission-6 set is an unbanked `missionSwitch` effect (the op115 /
 *  mission-build precedent), reported by the UI controller.
 */

/** 9 characters (CharData CSV 3: 9 rows; 36 B equip / 270 have-bits). */
export const ROP4_COSTUME_CHAR_COUNT = 9;
/** 4 u8 parts per char in the equip bank (SetUserCostume 0x91020). */
export const ROP4_COSTUME_PART_COUNT = 4;
/** Equip bank width: gd+0x2c, 9x4 u8 (FS_SaveCostumeData 0x24 0x8e0f0). */
export const ROP4_COSTUME_EQUIP_BYTES = 36;
/** 5 have-tracked sets per char (setIdx 0..4 -> slots 1..5). */
export const ROP4_COSTUME_HAVE_SET_COUNT = 5;
/** 6 part slots per have-tracked set (partIdx 0..5; `mov ip,#6 0x9136c`). */
export const ROP4_COSTUME_HAVE_PART_SLOTS = 6;
/** 30 have-bits per char (`mov r2,#0x1e 0x91374`). */
export const ROP4_COSTUME_HAVE_BITS_PER_CHAR = 30;
/** Have record width: 35 B (`mov r2,#0x23 0x8d014/0x8e77c`). */
export const ROP4_COSTUME_HAVE_BYTES = 35;
/** Addressed have-bits: 9x30 = 270 (bits 270..279 are record slack). */
export const ROP4_COSTUME_HAVE_BIT_COUNT = 270;
/** CSV 12 slots per char (slot 0 = default names; 54 rows = 9x6). */
export const ROP4_COSTUME_SLOT_COUNT = 6;
/** Mission completed by a non-default equip (CPL_ChangeCostume 0x5d2d4/0x5d308). */
export const ROP4_COSTUME_MISSION_ID = 6;

/**
 * @param {any} msg
 * @returns {any}
 */
function fail(msg) {
  throw new Error(`rop4 costume: ${msg}`);
}

/**
 * @param {any} charIdx
 * @returns {any}
 */
function checkChar(charIdx) {
  if (!Number.isInteger(charIdx) || charIdx < 0 || charIdx >= ROP4_COSTUME_CHAR_COUNT) {
    fail(`charIdx ${String(charIdx)} outside 0..${ROP4_COSTUME_CHAR_COUNT - 1} (9-char banks 0x91020/0x9136c)`);
  }
  return charIdx;
}

/**
 * @param {any} bank
 * @returns {any}
 */
function checkEquipBank(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_COSTUME_EQUIP_BYTES) {
    fail(`need the 36-byte gd+0x2c equip bank (9x4 u8, FS_InitCostumeData 0x8ce88 zeroes 9 words), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const v of bank) {
    if (!Number.isInteger(v) || v < 0 || v > 255) fail('gd+0x2c bytes must be u8 (strb 0x91028)');
  }
  return bank;
}

/**
 * @param {any} bank
 * @returns {any}
 */
function checkHaveBank(bank) {
  if (!Array.isArray(bank) || bank.length !== ROP4_COSTUME_HAVE_BYTES) {
    fail(`need the 35-byte gd+0x1802 have record (mov r2,#0x23 0x8d014/0x8e77c), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  for (const v of bank) {
    if (!Number.isInteger(v) || v < 0 || v > 255) fail('gd+0x1802 bytes must be u8');
  }
  return bank;
}

/**
 * Fresh banks: 36-zero equip + 35-zero have. The equip zero shape is the
 * `FS_InitCostumeData 0x8ce88` install (9 zero words gd+0x2c..0x4f); the
 * have zero shape is the fresh-device have record (no unlock written yet).
 */
export function makeRoP4CostumeBanks() {
  return {
    equip: new Array(ROP4_COSTUME_EQUIP_BYTES).fill(0),
    have: new Array(ROP4_COSTUME_HAVE_BYTES).fill(0),
  };
}

/**
 * Port fold of `GameData::GetUserCostume 0x91030` (the read half of the
 * 0x91020 pair): u8 at gd+0x2c + charIdx*4 + part.
 */
/**
 * @param {any} equip
 * @param {any} charIdx
 * @param {any} part
 * @returns {any}
 */
export function getRoP4CostumePart(equip, charIdx, part) {
  checkEquipBank(equip);
  checkChar(charIdx);
  if (!Number.isInteger(part) || part < 0 || part >= ROP4_COSTUME_PART_COUNT) {
    fail(`part ${String(part)} outside 0..${ROP4_COSTUME_PART_COUNT - 1} (CPL_ChangeCostume writes 0..3 0x5d1e8-0x5d28c)`);
  }
  return equip[charIdx * ROP4_COSTUME_PART_COUNT + part];
}

/**
 * Port fold of `GameData::SetUserCostume 0x91020`: u8 store at
 * gd+0x2c + charIdx*4 + part. In place — gd IS the bank.
 */
/**
 * @param {any} equip
 * @param {any} charIdx
 * @param {any} part
 * @param {any} value
 * @returns {any}
 */
export function setRoP4CostumePart(equip, charIdx, part, value) {
  checkEquipBank(equip);
  checkChar(charIdx);
  if (!Number.isInteger(part) || part < 0 || part >= ROP4_COSTUME_PART_COUNT) {
    fail(`part ${String(part)} outside 0..${ROP4_COSTUME_PART_COUNT - 1} (0x91020)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    fail(`costume value ${String(value)} outside u8 (strb 0x91028)`);
  }
  equip[charIdx * ROP4_COSTUME_PART_COUNT + part] = value;
  return value;
}

/**
 * Port fold of `GameData::GetHaveCostume 0x9136c` over the gd+0x1802 bank:
 * bit = charIdx*30 + setIdx*6 + partIdx, byte = bit>>3, mask = 1<<(bit&7)
 * (LSB-first — the GetBitSwitch 0x8fefc idiom, same as the mission fold).
 * setIdx 0..4 = have-tracked sets (slots 1..5); slot 0 / default owns no
 * bits (comp-12 arm 0x5d7c8 and default arm 0x5d810 call no have-check).
 */
/**
 * @param {any} have
 * @param {any} charIdx
 * @param {any} setIdx
 * @param {any} partIdx
 * @returns {any}
 */
export function getRoP4HaveCostume(have, charIdx, setIdx, partIdx) {
  checkHaveBank(have);
  checkChar(charIdx);
  if (!Number.isInteger(setIdx) || setIdx < 0 || setIdx >= ROP4_COSTUME_HAVE_SET_COUNT) {
    fail(`setIdx ${String(setIdx)} outside 0..${ROP4_COSTUME_HAVE_SET_COUNT - 1} (5 have-tracked sets: 30 bits/char / 6 per set 0x9136c/0x91374)`);
  }
  if (!Number.isInteger(partIdx) || partIdx < 0 || partIdx >= ROP4_COSTUME_HAVE_PART_SLOTS) {
    fail(`partIdx ${String(partIdx)} outside 0..${ROP4_COSTUME_HAVE_PART_SLOTS - 1} (6 part slots per set 0x9136c)`);
  }
  const bit = charIdx * ROP4_COSTUME_HAVE_BITS_PER_CHAR
    + setIdx * ROP4_COSTUME_HAVE_PART_SLOTS + partIdx;
  return (have[bit >> 3] >> (bit & 7)) & 1;
}

/**
 * Per-bit have write (the port-side counterpart of the `SetBitSwitch
 * 0x8ff2c` stores inside `SetHaveCostume 0x912c4`'s bulk loop
 * 0x91330-0x91364). In place — gd IS the bank. Out-of-domain writes
 * throw (the port never touches record slack bits 270..279).
 */
/**
 * @param {any} have
 * @param {any} charIdx
 * @param {any} setIdx
 * @param {any} partIdx
 * @param {any} value
 * @returns {any}
 */
export function setRoP4HaveCostume(have, charIdx, setIdx, partIdx, value) {
  checkHaveBank(have);
  checkChar(charIdx);
  if (!Number.isInteger(setIdx) || setIdx < 0 || setIdx >= ROP4_COSTUME_HAVE_SET_COUNT) {
    fail(`setIdx ${String(setIdx)} outside 0..${ROP4_COSTUME_HAVE_SET_COUNT - 1} (have-tracked sets only — slot 0/default owns no bits)`);
  }
  if (!Number.isInteger(partIdx) || partIdx < 0 || partIdx >= ROP4_COSTUME_HAVE_PART_SLOTS) {
    fail(`partIdx ${String(partIdx)} outside 0..${ROP4_COSTUME_HAVE_PART_SLOTS - 1} (0x9136c)`);
  }
  if (value !== 0 && value !== 1) fail(`have value ${String(value)} outside 1-bit 0..1 (0x8fefc)`);
  const bit = charIdx * ROP4_COSTUME_HAVE_BITS_PER_CHAR
    + setIdx * ROP4_COSTUME_HAVE_PART_SLOTS + partIdx;
  const mask = 1 << (bit & 7);
  have[bit >> 3] = value === 1
    ? (have[bit >> 3] | mask) & 0xff
    : (have[bit >> 3] & ~mask) & 0xff;
  return value;
}

/**
 * Slot -> 4 part bytes. Slot 0 (default) -> [0,0,0,0] is DECODED (the
 * default arm zeroes the selection cells 0x5d814-0x5d81c); slots 1..5 ->
 * uniform [slot x4] is the port FOLD for the undecoded value-resolution
 * protocol (see module header). Move-back means: swap this function.
 */
/**
 * @param {any} slot
 * @returns {any}
 */
export function roP4CostumeSlotParts(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_COSTUME_SLOT_COUNT) {
    fail(`slot ${String(slot)} outside CSV-12 slots 0..${ROP4_COSTUME_SLOT_COUNT - 1} (54 rows = 9x6)`);
  }
  return [slot, slot, slot, slot];
}

/** have setIdx for a slot: slots 1..5 -> setIdx 0..4; slot 0 -> null (no bits). */
/**
 * @param {any} slot
 * @returns {any}
 */
export function roP4CostumeSlotHaveSet(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_COSTUME_SLOT_COUNT) {
    fail(`slot ${String(slot)} outside CSV-12 slots 0..${ROP4_COSTUME_SLOT_COUNT - 1}`);
  }
  return slot === 0 ? null : slot - 1;
}

/**
 * Mission-6 predicate DECODED from the CPL_ChangeCostume head gates
 * (0x5d1a0/0x5d1a8 + 0x5d1ac-0x5d1b4 vs the all-default main path
 * 0x5d260-0x5d2a8): a non-default equip sets mission 6, an all-default
 * equip does not. Pure function of the WRITTEN parts (the native never
 * compares against the bank). See the module header for the disclosed
 * char-0 corner.
 */
/**
 * @param {any} parts
 * @returns {any}
 */
export function roP4CostumeSetsMission6(parts) {
  if (!Array.isArray(parts) || parts.length !== ROP4_COSTUME_PART_COUNT) {
    fail(`need the 4 written part bytes (CPL_ChangeCostume writes 0..3), got ${Array.isArray(parts) ? parts.length : typeof parts}`);
  }
  for (const v of parts) {
    if (!Number.isInteger(v) || v < 0 || v > 255) fail('written parts must be u8 (strb 0x91028)');
  }
  return parts.some((/** @type {any} */ v) => v !== 0);
}

/**
 * Port fold of `CPL_ChangeCostume 0x5d190`'s write extent: store the 4 part
 * bytes at gd+0x2c+charIdx*4+part (in place) and report the mission-6
 * predicate for the host `missionSwitch` effect seam. Returns
 * `{mission6}` — no bank comparison (the native performs none).
 */
/**
 * @param {any} equip
 * @param {any} charIdx
 * @param {any} parts
 * @returns {any}
 */
export function equipRoP4CostumeSet(equip, charIdx, parts) {
  checkEquipBank(equip);
  checkChar(charIdx);
  if (!Array.isArray(parts) || parts.length !== ROP4_COSTUME_PART_COUNT) {
    fail(`need the 4 written part bytes, got ${Array.isArray(parts) ? parts.length : typeof parts}`);
  }
  parts.forEach((/** @type {any} */ v, /** @type {any} */ part) => setRoP4CostumePart(equip, charIdx, part, v));
  return { mission6: roP4CostumeSetsMission6(parts) };
}

/**
 * Slot ownership rollup FOLD (the select-gate threshold is undecoded — the
 * 0x5d680 arm's have-check extent is only partially read): a have-tracked
 * slot is owned iff ALL 6 of its part-bits are set; slot 0 (default) is
 * definitionally owned. The plan always carries the exact per-part bits
 * alongside, so a re-fold never loses information.
 */
/**
 * @param {any} have
 * @param {any} charIdx
 * @param {any} slot
 * @returns {any}
 */
export function roP4CostumeSlotOwned(have, charIdx, slot) {
  checkHaveBank(have);
  checkChar(charIdx);
  const setIdx = roP4CostumeSlotHaveSet(slot);
  if (setIdx === null) return true;
  for (let partIdx = 0; partIdx < ROP4_COSTUME_HAVE_PART_SLOTS; partIdx += 1) {
    if (getRoP4HaveCostume(have, charIdx, setIdx, partIdx) !== 1) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The decoded costume reader (GameData::GetCostume 0x9110c) and writers, shared by the VM (op24, LoadFace / LoadRouteChr) and the frames
// (src/ui/rop4/frames/costume.js, charmenu.js): tests/rop4-parity-notebook-costume-game.test.js replays 20800 seeded native calls.
// ---------------------------------------------------------------------------------------------------------------------------------

/** Event bank gd+8: 9 characters x 4 u8 (SetEventCostume 0x91000: gd + c * 4 + part + 8). */
export const ROP4_EVENT_COSTUME_BYTES = 36;
/** gd+0x187f + c: the per-character mode byte op24 stores (GetCostume reads == 2, 0x91144). */
export const ROP4_EVENT_COSTUME_MODES = 9;
/** The event switch whose bit gives character 0 part 3 the dummy value 6 (GetSwitchEvent(107) 0x91264). */
export const ROP4_COSTUME_SWITCH = 107;

/**
 * @param {any} v
 * @returns {any}
 */
const sb8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

/** Fresh banks of the session: the equip bank gd+0x2c, the event bank gd+8, the mode bytes, the unlock bits gd+0x1802. */
export function makeRoP4CostumeState() {
  return {
    costumeEquip4: new Array(ROP4_COSTUME_EQUIP_BYTES).fill(0),
    eventCostume4: new Array(ROP4_EVENT_COSTUME_BYTES).fill(0),
    eventCostumeMode4: new Array(ROP4_EVENT_COSTUME_MODES).fill(0),
    costumeHave4: new Array(ROP4_COSTUME_HAVE_BYTES).fill(0),
  };
}

/**
 * GameData::GetCostume(b, c, k) 0x9110c over the banks. `b` = the in-game reader (event switch 107 + the mode byte), `switch107` the
 * value of GetSwitchEvent(107). The result is the s8 costume number added to SP_GetCharGbmIdx(c, k):
 *  - the value: b != 0 and mode[c] == 2 -> the event value; else the equipped value, or (when 0) the event value;
 *  - b != 0 and switch 107: character 0 part 3 with value 0 reads 6 (0x91290-0x91298);
 *  - part 0: a non-negative value is dropped to 0 (0x91198-0x911b4);
 *  - parts 1..3: character 0 wraps / clamps by 6 (signed remainder above 6, negatives -> 0), every other character by 5.
 */
/**
 * @param {any} banks
 * @param {any} b
 * @param {any} c
 * @param {any} k
 * @param {any} switch107
 * @returns {any}
 */
export function getCostume4(banks, b, c, k, switch107 = false) {
  const equip = banks.costumeEquip4 ?? banks.equip;
  const event = banks.eventCostume4 ?? banks.event;
  const mode = banks.eventCostumeMode4 ?? banks.mode;
  /**
   * @param {any} arr
   * @returns {any}
   */
  const at = (arr) => sb8(arr[c * 4 + k] ?? 0);
  let v;
  if (b && sb8(mode[c] ?? 0) === 2) v = at(event) & 0xff;
  else if ((at(equip) & 0xff) === 0) v = at(event) & 0xff;
  else v = at(equip) & 0xff;
  if (b && switch107 && k === 3 && c === 0 && v === 0) v = 6;
  if (k === 0 && (((~v) & 0xff) >> 7) === 1) v = 0;
  const part = k > 0;
  if (c === 0 && part) {
    const sv = sb8(v);
    v = sv > 6 ? (sv - 6 * Math.trunc(sv / 6)) & 0xff : (sv < 0 ? 0 : sv);
  }
  if (c !== 0 && part) {
    const sv = sb8(v);
    v = sv > 5 ? (sv - 5 * Math.trunc(sv / 5)) & 0xff : (sv < 0 ? 0 : sv);
  }
  return sb8(v);
}

/**
 * GameData::ChangeEventCostume(c, mode, a, b, d) 0x91040 (op24): the mode byte gd+0x187f+c and the event triple parts 1..3 = (d, b, a)
 * (0x91084-0x910cc); mode 1 first replaces the triple by the equipped parts 1..3 (GetUserCostume 0x910d0-0x91108). In place.
 */
/**
 * @param {any} banks
 * @param {any} c
 * @param {any} mode
 * @param {any} a
 * @param {any} b
 * @param {any} d
 * @returns {any}
 */
export function changeEventCostume4(banks, c, mode, a, b, d) {
  const equip = banks.costumeEquip4 ?? banks.equip;
  const event = banks.eventCostume4 ?? banks.event;
  const modes = banks.eventCostumeMode4 ?? banks.mode;
  modes[c] = mode & 0xff;
  let p1 = d & 0xff;
  let p2 = b & 0xff;
  let p3 = a & 0xff;
  if (sb8(mode) === 1) { p1 = (equip[c * 4 + 1] ?? 0) & 0xff; p2 = (equip[c * 4 + 2] ?? 0) & 0xff; p3 = (equip[c * 4 + 3] ?? 0) & 0xff; }
  event[c * 4 + 1] = p1;
  event[c * 4 + 2] = p2;
  event[c * 4 + 3] = p3;
}
