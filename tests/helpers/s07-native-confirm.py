import json
import os
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / '.analysis/native-audit/deps'), str(ROOT / '.analysis/rop1/unicorn-runtime')]
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
import pathlib as _uc_pathlib, sys as _uc_sys
_uc_audit = str(_uc_pathlib.Path(__file__).resolve().parents[2] / 'tools' / 'rop-audit')
if _uc_audit not in _uc_sys.path:
    _uc_sys.path.insert(0, _uc_audit)
from uc_session import UcSession
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC

# Same checkout binary/runtime convention as s07-native-resume.py and the
# run-native-elf launcher. Resolve relative to this file, never the caller cwd.
binary = Path(os.environ['ROOMOFPREY_NATIVE_BIN']) if os.environ.get('ROOMOFPREY_NATIVE_BIN') else ROOT / '.analysis/rop4/native/libroomofprey1.arm32'
uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
uc.mem_map(0, 0x400000)
uc.mem_map(0x60000000, 0x1000)
uc.mem_map(0x70000000, 0x100000)
with binary.open('rb') as f:
    elf = ELFFile(f)
    symbols = {s.name: int(s['st_value']) for sec in elf.iter_sections()
               if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()}
    for seg in elf.iter_segments():
        if seg['p_type'] == 'PT_LOAD':
            uc.mem_write(int(seg['p_vaddr']), seg.data())

def byte(name, value):
    uc.mem_write(symbols[name], bytes([value & 255]))

def word(name):
    return struct.unpack('<I', uc.mem_read(symbols[name], 4))[0]

deletes = []
def hook(cpu, pc, size, user):
    if pc == 0x60000000:
        cpu.emu_stop()
    elif pc == symbols['UM_FileDelete']:
        deletes.append(pc)
        cpu.reg_write(UC_ARM_REG_R0, 0)
        cpu.reg_write(UC_ARM_REG_PC, cpu.reg_read(UC_ARM_REG_LR))

uc.hook_add(UC_HOOK_CODE, hook)
def call(name, *args):
    uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    for reg, arg in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], args):
        uc.reg_write(reg, arg & 0xffffffff)
    uc.emu_start(symbols[name], 0x60000000, count=20000)
    if uc.reg_read(UC_ARM_REG_PC) != 0x60000000:
        raise RuntimeError('Native instruction limit: ' + name)

# NewGameSub_SetElementFunc0x595c4..0x595dc selects NO with a checkpoint.
# setTouchPoint0x4df0c only latches; KeyPressed0x5a174..0x5a1c0 reads the
# still-current selection, so NO returns to NewGame without FileDelete.
byte('_isFileExist', 1)
byte('_iMaxSel', 1)
byte('_mapToLoad', -1)
call('NewGameSub_SetElementFunc')
initial = uc.mem_read(symbols['_iSubSel'], 1)[0]
call('MainFrame_setTouchPoint', 90, 260)
point = {'selection': uc.mem_read(symbols['_iSubSel'], 1)[0], 'x': word('_tPointX'), 'y': word('_tPointY')}
call('NewGameSub_KeyPressed', -5)
print(json.dumps({'initial': initial, 'point': point, 'render': word('nBASE_Render'),
                  'newGameRender': symbols['NewGame_Render'], 'deletes': deletes, 'xAfterKey': word('_tPointX')}))
