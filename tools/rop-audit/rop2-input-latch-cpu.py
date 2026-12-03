#!/usr/bin/env python3
"""rop2-input-latch-cpu.py — emulate the RoP2 guest's key press / release /
KeyProc routines and write the golden vectors that
tests/rop2-parity-input.test.js replays through the port's latch model
(src/ui/rop2/keylatch.js + src/game/rop2/minigames/index.js).

    python3 tools/rop-audit/rop2-input-latch-cpu.py \
        [tests/fixtures/rop2-parity-input/native-vectors.json]

What runs natively (unicorn, libroomofprey2.arm32 PT_LOAD segments at their
link addresses, .rel.dyn applied):
  * GameFrame_KeyPressed @0x43430, GameFrame_KeyReleased @0x45068 and
    GameFrame_KeyProc @0x44d3c (its direction arms run the REAL
    Cursor_moveAndCheck @0x31c94 and Cursor_setCursorMot @0x30094; the OK arm
    the real Cursor_pressOkKey @0x30c2c);
  * MiniGame_KeyPressed @0x640d4, MiniGame_KeyReleased @0x64104 and
    MiniGame_KeyProc @0x67f98 over the intro / result popup states;
  * EventMgr_checkTouchPoint @0x39b04 over a 3-row select popup for every
    close-fade word SEL+0x1c 0..8 (EventMgr_getString/getStringSize and
    HF_GetLineCount stubbed to one-line rows; the posted key is recorded at
    nBASE_KeyPressed).
Hooked (recorded, then return): MC_knlCurrentTime (the scenario clock, a
64-bit epoch-like ms word), Cursor_moveX / Cursor_moveY (the step delta is
the compared output — the map/camera tail is the tap pipeline's, pinned
elsewhere), Cursor_checkObject, GameData_initUseChar, Cursor_changeCursor,
MiniGame_SetPop (stores the popup byte like the original), MiniGame_TimerPause,
MiniGame_ExitMiniGame.

Scenarios: seeded random event sequences — press(key), release, frame,
advance(dt ms), anim-end (the OK press animation finishing: motion := 0, as
Cursor_doingOkKey's setCursorMot(100,0,0)) — the per-event state tuple is
recorded verbatim.
"""
from pathlib import Path as _Path
import io
import json
import os
import random
import struct
import sys

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32')
with open(os.path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json')) as _f:
    SYMS = json.load(_f)['symbols']
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-input', 'native-vectors.json')
NOKEY = -9999
CLOCK_BASE = 1_700_000_000_123


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


class Guest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg['p_vaddr'], raw[seg['p_offset']:seg['p_offset'] + seg['p_filesz']])
        rel = elf.get_section_by_name('.rel.dyn')
        st = elf.get_section(rel['sh_link'])
        for r in rel.iter_relocations():
            if r['r_info_type'] == 23:
                continue
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if not val:
                continue
            if r['r_info_type'] == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif r['r_info_type'] == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x100000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        self.now = CLOCK_BASE
        self.calls = []
        hooks = {
            'MC_knlCurrentTime': self._clock,
            'Cursor_moveX': lambda mu: self._rec(mu, 'moveX', True),
            'Cursor_moveY': lambda mu: self._rec(mu, 'moveY', True),
            'Cursor_checkObject': lambda mu: self._rec(mu, 'checkObject', False),
            'GameData_initUseChar': lambda mu: self._rec(mu, 'initUseChar', False),
            'Cursor_changeCursor': lambda mu: self._rec(mu, 'changeCursor', True),
            'MiniGame_SetPop': self._setpop,
            'MiniGame_TimerPause': lambda mu: self._rec(mu, 'timerPause', True),
            'MiniGame_ExitMiniGame': lambda mu: self._rec(mu, 'exit', True),
        }
        for name, fn in hooks.items():
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, f=fn: self._ret(mu, f), begin=addr, end=addr)
        self.cur = self.alloc(0x48)
        self.w32(SYMS['_iIDCursor']['addr'], self.cur)
        self.mini_info, self.mini_game = self.alloc(0x40), self.alloc(0x100)
        self.w32(SYMS['_iIDMiniInfo']['addr'], self.mini_info)
        self.w32(SYMS['_iIDMiniGame']['addr'], self.mini_game)

    def _ret(self, mu, fn):
        fn(mu)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _clock(self, mu):
        mu.reg_write(A.UC_ARM_REG_R0, self.now & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_R1, (self.now >> 32) & 0xffffffff)

    def _rec(self, mu, name, with_arg):
        self.calls.append([name, s32(mu.reg_read(A.UC_ARM_REG_R0))] if with_arg else [name])

    def _setpop(self, mu):
        v = s32(mu.reg_read(A.UC_ARM_REG_R0))
        self.calls.append(['setPop', v])
        self.w8(self.mini_info + 4, v)

    def alloc(self, n):
        a = self.brk
        self.brk = (a + n + 15) & ~15
        self.uc.mem_write(a, b'\0' * n)
        return a

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def w64(self, a, v): self.uc.mem_write(a, struct.pack('<Q', v & 0xffffffffffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]
    def r64(self, a): return struct.unpack('<Q', bytes(self.uc.mem_read(a, 8)))[0]

    def call(self, name, *args):
        for reg, v in zip((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(SYMS[name]['addr'], self.RET, count=1_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def g(self, name, size=4):
        a = SYMS[name]['addr']
        return self.r8(a) if size == 1 else (self.r64(a) if size == 8 else s32(self.r32(a)))

    def reset_gameframe(self):
        self.now = CLOCK_BASE
        self.w32(SYMS['_iKeyCode']['addr'], NOKEY)
        self.w64(SYMS['_lMouseCTime']['addr'], 0)
        self.w64(SYMS['_lBeforClickTime']['addr'], 0)
        self.w32(SYMS['_iBKeyCode']['addr'], 0)
        self.w8(SYMS['_isDoubleClick']['addr'], 0)
        self.w8(SYMS['_isFastMotionSet']['addr'], 0)
        self.w8(SYMS['_iCameraState']['addr'], 0)
        self.w8(SYMS['_eventManager']['addr'] + 0x370, 0xff)  # banner released (bit 7)
        self.uc.mem_write(self.cur, b'\0' * 0x48)
        self.w8(self.cur + 0x20, 1)  # shown (Cursor_setShow(1) at the GameFrame)
        self.w8(self.cur + 0x19, 100)
        self.w8(self.cur + 0x1a, 100)

    GF_FIELDS = ['code', 'ctime', 'before', 'bKey', 'dbl', 'fast', 'type', 'motion', 'dir', 'saved', 'lastDir', 'okPending', 'calls']

    def gf_tuple(self):
        c = self.cur
        return [
            self.g('_iKeyCode'), self.g('_lMouseCTime', 8), self.g('_lBeforClickTime', 8),
            self.g('_iBKeyCode'), self.g('_isDoubleClick', 1), self.g('_isFastMotionSet', 1),
            self.r8(c + 0x12), self.r8(c + 0x13), self.r8(c + 0x14),
            self.r8(c + 0x1a), self.r8(c + 0x1b), self.r8(c + 0x21),
            self.calls[:],
        ]


GF_KEYS = [-1, -2, -3, -4, 0x32, 0x38, 0x34, 0x36, -5]
MINI_KEYS = [-5, 0x35, -16, -1, -2, -3, -4, 0x32, 0x31, 0x39, 0x2a, 0x23]


def gameframe_case(g, rng, n):
    g.reset_gameframe()
    events = []
    for _ in range(n):
        r = rng.random()
        if r < 0.28:
            ev = ['press', rng.choice(GF_KEYS)]
        elif r < 0.42:
            ev = ['release']
        elif r < 0.72:
            ev = ['frame']
        elif r < 0.95:
            ev = ['advance', rng.choice([0, 20, 50, 120, 199, 200, 201, 250, 480, 499, 500, 501, 520, 1000])]
        else:
            ev = ['anim-end']
        g.calls = []
        if ev[0] == 'press':
            g.call('GameFrame_KeyPressed', ev[1])
        elif ev[0] == 'release':
            g.call('GameFrame_KeyReleased')
        elif ev[0] == 'frame':
            g.call('GameFrame_KeyProc')
        elif ev[0] == 'advance':
            g.now += ev[1]
        else:
            g.w8(g.cur + 0x13, 0)
        events.append([ev, g.gf_tuple()])
    return {'clockBase': CLOCK_BASE, 'events': events}


def mini_case(g, rng, slot, popup, n):
    g.w32(SYMS['_iKeyCode']['addr'], NOKEY)
    g.uc.mem_write(g.mini_info, b'\0' * 0x40)
    g.w32(g.mini_info, 0x1234)  # non-null info record
    g.w8(g.mini_info + 4, popup)
    g.w8(SYMS['_iCurMiniIdx']['addr'], slot)
    events = []
    for _ in range(n):
        r = rng.random()
        if r < 0.45:
            ev = ['press', rng.choice(MINI_KEYS)]
        elif r < 0.65:
            ev = ['release']
        else:
            ev = ['frame']
        g.calls = []
        pop = s8(g.r8(g.mini_info + 4))
        if ev[0] == 'frame' and pop == -1:
            # the PLAY arms belong to the family modules (other vectors);
            # this harness pins the latch + popup gate only.
            ev = ['release']
        if ev[0] == 'press':
            g.call('MiniGame_KeyPressed', ev[1])
        elif ev[0] == 'release':
            g.call('MiniGame_KeyReleased')
        else:
            g.call('MiniGame_KeyProc')
        exited = any(c[0] == 'exit' for c in g.calls)
        events.append([ev, [g.g('_iKeyCode'), s8(g.r8(g.mini_info + 4)), g.calls[:]]])
        if exited:
            break
    return {'slot': slot, 'popup': popup, 'events': events}


def select_touch_vectors(g):
    posted = []
    for name, ret in (('EventMgr_getStringSize', 8), ('EventMgr_getString', 0x1000), ('HF_GetLineCount', 1)):
        addr = SYMS[name]['addr']
        g.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, r=ret: g._ret(mu, lambda m2: m2.reg_write(A.UC_ARM_REG_R0, r)), begin=addr, end=addr)
    ek = SYMS['EventMgr_KeyPressed']['addr']
    g.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: g._ret(mu, lambda m2: posted.append(s32(m2.reg_read(A.UC_ARM_REG_R0)))), begin=ek, end=ek)
    g.w32(SYMS['nBASE_KeyPressed']['addr'], ek)
    lcd = SYMS['_lcdG']['addr']
    for off, v in ((0x48, 120), (0x4a, 200), (0x4c, 240), (0x4e, 400)):
        g.uc.mem_write(lcd + off, struct.pack('<H', v))
    g.w8(SYMS['HEIGHT_HAN']['addr'], 12)
    pop = SYMS['_evtNtPopup']['addr']
    out = []
    for phase in range(0, 9):
        for tap in ('current', 'other', 'back'):
            posted.clear()
            g.w8(pop, 0)
            g.w8(pop + 1, 3)
            g.uc.mem_write(pop + 0xa, struct.pack('<hh', 40, 150))
            g.w8(pop + 0x16, 4)
            g.uc.mem_write(pop + 0x18, struct.pack('<h', -1))
            g.w8(pop + 0x17, 161)
            g.w32(pop + 0x1c, phase)
            x, y = {'current': (100, 155), 'other': (100, 180), 'back': (235, 395)}[tap]
            g.uc.mem_write(SYMS['_tPointX']['addr'], struct.pack('<h', x))
            g.uc.mem_write(SYMS['_tPointY']['addr'], struct.pack('<h', y))
            g.call('EventMgr_checkTouchPoint')
            out.append({'phase': phase, 'tap': tap, 'row': g.r8(pop), 'posted': posted[:],
                        'cleared': struct.unpack('<h', bytes(g.uc.mem_read(SYMS['_tPointX']['addr'], 2)))[0] == -1})
    return out


def main():
    g = Guest()
    rng = random.Random(0x2d0e)
    gf = [gameframe_case(g, rng, 48) for _ in range(96)]
    mini = []
    for slot in range(10):
        for popup in (0, 1, 2):
            for _ in range(4):
                mini.append(mini_case(g, rng, slot, popup, 20))
    select_touch = select_touch_vectors(g)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({
            'tool': 'tools/rop-audit/rop2-input-latch-cpu.py',
            'nokey': NOKEY, 'gameframeFields': Guest.GF_FIELDS, 'minigameFields': ['code', 'popup', 'calls'],
            'gameframe': gf, 'minigame': mini, 'selectTouch': select_touch,
        }, f, separators=(',', ':'))
    print(f'wrote {OUT}: {len(gf)} GameFrame sequences, {len(mini)} MiniGame sequences')


if __name__ == '__main__':
    main()
