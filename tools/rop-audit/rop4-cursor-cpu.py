#!/usr/bin/env python3
"""rop4-cursor-cpu.py - the pack-4 Cursor DRAW / animation / ProcCursor routines under Unicorn.

    python3 tools/rop-audit/rop4-cursor-cpu.py [out.json]    -> tests/fixtures/rop4-parity-room/cursor-frame-vectors.json

Bed: a real scene (Scene::LoadScene(163) -> Map / Camera / SpriteMgr), a REAL Cursor object (Cursor::Cursor +
Cursor::LoadRes @0x60508 loading the three sprite resources df1876..1881 through the shipped loaders) and the real
400x240 RGB565 SDKGraphics. Sequences of the shipped routines run with the cursor / camera cells randomised:

  Cursor::DrawCursor @0x5e7d8   (the foot cursor's press sprite + the idle / motion frame counters)
  Cursor::DrawEffect @0x5e6a0   (the tap ripple)
  Cursor::ProcCursor @0x5f418   (-> DoingOkKey @0x5f38c -> OnEventMsgOkKey / ChangeMapCursorDir -> OnMsgMoveEdge)
  Cursor::PressOkKey @0x5f178
  Cursor::SetCursorMot / ChangeCursor / SetShow / SetItemCursor are exercised through the cells

Stubbed BY SYMBOL (logged): Cursor::CheckObject (the hit scan is pinned by tests/rop4-parity-room-checkobject),
EventMgr::OnEventMsgOkKey / OnMsgMoveEdge / CanMoveMap, GameData::SetMissionSwitch. Recorded per step: the compared
cursor cells, the callee log, the SP_DrawSprite calls and - for draws - the sha256 of the 400x240 surface.
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT, s8, s16, s32  # noqa: E402
from unicorn import UC_HOOK_CODE  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'cursor-frame-vectors.json')
BIN = os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')
SPR = 'SpriteMgr::SP_DrawSprite(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int)'


def xorshift(seed, n):
    st = (seed & 0xffffffff) or 1
    out = []
    for _ in range(n):
        st ^= (st << 13) & 0xffffffff
        st ^= st >> 17
        st ^= (st << 5) & 0xffffffff
        out.append(st >> 16)
    return out


class Bed:
    def __init__(self):
        self.w = w = World(with_scene=163)
        g = self.g = w.g
        cG = w.cG
        self.cur = g.alloc(0x120)
        g.call('Cursor::Cursor()', self.cur)
        g.w32(cG + 0x84, self.cur)
        g.call('Cursor::LoadRes()', self.cur, count=400_000_000)
        self.base = g.rb(self.cur, 0x120)
        self.evm = g.r32(cG + 0x88)
        self.log = []
        self.calls = []
        self.canmask = 0
        S = g.stub
        S('Cursor::CheckObject()', lambda mu: (self.log.append(['checkObject']), g.ret(0)))
        S('EventMgr::OnEventMsgOkKey(unsigned char)', lambda mu: (self.log.append(['okKey', g.reg(1) & 0xff]), g.ret(0)))
        S('EventMgr::OnMsgMoveEdge(signed char)', lambda mu: (self.log.append(['moveEdge', s8(g.reg(1))]), g.ret(0)))
        S('EventMgr::CanMoveMap(signed char)', lambda mu: g.ret((self.canmask >> (s8(g.reg(1)) & 7)) & 1))
        S('GameData::SetMissionSwitch(short, signed char)',
          lambda mu: (self.log.append(['mission', s16(g.reg(1)), s8(g.reg(2))]), g.ret(0)))
        a = g.addr(SPR)

        def cb(mu, addr, size, ud):
            self.calls.append([g.reg(2) - self.cur, g.reg(3) - self.cur if g.reg(3) > self.cur else -1,
                               s8(g.sp_arg(0)), s8(g.sp_arg(1)), g.sp_arg(2) - self.cur,
                               s8(g.r8(g.sp_arg(2))), s32(g.sp_arg(3)), s32(g.sp_arg(4)), g.sp_arg(5)])
        g.uc.hook_add(UC_HOOK_CODE, cb, begin=a, end=a)

    def cells(self):
        g = self.g
        c = self.cur
        return g.rb(c, 0x2c).hex() + g.rb(c + 0x6c, 1).hex() + g.rb(c + 0xb4, 1).hex() + g.rb(c + 0xfc, 1).hex() + g.rb(c + 0x104, 8).hex()


def main():
    bed = Bed()
    g = bed.g
    w = bed.w
    cur = bed.cur
    cam = w.cam
    mp = w.map
    rnd = random.Random(20261007)
    n = 400 * 240
    cases = []
    for ci in range(220):
        g.wb(cur, bed.base)
        # camera cells the draws read: shake bytes, view origin, scroll position; map +0x7c/+0x7e
        g.w8(cam + 0xb8, rnd.choice([0, 0, 1, 2, 0xfd, 0xfa, 0xf2]))
        g.w8(cam + 0xb9, rnd.choice([0, 0, 1, 2, 0xfd, 0xfa, 0xf2]))
        g.w16(cam + 0xa, rnd.choice([0, 18, 40, 0x10]))
        g.w16(cam + 0xc, rnd.choice([0, 0, 12, 0x20]))
        g.w16(cam + 0x16, rnd.choice([0, 30, 90, 200]))
        g.w16(cam + 0x18, rnd.choice([0, 0, 10, 40]))
        sv7c, sv7e = rnd.choice([0, 0, 5, 18]), rnd.choice([0, 0, 3, 12])
        g.w16(mp + 0x7c, sv7c)
        g.w16(mp + 0x7e, sv7e)
        bed.canmask = rnd.randint(0, 15)
        init = {
            'x': rnd.randint(0, 600), 'y': rnd.randint(0, 400),
            'type': rnd.choice([0, 0, 1, 2, 2]), 'sub': rnd.choice([0, 1, 1, 2, 3]),
            'dir': rnd.choice([0, 0, 0, 1, 2, 3]), 'style': rnd.choice([0, 0, 1]),
            'c28': rnd.randint(0, 3), 'draw': rnd.choice([1, 1, 1, 0]), 'gate': rnd.choice([0x64, 0x64, 0, 1, 2, 3]),
            'evt': rnd.choice([0xffff, 0xffff, 8, 3, 0x1ff]), 'latch': rnd.choice([0, 0, 1]),
            'f6c': rnd.randint(0, 40), 'fb4': rnd.randint(0, 40), 'ffc': rnd.choice([0xff, 0xff, 0, 1, 3, 9]),
            'pstyle': rnd.choice([0, 1]), 'px': rnd.randint(0, 500), 'py': rnd.randint(0, 300), 'gd192d': rnd.choice([0, 5, 98, 99, 100]),
            'foot': rnd.choice([0x64, 0x64, 0, 1]), 'bmot': rnd.choice([0x64, 0, 2, 3]), 'cx0x23': rnd.choice([0, 1]),
        }
        # the foot cursor (type 2) keeps its sprite sub-table in range: sub 1 is the press animation, 3 the end motion
        g.w16(cur + 0xc, init['x'])
        g.w16(cur + 0xe, init['y'])
        g.w8(cur + 0x14, init['type'])
        g.w8(cur + 0x15, init['sub'])
        g.w8(cur + 0x16, init['dir'] if init['type'] != 99 else 0)
        g.w8(cur + 0x26, init['style'])
        g.w8(cur + 0x28, init['c28'])
        g.w8(cur + 0x24, init['draw'])
        g.w8(cur + 0x22, init['gate'])
        g.w16(cur + 0x20, init['evt'])
        g.w8(cur + 0x25, init['latch'])
        g.w8(cur + 0x6c, init['f6c'])
        g.w8(cur + 0xb4, init['fb4'])
        g.w8(cur + 0xfc, init['ffc'])
        g.w8(cur + 0x104, init['pstyle'])
        g.w16(cur + 0x106, init['px'])
        g.w16(cur + 0x108, init['py'])
        g.w8(cur + 0x1c, init['foot'])
        g.w8(cur + 0x1d, init['bmot'])
        g.w8(cur + 0x23, init['cx0x23'])
        gd = g.r32(w.cG + 0x90)
        g.w8(gd + 0x192d, init['gd192d'])
        eff = rnd.random() < 0.5  # the effect sprite has ONE sub per action: sub = [+0x16] must stay 0 there
        if eff:
            g.w8(cur + 0x16, 0)

        def sane():
            # the foot cursor draws action 1 of its sprite (ONE sub): [+0x16] is 0 whenever it can draw; the effect has one sub too
            if (g.r8(cur + 0x14), g.r8(cur + 0x15)) == (2, 1) or eff:
                g.w8(cur + 0x16, 0)
        sane()
        steps = []
        for si in range(rnd.randint(4, 14)):
            op = rnd.choice(['draw', 'draw', 'effect', 'proc', 'proc', 'press', 'setmot', 'poke'])
            bed.log = []
            bed.calls = []
            rec = {'op': op}
            sane()
            if op in ('draw', 'effect'):
                seed = rnd.randint(1, 0xffffffff)
                g.wb(w.fb, struct.pack('<%dH' % n, *xorshift(seed, n)))
                g.w8(w.gr + 0x19, 0xff)
                g.w8(w.gr + 0x1a, 0)
                rec['seed'] = seed
                if op == 'draw':
                    g.call('Cursor::DrawCursor(SDKGraphics*)', cur, w.gr, count=400_000_000)
                else:
                    g.call('Cursor::DrawEffect(SDKGraphics*)', cur, w.gr, count=400_000_000)
                rec['sha'] = hashlib.sha256(g.rb(w.fb, n * 2)).hexdigest()
            elif op == 'proc':
                g.call('Cursor::ProcCursor()', cur, count=100_000_000)
            elif op == 'press':
                g.call('Cursor::PressOkKey()', cur, count=100_000_000)
                rec['gd192d'] = g.r8(gd + 0x192d)
            elif op == 'setmot':
                a = [rnd.choice([0x64, 0, 1, 2]), rnd.choice([0, 1, 2, 3]), 0 if eff else rnd.choice([0, 1, 2, 3])]
                rec['args'] = a
                g.call('Cursor::SetCursorMot(unsigned char, unsigned char, unsigned char)', cur, *a)
            else:  # poke a few cells (a script / the host changing the cursor between frames)
                pk = []
                for off in rnd.sample([0x14, 0x15, 0x1c, 0x1d, 0x22, 0x24, 0x25, 0x26, 0x28, 0xfc, 0x6c, 0xb4], 3):
                    v = {0x14: rnd.choice([0, 1, 2]), 0x15: rnd.choice([0, 1, 2, 3]), 0x22: rnd.choice([0x64, 0, 1, 2, 3]),
                         0x24: rnd.choice([0, 1]), 0x25: rnd.choice([0, 1]), 0x26: rnd.choice([0, 1]), 0x28: rnd.randint(0, 5),
                         0xfc: rnd.choice([0xff, 0, 2, 5, 8]), 0x6c: rnd.randint(0, 40), 0xb4: rnd.randint(0, 40),
                         0x1c: rnd.choice([0x64, 0, 1]), 0x1d: rnd.choice([0x64, 0, 2, 3])}[off]
                    g.w8(cur + off, v)
                    pk.append([off, v])
                rec['poke'] = pk
            sane()
            rec['cells'] = bed.cells()
            rec['log'] = bed.log
            rec['calls'] = bed.calls
            steps.append(rec)
        cases.append({'cam': {'b8': g.r8(cam + 0xb8), 'b9': g.r8(cam + 0xb9), 'vx': g.r16(cam + 0xa), 'vy': g.r16(cam + 0xc),
                              'cx': g.r16(cam + 0x16), 'cy': g.r16(cam + 0x18)},
                      'map': [sv7c, sv7e], 'canmask': bed.canmask, 'init': init, 'eff': eff, 'steps': steps})
    with open(OUT, 'w') as _f:
        json.dump({'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                              'generator': 'tools/rop-audit/rop4-cursor-cpu.py'}, 'cases': cases}, _f, separators=(',', ':'))
    print(f'{len(cases)} cases -> {OUT}')


if __name__ == '__main__':
    main()
