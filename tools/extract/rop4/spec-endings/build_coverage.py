"""Build RoP4 40-ending coverage map (endings.json) from records + derived tables.

Evidence: disassembly-proven native contract (see coverage.md) + full corpus walk.
Read-only outside this dir.
"""
import json, pathlib, collections

HERE = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop4" / "spec-endings"
ROOT = HERE.parent
RD = ROOT / "analysis" / "records"
with open(ROOT / "assets" / "manifest.json", encoding="utf-8") as _f:
    MAN = json.load(_f)
BYNAME = {r["name"]: r for r in MAN["records"]}

import importlib
import walk_sites as W
importlib.reload(W)
WIDTHS = W.WIDTHS

PRED_WIDTH = {0: 1, 1: 2, 2: 1, 3: 6, 4: 0, 5: 1, 6: 1, 7: 2, 8: 3, 9: 1, 10: 2,
              11: 1, 12: 2, 13: 1, 14: 1, 15: 0, 16: 4, 17: 4, 18: 2}
PRED_NAME = {0: "buyItemFlag", 1: "charSwitchEq", 2: "cursorTypeEq", 3: "defaultSwTriple",
             4: "globalFlag0F", 5: "endBit", 6: "hasItem", 7: "keywordSwitch",
             8: "paramValueCmp", 9: "heroCharEq", 10: "selectSwitchEq", 11: "situSwitchEq",
             12: "timerRemainCmp", 13: "curMapEq", 14: "modeIs1", 15: "neverFalse",
             16: "mapPixelBgi", 17: "mapRectFgi", 18: "mapSetBackSideEffect"}


def blob(dfid):
    return W.blob(dfid)


def walk_cond(ch, fn_count):
    """Parse a cond chunk like Interpreter::doEvent; return list of events.

    events: ('fn', fnref, pos), ('pred', code, args, pos), ('win', n, pos)
    """
    out = []
    p = 0
    while p < len(ch):
        b = ch[p]
        s8 = b - 256 if b >= 128 else b
        if s8 == -1:
            n = ch[p + 1] if p + 1 < len(ch) else 0
            out.append(("win", n, p))
            p += 2 + (n if n <= 0x1d else 0)
            continue
        if 0 <= s8 < fn_count:
            out.append(("fn", s8, p))
            p += 1
            continue
        code = -2 - s8
        w = PRED_WIDTH.get(code)
        if w is None or w == 0 and code > 18:
            out.append(("bad", b, p))
            break
        out.append(("pred", code, ch[p + 1:p + 1 + w], p))
        p += 1 + w
    return out


