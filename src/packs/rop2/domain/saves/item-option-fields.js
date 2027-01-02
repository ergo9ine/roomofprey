// @ts-check
/** Item-bag and option-save field tables. */
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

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
