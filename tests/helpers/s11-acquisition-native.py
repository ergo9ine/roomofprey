"""Run the APK's press storage and acquisition touch consumers."""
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

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
symbols = {s.name: int(s['st_value']) for section in elf.iter_sections()
           if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
           for s in section.iter_symbols()}


def trace(owner, popup_type):
    uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    uc.mem_map(0, 0x400000)
    uc.mem_map(0x60000000, 0x1000)
    uc.mem_map(0x70000000, 0x100000)
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            uc.mem_write(int(segment['p_vaddr']), segment.data())

    def hook(machine, pc, size, user):
        if pc == 0x60000000:
            machine.emu_stop()
        # Cursor drawing is outside the input owner and needs an Android
        # allocation. It does not alter popup or point storage.
        elif pc == symbols['Cursor_setCursorShow']:
            machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))

    uc.hook_add(UC_HOOK_CODE, hook)

    def call(name, *args):
        for reg, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
            uc.reg_write(reg, value & 0xffffffff)
        uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
        uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        uc.emu_start(symbols[name], 0x60000000, count=100000)
        assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (name, hex(uc.reg_read(UC_ARM_REG_PC)))

    call('EventMgr_OnMsgEvent' if owner == 'event' else 'ItemMenu_OnMsgOpen', 0)
    uc.mem_write(symbols['_bSkipEvent'], b'\x00')
    # isTalkState 0x353c0 checks the signed halfword via GOT+0x8f0.
    # An acquisition owner has no active dialogue competing for OK.
    talk = struct.unpack('<I', uc.mem_read(0x766b0 + 0x8f0, 4))[0]
    uc.mem_write(talk, b'\xff\xff')
    # EventMgr_isNtPopup 0x35508 reads type byte +0x1c; closeEvtPopup
    # 0x354dc resets type/id/phase to -1. No select/common notice is open.
    uc.mem_write(symbols['_evtNtPopup'] + 0x1c, bytes([popup_type, 13, 0]))

    def snapshot():
        return list(struct.unpack('bbb', uc.mem_read(symbols['_evtNtPopup'] + 0x1c, 3)))

    before = snapshot()
    call('onHandleEvent', 19, 100, 150)
    pressed = snapshot()
    # EventMgr_Render 0x39744 / ItemMenu_drawBg 0x4b0a4 invoke these
    # consumers on the stored DOWN, before the release callback runs.
    call('EventMgr_checkTouchPoint' if owner == 'event' else 'ItemMenu_checkTouchPoint', 63, 124)
    rendered = snapshot()
    call('onHandleEvent', 20, 100, 150)
    return [before, pressed, rendered, snapshot()]


print(json.dumps({owner: [trace(owner, kind) for kind in range(3)] for owner in ('event', 'item')}))
