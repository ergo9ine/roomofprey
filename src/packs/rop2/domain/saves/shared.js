// @ts-check
/** Save shared sizes, load-mode semantics and field tables. */
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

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
