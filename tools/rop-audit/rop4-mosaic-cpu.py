#!/usr/bin/env python3
"""rop4-mosaic-cpu.py - run GrpMgr::ProdLcdMosaic @0x9d688 (the EventMgr::PostRender mosaic, @0x8a61c) under
Unicorn on a real 400x240 RGB565 SDKGraphics and write tests/fixtures/rop4-parity-room/mosaic-vectors.json
(replayed by tests/rop4-parity-room-evtfx.test.js through src/render/rop4/roomfx.js).

    python3 tools/rop-audit/rop4-mosaic-cpu.py [out.json]

The surface is filled with xorshift32 noise, `UtilMgr::UM_Rand` is the deterministic LCG every room bed uses
(s = s * 0x41c64e6d + 0x3039; lo + (s >> 16) % (hi - lo + 1), exactly UtilMgr::UM_Rand @0xd286c - the JS replay
mirrors it), the routine itself, its callees (MC_grpFillRect, MC_grpSetContext, SDKGraphics::GetFrameBuf,
__aeabi_idiv / idivmod) run as shipped ARM code. Recorded per case: the rand calls, the whole-surface sha256.
"""
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT, s32  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'mosaic-vectors.json')


def xorshift_words(seed, n):
    st = (seed & 0xffffffff) or 1
    out = []
    for _ in range(n):
        st ^= (st << 13) & 0xffffffff
        st ^= st >> 17
        st ^= (st << 5) & 0xffffffff
        out.append(st >> 16)
    return out


def main():
    w = World()
    g = w.g
    rnd = random.Random(20261005)
    state = {'rng': 0, 'log': []}

    def rand(mu):
        lo, hi = s32(g.reg(0)), s32(g.reg(1))
        state['rng'] = (state['rng'] * 0x41c64e6d + 0x3039) & 0xffffffff
        v = lo + (state['rng'] >> 16) % (hi - lo + 1)
        state['log'].append([lo, hi, v])
        g.ret(v)
    g.stub('UtilMgr::UM_Rand(int, int)', rand)
    n = 400 * 240
    cases = []
    rects = [(0, 0, 360, 240), (0, 0, 400, 240), (0, 0, 360, 240), (0, 0, 360, 240)]
    for i in range(160):
        seed = rnd.randint(1, 0xffffffff)
        if i < 40:
            x, y, ww, hh = rects[i % len(rects)]
            blk = rnd.choice([30, 37, 44, 51, 58, 65, 72, 79, 86, 93, 100, 30, 100, 31, 99, 45, 60, 8, 12, 2, 1, 3, 7])
        else:
            x = rnd.randint(0, 120)
            y = rnd.randint(0, 80)
            ww = rnd.randint(1, 400 - x)
            hh = rnd.randint(1, 240 - y)
            blk = rnd.choice([1, 2, 3, 4, 5, 7, 8, 10, 12, 15, 16, 20, 24, 30, 31, 45, 50, 60, 64, 77, 90, 100, 128])
        rng0 = rnd.randint(0, 0xffffffff)
        state['rng'] = rng0
        state['log'] = []
        words = xorshift_words(seed, n)
        g.wb(w.fb, struct.pack('<%dH' % n, *words))
        g.call('GrpMgr::ProdLcdMosaic(SDKGraphics*, int, int, int, int, int)', w.gr, x, y, ww, hh, blk, count=400_000_000)
        cases.append({'seed': seed, 'rng': rng0, 'rect': [x, y, ww, hh], 'block': blk, 'rands': state['log'][:],
                      'sha256': hashlib.sha256(g.rb(w.fb, n * 2)).hexdigest()})
    with open(OUT, 'w') as _f:
        json.dump({'format': 'roomofprey4-parity-room-mosaic-v1', 'cases': cases}, _f, separators=(',', ':'))
    print(f'{len(cases)} cases -> {OUT}')


if __name__ == '__main__':
    main()
