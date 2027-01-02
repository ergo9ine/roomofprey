// @ts-check
/* RoP3 NATIVE SAVE RECORDS — pure serialize/deserialize codec (game pack 3).
 *
 * Single source of truth for the THREE persistent records `guest3.arm32` owns,
 * byte-verified against the writers `GameData_saveKGameData @0x4e714`,
 * `GameData_saveDGameData @0x4e39c` (call site 0x4e348 region) and
 * `GameData_saveItemData @0x4e34c`, and cross-checked against the readers
 * `GameData_loadDataType @0x4e920` (mode table @0x4e940: 0/3 = NEW,
 * 1 = LOAD-CONTINUE @0x4e96c, 2 = RESTART-KEEP-META @0x4e950),
 * `loadKGameData @0x4dcb8`, `loadDGameData(1) @0x4dea0`, `loadItemData
 * @0x4dc50` and `GameData_isLoadGDExist @0x4d53c`:
 *
 *   "kg_h" @0x9fed0   0xCA  = 202 B   persistent meta bank (endings 30,
 *                                    missions, clearCnt/saveCnt/invenCnt/
 *                                    timeLCnt, comp %, play/rank time, the
 *                                    keyword/profile/select/listUpChar/
 *                                    showChar/miniMap banks)
 *   "dg_u" @0x9fed8   0x44B = 1099 B  the per-run record (map, timers, tick
 *                                    alarm, ALL run switch banks, timeline)
 *   "it_e" @0x9fee0   0x20  = 32 B    the 16×s16 item bag (u8 item types,
 *                                    0x00TT; -1 empty) — NO trailing coll
 *                                    byte (RoP3 has no _switchColl in the
 *                                    item record; see ITEM_SAVE_FIELDS cite)
 *
 * DES NOTE (identical disposition to RoP2): on the device every record is
 * `MX_desEncrypt` (@0x280dc site @0x4e368/@0x4e68c/@0x4e8a8) before
 * `MX_sdSaveData` and decrypted after `MX_sdLoadData` (@0x4dc88 read path).
 * That is DEVICE TRANSPORT, not record FORMAT: the browser port owns its own
 * storage, so this codec serialises the PLAINTEXT layout and never encrypts.
 *
 * PURE: no DOM, no storage, no fs. The host adapters (`src/ui/rop3/saves.js`)
 * are the only storage touchpoint; nothing here reads or writes any of it.
 *
 * MALFORMED RECORDS FAIL CLOSED: `decode*` throws on any byte form the native
 * writers can never produce. A load can therefore never silently install an
 * empty bag or a zeroed ending bank.
 */

import { applyRoP3Patch } from './patches/policy.js';

/* ------------------------------------------------------------------ sizes -- */

/* Native SD record names (raw bytes @0x9fed0 'kg_h', @0x9fed8 'dg_u',
 *  @0x9fee0 'it_e'; GameData_saveKGameData @0x4e8b0 / saveDGameData
 *  GameData_saveItemData @0x4e34c each pass their literal through the GOT
 *  anchor (`lit 0xffff95d0 -> "kg_h"` at @0x4e8b0). */
export const RECORD_NAMES = Object.freeze({ kg: 'kg_h', dg: 'dg_u', it: 'it_e' });

/* "kg_h": memset(r,0,#0xca) @0x4e724, MX_sdSaveData(...,#0xca) @0x4e8b8. */
export const PROFILE_SAVE_BYTES = 0xca; // 202
/* "dg_u": `mov r3,#0x440; add r6,r3,#0xb` @0x4e3a8, save length #0x44b. */
export const RUN_SAVE_BYTES = 0x44b; // 1099
/* "it_e": GameData_saveItemData `mov r1,#0x20` @0x4e368; the
 *  Item_getSaveData walk @0x6a160 loops 16 ldrsh+UM_Int16ToByte pairs and
 *  returns r5+0x20 (@0x6a19c) — 16 s16 slots, EXACTLY 32 bytes, no tail byte. */
export const ITEM_SAVE_BYTES = 0x20; // 32

/* "kg_h" ending bank: 4 bytes / 30 endings, LSB-first (registry ROP3_PACK.
 *  endings { count: 30, bankBytes: 4, maxId: 29 }; setSwitchEndOn guard
 *  `cmp r0,#0x1d; bls` @0x4f45c). */
export const ENDING_BANK_BYTES = 4;
export const ENDING_COUNT = 30;

/* --------------------------------------------------- "kg_h" field table --- */

/**
 * The 202-byte persistent record, contiguous and gap-free (0x00..0xC9).
 * Field names match the port state (`src/game/rop3/state3.js` +
 * `src/resources/rop3/catalogs3.js createRoP3ContentState`): endSwitchBytes,
 * missionSwitchBytes, profileSwitchBytes, keywordSwitchBytes,
 * selectSwitchBytes, listUpCharBytes, showCharBytes, miniMapBytes, clearCnt.
 * Banks are carried RAW (u8 arrays exactly as the native memcpy moves them —
 * the port's 2-bit MSB-first / 1-bit LSB-first accessors in state3.js
 * produce byte-identical packing, so the codec never repacks bits).
 */
export const PROFILE_SAVE_FIELDS = Object.freeze([
  {
    name: 'clearCnt', offset: 0x00, width: 1, kind: 'u8',
    session: 'profile.clearCnt (catalogs3 createRoP3ContentState)',
    cite: 'GameData_saveKGameData @0x4e73c strb r0,[sp,#4] (bl getClearCnt @0x4d484) / loadKGameData @0x4dcb8',
  },
  {
    name: 'saveCnt', offset: 0x01, width: 1, kind: 'u8',
    session: 'profile.saveCnt (_iSaveCnt; incSaveCnt caps 0x1D, mission 6 at 0x1E @0x4f0fc)',
    cite: 'GameData_saveKGameData @0x4e740-adjacent strb / GameData_incSaveCnt @0x4f0fc',
  },
  {
    name: 'invenCnt', offset: 0x02, width: 1, kind: 'u8',
    session: 'profile.invenCnt (_iInvenCnt: inventory-collection counter)',
    cite: 'GameData_saveKGameData record+0x02 strb / loadKGameData @0x4dcb8',
  },
  {
    name: 'timeLCnt', offset: 0x03, width: 1, kind: 'u8',
    session: 'profile.timeLCnt (_iTimeLCnt: timeline-collection counter)',
    cite: 'GameData_saveKGameData record+0x03 strb (ldrb [r1,#3] pattern @0x4e444 mirror) / loadKGameData @0x4dcb8',
  },
  {
    name: 'compPercent', offset: 0x04, width: 1, kind: 'u8',
    session: 'profile.compPercent (_iCompPercent; CollMain_checkCompPercent runs immediately BEFORE the native write — the wiring job recomputes, the codec is pure)',
    cite: 'GameData_saveKGameData record+0x04 strb / loadKGameData @0x4dcb8',
  },
  {
    name: 'rankFlag', offset: 0x05, width: 1, kind: 'u8',
    session: 'profile.rankFlag (GameFrame+0x4a == 1 — rank-clock armed)',
    cite: 'GameData_saveKGameData @0x4dd44-mirror bl 0x4fc84(GameFrame_get)/cmp #1/strb [r0,#0x4a] read side; record+0x05',
  },
  {
    name: 'rankFrameTimeMs', offset: 0x06, width: 8, kind: 'i64le', signed: true,
    session: 'profile.rankFrameTimeMs (GameFrame+0x50 s64 — recorded rank time)',
    cite: 'GameData_saveKGameData @0x4e864 ldrd [frame+0x50] / bl 0x4f7c4 / @0x4e874 strd back + UM_Int64ToByte @0x8f4f8 record+0x06',
  },
  {
    name: 'endSwitchBytes', offset: 0x0E, width: 4, kind: 'bytes',
    session: 'profile.endSwitchBytes (_switchEnd @0xb2f28 — THE 30-ending bit bank)',
    cite: 'GameData_saveKGameData @0x4e7b4 GOT->0xb2f28 _switchEnd, record+0x0E..0x11 (two u16 halves) / loadKGameData restore',
  },
  {
    name: 'missionSwitchBytes', offset: 0x12, width: 3, kind: 'bytes',
    session: 'profile.missionSwitchBytes (_switchMission @0xb331c, 1-bit, ids 0..19 guarded <=0x13)',
    cite: 'GameData_saveKGameData @0x4e7b4 GOT->0xb331c _switchMission; record+0x12..0x13 u16 + 0x14 u8',
  },
  {
    name: 'listUpCharBytes', offset: 0x15, width: 4, kind: 'bytes',
    session: 'profile.listUpCharBytes (_switchListUpChar, 2-bit)',
    cite: 'GameData_saveKGameData record+0x15..0x18 / loadKGameData @0x4dcb8',
  },
  {
    name: 'profileSwitchBytes', offset: 0x19, width: 0x1a, kind: 'bytes',
    session: 'game.profileSwitchBytes (_switchProfile @0xb3296, 2-bit MSB-first, 104 rows)',
    cite: 'GameData_saveKGameData record+0x19..0x32 (0x1a B) / loadKGameData @0x4dcb8',
  },
  {
    name: 'selectSwitchBytes', offset: 0x33, width: 0x47, kind: 'bytes',
    session: 'game.selectSwitchBytes (_switchSelect @0xb2fa0, 2-bit, 284 ids)',
    cite: 'GameData_saveKGameData @0x4e80c GOT _switchSelect; mov r2,#0x47; add r0,r5,#0x33',
  },
  {
    name: 'keywordSwitchBytes', offset: 0x7A, width: 0x35, kind: 'bytes',
    session: 'game.keywordSwitchBytes (_switchKeyword @0xb2d4c, 2-bit, 212 ids)',
    cite: 'GameData_saveKGameData record+0x7a..0xae (0x35 B) / loadKGameData @0x4dcb8',
  },
  {
    name: 'showCharBytes', offset: 0xAF, width: 4, kind: 'bytes',
    session: 'game.showCharBytes (_switchShowChar)',
    cite: 'GameData_saveKGameData record+0xaf..0xb2',
  },
  {
    name: 'miniMapBytes', offset: 0xB3, width: 6, kind: 'bytes',
    session: 'game.miniMapBytes (_switchMiniMap)',
    cite: 'GameData_saveKGameData record+0xb3..0xb8',
  },
  {
    name: 'playTimeMs', offset: 0xB9, width: 8, kind: 'i64le', signed: true,
    session: 'profile.playTimeMs (_lPlayTime after GameFrame_PlaytimeForRank — the native folds the clamped value BACK into _lPlayTime; VM-owner side effect, not this codec)',
    cite: 'GameData_saveKGameData @0x4e85c-0x4e874 (bl 0x4f7c4, strd [frame+0x50]) + UM_Int64ToByte @0x8f4f8 record+0xb9',
  },
  {
    name: 'rankTimeMs', offset: 0xC1, width: 8, kind: 'i64le', signed: true,
    session: 'profile.rankTimeMs (_lRankTime @ record+0xC1; when clearCnt === 1 the native writes the FRAME rank slot instead — encodeProfileSave replicates @0x4e87c-0x4e8a4)',
    cite: 'GameData_saveKGameData @0x4e87c bl GameData_getClearCnt @0x4d484 / cmp #1 -> 0x4e8cc ldrd frame -> strd _lRankTime, else 0x4e898 ldrd _lRankTime; @0x4e8a0 UM_Int64ToByte record+0xc1',
  },
  {
    name: 'padC9', offset: 0xC9, width: 1, kind: 'u8',
    session: '(none — native pad; memset 0xca base @0x4e724)',
    cite: 'GameData_saveKGameData memset #0xca covers 0x00..0xC9; nothing stored at 0xC9',
  },
]);

