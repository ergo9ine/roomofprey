"""Symbolic string-arg recovery for guest ARM functions.

Disassembles functions (using $a/$t mapping symbols for ARM/THUMB mode) and
folds ldr[pc]/add/mov constant math to recover the string templates each
sprintf/LoadRes call receives, plus direct call targets.

Usage: python strfold.py <substring-filter-or-empty> [funcname...]
"""
import io
import pathlib
import re
import struct
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402
from elftools.elf.sections import SymbolTableSection  # noqa: E402

path = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2" / "native" / "assets" / "guest" / "libroomofprey2.arm32"
if "--rop1" in sys.argv:
    sys.argv.remove("--rop1")
    import zipfile
    with zipfile.ZipFile("roomofprey1_64bit_v6.apk") as z:
        data = z.read("assets/guest/libroomofprey1.arm32")
else:
    data = path.read_bytes()
elf = ELFFile(io.BytesIO(data))
segs = [s for s in elf.iter_segments() if s["p_type"] == "PT_LOAD"]


def v2o(v):
    for s in segs:
        if s["p_vaddr"] <= v < s["p_vaddr"] + s["p_filesz"]:
            return v - s["p_vaddr"] + s["p_offset"]
    return None


def rd32(v):
    o = v2o(v)
    return struct.unpack_from("<i", data, o)[0] if o is not None else None


def cstr(v, n=80):
    o = v2o(v)
    if o is None:
        return None
    end = data.find(b"\0", o, o + n)
    if end < 0:
        return None
    raw = data[o:end]
    if raw and all(0x20 <= b < 0x7F for b in raw) and len(raw) >= 3:
        return raw.decode("ascii")
    return None


mapsyms, funcs = [], []
for section in elf.iter_sections():
    if isinstance(section, SymbolTableSection):
        for s in section.iter_symbols():
            t = s.entry["st_info"]["type"]
            if s.name in ("$a", "$t", "$d"):
                mapsyms.append((s.entry.st_value, s.name))
            elif t == "STT_FUNC" and s.entry.st_value and s.entry.st_size:
                funcs.append((s.entry.st_value & ~1, s.entry.st_size, s.name, s.entry.st_value & 1))
mapsyms.sort()
funcs.sort()
by_addr = {lo & ~1: name for lo, size, name, _ in funcs}


def mode_at(v):
    cur = "t"
    for a, n in mapsyms:
        if a > v:
            break
        cur = n[1]
    return cur


FMT_FUNCS = {"MC_knlSprintk", "UM_LoadRes", "MC_knlSprintf", "sprintf"}
filter_str = sys.argv[1].encode() if len(sys.argv) > 1 else b""
only = set(sys.argv[2:3]) or None

for lo, size, name, thumb in funcs:
    if only and name not in only:
        continue
    reg = {}
    lines = []
    code = data[v2o(lo):v2o(lo) + size]
    decoder = Cs(CS_ARCH_ARM, CS_MODE_THUMB if (thumb or mode_at(lo) == "t") else CS_MODE_ARM)
    decoder.skipdata = True
    refs = {}
    for ins in decoder.disasm(code, lo):
        m, ops = ins.mnemonic, ins.op_str
        def inval(r):
            reg.pop(r, None)
        if m.startswith("ldr") and "[pc" in ops:
            mm = re.match(r"^(\w+)\s.*, \[pc, #(-?0x[0-9a-f]+|\d+)\]", m + " " + ops) or re.match(r"(\w+)(.*)", ops)
            dst = ops.split(",")[0].strip()
            lit = re.search(r"\[pc, #(0x[0-9a-f]+|\d+)\]", ops)
            if dst.startswith("r") and lit and len(dst.split("#")[0]) <= 3:
                base = (ins.address + 8) & ~3
                val = rd32(base + int(lit.group(1), 0))
                if val is not None:
                    reg[dst] = base + val  # ldr literal loads WORD; but two-stage pattern: stored value is relative
                    # actually ldr loads the word itself, not base+word
                    reg[dst] = val
                    refs[ins.address] = ("lit", dst, base, val)
                    continue
        if m.startswith(("ldrb", "ldrh", "ldrsb", "ldrsh", "ldr", "pop", "push", "ldm", "stm")):
            dst = ops.split(",")[0].strip()
            inval(dst)
            continue
        if m == "add":
            parts = [p.strip() for p in ops.split(",")]
            if len(parts) == 3:
                d, a, b = parts
                def rv(x):
                    if x == "pc":
                        return ins.address + 8
                    return reg.get(x)
                va, vb = rv(a), rv(b)
                if va is not None or vb is not None:
                    if va is not None and vb is not None:
                        reg[d] = va + vb
                    else:
                        inval(d)
                else:
                    inval(d)
                continue
            inval(parts[0])
            continue
        if m == "mov":
            parts = [p.strip() for p in ops.split(",")]
            if len(parts) == 2:
                d, src = parts
                if src.startswith("#"):
                    reg[d] = int(src[1:], 0)
                elif src == "pc":
                    reg[d] = ins.address + 8
                elif src in reg:
                    reg[d] = reg[src]
                else:
                    inval(d)
                continue
            continue
        for r in re.findall(r"\b(?:r\d+|sb|sl|fp|ip|lr)\b", ops):
            inval(r)
        if m.startswith("bl"):
            hit = re.search(r"0x[0-9a-fA-F]+", ops)
            if hit is None:
                continue
            tgt = int(hit.group(0), 16)
            callee = by_addr.get(tgt & ~1, hex(tgt))
            if callee in FMT_FUNCS:
                got = {}
                for arg in ("r0", "r1", "r2", "r3"):
                    v = reg.get(arg)
                    if v is not None:
                        s = cstr(v)
                        if s:
                            got[arg] = s
                if (not filter_str) or any(filter_str in s.encode() for s in got.values()):
                    print(f"{name}+0x{ins.address - lo:x} {callee} {got if got else '(unresolved ' + str({k: hex(v) for k, v in reg.items() if v is not None}) + ')'}")
            for r in ("r0", "r1", "r2", "r3"):
                inval(r)
