"""Re-derive the RoP1 EventMgr jump tables CORRECTLY.

RoP1's native library is stock ARM32 (dynsym symbols present). This walks the
`cmp rN,#imm ; addls pc,pc,rN,lsl#2` prologue itself:
  table base = addls.address + 8   (ARM PC rule: PC reads as addr+8)
  the `b` at addls+4 is the OUT-OF-RANGE DEFAULT, NOT case 0
then traces every case body (following in-function conditional/unconditional
branches and shared tails) and records:
  - bl callees (resolved to dynsym names)
  - Token_get widths (the `mov r2,#N` immediately preceding `bl Token_get`)
  - inline ldr/str memory ops (the class-1 blind spot of the legacy dump)
  - cmp immediates
  - tail branches out of function

Usage:
  ROOMOFPREY_PYTHON=... python dispatch_rop1.py EventMgr_onFunctions
"""
import io
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[4]
DEPS = ROOT / ".analysis" / "native-audit" / "deps"
sys.path.insert(0, str(DEPS))

from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

BINARY = ROOT / ".analysis" / "rop4" / "native" / "libroomofprey1.arm32"


class Img:
    def __init__(self, path):
        self.data = path.read_bytes()
        self.elf = ELFFile(io.BytesIO(self.data))
        self.by_addr = {}
        self.syms = {}
        for secname in (".dynsym", ".symtab"):
            sec = self.elf.get_section_by_name(secname)
            if sec is None:
                continue
            for sy in sec.iter_symbols():
                if not sy.name:
                    continue
                va = sy["st_value"] & ~1
                self.by_addr.setdefault(va, sy.name)
                if sy["st_size"]:
                    self.syms.setdefault(sy.name, (va, sy["st_size"]))

    def read(self, addr, size):
        for seg in self.elf.iter_segments():
            if seg["p_type"] == "PT_LOAD" and seg["p_vaddr"] <= addr < seg["p_vaddr"] + seg["p_filesz"]:
                off = addr - seg["p_vaddr"] + seg["p_offset"]
                return self.data[off:off + size]
        return b""

    def value32(self, addr):
        raw = self.read(addr, 4)
        return int.from_bytes(raw, "little") if len(raw) == 4 else None


def branch_target(word, addr):
    if word is None:
        return None
    if (word & 0x0E000000) != 0x0A000000:
        return None
    off = word & 0x00FFFFFF
    if off & 0x00800000:
        off -= 0x01000000
    return (addr + 8 + off * 4) & 0xFFFFFFFF


def disasm_range(img, start, end):
    code = img.read(start, end - start)
    md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
    md.detail = False
    return {i.address: i for i in md.disasm(code, start)}


def find_dispatch(ins, fn_start, fn_end):
    """Return the MAXIMAL `addls pc,pc,...` dispatch (a function may hold
    smaller inner switches; the opcode table is the biggest)."""
    best = None
    for a in sorted(ins):
        i = ins[a]
        if i.mnemonic == "addls" and "pc, pc" in i.op_str and "lsl #2" in i.op_str:
            prev = ins.get(a - 4)
            if prev is None or prev.mnemonic != "cmp":
                continue
            n = parse_imm(prev.op_str)
            if n is None:
                continue
            if best is None or n > best[1]:
                best = (i, n)
    if best is None:
        return None, None
    return best[0], best[1] + 1


def parse_imm(rest):
    m = re.search(r"#(0x[0-9a-fA-F]+|-?\d+)", rest)
    if not m:
        return None
    return int(m.group(1), 16) if m.group(1).startswith("0x") else int(m.group(1))


