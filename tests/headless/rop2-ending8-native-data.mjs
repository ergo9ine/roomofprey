/* Ending-8 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * The ending-8 terminal is the real scene-39 `설비실` electric-switch death:
 * `scene 39 func 11 op15(8)` -> gameover id 8 -> native ending-bank
 * `endings.1` bit 0. The scenario string is scene 39 string 34
 * `{엔딩9& [전기구이]` (the original text's own +1 caption offset; the
 * authoritative native terminal id and bank bit are ending 8).
 *
 * The route is the PROVEN ending-7 native-canvas prefix through M38, then the
 * ordinary in-game select/DOWN-edge backtrack to M31, the native item chain
 * (38 + 37 -> 39, 35 + 39 -> 40), the battery/actor-7 use on M31 event 9 to
 * arm `situSwitch[12,1]`, the native situation key (C11), the unlocked M31
 * door 3 -> M39, and the steel-ruler use on M39 event 5 -> event 140 ->
 * GAMEOVER[8]. No loader, no inspect start, no console gameplay verb, no
 * storage/VM/clock injection.
 */
export const ROP2_ENDING8_NATIVE = Object.freeze({
  ending: 8,
  title: '전기구이',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 1,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 39,
    stringId: 34,
    gameoverId: 8,
    boundary: 'gameover-8-native-electric-switch',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    selectRow: 1,
    itemChain: Object.freeze([38, 37, 35, 39, 40, 27]),
    batteryActor: 7,
    m31Event: 9,
    situId: 12,
    m39Event: 5,
  }),
});
