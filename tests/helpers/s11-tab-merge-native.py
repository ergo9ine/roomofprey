"""Observe retained item merge state through the original tab callbacks."""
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
uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
uc.mem_map(0, 0x400000)
uc.mem_map(0x60000000, 0x1000)
uc.mem_map(0x70000000, 0x100000)
for segment in elf.iter_segments():
    if segment['p_type'] == 'PT_LOAD':
        uc.mem_write(int(segment['p_vaddr']), segment.data())


def u32(address):
    return struct.unpack('<I', uc.mem_read(address, 4))[0]


slots, markers, init_temp_tabs = [], [], []
# Resource painters and the platform frame-rate setter are recorded/no-op
# boundaries. The tab initializer, item states, hit tests and Render stay real.
omitted = {symbols[name] for name in ('GMenuFrame_drawBack', 'GMenuFrame_drawMap',
           'GMenuFrame_drawNoteBg', 'GMenuFrame_drawCancel', 'ItemData_DrawItemIcon',
           'drawItemNameBox', 'drawDscBox', 'drawPopupMsg', 'setPopupMsg',
           'MyTimer_setFrameRateMenu')}


def hook(machine, pc, size, user):
    if pc == 0x60000000:
        machine.emu_stop()
        return
    if pc == symbols['GMenuFrame_initTemp']:
        init_temp_tabs.append(machine.reg_read(UC_ARM_REG_R0))
        return
    if pc == symbols['Gbm_DrawGbmImg']:
        slots.append(machine.reg_read(UC_ARM_REG_R1))
    elif pc == symbols['drawCursor']:
        markers.append(machine.reg_read(UC_ARM_REG_R2))
    elif pc not in omitted:
        return
    machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))


uc.hook_add(UC_HOOK_CODE, hook)


def call(name, *args):
    for reg, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
        uc.reg_write(reg, value & 0xffffffff)
    uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    uc.emu_start(symbols[name], 0x60000000, count=100000)
    assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (name, hex(uc.reg_read(UC_ARM_REG_PC)))
    return uc.reg_read(UC_ARM_REG_R0)


# drawBg 0x4af68 uses LCD half-height for the grid, and icon hit tests
# use the same half-height minus 99; configure the native 240x400 plane.
lcd = u32(0x766b0 + 0x7c0)
uc.mem_write(lcd + 0x44, struct.pack('<IIII', 240, 400, 120, 200))
bag = u32(0x766b0 + 0x60c)
uc.mem_write(bag, bytes([13] + [255] * 14))
uc.mem_write(symbols['_evtNtPopup'] + 0x1c, b'\xff\xff\xff')
call('ItemMenu_OnMsgOpen', 1)
if '--overview' in sys.argv:
    def overview_state():
        current_key = u32(u32(0x766b0 + 0x1c0))
        return {'tab': uc.mem_read(u32(0x766b0 + 0x210) + 3, 1)[0],
                'owner': 'item' if current_key == symbols['ItemMenu_KeyPressed'] else 'overview'}

    traces = {}
    for mode, point in (('content', (100, 150)), ('sameTab', (20, 100))):
        call('GMenuFrame_OnMsgGameMenu', 1)
        before = overview_state()
        call('onHandleEvent', 19, 20, 100)
        pressed = overview_state()
        call('GMenuFrame_Render')
        selected = overview_state()
        call('onHandleEvent', 20, 20, 100)
        released = overview_state()
        call('onHandleEvent', 19, *point)
        enter_pressed = overview_state()
        call('GMenuFrame_Render')
        entered = overview_state()
        call('onHandleEvent', 20, *point)
        traces[mode] = [before, pressed, selected, released, enter_pressed, entered, overview_state()]
    print(json.dumps(traces))
    sys.exit(0)
# This is the armed ingredient after RTGM14 acknowledgment. State is set
# by the actual arming function; its text-resource painter is omitted.
uc.mem_write(symbols['_itemPopupEnable'], b'\x00')
call('setStateSelectMergedItem')


def snapshot(slot=0):
    return {'state': uc.mem_read(symbols['_itemMenuState'], 1)[0],
            'ingredient': uc.mem_read(symbols['_itemPopupEnable'], 1)[0],
            'selected': uc.mem_read(symbols['_itemMenu'] + 3, 1)[0],
            'armed': call('isSelectedMergeItem', slot)}


