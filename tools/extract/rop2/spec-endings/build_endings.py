"""Compose endings.json: per-ending coverage record from the walk evidence
(endings-sites.json) + decoded catalog (di5-decoded.json). Read-only inputs,
writes only spec-endings/endings.json.
"""
from __future__ import annotations

import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2" / "spec-endings"
SITES = json.loads((HERE / "endings-sites.json").read_text(encoding="utf-8"))
DI5 = json.loads((HERE / "di5-decoded.json").read_text(encoding="utf-8"))
MAPS = json.loads((HERE.parent / "assets" / "maps.json").read_text(encoding="utf-8"))

# Recovered 79th gameover site: SCR_M_90 func#53 (the single known func-walk
# defect). Exhaustive least-variant search: the ONLY alignment reaching EOF
# uses a 1-byte op33 operand at byte 34 and then ends `op10[0a] op15[13]
# op24-ret` - op15 id 19 at byte 118, exact EOF. fn53 is live: cond chunks
# 3/4/6/7 of scene 90 reference it gated by defaultSwTriple(event 0x0155 set)
# + cursorTypeEq(0x68). All 640 other op33 sites are the 4-byte record, so
# this is a local compiler variant, flagged confidence=parsed-best-fit.
RECOVERED_19 = {
    "scene": 90, "room": 35, "funcChunk": 53, "offset": 118, "arg": 19, "tail": [],
    "confidence": "best-fit alignment (unique EOF-exact parse; least-variant=1: op33@34 as 1-byte; standard 4-byte walk stops at 0x87 byte 75 leaving 46B 'junk' that is exactly one parse away from GAMEOVER 19 + RET + EOF)",
    "fnRefs": [
        {"scene": 90, "condChunk": 3, "offset": 40, "dominatingPredicates": [["defaultSwTriple", ["0x55", "0x1", "0xff", "0xff", "0xff", "0xff"]], ["cursorTypeEq", ["0x68"]]]},
        {"scene": 90, "condChunk": 4, "offset": 36, "dominatingPredicates": [["defaultSwTriple", ["0x55", "0x1", "0xff", "0xff", "0xff", "0xff"]], ["cursorTypeEq", ["0x68"]]]},
        {"scene": 90, "condChunk": 6, "offset": 36, "dominatingPredicates": [["defaultSwTriple", ["0x55", "0x1", "0xff", "0xff", "0xff", "0xff"]], ["cursorTypeEq", ["0x68"]]]},
        {"scene": 90, "condChunk": 7, "offset": 36, "dominatingPredicates": [["defaultSwTriple", ["0x55", "0x1", "0xff", "0xff", "0xff", "0xff"]], ["cursorTypeEq", ["0x68"]]]},
    ],
}


def fix(s):
    if not isinstance(s, str):
        return s
    for enc in ("cp1252", "latin1"):
        try:
            return s.encode(enc).decode("cp949")
        except Exception:
            continue
    return s


ROOMS = {m["id"]: fix(m["name"]) for m in MAPS["maps"]}
_RN = json.loads((HERE / "rooms-names.json").read_text(encoding="utf-8"))
ROOMS = {int(k): v["name"] for k, v in _RN.items()}
SCENES = {s["id"]: s["header"]["scene"] for s in MAPS["scenes"]}


def trigger_label(room, chunk):
    evs = SITES["roomEvents"][str(room)]["events"]
    if chunk == 0:
        return "C0 room-entry/idle scan (cursor zones + switch gates)"
    if chunk == 13:
        return "C13 timer-expiry dispatch (no door/sprite uses id 13 in this room)"
    if chunk == 12:
        return "C12 (companion scene-reset/continue chunk; verify dispatch owner)"
    if str(chunk) in evs:
        kinds = {e["kind"] for e in evs[str(chunk)]}
        return f"C{chunk} = room event {chunk} ({'/'.join(sorted(kinds))} in room table)"
    return f"C{chunk} (script event id; no door/sprite record - dispatched by zone/select/minigame handler)"


