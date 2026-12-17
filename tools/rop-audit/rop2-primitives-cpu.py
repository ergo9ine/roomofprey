#!/usr/bin/env python3
"""rop2-primitives-cpu.py — execute the RoP2 guest's DM_* drawing primitives
(and the MenuFrame / QuickMenu / EventMgr helpers built on them) on a real
240x400 RGB565 framebuffer and write the golden vectors that
tests/rop2-parity-primitives.test.js replays through
src/render/rop2/prim565.js.

    python3 tools/rop-audit/rop2-primitives-cpu.py \
        [tests/fixtures/rop2-parity-primitives/native-vectors.json]

What runs natively (unicorn, libroomofprey2.arm32 PT_LOAD segments at their
link addresses, .rel.dyn applied): DM_Initialize @0x37de8 in full
(MC_grpGetScreenFrameBuffer, MC_grpInitContext, DM_GET_FRAME_BUFFER_INFO,
DM_SetBlendingTable565, GM_Initialize) over a MIDASKernelManager whose screen
descriptor (+0x4e0: w, h, stride, depth, fb) is the only platform-owned
state, then every primitive with its real callees (MC_grpFillRect,
MC_grpDrawRect/Line, the Bresenham walkers, MC_grpPutPixel,
DM_ProcPixelBlending, ...). The only imports reached are memcpy/memset
(PLT, emulated byte-for-byte). No drawing routine is replaced.

Each case seeds the framebuffer with a xorshift32 stream (seed -> 96000
words, value = state >> 16 after each 13/17/5 step), calls one routine and
records sha256 of the resulting 565 framebuffer (little-endian words), the
number of words that changed and their bounding box.
"""
from pathlib import Path as _Path
import hashlib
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
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-primitives', 'native-vectors.json')
MEMCPY_GOT, MEMSET_GOT = 0x8bd7c, 0x8be24
W, H = 240, 400
SEEDS = [0x1234, 0x9e3779b9, 0xdeadbeef, 0x0badf00d, 0x13579bdf, 0x2468ace0, 0x7f4a7c15, 0x55aa55aa]


