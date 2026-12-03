#!/usr/bin/env python3
"""rop4-notebook-cpu.py - run scripted sessions of the SHIPPED pack-4 collection frames (CharMenu 4, ProfileBase 5,
CollectDetail 6, Keyword 7, ColEnd 8, Mission 9, Timeline 14, MiniMap 15, CostumePageList 17 / Individually 18 / Buy 19)
under Unicorn (GameImpl::update + SDKCanvas::paint per frame) and record, per native frame, the normalized draw list,
the UI component state and the platform requests, so src/ui/rop4/frames/*.js can be diffed against it
(tests/rop4-parity-notebook*.test.js).  The session machinery is the UI agent's (rop4-ui-frames-cpu.py run_script,
rop4_ui_oracle.py); this file only adds the scenario DEFINITIONS and the native GameData seeding.

Usage: rop4-notebook-cpu.py [scenario-glob ...]    (default: all)
Fixtures: tests/fixtures/rop4-parity-notebook/frames-<scenario>.json

meta of a scenario: {'start': 'menu', 'lanes': {...}, ...}: the oracle boots to the MenuFrame (as the UI scenarios do), seeds
the Common record lanes into GameData at the native offsets (gd+0x192a / 0x100 / 0x167a / 0x50 / 0x2ce / 0x10b / 0x16ae /
0x192b: FS_LoadCommonDGameData @0x8d4a4), then the script runs.  The JS test replays the same seed through the port's seam.
"""
import fnmatch
import importlib.util
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rop4_ui_oracle as O  # noqa: E402

_spec = importlib.util.spec_from_file_location('rop4_ui_frames_cpu', os.path.join(HERE, 'rop4-ui-frames-cpu.py'))
UF = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(UF)
run_script, tap, rect_center = UF.run_script, UF.tap, UF.rect_center

OUTDIR = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook')

# gd offsets of the Common record lanes (FS_LoadCommonDGameData @0x8d4a4; src/game/rop4/common4.js ROP4_COMMON_LAYOUT)
LANE_GD = {'compPercent': 0x192a, 'endings': 0x100, 'mission': 0x167a, 'charMirror': 0x50, 'profile': 0x2ce,
           'keyword': 0x10b, 'miniMap': 0x16ae, 'counters': 0x192b}
LANE_W = {'compPercent': 1, 'endings': 11, 'mission': 4, 'charMirror': 3, 'profile': 0x17, 'keyword': 0x33, 'miniMap': 10, 'counters': 3}

SCENARIOS = {}


def seed_lanes(o, lanes):
    """Write the Common lanes into the native GameData (the in-memory copy of the cdg_h record)."""
    G = o.G
    gd = G.r32(G.cGVar + 0x90)
    for k, v in (lanes or {}).items():
        w = LANE_W[k]
        arr = v if isinstance(v, list) else [v]
        G.wb(gd + LANE_GD[k], bytes((list(arr) + [0] * w)[:w]))


def at_menu_seed(meta):
    def setup(o):
        o.step(2)
        o.change_frame(1, 0)
        o.take_reqs()
        o.snd['bgm'] = 1
        o.enable_game_requests()
        G = o.G
        s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731
        s16 = lambda v: (v & 0xffff) - 0x10000 if (v & 0xffff) >= 0x8000 else v & 0xffff  # noqa: E731
        o._entry('GameData::SetBuyItem(signed char, short, signed char)', lambda mu: o.reqs.append(['SetBuyItem', s8(G.reg(1)), s16(G.reg(2)), s8(G.reg(3))]))
        o._entry('FileSystem::FS_SaveDataType(signed char)', lambda mu: o.reqs.append(['FS_SaveDataType', s8(G.reg(1))]))
        seed_lanes(o, meta.get('lanes'))
        if meta.get('slide') is False:
            o.G.w8(o.G.cVar + 0x1c, 0)
        for k, v in (meta.get('opts') or {}).items():
            o.G.w8(o.G.cVar + 0x12 + int(k), v)
    return setup


def scn(name, script, lanes=None, slide=True, opts=None, post=None):
    meta = {'start': 'menu', 'bgm': 1, 'lanes': lanes or {}, 'slide': slide}
    if opts:
        meta['opts'] = opts

    def fn():
        return [['step', 4]] + script, meta, at_menu_seed(meta)
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


