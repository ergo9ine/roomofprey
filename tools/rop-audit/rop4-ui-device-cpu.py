#!/usr/bin/env python3
"""rop4-ui-device-cpu.py - the GameData readers the front-end frames call (GameStart's progress count, the extra-row keyword
switch), run under Unicorn over random Common-record lanes, so src/ui/rop4/device.js (`game` seam) can be diffed against them.

The Common lanes are written straight into the resident GameData (gd + 0x100 endings, gd + 0x10b keyword bank, gd + 0x167a mission
bits, gd + 0x50 character bank: tools/rop-audit/rop4-common-cpu.py layout), then GetSwitchEnd / GetSwitchKeyword / GetMissionSwitch /
GetCountOpenKeywordType(3) / GetCountEnableChar(true) / GetCountEnableKeywordType(3) / GetCountEnableMissionLevel(3) are called.
Fixture: tests/fixtures/rop4-parity-ui/device-vectors.json
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'device-vectors.json')
LANES = [('endings', 0x100, 11), ('keyword', 0x10b, 0x33), ('mission', 0x167a, 4), ('charMirror', 0x50, 3)]


def main():
    o = O.Oracle(fast=True)
    o.hook_requests()
    o.step(2)
    G = o.G
    gd = G.r32(G.cGVar + 0x90)
    csvp = G.r32(G.cGVar + 0xa8)
    for c in (5, 6, 7):
        G.call('CSVData::LoadCsvData(signed char)', csvp, c)
    s8 = lambda v: (v & 0xff) - 256 if (v & 0xff) >= 128 else v & 0xff  # noqa: E731
    s16 = lambda v: (v & 0xffff) - 65536 if (v & 0xffff) >= 32768 else v & 0xffff  # noqa: E731
    rng = random.Random(0x4d3c)
    cases = []
    for n in range(24):
        mode = n % 4  # 0 zero, 1 dense, 2 sparse, 3 uniform random
        lanes = {}
        for name, off, width in LANES:
            if mode == 0:
                b = bytes(width)
            elif mode == 1:
                b = bytes(rng.choice((0x55, 0xaa, 0xff, 0x6c, 0x9b)) for _ in range(width))
            elif mode == 2:
                b = bytes((1 << rng.randrange(8)) if rng.random() < 0.3 else 0 for _ in range(width))
            else:
                b = bytes(rng.randrange(256) for _ in range(width))
            lanes[name] = list(b)
            G.wb(gd + off, b)
        out = {
            'lanes': lanes,
            'kwAll': s16(G.call('GameData::GetCountEnableKeywordType(signed char)', gd, 3)),
            'mlAll': s16(G.call('GameData::GetCountEnableMissionLevel(signed char)', gd, 3)),
            'open': s16(G.call('GameData::GetCountOpenKeywordType(signed char)', gd, 3)),
            'chars': s8(G.call('GameData::GetCountEnableChar(bool)', gd, 1)),
            'swEnd': [s8(G.call('GameData::GetSwitchEnd(short)', gd, k)) for k in range(40)],
            'swKw': [s8(G.call('GameData::GetSwitchKeyword(short)', gd, k)) for k in range(200)],
            'mSw': [G.call('GameData::GetMissionSwitch(short)', gd, k) & 0xff for k in range(24)],
        }
        cases.append(out)
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-device-cpu.py', 'cases': cases}, _f, separators=(',', ':'))
    print('wrote', OUT, len(cases), 'cases')


if __name__ == '__main__':
    main()
