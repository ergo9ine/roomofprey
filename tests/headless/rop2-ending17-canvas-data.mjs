/* Ending-17 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Terminal: scene 108 F9 op15[17] (`화염(3)`), gameover 17 ->
 * `endings.2` bit 2 (byte 2 mask 2).  The scenario's own scene-108 string 17
 * is `{엔딩18& [화염(3)]` (the original caption's +1 offset); the
 * authoritative native gameover id and profile bit are 17.
 *
 * The route is the proven ending-15/16 2F->3F->4F->5F native canvas route
 * with the authored scene-93/88 high-ID gates:
 *   - 93 starts with [116,134].  F18 (134 on event14) sets 327/316=0;
 *     F21 (136 on event15) sets 328/322=0; F24 (135 on event16) sets
 *     329/323=0.  The single 114 is recycled by disassembling 134 and 136.
 *   - C7's 327/328/329 triple reaches F9's select; row 0 is select28.
 *     With 316/322/323 clear, C17/F27 runs and sets event321.
 *   - 93 event4 -> C4 (321) -> F4 -> MAP_CHANGE[88].
 *   - Scene 88 entry C0/F0 enables char5.  Event12 -> F20 gives item99;
 *     item99 + char5 on event13 -> F22 sets 325; event3 -> F8 sets 326;
 *     event14 -> C14 (326) -> F25 -> MAP_CHANGE[108].
 *   - Scene 108 event2 -> F9 GAMEOVER[17].
 *
 * No loader, no inspect start, no console gameplay verb, no checkpoint/fast
 * plan, no storage/VM/clock injection.  The production `defaultSwTriple`
 * remains the native three s16-LE IDs (baseline vm.js dd678f...).
 */
export const ROP2_ENDING17_CANVAS = Object.freeze({
  ending: 17,
  title: '화염(3)',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.2',
    bitMask: 2,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 108,
    stringId: 17,
    gameoverId: 17,
    boundary: 'gameover-17-native-scene108-f9',
  }),
  minigame: Object.freeze({
    slot: 8,
    successEvent: 61,
    failureEvent: 62,
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    scene93: 'F18/F21/F24 clear 316/322/323 and set 327/328/329; C7 select28 -> C17/F27 event321; event4 -> C4/F4 -> 88',
    scene88: 'C0/F0 char5; event12/F20 item99; item99+char5 event13/F22 -> 325; event3/F8 -> 326; event14/C14/F25 -> 108',
    terminal: '108 event2 -> F9 op15[17]',
  }),
});
