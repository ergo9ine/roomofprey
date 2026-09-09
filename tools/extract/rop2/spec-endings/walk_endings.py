"""RoP2 ending coverage walk (analysis only; reads .analysis/rop2/assets JSONs).

For every ending id 0..29:
  * op15 gameover sites (arg = kind*100+endingId; native handler keeps only
    arg%100 and discards the quotient - EventMgr_onFunctions @0x3ed9c),
  * op70 profile-unlock sites (EventMgr_setSwitch subtype 0x46 @0x3a964 ->
    GameData_setSwitchEndOn + QuikSave_OnMsgOpen),
  * reverse xref through ALL condition streams (native EventMgr_doInterpreteEvent
    model: byte<functionCount = fnref; 0xff branch [n signed][delta x n]
    recursive windows, ff ff skip; predicate code = 254-byte with operand
    widths taken from the onConditions case bodies, NOT the mis-mapped
    funcwidths.json cond.realWidths),
  * dominating predicates per fnref (why the function ran),
  * opcode tail after each unlock site (what happens next),
  * end-bit predicate reads (code 3 / byte 0xfb).

Writes endings-sites.json. All 1912 cond chunks + 2595 func chunks parse
(1 known func-walk defect: SCR_M_90 func#53 op43 variant, see notes).
"""
from __future__ import annotations

import json
import pathlib
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2"
MAPS = json.loads((ROOT / "assets" / "maps.json").read_text(encoding="utf-8"))
W = {int(k): v for k, v in json.loads((ROOT / "native" / "funcwidths.json").read_text(encoding="utf-8"))["widths"].items()}

# predicate operand widths verified case-by-case against
# EventMgr_onConditions @0x3f1c0 bodies (see onconditions-full.txt)
CONDW = {0: 2, 1: 1, 2: 6, 3: 1, 4: 1, 5: 2, 6: 1, 7: 1, 8: 1, 9: 2, 10: 1, 11: 1, 12: 2, 13: 2, 14: 3, 15: 7}
CONDNAME = {
    0: "charSwitchEq", 1: "frameFieldEq", 2: "defaultSwTriple", 3: "endBit", 4: "haveItem",
    5: "keywordSwitchEq", 6: "useCharEq", 7: "selectSwitchEq", 8: "situSwitchEq", 9: "timerRemain",
    10: "heroCharEq", 11: "cursorTypeEq", 12: "fgiRgbTypeEq", 13: "gameFrameWordCmp",
    14: "doorWH", 15: "eventZone7B",
}

# function opcode names for tails (subset; real numbering)
OPNAME = {
    0: "focusObject", 1: "moveCursor?", 10: "deferredMap", 15: "GAMEOVER+unlock", 16: "heroChar",
    18: "minigameReq", 20: "minigameStart", 25: "freeSkyImg", 26: "staffRoll", 29: "globals",
    35: "objScriptA", 43: "param1", 47: "changeMapImage", 48: "titleImg", 50: "questSet",
    51: "questInc", 52: "switchSetA", 54: "switchSetB", 64: "select8", 65: "select6",
    66: "param1", 67: "param1", 68: "swChar", 69: "swCharInc", 70: "END-UNLOCK", 71: "swKeyword",
    72: "swNpc", 73: "swDoor", 74: "swProfile", 75: "swProfile2", 76: "swSelect", 77: "swSitu",
}


def walk_func(ch: bytes):
    p = 0
    while p < len(ch):
        op = ch[p]
        if op > 77:
            return
        w = W[op]
        if p + 1 + w > len(ch):
            return
        yield p, op, ch[p + 1:p + 1 + w]
        p += 1 + w


def parse_cond(ch, fn_count, base, refs, dom, endbit, scene, room, cidx, domstack=(), lo=None, hi=None, depth=0):
    """Recursive structural walk. refs: list of (absOffset, fnId).
    dom: dict absOffset -> dominating predicates [(code,name,operands)]
    seen by the parser before that ref within its branch path.
    endbit: list of (absOffset, endId) end-bit predicate reads."""
    p = lo if lo is not None else 0
    end = hi if hi is not None else len(ch)
    if depth > 24:
        return False
    local = list(domstack)
    while p < end:
        b = ch[p]
        if b < 0x80:
            if b < fn_count:
                refs.append((base + p, b))
                dom[base + p] = list(local)
            p += 1
        elif b == 0xFF:
            if p + 1 >= end:
                return False
            n = ch[p + 1] - 256 if ch[p + 1] >= 0x80 else ch[p + 1]
            if n <= 0:
                p += 2
                continue
            if p + 2 + n > end:
                return False
            deltas = [ch[p + 2 + i] - 256 if ch[p + 2 + i] >= 0x80 else ch[p + 2 + i] for i in range(n)]
            p += 2 + n
            pos = p
            for d in deltas:
                e = pos + d
                if e < pos or e > end:
                    return False
                if not parse_cond(ch, fn_count, base, refs, dom, endbit, scene, room, cidx, local, pos, e, depth + 1):
                    return False
                pos = e
            p = pos
        elif 0xEF <= b <= 0xFE:
            code = 254 - b
            w = CONDW[code]
            if p + 1 + w > end:
                return False
            if code == 3:
                endbit.append({"scene": scene, "room": room, "condChunk": cidx, "offset": base + p, "endId": ch[p + 1]})
            local.append((code, CONDNAME[code], list(ch[p + 1:p + 1 + w])))
            p += 1 + w
        else:
            p += 1
    return True


