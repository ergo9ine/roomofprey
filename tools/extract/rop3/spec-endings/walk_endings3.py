"""RoP3 ending coverage walk (analysis only; writes under spec-endings/ only).

For every ending id 0..29:
  * op18 GAMEOVER sites (arg = kind*100+endingId; native handler keeps only
    arg%100 and discards the quotient - EventMgr_onFunctions case18 body
    @0x4b30c: stopSkip -> Token_get(1) -> id=arg%100 -> strb [interp+0x505]
    -> GameData_setSwitchEndOn(id) -> EventMgr_loadGameOver()),
  * op95 END-UNLOCK sites (EventMgr_setSwitch subtype 0x5f body @0x450a0:
    stopSkip -> GameData_setSwitchEndOn(token) -> QuickSave_OnMsgOpen(1)),
  * raw `5f 1a` scan over ALL func chunks incl. the 38 walk-defect chunks
    (ending 26 lives behind an alignment defect per PORT_PLAN §3),
  * reverse xref through all 2923 condition chunks (walk3.py model: byte<
    fnCount=fnref; 0xff signed branch windows; predicate 0xE0..0xFE,
    code=254-byte, CONDW3 19 codes),
  * dominating predicates per fnref, opcode tail per site,
  * end-bit predicate reads (code 3 / byte 0xfb),
  * mf room grammar (RoP1/RoP2 byte-identical): names + door/sprite eventIds
    for trigger labels,
  * d/DI_05 decode with native getter framing:
    [u16 rowSize][u8 section @2][u8 len title @3][title][u8 char][u8 dsc][u8 hint]
    (proven: CSV_getText(5,id,byteOffset=3,skipN) for title/summary/dsc/hint =
    N0..3, CSV_getByte(5,id,2)=section from GameData_setSwitchEndOn cascade).

Writes endings-sites3.json. Native evidence: xrefs.json (companion scan).
"""
from __future__ import annotations

import json
import pathlib
import struct
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3"
HERE = ROOT / "spec-endings"
man = json.loads((ROOT / "assets" / "manifest.json").read_text(encoding="utf-8"))
BYNAME = {r["name"]: r for r in man["records"] if r.get("name")}
FILES = {int(p.name.split("-")[0]): p for p in (ROOT / "analysis" / "records").glob("*.bin")}
W = {int(k): v for k, v in json.loads((ROOT / "native" / "funcwidths-best3.json").read_text(encoding="utf-8"))["widths"].items()}
NOPS = 107

# CONDW3 = walk3.py (2923/2923 exact-parse), per EventMgr_onConditions @0x4b54c bodies
CONDW = {0: 2, 1: 1, 2: 6, 3: 1, 4: 3, 5: 1, 6: 2, 7: 1, 8: 2, 9: 1, 10: 2,
         11: 1, 12: 1, 13: 6, 14: 4, 15: 2, 16: 3, 17: 7, 18: 6}
CONDNAME = {0: "charSwitchEq", 1: "cursorTypeEq", 2: "defaultSwTriple", 3: "endBit",
            4: "charHp", 5: "haveItem", 6: "keywordSwitchEq", 7: "curMapEq",
            8: "selectSwitchEq", 9: "situSwitchEq", 10: "timerRemain", 11: "heroCharEq",
            12: "cursorType0WordEq", 13: "bgiType", 14: "fgiRgbTypeEq", 15: "frameByteWr",
            16: "doorWH", 17: "eventZone7B", 18: "makeParObj"}

OPNAME = {0: "focusObject", 12: "text?", 13: "text?", 18: "GAMEOVER+unlock", 23: "minigameReq",
          24: "deferredEvent", 26: "?", 44: "textScript", 45: "textScript", 46: "battleEnd",
          47: "battleStart", 48: "?", 49: "text", 50: "text", 51: "text", 54: "text",
          56: "text", 61: "deferredMAP", 87: "select", 88: "select", 89: "select",
          90: "select", 91: "?", 92: "?", 93: "swCharA", 94: "swCharB", 95: "END-UNLOCK",
          96: "timeLine", 97: "miniMapGoal", 98: "charHp", 99: "kwIfGtA", 100: "kwIfGtB",
          101: "mission", 102: "profileClear", 103: "profile", 104: "swSelect",
          105: "swSitu", 106: "timeLine2"}


