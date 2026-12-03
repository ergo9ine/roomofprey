#!/usr/bin/env python3
"""rop4-notebook-a-cpu.py - scripted sessions of the SHIPPED pack-4 frames Keyword 7, ProfileBase 5 and CollectDetail 6 under Unicorn
(GameImpl::update + SDKCanvas::paint per frame), recording per native frame the normalized draw list, the UI component state and the
platform / GameData requests, for tests/rop4-parity-notebook-{keyword,profile,detail}.test.js.
The machinery (oracle, run_script, lane seeding, rectangle probing) is rop4-notebook-cpu.py's; this file adds the scenario DEFINITIONS of
notebook agent A's frames and the native seeds they need (the current room cGVar+4 / +6 and the in-game flag cGVar+0xa, CSV tables).

Usage: rop4-notebook-a-cpu.py [scenario-glob ...]    (default: all)
Fixtures: tests/fixtures/rop4-parity-notebook-a/frames-<scenario>.json

meta of a scenario: the notebook meta ({'start': 'menu', 'lanes': {...}, 'slide': bool, 'opts': {...}}) plus
  'inGame': 1   -> cGVar+0xa = 1 (a GameFrame is alive; GameFrame::CheckAndPlaySound / PlayTimePause are stubbed: no GameFrame exists),
                   the CSV tables 3 / 4 / 5 / 6 / 7 / 9 are loaded as the running game has them
  'room': n / 'flagB': n -> cGVar+4 (s16) / cGVar+6 (s8): the keyword highlight reads them
  'gd': {'0': [hero], '2': [3 bytes]} -> GameData cells gd+0 / gd+2 (the hero, the in-game character bank GetCountEnableChar(1) reads inside a game)
"""
import fnmatch
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rop4_ui_oracle as O  # noqa: E402

_spec = importlib.util.spec_from_file_location('rop4_notebook_cpu', os.path.join(HERE, 'rop4-notebook-cpu.py'))
N = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(N)
run_script, tap, rect_center, bank2 = N.run_script, N.tap, N.rect_center, N.bank2

OUTDIR = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a')
SCENARIOS = {}
s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731


def seed_a(o, meta):
    """The state a frame's caller (the GameFrame / the menu) leaves behind."""
    G = o.G
    if meta.get('inGame'):
        G.w8(G.cGVar + 0xa, 1)
        for n in ('GameFrame::CheckAndPlaySound()', 'GameFrame::PlayTimePause(bool)'):
            G.stub_ret(n, 0)
        csvp = G.r32(G.cGVar + 0xa8)
        for t in (3, 4, 5, 6, 7, 9):
            G.call('CSVData::LoadCsvData(signed char)', csvp, t)
    gd = G.r32(G.cGVar + 0x90)
    for k, v in (meta.get('gd') or {}).items():  # GameData cells at gd + offset: 0 = the hero, 2 = the in-game character bank (3 bytes)
        G.wb(gd + int(k), bytes(v if isinstance(v, list) else [v]))
    if 'room' in meta:
        G.w16(G.cGVar + 4, meta['room'])
    if 'flagB' in meta:
        G.w8(G.cGVar + 6, meta['flagB'])


def hooks_a(o):
    """Log the GameData writers of the frames that enable_game_requests() does not (the port's seam logs the same entries)."""
    G = o.G
    o._entry('GameData::SetSwitchProfile(signed char, signed char)', lambda mu: o.reqs.append(['SetSwitchProfile', s8(G.reg(1)), s8(G.reg(2))]))


def setup_for(meta):
    base = N.at_menu_seed(meta)

    def setup(o):
        base(o)
        hooks_a(o)
        seed_a(o, meta)
    return setup


def scn(name, script, lanes=None, slide=True, opts=None, **extra):
    meta = {'start': 'menu', 'bgm': 1, 'lanes': lanes or {}, 'slide': slide}
    meta.update(extra)
    if opts:
        meta['opts'] = opts

    def fn():
        return [['step', 4]] + script, meta, setup_for(meta)
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


