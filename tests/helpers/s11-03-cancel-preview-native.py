"""Observe native CharMenu_init resets on item-popup CLR and transfer open/cancel (S11-03)."""
import io
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [
    str(ROOT / '.analysis/native-audit/deps'),
    str(ROOT / '.analysis/rop1/unicorn-runtime'),
]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
import pathlib as _uc_pathlib, sys as _uc_sys
_uc_audit = str(_uc_pathlib.Path(__file__).resolve().parents[2] / 'tools' / 'rop-audit')
if _uc_audit not in _uc_sys.path:
    _uc_sys.path.insert(0, _uc_audit)
from uc_session import UcSession
from unicorn.arm_const import (
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_SP,
)

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
catalogs = json.loads((ROOT / 'public/assets/catalogs.json').read_text(encoding='utf-8'))
kw_categories = {int(r['id']): int(r['category']) for r in catalogs['groups']['6']['rows']}
char_profiles = {int(r['id']): int(r['profile']) for r in catalogs['groups']['5']['rows']}
profile_sex = {int(r['id']): int(r['sex']) for r in catalogs['groups']['4']['rows']}

symbols = {
    s.name: int(s['st_value'])
    for section in elf.iter_sections()
    if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
    for s in section.iter_symbols()
}

uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
uc.mem_map(0, 0x400000)
uc.mem_map(0x60000000, 0x1000)
uc.mem_map(0x70000000, 0x100000)
for segment in elf.iter_segments():
    if segment['p_type'] == 'PT_LOAD':
        uc.mem_write(int(segment['p_vaddr']), segment.data())


def u32(address):
    return struct.unpack('<I', uc.mem_read(address, 4))[0]


def s8(address):
    return struct.unpack('<b', bytes(uc.mem_read(address, 1)))[0]


drawn_rows = []
omitted = {
    addr
    for name, addr in symbols.items()
    if name.startswith(('DM_', 'HF_'))
    or name
    in (
        'GMenuFrame_drawBack',
        'GMenuFrame_drawMap',
        'GMenuFrame_drawNoteBg',
        'GMenuFrame_drawCancel',
        'GMenuFrame_drawDscBoxFrame',
        'GMenuFrame_drawDscBoxFrameText',
        'ItemData_DrawItemIcon',
        'ItemData_DrawText',
        'ItemData_DrawText3',
        'ItemData_DrawTextAnchor',
        'drawItemNameBox',
        'drawDscBox',
        'drawItemPopupList',
        'drawPopupMsg',
        'setPopupMsg',
        'CharMenu_drawChar',
        'KeywordMenu_drawTab',
        'KeywordMenu_drawIcon',
        'MyTimer_setFrameRateMenu',
        'Gbm_DrawGbmImg',
        'Gbm_LoadGbmImg',
        'Gbm_ReleaseGbmImg',
        'SM_PlayMenu',
        'drawCursor',
        'drawScrollBar',
    )
}
string_getters = {
    symbols[name]
    for name in (
        'CharInfo_getName',
        'CharInfo_getSkill',
        'CharInfo_getJob',
        'CharListInfo_getDsc',
        'ItemData_getName',
        'ItemData_getDsc',
        'KeywordData_getSubject',
        'KeywordData_getDsc',
    )
    if name in symbols
}


def hook(machine, pc, _size, _user):
    if pc == 0x60000000:
        machine.emu_stop()
        return
    if pc == symbols['KeywordData_getCategory']:
        kw_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, kw_categories.get(kw_id, 0) & 0xFFFFFFFF)
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['CharListInfo_getProfile']:
        row_id = machine.reg_read(UC_ARM_REG_R0)
        drawn_rows.append(row_id)
        machine.reg_write(UC_ARM_REG_R0, char_profiles.get(row_id, 0) & 0xFFFFFFFF)
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['CharInfo_getSex']:
        prof_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, profile_sex.get(prof_id, 0) & 0xFFFFFFFF)
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc in string_getters:
        machine.reg_write(UC_ARM_REG_R0, 0x60000100)
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc in omitted:
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))


uc.hook_add(UC_HOOK_CODE, hook)


