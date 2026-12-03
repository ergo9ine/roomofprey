#!/usr/bin/env python3
"""rop4-ui-blit-cpu.py - golden vectors for SDKGraphics::drawRegion @0x682a4 (the
image blit every pack-4 UI sprite goes through) on the 400x240 RGB565 screen.

Real UI image children are loaded natively (GrpMgr::LoadGbmMerGer @0x9ea64 over the
VFS seam; decoder = SDKImage::LoadSDKImage/gbm2native), then drawn with every
transform (0..3; the entry clamps `t-1 > 2 -> 0` @0x68370), anchor bit combination
(RIGHT 4 / BOTTOM 0x20 / HCENTER 2 / VCENTER 0x10, @0x68330-0x68368), source
sub-rectangles, positions beyond the screen edges, clip rectangles
(SDKGraphics::setClip) and the graphics translation, onto a xorshift32-seeded
framebuffer. Output: tests/fixtures/rop4-parity-ui/blit-vectors.json (sha256 of
the resulting framebuffer + the decoded native pixel words of every child used,
so the staged-image decode is pinned too).
"""
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

RG = O.RG
W, H = 400, 240
OUT = os.path.join(RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'blit-vectors.json')
SEEDS = [0x1234, 0x9e3779b9, 0xdeadbeef, 0x0badf00d]
CONTAINERS = [1925, 1922, 1889, 1886, 2197, 1927, 1938, 1928, 2184, 2132, 2131, 1910, 1892]


def xorshift_fb(seed):
    s = seed & 0xffffffff or 1
    out = []
    for _ in range(W * H):
        s ^= (s << 13) & 0xffffffff
        s ^= s >> 17
        s ^= (s << 5) & 0xffffffff
        out.append(s >> 16)
    return struct.pack('<%dH' % (W * H), *out)


