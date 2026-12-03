#!/usr/bin/env python3
"""rop3-primitives-cpu.py — execute the RoP3 guest's DM_* drawing primitives
(and the MenuFrame / Constant / QuickMenu / MainMenu helpers built on them) on
a real 240x400 RGB565 framebuffer and write the golden vectors that
tests/rop3-parity-primitives.test.js replays through src/render/rop3/prim565.js.

    python3 tools/rop-audit/rop3-primitives-cpu.py \
        [tests/fixtures/rop3-parity-primitives/native-vectors.json]

Same method as tools/rop-audit/rop2-primitives-cpu.py, against pack 3's own
binary (.analysis/rop3/native/guest3.arm32, symbols from its .symtab):
DM_Initialize @0x3f5e0 runs in full over a MIDASKernelManager whose screen
descriptor (+0x4e0: w, h, stride, depth, fb — MC_grpGetScreenFrameBuffer
@0x9260c `add r0,r0,#0x4e0`) is the only platform-owned state, then every
primitive runs with its real callees. Only memcpy/memset are reached through
the PLT (emulated byte-for-byte). Text-layer callees are stubbed to return 0.

The leaf case list (rects, colours, percents, modes, alphas, lines) is the
pack-2 generator's, seeded identically, so the two packs' vectors are
directly comparable.
"""
from pathlib import Path as _Path
import hashlib
import importlib.util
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
BIN = os.path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-primitives', 'native-vectors.json')
W, H = 240, 400

_spec = importlib.util.spec_from_file_location('rop2prims', os.path.join(ROOT, 'tools', 'rop-audit', 'rop2-primitives-cpu.py'))
R2 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(R2)
SEEDS, COLORS, ALIGNS = R2.SEEDS, R2.COLORS, R2.ALIGNS


def load_syms(elf):
    out = {}
    for s in elf.get_section_by_name('.symtab').iter_symbols():
        if s['st_value'] and s.name and not s.name.startswith('$'):
            out.setdefault(s.name, s['st_value'])
    return out


