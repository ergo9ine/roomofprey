"""Small ARM unit probe. Geometry/clock are fixtures; cursor code is original."""
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
# Explicit local dependency discovery also works with Python -I and no PYTHONPATH.
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'), str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from elftools.elf.relocation import RelocationSection
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_PC, UC_ARM_REG_SP, UC_ARM_REG_LR


class CPU:
    def __init__(self):
        with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
            self.elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
        self.symbols = {s.name: s for sec in self.elf.iter_sections()
                        if sec['sh_type'] in ('SHT_DYNSYM', 'SHT_SYMTAB')
                        for s in sec.iter_symbols() if s.name}
        self.uc = Uc(UC_ARCH_ARM, UC_MODE_ARM)
        self.uc.mem_map(0, 0x200000)
        for seg in self.elf.iter_segments():
            if seg['p_type'] == 'PT_LOAD':
                self.uc.mem_write(seg['p_vaddr'], seg.data())
        # Base is zero: R_ARM_RELATIVE addends are already correct.
        for sec in self.elf.iter_sections():
            if not isinstance(sec, RelocationSection):
                continue
            symbols = self.elf.get_section(sec['sh_link'])
            for rel in sec.iter_relocations():
                at, kind = rel['r_offset'], rel['r_info_type']
                symbol = symbols.get_symbol(rel['r_info_sym'])
                if kind in (21, 22) and symbol['st_shndx'] != 'SHN_UNDEF':
                    self.w(at, symbol['st_value'])
                elif kind == 2 and symbol['st_shndx'] != 'SHN_UNDEF':
                    self.w(at, self.r(at) + symbol['st_value'])
        self.uc.mem_map(0x10000000, 0x100000)
        self.uc.mem_map(0x20000000, 0x100000)
        self.uc.mem_map(0x30000000, 0x1000)
        self.hooks = {}
        self.uc.hook_add(UC_HOOK_CODE, self.hook)

    def addr(self, name):
        return self.symbols[name]['st_value']

    def r(self, at):
        return struct.unpack('<I', self.uc.mem_read(at, 4))[0]

    def w(self, at, value):
        self.uc.mem_write(at, struct.pack('<I', value & 0xffffffff))

    def hook(self, uc, at, size, unused):
        if at in self.hooks:
            self.hooks[at](self)

    def ret(self, value=0):
        self.uc.reg_write(UC_ARM_REG_R0, value & 0xffffffff)
        self.uc.reg_write(UC_ARM_REG_PC, self.uc.reg_read(UC_ARM_REG_LR))

    def call(self, name, args=()):
        sp = 0x200ff000
        for i, value in enumerate(args):
            if i < 4:
                self.uc.reg_write([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3][i], value & 0xffffffff)
            else:
                self.w(sp + (i - 4) * 4, value)
        self.uc.reg_write(UC_ARM_REG_SP, sp)
        self.uc.reg_write(UC_ARM_REG_LR, 0x30000000)
        self.uc.emu_start(self.addr(name), 0x30000000, timeout=1000000, count=100000)
        if self.uc.reg_read(UC_ARM_REG_PC) != 0x30000000:
            raise RuntimeError(f'{name} did not return')
        return self.uc.reg_read(UC_ARM_REG_R0)