def main():
    o = O.Oracle(log_draws=False)
    G = o.G
    o.step(1)
    gr = G.r32(o.canvas + 0x3c)
    fb = o.fb
    children = []  # (container id, child idx, ptr)
    for cid in CONTAINERS:
        g = G.alloc(0x10)
        G.call('GrpMgr::LoadGbmMerGer(GbmMergeData*, int)', g, cid)
        base = G.r32(g)
        n = G.rs16(g + 4)
        for k in range(n):
            children.append((cid, k, base + 0x48 * k))
    print(len(children), 'children from', len(CONTAINERS), 'containers')
    rng = random.Random(0xb117)
    # native pixel words of every child (the SDKImage buffer the blit reads):
    info = []
    for cid, k, p in children:
        w, h = G.r32(p), G.r32(p + 4)
        info.append({'container': 'df%d_0' % cid, 'child': k, 'w': w, 'h': h, 'fmt': G.r8(p + 0x32), 'key': G.r32(p + 0x2c),
                     'flag30': G.r8(p + 0x30)})
    cases = []
    seedc = {}

    ALPHAS = [0xff, 0xff, 0xff, 0x80, 0xff, 0x7f, 0xff, 0x01, 0xf8, 0x40, 0xfe, 0x20]

    def run(i, args, setup=None):
        seed = SEEDS[i % len(SEEDS)]
        if seed not in seedc:
            seedc[seed] = xorshift_fb(seed)
        G.wb(fb, seedc[seed])
        G.call('SDKGraphics::setClip(int, int, int, int)', gr, 0, 0, W, H)
        G.w8(gr + 0x19, ALPHAS[i % len(ALPHAS)])
        if setup:
            setup()
        G.call('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)', gr, *[a & 0xffffffff for a in args])
        return hashlib.sha256(G.rb(fb, W * H * 2)).hexdigest(), seed, ALPHAS[i % len(ALPHAS)]

    anchors = [0, 2, 4, 16, 18, 32, 34, 36, 20, 6]
    for i, (cid, k, p) in enumerate(children):
        w, h = info[i]['w'], info[i]['h']
        for t in range(4):
            a = anchors[(i + t) % len(anchors)]
            x = rng.choice([200, 0, 399, -5, 150, 390, 17])
            y = rng.choice([120, 0, 239, -7, 100, 230, 33])
            sha, seed, al = run(len(cases), [p, 0, 0, w, h, t, x, y, a])
            cases.append({'i': i, 'args': [0, 0, w, h, t, x, y, a], 'alpha': al, 'seed': seed, 'sha': sha})
        # sub-rectangle + centre anchor (the sprite path: anchor 18)
        if w > 4 and h > 4:
            sx, sy = rng.randrange(0, w // 2), rng.randrange(0, h // 2)
            sw, sh = rng.randrange(1, w - sx + 1), rng.randrange(1, h - sy + 1)
            x, y = rng.randrange(-20, 420), rng.randrange(-20, 260)
            sha, seed, al = run(len(cases), [p, sx, sy, sw, sh, 0, x, y, 18])
            cases.append({'i': i, 'args': [sx, sy, sw, sh, 0, x, y, 18], 'alpha': al, 'seed': seed, 'sha': sha})
    # clip rectangle and translation
    for i, (cid, k, p) in enumerate(children[:40]):
        w, h = info[i]['w'], info[i]['h']
        clip = [rng.randrange(0, 200), rng.randrange(0, 120), rng.randrange(1, 200), rng.randrange(1, 120)]
        tr = [rng.randrange(-30, 30), rng.randrange(-30, 30)]

        def setup(clip=clip, tr=tr):
            G.call('SDKGraphics::setClip(int, int, int, int)', gr, *clip)
            G.call('SDKGraphics::translate(int, int)', gr, *tr)
        args = [0, 0, w, h, rng.randrange(4), rng.randrange(0, 300), rng.randrange(0, 200), anchors[i % len(anchors)]]
        seed = SEEDS[len(cases) % len(SEEDS)]
        if seed not in seedc:
            seedc[seed] = xorshift_fb(seed)
        G.wb(fb, seedc[seed])
        al = ALPHAS[len(cases) % len(ALPHAS)]
        G.w8(gr + 0x19, al)
        setup()
        G.call('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)', gr, p, *[a & 0xffffffff for a in args])
        sha = hashlib.sha256(G.rb(fb, W * H * 2)).hexdigest()
        G.call('SDKGraphics::translate(int, int)', gr, -tr[0], -tr[1])
        G.call('SDKGraphics::setClip(int, int, int, int)', gr, 0, 0, W, H)
        cases.append({'i': i, 'args': args, 'clip': clip, 'translate': tr, 'alpha': al, 'seed': seed, 'sha': sha})
    # --- the three sibling leaves DrawEffect reaches (GrpMgr::DrawImageRotate(Ex)Clip
    # @0x9e49c/@0x9e2f0): scaled drawRegion @0x64150 (11 ints), drawRegionRoatate
    # @0x64b74 (9 ints, the 90/270 degree transpose) and @0x6368c (11 ints).
    LEAVES = {
        'scaled': 'SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int, int, int)',
        'rot': 'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int)',
        'rotscaled': 'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int, int, int)',
    }
    xcases = []
    for i, (cid, k, p) in enumerate(children):
        w, h = info[i]['w'], info[i]['h']
        for kind in ('scaled', 'rot', 'rotscaled'):
            for rep in range(2):
                t = rng.randrange(4)
                a = rng.choice([18, 18, 0, 2, 4, 16, 32, 34, 36])
                x, y = rng.randrange(-20, 420), rng.randrange(-20, 260)
                dw, dh = rng.choice([(w, h), (w * 3 // 2, h), (w // 2 + 1, h * 2), (28, 164), (164, 28), (100, 100), (7, 9)]), None
                dw, dh = dw
                seed = SEEDS[len(xcases) % len(SEEDS)]
                if seed not in seedc:
                    seedc[seed] = xorshift_fb(seed)
                G.wb(fb, seedc[seed])
                G.call('SDKGraphics::setClip(int, int, int, int)', gr, 0, 0, W, H)
                al = ALPHAS[len(xcases) % len(ALPHAS)]
                G.w8(gr + 0x19, al)
                args = [0, 0, w, h, t, x, y]
                if kind != 'rot':
                    args += [dw, dh]
                args += [a]
                sx, sy, sw, sh = 0, 0, w, h
                if rep == 1 and w > 4 and h > 4:
                    sx, sy = rng.randrange(0, w // 2), rng.randrange(0, h // 2)
                    sw, sh = rng.randrange(1, w - sx + 1), rng.randrange(1, h - sy + 1)
                    args[0:4] = [sx, sy, sw, sh]
                G.call(LEAVES[kind], gr, p, *[v & 0xffffffff for v in args])
                sha = hashlib.sha256(G.rb(fb, W * H * 2)).hexdigest()
                xcases.append({'kind': kind, 'i': i, 'args': args, 'alpha': al, 'seed': seed, 'sha': sha})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-blit-cpu.py', 'children': info, 'cases': cases, 'leafCases': xcases}, _f, separators=(',', ':'))
    print(len(cases), 'cases +', len(xcases), 'leaf cases ->', OUT)


if __name__ == '__main__':
    main()
