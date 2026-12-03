#!/usr/bin/env python3
"""rop4-mapsetback-cpu.py - golden vectors for GameFrame::DrawMapSetBack @0x94a64 (the df2123_0 map sliver) from the shipped
game under unicorn.

The booted first room (rop4_game_oracle.Game.boot_free_roam) is restored per case; the GameFrame flag [+0x180] (SetMapSetBack,
set by cond 18 slot 1) and the camera / background cells the routine reads (cam+0x10 viewH, cam+0x18 curY via [G+0x98];
bg height via [G+0x94]+8) are poked, N real GameImpl::update + paint frames are run and every drawRegion of df2123_0 is
recorded (position, region, gfx alpha / blend state), plus the frame counter byte [GameFrame+0x178]. A case in GameFrame
state 2 (the event frame) records whether the sliver is drawn there too.

Output: tests/fixtures/rop4-parity-text/mapsetback-vectors.json (consumed by tests/rop4-parity-text-mapsetback.test.js).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text', 'mapsetback-vectors.json')
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def main():
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    G, o = game.G, game.o
    snap = game.snapshot()
    cases = []
    for name, flag, state, curY, viewH, imgH, frames in [
        ('flag-on', 1, 3, None, None, None, 16),
        ('flag-off', 0, 3, None, None, None, 3),
        ('state2', 1, 2, None, None, None, 3),
        ('edge-hit', 1, 3, 100, 240, 355, 3),       # 100 + 240 = 340 >= 355 - 15
        ('edge-miss', 1, 3, 100, 240, 356, 3),      # 340 < 341
        ('tall-bottom', 1, 3, 400, 240, 640, 3),
        ('tall-top', 1, 3, 0, 240, 640, 3),
        ('short-view', 1, 3, 0, 180, 195, 3),       # 180 >= 180
    ]:
        game.restore(snap)
        frm = game.frm
        cam = G.r32(G.cGVar + 0x98)
        mp = G.r32(G.cGVar + 0x94)
        if state != 3:
            G.call('GameFrame::SetGFState(signed char)', frm, state)
        G.uc.mem_write(frm + 0x180, bytes([flag]))
        if curY is not None:
            G.uc.mem_write(cam + 0x18, (curY & 0xffff).to_bytes(2, 'little'))
            G.uc.mem_write(cam + 0x10, (viewH & 0xffff).to_bytes(2, 'little'))
            G.uc.mem_write(mp + 8, (imgH & 0xffff).to_bytes(2, 'little'))
        rec = {'name': name, 'flag': flag, 'state': state, 'curY': curY, 'viewH': viewH, 'imgH': imgH, 'frames': []}
        for _ in range(frames):
            ctr_before = G.r8(frm + 0x178)
            o.step(1)
            ops = [d for d in o.norm() if d['op'] == 'region' and d['rec'] == 'df2123_0']
            rec['frames'].append({'ctr': ctr_before, 'ctrAfter': G.r8(frm + 0x178), 'ops': ops})
        cases.append(rec)
        print(name, [len(f['ops']) for f in rec['frames']], file=sys.stderr)
    with open(OUT, 'w') as _f:
        json.dump({'cases': cases}, _f, separators=(',', ':'))


if __name__ == '__main__':
    main()
