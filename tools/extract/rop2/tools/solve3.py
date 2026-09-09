"""RoP2 func-width derivation by per-chunk global assignment enumeration.

For each func chunk, enumerate every width assignment (op -> 0..8) under which
the chunk walks to exact EOF, projecting the assignments onto the ops present.
Intersect the per-chunk feasible relations across the corpus; iterate until
singletons. This is exact (each chunk constraint is a GLOBAL assignment
consistency, not a per-position existential).
"""
from __future__ import annotations

import json
import pathlib
import sys
from collections import defaultdict

MANIFEST = pathlib.Path(".analysis/rop2/assets/manifest.json")
RECDIR = pathlib.Path(".analysis/rop2/analysis/records")
MAXOP = 77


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


def chunk_relations(ch, D):
    """Feasible (op -> v) pairs across complete global walks of this chunk.
    DFS: at each boundary position, op o = ch[p]; for each v in D[o] not
    contradicting current partial assignment, continue. Records every (o,v)
    used by ANY complete walk. Returns (sat, used_pairs, forced_pairs_all_walks).
    """
    n = len(ch)
    if n == 0:
        return True, set()
    pairs = set()
    memo_fail = set()

    def dfs(p, assign):
        found = False
        while True:
            if p == n:
                return True, {k: v for k, v in assign.items()}
            if (p, tuple(sorted(assign.items()))) in memo_fail:
                return False, None
            op = ch[p]
            if op > MAXOP:
                memo_fail.add((p, tuple(sorted(assign.items()))))
                return False, None
            if op in assign:
                p = p + 1 + assign[op]
                if p > n:
                    memo_fail.add((p, tuple(sorted(assign.items()))))
                    return False, None
                continue
            progressed = False
            for v in sorted(D[op]):
                q = p + 1 + v
                if q > n:
                    continue
                assign[op] = v
                sat, used = dfs(q, assign)
                del assign[op]
                if sat:
                    pairs.add((op, v))
                    if used:
                        for (o2, v2) in [(x, assign[x]) for x in assign]:
                            pairs.add((o2, v2))
                    found = True
                    progressed = True
            if not progressed:
                memo_fail.add((p, tuple(sorted(assign.items()))))
                return False, None
            return found, None

    # simpler exhaustive walk-recording version:
    results = []

    def walk_collect(p, assign):
        if p == n:
            results.append(dict(assign))
            return True
        op = ch[p]
        if op > MAXOP:
            return False
        any_ok = False
        if op in assign:
            q = p + 1 + assign[op]
            if q <= n and walk_collect(q, assign):
                any_ok = True
            return any_ok
        for v in sorted(D[op]):
            q = p + 1 + v
            if q > n:
                continue
            assign[op] = v
            if walk_collect(q, assign):
                pairs.add((op, v))
                any_ok = True
            del assign[op]
        return any_ok

    sat = walk_collect(0, {})
    # pairs only recorded when a complete walk used them; but operand-only
    # occurrences (op byte inside another op's args) are NOT boundaries — good.
    return sat, pairs


def main():
    cond, func = load()
    print("func chunks:", len(func), file=sys.stderr)
    D = {op: set(range(0, 9)) for op in range(MAXOP + 1)}
    # seed-prune with the static table first (fast)
    for rnd in range(10):
        keep = defaultdict(set)
        unsat = 0
        # order: short chunks first
        order = sorted(range(len(func)), key=lambda i: len(func[i]))
        done = 0
        for i in order:
            ch = func[i]
            if len(ch) > 120 and done > 300:
                continue  # long chunks later passes
            sat, pairs = chunk_relations(ch, D)
            if not sat:
                unsat += 1
                if unsat > 3:
                    break
            for p in pairs:
                keep[p[0]].add(p[1])
            done += 1
        removed = 0
        for op in D:
            if keep[op] and D[op] != keep[op]:
                removed += len(D[op] - keep[op])
                D[op] = set(keep[op])
        singles = sum(1 for op in D if len(D[op]) == 1)
        print(f"round {rnd}: unsat {unsat} removed {removed} singles {singles}", file=sys.stderr)
        if removed == 0:
            break
    print(json.dumps({str(op): sorted(D[op]) for op in sorted(D)}))


if __name__ == "__main__":
    main()
