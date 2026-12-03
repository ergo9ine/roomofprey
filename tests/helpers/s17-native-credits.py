"""Execute Pack 1 credits callbacks from the shipped APK, without shell setup."""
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

with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
    elf = ELFFile(io.BytesIO(apk.read('assets/guest/libroomofprey1.arm32')))
    dex = apk.read('classes.dex')
symbols = {s.name: int(s['st_value']) for sec in elf.iter_sections()
           if sec['sh_type'] in ('SHT_SYMTAB', 'SHT_DYNSYM') for s in sec.iter_symbols()}


class Credits:
    def __init__(self):
        self.uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        self.uc.mem_map(0, 0x400000)
        self.uc.mem_map(0x60000000, 0x1000)
        self.uc.mem_map(0x70000000, 0x100000)
        for seg in elf.iter_segments():
            if seg['p_type'] == 'PT_LOAD':
                self.uc.mem_write(int(seg['p_vaddr']), seg.data())
        self.uc.hook_add(UC_HOOK_CODE, self.hook)
        self.callbacks = None
        self.draw_calls = []
        self.stubs = {}

    def word(self, addr):
        return struct.unpack('<I', self.uc.mem_read(addr, 4))[0]

    def write_word(self, addr, value):
        self.uc.mem_write(addr, struct.pack('<I', value & 0xffffffff))

    def stub(self, name, value=0):
        self.stubs[symbols[name]] = value

    def hook(self, uc, pc, size, user):
        if pc == 0x60000000:
            uc.emu_stop()
        elif pc in self.stubs:
            value = self.stubs[pc]
            if callable(value):
                value = value()
            uc.reg_write(UC_ARM_REG_R0, value)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    def call(self, name, *args):
        for reg, value in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2), args):
            self.uc.reg_write(reg, value & 0xffffffff)
        self.uc.reg_write(UC_ARM_REG_SP, 0x700ff000)
        self.uc.reg_write(UC_ARM_REG_LR, 0x60000000)
        self.uc.emu_start(symbols[name], 0x60000000, count=100000)
        assert self.uc.reg_read(UC_ARM_REG_PC) == 0x60000000, name


def key_trace(code, repeat):
    c = Credits()
    # GameOver_SetElementFunc 0x3e57c installs the real credits key owner.
    c.call('GameOver_SetElementFunc', 1)
    # StepLoad's heap/text/audio dependencies are IO stubs; the allocation,
    # y/step/counter initialization and every key/draw instruction are ARM.
    c.stubs[0x64ff8] = 0x200000  # StepLoad allocation at 0x3e1d8.
    c.stubs[0x5dcc0] = 0  # Linked text group load.
    c.stubs[0x5dc44] = 0x210000  # Linked text lookup.
    c.stub('HF_GetLineCount', 55)
    c.stub('SM_loadBgSoundClip')
    c.stub('SM_PlayBg')
    resource = c.word(0x766b0 + 0x7c0)
    for offset, value in ((0x44, 240), (0x48, 400), (0x4c, 120), (0x50, 200)):
        c.write_word(resource + offset, value)
    c.call('GameOver_StepLoad')
    for addr in (0x34674, 0x4782c, 0x48570, 0x32b0c):
        c.stubs[addr] = 0  # Drawing IO only; state arithmetic executes unchanged.
    rows = []
    for index in range(12):
        # onHandleEvent 0x56974..90 -> MainFrame_KeyPressed 0x4d924.
        c.call('onHandleEvent', 2, code, repeat)
        c.call('GameOver_StepDraw')
        rows.append({'y': struct.unpack('<i', c.uc.mem_read(0x200000, 4))[0],
                     'step': c.uc.mem_read(0x200006, 1)[0],
                     'counter': struct.unpack('<h', c.uc.mem_read(0x200008, 2))[0],
                     'phase': c.uc.mem_read(0x20000c, 1)[0]})
    return rows


