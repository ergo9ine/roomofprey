"""Compose RoP3 endings.json + table.md from walk evidence (endings-sites3.json,
di5-decoded.json, rooms-names.json). Read-only inputs; writes only spec-endings/.

Ending 26 (SIN, true ending) carries the coverage map's single alignment defect:
its op95 unlock bytes `5f 1a` sit at SCR_M_142 F2 @139 / SCR_M_143 F3 @139, but the
native-fixed width table (EventMgr_setMovePos @0x45ecc s8-table @0x9fd84: op1=4,
op2=5, op3=5, op4=5, op8=4, op9=5) makes the 0x5f the 5th/duration byte of an op3
record, so the shipped VM walks past the unlock (both chunks still parse EOF-exact
as `op3[68 01 0d 1e 5f] op26[0d] op20[0d] op5[1c]`). Recovered alignment = the
single local variant op3@134 -> 4 bytes: tail becomes `op3(x,y) op95[26] op13[14]
op13[05] op28`, byte-isomorphic to every live gallery close (219: `5f 1d 0d 20 0d
05 1c`; 143F2: `95 18 ... 13 05 1c`) and restoring the op28 terminator all 4 clean
op95 chunks carry. Disposition mirrors RoP2 ending 19: recovered site, runtime-
confirm once at P1/P6, do NOT change global widths[3]=5.
"""
from __future__ import annotations

import json
import pathlib
from collections import Counter

HERE = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "spec-endings"
SITES = json.loads((HERE / "endings-sites3.json").read_text(encoding="utf-8"))
DI5 = json.loads((HERE / "di5-decoded.json").read_text(encoding="utf-8"))
ROOMS = {int(k): v["name"] for k, v in json.loads((HERE / "rooms-names.json").read_text(encoding="utf-8")).items()}

RECOVERED_26 = [
    {
        "scene": 142, "room": 118, "funcChunk": 2, "offset": 139, "op": 95, "arg": 26,
        "endingId": 26, "eofExact": False,
        "confidence": "best-fit data-intent: single local variant op3@134 width 5->4 (native setMovePos table pins global 5); ONLY EOF readings that boundary-align 139 (variants {4},{2}); tail `5f 1a 0d 14 0d 05 1c` byte-isomorphic to unlock-29 close (SCR_M_219 F1) and every clean op95 chunk ends `.. 13 05 1c`(=op13 op28); standard parse gives the corpus's ONLY op3 records with duration byte 0x5f (all 1050 legit records have dur<=0x28, mode 0x05) and leaves these two live roll functions without the op28 close that all 4/4 clean op95 funcs end with. Shipped VM (fixed Token_get n=5) never fires it -> SIN dark in vanilla (genuine data defect); port: adopt recovered alignment in these 2 chunks, runtime-confirm once (P1/P6).",
        "fnRefs": [{"condChunk": 1, "offset": 0, "dom": []}],
        "tail": [[2, 13, [20]], [4, 13, [5]], [6, 28, []]],
    },
    {
        "scene": 143, "room": 121, "funcChunk": 3, "offset": 139, "op": 95, "arg": 26,
        "endingId": 26, "eofExact": False,
        "confidence": "twin of the SCR_M_142 F2 site (chunks byte-identical @95..EOF except op3 x: 0x0168 vs 0x0123; same roll template also ends SCR_M_214 F0 as `03 48 01 0d 1e 1c` = op3(4)+op28 under the variant)",
        "fnRefs": [{"condChunk": 2, "offset": 0, "dom": []}],
        "tail": [[2, 13, [20]], [4, 13, [5]], [6, 28, []]],
    },
]

MISSION = {0: "setMissionSwitch(4,1)", 1: "setMissionSwitch(5,1)", 2: "setMissionSwitch(0xE,1) + setClearCnt(1) [TRUE-ENDING cascade]"}

TIMER_ROOMS = "16-room 4층 bomb-countdown sweep (same fn@467, C3@12)"


def dom_str(dom):
    return "[" + ", ".join(d[1] + "(" + " ".join(hex(v) for v in d[2]) + ")" for d in dom[-2:]) + "]"


def refs_str(st):
    parts = []
    for r in st.get("fnRefs", [])[:4]:
        s = f"C{r['condChunk']}@{r['offset']}"
        if r["dom"]:
            s += " " + dom_str(r["dom"])
        parts.append(s)
    return "; ".join(parts) or "NONE(dead?)"


