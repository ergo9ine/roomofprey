import json
import struct
import sys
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

# Ordinary checkout location used by run-native-elf.mjs. An explicit path is
# useful for checking the original APK independently of the installed copy.
BINARY = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '.analysis/rop4/native/libroomofprey1.arm32'
uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
uc.mem_map(0, 0x400000)
uc.mem_map(0x60000000, 0x1000)
uc.mem_map(0x70000000, 0x100000)
with BINARY.open('rb') as stream:
    elf = ELFFile(stream)
    symbols = {s.name: int(s['st_value']) for section in elf.iter_sections()
               if section['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
               for s in section.iter_symbols()}
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            uc.mem_write(int(segment['p_vaddr']), segment.data())

def write32(address, value):
    uc.mem_write(address, struct.pack('<I', value))

def read32(address):
    return struct.unpack('<I', uc.mem_read(address, 4))[0]

clock = 0
admissions = []
delays = []

def hook(machine, pc, size, user):
    if pc == 0x60000000:
        machine.emu_stop()
        return
    if pc in (0x690b8, 0x620bc):
        machine.reg_write(UC_ARM_REG_R0, clock & 0xffffffff)
        machine.reg_write(UC_ARM_REG_R1, clock >> 32)
    elif pc == 0x60e04:  # MC_knlUnsetTimer: platform boundary
        pass
    elif pc == 0x68460:  # queue the admitted timer, without dispatching it
        admissions.append(machine.reg_read(UC_ARM_REG_R2))
    elif pc == 0x620cc:  # MC_knlSetTimer: record requested delay
        delays.append(machine.reg_read(UC_ARM_REG_R2))
    else:
        return
    machine.reg_write(UC_ARM_REG_PC, machine.reg_read(UC_ARM_REG_LR))

uc.hook_add(UC_HOOK_CODE, hook)

def call(name, argument=0):
    uc.reg_write(UC_ARM_REG_R0, argument)
    uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
    uc.reg_write(UC_ARM_REG_LR, 0x60000000)
    uc.emu_start(symbols[name], 0x60000000, count=10000)
    assert uc.reg_read(UC_ARM_REG_PC) == 0x60000000, name

manager, timer = 0x200000, 0x201000
write32(manager + 0x10, timer + 8)
uc.mem_write(timer + 0x18, b'\x01')
boundary = []
for clock in (1039, 1040, 1041, 1049, 1050, 1100):
    write32(timer, 1050)
    before = len(admissions)
    # MIDASKernelManager::timerLoop 0x690ec: 0x6913c adds 10;
    # 0x69220/0x69224 admits only the strict unsigned greater case.
    call('_ZN18MIDASKernelManager9timerLoopEv', manager)
    boundary.append({'now': clock, 'admitted': len(admissions) != before})

# MyTimer_setTimerAfterPaint 0x56778: delay=max(30, period-(end-start)).
# Resolve the MyTimer state through the GOT slot loaded at 0x56790.
state = read32(0x766b0 + 0xa1c)
after_paint = []
for elapsed in (0, 5, 20, 21, 75):
    uc.mem_write(state, struct.pack('<QQ', 1041, 50))
    clock = 1041 + elapsed
    call('MyTimer_setTimerAfterPaint')
    after_paint.append({'elapsed': elapsed, 'delay': delays[-1]})

print(json.dumps({'boundary': boundary, 'afterPaint': after_paint}))
