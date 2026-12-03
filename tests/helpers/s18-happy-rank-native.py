"""Emulate GameOver_load(kind=2) -> Network_AfterHappyEnd in the pack-1 ARM ELF."""
import io
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_BASES = [ROOT, *ROOT.parents]
_GIT = ROOT / '.git'
if _GIT.is_file():
    _TEXT = _GIT.read_text('utf-8', errors='ignore').strip()
    if _TEXT.startswith('gitdir:'):
        _GITDIR = (ROOT / _TEXT.split(':', 1)[1].strip()).resolve()
        _BASES.extend([_GITDIR, *_GITDIR.parents])
for _BASE in _BASES:
    for _REL in ('.analysis/native-audit/deps', '.analysis/rop1/unicorn-runtime'):
        _DEP = _BASE / _REL
        if _DEP.is_dir() and str(_DEP) not in sys.path:
            sys.path.insert(0, str(_DEP))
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

if len(sys.argv) > 1:
    GUEST = Path(sys.argv[1]).read_bytes()
else:
    with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
        GUEST = apk.read('assets/guest/libroomofprey1.arm32')

_ELF = ELFFile(io.BytesIO(GUEST))
SYMS = {
    s.name: int(s['st_value'])
    for sec in _ELF.iter_sections()
    if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM')
    for s in sec.iter_symbols()
    if s.name
}
PT_LOAD_SEGMENTS = [
    (int(seg['p_vaddr']), seg.data())
    for seg in _ELF.iter_segments()
    if seg['p_type'] == 'PT_LOAD'
]


