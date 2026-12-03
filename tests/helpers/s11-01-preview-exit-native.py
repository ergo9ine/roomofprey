"""Observe native notebook preview resets on bag/merge/transfer tab-icon exits."""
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
kw_categories = {int(entry['id']): int(entry['category']) for entry in catalogs['groups']['6']['rows']}
char_profiles = {int(entry['id']): int(entry['profile']) for entry in catalogs['groups']['5']['rows']}
profile_sex = {int(entry['id']): int(entry['sex']) for entry in catalogs['groups']['4']['rows']}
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


# Pure drawing/timer boundaries are stubbed; menu state, hit tests and Render stay real.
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
gmenu = u32(GOT + 0x210)
kw_type = u32(GOT + 0x9B0)
kw_tab = u32(GOT + 0x270)
current_key_ptr = u32(GOT + 0x1C0)


def owner_name():
    fn = u32(current_key_ptr)
    if fn == symbols['ItemMenu_KeyPressed']:
        return 'item'
    if fn == symbols['CharSelMenu_KeyPressed']:
        return 'charsel'
    if fn == symbols['GMenuFrame_KeyPressed']:
        return 'overview'
    return hex(fn)


def state():
    return {
        'owner': owner_name(),
        'tab': uc.mem_read(gmenu + 3, 1)[0],
        'itemState': uc.mem_read(symbols['_itemMenuState'], 1)[0],
        'charSel': uc.mem_read(char_menu + 3, 1)[0],
        'charPage': call('Menu_getCurrentPage', char_menu)
        if 'Menu_getCurrentPage' in symbols
        else uc.mem_read(char_menu + 3, 1)[0] // 5,
        'kwCategory': s8(kw_type),
        'kwTabFocus': uc.mem_read(kw_tab, 1)[0],
    }


def setup_first_room():
    uc.mem_write(u32(GOT + 0x1D8), b'\x01')  # _bInGame = 1
    uc.mem_write(bag, bytes([0] + [255] * 14))
    uc.mem_write(symbols['_evtNtPopup'] + 0x1C, b'\xff\xff\xff')
    call('initSwitch')
    for row in (0, 2, 6, 9, 13, 15, 19):
        call('setSwitch', symbols['_switchChar'], row, 1)
    for kw_id in (0, 1, 4, 5):
        call('setSwitchKeyword', kw_id, 2)


def prepare_retained_previews():
    setup_first_room()
    call('GMenuFrame_OnMsgGameMenu', 1)
    call('CharMenu_OnMsgOpen', 1)
    for _ in range(6):
        call('CharMenu_KeyPressed', -2)
    call('CharMenu_KeyPressed', -16)

    # Ordinary overview pointer switch to keyword tab 2 retains charSel=6.
    call('onHandleEvent', 19, 20, 145)
    call('GMenuFrame_Render')
    call('onHandleEvent', 20, 20, 145)
    call('KeywordMenu_OnMsgOpen', 1)
    call('KeywordMenu_KeyPressed', -1)
    call('KeywordMenu_KeyPressed', -4)
    call('KeywordMenu_KeyPressed', -4)
    call('KeywordMenu_Render')
    call('KeywordMenu_KeyPressed', -16)

    # Ordinary overview pointer switch to bag tab 0 retains both previews.
    call('onHandleEvent', 19, 20, 100)
    call('GMenuFrame_Render')
    call('onHandleEvent', 20, 20, 100)
    overview_before_bag = state()
    call('ItemMenu_OnMsgOpen', 1)
    return overview_before_bag, state()


overview_retained, bag_entered = prepare_retained_previews()
call('onHandleEvent', 19, 20, 145)
call('ItemMenu_Render')
call('onHandleEvent', 20, 20, 145)
bag_to_kw = state()

_, _ = prepare_retained_previews()
call('onHandleEvent', 19, 20, 100)
call('ItemMenu_Render')
call('onHandleEvent', 20, 20, 100)
bag_same_tab = state()

_, _ = prepare_retained_previews()
uc.mem_write(symbols['_itemPopupEnable'], b'\x00')
call('setStateSelectMergedItem')
merge_entered = state()
call('onHandleEvent', 19, 20, 124)
call('ItemMenu_Render')
call('onHandleEvent', 20, 20, 124)
merge_to_char = state()

_, _ = prepare_retained_previews()
call('ItemMenu_KeyPressed', -5)
popup_entered = state()
call('onHandleEvent', 19, 20, 145)
call('ItemMenu_Render')
call('onHandleEvent', 20, 20, 145)
popup_blocks_icon = state()

_, _ = prepare_retained_previews()
call('ItemMenu_KeyPressed', -5)
uc.mem_write(symbols['_itemPopup'] + 3, b'\x03')
call('ItemPopupList_select')
for _ in range(6):
    call('CharSelMenu_KeyPressed', -2)
transfer_page1 = state()
call('onHandleEvent', 19, 20, 145)
call('CharSelMenu_Render')
call('onHandleEvent', 20, 20, 145)
transfer_to_kw = state()

print(
    json.dumps(
        {
            'overviewRetained': overview_retained,
            'bagEntered': bag_entered,
            'bagToKw': bag_to_kw,
            'bagSameTab': bag_same_tab,
            'mergeEntered': merge_entered,
            'mergeToChar': merge_to_char,
            'popupEntered': popup_entered,
            'popupBlocksIcon': popup_blocks_icon,
            'transferPage1': transfer_page1,
            'transferToKw': transfer_to_kw,
        }
    )
)
