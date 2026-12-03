#!/usr/bin/env python3
"""rop3-minigame-cpu.py — run pack 3's NATIVE minigame engine
(.analysis/rop3/native/guest3.arm32: MiniGame_Initialize @0x7e0e8,
MiniGame_KeyPressed @0x7d720, MiniGame_KeyReleased @0x78ce8,
MiniGame_Render @0x7dd98 incl. Process → checkTouchPoint → KeyProc, every
per-slot renderer and MiniGame_DrawPopUp) under Unicorn, frame by frame, for
all 16 slots with scripted + random key/touch/release/clock inputs, and write
the golden traces tests/rop3-parity-minigames.test.js replays through
src/game/rop3/minigames/native.js.

    python3 tools/rop-audit/rop3-minigame-cpu.py [out.json]
    python3 tools/rop-audit/rop3-minigame-cpu.py --double   (GM_LoadDoubleImageResID vectors)
    python3 tools/rop-audit/rop3-minigame-cpu.py --effects  (GM_DrawEffect(Clip) pixels over effect-cases.json)
    python3 tools/rop-audit/rop3-minigame-cpu.py --text     (DrawPopUp HF text pixels over effect-cases.json texts)
    python3 tools/rop-audit/rop3-minigame-cpu.py --sprites  (Press/Release SP_drawSprite pixels over effect-cases.json sprites)
    python3 tools/rop-audit/rop3-minigame-cpu.py --images [N] (every staged indexed PNG vs GM_LoadImageResID + plain draw)

Stubbed leaves (recorded with their raw args, canonicalised): DM_FillRectRGB,
DM_DrawImage, DM_FillRectAlphaRGB, GM_DrawEffect(Clip), DM_DrawRectRGB,
DM_FillRectBlendingRGB, DM_SetFgColor/DM_FillRect, DM_DrawRoundRectRGB,
DM_ChangeHSB/DM_RestorePal, SP_drawSprite (cell clamp of s/SPR_MINI_06_1:
4/25 cells), HF_SetColor/HF_DrawText*H2, EventMgr_drawDnArrow,
GameFrame_drawTimer. Clock = MC_knlCurrentTime, RNG = UM_Rand (logged
(lo,hi,v)). HF_GetLineCount runs natively over the staged t/T_TOUCH_MINI
bytes with REAL_WIDTH_HAN 10 / HEIGHT_HAN 11 / the t/CTT escapes.
Also writes: DM_ChangeHSB over all 65,536 565 words for the (h,s,b) the
minigames pass, and MiniGame_Ana_CreateNumber @0x7a194 rand logs.
"""
from pathlib import Path as _Path
import struct, json, sys, random, os, io, bisect, hashlib
from unicorn import *
from uc_session import UcSession
from unicorn.arm_const import *
from elftools.elf.elffile import ELFFile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
P = os.path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32')
data = _Path(P).read_bytes()
elf = ELFFile(io.BytesIO(data))
byname = {}
for sec in elf.iter_sections():
    if sec.name in ('.symtab', '.dynsym'):
        for s in sec.iter_symbols():
            if s.name and s['st_value']: byname[s.name] = (s['st_value'] & ~1, s['st_size'])
