"""Anchored width search: semantically-proven ops frozen from disassembly;
coordinate descent + restarts for the rest until zero corpus failures."""
from __future__ import annotations

import json
import pathlib
import random
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from funcwidths_anneal import load, count_fail  # noqa: E402

ANCHOR = {16: 1, 19: 1, 11: 1, 20: 0, 43: 2, 69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 10: 0, 5: 1, 6: 1, 46: 0, 37: 0, 41: 0, 65: 6, 66: 6, 64: 0, 49: 0, 12: 0, 48: 1, 33: 1, 21: 1, 30: 2, 31: 1, 28: 1, 27: 0, 26: 1, 25: 0}


def main():
    cond, func = load()
    rng = random.Random(11)
    best = None
    for restart in range(12):
        W = {o: rng.randint(0, 9) for o in range(78)}
        W.update(ANCHOR)
        if restart == 0:
            from funcwidths_anneal import STATIC
            for k, v in STATIC.items():
                if k not in ANCHOR:
                    W[k] = v
        improved = True
        while improved:
            improved = False
            for op in rng.sample(range(78), 78) if restart else list(range(78)):
                if op in ANCHOR:
                    continue
                cur = W[op]
                bv, bf = cur, count_fail(func, W)
                for v in range(0, 13):
                    if v == cur:
                        continue
                    W[op] = v
                    f = count_fail(func, W)
                    if f < bf:
                        bf, bv = f, v
                W[op] = bv
                if bv != cur:
                    improved = True
                if bf == 0:
                    break
            if not any(count_fail(func, W) for _ in [0]):
                break
        f = count_fail(func, W)
        print("restart", restart, "fails", f, file=sys.stderr)
        if best is None or f < best[0]:
            best = (f, dict(W))
        if f == 0:
            break
    f, W = best
    print("best fails:", f, file=sys.stderr)
    print(json.dumps({str(k): W[k] for k in sorted(W)}))
    pathlib.Path(".analysis/rop2/native/funcwidths-anchored.json").write_text(
        json.dumps({"failures": f, "widths": {str(k): W[k] for k in sorted(W)}, "anchor": {str(k): v for k, v in ANCHOR.items()}}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