def rd(nm):
    return FILES[BYNAME[nm]["index"]].read_bytes()


def load_scene_banks():
    scenes = []
    for nm in sorted(k for k in BYNAME if k.startswith("ms/SCR_M_")):
        d = rd(nm)
        sid = int(nm.split("_")[-1])
        hdr = list(d[:7])
        if len(d) == 10:
            scenes.append({"id": sid, "name": nm, "hdr": hdr, "conds": None, "funcs": None, "empty": True})
            continue
        off = 7
        got = []
        for width in (d[0], d[1]):
            count = d[off]; off += 1
            if width > 1:
                lens = [struct.unpack_from("<H", d, off + 2 * i)[0] for i in range(count)]
                off += 2 * count
            else:
                lens = list(d[off:off + count]); off += count
            p = off
            chs = []
            for n in lens:
                chs.append(d[p:p + n]); p += n
            off = p
            got.append(chs)
        scenes.append({"id": sid, "name": nm, "hdr": hdr, "conds": got[0], "funcs": got[1], "empty": False})
    return scenes


def parse_cond(ch, fn_count, refs, dom, endbit, ctx, domstack=(), lo=None, hi=None, depth=0):
    p = 0 if lo is None else lo
    end = len(ch) if hi is None else hi
    if depth > 24:
        return False
    local = list(domstack)
    while p < end:
        b = ch[p]
        if b < 0x80:
            if b < fn_count:
                refs.append((p, b))
                dom[p] = list(local)
            else:
                return False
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
            for delta in deltas:
                e = pos + delta
                if e < pos or e > end or not parse_cond(ch, fn_count, refs, dom, endbit, ctx, local, pos, e, depth + 1):
                    return False
                pos = e
            p = pos
        elif 0xE0 <= b <= 0xFE:
            code = 254 - b
            w = CONDW[code]
            if p + 1 + w > end:
                return False
            if code == 3:
                endbit.append({**ctx, "offset": p, "endId": ch[p + 1]})
            local.append((code, CONDNAME[code], list(ch[p + 1:p + 1 + w])))
            p += 1 + w
        else:
            return False
    return True


def walk_func(ch):
    p = 0
    out = []
    while p < len(ch):
        op = ch[p]
        if op >= NOPS:
            return out, p
        w = W[op]
        if p + 1 + w > len(ch):
            return out, p
        out.append((p, op, ch[p + 1:p + 1 + w]))
        p += 1 + w
    return out, p


def parse_mf():
    rooms = {}
    for nm in sorted(k for k in BYNAME if k.startswith("mf/FILE_M_")):
        rid = int(nm.split("_")[-1])
        d = rd(nm)
        p = 0
        def u8():
            nonlocal p
            v = d[p]; p += 1; return v
        def u16():
            nonlocal p
            v = struct.unpack_from("<H", d, p)[0]; p += 2; return v
        def take(n):
            nonlocal p
            v = d[p:p + n]; p += n; return v
        music = u8(); image = u8()
        floor = take(u8()).decode("cp949", "replace")
        name = take(u8()).decode("cp949", "replace")
        take(u8())
        for _ in range(3):
            for _ in range(u8()):
                u8(); u16(); u16()
        drs = []
        for _ in range(u8()):
            i = u8(); x = u16(); y = u16(); ev = u8()
            drs.append({"id": i, "x": x, "y": y, "eventId": ev})
        take(u8())
        sprs = []
        for _ in range(u8()):
            res = u8(); x = u16(); y = u16()
            ev = u8() if x & 0x8000 else None
            sprs.append({"res": res, "x": x & 0x7FFF, "y": y, "eventId": ev})
        rooms[rid] = {"name": name, "floor": floor, "music": music, "image": image,
                      "doors": drs, "sprites": sprs, "trail": len(d) - p}
    return rooms


