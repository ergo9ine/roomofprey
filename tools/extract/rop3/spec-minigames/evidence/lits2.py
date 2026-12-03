"""Pass 2 literals: resolve r4-anchored page-add (rodata string) refs for MiniGame/battle fns."""
import io
import pathlib
import struct
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

BIN = (pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "rop3" / "native" / "guest3.arm32").read_bytes()
elf = ELFFile(io.BytesIO(BIN))
syms = [s for s in elf.get_section_by_name(".dynsym").iter_symbols() if s.name]
byname = {}
for s in syms:
    byname.setdefault(s.name, s)
by_addr = {}
for s in syms:
    by_addr.setdefault(s.entry.st_value & ~1, s.name)


def read_at(addr, size):
    for seg in elf.iter_segments():
        if seg["p_type"] == "PT_LOAD" and seg["p_vaddr"] <= addr < seg["p_vaddr"] + max(seg["p_filesz"], seg["p_memsz"]):
            off = addr - seg["p_vaddr"] + seg["p_offset"]
            return BIN[off:off + size]
    return b""


def try_str(addr, maxlen=96):
    raw = read_at(addr, maxlen)
    end = raw.find(b"\x00")
    if end < 1:
        return None
    try:
        t = raw[:end].decode("cp949")
    except UnicodeDecodeError:
        return None
    return t if all(0x20 <= ord(c) or ord(c) > 0x7f for c in t) else None


def dump(name, out):
    sym = byname.get(name)
    if sym is None:
        return
    addr = sym.entry.st_value & ~1
    size = sym.entry.st_size or 256
    code = read_at(addr, size)
    md = Cs(CS_ARCH_ARM, CS_MODE_THUMB if sym.entry.st_value & 1 else CS_MODE_ARM)
    md.skipdata = True
    ins = list(md.disasm(code, addr))
    # find r4 anchor: 'ldr r4,[pc,#i]' then 'add r4,pc,r4'
    anchor = None
    for i, x in enumerate(ins):
        if x.mnemonic == "ldr" and "r4, [pc" in x.op_str:
            try:
                off = int(x.op_str.rsplit("#", 1)[1].rstrip("]"), 0)
            except ValueError:
                continue
            w = struct.unpack("<I", read_at(((x.address + 8) & ~3) + off, 4))[0]
            for j in range(i + 1, min(i + 16, len(ins))):
                if ins[j].mnemonic == "add" and ins[j].op_str.startswith("r4, pc"):
                    anchor = (ins[j].address + 8 + w) & 0xFFFFFFFF
                    break
            if anchor:
                break
    if anchor:
        out.write(f"\n===== {name} @ 0x{addr:x} r4=0x{anchor:x} =====\n")
    else:
        out.write(f"\n===== {name} @ 0x{addr:x} =====\n")
    seen = set()
    for x in ins:
        if "ldr" not in x.mnemonic or "[pc" not in x.op_str:
            continue
        try:
            off = int(x.op_str.rsplit("#", 1)[1].rstrip("]!"), 0)
        except ValueError:
            continue
        la = ((x.address + 8) & ~3) + off
        if la in seen or not (addr <= la < addr + size + 16):
            continue
        seen.add(la)
        w = struct.unpack("<I", read_at(la, 4))[0]
        info = f"0x{w:08x}"
        if w < 0xd00:
            g = struct.unpack("<I", read_at(0xa6900 + w, 4))[0]
            info += f" GOT+0x{w:x} -> 0x{g:x}"
            nm = by_addr.get(g)
            if nm:
                info += f" <{nm}>"
            st = try_str(g) if 0x9ea40 <= g < 0xa82c0 else None
            if st:
                info += f" {st!r}"
        elif anchor is not None and w > 0xFFFF0000:
            tgt = (anchor + struct.unpack("<i", struct.pack("<I", w))[0]) & 0xFFFFFFFF
            st = try_str(tgt)
            info += f" r4rel -> 0x{tgt:x}" + (f" {st!r}" if st else "")
        out.write(f"  ldr@0x{x.address:x} lit@0x{la:x} -> {info}\n")


names = sorted((s.name for s in syms if s.name.startswith(("MiniGame",)) or "Battle" in s.name or "battle" in s.name),
               key=lambda n: byname[n].entry.st_value)
out_path = pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "rop3" / "spec-minigames" / "evidence" / "literals-mini3b.txt"
with out_path.open("w", encoding="utf-8") as out:
    for n in names:
        dump(n, out)
print("wrote", out_path)
