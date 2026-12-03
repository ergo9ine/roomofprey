#!/usr/bin/env python3
"""rop3-roundrect-cpu.py — run DM_FillRoundRectRGB @0x3e7b0 on a real RGB565
framebuffer and write every pixel it changes (relative to (x, y)) for the
shapes the notebook leaves use (the 4x4 r4 note dot) plus a few others, so
tests/rop3-parity-notebook.test.js can pin rop3RoundRectPixels.

    python3 tools/rop-audit/rop3-roundrect-cpu.py [out.json]
"""
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop3_dlg_guest import Guest3, ROOT  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-notebook', 'roundrect-native.json')
g = Guest3(rgb_pixels=False)
g.dm_init()
buf = g.r32(g.syms['_lcdG'])
BG = 0x1234
X, Y = 10, 12
cases = []
for (w, h, r) in ((4, 4, 4), (6, 5, 3), (8, 8, 2), (5, 9, 4), (7, 4, 2), (3, 3, 1), (9, 6, 3)):
    g.fb_clear(BG)
    g.call('DM_FillRoundRectRGB', buf, X, Y, w, h, r, 100, 0x565149)
    fb = g.fb565()
    px = []
    for y in range(0, 40):
        for x in range(0, 40):
            v = struct.unpack_from('<H', fb, 2 * (y * 240 + x))[0]
            if v != BG:
                px.append([x - X, y - Y, v])
    cases.append({'w': w, 'h': h, 'r': r, 'alpha': 100, 'color': 0x565149, 'px': px})
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as _f:
    json.dump({'source': 'DM_FillRoundRectRGB @0x3e7b0 on guest3.arm32', 'cases': cases}, _f, separators=(',', ':'))
print('wrote', OUT, len(cases))
