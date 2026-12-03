#!/usr/bin/env python3
"""rop4-ui-effects-cpu.py - golden vectors for the pack-4 image-draw wrappers the UI
frames call: GrpMgr::DrawImage @0x9e7a8 (-> SDKGraphics::drawImage @0x6cb20),
DrawImageMirror @0x9e73c (-> drawImage @0x6cab4), DrawImageClip @0x9adb4,
DrawEffect @0x9e6d4 -> DrawEffectClip @0x9e63c -> DrawImageRotateClip @0x9e49c /
DrawImageRotateExClip @0x9e2f0 (-> SDKGraphics::drawRegion / drawRegionRoatate).

Every call runs the SHIPPED wrapper; the leaf (drawRegion / drawRegionRoatate) is
hooked at entry and its arguments + the graphics alpha/blend bytes ([g+0x19],
[g+0x1a]) are recorded. src/render/rop4/uigfx.js must produce the same leaf
calls (tests/rop4-parity-ui-effects.test.js).
Output: tests/fixtures/rop4-parity-ui/effect-vectors.json
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402
from unicorn import UC_HOOK_CODE  # noqa: E402

RG = O.RG
OUT = os.path.join(RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'effect-vectors.json')
CONTAINERS = [1925, 1922, 1889, 2197, 1927, 2132, 1944]

LEAVES = [
    ('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)', 'r', 10),
    ('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int, int, int)', 'r2', 12),
    ('SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int)', 'rot', 10),
    ('SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int, int, int)', 'rot2', 12),
]


def sg(v):
    return v - (1 << 32) if v >= 1 << 31 else v


def main():
    o = O.Oracle(log_draws=False, fast=True)
    G = o.G
    o.step(1)
    gr = G.r32(o.canvas + 0x3c)
    children = []
    for cid in CONTAINERS:
        g = G.alloc(0x10)
        G.call('GrpMgr::LoadGbmMerGer(GbmMergeData*, int)', g, cid)
        base = G.r32(g)
        for k in range(G.rs16(g + 4)):
            children.append((cid, k, base + 0x48 * k, G.r32(base + 0x48 * k), G.r32(base + 0x48 * k + 4)))
    log = []

    def mk(kind, n):
        def fn(mu):
            log.append({'k': kind, 'a': [sg(G.reg(i) if i < 4 else G.sp_arg(i - 4)) for i in range(2, n)], 'alpha': G.r8(gr + 0x19), 'mode': G.r8(gr + 0x1a)})
        return fn
    for name, kind, n in LEAVES:
        o._entry(name, mk(kind, n))
        if kind in ('r', 'r2', 'rot', 'rot2'):
            G.stub_ret(name, 0)
    rng = random.Random(0xef7ec7)
    cases = []

    def run(fn, args, meta):
        del log[:]
        G.w8(gr + 0x19, 0xff)
        G.w8(gr + 0x1a, 0)
        G.call(fn, gr, *args)
        cases.append({'fn': meta, 'args': args[1:], 'ops': [dict(x) for x in log], 'after': [G.r8(gr + 0x19), G.r8(gr + 0x1a)]})

    def pick():
        return children[rng.randrange(len(children))]
    ANCH = [0x12, 0, 2, 4, 0x10, 0x20, 0x24, 0x30, 0x22, 0x14, 6, 0x36]
    # DrawEffectClip grid
    F = 'GrpMgr::DrawEffectClip(SDKGraphics*, SDKImage*, int, int, int, int, int, int, int, int, unsigned char, unsigned char, unsigned char, int, int)'
    for _ in range(700):
        c = pick()
        w, h = c[3], c[4]
        sx = rng.choice([0, 0, rng.randrange(0, max(1, w))])
        sy = rng.choice([0, 0, rng.randrange(0, max(1, h))])
        cw = rng.choice([w, w, max(1, w // 2), rng.randrange(1, w + 8)])
        ch = rng.choice([h, h, max(1, h // 2), rng.randrange(1, h + 8)])
        x = rng.randrange(-40, 440)
        y = rng.randrange(-40, 280)
        p1, p2 = rng.choice([(100, 100), (100, 100), (100, 100), (150, 100), (100, 50), (37, 91), (200, 200), (0, 100), (100, 0), (99, 101), (128, 64)])
        code = rng.choice([0, 1, 2, 3, 0, 1, 2])
        alpha = rng.choice([255, 255, 128, 1, 200, 0])
        mode = rng.choice([0, 0, 3, 4, 5, 7, 12])
        angle = rng.choice([0, 0, 0, 90, 180, 270, 45, 360, 10, 181])
        anchor = rng.choice(ANCH)
        run(F, [c[2], x, y, cw, ch, sx, sy, p1, p2, code, alpha, mode, angle, anchor], 'DrawEffectClip')
        cases[-1]['img'] = [c[0], c[1], w, h]
    # DrawEffect (wrapper -> clip with whole image)
    F = 'GrpMgr::DrawEffect(SDKGraphics*, SDKImage*, int, int, int, int, unsigned char, unsigned char, unsigned char, int, int)'
    for _ in range(300):
        c = pick()
        x, y = rng.randrange(-40, 440), rng.randrange(-40, 280)
        p1, p2 = rng.choice([(100, 100), (100, 100), (150, 100), (100, 50), (37, 91), (200, 200), (50, 50)])
        code, alpha, mode = rng.choice([0, 1, 2, 3]), rng.choice([255, 128, 200]), rng.choice([0, 0, 3, 5])
        angle = rng.choice([0, 0, 0, 90, 180, 270])
        anchor = rng.choice(ANCH)
        run(F, [c[2], x, y, p1, p2, code, alpha, mode, angle, anchor], 'DrawEffect')
        cases[-1]['img'] = [c[0], c[1], c[3], c[4]]
    # DrawImage / DrawImageMirror
    F = 'GrpMgr::DrawImage(SDKGraphics*, SDKImage*, int, int, int)'
    for _ in range(120):
        c = pick()
        run(F, [c[2], rng.randrange(-40, 440), rng.randrange(-40, 280), rng.choice(ANCH)], 'DrawImage')
        cases[-1]['img'] = [c[0], c[1], c[3], c[4]]
    F = 'GrpMgr::DrawImageMirror(SDKGraphics*, SDKImage*, int, int, unsigned char, int)'
    for _ in range(160):
        c = pick()
        run(F, [c[2], rng.randrange(-40, 440), rng.randrange(-40, 280), rng.choice([0, 1, 2, 3]), rng.choice(ANCH)], 'DrawImageMirror')
        cases[-1]['img'] = [c[0], c[1], c[3], c[4]]
    # DrawImageClip(g, img, x, y, a, b, c, d, e) - probe the argument roles with distinct values
    F = 'GrpMgr::DrawImageClip(SDKGraphics*, SDKImage*, int, int, int, int, int, int, int)'
    for _ in range(120):
        c = pick()
        a = [rng.randrange(-20, 300), rng.randrange(-20, 200), rng.randrange(0, 40), rng.randrange(0, 40), rng.randrange(1, 60), rng.randrange(1, 60), rng.choice(ANCH)]
        run(F, [c[2]] + a, 'DrawImageClip')
        cases[-1]['img'] = [c[0], c[1], c[3], c[4]]
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-effects-cpu.py', 'cases': cases}, _f, separators=(',', ':'))
    print(len(cases), 'cases ->', OUT, os.path.getsize(OUT))
    kinds = {}
    for c in cases:
        for op in c['ops']:
            kinds[(c['fn'], op['k'])] = kinds.get((c['fn'], op['k']), 0) + 1
    print(kinds)


if __name__ == '__main__':
    main()
