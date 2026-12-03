#!/usr/bin/env python3
"""rop4-ui-menu-cpu.py - golden vectors for the pack-4 `Menu` cursor/paging helper
(Menu::* @0xab5ec-0xabcdc): random SetMenu / SetSelMenu configurations followed by random
method sequences; every call's return value and the 22 struct bytes are recorded.
Output: tests/fixtures/rop4-parity-ui/menu-vectors.json
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'menu-vectors.json')
P = 'Menu::'


def s32(v):
    return v - (1 << 32) if v >= 1 << 31 else v


def main():
    o = O.Oracle(log_draws=False, fast=True)
    G = o.G
    o.step(1)
    rng = random.Random(0x3e11)
    this = G.alloc(0x40)
    # name -> (arg kinds, returns s16/bool/None)
    methods = {
        'SetCurSel(short)': ('i', 's16'),
        'SetPage(short)': ('p', None),
        'CloseMenu()': ('', None),
        'GetCurSel()': ('', 's16'), 'GetMaxSel()': ('', 's16'), 'GetCurPage()': ('', 's16'), 'GetMaxPage()': ('', 's16'),
        'GetLinePerPage(short)': ('page', 's16'), 'GetMaxLine()': ('', 's16'), 'GetLinePerRow(short)': ('row', 's16'),
        'GetStartIdxPage(short)': ('page', 's16'), 'GetCountItemPerCurPage()': ('', 's16'),
        'ShiftCurSel2(short, int)': ('n,dir', None), 'ShiftCurSel(int)': ('dir', None),
        'KeyLeftRight(int)': ('key', 'bool'), 'ShiftRow(int)': ('dir', None), 'KeyUpDownRow(int)': ('key', 'bool'),
        'KeyUpDown(int)': ('key', None), 'ShiftRowNoLoop(int)': ('dir', None), 'KeyUpDownRowNoLoop(int)': ('key', 'bool'),
    }
    statics = {'IsOkKey(int)': 'key', 'IsCancelKey(int)': 'key'}
    KEYS = [1, 2, 4, 8, 0x10, 0x38, 0x200, 0x800, 0x1000, 0x2000, 0x8000, 0x80000, -2, 0, 3, 0x40]
    DIRS = [4, 8, 0x800, 0x2000, 0, 1, 2]
    cases = []
    for _ in range(700):
        G.wb(this, bytes(0x16))
        if rng.random() < 0.5:
            a, b, c = rng.randrange(0, 12), rng.randrange(1, 6), rng.randrange(0, 40)
            call = ['SetMenu', a, b, c]
            G.call(P + 'SetMenu(short, short, short)', this, a, b, c)
        else:
            a, b, c, d = rng.randrange(0, 12), rng.randrange(1, 6), rng.randrange(0, 40), rng.randrange(0, 20)
            call = ['SetSelMenu', a, b, c, d]
            G.call(P + 'SetSelMenu(short, short, short, short)', this, a, b, c, d)
        seq = []
        for _ in range(rng.randrange(1, 9)):
            name = rng.choice(list(methods))
            kinds = methods[name][0]
            args = []
            for k in [x for x in kinds.split(',') if x]:
                if k == 'i':
                    args.append(rng.randrange(-2, 45))
                elif k == 'p':
                    args.append(rng.randrange(1, 8))
                elif k in ('page',):
                    args.append(rng.randrange(0, 6))
                elif k == 'row':
                    args.append(rng.randrange(0, 20))
                elif k == 'n':
                    args.append(rng.randrange(1, 12))
                elif k == 'dir':
                    args.append(rng.choice(DIRS))
                elif k == 'key':
                    args.append(rng.choice(KEYS))
            r = G.call(P + name, this, *args)
            ret = methods[name][1]
            val = None
            if ret == 's16':
                val = ((r & 0xffff) ^ 0x8000) - 0x8000
            elif ret == 'bool':
                val = r & 0xff
            seq.append([name.split('(')[0], args, val, list(G.rb(this, 0x16))])
        for name, _k in statics.items():
            key = rng.choice(KEYS)
            r = G.call(P + name, this, key)
            seq.append([name.split('(')[0], [key], r & 0xff, list(G.rb(this, 0x16))])
        cases.append({'init': call, 'seq': seq})
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-menu-cpu.py', 'cases': cases}, _f, separators=(',', ':'))
    print(len(cases), 'cases ->', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
