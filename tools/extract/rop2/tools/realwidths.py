"""RoP2 REAL func width table: real op = dispfinger-printed index - 1 (the
printed case list started at the out-of-range fall-through branch). All
handler-internal subtype constants (mov r0,#K / cmp #0x25 / #0x31 / #0x44 /
#0x40 / #0x21 / #0x1e / #0x1f) apply to REAL opcodes. Verify over the corpus.
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from funcwidths_anneal import load  # noqa: E402

# widths by REAL opcode 0..76, from dispatcher bodies (raw disasm evidence)
W = {
    0: 2,   # Map_setFocusObject (printed1 body: Token_get 2)
    1: 4, 2: 5, 3: 5, 7: 4, 8: 5,   # setMovePos family: T[real-1], T=(4,5,5,0,0,0,4,5)
    4: 1,   # Map_setZoomOut get1 (printed5)
    5: 1,   # setParam1 (printed6): getByte
    6: 2,   # printed7: get2 Map_setFlashLightZoom
    9: 0,   # printed10 Cursor_moveCenter
    10: 1,  # printed11: get1 -> str [r6,#4] DEFERRED MAP
    11: 0, 12: 3, 13: 4, 14: 8,   # printed12..15: setEffectImage free/get3/get4/get8
    15: 1,  # GAMEOVER (printed16): arg=kind*100+endingId; setSwitchEndOn+loadGameOver
    16: 1, 17: 2,
    18: 1,  # MINIGAME (printed19): id 0..17
    19: 0, 20: 2, 21: 1, 22: 1, 23: 1, 24: 0,
    25: 1, 26: 0, 27: 1,
    28: 1,  # printed29 setParam1 (flashlight)
    29: 2,  # printed30: two global bytes
    30: 1, 31: 1, 32: 1,
    33: 4, 34: 2, 35: 6, 36: 3,   # setObjScript real arms (idx=op-0x21): motion/door/move/show
    37: 2, 38: 3, 39: 3, 40: 0,   # text ops (idx=op-0x25 masks) + printed41 FACE
    41: 2, 42: 3, 43: 2, 44: 1, 45: 1,
    46: 1,  # printed47
    47: 1,  # printed48 Map_changeMapImage
    48: 0,  # printed49 title img
    49: 2, 50: 2, 51: 1, 52: 3, 53: 5, 54: 3, 55: 3,   # screen effects: token idx=op-0x31
    56: 1, 57: 2, 58: 0, 59: 8, 60: 1, 61: 2, 62: 8,
    63: 0,  # printed64 udada
    64: 8, 65: 6,   # setSelect cmp #0x40
    66: 1, 67: 1,   # setParam1 (printed 67,68)
    68: 2, 69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 2,  # setSwitch family; 70=ENDING
    77: 2,  # real op77 -> setSwitchSitu
}


def main():
    cond, func = load()
    maxop = max(W)
    bad = []
    for i, ch in enumerate(func):
        p = 0
        n = len(ch)
        while p < n:
            op = ch[p]
            if op > maxop:
                break
            p += 1 + W[op]
        if p != n:
            bad.append(i)
    print("REAL table failures:", len(bad), "of", len(func))
    if bad:
        for i in bad[:8]:
            ch = func[i]
            p = 0
            while p < len(ch) and ch[p] <= maxop:
                p += 1 + W[ch[p]]
            print(" fail", i, "len", len(ch), "stop", p, "byte", ch[p] if p < len(ch) else 'EOF', "hex", ch[:16].hex(" "))
        return
    out = {"widths": {str(k): W[k] for k in sorted(W)}, "funcChunks": len(func), "failures": 0,
           "maxOp": maxop}
    pathlib.Path(".analysis/rop2/native/funcwidths.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    print("WROTE funcwidths.json")


if __name__ == "__main__":
    main()
