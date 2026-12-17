/* Ending-26 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 155 F1 op70[26] (room 41, 경찰서): the hidden ending
 * `또 하나의 진상` gallery unlock. The site is reached ONLY by the game's own
 * scene-0 C0 endBit(25) branch: no door/edge/op46 outside scene 0 targets
 * scene 155 (corpus scan: exactly one op46[155] at scene 0 F22@79), so a
 * loader `enter:155` is never a native transition. The complete native chain:
 *
 *   accepted ending-24 native prefix (ending-7/8/16/20 chapters) -> scene 109
 *   109 cardkey + Puzzle slot 7 + event369/370 -> door3 -> scene 95
 *   scene-95 F4 select row 1 (select 46) -> F6 -> MAP_CHANGE[122]
 *   scene 122 C0/F1 quiz (3 options, ids 61/62/63) row 2 -> F4 -> C6/F11
 *     (2 options, ids 68/69) row 1 -> F13 -> C8/F14 (3 options, ids 70/71/72)
 *     row 1 -> F16 -> MAP_CHANGE[145]
 *   145 F0 -> 143 F0 (op76[73,1]) -> 122 C0 select73 -> F19 -> 144 F0
 *     (op76[73,0], op76[74,1]) -> 122 C0 select74 -> F20 -> 146 F0
 *     (op76[74,0], op76[75,1]) -> 122 C0 select75 -> F21 -> 123
 *   123 C0/F0 -> 142 F0 (op76[76,1]) -> 123 C0/F6 -> C1..C5 -> F5 ->
 *     MAP_CHANGE[124]
 *   124 C0/F0 -> C1/F1: texts 55..61, op26 STAFF ROLL, texts 62..64,
 *     MAP_CHANGE[125]
 *   125 C0/F0 -> op70[25] true-ending unlock + QuikSave (endings.3 bit 1)
 *   QuikSave handoff (mapLoad loadWhat 5) -> title main menu
 *   Restart (the native restart confirm + ResReQ): initForRestart carries the
 *     persistent profile (ending 25 set) and starts at map 0
 *   scene 0 C0 window3 endBit(25) -> F22: texts 78..86 then
 *     op46[155] (the ONLY native scene-155 entry)
 *   scene 155 C0/F0 hidden-ending conversation (91 strings) -> op21[1] ->
 *     C1/F1: cast strings 83..89, op26 STAFF ROLL, op70[26] + QuikSave
 *
 * Profile: endings.3 = 0x06 at the end (bit 1 = ending 25 earned in the same
 * fresh run as the prerequisite; bit 2 = ending 26 = the newly proven bit).
 * Before the run the runner-observed profile is absent/zero; both bits are
 * earned by ordinary native inputs in this single case.
 */
export const ROP2_ENDING26_CANVAS = Object.freeze({
  ending: 26,
  title: '또 하나의 진상',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.3',
    bitMask: 4,
    bankBytes: 4,
    prerequisiteBit: 2,
  }),
  terminal: Object.freeze({
    sceneId: 155,
    roomId: 41,
    stringId: 82,
    unlockId: 26,
    gameoverId: null,
    boundary: 'unlock-26-native-scene155-c1-op70',
  }),
  prefix: Object.freeze({
    route: 'ending-24-canvas-prefix-to-scene95',
    lastStep: 147,
    lastMap: 96,
  }),
  branch: Object.freeze({
    scene95: 'F4 select row1 (select46) -> F6 -> MAP_CHANGE[122]',
    scene122: 'C0/F1 row2 (select63) -> C6/F11 row1 (select69) -> C8/F14 row1 (select71) -> F16 -> 145',
    loop: '145->143 (73=1)->122 F19->144 (73=0,74=1)->122 F20->146 (74=0,75=1)->122 F21->123',
    finale: '123->142 (76=1)->123 F6->C1..C5->124 credits->125 op70[25]',
    restart: 'QuikSave loadWhat5 -> title menu -> start row2 restart confirm yes -> ResReQ yes twice',
    hidden: 'scene0 C0 endBit(25) -> F22 texts 78..86 -> op46[155] -> scene155 F0 -> C1/F1 op26 credits -> op70[26]',
  }),
});
