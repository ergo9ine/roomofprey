"""Execute the pack-1 inventory callbacks without Android drawing/services."""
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
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
import pathlib as _uc_pathlib, sys as _uc_sys
_uc_audit = str(_uc_pathlib.Path(__file__).resolve().parents[2] / 'tools' / 'rop-audit')
if _uc_audit not in _uc_sys.path:
    _uc_sys.path.insert(0, _uc_audit)
from uc_session import UcSession
from unicorn.arm_const import (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2,
                              UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR,
                              UC_ARM_REG_PC)

# The ordinary checkout APK, never the workspace-only unpacked copy.
if len(sys.argv) > 1:
    raw = Path(sys.argv[1]).read_bytes()
else:
    with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
        raw = apk.read('assets/guest/libroomofprey1.arm32')
elf = ELFFile(io.BytesIO(raw))
symbols = {s.name: int(s['st_value']) for section in elf.iter_sections()
           if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
           for s in section.iter_symbols()}


def inventory_trace(item, keys, touch=False, popup=False):
    uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    uc.mem_map(0, 0x400000)
    uc.mem_map(0x60000000, 0x1000)
    uc.mem_map(0x70000000, 0x100000)
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            uc.mem_write(int(segment['p_vaddr']), segment.data())

    def u32(address):
        return struct.unpack('<I', uc.mem_read(address, 4))[0]

    def put32(address, value):
        uc.mem_write(address, struct.pack('<I', value))

    returned_to_room = []

    def hook(machine, pc, size, user):
        if pc == 0x60000000:
            machine.emu_stop()
        # Rendering and GameFrame installation are outside this inventory
        # callback probe. Record the installation; do not run room resource IO.
        elif pc == symbols['GameFrame_SetElementFunc']:
            returned_to_room.append(True)
            machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))

    uc.hook_add(UC_HOOK_CODE, hook)

    def call(name, *args):
        for reg, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
            uc.reg_write(reg, value & 0xffffffff)
        uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
        uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        uc.emu_start(symbols[name], 0x60000000, count=100000)
        assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (name, hex(uc.reg_read(UC_ARM_REG_PC)))

    # Item_getItem 0x4a20c..0x4a21c loads the compact 15-byte bag
    # through GOT+0x60c. MainFrame_KeyPressed 0x4d934 loads GOT+0x1c0.
    bag = u32(0x766b0 + 0x60c)
    uc.mem_write(bag, bytes([item] + [255] * 14))
    call('ItemMenu_init')
    call('GameData_initUseData')
    # No acquisition or common notice is pending in the reached bag.
    uc.mem_write(symbols['_evtNtPopup'] + 0x1c, b'\xff')
    put32(u32(0x766b0 + u32(0x51784)) + 0x24, 0)
    call('ItemMenu_OnMsgOpen', 0)
    # setUseCursorIdx 0x2feec/0x2fef4 dereferences the allocated cursor.
    put32(u32(0x766b0 + u32(0x2ff44)), 0x200000)
    if popup:
        # Controlled already-open Use action; recipe metadata is irrelevant
        # to ItemPopupList_select's branch0 at 0x4b7f4.
        call('ItemMenu_setState', 1)

    def snap():
        return {
            'state': uc.mem_read(symbols['_itemMenuState'], 1)[0],
            'slot': uc.mem_read(symbols['_itemMenu'] + 3, 1)[0],
            'popup': uc.mem_read(symbols['_itemPopup'] + 3, 1)[0],
            'useData': list(struct.unpack('bbb', uc.mem_read(symbols['_useData'], 3))),
            'room': bool(returned_to_room),
            'cursorType': u32(0x200028),
            'x': struct.unpack('<i', uc.mem_read(u32(0x766b0 + 0x7cc), 4))[0],
            'y': struct.unpack('<i', uc.mem_read(u32(0x766b0 + 0x52c), 4))[0],
        }

    trace = [snap()]
    for key in keys:
        # onHandleEvent 0x5698c..0x56990 ignores the repeat argument r2.
        call('onHandleEvent', 2, key, 3)
        trace.append(snap())
    if touch:
        # ItemMenu_OnMsgOpen 0x4b398 installs this press-owned pair;
        # CharSelMenu_OnMsgOpen 0x2fb4c installs the identical pair.
        call('MainFrame_ElementPointXY')
        call('onHandleEvent', 19, 72, 133)
        trace.append(snap())
        # Exact touch consumer called by ItemMenu_drawBg 0x4b09c..0x4b0a4
        # at the grid origin (63,124); drawing/resource IO is not emulated.
        call('ItemMenu_checkTouchPoint', 63, 124)
        trace.append(snap())
        call('onHandleEvent', 20, 72, 133)
        trace.append(snap())
    return trace


print(json.dumps({
    'repeat': inventory_trace(0, [53, 53]),
    'orderedKeys': inventory_trace(0, [-5, -2]),
    'touchCallback': inventory_trace(0, [], touch=True),
    'cutterUse': inventory_trace(13, [53], popup=True),
}))