def foot_direction(zero_step=False):
    cpu = CPU()
    cur, mapinfo = 0x10000000, 0x10001000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.w(cpu.addr('_iIDMap'), mapinfo)
    for offset, value in [(0x18, 56), (0x1c, 90), (0x28, 2), (0x2c, 0),
                          (0x34, 0), (0x38, 3), (0x3c, 4)]:
        cpu.w(cur + offset, value)
    cpu.uc.mem_write(cur + 0x4c, b'\x01\x00')
    cpu.uc.mem_write(mapinfo + 0x17, b'\x01\x00\x00')
    cpu.w(cpu.addr('_cDObj') + 4, -1)
    cpu.uc.mem_write(cpu.addr('_cDObj') + 0x10, b'\x01')
    cpu.w(cpu.addr('_lMouseCTime'), 1100)
    # Synthetic in-map door fixture; real MoveAndCheck -> moveX ->
    # CheckObject -> checkCollision -> setBeforeCursor -> setGCurMotion.
    samples = iter([1600, 1601] if zero_step else [1200, 1200])
    cpu.hooks[0x620bc] = lambda c: (c.uc.reg_write(UC_ARM_REG_R1, 0), c.ret(next(samples)))
    cpu.hooks[0x4eb7c] = lambda c: c.ret(0)
    cpu.hooks[cpu.addr('Cursor_CheckMapEdge')] = lambda c: c.ret(0)
    cpu.hooks[cpu.addr('getCursorColX')] = lambda c: c.ret(c.r(cur + 0x18) - 4)
    cpu.hooks[cpu.addr('getCursorColY')] = lambda c: c.ret(c.r(cur + 0x1c) - 4)
    cpu.hooks[cpu.addr('getCursorColW')] = lambda c: c.ret(14)
    cpu.hooks[cpu.addr('getCursorColH')] = lambda c: c.ret(14)
    for at, value in [(0x39eb4, 67), (0x39d3c, 79), (0x39bdc, 29), (0x39a80, 48)]:
        cpu.hooks[at] = lambda c, value=value: c.ret(value)
    cpu.call('Cursor_MoveAndCheck', [3])
    return {name: cpu.r(cur + offset) for name, offset in
            [('x', 0x18), ('type', 0x28), ('motion', 0x2c), ('direction', 0x30), ('lastDirection', 0x3c)]}


def world_repeat():
    cpu = CPU()
    cur = 0x10000000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.w(cur + 0x28, 1)
    cpu.uc.mem_write(cur + 0x4c, b'\x01')
    cpu.w(cpu.addr('_iSelCursorIdx'), 0)
    cpu.w(cpu.addr('_iKeyCode'), -9999)
    # Only frame/timer/camera and item-store getters are fixtures. The key
    # slot, Process dispatch and cursor/item selection setters execute ARM.
    cpu.hooks[0x3d084] = lambda c: c.ret(0x10002000)
    cpu.hooks[0x3c490] = lambda c: c.ret(0)
    cpu.hooks[0x4e60c] = lambda c: c.ret(0)
    cpu.hooks[0x620bc] = lambda c: (c.uc.reg_write(UC_ARM_REG_R1, 0), c.ret(1000))
    modes, keys = [], []
    for _ in range(4):
        cpu.call('GameFrame_KeyPressed', [49])
        cpu.call('GameFrame_KeyProcess')
        modes.append(cpu.r(cur + 0x28))
        keys.append(cpu.r(cpu.addr('_iKeyCode')))
    # GameData_changeNextUseItem's useData GOT slot (0x3c394 -> GOT+0x818).
    use_data = cpu.r(0x766b0 + 0x818)
    cpu.uc.mem_write(use_data, b'\x00\x00\xff')
    cpu.hooks[0x4a3fc] = lambda c: c.ret(2)
    cpu.hooks[0x4a20c] = lambda c: c.ret([0, 13][c.uc.reg_read(UC_ARM_REG_R0)])
    items = []
    for _ in range(3):
        cpu.call('GameFrame_KeyPressed', [51])
        cpu.call('GameFrame_KeyProcess')
        items.append(cpu.uc.mem_read(use_data, 1)[0])
    return {'modes': modes, 'keys': keys, 'items': items}