RECT_CACHE = os.path.join(HERE, 'rop4-notebook-a-rects.json')


def rects(op, idx, comps, steps=40, pre=(), **meta):
    """Centres of the collision rectangles of a frame's components: comps = list or {comp: rectangle count}.  The probe (the frame run
    under Unicorn, UICore::getComponentCollision*) is memoised in rop4-notebook-a-rects.json: the geometry is scene data (independent of the
    seeds), and a probe costs ~15 s; delete the file to probe again."""
    key = json.dumps([op, idx, comps if isinstance(comps, list) else sorted(comps.items()), list(pre)], sort_keys=True)
    if os.path.exists(RECT_CACHE):
        with open(RECT_CACHE) as _f:
            cache = json.load(_f)
    else:
        cache = {}
    if key in cache:
        return {int(k): [tuple(v) for v in vs] for k, vs in cache[key].items()}
    out = _probe(op, idx, comps, steps, pre, **meta)
    if os.path.exists(RECT_CACHE):
        with open(RECT_CACHE) as _f:
            cache = json.load(_f)
    else:
        cache = {}
    cache[key] = {str(k): [list(v) for v in vs] for k, vs in out.items()}
    with open(RECT_CACHE, 'w') as _f:
        json.dump(cache, _f, indent=0, sort_keys=True)
    return out


def _probe(op, idx, comps, steps, pre, **meta):
    o = O.Oracle(fast=True)
    o.hook_requests()
    m = {'lanes': meta.pop('lanes', {}), 'slide': meta.pop('slide', True), **meta}
    setup_for(m)(o)
    o.step(4)
    for pop, pidx, pst in pre:  # frames the probed frame needs below it (the CharMenu hub: ProfileBase reads its character)
        o.change_frame(pop, pidx)
        o.step(pst)
    o.change_frame(op, idx)
    o.step(steps)
    out = {}
    for c in comps:
        n = comps[c] if isinstance(comps, dict) else 1
        out[c] = [rect_center(o, c, j) for j in range(n)]
    return out


# ---------------------------------------------------------------------------------------------------------
# Keyword (frame 7, scene 7), entered as SetSecondState(5, 7) from the menu / the CharMenu hub
# ---------------------------------------------------------------------------------------------------------
KW_EMPTY = {}
KW_SOME = {'keyword': bank2({0: 1, 1: 2, 2: 1, 3: 2, 25: 1, 26: 2, 28: 1, 29: 2, 30: 1, 37: 2, 38: 1})}
KW_ALL = {'keyword': bank2({i: 2 for i in range(200)})}
KW_NEW = {'keyword': bank2({i: 1 for i in range(200)})}
KW_MANY = {'keyword': bank2({i: 1 + (i % 2) for i in range(0, 130)})}
KW_TYPE0 = {'keyword': bank2({i: 1 + (i % 2) for i in (28, 29, 30, 37, 38, 39, 42, 43, 44, 45, 47, 50, 54, 55, 56, 57, 60, 61, 64, 65)})}
KW = [['change', 5, 7]]
KW_COMPS = list(range(4, 8)) + [8, 9, 10, 11, 12, 13, 14, 16] + list(range(17, 29)) + [29]


