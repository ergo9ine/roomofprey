/* Generated from the current production RoP2 VM replay of the ending-4 guide.
 * Native corrections, each re-frozen from the production VM and proven on the
 * ordinary production canvas by the sibling ending-1/2/3 lanes:
 *  - scene-3 situation arming (C2/F4, C3/F9, C5/F18, C13/F32) before the
 *    gated '*' C11/F38 story (the same prerequisite ending 1/2 needed);
 *  - scene-4 C3/F9 button switch before the fallen-button tap (C15);
 *  - scene-3/7 DOWN edge walks instead of model dispatchEvent(2,1);
 *  - scene-15 F28 reveal and the 27+28 -> 29 merge (ending-2-corrected);
 *  - ending-4 map-23 C7 default F7 object-7 inspection (sets events 97+98,
 *    required by the map-24 C8 branch table);
 *  - the frozen loader enter:24 is replaced by the real conditional chapter
 *    chain: scene23 C9/F15 (item26 -> item36), scene15 C8/F19 (item36 ->
 *    item30 + event101), the native ItemPop combine-arm disarms the cursor,
 *    then scene23 C15/F21 (event101 + item30) runs MAP_CHANGE[24];
 *  - map 24's entry op28[10] arms the real 10-minute chapter clock; the
 *    ending-4 map-24 C16/C8 door chain runs 24 -> 27, the 5-minute alarm
 *    walks 27 -> 28, and the expiry dispatches C13/F13 GAMEOVER[4].
 * Zero loader enters; every bank is the production VM replay. */
