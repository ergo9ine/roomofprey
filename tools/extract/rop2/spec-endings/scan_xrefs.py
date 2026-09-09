"""Whole-binary xref scan for RoP2 ending/gameover evidence (read-only).

Disassembles every .dynsym function in its own interwork mode (LSB of
st_value = Thumb), then enumerates:
  * every `bl` to GameData_setSwitchEndOn / setClearCnt / loadGameOver /
    chageStateGameOver / getSwitchEnd,
  * every memory op touching interpreter ending-slot offset 0x45e,
so "who sets ending 19" is answered from full code coverage, not from the
partial handler dumps.

Usage: python scan_xrefs.py [--elf PATH] [--out JSON]
"""
from __future__ import annotations

import io
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))

from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

DEFAULT = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2" / "native" / "assets" / "guest" / "libroomofprey2.arm32"

TARGETS = {
    0x40C80: "GameData_setSwitchEndOn",
    0x40C44: "GameData_setClearCnt",
    0x43C98: "GameFrame_loadGameOver",
    0x42A70: "GameFrame_chageStateGameOver",
    0x40208: "GameData_getSwitchEnd",
}
ENDSLOT = 0x45E


def main():
    elf_path = pathlib.Path(sys.argv[sys.argv.index("--elf") + 1]) if "--elf" in sys.argv else DEFAULT
    data = elf_path.read_bytes()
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
        for ins in md.disasm(blob, addr):
            if ins.mnemonic == "bl":
                try:
                    tgt = int(ins.op_str.lstrip("#"), 16) & ~1
                except ValueError:
                    continue
                tname = TARGETS.get(tgt)
                if tname:
                    hits.append({"caller": name, "callerAddr": hex(addr), "pc": hex(ins.address),
                                 "kind": "bl", "target": tname})
            elif f"#{ENDSLOT:#x}" in ins.op_str and ins.mnemonic.startswith(("ldrsb", "ldr", "str", "strb")):
                hits.append({"caller": name, "callerAddr": hex(addr), "pc": hex(ins.address),
                             "kind": "slot45e", "insn": f"{ins.mnemonic} {ins.op_str}"})

    counts = {}
    for h in hits:
        key = h.get("target") or f"slot45e-in:{h['caller']}"
        counts[key] = counts.get(key, 0) + 1
    print(json.dumps({"elf": elf_path.name, "functionsScanned": funcs_scanned,
                      "counts": counts, "hits": hits}, indent=1))


if __name__ == "__main__":
    main()