def _def_keyword():
    scn('kw_open_empty', KW + [['step', 40]], lanes=KW_EMPTY)
    scn('kw_open_some', KW + [['step', 40]], lanes=KW_SOME)
    scn('kw_open_all', KW + [['step', 40]], lanes=KW_ALL)
    scn('kw_open_new', KW + [['step', 40]], lanes=KW_NEW)
    r = rects(5, 7, KW_COMPS, lanes=KW_MANY)
    c = lambda comp, j=0: r[comp][j]  # noqa: E731
    scn('kw_tabs', KW + [['step', 20]] + sum([tap(*c(t), 2) + [['step', 6]] for t in (10, 11, 12, 9, 12, 10)], []) + [['step', 6]], lanes=KW_MANY)
    scn('kw_tabs_type0', KW + [['step', 20]] + tap(*c(10), 2) + [['step', 6]] + tap(*c(17), 2) + [['step', 6]] + tap(*c(11), 2) + [['step', 6]], lanes=KW_TYPE0)
    scn('kw_pages_all', KW + [['step', 20]] + sum([tap(*c(13), 2) + [['step', 5]] for _ in range(5)], []) + sum([tap(*c(14), 2) + [['step', 5]] for _ in range(3)], []), lanes=KW_MANY)
    scn('kw_pages_ends', KW + [['step', 20]] + sum([tap(*c(14), 2) + [['step', 4]] for _ in range(2)], []) + sum([tap(*c(13), 2) + [['step', 3]] for _ in range(18)], [])
        + sum([tap(*c(14), 2) + [['step', 3]] for _ in range(2)], []), lanes=KW_ALL)
    scn('kw_pages_type', KW + [['step', 20]] + tap(*c(11), 2) + [['step', 6]] + sum([tap(*c(13), 2) + [['step', 4]] for _ in range(3)], []) + tap(*c(14), 2) + [['step', 5]], lanes=KW_ALL)
    scn('kw_cells', KW + [['step', 20]] + tap(*c(17), 2) + [['step', 6]] + tap(*c(18), 2) + [['step', 6]] + tap(*c(22), 2) + [['step', 6]] + tap(*c(28), 2) + [['step', 6]], lanes=KW_SOME)
    scn('kw_cells_locked', KW + [['step', 20]] + tap(*c(20), 2) + [['step', 6]] + tap(*c(21), 2) + [['step', 6]] + tap(*c(17), 2) + [['step', 6]] + tap(*c(25), 2) + [['step', 6]], lanes=KW_SOME)
    scn('kw_cells_tabs', KW + [['step', 20]] + tap(*c(10), 2) + [['step', 4]] + tap(*c(18), 2) + [['step', 4]] + tap(*c(12), 2) + [['step', 4]] + tap(*c(17), 2) + [['step', 4]]
        + tap(*c(9), 2) + [['step', 4]], lanes=KW_SOME)
    scn('kw_press_drag', KW + [['step', 20], ['press', *c(17)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                               ['press', *c(18)], ['step', 2], ['release', *c(18)], ['step', 4], ['press', *c(18)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2],
                               ['release', 6, 6], ['step', 4], ['press', *c(11)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4],
                               ['press', *c(13)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4]], lanes=KW_SOME)
    scn('kw_close_slide', KW + [['step', 20]] + tap(*c(29), 2) + [['step', 30]], lanes=KW_SOME)
    scn('kw_close_noslide', KW + [['step', 20]] + tap(*c(29), 2) + [['step', 10]], lanes=KW_SOME, slide=False)
    scn('kw_side_profile', KW + [['step', 20]] + tap(*c(4), 2), lanes=KW_SOME)
    scn('kw_side_ending', KW + [['step', 20]] + tap(*c(6), 2), lanes=KW_SOME)
    scn('kw_side_mission', KW + [['step', 20]] + tap(*c(7), 2), lanes=KW_SOME)
    scn('kw_dead_taps', KW + [['step', 20]] + tap(*c(5), 2) + [['step', 3]] + tap(*c(8), 2) + [['step', 3]] + tap(5, 230, 2) + [['step', 3]], lanes=KW_SOME)
    # in a game (cGVar[0xa] != 0): the id list holds the enabled keywords only, the cells of the current room are highlighted
    rg = rects(5, 7, KW_COMPS, lanes=KW_SOME, inGame=1, room=69, flagB=0)
    g = lambda comp, j=0: rg[comp][j]  # noqa: E731
    scn('kw_game_open', KW + [['step', 40]], lanes=KW_SOME, inGame=1, room=69, flagB=0)
    scn('kw_game_room0', KW + [['step', 40]], lanes=KW_SOME, inGame=1, room=0, flagB=0)
    scn('kw_game_tabs', KW + [['step', 20]] + sum([tap(*g(t), 2) + [['step', 5]] for t in (10, 11, 12, 9)], []), lanes=KW_SOME, inGame=1, room=69, flagB=0)
    scn('kw_game_cells', KW + [['step', 20]] + tap(*g(17), 2) + [['step', 5]] + tap(*g(18), 2) + [['step', 5]] + tap(*g(19), 2) + [['step', 5]] + tap(*g(17), 2) + [['step', 5]],
        lanes=KW_SOME, inGame=1, room=69, flagB=0)
    scn('kw_game_pages', KW + [['step', 20]] + sum([tap(*g(13), 2) + [['step', 4]] for _ in range(2)], []) + tap(*g(14), 2) + [['step', 4]], lanes=KW_MANY, inGame=1, room=0, flagB=0)
    scn('kw_game_close', KW + [['step', 20]] + tap(*g(29), 2) + [['step', 30]], lanes=KW_SOME, inGame=1, room=69, flagB=0)
    # through the CharMenu hub (the frame stack of the shipped game): Keyword over / instead of the hub, its side buttons, the way back
    LH = {**CHARS4, **KW_SOME, 'profile': bank2({0: 1, 1: 2, 2: 1})}
    hub = rects(2, 4, [5, 6, 7, 9, 10, 11, 12], lanes=LH)
    hb = lambda comp: hub[comp][0]  # noqa: E731
    HUBK = [['change', 2, 4], ['step', 40]] + tap(*hb(5), 2) + [['step', 40]]
    scn('kw_hub_open', HUBK, lanes=LH)
    scn('kw_hub_to_profile', HUBK + tap(*c(4), 2) + [['step', 40]], lanes=LH)
    scn('kw_hub_close', HUBK + tap(*c(29), 2) + [['step', 40]], lanes=LH)
    scn('kw_hub_cells_close', HUBK + tap(*c(17), 2) + [['step', 6]] + tap(*c(10), 2) + [['step', 6]] + tap(*c(18), 2) + [['step', 6]] + tap(*c(29), 2) + [['step', 40]], lanes=LH)
    scn('kw_game_close_noslide', KW + [['step', 20]] + tap(*g(29), 2) + [['step', 10]], lanes=KW_SOME, inGame=1, room=69, flagB=0, slide=False)


# ---------------------------------------------------------------------------------------------------------
# ProfileBase (frame 5, scene 5), entered from the CharMenu hub (comps 9 / 12) as CallFrame(2, 5)
# ---------------------------------------------------------------------------------------------------------
CHARS4 = {'charMirror': bank2({0: 1, 1: 1, 2: 2, 4: 1})}      # characters 0, 1, 2, 4 collected (the hub's order)
PF_BANK = {'profile': bank2({0: 1, 1: 2, 2: 1, 5: 2, 6: 1, 10: 1, 11: 2, 12: 1, 20: 1, 40: 2})}
PF_FULL0 = {'profile': bank2({i: 1 + (i % 2) for i in range(0, 10)})}
HUB = [['change', 2, 4], ['step', 40]]
PF_COMPS = [5, 6, 7] + list(range(11, 21)) + [21, 22, 23]
HUB_PRE = [(2, 4, 40)]


def _def_profile():
    hub = rects(2, 4, [9, 10, 11, 12], lanes={**CHARS4, **PF_BANK})
    h = lambda comp: hub[comp][0]  # noqa: E731
    r = rects(2, 5, PF_COMPS, pre=HUB_PRE, lanes={**CHARS4, **PF_BANK})
    c = lambda comp: r[comp][0]  # noqa: E731
    L = {**CHARS4, **PF_BANK}
    OPEN = HUB + tap(*h(9), 2) + [['step', 40]]
    scn('pf_open', OPEN, lanes=L)
    scn('pf_open_pic12', HUB + tap(*h(12), 2) + [['step', 40]], lanes=L)
    scn('pf_open_noslide', HUB + tap(*h(9), 2) + [['step', 30]], lanes=L, slide=False)
    scn('pf_open_full', OPEN, lanes={**CHARS4, **PF_FULL0})
    scn('pf_open_char1', HUB + tap(*h(10), 2) + [['step', 10]] + tap(*h(9), 2) + [['step', 40]], lanes={**CHARS4, 'profile': bank2({10: 1, 11: 2, 13: 1})})
    scn('pf_cells', OPEN + tap(*c(11), 2) + [['step', 6]] + tap(*c(12), 2) + [['step', 6]] + tap(*c(13), 2) + [['step', 6]] + tap(*c(11), 2) + [['step', 6]], lanes=L)
    scn('pf_cells_full', OPEN + sum([tap(*c(k), 2) + [['step', 5]] for k in (11, 14, 20, 15, 12)], []), lanes={**CHARS4, **PF_FULL0})
    scn('pf_press_drag', OPEN + [['press', *c(11)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                 ['press', *c(12)], ['step', 2], ['release', *c(12)], ['step', 4], ['press', *c(12)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2],
                                 ['release', 6, 6], ['step', 4], ['press', *c(22)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4],
                                 ['press', *c(5)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4]], lanes=L)
    scn('pf_back', OPEN + tap(*c(22), 2) + [['step', 30]], lanes=L)
    scn('pf_close', OPEN + tap(*c(23), 2) + [['step', 30]], lanes=L)
    scn('pf_side_keyword', OPEN + tap(*c(5), 2), lanes=L)
    scn('pf_side_ending', OPEN + tap(*c(6), 2), lanes=L)
    scn('pf_side_mission', OPEN + tap(*c(7), 2), lanes=L)
    scn('pf_dead_taps', OPEN + tap(5, 230, 2) + [['step', 3]] + tap(*c(21), 2) + [['step', 3]], lanes=L)
    scn('pf_more', OPEN + tap(*c(12), 2) + [['step', 6]] + tap(*c(21), 2) + [['step', 20]], lanes=L)
    # inside a game (cGVar[0xa] != 0): the hub lists the characters of the in-game bank gd+2, the CSV tables are the game's
    GD = {'0': [1], '2': [0x68]}                      # hero 1; characters 0 / 1 / 2 = new / read / read
    LG = {**PF_BANK}
    OPENG = HUB + tap(*h(9), 2) + [['step', 40]]
    scn('pf_game_open', OPENG, lanes=LG, inGame=1, gd=GD)
    scn('pf_game_cells', OPENG + tap(*c(11), 2) + [['step', 6]] + tap(*c(12), 2) + [['step', 6]] + tap(*c(12), 2) + [['step', 30]], lanes=LG, inGame=1, gd=GD)
    scn('pf_game_back', OPENG + tap(*c(22), 2) + [['step', 30]], lanes=LG, inGame=1, gd=GD)
    scn('pf_game_close', OPENG + tap(*c(23), 2) + [['step', 30]], lanes=LG, inGame=1, gd=GD)
    scn('pf_more_second_tap', OPEN + tap(*c(12), 2) + [['step', 6]] + tap(*c(12), 2) + [['step', 20]], lanes=L)


# ---------------------------------------------------------------------------------------------------------
# CollectDetail (frame 6, scene 6), pushed over its caller with CallFrame(2, 6) after the caller stored its id in cGVar[0xc]
# ---------------------------------------------------------------------------------------------------------
CD_COMPS = [4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]
KW_PIC = {'keyword': bank2({i: 1 + (i % 2) for i in (28, 29, 30, 37, 38, 39, 42, 43, 44, 45, 47, 50, 54, 55, 56, 57, 60)})}   # type 0, ids with pictures: 29 39 42 44 50 55 56


def _def_detail():
    kc = lambda comp, j=0: rects(5, 7, KW_COMPS)[comp][j]  # noqa: E731
    d = rects(2, 6, CD_COMPS)
    dc = lambda comp: d[comp][0]  # noqa: E731
    T0 = KW + [['step', 20]] + tap(*kc(10), 2) + [['step', 6]]               # the Keyword frame on the type-0 tab
    SEL = lambda cell: tap(*kc(17 + cell), 2) + [['step', 6]]                # noqa: E731
    OPEN = lambda cell: SEL(cell) + tap(*kc(17 + cell), 2) + [['step', 30]]  # noqa: E731
    scn('cd_kw_open', T0 + OPEN(1), lanes=KW_PIC)
    scn('cd_kw_open_new', T0 + OPEN(0), lanes=KW_PIC)
    scn('cd_kw_more', T0 + SEL(1) + tap(*kc(16), 2) + [['step', 30]], lanes=KW_PIC)
    scn('cd_kw_walk', T0 + OPEN(1) + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(4)], []) + sum([tap(*dc(12), 2) + [['step', 5]] for _ in range(6)], []), lanes=KW_PIC)
    scn('cd_kw_walk_locked', KW + [['step', 20]] + OPEN_ALL(kc) + sum([tap(*dc(11), 2) + [['step', 4]] for _ in range(6)], []) + tap(*dc(14), 2) + [['step', 12]], lanes=KW_SOME)
    scn('cd_kw_zoom', T0 + OPEN(1) + tap(*dc(13), 2) + [['step', 5]] + tap(*dc(14), 2) + [['step', 5]] + tap(*dc(13), 2) + [['step', 5]] + tap(*dc(11), 2) + [['step', 4]] + tap(5, 5, 2)
        + [['step', 5]] + tap(*dc(12), 2) + [['step', 5]], lanes=KW_PIC)
    scn('cd_kw_back', T0 + OPEN(1) + tap(*dc(14), 2) + [['step', 20]], lanes=KW_PIC)
    scn('cd_kw_close', T0 + OPEN(1) + tap(*dc(15), 2) + [['step', 20]], lanes=KW_PIC)
    scn('cd_kw_side_keyword', T0 + OPEN(1) + tap(*dc(5), 2) + [['step', 20]], lanes=KW_PIC)
    scn('cd_kw_side_ending', T0 + OPEN(1) + tap(*dc(6), 2), lanes=KW_PIC)
    scn('cd_kw_side_mission', T0 + OPEN(1) + tap(*dc(7), 2), lanes=KW_PIC)
    scn('cd_kw_press_drag', T0 + OPEN(1) + [['press', *dc(11)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                          ['press', *dc(9)], ['step', 2], ['release', *dc(9)], ['step', 4], ['press', *dc(10)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2],
                                          ['release', 6, 6], ['step', 4], ['press', *dc(13)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4],
                                          ['press', *dc(5)], ['step', 2], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 2], ['release', 8, 8], ['step', 4]], lanes=KW_PIC)
    scn('cd_kw_dead_taps', T0 + OPEN(1) + tap(5, 230, 2) + [['step', 3]] + tap(*dc(9), 2) + [['step', 3]] + tap(*dc(10), 2) + [['step', 3]], lanes=KW_PIC)
    rg = rects(5, 7, KW_COMPS)
    g = lambda comp: rg[comp][0]  # noqa: E731
    GOPEN = KW + [['step', 20]] + tap(*g(17), 2) + [['step', 6]] + tap(*g(17), 2) + [['step', 30]]
    scn('cd_kw_game', GOPEN + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(3)], []) + tap(*dc(12), 2) + [['step', 5]] + tap(*dc(14), 2) + [['step', 12]],
        lanes=KW_SOME, inGame=1, room=69, flagB=0)
    scn('cd_kw_game_close', GOPEN + tap(*dc(15), 2) + [['step', 12]], lanes=KW_SOME, inGame=1, room=69, flagB=0)
    # the ALL tab past the open keywords: a cell of page 2 (the number quirk of KW_SetKeyInfo), its detail and the walk over locked ids
    scn('cd_kw_all_page2', KW + [['step', 20]] + tap(*kc(13), 2) + [['step', 5]] + OPEN_ALL_CELL(kc, 3) + sum([tap(*dc(11), 2) + [['step', 4]] for _ in range(3)], []), lanes=KW_SOME)
    _def_detail_more()


