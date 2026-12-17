/* Generated from the current production RoP2 VM replay of the ending-7 guide.
 * The frozen guide's loader enter:38 and its skipped chapter-2 prerequisites
 * are replaced by the proven ending-6 corrected native route through scene 31,
 * then the real 2F east branch:
 *   scene 31 door2 -> scene 33 (C2/F7 MAP_CHANGE[33])
 *   scene 33 door3 -> scene 35 (C3/F4 MAP_CHANGE[35])
 *   scene 35 door3 -> scene 37 (C3/F5 MAP_CHANGE[37])
 *   scene 37 door2 -> scene 38 (C2/F3 MAP_CHANGE[38])
 *   scene 38 event2 -> C2/F3 (event131 + situSwitch[11,1])
 *   scene 38 event2 -> C2/F4 select row 0 -> C14/F14 GAMEOVER[7]
 * Every bank below is the production VM replay. Zero loader enters. */
export const ROP2_ENDING7_CANVAS_ROUTE = {
 "ending": 7,
 "title": "엘리베이터 액션",
 "route": "류태현 루트",
 "subtitle": "스스로 불러온 위험",
 "kind": "time-reset (op15): scene 38 F14 GAMEOVER[7] (freeGameOver id in [3,9] -> initTimeGameOver + LoadFrame_setLoadWhat(4,15))",
 "status": "VERIFIED-MODEL",
 "site": {
  "scene": 38,
  "room": 11,
  "funcChunk": 14,
  "byteOffset": 112,
  "op": 15,
  "arg": 7
 },
 "prefix": {
  "id": "chapter2-east-elevator-ending-7-native",
  "note": "ending-6 corrected prefix through scene 31 (real scene-3/4/15/23/24/27/30 chain + 2F chapter elevator) then the real 2F east branch 31 -> 33 -> 35 -> 37 -> 38 and scene-38 C2/F3 -> C2/F4 select 0 -> GAMEOVER[7]; zero loader enters"
 },
 "navigation": {
  "navigated": true,
  "inEngineTransitions": 26,
  "facadeEnters": 0,
  "note": "The frozen guide loader enter:38 is replaced by the real 2F chain: ending-6 corrected prefix -> scene 31 -> scene 33 (C2/F7) -> scene 35 (C3/F4) -> scene 37 (C3/F5) -> scene 38 (C2/F3), then scene 38 event2 C2/F3 -> event131/situ, event2 C2/F4 select 0 -> C14/F14 GAMEOVER[7]. ZERO loader enters."
 },
 "picks": [
  0,
  1,
  1,
  1,
  1,
  1,
  1,
  0
 ],
 "steps": [
  {
   "n": 0,
   "beforeMap": 0,
   "action": {
    "opening": true
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     16
    ],
    "under": [],
    "char": [
     80
    ],
    "pass": [
     16
    ],
    "listUp": [
     80
    ],
    "keywords": [
     170,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 1,
   "beforeMap": 0,
   "action": {
    "door": 1
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     0
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 2,
   "beforeMap": 0,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     0,
     1
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 3,
   "beforeMap": 0,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     0,
     1
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     0,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 4,
   "beforeMap": 0,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     19
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     1
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 5,
   "beforeMap": 0,
   "action": {
    "door": 14
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     17
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [
     1,
     2
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 6,
   "beforeMap": 0,
   "action": {
    "mix": {
     "slots": [
      0,
      1
     ],
     "recipe": {
      "id": 0,
      "in0": 1,
      "in1": 2,
      "result0": 3,
      "result1": null,
      "heldMix": [
       0,
       -1,
       -1
      ]
     }
    }
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     17
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [
     3
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     3,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 7,
   "beforeMap": 0,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 0,
    "room": 0,
    "wait": null,
    "events": [
     25
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 8,
   "beforeMap": 0,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     25,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 9,
   "beforeMap": 1,
   "action": {
    "door": 9
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     25,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [
     4
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 10,
   "beforeMap": 1,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     25,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [
     4
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     4,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 11,
   "beforeMap": 1,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     25,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [
     4
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     4,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 12,
   "beforeMap": 1,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     57,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 13,
   "beforeMap": 1,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     121,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 14,
   "beforeMap": 1,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     32
    ],
    "select": [],
    "situ": [
     1
    ],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 15,
   "beforeMap": 1,
   "action": {
    "dispatch": 11,
    "trigger": 2
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [
     5
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 16,
   "beforeMap": 1,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [
     5
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     5,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 17,
   "beforeMap": 1,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [
     5
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     5,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 18,
   "beforeMap": 1,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     1,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 19,
   "beforeMap": 1,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     1,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [
     2
    ],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 20,
   "beforeMap": 1,
   "action": {
    "dispatch": 11,
    "trigger": 2
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     3,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [
     6
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 21,
   "beforeMap": 1,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 1,
    "room": 1,
    "wait": null,
    "events": [
     249,
     3,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40
    ],
    "select": [],
    "situ": [],
    "inventory": [
     6
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     6,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 22,
   "beforeMap": 1,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     7,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 23,
   "beforeMap": 2,
   "action": {
    "door": 6
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     7,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 24,
   "beforeMap": 2,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     7,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     7,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 25,
   "beforeMap": 2,
   "action": {
    "door": 5
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     7,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     128
    ],
    "select": [],
    "situ": [
     4
    ],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     7,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 26,
   "beforeMap": 2,
   "action": {
    "dispatch": 11,
    "trigger": 2
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     15,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     7,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 27,
   "beforeMap": 2,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     15,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     7,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 28,
   "beforeMap": 2,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     16,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     7
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     7,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 29,
   "beforeMap": 2,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     17,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     8
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 30,
   "beforeMap": 2,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     17,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     8
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     8,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 31,
   "beforeMap": 2,
   "action": {
    "door": 5
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     19,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     9
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 32,
   "beforeMap": 2,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     19,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     9
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     9,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 33,
   "beforeMap": 2,
   "action": {
    "door": 7
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     23,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     10
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 34,
   "beforeMap": 2,
   "action": {
    "disasm": {
     "slot": 0,
     "row": {
      "id": 0,
      "parentItem": 10,
      "outputs": [
       11
      ],
      "itemDisAsm": 0
     }
    }
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     23,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     11
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     11,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 35,
   "beforeMap": 2,
   "action": {
    "charMenu": 2
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     23,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     11
    ],
    "heroChar": 0,
    "useDataChar": 2,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     11,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 36,
   "beforeMap": 2,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 2,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     31,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 37,
   "beforeMap": 2,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     95,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 38,
   "beforeMap": 3,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     0,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 39,
   "beforeMap": 3,
   "action": {
    "dispatch": 3,
    "trigger": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     1,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 40,
   "beforeMap": 3,
   "action": {
    "dispatch": 5,
    "trigger": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     3,
     0,
     0,
     0,
     0,
     0,
     128
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 41,
   "beforeMap": 3,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     7,
     0,
     0,
     0,
     0,
     0,
     128,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     168
    ],
    "select": [],
    "situ": [
     16
    ],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 42,
   "beforeMap": 3,
   "action": {
    "dispatch": 11,
    "trigger": 2
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     23,
     0,
     0,
     0,
     0,
     0,
     128,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 43,
   "beforeMap": 3,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     151,
     0,
     0,
     0,
     0,
     0,
     128,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     13
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 44,
   "beforeMap": 3,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     151,
     0,
     0,
     0,
     0,
     0,
     128,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     13
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     13,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 45,
   "beforeMap": 3,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 3,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     151,
     0,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     14
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 46,
   "beforeMap": 3,
   "action": {
    "edge": 2
   },
   "bank": {
    "mapId": 14,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     151,
     0,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     14
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 47,
   "beforeMap": 14,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 14,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     151,
     0,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     14
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     14,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 48,
   "beforeMap": 14,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 14,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     0,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 49,
   "beforeMap": 14,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     1,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 50,
   "beforeMap": 4,
   "action": {
    "door": 12
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     1,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     15
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 51,
   "beforeMap": 4,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     1,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     15,
     17
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 52,
   "beforeMap": 4,
   "action": {
    "dispatch": 3,
    "trigger": 2
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     3,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     15,
     17
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 53,
   "beforeMap": 4,
   "action": {
    "door": 15
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     3,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     15,
     17,
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 54,
   "beforeMap": 4,
   "action": {
    "mix": {
     "slots": [
      0,
      1
     ],
     "recipe": {
      "id": 1,
      "in0": 15,
      "in1": 17,
      "result0": 18,
      "result1": null,
      "heldMix": [
       1,
       -1,
       -1
      ]
     }
    }
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     3,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     18
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     18,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 55,
   "beforeMap": 4,
   "action": {
    "charMenu": 2
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     3,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     18
    ],
    "heroChar": 0,
    "useDataChar": 2,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     18,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 56,
   "beforeMap": 4,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     7,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     17
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 57,
   "beforeMap": 4,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     7,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     17
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     3
    ],
    "cursorType": 1,
    "useData": [
     16,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 58,
   "beforeMap": 4,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     7,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     17
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     3
    ],
    "cursorType": 1,
    "useData": [
     16,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 59,
   "beforeMap": 4,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     15,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     1
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 60,
   "beforeMap": 4,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     31,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 61,
   "beforeMap": 4,
   "action": {
    "door": 15
   },
   "bank": {
    "mapId": 4,
    "room": 4,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     63,
     0,
     0,
     0,
     0,
     128,
     3
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 62,
   "beforeMap": 4,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     0,
     0,
     0,
     0,
     128,
     7
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 63,
   "beforeMap": 6,
   "action": {
    "door": 6
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     0,
     0,
     0,
     0,
     128,
     7
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 64,
   "beforeMap": 6,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     0,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 65,
   "beforeMap": 6,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     0,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     19,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 66,
   "beforeMap": 6,
   "action": {
    "charMenu": 5
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     0,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19
    ],
    "heroChar": 4,
    "useDataChar": 5,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     19,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 67,
   "beforeMap": 6,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 6,
    "room": 6,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     32,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19
    ],
    "heroChar": 4,
    "useDataChar": 5,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     19,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 68,
   "beforeMap": 6,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 7,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     96,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     19,
     13
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 69,
   "beforeMap": 7,
   "action": {
    "mix": {
     "slots": [
      0,
      1
     ],
     "recipe": {
      "id": 3,
      "in0": 13,
      "in1": 19,
      "result0": 25,
      "result1": 13,
      "heldMix": [
       2,
       3,
       -1
      ]
     }
    }
   },
   "bank": {
    "mapId": 7,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     96,
     0,
     0,
     0,
     128,
     135
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     25,
     13
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     13,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 70,
   "beforeMap": 7,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 7,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     96,
     0,
     0,
     0,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [
     64
    ],
    "inventory": [
     25,
     13
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     13,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 71,
   "beforeMap": 7,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 7,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     96,
     0,
     0,
     0,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [
     64
    ],
    "inventory": [
     25,
     13
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     25,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 72,
   "beforeMap": 7,
   "action": {
    "dispatch": 13,
    "trigger": 2
   },
   "bank": {
    "mapId": 7,
    "room": 3,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     0,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     12
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 73,
   "beforeMap": 7,
   "action": {
    "edge": 2
   },
   "bank": {
    "mapId": 10,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     2,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     12
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 74,
   "beforeMap": 10,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 10,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     2,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     12
    ],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     12,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 75,
   "beforeMap": 10,
   "action": {
    "charMenu": 7
   },
   "bank": {
    "mapId": 10,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     2,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [
     12
    ],
    "heroChar": 4,
    "useDataChar": 7,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 1,
    "useData": [
     12,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 76,
   "beforeMap": 10,
   "action": {
    "door": 10
   },
   "bank": {
    "mapId": 10,
    "room": 2,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     18,
     128,
     143
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 77,
   "beforeMap": 10,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     2
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 78,
   "beforeMap": 15,
   "action": {
    "door": 6
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     2
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     28
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 79,
   "beforeMap": 15,
   "action": {
    "door": 15
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     2,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     28
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 80,
   "beforeMap": 15,
   "action": {
    "use": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     2,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     28
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     28,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 81,
   "beforeMap": 15,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     2,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     28
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     28,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 82,
   "beforeMap": 15,
   "action": {
    "door": 15
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     6,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 83,
   "beforeMap": 15,
   "action": {
    "door": 16
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     6,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     1
    ],
    "inventory": [
     16,
     27
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 84,
   "beforeMap": 15,
   "action": {
    "door": 7
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     6,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     1
    ],
    "inventory": [
     16,
     27,
     28
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 85,
   "beforeMap": 15,
   "action": {
    "mix": {
     "slots": [
      1,
      2
     ],
     "recipe": {
      "id": 4,
      "in0": 27,
      "in1": 28,
      "result0": 29,
      "result1": null,
      "heldMix": [
       4,
       -1,
       -1
      ]
     }
    }
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     6,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     1
    ],
    "inventory": [
     16,
     29
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     29,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 86,
   "beforeMap": 15,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     6,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     1
    ],
    "inventory": [
     16,
     29
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     29,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 87,
   "beforeMap": 15,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     14,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 88,
   "beforeMap": 15,
   "action": {
    "use": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     14,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 89,
   "beforeMap": 15,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     14,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 90,
   "beforeMap": 15,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     30,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 91,
   "beforeMap": 15,
   "action": {
    "clearUse": true
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     30,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 92,
   "beforeMap": 15,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     0,
     0,
     32
    ],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 93,
   "beforeMap": 19,
   "action": {
    "use": 1
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     0,
     0,
     32
    ],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 94,
   "beforeMap": 19,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     0,
     0,
     32
    ],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 95,
   "beforeMap": 19,
   "action": {
    "door": 9
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [
     0,
     0,
     0,
     32
    ],
    "inventory": [
     16,
     26,
     31
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 96,
   "beforeMap": 19,
   "action": {
    "dispatch": 11,
    "trigger": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     31
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 97,
   "beforeMap": 19,
   "action": {
    "door": 5
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     31
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 98,
   "beforeMap": 19,
   "action": {
    "use": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     62,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     31
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     31,
     2,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 99,
   "beforeMap": 19,
   "action": {
    "door": 7
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     126,
     0,
     0,
     0,
     16
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     32
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     32
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 100,
   "beforeMap": 19,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     126,
     0,
     0,
     0,
     48
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     32
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 101,
   "beforeMap": 19,
   "action": {
    "door": 10
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     126,
     0,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     32
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 102,
   "beforeMap": 19,
   "action": {
    "use": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     126,
     0,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     32
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     32,
     2,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 103,
   "beforeMap": 19,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     126,
     0,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     32
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     32,
     2,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 104,
   "beforeMap": 19,
   "action": {
    "door": 10
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     254,
     0,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     33
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 105,
   "beforeMap": 19,
   "action": {
    "disasm": {
     "slot": 2,
     "row": {
      "id": 1,
      "parentItem": 33,
      "outputs": [
       34
      ],
      "itemDisAsm": 1
     }
    }
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     254,
     0,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26,
     34
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     34,
     2,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 106,
   "beforeMap": 19,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     254,
     1,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 107,
   "beforeMap": 19,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     1,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 108,
   "beforeMap": 23,
   "action": {
    "door": 7
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 109,
   "beforeMap": 23,
   "action": {
    "use": 1
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 110,
   "beforeMap": 23,
   "action": {
    "charMenu": 1
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     26
    ],
    "heroChar": 0,
    "useDataChar": 1,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     26,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 111,
   "beforeMap": 23,
   "action": {
    "door": 9
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 112,
   "beforeMap": 23,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 113,
   "beforeMap": 19,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 114,
   "beforeMap": 15,
   "action": {
    "use": 1
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     7,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     36,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 115,
   "beforeMap": 15,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     39,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36,
     30
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     36,
     1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 116,
   "beforeMap": 15,
   "action": {
    "clearUse": true
   },
   "bank": {
    "mapId": 15,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     39,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36,
     30
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 117,
   "beforeMap": 15,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 19,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     39,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36,
     30
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 118,
   "beforeMap": 19,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     39,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36,
     30
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 119,
   "beforeMap": 23,
   "action": {
    "use": 2
   },
   "bank": {
    "mapId": 23,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     39,
     0,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36,
     30
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     30,
     2,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 120,
   "beforeMap": 23,
   "action": {
    "door": 15
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     103,
     8,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     160
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 121,
   "beforeMap": 24,
   "action": {
    "door": 16
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     231,
     8,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 122,
   "beforeMap": 24,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     231,
     8,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     16,
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     16,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 123,
   "beforeMap": 24,
   "action": {
    "door": 16
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     231,
     2,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 124,
   "beforeMap": 24,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     239,
     2,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 125,
   "beforeMap": 24,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     239,
     6,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 126,
   "beforeMap": 24,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 27,
    "room": 10,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     0,
     26,
     128,
     143,
     255,
     239,
     134,
     0,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 127,
   "beforeMap": 27,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     1,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 128,
   "beforeMap": 30,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     33,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 129,
   "beforeMap": 30,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     33,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     36,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 130,
   "beforeMap": 30,
   "action": {
    "charMenu": 2
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     33,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     36
    ],
    "heroChar": 0,
    "useDataChar": 2,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     36,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 131,
   "beforeMap": 30,
   "action": {
    "door": 4
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     41,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     41
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 132,
   "beforeMap": 30,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     41,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168
    ],
    "select": [],
    "situ": [],
    "inventory": [
     41
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     41,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 133,
   "beforeMap": 30,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     45,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [
     42
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 134,
   "beforeMap": 30,
   "action": {
    "edge": 2
   },
   "bank": {
    "mapId": 27,
    "room": 10,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     45,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [
     42
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 135,
   "beforeMap": 27,
   "action": {
    "edge": 2
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     45,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [
     42
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 136,
   "beforeMap": 24,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 20,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     45,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [
     42
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 137,
   "beforeMap": 20,
   "action": {
    "use": 0
   },
   "bank": {
    "mapId": 20,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     45,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [
     42
    ],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 1,
    "useData": [
     42,
     0,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 138,
   "beforeMap": 20,
   "action": {
    "door": 8
   },
   "bank": {
    "mapId": 20,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     125,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 139,
   "beforeMap": 20,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 24,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     125,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 140,
   "beforeMap": 24,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 27,
    "room": 10,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     125,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 141,
   "beforeMap": 27,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     61,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 142,
   "beforeMap": 30,
   "action": {
    "door": 7
   },
   "bank": {
    "mapId": 30,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     48,
     1
    ],
    "under": [],
    "char": [
     85
    ],
    "pass": [
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 0,
    "useDataChar": 0,
    "roster": [
     1,
     2,
     3
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 143,
   "beforeMap": 30,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 31,
    "room": 7,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     50,
     1
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 144,
   "beforeMap": 31,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 33,
    "room": 8,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     50,
     3
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 145,
   "beforeMap": 33,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 35,
    "room": 9,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     54,
     3
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 146,
   "beforeMap": 35,
   "action": {
    "door": 3
   },
   "bank": {
    "mapId": 37,
    "room": 10,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     54,
     3
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 147,
   "beforeMap": 37,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 38,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     54,
     7
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 148,
   "beforeMap": 38,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 38,
    "room": 11,
    "wait": null,
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     54,
     15
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [
     0,
     8
    ],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     0,
     0,
     0,
     0
    ]
   }
  },
  {
   "n": 149,
   "beforeMap": 38,
   "action": {
    "door": 2
   },
   "bank": {
    "mapId": 38,
    "room": 11,
    "wait": "gameover",
    "events": [
     249,
     55,
     223,
     215,
     127,
     224,
     0,
     4,
     26,
     128,
     143,
     255,
     239,
     134,
     189,
     54,
     15
    ],
    "under": [],
    "char": [
     0,
     85
    ],
    "pass": [
     0,
     21
    ],
    "listUp": [
     85,
     85
    ],
    "keywords": [
     170,
     170,
     136,
     40,
     160,
     170,
     160,
     34,
     170,
     2,
     0,
     128,
     0,
     34,
     128,
     10,
     168,
     8,
     128
    ],
    "select": [],
    "situ": [
     0,
     8
    ],
    "inventory": [],
    "heroChar": 4,
    "useDataChar": 4,
    "roster": [
     5,
     6,
     7
    ],
    "cursorType": 0,
    "useData": [
     -1,
     -1,
     -1
    ],
    "bgImageId": null,
    "clearCount": 0,
    "profileEndings": [
     128,
     0,
     0,
     0
    ]
   }
  }
 ],
 "terminal": {
  "kind": "gameover",
  "mapId": 38,
  "room": 11,
  "funcChunk": 14,
  "opOffset": 112,
  "gameoverId": 7,
  "gameoverKind": "time-reset (freeGameOver id in [3,9])",
  "profileEndings": [
   128,
   0,
   0,
   0
  ]
 }
};
