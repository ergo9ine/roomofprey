#!/usr/bin/env python3
"""rop4-ui-data-cpu.py - run UIData::load @0xcee3c natively (GameImpl::dynamic_ctor
@0x98b50 loads df1882_0 at @0x98cc4) and dump the in-memory UIData (pages ->
components -> collision frames -> subs) to
tests/fixtures/rop4-parity-ui/ui-data-native.json, which
tests/rop4-parity-ui-data.test.js compares against src/render/rop4/uidata.js.

Memory layout (from the loader): UIData+0x2c page array (stride 0x24: name at +0,
u8 flag +0x14, comps ptr +0x18, count +0x20); comp stride 0x40 (name +0, s16 x
+0x14, y +0x16, u8 wp +0x18, hp +0x19, u16 art +0x1a, u8 act +0x1c, frames ptr
+0x20 (8 B: s16 dx,dy,w,h), nFrames +0x28, subs ptr +0x2c (0x56 B), nSubs +0x34).
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'ui-data-native.json')


def main():
    o = O.Oracle(log_draws=False)
    G = o.G
    ud = G.r32(G.cVar + 0x7c)
    pg = G.r32(ud + 0x2c)
    n = G.r32(ud + 0x34)
    pages = []
    for i in range(n):
        p = pg + i * 0x24
        comps = []
        cbase = G.r32(p + 0x18)
        for k in range(G.r32(p + 0x20)):
            c = cbase + 0x40 * k
            fr = []
            fbase = G.r32(c + 0x20)
            for j in range(G.r32(c + 0x28)):
                fr.append([G.rs16(fbase + 8 * j + 2 * m) for m in range(4)])
            subs = []
            sbase = G.r32(c + 0x2c)
            for j in range(G.r32(c + 0x34)):
                s = sbase + 0x56 * j
                subs.append([G.rs16(s), G.rs16(s + 2), G.r16(s + 4), G.cstr(s + 6).decode('latin1'), G.cstr(s + 0x2e).decode('latin1')])
            comps.append({'name': G.cstr(c).decode('latin1'), 'x': G.rs16(c + 0x14), 'y': G.rs16(c + 0x16), 'wp': G.r8(c + 0x18),
                          'hp': G.r8(c + 0x19), 'art': G.r16(c + 0x1a), 'act': G.r8(c + 0x1c), 'frames': fr, 'subs': subs,
                          'init': [G.r8(c + 0x38), G.r8(c + 0x3a), G.r8(c + 0x3b), G.r8(c + 0x3c), G.r8(c + 0x3d), G.r8(c + 0x3e)]})
        pages.append({'name': G.cstr(p).decode('latin1'), 'flag': G.r16(p + 0x14), 'comps': comps})
    raw = G.record('df1882_0')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-data-cpu.py', 'record': 'df1882_0', 'recordSha256': hashlib.sha256(raw).hexdigest(),
                   'name': G.cstr(ud + 4).decode('latin1'), 'pages': pages}, _f, separators=(',', ':'))
    print(len(pages), 'pages', sum(len(p['comps']) for p in pages), 'comps ->', OUT)


if __name__ == '__main__':
    main()