NOTES = {
 12: "BAD END (catalog {[배드 엔딥]} tag); unlock after escape-scene failsafe; gallery row lit via op70+quicksave, no gameover",
 15: "site chunk 13 also carries a selectSwitch=0x1A gate -> timer death only in the misled branch",
 16: "three fnrefs in one chunk (offsets 17/29/39): three distinct wrong chip-wiring event-switch triples, single op15 site",
 19: "RECOVERED SITE (SCR_M_90 F53@118): unique EOF-exact alignment needs op33@34 as 1-byte local variant; every EOF-reaching parse includes op15[19]+ret at EOF; fn live via cond C3/C4/C6/C7 (event-switch 0x0155 + cursorType 0x68, room 35 bridge machinery). P1/P6: runtime-confirm once. No op70 site by design (death-embedded unlock).",
 22: "final-chapter countdown: 8 death sites, one per timer scene (C13 unconditional; scr111 variant via C12)",
 23: "NORMAL END {[노멀 엔딥]} tag; scene 116; mirror of 26",
 25: "TRUE END {[트루엔딥]}; setSwitchEndOn special case sets clearCount=1 (new-cycle route flag); scene 125 fn0: op10[30] at 294 then unlock at 296",
 26: "HIDDEN END {[히든 엔딥]}; scene 155 re-hosts room-41 fn1@51; reachable-state gated by SCR_00 C0 endBit(25)/endBit(26) reads (the only endBit predicates in the corpus)",
 27: "스페셜/chase ending: 15 scenes R44 미궁 all die on C13 timer expiry",
 28: "특전 gallery ending in R5 도어락의방 (endless-hell loop framing); no gameover",
 29: "특전 gallery ending R45 우주기지; unlock via C2",
}


def build_notes(eid, row, go, un):
    base = NOTES.get(eid, "")
    if go and eid not in (19,):
        base = (base + " " if base else "") + "Single fixed gameover presentation (loadGameOver); title/art keyed by [interp+0x45e]."
    if 3 <= eid <= 9:
        base = (base + " " if base else "") + "TIME-GAMEOVER teardown: initTimeGameOver clears NPC 7..0x13 / door 7..9 / event 0x58..0xB9 + 0x33..0x40 switch banks, then LoadFrame_setLoadWhat(4,0xf)."
    return (base + " " if base else "") + f"catalog outline=[{row['outline']}]"


