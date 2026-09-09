"""Whole-binary xref scan for RoP3 ending/gameover evidence (read-only).

Mirrors RoP2 spec-endings/scan_xrefs.py on libroomofprey3.arm32:
  * bl-targets: GameData_setSwitchEndOn 0x4f458, GameData_setClearCnt 0x4d4a4,
    EventMgr_loadGameOver 0x43914, EventMgr_changeStateGameOver 0x41950,
    GameData_getSwitchEnd 0x4ce30, EventMgr_checkAndDoEvent 0x4be10,
    EventMgr_initTimeGameOver 0x4194c, GameFrame_TimerGameOver 0x502e8,
    GameFrame_RTimerGameOver?, QuickSave_OnMsgOpen 0x530cc,
  * every ldr/ldrsb/str/strb touching interpreter ending-id slot 0x505,
  * `mov r1,#imm` right before a bl checkAndDoEvent (event dispatch ids).
Writes xrefs.json.
"""
from __future__ import annotations

import io
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))

from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

ELF = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "native" / "guest3.arm32"

TARGETS = {
    0x4F458: "GameData_setSwitchEndOn",
    0x4D4A4: "GameData_setClearCnt",
    0x43914: "EventMgr_loadGameOver",
    0x41950: "EventMgr_changeStateGameOver",
    0x4CE30: "GameData_getSwitchEnd",
    0x4BE10: "EventMgr_checkAndDoEvent",
    0x4194C: "EventMgr_initTimeGameOver",
    0x502E8: "GameFrame_TimerGameOver",
    0x530CC: "QuickSave_OnMsgOpen",
    0x4C6A4: "GameData_setBitSwitch",
    0x4C674: "GameData_getBitSwitch",
}
ENDSLOT = 0x505


def main():
    data = ELF.read_bytes()
    elf = ELFFile(io.BytesIO(data))

    def read_at(address, size):
        for seg in elf.iter_segments():
            if seg["p_type"] == "PT_LOAD" and seg["p_vaddr"] <= address < seg["p_vaddr"] + seg["p_filesz"]:
                off = address - seg["p_vaddr"] + seg["p_offset"]
                return data[off:off + size]
        return b""

    named = [s for s in elf.get_section_by_name(".dynsym").iter_symbols()
             if s.name and s["st_shndx"] != "SHN_UNDEF" and s["st_value"]]
    named.sort(key=lambda s: s["st_value"])
    syms = []
    for i, s in enumerate(named):
        size = s.entry.st_size
        if not size:
            nxt = named[i + 1]["st_value"] & ~1 if i + 1 < len(named) else 0
            addr = s["st_value"] & ~1
            size = min(max(nxt - addr, 0), 0x2000) if nxt > addr else 256
        if size >= 4:
            syms.append((s.name, s["st_value"], size))

    md_arm = Cs(CS_ARCH_ARM, CS_MODE_ARM)
    md_arm.skipdata = True
    md_thumb = Cs(CS_ARCH_ARM, CS_MODE_THUMB)
    md_thumb.skipdata = True

    hits = []
    funcs_scanned = 0
    for name, value, size in syms:
        addr, thumb = value & ~1, value & 1
        blob = read_at(addr, size)
        if len(blob) < 4:
            continue
        funcs_scanned += 1
        md = md_thumb if thumb else md_arm
        prev_r1 = None
        for ins in md.disasm(blob, addr):
            if ins.mnemonic == "mov" and ins.op_str.startswith("r1, #"):
                try:
                    prev_r1 = int(ins.op_str.split("#")[1].split(",")[0].strip(), 0)
                except ValueError:
                    prev_r1 = None
            if ins.mnemonic == "bl":
                try:
                    tgt = int(ins.op_str.lstrip("#").split(",")[0].strip(), 16) & ~1
                except ValueError:
                    continue
                tname = TARGETS.get(tgt)
                if tname:
                    hits.append({"caller": name, "callerAddr": hex(addr), "pc": hex(ins.address),
                                 "kind": "bl", "target": tname, "prevR1": prev_r1})
            elif f"#{ENDSLOT:#x}" in ins.op_str and ins.mnemonic.startswith(("ldrsb", "ldr", "str", "strb")):
                hits.append({"caller": name, "callerAddr": hex(addr), "pc": hex(ins.address),
                             "kind": "slot505", "insn": f"{ins.mnemonic} {ins.op_str}"})
            prev_r1 = prev_r1 if ins.mnemonic == "mov" else None

    counts = {}
    for h in hits:
        key = h.get("target") or f"slot505-in:{h['caller']}"
        counts[key] = counts.get(key, 0) + 1
    out = {"elf": ELF.name, "functionsScanned": funcs_scanned, "counts": counts, "hits": hits}
    (pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "spec-endings" / "xrefs.json").write_text(
        json.dumps(out, indent=1), encoding="utf-8")
    print(json.dumps({"functionsScanned": funcs_scanned, "counts": counts}, indent=1))
    for h in hits:
        if h["kind"] != "bl" or h["target"] in ("GameData_setSwitchEndOn", "GameData_getSwitchEnd",
                                                 "EventMgr_checkAndDoEvent", "GameData_setClearCnt"):
            print(h)


if __name__ == "__main__":
    main()
