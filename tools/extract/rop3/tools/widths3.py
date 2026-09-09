"""Derive RoP3 function-opcode widths from the EventMgr_onFunctions dispatcher.

Table at 0x4AC84 (107 entries, op=0..106). For each slot: disassemble its
handler until the branch back to the epilogue (0x4ae44/0x4ae54), infer width:
  Token_get(0x691cc) -> preceding mov r2,#N
  Token_getByte(0x68c00) -> 1
  else -> max direct cursor read at [r,#0xe..0x14] minus 0xe + 1, else 0.
Writes native/funcwidths-native3.json.
"""
from __future__ import annotations

import io
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

GUEST = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "native" / "guest3.arm32"
TABLE0, NSLOTS = 0x4AC88, 107
TOKEN_GET, TOKEN_GB = 0x691CC, 0x68C00
EPI = (0x4AE44, 0x4AE54)

data = GUEST.read_bytes()
elf = ELFFile(io.BytesIO(data))


def read_at(a, s):
    for seg in elf.iter_segments():
        if seg["p_type"] == "PT_LOAD" and seg["p_vaddr"] <= a < seg["p_vaddr"] + seg["p_filesz"]:
            o = a - seg["p_vaddr"] + seg["p_offset"]
            return data[o:o + s]
    return b""


named = sorted([s for s in elf.get_section_by_name(".dynsym").iter_symbols()
                if s.name and s["st_shndx"] != "SHN_UNDEF"], key=lambda s: s["st_value"])
by_addr = {}
fn_start = []
for s in named:
    a = s["st_value"] & ~1
    by_addr.setdefault(a, s.name)
    fn_start.append(a)
fn_start.sort()

md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
md.skipdata = True

slots = {}
for i in range(NSLOTS):
    ea = TABLE0 + 4 * i
    ins = next(md.disasm(read_at(ea, 4), ea), None)
    m = re.match(r"#0x([0-9a-f]+)", ins.op_str) if ins and ins.mnemonic == "b" else None
    slots[i] = int(m.group(1), 16) if m else None

import bisect


def containing(addr):
    j = bisect.bisect_right(fn_start, addr) - 1
    return fn_start[j] if j >= 0 else addr


widths, info = {}, {}
for op, tgt in slots.items():
    if tgt is None:
        widths[op], info[op] = None, {"err": "no-target"}
        continue
    start = containing(tgt)
    insns = list(md.disasm(read_at(tgt, 0x1000), tgt))
    calls, width, tokmode, last_r2, mx = [], None, False, None, 0
    for ins in insns:
        if ins.mnemonic == "mov":
            m = re.match(r"r2, #(?:0x)?([0-9a-f]+)$", ins.op_str)
            if m:
                last_r2 = int(m.group(1), 16)
        elif ins.mnemonic == "bl":
            try:
                t = int(ins.op_str.lstrip("#"), 16) & ~1
            except ValueError:
                continue
            nm = by_addr.get(t, hex(t))
            calls.append(nm)
            if t == TOKEN_GET:
                width = last_r2 if last_r2 is not None else 0
                break
            if t == TOKEN_GB:
                tokmode = True
        elif ins.mnemonic in ("ldrb", "ldrsb"):
            m = re.search(r"\[#(?:0x)?([0-9a-f]+)\]", ins.op_str)
            if m:
                o = int(m.group(1), 16)
                if 0xE <= o <= 0x14:
                    mx = max(mx, o - 0xE + 1)
        elif ins.mnemonic == "b":
            m = re.match(r"#0x([0-9a-f]+)$", ins.op_str)
            if m and int(m.group(1), 16) in EPI:
                break
        if ins.address > tgt + 0x200:
            break
    if width is None:
        width = mx if mx else (1 if tokmode else 0)
    widths[op] = width
    info[op] = {"target": hex(tgt), "handler": by_addr.get(start, ""),
                "calls": calls[:5], "width": width}

out = {"table0": hex(TABLE0), "opcodeCount": NSLOTS,
       "slots": {str(k): (hex(v) if v else None) for k, v in slots.items()},
       "widths": widths, "info": info}
(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "native" / "funcwidths-native3.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
print("widths:", json.dumps(widths))
print("histogram:", {w: list(widths.values()).count(w) for w in sorted(set(widths.values()))})
