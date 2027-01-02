// @ts-check
/** RoP2 NATIVE SAVE RECORDS — pure serialize/deserialize codec (game pack 2).
 *
 * Single source of truth for the THREE persistent records the native binary
 * owns (`.analysis/rop2/spec-port/saveload.md`, field-by-field from
 * `GameData_SaveGame 0x41750`, cross-checked against the two readers
 * `GameData_LoadGame 0x42298` / `GameData_LoadForMainMenu 0x40df4`):
 *
 *   "at"  0x859b8   0x1FC = 508 B   the run save (one slot; NO slot list exists)
 *   "ia"  0x86080   0x19  = 25 B    the 12×s16 item bag (u8 item types,
 *                                    0x00TT; -1 empty) + _switchColl
 *   "sob" 0x86088   0x0C  = 12 B    7 option bytes + 4-byte _switchEnd + _iDidAgreeSmsCnt
 *
 * This module is PURE (browser-safe, no DOM/storage/fs — same shape as
 * `minigames/contract.js`): it turns the plain run-state object ↔ the exact
 * native byte layout and implements BOTH native load modes via `applyLoad`.
 * The session (`RoP2GameSession`), the storage wiring and the UI are owned by
 * other jobs and simply call this API; nothing here reads or writes storage.
 *
 * DES NOTE (explicit): on the device every record is DES-blobbed IN PLACE
 * before `MX_sdSaveData` and after `MX_sdLoadData` (`MX_desEncrypt 0x248e0`
 * / `MX_desDecrypt 0x2483c` — GameData_SaveGame 0x41a10, LoadGame
 * 0x42384-adjacent reads). That is a DEVICE-TRANSPORT detail, not part of
 * the record FORMAT: the browser port owns its own storage (localStorage), so
 * this codec serialises the PLAINTEXT layout and never encrypts.
 *
 * Field-naming convention: `name` (and the encode/decode state key) is the
 * session state field this record byte-range maps to on the port; `cite`
 * anchors the native store/reader addresses proving the offset. Banks are
 * carried RAW (already-packed u8 arrays exactly as the native memcpy moves
 * them); the port's bit/2-bit accessors in `state.js`/`state2.js` produce
 * byte-identical packing, so the codec never repacks bits.
  */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from './patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/* ------------------------------------------------------------------ sizes -- */

/** Native SD record names (raw-bytes verified 0x859b8/0x86080/0x86088). */
export const RECORD_NAMES = Object.freeze({ at: 'at', ia: 'ia', sob: 'sob' });

/** "at": `sub sp,sp,#0x20c` / memset(r5,0,0x1fc) / MX_sdSaveData(...,#0x1fc) 0x41a24. */
export const RUN_SAVE_BYTES = 0x1fc; // 508
/** "ia": MX_sdSaveData("ia",buf,0x19) 0x40d4c (Item_getSaveData 0x5787c). */
export const ITEM_SAVE_BYTES = 0x19; // 25
/** "sob": MX_sdSaveData("sob",buf,0xc) 0x46704 / 0x41540 (OptMenu_saveFile 0x46690). */
export const OPTION_SAVE_BYTES = 0x0c; // 12

/** `GameFrame_PlaytimeForRank 0x42ad0` clamp: 0x15752618 = 359,999,000 ms = 99:59:59. */
export const PLAYTIME_CLAMP_MS = 0x15752618;

/* ------------------------------------------------------- "at" field table -- */

/**
 * The 508-byte run save, contiguous and gap-free (0x000..0x1FB inclusive).
 * kind: 'u8' | 's8' | 'u16le' | 'i64le' | 'bytes' (raw bank, zero-padded).
 * signed: decoded scalar range is signed (s8/i64). session: the state path
 * this range maps to on the port (`game.*` per src/game/state.js +
 * src/game/rop2/state2.js; the NEW fields the VM owner must carry are named
 * exactly as used here: digitKey0/analogKey0 (the minigames/contract.js
 * ANSWER_FIELDS stores), npcBytes/doorBytes/eachMapSituBytes/
 * keywordAccessStatus/showHero/mapTitleIdx/miniMapIdx/compPercent/
 * timerRemainingMs/playTimeMs/rankTimeMs/timerTickTime/timerTickEvtNum,
 * collSwitch on "ia").
 */
