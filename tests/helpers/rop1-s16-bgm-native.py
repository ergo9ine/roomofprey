"""Execute pack-1 sound ownership from the original APK, without PYTHONPATH."""
import io
import json
from pathlib import Path
import struct
import sys
import zipfile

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


class Guest:
    def __init__(self):
        with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
            self.elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
        self.uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        self.uc.mem_map(0, 0x110000)
        self.uc.mem_map(0x200000, 0x200000)
        for segment in self.elf.iter_segments():
            if segment['p_type'] == 'PT_LOAD':
                self.uc.mem_write(segment['p_vaddr'], segment.data())
        self.symbols = {s.name: s['st_value'] for s in self.elf.get_section_by_name('.symtab').iter_symbols()}
        self.functions = {s['st_value']: s.name for s in self.elf.get_section_by_name('.symtab').iter_symbols()
                          if s['st_info']['type'] == 'STT_FUNC' and s['st_value']}
        for section in self.elf.iter_sections():
            if section['sh_type'] != 'SHT_REL':
                continue
            syms = self.elf.get_section(section['sh_link'])
            for rel in section.iter_relocations():
                kind, at = rel['r_info_type'], rel['r_offset']
                if kind in (2, 21, 22):
                    value = syms.get_symbol(rel['r_info_sym'])['st_value']
                    if kind == 2:
                        value += self.word(at)
                    self.write_word(at, value)
        self.events = []
        self.allow = {name for name, at in self.symbols.items() if 0x5c2e0 <= at <= 0x5cabc}
        self.allow |= {'releaseMap', 'MiniGame_LoadRes', 'GameFrame_Process', 'MainFrame_ShowNotifySM',
                       'GameOver_OnMsgOpen', 'GameOver_load', 'GameOver_Finalize', 'GameOver_SetElementFunc',
                       'GameOver_setState'}
        self.heap = 0x220000
        self.uc.hook_add(UC_HOOK_CODE, self.hook)
        self.byte('_bBgm', 1) if '_bBgm' in self.symbols else None
        self.byte('_iBgIdx', 2)
        self.byte('_currentBgmClipIdx', 255)

    def word(self, at):
        return struct.unpack('<I', self.uc.mem_read(at, 4))[0]

    def write_word(self, at, value):
        self.uc.mem_write(at, struct.pack('<I', value & 0xffffffff))

    def byte(self, name, value=None):
        at = self.symbols[name]
        if value is not None:
            self.uc.mem_write(at, bytes([value]))
        return self.uc.mem_read(at, 1)[0]

    def ret(self, value=0):
        self.uc.reg_write(UC_ARM_REG_R0, value)
        self.uc.reg_write(UC_ARM_REG_PC, self.uc.reg_read(UC_ARM_REG_LR))

    def hook(self, uc, at, size, _):
        if at == 0x1c890:  # LoadBGMSound 0x5c914 calls memset through the ELF PLT.
            dst, value, count = [uc.reg_read(reg) for reg in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2)]
            uc.mem_write(dst, bytes([value & 255]) * count)
            return self.ret(dst)
        if at not in self.functions:
            return
        name = self.functions[at]
        if name in self.allow:
            return
        args = [uc.reg_read(reg) for reg in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)]
        if name == 'MC_mdaPlay':
            self.events.append(['play', args[0], args[1]])
        elif name in ('MC_mdaStop', 'MC_mdaClipFree'):
            self.events.append([name, args[0]])
        elif name in ('MC_mdaClipCreate', 'MC_knlCalloc', 'MC_knlAlloc'):
            self.heap += 0x1000
            if name == 'MC_mdaClipCreate':
                self.events.append(['load', self.heap])
            return self.ret(self.heap)
        elif name == 'GameFrame_Get':
            return self.ret(0x210000)
        self.ret()

    def call(self, name, *args):
        for reg, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, value)
        self.uc.reg_write(UC_ARM_REG_SP, 0x3ff000)
        self.uc.reg_write(UC_ARM_REG_LR, 0x200000)
        try:
            self.uc.emu_start(self.symbols[name], 0x200000, count=200000)
        except Exception as error:
            raise RuntimeError(f'{name}: PC={self.uc.reg_read(UC_ARM_REG_PC):x}, SP={self.uc.reg_read(UC_ARM_REG_SP):x}, state={self.state()}, events={self.events}') from error
        assert self.uc.reg_read(UC_ARM_REG_PC) == 0x200000, name

    def state(self):
        return dict(index=self.byte('_iBgIdx'), clip=self.word(self.symbols['_pBgmClip']),
                    playing=self.byte('_bBgmPlaying'), backup=self.byte('_currentBgmClipIdx'))


