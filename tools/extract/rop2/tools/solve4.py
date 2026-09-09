"""solve4: exact per-chunk relation intersection over RESTRICTED domains.

For each op, the candidate widths are {static value} ∪ {values the greedy
search touched}. For every chunk, enumerate all complete walks under the
current domains (cheap with tiny domains) and record which (op,value) pairs
appear on ANY complete walk; intersect across all chunks until fixpoint.
A value survives only if some consistent global reading uses it everywhere it
must fit — usually collapsing to the true table.
"""
from __future__ import annotations

import json
import pathlib
import sys
from collections import defaultdict

sys.setrecursionlimit(20000)
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from funcwidths_repair import STATIC  # noqa: E402
from funcwidths_anneal import load  # noqa: E402

TOUCHED = {1: {2, 3, 4, 5}, 2: {0, 3, 4, 5}, 3: {0, 4, 5}, 4: {0, 1, 4}, 8: {0, 4, 5},
           9: {0}, 5: {0, 1}, 6: {1, 2}, 7: {2, 3}, 10: {0, 1}, 11: {0, 1}, 12: {0, 3},
           13: {3, 4}, 14: {4, 8}, 15: {1, 2, 8}, 17: {0, 1}, 20: {0, 2}, 24: {0, 1},
           25: {0, 1}, 29: {1, 2}, 30: {1, 2}, 32: {0, 1}, 33: {1, 4}, 37: {0, 1, 2},
           41: {0, 2}, 46: {0, 1}, 48: {0, 1}, 49: {0, 2}, 51: {1, 9}, 56: {0, 1, 2},
           57: {1, 2}, 64: {0, 8}, 66: {1, 6}, 68: {1, 2}, 76: {1, 2}, 77: {1, 2},
           19: {0, 1}, 0: {0, 1}}


def domains():
    D = {op: {STATIC.get(op, 4)} for op in range(78)}
    for op, extra in TOUCHED.items():
        D[op] = set(extra)
    return D


def relations(ch, D, budget=100000):
    n = len(ch)
    if n == 0:
        return True, set()
    pairs = set()
    state = {"left": budget, "abort": False}

    def walk(p, assign):
        if state["abort"]:
            return
        state["left"] -= 1
        if state["left"] <= 0:
            state["abort"] = True
            return
        if p == n:
            for o, v in assign.items():
                pairs.add((o, v))
            return
        if p > n:
            return
        op = ch[p]
        if op > 77:
            return
        if op in assign:
            walk(p + 1 + assign[op], assign)
            return
        for v in sorted(D[op]):
            assign[op] = v
            walk(p + 1 + v, assign)
            del assign[op]
            if state["abort"]:
                return

    walk(0, {})
    if state["abort"]:
        return None  # unbounded exploration: skip this chunk
    return (len(pairs) > 0), pairs


def main():
    cond, func = load()
    D = domains()
    for rnd in range(20):
        keep = defaultdict(set)
        unsat = 0
        for ch in func:
            res = relations(ch, D)
            if res is None:
                continue
            sat, pairs = res
            if not sat:
                unsat += 1
                continue
            for o, v in pairs:
                keep[o].add(v)
        removed = 0
        for op in list(D):
            if keep[op] and D[op] != keep[op]:
                removed += len(D[op] - keep[op])
                D[op] = keep[op]
        singles = sum(1 for op in D if len(D[op]) == 1)
        print(f"round {rnd}: unsat {unsat} removed {removed} singles {singles}/78", file=sys.stderr)
        if removed == 0:
            break
    solution = {op: next(iter(D[op])) for op in D if len(D[op]) == 1}
    print("multi:", json.dumps({str(o): sorted(D[o]) for o in D if len(D[o]) > 1}), file=sys.stderr)
    # test the all-singletons solution (choose min or the static value)
    W = {op: (next(iter(sorted(D[op]))) if len(D[op]) > 1 else next(iter(D[op]))) for op in D}
    fails = 0
    for ch in func:
        p = 0
        n = len(ch)
        while p < n:
            op = ch[p]
            if op > 77:
                break
            p += 1 + W[op]
        if p != n:
            fails += 1
    print("test failures with resolved table:", fails, file=sys.stderr)
    json_out = {"widths": {str(k): v for k, v in sorted(W.items())},
                "ambiguous": {str(k): sorted(v) for k, v in D.items() if len(v) > 1},
                "fails": fails}
    pathlib.Path(".analysis/rop2/native/funcwidths-solve4.json").write_text(json.dumps(json_out, indent=1), encoding="utf-8")
    print(json.dumps(json_out["widths"]))


if __name__ == "__main__":
    main()
