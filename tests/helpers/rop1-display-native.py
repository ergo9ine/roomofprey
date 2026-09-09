"""Execute display arithmetic from the original, repository-local pack-1 APK."""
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

f32 = lambda v: struct.unpack('<f', struct.pack('<f', v))[0]
bits = lambda v: struct.unpack('<I', struct.pack('<f', v))[0]
apk = zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk')
guest = apk.read('assets/guest/libroomofprey1.arm32')
host = apk.read('lib/arm64-v8a/libmidas_bridge.so')
dex = apk.read('classes.dex')
u16 = lambda at: struct.unpack_from('<H', dex, at)[0]
u32 = lambda at: struct.unpack_from('<I', dex, at)[0]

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
    # libmidas_bridge 0x1a9e34..0x1a9ed0: float FMADD margins, FCVTZU offsets.
    machine = load(host, UC_ARCH_ARM64)
    sp = 0x40080000
    machine.reg_write(UC_ARM64_REG_SP, sp)
    machine.reg_write(UC_ARM64_REG_W1, width)
    machine.reg_write(UC_ARM64_REG_W2, height)
    machine.reg_write(UC_ARM64_REG_X9, 0x40000000)
    machine.emu_start(0x1a9e34, 0x1a9ed4, count=1000)
    offset_x, offset_y, flag, scale = struct.unpack('<IIIf', machine.mem_read(sp + 0x28, 16))
    # Texture2D::Texture2D 0x699fc: execute softfloat callees too; supply libc pow only.
    machine = load(guest, UC_ARCH_ARM)
    sp, obj, stop = 0x40080000, 0x40010000, 0x400f0000
    def pow_call(uc, address, size, _):
        words = [uc.reg_read(r) for r in [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3]]
        a, b = struct.unpack('<dd', struct.pack('<IIII', *words))
        lo, hi = struct.unpack('<II', struct.pack('<d', a ** b))
        uc.reg_write(UC_ARM_REG_R0, lo)
        uc.reg_write(UC_ARM_REG_R1, hi)
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
    machine.hook_add(UC_HOOK_CODE, pow_call, begin=0x1c938, end=0x1c938)
    machine.reg_write(UC_ARM_REG_SP, sp)
    machine.reg_write(UC_ARM_REG_LR, stop)
    for reg, value in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], [obj, 240, 400, bits(scale)]):
        machine.reg_write(reg, value)
    machine.mem_write(sp, struct.pack('<IIIIII', width, height, offset_x, offset_y, 2, bits(9728)))
    machine.emu_start(0x699fc, stop, count=100000)
    return dict(width=width, height=height, scale=scale, drawX=offset_x, drawY=offset_y, filterFlag=flag,
                vertices=list(struct.unpack('<8f', machine.mem_read(obj + 0x14, 32))),
                uv=list(struct.unpack('<8f', machine.mem_read(obj + 0x34, 32))),
                texture=list(struct.unpack('<II', machine.mem_read(obj + 0x5c, 8))))

def leb(at):
    value = shift = 0
    while True:
        byte = dex[at]; at += 1
        value |= (byte & 127) << shift
        if byte < 128:
            return value, at
        shift += 7

strings = []
for i in range(u32(56)):
    _, at = leb(u32(u32(60) + 4 * i))
    strings.append(dex[at:dex.index(0, at)].decode('utf8', 'replace'))
types = [strings[u32(u32(68) + 4 * i)] for i in range(u32(64))]
fields = [strings[u32(u32(84) + 8 * i + 4)] for i in range(u32(80))]
methods = [strings[u32(u32(92) + 8 * i + 4)] for i in range(u32(88))]