def phantom_contact():
    cpu = CPU()
    with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
        vfs = apk.read('assets/data.vfs.mp3')
    records, offset = {}, 0
    while offset < len(vfs):
        hashed, size = struct.unpack_from('<II', vfs, offset)
        records[hashed] = vfs[offset + 8:offset + 8 + size]
        offset += 8 + size
    heap = 0x10020000

    def alloc(c):
        nonlocal heap
        size = c.uc.reg_read(UC_ARM_REG_R0)
        ptr, heap = heap, heap + ((size + 15) & ~15)
        c.uc.mem_write(ptr, bytes(size))
        c.ret(ptr)

    def copy(c):
        dst, src, size = [c.uc.reg_read(r) for r in [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2]]
        c.uc.mem_write(dst, bytes(c.uc.mem_read(src, size)))
        c.ret(dst)

    cpu.hooks[0x64ff8] = alloc
    cpu.hooks[0x1c680] = copy

    def load(name, ptr):
        hashed = 5381
        for byte in name.encode('ascii'):
            hashed = (hashed * 33 + byte) & 0xffffffff
        cpu.uc.mem_write(0x10010000, records[hashed])
        end = cpu.call('SS_LoadSpriteData', [ptr, 0, 0x10010000, 1])
        cpu.call('SS_LoadSpriteDataColl', [ptr, 0, 0x10010000, end])
        rects = []
        for motion in range(cpu.uc.mem_read(ptr + 0x10, 1)[0]):
            values = [cpu.call(n, [ptr, motion]) for n in ['SS_getColX', 'SS_getColY', 'SS_getColW', 'SS_getColH']]
            rects.append([v if v < 0x80000000 else v - 0x100000000 for v in values])
        return rects

    rects = [load(f'os/_SPR_ANI_{94 + i}', 0x10000000 + i * 0x100) for i in range(3)]
    load('c/_SPR_C_0', cpu.addr('_sprCursor'))
    cur, mapinfo = 0x10001000, 0x10002000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.w(cpu.addr('_iIDMap'), mapinfo)
    cpu.w(cur + 0x34, -1)
    cpu.w(cur + 0x38, -1)
    cpu.uc.mem_write(cur + 0x4c, b'\x01\x00')
    cpu.uc.mem_write(mapinfo + 0x17, b'\x00\x03\x03')
    sprites = [[x + rect[0][0], y + rect[0][1], *rect[0][2:]]
               for x, y, rect in zip([32, 71, 95], [129, 96, 79], rects)]
    zones = [[1, 76, 43, 48], [56, 62, 18, 32], [83, 53, 9, 31]]
    # Object getters are controlled room32 geometry from the shipped records.
    # Sprite cache loading, cursor getters, signed collision, scan priority,
    # event selection and doingOkKey all execute the original ARM functions.
    for i in range(3):
        cpu.uc.mem_write(cpu.addr('_cAniObj') + i * 44 + 0x10, b'\x01')
        cpu.w(cpu.addr('_cAniObj') + i * 44 + 0x1c, -999)
        cpu.uc.mem_write(cpu.addr('_cEvtZone') + i * 40 + 0x10, b'\x01')
        cpu.w(cpu.addr('_cEvtZone') + i * 40 + 0x1c, 4 + i)
    for field, at in enumerate([0x39eb4, 0x39d3c, 0x39bdc, 0x39a80]):
        cpu.hooks[at] = lambda c, field=field: c.ret((sprites if c.uc.reg_read(UC_ARM_REG_R0) == 5 else zones)
                                                   [c.uc.reg_read(UC_ARM_REG_R1)][field])
    events = []
    cpu.hooks[0x394e8] = lambda c: (events.append(c.uc.reg_read(UC_ARM_REG_R0)), c.ret(0))
    cpu.hooks[0x3d0cc] = lambda c: c.ret(0)
    targets, dispatches = [], []
    for x, y in [(30, 120), (70, 92), (90, 75), (10, 110), (60, 65), (85, 55)]:
        cpu.w(cur + 0x18, x)
        cpu.w(cur + 0x1c, y)
        cpu.call('Cursor_CheckObject')
        value = cpu.r(cur + 0x40)
        targets.append(value if value < 0x80000000 else value - 0x100000000)
        before = len(events)
        cpu.call('Cursor_doingOkKey')
        dispatches.append(events[before:])
    return {'rects': rects, 'targets': targets, 'dispatches': dispatches}


if __name__ == '__main__':
    probe = {'repeat': world_repeat, 'phantom': phantom_contact}.get(sys.argv[1] if len(sys.argv) > 1 else '', foot_direction)
    print(json.dumps(probe()))
