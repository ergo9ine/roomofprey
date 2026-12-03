#!/usr/bin/env python3
"""rop3-mapimg-cpu.py — run the RoP3 guest's map image LAYERS under Unicorn
and write the golden vectors tests/rop3-parity-room-mapimg.test.js replays
through src/game/rop3/world3.js.

    python3 tools/rop-audit/rop3-mapimg-cpu.py [out.json]

Natively executed (.analysis/rop3/native/guest3.arm32, the rop3-world-cpu.py
World harness): Map_setBgiType @0x73704 -> Map_loadBgi @0x735f8, Map_drawBgi
@0x72d14, Map_setFgiRgbType @0x74134 -> Map_loadFgi @0x74054, Map_drawFgi
@0x73730, Map_drawTape @0x72870, Map_drawFireEffect @0x74300, plus the
camera setters/Map_initVar that move the show box and camera. Stubbed and
logged: GM_LoadImage (writes the per-case image size into the 0x18-byte GM
cell: +2 width, +4 height, rest 0), GM_DrawEffectClip / GM_DrawEffect (every
argument, the struct-by-value image reduced to its width/height),
SP_loadSpResS, SP_getMaxFrame / SP_drawSprite (the rop3-world-cpu.py model,
fgi sprite = bank 4), DM_FillRectRGB / DM_FillRectBlendingRGB, and
DM_change255Alpha (identity, as in the world vectors). MainFrame_Get is real:
the case writes the `mainFrame` counter word. Compared after every call: the
whole 0xbc-byte map block, the camera block and the call log.
"""
import hashlib
import importlib.util
import json
import os
import random
import struct
import sys

HERE = os.path.dirname(__file__)
sys.path.insert(0, HERE)
_spec = importlib.util.spec_from_file_location('rop3world', os.path.join(HERE, 'rop3-world-cpu.py'))
RW = importlib.util.module_from_spec(_spec)
sys.argv, _argv = [sys.argv[0]], sys.argv
_spec.loader.exec_module(RW)
sys.argv = _argv
from rop3_world_guest import ROOT, BIN, s8, s16, s32  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-mapimg', 'native-vectors.json')


class MapWorld(RW.World):
    def __init__(self):
        super().__init__()
        g = self.g
        for nm in ('Map_drawBgi', 'Map_drawFgi'):
            g.unstub(nm)
        self.main = g.addr('mainFrame')
        self.opt = g.addr('_iOptionSel')
        def load_image(gg):
            dst = gg.reg(0)
            name = self.cstr(gg.reg(1))
            wh = self.case['images'].get(name, [0, 0])
            gg.wbytes(dst, b'\0' * 0x18)
            gg.w16(dst + 2, wh[0])
            gg.w16(dst + 4, wh[1])
            self.log.append(['img', name])
        g.stub('GM_LoadImage', load_image)

        def sprintk(gg):
            # MC_knlSprintk(dst, fmt, ...) -> vsnprintf: the loaders only use
            # "%s%02d" (r2 = prefix, r3 = id).
            fmt = self.cstr(gg.reg(1))
            assert fmt == '%s%02d', fmt
            v = s32(gg.reg(3))
            txt = self.cstr(gg.reg(2)) + ('%02d' % v)
            gg.wbytes(gg.reg(0), txt.encode('latin1') + b'\0')
            return len(txt)
        g.stub('MC_knlSprintk', sprintk)

        def load_spr(gg):
            self.log.append(['sprload', self.cstr(gg.reg(1)), self.cstr(gg.reg(2))])
        g.stub('SP_loadSpResS', load_spr)

    def cstr(self, a):
        out = b''
        while True:
            c = self.g.r8(a)
            if c == 0:
                return out.decode('latin1')
            out += bytes([c])
            a += 1

    def state(self):
        g = self.g
        return [g.rbytes(self.map, 0xbc).hex(), g.rbytes(self.cam, 0x104).hex()]

    def reset(self, case):
        super().reset(case)
        g = self.g
        g.w32(self.main, 0)
        for i in range(10):
            g.w8(self.opt + i, 0)

    def op(self, o):
        g = self.g
        name, a = o[0], o[1:]
        if name == 'mapload':
            g.wbytes(self.cam, b'\0' * 0x104)
            g.wbytes(self.map, b'\0' * 0xbc)
            g.w16(self.map + 0x12, a[0])
            g.w16(self.map + 0x14, a[1])
            g.call('Map_initVar')
        elif name == 'opt':
            g.w8(self.opt + a[0], a[1])
        elif name == 'frame':
            g.w32(self.main, a[0])
        elif name == 'shake':
            g.w8(self.cam + 0x6c, a[0])
            g.w8(self.cam + 0x6d, a[1])
        elif name == 'poke16':
            g.w16(self.map + a[0], a[1])
        elif name == 'poke8':
            g.w8(self.map + a[0], a[1])
        else:
            super().op(o)


