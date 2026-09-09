"""Static-repair width solver: begin from dispatcher-proven table; repeatedly
try small width perturbations that fix the most currently-failing chunks
(ties: prefer keeping static values). Converges to the true geometry.
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from funcwidths_anneal import load  # noqa: E402

STATIC = {0: 0, 1: 2, 5: 1, 6: 1, 7: 2, 10: 0, 11: 1, 12: 0, 13: 3, 14: 4, 15: 8,
          16: 1, 17: 1, 18: 2, 19: 1, 20: 0, 21: 1, 22: 1, 23: 1, 24: 1, 25: 0,
          26: 1, 27: 0, 28: 1, 29: 1, 30: 2, 31: 1, 32: 0, 33: 1,
          34: 2, 35: 6, 36: 3, 37: 0,
          38: 3, 39: 3, 40: 0, 41: 0, 42: 3, 43: 2, 44: 1, 45: 1, 46: 0,
          47: 1, 48: 1, 49: 0,
          50: 2, 51: 1, 52: 3, 53: 5, 54: 3, 55: 3, 56: 2, 57: 1, 58: 0, 59: 8,
          60: 1, 61: 2, 62: 8, 63: 0, 64: 0, 65: 6, 66: 6, 67: 1, 68: 1,
          69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 1, 77: 1}


def fails(func, W):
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
    W = {o: STATIC.get(o, 4) for o in range(78)}
    f = fails(func, W)
    print("start fails", len(f), file=sys.stderr)
    for step in range(80):
        if not f:
            break
        bestmove = None
        for op in range(78):
            cur = W[op]
            for v in range(0, 13):
                if v == cur:
                    continue
                W[op] = v
                ff = len(fails(func, W))
                W[op] = cur
                if bestmove is None or ff < bestmove[0]:
                    bestmove = (ff, op, v)
        # only apply if improves, OR if equal and moves toward static-uncertain ops
        if bestmove[0] < len(f):
            _, op, v = bestmove
            W[op] = v
            f = fails(func, W)
            print(f"step {step}: op {op} {STATIC.get(op)}->{v}, fails {len(f)}", file=sys.stderr)
        else:
            # two-op moves for coupled widths (e.g. movepos family): try pairs
            improved = False
            for op1 in range(78):
                if improved:
                    break
                for v1 in range(0, 13):
                    if v1 == W[op1]:
                        continue
                    W[op1] = v1
                    for op2 in range(op1 + 1, 78):
                        for v2 in range(0, 13):
                            if v2 == W[op2]:
                                continue
                            W[op2] = v2
                            ff = len(fails(func, W))
                            if ff < len(f):
                                print(f"step {step}: pair ({op1}->{v1},{op2}->{v2}) fails {ff}", file=sys.stderr)
                                improved = True
                                break
                            W[op2] = STATIC.get(op2, 0) if v2 != W[op2] else W[op2]
                        if improved:
                            break
                        W[op2] = STATIC.get(op2, 0)
                    if improved:
                        break
                    W[op1] = STATIC.get(op1, 0)
            if not improved:
                print("stalled at", len(f), file=sys.stderr)
                break
    f = fails(func, W)
    out = {"failures": len(f), "widths": {str(k): W[k] for k in sorted(W)},
           "changed_from_static": {str(k): [STATIC.get(k), W[k]] for k in sorted(STATIC) if STATIC.get(k) != W[k]}}
    pathlib.Path(".analysis/rop2/native/funcwidths-repaired.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(json.dumps(out["widths"]))
    print("failures:", len(f), "changed:", out["changed_from_static"], file=sys.stderr)


if __name__ == "__main__":
    main()
