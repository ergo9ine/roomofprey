/* Ending-18 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 89 F25 op15[18] (room 34, 5F 우측복도), the bridge-fall
 * "산산조각" gameover. The native path reuses the proven ending-16 prefix all
 * the way to scene 92's chip puzzle and the scene-92 door-2 item134 gate,
 * then branches BEFORE the ending-16 scene-93 door7 select:
 *   93 event4 (C4/F4, event65+event1) -> profile74[88] + MAP_CHANGE[88]
 *   88 F0 entry (event68) -> item99 (event12) -> use99+char5 on event13
 *      (F22 event69) -> event3 (F8 event70) -> event14 (F25 MAP_CHANGE[108])
 *   108 button4/event5 select row0 (select 31) -> F10 event74 + MAP_CHANGE[88]
 *   88 event6 (F13 event77) -> door2 (F6 MAP_CHANGE[89])
 *   89 door3 (C3/F4) -> native Balance slot-9 -> FAIL[9] = event64
 *   -> C0 idle ([64,0] branch) -> F25 GAMEOVER[18]
 * Zero loader enters, no console verbs, no injected state.
 */
export const ROP2_ENDING18_CANVAS = Object.freeze({
  ending: 18,
  title: '산산조각',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 4,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 89,
    roomId: 34,
    stringId: 80,
    gameoverId: 18,
    boundary: 'gameover-18-native-scene89-f25',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    fiveF: '93 -> 88 (C4/F4 event65+event1) -> item99 + use99/char5 -> 69 -> 70 -> 108 -> button4 select31 -> 74 -> 77 -> 89 door3 -> Balance slot9 FAIL[64] -> F25 op15[18]',
  }),
});