if '--keyboard' in sys.argv:
    rows = []
    for slot in (0, 7, 14):
        for old_tab in range(5):
            for key in (-1, -2, 50, 56, -3, -4):
                inventory = bytearray([255] * 15)
                inventory[slot] = 13
                uc.mem_write(bag, bytes(inventory))
                call('ItemMenu_OnMsgOpen', 1)
                uc.mem_write(symbols['_itemPopupEnable'], bytes([slot]))
                call('setStateSelectMergedItem')
                call('GMenuFrame_OnMsgGameMenu', old_tab)
                before_key = snapshot(slot)
                init_temp_tabs.clear()
                # GMenuFrame_KeyPressed 0x3b184..0x3b188 passes the OLD
                # tab to initTemp; tab0 branches at 0x3b134 to
                # ItemMenu_InitTemp, whose 0x4ab1c clears only state.
                call('GMenuFrame_KeyPressed', key)
                after_key = snapshot(slot)
                tab = uc.mem_read(u32(0x766b0 + 0x210) + 3, 1)[0]
                slots.clear()
                call('ItemMenu_drawBg', 0)
                rows.append({'slot': slot, 'oldTab': old_tab, 'key': key,
                             'before': before_key, 'after': after_key,
                             'tab': tab, 'child': slots[slot],
                             'initTempTabs': list(init_temp_tabs)})
    print(json.dumps(rows))
    sys.exit(0)


if '--reopen' in sys.argv:
    # Approved ROP1-B33 (S11-R4-01): GMenuFrame_Finalize 0x3b140 and GMenuFrame_Initialize 0x3b208
    # retain _itemMenuState and _itemPopupEnable[0] across notebook close and reopen.
    armed = snapshot(0)
    # Touch tab 1 (CharMenu)
    call('onHandleEvent', 19, 20, 124)
    call('onHandleEvent', 20, 20, 124)
    tab1 = snapshot(0)
    # Close notebook (GMenuFrame_Finalize 0x3b140)
    call('GMenuFrame_Finalize')
    closed = snapshot(0)
    # Reopen notebook on tab 0 (GMenuFrame_OnMsgGameMenu 0x3b2b8 -> GMenuFrame_Initialize 0x3b208)
    call('GMenuFrame_OnMsgGameMenu', 0)
    reopened = snapshot(0)
    # ItemMenu_drawBg 0x4afd8 draws the overview grid
    slots.clear()
    call('ItemMenu_drawBg', 0)
    overview_draw = {'slot0': slots[0], 'slot1': slots[1]}
    # Re-entering the bag (ItemMenu_OnMsgOpen 0x4b320 -> ItemMenu_init 0x4b2e4) resets the state
    call('ItemMenu_OnMsgOpen', 1)
    reentered = snapshot(0)
    print(json.dumps({'armed': armed, 'tab1': tab1, 'closed': closed,
                      'reopened': reopened, 'overviewDraw': overview_draw,
                      'reentered': reentered}))
    sys.exit(0)


before = snapshot()
call('onHandleEvent', 19, 20, 124)
pressed = snapshot()
call('ItemMenu_Render')
after_tab = snapshot()
old_frame = {'slot': slots[0], 'marker': markers[-1]}
call('onHandleEvent', 20, 20, 124)
released = snapshot()
slots.clear()
call('onHandleEvent', 19, 20, 100)
call('GMenuFrame_Render')
preview = {'state': snapshot(), 'slot': slots[0]}
call('onHandleEvent', 20, 20, 100)
call('ItemMenu_OnMsgOpen', 1)
reentered = snapshot()
call('setStateSelectMergedItem')
call('ItemMenu_KeyPressed', -16)
cancelled = snapshot()
call('setStateSelectMergedItem')
call('ItemMenu_InitTemp')
reset = snapshot()
print(json.dumps({'before': before, 'pressed': pressed, 'afterTab': after_tab,
                  'oldFrame': old_frame, 'released': released, 'preview': preview,
                  'reentered': reentered, 'cancelled': cancelled, 'reset': reset}))