class Guest(R2.Guest):
    def __init__(self):  # noqa: D401 — pack-3 loader, same contract as pack 2's
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
        self.syms = load_syms(elf)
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
        # GOT slots of the two imports the primitives reach (.rel.plt JUMP_SLOT).
        relplt = elf.get_section_by_name('.rel.plt')
        dst = elf.get_section(relplt['sh_link'])
        self.got = {}
        for r in relplt.iter_relocations():
            self.got[r['r_offset']] = dst.get_symbol(r['r_info_sym']).name
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x400000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt3, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.fb = self.alloc(W * H * 2)
        kern = self.alloc(0x700)
        uc.mem_write(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.fb))
        self.w32(kern + 0x4f4, 16)
        self.w32(self.syms['_ZN18MIDASKernelManager8instanceE'], kern)
        self.call('DM_Initialize')
        self.lcd = self.syms['_lcdG']
        self.alloc_ready = True
        self.dst = self.r32(self.lcd)
        assert self.r8(self.lcd + 0x86) == 1, 'DM_Initialize must select the 565 arm'
        # DM_BoxBlurLCD565 writes a scratch frame at [[_lcdG+4]+0x10] (the
        # off-screen buffer) and memcpys it back: give that slot a buffer.
        off = self.alloc(0x40)
        self.w32(off + 0x10, self.alloc(W * H * 2))
        self.w32(self.lcd + 4, off)
        self.fb_cache = {}
        self.rand_log = []
        uc.hook_add(UC_HOOK_CODE, self._um_rand, begin=self.syms['UM_Rand'], end=self.syms['UM_Rand'])
        for name in ('HF_SetColor', 'Text_getText', 'Text_getTextSize', 'HF_DrawTextAnchorH2', 'HF_DrawTextAnchorH',
                     'HF_DrawText', 'HF_DrawTextAnchor', 'HF_DrawOutlineTextAnchor', 'HF_DrawOutlineText'):
            if name in self.syms:
                uc.hook_add(UC_HOOK_CODE, self._ret0, begin=self.syms[name], end=self.syms[name])

    def _plt3(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        name = self.got.get(got)
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if name == 'memcpy':
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif name == 'memset':
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
        else:
            raise RuntimeError(f'unexpected import {name} via GOT {got:#x} @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def call(self, name, *args):
        sp = self.STACK + 0x80000
        for i, v in enumerate(args):
            if i < 4:
                self.uc.reg_write((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3)[i], v & 0xffffffff)
            else:
                self.w32(sp + (i - 4) * 4, v)
        self.uc.reg_write(A.UC_ARM_REG_SP, sp)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        addr = self.syms[name] if isinstance(name, str) else name
        self.uc.emu_start(addr, self.RET, count=100_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)


def composite_cases(rng):
    """Pack-3 MenuFrame / Constant / QuickMenu helpers the UI reaches (native
    args only; they read _lcdG themselves)."""
    cases = []

    def add(fn, args):
        cases.append({'fn': fn, 'args': args, 'dst': False})

    for (x, y, w, h, line, body, pct) in [(40, 60, 160, 24, 0x151611, 0x9a9d8d, 0x64), (5, 5, 3, 3, 0xffffff, 0x123456, 0x50),
                                          (0, 0, 240, 400, 0x898989, 0x000000, 0x3c), (-3, -3, 10, 10, 0xe1bd76, 0x1e2217, 100),
                                          (100, 200, 1, 1, 0xffffff, 0xffffff, 100), (100, 200, 2, 2, 0xffffff, 0x404040, 0x50),
                                          (55, 150, 130, 50, 0x374430, 0x7d846a, 0x32), (20, 170, 200, 60, 0, 0, 0x50)]:
        add('MenuFrame_drawRoundLineRect', [x, y, w, h, line, body, pct])
    # Constant_drawBorderRect @0x345bc (x, y, w, h, t, colour, pct): top/left/
    # right/bottom DM_FillRectAlphaRGB bands; Constant_fillBorderRect @0x344a4
    # (x, y, w, h, t, colour, fill, pct) adds the inner body;
    # Constant_drawBorderRectBlending @0x34d1c (x, y, w, h, t, colour, mode);
    # Constant_drawRoundRect @0x34c58 (x, y, w, h, colour): four DM_FillRect.
    rects = [(10, 20, 100, 40, 1), (0, 0, 240, 400, 2), (-3, -3, 9, 9, 1), (100, 100, 1, 1, 1), (30, 150, 180, 26, 1),
             (5, 5, 3, 3, 2), (20, 300, 200, 60, 3), (60, 60, 0, 10, 1)]
    for i, (x, y, w, h, t) in enumerate(rects):
        col = COLORS[i % len(COLORS)]
        fill = COLORS[(i + 5) % len(COLORS)]
        pct = [100, 0x50, 0x3c, 0xff, 1, 0][i % 6]
        add('Constant_drawBorderRect', [x, y, w, h, t, col, pct])
        add('Constant_fillBorderRect', [x, y, w, h, t, col, fill, pct])
        add('Constant_drawBorderRectBlending', [x, y, w, h, t, col, [3, 5, 0, 14, 7, 1][i % 6]])
        add('Constant_drawRoundRect', [x, y, w, h, col])
    for n in [2, 0, 1, 3, 4, 5]:
        cases.append({'fn': 'DM_BoxBlurLCD', 'args': [n]})
    return cases


def blend_leaf_cases(g, rng):
    """GM_DrawImageBlendingClip565 @0x607b0 (the DM_DrawEffect / SP wide-part
    blending leaf) on a seeded framebuffer with a synthetic 8-bit indexed
    image + 565 palette (index 0 -> word 0 = transparent). Args (r0..r3 +
    stack): dst, x, y, w, h, fmt|stride<<16, srcH, palette, data, 0, 0,
    srcX, srcY, flip, blend, alpha, anchor."""
    out = []
    for k, (w, h, flip, blend, alpha, x, y) in enumerate([
            (9, 7, 0x10, 0, 0x7f, 20, 30), (9, 7, 0x10, 0, 0xff, 20, 30), (9, 7, 0x10, 0, 0x01, 20, 30),
            (16, 5, 0x10, 3, 0xc8, 100, 200), (13, 11, 0x10, 5, 0x80, 3, 5), (13, 11, 8, 0, 0x7f, 40, 50),
            (13, 11, 4, 4, 0x64, 60, 70), (13, 11, 0x0c, 7, 0xf7, 70, 80), (6, 6, 0x10, 0, 0xf8, -2, -3),
            (6, 6, 0x10, 14, 0x40, 236, 396), (31, 3, 0x10, 1, 0x7f, 100, 100), (5, 9, 0x10, 17, 0x33, 50, 300)]):
        pal = [0] + [rng.randrange(1, 0x10000) for _ in range(15)]
        data = bytes(rng.randrange(16) for _ in range(w * h))
        pa = g.alloc(32)
        g.uc.mem_write(pa, struct.pack('<16H', *pal))
        da = g.alloc(w * h)
        g.uc.mem_write(da, data)
        seed = SEEDS[k % len(SEEDS)]
        args = [x, y, w, h, 0 | (w << 16), h, pa, da, 0, 0, 0, 0, flip, blend, alpha, 9]
        res = g.run(seed, 'GM_DrawImageBlendingClip565', [R2.u32(a) for a in args], dst=True)
        out.append({'fn': 'GM_DrawImageBlendingClip565', 'w': w, 'h': h, 'x': x, 'y': y, 'flip': flip, 'blend': blend,
                    'alpha': alpha, 'palette': pal, 'data': data.hex(), 'seed': seed, **res})
    return out


def pixel_vectors(g, rng):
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
    colors = sorted(set(COLORS + [rng.randrange(0x1000000) for _ in range(200)]))
    return [[c, g.call('MC_grpGetPixelFromRGB', (c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff) & 0xffff] for c in colors]


def main():
    g = Guest()
    rng = random.Random(0x5eed2)
    cases = R2.leaf_cases(rng)
    # DM_ProdLcdMosaic is the pack-2 mosaic leaf; keep it (same seeded draw).
    comp = composite_cases(rng)
    out = []
    for i, c in enumerate(cases + comp):
        seed = SEEDS[i % len(SEEDS)]
        try:
            res = g.run(seed, c['fn'], [R2.u32(a) for a in c['args']], dst=c.get('dst', True))
        except Exception as exc:  # a helper that needs state we do not model
            res = {'error': str(exc)}
        out.append({'fn': c['fn'], 'args': c['args'], 'seed': seed, **res})
    leaf = blend_leaf_cases(g, random.Random(0x1eaf))
    pixels = pixel_vectors(g, rng)
    packs = pack_vectors(g, rng)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({
            'generator': 'tools/rop-audit/rop3-primitives-cpu.py',
            'guest': os.path.relpath(BIN, ROOT),
            'guestSha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
            'framebuffer': {'width': W, 'height': H, 'format': 'rgb565le', 'seed': 'xorshift32 13/17/5, word = state >>> 16'},
            'cases': out,
            'procPixelBlending': pixels,
            'pack565': packs,
            'blendLeaf': leaf,
        }, f, separators=(',', ':'))
        f.write('\n')
    print(f'{len(out)} cases -> {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
