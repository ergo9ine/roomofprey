"""Execute the Pack-1 ranking connect path in Unicorn ARM32 and inspect the shipped bridge."""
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

from capstone import Cs, CS_ARCH_ARM64, CS_MODE_ARM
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

APK_PATH = next(
    (p / 'roomofprey1_64bit_v6.apk' for p in [ROOT, *ROOT.parents] if (p / 'roomofprey1_64bit_v6.apk').exists()),
    ROOT / 'roomofprey1_64bit_v6.apk',
)

with zipfile.ZipFile(APK_PATH) as apk:
    guest_bytes = apk.read('assets/guest/libroomofprey1.arm32')
    bridge_bytes = apk.read('lib/arm64-v8a/libmidas_bridge.so')

guest_elf = ELFFile(io.BytesIO(guest_bytes))
symtab = guest_elf.get_section_by_name('.symtab')
dynsym = guest_elf.get_section_by_name('.dynsym')
symbols = {s.name: int(s['st_value']) for s in symtab.iter_symbols() if s.name}
functions = {
    int(s['st_value']): s.name
    for s in symtab.iter_symbols()
    if s['st_info']['type'] == 'STT_FUNC' and s['st_value']
}
plt = guest_elf.get_section_by_name('.plt')
plt_start, plt_end = int(plt['sh_addr']), int(plt['sh_addr'] + plt['sh_size'])
segments = [
    (int(seg['p_vaddr']), seg.data())
    for seg in guest_elf.iter_segments()
    if seg['p_type'] == 'PT_LOAD'
]
plt_relocs = []
rel_plt = guest_elf.get_section_by_name('.rel.plt')
if rel_plt is not None:
    for rel in rel_plt.iter_relocations():
        sym = dynsym.get_symbol(rel['r_info_sym'])
        target = int(sym['st_value'])
        plt_relocs.append((int(rel['r_offset']), target if target else 0x60000100))

bridge_elf = ELFFile(io.BytesIO(bridge_bytes))
bridge_segments = [
    (int(seg['p_vaddr']), seg.data())
    for seg in bridge_elf.iter_segments()
    if seg['p_type'] == 'PT_LOAD'
]


def read_bridge(va, size):
    for base, data in bridge_segments:
        if base <= va < base + len(data):
            return data[va - base : va - base + size]
    raise ValueError(f'bridge vaddr {hex(va)} unmapped')


md64 = Cs(CS_ARCH_ARM64, CS_MODE_ARM)
bridge_fallback = [
    f'{ins.mnemonic} {ins.op_str}'.strip()
    for ins in md64.disasm(read_bridge(0x1B8774, 8), 0x1B8774)
]

EXECUTE = {
    'MenuFrame_select',
    'NetMenu_OnMsgOpen',
    'NetMenu_KeyPressed',
    'NetMenu_Render',
    'NetMenu_ChangeNetState',
    'NetMenu_checkTouchPoint',
    'Network_RankMenuEnter',
    'Network_Rank_Use',
    'Network_Connect',
    'Network_CheckConnTime',
    'Network_netConnectCB',
    'Network_Error',
    'Network_Close',
    'MX_netConnect',
    'MX_smartConnect',
    '_midas_funcLibConnect',
    '_midas_funcLibConnectTimerCB',
    'MC_netConnect',
    'MainFrame_ElementAt',
    'MainFrame_setTouchPoint',
    'MainFrame_initTouchPoint',
    'MainFrame_isTouchState',
    'MainFrame_checkPointCancel',
    'MainFrame_checkPointSelectTwo',
    'MainFrame_isPointInZone',
}

sym_by_addr = {}
for s in symtab.iter_symbols():
    if s.name and s['st_value']:
        sym_by_addr.setdefault(int(s['st_value']), []).append(s.name)
rel_dyn = guest_elf.get_section_by_name('.rel.dyn')
rel_dyn_types = (
    {int(r['r_offset']): int(r['r_info_type']) for r in rel_dyn.iter_relocations()}
    if rel_dyn is not None
    else {}
)