segs = [(s['p_vaddr'], s['p_offset'], s['p_filesz']) for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
def _off(va):
    for v, o, sz in segs:
        if v <= va < v + sz: return o + va - v
    raise ValueError(hex(va))
def u32(va): o = _off(va); return int.from_bytes(data[o:o + 4], 'little')
G = 0xa6900
def got(e): return u32(G + e)
NOKEY = -9999
A = lambda n: byname[n][0]

SIZES = {
 'i/MGR_MINI_00': [(29, 24), (16, 12)],
 'i/MGR_MINI_01': [(26, 27), (120, 18)],
 'i/MGR_MINI_02': [(120, 124), (33, 32), (3, 3), (3, 3)],
 'i/MGR_MINI_04': [(40, 43), (76, 12)],
 'i/MGR_MINI_06': [(15, 20), (12, 20), (28, 19), (69, 19), (272, 16)],
 'i/MGR_MINI_10': [(28, 28)] * 12 + [(23, 22)] * 13 + [(23, 21), (23, 22), (23, 22), (163, 69)],
 'i/MGR_MINI_11': [(45, 45)] * 8,
 'i/MGR_MINI_12': [(117, 162)],
 'i/MGR_MINI_POP': [(7, 72), (113, 7)],
 'i/MGR_TIMER': [(50, 21), (99, 14)],
 'i/IMG_MINI_B_00': [(152, 219)], 'i/IMG_MINI_B_01': [(175, 215)], 'i/IMG_MINI_B_04': [(161, 191)], 'i/IMG_MINI_B_11': [(176, 220)],
 'mt/ROOM': [(240, 320)],
 'i/MGR_GUI': [(20, 16), (15, 18), (17, 19), (12, 22), (8, 17), (42, 18), (42, 18), (42, 18), (42, 18), (37, 14), (41, 18), (135, 25), (115, 25), (105, 25), (14, 17), (25, 13), (77, 22), (9, 5), (15, 8), (12, 19), (15, 18), (72, 25), (120, 30), (8, 11), (8, 11), (8, 11), (8, 11), (42, 18), (42, 18), (42, 18), (42, 18)],
}
NAMES = sorted(SIZES)
GID = {n: i + 1 for i, n in enumerate(NAMES)}
IDN = {v: k for k, v in GID.items()}
ART = [0, 1, 2, 2, 4, 4, 6, 6, 6, 6, 10, 11, 12, 0, 0, 0]
STATE = [13, 0, 26, 26, 28, 28, 72, 72, 72, 72, 19, 10, 0, 13, 13, 13]

TEXTS = None
def load_texts():
    global TEXTS
    if TEXTS is None:
        with open(os.path.join(ROOT, 'public', 'assets3', 'linked-text.json')) as _f:
            j = json.load(_f)
        TEXTS = {b: [e['text'] for e in j['banks'][n]['entries']] for b, n in ((4, 't/T_MINI'), (0xb, 't/T_TOUCH_MINI'))}
    return TEXTS

class Native:
    def __init__(self, slot, rands, back=-1, touch=1, dpy=45, showy=0, analog=None, now0=1000):
        self.slot = slot
        self.mu = mu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        for s in elf.iter_segments():
            if s['p_type'] != 'PT_LOAD': continue
            va = s['p_vaddr'] & ~0xfff; end = (s['p_vaddr'] + s['p_memsz'] + 0xfff) & ~0xfff
            for p in range(va, end, 0x1000):
                try: mu.mem_map(p, 0x1000)
                except UcError: pass
            mu.mem_write(s['p_vaddr'], data[s['p_offset']:s['p_offset'] + s['p_filesz']])
        self.HEAP = 0x10000000; mu.mem_map(self.HEAP, 0x400000); self.hp = self.HEAP + 0x100
        self.STACK = 0x20000000; mu.mem_map(self.STACK, 0x100000)
        self.RET = 0x30000000; mu.mem_map(self.RET, 0x1000)
        self.now = now0; self.rands = list(rands); self.rand_log = []; self.calls = []; self.exit = None
        self.switches = []; self.sfx = []; self.timerpause = []
        self.dpy = dpy; self.showy = showy
        lcd = got(0x934)
        mu.mem_write(lcd, struct.pack('<I', 0x1234))
        mu.mem_write(lcd + 0x48, struct.pack('<hhhh', 120, 200, 240, 400))
        mu.mem_write(got(0x188), bytes([slot]))
        mu.mem_write(got(0x714), bytes([back & 0xff]))
        mu.mem_write(got(0xc8c), bytes([touch]))
        self.w32(got(0x5e0), NOKEY)
        if analog is not None: mu.mem_write(got(0x2b0), bytes(x & 0xff for x in analog))
        # font metrics (runtime vars): HEIGHT_HAN 11, REAL_WIDTH_HAN 10?, WIDTH_ENG
        mu.mem_write(got(0x7b4), bytes([11]))
        mu.mem_write(got(0x7cc), bytes([10]))
        mu.mem_write(got(0x2e8), bytes([6]))
        esc = self_esc = b'&${}|\\'
        mu.mem_write(got(0x198), bytes([len(esc)]))
        self._escp = 0x11000000
        mu.mem_map(self._escp, 0x1000); mu.mem_write(self._escp, esc)
        mu.mem_write(got(0x4fc), struct.pack('<I', self._escp))
        # text banks
        self.text_ptr = {}
        tarr = got(0x244)
        tx = load_texts()
        for b, entries in tx.items():
            raw = [e.encode('cp949') + b'\0' for e in entries]
            hdr = 4 + 2 * len(raw)
            blob = bytearray(hdr); off = hdr
            for i, r in enumerate(raw):
                struct.pack_into('<h', blob, 4 + 2 * i, off); blob += r; off += len(r)
            p = self.alloc(len(blob) + 4); mu.mem_write(p, bytes(blob))
            mu.mem_write(tarr + 4 * b, struct.pack('<I', p))
            for i, r in enumerate(raw): self.text_ptr[p + struct.unpack_from('<h', blob, 4 + 2 * i)[0]] = (b, i)
        self.w32(got(0x1c0), A('MiniGame_KeyPressed'))
        # stu_info act code = -1
        self.stu = got(0x6ac); self.w32(self.stu + 0x10, -1)
        self.gbm(got(0x5a4), 'i/MGR_GUI')
        # ---- emulate LoadRes allocations
        self.ctx = self.alloc(0x70); self.w32(got(0x340), self.ctx)
        self.gbm(self.ctx + 8, 'i/MGR_MINI_%02d' % ART[slot])
        self.gbm(self.ctx + 0x10, 'i/MGR_MINI_POP')
        if back != -1: self.image(self.ctx + 0x18, 'i/IMG_MINI_B_%02d' % back, 0)
        self.image(self.ctx + 0x30, 'mt/ROOM', 0)
        if STATE[slot]:
            self.state = self.alloc(STATE[slot]); self.w32(got(0x258), self.state)
        else:
            self.state = 0; self.w32(got(0x258), 0)
        if 6 <= slot <= 9: self.w32(self.state + 4, 0x7777)   # sprite handle
        if slot in (2, 3, 6, 7, 8, 9): self.gbm(self.ctx + 0x48, 'i/MGR_TIMER')
        stubs = {}
        rec = ['DM_FillRectRGB', 'DM_DrawImage', 'DM_FillRectAlphaRGB', 'GM_DrawEffect', 'GM_DrawEffectClip', 'DM_DrawRectRGB',
               'DM_FillRectBlendingRGB', 'DM_FillRect', 'DM_SetFgColor', 'DM_ChangeHSB', 'DM_RestorePal', 'DM_DrawRoundRectRGB',
               'HF_SetColor', 'HF_DrawTextOutlineH2', 'HF_DrawTextAnchorH2', 'SP_drawSprite', 'EventMgr_drawDnArrow',
               'GameFrame_drawTimer', 'DM_DrawEffect']
        for n in rec: stubs[n] = (lambda n: lambda r, st: self.s_rec(n, r, st))(n)
        stubs.update({
            'MC_knlCurrentTime': self.s_time, 'UM_Rand': self.s_rand, 'SM_PlayEff': self.s_sfx, 'SM_checkAndPlayBgm': self.s_nop,
            'stuSetPage': self.s_nop, 'stuAttachPage': self.s_nop, 'GameFrame_getTimerPause': self.s_zero,
            'GameFrame_getRTimerPause': self.s_zero, 'GameFrame_TimerPause': self.s_gtp, 'GameFrame_RTimerPause': self.s_grtp,
            'GameData_setSwitchEvent': self.s_switch, 'LoadFrame_setLoadWhat': self.s_nop, 'MiniGame_Finalize': self.s_final,
            'Map_getDPY': lambda r, st: self.dpy, 'Map_getShowY': lambda r, st: self.showy,
            'MainFrame_initTouchPoint': self.s_inittouch,
            'MainFrame_isTouchState': lambda r, st: 0,
        })
        self.stubs = {A(n): fn for n, fn in stubs.items()}
        mu.hook_add(UC_HOOK_CODE, self.hook)
        self.call('MiniGame_Initialize')

    # ---- memory helpers
    def alloc(self, n):
        p = self.hp; self.hp += (n + 15) & ~15; self.mu.mem_write(p, b'\0' * n); return p
    def w32(self, a, v): self.mu.mem_write(a, struct.pack('<i', v) if v < 0 else struct.pack('<I', v))
    def r32(self, a): return struct.unpack('<i', self.rd(a, 4))[0]
    def image(self, at, name, child):
        w, h = SIZES[name][child]
        tag = (GID[name] << 6) | child
        self.mu.mem_write(at, struct.pack('<Hhh', tag, w, h) + b'\0' * 18)
    def gbm(self, at, name):
        arr = self.alloc(0x18 * len(SIZES[name]))
        for i in range(len(SIZES[name])): self.image(arr + 0x18 * i, name, i)
        self.mu.mem_write(at, struct.pack('<Ih', arr, len(SIZES[name])))
    def rd(self, a, n): return bytes(self.mu.mem_read(a, n))

    def call(self, fname, *args):
        mu = self.mu
        for i, a in enumerate(args): mu.reg_write([UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3][i], a & 0xffffffff)
        mu.reg_write(UC_ARM_REG_SP, self.STACK + 0x80000); mu.reg_write(UC_ARM_REG_LR, self.RET)
        mu.emu_start(A(fname), self.RET, count=5_000_000)
    def hook(self, uc, addr, size, ud):
        fn = self.stubs.get(addr)
        if fn is None: return
        r = [uc.reg_read(x) for x in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)]
        sp = uc.reg_read(UC_ARM_REG_SP)
        stk = list(struct.unpack('<24I', uc.mem_read(sp, 96)))
        ret = fn(r, stk)
        if isinstance(ret, tuple):
            uc.reg_write(UC_ARM_REG_R0, ret[0] & 0xffffffff); uc.reg_write(UC_ARM_REG_R1, ret[1] & 0xffffffff)
        else:
            uc.reg_write(UC_ARM_REG_R0, (ret or 0) & 0xffffffff)
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
    @staticmethod
    def s32(v): v &= 0xffffffff; return v - (1 << 32) if v & 0x80000000 else v
    # stubs
    def s_nop(self, r, st): return 0
    def s_zero(self, r, st): return 0
    def s_time(self, r, st): return (self.now & 0xffffffff, self.now >> 32)
    def s_rand(self, r, st):
        lo, hi = self.s32(r[0]), self.s32(r[1]); v = self.rands.pop(0) if self.rands else lo
        v = lo + (v % (hi - lo + 1)) if hi >= lo else lo
        self.rand_log.append([lo, hi, v]); return v
    def s_sfx(self, r, st): self.sfx.append([self.s32(r[0]), self.s32(r[1])]); return 0
    def s_gtp(self, r, st): self.timerpause.append(['T', self.s32(r[0])]); return 0
    def s_grtp(self, r, st): self.timerpause.append(['R', self.s32(r[0])]); return 0
    def s_switch(self, r, st): self.switches.append([self.s32(r[0]), self.s32(r[1])]); return 0
    def s_final(self, r, st):
        self.exit = True; self.w32(got(0x340), 0); return 0
    def s_mfkey(self, r, st):
        self.call_nested('MiniGame_KeyPressed', r[0]); return 0
    def s_inittouch(self, r, st):
        self.w32(self.stu + 0x10, -1); return 0
    def s_linecount(self, r, st):
        # filled by caller-provided function (port parity), default 1
        s = self.cstr(r[0]); return self.linecount(s, self.s32(r[1]), self.s32(r[2]))
    def linecount(self, s, n, w): return 1
    def cstr(self, p):
        b = bytearray()
        while True:
            c = self.rd(p + len(b), 1)[0]
            if c == 0 or len(b) > 2000: break
            b.append(c)
        return bytes(b)
    def s_rec(self, n, r, st):
        r = [self.s32(x) for x in r]; st = [self.s32(x) for x in st]
        self.spret = 0
        self.calls.append(self.canon(n, r, st))
        return self.spret
    def tagname(self, word0):
        tag = word0 & 0xffff
        return IDN.get(tag >> 6, '?%x' % tag), tag & 63
    def ptrname(self, p):
        return self.tagname(struct.unpack('<H', self.rd(p & 0xffffffff, 2))[0])
    def canon(self, n, r, st):
        s16 = lambda v: ((v & 0xffff) ^ 0x8000) - 0x8000
        if n == 'DM_FillRectRGB': return {'k': 'fill', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'rgb': st[1] & 0xffffff}
        if n == 'DM_FillRectAlphaRGB': return {'k': 'fillA', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'a': st[1] & 0xff, 'rgb': st[2] & 0xffffff}
        if n == 'DM_DrawImage':
            nm, c = self.tagname(r[3]); return {'k': 'img', 'src': nm, 'c': c, 'x': s16(r[1]), 'y': s16(r[2]), 'anchor': st[5]}
        if n == 'GM_DrawEffect':
            nm, c = self.tagname(r[3])
            return {'k': 'eff', 'src': nm, 'c': c, 'x': s16(r[1]), 'y': s16(r[2]), 'mir': st[5] & 0xff, 'rot': st[6], 'sx': st[7], 'sy': st[8], 'blend': st[9] & 0xff, 'alpha': st[10] & 0xff, 'q': st[11], 'anchor': st[12]}
        if n == 'GM_DrawEffectClip':
            nm, c = self.tagname(st[1])
            return {'k': 'effClip', 'src': nm, 'c': c, 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'cx': st[7], 'cy': st[8], 'mir': st[9] & 0xff, 'rot': st[10], 'sx': st[11], 'sy': st[12], 'blend': st[13] & 0xff, 'alpha': st[14] & 0xff, 'q': st[15], 'anchor': st[16]}
        if n == 'DM_DrawRectRGB': return {'k': 'rect', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'rgb': st[1] & 0xffffff}
        if n == 'DM_FillRectBlendingRGB': return {'k': 'blendFill', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'mode': st[1] & 0xff, 'rgb': st[2] & 0xffffff}
        if n == 'DM_SetFgColor': return {'k': 'fg', 'rgb': r[0] & 0xffffff}
        if n == 'DM_FillRect': return {'k': 'fillFg', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0]}
        if n == 'DM_DrawRoundRectRGB': return {'k': 'roundRect', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'h': st[0], 'r': st[1], 'a': st[2] & 0xff, 'rgb': st[3] & 0xffffff}
        if n == 'DM_ChangeHSB':
            nm, c = self.ptrname(r[0]); return {'k': 'hsb', 'src': nm, 'c': c, 'h': r[1], 's': r[2], 'b': r[3]}
        if n == 'DM_RestorePal':
            nm, c = self.ptrname(r[0]); return {'k': 'restorePal', 'src': nm, 'c': c}
        if n == 'HF_SetColor': return {'k': 'color', 'rgb': r[0] & 0xffffff}
        if n == 'EventMgr_drawDnArrow': return {'k': 'dnArrow', 'x': s16(r[0]), 'y': s16(r[1])}
        if n == 'GameFrame_drawTimer': return {'k': 'roomTimer', 'mode': r[0]}
        if n == 'SP_drawSprite':
            a = r[2]; fr = ((st[0] & 0xff) ^ 0x80) - 0x80; mx = 3 if a == 0 else 24
            if fr > mx or fr < 0: fr = 0
            self.spret = fr
            return {'k': 'sprite', 'a': a, 'd': r[3], 'frame': fr, 'x': s16(st[1]), 'y': s16(st[2]), 'flags': st[3]}
        if n in ('HF_DrawTextOutlineH2', 'HF_DrawTextAnchorH2'):
            t = self.text_ptr.get(st[0] & 0xffffffff)
            return {'k': 'text' if n == 'HF_DrawTextAnchorH2' else 'textOutline', 'x': s16(r[1]), 'y': s16(r[2]), 'w': r[3], 'text': list(t) if t else None, 'args': st[1:6] if n == 'HF_DrawTextOutlineH2' else st[1:5]}
        return {'k': n, 'r': r, 'st': st[:12]}

    # ---- public API
    def popup(self):
        if self.r32(got(0x340)) == 0: return 'exit'
        return {0: 'intro', 1: 'success', 2: 'failure', 0xff: 'play'}.get(self.rd(self.ctx + 4, 1)[0], '?')
    def press(self, key):
        self.call('MiniGame_KeyPressed', key)
    def release(self):
        self.call('MiniGame_KeyReleased')
    def touch(self, act):
        self.w32(self.stu + 0x10, act)
    def frame(self, dt=50):
        self.now += dt; self.calls = []
        if self.popup() == 'exit': return []
        self.call('MiniGame_Render')
        return self.calls
    def snapshot(self):
        st = list(self.rd(self.state, STATE[self.slot])) if self.state else []
        t = struct.unpack('<qqqB', self.rd(self.ctx + 0x50, 25)) if self.popup() != 'exit' else None
        return {'popup': self.popup(), 'state': st, 'timer': list(t) if t else None, 'exit': self.exit,
                'key': self.r32(got(0x5e0)), 'mouse': struct.unpack('<q', self.rd(got(0x37c), 8))[0],
                'switches': list(self.switches), 'sfx': list(self.sfx)}


