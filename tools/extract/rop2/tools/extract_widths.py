"""Mechanical RoP2 func width extraction from raw ARM dispatch disassembly.

Parses dispatch-bodies.txt: jump table entries at 0x3e9f0+4*op (real op 0..76
after verifying the fall-through default sits at 0x3eb4c region end / or
0x3e9ec). For each op body: folds mov r0,#K (subtype override), counts
Token_get(n)/Token_getByte in the body, then applies handler semantics:
  setMovePos -> T[real-1]
  setParam1  -> 1 (getByte)
  setItemScript(K) -> 1 for K in {0x1e,0x1f}
  setObjScript(K) -> {0x21:4,0x22:2,0x23:6,0x24:3}[K-?]... arms by K
  setTextScript(K) -> bitmasks idx=K-0x25
  setScreenEffect(K) -> token table idx=K-0x31
  setSelect(K) -> 8 if K==0x40 else 6
  setSwitch(K) -> guard table
"""
from __future__ import annotations

import json
import re
import pathlib
import sys

TXT = pathlib.Path(".analysis/rop2/native/dispatch-bodies.txt").read_text(encoding="utf-8")
# isolate ROP2 section
rop2 = TXT.split("########## ROP1")[0]
lines = [ln for ln in rop2.splitlines() if re.match(r"^[0-9a-f]{8} ", ln)]
ins = []
for ln in lines:
    addr = int(ln[:8], 16)
    rest = ln[8:].strip()
    mm = re.match(r"^(\S+)\s+(.*)$", rest)
    ins.append((addr, mm.group(1), mm.group(2)))
byaddr = {a: (m, o) for a, m, o in ins}
idxof = {a: i for i, (a, _, _) in enumerate(ins)}

# table: find `addls` in onFunctions
add_a = None
for i, (a, m, o) in enumerate(ins):
    if m == "addls" and "pc, pc" in o and a >= 0x3e9c0:
        add_a = a
        break
base = (add_a + 8)  # ARM pc after addls
maxop = None
for a, m, o in ins:
    if a == add_a - 4:
        maxop = int(re.search(r"#(0x[0-9a-f]+|\d+)", o).group(1), 0)

MOVES = {4, 5, 5, 0, 0, 0, 4, 5}  # T[0..7]=(4,5,5,0,0,0,4,5)
T = [4, 5, 5, 0, 0, 0, 4, 5]
FX_TOK = {0: 2, 1: 2, 2: 1, 3: 3, 4: 5, 5: 3, 6: 2, 7: 0, 8: 2, 9: 0, 10: 8, 11: 1, 12: 2, 13: 8}
TXT_TOK = {}
for idx in range(9):
    bit = 1 << idx
    if bit & 0x51:
        TXT_TOK[idx] = 2
    elif bit & 0x26:
        TXT_TOK[idx] = 3
    elif bit & 0x180:
        TXT_TOK[idx] = 1
    else:
        TXT_TOK[idx] = 0
OBJ_ARM = {0x21: 4, 0x22: 2, 0x23: 6, 0x24: 3}
SW = {68: 2, 69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 2}


def fold_body(start):
    """Scan body instructions: returns (width, handler, subtypeK)."""
    reg = {}
    i = idxof[start]
    width = 0
    handler = None
    K = None
    for a, m, o in ins[i:]:
        if a >= start + 0x60 or (m == "pop" and "pc" in o):
            break
        mm = re.match(r"^mov\s+(r\d+), #(0x[0-9a-f]+|\d+)$", f"{m} {o}")
        if mm:
            reg[mm.group(1)] = int(mm.group(2), 0)
        if m in ("and", "orr", "mov") and o.startswith("r0, r0, #0xff"):
            continue
        if m == "bl":
            tgt = int(re.search(r"0x([0-9a-f]+)", o).group(1), 16)
            name = FUNC.get(tgt & ~1, "")
            if name == "Token_get":
                width += reg.get("r2", -1)
            elif name == "Token_getByte":
                width += 1
            elif name == "EventMgr_setMovePos":
                handler = "move"
                break
            elif name == "EventMgr_setParam1":
                handler = "param1"
                break
            elif name == "EventMgr_setItemScript":
                handler = "item"
                break
            elif name == "EventMgr_setObjScript":
                handler = "obj"
                break
            elif name == "EventMgr_setTextScript":
                handler = "text"
                break
            elif name == "EventMgr_setScreenEffect":
                handler = "fx"
                break
            elif name == "EventMgr_setSelect":
                handler = "sel"
                break
            elif name == "EventMgr_setSwitch":
                handler = "sw"
                break
            if name in ("UM_ByteToInt16", "UM_ByteToInt32"):
                continue
        # tail b <handler in-range> without bl?
        if m == "b" and "#" in o:
            t = int(o.lstrip("#"), 16)
            name = FUNC.get(t & ~1, "")
            if name == "EventMgr_setScreenEffect":
                handler = "fx"
                break
    # subtype override: last mov r0,#K before the bl to a handler
    mm = None
    for a2, m2, o2 in ins[i:idxof[start + 0x60] if (idxof[start + 0x60] if start + 0x60 in byaddr else len(ins)) else len(ins)]:
        m3 = re.match(r"^mov\s+r0, #(0x[0-9a-f]+|\d+)$", f"{m2} {o2}")
        if m3 and handler:
            K = int(m3.group(1), 0)
            break
    return width, handler, K


FUNC = {}
for ln in rop2.splitlines():
    mm = re.match(r"^[0-9a-f]{8} bl\s+#(0x[0-9a-f]+)\s+(\S+)", ln)
    if mm:
        FUNC[int(mm.group(1), 16)] = mm.group(2)

W = {}
for op in range(maxop + 1):
    slot = base + 4 * op
    m, o = byaddr[slot]
    assert m.startswith("b"), (hex(slot), m, o)
    tgt = int(o.lstrip("#"), 16)
    width, handler, K = fold_body(tgt)
    if handler == "move":
        r = K if K is not None else op
        width += (T[r - 1] if 1 <= r <= 8 else 0)
    elif handler == "param1":
        width += 1
    elif handler == "item":
        width += 1
    elif handler == "obj":
        r = K if K is not None else op
        width += OBJ_ARM.get(r, 0)
    elif handler == "text":
        r = K if K is not None else op
        width += TXT_TOK.get(r - 0x25, 0)
    elif handler == "fx":
        r = K if K is not None else op
        width += FX_TOK.get(r - 0x31, 0)
    elif handler == "sel":
        r = K if K is not None else op
        width += (8 if r == 0x40 else 6)
    elif handler == "sw":
        r = K if K is not None else op
        width += SW.get(r, 0)
    W[op] = width

print("maxop", maxop)
print(json.dumps({str(k): W[k] for k in sorted(W)}))