def decode_di05():
    d = rd("d/DI_05")
    rows = []
    p = 0
    while p < len(d):
        n = int.from_bytes(d[p:p + 2], "little")
        rows.append(d[p + 2:p + 2 + n]); p += 2 + n
    assert p == len(d) and len(rows) == 30
    out = []
    for i, r in enumerate(rows):
        section = r[0]
        q = 1
        cells = []
        while q < len(r):
            L = r[q]
            cells.append(r[q + 1:q + 1 + L].decode("cp949", "replace").split("\x00")[0])
            q += 1 + L
        title, char, dsc, hint = (cells + ["", "", "", ""])[:4]
        out.append({"id": i, "section": section, "title": title, "char": char,
                    "dsc": dsc, "hint": hint, "eofExact": q == len(r), "extraCells": cells[4:]})
    return out


def main():
    scenes = load_scene_banks()
    rooms = parse_mf()
    di05 = decode_di05()
    (HERE / "rooms-names.json").write_text(json.dumps(
        {str(k): {"name": v["name"], "floor": v["floor"], "trail": v["trail"]} for k, v in rooms.items()},
        ensure_ascii=False, indent=1), encoding="utf-8")
    (HERE / "di5-decoded.json").write_text(json.dumps(di05, ensure_ascii=False, indent=1), encoding="utf-8")

    room_scenes = defaultdict(list)
    for s in scenes:
        room_scenes[s["hdr"][3]].append(s["id"])

    sites, endbit_reads, unparsed_func, raw5f1a, raw12 = [], [], [], [], []
    for s in scenes:
        if s["empty"]:
            continue
        sid, room, fc = s["id"], s["hdr"][3], len(s["funcs"])
        rev = defaultdict(list)
        for ci, ch in enumerate(s["conds"]):
            refs, dom = [], {}
            ok = parse_cond(ch, fc, refs, dom, endbit_reads,
                            {"scene": sid, "room": room, "condChunk": ci})
            if not ok:
                unparsed_func.append(("COND", s["name"], ci))
            for o, fid in refs:
                rev[fid].append({"condChunk": ci, "offset": o, "dom": dom[o]})
        for fi, ch in enumerate(s["funcs"]):
            ops, stop = walk_func(ch)
            eof = stop == len(ch)
            if not eof:
                unparsed_func.append(("FUNC", s["name"], fi, len(ch), stop))
            # raw pattern scan regardless of walk outcome
            for pos in range(len(ch) - 1):
                if ch[pos] == 0x5F and ch[pos + 1] <= 0x1D:
                    raw5f1a.append({"scene": sid, "funcChunk": fi, "offset": pos,
                                    "arg": ch[pos + 1], "eofExact": eof})
            for k, (o, op, args) in enumerate(ops):
                if op == 18:
                    a = args[0]
                    raw12.append({"scene": sid, "funcChunk": fi, "offset": o, "arg": a})
                    sites.append({"scene": sid, "room": room, "funcChunk": fi, "offset": o,
                                  "op": 18, "arg": a, "endingId": a % 100,
                                  "kindQuotient": a // 100, "eofExact": eof,
                                  "tail": [[o2 - o, op2, list(ch[o2 + 1:o2 + 1 + W[op2]])]
                                           for o2, op2, _ in ops[k + 1:k + 8]]})
                elif op == 95:
                    a = args[0]
                    sites.append({"scene": sid, "room": room, "funcChunk": fi, "offset": o,
                                  "op": 95, "arg": a, "endingId": a, "kindQuotient": None,
                                  "eofExact": eof,
                                  "tail": [[o2 - o, op2, list(ch[o2 + 1:o2 + 1 + W[op2]])]
                                           for o2, op2, _ in ops[k + 1:k + 8]]})
        for st in sites:
            if st["scene"] == sid:
                st["fnRefs"] = rev.get(st["funcChunk"], [])

    # op95 raw hits must equal walked hits except defect chunks
    walked95 = {(st["scene"], st["funcChunk"], st["offset"]) for st in sites if st["op"] == 95}
    raw_only = [h for h in raw5f1a if (h["scene"], h["funcChunk"], h["offset"]) not in walked95]

    out = {
        "notes": {
            "op18": "EventMgr_onFunctions case18 @0x4b30c: str[sp]; stopSkip; Token_get(1); id=arg%100 (smull magic, quotient discarded); and 0xff; strb id->[interp+0x505]; GameData_setSwitchEndOn(id); EventMgr_loadGameOver() @0x43914 (GM_LoadImage + SP_loadSpResS + changeStateGameOver(0))",
            "op95": "EventMgr_setSwitch @0x44ee0 subtype 0x5f body @0x450a0: stopSkip; GameData_setSwitchEndOn(token@interp+0xe); QuickSave_OnMsgOpen(1); no GameOver",
            "bank": "GameData_setSwitchEndOn @0x4f458: guard id<=0x1d; GameData_setBitSwitch @0x4c6a4 byte=id>>3 bit=id&7 LSB-first; then ItemData_getEndSection(id)=d/DI_05 byte@2: 0->setMissionSwitch(4,1), 1->setMissionSwitch(5,1), 2->setMissionSwitch(0xE,1)+setClearCnt(1)",
            "kind": "NO per-id gameover kind branch in RoP3: [interp+0x505] has ZERO readers in the whole binary (xrefs.json); EventMgr_initTimeGameOver @0x4194c is an EMPTY stub (bx lr) - RoP2's freeGameOver id-in[3,9] partial reset is GONE; single fixed loadGameOver presentation for all deaths",
            "dispatch": "EventMgr_checkAndDoEvent(r0=eventIdSentinel, r1=condChunk) @0x4be10: entry=0 (onMsgMapEvent), popup/menu-element=2 (GameFrame_SetElementFunc), TIMER-EXPIRY=3 (GameFrame_TimerGameOver @0x502e8: setSwitchEvent(44,1)+TimerOff+check(-1,3)), key=4 (GameFrame_KeyProc), door/edge=[interp+0x418+edge] record id (onMsgMoveEdge), op24-deferred=[interp+0xe] token (tickEvent state 0x18)",
            "condParse": "walk3 model, 2923/2923",
        },
        "sites": sites,
        "rawUnlockOnlyInDefect": raw_only,
        "rawUnlockAll": raw5f1a,
        "endbitReads": endbit_reads,
        "unparsedChunks": unparsed_func,
        "roomScenes": {str(k): v for k, v in sorted(room_scenes.items())},
        "roomEvents": {str(r): {"name": m["name"], "floor": m["floor"],
                                "events": {str(e): [{"kind": "door", "x": d["x"], "y": d["y"]} for d in m["doors"] if d["eventId"] == e]
                                                     + [{"kind": "sprite", "x": sp["x"], "y": sp["y"], "res": sp["res"]} for sp in m["sprites"] if sp["eventId"] == e]
                                           for e in sorted({d["eventId"] for d in m["doors"]} | {sp["eventId"] for sp in m["sprites"] if sp["eventId"] is not None})}}
                        for r, m in sorted(rooms.items())},
        "kindQuotientHist": dict(Counter(st["kindQuotient"] for st in sites if st["op"] == 18)),
        "op18Ids": sorted({st["endingId"] for st in sites if st["op"] == 18}),
        "op95Ids": sorted({st["endingId"] for st in sites if st["op"] == 95}),
        "op18SiteCount": sum(1 for st in sites if st["op"] == 18),
        "op95SiteCount": sum(1 for st in sites if st["op"] == 95),
        "funcChunksFail": sum(1 for u in unparsed_func if u[0] == "FUNC"),
        "condChunksFail": sum(1 for u in unparsed_func if u[0] == "COND"),
    }
    (HERE / "endings-sites3.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("sites:", len(sites), "op18:", out["op18SiteCount"], "op95:", out["op95SiteCount"],
          "raw-unlock-not-walked:", raw_only)
    print("op18Ids:", out["op18Ids"])
    print("op95Ids:", out["op95Ids"], "endbitReads:", endbit_reads)
    print("funcFail:", out["funcChunksFail"], "condFail:", out["condChunksFail"])
    print("quotientHist:", out["kindQuotientHist"])


if __name__ == "__main__":
    main()
