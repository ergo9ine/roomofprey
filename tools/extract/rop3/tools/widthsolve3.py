"""RoP3 global function-width solve: coordinate descent + restarts over the
3774-chunk corpus, seeded with native handler widths. Writes funcwidths-best3.json.
"""
from __future__ import annotations

import json
import pathlib
import random
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3"
MANIFEST = ROOT / "assets" / "manifest.json"
RECDIR = ROOT / "analysis" / "records"
NOPS = 107


def load():
    man = json.loads(MANIFEST.read_text(encoding="utf-8"))
    byname = {r["name"]: r for r in man["records"] if r.get("name")}
    files = {int(p.name.split("-")[0]): p for p in RECDIR.glob("*.bin")}
    cond, func = [], []
    for name in sorted(k for k in byname if k.startswith("ms/")):
        d = files[byname[name]["index"]].read_bytes()
        if len(d) == 10:
            continue
        w0, w1 = d[0], d[1]
        off = 7
        for idx, width in ((0, w0), (1, w1)):
            count = d[off]; off += 1
            if width > 1:
                lens = [struct.unpack_from("<H", d, off + 2 * i)[0] for i in range(count)]
                off += 2 * count
            else:
                lens = list(d[off:off + count]); off += count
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
        if op >= NOPS:
            return False
        p += 1 + W[op]
    return p == n


def main():
    PIN = {int(k): v for k, v in json.loads((ROOT / "native" / "funcwidths-pin3.json").read_text(encoding="utf-8")).items()}
    native = json.loads((ROOT / "native" / "funcwidths-native3.json").read_text(encoding="utf-8"))["widths"]
    seed = {int(k): (v if v is not None else 1) for k, v in native.items()}
    FREE = [o for o in range(NOPS) if o not in PIN]
    cond, func = load()
    print("chunks:", len(cond), "cond /", len(func), "func", file=sys.stderr)
    from collections import Counter
    cnt = Counter()
    for ch in func:
        p = 0
        while p < len(ch):
            op = ch[p]
            if op >= NOPS:
                break
            cnt[op] += 1
            p += 1 + seed.get(op, 1)
    order = [o for o, _ in cnt.most_common()]
    order += [o for o in range(NOPS) if o not in cnt]

    def fails(W):
        return sum(1 for ch in func if not walkable(ch, W))

    best = None
    rng = random.Random(11)
    for restart in range(12):
        W = dict(seed)
        W.update(PIN)
        if restart:
            for o in FREE:
                if rng.random() < 0.5:
                    W[o] = rng.randint(0, 6)
        improved = True
        while improved:
            improved = False
            for op in [o for o in order if o not in PIN]:
                cur = W[op]
                bv, bf = cur, fails(W)
                for v in range(0, 13):
                    if v == cur:
                        continue
                    W[op] = v
                    f = fails(W)
                    if f < bf:
                        bf, bv = f, v
                    if bf == 0:
                        break
                W[op] = bv
                if bv != cur:
                    improved = True
            f = fails(W)
            if best is None or f < best[0]:
                best = (f, dict(W))
            if f == 0:
                break
        print("restart", restart, "fails", fails(W), file=sys.stderr)
        if best[0] == 0:
            break
    f, W = best
    print("best failures:", f, file=sys.stderr)
    agree = sum(1 for o in range(NOPS) if seed[o] == W[o])
    viol = [o for o in PIN if W[o] != PIN[o]]
    print("agreement with native seed:", agree, "/", NOPS, "pin-violations:", viol, file=sys.stderr)
    print(json.dumps({str(k): W[k] for k in sorted(W)}))
    (ROOT / "native" / "funcwidths-best3.json").write_text(json.dumps(
        {"failures": f, "widths": {str(k): W[k] for k in sorted(W)},
         "nativeSeed": {str(k): seed[k] for k in sorted(seed)},
         "nativeAgreement": agree}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
