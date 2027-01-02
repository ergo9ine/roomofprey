// @ts-check
/** The 508-byte run-save field table. */
import { PLAYTIME_CLAMP_MS } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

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