/* ---------------------------------------------------- "dg_u" field table -- */

/*
 * The 1099-byte per-run record, contiguous and gap-free (0x000..0x44A).
 * Session paths match the RoP3 port state (`src/game/rop3/state3.js` field
 * names + GameFrame timer shape). `kind: 's16le'` is the tick-time word
 * (RoP3 stores `_iTimerTickTime` as a full s16 — @0x4e518 `mov r2,#0x1b;
 * bl UM_Int16ToByte` — RoP2 had an s8).
 */
export const RUN_SAVE_FIELDS = Object.freeze([
  {
    name: 'timerVisible', offset: 0x000, width: 1, kind: 'u8',
    session: 'game.frameFlags.timerVisible (GameFrame+0x29 != 0)',
    cite: 'GameData_saveDGameData record+0x00 (strb of !=0 test) @0x4e3a8-0x4e694 / loadDGameData @0x4dea0',
  },
  {
    name: 'rTimerVisible', offset: 0x001, width: 1, kind: 'u8',
    session: 'game.frameFlags.rTimerVisible (GameFrame+0x58 != 0)',
    cite: 'GameData_saveDGameData record+0x01 / loadDGameData @0x4dea0',
  },
  {
    name: 'chapterTimerOn', offset: 0x002, width: 1, kind: 'u8',
    session: 'game.frameFlags.chapterTimerOn (GameFrame+0x49 != 0)',
    cite: 'GameData_saveDGameData record+0x02 / loadDGameData @0x4dea0',
  },
  {
    name: 'timerLimitMs', offset: 0x003, width: 8, kind: 'i64le', signed: true,
    session: 'game.timer2.limitMs (= GameFrame_getTimerLimit @0x50040; load arms PAUSED, VM-owner job)',
    cite: 'GameData_saveDGameData @0x4e410 bl GameFrame_getTimerLimit + @0x4e418 mov r3,#3; bl UM_Int64ToByte @0x8f4f8 record+0x03',
  },
  {
    name: 'rTimerLimitMs', offset: 0x00B, width: 8, kind: 'i64le', signed: true,
    session: 'game.rTimer.limitMs (= GameFrame_getRTimerLimit @0x4fdb0)',
    cite: 'GameData_saveDGameData @0x4e420 bl GameFrame_getRTimerLimit + @0x4e428 mov r3,#0xb; bl 0x8f4f8',
  },
  {
    name: 'analogKey0', offset: 0x013, width: 4, kind: 'bytes',
    session: 'game.analogKey0 (the ANALOG lock combination — RoP3 persists ONLY the analog key, four s8 bytes; RoP2 also persisted digitKey0, RoP3 dg_u has no digit-key range)',
    cite: 'GameData_saveDGameData record+0x13..0x16 (_iAnalogKey[0..3]) / loadDGameData @0x4dea0',
  },
  {
    name: 'isMiniMapOn', offset: 0x017, width: 1, kind: 'u8',
    session: 'game.isMiniMapOn (_isMipimapOn [sic native typo], op22)',
    cite: 'GameData_saveDGameData record+0x17 strb of !=0 / loadDGameData @0x4dea0',
  },
  {
    name: 'mapId', offset: 0x018, width: 1, kind: 'u8',
    session: 'mapId (low byte of _curMapNum; enterMap target)',
    cite: 'GameData_saveDGameData @0x4e454 ldrh [_curMapNum] -> @0x4e4b4 strb [sp,#0x24] (record+0x18) / loadDGameData @0x4dea0',
  },
  {
    name: 'miniMapIdx', offset: 0x019, width: 1, kind: 'u8',
    session: 'game.miniMapIdx (_iMiniMapIdx @0xbe365: the RAW SCR[5] byte Map_eventSceneInfo @0x72308 stamps on every map load; 255 = the signed -1 sentinel)',
    cite: 'GameData_saveDGameData @0x4e464 ldrb [_iMiniMapIdx] -> @0x4e4b8 strb [sp,#0x25] (record+0x19) / loadDGameData @0x4df80 ldrb [sp,#0x1d] -> @0x4dfac strb',
  },
  {
    name: 'heroChar', offset: 0x01A, width: 1, kind: 'u8',
    session: 'game.heroChar (_iCurPlayerIdx; initUseData re-homes the actor on it)',
    cite: 'GameData_saveDGameData record+0x1a strb / loadDGameData @0x4dea0',
  },
  {
    name: 'tickTime', offset: 0x01B, width: 2, kind: 's16le', signed: true,
    session: 'game.tickTimeS (_iTimerTickTime, s16 SECONDS; -1 = disarmed — RoP3 widened from RoP2 s8)',
    cite: 'GameData_saveDGameData record+0x1b..0x1c s16 (UM_Int16ToByte @0x8f5f8 via `mov r2,#0x1b` @0x4e49c) / loadDGameData',
  },
  {
    name: 'tickEvtNum', offset: 0x01D, width: 1, kind: 's8',
    session: 'game.tickEvtNum (_iTimerTickEvtNum; -1 disarmed stores 0xFF and decodes back to -1, exactly like RoP2 @0x41a0c)',
    cite: 'GameData_saveDGameData @0x4e4a4 strb record+0x1d area / loadDGameData @0x4dea0',
  },
  {
    name: 'timeCharCurIdx', offset: 0x01E, width: 1, kind: 'u8',
    session: 'profile.timelineCursorCol (_iTimeCharCurIdx)',
    cite: 'GameData_saveDGameData @0x4e4ac/0x4e4b0 strb pair record+0x1e/0x1f / loadDGameData',
  },
  {
    name: 'timeTimeCurIdx', offset: 0x01F, width: 1, kind: 'u8',
    session: 'profile.timelineCursorSlot (_iTimeTimeCurIdx)',
    cite: 'GameData_saveDGameData record+0x1f / loadDGameData @0x4dea0',
  },
  {
    name: 'goalIdx', offset: 0x020, width: 1, kind: 's8',
    session: 'profile.goalIdx (_iGoalIdx; -1 new-game sentinel stores 0xFF and decodes back to -1)',
    cite: 'GameData_saveDGameData record+0x20 / loadDGameData @0x4dea0 (MiniMap_setGoalIdx stores the raw byte @0x86524)',
  },
  {
    name: 'charHp', offset: 0x021, width: 5, kind: 'bytes',
    session: 'game.charHp (_iCharHp @0xbcad4, 5 u8 rows, clamped [0,50] by op98)',
    cite: 'GameData_saveDGameData @0x4e4d8 add r0,r5,#0x21; mov r2,#5 memcpy-ish / loadDGameData @0x4dea0',
  },
  {
    name: 'switchCharBytes', offset: 0x026, width: 4, kind: 'bytes',
    session: 'game.swCharBytes (_switchChar, 2-bit MSB-first, 16 rows)',
    cite: 'GameData_saveDGameData record+0x26..0x29 (two u16s; strb r3,[sp,#0x26]/0x27 + strb [sp,#0x28]/0x29 pattern @0x4e4ac+) / loadDGameData',
  },
  {
    name: 'passCharBytes', offset: 0x02A, width: 4, kind: 'bytes',
    session: 'game.passCharBytes (_switchPassCharIdx, 2-bit)',
    cite: 'GameData_saveDGameData record+0x2a..0x2d (two u16s) / loadDGameData @0x4dea0',
  },
  {
    name: 'swEventBytes', offset: 0x02E, width: 0x5e, kind: 'bytes',
    session: 'game.swEventBytes (_switchEvent @0xb2f2c, 1-bit, 752 ids; the chapter-timer gameover bit 0x2C LIVES HERE — timer death survives a reload)',
    cite: 'GameData_saveDGameData @0x4e51c add r0,r5,#0x2e; @0x4e544 mov r2,#0x5e; GOT[0xc3c]->0xb2f2c memcpy / loadDGameData @0x4dea0',
  },
  {
    name: 'swSituBytes', offset: 0x08C, width: 8, kind: 'bytes',
    session: 'game.swSituBytes (_switchSitu, 1-bit, 64 ids — two u32s)',
    cite: 'GameData_saveDGameData record+0x8c..0x93 / loadDGameData @0x4dea0',
  },
  {
    name: 'eachMapSituBytes', offset: 0x094, width: 7, kind: 'bytes',
    session: 'game.eachMapSituBytes (_switchEachMapSitu — u32 + u16 + u8)',
    cite: 'GameData_saveDGameData record+0x94..0x9a / loadDGameData @0x4dea0',
  },
  {
    name: 'norObjBytes', offset: 0x09B, width: 0x114, kind: 'bytes',
    session: 'game.norObjBytes (_switchNorObj)',
    cite: 'GameData_saveDGameData @0x4e560 add r0,r5,#0x9b; @0x4e57c mov r2,#0x114 memcpy / loadDGameData @0x4dea0',
  },
  {
    name: 'doorBytes', offset: 0x1AF, width: 0x45, kind: 'bytes',
    session: 'game.doorBytes (_switchDoor — live door containers are REBUILT from it on entry, RUN_SAVE_NOT_PERSISTED)',
    cite: 'GameData_saveDGameData record+0x1af..0x1f3 (0x45) / loadDGameData @0x4dea0',
  },
  {
    name: 'doorExistBytes', offset: 0x1F4, width: 0x45, kind: 'bytes',
    session: 'game.doorExistBytes (_switchDoorExist)',
    cite: 'GameData_saveDGameData record+0x1f4..0x238 (0x45) / loadDGameData @0x4dea0',
  },
  {
    name: 'topObjBytes', offset: 0x239, width: 0x45, kind: 'bytes',
    session: 'game.topObjBytes (_switchTopObj)',
    cite: 'GameData_saveDGameData record+0x239..0x27d (0x45) / loadDGameData @0x4dea0',
  },
  {
    name: 'topObjMotBytes', offset: 0x27E, width: 0x8a, kind: 'bytes',
    session: 'game.topObjMotBytes (_switchTopObjMot)',
    cite: 'GameData_saveDGameData record+0x27e..0x307 (0x8a) / loadDGameData @0x4dea0',
  },
  {
    name: 'parObjBytes', offset: 0x308, width: 0x23, kind: 'bytes',
    session: 'game.parObjBytes (_switchParObj — native copies 2 ldm/stm blocks + u16 + u8)',
    cite: 'GameData_saveDGameData record+0x308..0x32a (0x23) / loadDGameData @0x4dea0',
  },
  {
    name: 'zoneObjBytes', offset: 0x32B, width: 0x98, kind: 'bytes',
    session: 'game.zoneObjBytes (_switchZoneObj)',
    cite: 'GameData_saveDGameData record+0x32b..0x3c2 (0x98) / loadDGameData @0x4dea0',
  },
  {
    name: 'timelineBytes', offset: 0x3C3, width: 0x84, kind: 'bytes', allowMinusOne: true,
    session: 'profile.timelineBank (_iTimeLData @0xbccc8, 132 B; EMPTY CELLS ARE 0xFF, the createRoP3ContentState seed fills 0xFF)',
    cite: 'GameData_saveDGameData record+0x3c3..0x446 (0x84) / loadDGameData @0x4dea0',
  },
  {
    name: 'timelineCharBytes', offset: 0x447, width: 4, kind: 'bytes',
    session: 'profile.timelineSwitchBytes (_switchTimeLineChar @0xb3324)',
    cite: 'GameData_saveDGameData record+0x447..0x44a; total 0x44b = exact write length @0x4e688 / loadDGameData @0x4dea0',
  },
]);

