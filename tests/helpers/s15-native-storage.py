"""Execute the pack-1 storage rules using the original ARM code."""
import io
import json
import re
import struct
import sys
import zipfile
from collections import deque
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

# The APK is in an ordinary checkout. An explicit ELF path also permits an
# independent comparison against an unpacked original, without PYTHONPATH.
if len(sys.argv) > 1:
    guest = Path(sys.argv[1]).read_bytes()
else:
    with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
        guest = apk.read('assets/guest/libroomofprey1.arm32')


class CPU:
    def __init__(self):
        self.uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        self.uc.mem_map(0, 0x400000)
        self.uc.mem_map(0x60000000, 0x1000)
        self.uc.mem_map(0x70000000, 0x100000)
        elf = ELFFile(io.BytesIO(guest))
        self.symbols = {s.name: int(s['st_value']) for sec in elf.iter_sections()
                        if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
                        for s in sec.iter_symbols()}
        for seg in elf.iter_segments():
            if seg['p_type'] == 'PT_LOAD':
                self.uc.mem_write(int(seg['p_vaddr']), seg.data())
        self.stubs = {}
        self.trace = set()
        self.tail = deque(maxlen=16)
        self.uc.hook_add(UC_HOOK_CODE, self.hook)
        # libc memory primitives are platform boundaries, not game rules.
        self.stubs[0x1c890] = self.memset
        self.stubs[0x1c680] = self.memcpy
        self.stubs[0x1c740] = self.strlen
        self.stubs[self.symbols['MC_knlSprintk']] = self.sprintf

    def string(self, address):
        value = bytearray()
        while self.byte(address + len(value)):
            value.append(self.byte(address + len(value)))
        return bytes(value)

    def sprintf(self):
        values = iter([self.reg(2), self.reg(3)] + [self.u32(
            self.uc.reg_read(UC_ARM_REG_SP) + i * 4) for i in range(8)])

        def replace(match):
            value = next(values)
            if match[0].endswith(b's'):
                return self.string(value)
            if value & 0x80000000:
                value -= 0x100000000
            return match[0] % value

        result = re.sub(rb'%[0-9]*[dis]', replace, self.string(self.reg(1)))
        self.uc.mem_write(self.reg(0), result + b'\0')
        return len(result)

    def strlen(self):
        length = 0
        while self.byte(self.reg(0) + length):
            length += 1
        return length

    def reg(self, n):
        return self.uc.reg_read([UC_ARM_REG_R0, UC_ARM_REG_R1,
                                 UC_ARM_REG_R2, UC_ARM_REG_R3][n])

    def memset(self):
        self.uc.mem_write(self.reg(0), bytes([self.reg(1) & 255]) * self.reg(2))
        return self.reg(0)

    def memcpy(self):
        self.uc.mem_write(self.reg(0), bytes(self.uc.mem_read(self.reg(1), self.reg(2))))
        return self.reg(0)

    def hook(self, uc, pc, size, _):
        self.trace.add(pc)
        self.tail.append(pc)
        if pc == 0x60000000:
            uc.emu_stop()
        elif pc in self.stubs:
            result = self.stubs[pc]()
            if result is not None:
                uc.reg_write(UC_ARM_REG_R0, result & 0xffffffff)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    def address(self, name):
        return self.symbols[name] if isinstance(name, str) else name

    def byte(self, name, value=None):
        address = self.address(name)
        if value is not None:
            self.uc.mem_write(address, bytes([value & 255]))
        return self.uc.mem_read(address, 1)[0]

    def u32(self, address, value=None):
        address = self.address(address)
        if value is not None:
            self.uc.mem_write(address, struct.pack('<I', value & 0xffffffff))
        return struct.unpack('<I', self.uc.mem_read(address, 4))[0]

    def call(self, name, *args):
        self.trace.clear()
        self.tail.clear()
        for n, value in enumerate(args):
            self.uc.reg_write([UC_ARM_REG_R0, UC_ARM_REG_R1,
                               UC_ARM_REG_R2, UC_ARM_REG_R3][n], value & 0xffffffff)
        self.uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
        self.uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        try:
            self.uc.emu_start(self.address(name), 0x60000000, count=5000000)
        except Exception as error:
            raise RuntimeError((name, hex(self.uc.reg_read(UC_ARM_REG_PC)),
                                [hex(pc) for pc in self.tail])) from error
        assert self.uc.reg_read(UC_ARM_REG_PC) == 0x60000000, (
            name, hex(self.uc.reg_read(UC_ARM_REG_PC)), [hex(pc) for pc in self.tail])
        return self.reg(0)