def bank2(values):
    """2-bit MSB-first bank bytes for a {index: value} map (GameData::Get2BitSwitch @0x8fe70)."""
    n = (max(values) // 4 + 1) if values else 0
    out = [0] * n
    for i, v in values.items():
        out[i >> 2] |= (v & 3) << (2 * (3 - (i & 3)))
    return out


def native_rects(frame_idx, comps, steps=40, lanes=None, slide=True):
    """Centres of collision rectangles of components of a frame (the geometry the scripts tap): comps = list (first rectangle each)
    or {comp: rectangle count}; -> comp -> [(x, y) per rectangle j]."""
    o = O.Oracle(fast=True)
    o.hook_requests()
    meta = {'lanes': lanes or {}, 'slide': slide}
    at_menu_seed(meta)(o)
    o.step(4)
    o.change_frame(2, frame_idx)
    o.step(steps)
    out = {}
    for c in comps:
        n = comps[c] if isinstance(comps, dict) else 1
        out[c] = [rect_center(o, c, j) for j in range(n)]
    return out


# ---------------------------------------------------------------------------------------------------------
# CharMenu (frame 4, scene 4 "4_COLLEC_CHAR")
# ---------------------------------------------------------------------------------------------------------
CHARS4 = {'charMirror': bank2({0: 1, 1: 1, 2: 2, 4: 1})}      # chars 0, 1, 2, 4 collected
CHARS1 = {'charMirror': bank2({3: 2})}                         # one character
CHARS9 = {'charMirror': bank2({i: 1 for i in range(9)})}       # all nine
PROF = {'profile': bank2({0: 1, 1: 2, 11: 1, 12: 1, 40: 1})}   # a few profile entries of chars 0, 1


def _def_charmenu():
    K = 0x80000
    r = native_rects(4, [5, 6, 7, 8, 9, 10, 11, 12, 0x17], lanes={**CHARS4, **PROF})
    c = lambda comp, j=0: r[comp][j]  # noqa: E731
    base = [['change', 2, 4]]
    scn('cm_open_empty', base + [['step', 40]])
    scn('cm_open_chars', base + [['step', 40]], lanes=CHARS4)
    scn('cm_open_noslide', base + [['step', 24]], lanes=CHARS4, slide=False)
    scn('cm_open_one', base + [['step', 40]], lanes=CHARS1)
    scn('cm_open_nine', base + [['step', 40]], lanes=CHARS9)
    scn('cm_next_prev', base + [['step', 40]] + tap(*c(10), 2) + [['step', 12]] + tap(*c(10), 2) + [['step', 12]] + tap(*c(11), 2) + [['step', 12]] + tap(*c(11), 2)
        + [['step', 8]] + tap(*c(11), 2) + [['step', 8]], lanes=CHARS4)
    scn('cm_next_wrap', base + [['step', 40]] + sum([tap(*c(10), 2) + [['step', 6]] for _ in range(6)], []), lanes=CHARS4)
    for name, comp in (('keyword', 5), ('ending', 6), ('mission', 7), ('costume', 8)):
        scn('cm_tap_%s' % name, base + [['step', 40]] + tap(*c(comp), 2) + [['step', 20]], lanes={**CHARS4, **PROF})
    scn('cm_tap_profile', base + [['step', 40]] + tap(*c(9), 2) + [['step', 20]], lanes={**CHARS4, **PROF})
    scn('cm_tap_profile12', base + [['step', 40]] + tap(*c(12), 2) + [['step', 20]], lanes={**CHARS4, **PROF})
    scn('cm_tap_back', base + [['step', 40]] + tap(*c(0x17), 2) + [['step', 20]], lanes={**CHARS4, **PROF})
    scn('cm_tap_back_noslide', base + [['step', 24]] + tap(*c(0x17), 2) + [['step', 8]], lanes=CHARS4, slide=False)
    OK = (206, 166)  # BigPopup mode 1 button (x - 0x12 .. +0x30, y + 0x1e .. +0x20) at the screen centre
    nopro = CHARS4
    scn('cm_locked_popup', base + [['step', 40]] + tap(*c(9), 2) + [['step', 12], ['press', 10, 10], ['step', 1], ['release', 10, 10], ['step', 3]] + tap(*c(5), 2)
        + [['step', 4]] + tap(*OK, 2) + [['step', 12]] + tap(*c(12), 2) + [['step', 12]] + tap(*OK, 2) + [['step', 12]], lanes=nopro)
    allp = {'profile': [0x55] * 0x14}                           # profiles 0..79 all seen
    scn('cm_bonus_profiles', base + [['step', 40]] + tap(*OK, 2) + [['step', 20]] + tap(*c(10), 2) + [['step', 8]], lanes={**CHARS4, **allp})
    allk = {'keyword': [0x55] * 50}                             # keywords 0..199
    alle = {'endings': [0x55] * 10}                             # endings 0..39
    allm = {'mission': [0xff, 0xff, 0x3f, 0]}                   # missions 0..21 (22 / 23 are the awards of this check)
    scn('cm_bonus_all', base + [['step', 40]] + sum([tap(*OK, 2) + [['step', 10]] for _ in range(5)], []) + tap(*c(11), 2) + [['step', 8]],
        lanes={**CHARS4, **allp, **allk, **alle, **allm})
    scn('cm_bonus_two', base + [['step', 40]] + sum([tap(*OK, 2) + [['step', 10]] for _ in range(3)], []), lanes={**CHARS4, **allk, **alle})
    scn('cm_bonus_noslide', base + [['step', 24]] + sum([tap(*OK, 2) + [['step', 10]] for _ in range(3)], []), lanes={**CHARS4, **allp, **allk}, slide=False)
    scn('cm_press_drag', base + [['step', 40], ['press', *c(10)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6],
                                 ['press', *c(8)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6]], lanes=CHARS4)


def main():
    _def_charmenu()
    names = [n for pat in (sys.argv[1:] or ['*']) for n in SCENARIOS if fnmatch.fnmatch(n, pat)]
    os.makedirs(OUTDIR, exist_ok=True)
    for n in names:
        script, meta, setup = SCENARIOS[n]()
        trace, o = run_script(script, setup, meta)
        path = os.path.join(OUTDIR, 'frames-%s.json' % n)
        with open(path, 'w') as _f:
            json.dump({'generator': 'tools/rop-audit/rop4-notebook-cpu.py', 'scenario': n, 'meta': meta,
                       'frameMs': o.frame_ms, 'trace': trace}, _f, separators=(',', ':'))
        print(n, len(trace), 'entries ->', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
