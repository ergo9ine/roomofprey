"""Finalize RoP2 func-opcode widths: static table; per-op viable-value set
from chunks containing exactly one free op; verify surviving combos.
"""
from __future__ import annotations

import itertools
import json
import pathlib

MANIFEST = pathlib.Path(".analysis/rop2/assets/manifest.json")
RECDIR = pathlib.Path(".analysis/rop2/analysis/records")

W = {0: 0, 1: 2, 5: 1, 6: 1, 7: 2, 10: 0, 11: 1, 12: 0, 13: 3, 14: 4, 15: 8,
     16: 1, 17: 1, 18: 2, 19: 1, 20: 0, 21: 1, 22: 1, 23: 1, 24: 1, 25: 0,
     26: 1, 27: 0, 28: 1, 29: 1, 30: 2, 31: 1, 32: 0, 33: 1,
     34: 2, 35: 6, 36: 3, 37: 0,
     38: 3, 39: 3, 40: 0, 41: 0, 42: 3, 43: 2, 44: 1, 45: 1, 46: 0,
     47: 1, 48: 1, 49: 0,
     50: 2, 51: 1, 52: 3, 53: 5, 54: 3, 55: 3, 56: 0, 57: 2, 58: 0, 59: 8,
     60: 1, 61: 2, 62: 8, 63: 0, 64: 0, 65: 6, 66: 6, 67: 1, 68: 1,
     69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 1, 77: 1}
FREE = [2, 3, 4, 8]


def load():
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    recs = {r["name"]: r for r in man["records"] if r["name"]}
    cond, func = [], []
    for name in sorted(k for k in recs if k.startswith("ms/")):
        r = recs[name]
        d = (RECDIR / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()
        off = 8
        for idx in range(2):
            width = d[idx]
            count = d[off]; off += 1
            if width > 1:
                lens = [int.from_bytes(d[off + i * 2:off + i * 2 + 2], "little") for i in range(count)]
                off += 2 * count
            else:
                lens = [d[off + i] for i in range(count)]
                off += count
            p = off
            for n in lens:
                (cond if idx == 0 else func).append(d[p:p + n]); p += n
            off = p
    return cond, func


def walk(chunk, wmap):
    p = 0
    while p < len(chunk):
        op = chunk[p]
        if op > 77:
            return False
        p += 1 + wmap[op]
    return p == len(chunk)


def main():
    cond, func = load()
    others = [ch for ch in func if walk(ch, dict(W, **{o: 0 for o in FREE})) or not set(FREE) & set(bytes_positions_dummy(ch))] if False else None
    # viable values per free op from singleton chunks
    viable = {}
    for o in FREE:
        vals = set()
        # chunks containing o but no other free op
        single = [ch for ch in func if o in set(ch) and not (set(FREE) - {o}) & set(ch)]
        for v in range(0, 9):
            wmap = dict(W)
            wmap[o] = v
            for x in FREE:
                if x != o:
                    wmap[x] = 1  # absent anyway
            wmap[9] = 0
            for ch in single:
                if walk(ch, wmap):
                    vals.add(v)
        viable[o] = sorted(vals) or list(range(9))
        print("op", o, "viable", viable[o])
    best = None
    for combo in itertools.product(*[viable[o] for o in FREE]):
        wmap = dict(W)
        wmap[9] = 0
        for o, v in zip(FREE, combo):
            wmap[o] = v
        fails = sum(1 for ch in func if not walk(ch, wmap))
        print("combo", combo, "failures", fails)
        if fails == 0:
            best = wmap
            break
    if best:
        out = {"widths": {str(k): best[k] for k in sorted(best)},
               "funcChunks": len(func), "condChunks": len(cond),
               "verifiedAllFuncEOF": True}
        pathlib.Path(".analysis/rop2/native/funcwidths.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
        print("WROTE funcwidths.json:", {k: best[k] for k in FREE})
    else:
        print("no combo verified")


def bytes_positions_dummy(ch):
    return set()


if __name__ == "__main__":
    main()