def _def_detail_more():
    """CollectDetail over ProfileBase (caller 5), ColEnd (caller 8) and Mission (caller 9): the callers are other frames, entered through the hub."""
    L = {**CHARS4, **PF_BANK}
    hub = rects(2, 4, [5, 6, 7, 9, 10, 11, 12], lanes=L)
    h = lambda comp: hub[comp][0]  # noqa: E731
    d = rects(2, 6, CD_COMPS)
    dc = lambda comp: d[comp][0]  # noqa: E731
    pr = rects(2, 5, PF_COMPS, pre=HUB_PRE, lanes=L)
    pc = lambda comp: pr[comp][0]  # noqa: E731
    PF = HUB + tap(*h(9), 2) + [['step', 40]]
    POPEN = lambda cell: tap(*pc(11 + cell), 2) + [['step', 6]] + tap(*pc(11 + cell), 2) + [['step', 30]]  # noqa: E731
    scn('cd_pf_open', PF + POPEN(0), lanes=L)
    scn('cd_pf_open_other', PF + POPEN(1), lanes=L)
    scn('cd_pf_more', PF + tap(*pc(12), 2) + [['step', 6]] + tap(*pc(21), 2) + [['step', 30]], lanes=L)
    scn('cd_pf_walk', PF + POPEN(0) + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(4)], []) + sum([tap(*dc(12), 2) + [['step', 5]] for _ in range(5)], []), lanes=L)
    scn('cd_pf_back', PF + POPEN(1) + tap(*dc(14), 2) + [['step', 30]], lanes=L)
    scn('cd_pf_walk_back', PF + POPEN(0) + tap(*dc(11), 2) + [['step', 5]] + tap(*dc(11), 2) + [['step', 5]] + tap(*dc(14), 2) + [['step', 30]] + tap(*pc(11), 2) + [['step', 6]], lanes=L)
    scn('cd_pf_close', PF + POPEN(0) + tap(*dc(15), 2) + [['step', 30]], lanes=L)
    scn('cd_pf_side_keyword', PF + POPEN(0) + tap(*dc(5), 2) + [['step', 20]], lanes=L)
    scn('cd_pf_side_profile', PF + POPEN(0) + tap(*dc(4), 2) + [['step', 30]], lanes=L)
    GDG = {'0': [1], '2': [0x68]}
    PFG = HUB + tap(*h(9), 2) + [['step', 40]]
    scn('cd_pf_game_open', PFG + POPEN(1) + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(2)], []) + tap(*dc(14), 2) + [['step', 30]] + tap(*pc(11), 2) + [['step', 6]], lanes=L, inGame=1, gd=GDG)
    scn('cd_pf_game_close', PFG + POPEN(0) + tap(*dc(15), 2) + [['step', 30]], lanes=L, inGame=1, gd=GDG)
    scn('cd_pf_press_drag', PF + POPEN(0) + [['press', *dc(11)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                             ['press', *dc(14)], ['step', 2], ['release', *dc(14)], ['step', 30]], lanes=L)
    # an ending page: ColEnd cells 17.. (endings 0.., the all-tab order)
    END = {**CHARS4, 'endings': bank2({0: 1, 1: 2, 2: 0, 3: 1, 6: 2, 7: 1, 12: 2, 20: 1})}
    ce = rects(5, 8, list(range(4, 8)) + [9, 10, 11, 12, 13, 14, 16] + list(range(17, 29)) + [29], pre=HUB_PRE, lanes=END)
    cc = lambda comp: ce[comp][0]  # noqa: E731
    EN = HUB + tap(*h(6), 2) + [['step', 40]]
    EOPEN = lambda cell: tap(*cc(17 + cell), 2) + [['step', 6]] + tap(*cc(17 + cell), 2) + [['step', 30]]  # noqa: E731
    scn('cd_end_open', EN + EOPEN(0), lanes=END)
    scn('cd_end_open_new', EN + EOPEN(3), lanes=END)
    scn('cd_end_open_locked', EN + EOPEN(2), lanes=END)
    scn('cd_end_walk', EN + EOPEN(0) + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(8)], []) + sum([tap(*dc(12), 2) + [['step', 5]] for _ in range(4)], []), lanes=END)
    scn('cd_end_replay', EN + EOPEN(6) + tap(*dc(13), 2), lanes=END)
    scn('cd_end_back', EN + EOPEN(1) + tap(*dc(11), 2) + [['step', 5]] + tap(*dc(14), 2) + [['step', 30]], lanes=END)
    scn('cd_end_close', EN + EOPEN(1) + tap(*dc(15), 2) + [['step', 30]], lanes=END)
    scn('cd_end_more', EN + tap(*cc(18), 2) + [['step', 6]] + tap(*cc(16), 2) + [['step', 30]], lanes=END)
    scn('cd_end_side_keyword', EN + EOPEN(1) + tap(*dc(5), 2) + [['step', 20]], lanes=END)
    # a mission page: Mission cells 16..
    MIS = {**CHARS4, 'mission': [0x7f, 0x01, 0x40, 0]}
    mr = rects(5, 9, list(range(4, 8)) + [9, 10, 11, 12, 13, 15] + list(range(16, 28)) + [28], pre=HUB_PRE, lanes=MIS)
    mc = lambda comp: mr[comp][0]  # noqa: E731
    MS = HUB + tap(*h(7), 2) + [['step', 40]]
    MOPEN = lambda cell: tap(*mc(16 + cell), 2) + [['step', 6]] + tap(*mc(16 + cell), 2) + [['step', 30]]  # noqa: E731
    scn('cd_mis_open', MS + MOPEN(0), lanes=MIS)
    scn('cd_mis_open_locked', MS + MOPEN(8), lanes=MIS)
    scn('cd_mis_walk', MS + MOPEN(0) + sum([tap(*dc(11), 2) + [['step', 5]] for _ in range(6)], []) + sum([tap(*dc(12), 2) + [['step', 5]] for _ in range(3)], []), lanes=MIS)
    scn('cd_mis_back', MS + MOPEN(1) + tap(*dc(14), 2) + [['step', 30]], lanes=MIS)
    scn('cd_mis_close', MS + MOPEN(1) + tap(*dc(15), 2) + [['step', 30]], lanes=MIS)


