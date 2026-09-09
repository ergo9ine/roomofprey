"""Strict per-slot width extraction for RoP3 EventMgr_onFunctions.

For each of 107 table slots: disassemble the handler region from the slot target
UNTIL the first unconditional b to the epilogue (0x4ae44/0x4ae54) or a tail-bl
(callee b). Width = the single `mov r2,#N` feeding the single Token_get in that
region; Token_getByte -> 1; none -> candidate-0 (verify vs corpus later).
Also records tail-bl callees for ops that tail-call EventMgr_setSwitch (width
then comes from setSwitch's own fetch paths, resolved separately).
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
EPI = {0x4AE44, 0x4AE54, 0x4AE34}  # epilogue / shared screenEffect tail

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
for s in named:
    by_addr.setdefault(s["st_value"] & ~1, s.name)

md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
md.skipdata = True

slots = {}
for i in range(NSLOTS):
    ea = TABLE0 + 4 * i
    ins = next(md.disasm(read_at(ea, 4), ea), None)
    m = re.match(r"#0x([0-9a-f]+)", ins.op_str) if ins and ins.mnemonic == "b" else None
    slots[i] = int(m.group(1), 16) if m else None

res = {}
for op, tgt in slots.items():
    if tgt is None:
        res[op] = {"target": None}
        continue
    # region = tgt .. first unconditional b to EPI at address >= tgt (within onFunctions)
    insns = list(md.disasm(read_at(tgt, 0x140), tgt))
    toks, gb, tailbl, epb, peek = [], [], None, None, 0
    for ins in insns:
        if ins.mnemonic == "b":
            m = re.match(r"#0x([0-9a-f]+)$", ins.op_str)
            if m and int(m.group(1), 16) in EPI:
                epb = int(m.group(1), 16)
                break
        elif ins.mnemonic == "bl":
            t = int(ins.op_str.lstrip("#"), 16) & ~1
            if t == TOKEN_GET:
                toks.append(ins.address)
            elif t == TOKEN_GB:
                gb.append(ins.address)
            else:
                tailbl = by_addr.get(t, hex(t))
        elif ins.mnemonic in ("ldrb", "ldrsb"):
            m = re.search(r"\[#0x([0-9a-f]+)\]", ins.op_str)
            if m:
                o = int(m.group(1), 16)
                if 0xe <= o <= 0x18:
                    peek = max(peek, o - 0xE + 1)
        if ins.address > tgt + 0x100:
            break
    w = None
    how = None
    if len(toks) == 1:
        # find nearest preceding mov r2,#N (decimal or hex)
        best = None
        for ins in insns:
            if ins.address >= toks[0]:
                break
            if ins.mnemonic == "mov":
                m = re.match(r"r2, #(?:0x)?([0-9a-f]+)$", ins.op_str)
                if m:
                    best = int(m.group(1), 16)
        if best is not None:
            w, how = best, "Token_get"
    elif len(toks) == 0 and len(gb) == 1 and tailbl is None:
        w, how = 1, "Token_getByte"
    elif len(toks) == 0 and len(gb) == 0 and tailbl and not gb:
        w, how = 0, f"tail:{tailbl}"
    elif len(toks) > 1:
        how = f"multi-{len(toks)}"
    res[op] = {"target": hex(tgt), "width": w, "how": how,
               "tokenGets": len(toks), "peek": peek, "epb": epb and hex(epb),
               "handler": by_addr.get(tgt, "")}

(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop3" / "native" / "slots3.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
for op in range(NSLOTS):
    r = res[op]
    print(op, r["target"], r["width"], r["how"] or "", f"peek={r['peek']}")