def verify_android_release():
    # classes.dex AudioBridge.stopMusic 0x3bf1c units b/e stops then releases;
    # releaseMusicPlayer 0x3c4c8 units7/8 clears musicPlayer;
    # resumeMusic 0x3be9c units0/2/10/11 returns -1 for a null player.
    def units(addr, start, count):
        return list(struct.unpack_from('<' + 'H' * count, dex, addr + 16 + start * 2))
    assert units(0x3bf1c, 0xb, 6) == [0x106e, 0x27, 0, 0x71, 0x96, 0]
    assert units(0x3c4c8, 7, 3) == [0x12, 0x69, 0x17]
    assert units(0x3be9c, 0, 4) == [0x62, 0x17, 0x38, 0xe]
    assert units(0x3be9c, 0x10, 2) == [0xf312, 0x30f]
    # playMusic code_off0x3bbd4: a null player branches to unit2c, which
    # releases, constructs a new MediaPlayer, prepares it, then starts it.
    assert units(0x3bbd4, 0x10, 5) == [0x162, 0x17, 0x212, 0x138, 0x19]
    assert units(0x3bbd4, 0x2c, 8) == [0x71, 0x96, 0, 0x322, 0x18, 0x1070, 0x1d, 3]
    assert units(0x3bbd4, 0x50, 6) == [0x106e, 0x20, 3, 0x106e, 0x26, 3]
    return True


def audio_trace():
    c = Credits()
    # Execute the real installer and both notification dispatchers. In
    # particular, do not mistake the Null owner Hide for the whole Hide.
    c.call('GameOver_SetElementFunc', 1)
    callbacks = {name: c.word(symbols[name]) for name in ('nBASE_HideNotify', 'nBASE_ShowNotify')}
    clip = 0x220000
    c.write_word(symbols['_pBgmClip'], clip)
    c.write_word(clip, 2)
    c.write_word(clip + 4, 123)
    c.uc.mem_write(clip + 0x1c, b'\x01')
    for name, value in (('_bOnOffBg', 1), ('_bBgmPlaying', 1),
                        ('_currentBgmClipIdx', 7), ('_isCurrentBgmClipLoop', 1)):
        c.uc.mem_write(symbols[name], bytes([value]))
    assert verify_android_release()
    player = True
    events = []

    def stop():
        nonlocal player
        player = False
        events.append({'call': 'clipStopMusic', 'handle': c.uc.reg_read(UC_ARM_REG_R2)})
        return 0

    def resume():
        result = 0 if player else -1
        events.append({'call': 'clipResumeMusic', 'result': result})
        return result & 0xffffffff

    def play():
        nonlocal player
        events.append({'call': 'clipPlayMusic', 'handle': c.uc.reg_read(UC_ARM_REG_R2),
                       'repeat': c.word(c.uc.reg_read(UC_ARM_REG_SP)), 'recreated': not player})
        player = True
        return 0

    def flush():
        events.append({'call': 'flush'})
        return 0

    # Only platform IO and presentation work are stubbed. MainFrame Hide/
    # Show, StopBgmSound, timeBgmInit, timerCB and CheckPlayBGM run unchanged.
    c.stubs.update({0x65870: 0, 0x65ea4: stop, 0x65e04: resume, 0x65ef4: play,
                    0x62930: 0, 0x567f8: 0, 0x56818: 0, 0x620bc: 0,
                    0x4e3f8: 0, 0x4e3c8: 0, 0x2b808: flush, 0x5c354: 0, 0x56778: 0})
    trace = []
    for name in ('onPauseApp', 'onResumeApp', 'timerCB', 'timerCB'):
        c.call(name)
        trace.append({'after': name, 'player': player,
                      'playing': c.uc.mem_read(symbols['_bBgmPlaying'], 1)[0],
                      'events': events.copy()})
    return {'callbacks': callbacks, 'null': symbols['MainFrame_Null'], 'trace': trace,
            'androidReleaseVerified': True}


if __name__ == '__main__':
    print(json.dumps(audio_trace() if '--audio' in sys.argv else
                     {'keys': {str(key): key_trace(key, 1) for key in (-2, -5, 0, 35, 50, 999)}}))