def read_guest_u32(va):
    for base, data in segments:
        if base <= va < base + len(data):
            return struct.unpack('<I', data[va - base : va - base + 4])[0]
    raise ValueError(f'guest vaddr {hex(va)} unmapped')


got_769e8_target = read_guest_u32(0x769E8)
got_769e8 = {
    'slot': hex(0x769E8),
    'target': hex(got_769e8_target),
    'relocType': rel_dyn_types.get(0x769E8),
    'symbols': sym_by_addr.get(got_769e8_target, []),
    'connectInfo': hex(symbols['connectInfo']),
    'netConTime': hex(symbols['_iNetConTime']),
}


def run_trace(surface_failure=False, init_timeout=False):
    cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.mem_map(0, 0x400000)
    cpu.mem_map(0x60000000, 0x1000)
    cpu.mem_map(0x70000000, 0x100000)
    cpu.mem_write(0x60000100, struct.pack('<2I', 0xE3A00000, 0xE12FFF1E))
    for vaddr, data in segments:
        cpu.mem_write(vaddr, data)
    for offset, target in plt_relocs:
        cpu.mem_write(offset, struct.pack('<I', target))

    def read_u32(addr):
        return struct.unpack('<I', cpu.mem_read(addr, 4))[0]

    def read_i32(addr):
        return struct.unpack('<i', cpu.mem_read(addr, 4))[0]

    def read_i64(addr):
        return struct.unpack('<q', cpu.mem_read(addr, 8))[0]

    def got(slot):
        return read_u32(0x766B0 + slot)

    clock_ms = [1000]
    timers = []
    visits = []
    mc_net_connect_returns = []

    def hook(uc, pc, _size, _data):
        if pc == 0x2DA0C:
            # Right after bl MC_netConnect at 0x2da08 inside _midas_funcLibConnectTimerCB.
            mc_net_connect_returns.append(
                struct.unpack('<i', struct.pack('<I', uc.reg_read(UC_ARM_REG_R0)))[0]
            )
        name = functions.get(pc)
        if name in EXECUTE:
            visits.append(name)
            return
        if name == 'MC_knlCurrentTime':
            lo = clock_ms[0] & 0xFFFFFFFF
            hi = (clock_ms[0] >> 32) & 0xFFFFFFFF
            uc.reg_write(UC_ARM_REG_R0, lo)
            uc.reg_write(UC_ARM_REG_R1, hi)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == 'MC_knlDefTimer':
            timer_ptr = uc.reg_read(UC_ARM_REG_R0)
            timer_cb = uc.reg_read(UC_ARM_REG_R1)
            uc.mem_write(timer_ptr, struct.pack('<I', timer_cb))
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == 'MC_knlSetTimer':
            timer_ptr = uc.reg_read(UC_ARM_REG_R0)
            delay_lo = uc.reg_read(UC_ARM_REG_R2)
            timers.append({
                'timer': hex(timer_ptr),
                'cb': hex(read_u32(timer_ptr)),
                'delayMs': delay_lo,
                'registeredAt': clock_ms[0],
            })
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if pc == 0x68374:
            # Network manager singleton pointer in scratch memory (connection state at +0x53c == 0).
            uc.reg_write(UC_ARM_REG_R0, 0x70080000)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == '_ZN14AndroidService18isNetworkAvailableEv':
            # Shipped AArch64 bridge 0x1b8774 writes wzr (0) to return slot [x27].
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if plt_start <= pc < plt_end:
            return
        if name:
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    cpu.hook_add(UC_HOOK_CODE, hook)

    def call_addr(addr, *args):
        cpu.reg_write(UC_ARM_REG_SP, 0x700FF000)
        cpu.reg_write(UC_ARM_REG_LR, 0x60000000)
        for reg, arg in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], args):
            cpu.reg_write(reg, arg & 0xFFFFFFFF)
        cpu.emu_start(addr, 0x60000000, count=200000)
        if cpu.reg_read(UC_ARM_REG_PC) != 0x60000000:
            raise RuntimeError(f'call {hex(addr)} exceeded instruction limit')
        return struct.unpack('<i', struct.pack('<I', cpu.reg_read(UC_ARM_REG_R0)))[0]

    def call(name, *args):
        return call_addr(symbols[name], *args)

    def snap():
        return {
            'netState': cpu.mem_read(got(0x8DC), 1)[0],
            'sel': cpu.mem_read(symbols['_iNetworkSel'], 1)[0],
            'progress': read_i32(got(0x930)),
            'connecting': cpu.mem_read(symbols['_bNetConnecting'], 1)[0],
            'netType': cpu.mem_read(symbols['_iNetworkType'], 1)[0],
            'netConTime': read_i64(symbols['_iNetConTime']),
        }

    for slot in [0x3DC, 0x7C0]:
        cpu.mem_write(got(slot) + 0x44, struct.pack('<4I', 240, 400, 120, 200))
    cpu.mem_write(symbols['_bInGame'], b'\x00')
    cpu.mem_write(symbols['_isMustRankRead'], b'\x01')
    cpu.mem_write(symbols['_iNetConTime'], struct.pack('<q', -1))
    cpu.mem_write(symbols['_tPointX'], struct.pack('<i', -1))
    cpu.mem_write(symbols['_tPointY'], struct.pack('<i', -1))

    call('MenuFrame_select', 3)
    after_open = snap()
    call('NetMenu_Render')
    after_local_read = snap()
    call('NetMenu_KeyPressed', -5)
    after_record_ok = snap()
    call('NetMenu_KeyPressed', -5)
    if init_timeout:
        cpu.mem_write(symbols['_iNetConTime'], struct.pack('<q', clock_ms[0]))
    after_yes = snap()
    net_socket_time_after_yes = read_i64(symbols['netSocket'])
    connect_info_time_after_yes = read_i64(symbols['connectInfo'])
    registered_cb = hex(read_u32(symbols['_midas_internalLibConnCB']))

    # 50 ms frame: first connecting Render advances _iNetCount 0 -> 2.
    clock_ms[0] = 1050
    call('NetMenu_Render')
    after_render1 = snap()

    # 100 ms connect timer callback.
    clock_ms[0] = 1100
    call('_midas_funcLibConnectTimerCB')
    if surface_failure and mc_net_connect_returns[-1] < 0:
        cb_addr = read_u32(symbols['_midas_internalLibConnCB'])
        cb_param = read_u32(symbols['_midas_internalLibConnCBParam'])
        call_addr(cb_addr, mc_net_connect_returns[-1], cb_param)
    after_timer_cb = snap()

    timeout_checks = {}
    for dt in (60000, 60001, 86400000):
        clock_ms[0] = 1000 + dt
        call('Network_CheckConnTime')
        timeout_checks[str(dt)] = snap()

    return {
        'afterOpen': after_open,
        'afterLocalRead': after_local_read,
        'afterRecordOk': after_record_ok,
        'afterYes': after_yes,
        'netSocketTimeAfterYes': net_socket_time_after_yes,
        'connectInfoTimeAfterYes': connect_info_time_after_yes,
        'registeredCb': registered_cb,
        'timers': timers,
        'mcNetConnectReturns': mc_net_connect_returns,
        'afterRender1': after_render1,
        'afterTimerCb': after_timer_cb,
        'timeoutChecks': timeout_checks,
        'visits': visits,
    }


