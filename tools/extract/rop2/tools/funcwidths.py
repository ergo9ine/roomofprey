"""Solve RoP2 function-opcode widths from the corpus by exact-EOF walking.

Same methodology as RoP1's FUNCTION_WIDTHS verification: seed with static
evidence from the dispatcher/handler disassembly, then iteratively repair the
fewest-violation assignment until every func chunk walks to exact EOF.
Writes .analysis/rop2/native/funcwidths.json + scope counts.
"""
from __future__ import annotations

import json
import pathlib
from collections import Counter

MANIFEST = pathlib.Path(".analysis/rop2/assets/manifest.json")

# Seed widths (decimal opcode -> operand bytes). Static evidence:
# dispatcher body Token_get(n) + handler internals (disasm-handlers-rop2.txt).
SEED = {
    0: 0, 1: 2, 5: 1, 7: 2, 10: 0, 11: 1, 16: 1, 17: 1, 18: 2, 19: 1,
    20: 0, 21: 2, 22: 1, 23: 1, 24: 1, 25: 0, 26: 1, 27: 0, 28: 1,
    30: 2, 31: 1, 32: 1, 33: 1,
    34: 4, 35: 3, 36: 6, 37: 2,
    38: None, 39: None, 40: None,  # setTextScript arms
    41: 0,
    42: None, 43: None, 44: None, 45: None, 46: None,  # setTextScript arms
    47: 1, 48: 1, 49: 0,
    50: None, 51: None, 52: None, 53: None, 54: None, 55: None, 56: None, 57: 1,
    58: None, 59: None, 60: None, 61: None, 62: None, 63: None,
    64: 0, 65: None, 66: None, 67: 1, 68: 1,
    69: 2, 70: 1, 71: 3, 72: 2, 73: 2, 74: 1, 75: 1, 76: 2, 77: 1,
}
# ops routed through EventMgr_setMovePos (internal sign table at op-1) - unknown
MOVEPOS_OPS = [2, 3, 4, 8, 9]
SETTEXT_OPS = [38, 39, 40, 42, 43, 44, 45, 46]
SCREENFX_OPS = [50, 51, 52, 53, 54, 55, 56, 58, 59, 60, 61, 62, 63]
SELECT_OPS = [65, 66]
PARAM1_OPS = [6, 29, 67, 68]


def banks(name):
    r = recs_by_name[name]
    d = pathlib.Path(f".analysis/rop2/analysis/records/{r['index']:04d}-{r['hash']}.bin").read_bytes()
    off = 8
    result = []
    for idx in range(2):
        width = d[idx]
        count = d[off]; off += 1
        if width > 1:
            lens = [int.from_bytes(d[off + i * 2:off + i * 2 + 2], "little") for i in range(count)]
            off += 2 * count
        else:
            lens = [d[off + i] for i in range(count)]
            off += count
        chunks = []
        p = off
        for n in lens:
            chunks.append(d[p:p + n]); p += n
        off = p
        result.append(chunks)
    return result  # [cond chunks, func chunks]


def walk(chunk, W):
    p = 0
    seq = []
    while p < len(chunk):
        op = chunk[p]
        if op > 77:
            return "op%02x@%d" % (op, p), p
        p += 1 + W[op]
        seq.append((op, p - 1))
    if p != len(chunk):
        return f"overrun {p-len(chunk)}", p
    return None, seq


def main():
    global recs_by_name
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    recs_by_name = {r["name"]: r for r in man["records"] if r["name"]}
    all_chunks = []
    func_total = cond_total = 0
    for name in sorted(recs_by_name):
        if not name.startswith("ms/"):
            continue
        cond, func = banks(name)
        cond_total += len(cond); func_total += len(func)
        for i, ch in enumerate(func):
            all_chunks.append((name, i, ch))
    print("func chunks", len(all_chunks))

    W = dict(SEED)
    for op in range(78):
        W.setdefault(op, None)
    # resolve unknowns by hill climbing on total failure count
    unknowns = sorted([k for k, v in W.items() if v is None] + MOVEPOS_OPS + SETTEXT_OPS + SCREENFX_OPS + SELECT_OPS + PARAM1_OPS)
    unknowns = sorted(set(unknowns))
    for op in unknowns:
        if W.get(op) is None:
            W[op] = 0
    def score(W):
        return sum(1 for _, _, ch in all_chunks if walk(ch, W)[0])
    best = score(W)
    improved = True
    while improved:
        improved = False
        for op in unknowns:
            cur = W[op]
            for v in range(0, 9):
                if v == cur:
                    continue
                W[op] = v
                s = score(W)
                if s < best:
                    best = s; cur = v; improved = True
                W[op] = cur
            W[op] = cur
    print("best score (failing chunks):", best, "of", len(all_chunks))
    json.dump({"widths": {str(k): W[k] for k in sorted(W)}, "score": best},
              pathlib.Path(".analysis/rop2/native/funcwidths.json").open("w", encoding="utf-8"), indent=1)
    print(json.dumps({str(k): W[k] for k in sorted(W)}))
    # show remaining failing chunks
    n = 0
    for name, ci, ch in all_chunks:
        err, seq = walk(ch, W)
        if err and n < 8:
            print("FAIL", name, ci, err, ch[:24].hex(' '))
            n += 1


if __name__ == "__main__":
    main()
