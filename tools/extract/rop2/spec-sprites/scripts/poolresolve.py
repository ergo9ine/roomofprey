"""Resolve pc-relative string refs in a function: ldr rX,[pc,#K]; (add rX,pc,rX | add rX,rB,rY)."""
import io, pathlib, struct, sys

sys.path.insert(0, str(pathlib.Path('.analysis/native-audit/deps')))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[5] / 'tools' / 'extract' / 'rop2' / 'tools'))
from elftools.elf.elffile import ELFFile
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM
from disasm2 import Guest

BIN = pathlib.Path('.analysis/rop2/native/assets/guest/libroomofprey2.arm32')
g = Guest(BIN.read_bytes())
elf = ELFFile(io.BytesIO(BIN.read_bytes()))
text = elf.get_section_by_name('.text')


def cstr(v):
    d = g.read_at(v & ~1, 64)
    e = d.find(b'\0')
    return d[:e].decode('latin1') if e >= 0 and all(0x20 <= b < 0x7f for b in d[:e]) else None


def resolve(fn, addr=None, size=None):
    sym = g.by_name.get(fn)
    a0 = addr or (sym.entry.st_value & ~1)
    n = size or (sym.entry.st_size or 2000)
    blob = g.read_at(a0, n)
    md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
    md.skipdata = True
    base_regs = {}  # reg -> (vaddr_of_result)
    out = []
    for ins in md.disasm(blob, a0):
        if ins.mnemonic == 'ldr' and '[pc' in ins.op_str and ']' in ins.op_str:
            k = int(ins.op_str.split('#')[1].rstrip(']'), 16)
            reg = ins.reg_read.__self__  # unused
            # parse dest reg
            dest = ins.op_str.split(',')[0].strip()
            lit = ((ins.address + 8) & ~3) + k if ins.address % 4 == 0 else ((ins.address + 4) & ~3) + k
            val = struct.unpack('<i', g.read_at(lit, 4))[0]
            base_regs[dest] = ('diff', ins.address, val)
        elif ins.mnemonic == 'add':
            parts = [p.strip() for p in ins.op_str.split(',')]
            if len(parts) == 3 and 'pc' in parts[1:]:
                src = parts[2] if parts[1] == 'pc' else parts[1]
                val = base_regs.get(src, ('diff', 0, 0))[2]
                base_regs[parts[0]] = ('base', ins.address + 8, val)
            elif len(parts) == 3 and parts[1] in base_regs and parts[2] in base_regs:
                b = base_regs[parts[1]]
                d = base_regs[parts[2]]
                if b[0] == 'base' and d[0] == 'diff':
                    s = cstr(b[2] + d[2] + b[1])
                    out.append((hex(ins.address), parts[0], repr(s)))
                elif b[0] == 'base' and d[0] == 'base':
                    s = cstr(d[2] + b[1])  # add reg, base, otherbase -> sum of two bases (unhandled)
    for x in out:
        print(fn, *x)


if __name__ == '__main__':
    resolve(sys.argv[1])
