#!/usr/bin/env python3
"""rop4-room-cpu.py — run the pack-4 native Camera / Map::DrawMap routines under
Unicorn and write the golden vectors tests/rop4-parity-room-*.test.js replay
through src/game/rop4/camera4.js and src/render/rop4/mapdraw.js.

    python3 tools/rop-audit/rop4-room-cpu.py camera [out.json]
    python3 tools/rop-audit/rop4-room-cpu.py draw   [out.json]
    python3 tools/rop-audit/rop4-room-cpu.py cover   (prints the P4-C28 table of tests/rop4-parity-room-drawmap.test.js)

camera: Scene::InitVar's camera geometry for a spread of room-photo sizes plus
random scripted sequences (every Camera setter + Camera::ProcCamera +
ProcMovingCamera + MoveGapXY + MoveCameraX/Y) with the REAL native code; after
every step the whole 0xf8-byte camera block and the platform-callee log
(UM_Rand / Cursor::MoveCenter / EventMgr::CurScrCheck / SoundMgr::Vibrate /
SP_FreeAll / SP_LoadSpriteRes) are recorded. The platform callees are stubbed by
deterministic models mirrored by the JS replay (UM_Rand: LCG s = s*0x41c64e6d +
0x3039, lo + (s >> 16) % (hi - lo + 1), exactly UtilMgr::UM_Rand @0xd286c).
"""
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT, s8, s16, s32, resolve, hook_calls  # noqa: E402

FIX = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room')


class CamBed:
    """A camera-only bed: fake Map (image dims), real Camera block, stubbed
    platform callees."""

    def __init__(self):
        self.w = World()
        g = self.g = self.w.g
        cG = self.w.cG
        self.cam = g.alloc(0xf8)
        self.map = g.alloc(0x80)
        self.img = g.alloc(0x40)
        self.evm = g.r32(cG + 0x88)
        g.w32(cG + 0x94, self.map)
        g.w32(cG + 0x98, self.cam)
        g.w32(self.map + 0xc, self.img)
        self.log = []
        self.rng = 0
        S = g.stub

        def rand(mu):
            lo, hi = s32(g.reg(0)), s32(g.reg(1))
            self.rng = (self.rng * 0x41c64e6d + 0x3039) & 0xffffffff
            v = lo + (self.rng >> 16) % (hi - lo + 1)
            self.log.append(['rand', lo, hi, v])
            g.ret(v)
        S('UtilMgr::UM_Rand(int, int)', rand)
        S('Cursor::MoveCenter(bool)', lambda mu: (self.log.append(['moveCenter', g.reg(1) & 0xff]), g.ret(0)))
        S('EventMgr::CurScrCheck()', lambda mu: (self.log.append(['curScrCheck']), g.ret(0)))
        S('SoundMgr::Vibrate(int)', lambda mu: (self.log.append(['vibrate', s32(g.reg(1))]), g.ret(0)))
        S('SpriteMgr::SP_FreeAll(tag_Sprite_Resource*)', lambda mu: (self.log.append(['spFreeAll', g.reg(1) - self.cam]), g.ret(0)))
        S('SpriteMgr::SP_LoadSpriteRes(tag_Sprite_Resource*, short, short)', lambda mu: (self.log.append(['spLoad', g.reg(1) - self.cam, s16(g.reg(2)), s16(g.reg(3))]), g.ret(0)))
        S('SpriteMgr::SP_GetMaxFrame(tag_Sprite*, signed char, signed char)', lambda mu: g.ret(3))

    def reset(self, imgW, imgH, seed):
        g = self.g
        g.wb(self.cam, b'\0' * 0xf8)
        g.wb(self.map, b'\0' * 0x80)
        g.w32(self.map + 0xc, self.img)
        g.w32(self.img, imgW)
        g.w32(self.img + 4, imgH)
        g.w8(self.evm + 0x7c5, 0)
        self.rng = seed
        self.log = []
        g.call('Scene::InitVar()')

    def block(self):
        return self.g.rb(self.cam, 0xf8).hex()


