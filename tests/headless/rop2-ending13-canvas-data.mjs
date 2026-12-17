/** Frozen ending-13 native-canvas branch metadata (GUIDE only).
 *
 *  Source: `.analysis/rop2/routes/ending-13.json` (site scene 71 / room 30 /
 *  func 23 / op15[13]) plus the real conditional chapter route recovered from
 *  the corpus.  The frozen guide's `enter:71` from scene 23 is a QA loader and
 *  is never used by the driver.  The native case replays the proven 2F/3F
 *  chapter and the scene-64 -> scene-71 doorway, then the ending-13 scene-71
 *  event-9 + door-2 select to the native GAMEOVER[13].
 *
 *  Every step is an ordinary production door/edge/zone/item action; the
 *  browser driver replays them on the real production canvas.
 */
export const ROP2_ENDING13_CANVAS = Object.freeze({
  ending: 13,
  title: '그게나야 2009',
  route: '통합 루트',
  subtitle: '이세상에 비호감 하나있지 두비두바',
  kind: 'death (op15): scene71 F23 op15[13] -> native gameover 13',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 32,
    bankBytes: 4,
  }),
  site: Object.freeze({
    scene: 71,
    room: 30,
    funcChunk: 23,
    byteOffset: 229,
    op: 15,
    arg: 13,
  }),
  terminal: Object.freeze({
    scene: 71,
    gameoverId: 13,
    boundary: 'gameover-ending13',
  }),
  prefix: Object.freeze({
    route: 'ending-13-canvas',
    note: 'fresh production new game; the frozen ending-13 guide loader enter:71 is replaced by the real 2F/3F chapter and the scene-64 -> scene-71 doorway; no inspect, no console verbs, no seeds',
  }),
});
