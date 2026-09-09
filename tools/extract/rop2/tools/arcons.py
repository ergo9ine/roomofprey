"""RoP2 function-opcode widths by arc-consistency over the full func corpus."""
from __future__ import annotations

import json
import pathlib
import sys

sys.setrecursionlimit(100000)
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


def complete_pairs(ch, D):
    """(pairs, satisfiable): every (op,value) used on SOME complete walk."""
    n = len(ch)
    memo = {}

    def ok(p):
        if p in memo:
            return memo[p]
        if p > n:
            memo[p] = False
            return False
        if p == n:
            memo[p] = True
            return True
        op = ch[p]
        if op > MAXOP:
            memo[p] = False
            return False
        r = any(ok(p + 1 + v) for v in D[op])
        memo[p] = r
        return r

    if not ok(0):
        return set(), False
    pairs = set()
    frontier = [0]
    seen_pos = {0}
    while frontier:
        p = frontier.pop()
        op = ch[p]
        for v in D[op]:
            q = p + 1 + v
            if q <= n and ok(q):
                pairs.add((op, v))
                if q < n and q not in seen_pos:
                    seen_pos.add(q)
                    frontier.append(q)
    return pairs, True


def main():
    cond, func = load()
    print("chunks:", len(func), file=sys.stderr)
    D = {op: set(range(0, 9)) for op in range(78)}
    for rnd in range(12):
        keep = {op: set() for op in range(78)}
        unsat = 0
        for ch in func:
            if len(ch) == 0:
                continue
            pairs, sat = complete_pairs(ch, D)
            if not sat:
                unsat += 1
            for (op, v) in pairs:
                keep[op].add(v)
        removed = 0
        for op in range(78):
            if keep[op] and D[op] != keep[op]:
                removed += len(D[op] - keep[op])
                D[op] = keep[op]
        print(f"round {rnd}: unsat {unsat} removed {removed} open {sum(1 for op in D if len(D[op]) > 1)}", file=sys.stderr)
        if removed == 0:
            break
    open_ops = {str(op): sorted(D[op]) for op in sorted(D) if len(D[op]) != 1}
    print(json.dumps(open_ops))


if __name__ == "__main__":
    main()