def camera_vectors(rnd):
    bed = CamBed()
    g = bed.g
    out = {'format': 'roomofprey4-parity-room-camera-v1', 'init': [], 'cases': []}
    dims = [(324, 240), (400, 240), (421, 240), (399, 240), (360, 240), (361, 240), (300, 200), (500, 300),
            (400, 400), (324, 241), (359, 239), (1, 1), (1000, 700), (360, 480), (361, 241), (0, 0)]
    for (iw, ih) in dims:
        bed.reset(iw, ih, 1)
        out['init'].append({'imgW': iw, 'imgH': ih, 'lcdW': 400, 'lcdH': 240, 'block': bed.block()})
    C = 'Camera::'
    setters = [
        # name, native symbol prefix, arg generators
        ('setSmoothCamera', C + 'SetSmoothCamera(short, short)', lambda: [rnd.randint(-20, 700), rnd.randint(-20, 500)]),
        ('setSmoothCameraPixel', C + 'SetSmoothCameraPixel(short, short)', lambda: [rnd.randint(-60, 60), rnd.randint(-60, 60)]),
        ('setDirectCamera', C + 'SetDirectCamera(short, short)', lambda: [rnd.randint(-20, 700), rnd.randint(-20, 500)]),
        ('setDirectCameraPixel', C + 'SetDirectCameraPixel(short, short)', lambda: [rnd.randint(-60, 60), rnd.randint(-60, 60)]),
        ('setEvtDirectCamera', C + 'SetEvtDirectCamera(short, short)', lambda: [rnd.randint(-20, 700), rnd.randint(-20, 500)]),
        ('setEvtSmoothCamera', C + 'SetEvtSmoothCamera(short, short, signed char, bool)',
         lambda: [rnd.randint(-20, 700), rnd.randint(-20, 500), rnd.choice([2, 5, 10, 20, 1, 3, 21, 0, -1]), rnd.choice([0, 1])]),
        ('setZoomIn', C + 'SetZoomIn(short, short, signed char)', lambda: [rnd.randint(-20, 700), rnd.randint(-20, 500), rnd.choice([2, 5, 10, 20, 1, 3])]),
        ('setZoomOut', C + 'SetZoomOut(signed char)', lambda: [rnd.choice([0, 1, 2, 5, 10, 20, 3])]),
        ('setBlind', C + 'SetBlind(bool, unsigned char)', lambda: [rnd.choice([0, 1]), rnd.choice([1, 2, 5, 10, 20, 21, 40])]),
        ('setEffFlash', C + 'SetEffFlash(unsigned char, signed char)', lambda: [rnd.choice([2, 5, 1, 7]), rnd.choice([0, 1, 2])]),
        ('setEffShakeMove', C + 'SetEffShakeMove(unsigned char, unsigned char)', lambda: [rnd.choice([0, 1]), rnd.choice([1, 2, 3])]),
        ('setEffShake', C + 'SetEffShake(unsigned char)', lambda: [rnd.choice([2, 5, 10, 20, 1])]),
        ('setFadeInOut', C + 'SetFadeInOut(bool, signed char, signed char, signed char)',
         lambda: [rnd.choice([0, 1]), rnd.choice([0, 1, -1]), rnd.choice([1, 2, 5, 10, 3, 50]), rnd.choice([0, 0, 0, -20, 30])]),
        ('setMapDelete', C + 'SetMapDelete(bool, int)', lambda: [rnd.choice([0, 1]), rnd.choice([0, 0xffffff, 0x780000, 0xa0b0c0])]),
        ('setMapReverse', C + 'SetMapReverse(bool)', lambda: [rnd.choice([0, 1])]),
        ('setToneAlpha', C + 'SetToneAlpha(bool, int, signed char, signed char, signed char)',
         lambda: [rnd.choice([0, 1]), rnd.choice([0, 0xffffff, 0xc80806, 0x823220]), rnd.choice([100, 50, 90, 30, 120, 7]), rnd.choice([0, 1, 3, 6]), rnd.choice([1, 2, 5, 10, 20, 0])]),
        ('changeToneAlpha', C + 'ChangeToneAlpha(signed char, signed char, signed char)',
         lambda: [rnd.choice([0, 10, 50, 100]), rnd.choice([0, 20, 80, 100, 33]), rnd.choice([1, 2, 5, 10, 0])]),
        ('setCircleOnOff', C + 'SetCircleOnOff(bool, unsigned char)', lambda: [rnd.choice([0, 1]), rnd.choice([0, 5, 10])]),
        ('setFlashLight', C + 'SetFlashLight(bool)', lambda: [rnd.choice([0, 1])]),
        ('setFlashLightZoom', C + 'SetFlashLightZoom(bool, signed char)', lambda: [rnd.choice([0, 1]), rnd.choice([1, 2, 5, 10, 3])]),
        ('setFireEffect', C + 'SetFireEffect(bool)', lambda: [rnd.choice([0, 1])]),
        ('setEffCoverIn', C + 'SetEffCoverIn(unsigned char, unsigned char)', lambda: [rnd.choice([0, 1, 2, 3]), rnd.choice([1, 2, 5])]),
        ('setEffCoverOut', C + 'SetEffCoverOut(unsigned char, unsigned char)', lambda: [rnd.choice([0, 1, 2, 3]), rnd.choice([1, 2, 5])]),
        ('moveGapXY', C + 'MoveGapXY(short, short)', lambda: [rnd.randint(-60, 60), rnd.randint(-60, 60)]),
        ('moveCameraX', C + 'MoveCameraX(short)', lambda: [rnd.randint(-80, 80)]),
        ('moveCameraY', C + 'MoveCameraY(short)', lambda: [rnd.randint(-80, 80)]),
    ]
    stack_args = {'setFadeInOut': 1, 'setToneAlpha': 2}  # extra stack args: fade stop; tone blend, dur
    for case_id in range(220):
        iw, ih = rnd.choice(dims[:-1])
        seed = rnd.randint(1, 0xffffffff)
        bed.reset(iw, ih, seed)
        steps = []
        n = rnd.randint(8, 40)
        for _ in range(n):
            r = rnd.random()
            if r < 0.30:
                bed.log = []
                g.call('Camera::ProcCamera()', bed.cam)
                steps.append({'op': 'procCamera', 'args': [], 'skip': g.r8(bed.evm + 0x7c5), 'log': bed.log, 'block': bed.block()})
            elif r < 0.36:
                bed.log = []
                g.call('Camera::ProcMovingCamera()', bed.cam)
                steps.append({'op': 'procMovingCamera', 'args': [], 'skip': g.r8(bed.evm + 0x7c5), 'log': bed.log, 'block': bed.block()})
            elif r < 0.42:
                v = rnd.choice([0, 1, 1])
                g.w8(bed.evm + 0x7c5, v)
                steps.append({'op': 'setSkip', 'args': [v], 'skip': v, 'log': [], 'block': bed.block()})
            elif r < 0.47:
                # set random shake / cursor-busy cells like other native writers would
                steps.append({'op': 'noop', 'args': [], 'skip': g.r8(bed.evm + 0x7c5), 'log': [], 'block': bed.block()})
            else:
                name, sym, gen = rnd.choice(setters)
                args = gen()
                bed.log = []
                if name == 'setFadeInOut':
                    g.call(sym, bed.cam, args[0], args[1] & 0xffffffff, args[2], args[3] & 0xffffffff)
                elif name == 'setToneAlpha':
                    # (bool on, int color, signed char target, signed char blend, signed char dur)
                    # r1=on r2=color r3=target stack0=dur stack1=blend (see SetScreenEffect @0x880e8-0x880f4)
                    g.call(sym, bed.cam, args[0], args[1], args[2] & 0xffffffff, args[4] & 0xffffffff, args[3] & 0xffffffff)
                elif name == 'setEvtSmoothCamera':
                    g.call(sym, bed.cam, args[0] & 0xffffffff, args[1] & 0xffffffff, args[2] & 0xffffffff, args[3])
                else:
                    g.call(sym, bed.cam, *[a & 0xffffffff for a in args])
                steps.append({'op': name, 'args': args, 'skip': g.r8(bed.evm + 0x7c5), 'log': bed.log, 'block': bed.block()})
        out['cases'].append({'imgW': iw, 'imgH': ih, 'seed': seed, 'steps': steps})
    return out


