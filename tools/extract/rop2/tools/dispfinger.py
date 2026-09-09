"""Fingerprint an EventMgr dispatch switch (case table of `b` slots after
`cmp rX,#max` + `addls pc,pc,rX,lsl #2`). For each case: ordered callees,
with Token_get(n)/Token_getByte noted as geometry evidence.

Usage: python dispfinger.py [--rop1] funcname
"""
import io
import pathlib
import re
import sys
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

if "--rop1" in sys.argv:
    sys.argv.remove("--rop1")
    with zipfile.ZipFile("roomofprey1_64bit_v6.apk") as z:
        data = z.read("assets/guest/libroomofprey1.arm32")
else:
    data = (pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2" / "native" / "assets" / "guest" / "libroomofprey2.arm32").read_bytes()
elf = ELFFile(io.BytesIO(data))
segs = [s for s in elf.iter_segments() if s["p_type"] == "PT_LOAD"]


def v2o(v):
    for s in segs:
        if s["p_vaddr"] <= v < s["p_vaddr"] + s["p_filesz"]:
            return v - s["p_vaddr"] + s["p_offset"]
    return None


def read_at(v, n):
    o = v2o(v)
    return data[o:o + n] if o is not None else b""


funcs, func_sizes = {}, {}
for section in elf.iter_sections():
    if section["sh_type"] in ("SHT_SYMTAB",) or section.name == ".dynsym":
        for s in section.iter_symbols():
            if s.name and s.entry.st_value:
                funcs.setdefault(s.entry.st_value & ~1, s.name)
                if s.entry.st_size:
                    func_sizes.setdefault(s.entry.st_value & ~1, s.entry.st_size)

name = next(a for a in sys.argv[1:] if not a.startswith("--"))
entry = None
for section in elf.iter_sections():
    if section.name == ".symtab":
        for s in section.iter_symbols():
            if s.name == name:
                entry = s
if entry is None:
    for section in elf.iter_sections():
        if section.name == ".dynsym":
            for s in section.iter_symbols():
                if s.name == name:
                    entry = s
lo = entry.entry.st_value & ~1
size = entry.entry.st_size
from capstone import CS_MODE_ARM
ins_list = list(Cs(CS_ARCH_ARM, CS_MODE_THUMB if entry.entry.st_value & 1 else CS_MODE_ARM).disasm(read_at(lo, size), lo))

maxop = None
start = None
for k, ins in enumerate(ins_list):
    if ins.mnemonic == "addls" and "pc, pc" in ins.op_str:
        prev = ins_list[k - 1]
        maxop = int(prev.op_str.split("#")[1], 16)
        start = k + 1
        break
print(f"# {name} @0x{lo:x} size {size} maxop=0x{maxop:x} ({maxop + 1} cases)")
addr_index = {ins.address: i for i, ins in enumerate(ins_list)}
cases = []
for i in range(maxop + 1):
    ins = ins_list[start + i]
    assert ins.mnemonic.startswith("b"), (i, ins.mnemonic, ins.op_str)
    cases.append(int(ins.op_str.lstrip("#"), 16))


def fingerprint(tgt):
    seq = []
    reg = {}
    visited = set()
    todo = [addr_index[tgt]]
    while todo:
        i0 = todo.pop()
        if i0 in visited:
            continue
        visited.add(i0)
        for ins in ins_list[i0:]:
            m, ops = ins.mnemonic, ins.op_str
            mm = re.match(r"^mov\s+(r\d+), #(-?0x[0-9a-f]+|\d+)$", f"{m} {ops}")
            if mm:
                reg[mm.group(1)] = int(mm.group(2), 0)
            if m == "bl":
                hit = re.search(r"0x([0-9a-f]+)", ops)
                callee = funcs.get(int(hit.group(1), 16) & ~1, hit.group(0))
                if callee == "Token_get":
                    seq.append(f"Token_get:{reg.get('r2', '?')}")
                elif callee == "Token_getByte":
                    seq.append("getB")
                elif callee == "MC_knlSprintk":
                    seq.append("spr")
                else:
                    seq.append(callee)
            if m == "pop" and "pc" in ops:
                break
            if m == "b" and "#" in ops:
                t = int(ops.lstrip("#"), 16)
                if t in addr_index:
                    if addr_index[t] > i0:
                        todo.append(addr_index[t])
                    break
    return seq


for i, tgt in enumerate(cases):
    if "--addrs" in sys.argv:
        print(f"op {i:02x} @0x{tgt:x}: {' '.join(fingerprint(tgt))}")
    else:
        print(f"op {i}: {' '.join(fingerprint(tgt))}")
