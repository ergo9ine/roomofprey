"""Coordinate-descent finalizer for RoP2 func widths, seeded from the
static disassembly table; every repair must strictly reduce corpus failures.
"""
from __future__ import annotations

import json
import pathlib
import sys

MANIFEST = pathlib.Path(".analysis/rop2/assets/manifest.json")
RECDIR = pathlib.Path(".analysis/rop2/analysis/records")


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


def failures(func, W):
    out = []
    for i, ch in enumerate(func):
        p = 0
        n = len(ch)
        ok = True
        while p < n:
            op = ch[p]
            if op > 77:
                ok = False
                break
            p += 1 + W[op]
        if p != n:
            ok = False
        if not ok:
            out.append(i)
    return out


def main():
    cond, func = load()
    W = {0: 0, 1: 2, 5: 1, 6: 1, 7: 2, 10: 0, 11: 1, 12: 0, 13: 3, 14: 4, 15: 8,
         16: 1, 17: 1, 18: 2, 19: 1, 20: 0, 21: 1, 22: 1, 23: 1, 24: 1, 25: 0,
         26: 1, 27: 0, 28: 1, 29: 1, 30: 2, 31: 1, 32: 0, 33: 1,
         34: 2, 35: 6, 36: 3, 37: 0,
         38: 3, 39: 3, 40: 0, 41: 0, 42: 3, 43: 2, 44: 1, 45: 1, 46: 0,
         47: 1, 48: 1, 49: 0,
         50: 2, 51: 1, 52: 3, 53: 5, 54: 3, 55: 3, 56: 2, 57: 1, 58: 0, 59: 8,
         60: 1, 61: 2, 62: 8, 63: 0,
         64: 0, 65: 6, 66: 6, 67: 1, 68: 1,
         69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 1, 77: 1}
    for o in (2, 3, 4, 8, 9):
        W[o] = 4
    for op in range(78):
        W.setdefault(op, 0)
    fails = failures(func, W)
    print("seed failures:", len(fails), "/", len(func), file=sys.stderr)
    improved = True
    rounds = 0
    while improved and rounds < 40:
        improved = False
        rounds += 1
        for op in sorted(range(78), key=lambda o: W[o]):
            cur = W[op]
            for v in range(0, 10):
                if v == cur:
                    continue
                W[op] = v
                f2 = failures(func, W)
                if len(f2) < len(fails):
                    fails = f2
                    cur = v
                    improved = True
                W[op] = cur
            W[op] = cur
        print(f"round {rounds}: failures {len(fails)}", file=sys.stderr)
        if not fails:
            break
    out = {"widths": {str(k): W[k] for k in sorted(W)},
           "funcChunks": len(func), "condChunksSeen": len(cond),
           "verifyFailures": len(fails)}
    pathlib.Path(".analysis/rop2/native/funcwidths.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(json.dumps({k: W[k] for k in sorted(W)}))
    for i in fails[:10]:
        ch = func[i]
        p = 0
        while p < len(ch) and ch[p] <= 77 and p + 1 + W[ch[p]] <= len(ch):
            p += 1 + W[ch[p]]
        print("fail chunk", i, "at", p, "op", ch[p] if p < len(ch) else None, ch[:20].hex(" "))


if __name__ == "__main__":
    main()