def main():
    endings = {}
    for row in DI5:
        eid = row["id"]
        go = [st for st in SITES["sites"] if st["endingId"] == eid and st["op"] == 15]
        un = [st for st in SITES["sites"] if st["endingId"] == eid and st["op"] == 70]
        recovered = eid == 19
        if recovered:
            go = [RECOVERED_19]
        route = row["outline"].split("]")[0].lstrip("[") if row["outline"] else ""

        def site(st):
            refs = [{"scene": st["scene"], "condChunk": r["condChunk"], "offset": r["offset"],
                     "dominatingPredicates": [[d[1], [hex(v) for v in d[2]]] for d in r.get("dom", [])][-3:]}
                    for r in st.get("fnRefs", [])]
            return {"scene": st["scene"], "room": st["room"], "funcChunk": st["funcChunk"],
                    "byteOffset": st["offset"], "arg": st["arg"], "refs": refs}

        rooms = sorted({st["room"] for st in go + un})
        chunks = sorted({st2["condChunk"] for st in go + un for st2 in st.get("fnRefs", [])})
        if un:
            kind = "gallery-unlock (op70): no GameOver; staffRoll+map-switch in same function, setSwitchEndOn + QuikSave_OnMsgOpen(1) prompt"
            if eid == 25:
                kind += "; setSwitchEndOn special case also GameData_setClearCnt(1) (new-cycle flag)"
        elif go:
            if 3 <= eid <= 9:
                kind = "death (op15) TIME-GAMEOVER variant: freeGameOver id-in-[3,9] -> initTimeGameOver (clear NPC 7..0x13, door 7..9, event 0x58..0xB9 + 0x33..0x40 banks) + LoadFrame_setLoadWhat(4,0xf)"
            else:
                kind = "death (op15): GameFrame_loadGameOver (single fixed gameover presentation; ending title drawn from d/DI_5 via [interp+0x45e])"
            if recovered:
                kind += "; RECOVERED SITE - hidden behind the single known func-walk defect chunk (SCR_M_90 F53); see confidence note; P1/P6 must runtime-confirm"
        else:
            kind = "NONE"
        endings[str(eid)] = {
            "id": eid,
            "title": row["title"],
            "route": route,
            "subtitle": row["outline"].split("];", 1)[1] if "];" in (row["outline"] or "") else None,
            "unlockSite": ([site(st) for st in un] if un else
                           ("embedded-in-op15 (unlock executed inside GameOver handler)" if go else None)),
            "gameoverSites": [site(st) for st in go],
            "kind": kind,
            "bankBit": {"bankBytes": 4, "lsbFirst": True, "byte": eid >> 3, "mask": 1 << (eid & 7),
                        "addressing": "byte=id>>3 bit=id&7 (GameData_setSwitchEndOn/getSwitchEnd)"},
            "triggerMap": [{"room": r, "name": ROOMS.get(r), "scenes": sorted(s for s, rm in SCENES.items() if rm == r and s in {st["scene"] for st in go + un})} for r in rooms],
            "triggerEvent": [trigger_label(rooms[0], c) for c in chunks] if rooms else [],
            "triggerEventAll": [
                f"room{st['room']} scr{st['scene']} -> {trigger_label(st['room'], r['condChunk'])}"
                for st in go + un for r in st.get("fnRefs", [])
            ],
            "notes": build_notes(eid, row, go, un),
        }
    meta = {
        "source": ".analysis/rop2 (maps.json 47 rooms/156 scenes, catalogs.json d/DI_5, native disasm libroomofprey2.arm32)",
        "method": "RoP1 ending-coverage-review methodology (unlock enumeration in decoded func chunks + reverse xref through cond streams + catalog decode); op15 GAMEOVER / op70 END-unlock native numbering (dispatch-finger labels shifted -1)",
        "condModel": "byte<functionCount=fnref; ff [n signed][delta x n] recursive windows; predicate=254-byte widths {0:2,1:1,2:6,3:1,4:1,5:2,6:1,7:1,8:1,9:2,10:1,11:1,12:2,13:2,14:3,15:7}; 1912/1912 chunks exact-parse",
        "gameoverKindQuotient": "op15 arg = kind*100+id model; native computes id=arg%100 and DISCARDS quotient; all 78 sites have arg=id<100 => quotient information unused (browser port may ignore or keep raw)",
        "totals": {"op15Sites": SITES["op15SiteCount"] + 1, "op70Sites": SITES["op70SiteCount"],
                   "op15Ids": sorted(set(SITES["op15Ids"]) | {19}), "op70Ids": SITES["op70Ids"],
                   "note": "op15Sites includes 1 recovered site (SCR_M_90 F53 @118, id 19) behind the single walk-defect chunk",
                   "endBitReads": SITES["endbitReads"]},
    }
    (HERE / "endings.json").write_text(json.dumps({"meta": meta, "endings": endings}, ensure_ascii=False, indent=1), encoding="utf-8")
    kd = {}
    for e in endings.values():
        k = ("none-19" if e["unlockSite"] is None and not e["gameoverSites"] else
             "gallery-op70" if e["unlockSite"] and not isinstance(e["unlockSite"], str) else
             "time-gameover" if 3 <= e["id"] <= 9 else "plain-gameover")
        kd[k] = kd.get(k, 0) + 1
    print("kind distribution:", kd)
    print("wrote endings.json")


if __name__ == "__main__":
    main()