ALLKEYS = [-1, -2, -3, -4, -5, -16, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x2a, 0x23]
BACK = {0: 0, 13: 0, 14: 1, 15: 0, 4: 4, 5: 4, 11: 11, 2: 1, 3: 1, 10: 0, 6: -1, 7: -1, 8: 1, 9: 1, 1: -1, 12: -1}

def smart(n, slot, rng):
    st = n.snapshot()['state']
    sb = lambda v: v - 256 if v > 127 else v
    if slot in (0, 13, 14, 15):
        code = [sb(x) for x in n.rd(got(0x7d8), 4)]
        want = sorted({(c + 9) % 10 for c in code})
        cur, cells, armed, count = sb(st[0]), st[1:11], st[0xb], sb(st[0xc])
        wrong = [i for i in range(10) if (cells[i] == 1) != (i in want)]
        if not wrong:
            if armed: return -5
            return -2
        t = wrong[0]
        if armed: return -1
        if cur == t: return -5
        if (cur >= 5) != (t >= 5): return -4 if cur < 5 else -3
        return -2 if cur < t else -1
    if slot in (4, 5):
        if sb(st[0]) == 3 and sb(st[0x11]) < sb(st[0x10]):
            v = sb(st[3 + sb(st[0x11])])
            if rng.random() < 0.05: v = (v + 1) % 12
            return [0x31,0x32,0x33,0x34,0x35,0x36,0x37,0x38,0x39,0x2a,0x30,0x23][v]
        return None
    if slot == 10:
        tiles = [sb(x) for x in st[:16]]; held = sb(st[16]); cur = sb(st[17])
        tgt = next((k for k in range(16) if tiles[k] != GRASP[k]), None)
        if tgt is None: return -5
        want = tgt if held == -1 else tiles.index(GRASP[tgt])
        if cur == want: return -5
        if cur // 4 > want // 4: return -1
        if cur // 4 < want // 4: return -2
        return -3 if cur % 4 > want % 4 else -4
    if slot in (6, 7): return -5 if rng.random() < 0.8 else None
    if slot in (2, 3):
        units = [sb(x) for x in st[:6]]; bulbs = st[6:22]; combo = st[0x18]
        best = None
        for m in range(64):
            v = list(bulbs)
            for u in range(6):
                if m >> u & 1: v = [a ^ b for a, b in zip(v, PU[units[u]])]
            if all(v) and (best is None or bin(m).count('1') < bin(best).count('1')): best = m
        if best is None: return rng.choice([-5, -4])
        tgt = next(u for u in range(6) if best >> u & 1)
        if combo == tgt: return -5
        return -4
    if slot == 11:
        tiles = [sb(x) for x in st[:9]]
        path = solve(tiles)
        return 0x31 + path[0] if path else -5
    return None
