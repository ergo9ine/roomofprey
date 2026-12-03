"""Execute the Pack 1 keyword category/CLR/drawBg boundary from the APK."""
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'),
                str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
import pathlib as _uc_pathlib, sys as _uc_sys
_uc_audit = str(_uc_pathlib.Path(__file__).resolve().parents[2] / 'tools' / 'rop-audit')
if _uc_audit not in _uc_sys.path:
    _uc_sys.path.insert(0, _uc_audit)
from uc_session import UcSession
from unicorn.arm_const import (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2,
                              UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR,
                              UC_ARM_REG_PC)

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    binary = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else apk.read('assets/guest/libroomofprey1.arm32')
    vfs = apk.read('assets/data.vfs.mp3')


def resource(name):
    key = 5381
    for byte in name.encode('ascii'):
        key = (key * 33 + byte) & 0xffffffff
    offset = 0
    while offset < len(vfs):
        hash_value, size = struct.unpack_from('<II', vfs, offset)
        offset += 8
        if hash_value == key:
            return vfs[offset:offset + size]
        offset += size
    raise AssertionError(name)


def execute(states, category, selection, keys, mutate_after=None):
    uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    uc.mem_map(0, 0x400000)
    uc.mem_map(0x60000000, 0x1000)
    uc.mem_map(0x70000000, 0x100000)
    elf = ELFFile(io.BytesIO(binary))
    symbols = {s.name: int(s['st_value']) for section in elf.iter_sections()
               if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
               for s in section.iter_symbols()}
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            uc.mem_write(int(segment['p_vaddr']), segment.data())

    def read32(address):
        return struct.unpack('<I', uc.mem_read(address, 4))[0]

    # ItemData_loadItemData 0x4aab0..0x4aab4 installs the raw RDI6_touch
    # table in CSV slot 6; CSV_getByte 0x4a900..0x4a908 reads that table.
    csv = read32(0x766b0 + 0x68c)
    uc.mem_write(csv + 6 * 4, struct.pack('<I', 0x200000))
    uc.mem_write(0x200000, resource('i/RDI6_touch'))
    uc.mem_write(0x210000, b'\x00' * 16)

    def set_states(values):
        bank = bytearray(21)
        for index, state in enumerate(values):
            bank[index // 4] |= state << ((3 - index % 4) * 2)
        uc.mem_write(symbols['_switchKeyword'], bytes(bank))

    set_states(states)
    type_address, menu_address = symbols['_keyWordType'], symbols['_keyWordMenu']
    slots_address = symbols['_enAbledKeywordIdx']
    uc.mem_write(slots_address, bytes([77] * 81))
    uc.mem_write(type_address, bytes([10 + category]))
    calls = []
    bypass = {symbols['KeywordMenu_drawTab'], symbols['KeywordMenu_drawIcon'],
              0x5dc44, 0x4782c,
              0x3ac30, 0x3ab90, 0x3a8e0}

    def hook(machine, pc, size, user):
        if pc == symbols['GMenuFrame_SetElementFunc']:
            calls.append(hex(pc))
        if pc in bypass:
            calls.append(hex(pc))
            if pc == 0x5dc44:
                machine.reg_write(UC_ARM_REG_R0, 0x210000)
            machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))

    uc.hook_add(UC_HOOK_CODE, hook)

    def call(name, *arguments):
        for register, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), arguments):
            uc.reg_write(register, value & 0xffffffff)
        uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
        uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        uc.emu_start(symbols[name], 0x60000000, count=1000000)
        assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (name, hex(uc.reg_read(UC_ARM_REG_PC)))

    def snapshot():
        menu = bytes(uc.mem_read(menu_address, 28))
        count = menu[0]
        slots = list(uc.mem_read(slots_address, 81))
        return {'rawCategory': uc.mem_read(type_address, 1)[0],
                'selectedIndex': menu[3], 'page': menu[3] // (menu[1] * menu[2]),
                'count': count, 'enabledIds': slots[:count], 'enabledSlots': slots}

    call('KeywordMenu_init', 0)
    uc.mem_write(menu_address + 3, bytes([selection]))
    before = snapshot()
    for key in keys:
        call('KeywordMenu_KeyPressedInTab', key)
    pending = snapshot()
    # CLR dispatched to the overview without normalizing the raw category.
    assert hex(symbols['GMenuFrame_SetElementFunc']) in calls
    call('KeywordMenu_drawBg', 0, 1)
    rendered = snapshot()
    if mutate_after is not None:
        set_states(mutate_after)
    call('KeywordMenu_drawBg', 0, 1)
    repeated = snapshot()
    return {'before': before, 'pending': pending, 'rendered': rendered, 'repeated': repeated}


opening = [0] * 80
for keyword in (0, 1, 2, 79):
    opening[keyword] = 2
all_new = [2] * 80
changed = [3 if index == 79 else 2 for index in range(80)]
print(json.dumps({
    'opening': execute(opening, 2, 1, [-4, -16]),
    'nonempty': execute(all_new, 1, 31, [-4, -4, -16]),
    'wrapped': execute(all_new, 1, 31, [-4, -4, -4, -16]),
    'retained': execute(all_new, 2, 7, [-16], changed),
}))