class DrawBed(CamBed):
    """CamBed + Map::DrawMap with every graphics / sprite / object callee
    recorded instead of executed (the op stream the JS plan must reproduce)."""

    def __init__(self, inner=False):
        super().__init__()
        g = self.g
        w = self.w
        self.cursor = g.alloc(0x200)
        g.w32(w.cG + 0x84, self.cursor)
        self.objs = g.alloc(0x60)
        g.w32(w.cG + 0xa4, self.objs)
        self.cx = 0
        self.cy = 0
        self.ops = []
        O = self.ops
        gr = w.gr

        def reg(i):
            return g.reg(i)

        def rec(name, n=0, stack=0, signed=()):
            def fn(mu):
                vals = [s32(reg(i)) for i in range(1, 4)] + [s32(g.sp_arg(i)) for i in range(stack)]
                O.append([name] + vals[:n])
                g.ret(0)
            return fn

        S = g.stub
        S('GrpMgr::setColor(SDKGraphics*, int)', lambda mu: (O.append(['setColor', reg(1) & 0xffffffff]), g.ret(0)))
        S('GrpMgr::DrawFillRect(SDKGraphics*, int, int, int, int)',
          lambda mu: (O.append(['fillRect', s32(reg(1)), s32(reg(2)), s32(reg(3)), s32(g.sp_arg(0))]), g.ret(0)))
        S('GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)',
          lambda mu: (O.append(['fillRectA', s32(reg(1)), s32(reg(2)), s32(reg(3)), s32(g.sp_arg(0)), g.sp_arg(1)]), g.ret(0)))
        S('GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)',
          lambda mu: (O.append(['fillRectB', s32(reg(1)), s32(reg(2)), s32(reg(3)), s32(g.sp_arg(0)), g.sp_arg(1) & 0xff, g.sp_arg(2)]), g.ret(0)))
        S('GrpMgr::MaskShape(SDKGraphics*, int, int, unsigned char, int)',
          lambda mu: (O.append(['mask', s32(reg(1)), s32(reg(2)), reg(3) & 0xff, s32(g.sp_arg(0))]), g.ret(0)))
        S('GrpMgr::ProcLcdShape(SDKGraphics*, int, int, unsigned char, int, int)',
          lambda mu: (O.append(['lcdShape', s32(reg(1)), s32(reg(2)), reg(3) & 0xff, s32(g.sp_arg(0)), s32(g.sp_arg(1))]), g.ret(0)))
        if not inner:
            S('Map::DrawBgi(SDKGraphics*)', lambda mu: (O.append(['bgi']), g.ret(0)))
            S('Map::DrawMapImg(SDKGraphics*, bool, bool, signed char)',
              lambda mu: (O.append(['mapImg', reg(2) & 0xff, reg(3) & 0xff, s8(g.sp_arg(0))]), g.ret(0)))
        else:
            # GrpMgr::DrawEffectClip(g, img, x, y, w, h, sx, sy, scX, scY, rot, alpha, eff, p2, mode)
            S(resolve(g, 'GrpMgr::DrawEffectClip('),
              lambda mu: (O.append(['effectClip', s32(reg(2)), s32(reg(3))] + [s32(g.sp_arg(i)) for i in range(11)]), g.ret(0)))
            S(resolve(g, 'GrpMgr::DrawEffect('),
              lambda mu: (O.append(['effect', s32(reg(2)), s32(reg(3))] + [s32(g.sp_arg(i)) for i in range(8)]), g.ret(0)))
        S('Objects::DrawObjects(SDKGraphics*, short, short, short, short, signed char, short)',
          lambda mu: (O.append(['objects', s16(reg(2)), s16(reg(3)), s16(g.sp_arg(0)), s16(g.sp_arg(1)), s8(g.sp_arg(2)), s16(g.sp_arg(3))]), g.ret(0)))
        S('Cursor::DrawCursor(SDKGraphics*)', lambda mu: (O.append(['cursor']), g.ret(0)))
        S('Cursor::GetCursorX()', lambda mu: g.ret(self.cx))
        S('Cursor::GetCursorY()', lambda mu: g.ret(self.cy))
        S('Camera::DrawFireEffect(SDKGraphics*)', lambda mu: (O.append(['fire']), g.ret(0)))
        S('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)',
          lambda mu: (O.append(['spriteRes', g.reg(2) - self.cam, s8(g.reg(3)), s8(g.sp_arg(0)), g.sp_arg(1) - self.cam,
                                s32(g.sp_arg(2)), s32(g.sp_arg(3)), s32(g.sp_arg(4)), s16(g.sp_arg(5)), s16(g.sp_arg(6))]), g.ret(0)))
        # GbmMergeData cell for getGbm(cam+0x6c, 0): width/height words
        self.gbm = g.alloc(0x40)
        S('GrpMgr::getGbm(GbmMergeData*, short)', lambda mu: g.ret(self.gbm))
        # GameFrame block was set by World: origin 0, 360x240
        g.w32(self.img + 0x38, 1)

    def reset(self, imgW, imgH, seed):
        super().reset(imgW, imgH, seed)
        self.g.w32(self.img + 0x38, 1)
        self.g.wb(self.map, b'\0' * 5)
        self.g.w32(self.map + 0xc, self.img)


