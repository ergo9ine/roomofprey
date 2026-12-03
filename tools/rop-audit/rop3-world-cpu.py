#!/usr/bin/env python3
"""rop3-world-cpu.py — run the RoP3 guest's map CAMERA and world CURSOR
routines under Unicorn and write the golden vectors that
tests/rop3-parity-room-camera.test.js replays through src/game/rop3/world3.js.

    python3 tools/rop-audit/rop3-world-cpu.py [out.json] [--dump traces.json]

What runs natively (.analysis/rop3/native/guest3.arm32, rop3_world_guest.py):
every Map_* camera setter, Map_procCamera @0x766f0, Map_procMovingCamera
@0x76604, Map_MoveGapXY, Map_initVar @0x71600 and the Cursor_* routines
(initValue, moveX/Y, moveDirect*, forTouchMove*, procCursor, setNextMove,
moveAndCheck, pressOkKey, doingOkKey, drawCursor, checkMapEdge, checkObject,
setItemCursor, changeCursor, changeItem, changeHandCursor, moveCenter) with
their REAL internal callees. The platform/game callees outside the camera +
cursor blocks are stubbed with deterministic models that the JS replay mirrors
exactly (and logs in call order):
  UM_Rand             LCG s = s*1664525+1013904223, lo + (s>>16) % (hi-lo+1)
  SP_getMaxFrame      ((bank*7 + action*3 + dir) % 6) + 1   (bank 2 = scroll)
  SP_drawSprite       logs the paint, returns the native clamp (frame>max|<0 -> 0)
  Objects_getEvtObjCol  per-case collision tables (doors / nors / zones)
  EventMgr_canMoveMap per-case 4-bit mask
  EventMgr_curScrCheck / OnEventMsgOkKey / onMsgMoveEdge, GameFrame_(R)TimerPause,
  ParticleGenerate, Item_drawCursorItem, SP_loadSpResS / SP_releaseSpResS,
  Map_loadPinLight / Map_freePinLight, SM_Vibrator, GameData_changeUseItem /
  initUseChar  -> logged
  Item_getCountAll, GameData_getCashSwitch, MC_knlCurrentTime -> per-case values
The compared state after every call: the whole 0x104-byte camera block, the
whole 0x26-byte cursor block, _iCameraState, _iCameraMoveType, both
_sprCursor frames, _isDoubleClick, _lMouseCTime, _isFastMotionSet,
_iPlayMotCnt, _isCursorAllert, _bCursorCheckPoint and the callee log.
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_world_guest import Guest, ROOT, BIN, s8, s16, s32  # noqa: E402

OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-camera', 'native-vectors.json')
args = [a for a in sys.argv[1:]]
DUMP = None
if '--dump' in args:
    i = args.index('--dump')
    DUMP = args[i + 1]
    del args[i:i + 2]
if args:
    OUT = args[0]


def maxframe(bank, action, dir_):
    return ((bank * 7 + (action & 0xff) * 3 + (dir_ & 0xff)) % 6) + 1


class World:
    def __init__(self):
        g = self.g = Guest()
        self.cam = g.alloc(0x104)
        self.map = g.alloc(0xbc)
        self.cur = g.alloc(0x26)
        g.w32(g.addr('_iIDCamera'), self.cam)
        g.w32(g.addr('_iIDMap'), self.map)
        g.w32(g.addr('_iIDCursor'), self.cur)
        self.spr = g.addr('_sprCursor')
        self.em = g.addr('_eventManager')
        self.lcd = g.addr('_lcdG')
        self.log = []
        self.in_draw = False
        self.case = None
        self.rng = 0
        S = g.stub

        def rand(gg):
            lo, hi = s32(gg.reg(0)), s32(gg.reg(1))
            self.rng = (self.rng * 1664525 + 1013904223) & 0xffffffff
            return lo + (self.rng >> 16) % (hi - lo + 1)
        S('UM_Rand', rand)

        def bank_of(p):
            if p == self.spr + 8:
                return 0
            if p == self.spr + 0x44 + 8:
                return 1
            if p == self.cam + 0x90:
                return 2
            if p == self.cam + 0x30:
                return 3
            if p == self.map + 0x54:
                return 4
            raise RuntimeError(f'unknown sprite {p:#x}')
        S('SP_getMaxFrame', lambda gg: maxframe(bank_of(gg.reg(0)), gg.reg(1), gg.reg(2)) & 0xffffffff)

        def draw(gg):
            bank = bank_of(gg.reg(0))
            action, dir_ = s32(gg.reg(2)), s32(gg.reg(3))
            frame = s8(gg.stack_arg(0))
            x, y = s32(gg.stack_arg(1)), s32(gg.stack_arg(2))
            m = s8(maxframe(bank, action, dir_))
            f = 0 if (frame > m or frame < 0) else frame
            self.log.append(['spr', bank, s8(action), s8(dir_), f, x, y])
            return f
        S('SP_drawSprite', draw)

        def col(gg):
            field, kind, idx = s32(gg.reg(0)), s32(gg.reg(1)), s32(gg.reg(2))
            if self.in_draw:
                return self.case['cols'][f'{kind}:{idx}'][field] & 0xffffffff
            lst = {2: 'doors', 3: 'nors', 4: 'zones'}[kind]
            return self.case['objects'][lst][idx]['col'][field] & 0xffffffff
        S('Objects_getEvtObjCol', col)
        S('EventMgr_canMoveMap', lambda gg: 1 if (s32(gg.reg(0)) >= 0 and (self.case['canMove'] >> s32(gg.reg(0))) & 1) else 0)
        S('EventMgr_curScrCheck', lambda gg: self.log.append(['scr']))
        S('EventMgr_OnEventMsgOkKey', lambda gg: self.log.append(['ok', gg.reg(0) & 0xff]))
        S('EventMgr_onMsgMoveEdge', lambda gg: self.log.append(['edge', gg.reg(0) & 0xff]))
        S('GameFrame_TimerPause', lambda gg: self.log.append(['tp', gg.reg(0)]))
        S('GameFrame_RTimerPause', lambda gg: self.log.append(['rtp', gg.reg(0)]))
        S('ParticleGenerate', lambda gg: self.log.append(['par', s32(gg.reg(1)), s32(gg.reg(2))]))
        gbm_cell = g.alloc(0x18)

        def gbm(gg):
            # Gbm_getGbm(&_cItemImage, child): a cell whose size words name the
            # child (w = 1000 + child, h = 2000 + child) so the log identifies it.
            child = s32(gg.reg(1))
            gg.wbytes(gbm_cell, b'\0' * 0x18)
            gg.w16(gbm_cell + 2, (1000 + child) & 0xffff)
            gg.w16(gbm_cell + 4, (2000 + child) & 0xffff)
            return gbm_cell
        S('Gbm_getGbm', gbm)
        S('SP_loadSpResS', lambda gg: self.log.append(['load', gg.reg(0) - self.cam]))
        S('SP_releaseSpResS', lambda gg: self.log.append(['rel', gg.reg(0) - self.cam]))

        def load_image(gg):
            # GM_LoadImage(cell, name): the per-case size into the 0x18-byte
            # GM cell (+2 width, +4 height, rest 0).
            dst = gg.reg(1)
            name = b''
            while gg.r8(dst) != 0:
                name += bytes([gg.r8(dst)])
                dst += 1
            name = name.decode('latin1')
            wh = self.case.get('images', {}).get(name, [0, 0])
            gg.wbytes(gg.reg(0), b'\0' * 0x18)
            gg.w16(gg.reg(0) + 2, wh[0])
            gg.w16(gg.reg(0) + 4, wh[1])
            self.log.append(['img', name])
        S('GM_LoadImage', load_image)
        S('Map_freePinLight', lambda gg: self.log.append(['pinfree']))
        S('SM_Vibrator', lambda gg: self.log.append(['vib', s32(gg.reg(0))]))
        S('GameData_changeUseItem', lambda gg: self.log.append(['use', s32(gg.reg(0))]))
        S('GameData_initUseChar', lambda gg: self.log.append(['initUse']))
        S('Item_getCountAll', lambda gg: self.case['itemCount'] & 0xffffffff)
        S('GameData_getCashSwitch', lambda gg: self.case['cash'])
        S('MC_knlGetFreeMemory', lambda gg: 0)

        sa = lambda gg, i: s32(gg.stack_arg(i))  # noqa: E731
        S('DM_FillRectRGB', lambda gg: self.log.append(['fill', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), gg.stack_arg(1)]))
        S('DM_FillRectAlphaRGB', lambda gg: self.log.append(['fillAlpha', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), sa(gg, 1), gg.stack_arg(2)]))
        S('DM_FillRectBlendingRGB', lambda gg: self.log.append(['fillBlend', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), sa(gg, 1), gg.stack_arg(2)]))
        S('DM_FillRectBlendingAlphaRGB', lambda gg: self.log.append(['fillBlendAlpha', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), sa(gg, 1), sa(gg, 2), gg.stack_arg(3)]))
        S('DM_change255Alpha', lambda gg: s32(gg.reg(0)) & 0xffffffff)
        img_lo = g.addr('Map_drawMapImg')

        def clip(gg):
            lr = gg.uc.reg_read(__import__('unicorn').arm_const.UC_ARM_REG_LR)
            if img_lo <= lr < img_lo + 952:
                self.log.append(['mapImg', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), sa(gg, 7), sa(gg, 8), sa(gg, 13)])
                return
            w0, w1 = gg.stack_arg(1), gg.stack_arg(2)
            self.log.append(['clip', s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), (w0 >> 16) & 0xffff, w1 & 0xffff]
                            + [sa(gg, i) for i in range(7, 17)])
        S('GM_DrawEffectClip', clip)

        def effect(gg):
            self.log.append(['effect', s32(gg.reg(1)), s32(gg.reg(2)), (gg.reg(3) >> 16) & 0xffff, gg.stack_arg(0) & 0xffff]
                            + [sa(gg, i) for i in range(5, 13)])
        S('GM_DrawEffect', effect)
        for nm, tag in (('ParticleOnIdle', 'particles'),):
            S(nm, (lambda t: lambda gg: self.log.append([t]))(tag))
        S('Objects_drawObject', lambda gg: self.log.append(['object', s32(gg.reg(0)), s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0), sa(gg, 1)]))
        S('DM_MaskShape', lambda gg: self.log.append(['mask', s32(gg.reg(0)), s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3))]))
        S('DM_ProcLcdShape', lambda gg: self.log.append(['lcdShape', s32(gg.reg(0)), s32(gg.reg(1)), s32(gg.reg(2)), s32(gg.reg(3)), sa(gg, 0)]))
        S('SP_getResSImgH', lambda gg: self.case['coverH'] & 0xffff)

        def now(gg):
            t = self.now
            gg.uc.reg_write(__import__('unicorn').arm_const.UC_ARM_REG_R1, (t >> 32) & 0xffffffff)
            return t & 0xffffffff
        S('MC_knlCurrentTime', now)
        self.now = 0

    def a(self, n):
        return self.g.addr(n)

    def state(self):
        g = self.g
        return [
            g.rbytes(self.cam, 0x104).hex(), g.rbytes(self.cur, 0x26).hex(),
            s8(g.r8(self.a('_iCameraState'))), s8(g.r8(self.a('_iCameraMoveType'))),
            g.r8(self.spr + 0x40), g.r8(self.spr + 0x44 + 0x40),
            g.r8(self.a('_isDoubleClick')), struct.unpack('<q', g.rbytes(self.a('_lMouseCTime'), 8))[0],
            g.r8(self.a('_isFastMotionSet')), g.r8(self.a('_iPlayMotCnt')),
            g.r8(self.a('_isCursorAllert')), g.r8(self.a('_bCursorCheckPoint')),
        ]

    def reset(self, case):
        g = self.g
        self.case = case
        self.rng = case['seed']
        self.now = 0
        g.wbytes(self.cam, b'\0' * 0x104)
        g.wbytes(self.cur, b'\0' * 0x26)
        g.wbytes(self.map, b'\0' * 0xbc)
        for n in ('_iCameraState', '_iCameraMoveType', '_isDoubleClick', '_isFastMotionSet', '_iPlayMotCnt',
                  '_isCursorAllert', '_bCursorCheckPoint'):
            g.w8(self.a(n), 0)
        g.wbytes(self.a('_lMouseCTime'), b'\0' * 8)
        g.w8(self.spr + 0x40, 0)
        g.w8(self.spr + 0x44 + 0x40, 0)
        g.w8(self.em + 0x17, 0)
        lw, lh = case['lcd']
        g.w16(self.lcd + 0x4c, lw)
        g.w16(self.lcd + 0x4e, lh)
        g.w16(self.lcd + 0x48, s16(lw) >> 1)
        g.w16(self.lcd + 0x4a, s16(lh) >> 1)
        for gname, key in (('_iIDDefList', 'def'), ('_iIDTopList', 'top'), ('_iIDParList', 'par')):
            lst = g.alloc(0x10)
            g.w32(self.a(gname), lst)
            nodes = case['lists'][key] if key != 'par' else [{'x': 0, 'y': 0, 'kind': 5, 'idx': i} for i in range(case['lists']['par'])]
            prev = None
            for nd in nodes:
                a = g.alloc(0x14)
                g.w16(a, nd['x'])
                g.w16(a + 2, nd['y'])
                g.w8(a + 6, nd.get('kind', 1))
                g.w16(a + 8, nd['idx'])
                if prev is None:
                    g.w32(lst, a)
                else:
                    g.w32(prev + 0x10, a)
                prev = a
            g.w32(lst + 8, len(nodes))
        g.w8(self.a('_iOptionSel') + 3, case['fgi'])
        g.w8(self.a('_iOptionSel') + 4, case.get('bgi', 0))
        g.w32(self.a('_pSetIDCursor'), case['particles'])
        objs = case['objects']
        g.w8(self.map + 7, len(objs['doors']))
        g.w8(self.map + 8, len(objs['nors']))
        g.w8(self.map + 9, len(objs['zones']))
        for base, lst in (('_cDoorObj', 'doors'), ('_cNorObj', 'nors'), ('_cEvtZone', 'zones')):
            b = self.a(base)
            for i, o in enumerate(objs[lst]):
                r = b + i * 0x1c
                g.w16(r + 4, o.get('img', 0))
                g.w8(r + 0xa, o.get('state', o.get('show', 0)))
                g.w16(r + 0x14, o['event'])
                g.w8(r + 0x1a, o.get('exist', 0))

    def op(self, o):
        g = self.g
        name, a = o[0], o[1:]
        if name == 'load':
            g.w16(self.map + 0x12, a[0])
            g.w16(self.map + 0x14, a[1])
            g.wbytes(self.cam, b'\0' * 0x104)
            g.call('Map_initVar')
        elif name == 'curinit':
            g.w8(self.em + 0x41c, a[0])
            g.call('Cursor_initValue')
        elif name == 'skip':
            g.w8(self.em + 0x17, a[0])
        elif name == 'set':
            kind, v = a
            if kind == 'mtype':
                g.w8(self.a('_iCameraMoveType'), v)
            elif kind == 'dbl':
                g.w8(self.a('_isDoubleClick'), v)
            elif kind == 'mtime':
                g.wbytes(self.a('_lMouseCTime'), struct.pack('<q', v))
            elif kind == 'now':
                self.now = v
            elif kind == 'fast':
                g.w8(self.a('_isFastMotionSet'), v)
            elif kind == 'alert':
                g.w8(self.a('_isCursorAllert'), v)
        elif name == 'Map_drawMap':
            self.in_draw = True
            g.call('Map_drawMap', a[0])
            self.in_draw = False
        elif name == 'loop':
            for _ in range(a[1]):
                g.call(a[0])
        else:
            g.call(name, *[v & 0xffffffff for v in a])


OPS_MAP = ['Map_setEvtDirectCamera', 'Map_setEvtSmoothCamera', 'Map_setZoomIn', 'Map_setZoomOut',
           'Map_setFlashLight', 'Map_setFlashLightZoom', 'Map_setBlind', 'Map_SetEffFlash',
           'Map_SetEffShakeMove', 'Map_setCircleOnOff', 'Map_setMapReverse', 'Map_setMapDelete',
           'Map_setFadeInOUt', 'Map_setToneAlpha', 'Map_changeToneAlpha', 'Map_setFireEffect',
           'Map_SetEffCoverIn', 'Map_SetEffCoverOut', 'Map_setEffScroll', 'Map_SetEffShake',
           'Map_setSmoothCameraPixel', 'Map_setDirectCameraPixel', 'Map_setPinLight']


def gen_case(rnd, idx):
    lw, lh = rnd.choice([(240, 400), (240, 400), (240, 400), (240, 320), (320, 480), (240, 290)])
    mw = rnd.choice([240, 250, 300, 360, 480, 200, 160, rnd.randint(100, 640)])
    mh = rnd.choice([280, 220, 300, 400, 560, 200, rnd.randint(100, 700)])

    def rect():
        x, y = rnd.randint(-20, mw), rnd.randint(-20, mh)
        return [x, y, rnd.choice([0, rnd.randint(1, 120)]), rnd.choice([0, rnd.randint(1, 120)])]
    objs = {
        'doors': [{'col': rect(), 'img': rnd.choice([-1, 0, 3]), 'state': rnd.choice([0, 1]),
                   'event': rnd.randint(0, 0x1ff), 'exist': rnd.choice([0, 1, 1])} for _ in range(rnd.randint(0, 3))],
        'nors': [{'col': rect(), 'show': rnd.choice([0, 1, 1]), 'event': rnd.choice([0xfc19, rnd.randint(0, 300)])}
                 for _ in range(rnd.randint(0, 4))],
        'zones': [{'col': rect(), 'show': rnd.choice([0, 1, 1]), 'event': rnd.randint(0, 300)} for _ in range(rnd.randint(0, 3))],
    }
    cols = {}
    def_list = []
    for i in range(rnd.randint(0, 6)):
        kind = rnd.choice([2, 3, 4, 3, 1, 5])
        nd = {'x': rnd.randint(-30, mw + 30), 'y': rnd.randint(-30, mh + 30), 'kind': kind, 'idx': i}
        def_list.append(nd)
        cols[f'{kind}:{i}'] = [rnd.randint(-40, 40), rnd.randint(-40, 40), rnd.randint(0, 120), rnd.randint(0, 120)]
    top_list = []
    for i in range(rnd.randint(0, 4)):
        top_list.append({'x': rnd.randint(-30, mw + 30), 'y': rnd.randint(-30, mh + 30), 'idx': i})
        cols[f'1:{i}'] = [rnd.randint(-40, 40), rnd.randint(-40, 40), rnd.randint(0, 120), rnd.randint(0, 120)]
    case = {'label': f'random {idx}', 'lists': {'def': def_list, 'top': top_list, 'par': rnd.randint(0, 2)},
            'cols': cols, 'coverH': rnd.choice([0, 8, 20, 40]), 'fgi': rnd.choice([0, 0, 1]), 'bgi': idx % 2, 'particles': rnd.choice([0, 1]), 'seed': rnd.randint(0, 0xffffffff), 'lcd': [lw, lh],
            'objects': objs, 'canMove': rnd.randint(0, 15), 'itemCount': rnd.choice([0, 1, 5, -1]),
            'cash': rnd.choice([0, 1, 1, 2]), 'ops': [],
            'images': {'i/IMG_PL': rnd.choice([[84, 320], [84, 320], [rnd.randint(0, 300), rnd.randint(0, 500)]])}}
    ops = case['ops']
    ops.append(['load', mw, mh])
    ops.append(['curinit', rnd.choice([0x80, 0xff, 0, 0x7f])])
    if rnd.random() < 0.3:
        ops.append(['set', 'alert', 1])
    X = lambda: rnd.choice([rnd.randint(-50, mw + 50), rnd.randint(0, mw), 0, mw, -1])  # noqa: E731
    Y = lambda: rnd.choice([rnd.randint(-50, mh + 50), rnd.randint(0, mh), 0, mh, -1])  # noqa: E731
    for _ in range(rnd.randint(20, 90)):
        r = rnd.random()
        if r < 0.05:
            ops.append(['skip', rnd.choice([0, 0, 1])])
        elif r < 0.08:
            ops.append(['set', rnd.choice(['mtype', 'dbl', 'fast']), rnd.choice([0, 1, 2, 0, 3])])
        elif r < 0.11:
            ops.append(['set', rnd.choice(['mtime', 'now']), rnd.choice([0, 0, 100, 600, 1000, 1500])])
        elif r < 0.40:
            n = rnd.choice(OPS_MAP)
            if n in ('Map_setEvtDirectCamera',):
                ops.append([n, X(), Y()])
            elif n == 'Map_setEvtSmoothCamera':
                ops.append([n, X(), Y(), rnd.choice([2, 5, 10, 20, 11, 3, 0]), rnd.choice([0, 0, 1])])
            elif n == 'Map_setZoomIn':
                ops.append([n, X(), Y(), rnd.choice([2, 5, 10, 20, 1, 3])])
            elif n == 'Map_setZoomOut':
                ops.append([n, rnd.choice([2, 5, 10, 20, 1, 3, 30])])
            elif n in ('Map_setFlashLight', 'Map_setMapReverse', 'Map_setFireEffect'):
                ops.append([n, rnd.choice([0, 1])])
            elif n == 'Map_setFlashLightZoom':
                ops.append([n, rnd.choice([0, 1]), rnd.choice([1, 2, 5, 10, 20, 0])])
            elif n == 'Map_setBlind':
                ops.append([n, rnd.choice([0, 1]), rnd.choice([0, 1, 5, 20, 21, 50, 99])])
            elif n == 'Map_SetEffFlash':
                ops.append([n, rnd.choice([0, 1, 3, 10, 30]), rnd.choice([0, 1, 2])])
            elif n == 'Map_SetEffShakeMove':
                ops.append([n, rnd.choice([0, 1]), rnd.choice([0, 1, 2, 5])])
            elif n == 'Map_setCircleOnOff':
                ops.append([n, rnd.choice([0, 1])])
            elif n == 'Map_setMapDelete':
                ops.append([n, rnd.choice([0, 1]), rnd.randint(0, 0xffffff)])
            elif n == 'Map_setFadeInOUt':
                ops.append([n, rnd.choice([0, 1]), rnd.choice([0, 1]), rnd.choice([1, 2, 5, 10, 20, 33, 0, 7]), rnd.choice([0, 0, 10, -5])])
            elif n == 'Map_setToneAlpha':
                ops.append([n, rnd.choice([0, 1]), rnd.randint(0, 0xffffff), rnd.choice([0, 20, 50, 70, 100, 101, 120]),
                            rnd.choice([1, 2, 5, 10, 0, 3]), rnd.choice([0, 1, 3])])
            elif n == 'Map_changeToneAlpha':
                ops.append([n, rnd.choice([0, 70, 100]), rnd.choice([0, 85, 100, 30]), rnd.choice([1, 2, 5, 10, 0])])
            elif n in ('Map_SetEffCoverIn', 'Map_SetEffCoverOut'):
                ops.append([n, rnd.choice([1, 2, 5, 10, 20, 50, 0]), rnd.choice([0, 1, 2, 3])])
            elif n == 'Map_setEffScroll':
                ops.append([n, X(), rnd.choice([Y(), -1]), rnd.choice([0, 1])])
            elif n == 'Map_SetEffShake':
                ops.append([n, rnd.choice([0, 1, 5, 10, 20])])
            elif n == 'Map_setPinLight':
                ops.append([n])
            else:
                ops.append([n, rnd.randint(-120, 120), rnd.randint(-120, 120)])
        elif r < 0.45:
            ops.append(['loop', rnd.choice(['Map_procCamera', 'Map_procCamera', 'Cursor_procCursor', 'Map_procMovingCamera',
                                             'Cursor_drawCursor']), rnd.randint(1, 140)])
        elif r < 0.53:
            ops.append(['Map_drawMap', rnd.choice([0, 1, 1])])
        elif r < 0.62:
            ops.append([rnd.choice(['Map_procCamera', 'Map_procCamera', 'Map_procMovingCamera', 'Cursor_procCursor',
                                    'Cursor_drawCursor'])])
        elif r < 0.70:
            ops.append(['Cursor_forTouchMoveY', rnd.randint(0, lh)])
            ops.append(['Cursor_forTouchMoveX', rnd.randint(0, lw)])
        elif r < 0.76:
            ops.append(['Cursor_moveAndCheck', rnd.randint(0, 3)])
        elif r < 0.80:
            ops.append([rnd.choice(['Cursor_moveX', 'Cursor_moveY']), rnd.randint(-60, 60)])
        elif r < 0.84:
            ops.append(['Cursor_setNextMove', rnd.choice([1, 1, 0]), rnd.choice([X(), -999]), rnd.choice([Y(), -999]),
                        rnd.choice([1, 3, 5, 10, 20])])
        elif r < 0.88:
            ops.append(['Cursor_pressOkKey'])
        elif r < 0.90:
            ops.append(['Cursor_doingOkKey'])
        elif r < 0.92:
            ops.append(['Cursor_setItemCursor', rnd.choice([-1, 3, 7, 0x36, 0x3b, 0x3c, 0x3d]), rnd.choice([-1, 0, 2])])
        elif r < 0.94:
            ops.append([rnd.choice(['Cursor_changeCursor', 'Cursor_changeItem']), rnd.choice([-1, 0, 1, 4, 0x36, 0x3d])])
        elif r < 0.95:
            ops.append(['Cursor_changeHandCursor'])
        elif r < 0.97:
            ops.append(['Cursor_moveCenter', rnd.choice([0, 1])])
        elif r < 0.98:
            ops.append(['Cursor_checkMapEdge'])
        else:
            ops.append(['Cursor_setShow', rnd.choice([0, 1])])
    return case


def run(w, case):
    w.reset(case)
    trace = []
    for o in case['ops']:
        w.log = []
        w.op(o)
        trace.append([o[0]] + w.state() + [w.log])
    return trace


def main():
    w = World()
    rnd = random.Random(20261001)
    cases = [gen_case(rnd, i) for i in range(800)]
    out = []
    dump = []
    for c in cases:
        t = run(w, c)
        dig = hashlib.sha256(json.dumps(t, separators=(',', ':')).encode()).hexdigest()[:16]
        out.append({**c, 'digest': dig, 'steps': len(t)})
        if DUMP:
            dump.append(t)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {
                'binary': '.analysis/rop3/native/guest3.arm32',
                'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                'generator': 'tools/rop-audit/rop3-world-cpu.py',
            },
            'cases': out,
        }, _f, separators=(',', ':'))
    if DUMP:
        with open(DUMP, 'w') as _f:
            json.dump(dump, _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


if __name__ == '__main__':
    main()
