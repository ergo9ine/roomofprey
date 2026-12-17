/* Ending-24 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 95 F2 op15[24] (room 40) after the native 5F-right
 * deduction-quiz failure branch. The terminal caption is scene-95 string 88
 * `{엔딩25& [추리 실패]` (the original scenario's own +1 caption offset); the
 * authoritative native gameover id is 24 -> endings.3 bit 0.
 *
 * The frozen `.analysis/rop2/routes/ending-24.json` reaches scene 95 with a QA
 * loader `enter:95`; this proof never uses a loader hop. The real native chain:
 *
 *   accepted ending-16/20 prefix -> scene 96 arrival
 *   96 timed select row 0 (continue) -> F1 -> 97
 *   97 door2 -> 98; 98 door2 -> 100
 *   100 event13 -> C13/F3 gas cutscene -> C17/F4 -> 101
 *   101 entry F0 -> MAP_CHANGE[104] (grants items 114..117)
 *   104 door2 -> 103; 103 door3 -> 102
 *   102 entry F1 (event 349 set) clears 349 + MAP_CHANGE[102]
 *   102 event3 -> 352, event8 -> 353, event22 -> 350, event23 -> 351,
 *     then door2 -> C2/F3 (350+351+352) -> MAP_CHANGE[103]
 *   103 down edge event1 -> 104 (349 clear); 104 down edge -> 105 (event360)
 *   105 event5 (bare) -> F7 (event356); 105 door2 -> 106;
 *   106 event6 (356 set) -> item122; 106 down edge -> 105;
 *   105 event5 + item122 -> F9 (event357);
 *   105 event5 + item118 as actor 4 -> F13 (event358);
 *   105 door2 -> 106; 106 door3 -> 94; 94 event5 -> MAP_CHANGE[109]
 *
 *   scene 109 C0/F0 grants item126 and event365; then the cardkey detour:
 *   109 door2 -> 110; 110/112/113/114 DOWN edges -> 115 (event366 clear arms
 *     the descent)
 *   115 use item126 on event2 -> F3 grants item128 + event366
 *   115 door3 -> 114; 114 door4 -> 113; 113 door4 -> 112; 112 door2 -> 110;
 *     110 door3 -> 109 (event366 set arms the ascent)
 *   109 use item128 on event7 -> F14 removes 128 + event368
 *   109 door3 -> C3/F6 -> op20[7,5] native Puzzle slot 7
 *   Puzzle success -> SUC[7] = event60; origin re-entry C0/F20 -> event369
 *   109 event7 -> C7/F16 -> event370
 *   109 door3 -> C3/F9 (event370, timer >= 60s) -> MAP_CHANGE[95]
 *   scene-95 native deduction quiz selects rows 0,2,2 -> C15/F2 op15[24].
 *
 * The alternative authored terminal at scene 122 F0 op15[24] is gated by the
 * same scene-95 C2/F6 select-46 escape; it is reachable only from 95 F6 or the
 * 143/144/146/145 sub-scenes that themselves return to 122, so it cannot
 * bypass the 109/115 cardkey + Puzzle slot-7 gateway.
 */
export const ROP2_ENDING24_CANVAS = Object.freeze({
  ending: 24,
  title: '추리 실패',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.3',
    bitMask: 1,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 95,
    roomId: 40,
    stringId: 88,
    gameoverId: 24,
    boundary: 'gameover-24-native-scene95-c15-quiz',
  }),
  prefix: Object.freeze({
    route: 'ending-20-canvas-branch-to-scene96',
    lastStep: 147,
    lastMap: 96,
  }),
  branch: Object.freeze({
    escape: '96 select row0 -> 97/98/100/101/104 -> 103/102 escape loop -> 104/105',
    fiveF: '105 bare event5 -> 356; 106 event6 -> item122; 106 edge -> 105; 122 -> 357, 118 as actor4 -> 358; 105 -> 106 -> 94 -> 109',
    cardkey: '109 entry grants 126/365; descend 109->110->112->113->114->115; use 126 -> 128 + 366; ascend 115->114->113->112->110->109',
    puzzle: '109 use 128 on event7 -> 368; door3 -> Puzzle slot 7; success -> 60; C0 -> 369; event7 -> 370; door3 -> 95',
    quiz: 'scene-95 F0/F4+F7+F11 three selects rows 0,2,2 -> C15/F2 op15[24]',
  }),
});
