/* Ending-16 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 93 F29 op15[16] (room 38, B블럭 다리). The scenario's own
 * scene-93 string 78 is `{엔딩17& [화염(2)]` (the original caption's +1
 * offset); the authoritative native gameover id is 16 -> endings.2 bit 0
 * (byte 2 mask 1).
 *
 * The native path reuses the proven ending-14/15 5F tail through scene 91,
 * then wins the native Timing slot-8 (SUC[8] = event 61), takes the scene-92
 * F31 select row 1 (select 27 -> F29, the normal-room continuation), and
 * solves the authored 5F chip/circuit puzzle:
 *   92 event7 -> item123; use123 on event4 -> item125; 91 down edge;
 *   use125 on 91 event3 -> 113/115/116/117; 91 door2 -> 92;
 *   92 event5 -> item122; use122 on event10 -> event315; event10 -> item124;
 *   craft 113+124 -> 114, 115+117 -> 119, 119+114 -> 134;
 *   use134 on 92 event2 -> event315b (the 93 door), event2 -> 93;
 *   use134 on 93 event15 -> event322 + event328; door7 -> select row 0
 *   (select 28) -> C17/F29 op15[16].
 */
export const ROP2_ENDING16_CANVAS = Object.freeze({
  ending: 16,
  title: '화염(2)',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 1,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 93,
    roomId: 38,
    stringId: 78,
    gameoverId: 16,
    boundary: 'gameover-16-native-scene93-f29',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    second64: '59 -> 61 item62 (F5/245) + item63 (C11/F19/247) -> 62+63=64',
    fourF: '64 -> 65/68/72/70/66/71/73/70 (events 287/288/290/291/292/293, item94)',
    fiveF: '64 -> 82 -> 81 -> 77 (294/295) -> 76 -> 75 (item53) -> 76/77/81/77/78/83/84/71/64 -> 65/69 (item88/303) -> 65 -> 91 -> 92 timing8 success -> select row1 -> chip puzzle -> 93',
  }),
});