/** "kg_h": name -> descriptor. */
export const PROFILE_SAVE_FIELD_BY_NAME = Object.freeze(
  Object.fromEntries(PROFILE_SAVE_FIELDS.map(/** @param {any} f */ (f) => [f.name, f])),
);
/** "dg_u": name -> descriptor. */
export const RUN_SAVE_FIELD_BY_NAME = Object.freeze(
  Object.fromEntries(RUN_SAVE_FIELDS.map(/** @param {any} f */ (f) => [f.name, f])),
);

/* ------------------------------------------- checkpoint lanes (D1-D9) ------- */

/** Pack-3 VM checkpoint identity (the `roomofprey3-checkpoint-v1` envelope tag
 *  in `ROP3_PACK.storage` is the host envelope; these are the VM payload). */
export const ROP3_CHECKPOINT_KIND = 'room-checkpoint-rop3';
export const ROP3_CHECKPOINT_VERSION = 1;

/**
 * Every lane the pack-3 checkpoint carries: the 18 `kg_h` fields + the 30
 * `dg_u` fields + the `it_e` bag lane (the pack-4 `ROP4_SAVED_LANES` model).
 * DERIVED from the codec tables above (the single layout authority — names,
 * widths, record + offset are never re-typed), consumed by the checkpoint
 * seam (`src/game/rop3/checkpoint3.js`), by the kg_h host seam
 * (`src/ui/rop3/saves.js`), and by the seam-key symmetry test. `padC9` is a
 * lane: the native memset covers it and the codec round-trips it.
 */
export const ROP3_SAVED_LANES = Object.freeze([
  ...PROFILE_SAVE_FIELDS.map(/** @param {any} f */ (f) => Object.freeze({ name: f.name, record: RECORD_NAMES.kg, offset: f.offset, width: f.width, kind: f.kind })),
  ...RUN_SAVE_FIELDS.map(/** @param {any} f */ (f) => Object.freeze({ name: f.name, record: RECORD_NAMES.dg, offset: f.offset, width: f.width, kind: f.kind })),
  Object.freeze({ name: 'itemSlots', record: RECORD_NAMES.it, offset: 0x00, width: ITEM_SAVE_BYTES, kind: 's16bag', slots: 16 }),
]);

/** Lane count: 18 kg_h + 30 dg_u + 1 it_e. */
export const ROP3_SAVED_LANE_COUNT = ROP3_SAVED_LANES.length;

/** Lane name -> lane descriptor. */
export const ROP3_SAVED_LANE_BY_NAME = Object.freeze(
  Object.fromEntries(ROP3_SAVED_LANES.map(/** @param {any} lane */ (lane) => [lane.name, lane])),
);

/** Lane names carried in a record (`kg_h`, `dg_u`, or `it_e`).  @param {any} record*/
export function rop3LaneNamesForRecord(record) {
  return ROP3_SAVED_LANES.filter(/** @param {any} lane */ (lane) => lane.record === record).map(/** @param {any} lane */ (lane) => lane.name);
}

/*
 * Serialise a checkpoint-lanes object into the THREE native byte records
 * (`GameData_saveKGameData @0x4e714` + `saveDGameData @0x4e39c` +
 * `saveItemData @0x4e34c` plaintext layouts). The codec tables stay the layout
 * authority: each record encodes exactly its own lanes. Used by the prove
 * twin (native bytes at native offsets) and, after integration, by the host
 * save path. Unknown keys on the input are ignored; missing lanes encode at
 * the codec defaults (u8/s8/i64 zero, banks zero-filled) except the s16
 * `tickTime`, which has no codec default and still throws when absent —
 * exactly like `encodeRunSave`.
 */
/**
 * @param {any} lanes
 */
export function encodeRoP3CheckpointLanes(lanes) {
  if (lanes === null || typeof lanes !== 'object') {
    throw new TypeError('encodeRoP3CheckpointLanes: checkpoint-lanes object required');
  }
  /** @type {Record<string, any>} */ const profile = {};
  for (const name of rop3LaneNamesForRecord(RECORD_NAMES.kg)) {
    if (lanes[name] !== undefined) profile[name] = lanes[name];
  }
  /** @type {Record<string, any>} */ const run = {};
  for (const name of rop3LaneNamesForRecord(RECORD_NAMES.dg)) {
    if (lanes[name] !== undefined) run[name] = lanes[name];
  }
  return {
    kg: encodeProfileSave(profile),
    dg: encodeRunSave(run),
    it: encodeItemSave({ itemSlots: lanes.itemSlots ?? [] }),
  };
}

