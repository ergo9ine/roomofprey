"""Emulate ARM literal-pool addressing to resolve format/prefix strings."""
import io, pathlib, struct, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[5] / 'tools' / 'extract' / 'rop2' / 'tools'))
sys.path.insert(0, str(pathlib.Path('.analysis/native-audit/deps')))
from disasm2 import Guest  # noqa

BIN = pathlib.Path('.analysis/rop2/native/assets/guest/libroomofprey2.arm32')
g = Guest(BIN.read_bytes())


def word(vaddr):
    return struct.unpack('<i', g.read_at(vaddr, 4))[0]


def cstr(vaddr):
    d = g.read_at(vaddr, 64)
    e = d.find(b'\0')
    return d[:e].decode('latin1') if e >= 0 else None


def eventmgr_pair():
    # 0x3e7b8 ldr r4,[pc,#0xdc]; 0x3e7c0 ldr r0,[pc,#0xd8]; 0x3e7c4 add r4,pc,r4
    r4 = word(0x3e7c0 + 0xdc)
    r0 = word(0x3e7c8 + 0xd8)
    r4 += 0x3e7cc
    print('r4 base =', hex(r4), 'r0 =', hex(r0 & 0xffffffff))
    # r5 = [r4 + r0]
    r5 = word(r4 + r0)
    print('r5 (G evt array?) =', hex(r5 & 0xffffffff))
    fmt = r4 + word(0x3e800 + 0xa4)
    pA = r4 + word(0x3e804 + 0xa4)
    pB = r4 + word(0x3e828 + 0x84)
    print('fmt1 =', hex(fmt & 0xffffffff), repr(cstr(fmt)))
    print('prefixA =', hex(pA & 0xffffffff), repr(cstr(pA)))
    print('prefixB =', hex(pB & 0xffffffff), repr(cstr(pB)))


if __name__ == '__main__':
    eventmgr_pair()
