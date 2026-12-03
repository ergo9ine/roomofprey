"""Execute the APK-installed NetMenu lifecycle, without a network backend."""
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
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC

# Locate the checked-in pack-1 APK and dependencies independently of cwd/PYTHONPATH.
with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
symbols = {s.name: int(s['st_value']) for sec in elf.iter_sections()
           if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()}
functions = {int(s['st_value']): s.name for sec in elf.iter_sections()
             if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()
             if s['st_info']['type'] == 'STT_FUNC' and s['st_value']}
plt = elf.get_section_by_name('.plt')
plt_start, plt_end = int(plt['sh_addr']), int(plt['sh_addr'] + plt['sh_size'])
CONTROL = {'NetMenu_OnMsgOpen', 'NetMenu_KeyPressed', 'NetMenu_ChangeNetState',
           'Network_Rank_Use', 'Network_Connect', 'Network_Close', 'Network_Error',
           'NetMenu_HideNotify', 'NetMenu_ShowNotify', 'MainFrame_ElementAt',
           'MainFrame_HideNotify', 'MainFrame_ShowNotify', 'MainFrame_setTouchPoint',
           'MainFrame_initTouchPoint', 'NetMenu_Render', 'NetMenu_checkTouchPoint',
           'MainFrame_isTouchState', 'MainFrame_checkPointCancel',
           'MainFrame_checkPointSelectTwo', 'MainFrame_isPointInZone'}


def trace(in_game=False, touch=None):
    cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.mem_map(0, 0x400000)
    cpu.mem_map(0x60000000, 0x1000)
    cpu.mem_map(0x70000000, 0x100000)
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            cpu.mem_write(int(segment['p_vaddr']), segment.data())

    def read_word(addr):
        return struct.unpack('<I', cpu.mem_read(addr, 4))[0]

    def got(slot):
        return read_word(0x766b0 + slot)

    def byte(name, value):
        cpu.mem_write(symbols[name], bytes([value & 255]))

    visits = []

    def hook(uc, pc, size, data):
        name = functions.get(pc)
        if name in CONTROL:
            visits.append(name)
        elif name or plt_start <= pc < plt_end:
            # Execute menu, network state and callback instructions. Stub only
            # platform/media/drawing dependencies; pending net connect returns 0.
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
    cpu.hook_add(UC_HOOK_CODE, hook)

    def call(name, *args):
        cpu.reg_write(UC_ARM_REG_SP, 0x700ff000)
        cpu.reg_write(UC_ARM_REG_LR, 0x60000000)
        for reg, arg in zip([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3], args):
            cpu.reg_write(reg, arg & 0xffffffff)
        cpu.emu_start(symbols[name], 0x60000000, count=100000)
        if cpu.reg_read(UC_ARM_REG_PC) != 0x60000000:
            raise RuntimeError(f'{name} exceeded the instruction limit')

    def state():
        return {'page': cpu.mem_read(got(0x8dc), 1)[0],
                'sel': cpu.mem_read(symbols['_iNetworkSel'], 1)[0],
                'progress': read_word(got(0x930)),
                'connecting': cpu.mem_read(symbols['_bNetConnecting'], 1)[0]}

    byte('_bInGame', int(in_game))
    byte('_isMustRankRead', 0)
    for slot in [0x3dc, 0x7c0]:
        cpu.mem_write(got(slot) + 0x44, struct.pack('<4I', 240, 400, 120, 200))
    # NetMenu_OnMsgOpen 0x5874c..0x58784 installs the callbacks itself.
    call('NetMenu_OnMsgOpen', 0)
    installed = {kind: read_word(symbols[f'nBASE_{kind}Notify'])
                 for kind in ['Hide', 'Show']}
    call('NetMenu_KeyPressed', -5)
    call('NetMenu_KeyPressed', -5)
    call('NetMenu_Render')
    states = [state()]
    if touch:
        call('MainFrame_setTouchPoint', *touch)
    # 0x587d0..0x587dc -> Network_Error 0x57698 -> retry page2; the
    # actual MainFrame callbacks retain the already delivered touch latch.
    call('MainFrame_HideNotify')
    states.append(state())
    call('MainFrame_ShowNotify')
    states.append(state())
    retained = [read_word(symbols[name]) for name in ['_tPointX', '_tPointY']]
    if touch:
        call('NetMenu_Render')
    else:
        call('NetMenu_KeyPressed', -5)
    states.append(state())
    return {'inGame': in_game, 'touch': touch, 'installed': installed,
            'states': states, 'retained': retained, 'visits': visits}


print(json.dumps([trace(in_game) for in_game in [False, True]] +
                 [trace(False, point) for point in [(90, 227), (150, 227)]]))