PU = [[1,1,0,0,1,1,0,0,0,0,1,1,0,0,1,1],[0,1,1,0,1,1,1,1,1,1,1,1,0,1,1,0],[0,0,0,0,0,1,1,0,0,1,1,0,0,0,0,0],[0,0,1,1,0,1,1,1,1,1,1,0,1,1,0,0],[0,1,1,0,0,1,1,0,0,1,1,0,0,1,1,0],[0,0,0,0,1,1,1,1,1,1,1,1,0,0,0,0],[1,1,1,1,1,0,0,1,1,0,0,1,1,1,1,1],[0,0,1,1,0,0,0,1,1,0,0,0,1,1,0,0],[0,1,1,0,1,0,0,1,1,0,0,1,0,1,1,0],[1,1,0,0,1,0,0,0,0,0,0,1,0,0,1,1],[0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0],[1,0,0,0,1,0,0,0,0,0,0,1,0,0,0,1],[0,0,0,1,0,0,0,0,0,0,0,0,1,0,0,0],[0,1,0,0,1,0,0,0,0,0,0,1,0,0,1,0],[0,0,0,0,0,0,1,0,0,1,0,0,0,0,0,0],[0,0,0,0,0,1,0,0,0,0,1,0,0,0,0,0],[0,0,1,1,0,0,1,1,1,1,0,0,1,1,0,0]]
_memo = {}
def solve(tiles):
    from collections import deque
    goal = (0,1,2,3,4,5,6,7,99); start = tuple(tiles)
    if start == goal: return []
    prev = {start: None}; q = deque([start])
    while q:
        cur = q.popleft()
        b = cur.index(99)
        for p in range(9):
            if abs(p//3 - b//3) + abs(p%3 - b%3) != 1: continue
            n = list(cur); n[p], n[b] = n[b], n[p]; n = tuple(n)
            if n in prev: continue
            prev[n] = (cur, p); q.append(n)
            if n == goal:
                path = []; x = n
                while prev[x]: x, mv = prev[x][0], prev[x][1]; path.append(mv)
                return path[::-1]
    return None
GRASP = [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]

def scenario(slot, seed, frames):
    rng = random.Random(seed * 1000 + slot)
    raws = [rng.randint(0, 1 << 20) for _ in range(2000)]
    back = BACK[slot] if seed % 3 else -1
    analog = [rng.randint(0, 1), rng.randint(0, 9), rng.randint(0, 2), rng.randint(0, 9)] if seed % 4 else [0xff] * 4
    n = Native(slot, raws, back=back, touch=1, dpy=45, showy=40 + seed % 7, analog=analog, now0=1000 + seed)
    out = {'slot': slot, 'seed': seed, 'back': back, 'analog': analog, 'showY': 40 + seed % 7, 'now0': 1000 + seed,
           'init': n.snapshot(), 'randInit': list(n.rand_log), 'frames': []}
    held = False
    for i in range(frames):
        ev = []
        smartp = seed % 2 == 0
        pop = n.popup()
        if pop == 'exit': break
        r = rng.random()
        if pop in ('intro', 'success', 'failure'):
            if r < (0.3 if pop == 'intro' else 0.05):
                k = rng.choice([-5, 0x35, -16, -1, 0x31, -5]); ev.append(['press', k])
            elif r < 0.35: ev.append(['touch', rng.choice([-1, 15000, 15003])])
        else:
            k = smart(n, slot, rng) if smartp else None
            noise = 0.04 if smartp else 0.3
            if k is not None and rng.random() < 0.7: ev.append(['press', k])
            elif r < noise: ev.append(['press', rng.choice([x for x in ALLKEYS if not smartp or x != -16])])
            elif r < noise * 1.3: ev.append(['touch', rng.choice([-1] + list(range(15000, 15018 if not smartp else 15009)))])
            if slot in (8, 9) and seed % 4 != 3 and rng.random() < 0.5: ev.append(['press', -5])
        if rng.random() < 0.08 and ev: ev.append(['press', rng.choice(ALLKEYS)])  # second key same frame
        if rng.random() < (0.6 if slot not in (8, 9) else 0.15): ev.append(['release'])
        for e in ev:
            if e[0] == 'press': n.press(e[1])
            elif e[0] == 'release': n.release()
            else: n.touch(e[1])
        dt = rng.choice([50, 50, 50, 33, 67, 120])
        calls = n.frame(dt)
        snap = n.snapshot()
        out['frames'].append({'ev': ev, 'now': n.now, 'calls': calls, **snap, 'rands': list(n.rand_log)})
    return out


def canon_hash(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()).hexdigest()[:20]

def frame_digest(f):
    ops = []
    for c in f['calls']:
        o = dict(c)
        if o.get('src') == 'mt/ROOM': o['src'] = 'room'
        if o.get('src') == '?0': o['src'] = 'imb'
        if 'alpha' in o: o['alpha255'] = o.pop('alpha')
        if 'a' in o and o['k'] != 'sprite': o['alphaPct'] = o.pop('a')
        ops.append(o)
    st = list(f['state'])
    return {'ops': canon_hash(ops), 'n': len(ops), 'st': st, 'popup': f['popup'], 'timer': f['timer'], 'key': f['key'] if f['popup'] != 'exit' else None,
            'mouse': 1 if f['mouse'] else 0, 'sfx': len(f['sfx']), 'sw': f['switches']}

def hsb_vectors():
    mu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
    for s in elf.iter_segments():
        if s['p_type'] != 'PT_LOAD': continue
        va = s['p_vaddr'] & ~0xfff; end = (s['p_vaddr'] + s['p_memsz'] + 0xfff) & ~0xfff
        for p in range(va, end, 0x1000):
            try: mu.mem_map(p, 0x1000)
            except UcError: pass
        mu.mem_write(s['p_vaddr'], data[s['p_offset']:s['p_offset'] + s['p_filesz']])
    mu.mem_map(0x10000000, 0x100000); mu.mem_map(0x20000000, 0x100000); mu.mem_map(0x30000000, 0x1000)
    mu.mem_write(u32(G + 0x934) + 0x86, bytes([1]))
    img, act, src = 0x10000000, 0x10001000, 0x10002000
    out = {}
    for (h, s_, b) in [(0, 0, -35), (0, 0, -15), (0, 0, 0x3c)]:
        words_out = []
        for base in range(0, 65536, 255):
            words = list(range(base, min(base + 255, 65536)))
            mu.mem_write(src, struct.pack('<%dH' % len(words), *words)); mu.mem_write(act, b'\0' * (2 * len(words)))
            mu.mem_write(img, bytes([0, len(words)]) + b'\0' * 6 + struct.pack('<I', act) + b'\0' * 4 + struct.pack('<I', src) + b'\0' * 8)
            for r, v in ((UC_ARM_REG_R0, img), (UC_ARM_REG_R1, h), (UC_ARM_REG_R2, s_), (UC_ARM_REG_R3, b)): mu.reg_write(r, v & 0xffffffff)
            mu.reg_write(UC_ARM_REG_SP, 0x20080000); mu.reg_write(UC_ARM_REG_LR, 0x30000000)
            mu.emu_start(byname['DM_ChangeHSB'][0], 0x30000000)
            words_out += list(struct.unpack('<%dH' % len(words), mu.mem_read(act, 2 * len(words))))
        changed = sum(1 for i, v in enumerate(words_out) if v != i)
        out['%d,%d,%d' % (h, s_, b)] = {'sha': hashlib.sha256(struct.pack('<65536H', *words_out)).hexdigest(), 'changed': changed,
                                       'sample': {str(w): words_out[w] for w in (1, 0x0821, 0x1234, 0x7bef, 0xf800, 0xffff)}}
    return out

def ana_vectors(n=600):
    out = []
    for seed in range(n):
        rng = random.Random(seed); raws = [rng.randint(0, 1 << 20) for _ in range(60)]
        nat = Native(12, raws); nat.rand_log = []
        nat.call('MiniGame_Ana_CreateNumber')
        out.append({'log': nat.rand_log, 'key': list(nat.rd(got(0x2b0), 4))})
    return out

def double_vectors():
    """GM_LoadDoubleImageResID @0x5c0b4 (Map_loadMapImage @0x76f78 rooms 3/0xd/0x30)
    over the three staged room records: the decoded index buffer it builds."""
    with open(os.path.join(ROOT, 'public', 'assets3', 'manifest.json')) as _f:
        man = json.load(_f)
    out = []
    for name in ('mt/IMG_M_03', 'mt/IMG_M_13', 'mt/IMG_M_48'):
        r = next(x for x in man['records'] if x['name'] == name)
        fn = '%04d-%s.bin' % (r['index'], r['hash'])
        rec = _Path(os.path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records', fn)).read_bytes()
        mu = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        for sg in elf.iter_segments():
            if sg['p_type'] != 'PT_LOAD': continue
            va = sg['p_vaddr'] & ~0xfff; end = (sg['p_vaddr'] + sg['p_memsz'] + 0xfff) & ~0xfff
            for pg in range(va, end, 0x1000):
                try: mu.mem_map(pg, 0x1000)
                except UcError: pass
            mu.mem_write(sg['p_vaddr'], data[sg['p_offset']:sg['p_offset'] + sg['p_filesz']])
        HEAP = 0x10000000; mu.mem_map(HEAP, 0x1000000); hp = [HEAP + 0x1000]
        mu.mem_map(0x20000000, 0x100000); mu.mem_map(0x30000000, 0x1000)
        mu.mem_write(u32(G + 0x934) + 0x86, bytes([1]))
        REC = 0x12000000; mu.mem_map(REC, (len(rec) + 0xfff) & ~0xfff); mu.mem_write(REC, rec)
        OBJ = HEAP + 0x100
        def hook(uc, addr, size, ud):
            lr = uc.reg_read(UC_ARM_REG_LR)
            if addr == byname['MC_knlCalloc'][0]:
                n = uc.reg_read(UC_ARM_REG_R0); q = hp[0]; hp[0] += (n + 15) & ~15; uc.mem_write(q, b'\0' * n); uc.reg_write(UC_ARM_REG_R0, q)
            elif addr == 0x20e18:  # memcpy PLT
                d, sr, n = (uc.reg_read(x) for x in (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2))
                if n: uc.mem_write(d, bytes(uc.mem_read(sr, n)))
            uc.reg_write(UC_ARM_REG_PC, lr)
        for a_ in (byname['MC_knlCalloc'][0], byname['MC_knlFree'][0], 0x20e18):
            mu.hook_add(UC_HOOK_CODE, hook, begin=a_, end=a_)
        mu.reg_write(UC_ARM_REG_SP, 0x200ff000); mu.reg_write(UC_ARM_REG_LR, 0x30000000)
        mu.reg_write(UC_ARM_REG_R0, OBJ); mu.reg_write(UC_ARM_REG_R1, REC)
        mu.emu_start(byname['GM_LoadDoubleImageResID'][0], 0x30000000, count=50_000_000)
        w, h = struct.unpack('<HH', mu.mem_read(OBJ + 2, 4)); px = struct.unpack('<I', mu.mem_read(OBJ + 0xc, 4))[0]
        out.append({'name': name, 'file': fn, 'recordSha256': hashlib.sha256(rec).hexdigest(), 'kind': rec[0], 'count': rec[1],
                    'srcW': struct.unpack('<H', rec[2:4])[0], 'w': w, 'h': h,
                    'indexSha256': hashlib.sha256(bytes(mu.mem_read(px, w * h))).hexdigest()})
    return out

def _record_children(name):
    with open(os.path.join(ROOT, 'public', 'assets3', 'manifest.json')) as _f:
        man = json.load(_f)
    r = next(x for x in man['records'] if x['name'] == name)
    raw = _Path(os.path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records', '%04d-%s.bin' % (r['index'], r['hash']))).read_bytes()
    if len(r['imageIds']) == 1 and raw[0] in (4, 8, 0x14, 0x18) and 6 + 2 * raw[1] <= len(raw) and name.startswith('i/IMG'):
        return [raw]
    out, pos = [], 4
    for _ in range(len(r['imageIds'])):
        n = struct.unpack_from('<I', raw, pos)[0]; pos += 4; out.append(raw[pos:pos + n]); pos += n
    assert pos == len(raw), name
    return out

def effect_vectors(cases):
    """The ORIGINAL GM_DrawEffect @0x5bfd0 / GM_DrawEffectClip @0x5bd60 (and
    DM_ChangeHSB @0x3b0b8 / DM_RestorePal @0x3b040 around it) on a real 240x400
    565 framebuffer (rop3-primitives-cpu.py Guest: DM_Initialize in full), the
    image cell built by GM_LoadImageResID @0x5c4bc from the staged record child."""
    import importlib.util as iu
    spec = iu.spec_from_file_location('rop3prims', os.path.join(ROOT, 'tools', 'rop-audit', 'rop3-primitives-cpu.py'))
    argv = sys.argv; sys.argv = [argv[0]]
    P3 = iu.module_from_spec(spec); spec.loader.exec_module(P3); sys.argv = argv
    g = P3.Guest()
    uc = g.uc
    def calloc(mu, addr, size, _):
        mu.reg_write(UC_ARM_REG_R0, g.alloc(mu.reg_read(UC_ARM_REG_R0))); mu.reg_write(UC_ARM_REG_PC, mu.reg_read(UC_ARM_REG_LR))
    def ret(mu, addr, size, _): mu.reg_write(UC_ARM_REG_PC, mu.reg_read(UC_ARM_REG_LR))
    uc.hook_add(UC_HOOK_CODE, calloc, begin=g.syms['MC_knlCalloc'], end=g.syms['MC_knlCalloc'])
    uc.hook_add(UC_HOOK_CODE, ret, begin=g.syms['MC_knlFree'], end=g.syms['MC_knlFree'])
    cells = {}
    def cell(src, c):
        if (src, c) not in cells:
            kids = _record_children(src); raw = kids[c]
            res = g.alloc(len(raw)); uc.mem_write(res, raw)
            obj = g.alloc(0x18); g.call('GM_LoadImageResID', obj, res)
            cells[(src, c)] = obj
        return cells[(src, c)]
    W, H = 240, 400
    seed_words, x = [], 0x3e  # LCG (x*1103515245+12345) mod 2^32, word = x>>16 (replayed by the test)
    for _ in range(W * H):
        x = (x * 1103515245 + 12345) & 0xffffffff; seed_words.append(x >> 16)
    seed_bytes = struct.pack('<%dH' % (W * H), *seed_words)
    out = []
    for cs in cases:
        obj = cell(cs['src'], cs['c'])
        uc.mem_write(g.fb, seed_bytes)
        if cs.get('hsb'): g.call('DM_ChangeHSB', obj, *[v & 0xffffffff for v in cs['hsb']])
        words = struct.unpack('<6I', bytes(uc.mem_read(obj, 0x18)))
        tail = [cs['mir'], cs['rot'] & 0xffffffff, cs['sx'], cs['sy'], cs['blend'], cs['alpha255'], cs['q'], cs['anchor']]
        if cs['k'] == 'eff':
            g.call('GM_DrawEffect', g.dst, cs['x'] & 0xffffffff, cs['y'] & 0xffffffff, words[0], *words[1:], *tail)
        else:
            g.call('GM_DrawEffectClip', g.dst, cs['x'] & 0xffffffff, cs['y'] & 0xffffffff, cs['w'], cs['h'], *words, cs['cx'], cs['cy'], *tail)
        if cs.get('hsb'): g.call('DM_RestorePal', obj)
        fb = bytes(uc.mem_read(g.fb, W * H * 2))
        changed = sum(1 for i in range(0, W * H * 2, 2) if fb[i:i + 2] != seed_bytes[i:i + 2])
        out.append({'sha256': hashlib.sha256(fb).hexdigest(), 'changed': changed})
    return {'seed': 0x3e, 'seedSha256': hashlib.sha256(seed_bytes).hexdigest(), 'results': out}

def text_vectors(cases):
    """DrawPopUp's HF_SetColor + HF_DrawTextOutlineH2 @0x6522c / HF_DrawTextAnchorH2
    on the real 565 framebuffer: HF_Initialize as booted (t/HFE 7x11, t/HFK 10x11),
    DM_Initialize, real HF_DrawPixel / HF_DrawOutlinePixel; the t/CTT escape list
    and the staged t/T_TOUCH_MINI CP949 strings as Text_getText returns them."""
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'rop-audit'))
    from rop3_dlg_guest import Guest3
    g = Guest3(rgb_pixels=False)
    g.stub('MC_grpGetPixelFromRGB', lambda mu: g.ret((((g.reg(0) & 0xff) >> 3) << 11) | (((g.reg(1) & 0xff) >> 2) << 5) | ((g.reg(2) & 0xff) >> 3)))
    g.dm_init(); g.hf_init()
    lcd = g.syms['_lcdG']
    g.w16(lcd + 0x48, 120); g.w16(lcd + 0x4a, 200); g.w16(lcd + 0x4c, 240); g.w16(lcd + 0x4e, 400)
    g.w8(g.syms['_isTouchPhone'], 1)
    esc = b'&${}|\\'
    escp = g.put_cstr(esc)
    g.w8(g.r32(G + 0x198), len(esc)); g.w32(g.r32(G + 0x4fc), escp)
    tx = load_texts()
    W, H = 240, 400
    seed_words, x = [], 0x3e
    for _ in range(W * H):
        x = (x * 1103515245 + 12345) & 0xffffffff; seed_words.append(x >> 16)
    seed = struct.pack('<%dH' % (W * H), *seed_words)
    out = []
    for cs in cases:
        g.uc.mem_write(g.fb, seed)
        enc = tx[cs['text'][0]][cs['text'][1]].encode('cp949')
        p = g.put_cstr(enc)
        g.call('HF_SetColor', cs['color'])
        # args = (start, 0, Text_getTextSize, [outline,] anchor): the emulated trace
        # stubs Text_getTextSize to 0; the real call passes the string length.
        a = [v & 0xffffffff for v in cs['args']]; a[2] = len(enc)
        if cs['k'] == 'textOutline': g.call('HF_DrawTextOutlineH2', g.r32(lcd), cs['x'] & 0xffffffff, cs['y'] & 0xffffffff, cs['w'], p, *a)
        else: g.call('HF_DrawTextAnchorH2', g.r32(lcd), cs['x'] & 0xffffffff, cs['y'] & 0xffffffff, cs['w'], p, *a)
        fb = g.fb565()
        out.append({'sha256': hashlib.sha256(fb).hexdigest(), 'changed': sum(1 for i in range(0, W * H * 2, 2) if fb[i:i + 2] != seed[i:i + 2])})
    return out

def sprite_vectors(cases):
    """MiniGame_Press_Release_draw's SP_drawSprite @0x8af58 (bl @0x7b9a8) over the
    sprite MiniGame_LoadRes loads: SP_loadSpResS @0x8ba78(obj, "s/SPR_MINI_06_1",
    "i/MGR_MINI_06_1") (the two "%s%02d_1" sprintfs @0x7e814/@0x7e82c), drawn
    with (obj+8, obj, action, dir, frame, x, y, flags) on the real 565 LCD."""
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'rop-audit'))
    from rop3_dlg_guest import Guest3
    g = Guest3(rgb_pixels=False)
    g.stub('MC_grpGetPixelFromRGB', lambda mu: g.ret((((g.reg(0) & 0xff) >> 3) << 11) | (((g.reg(1) & 0xff) >> 2) << 5) | ((g.reg(2) & 0xff) >> 3)))
    g.dm_init()
    lcd = g.syms['_lcdG']
    g.w16(lcd + 0x48, 120); g.w16(lcd + 0x4a, 200); g.w16(lcd + 0x4c, 240); g.w16(lcd + 0x4e, 400)
    obj = g.alloc(0x40)
    g.call('SP_loadSpResS', obj, g.put_cstr(b's/SPR_MINI_06_1'), g.put_cstr(b'i/MGR_MINI_06_1'))
    W, H = 240, 400
    seed_words, x = [], 0x3e
    for _ in range(W * H):
        x = (x * 1103515245 + 12345) & 0xffffffff; seed_words.append(x >> 16)
    seed = struct.pack('<%dH' % (W * H), *seed_words)
    out = []
    for cs in cases:
        g.uc.mem_write(g.fb, seed)
        ret = g.call('SP_drawSprite', obj + 8, obj, cs['a'], cs['d'], cs['frame'] & 0xffffffff, cs['x'] & 0xffffffff, cs['y'] & 0xffffffff, cs['flags'])
        fb = g.fb565()
        out.append({'sha256': hashlib.sha256(fb).hexdigest(), 'ret': ret & 0xff, 'changed': sum(1 for i in range(0, W * H * 2, 2) if fb[i:i + 2] != seed[i:i + 2])})
    return out

