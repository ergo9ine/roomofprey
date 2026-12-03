#!/usr/bin/env python3
"""rop4-primitives-cpu.py - execute the RoP4 guest's live 2D fill primitives on a
real 400x240 RGB565 framebuffer and write the golden vectors that
tests/rop4-parity-primitives.test.js replays through src/render/rop4/prim565.js.

    python3 tools/rop-audit/rop4-primitives-cpu.py \
        [tests/fixtures/rop4-parity-primitives/native-vectors.json]

Pack 4 is a different engine from packs 1-3 (SDKGraphics / GrpMgr instead of the
DM_* family): a symbol-table + caller census of the shipped binary shows which
primitives anything actually reaches (everything else - round rects, outlines,
arcs, triangles, line wrappers - has NO caller outside its own wrapper):

  GrpMgr::DrawFillRectAlphaRGB      @0x9dc1c -> SDKGraphics::fillRect(x,y,w,h,argb) @0x68080  (46 callers)
  GrpMgr::DrawFillRect              @0x9af3c -> SDKGraphics::fillRect(x,y,w,h)      @0x68224  (18 callers)
  GrpMgr::DrawFillRectBlendingAlphaRGB @0x9c970 (blend-table fill)                            (19 callers)
  SDKGraphics::setBlendingTable     @0x63140 (18 x 1024 table at graphics+0x85)

What runs natively (unicorn): the shipped ARM code over the screen SDKGraphics
(SDKGraphics() @0x6ea70 + init(_MC_GrpContext*) @0x6e878, which builds the blend
table). Only memcpy/memset/malloc are
answered by the host. Each case seeds the framebuffer with a xorshift32 stream
(seed -> 96000 words, word = state >> 16 after each 13/17/5 step), runs one
routine and records sha256 of the resulting 565 framebuffer (little-endian
words), the number of words that changed and their bounding box.
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_guest as RG  # noqa: E402

ROOT = RG.ROOT
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-primitives', 'native-vectors.json')
W, H = 400, 240
SEEDS = [0x1234, 0x9e3779b9, 0xdeadbeef, 0x0badf00d, 0x13579bdf, 0x2468ace0, 0x7f4a7c15, 0x55aa55aa]
COLORS = [0x000000, 0xffffff, 0xff0000, 0x00ff00, 0x0000ff, 0x808080, 0x123456, 0xabcdef, 0xf8fcf8, 0x070307,
          0x645a4e, 0x222222, 0xcbc4ba, 0xff6e685c & 0xffffff, 0xe1bd76, 0x1e2217, 0x9a9d8d, 0x374430]
ALPHAS = [0, 1, 7, 8, 0x32, 0x64, 0x80, 0x96, 0xc8, 0xf7, 0xf8, 0xfe, 0xff]


def xorshift_fb(seed):
    s = seed & 0xffffffff or 1
    out = [0] * (W * H)
    for i in range(W * H):
        s ^= (s << 13) & 0xffffffff
        s ^= s >> 17
        s ^= (s << 5) & 0xffffffff
        out[i] = s >> 16
    return out


class Prims:
    def __init__(self):
        self.G = G = RG.Guest4()
        # screen descriptor for MC_grpGetScreenFrameBuffer-reading callees
        kern = G.alloc(0x700)
        self.screen = G.alloc(W * H * 2)
        G.wb(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.screen))
        G.w32(kern + 0x4f4, 16)
        G.w32(G.got(0x2d4), kern)
        G.call('SDK::GetInstance()')
        G.call('SDK::loadSDK()')  # SDKImpl::SDKImpl @0x71680 reads the screen descriptor (init @0x6e934 uses it)
        # the SCREEN graphics, exactly as SDKCanvas::paint @0x61d38 builds it:
        # SDKGraphics() ctor @0x6ea70 + init(_MC_GrpContext*) @0x6e878 over a
        # MC_grpInitContext @0xd6be0 context (the fills write through [g+4]+0x10).
        self.ctx = G.alloc(0x100)
        G.call('MC_grpInitContext', self.ctx)
        self.gr = G.alloc(0x100)
        G.call('SDKGraphics::SDKGraphics()', self.gr)
        G.call('SDKGraphics::init(_MC_GrpContext*)', self.gr, self.ctx)
        self.fb = self.screen
        self.cache = {}

    def seed_fb(self, seed):
        if seed not in self.cache:
            self.cache[seed] = struct.pack('<%dH' % (W * H), *xorshift_fb(seed))
        self.G.wb(self.fb, self.cache[seed])
        return self.cache[seed]

    def run(self, seed, fn, args):
        before = self.seed_fb(seed)
        self.G.call(fn, self.gr, *[a & 0xffffffff for a in args])
        after = self.G.rb(self.fb, W * H * 2)
        words = len(before) // 2
        b = struct.unpack('<%dH' % words, before)
        a = struct.unpack('<%dH' % words, after)
        xs = [i % W for i in range(words) if a[i] != b[i]]
        ys = [i // W for i in range(words) if a[i] != b[i]]
        return {
            'sha256': hashlib.sha256(after).hexdigest(),
            'changed': len(xs),
            'bbox': [min(xs), min(ys), max(xs), max(ys)] if xs else None,
        }


def rects(rng):
    out = [(40, 60, 160, 24), (0, 0, 400, 240), (-3, -3, 10, 10), (5, 5, 3, 3), (100, 200, 1, 1), (390, 230, 40, 40),
           (-20, 100, 60, 8), (399, 239, 1, 1), (0, 0, 0, 5), (10, 10, 5, 0), (50, 50, -4, 6), (50, 50, 6, -4),
           (200, 120, 200, 120), (-10, -10, 420, 260), (399, 0, 5, 240), (0, 239, 400, 5)]
    for _ in range(60):
        out.append((rng.randrange(-30, 420), rng.randrange(-30, 260), rng.randrange(-5, 220), rng.randrange(-5, 140)))
    return out


def main():
    P = Prims()
    G = P.G
    rng = random.Random(0x5eed4)
    cases = []

    def add(fn, args, extra=None):
        i = len(cases)
        seed = SEEDS[i % len(SEEDS)]
        res = P.run(seed, fn, args)
        cases.append({'fn': fn, 'args': [RG.s32(a) for a in args], 'seed': seed, **res, **(extra or {})})

    FA = 'SDKGraphics::fillRect(int, int, int, int, int)'
    DA = 'GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)'
    DB = 'GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)'
    rs = rects(rng)
    for i, (x, y, w, h) in enumerate(rs):
        rgb = COLORS[i % len(COLORS)]
        a = ALPHAS[i % len(ALPHAS)]
        add(FA, [x, y, w, h, (a << 24) | rgb])
        add(DA, [x, y, w, h, ((ALPHAS[(i + 5) % len(ALPHAS)]) << 24) | COLORS[(i + 3) % len(COLORS)]])
    # opaque rect with the graphics colour: setColor(rgb) then GrpMgr::DrawFillRect
    for i, (x, y, w, h) in enumerate(rs[:40]):
        rgb = COLORS[(i * 7) % len(COLORS)]
        G.call('SDKGraphics::setColor(int)', P.gr, rgb)
        add('GrpMgr::DrawFillRect(SDKGraphics*, int, int, int, int)', [x, y, w, h], {'color': rgb})
    # blend-table fills: every mode x alphas x colours
    for mode in range(18):
        for k in range(10):
            x, y, w, h = rs[(mode * 10 + k) % len(rs)]
            a = ALPHAS[(mode + k) % len(ALPHAS)]
            rgb = COLORS[(mode * 3 + k) % len(COLORS)]
            add(DB, [x, y, w, h, mode, (a << 24) | rgb])
    # clip rect + translate do NOT affect these leaves (screen bounds only): pin that
    G.call('SDKGraphics::setClip(int, int, int, int)', P.gr, 100, 100, 50, 50)
    add(FA, [90, 90, 80, 80, (0x80 << 24) | 0xff0000], {'clip': [100, 100, 50, 50]})
    add(DB, [90, 90, 80, 80, 3, (0xc8 << 24) | 0x00ff00], {'clip': [100, 100, 50, 50]})
    G.call('SDKGraphics::setClip(int, int, int, int)', P.gr, 0, 0, W, H)
    G.call('SDKGraphics::translate(int, int)', P.gr, 7, -5)
    add(FA, [10, 10, 60, 30, (0x80 << 24) | 0x0000ff], {'translate': [7, -5]})
    G.call('SDKGraphics::translate(int, int)', P.gr, -7, 5)

    table = G.rb(P.gr + 0x85, 18 * 1024)
    packs = []
    for c in sorted(set(COLORS + [rng.randrange(0x1000000) for _ in range(200)])):
        packs.append([c, G.call('MC_grpGetPixelFromRGB', (c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff) & 0xffff])
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({
            'generator': 'tools/rop-audit/rop4-primitives-cpu.py',
            'guest': os.path.relpath(RG.BIN, ROOT),
            'guestSha256': hashlib.sha256(_Path(RG.BIN).read_bytes()).hexdigest(),
            'framebuffer': {'width': W, 'height': H, 'format': 'rgb565le', 'seed': 'xorshift32 13/17/5, word = state >>> 16'},
            'cases': cases,
            'blendTable': table.hex(),
            'pack565': packs,
        }, f, separators=(',', ':'))
        f.write('\n')
    print(f'{len(cases)} cases -> {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
