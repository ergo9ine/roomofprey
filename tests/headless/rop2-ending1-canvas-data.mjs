/* Generated from .analysis/rop2/routes/ending-1.json (VERIFIED-MODEL, zero loader enters).
 * Frozen as native-canvas route data for fresh-chain-rop2-ending1-canvas.
 * 2026-12-03 correction: scene-3 situation prerequisite (C2/F4, C3/F9, C5/F18,
 * C13/F32 -> situSwitch[4,1]) inserted before the native '*' C11/F38 step.
 */
export const ROP2_ENDING1_CANVAS_ROUTE = {
  "ending": 1,
  "title": "무모한 탈출",
  "route": "류태현 루트",
  "subtitle": "스스로 불러온 위험",
  "kind": "death (op15): GameFrame_loadGameOver (single fixed gameover presentation; ending title drawn from d/DI_5 via [interp+0x45e])",
  "status": "VERIFIED-MODEL",
  "site": {
    "scene": 8,
    "room": 0,
    "funcChunk": 15,
    "byteOffset": 99,
    "op": 15,
    "arg": 1
  },
  "trigger": [
    "C15 (script event id; no door/sprite record - dispatched by zone/select/minigame handler)"
  ],
  "bankBit": {
    "bankBytes": 4,
    "lsbFirst": true,
    "byte": 0,
    "mask": 2,
    "addressing": "byte=id>>3 bit=id&7 (GameData_setSwitchEndOn/getSwitchEnd)"
  },
  "prefix": {
    "id": "nav-ending-1",
    "note": "opening -> real door/edge/merge/character-switch navigation from new game (op46 @0x3f084 in-engine transitions + CharSelMenu @0x2ffdc actor beats), no loader-frame enter"
  },
  "facade": "RoP2GameSession legal verbs only: inspect (door/object/zone OK-key @0x3f9e8 trigger 1), moveEdge (onMsgMoveEdge @0x3f994 + canMoveMap @0x398e8), combineSlots (QuickMenu merge @0x57f4c → @0x6f6f0 → Cursor_setItemCursor @0x30280), disassembleSlot (QuickMenu disasm @0x57e4c → @0x57f34 → @0x6f6f0 → @0x30280), charMenuSelect (CharSelMenu OK @0x2ffdc → GameData_setUseChar @0x400d0 re-homes the item-use actor _useData+3; roster getCountEnableChar @0x40a20 mode 0 over the op22 pass-char bank @0xa1460), loadMap (loader-frame scene entry — kept only for genuinely non-navigable hops; the in-engine transition is op46 @0x3f084, G1 closed), dispatchEvent (checkAndDoEvent @0x3f938), advanceDialogue, dismissPopup, respondSelect, resolveMinigame (MiniGame_ExitMiniGame @0x67ee8 verdict), selectUseSlot (item-use cursor @0x5888c→@0x30280; equipping re-homes the actor on the hero @0x5897c), tick. No direct switch writes; every bit change is a VM opcode or typed engine-handoff effect.",
  "navigation": {
    "navigated": true,
    "inEngineTransitions": 10,
    "facadeEnters": 0,
    "note": "FULL NAVIGATION: new game -> real door/edge/merge/disasm/CHARACTER-SWITCH navigation (op46 _mapToLoad transitions @0x3f084; cond-6 doors opened by acting as the gated actor via CharSelMenu OK @0x2ffdc -> setUseChar @0x400d0, roster op22 @0x3ec30 -> _switchPassCharIdx @0xa1460) -> ending, ZERO loader enters."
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
        "trigger": 255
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
        "edge": 2
      },
      "bank": {
        "mapId": 9,
        "room": 1,
        "wait": null,
        "events": [
          249,
          55,
          223,
          215,
          127,
          224,
          1,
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
      "n": 75,
      "beforeMap": 9,
      "action": {
        "edge": 2
      },
      "bank": {
        "mapId": 8,
        "room": 0,
        "wait": null,
        "events": [
          249,
          55,
          223,
          215,
          127,
          224,
          3,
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
      "n": 76,
      "beforeMap": 8,
      "action": {
        "door": 6
      },
      "bank": {
        "mapId": 8,
        "room": 0,
        "wait": "gameover",
        "events": [
          249,
          55,
          223,
          215,
          127,
          224,
          3,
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
          2,
          0,
          0,
          0
        ]
      }
    }
  ],
  "terminal": {
    "kind": "gameover",
    "mapId": 8,
    "room": 0,
    "funcChunk": 15,
    "opOffset": 99,
    "gameoverId": 1,
    "gameoverKind": "plain (single gameover presentation)",
    "profileEndings": [
      2,
      0,
      0,
      0
    ]
  },
  "nativePrerequisite": {
    "event": "scene 3 C11 -> F38",
    "hostTrigger": "idle '*' (GameFrame_KeyProc @0x44f94) -> EventMgr_checkAndDoEvent(-1,11), gated by _isSituOn = GameData_checkSituSwOn @0x41b70 (each-map situ switch)",
    "arming": "scene 3 C2/F4 (event 23) + C3/F9 (event 24) + C5/F18 (event 25) -> C13/F32 (event 26 + event 80 + situSwitch[4,1]); ordinary world taps, no direct dispatch",
    "select": "F38 select row 1 -> C15/F37 (event 28), matching the frozen route bank and later C4/F17 pipe step",
    "note": "The prior frozen step 38 jumped straight to C11 without the three other object examinations; the host star handler was correct and was not changed. Scene-4 event 15 additionally needs the C3/F9 switch (sprite index 0 action 1 + event 33) before the fallen-button sprite is hittable."
  },
  "routeCorrection": "Inserted four ordinary scene-3 event examinations before the situation key, and replaced the frozen dispatch(2,1) map-edge shortcuts with ordinary DOWN edge walks (moveEdge 2 -> checkAndDoEvent(255,1)); all later banks re-frozen from the production VM replay. No loader enter, no console verb, no direct switch write."
};