def draw_vectors(rnd):
    bed = DrawBed()
    g = bed.g
    out = {'format': 'roomofprey4-parity-room-drawmap-v1', 'cases': []}
    dims = [(324, 240), (400, 240), (421, 240), (399, 240), (360, 240), (300, 200), (500, 300), (400, 400)]
    states = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
    for case_id in range(600):
        iw, ih = rnd.choice(dims)
        bed.reset(iw, ih, 1)
        cam = bed.cam
        # randomise the effect cells DrawMap reads
        cells = {
            0x00: rnd.choice(states),
            0xb8: rnd.choice([0, 0, 1, 3, 5, 0xfb, 0xfd, 0xff, 0x7f]), 0xb9: rnd.choice([0, 0, 1, 3, 5, 0xfb, 0xfd, 0xff]),
            0xba: rnd.choice([0, 1, 2]), 0xbb: rnd.choice([1, 2, 4, 5, 10, 20, 64, 120, 0xa2]), 0xbc: rnd.randint(0, 12),
            0xbd: rnd.choice([0, 1, 2]), 0xbe: rnd.randint(0, 12), 0xbf: rnd.choice([0, 10, 5]), 0xc0: rnd.choice([0, 1, 2, 3, 4]),
            0xc1: rnd.choice([0, 1]), 0xc2: rnd.choice([0, 0, 0, 1]), 0xc3: rnd.choice([0, 0, 1]), 0xc4: rnd.choice([0, 0, 1]),
            0xcc: rnd.choice([0, 0, 1]), 0xd3: rnd.choice([0, 0, 0, 1]), 0xd4: rnd.choice([0, 0, 1]), 0xe8: rnd.choice([0, 1, 33, 50, 99, 100, 101, 200]),
            0xeb: rnd.choice([0, 0, 1, 3, 6]), 0xf4: rnd.choice([0, 0, 0, 1]),
        }
        for off, v in cells.items():
            g.w8(cam + off, v)
        g.w16(cam + 0xca, rnd.choice([0, 10, 20, 25, 50]))
        g.w16(cam + 0xce, rnd.choice([40, 60]))
        g.w16(cam + 0x22, rnd.randint(0, 400))
        g.w16(cam + 0x24, rnd.randint(0, 240))
        g.w16(cam + 0xd6, rnd.choice([0, 5, 50, 99, 100]))
        g.w8(cam + 0xe0, rnd.choice([0, 50, 100, 120]))
        g.w32(cam + 0xdc, rnd.choice([0, 0xffffff, 0xc80806, 0x823220]))
        g.w32(cam + 0xe4, rnd.choice([0xff000000, 0xffffffff, 0xff808080]))
        # scroll position inside the legal range
        mx, my = bed.g.r16(cam + 0x12), bed.g.r16(cam + 0x14)
        g.w16(cam + 0x16, rnd.randint(0, mx) if g.r8(cam + 0x26) else 0)
        g.w16(cam + 0x18, rnd.randint(0, my) if g.r8(cam + 0x27) else 0)
        bed.cx = rnd.randint(0, 420)
        bed.cy = rnd.randint(0, 260)
        draw_cursor = rnd.choice([0, 1])
        cover_w = rnd.choice([0, 10, 64, 100, 320, 400])
        g.w16(bed.gbm, cover_w)
        bgcol = rnd.choice([0, 0x102030, 0xffffff])
        g.w32(bed.map + 0x74, bgcol)
        before = g.rb(cam, 0xf8).hex()
        bed.ops.clear()
        g.call('Map::DrawMap(SDKGraphics*, bool)', bed.map, bed.w.gr, draw_cursor, count=2_000_000)
        out['cases'].append({'imgW': iw, 'imgH': ih, 'cursor': [bed.cx, bed.cy], 'drawCursor': draw_cursor, 'bgColor': bgcol, 'coverWidth': cover_w,
                             'before': before, 'ops': list(bed.ops), 'after': g.rb(cam, 0xf8).hex()})
    return out


def mapimg_vectors(rnd):
    """Map::DrawMapImg @0xa92f0 + Map::DrawBgi @0xa97b8 with the inner graphics
    calls recorded (GrpMgr::DrawEffectClip / DrawEffect / setColor / DrawFillRect)."""
    out = {'format': 'roomofprey4-parity-room-mapimg-v1', 'cases': []}
    bed = DrawBed(inner=True)
    g = bed.g
    O = bed.ops
    dims = [(324, 240), (400, 240), (421, 240), (399, 240), (360, 240), (300, 200), (500, 300), (400, 400), (330, 330)]
    for case_id in range(700):
        iw, ih = rnd.choice(dims)
        bed.reset(iw, ih, 1)
        cam = bed.cam
        g.w8(cam + 0xb8, rnd.choice([0, 0, 1, 3, 5, 0xfb, 0xfd, 0xff, 0x7f, 0x80, 40]))
        g.w8(cam + 0xb9, rnd.choice([0, 0, 1, 3, 5, 0xfb, 0xfd, 0xff, 0x7f, 0x80, 40]))
        g.w8(cam + 0xcc, rnd.choice([0, 0, 1]))
        mx, my = g.r16(cam + 0x12), g.r16(cam + 0x14)
        g.w16(cam + 0x16, rnd.randint(0, mx) if g.r8(cam + 0x26) else 0)
        g.w16(cam + 0x18, rnd.randint(0, my) if g.r8(cam + 0x27) else 0)
        bgcol = rnd.choice([0, 0x102030, 0xffffff, 0x1234567])
        g.w32(bed.map + 0x74, bgcol)
        before = g.rb(cam, 0xf8).hex()
        mapbefore = g.rb(bed.map, 0x80).hex()
        O.clear()
        g.call('Map::DrawBgi(SDKGraphics*)', bed.map, bed.w.gr, count=2_000_000)
        bgi_ops = list(O)
        O.clear()
        g.call('Map::DrawMapImg(SDKGraphics*, bool, bool, signed char)', bed.map, bed.w.gr, 0, 0, 0, count=2_000_000)
        img_ops = list(O)
        out['cases'].append({'imgW': iw, 'imgH': ih, 'bgColor': bgcol, 'before': before, 'bgi': bgi_ops, 'mapImg': img_ops,
                             'mapAfter': g.rb(bed.map, 0x80).hex()})
    return out


def xorshift_words(seed, n):
    st = [(seed & 0xffffffff) or 1]
    out = []
    for _ in range(n):
        v = st[0]
        v ^= (v << 13) & 0xffffffff
        v ^= v >> 17
        v ^= (v << 5) & 0xffffffff
        st[0] = v
        out.append(v >> 16)
    return out


