"""Observe native APK shared _enAbledCharIdx corruption across item actions (S11-02 / ROP1-B114)."""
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
items_by_id = {int(r['id']): r for r in catalogs['groups']['0']['rows']}
combos_by_id = {int(r['id']): r for r in catalogs['groups']['2']['rows']}
disasm_by_id = {int(r['id']): r for r in catalogs['groups']['3']['rows']}
profile_sex = {int(r['id']): int(r['sex']) for r in catalogs['groups']['4']['rows']}
char_profiles = {int(r['id']): int(r['profile']) for r in catalogs['groups']['5']['rows']}
kw_categories = {int(r['id']): int(r['category']) for r in catalogs['groups']['6']['rows']}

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


def s8_val(v):
    return v & 0xFFFFFFFF


def hook(machine, pc, _size, _user):
    if pc == 0x60000000:
        machine.emu_stop()
        return
    if pc == symbols['CharListInfo_getProfile']:
        row_id = machine.reg_read(UC_ARM_REG_R0)
        drawn_rows.append(row_id)
        machine.reg_write(UC_ARM_REG_R0, s8_val(char_profiles.get(row_id, 0)))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['CharInfo_getSex']:
        prof_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(profile_sex.get(prof_id, 0)))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['KeywordData_getCategory']:
        kw_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(kw_categories.get(kw_id, 0)))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getDisAsmIdx']:
        item_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(items_by_id[item_id]['disAsmIdx'])))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getMixIdx']:
        item_id = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(items_by_id[item_id]['mixIdx'])))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getItemIdxDisAsm']:
        idx = machine.reg_read(UC_ARM_REG_R0)
        slot = machine.reg_read(UC_ARM_REG_R1)
        row = disasm_by_id[idx]
        val = row['slot0'] if slot == 0 else row['slot1'] if slot == 1 else row.get('slot2', row.get('raw2', -1))
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(val)))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getMixedItemIdx']:
        idx = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(combos_by_id[idx]['in0'])))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getMixedOtherIdx']:
        idx = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(combos_by_id[idx]['in1'])))
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))
        return
    if pc == symbols['ItemData_getMixedResultIdx']:
        idx = machine.reg_read(UC_ARM_REG_R0)
        machine.reg_write(UC_ARM_REG_R0, s8_val(int(combos_by_id[idx]['result'])))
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


def read_enabled_chars(n=7):
    return list(uc.mem_read(symbols['_enAbledCharIdx'], n))


def draw_char_pages(mode):
    drawn_rows.clear()
    call('CharMenu_drawBg', mode)
    page0 = list(drawn_rows)
    for _ in range(5):
        call('CharMenu_KeyPressed', -2)
    drawn_rows.clear()
    call('CharMenu_drawBg', mode)
    page1 = list(drawn_rows)
    return page0 + page1


def setup_hospital_state(items):
    uc.mem_write(u32(GOT + 0x1D8), b'\x01')
    uc.mem_write(bag, bytes(list(items) + [255] * (15 - len(items))))
    uc.mem_write(symbols['_evtNtPopup'] + 0x1C, b'\xff\xff\xff')
    call('initSwitch')
    call('setSwitch', symbols['_switchChar'], 0, 2)
    for row in (2, 6, 9, 13, 15, 19):
        call('setSwitch', symbols['_switchChar'], row, 1)


# 1. Initial notebook Initialize builds mode-1 [0, 2, 6, 9, 13, 15, 19].
setup_hospital_state([12])  # retained wrench12
call('GMenuFrame_OnMsgGameMenu', 1)
initial_array = read_enabled_chars(7)
initial_count = uc.mem_read(symbols['_countOnChar'], 1)[0]
initial_drawn = draw_char_pages(0)

# 2. Failed disassemble on wrench12 corrupts _enAbledCharIdx to [2, 6, 9, 13, 15, 19, 19]
#    and leaves it corrupt across overview and CharMenu_OnMsgOpen(1) leaf reentry.
setup_hospital_state([12])
call('GMenuFrame_OnMsgGameMenu', 0)
call('ItemMenu_OnMsgOpen', 1)
call('ItemMenu_KeyPressed', -5)  # initItemPopupList(1) -> setSelectItemIndex -> getCountEnableChar(0)
after_popup_array = read_enabled_chars(7)
after_popup_count = uc.mem_read(symbols['_countOnChar'], 1)[0]
uc.mem_write(symbols['_itemPopup'] + 3, b'\x02')  # disassemble
call('ItemPopupList_select')
after_disasm_array = read_enabled_chars(7)
drawn_rows.clear()
call('CharMenu_drawBg', 0)
corrupt_overview_page0 = list(drawn_rows)
call('CharMenu_OnMsgOpen', 1)
corrupt_leaf_all = draw_char_pages(1)

# 3. Popup CLR repairs _enAbledCharIdx via CharMenu_init(1, 0) at 0x4b8a0.
setup_hospital_state([12])
call('GMenuFrame_OnMsgGameMenu', 0)
call('ItemMenu_OnMsgOpen', 1)
call('ItemMenu_KeyPressed', -5)
call('ItemPopupList_keyPressed', -16)
repaired_after_popup_clr = read_enabled_chars(7)

print(
    json.dumps(
        {
            'initialArray': initial_array,
            'initialCount': initial_count,
            'initialDrawn': initial_drawn,
            'afterPopupArray': after_popup_array,
            'afterPopupCount': after_popup_count,
            'afterDisasmArray': after_disasm_array,
            'corruptOverviewPage0': corrupt_overview_page0,
            'corruptLeafAll': corrupt_leaf_all,
            'repairedAfterPopupClr': repaired_after_popup_clr,
        }
    )
)
