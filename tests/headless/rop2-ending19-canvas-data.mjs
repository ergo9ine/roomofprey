/* Ending-19 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 90 F53 op15[19] (room 35, 5층 우측브릿지), the bridge
 * electrocution "전기구이(2)" gameover. The scenario's own scene-90 string
 * 137 is `{엔딩20& [전기구이(2)]` (the original caption's +1 offset); the
 * authoritative native gameover id is 19 -> endings.2 bit 3 (byte 2 mask 8).
 *
 * Chapter navigation is NATIVE, zero loader enters:
 *   the proven ending-7 canvas prefix through scene 38, the ending-8 2F
 *   battery unlock, the 3F/4F chapter, the 5F-left scene-91 monitor + the
 *   scene-92 Timing slot-8 SUCCESS + the authored 5F chip/circuit puzzle to
 *   scene 93, then the real scene-93 event-4 cutscene to scene 88 and the
 *   scene-108 button-4 select-31 return.
 *
 * The ending-19 branch itself (ordinary canvas input only):
 *   88 event10 -> item100 + event332
 *   88 event8  -> item106 + event334
 *   88 event6  -> event333; door2 -> 89
 *   89 door3   -> native Balance slot-9 SUCCESS -> SUC[9] = event63
 *                 (the failed verdict is ending 18's event64 branch)
 *   89 event8  -> item104 (F12, event63-gated)
 *   89 event15 -> item103 (F20, event63-gated)
 *   89 event13 -> item102 (F17, event63-gated)
 *   merge 102+106 -> 101 (recipe 16), merge 100+101 -> 107 (recipe 17)
 *   89 event16 with item107 -> F22: item107 consumed, items 102+106
 *                 regranted, event339 set (the 89 -> 90 door gate)
 *   89 door3   -> C3 branch0 (event339) -> F6 MAP_CHANGE[90]
 *   90 event13 -> F34: items 102/106/110 + event343
 *   90 event21 with item103 -> F51: item103 consumed, event344
 *   merge 102+106 -> 101 (the G5 native QuickMenu merge)
 *   90 event5  with item101 -> F16: item101 consumed, event341
 *   90 event3  with item104 -> C3 branch2 -> F53 op15[19] GAMEOVER[19]
 *
 * No ?inspect=1, no console verbs, no loader enter, no state injection.
 */
export const ROP2_ENDING19_CANVAS = Object.freeze({
  ending: 19,
  title: '전기구이(2)',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 8,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 90,
    roomId: 35,
    stringId: 137,
    gameoverId: 19,
    boundary: 'gameover-19-native-scene90-f53',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
    note: 'ending-7 native prefix + ending-8 2F battery unlock + 3F/4F + 5F-left scene-91 monitor + scene-92 Timing slot-8 SUCCESS + 5F chip/circuit puzzle + scene-93 event4 -> 88 -> 108 -> 88 -> 89, zero loader enters',
  }),
  branch: Object.freeze({
    scene88: 'event10 item100 + event332; event8 item106 + event334; event6 event333; door2 -> 89',
    scene89: 'door3 Balance slot-9 SUCCESS -> event63; event8 -> item104; event5+item104 reveals event14 (event337); event14 -> item105 + event338; event12+item104 reveals event13; event13 -> item102; event15 -> item103; craft 101=102+106 and 107=100+101; event16 use107 -> event339; door3 -> scene90',
    scene90: 'event12 -> event342; craft 101=102+106 and 108=101+105; event20 use108 reveals event13; event13 -> 102/106/110 + event343; event14 use110 clears the zone-21 object shadow; event21 use103 -> event344; craft 101=102+106; event5 use101 -> event341; event3 use104 -> C3/F53 op15[19]',
  }),
});
