/* Ending-23 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 116 (room 41, 경찰서), chunk 1: op26 credits + op70[23]
 * gallery unlock (`진상이라는 허상`). The terminal is the op70 unlock + the
 * QuikSave prompt, NOT a gameover screen; the profile bit is byte 2 mask 128
 * (endings.2 = 0x80).
 *
 * The native path is the full current-tree chapter chain (not the frozen
 * `.analysis/rop2/routes/ending-23.json` loader tail): fresh new game ->
 * ending-7 native prefix -> 2F battery / 3F / 4F chapter -> 5F-left
 * monitor/Timing/chip puzzles -> scene 93 -> 88/108/89/90 (ending-19/20
 * right wing) -> 96 row 0 -> 97/98/100/101/104 -> the 5F central stairs
 * chapter (105/106/94) -> scene 109 keycard/timer chapter -> scene 116
 * op70(23). Zero loader enters.
 */
export const ROP2_ENDING23_CANVAS = Object.freeze({
  ending: 23,
  title: '진상이라는 허상',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 128,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 116,
    roomId: 41,
    unlockStringId: 24,
    unlockId: 23,
    boundary: 'unlock-23-native-scene116-c2-op70',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    rightWing: '93 event4 -> 88 item99/actor5 -> 108 event74 -> 88 item hand -> 89 Balance slot-9 -> 90 bridge -> 96',
    choice: '96 F0 timed select6 row 0 (select 43) -> 97',
    fiveFCentral: '97/98/100/101/104 -> 104 DOWN edge -> 105 event356/357/358 (122+118+char4) -> 106 door3 -> 94 zone -> 109',
    m109: '109 key126 -> 110/112/113/114/115 -> use126 -> 128 -> return -> zone7 event368 -> Puzzle slot-7 SUC 60 -> event369/370 -> timerRemain<1min door3 -> 116 op70[23]',
  }),
});