export const ROP2_ENDING4_CANVAS_ROUTE = {
 "ending": 4,
 "title": "화염",
 "route": "모든 루트",
 "subtitle": "끝나버린 시간",
 "kind": "death (op15) TIME-GAMEOVER variant: scene 28 C13 timer expiry -> F13 op15[4]",
 "status": "VERIFIED-MODEL",
 "site": {
  "scene": 28,
  "room": 10,
  "funcChunk": 13,
  "byteOffset": 67,
  "op": 15,
  "arg": 4
 },
 "prefix": {
  "id": "hub-walk-ending-4",
  "note": "current-tree native canvas path: the proven ending-3 corrected prefix through map 23, the ending-4 map-23 C7/F7 object-7 switch (events 97+98), the real conditional chapter chain scene23 C9/F15 -> scene15 C8/F19 -> scene23 C15/F21 -> MAP_CHANGE[24], then the ending-4 map-24 C16/C8 door chain 24 -> 27 and the real 10-minute chapter clock (5-minute alarm 27 -> 28, expiry C13 -> GAMEOVER[4]); zero loader enters"
 },
 "navigation": {
  "navigated": true,
  "inEngineTransitions": 13,
  "facadeEnters": 0,
  "note": "Every map change is an ordinary canvas hotspot dispatch (op46/edge). The frozen guide loader enter:24 is replaced by the real scene23 -> scene19 -> scene15 -> scene19 -> scene23 conditional chapter chain. ZERO loader enters."
 },
 "picks": [
  0,
  1,
  1,
  1,
  1,
  1,
  1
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
   },
   "source": "r3:1"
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
   },
   "source": "r3:2"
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
   },
   "source": "r3:3"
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
   },
   "source": "r3:4"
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
   },
   "source": "r3:5"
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
   },
   "source": "r3:6"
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
   },
   "source": "r3:7"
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
   },
   "source": "r3:8"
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
   },
   "source": "r3:9"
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
   },
   "source": "r3:10"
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
   },
   "source": "r3:11"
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
   },
   "source": "r3:12"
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
   },
   "source": "r3:13"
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
   },
   "source": "r3:14"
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
   },
   "source": "r3:15"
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
   },
   "source": "r3:16"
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
   },
   "source": "r3:17"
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
   },
   "source": "r3:18"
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
   },
   "source": "r3:19"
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
   },
   "source": "r3:20"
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
   },
   "source": "r3:21"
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
   },
   "source": "r3:22"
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
   },
   "source": "r3:23"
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
   },
   "source": "r3:24"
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
   },
   "source": "r3:25"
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
   },
   "source": "r3:26"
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
   },
   "source": "r3:27"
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
   },
   "source": "r3:28"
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
   },
   "source": "r3:29"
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
   },
   "source": "r3:30"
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
   },
   "source": "r3:31"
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
   },
   "source": "r3:32"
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
   },
   "source": "r3:33"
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
   },
   "source": "r3:34"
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
   },
   "source": "r3:35"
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
   },
   "source": "r3:36"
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
   },
   "source": "r3:37"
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
   },
   "source": "r3:38"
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
   },
   "source": "r3:39"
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
   },
   "source": "r3:40"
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
   },
   "source": "r3:41"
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
   },
   "source": "r3:42"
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
   },
   "source": "r3:43"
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
   },
   "source": "r3:44"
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
   },
   "source": "r3:45"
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
   },
   "source": "r3:46"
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
   },
   "source": "r3:47"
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
   },
   "source": "r3:48"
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
   },
   "source": "r3:49"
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
   },
   "source": "r3:50"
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
   },
   "source": "r3:51"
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
   },
   "source": "r3:52"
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
   },
   "source": "r3:53"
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
   },
   "source": "r3:54"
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
   },
   "source": "r3:55"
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
   },
   "source": "r3:56"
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
   },
   "source": "r3:57"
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
   },
   "source": "r3:58"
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
   },
   "source": "r3:59"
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
   },
   "source": "r3:60"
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
   },
   "source": "r3:61"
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
   },
   "source": "r3:62"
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
   },
   "source": "r3:63"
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
   },
   "source": "r3:64"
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
   },
   "source": "r3:65"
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
   },
   "source": "r3:66"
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
   },
   "source": "r3:67"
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
   },
   "source": "r3:68"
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
   },
   "source": "r3:69"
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
   },
   "source": "r3:70"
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
   },
   "source": "r3:71"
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
   },
   "source": "r3:72"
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
   },
   "source": "r3:73"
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
   },
   "source": "r3:74"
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
   },
   "source": "r3:75"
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
   },
   "source": "r3:76"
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
   },
   "source": "r3:77"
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
   },
   "source": "r3:78"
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
   },
   "source": "r3:79"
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
   },
   "source": "r3:80"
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
   },
   "source": "r3:81"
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
   },
   "source": "r3:82"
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
   },
   "source": "r3:83"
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
   },
   "source": "r3:84"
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
   },
   "source": "r3:85"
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
   },
   "source": "r3:86"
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
   },
   "source": "r3:87"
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
   },
   "source": "r3:88"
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
   },
   "source": "r3:89"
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
   },
   "source": "r3:90"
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
   },
   "source": "r3:91"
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
   },
   "source": "r3:92"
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
   },
   "source": "r3:93"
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
   },
   "source": "r3:94"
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
   },
   "source": "r3:95"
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
   },
   "source": "r3:96"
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
   },
   "source": "r3:97"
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
   },
   "source": "r3:98"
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
   },
   "source": "r3:99"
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
   },
   "source": "r3:100"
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
   },
   "source": "r3:101"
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
   },
   "source": "r3:102"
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
   },
   "source": "r3:103"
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
   },
   "source": "r3:104"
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
   },
   "source": "r3:105"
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
   },
   "source": "r3:106"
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
   },
   "source": "r3:107"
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
   },
   "source": "ending4:102"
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
   },
   "source": "r3:108"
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
   },
   "source": "r3:109"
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
   },
   "source": "r3:110"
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
   },
   "source": "r3:111"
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
   },
   "source": "r3:112"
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
   },
   "source": "r3:113"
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
   },
   "source": "r3:114"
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
   },
   "source": "r3:115"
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
   },
   "source": "r3:116"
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
   },
   "source": "r3:117"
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
   },
   "source": "r3:118"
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
   },
   "source": "r3:119"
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
   },
   "source": "ending4:105"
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
   },
   "source": "ending4:106"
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
   },
   "source": "ending4:107"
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
   },
   "source": "ending4:108"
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
   },
   "source": "ending4:109"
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
   },
   "source": "ending4:110"
  },
  {
   "n": 127,
   "beforeMap": 27,
   "action": {
    "waitTimer": "expire"
   },
   "bank": {
    "mapId": 28,
    "room": 10,
    "wait": "gameover",
    "events": [
     249,
     55,
     223,
     215,
     127,
     240,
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
     16,
     0,
     0,
     0
    ]
   },
   "source": "ending4:111"
  }
 ]
};