def run_case(
    *,
    initial_ms,
    read_ms,
    write_ms,
    sprite_ms,
    existing_best,
    inherited_paused,
    corrupt_read=False,
    fail_write=False,
):
    uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    uc.mem_map(0, 0x400000)
    uc.mem_map(0x60000000, 0x1000)
    uc.mem_map(0x70000000, 0x100000)
    syms = SYMS
    for vaddr, data in PT_LOAD_SEGMENTS:
        uc.mem_write(vaddr, data)

    def reg(idx):
        return uc.reg_read([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3][idx])

    def u32(addr, val=None):
        if isinstance(addr, str):
            addr = syms[addr]
        if val is not None:
            uc.mem_write(addr, struct.pack('<I', val & 0xFFFFFFFF))
        return struct.unpack('<I', uc.mem_read(addr, 4))[0]

    def i64(addr, val=None):
        if isinstance(addr, str):
            addr = syms[addr]
        if val is not None:
            uc.mem_write(addr, struct.pack('<q', val))
        return struct.unpack('<q', uc.mem_read(addr, 8))[0]

    stubs = {}
    events = []
    now = [1000]
    disk = {}

    stubs[0x1C890] = lambda: (uc.mem_write(reg(0), bytes([reg(1) & 255]) * reg(2)), reg(0))[1]
    stubs[0x1C680] = lambda: (uc.mem_write(reg(0), bytes(uc.mem_read(reg(1), reg(2)))), reg(0))[1]

    def call(name, *args):
        addr = syms[name] if isinstance(name, str) else name
        for i, val in enumerate(args):
            uc.reg_write(
                [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3][i],
                val & 0xFFFFFFFF,
            )
        uc.reg_write(UC_ARM_REG_SP, 0x700FF000)
        uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        uc.emu_start(addr, 0x60000000, count=2000000)
        return reg(0)

    def hook(emu, pc, _size, _user):
        if pc == 0x60000000:
            emu.emu_stop()
        elif pc in stubs:
            res = stubs[pc]()
            if res is not None:
                emu.reg_write(UC_ARM_REG_R0, res & 0xFFFFFFFF)
            emu.reg_write(UC_ARM_REG_PC, emu.reg_read(UC_ARM_REG_LR))

    uc.hook_add(UC_HOOK_CODE, hook)
    gf_addr = call('GameFrame_Get')

    # Seed existing encrypted 32-byte rf via real UM_Int64ToByte + MX_desEncrypt.
    stubs[syms['MX_sdSaveData']] = lambda: (
        disk.__setitem__('rf', bytes(uc.mem_read(reg(1), reg(2)))) or reg(2)
    )
    if existing_best is not None:
        for slot in range(4):
            u32(syms['_cRankData'] + 4 + 24 * slot, 0xFFFFFFFF)
        u32(syms['_cRankData'] + 4, existing_best)
        call('Network_SortMyRank')
        call('Network_WriteMyRank')

    def current_time():
        events.append({'op': 'clock', 't': now[0]})
        uc.reg_write(UC_ARM_REG_R1, (now[0] >> 32) & 0xFFFFFFFF)
        return now[0] & 0xFFFFFFFF

    def file_read():
        paused = uc.mem_read(gf_addr + 0x30, 1)[0]
        events.append({'op': 'read', 't': now[0], 'paused': paused})
        now[0] += read_ms
        if corrupt_read:
            # MX_sdLoadData 0x2bc48..0x2bc4c returns -1102 on corrupt SD header without writing.
            return -1102
        if 'rf' not in disk:
            return -1106
        uc.mem_write(reg(1), disk['rf'])
        return len(disk['rf'])

    def sd_save():
        paused = uc.mem_read(gf_addr + 0x30, 1)[0]
        events.append({'op': 'write', 't': now[0], 'paused': paused})
        now[0] += write_ms
        if fail_write:
            return -1
        disk['rf'] = bytes(uc.mem_read(reg(1), reg(2)))
        return reg(2)

    def load_sprite():
        paused = uc.mem_read(gf_addr + 0x30, 1)[0]
        events.append({'op': 'sprite', 't': now[0], 'paused': paused})
        now[0] += sprite_ms
        return 1

    stubs[0x620BC] = current_time  # MC_knlCurrentTime PLT
    stubs[syms['UM_FileRead']] = file_read
    stubs[syms['MX_sdSaveData']] = sd_save
    stubs[syms['SS_LoadSprite']] = load_sprite
    stubs[syms['GameOver_Finalize']] = lambda: 0
    stubs[syms['LoadFrame_setLoadWhat']] = lambda: 0

    # DisplayMgr height read at GameOver_load 0x3e6cc..0x3e6e0.
    got_base = (0x3E654 + 8) + u32(0x3E648 + 8 + 0x9C)
    dm_ptr = u32(got_base + u32(0x3E6CC + 8 + 0x3C))
    u32(dm_ptr + 0x50, 240)

    # Clear RAM rank slots to verify GameOver_load actually reads and decodes disk rf.
    for slot in range(4):
        u32(syms['_cRankData'] + 4 + 24 * slot, 0xFFFFFFFF)
    uc.mem_write(syms['_isRankFileExist'], b'\x00')

    call('GameOver_OnMsgOpen', 2)
    events.clear()
    now[0] = 1000
    i64('_lPlayTime', initial_ms)
    i64(gf_addr + 0x28, 1000)
    uc.mem_write(gf_addr + 0x30, bytes([1 if inherited_paused else 0]))

    call('GameOver_load')
    ram_records = [
        struct.unpack('<i', uc.mem_read(syms['_cRankData'] + 4 + 24 * slot, 4))[0]
        for slot in range(4)
    ]

    # Verify persisted rf round-trips through real Network_ReadMyRank (MX_desDecrypt + UM_ByteToInt64).
    for slot in range(4):
        u32(syms['_cRankData'] + 4 + 24 * slot, 0)
    corrupt_read = False
    read_ms = 0
    call('Network_ReadMyRank')
    disk_records = [
        struct.unpack('<i', uc.mem_read(syms['_cRankData'] + 4 + 24 * slot, 4))[0]
        for slot in range(4)
    ]
    return {
        'playtimeMs': i64('_lPlayTime'),
        'paused': uc.mem_read(gf_addr + 0x30, 1)[0],
        'ramRecords': ram_records,
        'diskRecords': disk_records,
        'events': events[:-1],
    }


if __name__ == '__main__':
    print(
        json.dumps(
            {
                'existingRank': run_case(
                    initial_ms=59990,
                    read_ms=25,
                    write_ms=40,
                    sprite_ms=200,
                    existing_best=90,
                    inherited_paused=False,
                ),
                'missingRank': run_case(
                    initial_ms=59990,
                    read_ms=25,
                    write_ms=40,
                    sprite_ms=200,
                    existing_best=None,
                    inherited_paused=False,
                ),
                'inheritedPaused': run_case(
                    initial_ms=59990,
                    read_ms=25,
                    write_ms=40,
                    sprite_ms=200,
                    existing_best=90,
                    inherited_paused=True,
                ),
                'corruptRank': run_case(
                    initial_ms=59950,
                    read_ms=10,
                    write_ms=40,
                    sprite_ms=200,
                    existing_best=None,
                    inherited_paused=False,
                    corrupt_read=True,
                ),
                'corruptRankFailedWrite': run_case(
                    initial_ms=59950,
                    read_ms=10,
                    write_ms=40,
                    sprite_ms=200,
                    existing_best=None,
                    inherited_paused=False,
                    corrupt_read=True,
                    fail_write=True,
                ),
            }
        )
    )
