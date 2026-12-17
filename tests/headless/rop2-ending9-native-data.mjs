/* Ending-9 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * The ending-9 terminal is the real scene-41/42 timing minigame failure:
 * `scene 41 function 12 / scene 42 function 14 minigame[4,255]` ->
 * `FAIL[4] = event 56` -> origin reload -> scene C0 branch 56 ->
 * `GAMEOVER[9]` -> native ending-bank `endings.1` bit 1.  The scenario caption
 * `{엔딩10& [기나긴 터널]` carries the original text's own +1 caption offset;
 * the authoritative native terminal id and bank bit are ending 9.
 *
 * The route is the PROVEN ending-7 native-canvas prefix through M38, the real
 * scene-38 event-6 item36 source and DOWN-edge return M38 -> M37 -> M35, the
 * proven ending-8 battery/switch-134 unlock to M39, the scene-39 item36+43 ->
 * 45 recipe + scene-44 card-key switch158, the M35/M36 switch168 entry, and
 * the scene-41/42 171/178/176/177/179/180 timing-minigame failure.  No loader,
 * no inspect start, no console gameplay verb, no storage/VM/clock injection.
 */
export const ROP2_ENDING9_NATIVE = Object.freeze({
  ending: 9,
  title: '기나긴 추락',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 2,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 41,
    captionSceneId: 41,
    captionStringId: 154,
    gameoverId: 9,
    boundary: 'gameover-9-native-long-fall',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    item36Event: 6,
    batteryActor: 7,
    situId: 12,
    m31Door: 3,
    recipe45: Object.freeze({ in0: 36, in1: 43, result0: 45, result1: 36 }),
    cardKeys: Object.freeze([48, 47, 46]),
    switch158: 158,
    switch168: 168,
    finale: Object.freeze({
      minigameEvent: 2,
      minigameSlot: 4,
      failEvent: 56,
      switch171: 171,
      switch177: 177,
      switch178: 178,
      switch179: 179,
      switch180: 180,
    }),
  }),
});