def execute_dex(code, args):
    # Interpret the actual FixedRenderGeometry constructor/touch bytecode,
    # including a float32 rounding after every Dalvik floating operation.
    regs = [0] * u16(code)
    regs[-len(args):] = args
    pc = code + 16
    result = None
    for _ in range(100):
        word = u16(pc); op = word & 255
        a, b = (word >> 8) & 15, word >> 12
        length = 2
        if op == 0x70:  # Object.<init>
            length = 6
        elif op == 0x3d:  # if-lez: constructor rejects nonpositive sizes
            assert regs[word >> 8] > 0
            length = 4
        elif op in [0x52, 0x59]:
            field = fields[u16(pc + 2)]
            if op == 0x52:
                regs[a] = regs[b][field]
            else:
                regs[b][field] = regs[a]
            length = 4
        elif op == 0x82:
            regs[a] = f32(regs[b])
        elif op == 0x87:
            regs[a] = int(regs[b])
        elif op == 0x12:
            regs[a] = b if b < 8 else b - 16
        elif op == 0x15:
            regs[word >> 8] = struct.unpack('<f', struct.pack('<I', u16(pc + 2) << 16))[0]
            length = 4
        elif op == 0xb1:
            regs[a] -= regs[b]
        elif op in [0xa8, 0xa9]:
            pair = u16(pc + 2)
            left, right = regs[pair & 255], regs[pair >> 8]
            regs[word >> 8] = f32(left * right if op == 0xa8 else left / right)
            length = 4
        elif op in [0xc7, 0xc8, 0xc9]:
            left, right = regs[a], regs[b]
            regs[a] = f32(left - right if op == 0xc7 else left * right if op == 0xc8 else left / right)
        elif op == 0x71:
            method, pair = methods[u16(pc + 2)], u16(pc + 4)
            values = [regs[(pair >> (4 * i)) & 15] for i in range(word >> 12)]
            assert method in ['min', 'max']
            result = min(values) if method == 'min' else max(values)
            length = 6
        elif op == 0x0a:
            regs[word >> 8] = result
        elif op == 0x0f:
            return regs[word >> 8]
        elif op == 0x0e:
            return None
        else:
            raise ValueError(f'unhandled DEX opcode {op:x} at {pc:x}')
        pc += length
    raise ValueError('DEX instruction bound')

def hud_key(x, y):
    # GameFrame_checkTouchPoint 0x3c700 and MainFrame_isPointInLine
    # 0x4db1c run unchanged. Only the delivered key callback is observed.
    machine = load(guest, UC_ARCH_ARM)
    sp, lcd, tx, ty, callback_ptr, callback = 0x40080000, 0x40010000, 0x40011000, 0x40012000, 0x40013000, 0x400f1000
    word = lambda at, value: machine.mem_write(at, struct.pack('<I', value & 0xffffffff))
    # GOT base r4 = PC at0x3c714 + literal0x39f94 =0x766b0.
    for slot, address in [(0x766b0 + 0x7c0, lcd), (0x766b0 + 0x7cc, tx),
                          (0x766b0 + 0x52c, ty), (0x766b0 + 0x1c0, callback_ptr)]:
        word(slot, address)
    for offset, value in [(0x44, 240), (0x48, 400), (0x4c, 120)]:
        word(lcd + offset, value)
    word(tx, x); word(ty, y); word(callback_ptr, callback)
    keys = []
    def observe(uc, address, size, _):
        keys.append(uc.reg_read(UC_ARM_REG_R0))
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
    machine.hook_add(UC_HOOK_CODE, observe, begin=callback, end=callback)
    machine.reg_write(UC_ARM_REG_SP, sp)
    machine.emu_start(0x3c700, 0x3c83c, count=10000)
    return keys

result = []
for width, height in [(391, 845), (845, 391), (390, 844), (1170, 2532), (288, 600), (240, 400)]:
    row = display(width, height)
    geometry = {}
    execute_dex(0x3c62c, [geometry, width, height, 240, 400])
    row['touchGeometry'] = geometry
    row['point'] = [execute_dex(0x3c4f8, [geometry, f32(132), width]),
                    execute_dex(0x3c548, [geometry, f32(530), height])]
    cases = [([x, 530], [width, height]) for x in [6, 12, 24, 42, 48, 54, 78, 84, 132]]
    cases += [([0, 0], [width, height]), ([width, height], [width, height]),
              ([-0.25, -0.25], [width, height]), ([131.999999, 530.00001], [width, height]),
              ([66, 265], [max(1, width // 2), max(1, height // 2)])]
    row['touchCases'] = [dict(point=point, view=view, expected=[
        execute_dex(0x3c4f8, [geometry, f32(point[0]), view[0]]),
        execute_dex(0x3c548, [geometry, f32(point[1]), view[1]])]) for point, view in cases]
    if width == 288:
        row['hudKeys'] = [hud_key(*row['point']), hud_key(110, 391)]
        row['marginCases'] = [dict(point=[132, y], expected=[
            execute_dex(0x3c4f8, [geometry, f32(132), width]),
            execute_dex(0x3c548, [geometry, f32(y), height])]) for y in [590, 10]]
        row['marginHudKeys'] = [hud_key(109, 399), hud_key(110, 399)]
    result.append(row)
print(json.dumps(result))