def xorshift_fb(seed):
    s = seed & 0xffffffff or 1
    out = [0] * (W * H)
    for i in range(W * H):
        s ^= (s << 13) & 0xffffffff
        s ^= s >> 17
        s ^= (s << 5) & 0xffffffff
        out[i] = s >> 16
    return out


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
                continue  # R_ARM_RELATIVE at base 0: the file already holds it
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if not val:
                continue
            if r['r_info_type'] == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif r['r_info_type'] == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x400000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.fb = self.alloc(W * H * 2)
        kern = self.alloc(0x700)
        uc.mem_write(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.fb))
        self.w32(kern + 0x4f4, 16)
        self.w32(SYMS['_ZN18MIDASKernelManager8instanceE']['addr'], kern)
        self.call('DM_Initialize')
        self.lcd = SYMS['_lcdG']['addr']
        self.dst = self.r32(self.lcd)
        assert self.r8(self.lcd + 0x86) == 1, 'DM_Initialize must select the 565 arm'
        self.fb_cache = {}
        self.rand_log = []
        uc.hook_add(UC_HOOK_CODE, self._um_rand, begin=SYMS['UM_Rand']['addr'], end=SYMS['UM_Rand']['addr'])
        # Text-layer callees of the box helpers (the glyphs are the HF text
        # layer, pinned elsewhere): return 0 without drawing.
        for name in ('HF_SetColor', 'ItemData_CharGetName', 'ItemData_DrawText', 'Text_getText', 'Text_getTextSize',
                     'HF_DrawTextAnchorH2', 'HF_DrawTextAnchorH'):
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, self._ret0, begin=addr, end=addr)

    def _um_rand(self, mu, addr, size, _):
        """UM_Rand(lo, hi) inclusive — the guest's generator is time-seeded, so
        the vectors fix the draw: lo + (k*7 + 3) % (hi-lo+1) for the k-th call,
        recorded so the port replays the same stream."""
        lo = struct.unpack('<i', struct.pack('<I', mu.reg_read(A.UC_ARM_REG_R0)))[0]
        hi = struct.unpack('<i', struct.pack('<I', mu.reg_read(A.UC_ARM_REG_R1)))[0]
        k = len(self.rand_log)
        v = lo + (k * 7 + 3) % (hi - lo + 1) if hi >= lo else lo
        self.rand_log.append([lo, hi, v])
        mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _ret0(self, mu, addr, size, _):
        mu.reg_write(A.UC_ARM_REG_R0, 0)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if got == MEMCPY_GOT:
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif got == MEMSET_GOT:
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
        else:
            raise RuntimeError(f'unexpected import via GOT {got:#x} @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def alloc(self, n):
        a = self.brk
        self.brk = (a + n + 15) & ~15
        self.uc.mem_write(a, b'\0' * n)
        return a

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]

    def call(self, name, *args):
        sp = self.STACK + 0x80000
        for i, v in enumerate(args):
            if i < 4:
                self.uc.reg_write((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3)[i], v & 0xffffffff)
            else:
                self.w32(sp + (i - 4) * 4, v)
        self.uc.reg_write(A.UC_ARM_REG_SP, sp)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(SYMS[name]['addr'], self.RET, count=100_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def seed_bytes(self, seed):
        if seed not in self.fb_cache:
            self.fb_cache[seed] = struct.pack('<%dH' % (W * H), *xorshift_fb(seed))
        return self.fb_cache[seed]

    def run(self, seed, name, args, dst=True):
        self.rand_log = []
        before = self.seed_bytes(seed)
        self.uc.mem_write(self.fb, before)
        self.call(name, *(([self.dst] if dst else []) + list(args)))
        after = bytes(self.uc.mem_read(self.fb, W * H * 2))
        changed, box = 0, None
        if after != before:
            a = struct.unpack('<%dH' % (W * H), after)
            b = struct.unpack('<%dH' % (W * H), before)
            xs, ys = [], []
            for i in range(W * H):
                if a[i] != b[i]:
                    changed += 1
                    xs.append(i % W)
                    ys.append(i // W)
            box = [min(xs), min(ys), max(xs) + 1, max(ys) + 1]
        out = {'sha256': hashlib.sha256(after).hexdigest(), 'changed': changed, 'box': box}
        if self.rand_log:
            out['rand'] = self.rand_log
        return out


def u32(v):
    return v & 0xffffffff


COLORS = [0x000000, 0xffffff, 0x898989, 0x575757, 0x292929, 0x383838, 0x1e2217, 0x444738, 0xe1bd76,
          0x505342, 0x717171, 0xa37c66, 0x123456, 0xff00ff, 0x07e3f9, 0x848484, 0x3d3d3d]
PCTS = [0, 1, 2, 20, 30, 0x3c, 50, 0x50, 99, 100, 101, 128, 138, 200, 255, 0x150]
MODES = list(range(18))
ALPHAS = [0, 1, 7, 8, 0x64, 0x80, 0xc8, 0xef, 0xf0, 0xf7, 0xf8, 0xfe, 0xff, 0x1ff]


def rects(rng, n):
    fixed = [
        (10, 20, 5, 3), (0, 0, 240, 400), (-3, -2, 6, 4), (236, 396, 10, 10), (-10, 5, 5, 5), (5, -10, 5, 5),
        (240, 0, 5, 5), (0, 400, 5, 5), (7, 9, 0, 5), (7, 9, 5, 0), (20, 30, -5, 4), (20, 30, 4, -5),
        (-1, -1, 242, 402), (100, 150, 1, 1), (0, 129, 240, 187), (0, 350, 240, 50), (239, 399, 1, 1),
        (-300, 10, 5, 5), (3, 3, 17, 13),
    ]
    out = list(fixed)
    while len(out) < n:
        out.append((rng.randint(-30, 250), rng.randint(-30, 410), rng.randint(-8, 60), rng.randint(-8, 60)))
    return out


def leaf_cases(rng):
    cases = []

    def add(fn, args):
        cases.append({'fn': fn, 'args': args})

    for i, (x, y, w, h) in enumerate(rects(rng, 40)):
        add('DM_FillRectRGB', [x, y, w, h, COLORS[i % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 40)):
        for pct in PCTS if i < 3 else [PCTS[(i * 5) % len(PCTS)]]:
            add('DM_FillRectAlphaRGB', [x, y, w, h, pct, COLORS[(i + pct) % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 30)):
        for mode in MODES if i < 2 else [MODES[(i * 7) % 18]]:
            add('DM_FillRectBlendingRGB', [x, y, w, h, mode, COLORS[(i + mode) % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 30)):
        combos = [(m, a) for m in MODES for a in ALPHAS] if i < 1 else [(MODES[(i * 5) % 18], ALPHAS[i % len(ALPHAS)])]
        for mode, alpha in combos:
            add('DM_FillRectBlendingAlphaRGB', [x, y, w, h, mode, alpha, COLORS[(i + mode + alpha) % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 30) + [(5, 5, 1, 1), (5, 5, 1, 7), (5, 5, 7, 1), (5, 5, 2, 2), (5, 5, 0, 0), (5, 5, -1, -1)]):
        add('DM_DrawRectRGB', [x, y, w, h, COLORS[i % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 25) + [(5, 5, 1, 1), (5, 5, 2, 2), (5, 5, 1, 6)]):
        add('DM_DrawRectAlphaRGB', [x, y, w, h, PCTS[i % len(PCTS)], COLORS[i % len(COLORS)]])
    for i, (x, y, w, h) in enumerate(rects(rng, 25) + [(5, 5, 1, 1), (5, 5, 2, 2)]):
        add('DM_DrawRectBlendingAlphaRGB', [x, y, w, h, MODES[i % 18], ALPHAS[i % len(ALPHAS)], COLORS[i % len(COLORS)]])
    rr = [
        (2, 2, 20, 12, 4), (2, 2, 20, 12, 5), (2, 2, 20, 16, 8), (10, 10, 20, 20, 4), (30, 40, 0x7f, 0xb, 5),
        (30, 60, 0x2a, 0x11, 4), (5, 5, 6, 6, 4), (5, 5, 3, 3, 4), (5, 5, 8, 8, 0), (5, 5, 8, 8, -2),
        (-3, -3, 12, 12, 4), (232, 392, 12, 12, 4), (100, 100, 1, 1, 1), (100, 100, 2, 2, 1), (50, 50, 30, 9, 9),
        (0, 0, 240, 400, 6), (60, 200, 20, 20, 10), (60, 200, 21, 21, 10), (7, 300, 36, 18, 3), (7, 330, 22, 22, 11),
    ]
    for i, (x, y, w, h, r) in enumerate(rr):
        for pct in [100, 0xff, 0x50, 0x3c, 1, 0, 200] if i < 6 else [[100, 0xff, 0x50, 0x3c][i % 4]]:
            add('DM_FillRoundRectRGB', [x, y, w, h, r, pct, COLORS[(i + pct) % len(COLORS)]])
    for _ in range(40):
        add('DM_FillRoundRectRGB', [rng.randint(-20, 240), rng.randint(-20, 400), rng.randint(-4, 50), rng.randint(-4, 50),
                                    rng.randint(-2, 14), rng.choice([100, 0xff, 0x50, 0x3c, 7, 180]), rng.choice(COLORS)])
    lines = [(10, 10, 50, 10), (10, 10, 10, 50), (50, 10, 10, 10), (10, 50, 10, 10), (10, 10, 50, 30), (10, 10, 30, 50),
             (50, 30, 10, 10), (30, 50, 10, 10), (10, 30, 50, 10), (10, 50, 30, 10), (50, 10, 10, 30), (30, 10, 10, 50),
             (5, 5, 5, 5), (-10, -10, 20, 20), (230, 390, 260, 420), (0, 0, 239, 399), (100, 100, 101, 140),
             (100, 100, 140, 101), (100, 100, 60, 99), (100, 100, 99, 60)]
    for i, (x1, y1, x2, y2) in enumerate(lines):
        add('DM_DrawLineRGB', [x1, y1, x2, y2, COLORS[i % len(COLORS)]])
    for _ in range(20):
        add('DM_DrawLineRGB', [rng.randint(-40, 280), rng.randint(-40, 440), rng.randint(-40, 280), rng.randint(-40, 440), rng.choice(COLORS)])
    for (x, y, w, h, block) in [(0, 0, 240, 400, 2), (0, 0, 240, 400, 7), (0, 0, 240, 400, 16), (0, 0, 240, 400, 1),
                                (10, 20, 50, 33, 5), (0, 0, 240, 400, 40), (0, 0, 240, 400, 3), (5, 7, 96, 64, 8)]:
        add('DM_ProdLcdMosaic', [x, y, w, h, block])
    return cases


ALIGNS = [0, 9, 0x11, 0x12, 0x14, 0x21, 0x22, 0x24, 2, 4, 0x10, 0x20]


def composite_cases(rng):
    """MenuFrame / QuickMenu helpers: native args only (no dst — they read
    _lcdG themselves)."""
    cases = []

    def add(fn, args):
        cases.append({'fn': fn, 'args': args, 'dst': False})

    for style in [0, 1, 2, -1, 5]:
        for (x, y, w, h, pct) in [(0, 137, 240, 196, 0x3c), (0, 177, 240, 40, 0x50), (0, 150, 240, 84, 0x50), (10, 20, 100, 5, 100),
                                  (-5, -3, 30, 7, 0x3c), (0, 380, 240, 40, 0x50), (0, 0x7ffe, 240, 10, 0x50), (3, 5, 20, 1, 0x64)]:
            add('MenuFrame_drawPopupFrame_XYWH', [x, y, w, h, style, pct])
    for (x, y, w, h, line, body, pct) in [(40, 60, 160, 24, 0x151611, 0x9a9d8d, 0x64), (5, 5, 3, 3, 0xffffff, 0x123456, 0x50),
                                          (0, 0, 240, 400, 0x898989, 0x000000, 0x3c), (-3, -3, 10, 10, 0xe1bd76, 0x1e2217, 100),
                                          (100, 200, 1, 1, 0xffffff, 0xffffff, 100), (100, 200, 2, 2, 0xffffff, 0x404040, 0x50),
                                          (55, 150, 130, 50, 0x374430, 0x7d846a, 0x32)]:
        add('MenuFrame_drawRoundLineRect', [x, y, w, h, line, body, pct])
    for i, align in enumerate(ALIGNS):
        add('MenuFrame_drawSelRectColor', [120, 246, 66, 16, align, 0x444738, 0xe1bd76, [0x64, 0x3c, 0x50, 100][i % 4]])
        add('MenuFrame_drawMenuSelRect', [120, 200 + i, 160, 20 + i, align, i & 1])
        add('MenuFrame_drawEdgeDrawBox', [120, 323, 123, 18, align, [0x3c, 0x64][i % 2], 0x4b4d4b, 0x151611])
        add('MenuFrame_drawSideGraBox', [120, 300, 200, 20, align, [0x3c, 0x50, 0x64][i % 3]])
    for pct in [100, 0x50, 0x3c, 20]:
        add('MenuFrame_drawSelRectColor', [39, 250, 161, 16, 9, 0x6d7867, 0xdeead3, pct])
    for (x, y, w, h) in [(0, 0, 6, 2), (-4, 390, 20, 20), (230, 10, 20, 5), (5, 5, 2, 2)]:
        add('MenuFrame_drawSelRectColor', [x, y, w, h, 0, 0x1e2217, 0x505342, 0x50])
        add('MenuFrame_drawEdgeDrawBox', [x, y, w, h, 0, 0x50, 0x898989, 0x292929])
        add('MenuFrame_drawSideGraBox', [x, y, w + 14, h, 0, 0x50])
    for y in [346, 0x154, 300, 399, 400, 0, -5]:
        add('MenuFrame_drawItemDscBox', [y])
    for (x, y, count, index, h) in [(228, 60, 10, 1, 250), (228, 60, 10, 10, 250), (228, 60, 10, 4, 250), (228, 60, 3, 2, 100),
                                    (228, 60, 300, 7, 250), (0, 3, 5, 5, 20), (238, 390, 4, 2, 30), (100, 100, 1, 1, 50)]:
        add('MenuFrame_drawScrollBar', [x, y, count, index, h])
    for d in range(6):
        for (x, y) in [(50, 50), (-2, -1), (236, 397)]:
            add('MenuFrame_drawArrow', [x, y, d])
    for (x, y, w, h, pct) in [(40, 60, 22, 22, 0x64), (60, 80, 22, 22, 0x50), (0, 0, 22, 22, -1)]:
        add('QuickMenu_drawSelRoundRect', [x, y, w, h, pct])
    for y in [326, 2, 300, 399, -3]:
        for fade in [0, 20, 40, 60, 80, -20]:
            add('EventMgr_drawDscBox', [y, fade])
    for (x, y, side) in [(0, 310, 1), (0, 310, 0), (5, 20, 1), (5, 20, 0), (230, 10, 0), (-10, 400, 1)]:
        for fade in [0, 20, 40, 60, 80, 100, -20, 0x7f]:
            add('EventMgr_drawNameBox', [x, y, 7, side, fade])
    return cases


def pixel_vectors(g, rng):
    """DM_ProcPixelBlending @0x3319c on single 565 words (the arc leaf of
    DM_FillRoundRectRGB): [src, dst, mode, alpha, out]."""
    buf = g.alloc(4)
    out = []
    alphas = [0, 1, 7, 8, 100, 200, 247, 248, 254, 255]
    for i in range(3000):
        src, dst = rng.randrange(0x10000), rng.randrange(0x10000)
        mode = i % 18
        alpha = alphas[i % len(alphas)] if i < 1800 else rng.randrange(256)
        g.uc.mem_write(buf, struct.pack('<HH', src, dst))
        g.call('DM_ProcPixelBlending', buf, buf + 2, mode, alpha)
        out.append([src, dst, mode, alpha, struct.unpack('<H', bytes(g.uc.mem_read(buf + 2, 2)))[0]])
    return out


def pack_vectors(g, rng):
    """MC_grpGetPixelFromRGB @0x77e68 (depth 16): [0xRRGGBB, word] — the
    pen HF_SetColor / DM_SetFgColor store for every fill and glyph."""
    colors = sorted(set(COLORS + [0x7ea74a, 0xc32811, 0xd78330, 0xc69f59, 0x955dc4, 0x7f7f7f, 0x5e5f5c, 0x4b4d4b,
                                  0x080808, 0x0e110c, 0x3b5e41, 0x324130, 0x151611, 0x9a9d8d, 0x7b7e6e, 0x6d7867, 0xdeead3,
                                  0x303125, 0x191817, 0x9c9a9c, 0x3c3c3c, 0x999999, 0x5c7949, 0x6e6e6e, 0x2f2f2f,
                                  0x7d846a, 0x374430, 0xfdff9a, 0x4c4c4c, 0x0c0e0c, 0x7a7d6d, 0x333333, 0x646464,
                                  0x464646, 0x9c9c9c, 0x660c0c, 0x515149, 0x373737, 0x555f57, 0x777777, 0x3f3f3f,
                                  0x0e0e0e, 0x2c3735, 0x495b58, 0x0000a0, 0x7a7d6d, 0x444444, 0x5c5c5c]
                     + [rng.randrange(0x1000000) for _ in range(200)]))
    return [[c, g.call('MC_grpGetPixelFromRGB', (c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff) & 0xffff] for c in colors]


def _rel(path):
    try:
        return os.path.relpath(path, ROOT)
    except ValueError:  # --out on another drive: relpath cannot cross drives
        return os.path.abspath(path)


def main():
    g = Guest()
    rng = random.Random(0x5eed2)
    cases = leaf_cases(rng) + composite_cases(rng)
    out = []
    for i, c in enumerate(cases):
        seed = SEEDS[i % len(SEEDS)]
        res = g.run(seed, c['fn'], [u32(a) for a in c['args']], dst=c.get('dst', True))
        out.append({'fn': c['fn'], 'args': c['args'], 'seed': seed, **res})
    pixels = pixel_vectors(g, rng)
    packs = pack_vectors(g, rng)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump({
            'generator': 'tools/rop-audit/rop2-primitives-cpu.py',
            'guest': _rel(BIN).replace(os.sep, '/'),
            'guestSha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
            'framebuffer': {'width': W, 'height': H, 'format': 'rgb565le', 'seed': 'xorshift32 13/17/5, word = state >>> 16'},
            'cases': out,
            'procPixelBlending': pixels,
            'pack565': packs,
        }, f, separators=(',', ':'))
        f.write('\n')
    print(f'{len(out)} cases -> {_rel(OUT)}')


if __name__ == '__main__':
    main()
