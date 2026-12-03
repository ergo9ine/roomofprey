"""Walk RoP4 scene/bank assets, enumerate ending sites (op111 unlock, op26 gameover).

Reads only .analysis/rop4 (records + manifest), writes _sites_raw.json in this dir.
Widths table derived from EventMgr::onFunction handler disassembly (see coverage.md).
"""
import json, pathlib, collections, sys

HERE = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop4" / "spec-endings"
ROOT = HERE.parent
RD = ROOT / "analysis" / "records"
with open(ROOT / "assets" / "manifest.json", encoding="utf-8") as _f:
    MAN = json.load(_f)
BYNAME = {r["name"]: r for r in MAN["records"]}

WIDTHS = {
    0:3,1:3,2:5,3:5,4:5,5:3,6:1,7:1,8:1,9:4,10:2,11:5,12:3,13:2,14:0,15:2,16:1,17:0,
    18:0,19:3,20:4,21:8,22:3,23:0,24:5,25:1,26:0,27:0,28:1,29:1,30:3,31:1,32:0,33:1,
    34:4,35:1,36:1,37:2,38:6,39:0,40:0,41:1,42:1,43:0,44:3,45:3,46:3,47:1,48:1,49:1,
    50:4,51:2,52:2,53:6,54:3,55:3,56:4,57:5,58:7,59:1,60:5,61:2,62:0,63:3,64:2,65:1,
    66:3,67:3,68:0,69:3,70:2,71:2,72:3,73:2,74:2,75:5,76:0,77:1,78:1,79:2,80:2,81:0,
    82:2,83:1,84:2,85:3,86:3,87:3,88:1,89:3,90:5,91:3,92:2,93:1,94:1,95:2,96:4,97:8,
    98:1,99:5,100:8,101:1,102:2,103:0,104:5,105:4,106:7,107:6,108:1,109:1,110:3,111:1,
    112:3,113:1,114:3,115:1,116:2,117:2,118:3,119:2,120:4,
}
BANK_MODES = (0, 1, 2)


def blob(dfid):
    r = BYNAME.get(f"df{dfid}_0")
    if r is None:
        return None
    return (RD / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()


def lengths(b, p, count, mode):
    w = 2 if mode > 1 else 1
    ls = []
    for k in range(count):
        if p + w * (k + 1) > len(b):
            return None
        ls.append(int.from_bytes(b[p + w * k:p + w * k + w], "little"))
    return ls


def bank(b, p, mode):
    if p >= len(b):
        return None
    cnt = b[p]
    ls = lengths(b, p + 1, cnt, mode)
    if ls is None:
        return None
    w = 2 if mode > 1 else 1
    hs = 1 + cnt * w
    total = sum(ls)
    if p + hs + total > len(b):
        return None
    return {"off": p, "count": cnt, "lengths": ls, "blob": p + hs, "total": total}


def textbank(b, p, mode):
    bk = bank(b, p, mode)
    if bk is None:
        return None
    # empirical (51 exact-EOF files): declared length INCLUDES the NUL terminator
    off = bk["blob"]
    pos = off
    strings = []
    for ln in bk["lengths"]:
        if pos + ln > len(b):
            return None
        if ln and b[pos + ln - 1] != 0:
            return None
        strings.append(b[pos:pos + ln])
        pos += ln
    bk["end"] = pos
    bk["strings"] = strings
    return bk


def parse_scene(b, start=7):
    """b = scene asset; header [w0 w1 w2 scene music fgi0 fgi1 b7]; then cond,func,text from start."""
    if len(b) < 9:
        return None
    w = (b[0], b[1], b[2])
    if not all(0 <= x <= 2 for x in w):
        return None
    cond = bank(b, start, w[0])
    if cond is None:
        return None
    func = bank(b, cond["off"] + 1 + cond["count"] * (2 if w[0] > 1 else 1) + cond["total"], w[1])
    if func is None:
        return None
    text = textbank(b, func["off"] + 1 + func["count"] * (2 if w[1] > 1 else 1) + func["total"], w[2])
    if text is None:
        return None
    exact = text["end"] == len(b)
    return {"widths": list(w), "sceneId": b[3], "music": b[4], "fgi": int.from_bytes(b[5:7], "little"),
            "cond": cond, "func": func, "text": text, "exact": exact, "slack": len(b) - text["end"]}


def chunk_bytes(b, bk, i):
    o = bk["blob"] + sum(bk["lengths"][:i])
    return b[o:o + bk["lengths"][i]]


def walk_func(ch):
    """Return list of records [(op,(operands bytes))] if exact; ('branch', pos) marker on 0xff."""
    recs = []
    p = 0
    while p < len(ch):
        op = ch[p]
        if op == 0xFF:
            # doScript branch op: [ff][subject][count] + count*(key u8, delta s8)
            if p + 3 > len(ch):
                return recs, "short@%d" % p
            n = ch[p + 2]
            recs.append((0xFF, ch[p + 1:p + 2]))
            p += 3 + 2 * n
            continue
        if op > 120:
            return recs, f"badop@{p}"
        w = WIDTHS[op]
        if p + 1 + w > len(ch):
            return recs, f"short@{p}"
        recs.append((op, ch[p + 1:p + 1 + w]))
        p += 1 + w
    return recs, "exact"


def parse_best(b):
    best = None
    for s in range(7, min(len(b), 4096)):
        sc = parse_scene(b, s)
        if sc is None:
            continue
        if sc["exact"]:
            return sc
        if best is None or sc["slack"] < best["slack"]:
            best = sc
    return best


def main():
    out = {"assets": {}, "idSites": collections.defaultdict(list), "goSites": []}
    ok = collections.Counter()
    for i in list(range(172, 344)) + list(range(344, 484)):
        b = blob(i)
        if b is None:
            continue
        sc = parse_scene(b) or parse_best(b)
        if sc is None:
            ok["framing-fail"] += 1
            continue
        ok["framed"] += 1
        ok["exact" if sc["exact"] else f"slack{min(sc['slack'] // 256, 3) * 256}"] += 1
        rec_sites = []
        gopos = []
        for ci in range(sc["func"]["count"]):
            ch = chunk_bytes(b, sc["func"], ci)
            recs, status = walk_func(ch)
            for ri, (op, args) in enumerate(recs):
                if op == 111 and len(args) == 1 and args[0] <= 0x27:
                    rec_sites.append((ci, ri, args[0]))
                    out["idSites"][args[0]].append({"asset": i, "sceneId": sc["sceneId"], "exact": sc["exact"],
                                                    "funcChunk": ci, "rec": ri, "status": status})
                if op == 26:
                    gopos.append((ci, ri))
                    out["goSites"].append({"asset": i, "sceneId": sc["sceneId"], "exact": sc["exact"],
                                           "funcChunk": ci, "rec": ri, "status": status})
        out["assets"][str(i)] = {"sceneId": sc["sceneId"], "exact": sc["exact"], "slack": sc["slack"],
                                 "condN": sc["cond"]["count"], "funcN": sc["func"]["count"],
                                 "textN": sc["text"]["count"], "unlockSites": rec_sites, "goSites": gopos}
    out["idSites"] = dict(out["idSites"])
    print("census:", dict(ok))
    for e in range(40):
        s = out["idSites"].get(str(e), [])
        ex = [x for x in s if x["exact"] and x["status"] == "exact"]
        print(f"end{e:02d}: {len(s)} sites ({len(ex)} in exact-EOF chunks)")
    with open(HERE / "_sites_raw.json", "w", encoding="utf-8") as _f:
        json.dump(out, _f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