def trigger_summary(eid, sts):
    kinds = Counter()
    rooms = set()
    for st in sts:
        rooms.add(st["room"])
        for r in st.get("fnRefs", []):
            c = r["condChunk"]
            if c == 0:
                kinds["C0-entry/zone-scan"] += 1
            elif c == 1:
                kinds["C1-dispatch"] += 1
            elif c == 2:
                kinds["C2-popup-OK"] += 1
            elif c == 3:
                kinds["C3-TIMER-EXPIRY"] += 1
            elif c == 4:
                kinds["C4-key"] += 1
            else:
                ev = SITES["roomEvents"].get(str(st["room"]), {}).get("events", {}).get(str(c))
                kinds[f"C{c}-{'door/sprite-event' if ev else 'script-event'}"] += 1
    dom_any = " ∪ ".join(sorted({f"{k}" for k, v in kinds.items()}))
    return rooms, dom_any


def main():
    endings = {}
    for row in DI5:
        eid = row["id"]
        go = [st for st in SITES["sites"] if st["endingId"] == eid and st["op"] == 18]
        un = [st for st in SITES["sites"] if st["endingId"] == eid and st["op"] == 95]
        recovered = eid == 26
        if recovered:
            un = RECOVERED_26
        rooms, trig = trigger_summary(eid, go + un)
        if un:
            kind = ("gallery·op95 (EventMgr_setSwitch subtype 0x5f: stopSkip + setSwitchEndOn + QuickSave_OnMsgOpen(1); "
                    "no GameOver; func closes op13[05]+op28 bgm-release)")
        else:
            kind = "death·op18 (id=arg%100 → [interp+0x505]; setSwitchEndOn + EventMgr_loadGameOver; single fixed gameover presentation — no per-id kind branch anywhere)"
        if recovered:
            kind += "; RECOVERED SITE (alignment defect, see confidence)"
        secs = row["section"]
        casc = MISSION.get(secs, f"section={secs}: no mission cascade (setter returns after bank set)")
        tail_flavors = sorted({("timeline-op96" if any(t[1] == 96 for t in st["tail"]) else "") +
                               ("deferredMap-op61[" + next(str(t[2][0]) for t in st["tail"] if t[1] == 61) + "]" if any(t[1] == 61 for t in st["tail"]) else "")
                              for st in go + un})
        endings[str(eid)] = {
            "id": eid,
            "title": row["title"],
            "route": row["char"],
            "dsc": row["dsc"],
            "hint": row["hint"],
            "section": row["section"],
            "missionCascade": casc,
            "kind": kind,
            "unlockSite": ([{"scene": st["scene"], "room": st["room"], "funcChunk": st["funcChunk"],
                             "byteOffset": st["offset"], "arg": st["arg"],
                             **({"confidence": st["confidence"]} if "confidence" in st else {}),
                             "refs": [{"condChunk": r["condChunk"], "offset": r["offset"],
                                       "dominatingPredicates": [[d[1], [hex(v) for v in d[2]]] for d in r["dom"][-3:]]}
                                      for r in st.get("fnRefs", [])]}
                            for st in un] if un else
                           "embedded-in-op18 (unlock executes inside the GameOver handler itself)"),
            "gameoverSites": [{"scene": st["scene"], "room": st["room"], "funcChunk": st["funcChunk"],
                               "byteOffset": st["offset"], "arg": st["arg"],
                               "refs": [{"condChunk": r["condChunk"], "offset": r["offset"],
                                         "dominatingPredicates": [[d[1], [hex(v) for v in d[2]]] for d in r["dom"][-3:]]}
                                        for r in st.get("fnRefs", [])]}
                              for st in go],
            "bankBit": {"bankBytes": 4, "lsbFirst": True, "byte": eid >> 3, "mask": 1 << (eid & 7),
                        "addressing": "byte=id>>3 bit=id&7 (GameData_setBitSwitch @0x4c6a4 via setSwitchEndOn @0x4f458; guard id<=0x1d)"},
            "triggerRooms": sorted(rooms),
            "triggerSummary": trig,
            "triggerDetail": [f"scr{st['scene']} room{st['room']}({ROOMS.get(st['room'],'?')}) fn{st['funcChunk']}@{st['offset']} <- {refs_str(st)}" for st in go + un],
            "notesTail": tail_flavors,
            "siteCount": {"op18": len(go), "op95": len(un)},
        }

    kd = Counter(("gallery-op95" if e["siteCount"]["op95"] and not e["siteCount"]["op18"] else "death-op18") for e in endings.values())
    timer_ids = sorted(int(k) for k, e in endings.items() if "C3-TIMER-EXPIRY" in e["triggerSummary"])
    meta = {
        "source": ".analysis/rop3 (221 SCR banks from assets/manifest+analysis/records, d/DI_05 30 rows, native guest3.arm32 disasm: dispatch-functions-rop3.txt/setswitch-rop3.txt/endmenu-rop3.txt/xrefs.json)",
        "method": "RoP2 spec-endings methodology: op18 GAMEOVER(1)+op95 END-UNLOCK(1) enumeration in decoded func chunks (3736/3774 EOF + raw 5f-scan of the 38 defect chunks) + reverse xref through all 2923 cond chunks (walk3 model) + d/DI_05 decode via native getter framing + whole-binary setSwitchEndOn/0x505 xref scan",
        "gameoverKind": "RoP3 has NO per-id gameover kind: [interp+0x505] is written once (op18 handler) and read NOWHERE in the binary (xrefs.json: 0 readers over 2300 sized symbols); EventMgr_initTimeGameOver @0x4194c is an EMPTY stub (RoP2 freeGameOver id-in[3,9] partial-reset GONE); EventMgr_loadGameOver @0x43914 fixed presentation ([interp+0x503]=0, GM_LoadImage, SP_loadSpResS, changeStateGameOver(0)). All behavioral variety is script-side (op55 gameover text kind3, timeline op96, deferredMap op61). op18 args all <100 (kind quotient 0, 54/54)",
        "unlock": "op95 = setSwitch subtype 0x5f @0x450a0: setSwitchEndOn(token) + QuickSave_OnMsgOpen(1) auto-save prompt (only call site of QuickSave_OnMsgOpen in binary)",
        "bank": "4 bytes LSB-first via GameData_setBitSwitch; setSwitchEndOn guard id<=29; capacity 32, 30 authored; NEW cascade via ItemData_getEndSection(d/DI_05 byte@2): 0->mission4 (25 rows), 1->mission5 (id24), 2->mission0xE+setClearCnt(1) (id26 SIN TRUE END), 3/4 (ids 28,29,27) -> no cascade",
        "dispatch": "checkAndDoEvent(r0=eventId, r1=condChunk): entry=0, popup/menu-element=2, TIMER-EXPIRY=3 (GameFrame_TimerGameOver @0x502e8 setSwitchEvent(44,1)+TimerOff+check(-1,3)), key=4, door/sprite=record id [interp+0x418+edge], op24-deferred=token; C1 = script dispatch (quiz/continue)",
        "totals": {"op18Sites": SITES["op18SiteCount"], "op95Sites": SITES["op95SiteCount"] + 2,
                   "op18Ids": SITES["op18Ids"], "op95Ids": sorted(set(SITES["op95Ids"]) | {26}),
                   "kindDist": dict(kd), "timerExpiryIds": timer_ids,
                   "endBitReads": SITES["endbitReads"],
                   "endBitGate": "SCR_00 C0 ff-branch@99: endBit(27)->fn7 · endBit(26)->fn2 (the ONLY two endBit predicates in 2923 chunks; new-cycle/hidden-route gate, RoP2's 25&26 analogue)",
                   "defectChunks": {"func": SITES["funcChunksFail"], "cond": SITES["condChunksFail"],
                                    "containingEndings": ["26 (recovered; NOT among the 38 walk-fail chunks — both chunks are EOF-exact standard parses, defect is a local op3 width)"]}},
    }
    (HERE / "endings.json").write_text(json.dumps({"meta": meta, "endings": endings}, ensure_ascii=False, indent=1), encoding="utf-8")

    L = ["| id | title | route | sec | kind | UN | GO | bank bit | rooms (scenes) | trigger (cond chunks · gates) |",
         "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for eid in range(30):
        e = endings[str(eid)]
        bits = f"b{e['bankBit']['byte']}·{hex(e['bankBit']['mask'])}"
        kind = "gallery·op95" if e["siteCount"]["op95"] and not e["siteCount"]["op18"] else "death·op18"
        if eid == 26:
            kind += "★recovered"
        L.append(f"| {eid} | {e['title']} | {e['route']} | {e['section']} | {kind} | {e['siteCount']['op95']} | {e['siteCount']['op18']} | {bits} | "
                 + ", ".join(f"R{r}·{ROOMS.get(r, '?')}" for r in e["triggerRooms"]) + " | " + e["triggerSummary"] + " |")
    (HERE / "table.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print("kind distribution:", dict(kd))
    print("timer-expiry ids (C3-dispatched deaths):", timer_ids)
    print("total sites:", sum(e["siteCount"]["op18"] + e["siteCount"]["op95"] for e in endings.values()))
    print("wrote endings.json, table.md")


if __name__ == "__main__":
    main()
