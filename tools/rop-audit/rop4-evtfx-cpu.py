#!/usr/bin/env python3
"""rop4-evtfx-cpu.py - run the pack-4 EventMgr screen-tone / mosaic lane under Unicorn and write the
golden vectors tests/rop4-parity-room-evtfx.test.js replays through src/game/rop4/evtfx4.js.

    python3 tools/rop-audit/rop4-evtfx-cpu.py [out.json]            (the lane -> evtfx-vectors.json)
    python3 tools/rop-audit/rop4-evtfx-cpu.py draw [out.json]       (PostRender / PreRender plans -> evtfx-draw-vectors.json)

Natively executed (.analysis/rop4/native/libroomofprey4.arm32, rop4_world_env.World): EventMgr::SetPTone
@0x7de60, ChangePTone @0x7df30, SetSTone @0x7df98, ChangeSTone @0x7e06c, SetMosaic @0x7e738 and the per-frame
EventMgr::ProcEvt @0x7e0e0 with their real callee (__aeabi_idiv @0xe09dc). Nothing is stubbed. Compared after
every call: the EventMgr cells +0x750..+0x77f (the tone / mosaic bank) - the whole 0x30-byte window.
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT  # noqa: E402

BIN = os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')
MODE = 'draw' if len(sys.argv) > 1 and sys.argv[1] == 'draw' else 'lane'
_args = [a for a in sys.argv[1:] if a != 'draw']
OUT = _args[0] if _args else os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'evtfx-draw-vectors.json' if MODE == 'draw' else 'evtfx-vectors.json')
WIN = 0x750
LEN = 0x30


def gen_case(rnd, idx):
    ops = []
    S8 = lambda: rnd.choice([0, 1, 2, 5, 10, 20, 50, 70, 85, 100, 101, 120, -1, -5, -100, rnd.randint(-128, 127)])  # noqa: E731
    for _ in range(rnd.randint(10, 60)):
        r = rnd.random()
        if r < 0.08:
            ops.append(['skip', rnd.choice([0, 0, 0, 1])])
        elif r < 0.20:
            ops.append([rnd.choice(['EventMgr::SetPTone', 'EventMgr::SetSTone']), rnd.choice([0, 1]), rnd.randint(0, 0xffffff),
                        S8(), rnd.choice([1, 2, 5, 10, 20, 0, -3, S8()]), rnd.choice([0, 0, 1, 3, 5, 17])])
        elif r < 0.30:
            ops.append([rnd.choice(['EventMgr::ChangePTone', 'EventMgr::ChangeSTone']), S8(), S8(), rnd.choice([1, 2, 5, 10, 20, 0, -2, S8()])])
        elif r < 0.36:
            ops.append(['EventMgr::SetMosaic', rnd.choice([0, 1, 2, 3, -1]), rnd.choice([1, 2, 5, 10, 20, 50, 98, 99, 0, -4, S8()])])
        elif r < 0.42:
            ops.append(['poke', rnd.choice([0x765, 0x767, 0x775, 0x768, 0x76f, 0x776, 0x75e, 0x76c, 0x774, 0x764]), rnd.randint(0, 255)])
        else:
            ops.append(['loop', rnd.randint(1, 40)])
    return {'label': f'evtfx {idx}', 'ops': ops}


def main():
    w = World()
    g = w.g
    em = g.r32(w.cG + 0x88)
    rnd = random.Random(20261004)
    out = []
    for i in range(500):
        c = gen_case(rnd, i)
        g.wb(em + WIN, b'\0' * LEN)
        g.w8(em + 0x7c5, 0)
        trace = []
        for o in c['ops']:
            name, a = o[0], o[1:]
            if name == 'skip':
                g.w8(em + 0x7c5, a[0])
            elif name == 'poke':
                g.w8(em + a[0], a[1])
            elif name == 'loop':
                for _ in range(a[0]):
                    g.call('EventMgr::ProcEvt()', em)
            elif name in ('EventMgr::SetPTone', 'EventMgr::SetSTone'):
                # (bool on, int color, signed char a, signed char b, signed char mode)
                g.call(name + '(bool, int, signed char, signed char, signed char)', em, a[0], a[1], a[2], a[3], a[4])
            elif name in ('EventMgr::ChangePTone', 'EventMgr::ChangeSTone'):
                g.call(name + '(signed char, signed char, signed char)', em, *a)
            elif name == 'EventMgr::SetMosaic':
                g.call(name + '(signed char, signed char)', em, *a)
            else:
                raise SystemExit('unknown op ' + name)
            trace.append([name, g.rb(em + WIN, LEN).hex()])
        dig = hashlib.sha256(json.dumps(trace, separators=(',', ':')).encode()).hexdigest()[:16]
        out.append({**c, 'digest': dig})
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                       'generator': 'tools/rop-audit/rop4-evtfx-cpu.py', 'window': [WIN, LEN]},
            'cases': out,
        }, _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


def draw_main():
    """EventMgr::PostRender @0x8a464 / PreRender @0x8a924 with the cells randomised: the shipped routines run
    with every non-tone callee stubbed (UI draws, Map::DrawMap, TickEvent) and the three graphics callees the tone /
    mosaic arms reach recorded (GrpMgr::DrawFillRectAlphaRGB / DrawFillRectBlendingAlphaRGB / ProdLcdMosaic)."""
    w = World()
    g = w.g
    cG = w.cG
    em = g.r32(cG + 0x88)
    cam = g.alloc(0xf8)
    g.w32(cG + 0x98, cam)
    pop = g.alloc(0x100)
    g.w32(cG + 0x8c, pop)
    log = []

    def rec(name, nargs):
        def fn(mu):
            log.append([name] + [g.reg(i) & 0xffffffff for i in range(nargs)])
            g.ret(0)
        return fn
    g.stub('GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)', rec('fillA', 6))
    g.stub('GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)', rec('fillB', 7))
    g.stub('GrpMgr::ProdLcdMosaic(SDKGraphics*, int, int, int, int, int)', rec('mosaic', 6))
    quiet = ['EventMgr::DrawPostRouteSelect(SDKGraphics*)', 'EventMgr::DrawAlphaLine(SDKGraphics*)', 'EventMgr::DrawText(SDKGraphics*)',
             'EventMgr::DrawShowTitle(SDKGraphics*)', 'EventMgr::DrawFocusLine(SDKGraphics*)', 'EventMgr::DrawEyePlay(SDKGraphics*)',
             'EventMgr::DrawSelect(SDKGraphics*)', 'EventMgr::DrawParEff()', 'EventMgr::DrawNormalFace(SDKGraphics*)',
             'EventMgr::DrawTextBackGround(SDKGraphics*)', 'EventMgr::DrawCloseUp(SDKGraphics*)', 'EventMgr::DrawScreenEffect(SDKGraphics*)',
             'EventMgr::DrawOffScreen(SDKGraphics*)', 'EventMgr::DrawStaff(SDKGraphics*)', 'EventMgr::DrawPreRouteSelect(SDKGraphics*)',
             'EventMgr::DrawGameOver(SDKGraphics*)', 'EventMgr::DrawEpBuyPop(SDKGraphics*)', 'EventMgr::DrawBattleBack(SDKGraphics*)',
             'EventMgr::DrawBattleComponent(SDKGraphics*)', 'EvtPopup::IsSelectPopup()', 'EvtPopup::IsEvtPopup()',
             'GameData::DrawTimer(SDKGraphics*, bool)', 'Map::DrawTape(SDKGraphics*)', 'Map::DrawMap(SDKGraphics*, bool)',
             'Map::EffDrawMap(SDKGraphics*, signed char, short)', 'GameData::GetPlayTimePause()', 'MiniGame::MiniGame_Render(SDKGraphics*)',
             'QTE::draw(SDKGraphics*)', 'EventMgr::IsTalkState()']
    for n in quiet:
        g.stub_ret(n, 0)
    g.stub_ret('EventMgr::TickEvent()', 1)
    sg = lambda v: v - (1 << 32) if v & 0x80000000 else v  # noqa: E731

    def decode(e):
        # fillA [x,y,w,h,argb]; fillB [x,y,w,h,mode,argb]; mosaic [x,y,w,h,block]  (gr dropped, rects signed)
        k, a = e[0], e[2:]
        if k == 'fillA':
            return [k, sg(a[0]), sg(a[1]), sg(a[2]), sg(a[3]), a[4]]
        if k == 'fillB':
            return [k, sg(a[0]), sg(a[1]), sg(a[2]), sg(a[3]), a[4] & 0xff, a[5]]
        return [k, sg(a[0]), sg(a[1]), sg(a[2]), sg(a[3]), sg(a[4])]
    rnd = random.Random(20261006)
    out = []
    for i in range(400):
        g.wb(em + 0x700, b'\0' * 0xc0)
        for off, v in ((0xbb, 1), (0x141, 0xff), (0x1d8, 0xff), (0x18c, 0xff), (0x2ce, 0xff), (0xc8, 0xff), (0xc9, 0xff)):
            g.w8(em + off, v)
        g.w8(em + 0x7c5, 0)
        for off in (0x751, 0x318, 0xba, 0x31a, 0xf7, 0xf4, 0x319, 0x398):
            g.w8(em + off, 0)
        g.w8(em + 0x398, 0xff)
        view = [rnd.choice([0, 0, 5, -3, 40]), rnd.choice([0, 0, 7, 11]), rnd.choice([360, 400, 300, 123]), rnd.choice([240, 200, 77])]
        for k, v in enumerate(view):
            g.w16(cam + 2 + 2 * k, v)
        cells = {}
        S8 = lambda: rnd.choice([0, 1, 2, 5, 10, 20, 50, 70, 85, 100, 101, 120, -1, -5, -100, rnd.randint(-128, 127)])  # noqa: E731
        for on, mode, alpha, color, target in ((0x75c, 0x75d, 0x75e, 0x760, 0x766), (0x769, 0x76a, 0x76c, 0x770, 0x76e)):
            g.w8(em + on, rnd.choice([0, 1, 1, 1]))
            g.w8(em + mode, rnd.choice([0, 0, 1, 3, 5, 17, 18, 0x80]))
            g.w16(em + alpha, rnd.choice([0, 100, 50, 33, 255, 0xffff, rnd.randint(0, 0xffff)]) & 0xffff)
            g.w32(em + color, rnd.randint(0, 0xffffffff))
            g.w8(em + target, S8() & 0xff)
        g.w8(em + 0x774, rnd.choice([0, 0, 1, 30, 44, 100, 101, 0x80, 0xff, rnd.randint(0, 255)]))
        cellhex = g.rb(em + 0x750, 0x30).hex()
        res = {}
        for fn_name, sym in (('post', 'EventMgr::PostRender(SDKGraphics*)'), ('pre', 'EventMgr::PreRender(SDKGraphics*)')):
            del log[:]
            g.w8(em + 0xbb, 1)
            g.call(sym, em, w.gr, count=5_000_000)
            res[fn_name] = [decode(e) for e in log]
        out.append({'cells': cellhex, 'view': view, **res})
    with open(OUT, 'w') as _f:
        json.dump({'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                              'generator': 'tools/rop-audit/rop4-evtfx-cpu.py draw', 'window': [0x750, 0x30]}, 'cases': out},
                  _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


if __name__ == '__main__':
    draw_main() if MODE == 'draw' else main()
