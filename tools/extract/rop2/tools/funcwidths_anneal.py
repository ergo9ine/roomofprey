"""Robust global width search: coordinate descent + random restarts over the
full 2595-chunk corpus. Widths 0..12. Reports best table and failing chunks.
"""
from __future__ import annotations

import json
import pathlib
import random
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


def walkable(ch, W):
    p = 0
    n = len(ch)
    while p < n:
        op = ch[p]
        if op > 77:
            return False
        p += 1 + W[op]
    return p == n


def count_fail(func, W):
    return sum(1 for ch in func if not walkable(ch, W))


STATIC = {0: 0, 1: 2, 5: 1, 6: 1, 7: 2, 10: 0, 11: 1, 12: 0, 13: 3, 14: 4, 15: 8,
          16: 1, 17: 1, 18: 2, 19: 1, 20: 0, 21: 1, 22: 1, 23: 1, 24: 1, 25: 0,
          26: 1, 27: 0, 28: 1, 29: 1, 30: 2, 31: 1, 32: 0, 33: 1,
          34: 2, 35: 6, 36: 3, 37: 0,
          38: 3, 39: 3, 40: 0, 41: 0, 42: 3, 43: 2, 44: 1, 45: 1, 46: 0,
          47: 1, 48: 1, 49: 0,
          50: 2, 51: 1, 52: 3, 53: 5, 54: 3, 55: 3, 56: 2, 57: 1, 58: 0, 59: 8,
          60: 1, 61: 2, 62: 8, 63: 0, 64: 0, 65: 6, 66: 6, 67: 1, 68: 1,
          69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 1, 77: 1}


def main():
    cond, func = load()
    # frequency-ordered ops: fix the hot ops first
    from collections import Counter
    cnt = Counter()
    for ch in func:
        p = 0
        seen = set()
        while p < len(ch):
            op = ch[p]
            if op > 77:
                break
            if op not in seen:
                cnt[op] += 1
                seen.add(op)
            p += 1 + STATIC.get(op, 0)
    order = [o for o, _ in cnt.most_common()]
    order += [o for o in range(78) if o not in cnt]
    best = None
    rng = random.Random(7)
    for restart in range(6):
        W = {o: STATIC.get(o, 4) for o in range(78)}
        if restart:
            for o in order[:30]:
                if rng.random() < 0.3:
                    W[o] = rng.randint(0, 8)
        improved = True
        while improved:
            improved = False
            for op in order:
                cur = W[op]
                bv, bf = cur, count_fail(func, W)
                for v in range(0, 13):
                    if v == cur:
                        continue
                    W[op] = v
                    f = count_fail(func, W)
                    if f < bf:
                        bf, bv = f, v
                    if bf == 0:
                        break
                W[op] = bv
                if bv != cur:
                    improved = True
            f = count_fail(func, W)
            if best is None or f < best[0]:
                best = (f, dict(W))
            if f == 0:
                break
        print("restart", restart, "fails", count_fail(func, W), file=sys.stderr)
        if best[0] == 0:
            break
    f, W = best
    print("best failures:", f, file=sys.stderr)
    print(json.dumps({str(k): W[k] for k in sorted(W)}))
    pathlib.Path(".analysis/rop2/native/funcwidths-best.json").write_text(json.dumps(
        {"failures": f, "widths": {str(k): W[k] for k in sorted(W)}}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
