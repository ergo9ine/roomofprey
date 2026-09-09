"""Execute pack-1 input latches/menu selection from the checkout's original APK."""
import io
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'),
                str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM
from unicorn.arm_const import (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2,
                               UC_ARM_REG_R3, UC_ARM_REG_LR, UC_ARM_REG_SP,
                               UC_ARM_REG_PC)

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
    dex = apk.read('classes.dex')

def dex_call(address):
    word, method, registers = struct.unpack_from('<HHH', dex, address)
    assert word & 0xff in (0x6e, 0x70)  # invoke-virtual / invoke-direct, format 35c
    method_table = struct.unpack_from('<I', dex, 0x5c)[0]
    string_index = struct.unpack_from('<I', dex, method_table + method*8 + 4)[0]
    string_table = struct.unpack_from('<I', dex, 0x3c)[0]
    offset = struct.unpack_from('<I', dex, string_table + string_index*4)[0]
    while dex[offset] & 0x80:
        offset += 1
    offset += 1  # skip uleb128 UTF-16 length; the method name is ASCII
    name = dex[offset:dex.index(0, offset)].decode('ascii')
    args = [(registers >> (4*i)) & 15 for i in range(4)] + [(word >> 8) & 15]
    return {'name': name, 'registers': args[:word >> 12]}

# onTouchEvent stores touchX's move-result v6 (0x3c998) and touchY's
# move-result v13 (0x3c9b0) before passing both to queueTouch (0x3c9d0).
dex_calls = [dex_call(address) for address in (0x3c992, 0x3c9aa, 0x3c9d0)]
assert struct.unpack_from('<H', dex, 0x3c998)[0] == 0x060a
assert struct.unpack_from('<H', dex, 0x3c9b0)[0] == 0x0d0a

cpu = Uc(UC_ARCH_ARM, UC_MODE_ARM)
cpu.mem_map(0, 0x100000)
cpu.mem_map(0x1000000, 0x200000)
for segment in elf.iter_segments():
    if segment['p_type'] == 'PT_LOAD':
        cpu.mem_write(segment['p_vaddr'], segment.data())
symbols = {s.name: s['st_value'] for s in elf.get_section_by_name('.symtab').iter_symbols() if s.name}
def read(addr, fmt='i'):
    return struct.unpack('<' + fmt, cpu.mem_read(addr, struct.calcsize(fmt)))[0]
def write(addr, value):
    cpu.mem_write(addr, struct.pack('<I', value & 0xffffffff))
for section in elf.iter_sections():
    if section['sh_type'] != 'SHT_REL':
        continue
    table = elf.get_section(section['sh_link'])
    for relocation in section.iter_relocations():
        kind = relocation['r_info_type']
        if kind not in (2, 21, 22):
            continue
        value = table.get_symbol(relocation['r_info_sym'])['st_value']
        if kind == 2:
            value += read(relocation['r_offset'], 'I')
        write(relocation['r_offset'], value)
def call(name, *args):
    cpu.reg_write(UC_ARM_REG_SP, 0x11fff00)
    cpu.reg_write(UC_ARM_REG_LR, 0x1000000)
    for register, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
        cpu.reg_write(register, value & 0xffffffff)
    cpu.emu_start(symbols[name], 0x1000000, timeout=1000000, count=10000)
    assert cpu.reg_read(UC_ARM_REG_PC) == 0x1000000

# MainFrame_setTouchPoint 0x4df0c..0x4df38: the first positive X wins.
# Resolve its two GOT cells from the ELF instructions, rather than naming
# duplicate static symbols. MainFrame_NullPoint 0x4d97c is the PointXY UP.
got = 0x4df14 + 8 + read(0x4df3c)
touch_x = read(got + read(0x4df40), 'I')
touch_y = read(got + read(0x4df44), 'I')
def point():
    return [read(touch_x), read(touch_y)]
call('MainFrame_initTouchPoint')
call('MainFrame_setTouchPoint', 120, 150)
first = point()
call('MainFrame_setTouchPoint', 239, 270)
latched = point()
call('MainFrame_NullPoint', 239, 270)
released = point()

# MenuFrame_Initialize 0x5223c..0x52264 configures 5 rows, 30px height,
# 37px pitch. MenuFrame_Render 0x520a4..0x520b0/0x5218c..0x52198
# supplies (lcdG.halfWidth - 120, ((lcdG.height - 185) >> 1) - 8).
menu = 0x1010000
call('setMenu', menu, 5, 1, 5)
call('Menu_setTouchZone', menu, 240, 30, 37)
rows = []
for x, y in [(120, 150), (239, 270)]:
    cpu.mem_write(menu+3, b'\x00')
    call('MainFrame_initTouchPoint')
    call('MainFrame_setTouchPoint', x, y)
    call('Menu_ProcessTouchMenuList', menu, 120 - 120, ((400 - 185) >> 1) - 8)
    rows.append(read(menu+3, 'B'))
print(json.dumps({'first': first, 'latched': latched, 'released': released,
                  'points': [[120, 150], [239, 270]], 'rows': rows, 'dex_calls': dex_calls}))
