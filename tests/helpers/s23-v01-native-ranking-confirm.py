"""Execute the APK NetMenu_KeyPressed confirm sequence without NetMenu_Render."""
import io
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEPS_ROOT = next(
    (p for p in [ROOT, *ROOT.parents] if (p / '.analysis/native-audit/deps').exists()),
    ROOT,
)
sys.path[:0] = [
    str(DEPS_ROOT / '.analysis/native-audit/deps'),
    str(DEPS_ROOT / '.analysis/rop1/unicorn-runtime'),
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
    symbols = {
        s.name: int(s['st_value'])
        for sec in elf.iter_sections()
        if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
        for s in sec.iter_symbols()
    }
    functions = {
        int(s['st_value']): s.name
        for sec in elf.iter_sections()
        if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
        for s in sec.iter_symbols()
        if s['st_info']['type'] == 'STT_FUNC' and s['st_value']
    }
    plt = elf.get_section_by_name('.plt')
    plt_start, plt_end = int(plt['sh_addr']), int(plt['sh_addr'] + plt['sh_size'])
    segments = [
        (int(seg['p_vaddr']), seg.data())
        for seg in elf.iter_segments()
        if seg['p_type'] == 'PT_LOAD'
    ]

CONTROL = {
    'onHandleEvent',
    'MainFrame_KeyPressed',
    'NetMenu_OnMsgOpen',
    'NetMenu_KeyPressed',
    'NetMenu_ChangeNetState',
    'Network_Rank_Use',
    'Network_Connect',
    'MainFrame_ElementAt',
    'MainFrame_ElementPointXY',
    'MainFrame_setTouchPoint',
    'MenuFrame_SetElementFunc',
    'NetMenu_Render',
    'NetMenu_checkTouchPoint',
}


def run_seq(keys):
    cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.mem_map(0, 0x400000)
    cpu.mem_map(0x60000000, 0x1000)
    cpu.mem_map(0x70000000, 0x100000)
    for vaddr, data in segments:
        cpu.mem_write(vaddr, data)

    def read_word(addr):
        return struct.unpack('<I', cpu.mem_read(addr, 4))[0]

    def got(slot):
        return read_word(0x766B0 + slot)

    visits = []

    def hook(uc, pc, _size, _data):
        name = functions.get(pc)
        if name in CONTROL:
            visits.append(name)
        elif name or plt_start <= pc < plt_end:
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    cpu.hook_add(UC_HOOK_CODE, hook)

    def call(name, *args):
        cpu.reg_write(UC_ARM_REG_SP, 0x700FF000)
        cpu.reg_write(UC_ARM_REG_LR, 0x60000000)
        for reg, arg in zip(
            [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], args
        ):
            cpu.reg_write(reg, arg & 0xFFFFFFFF)
        cpu.emu_start(symbols[name], 0x60000000, count=100000)

    def state():
        return {
            'page': cpu.mem_read(got(0x8DC), 1)[0],
            'sel': cpu.mem_read(symbols['_iNetworkSel'], 1)[0],
            'tPointX': struct.unpack('<i', cpu.mem_read(symbols['_tPointX'], 4))[0],
            'keyCb': hex(read_word(symbols['nBASE_KeyPressed'])),
        }

    cpu.mem_write(symbols['_bInGame'], b'\x00')
    cpu.mem_write(symbols['_isMustRankRead'], b'\x00')
    cpu.mem_write(symbols['_tPointX'], struct.pack('<i', -1))
    cpu.mem_write(symbols['_tPointY'], struct.pack('<i', -1))
    call('NetMenu_OnMsgOpen', 0)
    steps = [state()]
    for key, repeat in keys:
        call('onHandleEvent', 2, key, repeat)
        steps.append(state())
    return {'steps': steps, 'visits': visits}


print(json.dumps({
    'two_enter': run_seq([(-5, 0), (-5, 0), (-5, 0)]),
    'two_enter_repeat': run_seq([(-5, 0), (-5, 1)]),
    'two_digit5': run_seq([(0x35, 0), (0x35, 0)]),
    'enter_right_enter_no': run_seq([(-5, 0), (-4, 0), (-5, 0)]),
}))
