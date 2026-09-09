#!/usr/bin/env python3
"""rop4-achievement-cpu.py - the three achievement bars (ColEnd::CE_DrawAchievement @0xd3600, Keyword::KW_DrawAchievement
@0xa6348, Mission::CM_DrawAchievement @0x5265c) on the SHIPPED frames under Unicorn (tools/rop-audit/rop4_ui_oracle.py:
GameImpl::update + SDKCanvas::paint, the real UI scene, GrpMgr::DrawImage recorded).

For every frame and a spread of collection states the generator opens the frame (GameImpl::ChangeFrame(5, 7|8|9)), steps one
native frame (the bar is drawn from the first paint) and records the bar's draw calls (record, x, y) plus the frame cells
the bar read: ColEnd [+0x88] attainment / [+0x9a] total, Keyword [+0xaa] / [+0xa8], Mission [+0x92].

Output: tests/fixtures/rop4-parity-saves/achievement-vectors.json (tests/rop4-parity-saves-achievement.test.js).
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'achievement-vectors.json')
rng = random.Random(0x41434856)
BAR = ('df2185_0', 'df2186_0', 'df2187_0')


def bar(o):
    return [[x['rec'], x['x'], x['y']] for x in o.norm() if x['op'] in ('region', 'region2') and x.get('rec') in BAR]


def run(frame_idx, setup):
    o = O.Oracle(fast=True)
    G = o.G
    o.step(3)
    gd = G.r32(G.cGVar + 0x90)
    setup(G, gd)
    o.change_frame(5, frame_idx)
    o.step(1)
    f = o.frame
    cells = {}
    if frame_idx == 8:
        cells = {'attain': G.r16(f + 0x88), 'total': G.r16(f + 0x9a)}
    elif frame_idx == 7:
        cells = {'attain': G.r16(f + 0xaa), 'total': G.r16(f + 0xa8)}
    else:
        cells = {'attain': G.r8(f + 0x92), 'total': 24}
    return {'cells': cells, 'bar': bar(o)}


out = {'colend': [], 'keyword': [], 'mission': []}
for n in (0, 1, 2, 3, 6, 10, 17, 25, 33, 39, 40):
    ids = rng.sample(range(40), n)

    def setup(G, gd, ids=ids):
        for i in ids:
            G.call('GameData::SetSwitchEnd(short, signed char)', gd, i, rng.choice([1, 1, 2]))
    r = run(8, setup)
    r['n'] = n
    out['colend'].append(r)
for n in (0, 1, 2, 5, 20, 67, 100, 150, 199, 200):
    ids = rng.sample(range(200), n)
    states = [rng.choice([1, 2, 3]) for _ in ids]

    def setup(G, gd, ids=ids, states=states):
        for i, s in zip(ids, states):
            G.call('GameData::SetSwitchKeyword(short, signed char)', gd, i, s)
    r = run(7, setup)
    r['n'] = n
    r['states'] = {str(s): states.count(s) for s in (1, 2, 3)}
    out['keyword'].append(r)
for n in (0, 1, 2, 7, 12, 18, 22, 23):
    ids = rng.sample(range(23), n)

    def setup(G, gd, ids=ids):
        for i in ids:
            G.call('GameData::SetMissionSwitch(short, signed char)', gd, i, 1)
    r = run(9, setup)
    r['n'] = n
    out['mission'].append(r)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, {k: [(v['n'], v['cells']['attain'], len(v['bar'])) for v in vs] for k, vs in out.items()})
