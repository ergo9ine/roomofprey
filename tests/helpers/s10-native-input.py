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
                              UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC)

# The committed test reads the ordinary checkout APK, never a scratch fixture.
with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    binary = apk.read('assets/guest/libroomofprey1.arm32')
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
    for register, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2), args):
        uc.reg_write(register, value & 0xffffffff)
    uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    uc.emu_start(symbols[name], 0x60000000, count=100000)
    assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, name


# Unrelated leaf-data initialization and platform timer scheduling are bounded
# at their call boundaries. The dispatcher, phase tests, menu initialization,
# callback installation, and both CLR branches execute original instructions.
boundaries = {0x2fa80, 0x4ca14, 0x5b4ac, 0x4bfec, 0x56760}


def hook(machine, pc, size, user):
    if pc in boundaries:
        machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))


uc.hook_add(UC_HOOK_CODE, hook)
got = 0x766b0
select = read32(got + 0x364)
key_owner = read32(got + 0x1c0)
skip = read32(got + 0x92c)
uc.mem_write(skip, b'\0')
uc.mem_write(select + 0x1c, b'\x03\0\x09')
call('EventMgr_OnMsgEvent')
repeats = []
# onHandleEvent 0x56974..0x56990 ignores r2, so repeated event2/CLR is
# delivered. EventMgr_KeyPressed 0x37a2c..0x37a34 opens reference tab1;
# GMenuFrame_KeyPressed 0x3b1e4..0x3b1f4 reinstalls EventMgr without a latch.
for repeat in range(5):
    call('onHandleEvent', 2, -16, repeat)
    owner = read32(key_owner)
    repeats.append({'repeat': repeat,
                    'owner': 'notebook' if owner == symbols['GMenuFrame_KeyPressed']
                    else 'choice' if owner == symbols['EventMgr_KeyPressed']
                    else hex(owner),
                    'phase': uc.mem_read(select + 0x1e, 1)[0]})

closing = []
for phase in (8, 1):
    uc.mem_write(select + 0x1e, bytes([phase]))
    call('EventMgr_OnMsgEvent')
    call('onHandleEvent', 2, -16, 3)
    closing.append({'phase': phase, 'owner': read32(key_owner) == symbols['EventMgr_KeyPressed']})

print(json.dumps({'repeats': repeats, 'closing': closing}))
