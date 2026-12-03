"""Execute the APK's title-return control paths; record audio/draw/flush calls."""
import io
import json
import struct
import sys
import zipfile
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
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC

# Use the checked-in APK, independent of the caller's cwd and PYTHONPATH.
with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    binary = apk.read('assets/guest/libroomofprey1.arm32')
elf = ELFFile(io.BytesIO(binary))
symbols = {s.name: int(s['st_value']) for sec in elf.iter_sections()
           if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()}
functions = {int(s['st_value']): s.name for sec in elf.iter_sections()
             if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()
             if s['st_info']['type'] == 'STT_FUNC' and s['st_value']}
CONTROL = {'timerCB', 'MainFrame_Render', 'MainFrame_ElementAt',
           'HelpMenu_Render', 'HelpMenu_checkTouchPoint', 'HelpMenu_KeyPressed',
           'HelpMenu_getTitleBarX', 'HelpMenu_getTitleBarY',
           'NetMenu_Render', 'NetMenu_checkTouchPoint', 'NetMenu_KeyPressed',
           'MainFrame_setTouchPoint', 'MainFrame_isTouchState', 'MainFrame_initTouchPoint',
           'MainFrame_checkPointCancel', 'MainFrame_isPointInZone', 'MainFrame_checkPointSelectTwo',
           'MenuFrame_SetElementFunc', 'MainFrame_HideNotify', 'MainFrame_ShowNotify',
           'NetMenu_HideNotify', 'NetMenu_ShowNotify'}

def trace(owner, route, page=1, resume=False):
    cpu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.mem_map(0, 0x400000)
    cpu.mem_map(0x60000000, 0x1000)
    cpu.mem_map(0x70000000, 0x100000)
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            cpu.mem_write(int(segment['p_vaddr']), segment.data())

    def word(name, value):
        cpu.mem_write(symbols[name], struct.pack('<I', value & 0xffffffff))

    def byte(name, value):
        cpu.mem_write(symbols[name], bytes([value & 255]))

    def got(slot):
        return struct.unpack('<I', cpu.mem_read(0x766b0 + slot, 4))[0]

    events = []

    def hook(uc, pc, size, data):
        name = functions.get(pc)
        if name and name not in CONTROL:
            # Stub only dependencies outside the selected control paths. In
            # particular, execute the touch, key, install and timer instructions;
            # observe SM calls at entry without emulating the media backend.
            if name == 'SM_loadBgSoundClip':
                events.append(['load', uc.reg_read(UC_ARM_REG_R0)])
            elif name == 'SM_PlayBg':
                events.append(['play', uc.reg_read(UC_ARM_REG_R0)])
            elif name == 'GMenuFrame_drawNote':
                events.append(['draw', owner, uc.reg_read(UC_ARM_REG_R0)])
            elif name == 'MenuFrame_Render':
                events.append(['draw', 'main'])
            elif pc == 0x2b808:
                events.append(['flush'])
            elif name == 'CheckPlayBGM':
                events.append(['audio-service'])
            uc.reg_write(UC_ARM_REG_R0, 0)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    cpu.hook_add(UC_HOOK_CODE, hook)

    def call(name, *args):
        cpu.reg_write(UC_ARM_REG_SP, 0x700ff000)
        cpu.reg_write(UC_ARM_REG_LR, 0x60000000)
        for reg, arg in zip([UC_ARM_REG_R0, UC_ARM_REG_R1], args):
            cpu.reg_write(reg, arg & 0xffffffff)
        cpu.emu_start(symbols[name], 0x60000000, count=100000)
        if cpu.reg_read(UC_ARM_REG_PC) != 0x60000000:
            raise RuntimeError(f'{owner}/{route}: {name} exceeded the instruction limit')

    byte('_bInGame', 0)
    byte('_iNetworkSel', 1)
    # NetMenu_Render 0x5882c and NetMenu_KeyPressed 0x593ac read the
    # state byte through GOT+0x8dc. State1 is the consent question.
    cpu.mem_write(got(0x8dc), bytes([page]))
    word('nBASE_Render', symbols['HelpMenu_Render' if owner == 'help' else 'NetMenu_Render'])
    word('nBASE_KeyPressed', symbols['HelpMenu_KeyPressed' if owner == 'help' else 'NetMenu_KeyPressed'])
    word('_tPointX', -1)
    word('_tPointY', -1)
    # MainFrame_checkPointCancel 0x4dcb0/4 and Help/NetMenu_Render use
    # the logical display rectangle, not a browser viewport.
    for slot in [0x3dc, 0x7c0]:
        cpu.mem_write(got(slot) + 0x44, struct.pack('<4I', 240, 400, 120, 200))
    if not route.startswith('key') and route != 'idle':
        call('MainFrame_setTouchPoint', *((150, 227) if route == 'touch-no' else (213, 383)))
    if resume:
        # MainFrame_HideNotify 0x4e2bc/ShowNotify 0x4e260 dispatch the
        # retained network callbacks without clearing an already-latched point.
        word('nBASE_HideNotify', symbols['NetMenu_HideNotify'])
        word('nBASE_ShowNotify', symbols['NetMenu_ShowNotify'])
        call('MainFrame_HideNotify')
        call('MainFrame_ShowNotify')
    if route.startswith('key'):
        call('HelpMenu_KeyPressed' if owner == 'help' else 'NetMenu_KeyPressed',
             -5 if route == 'key-no' else -16)
    call('timerCB')
    return {'owner': owner, 'route': route, 'page': page, 'resume': resume, 'events': events}

# HelpMenu_Render 0x4a018 -> KeyPressed 0x4a1b0; NetMenu_Render 0x589d8
# -> KeyPressed 0x594c8; both install MenuFrame at 0x51ee4, whose
# 0x51f24..30 load8/play1 precede the retiring draw and timerCB's
# flush 0x568c4. The unrelated resume service remains AFTER flush (0x568c8).
if '--resume' in sys.argv:
    print(json.dumps([trace('ranking', route, page=page, resume=True)
                      for page in [1, 2]
                      for route in ['key-cancel', 'key-no', 'touch-cancel', 'touch-no', 'idle']]))
else:
    print(json.dumps([trace(owner, route) for owner, routes in [
        ('help', ['key-cancel', 'touch-cancel']),
        ('ranking', ['key-cancel', 'key-no', 'touch-cancel', 'touch-no']),
    ] for route in routes]))