def call(name, *args):
    for reg, value in zip(
        (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args
    ):
        uc.reg_write(reg, value & 0xFFFFFFFF)
    uc.reg_write(UC_ARM_REG_SP, 0x700FF000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    uc.emu_start(symbols[name], 0x60000000, count=200000)
    assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (
        name,
        hex(uc.reg_read(UC_ARM_REG_PC)),
    )
    return uc.reg_read(UC_ARM_REG_R0)


GOT = 0x766B0
lcd = u32(GOT + 0x7C0)
uc.mem_write(lcd + 0x44, struct.pack('<IIII', 240, 400, 120, 200))
bag = u32(GOT + 0x60C)
char_menu = u32(GOT + 0x8C8)
kw_type = u32(GOT + 0x9B0)


def state_with_overview_draw():
    sel = uc.mem_read(char_menu + 3, 1)[0]
    drawn_rows.clear()
    call('CharMenu_drawBg', 0)
    return {
        'charSel': sel,
        'charPage': sel // 5,
        'kwCategory': s8(kw_type) % 10,
        'overviewRows': list(drawn_rows),
    }


def prepare_bag_after_page1_and_cat2():
    uc.mem_write(u32(GOT + 0x1D8), b'\x01')
    uc.mem_write(bag, bytes([0] + [255] * 14))
    uc.mem_write(symbols['_evtNtPopup'] + 0x1C, b'\xff\xff\xff')
    call('initSwitch')
    for row in (0, 2, 6, 9, 13, 15, 19):
        call('setSwitch', symbols['_switchChar'], row, 1)
    for kw_id in (0, 1, 4, 5):
        call('setSwitchKeyword', kw_id, 2)

    call('GMenuFrame_OnMsgGameMenu', 1)
    call('CharMenu_OnMsgOpen', 1)
    for _ in range(6):
        call('CharMenu_KeyPressed', -2)
    call('CharMenu_KeyPressed', -16)

    call('onHandleEvent', 19, 20, 145)
    call('GMenuFrame_Render')
    call('onHandleEvent', 20, 20, 145)
    call('KeywordMenu_OnMsgOpen', 1)
    call('KeywordMenu_KeyPressed', -1)
    call('KeywordMenu_KeyPressed', -4)
    call('KeywordMenu_KeyPressed', -4)
    call('KeywordMenu_Render')
    call('KeywordMenu_KeyPressed', -16)

    call('onHandleEvent', 19, 20, 100)
    call('GMenuFrame_Render')
    call('onHandleEvent', 20, 20, 100)
    call('ItemMenu_OnMsgOpen', 1)


# 1. Popup CLR by keyboard (-16)
prepare_bag_after_page1_and_cat2()
call('ItemMenu_KeyPressed', -5)
call('ItemMenu_KeyPressed', -16)  # popup CLR -> CharMenu_init(1, 0)
call('ItemMenu_KeyPressed', -16)  # bag CLR -> overview
popup_clr_key = state_with_overview_draw()

# 2. Popup CLR by Cancel touch (213, 383)
prepare_bag_after_page1_and_cat2()
call('ItemMenu_KeyPressed', -5)
call('onHandleEvent', 19, 213, 383)
call('ItemMenu_Render')
call('onHandleEvent', 20, 213, 383)
call('ItemMenu_KeyPressed', -16)
popup_clr_touch = state_with_overview_draw()

# 3. Transfer open + transfer CLR by keyboard (-16)
prepare_bag_after_page1_and_cat2()
call('ItemMenu_KeyPressed', -5)
uc.mem_write(symbols['_itemPopup'] + 3, b'\x03')
call('ItemPopupList_select')  # CharMenu_init(0, 0)
transfer_opened_sel = uc.mem_read(char_menu + 3, 1)[0]
for _ in range(6):
    call('CharSelMenu_KeyPressed', -2)
transfer_moved_sel = uc.mem_read(char_menu + 3, 1)[0]
call('CharSelMenu_KeyPressed', -16)  # CharMenu_init(1, 0) + ItemMenu_OnMsgOpen(0)
call('ItemMenu_KeyPressed', -16)
transfer_clr_key = state_with_overview_draw()

# 4. Transfer CLR by Cancel touch (213, 383)
prepare_bag_after_page1_and_cat2()
call('ItemMenu_KeyPressed', -5)
uc.mem_write(symbols['_itemPopup'] + 3, b'\x03')
call('ItemPopupList_select')
for _ in range(6):
    call('CharSelMenu_KeyPressed', -2)
call('onHandleEvent', 19, 213, 383)
call('CharSelMenu_Render')
call('onHandleEvent', 20, 213, 383)
call('ItemMenu_KeyPressed', -16)
transfer_clr_touch = state_with_overview_draw()

# 5. Bag CLR without opening popup retains charSel=6
prepare_bag_after_page1_and_cat2()
call('ItemMenu_KeyPressed', -16)
bag_clr_only = state_with_overview_draw()

print(
    json.dumps(
        {
            'popupClrKey': popup_clr_key,
            'popupClrTouch': popup_clr_touch,
            'transferOpenedSel': transfer_opened_sel,
            'transferMovedSel': transfer_moved_sel,
            'transferClrKey': transfer_clr_key,
            'transferClrTouch': transfer_clr_touch,
            'bagClrOnly': bag_clr_only,
        }
    )
)
