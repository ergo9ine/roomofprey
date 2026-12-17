/* Ending-25 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 125 (room 42) F0: ENDING_UNLOCK[25] (`상처 자국`, the true
 * ending) plus the native QuikSave(1) prompt and the setClearCnt(1) new-cycle
 * flag. The profile bit is byte 3 mask 2 (endings.3 = 0x02), freshly earned
 * from an absent/zero bank.
 *
 * The frozen `.analysis/rop2/routes/ending-25.json` enters 125 with a QA
 * loader hop from map 23; this proof never uses it. The real authored path is
 * reachable in-engine from scene 95:
 *
 *   certified ending-24 prefix -> scene 95 F0 (event370 + chapter clock)
 *   95 F4 row1 (select 46) -> C2/F6 -> MAP_CHANGE[122]
 *   122 F1 quiz row2 (양수연) -> F4
 *   122 F11 row1 (권총 라이터) -> F13
 *   122 F14 row1 (실제 총과 유사하게 생겼다) -> F16 -> MAP_CHANGE[145]
 *   145 F0 -> MAP_CHANGE[143]; 143 F0 sets select 73 -> MAP_CHANGE[122]
 *   122 C0/F19 -> MAP_CHANGE[144]; 144 F0 clears 73, sets 74 -> 122
 *   122 C0/F20 -> MAP_CHANGE[146]; 146 F0 clears 74, sets 75 -> 122
 *   122 C0/F21 -> MAP_CHANGE[123]
 *   123 F0 -> MAP_CHANGE[142]; 142 F0 sets select 76 -> MAP_CHANGE[123]
 *   123 F6 -> C1/F1 -> C2/F2 -> C3/F3 -> C4/F4 -> C5/F5 -> MAP_CHANGE[124]
 *   124 F0 -> dispatch C1/F1 (staff roll) -> MAP_CHANGE[125]
 *   125 F0 -> ENDING_UNLOCK[25] + QuikSave prompt.
 *
 * The wrong scene-95 quiz rows 0,2,2 remain the certified ending-24 terminal;
 * this driver takes the other authored fork at the same F4 selector and
 * answers the scene-122 true-culprit quiz, never bypassing either surface.
 */
export const ROP2_ENDING25_CANVAS = Object.freeze({
  ending: 25,
  title: '상처 자국',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.3',
    bitMask: 2,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 125,
    roomId: 42,
    unlockStringId: 31,
    unlockId: 25,
    boundary: 'unlock-25-native-scene125-f0-op70-true-ending',
  }),
  prefix: Object.freeze({
    route: 'ending-24-canvas-to-scene95',
    lastStep: 147,
    lastMap: 95,
  }),
  branch: Object.freeze({
    scene95: 'F4 row1 (select 46) -> C2/F6 -> MAP_CHANGE[122]',
    scene122: 'F1 row2 -> F4; F11 row1 -> F13; F14 row1 -> F16 -> 145',
    galleries: '145->143 (select73) -> 122 -> F19 -> 144 (select74) -> 122 -> F20 -> 146 (select75) -> 122 -> F21 -> 123',
    finale: '123 -> 142 (select76) -> 123 -> F6/F1..F5 -> 124 -> C1/F1 staff roll -> 125 op70[25]',
  }),
});
