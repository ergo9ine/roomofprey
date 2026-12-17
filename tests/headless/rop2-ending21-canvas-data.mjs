/* Ending-21 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 111 F0 op15[21] (room 34, 5층 우측복도), the floor-gap fall
 * "실족". The scenario's own scene-111 string 3 is `{엔딩22& [실족]` (the
 * original caption's +1 offset); the authoritative native gameover id is 21
 * -> endings.2 bit 5 (byte 2 mask 32).
 *
 * Chapter navigation is NATIVE, zero loader enters:
 *   proven ending-7/8/16/19/20 native prefix through scene 96, then
 *   96 F0 timed select row 0 (select 43) -> scene 97
 *   97 door2 -> 98 -> 100 -> 104 -> 103 -> 102
 *   102 event3/F5 -> event352; event8/F10 -> event353; event22/F18 ->
 *     event350; event23/F20 -> event351; door2 -> 103
 *   103 DOWN edge -> 104; 104 DOWN edge -> 105; 105 door2 -> 106
 *   105 event5/F7 -> event100 + event356; 106 event6/F8 -> item122
 *   106 DOWN edge -> 105; item122 on event5/F9 -> event357
 *   115+117 = 119; 116+119 = 118 (the black chip); item118 + actor4 on
 *     event5/F13 -> event358
 *   105 door2 -> 106; event3/C3/F5 -> scene 94
 *   94 event5 -> scene 109; door4 -> scene 111 -> F0 op15[21]
 *
 * No ?inspect=1, no console verbs, no loader enter, no state injection.
 */
export const ROP2_ENDING21_CANVAS = Object.freeze({
  ending: 21,
  title: '실족',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 32,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 111,
    roomId: 34,
    stringId: 3,
    gameoverId: 21,
    boundary: 'gameover-21-native-scene111-f0',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    scene96: '96 F0 timed select row 0 (select 43) -> 97',
    tail: '97/98/100/104/103/102 (350..353) -> 103 -> 104 -> 105 -> 106; 105 F7 100/356 -> 106 F8 item122 -> 105 use122 F9 357 -> craft 119/118 -> use118+actor4 F13 358 -> 106 C3/F5 -> 94 -> 109 -> 111',
  }),
});