def prims_vectors(rnd):
    """GrpMgr::MaskShape @0x9ddf0 (the spotlight, mode 0) and GrpMgr::ProcPixelBlending
    @0x9bd18 on the real 400x240 RGB565 surface (xorshift32-seeded noise)."""
    import hashlib
    w = World()
    g = w.g
    out = {'format': 'roomofprey4-parity-room-prims-v1', 'mask': [], 'blend': []}
    n = 400 * 240
    for case_id in range(48):
        seed = rnd.randint(1, 0xffffffff)
        words = xorshift_words(seed, n)
        g.wb(w.fb, struct.pack('<%dH' % n, *words))
        radius = rnd.choice([0, 1, 5, 12, 13, 30, 60, 85, 110, 160, 230, 300, 466, 467, 468, 600, -60])
        cx = rnd.randint(-100, 500)
        cy = rnd.randint(-100, 340)
        g.call('GrpMgr::MaskShape(SDKGraphics*, int, int, unsigned char, int)', w.gr, cx & 0xffffffff, cy & 0xffffffff, 0, radius & 0xffffffff, count=60_000_000)
        ret = g.reg(0)
        out['mask'].append({'seed': seed, 'cx': cx, 'cy': cy, 'radius': radius, 'ret': ret & 0xff,
                            'sha256': hashlib.sha256(g.rb(w.fb, n * 2)).hexdigest()})
    src = g.alloc(16)
    dst = g.alloc(16)
    for i in range(3000):
        s_ = rnd.randint(0, 0xffff)
        d_ = rnd.randint(0, 0xffff)
        mode = rnd.randint(0, 17)
        alpha = rnd.choice([0xff, 0xc8, 0x96, 0x64, 0x32, rnd.randint(0, 255), 0])
        g.w16(src, s_)
        g.w16(dst, d_)
        g.call('GrpMgr::ProcPixelBlending(SDKGraphics*, unsigned char*, unsigned char*, unsigned char, unsigned char)',
               w.gr, src, dst, mode, alpha)
        out['blend'].append([s_, d_, mode, alpha, g.r16(dst)])
    return out


def frames_vectors(rnd, first=0, last=171):
    """The native room frame per scene: Scene::LoadScene(sid) on a zeroed GameData
    (no object shown), Map::DrawMap(g, false); records the camera block, the object
    table counts, the sprite-draw count and the sha256 of the 400x240 surface
    (initial surface noise-filled with a marker so un-cleared pixels would show)."""
    import hashlib
    out = {'format': 'roomofprey4-parity-room-frames-v1', 'scenes': {}}
    w = None
    for sid in range(first, last + 1):
        if w is None or sid % 10 == 0:
            w = World()
            log = []
            hook_calls(w, ['SpriteMgr::SP_DrawSprite(', 'SpriteMgr::SP_DrawSpriteEff(', 'SpriteMgr::SP_DrawSprite_Res('], log, nstack=2)
            g = w.g
        log.clear()
        try:
            w.load_scene(sid)
            w.clear_fb(0x1234)
            g.call('Map::DrawMap(SDKGraphics*, bool)', w.map, w.gr, 0, count=400_000_000)
        except Exception as e:  # noqa: BLE001
            out['scenes'][str(sid)] = {'error': str(e)[:120]}
            w = None
            continue
        px = g.rb(w.fb, 400 * 240 * 2)
        out['scenes'][str(sid)] = {
            'cam': g.rb(w.cam, 0xf8).hex(), 'counts': list(g.rb(w.map, 5)), 'sprites': len(log),
            'mapFile': g.r8(w.map + 0xa), 'bg': g.r8(w.map + 0xb), 'sha256': hashlib.sha256(px).hexdigest(),
        }
    return out




# lane byte lengths (bits / 8 or nibbles / 2, guards 0xe10 / 0x708 / 0x384 / 0x1c20)
LANE_LEN = {0x38d: 450, 0xc59: 225, 0x10c0: 113, 0x1131: 900, 0x14b6: 225, 0x1598: 225, 0x550: 1800, 0xd3b: 900}

def noise565(n, seed):
    """Deterministic 565 noise (mirrored by tests/rop4-parity-room-objects.test.js):
    x = x * 1103515245 + 12345 (mod 2^31), pixel = (x >> 8) & 0xffff."""
    x = seed & 0x7fffffff
    out = bytearray()
    for _ in range(n):
        x = (x * 1103515245 + 12345) & 0x7fffffff
        out += struct.pack('<H', (x >> 8) & 0xffff)
    return bytes(out)

