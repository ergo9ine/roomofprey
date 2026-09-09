#!/usr/bin/env python3
"""rop4-world-cpu.py — run the pack-4 native Cursor / world-input routines under
Unicorn and write the golden vectors tests/rop4-parity-world.test.js replays
through src/game/rop4/cursormove4.js.

    python3 tools/rop-audit/rop4-world-cpu.py cursor [out.json]

The bed is the room camera bed (real Camera::* and Scene::InitVar code, fake Map
with the photo size) plus a REAL Cursor object: after Cursor::InitValue @0x5f02c
the cells are randomised and a random sequence of the shipped cursor routines is
run — Cursor::MoveX/MoveY @0x5f890/@0x5f558, MoveTouchX/Y/XY @0x6040c/@0x5f7dc/
@0x6030c, MoveDirectX/Y, CheckMapEdge @0x5f254, MoveCenter @0x5efb4,
CheckCursorInsideMap @0x5e4d0, TouchCheckInsideGameFrame @0x5e284 and
MoveAndCheck @0x5feac (d-pad step / key-hold acceleration). Platform callees are
stubbed by deterministic models mirrored by the JS replay:
  Cursor::CheckObject()        -> logged (the hit scan is the caller's)
  EventMgr::CanMoveMap(dir)    -> (canmask >> dir) & 1
  GameImpl::getAppTime()       -> the per-step time list (last value repeats)
After every step the cursor block (0x110 bytes), the first 0x30 camera bytes, the
return value, the callee log and the _cVar +0x28/+0x2c cells are recorded.
"""
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT, s8, s16, s32  # noqa: E402

FIX = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-world')
CUR_SIZE = 0x120
CUR_KEEP = 0x110
CAM_KEEP = 0x30


class CursorBed:
    def __init__(self):
        self.w = World()
        g = self.g = self.w.g
        cG = self.w.cG
        self.cam = g.alloc(0xf8)
        self.map = g.alloc(0x80)
        self.img = g.alloc(0x40)
        self.cur = g.alloc(CUR_SIZE)
        self.evm = g.r32(cG + 0x88)
        g.w32(cG + 0x94, self.map)
        g.w32(cG + 0x98, self.cam)
        g.w32(cG + 0x84, self.cur)
        g.w32(self.map + 0xc, self.img)
        self.log = []
        self.canmask = 0
        self.times = [0]
        S = g.stub
        S('Cursor::CheckObject()', lambda mu: (self.log.append(['checkObject']), g.ret(0)))

        def can_move(mu):
            d = s8(g.reg(1))
            v = (self.canmask >> (d & 7)) & 1
            self.log.append(['canMove', d, v])
            g.ret(v)
        S('EventMgr::CanMoveMap(signed char)', can_move)

        def app_time(mu):
            v = self.times[0] if len(self.times) == 1 else self.times.pop(0)
            self.log.append(['appTime', v])
            g.ret(v)
        S('GameImpl::getAppTime()', app_time)
        # platform callees the camera setters may reach (never exercised by the
        # cursor routines, stubbed so a stray call fails loudly instead of running)
        g.stub_ret('UtilMgr::UM_Rand(int, int)', 0)

    def reset(self, imgW, imgH):
        g = self.g
        g.wb(self.cam, b'\0' * 0xf8)
        g.wb(self.map, b'\0' * 0x80)
        g.w32(self.map + 0xc, self.img)
        g.w32(self.img, imgW)
        g.w32(self.img + 4, imgH)
        g.w16(self.map + 6, imgW)
        g.w16(self.map + 8, imgH)
        g.w8(self.evm + 0x7c5, 0)
        g.call('Scene::InitVar()')
        g.wb(self.cur, b'\0' * CUR_SIZE)
        g.call('Cursor::InitValue()', self.cur)
        self.log = []

    def cur_hex(self):
        return self.g.rb(self.cur, CUR_KEEP).hex()

    def cam_hex(self):
        return self.g.rb(self.cam, CAM_KEEP).hex()


