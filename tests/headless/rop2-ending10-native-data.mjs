/* Ending-10 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * The ending-10 terminal is the real scene-57 wine-storage death:
 * `scene 57 func 23 op15(10)` -> gameover id 10 -> ending-bank
 * `endings.1` bit 2 (`[0,4,0,0]`). The scenario string at 57/74 is
 * `{엔딩11& [짧은 후회]` (the original text's own +1 caption offset; the
 * authoritative native gameover id and bank bit are ending 10).
 *
 * The route replays the PROVEN ending-7 native-canvas prefix to M38, takes
 * item 36 from scene 38 event 6, runs the ending-8 2F battery unlock, the
 * scene-39/44 card-key chain, then the scene-41 item-50/171 finale and the
 * native timing minigame slot 4 to SUCCESS -> scene 121 -> 53 -> 46. From
 * 3F it plays the ordinary 46/47/48/49 item/answer/minigame-3 chain to
 * scene 50, the scene-50/51 item72/item73 235/236/237 chain, scene-50
 * event 3 -> event 388 + clock minigame slot 5, and scene-51 door 2 ->
 * minigame slot 1 success -> event 52 + 388 -> entry F2 sets 238 ->
 * door 2 -> scene 57 event 15 select row 0 -> `GAMEOVER[10]`.
 *
 * No loader, no inspect start, no console gameplay verb, no storage/VM/clock
 * injection.
 */
export const ROP2_ENDING10_NATIVE = Object.freeze({
  ending: 10,
  title: '짧은 후회',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 4,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 57,
    stringId: 74,
    gameoverId: 10,
    boundary: 'gameover-10-native-wine-storage',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    m38ItemEvent: 6,
    m38Item: 36,
    timingSlot: 4,
    timingSuccess: 55,
    scene51MinigameSlot: 1,
    scene51MinigameSuccess: 52,
    scene50MinigameSlot: 5,
    scene50MinigameSuccess: 57,
    scene49MinigameSlot: 3,
    scene49MinigameSuccess: 54,
    m50LaunchEvent: 3,
    m51Door: 2,
    m57Event: 15,
  }),
});
