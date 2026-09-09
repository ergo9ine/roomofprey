"""RoP2 func-width solver: DFS assigning each opcode width once, branching on
the rightmost UNASSIGNED op in the failing chunk's trail. Evidence-ordered
values. Verification = every func chunk walks to exact EOF.
"""
from __future__ import annotations

import json
import pathlib
import sys

sys.setrecursionlimit(5000)
MANIFEST = pathlib.Path(".analysis/rop2/assets/manifest.json")
RECDIR = pathlib.Path(".analysis/rop2/analysis/records")
MAXOP = 77
NOPS = 78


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


def analyze(ch, W, FREESET):
    """Walk with assigned widths; stop at failure or first UNASSIGNED op.
    Returns (status, trail, pos, op):
      status 'ok'     -> exact EOF (or chunk empty)
      status 'open'   -> reached an unassigned op cleanly (trail valid up to it)
      status 'fail'   -> desync
      trail = assigned opcodes walked BEFORE pos (list), pos=stop offset, op=byte at pos
    """
    p = 0
    trail = []
    n = len(ch)
    while True:
        if p == n:
            return "ok", trail, p, None
        if p > n:
            return "fail", trail, p - 1, None
        op = ch[p]
        if op > MAXOP:
            return "fail", trail, p, op
        if op in FREESET:
            return "open", trail, p, op
        trail.append(op)
        p += 1 + W[op]


def main():
    cond, func = load()
    func.sort(key=len)
    W = [-1] * NOPS
    assigned = set()
    steps = 0

    def dfs():
        nonlocal steps
        steps += 1
        if steps > 400000:
            raise RuntimeError("budget")
        # find first chunk that fails, or first chunk with an open op
        first_open = None
        for i, ch in enumerate(func):
            st, trail, pos, op = analyze(ch, W, set(range(NOPS)) - assigned)
            if st == "fail":
                free_in_trail = [o for o in reversed(trail) if o not in assigned]
                cands = []
                if op is not None and op <= MAXOP and op not in assigned:
                    cands.append(op)
                for o in free_in_trail:
                    if o not in cands:
                        cands.append(o)
                    if len(cands) >= 6:
                        break
                if not cands:
                    return False  # failed with all trail assigned -> no solution here
                o = cands[0]
                for v in range(0, 9):
                    W[o] = v
                    assigned.add(o)
                    if dfs():
                        return True
                    assigned.remove(o)
                    W[o] = -1
                return False
            if st == "open" and first_open is None:
                first_open = op
        # no failures left; if any open op remains, assign it by global evidence
        if first_open is not None:
            o = first_open
            for v in range(0, 9):
                W[o] = v
                assigned.add(o)
                if dfs():
                    return True
                assigned.remove(o)
                W[o] = -1
            return False
        return True

    ok = dfs()
    print("solved:", ok, "steps:", steps, file=sys.stderr)
    if ok:
        widths = {str(i): W[i] for i in range(NOPS)}
        cond_fail = 0
        for ch in func:
            st, _, _, _ = analyze(ch, W, set())
            if st != "ok":
                cond_fail += 1
        out = {"widths": widths, "funcChunks": len(func),
               "condChunksSeen": len(cond), "verifyFailures": cond_fail}
        pathlib.Path(".analysis/rop2/native/funcwidths.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
        print(json.dumps(widths))


if __name__ == "__main__":
    main()