/**
 * Deserialise the THREE native byte records into a checkpoint-lanes object
 * (the inverse of `encodeRoP3CheckpointLanes`; fail-closed on any malformed
 * record exactly like the `decode*` trio). Lane names are the checkpoint wire
 * keys, so the result feeds `importRoP3Checkpoint` directly.
 
 * @param {any} records
 */
export function decodeRoP3CheckpointLanes(records) {
  if (records === null || typeof records !== 'object') {
    throw new TypeError('decodeRoP3CheckpointLanes: { kg, dg, it } records object required');
  }
  return {
    ...decodeProfileSave(records.kg),
    ...decodeRunSave(records.dg),
    ...decodeItemSave(records.it),
  };
}

/* ------------------------------------------------- "it_e" item record ----- */

/*
 * NATIVE ITEM-TYPE RECORD CONVENTION (settled from RoP3's own binary, NOT
 * assumed from RoP2): the 16 bag slots hold the item type as a ZERO-EXTENDED
 * u8 — value `0x00TT` — and -1 (0xFFFF) marks an empty slot.
 * Proof: `Item_insertItem @0x69510` does `and r4, r4, #0xff` @0x6953c BEFORE
 * the `strh r4, [r3, r2]` @0x69548, so every non-empty RAM slot holds
 * 0..255; `Item_getSaveData @0x6a160` copies the RAM bag verbatim (`ldrsh`
 * @0x6a180 + UM_Int16ToByte @0x8f5f8, 16 iterations `cmp r4,#0x20` @0x6a194)
 * and `Item_setSaveData @0x6a10c` restores it verbatim (UM_ByteToInt16
 * @0x8f5dc + `strh` @0x6a140), so the record carries exactly those bytes.
 * The live VM bag holds the SAME u8 value: vm-rop3.js op37/op38 push `u8(op)` and
 * items3.js insertItemRoP3 `type & 0xff` (cond 5 haveItem, cond 12 useItemIdEq and
 * op36 compare the u8). So the codec does not convert — the record IS the bag (the
 * RoP2 [round-2 item 8] rule, src/game/rop2/saves.js:717): decode returns the u8
 * type; encode still folds a legacy s8 id (-128..-2) with `& 0xff`.
 *
 * Unlike RoP2's "ia" (12 s16 + `_switchColl` byte at 0x18), RoP3's "it_e"
 * has SIXTEEN slots and NO coll byte: the record is 0x20 = 16×2 exactly, and
 * the getSaveData loop emits no trailing `strb` (returns `r5 + 0x20` @0x6a19c).
 */
export const ITEM_SAVE_FIELDS = Object.freeze([
  {
    name: 'itemSlots', offset: 0x00, width: 32, slots: 16, signed: true, kind: 's16bag',
    session: 'game.itemSlots (dense; trailing record slots -1; item TYPES keep the native u8 record convention, see ITEM_RECORD_MAX_TYPE)',
    cite: 'Item_getSaveData @0x6a160-0x6a1a0 (ldrsh/0x8f5f8, add r4,#2, cmp r4,#0x20) + Item_setSaveData @0x6a10c-0x6a154 mirror; 16 slots; GameData_saveItemData @0x4e34c `mov r1,#0x20`',
  },
]);

/** Legal non-empty item-id domain: the d/DI_02 catalog is 174 rows
 *  (ROP3_EXPECTED_ROWS[2] === 174 in src/resources/rop3/catalogs3.js) and
 *  every producer (op37/op38, merge result rows, disasm rows) draws ids from
 *  it, so the record NEVER legitimately holds TT > 173. */
export const ITEM_RECORD_MAX_TYPE = 173;

/* The collection-reward types Item_removeAllExceptCollItem @0x69680 keeps: 166..169.
 *  Per slot 15..0: `ldrh r3,[bag]` @0x696b8, `sub r3,r3,#0xa6` @0x696c0, `lsl
 *  r3,r3,#0x10` @0x696c4, `cmp r3,#0x30000` @0x696c8, `bls keep` @0x696cc — i.e.
 *  `(u16)(type - 0xA6) <= 3`; every other slot goes through Item_removeItem @0x695dc
 *  (compact-toward-front shift, -1 tail), so the survivors keep their order. Unicorn:
 *  [a5,a6,a9,aa,05,a7,a8] -> [a6,a9,a7,a8]; a0..af -> [a6,a7,a8,a9]. 169 is the
 *  compMission reward (CollMain_Proc @0x8dbe8 mov r0,#0xa9). Callers: initItemData
 *  @0x4d5a4 only, i.e. loadDataType modes 0/3 (@0x4e9a0) and 2 (@0x4e95c). RoP2's
 *  test was `sub #0x82` (130..132). */
export const COLL_ITEM_MIN = 0xa6;
export const COLL_ITEM_MAX = 0xa9;

/* The native keep-test of Item_removeAllExceptCollItem @0x69680, port space. */
/**
 * @param {any} type
 */
export const isCollItemRop3 = (type) => ((((type & 0xff) - COLL_ITEM_MIN) >>> 0) & 0xffff) <= (COLL_ITEM_MAX - COLL_ITEM_MIN);

/* ------------------------------------------------------- byte helpers ----- */

/**
 * @param {any} value
 * @param {any} size
 * @param {any} label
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
 * @param {any} value
 * @param {any} name
 * @param {any} dflt
 */