def objects_vectors(rnd, first=0, last=171, per_scene=1, frames=10, stride=3):
    """Native Objects::DrawObjects frames: for scenes that carry colAni / ncolAni
    objects, random GameData show + motion bits are set through the shipped
    GameData::SetSwitch*ColAniObj* setters, Scene::ObjectAutoSet @0xa7ba0 loads
    them into the object records, then Map::DrawMap runs `frames` times (the
    per-draw frame counters advance). Per frame: sha256 of the 400x240 surface and
    the colAni / ncolAni record blocks after the frame."""
    import hashlib
    out = {'format': 'roomofprey4-parity-room-objects-v1', 'variants': []}
    w = None
    uses = 0
    for sid in list(range(first, last + 1, stride)) + [s for s in (5, 76, 82, 137, 150) if first <= s <= last and (s - first) % stride]:
        for variant in range(per_scene):
            if w is None or uses >= 6:
                w = World()
                g = w.g
                uses = 0
            uses += 1
            try:
                gd0 = g.r32(w.cG + 0x90)
                g.call('GameData::InitGameData()', gd0)
                w.load_scene(sid)
                cnt = list(g.rb(w.map, 5))
                if cnt[0] + cnt[1] == 0:
                    break
                gd = g.r32(w.cG + 0x90)
                mapfile = g.r8(w.map + 0xa)
                cam = w.cam
                # valid motions only: the ncolAni arm of DrawObject @0xbbc18 has no action-count
                # guard (a script never writes an action past the sprite's table)
                def n_actions(kind, i):
                    spr = g.call('Objects::GetObjectSprietResS(signed char, short)', w.objs, kind, i)
                    return s8(g.call('SpriteMgr::SP_GetActionCnt(tag_Sprite*)', g.r32(w.cG + 0xb4), spr)) if spr else 0
                show_col = [rnd.choice([0, 1, 1, 1]) for _ in range(cnt[0])]
                mot_col = [rnd.randint(0, max(0, n_actions(1, i) - 1)) for i in range(cnt[0])]
                show_nc = [rnd.choice([0, 1, 1, 1, 1]) for _ in range(cnt[1])]
                mot_nc = [rnd.randint(0, max(0, n_actions(2, i) - 1)) for i in range(cnt[1])]
                for i in range(cnt[0]):
                    g.call('GameData::SetSwitchColAniObj(short, signed char, short)', gd, i, show_col[i], mapfile)
                    g.call('GameData::SetSwitchColAniObjMot(short, signed char, short)', gd, i, mot_col[i], mapfile)
                for i in range(cnt[1]):
                    g.call('GameData::SetSwitchNColAniObj(short, signed char, short)', gd, i, show_nc[i], mapfile)
                    g.call('GameData::SetSwitchNColAniObjMot(short, signed char, short)', gd, i, mot_nc[i], mapfile)
                mx, my = g.r16(cam + 0x12), g.r16(cam + 0x14)
                curx = rnd.randint(0, mx) if mx and g.r8(cam + 0x26) else g.r16(cam + 0x16)
                cury = rnd.randint(0, my) if my and g.r8(cam + 0x27) else g.r16(cam + 0x18)
                g.w16(cam + 0x16, curx)
                g.w16(cam + 0x18, cury)
                g.call('Scene::ObjectAutoSet()')
                objs = w.objs
                col_p = g.r32(objs + 8)
                nc_p = g.r32(objs + 0xc)
                rec = {
                    'scene': sid, 'mapFile': mapfile, 'counts': cnt, 'cur': [curx, cury], 'noiseSeed': 0x5eed + sid * 7 + variant,
                    'bits': {'showCol': show_col, 'motCol': mot_col, 'showNc': show_nc, 'motNc': mot_nc},
                    'init': {'col': g.rb(col_p, 0x1c * cnt[0]).hex(), 'ncol': g.rb(nc_p, 0x1c * cnt[1]).hex() if cnt[1] else ''},
                    'frames': [],
                }
                vx, vy = s16(g.r16(cam + 0x0a)), s16(g.r16(cam + 0x0c))
                vw, vh = s16(g.r16(cam + 0x0e)), s16(g.r16(cam + 0x10))
                rec['args'] = [vx - curx, vy - cury, curx + vw, cury + vh, -1, 0xff]
                noise_px = noise565(400 * 240, rec['noiseSeed'])
                for _ in range(frames):
                    g.wb(w.fb, noise_px)
                    g.w8(w.gr + 0x19, 0xff)  # steady-state draw alpha ([g+0x19], restored by every *Alpha leaf)
                    g.w8(w.gr + 0x1a, 0)     # blend slot 0 = plain copy
                    # the DrawMap call (Map::DrawMap @0xa9dfc -> DrawObjects): objects only
                    g.call('Objects::DrawObjects(SDKGraphics*, short, short, short, short, signed char, short)',
                           w.objs, w.gr, rec['args'][0], rec['args'][1], rec['args'][2], rec['args'][3], 0xffffffff, 0xff,
                           count=400_000_000)
                    px = g.rb(w.fb, 400 * 240 * 2)
                    rec['frames'].append({
                        'sha256': hashlib.sha256(px).hexdigest(),
                        'col': g.rb(col_p, 0x1c * cnt[0]).hex(),
                        'ncol': g.rb(nc_p, 0x1c * cnt[1]).hex() if cnt[1] else '',
                    })
                out['variants'].append(rec)
            except Exception as e:  # noqa: BLE001
                out['variants'].append({'scene': sid, 'error': str(e)[:160]})
                w = None
    return out



def objset_vectors(rnd, first=0, last=171, stride=4, ops_per=30):
    """The object script writers under Unicorn: Objects::SetEvtObjectSetShow @0xbc82c /
    SetEvtObjectSetMotion @0xbca88 / SetEvtDoorState @0xbc078 / SetEvtDoorExist @0xbbf8c on a
    loaded scene. After every call: the GameData lane bytes that changed (sparse diff against
    the previous snapshot) and the colAni / ncolAni record blocks."""
    out = {'format': 'roomofprey4-parity-room-objset-v1', 'cases': []}
    w = None
    uses = 0
    for sid in range(first, last + 1, stride):
        if w is None or uses >= 6:
            w = World()
            g = w.g
            uses = 0
        uses += 1
        try:
            gd0 = g.r32(w.cG + 0x90)
            g.call('GameData::InitGameData()', gd0)  # fresh new-game defaults
            w.load_scene(sid)
            cnt = list(g.rb(w.map, 5))
            objs = w.objs
            gd = g.r32(w.cG + 0x90)
            mapfile = g.r8(w.map + 0xa)

            def evts(ptr, n):
                return [s16(g.r16(ptr + 0x1c * i + 0x14)) for i in range(n)]
            col_ev = evts(g.r32(objs + 8), cnt[0])
            zone_ev = evts(g.r32(objs + 4), cnt[2])
            door_ev = evts(g.r32(objs), cnt[3])

            def lanes():
                img = {}
                for base, n in LANE_LEN.items():
                    img[base] = g.rb(gd + base, n)
                return img
            prev = lanes()
            case = {'scene': sid, 'mapFile': mapfile, 'counts': cnt, 'ops': []}
            for _ in range(ops_per):
                r = rnd.random()
                if r < 0.4:
                    kind = rnd.choice([1, 1, 2, 2, 3, 5, 4])
                    pool = {1: col_ev, 3: zone_ev, 4: door_ev}.get(kind, list(range(max(1, cnt[1] if kind == 2 else cnt[4]))))
                    evt = rnd.choice(pool + [rnd.randint(0, 25), 200]) if pool else rnd.randint(0, 25)
                    val = rnd.choice([0, 1, 1])
                    g.call('Objects::SetEvtObjectSetShow(unsigned char, int, bool)', objs, kind, evt, val)
                    op = ['show', kind, evt, val]
                elif r < 0.7:
                    kind = rnd.choice([1, 2, 1, 2, 3])
                    pool = col_ev if kind == 1 else list(range(max(1, cnt[1])))
                    evt = rnd.choice(pool + [rnd.randint(0, 25)]) if pool else rnd.randint(0, 25)
                    mot = rnd.randint(0, 15)
                    stop = rnd.choice([0, 1, 1, 0xff])
                    g.call('Objects::SetEvtObjectSetMotion(unsigned char, int, signed char, signed char)', objs, kind, evt, mot, stop)
                    op = ['motion', kind, evt, mot, stop if stop < 128 else stop - 256]
                else:
                    which = rnd.choice(['doorState', 'doorExist'])
                    evt = rnd.choice((door_ev or [0]) + [rnd.randint(0, 25)])
                    val = rnd.choice([0, 1])
                    g.call('Objects::SetEvtDoorState(short, bool)' if which == 'doorState' else 'Objects::SetEvtDoorExist(short, bool)', objs, evt, val)
                    op = [which, evt, val]
                cur = lanes()
                diff = []
                for base in cur:
                    a, b = prev[base], cur[base]
                    for i in range(len(b)):
                        if a[i] != b[i]:
                            diff.append([base, i, b[i]])
                prev = cur
                colp = g.r32(objs + 8)
                ncp = g.r32(objs + 0xc)
                case['ops'].append({
                    'op': op, 'diff': diff,
                    'col': g.rb(colp, 0x1c * cnt[0]).hex(), 'ncol': g.rb(ncp, 0x1c * cnt[1]).hex() if cnt[1] else '',
                })
            case['evts'] = {'col': col_ev, 'zone': zone_ev, 'door': door_ev}
            out['cases'].append(case)
        except Exception as e:  # noqa: BLE001
            out['cases'].append({'scene': sid, 'error': str(e)[:160]})
            w = None
    return out


