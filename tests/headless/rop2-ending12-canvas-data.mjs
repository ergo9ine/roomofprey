/* Ending-12 NATIVE CANVAS route metadata (Pack-2 browser-live).
 *
 * The ending-12 terminal is the real scene-120 `미궁` gallery unlock
 * (`scene 120 func 1 op70(12)`), not a GameOver: entering scene 120 runs the
 * deck conversation, the native staff roll (op26), then the unlock tail
 * `op41` text + `op70` (`setSwitchEndOn(12)` + QuikSave prompt) and the
 * ending bank byte 1 bit 16 (`[0,16,0,0]`).
 *
 * The frozen `.analysis/rop2/routes/ending-12.json` ends with a QA loader
 * `enter:120` from scene 23. This route replaces that loader with real
 * in-engine transitions only:
 *   - the proven ending-7/10 native prefix through scene 57,
 *   - scene 57 door 3 sets 241, the event-15 select row 1 picks select 34
 *     (C21/F24) and sets event 240 (not the ending-10 gameover),
 *   - scene 57 door 4 (240+241) -> 60 -> 54 (238) -> 59,
 *   - scene 59 event 15 sets 242; item 64 (crafted from 62+63 at scene 47)
 *     on door 3 sets event 248 and MAP_CHANGE[58],
 *   - scene 58 zone 4 twice sets 251/252, DOWN -> 59 -> 57 -> 51 (entry F3
 *     with 252 sets 253) -> door 3 -> 52: items 74/75 -> 76, zone 10 sets
 *     254/255/256 (items 76/71),
 *   - back 51 -> 57 -> 60 -> 54 -> 59: event 18 twice gives item 77 then 78,
 *     item 64 door 3 -> 58, item 78 on zone 6 (event 218 from the M49
 *     select) sets 258, door 3 -> 62 -> (entry chain 63/62) -> 64,
 *   - the 4F room chapter sets 287/288/290/291/292/293 (native `*` situ
 *     select loops in rooms 67/68/71/72/73 and the 70 item chain
 *     92->93, 90->84, 84+93->91, 91->285+94, 96/98 -> 293),
 *   - 64 entry with all six events -> 82 -> 86 -> 85 -> (native select row 0)
 *     -> 117 -> door 2 twice -> 118 (Timing slot 8 SUCCESS) -> door 3 ->
 *     119 -> door 3 -> 120,
 *   - scene 120 deck conversation -> native staff roll -> `creditsFinished`
 *     -> op70(12) + QuikSave: endings.1 bit 16 newly earned.
 *
 * No loader, no inspect start, no console gameplay verb, no storage/VM/clock
 * injection.
 */
export const ROP2_ENDING12_CANVAS = Object.freeze({
  ending: 12,
  title: '미궁',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 16,
    bankBytes: 4,
  }),
  terminal: Object.freeze({
    sceneId: 120,
    unlockStringId: 36,
    quicksaveStringId: 37,
    endingId: 12,
    boundary: 'unlock-12-native-deck',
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
    m57SelectEvent: 15,
    m57SelectRow: 1,
    m57DoorTo60: 4,
    m59Event242: 15,
    m59DoorTo58: 3,
    m58Events251252: 4,
    m51DoorTo52: 3,
    m52ItemObjects: [3, 4],
    m52Zone10: 10,
    m59ItemEvent18: 18,
    m58UnlockZone: 6,
    m64Door66: 2,
    m64Door67: 3,
    m64Door65: 4,
    m64Door71: 5,
    m64Door70: 6,
    m65Door68: 2,
    m65Door72: 6,
    m65Door73: 5,
    roomSituMaps: [67, 68, 71, 72, 73],
    roomSituEvents: [287, 288, 290, 291, 292],
    m70ItemZones: { graphite: 5, paper: 9 },
    m70UseZone: 8,
    m66UseZone: 14,
    m66ItemObject: 17,
    m66ItemZone: 9,
    m67ItemZone: 4,
    m67Item: 85,
    m72Zone: 8,
    m73Zone: 8,
    m118TimingSlot: 8,
    m117Door: 2,
    m118Door: 2,
    m119Door: 3,
  }),
});