function requireS8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new RangeError(`encode: ${name} must be an s8 -128..127, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value
 * @param {any} name
 * @param {any} dflt
 */
function requireU8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`encode: ${name} must be a u8 0..255, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value
 * @param {any} name
 */
function requireS16(value, name) {
  if (!Number.isInteger(value) || value < -32768 || value > 32767) {
    throw new RangeError(`encode: ${name} must be an s16 -32768..32767, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} lo
 * @param {any} hi
 */
const sign16 = (lo, hi) => {
  const u = lo | (hi << 8);
  return u > 32767 ? u - 65536 : u;
};

/* UM_Int64ToByte @0x8f4f8: base[off+0..3] = lo LE, base[off+4..7] = hi LE. */
/**
 * @param {any} bytes
 * @param {any} field
 * @param {any} value
 */
function writeI64(bytes, field, value) {
  let big;
  if (typeof value === 'bigint') big = value;
  else if (value === undefined || value === null) big = 0n;
  else if (Number.isInteger(value)) big = BigInt(value);
  else throw new TypeError(`encode: ${field.name} must be an integer ms count, got ${String(value)}`);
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
 * @param {any} bytes
 * @param {any} field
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
 * @param {any} bytes
 * @param {any} field
 * @param {any} value
 */
function writeBank(bytes, field, value) {
  if (value === undefined || value === null) return; // native memset already zeroed the buffer
  if (!Array.isArray(value) && !(value instanceof Uint8Array)) {
    throw new TypeError(`encode: ${field.name} must be a byte array, got ${typeof value}`);
  }
  if (value.length > field.width) {
    throw new RangeError(`encode: ${field.name} holds ${value.length} bytes, record field is ${field.width} (offset 0x${field.offset.toString(16)})`);
  }
  for (let i = 0; i < value.length; i += 1) {
    let b = value[i];
    if (b === -1 && field.allowMinusOne) b = 0xff; // -1 sentinel cells (timeline empties / goalIdx)
    if (!Number.isInteger(b) || b < 0 || b > 255) {
      throw new RangeError(`encode: ${field.name}[${i}] must be a u8 (or -1 where allowed), got ${String(value[i])}`);
    }
    bytes[field.offset + i] = b;
  }
}

/**
 * @param {any} bytes
 * @param {any} field
 * @param {any} value
 */
function writeField(bytes, field, value) {
  switch (field.kind) {
    case 'u8': bytes[field.offset] = requireU8(value, field.name); break;
    case 's8': bytes[field.offset] = requireS8(value, field.name) & 0xff; break;
    case 's16le': {
      const v = requireS16(value, field.name);
      const w = v < 0 ? v + 65536 : v;
      bytes[field.offset] = w & 0xff;
      bytes[field.offset + 1] = (w >>> 8) & 0xff;
      break;
    }
    case 'i64le': writeI64(bytes, field, value); break;
    case 'bytes': writeBank(bytes, field, value); break;
    default: throw new Error(`codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}

/**
 * @param {any} bytes
 * @param {any} field
 */
function readField(bytes, field) {
  switch (field.kind) {
    case 'u8': return bytes[field.offset];
    case 's8': return bytes[field.offset] > 127 ? bytes[field.offset] - 256 : bytes[field.offset];
    case 's16le': return sign16(bytes[field.offset], bytes[field.offset + 1]);
    case 'i64le': return readI64(bytes, field);
    case 'bytes': return Array.from(bytes.subarray(field.offset, field.offset + field.width));
    default: throw new Error(`codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}

/** Table self-check: contiguous, gap-free, exact native length.  @param {any} fields @param {any} total @param {any} label*/
function assertTable(fields, total, label) {
  let off = 0;
  for (const f of fields) {
    if (f.offset !== off) throw new Error(`${label}: ${f.name} at 0x${f.offset.toString(16)}, expected 0x${off.toString(16)} (table drift)`);
    off += f.width;
  }
  if (off !== total) throw new Error(`${label}: table covers ${off} bytes, record is ${total}`);
  return true;
}
assertTable(PROFILE_SAVE_FIELDS, PROFILE_SAVE_BYTES, 'kg_h');
assertTable(RUN_SAVE_FIELDS, RUN_SAVE_BYTES, 'dg_u');
assertTable(ITEM_SAVE_FIELDS, ITEM_SAVE_BYTES, 'it_e');

/* ------------------------------------------------------------ "kg_h" ------ */

/* `GameFrame_PlaytimeForRank @0x4f7c4` clamp: literal 0x15752618 @0x4f7fc
 *  (359,999,000 ms = 99:59:59). Also the `_lRankTime` seed of
 *  `GameData_initKGameData` (@0x4d6f8 ldr r8,=0x15752618 / strd @0x4d708). */
export const ROP3_PLAYTIME_CLAMP_MS = 0x15752618;

/* GameFrame_PlaytimeForRank @0x4f7c4 on the s64 pair (r0 lo, r1 hi):
 *  hi > 0 (@0x4f7d0 ble not taken) -> clamp; hi == 0 and lo > clamp unsigned
 *  (@0x4f7f0 cmp / bls) -> clamp; hi < 0 (@0x4f7e8 bne) returns unchanged. */
/**
 * @param {any} ms
 */
export function playtimeForRankRoP3(ms) {
  if (!Number.isSafeInteger(ms)) return ms;
  return ms > ROP3_PLAYTIME_CLAMP_MS ? ROP3_PLAYTIME_CLAMP_MS : ms;
}

/*
 * Serialise the 202-byte persistent record. Native write-side semantics
 * replicated faithfully (`GameData_saveKGameData @0x4e714`):
 *  - record+0xB9 is `GameFrame_PlaytimeForRank(_lPlayTime)` (@0x4e860 r6 =
 *    &_lPlayTime, @0x4e864 ldrd, @0x4e868 bl @0x4f7c4, @0x4e874 strd BACK
 *    into _lPlayTime, @0x4e878 UM_Int64ToByte +0xb9) — the clamp is stored;
 *  - when clearCnt === 1 the CLAMPED PLAYTIME (not the frame rank slot) is
 *    copied into `_lRankTime` and stored at record+0xC1 (@0x4e884 cmp #1 ->
 *    @0x4e8cc `ldrd r0,r1,[r6]` — r6 is still &_lPlayTime — @0x4e8d8 strd
 *    _lRankTime). The RAM fold-back is `foldPlaytimeForSaveRoP3` (callers).
 */
/**
 * @param {any} state
 */
export function encodeProfileSave(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeProfileSave: profile-state object required');
  }
  const bytes = new Uint8Array(PROFILE_SAVE_BYTES);
  const playTime = playtimeForRankRoP3(state.playTimeMs);
  for (const field of PROFILE_SAVE_FIELDS) {
    let value = state[field.name];
    if (field.name === 'playTimeMs') value = playTime; // @0x4e868 clamp stored
    if (field.name === 'rankTimeMs' && requireU8(state.clearCnt, 'clearCnt') === 1) {
      value = playTime; // @0x4e8cc: the clamped _lPlayTime lands in _lRankTime/+0xC1
    }
    writeField(bytes, field, value);
  }
  return bytes;
}

/* The RAM side of `GameData_saveKGameData`: the clamp is folded back into
 *  `_lPlayTime` (@0x4e874 strd [r6]) and, when clearCnt == 1, copied into
 *  `_lRankTime` (@0x4e8d8). Mutates the live game cells (game.playTimeMs /
 *  game.rankTimeMs, clearCnt from game.clearCount). Returns the game. */
/**
 * @param {any} game
 */
export function foldPlaytimeForSaveRoP3(game) {
  if (!game || typeof game !== 'object') return game;
  if (Number.isSafeInteger(game.playTimeMs)) {
    game.playTimeMs = playtimeForRankRoP3(game.playTimeMs);
    if (game.clearCount === 1) game.rankTimeMs = game.playTimeMs;
  }
  return game;
}

/** Deserialize the 202-byte "kg_h" record into the plain profile field set
 *  (round-trip inverse of encodeProfileSave; banks come back at full fixed
 *  width so decode(encode(state)) re-encodes byte-identically). FAILS CLOSED
 *  on a wrong-size buffer. 
 * @param {any} bytes
 */
export function decodeProfileSave(bytes) {
  const src = asRecordBytes(bytes, PROFILE_SAVE_BYTES, 'decodeProfileSave');
  /** @type {Record<string, any>} */ const out = {};
  for (const field of PROFILE_SAVE_FIELDS) out[field.name] = readField(src, field);
  return out;
}

/* ------------------------------------------------------------ "dg_u" ------ */

/* Serialise the 1099-byte per-run record (GameData_saveDGameData @0x4e39c). */
/**
 * @param {any} state
 */
export function encodeRunSave(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeRunSave: run-state object required');
  }
  const bytes = new Uint8Array(RUN_SAVE_BYTES);
  for (const field of RUN_SAVE_FIELDS) writeField(bytes, field, state[field.name]);
  return bytes;
}

/** Deserialize the 1099-byte "dg_u" record. FAILS CLOSED on a wrong-size
 *  buffer; scalars and banks come back exactly as stored. 
 * @param {any} bytes
 */
export function decodeRunSave(bytes) {
  const src = asRecordBytes(bytes, RUN_SAVE_BYTES, 'decodeRunSave');
  /** @type {Record<string, any>} */ const out = {};
  for (const field of RUN_SAVE_FIELDS) out[field.name] = readField(src, field);
  return out;
}

/* ------------------------------------------------- apply semantics -------- */

/*
 * The THREE native load modes (`GameData_loadDataType @0x4e920`, table
 * @0x4e940, probed by `GameData_isLoadGDExist @0x4d53c` — all three records
 * must report size >= 0):
 *  - mode 1 / CONTINUE (`@0x4e96c`): loadKGameData @0x4dcb8,
 *    loadDGameData(1) @0x4dea0, loadItemData @0x4dc50 — EVERY field of every
 *    record is restored (the full path also re-arms timers; enter-map
 *    handoff rebuilds RUN_SAVE_NOT_PERSISTED below).
 *  - mode 2 / RESTART-KEEP-META (`@0x4e950`): loadKGameData @0x4dcb8 FIRST, then
 *    initDGameData @0x4d87c (frame/map/timer re-init), loadItemData @0x4dc50 and the
 *    coll filter initItemData @0x4d5a4 -> Item_removeAllExceptCollItem @0x69680 (keep
 *    EXACTLY the u8 types 166..169), saveItemData, saveDGameData. The run record dg_u
 *    is NOT applied at all — the ENTIRE kg_h persistent record is the carry-over.
 *  - mode 0 / 3 / NEW (`@0x4e980`, and mode 1 with no save @0x4e9b8): TimerInit /
 *    RTimerInit / PlaytimeInit, initDGameData @0x4d87c, initKGameData @0x4d5dc (the
 *    kg_h WIPE), loadItemData @0x4dc50 + initItemData @0x4d5a4 (@0x4e99c/@0x4e9a0:
 *    the STORED bag filtered to 166..169 exactly as in mode 2; no it_e record ->
 *    Item_createItem @0x6943c, an empty bag), then the fresh trio saveDGameData /
 *    saveKGameData / saveItemData (@0x4e9a4-@0x4e9b0). Port: the run driver's
 *    freshRun -> saves.freshRunBag (src/ui/rop3/index.js / saves.js).
 *
 * applyLoad implements the RESTORE side of modes 1 and 2:
 *   applyLoad(game, profile, run, { full: true })   — continue: every field
 *     of BOTH records lands on the live state (profile fields go to
 *     `target.profile`, run fields to `target.game`/`target.profile` per the
 *     field `session` annotations — but the codec itself is name-keyed, the
 *     wiring job passes the two live objects).
 *   applyLoad(game, profile, run, { full: false })  — restart: ONLY the
 *     kg_h fields are restored (the dg_u record is re-initialised by the VM
 *     owner exactly like initDGameData @0x4d87c; NO map, NO timer, NO event
 *     bank from the record).
 * Mutates and returns `{ game, profile }`. Never reads storage; the "it_e"
 * half is applied by applyItemLoad beside this call.
 */
/**
 * @param {any} game
 * @param {any} profile
 * @param {any} record
 * @param {any} arg1
 */
export function applyLoad(game, profile, record, { full } = {}) {
  if (game === null || typeof game !== 'object') throw new TypeError('applyLoad: game state object required');
  if (typeof full !== 'boolean') {
    throw new TypeError('applyLoad: options.full must be an explicit boolean (native GameData_loadDataType table @0x4e940: 1 = continue full restore, 0/2-handled by caller = restart keep-meta)');
  }
  const { profile: decodedProfile, run: decodedRun } = record ?? {};
  const prof = decodeProfileSave(asRecordBytes(decodedProfile, PROFILE_SAVE_BYTES, 'applyLoad kg_h'));
  // kg_h lands in BOTH modes (that is precisely the restart carry-over set):
  for (const field of PROFILE_SAVE_FIELDS) {
    profile[field.name] = prof[field.name];
  }
  if (full) {
    const run = decodeRunSave(asRecordBytes(decodedRun, RUN_SAVE_BYTES, 'applyLoad dg_u'));
    for (const field of RUN_SAVE_FIELDS) {
      game[field.name] = run[field.name];
    }
  }
  return { game, profile };
}

/*
 * Apply an "it_e" item record to the live game state, implementing BOTH
 * native load branches (`GameData_loadDataType` @0x4e950/@0x4e96c):
 *   applyItemLoad(state, record, { full: true })  — CONTINUE: loadItemData
 *     @0x4dc50 = MX_sdLoadData("it_e",buf,0x20) + Item_setSaveData @0x6a10c
 *     (`strh` per slot) replaces the live bag WHOLESALE with the saved bag (u8 types).
 *   applyItemLoad(state, record, { full: false }) — RESTART: the saved bag is
 *     restored (u8 types) and IMMEDIATELY filtered by Item_removeAllExceptCollItem
 *     @0x69680 via @0x4d5a4 — keep-test `(u16)(type - 0xA6) <= 3` — so
 *     exactly the collection rewards 166..169 survive and everything else
 *     is dropped (dense compaction toward the front, @0x695dc shift).
 * Decodes through decodeItemSave FIRST: a malformed record THROWS before the
 * live state is mutated (fail closed — a corrupt "it_e" can never silently
 * yield an empty bag). Mutates and returns `state`.
 */
/**
 * @param {any} state
 * @param {any} record
 * @param {any} arg1
 */
export function applyItemLoad(state, record, { full } = {}) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('applyItemLoad: session state object required');
  }
  if (typeof full !== 'boolean') {
    throw new TypeError('applyItemLoad: options.full must be an explicit boolean (native @0x4e96c continue Item_setSaveData wholesale vs @0x4e950 restart load+filter @0x69680)');
  }
  const loaded = decodeItemSave(record); // validate FIRST: throws before any mutation
  if (full) {
    state.itemSlots = [...loaded.itemSlots]; // Item_setSaveData @0x6a10c: wholesale replace
  } else {
    // @0x4dc50 restores, @0x4d5a4/@0x69680 filters: the SURVIVORS of the
    // saved bag are exactly the coll items — not the live pre-restart bag.
    state.itemSlots = loaded.itemSlots.filter(/** @param {any} t */ (t) => Number.isInteger(t) && isCollItemRop3(t));
  }
  return state;
}

/*
 * Deserialize the 32-byte "it_e" record → { itemSlots } (dense, u8 types).
 * A slot of 0xFFFF (-1) is the empty marker (skipped); 0x0000..0x00AD (0..173) is
 * the u8 type Item_setSaveData @0x6a10c restores verbatim (native 166 decodes as
 * 166 — the VM bag's value); anything else FAILS CLOSED — a signed s16 (0x8000..0xFFFE)
 * or a value > 173 can never be produced by native (Item_insertItem @0x69510
 * masks with `and r4,r4,#0xff` before the `strh`, and every id comes from the
 * 174-row d/DI_02 catalog; 0x00FF would also collide with the port's -1
 * empty marker).
 */
/**
 * @param {any} bytes
 */
export function decodeItemSave(bytes) {
  const src = asRecordBytes(bytes, ITEM_SAVE_BYTES, 'decodeItemSave');
  const itemSlots = [];
  for (let i = 0; i < 16; i += 1) {
    const v = sign16(src[i * 2], src[i * 2 + 1]);
    if (v === -1) continue; // empty marker
    if (v < 0 || v > ITEM_RECORD_MAX_TYPE) {
      throw new RangeError(`decodeItemSave: itemSlots[${i}] holds 0x${(v & 0xffff).toString(16)} — native records carry u8 catalog item ids 0..${ITEM_RECORD_MAX_TYPE} (Item_insertItem @0x69510 and #0xff @0x6953c; d/DI_02 = 174 rows), corrupt record`);
    }
    itemSlots.push(v);
  }
  return { itemSlots };
}

/*
 * Serialise the 32-byte "it_e" record: sixteen little-endian s16 slots
 * holding the native u8-convention item types (0x00TT, TT <= 173), -1 (0xFFFF)
 * for every empty slot (the port's live inventory is dense — removal compacts
 * toward the front), exactly like the native bag tail (Item_remove @0x695dc
 * writes `mvn r2,#0; strh r2,[bag,#0x1e]` @0x69660-0x69664).
 * Accepts u8 types (the live convention) and folds a legacy s8 id (-128..-2)
 * with `& 0xff` (so -90 stores as 166).
 */
/**
 * @param {any} state
 */
export function encodeItemSave(state) {
  if (state === null || typeof state !== 'object') {
    throw new TypeError('encodeItemSave: item-state object required');
  }
  const slots = state.itemSlots ?? [];
  if (!Array.isArray(slots)) throw new TypeError('encodeItemSave: itemSlots must be an array');
  if (slots.length > 16) {
    throw new RangeError(`encodeItemSave: native RoP3 bag record is 16 slots (Item_getSaveData @0x6a160 loop cmp r4,#0x20), got ${slots.length}`);
  }
  const bytes = new Uint8Array(ITEM_SAVE_BYTES);
  for (let i = 0; i < 16; i += 1) {
    let u;
    if (i < slots.length) {
      const v = slots[i];
      if (Number.isInteger(v) && v >= 0 && v <= 255) {
        if (v > ITEM_RECORD_MAX_TYPE) {
          throw new RangeError(`encodeItemSave: itemSlots[${i}] = ${v} exceeds the 174-row d/DI_02 catalog domain 0..${ITEM_RECORD_MAX_TYPE}`);
        }
        u = v; // already the native u8 convention
      } else if (Number.isInteger(v) && v >= -128 && v <= 127) {
        u = v & 0xff; // Item_insertItem @0x69510: and r4,r4,#0xff before the strh
      } else {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] must be an item id (u8 0..${ITEM_RECORD_MAX_TYPE} or port s8), got ${String(v)}`);
      }
      if (u === 0xff) {
        throw new RangeError(`encodeItemSave: itemSlots[${i}] = 0xFF would decode as the -1 empty marker`);
      }
    } else {
      u = -1; // empty tail (native -1 sentinel)
    }
    const w = u < 0 ? u + 65536 : u;
    bytes[i * 2] = w & 0xff;
    bytes[i * 2 + 1] = (w >>> 8) & 0xff;
  }
  return bytes;
}

/* --------------------------------------------------- profile defaults ----- */

/*
 * Defaults the native seeds when "kg_h" is ABSENT (new game: the mode-0/3
 * chain initKGameData @0x4d5dc zeroes the whole persistent record; mission
 * switch 6 auto-award only fires through incSaveCnt @0x4f0fc). The ending
 * bank is 4 bytes / 30 bits (registry ROP3_PACK.endings).
 */
export function defaultProfileSave() {
  return {
    clearCnt: 0,
    saveCnt: 0,
    invenCnt: 0,
    timeLCnt: 0,
    compPercent: 0,
    rankFlag: 0,
    rankFrameTimeMs: 0,
    endSwitchBytes: [0, 0, 0, 0],
    missionSwitchBytes: [0, 0, 0],
    listUpCharBytes: [0, 0, 0, 0],
    profileSwitchBytes: new Array(0x1a).fill(0),
    selectSwitchBytes: new Array(0x47).fill(0),
    keywordSwitchBytes: new Array(0x35).fill(0),
    showCharBytes: [0, 0, 0, 0],
    miniMapBytes: [0, 0, 0, 0, 0, 0],
    playTimeMs: 0,
    rankTimeMs: 0,
  };
}

/** Every field the RESTART branch restores (kg_h in FULL — structural, not a
 *  hand-picked subset like RoP2's six). Pinned by tests/rop3-saves.test.js. */
export const RESTART_CARRYOVER_FIELDS = Object.freeze(
  PROFILE_SAVE_FIELDS.map(/** @param {any} f */ (f) => f.name),
);

/**
 * Fields the RoP3 record does NOT persist — they must be REBUILT by the VM
 * owner on load (the native load modes leave them untouched; the map-load
 * frame re-derives them), or they simply do not exist in the format.
 */
export const RUN_SAVE_NOT_PERSISTED = Object.freeze([
  { field: 'digitKey0', rebuild: 'not-in-format', cite: 'RoP2 persisted _iDigitKey_0 at "at"+0x00; RoP3 dg_u has NO digit-key range — @0x4e3a8-0x4e694 covers 0x13..0x16 with the ANALOG key only' },
  { field: 'collSwitch', rebuild: 'not-in-format', cite: 'RoP2 "ia" carried _switchColl at byte 0x18; RoP3 "it_e" is exactly 16×s16 (Item_getSaveData @0x6a160 returns r5+0x20, no tail store)' },
  { field: 'doors', rebuild: 'entry-chunk', cite: 'persists ONLY as raw _switchDoor record+0x1af; live containers rebuilt on entry' },
  { field: 'zones', rebuild: 'entry-chunk', cite: 'raw _switchZoneObj record+0x32b; live zone records rebuilt by the cond side-effects' },
  { field: 'edgeMap', rebuild: 'entry-chunk', cite: '_eventManager+0x418 is init-not-save (GameData_initNotSaveSwitch @0x4d80c)' },
  { field: 'useData', rebuild: 'loader', cite: 'initUseData on the map-load frame; never in the record' },
  { field: 'bgmId', rebuild: 'loader', cite: 'not in any record @0x4e39c/@0x4e714; scripts re-issue via op91' },
  { field: 'parObjs', rebuild: 'entry-chunk', cite: 'cond 18 makeParObj side effect; raw _switchParObj at record+0x308 is the switch half only' },
  { field: 'battle', rebuild: 'transient', cite: 'op46/47 Gbm presence; not in the record' },
  { field: 'screenEffects', rebuild: 'transient', cite: 'setScreenEffect ops 63..86 are transient; not in the record' },
]);

/* ------------------------------ save-time counters ---------------------- */
/* Mission-bank bit access, LSB-first 1 bit per id (`GameData_getSwitch
 *  @0x4c674` / `GameData_setSwitchByte @0x4c6a4` over the 3-byte
 *  `_switchMission` bank, kg_h +0x12..0x14). */
/**
 * @param {any} bank
 * @param {any} id
 */
function missionBitGet(bank, id) {
  const b = bank[id >> 3];
  return (b >>> (id & 7)) & 1;
}
/**
 * @param {any} state
 * @param {any} id
 */
function pushMissionLog(state, id) {
  if (!Array.isArray(state.missionPushLog)) state.missionPushLog = [];
  state.missionPushLog.push(id);
}
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} on
 */
function missionBitSet(bank, id, on) {
  const mask = 1 << (id & 7);
  bank[id >> 3] = on ? (bank[id >> 3] | mask) & 0xff : bank[id >> 3] & ~mask & 0xff;
}

/*
 * GameData_setMissionSwitch(s8 id, s8 value) @0x4eda4, re-derived from the
 * binary this round: `cmp r0,#0x13; bgt pop` id>19 inert; value==1 FIRST
 * reads GameData_getMissionSwitch @0x4cfe0 and RETURNS when the bit is set
 * (@0x4ee40 cmp #0; beq fall-through; else pop); otherwise writes it via
 * @0x4c6a4 (after the MissionData_pushData @0x34338 display-queue push —
 * the port does not model that queue, the bank is the truth). Then the
 * @0x4edf0 loop ANDs GameData_getMissionSwitch over ids 0..0x12 and, ONLY
 * when all 19 are set, pushes 0x13 and sets mission 19 (@0x4ee30). The
 * 30-saves unlock (incSaveCnt -> setMissionSwitch(6,1) @0x4f138) lands here.
 * Mutates state.swMissionBytes (the [0,0,0] bank the codec owns); returns
 * whether the bank changed.
 */
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 */
export function setMissionSwitchRoP3(state, id, value) {
  if (!state || !Array.isArray(state.swMissionBytes) || state.swMissionBytes.length < 3) {
    throw new TypeError('setMissionSwitchRoP3: state.swMissionBytes (3 B) required');
  }
  if (!Number.isInteger(id) || id < 0 || id > 0x13) return false; // cmp r0,#0x13; bgt pop
  const bank = state.swMissionBytes;
  const v = (value | 0) & 0xff;
  if (v === 1 && missionBitGet(bank, id) !== 0) return false; // @0x4ee40 already set: pop, no push, no loop
  // [rop3-parity-lifecycle] MissionData_pushData(id) @0x4edd4 BEFORE the bit
  // write (every non-early-return call, value 1 or not) — the mission-complete
  // pop queue the host drains (`missionPushLog`, RAM only, never saved).
  pushMissionLog(state, id);
  missionBitSet(bank, id, v !== 0 ? 1 : 0);
  // @0x4edec-@0x4ee10: all 19 (0..0x12) set -> push(0x13) @0x4ee1c + set 0x13
  // (no "already set" test on 0x13: the push repeats on every such call).
  let all = 1;
  for (let i = 0; i <= 0x12; i += 1) all &= missionBitGet(bank, i);
  if (all) {
    pushMissionLog(state, 0x13);
    missionBitSet(bank, 0x13, 1);
  }
  return true;
}

/*
 * GameData_incSaveCnt @0x4f0fc, re-derived from the binary this round:
 * `ldrb _iSaveCnt; lsl #0x18; cmp #0x1d000000; bxgt` — a SIGNED byte compare:
 * 30..127 return UNCHANGED while high-bit bytes (128..255, negative) still
 * increment/wrap; else `add #1; and #0xff; strb`;
 * `cmp r3,#0x1e; bxne` — when the new value is NOT 30 it simply stores;
 * at exactly 30 it tails `mov r0,#6; mov r1,#1; b GameData_setMissionSwitch
 * @0x4eda4` (mission 6 completes by saving 30 times). `saveCnt` is the kg_h
 * u8 lane at +0x01 (PROFILE_SAVE_FIELDS); the live cell is game.saveCnt.
 * GameData_saveType(0) @0x4f180 runs this BEFORE the three writes, so the
 * incremented value rides the save it belongs to; the scripted arm
 * (saveType(3) @0x4f170 `pop; b GameData_saveKGameData`) never runs it.
 * Returns { incremented, saveCnt, unlockedMission6 }.
 */
/**
 * @param {any} state
 */
export function incSaveCntRoP3(state) {
  if (!state || typeof state !== 'object') throw new TypeError('incSaveCntRoP3: game state object required');
  const cnt = Number.isInteger(state.saveCnt) ? state.saveCnt & 0xff : 0;
  if (((cnt << 24) >> 24) > 0x1d) return { incremented: false, saveCnt: cnt, unlockedMission6: false };
  const next = (cnt + 1) & 0xff;
  state.saveCnt = next;
  if (next !== 0x1e) return { incremented: true, saveCnt: next, unlockedMission6: false };
  setMissionSwitchRoP3(state, 6, 1);
  return { incremented: true, saveCnt: next, unlockedMission6: true };
}

/* GameData_incInvenCnt @0x4f0b4: kg_h+2, m7 at exactly 30.
 *  The native cap is a SIGNED byte compare (lsl #24; cmp #0x1d000000;
 *  bxgt), so 30..127 stop while high-bit bytes still increment/wrap. */
/**
 * @param {any} state
 */
export function incInvenCntRoP3(state) {
  if (!state || typeof state !== 'object') throw new TypeError('incInvenCntRoP3: game state object required');
  const cnt = Number.isInteger(state.invenCnt) ? state.invenCnt & 0xff : 0;
  if (((cnt << 24) >> 24) > 0x1d) return { incremented: false, invenCnt: cnt, unlockedMission7: false };
  const next = (cnt + 1) & 0xff;
  state.invenCnt = next;
  if (next !== 0x1e) return { incremented: true, invenCnt: next, unlockedMission7: false };
  setMissionSwitchRoP3(state, 7, 1);
  return { incremented: true, invenCnt: next, unlockedMission7: true };
}

/* GameData_incTimeLCnt @0x4f06c: identical signed cap/increment, kg_h+3,
 *  mission 8. TimeLine_OnMsgOpen @0x54f08 calls this for every accepted open. */
/**
 * @param {any} state
 */
export function incTimeLCntRoP3(state) {
  if (!state || typeof state !== 'object') throw new TypeError('incTimeLCntRoP3: game state object required');
  const cnt = Number.isInteger(state.timeLCnt) ? state.timeLCnt & 0xff : 0;
  if (((cnt << 24) >> 24) > 0x1d) return { incremented: false, timeLCnt: cnt, unlockedMission8: false };
  const next = (cnt + 1) & 0xff;
  state.timeLCnt = next;
  if (next !== 0x1e) return { incremented: true, timeLCnt: next, unlockedMission8: false };
  setMissionSwitchRoP3(state, 8, 1);
  return { incremented: true, timeLCnt: next, unlockedMission8: true };
}

/* ------------------------------ _lPlayTime clock -------------------------- */
/* GameFrame_PlaytimePause @0x4fc94 mission threshold: after the fold, a
 *  total above 0x1b77400 ms (28,800,000 = 8 h; @0x4fd14 mov r1,#0x1b40000 /
 *  add #0x37400, @0x4fd1c cmp / bls) completes mission 9 (@0x4fcf4 mov r0,#9
 *  / mov r1,#1 / b GameData_setMissionSwitch). */
export const ROP3_PLAYTIME_MISSION_MS = 0x1b77400;
export const ROP3_PLAYTIME_MISSION_ID = 9;

/* The GameFrame playtime pair: +0x68 pause flag and the +0x60 start stamp
 *  (modelled as the run time since the stamp). RAM only — never persisted.
 *  `started` mirrors whether +0x60 was ever written by PlaytimeStart: on a
 *  cold boot the stamp is still 0 (bss), while PlaytimeInit @0x4f79c only
 *  clears the 64-bit bank and leaves the stamp/latch alone. */
export function createRoP3PlayClock() {
  return { paused: 0, runMs: 0, started: false };
}

/* GameFrame_PlaytimeStart @0x4fd30 (LoadFrame lw3 @0x6d968): stamp := now;
 *  the +0x68 flag is NOT touched. */
/**
 * @param {any} clock
 */
export function playtimeStartRoP3(clock) {
  clock.runMs = 0;
  clock.started = true;
  return clock;
}

/** Wall time while the frame runs (now - stamp grows; folded only by a
 *  0 -> 1 pause transition, so time while paused never counts because the
 *  1 -> 0 transition re-stamps).
 *  // ORIGINAL-BUG P3-S18-07: MC_knlCurrentTime uses signed wall arithmetic; negative deltas fold into playtime 
 * @param {any} clock
 * @param {any} dtMs
 * @param {any} policy
 */
export function playtimeAdvanceRoP3(clock, dtMs, policy = null) {
  if (dtMs < 0 && applyRoP3Patch(policy, 'ROP3-B24', 'saves:playtimeAdvanceMonotonic', { dtMs })) dtMs = 0;
  if (!clock.paused && Number.isFinite(dtMs) && dtMs !== 0) clock.runMs += dtMs;
  return clock;
}

/* GameFrame_PlaytimePause(flag) @0x4fc94: same flag -> no-op (@0x4fcb4);
 *  flag 1 folds `now - stamp` into _lPlayTime (@0x4fcc4-@0x4fcec) then runs
 *  the mission-9 threshold; flag 0 re-stamps (@0x4fd04). Returns whether
 *  mission 9 was newly set. */
/**
 * @param {any} clock
 * @param {any} game
 * @param {any} flag
 */
export function playtimePauseRoP3(clock, game, flag) {
  const want = flag ? 1 : 0;
  if (clock.paused === want) return false;
  clock.paused = want;
  if (want === 0) { clock.runMs = 0; return false; }
  const base = Number.isSafeInteger(game.playTimeMs) ? game.playTimeMs : 0;
  game.playTimeMs = base + Math.trunc(clock.runMs);
  clock.runMs = 0;
  if (game.playTimeMs > ROP3_PLAYTIME_MISSION_MS && Array.isArray(game.swMissionBytes)) {
    return setMissionSwitchRoP3(game, ROP3_PLAYTIME_MISSION_ID, 1);
  }
  return false;
}

/* ------------------- MissionData pop queue (mission-complete toast) ------- */
/* MissionData_Init @0x3495c: 20-byte `_iMissionData` memset 0xff, pop/push
 *  indices and size 0, `_iMPopState` -1, `_iMPopFrm` 0. Created once at
 *  MainFrame_Initialize (@0x6e6f4) — it survives run changes. */
export function createRoP3MissionPop() {
  return { data: new Array(20).fill(-1), popIdx: 0, pushIdx: 0, size: 0, state: -1, frm: 0, cur: -1 };
}
/**
 * @param {any} q
 */
function missionPopInit(q) {
  q.data.fill(-1); q.popIdx = 0; q.pushIdx = 0; q.size = 0;
}
/* MissionData_pushData @0x34338 (no bound check natively; s8 indices). */
/**
 * @param {any} q
 * @param {any} id
 */
export function pushRoP3MissionPop(q, id) {
  if (q.pushIdx < q.data.length) q.data[q.pushIdx] = id;
  q.pushIdx = (q.pushIdx + 1) & 0xff;
  q.size = (q.size + 1) & 0xff;
  return q;
}
/* MissionData_popData @0x34394. */
/**
 * @param {any} q
 */
function popMissionPop(q) {
  if (q.popIdx < q.pushIdx) {
    const id = q.data[q.popIdx] ?? -1;
    q.data[q.popIdx] = -1;
    q.popIdx += 1;
    q.size -= 1;
    return id;
  }
  if (q.popIdx === q.pushIdx && q.popIdx !== 0) { q.popIdx = 0; q.pushIdx = 0; }
  return -1;
}
/**
 * @param {any} q
 * @param {any} st
 */
function missionPopState(q, st) { q.state = st; q.frm = 0; }
/* One MainFrame_Render frame of MissionData_drawPop @0x349e0. Returns the
 *  MissionData_drawBase(x, 8, a1, a2) call of this frame ({ x, y, alpha,
 *  alpha2, id }; x is relative to the lcd width W) or null when idle. */
/**
 * @param {any} q
 * @param {any} W
 */
export function stepRoP3MissionPop(q, W = 240) {
  const has = q.size > 0; // isExistPopData @0x34444 (s8 size > 0)
  if (!has && q.state === -1) return null;
  if (has && q.state === -1) { q.cur = popMissionPop(q); missionPopState(q, 0); }
  let draw = null;
  let limit = 0;
  switch (q.state) {
    case 0: { // slide in: x = W + (3 - frm) * 3
      const x = W + (3 - q.frm) * 3;
      draw = q.frm === 0 ? { x, alpha: 0x32, alpha2: 0 } : q.frm === 2 ? { x, alpha: 0x64, alpha2: 0x32 } : { x, alpha: 0x64, alpha2: 0 };
      limit = 1;
      break;
    }
    case 1: draw = { x: W, alpha: 0x64, alpha2: 0x64 }; limit = 0x11; break; // 18 frames held
    case 2: { // swap to the next queued id
      // MissionData_drawPop @0x34b94 draws drawBase with the CURRENT
      // _iCurDrawMData, and only afterwards (@0x34bac-@0x34bc0, frame 0)
      // replaces it with MissionData_popData. The swap frame therefore still
      // paints the old title at alpha2 50; the next state-1 frame paints the
      // new one.
      const drawnId = q.cur;
      draw = { x: W, alpha: 0x64, alpha2: 0x32, id: drawnId };
      if (q.frm === 0) q.cur = popMissionPop(q);
      limit = 0;
      break;
    }
    case 3: draw = { x: W + 4, alpha: 0x32, alpha2: 0x32 }; limit = 0; break; // slide out
    default: return null;
  }
  const out = { ...draw, y: 8, id: draw.id ?? q.cur, state: q.state };
  q.frm = (q.frm + 1) & 0xff;
  if (limit >= q.frm) return out;
  if (q.state === 0 || q.state === 2) missionPopState(q, 1);
  else if (q.state === 1) {
    if (q.size > 0) missionPopState(q, 2);
    else { missionPopInit(q); missionPopState(q, 3); }
  } else if (q.state === 3) missionPopState(q, -1);
  return out;
}

/* ------------------------------------------------------- options "o_g" -- */

/* [rop3-parity-title-menu] The native options record "o_g" @0x9fef0:
 *  GameData_saveOptData @0x4e228 copies the ten `_iOptionSel` @0xbcdd0 cells
 *  (memcpy #0xa @0x4e264) then `_iDidAgreeSmsCnt` @0xbcacd into byte 10
 *  (`strb r3,[sp,#0xe]` @0x4e27c), MX_sdSaveData(..., #0xb) @0x4e294.
 *  GameData_loadOptData @0x4dbac reads #0xb bytes back, memcpy's the ten
 *  cells and runs OptMainMenu_setValue(i, (s8)cell) for each (@0x4dc04..
 *  0x4dc1c) then restores the SMS byte; a missing file -> GameData_
 *  initOptData @0x4d4e0 = OptMainMenu_setFirst @0x53d50. (DES: same device
 *  transport disposition as the other records — plaintext here.) */
export const OPT_RECORD_NAME = 'o_g';
export const OPT_SAVE_BYTES = 0xb; // 11
/* OptMainMenu_setFirst @0x53d50 with _isSndVolOnOffMode = 1 (@0x53e00 arm:
 *  cell 0 := 1), _iDidAgreeSmsCnt := 0 (@0x53df4). */
export const OPT_FIRST_CELLS = Object.freeze([1, 1, 1, 1, 1, 1, 4, 1, 0, 1]);

/**
 * @param {any} v
 */
const s8b = (v) => ((v & 0xff) << 24) >> 24;

/**
 * @param {any} arg1
 */
export function encodeOptSave({ sel, didAgreeSmsCnt = 0 } = {}) {
  if (!Array.isArray(sel) || sel.length !== 10 || !sel.every(Number.isInteger)) {
    throw new TypeError('encodeOptSave: sel must be the ten _iOptionSel cells');
  }
  const out = new Uint8Array(OPT_SAVE_BYTES);
  sel.forEach(/** @param {any} v @param {any} i */ (v, i) => { out[i] = v & 0xff; });
  out[10] = didAgreeSmsCnt & 0xff;
  return out;
}

/**
 * @param {any} bytes
 */
export function decodeOptSave(bytes) {
  if (!bytes || bytes.length !== OPT_SAVE_BYTES) {
    throw new RangeError(`decodeOptSave: expected ${OPT_SAVE_BYTES} bytes, got ${bytes?.length}`);
  }
  return { sel: Array.from(bytes.slice(0, 10), s8b), didAgreeSmsCnt: bytes[10] };
}

/** Migration of the pre-native browser lane (`roomofprey3.profile` options =
 *  the 7-row [sound level 0..5, bgm, sfx, speed 0..4, mapFx, vibrate, text]
 *  mirror) onto the native cells: only rows with the SAME native meaning carry
 *  (sound level -> the on/off cell 0, bgm -> 1, sfx -> 2, speed -> 6,
 *  vibrate -> 9); every other cell keeps the setFirst value. 
 * @param {any} lane
 */
export function migrateLegacyOptionLane(lane) {
  const sel = [...OPT_FIRST_CELLS];
  if (!Array.isArray(lane) || lane.length < 7 || !lane.slice(0, 7).every(Number.isInteger)) return sel;
  sel[0] = lane[0] > 0 ? 1 : 0;
  sel[1] = lane[1] ? 1 : 0;
  sel[2] = lane[2] ? 1 : 0;
  if (lane[3] >= 0 && lane[3] <= 4) sel[6] = lane[3];
  sel[9] = lane[5] ? 1 : 0;
  return sel;
}