def cursor_vectors(rnd):
    bed = CursorBed()
    g = bed.g
    cVar = g.cVar
    out = {'format': 'roomofprey4-parity-world-cursor-v1', 'cases': []}
    dims = [(324, 240), (400, 240), (421, 240), (399, 240), (360, 240), (361, 241), (300, 200), (500, 300),
            (400, 400), (360, 480), (1000, 700), (359, 239), (600, 240)]
    for case_id in range(260):
        iw, ih = rnd.choice(dims)
        bed.reset(iw, ih)
        cam = bed.cam
        cur = bed.cur
        init_value = {'cam': bed.cam_hex(), 'cur': bed.cur_hex()}  # right after Cursor::InitValue
        mx, my = g.r16(cam + 0x12), g.r16(cam + 0x14)
        g.w8(cam + 0x26, rnd.choice([0, 1, 1]) if mx else rnd.choice([0, 0, 1]))
        g.w8(cam + 0x27, rnd.choice([0, 1, 1]) if my else rnd.choice([0, 0, 1]))
        g.w16(cam + 0x16, rnd.randint(0, mx))
        g.w16(cam + 0x18, rnd.randint(0, my))
        # cursor cells (the box cells +4/+6/+8/+0xa stay at the InitValue values
        # for half the cases, random insets for the rest)
        if rnd.random() < 0.5:
            g.w16(cur + 4, rnd.choice([0x28, 10, 60, 100]))
            g.w16(cur + 6, rnd.choice([g.r16(cur + 6), 200, 300, 50]))
            g.w16(cur + 8, rnd.choice([0x14, 5, 40, 80]))
            g.w16(cur + 0xa, rnd.choice([g.r16(cur + 0xa), 150, 100, 30]))
        g.w8(cur + 0, rnd.choice([0, 0, 1, 2, 3]))
        g.w16(cur + 0xc, rnd.randint(0, iw + 20))
        g.w16(cur + 0xe, rnd.randint(0, ih + 20))
        g.w8(cur + 0x14, rnd.choice([0, 1, 2, 3]))
        g.w8(cur + 0x15, rnd.choice([0, 1, 2, 3]))
        g.w8(cur + 0x16, rnd.choice([0, 1, 2, 3]))
        g.w8(cur + 0x1c, rnd.choice([0x64, 0x64, 0, 1, 2, 3]))
        g.w8(cur + 0x1d, rnd.choice([0x64, 0, 1, 2, 3]))
        g.w8(cur + 0x1e, rnd.choice([0, 1, 2, 3]))
        g.w8(cur + 0x22, rnd.choice([0x64, 0x64, 0, 1, 2, 3]))
        g.w8(cur + 0x24, rnd.choice([1, 1, 1, 0]))
        g.w8(cur + 0x25, rnd.choice([0, 0, 1]))
        g.w8(cur + 0x28, rnd.choice([0, 1]))
        g.w8(cur + 0x10a, rnd.choice([0, 0, 1]))
        for off in (0x6c, 0xb4):
            g.w8(cur + off, rnd.randint(1, 9))
        t0 = rnd.randint(1000, 4_000_000_000)
        hold = rnd.choice([0, 0, t0 - 100, t0 - 499, t0 - 500, t0 - 501, t0 - 2000])
        g.w32(cVar + 0x2c, hold & 0xffffffff)
        g.w8(cVar + 0x28, rnd.choice([0, 0, 0, 1]))
        case = {
            'imgW': iw, 'imgH': ih, 'initValue': init_value,
            'init': {'cam': bed.cam_hex(), 'cur': bed.cur_hex(), 'cvar28': g.r8(cVar + 0x28), 'cvar2c': g.r32(cVar + 0x2c)},
            'steps': [],
        }
        for _ in range(rnd.randint(6, 30)):
            bed.log = []
            bed.canmask = rnd.randint(0, 15)
            r = rnd.random()
            args = []
            if r < 0.18:
                op, sym = 'moveX', 'Cursor::MoveX(short, bool)'
                args = [rnd.choice([0, rnd.randint(-70, 70), rnd.randint(-8, 8)]), rnd.choice([0, 1])]
                ret = g.call(sym, cur, args[0], args[1])
            elif r < 0.36:
                op, sym = 'moveY', 'Cursor::MoveY(short, bool)'
                args = [rnd.choice([0, rnd.randint(-70, 70), rnd.randint(-8, 8)]), rnd.choice([0, 1])]
                ret = g.call(sym, cur, args[0], args[1])
            elif r < 0.44:
                op = 'moveTouchX'
                args = [rnd.randint(-10, 420)]
                ret = g.call('Cursor::MoveTouchX(short)', cur, args[0])
            elif r < 0.52:
                op = 'moveTouchY'
                args = [rnd.randint(-10, 260)]
                ret = g.call('Cursor::MoveTouchY(short)', cur, args[0])
            elif r < 0.62:
                op = 'moveTouchXY'
                args = [rnd.randint(-10, 420), rnd.randint(-10, 260)]
                ret = g.call('Cursor::MoveTouchXY(short, short)', cur, args[0], args[1])
            elif r < 0.67:
                op = 'moveDirectX'
                args = [rnd.randint(0, 450)]
                ret = g.call('Cursor::MoveDirectX(short)', cur, args[0])
            elif r < 0.72:
                op = 'moveDirectY'
                args = [rnd.randint(0, 300)]
                ret = g.call('Cursor::MoveDirectY(short)', cur, args[0])
            elif r < 0.77:
                op = 'checkMapEdge'
                ret = g.call('Cursor::CheckMapEdge()', cur)
            elif r < 0.82:
                op = 'moveCenter'
                args = [rnd.choice([0, 1])]
                ret = g.call('Cursor::MoveCenter(bool)', cur, args[0])
            elif r < 0.86:
                op = 'checkCursorInsideMap'
                ret = g.call('Cursor::CheckCursorInsideMap()', cur)
            elif r < 0.90:
                op = 'touchInside'
                args = [rnd.randint(-10, 420), rnd.randint(-10, 260)]
                ret = g.call('Cursor::TouchCheckInsideGameFrame(short, short)', cur, args[0], args[1])
            else:
                op = 'moveAndCheck'
                direction = rnd.choice([0, 1, 2, 3, 3, 0, 5])
                base = rnd.choice([t0, g.r32(cVar + 0x2c) + rnd.choice([0, 300, 499, 500, 501, 900])])
                times = [base & 0xffffffff, (base + rnd.choice([0, 0, 0, 700])) & 0xffffffff]
                if rnd.random() < 0.3:
                    g.w8(cVar + 0x28, 1)
                if rnd.random() < 0.3:
                    g.w32(cVar + 0x2c, rnd.choice([0, (base - rnd.choice([100, 499, 500, 501, 3000])) & 0xffffffff]))
                bed.times = list(times)
                args = [direction, times, g.r8(cVar + 0x28), g.r32(cVar + 0x2c)]
                ret = g.call('Cursor::MoveAndCheck(signed char)', cur, direction)
            out_ret = ret & 0xffffffff
            case['steps'].append({
                'op': op, 'args': args, 'ret': out_ret, 'canmask': bed.canmask, 'log': list(bed.log),
                'cur': bed.cur_hex(), 'cam': bed.cam_hex(), 'cvar28': g.r8(cVar + 0x28), 'cvar2c': g.r32(cVar + 0x2c),
            })
            if op in ('moveTouchX', 'moveTouchY', 'moveTouchXY', 'touchInside'):
                pass
        out['cases'].append(case)
    return out


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'cursor'
    rnd = random.Random(0x40c4a4)
    if mode == 'cursor':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'cursor-vectors.json')
        data = cursor_vectors(rnd)
    else:
        raise SystemExit('unknown mode')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path))


if __name__ == '__main__':
    main()
