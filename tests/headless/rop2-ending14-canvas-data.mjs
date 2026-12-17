/* Ending-14 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * Ends at scene 92 F26 op15[14] (room 37, A블럭 복도). The scenario's own
 * scene-92 string 61 is `{엔딩15& [무감각한 세계]` (the original caption's +1
 * offset); the authoritative native gameover id is 14 -> endings.1 bit 6
 * (byte 1 mask 64).
 */
export const ROP2_ENDING14_CANVAS = Object.freeze({
  ending: 14,
  title: '무감각한 세계',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 64,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 92,
    roomId: 37,
    stringId: 61,
    gameoverId: 14,
    boundary: 'gameover-14-native-scene92-f26',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
  }),
  branch: Object.freeze({
    second64: '59 -> 61 item62 (F5/245) + item63 (C11/F19/247) -> 62+63=64',
    fourF: '64 -> 65/68/72/70/66/71/73/70 (events 287/288/290/291/292/293, item94)',
    fiveF: '64 -> 82 -> 81 -> 77 (294/295) -> 76 -> 75 (item53) -> 76/77/81/77/78/83/84/71/64 -> 65/69 (item88/303) -> 65 -> 91 -> 92',
  }),
});