def checkobj_vectors(rnd, first=0, last=171, stride=3, positions=24):
    """Cursor::CheckObject @0x5ea0c on a loaded scene with random GameData object bits
    (colAni show/motion, zone show, door exist/state flipped from the InitGameData defaults).
    Per cursor point: the cursor block after the call (evt +0x20, style +0x26, the motion cells
    SetBeforeCursor/ChangeFootCursor touch)."""
    out = {'format': 'roomofprey4-parity-room-checkobject-v1', 'cases': []}
    w = None
    uses = 0
    for sid in range(first, last + 1, stride):
        if w is None or uses >= 6:
            w = World()
            g = w.g
            cur = g.alloc(0x120)
            g.w32(w.cG + 0x84, cur)
            uses = 0
        uses += 1
        try:
            gd = g.r32(w.cG + 0x90)
            g.call('GameData::InitGameData()', gd)
            w.load_scene(sid)
            cnt = list(g.rb(w.map, 5))
            mapfile = g.r8(w.map + 0xa)
            objs = w.objs
            if cnt[0] + cnt[2] + cnt[3] == 0:
                continue
            bits = {'showCol': [], 'motCol': [], 'zone': [], 'doorExist': [], 'doorState': []}
            for i in range(cnt[0]):
                sv = rnd.choice([0, 1, 1])
                g.call('GameData::SetSwitchColAniObj(short, signed char, short)', gd, i, sv, mapfile)
                spr = g.call('Objects::GetObjectSprietResS(signed char, short)', objs, 1, i)
                n = s8(g.call('SpriteMgr::SP_GetActionCnt(tag_Sprite*)', g.r32(w.cG + 0xb4), spr)) if spr else 0
                mv = rnd.randint(0, max(0, n - 1))
                g.call('GameData::SetSwitchColAniObjMot(short, signed char, short)', gd, i, mv, mapfile)
                bits['showCol'].append(sv)
                bits['motCol'].append(mv)
            for i in range(cnt[2]):
                zv = rnd.choice([0, 1, 1])
                g.call('GameData::SetSwitchZoneObj(short, signed char, short)', gd, i, zv, mapfile)
                bits['zone'].append(zv)
            for i in range(cnt[3]):
                ev, dv = rnd.choice([0, 1, 1]), rnd.choice([0, 1])
                g.call('GameData::SetSwitchDoorExist(short, signed char, short)', gd, i, ev, mapfile)
                g.call('GameData::SetSwitchDoor(short, signed char, short)', gd, i, dv, mapfile)
                bits['doorExist'].append(ev)
                bits['doorState'].append(dv)
            g.call('Scene::ObjectAutoSet()')
            g.wb(cur, b'\0' * 0x120)
            g.call('Cursor::InitValue()', cur)
            col_p = g.r32(objs + 8)
            zone_p = g.r32(objs + 4)
            door_p = g.r32(objs)
            rects = []
            for i in range(cnt[0]):
                rects.append([s16(g.r16(col_p + 0x1c * i)), s16(g.r16(col_p + 0x1c * i + 2))])
            for i in range(cnt[2]):
                rects.append([s16(g.r16(zone_p + 0x1c * i)) + 5, s16(g.r16(zone_p + 0x1c * i + 2)) + 5])
            for i in range(cnt[3]):
                rects.append([s16(g.r16(door_p + 0x1c * i)) + 5, s16(g.r16(door_p + 0x1c * i + 2)) + 5])
            case = {
                'scene': sid, 'mapFile': mapfile, 'counts': cnt, 'bits': bits,
                'recs': {'col': g.rb(col_p, 0x1c * cnt[0]).hex(), 'zone': g.rb(zone_p, 0x1c * cnt[2]).hex() if cnt[2] else '',
                         'door': g.rb(door_p, 0x1c * cnt[3]).hex() if cnt[3] else ''},
                'steps': [],
            }
            for _ in range(positions):
                if rects and rnd.random() < 0.8:
                    rx, ry = rnd.choice(rects)
                    px, py = rx + rnd.randint(-14, 14), ry + rnd.randint(-16, 16)
                else:
                    px, py = rnd.randint(0, 420), rnd.randint(0, 250)
                px, py = max(0, px), max(0, py)
                g.w16(cur + 0xc, px)
                g.w16(cur + 0xe, py)
                pre = {
                    0x14: rnd.choice([0, 1, 2]), 0x15: rnd.choice([0, 1, 2, 3]), 0x16: rnd.choice([0, 1, 2, 3]),
                    0x1c: rnd.choice([0x64, 0, 1, 2]), 0x1d: rnd.choice([0x64, 0, 2, 3]), 0x1e: rnd.choice([0, 1, 2, 3]),
                    0x22: rnd.choice([0x64, 0x64, 0x64, 0, 2]), 0x10a: rnd.choice([0, 1]), 0x28: rnd.choice([0, 1]),
                    0x26: rnd.choice([0, 1]),
                }
                for off, v in pre.items():
                    g.w8(cur + off, v)
                g.w16(cur + 0x20, rnd.choice([0xffff, 3, 7]))
                before = g.rb(cur, 0x110).hex()
                g.call('Cursor::CheckObject()', cur)
                case['steps'].append({'x': px, 'y': py, 'before': before, 'after': g.rb(cur, 0x110).hex()})
            out['cases'].append(case)
            uses += 0
        except Exception as e:  # noqa: BLE001
            out['cases'].append({'scene': sid, 'error': str(e)[:160]})
            w = None
    return out