def trace(ins, fn_start, fn_end, target, by_addr):
    seen = set()
    callees = []
    mem = []
    cmps = []
    tails = []
    stack = [target]
    while stack:
        a = stack.pop()
        token_width = None
        while a is not None and fn_start <= a < fn_end:
            if a in seen:
                break
            seen.add(a)
            i = ins.get(a)
            if i is None:
                break
            mn, op = i.mnemonic, i.op_str
            if mn == "bl" or mn == "blx":
                m = re.search(r"#(0x[0-9a-fA-F]+)", op)
                tgt = int(m.group(1), 16) if m else None
                name = by_addr.get(tgt & ~1, hex(tgt) if tgt else op)
                if name == "Token_get" and token_width is not None:
                    callees.append(f"Token_get:{token_width}")
                else:
                    callees.append(name)
                token_width = None
                a += 4
            elif mn == "b":
                m = re.search(r"#(0x[0-9a-fA-F]+)", op)
                tgt = int(m.group(1), 16) if m else None
                if tgt is not None and fn_start <= tgt < fn_end:
                    a = tgt
                elif tgt is not None:
                    tails.append(f"tail:{by_addr.get(tgt & ~1, hex(tgt))}")
                    break
                else:
                    break
            elif re.match(r"^b(al|cc|cs|eq|ge|gt|le|lt|mi|pl|ne|vs|vc|hi|ls)$", mn):
                m = re.search(r"#(0x[0-9a-fA-F]+)", op)
                tgt = int(m.group(1), 16) if m else None
                if tgt is not None and fn_start <= tgt < fn_end:
                    stack.append(tgt)
                elif tgt is not None:
                    tails.append(f"{mn} {hex(tgt)} ({by_addr.get(tgt & ~1, '')})")
                a += 4
            elif mn == "pop":
                if re.search(r"\bpc\b", op):
                    break
                a += 4
            elif mn == "bx":
                if "lr" in op:
                    break
                a += 4
            else:
                if re.match(r"^(ldr|ldrb|ldrsb|ldrsh|ldrd|str|strb|strh|strd)$", mn):
                    m = re.match(r"^(ldr|ldrb|ldrsb|ldrsh|ldrd|str|strb|strh|strd)\s+.*?\[(r\d+|sp)(?:,\s*(#[^,\]]+))?\]", f"{mn} {op}")
                    if m:
                        off = m.group(3)
                        mem.append(f"{mn} [{m.group(2)}{', ' + off if off else ''}]")
                elif mn == "cmp":
                    if "#" in op:
                        cmps.append(f"cmp {op}")
                elif mn == "mov":
                    m = re.match(r"r2,\s*#(\d+)$", op)
                    if m:
                        token_width = int(m.group(1))
                a += 4
    return callees, mem, cmps, tails


def main():
    img = Img(BINARY)
    name = sys.argv[1]
    start, size = img.syms[name]
    end = start + size
    ins = disasm_range(img, start, end)
    addls, nops = find_dispatch(ins, start, end)
    if addls is None:
        print(f"no dispatch found in {name}")
        return
    defslot = addls.address + 4
    table = addls.address + 8
    default_word = img.value32(defslot)
    default_tgt = branch_target(default_word, defslot)
    print(f"# {name} @0x{start:x} size {size} maxop=0x{nops-1:x} ({nops} cases)")
    print(f"# addls @0x{addls.address:x} ({addls.mnemonic} {addls.op_str}); table base=PC+8=0x{table:x}")
    print(f"# default arm (addls+4) @0x{defslot:x} -> 0x{default_tgt:x} ({img.by_addr.get(default_tgt, '')})")
    print(f"# slot i = 0x{table:x} + 4*i")
    cases = []
    for c in range(nops):
        slot_addr = table + 4 * c
        word = img.value32(slot_addr)
        tgt = branch_target(word, slot_addr)
        if tgt is None:
            print(f"case {c:2d} @0x{slot_addr:x}: NOT a b instruction (word=0x{word:08x})")
            cases.append(None)
            continue
        callees, mem, cmps, tails = trace(ins, start, end, tgt, img.by_addr)
        uniqc = list(dict.fromkeys(callees))
        parts = []
        if uniqc:
            parts.append(" ".join(uniqc))
        if mem:
            parts.append("inline[" + " ".join(dict.fromkeys(mem)) + "]")
        if cmps:
            parts.append("cmp[" + " ".join(dict.fromkeys(cmps)) + "]")
        if tails:
            parts.append("xref[" + " ".join(dict.fromkeys(tails)) + "]")
        print(f"case {c:2d} @0x{tgt:x}: {' | '.join(parts)}")
        cases.append((c, tgt))
    print()
    print(f"out-of-range (> {nops-1}): 0x{default_tgt:x} {img.by_addr.get(default_tgt,'')}")


if __name__ == "__main__":
    main()