/* Ending-20 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 96 F2 op15[20] (room 32, 4층 우1객실). The native branch is:
 *   scene 93 event4 -> MAP_CHANGE[88]; scene 88 gives item99/actor5 (event69),
 *   event3 -> event70, event14 -> scene 108; the button-4 select-31 return
 *   (event74) reopens scene 88; then the item hand
 *     event10 -> item100, event8 -> item106, event8 -> item102,
 *     102+106 = 101 (recipe 16), 100+101 = 107 (recipe 17),
 *   event6 -> event77, door2 -> scene 89.
 *   Scene 89: event8 -> item104; door3 -> native Balance slot-9 SUCCESS ->
 *   event63; C0 [63] -> F28 (event336); event15 -> item103; event13 ->
 *   item102; use107 on event16 -> F22 (event339 + 102/106);
 *   102+106 -> 101; event3 -> C3/F6 -> MAP_CHANGE[90].
 *   Scene 90: event8 -> event340; 103 on event21 -> F51 event344;
 *   event8 -> F27 event345; 101 on event5 -> F16 event341;
 *   event16 -> item111; 104+111 = 112 (recipe 26); 112 on event3 ->
 *   F6 event347; event19 -> F46 event348; event18 -> C18/F43 ->
 *   MAP_CHANGE[96].
 *   Scene 96 F0 plays the return conversation, then the timed
 *   select6[15 s, 72, 73, 74, 43, 44]; row 1 ("방으로 돌아가세요",
 *   select 44) runs C1/F2 -> op15[20]. Row 0 (select 43) exits to 97.
 *
 * The scenario's own scene-96 string 102 is `{엔딩21& [비정한 방아쇠]`
 * (the original caption's +1 offset); the authoritative native gameover id
 * is 20 -> endings.2 bit 4 (byte 2 mask 16).
 */
export const ROP2_ENDING20_CANVAS = Object.freeze({
  ending: 20,
  title: '비정한 방아쇠',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 16,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 96,
    roomId: 32,
    stringId: 102,
    gameoverId: 20,
    boundary: 'gameover-20-native-scene96-f2',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    fourF: '93 event4 -> 88 item99/actor5 event69 -> event70 -> 108 event74 -> 88 item hand 100/106 -> event77 -> 89',
    fiveFRight: '89 event8 item104 -> Balance slot-9 SUCCESS event63 -> F28 event336 -> 104 on event12 F16 opens event13 -> event13 item102 -> 102+106=101, 100+101=107 -> 107 on event16 event339 + 102/106 -> 102+106=101 -> 104 on event5 F8 event337 opens event14 -> event14 item105 -> event15 item103 -> event3 -> 90',
    bridge: '90 event8 event340 -> event12 F32 event342 -> 101+105=108 -> 108 on event20 F49 opens event13 -> event13 F34 event343 + 102/106/110 -> 110 on event14 F37 opens the event-21 zone -> 103 on event21 F51 event344 -> event8 F27 event345 -> 102+106=101 -> 101 on event5 F16 event341 -> 110 on event9 F30 opens event16 -> event16 item111 -> 104+111=112 -> 112 on event3 F6 event347 -> event19 F46 event348 -> event18 F43 -> 96',
    choice: '96 F0 timed select6 row 1 (방으로 돌아가세요, select 44) -> C1/F2 op15[20]',
  }),
});
