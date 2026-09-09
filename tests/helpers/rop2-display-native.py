"""Execute the pack-2 display arithmetic from the repository APK.

The bridge configureDisplay (lib/arm64-v8a/libmidas_bridge.so 0x1a9e34) is
run on Unicorn, then its integer draw offsets, surface size and float scale
feed the guest Texture2D::Texture2D (libroomofprey2.arm32 0x811e4), including
the guest's own soft-float helpers and the pow PLT call from getHeight2n.
"""
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
# Explicit runtime paths: this test does not depend on the caller's PYTHONPATH.
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'), str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_ARCH_ARM64, UC_MODE_ARM, UC_HOOK_CODE
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC
from unicorn.arm64_const import UC_ARM64_REG_W1, UC_ARM64_REG_W2, UC_ARM64_REG_X9, UC_ARM64_REG_SP

bits = lambda v: struct.unpack('<I', struct.pack('<f', v))[0]
apk = zipfile.ZipFile(ROOT / 'roomofprey2_64bit_v6.apk')
guest = apk.read('assets/guest/libroomofprey2.arm32')
host = apk.read('lib/arm64-v8a/libmidas_bridge.so')


def load(data, arch):
    machine = Uc(arch, UC_MODE_ARM)
    elf = ELFFile(io.BytesIO(data))
    segments = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
    end = max(s['p_vaddr'] + s['p_memsz'] for s in segments)
    machine.mem_map(0, (end + 4095) & ~4095)
    for segment in segments:
        machine.mem_write(segment['p_vaddr'], segment.data())
    machine.mem_map(0x40000000, 0x100000)
    return machine


def display(width, height):
    # libmidas_bridge 0x1a9e34..0x1a9ed0: FMADD margins and FCVTZU offsets.
    machine = load(host, UC_ARCH_ARM64)
    sp = 0x40080000
    machine.reg_write(UC_ARM64_REG_SP, sp)
    machine.reg_write(UC_ARM64_REG_W1, width)
    machine.reg_write(UC_ARM64_REG_W2, height)
    machine.reg_write(UC_ARM64_REG_X9, 0x40000000)
    machine.emu_start(0x1a9e34, 0x1a9ed4, count=1000)
    offset_x, offset_y, flag, scale = struct.unpack('<IIIf', machine.mem_read(sp + 0x28, 16))

    # Texture2D::Texture2D 0x811e4: softfloat callees plus pow from getHeight2n.
    machine = load(guest, UC_ARCH_ARM)
    sp, obj, stop = 0x40080000, 0x40010000, 0x400f0000

    def pow_call(uc, address, size, _):
        words = [uc.reg_read(r) for r in [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3]]
        a, b = struct.unpack('<dd', struct.pack('<IIII', *words))
        lo, hi = struct.unpack('<II', struct.pack('<d', a ** b))
        uc.reg_write(UC_ARM_REG_R0, lo)
        uc.reg_write(UC_ARM_REG_R1, hi)
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    machine.hook_add(UC_HOOK_CODE, pow_call, begin=0x1d80c, end=0x1d80c)
    machine.reg_write(UC_ARM_REG_SP, sp)
    machine.reg_write(UC_ARM_REG_LR, stop)
    for reg, value in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3],
                          [obj, 240, 400, bits(scale)]):
        machine.reg_write(reg, value)
    machine.mem_write(sp, struct.pack('<IIIIII', width, height, offset_x, offset_y, 2, bits(9728)))
    machine.emu_start(0x811e4, stop, count=100000)
    return {
        'width': width,
        'height': height,
        'scale': scale,
        'drawX': offset_x,
        'drawY': offset_y,
        'autoH': struct.unpack('<I', machine.mem_read(obj + 0x10, 4))[0],
        'vertices': list(struct.unpack('<8f', machine.mem_read(obj + 0x5c, 32))),
    }


print(json.dumps([display(w, h) for w, h in [
    (384, 642), (768, 1282), (249, 417), (240, 400), (390, 845), (391, 845),
    (288, 600), (393, 852), (845, 391), (1001, 701),
]]))