def gen_case(rnd, idx):
    lw, lh = rnd.choice([(240, 400), (240, 400), (240, 320), (320, 480), (240, 290)])
    mw = rnd.choice([240, 300, 360, 480, 200, rnd.randint(100, 640)])
    mh = rnd.choice([280, 220, 300, 400, 560, rnd.randint(100, 700)])
    images = {}

    def dim():
        return [rnd.choice([0, rnd.randint(1, 60), rnd.randint(60, 700), 240, 280]), rnd.choice([0, rnd.randint(1, 60), rnd.randint(60, 700), 280, 400])]
    for i in range(0, 4):
        images[f'bgi/IMG_BGI_{i:02d}'] = dim()
        images[f'fgi/IMG_FGI_{i:02d}'] = dim()
    images['bgi/IMG_BGI_-1'] = dim()
    images['i/IMG_PL'] = rnd.choice([[84, 320], [84, 320], dim()])
    case = {'label': f'mapimg {idx}', 'seed': rnd.randint(0, 0xffffffff), 'lcd': [lw, lh], 'images': images,
            'lists': {'def': [], 'top': [], 'par': 0}, 'cols': {}, 'coverH': 0, 'fgi': 0, 'particles': 0,
            'objects': {'doors': [], 'nors': [], 'zones': []}, 'canMove': 0, 'itemCount': 0, 'cash': 0, 'ops': []}
    ops = case['ops']
    ops.append(['mapload', mw, mh])
    ops.append(['opt', 3, rnd.choice([0, 1, 1])])
    ops.append(['opt', 4, rnd.choice([0, 1, 1])])
    for _ in range(rnd.randint(15, 60)):
        r = rnd.random()
        if r < 0.12:
            ops.append(['Map_setBgiType', rnd.choice([0, 1, 2, 3, -1]), rnd.choice([0, 1, 2, 3, 4, 5, 6, -1]), rnd.randint(0, 0xffffffff)])
        elif r < 0.22:
            ops.append(['Map_setFgiRgbType', rnd.choice([0, 1, 2, 3, -1]), rnd.choice([0, 1, 2, 3, 4, 5, 6, 7, -1]),
                        rnd.choice([0, 0, 1, 4, 17]), rnd.choice([0, 30, 100, 255])])
        elif r < 0.30:
            ops.append([rnd.choice(['Map_setDirectCameraPixel', 'Map_setDirectCameraPixel', 'Map_setSmoothCameraPixel']),
                        rnd.randint(-200, 200), rnd.randint(-200, 200)])
        elif r < 0.34:
            ops.append(['shake', rnd.choice([0, 0, 3, 0xfb, 0x80, 0x7f]), rnd.choice([0, 0, 2, 0xfd])])
        elif r < 0.40:
            ops.append(['frame', rnd.randint(0, 9)])
        elif r < 0.46:
            off = rnd.choice([0x48, 0x92, 0x94, 0x96, 0x98, 0x9a, 0x32, 0x34, 0xa6, 0xa8])
            ops.append(['poke16', off, rnd.choice([0, 1, 4, 5, 0xffff, 0x8000, rnd.randint(0, 0xffff), rnd.randint(0, 700)])])
        elif r < 0.49:
            ops.append(['poke8', rnd.choice([0x8c, 0x2b, 0x90, 0x9c, 0x2a]), rnd.randint(0, 255)])
        elif r < 0.52:
            ops.append(['opt', rnd.choice([3, 4]), rnd.choice([0, 1])])
        elif r < 0.53:
            ops.append(['Map_procCamera'])
        elif r < 0.55:
            ops.append(['Map_setPinLight'])
            for _ in range(rnd.randint(1, 30)):
                ops.append(['Map_drawMap', 0])
                ops.append(['loop', 'Map_procCamera', rnd.randint(1, 3)])
        elif r < 0.60:
            ops.append(['Map_drawTape'])
        elif r < 0.63:
            ops.append(['Map_drawFireEffect'])
        elif r < 0.82:
            ops.append(['Map_drawBgi'])
        else:
            ops.append(['Map_drawFgi'])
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
    w = MapWorld()
    rnd = random.Random(20261002)
    cases = [gen_case(rnd, i) for i in range(600)]
    out = []
    for c in cases:
        t = run(w, c)
        dig = hashlib.sha256(json.dumps(t, separators=(',', ':')).encode()).hexdigest()[:16]
        out.append({**c, 'digest': dig, 'steps': len(t)})
        if os.environ.get('MAPIMG_DUMP') and len(out) <= int(os.environ['MAPIMG_DUMP']):
            import tempfile
            with open(os.path.join(tempfile.gettempdir(), f'mapimg-{len(out) - 1}.json'), 'w') as _f:
                json.dump(t, _f)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(BIN, 'rb') as _f:
        bin_sha = hashlib.sha256(_f.read()).hexdigest()
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {
                'binary': '.analysis/rop3/native/guest3.arm32',
                'sha256': bin_sha,
                'generator': 'tools/rop-audit/rop3-mapimg-cpu.py',
            },
            'cases': out,
        }, _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


if __name__ == '__main__':
    main()
