/* Generated from .analysis/rop2/routes/ending-0.json (guide) + native corrections.
 * Frozen early route steps 0..37; the corrected tail is executed explicitly by
 * rop2-ending0-canvas.mjs (map3 gadget/situ -> map14, map4, map6 optional chain,
 * map5 door-lock minigame). ZERO loader enters in the native execution.
 */
export const ROP2_ENDING0_CANVAS_ROUTE = {
  "ending": 0,
  "title": "위험한 선구안",
  "route": "류태현 루트",
  "subtitle": "앞선 행동이 부른 비극",
  "kind": "death (op15): GameFrame_loadGameOver (single fixed gameover presentation; ending title drawn from d/DI_5 via [interp+0x45e])",
  "status": "VERIFIED-MODEL",
  "sourceGuide": ".analysis/rop2/routes/ending-0.json",
  "site": {
    "scene": 5,
    "room": 5,
    "funcChunk": 3,
    "byteOffset": 130,
    "op": 15,
    "arg": 0
  },
  "trigger": [
    "C0 room-entry/idle scan (cursor zones + switch gates)"
  ],
  "bankBit": {
    "bankBytes": 4,
    "lsbFirst": true,
    "byte": 0,
    "mask": 1,
    "addressing": "byte=id>>3 bit=id&7 (GameData_setSwitchEndOn/getSwitchEnd)"
  },
  "prefix": {
    "id": "hub-walk-ending-0",
    "note": "new game -> G7 beam-solved hub walk (prologue quiz answers unlock the op22[1] roster; pipe maze crossed by ACTING AS chars 1/2 via CharSelMenu) -> guided best-first walk segments -> 1 documented loader enter(s)"
  },
  "navigation": {
    "navigated": true,
    "inEngineTransitions": 6,
    "facadeEnters": 0,
    "note": "corrected native-canvas execution: zero loader enters; the frozen guide enter:5 at old step 58 is replaced by the in-engine map6 door3 chain (C3/F10 event43 then C3/F9 op46[5]); map3->map14 uses C11/F38 select option 0 -> F36 op46[14]"
  },
  "picks": [
    0,
    1,
    1,
    1,
    1,
    1,
    0,
    {
      "mg": "success"
    }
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
    }
  ],
  "corrections": {
    "map3": "four gadget events 2/3/5/13 arm situ (C13/F32); situation C11/F38 select row 0 -> C15/F36 (event27 + item12 + op46[14])",
    "map14": "char2 + use item12 at door event4 -> C4/F15 (event30); door event4 again -> C4/F16 op46[4]",
    "map4": "event4/12/13/15 pickups; merge 15+17 -> 18; char2 + use18 at event8 -> C8/F23; char1 + use16 at event3 -> C3/F13; event2 -> C2/F6; event15 -> C15/F32; event2 -> C2/F8 op46[6]",
    "map6": "event2 -> C2/F6 event39; event6 -> F15 item19; char5 + use19 at event7 -> F19 event40; event10 -> F31 item20; use20 at event8 -> F26 situ; * -> C11/F33 event41; char5 + use20 at event7 -> F21 item19; merge 19+20 -> 21; char7 + use21 at event8 -> F28 item22; use22 at door3 -> F10 event43; door3 -> F9 op46[5]",
    "map5": "entry F0 sets event70; zone8 C8/F14 starts Digi slot2 [9,6,1]; success sets event53, reload C0 arm3 event70+53 -> F3 op15[0]"
  }
};