/** @type {ReadonlyArray<Rop2SaveField>} */
export const RUN_SAVE_FIELDS = Object.freeze([
  {
    name: 'digitKey0', offset: 0x000, width: 3, signed: false, kind: 'bytes',
    allowMinusOne: true, // unset sentinel (native .data 0xff, contract.js "Unset = −1")
    session: 'game.digitKey0',
    cite: 'GameData_SaveGame @0x417a8-0x41868 record+0x00..0x02 (_iDigitKey_0 @0x8d4c4; generated ONCE at GameData_setSwitchEvent @0x41c90) / LoadGame full @0x423a4',
  },
  {
    name: 'analogKey0', offset: 0x003, width: 4, signed: false, kind: 'bytes',
    allowMinusOne: true,
    session: 'game.analogKey0',
    cite: 'GameData_SaveGame @0x417a8-0x41868 record+0x03..0x06 (_iAnalogKey_0 @0x8d4bc) / LoadGame full @0x423a4',
  },
  {
    name: 'mapId', offset: 0x007, width: 1, signed: false, kind: 'u8',
    session: 'mapId (write: (u8)_curMapNum @0x97f9f; read: _mapToLoad u16 — enterMap target)',
    cite: 'GameData_SaveGame @0x417a8-0x41868 record+0x07 / LoadGame @0x423a4 (strh -> _mapToLoad)',
  },
  {
    name: 'mapTitleIdx', offset: 0x008, width: 1, signed: false, kind: 'u8',
    session: 'game.mapTitleIdx (NEW; presentation idx, carried opaque)',
    cite: 'GameData_SaveGame record+0x08 @0x417a8-0x41868 / LoadGame @0x423a4 / LoadForMainMenu @0x40e70',
  },
  {
    name: 'miniMapIdx', offset: 0x009, width: 1, signed: false, kind: 'u8',
    session: 'game.miniMapIdx (NEW; presentation idx, carried opaque)',
    cite: 'GameData_SaveGame record+0x09 @0x417a8-0x41868 / LoadGame @0x423a4 / LoadForMainMenu @0x40e70',
  },
  {
    name: 'heroChar', offset: 0x00A, width: 1, signed: false, kind: 'u8',
    session: 'game.heroChar (_iCurPlayerIdx @0x97fa4; initUseData re-homes the actor on it)',
    cite: 'GameData_SaveGame record+0x0A @0x417a8-0x41868 / LoadGame @0x423a4',
  },
  {
    name: 'teamIdx', offset: 0x00B, width: 1, signed: false, kind: 'u8',
    session: 'game.teamIdx (_iCurTeamIdx; op27 GameData_setTeamIdx @0x3ef44)',
    cite: 'GameData_SaveGame record+0x0B @0x417a8-0x41868 / LoadGame @0x423a4',
  },
  {
    name: 'clearCount', offset: 0x00C, width: 1, signed: false, kind: 'u8',
    session: 'game.clearCount (_iClearCnt @0x97fa6; the checkpoint `route` 0/1)',
    cite: 'GameData_SaveGame record+0x0C @0x417a8-0x41868 / restart-restore @0x427a4 / LoadForMainMenu @0x40e70',
  },
  {
    name: 'compPercent', offset: 0x00D, width: 1, signed: false, kind: 'u8',
    session: 'game.compPercent (_iCompPercent; RECOMPUTED by Collection_checkCompPercent(0) @0x740ec immediately before the native write — the wiring job must recompute, the codec is pure)',
    cite: 'GameData_SaveGame record+0x0D @0x41830-0x41858 / restart-restore @0x427a0',
  },
  {
    name: 'charBytes', offset: 0x00E, width: 3, signed: false, kind: 'bytes',
    session: 'game.charBytes (_switchChar, 2-bit MSB-first, 12 chars)',
    cite: 'GameData_SaveGame @0x41868 strh [r5,#0xe] + @0x41864 strb [r5,#0x10] / LoadGame @0x423a4',
  },
  {
    name: 'keywordBytes', offset: 0x011, width: 42, signed: false, kind: 'bytes',
    session: 'game.keywordBytes (_switchKeyword)',
    cite: 'GameData_SaveGame @0x4183c memcpy(record+0x11,0x2a) / LoadGame full @0x423a4 + restart @0x427b4',
  },
  {
    name: 'profileSwitchBytes', offset: 0x03B, width: 23, signed: false, kind: 'bytes',
    session: 'game.profileSwitchBytes (_switchProfile; op74/75 run-local profile)',
    cite: 'GameData_SaveGame @0x41878 memcpy(record+0x3b,0x17) / restart @0x427d4',
  },
  {
    name: 'selectBytes', offset: 0x052, width: 11, signed: false, kind: 'bytes',
    session: 'game.selectBytes (_switchSelect, 1-bit, ids 0..87)',
    cite: 'GameData_SaveGame @0x4188c memcpy(record+0x52,0xb) / LoadGame full @0x423a4',
  },
  {
    name: 'eventBytes', offset: 0x05D, width: 51, signed: false, kind: 'bytes',
    session: 'game.eventBytes (_switchEvent, 1-bit, ids 0..407)',
    cite: 'GameData_SaveGame @0x418a0 memcpy(record+0x5d,0x33) / LoadGame full @0x423a4',
  },
  {
    name: 'npcBytes', offset: 0x090, width: 251, signed: false, kind: 'bytes',
    session: 'game.npcBytes (NEW raw _switchNPC bank; the port container npcSwitches is REBUILT from it, see RUN_SAVE_NOT_PERSISTED)',
    cite: 'GameData_SaveGame @0x418b4 memcpy(record+0x90,0xfb) / LoadGame full @0x423a4',
  },
  {
    name: 'doorBytes', offset: 0x18B, width: 63, signed: false, kind: 'bytes',
    session: 'game.doorBytes (NEW raw _switchDoor bank; live doors container is REBUILT from it on entry)',
    cite: 'GameData_SaveGame @0x418c4-0x418d0 memcpy(record+0x18b,0x3f) / LoadGame full @0x423a4',
  },
  {
    name: 'passCharBytes', offset: 0x1CA, width: 3, signed: false, kind: 'bytes',
    session: 'game.passCharBytes (_switchPassCharIdx, 2-bit)',
    cite: 'GameData_SaveGame @0x418dc strh [r5,#0x1ca] + @0x41908 strb [r5,#0x1cc] / LoadGame @0x423a4',
  },
  {
    name: 'situBytes', offset: 0x1CD, width: 5, signed: false, kind: 'bytes',
    session: 'game.situBytes (_switchSitu, 1-bit, ids 0..39)',
    cite: 'GameData_SaveGame @0x418fc-0x41904 memcpy(record+0x1cd,5) / LoadGame @0x423a4',
  },
  {
    name: 'eachMapSituBytes', offset: 0x1D2, width: 7, signed: false, kind: 'bytes',
    session: 'game.eachMapSituBytes (NEW raw _switchEachMapSitu bank)',
    cite: 'GameData_SaveGame @0x41920 memcpy(record+0x1d2,7) / LoadGame @0x423a4',
  },
  {
    name: 'keywordAccessStatus', offset: 0x1D9, width: 4, signed: false, kind: 'bytes',
    session: 'game.keywordAccessStatus (_iKeywordAccessStatus; restart default {0,0,0,2} @0x42234)',
    cite: 'GameData_SaveGame @0x41938 memcpy(record+0x1d9,4) / LoadGame @0x423a4',
  },
  {
    name: 'listUpCharBytes', offset: 0x1DD, width: 3, signed: false, kind: 'bytes',
    session: 'game.listUpCharBytes (_switchListUpChar, 2-bit)',
    cite: 'GameData_SaveGame @0x4197c strb [r5,#0x1dd] / restart-restore @0x4281c',
  },
  {
    name: 'showHero', offset: 0x1E0, width: 2, signed: false, kind: 'u16le',
    session: 'game.showHero (NEW u16 _switchShowHero)',
    cite: 'GameData_SaveGame @0x41970 strh [r5+0x1e0] / restart @0x427f0 ldrh/strh (_switchShowHero @0xa1350)',
  },
  {
    name: 'timerRemainingMs', offset: 0x1E2, width: 8, signed: true, kind: 'i64le',
    session: 'game.timerRemainingMs (= GameFrame_getTimerLimit(); load arms via GameFrame_loadTimer @0x431cc PAUSED; 0 => no timer)',
    cite: 'GameData_SaveGame @0x41980 bl GameFrame_getTimerLimit + @0x41984-0x41994 UM_Int64ToByte @0x75d5c record+0x1e2 / LoadGame @0x425e4-0x425f8',
  },
  {
    // ORIGINAL-BUG P2-S18-R4-01: ForRank @0x42ad0 keeps negative words (@0x42af4 arm), so the record carries the signed _lPlayTime, never zeroed
    name: 'playTimeMs', offset: 0x1EA, width: 8, signed: true, kind: 'i64le',
    clamp: PLAYTIME_CLAMP_MS,
    session: 'game.playTimeMs (_lPlayTime @0x97fa8; native ALSO writes the clamped value back into _lPlayTime — VM-owner side effect, see encodeRunSave note)',
    cite: 'GameData_SaveGame @0x4199c-0x419b0 (GameFrame_PlaytimeForRank @0x42ad0, strd back) + @0x419a4 UM_Int64ToByte record+0x1ea',
  },
  {
    // ORIGINAL-BUG P2-S18-R4-01: the rank slot carries the signed _lRankTime word (a clearCount==1 copy of a negative playtime stays negative, @0x41a50)
    name: 'rankTimeMs', offset: 0x1F2, width: 8, signed: true, kind: 'i64le',
    session: 'game.rankTimeMs (_lRankTime @0x8d2e0; when clearCount === 1 the native stores playTime instead — encodeRunSave replicates @0x419b8/@0x41a50)',
    cite: 'GameData_SaveGame @0x419b8 bl GameData_getClearCnt / @0x41a50 ldrd+strd / @0x419d8 UM_Int64ToByte record+0x1f2',
  },
  {
    name: 'timerTickTime', offset: 0x1FA, width: 1, signed: true, kind: 's8',
    session: 'game.timerTickTime (_iTimerTickTime, s8; -1 = disarmed; restart default -1 @0x42214)',
    cite: 'GameData_SaveGame @0x41a04 strb record+0x1fa / LoadGame @0x42644 (r0!=0 only)',
  },
  {
    name: 'timerTickEvtNum', offset: 0x1FB, width: 1, signed: true, kind: 's8',
    session: 'game.timerTickEvtNum (_iTimerTickEvtNum, s8; -1 = disarmed)',
    cite: 'GameData_SaveGame @0x41a0c strb record+0x1fb / LoadGame @0x42648 (r0!=0 only)',
  },
]);

/** name → field descriptor (0x1FA+1 = 0x1FC = the exact native write length). */
export const RUN_SAVE_FIELD_BY_NAME = Object.freeze(
  Object.fromEntries(RUN_SAVE_FIELDS.map((f) => [f.name, f])),
);

/* ---------------------------------------------------- _switchNPC rows ------ */

/**
 * Raw `_switchNPC 0xa1360` bank geometry, byte-for-byte from the binary:
 *  - `GameData_getMapSwitchNpc 0x40448`: `cmp r0,#0x31 0x40448 / subgt #0x32
 *    0x4044c / mov r3,#0x14 0x40454 / mul` — map slot × 20; the s8 fold is
 *    the SAME shape as getMapSwitchDoor 0x404f8 (backdrop image id, ≥0x32
 *    shifted by 50).
 *  - `GameData_setSwitchNpc 0x4046c` (op33-motion tail 0x3afc8, m =
 *    s8(Map_getMapBackImgIdx 0x5d2a0)): row = getMapSwitchNpc(m) + npcId,
 *    tail `b GameData_setSwitch 0x3ff58` — 2-bit MSB-first rows
 *    (`ldrb [bank,id>>2]` shifted `6-2*(id&3)`), the same packing charBytes
 *    uses. 251 bytes = 1004 rows (slot 0..49 + 4 rows).
 *  - Reader: `GameData_setNpcObjectIdx 0x41d30` ← `Map_loadMap 0x61050` —
 *    the ENTRY REPLAY re-issues rows base..base+Map_getAniObjCnt−1 as NPC
 *    object motions (`getSwitchNpc 0x40428` in the loop); skipped entirely
 *    when the folded slot > 50 (0x41d48 `cmp #0x32 / ble`). The
 *    `getSwitchNpc 0x4041c` helper itself has ZERO callers in the binary.
 */
export const NPC_ROWS_PER_MAP = 0x14; // mov r3,#0x14 @0x40454
export const NPC_BANK_BYTES = 0xfb;   // memcpy width @0x418b0 (mov r2,#0xfb)