def run_touch_timing():
    cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.mem_map(0, 0x400000)
    cpu.mem_map(0x60000000, 0x1000)
    cpu.mem_map(0x70000000, 0x100000)
    cpu.mem_write(0x60000100, struct.pack('<2I', 0xE3A00000, 0xE12FFF1E))
    for vaddr, data in segments:
        cpu.mem_write(vaddr, data)
    for offset, target in plt_relocs:
        cpu.mem_write(offset, struct.pack('<I', target))

    def read_u32(addr):
        return struct.unpack('<I', cpu.mem_read(addr, 4))[0]

    def read_i32(addr):
        return struct.unpack('<i', cpu.mem_read(addr, 4))[0]

    def read_i64(addr):
        return struct.unpack('<q', cpu.mem_read(addr, 8))[0]

    def got(slot):
        return read_u32(0x766B0 + slot)

    clock_ms = [4900]
    render_draw_advance_ms = [0]
    timers = []
    admissions = []
    mc_net_connect_returns = []

    def hook(uc, pc, _size, _data):
        if pc == 0x58BF4 and render_draw_advance_ms[0]:
            # NetMenu_Render page-3 draw entry AFTER NetMenu_checkTouchPoint ->
            # Network_Rank_Use -> Network_Connect -> _midas_funcLibConnect armed the timer.
            clock_ms[0] += render_draw_advance_ms[0]
            render_draw_advance_ms[0] = 0
        if pc == 0x2DA0C:
            mc_net_connect_returns.append(
                struct.unpack('<i', struct.pack('<I', uc.reg_read(UC_ARM_REG_R0)))[0]
            )
        if pc == 0x690B8:
            uc.reg_write(UC_ARM_REG_R0, clock_ms[0] & 0xFFFFFFFF)
            uc.reg_write(UC_ARM_REG_R1, clock_ms[0] >> 32)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if pc == 0x68460:
            admissions.append(uc.reg_read(UC_ARM_REG_R2))
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        name = functions.get(pc)
        if name in EXECUTE or name == '_ZN18MIDASKernelManager9timerLoopEv':
            return
        if name == 'MC_knlCurrentTime':
            uc.reg_write(UC_ARM_REG_R0, clock_ms[0] & 0xFFFFFFFF)
            uc.reg_write(UC_ARM_REG_R1, clock_ms[0] >> 32)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == 'MC_knlDefTimer':
            timer_ptr = uc.reg_read(UC_ARM_REG_R0)
            timer_cb = uc.reg_read(UC_ARM_REG_R1)
            uc.mem_write(timer_ptr, struct.pack('<I', timer_cb))
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == 'MC_knlSetTimer':
            timer_ptr = uc.reg_read(UC_ARM_REG_R0)
            delay_lo = uc.reg_read(UC_ARM_REG_R2)
            timers.append({
                'timer': hex(timer_ptr),
                'cb': hex(read_u32(timer_ptr)),
                'delayMs': delay_lo,
                'registeredAt': clock_ms[0],
                'deadline': clock_ms[0] + delay_lo,
            })
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if pc == 0x68374:
            uc.reg_write(UC_ARM_REG_R0, 0x70080000)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if name == '_ZN14AndroidService18isNetworkAvailableEv':
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
            return
        if plt_start <= pc < plt_end:
            return
        if name:
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    cpu.hook_add(UC_HOOK_CODE, hook)

    def call_addr(addr, *args):
        cpu.reg_write(UC_ARM_REG_SP, 0x700FF000)
        cpu.reg_write(UC_ARM_REG_LR, 0x60000000)
        for reg, arg in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], args):
            cpu.reg_write(reg, arg & 0xFFFFFFFF)
        cpu.emu_start(addr, 0x60000000, count=200000)
        if cpu.reg_read(UC_ARM_REG_PC) != 0x60000000:
            raise RuntimeError(f'call {hex(addr)} exceeded instruction limit')
        return struct.unpack('<i', struct.pack('<I', cpu.reg_read(UC_ARM_REG_R0)))[0]

    def call(name, *args):
        return call_addr(symbols[name], *args)

    def snap():
        return {
            'netState': cpu.mem_read(got(0x8DC), 1)[0],
            'sel': cpu.mem_read(symbols['_iNetworkSel'], 1)[0],
            'progress': read_i32(got(0x930)),
            'connecting': cpu.mem_read(symbols['_bNetConnecting'], 1)[0],
            'netSocketTime': read_i64(symbols['netSocket']),
        }

    for slot in [0x3DC, 0x7C0]:
        cpu.mem_write(got(slot) + 0x44, struct.pack('<4I', 240, 400, 120, 200))
    cpu.mem_write(symbols['_bInGame'], b'\x00')
    cpu.mem_write(symbols['_isMustRankRead'], b'\x00')
    cpu.mem_write(symbols['_iNetConTime'], struct.pack('<q', -1))
    cpu.mem_write(symbols['_tPointX'], struct.pack('<i', -1))
    cpu.mem_write(symbols['_tPointY'], struct.pack('<i', -1))

    call('MenuFrame_select', 3)
    call('NetMenu_KeyPressed', -5)  # page 0 -> consent page 1 (sel 0 = Yes)

    # Touch arrives at t=4970: latches point only; no timer armed before Render.
    clock_ms[0] = 4970
    call('MainFrame_setTouchPoint', 90, 238)
    after_latch = {'state': snap(), 'timerCount': len(timers)}

    # Admitted Render starts at t=5000 and spends 100 ms drawing page 3 (finishes at t=5100).
    clock_ms[0] = 5000
    render_draw_advance_ms[0] = 100
    call('NetMenu_Render')
    after_touch_render = {'clockAfterRender': clock_ms[0], 'state': snap(), 'timers': list(timers)}

    # Verify MIDASKernelManager::timerLoop admission against the registered deadline (5100).
    manager, ktimer = 0x200000, 0x201000
    deadline = timers[-1]['deadline']
    cpu.mem_write(manager + 0x10, struct.pack('<I', ktimer + 8))
    cpu.mem_write(ktimer + 0x18, b'\x01')
    timer_loop_admissions = {}
    for probe_now in (5090, 5091, 5100):
        cpu.mem_write(ktimer, struct.pack('<I', deadline))
        clock_ms[0] = probe_now
        before = len(admissions)
        call('_ZN18MIDASKernelManager9timerLoopEv', manager)
        timer_loop_admissions[str(probe_now)] = len(admissions) != before

    # Approved ROP1-B118 callback due at t=5100 surfaces -1 -> Network_Error -> page 2.
    clock_ms[0] = 5100
    call('_midas_funcLibConnectTimerCB')
    if mc_net_connect_returns[-1] < 0:
        cb_addr = read_u32(symbols['_midas_internalLibConnCB'])
        cb_param = read_u32(symbols['_midas_internalLibConnCBParam'])
        call_addr(cb_addr, mc_net_connect_returns[-1], cb_param)
    after_due_cb_at_5100 = snap()

    return {
        'afterLatch': after_latch,
        'afterTouchRender': after_touch_render,
        'timerLoopAdmissions': timer_loop_admissions,
        'afterDueCbAt5100': after_due_cb_at_5100,
    }


print(
    json.dumps(
        {
            'bridgeFallbackAt1b8774': bridge_fallback,
            'got769e8': got_769e8,
            'symbols': {
                name: hex(symbols[name])
                for name in [
                    'MenuFrame_select',
                    'NetMenu_OnMsgOpen',
                    'NetMenu_KeyPressed',
                    'NetMenu_Render',
                    'NetMenu_ChangeNetState',
                    'NetMenu_checkTouchPoint',
                    'Network_Rank_Use',
                    'Network_Connect',
                    'Network_CheckConnTime',
                    'Network_netConnectCB',
                    'Network_Error',
                    'Network_Close',
                    '_midas_funcLibConnect',
                    '_midas_funcLibConnectTimerCB',
                    'MC_netConnect',
                    '_ZN14AndroidService18isNetworkAvailableEv',
                    'netSocket',
                    'connectInfo',
                    '_iNetConTime',
                ]
            },
            'apkBug': run_trace(surface_failure=False, init_timeout=False),
            'repairedCallback': run_trace(surface_failure=True, init_timeout=True),
            'repairedTimeoutOnly': run_trace(surface_failure=False, init_timeout=True),
            'touchTiming': run_touch_timing(),
        }
    )
)