def main():
    room_scenes = defaultdict(list)
    for s in MAPS["scenes"]:
        room_scenes[s["header"]["scene"]].append(s["id"])

    sites = []
    endbit_reads = []
    unparsed = []
    for s in MAPS["scenes"]:
        sid = s["id"]
        room = s["header"]["scene"]
        fc = s["functions"]["count"]
        fnchunks = [bytes.fromhex(c["hex"]) for c in s["functions"]["chunks"]]
        condchunks = [bytes.fromhex(c["hex"]) for c in s["conditions"]["chunks"]]
        rev = defaultdict(list)
        for ci, ch in enumerate(condchunks):
            refs, dom = [], {}
            if not parse_cond(ch, fc, 0, refs, dom, endbit_reads, sid, room, ci):
                unparsed.append((sid, ci))
            for o, fid in refs:
                rev[fid].append({"condChunk": ci, "offset": o, "dom": dom[o]})
        for fi, ch in enumerate(fnchunks):
            ops = list(walk_func(ch))
            for k, (o, op, args) in enumerate(ops):
                if op in (15, 70):
                    a = args[0]
                    sites.append({
                        "scene": sid, "room": room, "funcChunk": fi, "offset": o, "op": op, "arg": a,
                        "endingId": a % 100 if op == 15 else a,
                        "kindQuotient": (a // 100) if op == 15 else None,
                        "tail": [[o2 - o, op2, list(ch[o2 + 1:o2 + 1 + W[op2]])] for o2, op2, _ in ops[k + 1:k + 8]],
                    })
        for st in sites:
            if st["scene"] == sid:
                st["fnRefs"] = rev.get(st["funcChunk"], [])

    room_events = {}
    for m in MAPS["maps"]:
        ev = defaultdict(list)
        for d in m["doors"]:
            ev[d["eventId"]].append({"kind": "door", "x": d["x"], "y": d["y"], "resourceIndex": d.get("resourceIndex")})
        for sp in m["sprites"]:
            if sp.get("eventId") is not None:
                ev[sp["eventId"]].append({"kind": "sprite", "x": sp["x"], "y": sp["y"], "resourceId": sp.get("resourceId")})
        room_events[m["id"]] = {"name": m["name"], "floor": m.get("floor"),
                                "events": {str(k): v for k, v in sorted(ev.items(), key=lambda x: (x[0] is None, x[0]))}}

    out = {
        "notes": {
            "op15": "EventMgr_onFunctions @0x3ed9c: stopSkip; id=arg%100 (quotient discarded by native); strb id->[interp+0x45e]; GameData_setSwitchEndOn(id); GameFrame_loadGameOver()",
            "op70": "EventMgr_setSwitch subtype 0x46 @0x3a964: stopSkip; GameData_setSwitchEndOn(id); QuikSave_OnMsgOpen(1) auto-quicksave prompt; no gameover",
            "bank": "GameData_setSwitchEndOn @0x40c80: 4-byte LSB-first bank, byte=id>>3 mask=1<<(id&7); id==25 -> GameData_setClearCnt(1)",
            "gameoverFree": "GameFrame_freeGameOver @0x43754: 3<=id<=9 -> GameFrame_initTimeGameOver (clear NPC 7..0x13, door 7..0x9, event 0x58..0xb9 + 0x33..0x40 switch banks) + LoadFrame_setLoadWhat(4,0xf); else plain gameover",
            "condWidths": "CONDW verified per case body; funcwidths.json cond.realWidths[2]/[4] are mis-mapped (6 and 1 in reality)",
            "condParse": "1912/1912 cond chunks now parse exact under this model",
        },
        "sites": sites,
        "endbitReads": endbit_reads,
        "unparsedCondChunks": unparsed,
        "roomScenes": {str(k): v for k, v in sorted(room_scenes.items())},
        "roomEvents": room_events,
        "kindQuotientHist": dict(Counter(st["kindQuotient"] for st in sites if st["op"] == 15)),
        "op15Ids": sorted({st["endingId"] for st in sites if st["op"] == 15}),
        "op70Ids": sorted({st["endingId"] for st in sites if st["op"] == 70}),
        "op15SiteCount": sum(1 for st in sites if st["op"] == 15),
        "op70SiteCount": sum(1 for st in sites if st["op"] == 70),
    }
    (ROOT / "spec-endings" / "endings-sites.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("sites:", len(sites), "op15:", out["op15SiteCount"], "op70:", out["op70SiteCount"],
          "unparsed:", len(unparsed), "endbitReads:", len(endbit_reads))


if __name__ == "__main__":
    main()