def main():
    with open(HERE / "_catalog_raw.json", encoding="utf-8") as _f:
        cat0 = json.load(_f)
    catalog = cat0["rows"] if isinstance(cat0, dict) else cat0
    with open(HERE / "_rooms_raw.json", encoding="utf-8") as _f:
        rooms = json.load(_f)
    assets = {}
    unlock = collections.defaultdict(list)
    gameover = collections.defaultdict(list)
    cond_x = {}
    nchunks = {"funcExact": 0, "funcTotal": 0, "condExact": 0, "condTotal": 0}
    for i in list(range(172, 344)) + list(range(344, 484)):
        b = blob(i)
        if b is None:
            continue
        sc = W.parse_scene(b)
        if not sc:
            continue
        entry = {"df": i, "exact": sc["exact"], "condN": sc["cond"]["count"],
                 "funcN": sc["func"]["count"], "textN": sc["text"]["count"]}
        assets[i] = {"df": i, "exact": sc["exact"], "condN": sc["cond"]["count"],
                     "funcN": sc["func"]["count"], "textN": sc["text"]["count"]}
        fn_count = sc["func"]["count"]
        # func bank
        for ci in range(fn_count):
            ch = W.chunk_bytes(b, sc["func"], ci)
            recs, status = W.walk_func(ch)
            nchunks["funcTotal"] += 1
            if status == "exact":
                nchunks["funcExact"] += 1
            has111 = [(ri, a[0]) for ri, (o, a) in enumerate(recs) if o == 111]
            has26 = [ri for ri, (o, a) in enumerate(recs) if o == 26]
            has23 = [ri for ri, (o, a) in enumerate(recs) if o == 23]
            for ri, eid in has111:
                if eid <= 0x27:
                    unlock[eid].append({"asset": i, "chunk": ci, "rec": ri, "status": status})
            for ri in has26:
                gameover["-"].append({"asset": i, "chunk": ci, "rec": ri})
            if has111 or has26:
                cond_x[(i, ci)] = {"recs": [(o, list(a)) for o, a in recs], "status": status,
                                   "unlock": [e for _, e in has111],
                                   "goPos": [ri for ri, _ in [
                                       (j, r) for j, r in enumerate(recs) if r[0] == 26]],
                                   "go": len(has26), "qs": len(has23)}
        # cond bank reverse xref
        refs = collections.defaultdict(list)
        for ki in range(sc["cond"]["count"]):
            kc = W.chunk_bytes(b, sc["cond"], ki)
            nchunks["condTotal"] += 1
            evs = walk_cond(kc, fn_count)
            if all(e[0] != "bad" for e in evs):
                nchunks["condExact"] += 1
            pend = []
            for e in evs:
                if e[0] == "pred":
                    pend.append({"code": e[1], "name": PRED_NAME.get(e[1], f"code{e[1]}"),
                                 "args": list(e[2])})
                elif e[0] == "fn":
                    refs[e[1]].append({"condChunk": ki, "preds": pend[:], "pos": e[2]})
                    pend = []
        for ci, lst in refs.items():
            if (i, ci) in cond_x:
                cond_x[(i, ci)]["condRefs"] = lst
    rows = []
    for e in range(40):
        cat = catalog[e]
        sites = unlock.get(e, [])
        kinds = collections.Counter()
        for s in sites:
            info = cond_x.get((s["asset"], s["chunk"]), {})
            k = "death" if info.get("go", 0) else "gallery"
            kinds[k] += 1
        scene = sorted({(s["asset"] - 172) for s in sites if 172 <= s["asset"] < 344})
        dfB = sorted({s["asset"] for s in sites if 172 <= s["asset"] < 344})
        dfC = sorted({s["asset"] for s in sites if s["asset"] >= 344})
        refs = []
        for s in sites:
            for cr in cond_x.get((s["asset"], s["chunk"]), {}).get("condRefs", []):
                refs.append({"asset": s["asset"], **cr})
        def go_rel(s):
            info = cond_x.get((s["asset"], s["chunk"]), {})
            gp = info.get("goPos", [])
            if not gp:
                return "none"
            return "before" if min(gp) < s["rec"] else "after"
        rows.append({
            "id": e,
            "title": cat["strs"][0],
            "route": cat["strs"][1],
            "desc": cat["strs"][2].split(";;")[0],
            "menuNote": cat["strs"][3],
            "galleryCat": cat["cat"],
            "f3": cat["f3"],
            "tailU16": cat["u16"],
            "bankBit": {"byte": e >> 2, "shift": (3 - (e & 3)) * 2, "value": 1,
                        "addr": f"GameData+0x{0x100 + (e >> 2):03X}", "width": "2bit"},
            "sites": [{**s, "kind": ("death" if cond_x.get((s["asset"], s["chunk"]), {}).get("go", 0) else "gallery"),
                       "gameover": go_rel(s)} for s in sites],
            "siteCount": len(sites),
            "kind": ("death" if kinds.get("death") else "gallery") if kinds else "UNPLACED",
            "scenes": scene, "sceneAssets": dfB, "eventAssets": dfC,
            "triggers": [
                {"asset": cr["asset"], "condChunk": cr["condChunk"],
                 "preds": [{"code": p["code"], "name": p["name"], "args": p["args"]} for p in cr["preds"]]}
                for cr in refs[:6]],
            "condRefs": refs,
        })
    out = {
        "meta": {
            "game": "RoP4 (검은방4) libroomofprey4.arm32",
            "method": "native disasm contract + full-corpus script walk (framing: 7-byte header + 3-bank init per Interpreter::open/onInitScene=4; widths from onFunction handlers + SetSwitch tier-1 + helper tables); catalog df1588 Set_Ending rows; rooms df1591 Set_Room",
            "unlock": {"op": 111, "argWidthScript": "u8 (one byte slot via Interpreter::Token::getNextByte)",
                       "apiWidth": "SetSwitchEndOn(short s16) guard idx<=0x27; script value range 0..39",
                       "site": "EventMgr::SetSwitch case 0x6F @0x87e9c: SetMissionSwitch(5,1); StopSkip; SetSwitchEndOn(ldrb interp+0xD6); GameImpl::ChangeFrame(2,0xd) auto-quicksave",
                       "onlyNativeCaller": "GameData::SetSwitchEndOn has exactly one bl site (0x87ec4)"},
            "gameover": {"op": 26, "argWidth": "none (argless handler @0x8b1fc: StopSkip + LoadGameOver)",
                         "site": "EventMgr::LoadGameOver @0x80f6c; only caller = op26 body 0x8b208",
                         "idRouting": "no ending id on death anymore; unlock must be scripted (op111) in the same flow"},
            "all40": "SetSwitchEnd @0x92f7c tail: loops GetSwitchEnd(0..39); all set -> SetMissionSwitch(22,1) (GameData::SetMissionSwitch guard idx<=0x17 (23), so #22 valid); id36 special: value==1 also strbs 1 at GameData+0x192E",
            "gallery": "ColEnd::CE_GetAttainmentCnt loops 40 (0x28); runtime ending row stride 0x18, category byte at +0 (modes: 1=cat0 deaths, 2=cat{2,3}, 3=cat1 clears)",
            "walkStats": nchunks,
        },
        "endings": rows,
    }
    with open(HERE / "endings.json", "w", encoding="utf-8") as _f:
        json.dump(out, _f, ensure_ascii=False, indent=1)
    print("func walk exact", nchunks)
    placed = [r for r in rows if r["siteCount"]]
    print("placed", len(placed), "sites total", sum(r["siteCount"] for r in rows))
    for r in rows:
        print(r["id"], r["kind"], r["siteCount"], "scenes", r["scenes"][:3], "cats", r["galleryCat"])


if __name__ == "__main__":
    main()