def checkpoint_probe():
    cpu = CPU()
    saved = {}

    def save():
        saved['payload'] = bytes(cpu.uc.mem_read(cpu.reg(1), cpu.reg(2)))
        return cpu.reg(2)

    def read():
        cpu.uc.mem_write(cpu.reg(1), saved['payload'])
        return len(saved['payload'])

    cpu.stubs[cpu.symbols['MX_sdSaveData']] = save
    cpu.stubs[cpu.symbols['UM_FileRead']] = read
    cpu.stubs[0x620bc] = lambda: 100000  # MC_knlGetTickCount
    cpu.call('initSwitch')
    cpu.call(0x4a204)  # Item_init: the same reset used by loader6.
    cpu.byte('_mapToLoad', 0)
    cpu.u32('_lPlayTime', 98765)
    # Supply a loaded room's two title strings to the ordinary save serializer.
    map_slot = cpu.u32(0x766b0 + cpu.u32(0x4ef4c))
    cpu.u32(map_slot, 0x210000)
    cpu.u32(0x21000c, 0x211000)
    cpu.u32(0x210010, 0x211020)
    cpu.uc.mem_write(0x211000, b'5\0')
    cpu.uc.mem_write(0x211020, b'room\0')
    cpu.call('GameData_SaveGame')
    preview = cpu.call('NewGameSub_LoadFile')
    cpu.byte('_mapToLoad', -2)
    # With _mapToLoad=-2, SetElementFunc builds the Continue confirmation.
    cpu.call('NewGameSub_SetElementFunc', 0)
    cpu.call('NewGameSub_KeyPressed', -5)
    reserved = 0x4d548 in cpu.trace  # LoadFrame_OnMsgLoad(6)
    read_during_confirm = cpu.symbols['UM_FileRead'] in cpu.trace
    cpu.stubs[cpu.symbols['UM_FileRead']] = lambda: -1106
    cpu.call('initSwitch')
    cpu.call(0x4a204)
    cpu.call('GameData_LoadGame')
    return {'savedBytes': len(saved['payload']), 'preview': preview,
            'reserved': reserved, 'readDuringConfirm': read_during_confirm,
            'mapToLoad': cpu.byte('_mapToLoad'), 'playtime': cpu.u32('_lPlayTime'),
            'readFailureBranch': 0x3be20 in cpu.trace}


def rank_probe():
    cpu = CPU()
    opens = []
    cpu.stubs[cpu.symbols['UM_FileRead']] = lambda: -1106
    cpu.stubs[cpu.symbols['_midas_funcSdReadHeader']] = lambda: 0
    cpu.stubs[cpu.symbols['MC_fsOpen']] = lambda: opens.append('failed-open') or -1
    cpu.stubs[0x620bc] = lambda: cpu.uc.reg_write(UC_ARM_REG_R1, 0) or 100000
    cpu.call('GameFrame_PlaytimePause', 1)
    cpu.call('Network_ReadMyRank')
    before = cpu.byte('_isRankFileExist')
    cpu.u32('_lPlayTime', 100000)
    cpu.u32(cpu.symbols['_lPlayTime'] + 4, 0)
    # Network_AfterHappyEnd 0x573d8 calls the real WriteMyRank/UM_FileWrite/
    # MX_sdSaveData chain. Only storage primitives fail; -1106 is computed
    # by MX_sdSaveData 0x2c37c..0x2c398, not injected as a write result.
    result = cpu.call('Network_AfterHappyEnd')
    records = [cpu.u32(cpu.symbols['_cRankData'] + 4 + 24 * i) for i in range(4)]
    failed_open = {'before': before, 'after': cpu.byte('_isRankFileExist'),
                   'result': result - 0x100000000,
                   'records': [v - 0x100000000 if v & 0x80000000 else v for v in records],
                   'opens': len(opens), 'failureBranch': 0x2c37c in cpu.trace}
    # NetMenu_Render 0x59328 formats record0 through 0x56c98 when the
    # existence flag is true. Retain that actual ARM time formatter.
    cpu.call(0x56c98, 0x220000, 0, records[0], 0)
    failed_open['formattedLatest'] = cpu.string(0x220000).decode('ascii')
    matrix = []
    for existed in (0, 1):
        for code in (-1, -2, -1106, 0, 32):
            cpu.byte('_isRankFileExist', existed)
            cpu.stubs[cpu.symbols['UM_FileWrite']] = lambda code=code: code
            cpu.call('Network_WriteMyRank')
            matrix.append({'before': existed, 'result': code, 'after': cpu.byte('_isRankFileExist')})
    return {'failedOpen': failed_open, 'writeResults': matrix}


if __name__ == '__main__':
    print(json.dumps({'checkpoint': checkpoint_probe(), 'rank': rank_probe()}))