def _png_rgba(path):
    import zlib
    raw = _Path(path).read_bytes(); assert raw[:8] == b'\x89PNG\r\n\x1a\n'
    w, h = struct.unpack('>II', raw[16:24]); assert raw[24] == 8 and raw[25] == 6, path
    idat, o = b'', 8
    while o < len(raw):
        n = struct.unpack('>I', raw[o:o + 4])[0]; t = raw[o + 4:o + 8]
        if t == b'IDAT': idat += raw[o + 8:o + 8 + n]
        o += 12 + n
        if t == b'IEND': break
    d = zlib.decompress(idat); st = w * 4; px = bytearray(w * h * 4); p = 0
    for y in range(h):
        f = d[p]; p += 1
        for x in range(st):
            i = y * st + x; a = px[i - 4] if x >= 4 else 0; b = px[i - st] if y else 0; c = px[i - st - 4] if (x >= 4 and y) else 0; r = d[p]; p += 1
            if f == 1: r += a
            elif f == 2: r += b
            elif f == 3: r += (a + b) >> 1
            elif f == 4:
                q = a + b - c; pa, pb, pc = abs(q - a), abs(q - b), abs(q - c); r += a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
            px[i] = r & 0xff
    return w, h, px

def image_vectors(limit=None):
    """Every staged rgb565-indexed PNG vs the ORIGINAL decoder + blitter:
    GM_LoadImageResID @0x5c4bc on the record bytes the image was staged from,
    then GM_DrawEffect @0x5bfd0 (flip 0x10, blend 0, alpha 0xff, 100 %: the
    plain GM_DrawImageRotateClip copy) at (0,0) onto a seeded 400x400 565
    LCD. Expected = the seed with every alpha>0 PNG pixel's 565 word."""
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'rop-audit'))
    from rop3_dlg_guest import Guest3
    g = Guest3(rgb_pixels=False)
    g.stub('MC_grpGetPixelFromRGB', lambda mu: g.ret((((g.reg(0) & 0xff) >> 3) << 11) | (((g.reg(1) & 0xff) >> 2) << 5) | ((g.reg(2) & 0xff) >> 3)))
    g.dm_init(W=400, H=400)
    lcd = g.syms['_lcdG']; dst = g.r32(lcd)
    with open(os.path.join(ROOT, 'public', 'assets3', 'manifest.json')) as _f:
        man = json.load(_f)
    recs = {r['name']: r for r in man['records']}
    W = H = 400; seedw, x = [], 0x3e
    for _ in range(W * H):
        x = (x * 1103515245 + 12345) & 0xffffffff; seedw.append(x >> 16)
    seed = struct.pack('<%dH' % (W * H), *seedw)
    out, rawcache = [], {}
    imgs = [i for i in man['images'] if i['format'] == 'rgb565-indexed']
    if limit: imgs = imgs[::max(1, len(imgs) // limit)]
    mark = g.brk
    for im in imgs:
        oc = im['occurrences'][0]; r = recs[oc['recordName']]
        fn = '%04d-%s.bin' % (r['index'], r['hash'])
        if fn not in rawcache: rawcache = {fn: _Path(os.path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records', fn)).read_bytes()}
        packed = rawcache[fn][oc['offset']:oc['offset'] + oc['size']]
        g.brk = mark
        res = g.alloc(len(packed)); g.uc.mem_write(res, packed)
        obj = g.alloc(0x18); g.call('GM_LoadImageResID', obj, res)
        g.uc.mem_write(g.fb, seed)
        w6 = struct.unpack('<6I', bytes(g.uc.mem_read(obj, 0x18)))
        g.call('GM_DrawEffect', dst, 0, 0, w6[0], *w6[1:], 0x10, 0, 100, 100, 0, 0xff, 5, 9)
        fb = g.fb565()
        w, h, px = _png_rgba(os.path.join(ROOT, 'public', im['src'].lstrip('/')))
        bad = drawn = 0
        for yy in range(h):
            for xx in range(w):
                i = (yy * w + xx) * 4; o = (yy * W + xx) * 2; got = fb[o] | fb[o + 1] << 8
                exp = ((px[i] >> 3) << 11 | (px[i + 1] >> 2) << 5 | px[i + 2] >> 3) if px[i + 3] else seedw[yy * W + xx]
                if exp != got: bad += 1
                if got != seedw[yy * W + xx]: drawn += 1
        out.append({'id': im['id'], 'record': oc['recordName'], 'w': w, 'h': h, 'mismatch': bad, 'drawn': drawn})
    return out

def main():
    if len(sys.argv) > 1 and sys.argv[1] == '--images':
        lim = int(sys.argv[2]) if len(sys.argv) > 2 else None
        res = image_vectors(lim)
        bad = [r for r in res if r['mismatch']]
        fx = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames', 'image-native.json')
        with open(fx, 'w') as _f:
            json.dump({'binary_sha256': hashlib.sha256(data).hexdigest(), 'checked': len(res), 'pixels': sum(r['w'] * r['h'] for r in res),
                       'imagesSha256': hashlib.sha256(''.join(r['id'] for r in res).encode()).hexdigest(),
                       'drawn': sum(r['drawn'] for r in res), 'none_drawn': [r['id'] for r in res if not r['drawn']],
                       'mismatching_images': bad}, _f, indent=0)
        print('images', len(res), 'mismatching', len(bad), bad[:5]); return
    if len(sys.argv) > 1 and sys.argv[1] == '--sprites':
        fx = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames')
        with open(os.path.join(fx, 'effect-cases.json')) as _f:
            cases = json.load(_f)['sprites']
        res = sprite_vectors(cases)
        with open(os.path.join(fx, 'sprite-native.json'), 'w') as _f:
            json.dump({'binary_sha256': hashlib.sha256(data).hexdigest(), 'seed': 0x3e, 'results': res}, _f, indent=0)
        print('sprites', len(res), [(r['ret'], r['changed']) for r in res]); return
    if len(sys.argv) > 1 and sys.argv[1] == '--text':
        fx = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames')
        with open(os.path.join(fx, 'effect-cases.json')) as _f:
            cases = json.load(_f)['texts']
        res = text_vectors(cases)
        with open(os.path.join(fx, 'text-native.json'), 'w') as _f:
            json.dump({'binary_sha256': hashlib.sha256(data).hexdigest(), 'seed': 0x3e, 'results': res}, _f, indent=0)
        print('texts', len(res), 'changed', [r['changed'] for r in res][:12]); return
    if len(sys.argv) > 1 and sys.argv[1] == '--effects':
        fx = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames')
        with open(os.path.join(fx, 'effect-cases.json')) as _f:
            cases = json.load(_f)['cases']
        res = effect_vectors(cases)
        with open(os.path.join(fx, 'effect-native.json'), 'w') as _f:
            json.dump({'binary_sha256': hashlib.sha256(data).hexdigest(), **res}, _f, indent=0)
        print('effects', len(res['results']), 'changed', sum(r['changed'] for r in res['results'])); return
    if len(sys.argv) > 1 and sys.argv[1] == '--double':
        outp = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames', 'double-image.json')
        with open(outp, 'w') as _f:
            json.dump({'binary_sha256': hashlib.sha256(data).hexdigest(), 'double': double_vectors()}, _f, indent=1)
        print('double ->', outp); return
    outp = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-minigames', 'native-traces.json')
    traces = []
    extras = {4: [4], 3: [5], 14: [5]}  # seeds that earn slot-4 success, slot-3 failure, slot-14 FAIL bit 72
    for slot in range(16):
        for seed in list(range(4)) + extras.get(slot, []):
            t = scenario(slot, seed, 300 if seed < 4 else 400)
            frames = [{'ev': f['ev'], 'now': f['now'], **frame_digest(f)} for f in t['frames']]
            traces.append({'slot': slot, 'seed': seed, 'back': t['back'], 'analog': t['analog'], 'showY': t['showY'], 'now0': t['now0'],
                           'init': {'st': t['init']['state'], 'popup': t['init']['popup'], 'timer': t['init']['timer']},
                           'rands': t['frames'][-1]['rands'] if t['frames'] else t['randInit'], 'frames': frames})
    out = {'binary_sha256': hashlib.sha256(data).hexdigest(), 'traces': traces, 'hsb': hsb_vectors(), 'anaKey': ana_vectors()}
    os.makedirs(os.path.dirname(outp), exist_ok=True)
    with open(outp, 'w') as _f:
        json.dump(out, _f, separators=(',', ':'))
    print('traces', len(traces), 'frames', sum(len(t['frames']) for t in traces), '->', outp)

if __name__ == '__main__':
    main()