def OPEN_ALL_CELL(kc, cell):
    return tap(*kc(17 + cell), 2) + [['step', 6]] + tap(*kc(17 + cell), 2) + [['step', 30]]


def OPEN_ALL(kc):
    """The ALL tab, cell 0 (id 0, an open keyword) selected and opened."""
    return tap(*kc(17), 2) + [['step', 6]] + tap(*kc(17), 2) + [['step', 30]]


GROUPS = (('kw_', '_def_keyword'), ('pf_', '_def_profile'), ('cd_', '_def_detail'))


def main():
    pats = sys.argv[1:] or ['*']
    for prefix, fn in GROUPS:  # the groups probe rectangles at definition time: only define the groups a pattern can match
        if fn in globals() and any(p == '*' or p.startswith(prefix) or fnmatch.fnmatch(prefix + 'x', p) for p in pats):
            globals()[fn]()
    names = [n for pat in (sys.argv[1:] or ['*']) for n in SCENARIOS if fnmatch.fnmatch(n, pat)]
    os.makedirs(OUTDIR, exist_ok=True)
    for n in names:
        script, meta, setup = SCENARIOS[n]()
        trace, o = run_script(script, setup, meta)
        path = os.path.join(OUTDIR, 'frames-%s.json' % n)
        with open(path, 'w') as _f:
            json.dump({'generator': 'tools/rop-audit/rop4-notebook-a-cpu.py', 'scenario': n, 'meta': meta,
                       'frameMs': o.frame_ms, 'trace': trace}, _f, separators=(',', ':'))
        print(n, len(trace), 'entries ->', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
