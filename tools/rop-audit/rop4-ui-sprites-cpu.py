#!/usr/bin/env python3
"""rop4-ui-sprites-cpu.py - golden vectors for the pack-4 sprite players the frames use:
SpriteMgr::SP_DrawSprite_Res @0xca404 -> SP_DrawSpriteEff @0xc9f2c (plain, override and
flipped variants) over real definitions loaded by SP_LoadSpriteRes @0xcb094, and
SpriteMgr::SP_DrawSpriteAuto @0xc9a44 (UI components). Every call runs the shipped
routine; the leaf drawRegion calls (and the frame byte written back) are recorded.
Output: tests/fixtures/rop4-parity-ui/sprite-vectors.json
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

RG = O.RG
OUT = os.path.join(RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'sprite-vectors.json')
PAIRS = [(2198, 2197), (1225, 901), (1226, 902), (1227, 903), (1228, 904), (1229, 905), (1879, 1876), (1880, 1877),
         (1881, 1878), (2135, 2123)]
LEAVES = [
    ('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)', 'r', 10),
    ('SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int, int, int)', 'r2', 12),
    ('SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int)', 'rot', 10),
    ('SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int, int, int)', 'rot2', 12),
]


def sg(v):
    return v - (1 << 32) if v >= 1 << 31 else v


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def main():
    o = O.Oracle(log_draws=False, fast=True)
    G = o.G
    o.step(1)
    gr = G.r32(o.canvas + 0x3c)
    sm = G.r32(G.cGVar + 0xb4)  # SpriteMgr*
    log = []
    imgrefs = {}

    def mk(kind, n):
        def fn(mu):
            img = G.reg(1)
            log.append({'k': kind, 'img': img, 'a': [sg(G.reg(i) if i < 4 else G.sp_arg(i - 4)) for i in range(2, n)],
                        'alpha': G.r8(gr + 0x19), 'mode': G.r8(gr + 0x1a)})
        return fn
    for name, kind, n in LEAVES:
        o._entry(name, mk(kind, n))
        G.stub_ret(name, 0)
    rng = random.Random(0x5e11)
    cases = []
    for defid, imgid in PAIRS:
        res = G.alloc(0x100)
        G.call('SpriteMgr::SP_LoadSpriteRes(tag_Sprite_Resource*, short, short)', sm, res, defid, imgid)
        ncont = G.r32(res)  # relImgCount
        merger = G.r32(res + 0x44)
        # image pointer -> (container index, child)
        owners = {}
        for ci in range(ncont):
            base = G.r32(merger + 8 * ci)
            cnt = G.rs16(merger + 8 * ci + 4)
            for k in range(cnt):
                owners[base + 0x48 * k] = (ci, k, G.r32(base + 0x48 * k), G.r32(base + 0x48 * k + 4))
        actions = s8(G.call('SpriteMgr::SP_GetActionCnt(tag_Sprite*)', sm, res))
        info = {'def': defid, 'img': imgid, 'containers': ncont, 'actions': actions}
        calls = 0
        for _ in range(260):
            if actions <= 0:
                break
            action = rng.randrange(actions)
            sub = rng.choice([0, 0, 0, 1])
            mx = s8(G.call('SpriteMgr::SP_GetMaxFrame(tag_Sprite*, signed char, signed char)', sm, res, action, sub))
            if mx < 0:
                continue
            frame = rng.choice([rng.randrange(0, mx + 1), rng.randrange(0, mx + 1), mx + 1, -1, 0])
            x, y = rng.randrange(-30, 430), rng.randrange(-30, 270)
            sA, sB = rng.choice([(-1, -1)] * 5 + [(3, 128), (-1, 100), (4, -1), (0, 255)])
            ref = G.alloc(8)
            G.w8(ref, frame & 0xff)
            del log[:]
            G.w8(gr + 0x19, 0xff)
            G.w8(gr + 0x1a, 0)
            G.call('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)',
                   sm, gr, res, action, sub, ref, x, y, 0x12, sA & 0xffff, sB & 0xffff)
            ops = [{'k': e['k'], 'a': e['a'], 'alpha': e['alpha'], 'mode': e['mode'], 'cont': owners.get(e['img'], (None,))[0],
                    'child': owners.get(e['img'], (None, None))[1]} for e in log]
            cases.append({'fn': 'Res', 'def': defid, 'img': imgid, 'action': action, 'sub': sub, 'frame': frame, 'x': x, 'y': y,
                          'sA': sA, 'sB': sB, 'flip': False, 'ops': ops, 'frameAfter': s8(G.r8(ref))})
            # the same through the flipped wrapper SP_DrawMirrorSprite @0xca464 (merger passed explicitly)
            G.w8(ref, frame & 0xff)
            del log[:]
            G.call('SpriteMgr::SP_DrawMirrorSprite(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int)',
                   sm, gr, res, merger, action, sub, ref, x, y, 0x12)
            ops = [{'k': e['k'], 'a': e['a'], 'alpha': e['alpha'], 'mode': e['mode'], 'cont': owners.get(e['img'], (None,))[0],
                    'child': owners.get(e['img'], (None, None))[1]} for e in log]
            cases.append({'fn': 'Mirror', 'def': defid, 'img': imgid, 'action': action, 'sub': sub, 'frame': frame, 'x': x, 'y': y,
                          'sA': -1, 'sB': -1, 'flip': True, 'ops': ops, 'frameAfter': s8(G.r8(ref))})
            calls += 1
        info['calls'] = calls
        print(info)
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-sprites-cpu.py', 'cases': cases}, _f, separators=(',', ':'))
    print(len(cases), 'cases ->', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