def cover_vectors():
    """[P4-C28] op89's cover wipe with the REAL wipe slot: Camera::SetEffCoverIn @0xa7d64 / SetEffCoverOut @0xa7e14 run
    SP_LoadSpriteRes(cam+0x28, def 0x5f8 = df1528_0, image 0x5d4 = df1492_0) as shipped code over the VFS seam.

    sprite: SpriteMgr::SP_DrawSprite_Res @0xca404 of the loaded slot over noise565(seed 4242) -> [action, frame byte, x, y, the
    frame byte after the call (SP_DrawSpriteEff's clamp), sha256 of the 400x240 surface].
    seqs: Scene::LoadScene(sid) on a zeroed GameData (no object shown, the frames-vectors bed), [cam+0x68] := 7, the setter, then per
    frame Map::DrawMap(g, false) (surface pre-filled 0x1234) and Camera::ProcCamera until the state is 0 again -> [state, +0xbe,
    +0xbc, +0x68, +0xc2 after the draw, (the slot's merger != 0 after ProcCamera), (sha256 on frames 0 and 2)]; the frames whose
    surface is not recorded run with DrawBgi / DrawMapImg / DrawObjects stubbed (the counters advance in DrawMap itself)."""
    import hashlib
    n = 400 * 240
    out = {'format': 'roomofprey4-parity-room-cover-v1', 'sprite': [], 'seqs': []}
    w = World()
    g = w.g
    g.wb(g.r32(w.cG + 0x90), b'\0' * 0x8000)
    fast = [False]
    for name in ('Map::DrawBgi(SDKGraphics*)', 'Map::DrawMapImg(SDKGraphics*, bool, bool, signed char)',
                 'Objects::DrawObjects(SDKGraphics*, short, short, short, short, signed char, short)'):
        g.stub(name, lambda mu: (g.ret(0) if fast[0] else None))
    w.load_scene(1)
    cam = w.cam
    g.call('Camera::SetEffCoverOut(unsigned char, unsigned char)', cam, 5, 0)
    sm = g.r32(w.cG + 0xb4)
    bg = noise565(n, 4242)
    fr = g.alloc(4)
    cases = [(a, f, 180, 120) for a in range(4) for f in (0, 1)] + [
        (0, 1, 18, 0), (1, 0, 342, 239), (2, 1, 0, 57), (3, 0, 300, 200), (2, 5, 100, 120), (3, 0xff, 250, 120), (0, 2, 180, 30)]
    for (a, f, x, y) in cases:
        g.wb(w.fb, bg)
        g.w8(fr, f)
        g.call('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)',
               sm, w.gr, cam + 0x28, a, 0, fr, x & 0xffffffff, y & 0xffffffff, 0x12, 0xffffffff, 0xffffffff, count=200_000_000)
        out['sprite'].append([a, f, x, y, g.r8(fr), hashlib.sha256(g.rb(w.fb, n * 2)).hexdigest()])
    for (sid, cover_out, kind, count) in [(1, 1, 0, 5), (1, 1, 1, 5), (1, 1, 2, 5), (1, 1, 3, 5), (1, 0, 1, 5), (1, 0, 2, 5),
                                          (1, 0, 3, 1), (0, 1, 2, 2), (0, 0, 0, 5)]:
        w.load_scene(sid)
        cam = w.cam
        g.w8(cam + 0x68, 7)
        g.call('Camera::SetEffCover%s(unsigned char, unsigned char)' % ('Out' if cover_out else 'In'), cam, count, kind)
        frames = []
        for i in range(20):
            fast[0] = i not in (0, 2)
            w.clear_fb(0x1234)
            g.call('Map::DrawMap(SDKGraphics*, bool)', w.map, w.gr, 0, count=400_000_000)
            rec = [g.r8(cam), g.r8(cam + 0xbe), g.r8(cam + 0xbc), g.r8(cam + 0x68), g.r8(cam + 0xc2)]
            if i in (0, 2):
                rec.append(hashlib.sha256(g.rb(w.fb, n * 2)).hexdigest())
            if g.r8(cam) == 0:
                frames.append(rec)
                break
            g.call('Camera::ProcCamera()', cam)
            rec.insert(5, 1 if g.r32(cam + 0x6c) else 0)
            frames.append(rec)
        fast[0] = False
        out['seqs'].append({'sid': sid, 'out': cover_out, 'kind': kind, 'count': count, 'frames': frames})
    return out


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'camera'
    rnd = random.Random(0x40c4a3)
    if mode == 'camera':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'camera-vectors.json')
        data = camera_vectors(rnd)
    elif mode == 'frames':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'frames-vectors.json')
        first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
        last = int(sys.argv[4]) if len(sys.argv) > 4 else 171
        data = frames_vectors(rnd, first, last)
    elif mode == 'objects':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'objects-vectors.json')
        first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
        last = int(sys.argv[4]) if len(sys.argv) > 4 else 171
        data = objects_vectors(rnd, first, last)
    elif mode == 'objset':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'objset-vectors.json')
        data = objset_vectors(rnd)
    elif mode == 'checkobj':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'checkobject-vectors.json')
        data = checkobj_vectors(rnd)
    elif mode == 'prims':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'prims-vectors.json')
        data = prims_vectors(rnd)
    elif mode == 'mapimg':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'mapimg-vectors.json')
        data = mapimg_vectors(rnd)
    elif mode == 'draw':
        path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(FIX, 'drawmap-vectors.json')
        data = draw_vectors(rnd)
    elif mode == 'cover':
        print(json.dumps(cover_vectors(), separators=(',', ':')))
        return
    else:
        raise SystemExit('unknown mode')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path))


if __name__ == '__main__':
    main()
