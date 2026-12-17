/* Ending-15 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 92 F28 op15[15] (room 37). The native branch is:
 *   scene 92 entry F0 launches Timing minigame slot 8; SUC[8] latches
 *   event 61. The origin room reloads through scene 92 C0 and takes F31,
 *   whose op65 select6 offers [156,157] with select ids [26,27]; option 0
 *   ("스위치를 눌렀다", select-switch 26) leads through condition chunk 13
 *   to F28 op15[15].
 *   FAIL[8] (event 62) is the separate ending-14 F26 branch.
 *
 * The scenario's own scene-92 string 78 is `{엔딩16& [농락]` (the original
 * caption's +1 offset); the authoritative native gameover id is 15 ->
 * endings.1 bit 7 (byte 1 mask 128).
 */
export const ROP2_ENDING15_CANVAS = Object.freeze({
  ending: 15,
  title: '농락',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 128,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 92,
    roomId: 37,
    stringId: 78,
    gameoverId: 15,
    boundary: 'gameover-15-native-scene92-f28',
  }),
  minigame: Object.freeze({
    slot: 8,
    successEvent: 61,
    failureEvent: 62,
  }),
  select: Object.freeze({
    conditionChunk: 13,
    opcode: 65,
    optionIndex: 0,
    selectId: 26,
    options: Object.freeze([156, 157]),
    selectIds: Object.freeze([26, 27]),
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    second64: '59 -> 61 item62 (F5/245) + item63 (C11/F19/247) -> 62+63=64',
    fourF: '64 -> 65/68/72/70/66/71/73/70 (events 287/288/290/291/292/293, item94)',
    fiveF: '64 -> 82 -> 81 -> 77 (294/295) -> 76 -> 75 (item53) -> 76/77/81/77/78/83/84/71/64 -> 65/69 (item88/303) -> 65 -> 91 -> 92',
    timing: 'scene 92 slot-8 Timing SUCCESS -> SUC[8]=event 61 -> C0 F31 select6 -> option 4 (select 26) -> F28 op15[15]',
  }),
});