/** s8-folded map slot of a backdrop image id (getMapSwitchNpc 0x40448).
 * @param {number} imageIdByte backdrop image id byte
 * @returns {number} s8-folded map slot
 */
export function mapNpcSwitchSlot(imageIdByte) {
  const m = ((imageIdByte & 0xff) << 24) >> 24; // ldrb then lsl#24/asr#24 (s8)
  return m > 0x31 ? m - 0x32 : m;
}

/** Pack {row, value(0..3)} entries into the 251-byte raw bank (memset-zero
 *  base, 2-bit MSB-first rows — GameData_setSwitch 0x3ff58). Throws on any
 *  row past the bank (0..1003) or a value outside 0..3: fail closed, never a
 *  silent truncation of a legal native write.
 * @param {ReadonlyArray<Rop2NpcEntry>} entries {row, value} rows to pack
 * @returns {number[]} the 251-byte raw bank
 */
export function packNpcSwitchBank(entries) {
  const bank = new Array(NPC_BANK_BYTES).fill(0);
  for (const { row, value } of entries) {
    if (!Number.isInteger(row) || row < 0 || row >= NPC_BANK_BYTES * 4) {
      throw new RangeError(`packNpcSwitchBank: row ${row} outside 0..${NPC_BANK_BYTES * 4 - 1}`);
    }
    if (!Number.isInteger(value) || value < 0 || value > 3) {
      throw new RangeError(`packNpcSwitchBank: row ${row} value ${value} outside 0..3 (2-bit store @0x3ff58)`);
    }
    const shift = 6 - 2 * (row & 3);
    bank[row >> 2] = (bank[row >> 2] & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
  }
  return bank;
}

/** Unpack the raw bank into non-zero {row, value} entries (the inverse).
 * @param {number[] | Uint8Array} bank the 251-byte raw bank
 * @returns {Rop2NpcEntry[]} non-zero entries in row order
 */
export function unpackNpcSwitchBank(bank) {
  if (!Array.isArray(bank) && !(bank instanceof Uint8Array)) {
    throw new TypeError(`unpackNpcSwitchBank: byte array required, got ${typeof bank}`);
  }
  if (bank.length !== NPC_BANK_BYTES) {
    throw new RangeError(`unpackNpcSwitchBank: bank must be ${NPC_BANK_BYTES} bytes, got ${bank.length}`);
  }
  const out = [];
  for (let row = 0; row < NPC_BANK_BYTES * 4; row += 1) {
    const shift = 6 - 2 * (row & 3);
    const value = (bank[row >> 2] >>> shift) & 3;
    if (value !== 0) out.push({ row, value });
  }
  return out;
}

/* -------------------------------------------------- "ia" / "sob" tables ---- */

/** "ia" 0x86080, 25 B: 12 little-endian s16 bag slots + _switchColl. */
/** @type {ReadonlyArray<Rop2SaveField>} */
export const ITEM_SAVE_FIELDS = Object.freeze([
  {
    name: 'itemSlots', offset: 0x00, width: 24, slots: 12, signed: true, kind: 's16bag',
    session: 'game.itemSlots (dense; trailing slots stored -1; item TYPES keep the native u8 record convention, see ITEM_RECORD_MAX_TYPE)',
    cite: 'Item_getSaveData @0x5787c loop `ldrsh/UM_Int16ToByte @0x75e5c; add r4,#2; cmp r4,#0x18` + Item_findBlankSlot @0x56e40 (index > 0xB rejected => 12 slots) / GameData_SaveItemData @0x40cfc writes "ia" 0x19 @0x40d4c',
  },
  {
    name: 'collSwitch', offset: 0x18, width: 1, signed: false, kind: 'u8',
    session: 'game.collSwitch (NEW u8 _switchColl)',
    cite: 'GameData_SaveItemData @0x40d34 strb (_switchColl at buf[0x18]) / LoadGame @0x4236c strb r2,[_switchColl]',
  },
]);

/** "sob" 0x86088, 12 B: 7 option bytes + 4-byte ending bank + sms consent count. */
/** @type {ReadonlyArray<Rop2SaveField>} */
export const OPTION_SAVE_FIELDS = Object.freeze([
  {
    name: 'options', offset: 0x00, width: 7, signed: false, kind: 'bytes',
    session: 'profile.options (SEVEN values _iOptionSel[0..6] — t/T_SYS[2..8] 사운드/배경음/효과음/속도/맵효과/진동/텍스트; the RAM array is 8 bytes but only 7 persist)',
    cite: 'OptMenu_saveFile @0x466b0 loop `cmp r3,#7` / OptMenu_ReadFile @0x468c4; GameData_SaveEndSwitch writes "sob" 0xc @0x41540',
  },
  {
    name: 'endings', offset: 0x07, width: 4, signed: false, kind: 'bytes',
    session: 'profile.endings (_switchEnd 4-byte / 30-ending bit bank, LSB-first — profile.js getSwitchEnd semantics with the RoP2 layout)',
    cite: 'OptMenu_saveFile @0x466cc memcpy(buf+7,_switchEnd,4) / LoadGame @0x4276c memcpy(_switchEnd, buf+7, 4); new game ZEROES it when _iNewMenuState==0 (LoadGame @0x422e0)',
  },
  {
    name: 'smsAgreeCount', offset: 0x0B, width: 1, signed: false, kind: 'u8',
    session: 'profile.smsAgreeCount (NEW u8 _iDidAgreeSmsCnt @0xa33cb)',
    cite: 'OptMenu_saveFile @0x466ec strb buf[11]',
  },
]);

/* ------------------------------------------------------ load-mode semantics -- */

/**
 * The TWO native load modes (`GameData_LoadGame 0x42298` branches on its r0
 * at 0x4239c):
 *  - `full: true`  (r0 != 0 — New Game + Continue, LoadFrame_Process 0x5b794
 *    passes 1): restore EVERY field of the record (banks, map, timer, tick
 *    alarm) — GameData_LoadForMainMenu 0x40e70..0x41130 performs the same
 *    full deserialize as its hasSave probe.
 *  - `full: false` (r0 == 0 — Restart, _iNewMenuState == 2, 0x5b78c routes
 *    to 0): the VM owner runs GameData_initForRestart 0x42098 FIRST, then
 *    ONLY the collection carry-over set below is restored from the record
 *    (0x42798 body: 0x427a4 clearCnt, 0x427a0 compPercent, 0x427b4 keyword,
 *    0x427d4 profile, 0x4281c listUpChar, 0x427f0 showHero). NO map, NO
 *    timer, NO tick alarm, NO run banks.
 */
export const RESTART_CARRYOVER_FIELDS = Object.freeze([
  'clearCount', 'compPercent', 'keywordBytes', 'profileSwitchBytes', 'listUpCharBytes', 'showHero',
]);

/**
 * Fields the current port checkpoint (vm-rop2.js:1082 JSON-clone) OMITS
 * although native persists them — regression-pinned so they can never be
 * dropped again. Eight groups: the two lock-combination arrays (_iDigitKey_0
 * +0x00 / _iAnalogKey_0 +0x03), the chapter-timer remaining ms (+0x1E2), the
 * two tick-alarm bytes (+0x1FA/+0x1FB), playtime (+0x1EA), rank time
 * (+0x1F2), _iCompPercent (+0x0D) and the _iMapTitleIdx/_iMiniMapIdx pair
 * (+0x08/+0x09). boot.js:926 additionally calls exportCheckpoint() with no
 * argument, so even the base's `timerRemainingMs` slot is always null today.
 */
export const FIELDS_CURRENT_CHECKPOINT_OMITS = Object.freeze([
  'digitKey0', 'analogKey0', 'mapTitleIdx', 'miniMapIdx', 'compPercent',
  'timerRemainingMs', 'playTimeMs', 'rankTimeMs', 'timerTickTime', 'timerTickEvtNum',
]);

/**
 * Session fields native does NOT persist. They must be REBUILT — from the
 * entry chunk (chunk 0, trigger 255) reading the restored _switchDoor /
 * _switchNPC / _switchEachMapSitu banks, or by the map-load frame itself
 * (`GameFrame_changeLoadRes 0x44c2c` = release + Map_loadMap +
 * Cursor_initValue + GameFrame_InitValue + GameData_initUseData 0x42018) —
 * NEVER restored from a save payload. `rebuild` names the mechanism.
 */
export const RUN_SAVE_NOT_PERSISTED = Object.freeze([
  { field: 'doors', rebuild: 'entry-chunk', cite: 'absent from GameData_SaveGame @0x41750; Map_getDoor state persists ONLY as raw _switchDoor record+0x18b @0x418c4' },
  { field: 'zones', rebuild: 'entry-chunk', cite: 'rebuilt by condition eventZone7B (cond 14/15) on entry; not in the record' },
  { field: 'edgeMap', rebuild: 'entry-chunk', cite: 'rebuilt by cond 13 setEdgeMap @0x3f484 on entry; not in the record' },
  { field: 'cursor', rebuild: 'loader', cite: 'Cursor_initValue on the map-load frame (vm-rop2.js enterMap G5 note, changeLoadRes @0x44c2c)' },
  { field: 'cursorType', rebuild: 'loader', cite: 'Cursor_initValue @0x44c2c; equip-time only afterwards (changeLoadRes caveat vm-rop2.js:226). Domain is the CURSOR MODE byte [cursor,#0x12] returned by Cursor_getCursorType @0x303b0 — {0 inspect, 1 item-use, 2 give} — NOT an item type (cond 1 cursorTypeEq compares it; cond 11 useItemEq only gates on === 1 and matches the armed type in useData[0])' },
  { field: 'useData', rebuild: 'loader', cite: 'GameData_initUseData @0x42018 on the map-load frame' },
  { field: 'useDataChar', rebuild: 'loader', cite: 'GameData_initUseData @0x42018 re-homes the actor on _iCurPlayerIdx (record+0x0A carries the hero, not the actor)' },
  { field: 'objPos', rebuild: 'entry-chunk', cite: 'op31 re-issued by scripts (setObjScript @0x3f01c); not in the record' },
  { field: 'objShow', rebuild: 'entry-chunk', cite: 'rebuilt from _switchNPC/_switchDoor + scripts on entry; not in the record' },
  { field: 'spriteMotions', rebuild: 'entry-chunk', cite: 'op30 replays from the restored _switchNPC raw bank (record+0x90)' },
  { field: 'objMotion', rebuild: 'transient', cite: 'transient op33 motion RAM (state.js:94 TRANSIENT interpreter RAM); absent from the 508-byte GameData_SaveGame @0x41750 record; cleared by enterMap/Objects_loadObject on room entry (vm.js:819) and replayed with loader hold 1 from the restored _switchNPC bank/entry chunk, while the session-monotonic _objMotionGen is never reset (vm.js:624)' },
  { field: 'npcSwitches', rebuild: 'entry-chunk', cite: 'port container derived from the restored raw npcBytes bank (record+0x90 @0x418b4); never itself persisted' },
  { field: 'selectedBgm', rebuild: 'loader', cite: 'SM_ReleaseBgSnd @0x3efc0 on entry; scripts re-issue via op24/29' },
  { field: 'bgmId', rebuild: 'loader', cite: 'not in the record @0x41750' },
  { field: 'bgmEnabled', rebuild: 'host', cite: 'never in "at" @0x41750; the option half lives in "sob" _iOptionSel (OptMenu_saveFile @0x466b0)' },
  { field: 'blind', rebuild: 'entry-chunk', cite: 'setScreenEffect @0x3ec04 transient; not in the record' },
  { field: 'cover', rebuild: 'entry-chunk', cite: 'setScreenEffect @0x3ec04 transient; not in the record' },
  { field: 'mapDrawEffect', rebuild: 'entry-chunk', cite: 'F4: [em+0x3b1/0x3b2/0x3b4] `EventMgr_onFunctions op18 @0x3ecc0` interpreter struct — the 508-byte record @0x41750 has no lane; every op18 site lives in a scene-0 entry chunk (43/54/84/87/102) that re-arms it on load' },
  { field: 'covered', rebuild: 'loader', cite: 'p2a-checkpoint-leaks (F4): the persistent cover flag is RoP2 camera+0x2d, cleared by Map_initVar @0x5c434 on every load; GameData_SaveGame @0x41750 (`sub sp,#0x20c` + `mov r2,#0x1fc`, 508-byte fixed record) has no lane for it and RoP2 never writes the RoP1 `covered` field — the D8 filter previously listed the wrong name (`cover`) so the base-state field leaked into the envelope as `covered:false`' },
  { field: 'useCursorIdx', rebuild: 'loader', cite: 'p2a-checkpoint-leaks (F4): RoP1 cursor-menu field (state.js useCursorIdx:-1); no RoP2 writer, no slot in the 508-byte record @0x41750 — excluded so the envelope matches the native lane set (saves that carry it are ignored on import)' },
  { field: 'liveCursorType', rebuild: 'transient', cite: 'S05-15: transient live cursor type mirror, not in the 508-byte record @0x41750' },
  { field: 'flash', rebuild: 'entry-chunk', cite: 'setScreenEffect @0x3ec04 transient; not in the record' },
  { field: 'shake', rebuild: 'entry-chunk', cite: 'setScreenEffect @0x3ebf4/@0x3ebd4 transient; not in the record' },
  { field: 'screenAlpha', rebuild: 'entry-chunk', cite: 'setScreenEffect transient; not in the record' },
  { field: 'focus', rebuild: 'entry-chunk', cite: 'Map_setFocusObject op0/4 @0x3eec8 re-issued on entry' },
  { field: 'focusMove', rebuild: 'transient', cite: 'opcode 3 frame command; not in the record' },
  { field: 'titleCounter', rebuild: 'entry-chunk', cite: 'op48 GameFrame_loadTitleImg @0x3ec18 re-issued on entry' },
  { field: 'flashlight', rebuild: 'entry-chunk', cite: 'op6 Map_setFlashLightZoom @0x3ee38; not in the record' },
  { field: 'mapInverted', rebuild: 'entry-chunk', cite: 'op27/47 Map_changeMapImage @0x3f058 per map load; not in the record' },
  { field: 'bgInvertCount', rebuild: 'entry-chunk', cite: 'cumulative since the CURRENT background load only; reset by Map_changeMapImage @0x3f058 on entry; not in the record' },
  { field: 'bgImageId', rebuild: 'entry-chunk', cite: 'op26/47 Map_changeMapImage @0x3f058 override re-issued by the entry chunk; not in the record' },
  { field: 'statusChanged', rebuild: 'transient', cite: 'condition-chunk-1 recheck latch; not in the record' },
  { field: 'triggerType', rebuild: 'transient', cite: 'script cursor (255 = entry); the entry chunk @0x44cc8 always runs trigger 255; not in the record' },
  { field: 'pendingMap', rebuild: 'transient', cite: 'op10 [interp+4] latch @0x3ee08; enterMap clears it (vm-rop2.js:233); not in the record' },
  { field: 'underBytes', rebuild: 'not-in-format', cite: 'RoP1-era bank; the 508-byte RoP2 record @0x41750 has no _switchUnder range and no RoP2 predicate reads it' },
  { field: 'questBytes', rebuild: 'not-in-format', cite: 'RoP1-era bank; absent from the RoP2 record and the 16 RoP2 predicates' },
  { field: 'minimapBytes', rebuild: 'not-in-format', cite: 'RoP1-era bank; absent from the RoP2 record (the minimap cursor is record+0x09 miniMapIdx)' },
]);

/* ------------------------------------------------------------ byte helpers -- */

/**
 * @param {any} value candidate record bytes
 * @param {number} size expected byte length
 * @param {string} label record label for errors
 * @returns {Uint8Array} the bytes as a Uint8Array
 */
function asRecordBytes(value, size, label) {
  if (value instanceof Uint8Array) {
    if (value.length !== size) throw new RangeError(`${label}: record must be exactly ${size} bytes, got ${value.length}`);
    return value;
  }
  if (value instanceof ArrayBuffer) return asRecordBytes(new Uint8Array(value), size, label);
  if (Array.isArray(value)) {
    for (const b of value) {
      if (!Number.isInteger(b) || b < 0 || b > 255) {
        throw new RangeError(`${label}: byte array must hold u8 bytes, got ${String(b)}`);
      }
    }
    return asRecordBytes(Uint8Array.from(value), size, label);
  }
  throw new TypeError(`${label}: expected Uint8Array/ArrayBuffer/byte array, got ${value === null ? 'null' : typeof value}`);
}

/**
 * @param {any} value candidate u8 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated u8
 */
function requireU8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`encode: ${name} must be a u8 0..255, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value candidate s8 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated s8
 */
function requireS8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new RangeError(`encode: ${name} must be an s8 -128..127, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value candidate u16 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated u16
 */
function requireU16(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    throw new RangeError(`encode: ${name} must be a u16 0..65535, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {number} b unsigned byte
 * @returns {number} signed 8-bit view
 */
const sign8 = (b) => (b > 127 ? b - 256 : b);

/** Check whether an `"at"` record holds valid 508-byte run-save data.
 * @param {any} atData candidate record payload
 * @returns {boolean} true when the shape is a plausible 508-byte record
 */
export function hasValidRunSaveData(atData) {
  if (typeof atData === 'string') {
    return atData.length === RUN_SAVE_BYTES * 2 && /^[0-9a-f]+$/i.test(atData);
  }
  if (atData instanceof Uint8Array || Array.isArray(atData)) {
    return atData.length === RUN_SAVE_BYTES;
  }
  if (atData instanceof ArrayBuffer) {
    return atData.byteLength === RUN_SAVE_BYTES;
  }
  return false;
}

/**
 * ROP2-B18: clear the web-only delayed-pickup queue on a run-reset boundary,
 * but ONLY when the state already carries that web property. This pure codec
 * must never mint `pendingBagPickups` on a native-only shape (e.g. an empty
 * `{}` through a non-full `applyLoad` keeps exactly the carry-over keys);
 * the host envelope layer owns creating/installing the property.
 * @param {Record<string, any>} state live session state
 * @returns {void}
 */
function clearPendingBagPickupsIfPresent(state) {
  if ('pendingBagPickups' in state) state.pendingBagPickups = [];
}

/** Reset live inventory and collection reward latch to empty (`[]` / `0`) for a fresh New Game.
 * @param {Record<string, any>} state live session state (mutated)
 * @returns {Record<string, any>} the same state object
 */
export function resetItemState(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('resetItemState: session state object required');
  }
  state.itemSlots = [];
  state.collSwitch = 0;
  clearPendingBagPickupsIfPresent(state); // web-only ROP2-B18 queue: no native lane, dead with the old run
  return state;
}

/**
 * @param {string} fieldName clock field name
 * @param {any} value candidate clock word (bigint or number)
 * @param {Rop2Policy | null} policy resolved patch policy
 * @param {string} site patch site label
 * @returns {any} the (possibly clamped) clock word
 */
function clampClockWord(fieldName, value, policy, site) {
  if (typeof value === 'bigint') {
    if (value < 0n && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value: Number(value) })) {
      return 0n;
    }
    return value;
  }
  if (typeof value === 'number' && value < 0
    && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value })) {
    return 0;
  }
  return value;
}

/** 0x42ad0: the clamped value is folded back into _lPlayTime 0x419b0 BEFORE
 *  the clearCount==1 rank copy 0x41a50, so the rank slot stores the CLAMP too.
 * @param {any} value candidate playtime word
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {any} the clamped playtime word
 */
function clampPlaytime(value, policy = null) {
  if (value === undefined || value === null) return value;
  const floored = clampClockWord('playTimeMs', value, policy, 'GameFrame_PlaytimeForRank:clamp-negative-playtime');
  if (typeof floored === 'bigint') return floored > BigInt(PLAYTIME_CLAMP_MS) ? BigInt(PLAYTIME_CLAMP_MS) : floored;
  return typeof floored === 'number' && floored > PLAYTIME_CLAMP_MS ? PLAYTIME_CLAMP_MS : floored;
}
/**
 * @param {number} lo low byte
 * @param {number} hi high byte
 * @returns {number} signed 16-bit little-endian view
 */
const sign16 = (lo, hi) => {
  const u = lo | (hi << 8);
  return u > 32767 ? u - 65536 : u;
};

/** UM_Int64ToByte 0x75d5c: base[off+0..3] = lo LE, base[off+4..7] = hi LE.
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field i64le field descriptor
 * @param {any} value integer ms count (bigint or number)
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {void}
 */
function writeI64(bytes, field, value, policy = null) {
  let big;
  if (typeof value === 'bigint') big = value;
  else if (value === undefined || value === null) big = 0n;
  else if (Number.isInteger(value)) big = BigInt(value);
  else throw new TypeError(`encode: ${field.name} must be an integer ms count, got ${String(value)}`);
  if (field.name === 'playTimeMs' || field.name === 'rankTimeMs') {
    big = clampClockWord(field.name, big, policy, 'GameData_SaveGame:clamp-non-negative-clock');
  }
  if (field.clamp !== undefined && big > BigInt(field.clamp)) big = BigInt(field.clamp); // GameFrame_PlaytimeForRank @0x42ad0
  if (!field.signed && big < 0n) throw new RangeError(`encode: ${field.name} must be >= 0, got ${String(value)}`);
  if (big < -(2n ** 63n) || big > 2n ** 63n - 1n) {
    throw new RangeError(`encode: ${field.name} exceeds int64 range: ${String(big)}`);
  }
  let u = big < 0n ? big + 2n ** 64n : big;
  for (let i = 0; i < 8; i += 1) {
    bytes[field.offset + i] = Number(u & 0xffn);
    u >>= 8n;
  }
}

/**
 * @param {Uint8Array} bytes source record
 * @param {Rop2SaveField} field i64le field descriptor
 * @returns {number} decoded signed/unsigned milliseconds
 */
function readI64(bytes, field) {
  let u = 0n;
  for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[field.offset + i]);
  const big = field.signed && u >= 2n ** 63n ? u - 2n ** 64n : u;
  if (big > BigInt(Number.MAX_SAFE_INTEGER) || big < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`decode: ${field.name} exceeds the safe Number range (corrupt record?)`);
  }
  return Number(big);
}

/**
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field bytes field descriptor
 * @param {any} value raw bank bytes
 * @returns {void}
 */
function writeBank(bytes, field, value) {
  if (value === undefined || value === null) return; // native memset(r5,0,0x1fc) already zeroed
  if (!Array.isArray(value) && !(value instanceof Uint8Array)) {
    throw new TypeError(`encode: ${field.name} must be a byte array, got ${typeof value}`);
  }
  if (value.length > field.width) {
    throw new RangeError(`encode: ${field.name} holds ${value.length} bytes, record field is ${field.width} (offset 0x${field.offset.toString(16)})`);
  }
  for (let i = 0; i < value.length; i += 1) {
    let b = value[i];
    if (b === -1 && field.allowMinusOne) b = 0xff; // unset answer-store sentinel
    if (!Number.isInteger(b) || b < 0 || b > 255) {
      throw new RangeError(`encode: ${field.name}[${i}] must be a u8 (or -1 unset), got ${String(value[i])}`);
    }
    bytes[field.offset + i] = b;
  }
}

/**
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field field descriptor
 * @param {any} value field value
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {void}
 */
function writeField(bytes, field, value, policy = null) {
  switch (field.kind) {
    case 'u8': bytes[field.offset] = requireU8(value, field.name); break;
    case 's8': bytes[field.offset] = requireS8(value, field.name) & 0xff; break;
    case 'u16le': {
      const v = requireU16(value, field.name);
      bytes[field.offset] = v & 0xff;
      bytes[field.offset + 1] = (v >>> 8) & 0xff;
      break;
    }
    case 'i64le': writeI64(bytes, field, value, policy); break;
    case 'bytes': writeBank(bytes, field, value); break;
    default: throw new Error(`codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}

/**
 * @param {Uint8Array} bytes source record
 * @param {Rop2SaveField} field field descriptor
 * @returns {any} decoded scalar or byte array
 */
function readField(bytes, field) {
  switch (field.kind) {
    case 'u8': return bytes[field.offset];
    case 's8': return sign8(bytes[field.offset]);
    case 'u16le': return sign16(bytes[field.offset], bytes[field.offset + 1]) & 0xffff;
    case 'i64le': return readI64(bytes, field);
    case 'bytes': return Array.from(bytes.subarray(field.offset, field.offset + field.width));
    default: throw new Error(`codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}

/* -------------------------------------------------------------- "at" codec -- */

/**
 * Serialise the plaintext 508-byte "at" record (GameData_SaveGame 0x41750).
 * Two native write-side side effects are replicated FAITHFULLY here:
 *  - playTimeMs is clamped to PLAYTIME_CLAMP_MS (0x42ad0; the native ALSO
 *    folds the clamp back into live _lPlayTime — the VM owner mirrors that);
 *  - when clearCount === 1 the native stores playTime INTO _lRankTime first
 *    (0x419b8/0x41a50), so the rank slot gets the clamped playTime.
 * Values the state omits encode as 0/zeros (the native memset base).
 * @param {Record<string, any>} state plain run-state object
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Uint8Array} the 508-byte "at" record
 */
export function encodeRunSave(state, opts = null) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeRunSave: run-state object required');
  }
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  const bytes = new Uint8Array(RUN_SAVE_BYTES);
  for (const field of RUN_SAVE_FIELDS) {
    let value = state[field.name];
    if (field.name === 'rankTimeMs' && requireU8(state.clearCount, 'clearCount') === 1) {
      value = clampPlaytime(state.playTimeMs, policy); // @0x419b0 strd back, then @0x41a50 ldrd -> _lRankTime
    }
    writeField(bytes, field, value, policy);
  }
  return bytes;
}

/**
 * Deserialize the 508-byte "at" record into the plain run-state field set
 * (round-trip inverse of encodeRunSave; banks come back at full fixed width,
 * so decode(encode(state)) re-encodes byte-identically).
 * @param {Rop2RecordBytes} bytes the 508-byte "at" record
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Record<string, any>} plain run-state field set
 */
export function decodeRunSave(bytes, opts = null) {
  const src = asRecordBytes(bytes, RUN_SAVE_BYTES, 'decodeRunSave');
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  /** @type {Record<string, any>} */
  const out = {};
  for (const field of RUN_SAVE_FIELDS) out[field.name] = readField(src, field);
  out.playTimeMs = clampClockWord('playTimeMs', out.playTimeMs, policy, 'GameData_LoadGame:clamp-decoded-playTimeMs');
  out.rankTimeMs = clampClockWord('rankTimeMs', out.rankTimeMs, policy, 'GameData_LoadGame:clamp-decoded-rankTimeMs');
  return out;
}

/**
 * [p2-F1] p2c-restart-no-reset — the port of GameData_initForRestart 0x42098,
 * the reset Restart (_iNewMenuState == 2, LoadGame r0 == 0) runs BEFORE it
 * restores the six carry-over fields. The native zeroes the run banks (event
 * 51B / npc 251B / door 63B via the 0x42140/0x42160/0x42180 `cmp` loops),
 * re-inits select/situ all-off (GameData_setSelectSituAllOff 0x40768), stamps
 * the keyword-access restart default {0,0,0,2} (0x42234), disarms the tick
 * alarms (timerTick*=-1, 0x42214) and runs GameFrame_TimerInit 0x431fc (the
 * verifier's correction: the 0x431fc callee is TIMER INIT, NOT GameData_initSwitch,
 * which lives 0x407bc on a different LoadGame arm). It mutates the LIVE run
 * state so the abandoned run's switches can never leak into the new one.
 *
 * The prologue 0x420a0-0x420ec ALSO zeroes `_mapToLoad`/`_curMapNum`
 * (strh #0), `_iMapTitleIdx`/`_iMiniMapIdx`, `_iCurPlayerIdx 0x97fa4` (the
 * port's heroChar, strb 0x420e4) and `_iCurTeamIdx 0x97fa5` (teamIdx, strb
 * 0x420ec): the hero/team reset is ported here; the map id stays with the
 * host handoff (Restart/New Game land on map 0 — the zeroed `_mapToLoad`).
 *
 * It deliberately does NOT touch _switchColl, the live item bag, or the six
 * collection carry-overs: those are owned by the following
 * applyLoad({full:false}) (the six) or applyItemLoad({full:false}) =
 * Item_removeAllExceptCollItem 0x57074 (the bag). `initForRestart` then
 * `applyLoad` then `applyItemLoad` reproduces the native LoadGame(r0==0) order
 * exactly.
 *
 * @param {Record<string, any>} state live session.game (mutated in place; identity kept)
 * @returns {Record<string, any>} state
 */
export function initForRestart(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('initForRestart: session state object required');
  }
  if ('_op70Clock' in state) delete state._op70Clock;
  // @0x420c8-0x420ec: title/minimap stamps, hero (_iCurPlayerIdx) and team
  // (_iCurTeamIdx) all strb #0.
  state.mapTitleIdx = 0;
  state.miniMapIdx = 0;
  state.heroChar = 0;
  state.teamIdx = 0;
  // Zero the run banks (@0x42140/0x42160/0x42180 memset loops + setSelectSituAllOff @0x40768).
  state.eventBytes = [];
  state.charBytes = [];
  state.passCharBytes = [];
  state.selectBytes = [];
  state.situBytes = [];
  state.eachMapSituBytes = [0, 0, 0, 0, 0, 0, 0];
  state.doorBytes = [];
  state.npcBytes = [];
  // Derived switch containers the entry replay rebuilds from the zeroed banks.
  state.doorSwitchBytes = [];
  state.npcSwitches = Object.create(null);
  // Keyword-access restart default (@0x42234).
  state.keywordAccessStatus = [0, 0, 0, 2];
  // GameFrame_TimerInit @0x431fc + the disarmed tick alarms (@0x42214).
  state.timer2 = { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 };
  state.timer = { minutes: 0, running: false };
  state.timerRemainingMs = 0;
  state.timerTickTime = -1;
  state.timerTickEvtNum = -1;
  // ROP2-B18: the web-only delayed-pickup queue belongs to the abandoned run;
  // a Restart must never deliver its pickups into the filtered carry-over bag.
  clearPendingBagPickupsIfPresent(state);
  return state;
}

/**
 * `GameData_initSwitch 0x407bc` — the NEW GAME wipe. Native reaches it from
 * `GameData_LoadGame 0x426b4` whenever no "at" record exists, which New Game
 * guarantees (`NewGame_selectNewGame 0x75400` MX_sdRemove("at") on the
 * confirm, T_MAINM[4] "저장 데이터와 컬렉션을 모두 초기화하고 새로 시작합니다").
 * Unlike initForRestart it ALSO clears the collection: `_switchKeyword` (0x2a
 * loop 0x407ec), `_switchProfile` (0x17 loop 0x4080c) and the 4-byte ending
 * bank `_switchEnd` (0x408d0-0x408dc) — passed here as `profile` (the port's
 * persistent profile owns the ending bank) — plus `_switchShowHero`
 * (0x40904/0x4090c) and the keyword-access default {0,0,0,2} (0x4094c).
 * The run banks it clears (char/select/event/npc/door/passChar + situ/each-map
 * situ via setSelectSituAllOff 0x40768) match initForRestart's. It never
 * touches `_iClearCnt`, `_switchListUpChar`, `_switchColl` or the bag.
 *
 * @param {Record<string, any>} state live session.game (mutated in place)
 * @param {Record<string, any> | null} [profile] session profile whose `endings` bank is zeroed in place
 * @param {{ policy?: Rop2Policy | null } | null} [opts] optional patch policy
 * @returns {Record<string, any>} state
 */
export function initSwitch(state, profile = null, opts = null) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('initSwitch: session state object required');
  }
  if ('_op70Clock' in state) delete state._op70Clock;
  // ORIGINAL-BUG P2-S15-05: New game retains the old collection character roster
  if (applyRoP2Patch(opts?.policy, 'ROP2-B15', 'GameData_initSwitch:clear-listUpChar')) {
    state.listUpCharBytes = [];
  }
  state.charBytes = [];
  state.keywordBytes = [];
  state.profileSwitchBytes = [];
  state.selectBytes = [];
  state.eventBytes = [];
  state.npcBytes = [];
  state.doorBytes = [];
  state.passCharBytes = [];
  state.situBytes = [];
  state.eachMapSituBytes = [0, 0, 0, 0, 0, 0, 0];
  state.doorSwitchBytes = [];
  state.npcSwitches = Object.create(null);
  state.showHero = 0;
  state.keywordAccessStatus = [0, 0, 0, 2];
  clearPendingBagPickupsIfPresent(state); // ROP2-B18: the new-run wipe kills the old run's web-only queue
  if (profile && Array.isArray(profile.endings)) profile.endings.fill(0); // @0x408d0-0x408dc
  return state;
}

/**
 * Apply a run record to a live session state, implementing BOTH native
 * GameData_LoadGame modes (r0 branch 0x4239c):
 *   applyLoad(state, record, { full: true })   — Continue/New-game probe:
 *     restore every field of the table (the native full path also arms
 *     GameFrame_loadTimer 0x431cc PAUSED and the VM owner performs the
 *     enter-map handoff AFTER installing, so the entry chunk rebuilds the
 *     RUN_SAVE_NOT_PERSISTED containers from the restored banks).
 *   applyLoad(state, record, { full: false })  — Restart (_iNewMenuState==2):
 *     the VM owner has run the initForRestart 0x42098 reset; ONLY the
 *     RESTART_CARRYOVER_FIELDS six (clearCount, compPercent, _switchKeyword,
 *     _switchProfile, _switchListUpChar, _switchShowHero) are restored — no
 *     map, no timer, no tick alarm, no run banks (0x42798 body).
 * Mutates and returns `state`. Pure w.r.t. storage; never reads "ia"/"sob".
 * @param {Record<string, any>} state live session state (mutated)
 * @param {Rop2RecordBytes} record the 508-byte "at" record
 * @param {object} opts load options
 * @param {boolean} [opts.full] true = full restore, false = Restart carry-over
 * @param {Rop2Policy | null} [opts.policy] patch policy
 * @returns {Record<string, any>} the same state object
 */
export function applyLoad(state, record, { full, policy = null } = {}) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('applyLoad: session state object required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('applyLoad: options.full must be an explicit boolean (native GameData_LoadGame r0: 1 = full restore, 0 = Restart carry-over)');
  }
  const loaded = decodeRunSave(record, { policy });
  if ('_op70Clock' in state) delete state._op70Clock;
  const keep = full ? null : new Set(RESTART_CARRYOVER_FIELDS);
  for (const field of RUN_SAVE_FIELDS) {
    if (keep !== null && !keep.has(field.name)) continue;
    // [round-2 item 7] The answer stores keep the port's -1 "unset" cell
    // (the native 0xFF .bss cell, minigames/contract.js "Unset = −1") —
    // exactly what GameData_LoadForMainMenu's install does
    // (host saves.loadForMainMenu) — never the raw 255 byte.
    state[field.name] = field.allowMinusOne
      ? loaded[field.name].map((/** @type {number} */ b) => (b === 0xff ? -1 : b))
      : loaded[field.name];
  }
  // ROP2-B18: a non-full (Restart) load abandons the live run, so its web-only
  // delayed-pickup queue must not leak into the carry-over run. A full load
  // leaves the queue to the envelope layer, which installs the stored queue.
  if (!full) clearPendingBagPickupsIfPresent(state);
  return state;
}

/* ------------------------------------------------- "ia" item-bag codec ----- */

/**
 * NATIVE ITEM-TYPE RECORD CONVENTION (settled from the binary): the bag slots
 * in the "ia" record are the item type as a ZERO-EXTENDED u8 — value `0x00TT`
 * with `TT = type & 0xff` — and -1 (0xFFFF) marks an empty tail slot.
 * Proof: `Item_insertItem 0x56eb4` does `and r4, r4, #0xff` BEFORE the
 * `strh` (0x56ee0/0x56eec), so every non-empty RAM slot holds 0..255;
 * `Item_getSaveData 0x5787c` copies the RAM bag verbatim (`ldrsh` +
 * UM_Int16ToByte) and `Item_setSaveData 0x57828` restores it verbatim
 * (UM_ByteToInt16 + `strh`), so the record carries exactly those 0..255
 * values. `EventMgr_increaseItem 0x3afec` guards `cmp #0xc7` (packed > 199
 * is ignored); merge, disassemble, NetMenu_buySuc 0x6ab48 and
 * Collection_Proc 0x749b4 are bounded by the catalog (ids <= 136); op32
 * 0x3f040 is not bounded at all. The record therefore NEVER stores the
 * sign-extended s16 (0xFF82) that a naive s8 dump would produce: collection
 * item 130 is `0x0082` on disk, and the restart test
 * `Item_removeAllExceptCollItem 0x57074` — `ldrh; sub #0x82; lsl #0x10;
 * cmp #0x20000; bls` i.e. `(u16)(type - 0x82) <= 2` — keeps exactly u8
 * types 130/131/132 (키워드/프로필/엔딩 열쇠) and drops everything else.
 *
 * [round-2 item 8] The LIVE bag now holds that same u8 value (vm-rop2.js
 * insertItemRoP2 stores `type & 0xff`, exactly the guest RAM), so the codec
 * no longer converts: the record IS the bag. Encode still folds a legacy s8
 * value (-128..-2, a pre-round-2 bank) with `& 0xff`; decode returns u8.
 * The op31/op30 guard is `cmp #0xc7` (EventMgr_increaseItem 0x3afec); op32
 * (`ldrsb` 0x3f040 → `Item_insertItem`) has no code guard, but the shipped
 * scripts' op32 operands top out at 117, so the record domain stays
 * 0..ITEM_RECORD_MAX_TYPE and anything above is treated as corrupt.
 */
export const ITEM_RECORD_MAX_TYPE = 0xc7; // 199 (EventMgr_increaseItem @0x3afec `cmp #0xc7`)
/** Catalog item ID ceiling for the web-only ROP2-B18 delayed-pickup queue:
 *  `public/assets2/content.json` and `i/IMG_I` define 137 items (0..136;
 *  `src/packs/rop2/domain/data/catalogs.js`), and `roP2AcquisitionText` throws
 *  `item <id> has no name` above 136. Native "at"/"ia" records stay bounded by
 *  `ITEM_RECORD_MAX_TYPE` (199); only the web JSON queue drops impossible
 *  out-of-catalog IDs > 136 while retaining collection keys 130/131/132. */
const PENDING_PICKUP_MAX_ITEM_ID = 136;
/** The collection-reward types kept across a Restart: 130/131/132 (u8 domain). */
export const COLL_ITEM_MIN = 0x82;
export const COLL_ITEM_MAX = 0x84;

/** The native keep-test of Item_removeAllExceptCollItem 0x57074 (u8 bag;
 *  `& 0xff` also folds a legacy s8 value). */
/**
 * @param {number} type live bag item type
 * @returns {boolean} true for collection-reward types 130/131/132
 */
const isCollItem = (type) => ((((type & 0xff) - COLL_ITEM_MIN) & 0xffff) >>> 0) <= (COLL_ITEM_MAX - COLL_ITEM_MIN);

/**
 * Validate/normalize the web-only ROP2-B18 delayed-pickup queue
 * (`game.pendingBagPickups`, pushed by vm.js op31/op32 when the 12-slot bag
 * is full). The native 508/25-byte records have no lane for it, so it rides
 * the web save ENVELOPE only (patched runs; the host adapter owns that
 * field). Fail closed per entry: only `{ itemId: 0..136, via: 'op31'|'op32',
 * mapId: 0..255 }` survives — order preserved, unknown keys stripped — so a
 * corrupt or foreign envelope can never fabricate a delivery. Non-array
 * input (a legacy envelope with no queue field) normalizes to `[]`.
 * @param {any} value candidate pending-pickup queue
 * @returns {Array<{ itemId: number, via: string, mapId: number }>} validated queue entries
 */
export function normalizePendingBagPickups(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const { itemId, via, mapId } = entry;
    if (!Number.isInteger(itemId) || itemId < 0 || itemId > PENDING_PICKUP_MAX_ITEM_ID) continue;
    if (via !== 'op31' && via !== 'op32') continue;
    if (!Number.isInteger(mapId) || mapId < 0 || mapId > 255) continue;
    out.push({ itemId, via, mapId });
  }
  return out;
}

/**
 * Serialise the 25-byte "ia" record (Item_getSaveData 0x5787c +
 * GameData_SaveItemData 0x40cfc): twelve little-endian s16 bag slots holding
 * the native u8 item types (0x00TT), -1 (0xFFFF) marks the empty tail (the
 * port's inventory is dense — removal compacts toward the front), then
 * _switchColl at byte 0x18. RoP2's native cap is 12 slots
 * (Item_findBlankSlot 0x56e40 rejects index > 0xB) — NOT RoP1's 15.
 * Accepts the live u8 types (0..199) and legacy s8 ids (-128..-57, folded
 * with `& 0xff`: a pre-round-2 -126 stores as native 130).
 * @param {Record<string, any>} state item state ({ itemSlots, collSwitch })
 * @returns {Uint8Array} the 25-byte "ia" record
 */
export function encodeItemSave(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeItemSave: item-state object required');
  }
  const slots = state.itemSlots ?? [];
  if (!Array.isArray(slots)) throw new TypeError('encodeItemSave: itemSlots must be an array');
  if (slots.length > 12) {
    throw new RangeError(`encodeItemSave: native RoP2 bag is 12 slots (Item_findBlankSlot @0x56e40), got ${slots.length}`);
  }
  const bytes = new Uint8Array(ITEM_SAVE_BYTES);
  for (let i = 0; i < 12; i += 1) {
    let u;
    if (i < slots.length) {
      const v = slots[i];
      if (!Number.isInteger(v) || v < -128 || v > 255) {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] must be a u8 item type (or a legacy s8), got ${String(v)}`);
      }
      if (v === -1) throw new RangeError(`encodeItemSave: itemSlots[${i}] is the -1 empty marker inside the dense list`);
      u = v & 0xff; // native convention: Item_insertItem @0x56eb4 `and r4,r4,#0xff` before the strh
      if (u > ITEM_RECORD_MAX_TYPE) {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] = ${String(v)} (u8 ${u}) is outside the item domain 0..${ITEM_RECORD_MAX_TYPE}`);
      }
    } else {
      u = -1; // native empty tail (Item_getSaveData @0x5787c stores the bag verbatim)
    }
    const w = u < 0 ? u + 65536 : u;
    bytes[i * 2] = w & 0xff;
    bytes[i * 2 + 1] = (w >>> 8) & 0xff;
  }
  bytes[0x18] = requireU8(state.collSwitch, 'collSwitch');
  return bytes;
}

/**
 * Deserialize the 25-byte "ia" record → { itemSlots (dense, u8 types),
 * collSwitch }. A slot of 0xFFFF (-1) is the empty marker (skipped);
 * 0x0000..0x00C7 is the u8 type `Item_setSaveData 0x57828` restores
 * verbatim (native 130 decodes as 130 — the live bag's value since round 2);
 * anything else is corrupt and FAILS CLOSED — no insert path can store an
 * s16 outside 0..255 (Item_insertItem 0x56eb4 masks to u8) and no shipped
 * insert exceeds ITEM_RECORD_MAX_TYPE.
 * @param {Rop2RecordBytes} bytes the 25-byte "ia" record
 * @returns {Rop2ItemRecord} dense item slots plus collSwitch
 */
export function decodeItemSave(bytes) {
  const src = asRecordBytes(bytes, ITEM_SAVE_BYTES, 'decodeItemSave');
  const itemSlots = [];
  for (let i = 0; i < 12; i += 1) {
    const v = sign16(src[i * 2], src[i * 2 + 1]);
    if (v === -1) continue; // empty marker (Item_findBlankSlot @0x56e40 scan)
    if (v < 0 || v > ITEM_RECORD_MAX_TYPE) {
      throw new RangeError(`decodeItemSave: itemSlots[${i}] holds 0x${(v & 0xffff).toString(16)} — native records carry u8 item ids 0..${ITEM_RECORD_MAX_TYPE} (Item_insertItem @0x56eb4 and #0xff; EventMgr_increaseItem @0x3afec cmp #0xc7), corrupt record`);
    }
    itemSlots.push(v);
  }
  return { itemSlots, collSwitch: src[0x18] };
}

/**
 * Apply an "ia" item record to a live session state, implementing BOTH native
 * load branches of GameData_LoadGame (0x42350 `cmp r3,#1` on
 * _iNewMenuState: continue → 0x42788 Item_setSaveData, else 0x42358
 * Item_removeAllExceptCollItem; 0x4236c restores _switchColl in BOTH):
 *   applyItemLoad(state, record, { full: true })  — Continue:
 *     `Item_setSaveData 0x57828` (UM_ByteToInt16 → strh per slot) replaces
 *     the live bag WHOLESALE with the saved dense bag and restores
 *     _switchColl from byte 0x18.
 *   applyItemLoad(state, record, { full: false }) — Restart
 *     (_iNewMenuState == 2, GameData_initForRestart 0x4220c /
 *     LoadGame 0x42358): the saved bag is NOT restored at all — native
 *     filters the LIVE RAM bag with `Item_removeAllExceptCollItem 0x57074`
 *     (keep-test `(u16)(type - 0x82) <= 2`), which keeps exactly item types
 *     130/131/132 (the collection rewards) and drops everything else.
 *     _switchColl still carries over from byte 0x18.
 * Decodes through decodeItemSave, so a malformed record THROWS before the
 * live state is mutated (fail closed — a corrupt "ia" can never silently
 * yield an empty bag). Mutates and returns `state`.
 * @param {Record<string, any>} state live session state (mutated)
 * @param {Rop2RecordBytes} record the 25-byte "ia" record
 * @param {object} opts load options
 * @param {boolean} [opts.full] true = wholesale bag replace, false = coll-item keep-filter
 * @returns {Record<string, any>} the same state object
 */
export function applyItemLoad(state, record, { full } = {}) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('applyItemLoad: session state object required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('applyItemLoad: options.full must be an explicit boolean (native GameData_LoadGame @0x42350: _iNewMenuState==1 → Item_setSaveData, else → Item_removeAllExceptCollItem)');
  }
  const loaded = decodeItemSave(record); // validate FIRST: throws before any mutation
  if (full) {
    state.itemSlots = [...loaded.itemSlots]; // Item_setSaveData @0x57828: wholesale replace
  } else {
    const live = Array.isArray(state.itemSlots) ? state.itemSlots : [];
    state.itemSlots = live.filter((t) => Number.isInteger(t) && isCollItem(t)); // @0x57074 keep-test, u8 domain
    // ROP2-B18: the non-full keep-filter starts a new run — the abandoned
    // run's web-only queue dies here instead of delivering into freed slots.
    clearPendingBagPickupsIfPresent(state);
  }
  state.collSwitch = loaded.collSwitch; // @0x4236c strb r2,[_switchColl] (ia[0x18]) — both branches
  return state;
}

/* ------------------------------------------------ "sob" option file codec -- */

/**
 * Serialise the 12-byte "sob" record (OptMenu_saveFile 0x46690): seven
 * option bytes, the 4-byte/30-ending _switchEnd bank, then _iDidAgreeSmsCnt.
 * Fails closed on the CURRENT RoP1-shaped profile (5 options / 3-byte bank)
 * — the wiring job widens the pack-2 envelope to the RoP2 layout
  * (registry `endings { bankBytes: 4, maxId: 29 }`).
 * @param {Rop2OptionProfile} profile profile ({ options[7], endings[4], smsAgreeCount })
 * @returns {Uint8Array} the 12-byte "sob" record
 */
export function encodeOptionSave(profile) {
  if (profile === null || typeof profile !== 'object') {
    throw new TypeError('encodeOptionSave: profile object required');
  }
  const { options, endings } = profile;
  if (!Array.isArray(options) || options.length !== 7) {
    throw new RangeError(`encodeOptionSave: RoP2 "sob" persists SEVEN option bytes (OptMenu_saveFile @0x466b0 loop cmp r3,#7), got ${Array.isArray(options) ? options.length : typeof options} — widen the pack-2 profile options layout (spec-port/saveload.md Step 1/4)`);
  }
  if (!Array.isArray(endings) || endings.length !== 4) {
    throw new RangeError(`encodeOptionSave: RoP2 _switchEnd is the 4-byte/30-ending bank (@0x466cc memcpy 4), got ${Array.isArray(endings) ? endings.length : typeof endings}`);
  }
  const bytes = new Uint8Array(OPTION_SAVE_BYTES);
  for (const field of OPTION_SAVE_FIELDS) writeField(bytes, field, (/** @type {any} */ (profile))[field.name]);
  return bytes;
}

/** Deserialize the 12-byte "sob" record → { options[7], endings[4], smsAgreeCount }.
 * @param {Rop2RecordBytes} bytes the 12-byte "sob" record
 * @returns {Rop2OptionProfile} decoded profile fields
 */
export function decodeOptionSave(bytes) {
  const src = asRecordBytes(bytes, OPTION_SAVE_BYTES, 'decodeOptionSave');
  /** @type {any} */
  const out = {};
  for (const field of OPTION_SAVE_FIELDS) out[field.name] = readField(src, field);
  return out;
}

/**
 * Defaults the native seeds when "sob" is ABSENT (GameData_SaveEndSwitch
 * 0x416a8..0x41710 / OptMenu_setFirst): opt0 = 1 in on/off mode else 3
 * (volume mode, _isSndVolOnOffMode), opt1 = opt2 = 1, opt3 = 4 (speed),
 * opt4 = 0, opt5 = 1, opt6 = 0, ending bank cleared, sms consent 0.
 * @param {boolean} [isSndVolOnOffMode] volume on/off-mode flag
 * @returns {Rop2OptionProfile} seeded default profile
 */
export function defaultOptionSave(isSndVolOnOffMode = false) {
  return {
    options: [isSndVolOnOffMode ? 1 : 3, 1, 1, 4, 0, 1, 0],
    endings: [0, 0, 0, 0],
    smsAgreeCount: 0,
  };
}