if __name__ == '__main__':
    if sys.argv[1:] == ['corpus']:
        sys.path.insert(0, str(ROOT / 'scripts'))
        from inspect_scripts import read_apk
        maps = {m['id']: m for m in read_apk(ROOT / 'roomofprey1_64bit_v6.apk')['maps']}
        public = {m['id']: m for m in json.loads((ROOT / 'public/assets/maps.json').read_text(encoding='utf-8'))['maps']}
        ids = [1, 2, 17, 20, 105, 106, 107, 110, 117]
        for id in ids:
            assert maps[id]['musicId'] == public[id]['musicId'], id
            for kind in ('conditions', 'functions'):
                assert [c['hex'] for c in maps[id][kind]['chunks']] == [c['hex'] for c in public[id][kind]['chunks']], (id, kind)
        print(json.dumps({'ids': ids, 'header110': maps[110]['musicId'],
                          'final117': maps[117]['functions']['chunks'][0]['hex'][:8]}))
        sys.exit()
    if sys.argv[1:] == ['symbols']:
        g = Guest()
        print(json.dumps({n: hex(a) for n, a in g.symbols.items()
                          if any(k in n.lower() for k in ('bgm', 'bgidx', 'backup', 'malloc'))}))
    else:
        g = Guest()
        # SoundMgr option byte is resolved through PlayBgmSound's GOT literal.
        got = 0x5c6dc + g.word(0x5c750)
        option = g.word(got + g.word(0x5c754))
        g.uc.mem_write(option, b'\x01')
        if sys.argv[1:] in (['gameover'], ['gameover-playing']):
            if sys.argv[1:] == ['gameover-playing']:
                g.call('SM_loadBgSoundClip', 4)
                g.call('SM_PlayBg', 1)
                g.events.clear()
            before = g.state()
            before_loop = g.byte('_isCurrentBgmClipLoop')
            g.call('GameOver_OnMsgOpen', 3)
            g.call('GameOver_load')
            g.call('GameOver_SetElementFunc', 0)
            for _ in range(4):
                g.call('CheckPlayBGM')
            print(json.dumps({'before': before, 'after': g.state(), 'events': g.events,
                              'before_loop': before_loop, 'after_loop': g.byte('_isCurrentBgmClipLoop')}))
            sys.exit()
        elif sys.argv[1:] == ['show']:
            g.byte('_iBgIdx', 7)
            g.allow.add('EventMgr_Render')
            g.call('MainFrame_ShowNotifySM')  # 0x4e228 -> SM_PlayBg(1)
            result = {'reservation': g.state(), 'entry': list(g.events)}
            g.call('EventMgr_Render')  # 0x39690 checks before tickEvent
            result['tail1'] = g.state()
            g.call('CheckPlayBGM')
            result['tail2'] = g.state()
        elif sys.argv[1:] == ['room']:
            # GameFrame_Process 0x3dd94 checks before firstDraw 0x3ddb0.
            g.uc.mem_write(0x210004, b'\x01')
            g.call('GameFrame_Process')
            result = {'reservation': g.state(), 'entry': list(g.events)}
            g.call('CheckPlayBGM')  # timerCB frame tail 0x568c8
            result['tail1'] = g.state()
            g.call('GameFrame_Process')
            result['tail2'] = g.state()
        else:
            g.byte('_iCurMiniIdx', 0)
            g.call('MiniGame_LoadRes')
            result = {'reservation': g.state(), 'entry': list(g.events)}
            g.call('CheckPlayBGM')
            result['tail1'] = g.state()
            g.call('CheckPlayBGM')
            result['tail2'] = g.state()
        result['events'] = g.events
        print(json.dumps(result))
