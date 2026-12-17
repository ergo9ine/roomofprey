/** Frozen ending-11 native-canvas branch data (GUIDE only).
 *
 *  Source: `.analysis/rop2/routes/ending-11.json` (site scene 85 / room 24 /
 *  func 3 / op15[11]) plus the real conditional chapter chain recovered from
 *  the corpus:
 *
 *  2F chapter: scene23 C15/F21 (event101 + use item30) -> MAP_CHANGE[24]
 *  3F front:  51 -> 57 -> 60 -> 54 -> 59 -> 58 -> 62 -> 63 -> 62 -> 64
 *  4F access: scene30 C2/F5 (event119 + chapter timer < 3 min) sets event120
 *  4F stairs: 64 C0 (events 31/32/34/35/36/37) -> 82 -> 86 -> 85
 *  terminal:  scene85 C0/F1 (event115) -> op65 row1 (select 39) -> C1/F3 op15[11]
 *
 *  The frozen guide's final `enter:85` is a QA loader and is intentionally NOT
 *  represented here. Every step is an ordinary production door/edge/zone/item
 *  action; the browser driver replays them on the real canvas.
 */
export const ROP2_ENDING11_CANVAS = Object.freeze({
  ending: 11,
  title: '패닉의 끝',
  route: '류태현 루트',
  subtitle: '패닉 상태',
  kind: 'death (op15): scene85 F3 op15[11] -> native gameover 11',
  profile: Object.freeze({
    key: 'roomofprey2.profile',
    format: 'roomofprey2-profile-v1',
    path: 'endings.1',
    bitMask: 8,
    bankBytes: 4,
  }),
  site: Object.freeze({
    scene: 85,
    room: 24,
    funcChunk: 3,
    byteOffset: 129,
    op: 15,
    arg: 11,
  }),
  terminal: Object.freeze({
    scene: 85,
    stringId: 61,
    gameoverId: 11,
    boundary: 'gameover-ending11',
  }),
  prefix: Object.freeze({
    route: 'ending-7-canvas',
    lastStep: 147,
    lastMap: 38,
    note: 'proven ending-7 canvas prefix through M38; the same tree then runs the proven ending-10 native 2F/3F branch to scene 57',
  }),
  branch4f: Object.freeze({
    chapterAccess: Object.freeze({
      scene: 30,
      setEvent: 7,
      waitFor: 'chapter timer < 3 minutes',
      gateEvent: 119,
      accessEvent: 120,
      landing: [43, 31],
    }),
    scene57: Object.freeze({ selectEvent: 15, row: 1, event: 240, event3: 241, event4: '60 -> 54 -> 59' }),
    first59: Object.freeze({ events: [242, 243], useItem: 64, event3: 'F3 sets 248', secondEvent3: 'F5 -> 58' }),
    scene58First: Object.freeze({ event4: ['sets 251', 'sets 252'], edgeDown: '59' }),
    scene51_52: Object.freeze({
      event253: 'scene51 entry C0/F3',
      item74: 'scene52 event3',
      item75: 'scene52 event4',
      merge: '74+75 -> 76',
      event255: 'scene52 event10 use76',
      event256: 'scene52 event10 use71',
      edgeDown: '51',
    }),
    second59: Object.freeze({
      event18: 'event256 -> item77',
      use77: 'event18 -> item78',
      event3: '248 -> 58',
    }),
    scene58Second: Object.freeze({ event6: 'event218 + use78 -> 258', event3: 'F5 -> 62' }),
    rooms4f: Object.freeze({
      events: [287, 288, 290, 291, 292, 293],
      situRooms: [67, 68, 71, 72, 73],
      itemChain: '67 item85 -> 65 item79 -> 68; 65 ->72 item96; 70 item92/90; 66 item81/82/84; 92->93, 84+93->91; 70 use91 ->285; 71 use82 ->95; 65 use95 ->73; 73 use96 ->98; 70 use98 ->293',
      note: 'ordinary situ (*) 3-choice selects set select35/36/37; C13 turns them into the room events',
    }),
    stairs: Object.freeze({ landing: [62, 64, 82, 86, 85], event120: '82 C0/F1', event115: '85 C0/F1 select' }),
  }),
});
