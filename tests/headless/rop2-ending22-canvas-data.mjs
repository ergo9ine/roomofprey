/* Ending-22 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 109 F21 op15[22] (5F central stairs, room 39). The native
 * 3-minute chapter timer started by scene 109 C0/F0 reaches zero; the VM
 * timer-expiry tail sets event bit 44, TimerOff, and dispatches condition
 * chunk 13, whose F21 plays the gas/asleep dialogue and mounts gameover 22.
 *
 * The scenario's own scene-109 string 73 is `{엔딩23& [영원한 수면]` (the
 * original caption's +1 offset); the authoritative native gameover id is 22
 * -> endings.2 bit 6 (byte 2 mask 64).
 *
 * Native tail from the proven ending-20 scene-96 branch:
 *   96 timed select row 0 -> F1 -> 97
 *   97 door2 -> 98; 98 door2 -> 100
 *   100 zone13 -> F3 gas cutscene -> C17/F4 -> 101
 *   101 entry F0 -> MAP_CHANGE[104] (grants items 114..117)
 *   104 door2 -> 103; 103 door3 -> 102
 *   102 entry F1 (event 349 set) clears 349 + MAP_CHANGE[102]
 *   102 event3 -> 352, event8 -> 353, event22 -> 350, event23 -> 351,
 *     then door2 -> C2/F3 (350+351+352) -> MAP_CHANGE[103]
 *   103 down edge event1 -> 104 (349 clear)
 *   104 down edge event1 -> C1/F2 (event360) -> 105
 *   105 event5 (bare) -> F7 (event356); event5 + item122 -> F9 (event357);
 *     event5 + item118 as actor 4 -> F13 (event358)
 *   105 door2 -> 106; 106 door3 (event358) -> 94
 *   94 event5 -> F6 -> MAP_CHANGE[109]; 109 entry C0/F0 starts the
 *     3-minute chapter timer (events 365..370 clear) and the proof waits for
 *     the real expiry -> C13/F21 -> op15[22].
 *
 * The frozen route's `enter:109` is a loader shortcut over this native
 * world path and is never used here.
 */
export const ROP2_ENDING22_CANVAS = Object.freeze({
  ending: 22,
  title: '영원한 수면',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 64,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 109,
    roomId: 39,
    stringId: 73,
    gameoverId: 22,
    boundary: 'gameover-22-native-scene109-f21-timer-expiry',
  }),
  prefix: Object.freeze({
    route: 'ending-20-canvas-branch-to-scene96',
    lastStep: 147,
    lastMap: 96,
  }),
  branch: Object.freeze({
    escape: '96 select row0 -> 97/98/100/101/104 -> 103/102 escape loop -> 104/105',
    fiveFTimer: '105 C0 hides event5 until event355: 105->106->107 event13/F10 sets 355 -> 106 edge -> 105; bare event5 -> 356; 106 event6 -> item122; 122 -> 357, 118 as actor4 -> 358; 105 -> 106 -> 94 -> 109',
    terminal: '109 C0/F0 starts a real 180s chapter timer; expiry C13/F21 -> op15[22]',
  }),
});
