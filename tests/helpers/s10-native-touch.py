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
                              UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC)

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    binary = apk.read('assets/guest/libroomofprey1.arm32')
    vfs = apk.read('assets/data.vfs.mp3')
elf = ELFFile(io.BytesIO(binary))
symbols = {s.name: int(s['st_value']) for section in elf.iter_sections()
           if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
           for s in section.iter_symbols()}
uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
uc.mem_map(0, 0x400000)
uc.mem_map(0x60000000, 0x1000)
uc.mem_map(0x70000000, 0x100000)
for segment in elf.iter_segments():
    if segment['p_type'] == 'PT_LOAD':
        uc.mem_write(int(segment['p_vaddr']), segment.data())


def read32(address):
    return struct.unpack('<I', uc.mem_read(address, 4))[0]


def write32(address, value):
    uc.mem_write(address, struct.pack('<I', value & 0xffffffff))


def call(name, *args):
    for register, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
        uc.reg_write(register, value & 0xffffffff)
    uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    uc.emu_start(symbols[name], 0x60000000, count=100000)
    assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, name
    return uc.reg_read(UC_ARM_REG_R0)


accepted = []
leaves = []
# Bound the final item-use handoff and unrelated overview initialization/art.
# All touch storage, hit tests, key dispatch, profile lookup and tuple writes
# execute original guest instructions, including the null release callback.
boundaries = {0x2fa80, 0x4ca14, 0x5b4ac, 0x4bfec, 0x56760}


def hook(machine, pc, size, user):
    if pc == symbols['ItemPopupList_setUseItemMode']:
        accepted.append(actor())
    elif pc == symbols['KeywordMenu_OnMsgOpen']:
        leaves.append('keyword')
    elif pc not in boundaries:
        return
    machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))


uc.hook_add(UC_HOOK_CODE, hook)
got = 0x766b0
char_menu = read32(got + 0x8c8)
char_rows = read32(got + 0x8a4)
use_data = read32(got + 0x818)
select = read32(got + 0x364)
lcd = read32(got + 0x7c0)  # explicit 240x400 display fixture, centerY=200
write32(lcd + 0x44, 240)
write32(lcd + 0x48, 400)
write32(lcd + 0x50, 200)


def actor():
    return struct.unpack('<b', uc.mem_read(use_data + 2, 1))[0]


# Find the original i/RDI5 record and give CSV_getByte its unmodified table.
hashed = 5381
for byte in b'i/RDI5':
    hashed = (hashed * 33 + byte) & 0xffffffff
offset = 0
while offset < len(vfs):
    key, size = struct.unpack_from('<II', vfs, offset)
    if key == hashed:
        uc.mem_write(0x200000, vfs[offset + 8:offset + 8 + size])
        write32(read32(got + 0x68c) + 5 * 4, 0x200000)
        break
    offset += size + 8
else:
    raise AssertionError('original i/RDI5 is missing')

call('setMenu', char_menu, 5, 1, 8)
uc.mem_write(char_rows, bytes([0, 2, 6, 9, 13, 15, 19, 23]))
uc.mem_write(use_data, bytes([0, 0, 255]))
call('CharSelMenu_OnMsgOpen')
call('onHandleEvent', 19, 114, 125)
before_render = actor()
# CharMenu_checkTouchPoint 0x2f644..0x2f654 -> Menu_ProcessTouchListPage
# 0x51c48..0x51c4c immediately dispatches -5 for the current row.
# CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 reads its original RDI5 profile,
# writes useData[2], then calls ItemPopupList_setUseItemMode before release.
call('CharMenu_checkTouchPoint', 68, 120)
after_render = actor()
call('onHandleEvent', 20, 114, 125)
transfer = {'beforeRender': before_render, 'afterRender': after_render,
            'afterRelease': actor(), 'accepted': list(accepted)}

uc.mem_write(select + 0x1c, b'\x03\0\x09')
call('GMenuFrame_OnMsgGameMenu', 2)
call('onHandleEvent', 19, 20, 146)
before = list(leaves)
# GMenuFrame_checkTouchPoint 0x3b39c..0x3b3dc restricts icons to 1/2;
# selected icon 0x3b458..0x3b468 immediately sends -5 during Render.
call('GMenuFrame_checkTouchPoint')
during = list(leaves)
call('onHandleEvent', 20, 20, 146)
reference = {'beforeRender': before, 'afterRender': during, 'afterRelease': list(leaves)}

vectors = []
for points in ([(160, 131)], [(161, 131)], [(114, 125), (114, 146)],
               [(0, 0), (114, 146)], [(10, 10), (114, 125)]):
    uc.mem_write(select + 0x1c, b'\0\0\0')
    call('setMenu', char_menu, 5, 1, 8)
    uc.mem_write(use_data, bytes([0, 0, 255]))
    accepted.clear()
    call('CharSelMenu_OnMsgOpen')
    for x, y in points:
        call('onHandleEvent', 19, x, y)
    call('CharMenu_checkTouchPoint', 68, 120)
    vectors.append({'selected': uc.mem_read(char_menu + 3, 1)[0],
                    'actor': actor(), 'accepted': list(accepted)})
# CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 reopens ItemMenu(0).
# ItemMenu_OnMsgOpen 0x4b398 and GMenuFrame_OnMsgGameMenu install
# ElementPointXY 0x4df7c -> PointElementAt 0x4da00: release is
# MainFrame_NullPoint 0x4d97c even after the pressed owner was replaced.
names = {address: name for name, address in symbols.items()}


def owner_state():
    return {'key': names[read32(read32(got + 0x1c0))],
            'release': names[read32(read32(got + 0x278))],
            'point': [struct.unpack('<i', uc.mem_read(read32(got + offset), 4))[0]
                      for offset in (0x7cc, 0x52c)]}


owner_transitions = []
for x, y in ((213, 383), (20, 125)):
    uc.mem_write(select + 0x1c, b'\0\0\0')
    call('setMenu', char_menu, 5, 1, 8)
    call('CharSelMenu_OnMsgOpen')
    call('onHandleEvent', 19, x, y)
    call('CharMenu_checkTouchPoint', 68, 120)
    during = owner_state()
    call('onHandleEvent', 20, x, y)
    owner_transitions.append({'during': during, 'afterRelease': owner_state()})

print(json.dumps({'transfer': transfer, 'reference': reference, 'vectors': vectors,
                  'ownerTransitions': owner_transitions}))
