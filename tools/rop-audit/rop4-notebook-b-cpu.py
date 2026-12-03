#!/usr/bin/env python3
"""rop4-notebook-b-cpu.py - scripted sessions of the SHIPPED pack-4 frames ColEnd 8, Mission 9, Timeline 14 and MiniMap 15 under
Unicorn (GameImpl::update + SDKCanvas::paint per frame), recording per native frame the normalized draw list, the UI component
state and the platform / GameData requests, for tests/rop4-parity-notebook-{minimap,timeline,colend,mission}.test.js.
The machinery (oracle, run_script, lane seeding, rectangle probing) is rop4-notebook-cpu.py's; this file adds the scenario
DEFINITIONS of agent B's frames and the native seeds they need (the current room cGVar+4, CSV tables, the timeline latch).

Usage: rop4-notebook-b-cpu.py [scenario-glob ...]    (default: all)
Fixtures: tests/fixtures/rop4-parity-notebook-b/frames-<scenario>.json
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
tap, rect_center, bank2 = N.tap, N.rect_center, N.bank2

OUTDIR = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-b')

def run_script(script, setup=None, meta=None):
    """The UI agent's run_script (rop4-ui-frames-cpu.py) plus two items of this file: ['pause'] / ['resume'] = GameImpl::pause() / resume()
    (the frame's vtable +0x58 / +0x5c). Everything else is delegated: the script is cut at those items and the pieces run in ONE oracle
    through UF.run_script's own loop (state carried by the setup / the shared Oracle)."""
    if not any(it[0] in ('pause', 'resume') for it in script):
        return N.run_script(script, setup, meta)
    o = O.Oracle(fast=True)
    o.hook_requests()
    if setup:
        setup(o)
    trace = []
    prev = {'d': None, 'u': None}

    def steps(n):
        for _ in range(n):
            o.step(1)
            d = o.norm()
            ui = o.ui_state()
            ent = {'c': o.class_name()}
            if d != prev['d']:
                ent['d'] = d
                prev['d'] = d
            if ui != prev['u']:
                ent['u'] = ui
                prev['u'] = ui
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
    for item in script:
        kind = item[0]
        if kind == 'step':
            steps(item[1])
        elif kind in ('press', 'drag', 'release'):
            o.pointer(kind, item[1], item[2])
            ent = {'in': [kind, item[1], item[2]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        elif kind == 'change':
            o.change_frame(item[1], item[2])
            ent = {'in': ['change', item[1], item[2]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        elif kind == 'chunk':
            o.G.call('UtilMgr::UM_LoadMultiTextChunk(signed char)', item[1])
            trace.append({'in': ['chunk', item[1]]})
        elif kind in ('pause', 'resume'):
            o.G.call('GameImpl::%s()' % kind)
            ent = {'in': [kind]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        else:
            raise ValueError(kind)
    return trace, o

SCENARIOS = {}
s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731


def seed_b(o, meta):
    """The state a frame's caller (the GameFrame / the menu) leaves behind: CSV tables, the current room, GameData cells."""
    G = o.G
    csvp = G.r32(G.cGVar + 0xa8)
    for t in meta.get('csv', []):
        G.call('CSVData::LoadCsvData(signed char)', csvp, t)
    if 'room' in meta:
        G.w16(G.cGVar + 4, meta['room'])
    if meta.get('inGame') or meta.get('stubGame'):
        # a GameFrame is alive (cGVar[0xa]): the frames' Process / Resume / Pause call GameFrame::CheckAndPlaySound / PlayTimePause on the
        # (absent) game object - the platform-side game is not under test, so those two are stubbed by symbol and logged as requests
        if meta.get('inGame'):
            G.w8(G.cGVar + 0xa, 1)
        G.stub_ret('GameFrame::CheckAndPlaySound()', 0)
        G.stub_ret('GameFrame::PlayTimePause(bool)', 0)
        o._entry('GameFrame::CheckAndPlaySound()', lambda mu: o.reqs.append(['CheckAndPlaySound']))
        o._entry('GameFrame::PlayTimePause(bool)', lambda mu: o.reqs.append(['PlayTimePause', G.reg(1) & 0xff]))
    gd = G.r32(G.cGVar + 0x90)
    for k, v in (meta.get('gd') or {}).items():
        off = int(k, 0)
        G.wb(gd + off, bytes(v if isinstance(v, list) else [v]))


def setup_for(meta):
    base = N.at_menu_seed(meta)

    def setup(o):
        base(o)
        G = o.G
        gd_hook(o)
        seed_b(o, meta)
    return setup


def gd_hook(o):
    """Log GameData::SetMiniMapSwitch (the visited-room stamp) as a request: the port's seam logs the same entry."""
    G = o.G
    o._entry('GameData::SetMiniMapSwitch(signed char, signed char)', lambda mu: o.reqs.append(['SetMiniMapSwitch', s8(G.reg(1)), s8(G.reg(2))]))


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


def rects(frame_idx, comps, steps=40, op=2, **meta):
    """Centres of the collision rectangles of a frame's components: comps = list or {comp: rectangle count}."""
    o = O.Oracle(fast=True)
    o.hook_requests()
    m = {'lanes': meta.pop('lanes', {}), 'slide': meta.pop('slide', True), **meta}
    setup_for(m)(o)
    o.step(4)
    o.change_frame(op, frame_idx)
    o.step(steps)
    out = {}
    for c in comps:
        n = comps[c] if isinstance(comps, dict) else 1
        out[c] = [rect_center(o, c, j) for j in range(n)]
    return out


# ---------------------------------------------------------------------------------------------------------
# MiniMap (frame 15, scene 11)
# ---------------------------------------------------------------------------------------------------------
MM_ALL = [1, 2, 3, 4, 5, 6, 10, 11, 12] + list(range(15, 36)) + [70, 71, 72]   # SetMiniMapSwitch @0x92e28-0x92ed8 (33 ids)


def mm_bank(ids):
    out = [0] * 10
    for i in ids:
        out[i >> 3] |= 1 << (i & 7)
    return out


def fuzz_script(rng, centres, n, steps0=30, edge=0.1):
    """A seeded random session: taps (press / hold / release on a component centre), drag-offs, drags that come back, and idle frames.
    `centres` = list of (x, y); `edge` = share of taps on arbitrary points (empty space / borders)."""
    out = [['step', steps0]]
    for _ in range(n):
        r = rng.random()
        x, y = rng.choice(centres)
        if rng.random() < edge:
            x, y = rng.randrange(0, 400), rng.randrange(0, 240)
        if r < 0.6:
            out += tap(x, y, rng.randint(1, 3)) + [['step', rng.randint(1, 7)]]
        elif r < 0.78:
            out += [['press', x, y], ['step', rng.randint(1, 3)], ['drag', rng.randrange(0, 400), rng.randrange(0, 240)], ['step', 1],
                    ['drag', rng.randrange(0, 400), rng.randrange(0, 240)], ['step', rng.randint(1, 3)], ['release', rng.randrange(0, 400), rng.randrange(0, 240)], ['step', rng.randint(1, 4)]]
        elif r < 0.86:
            out += [['press', x, y], ['step', 2], ['drag', x, y], ['step', 1], ['drag', x, y], ['step', 2], ['release', x, y], ['step', rng.randint(1, 5)]]
        else:
            out += [['step', rng.randint(1, 9)]]
    return out


def _def_minimap():
    meta = {'csv': [9]}
    r = rects(15, [12, 9, 11], lanes={}, room=5, **meta)
    c = lambda comp, j=0: r[comp][j]  # noqa: E731
    open_ = [['change', 2, 15]]
    for room in range(75):
        scn('mm_open_r%02d' % room, open_ + [['step', 36]], room=room, **meta)
    scn('mm_close', open_ + [['step', 36]] + tap(*c(12), 2) + [['step', 30]], room=5, **meta)
    scn('mm_close_early', open_ + [['step', 3]] + tap(*c(12), 2) + [['step', 30]], room=5, **meta)
    scn('mm_tap_other', open_ + [['step', 36]] + tap(200, 120, 2) + [['step', 3]] + tap(*c(9), 2) + [['step', 3]] + tap(*c(11), 2) + [['step', 3]] + tap(20, 20, 2) + [['step', 4]], room=20, **meta)
    scn('mm_press_drag', open_ + [['step', 36], ['press', *c(12)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6],
                                  ['press', *c(12)], ['step', 2], ['drag', *c(12)], ['step', 1], ['drag', *c(12)], ['step', 2], ['release', *c(12)], ['step', 30]], room=33, **meta)
    scn('mm_visit_all', open_ + [['step', 36]], room=72, lanes={'miniMap': mm_bank([i for i in MM_ALL if i != 72])}, **meta)
    scn('mm_visit_all_other', open_ + [['step', 36]], room=50, lanes={'miniMap': mm_bank(MM_ALL)}, **meta)
    scn('mm_visit_one_missing', open_ + [['step', 36]], room=3, lanes={'miniMap': mm_bank([i for i in MM_ALL if i not in (3, 30)])}, **meta)
    scn('mm_pause_resume', open_ + [['step', 36], ['pause'], ['step', 2], ['resume'], ['step', 2]], room=33, stubGame=True, **meta)
    scn('mm_ingame', open_ + [['step', 36]] + tap(*c(12), 2) + [['step', 30]], room=21, inGame=True, **meta)
    import random
    for seed in (1, 2):
        rng = random.Random(100 + seed)
        scn('mm_fuzz%d' % seed, open_ + fuzz_script(rng, [c(12), c(9), c(11), (200, 120), (30, 20)], 40, 36), room=rng.randrange(75), **meta)
    scn('mm_goal_idx', open_ + [['step', 36]], room=17, gd={'0x187e': 9}, **meta)
    scn('mm_goal_idx_last', open_ + [['step', 36]], room=40, gd={'0x187e': 93}, **meta)


# ---------------------------------------------------------------------------------------------------------
# Timeline (frame 14, scene 10)
# ---------------------------------------------------------------------------------------------------------
def tl_gd(words=None, switches=(1, 1, 1, 1, 1), sel=(0, 0), fill=-1):
    """GameData cells of a Timeline scenario: the 165 timeline words gd+0x16b8 ({slot: row id}, `fill` elsewhere - the oracle's GameData
    starts zeroed, the native reset value is -1), the five tab switches gd+0x58, the select latch gd+0x187c (column) / 0x187d (row)."""
    ws = [fill] * 165
    for k, v in (words or {}).items():
        ws[k] = v
    raw = []
    for v in ws:
        raw += [v & 0xff, (v >> 8) & 0xff]
    return {'0x16b8': raw, '0x58': list(switches), '0x187c': [sel[0], sel[1]]}


TL_WORDS = {s_: (s_ * 7) % 262 for s_ in (0, 1, 2, 5, 6, 7, 10, 12, 15, 17, 20, 25, 31, 40, 50, 60, 90, 100, 120, 150, 164)}
TL_META = {'csv': [3, 9], 'chunk': 1}


def tl_scn(name, script, **kw):
    kw.setdefault('gd', tl_gd(TL_WORDS))
    return scn(name, [['chunk', 1]] + script, **TL_META | kw)


def _def_timeline():
    gd0 = tl_gd(TL_WORDS, sel=(2, 3))
    r = rects(14, {c: 1 for c in [0xb, 0x69, 0x2a] + list(range(0xc, 0xc + 30)) + list(range(0x2b, 0x2b + 30)) + list(range(0x4a, 0x4a + 30))}, gd=gd0, **TL_META)
    c = lambda comp: r[comp][0]  # noqa: E731
    open_ = [['change', 2, 14]]
    tl_scn('tl_open_basic', open_ + [['step', 44]], gd=gd0)
    tl_scn('tl_open_sel_low', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(1, 2)))
    tl_scn('tl_open_sel_mid', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(0, 3)))
    tl_scn('tl_open_sel_mid2', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(2, 20)))
    tl_scn('tl_open_sel_edge90', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(4, 28)))
    tl_scn('tl_open_sel_edge91', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(0, 29)))
    tl_scn('tl_open_sel_high', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(4, 32)))
    tl_scn('tl_open_sel_oob', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(4, 40)))
    tl_scn('tl_open_sel_empty', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, sel=(3, 4)))
    tl_scn('tl_open_locked_tabs', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, switches=(0, 0, 0, 0, 0), sel=(0, 0)))
    tl_scn('tl_open_mixed_tabs', open_ + [['step', 40]], gd=tl_gd(TL_WORDS, switches=(1, 0, 1, 0, 0), sel=(2, 5)))
    tl_scn('tl_open_all', open_ + [['step', 40]], gd=tl_gd({k: k for k in range(165)}, sel=(4, 9)))
    tl_scn('tl_open_none', open_ + [['step', 40]], gd=tl_gd({}, sel=(0, 0)))
    tl_scn('tl_tap_cells', open_ + [['step', 40]] + tap(*c(0xc), 2) + [['step', 6]] + tap(*c(0xd), 2) + [['step', 6]] + tap(*c(0x4a + 3), 2) + [['step', 6]]
           + tap(*c(0x4a + 4), 2) + [['step', 6]] + tap(*c(0xc), 2) + [['step', 6]] + tap(*c(0xe), 2) + [['step', 6]], gd=gd0)
    tl_scn('tl_tap_selected', open_ + [['step', 40]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0x2b + 1), 2) + [['step', 4]] + tap(*c(0x2b + 1), 2) + [['step', 6]], gd=gd0)
    tl_scn('tl_page_down', open_ + [['step', 40]] + sum([tap(*c(0x69), 2) + [['step', 5]] for _ in range(6)], []), gd=gd0)
    tl_scn('tl_page_up', open_ + [['step', 40]] + sum([tap(*c(0x69), 2) + [['step', 5]] for _ in range(3)], []) + sum([tap(*c(0xb), 2) + [['step', 5]] for _ in range(5)], []), gd=gd0)
    tl_scn('tl_page_then_tap', open_ + [['step', 40]] + tap(*c(0x69), 2) + [['step', 5]] + tap(*c(0xc + 20), 2) + [['step', 4]] + tap(*c(0x4a + 29), 2) + [['step', 4]]
           + tap(*c(0xb), 2) + [['step', 5]], gd=gd0)
    tl_scn('tl_close', open_ + [['step', 40]] + tap(*c(0x2a), 2) + [['step', 30]], gd=gd0)
    tl_scn('tl_close_early', open_ + [['step', 3]] + tap(*c(0x2a), 2) + [['step', 30]], gd=gd0)
    tl_scn('tl_press_drag', open_ + [['step', 40], ['press', *c(0x69)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6],
                                     ['press', *c(0xc)], ['step', 2], ['drag', *c(0xc)], ['step', 1], ['drag', *c(0xc)], ['step', 2], ['release', *c(0xc)], ['step', 6]], gd=gd0)
    tl_scn('tl_pause_resume', open_ + [['step', 40], ['pause'], ['step', 2], ['resume'], ['step', 2]], gd=gd0, stubGame=True)
    tl_scn('tl_ingame', open_ + [['step', 40]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0x2a), 2) + [['step', 30]], gd=gd0, inGame=True)
    tl_scn('tl_over_help', open_ + [['step', 40]] + tap(*c(0xd), 2) + [['step', 4], ['change', 2, 25], ['step', 20], ['change', 3, 0], ['step', 20]], gd=gd0, stubGame=True)
    import random
    fz = [r[k][0] for k in [0xb, 0x69] + list(range(0xc, 0xc + 30)) + list(range(0x2b, 0x2b + 30)) + list(range(0x4a, 0x4a + 30))] + [(200, 120)]
    for seed in (1, 2, 3):
        rng = random.Random(400 + seed)
        tl_scn('tl_fuzz%d' % seed, open_ + fuzz_script(rng, fz, 22, 40), gd=tl_gd(TL_WORDS if seed != 2 else {k: k for k in range(0, 165, 2)}, sel=(seed, seed * 5)))
    tl_scn('tl_tap_empty_space', open_ + [['step', 40]] + tap(200, 5, 2) + [['step', 3]] + tap(30, 200, 2) + [['step', 3]], gd=gd0)


# ---------------------------------------------------------------------------------------------------------
# Mission (frame 9, scene 9; ChangeFrame(5, 9))
# ---------------------------------------------------------------------------------------------------------
def mbank(ids, n=4):
    out = [0] * n
    for i in ids:
        out[i >> 3] |= 1 << (i & 7)
    return out


MS_SOME = {'mission': mbank([0, 1, 2, 3, 5, 8, 13, 14, 20])}
MS_ALL = {'mission': mbank(range(24))}


def _def_mission():
    r = rects(9, {c: 1 for c in [4, 5, 6, 9, 0xa, 0xb, 0x1f, 0xc, 0xd, 0xf, 0x1c] + list(range(0x10, 0x1c))}, op=5, lanes=MS_SOME)
    c = lambda comp: r[comp][0]  # noqa: E731
    open_ = [['change', 5, 9]]
    scn('ms_open_none', open_ + [['step', 30]])
    scn('ms_open_some', open_ + [['step', 30]], lanes=MS_SOME)
    scn('ms_open_all', open_ + [['step', 30]], lanes=MS_ALL)
    scn('ms_open_noslide', open_ + [['step', 30]], lanes=MS_SOME, slide=False)
    for name, comp in (('t_a', 0xa), ('t_b', 0xb), ('t_1f', 0x1f), ('t_9', 9)):
        scn('ms_tab_' + name, open_ + [['step', 30]] + tap(*c(comp), 2) + [['step', 6]], lanes=MS_SOME)
    scn('ms_tab_seq', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0x1f), 2) + [['step', 4]] + tap(*c(0xb), 2) + [['step', 4]] + tap(*c(9), 2) + [['step', 4]], lanes=MS_SOME)
    scn('ms_pages', open_ + [['step', 30]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]],
        lanes=MS_SOME)
    scn('ms_cells', open_ + [['step', 30]] + tap(*c(0x10), 2) + [['step', 4]] + tap(*c(0x13), 2) + [['step', 4]] + tap(*c(0x1b), 2) + [['step', 4]] + tap(*c(0x10), 2) + [['step', 4]], lanes=MS_SOME)
    scn('ms_cell_detail', open_ + [['step', 30]] + tap(*c(0x12), 2) + [['step', 4]] + tap(*c(0x12), 2), lanes=MS_SOME)
    scn('ms_cell_detail_btn', open_ + [['step', 30]] + tap(*c(0x12), 2) + [['step', 4]] + tap(*c(0xf), 2), lanes=MS_SOME)
    scn('ms_detail_btn_none', open_ + [['step', 30]] + tap(*c(0xf), 2) + [['step', 4]], lanes=MS_SOME)
    scn('ms_cell_page2', open_ + [['step', 30]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0x15), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4]], lanes=MS_SOME)
    scn('ms_cell_tab', open_ + [['step', 30]] + tap(*c(0x14), 2) + [['step', 4]] + tap(*c(0xb), 2) + [['step', 4]] + tap(*c(0x10), 2) + [['step', 4]] + tap(*c(0x1f), 2) + [['step', 4]], lanes=MS_SOME)
    scn('ms_back', open_ + [['step', 30]] + tap(*c(0x1c), 2) + [['step', 30]], lanes=MS_SOME)
    scn('ms_back_noslide', open_ + [['step', 30]] + tap(*c(0x1c), 2) + [['step', 8]], lanes=MS_SOME, slide=False)
    scn('ms_ingame', open_ + [['step', 30]] + tap(*c(0x12), 2) + [['step', 4]] + tap(*c(0x1c), 2) + [['step', 30]], lanes=MS_SOME, inGame=True, csv=[7])
    scn('ms_pause_resume', open_ + [['step', 30], ['pause'], ['step', 2], ['resume'], ['step', 2]], lanes=MS_SOME, inGame=True, csv=[7])
    scn('ms_over_help', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0x13), 2) + [['step', 4], ['change', 2, 25], ['step', 20], ['change', 3, 0], ['step', 20]], lanes=MS_SOME)
    import random
    fz = [r[k][0] for k in [9, 0xa, 0xb, 0x1f, 0xc, 0xd] + list(range(0x10, 0x1c))] + [(200, 120)]
    for seed in (1, 2, 3):
        rng = random.Random(200 + seed)
        scn('ms_fuzz%d' % seed, open_ + fuzz_script(rng, fz, 45, 30), lanes=MS_SOME if seed != 2 else MS_ALL, inGame=(seed == 3), csv=[7] if seed == 3 else [])
    scn('ms_hub_char', open_ + [['step', 30]] + tap(*c(4), 2) + [['step', 30]], lanes=MS_SOME)
    scn('ms_hub_keyword', open_ + [['step', 30]] + tap(*c(5), 2), lanes=MS_SOME)
    scn('ms_hub_ending', open_ + [['step', 30]] + tap(*c(6), 2), lanes=MS_SOME)
    scn('ms_press_drag', open_ + [['step', 30], ['press', *c(0x11)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6],
                                  ['press', *c(0x1f)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                  ['press', *c(0x12)], ['step', 2], ['drag', *c(0x12)], ['step', 1], ['drag', *c(0x12)], ['step', 2], ['release', *c(0x12)], ['step', 4],
                                  ['press', *c(0xc)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4]], lanes=MS_SOME)


# ---------------------------------------------------------------------------------------------------------
# ColEnd (frame 8, scene 8; ChangeFrame(5, 8))
# ---------------------------------------------------------------------------------------------------------
CE_SOME = {'endings': bank2({0: 1, 1: 2, 2: 2, 3: 1, 5: 2, 8: 2, 13: 1, 14: 2, 20: 2, 25: 1, 30: 2, 36: 2, 39: 1})}
CE_MANY = {'endings': bank2({i: (1 if i % 3 == 0 else 2) for i in range(0, 40, 2)})}
CE_ALL_NEW = {'endings': bank2({i: 1 for i in range(40)})}
CE_ALL_SEEN = {'endings': bank2({i: 2 for i in range(40)})}
CE_LAST_NEW = {'endings': bank2({**{i: 2 for i in range(39)}, 39: 1})}


def _def_colend():
    r = rects(8, {c: 1 for c in [4, 5, 7, 9, 0xa, 0xb, 0xc, 0xd, 0xe, 0x10, 0x1d] + list(range(0x11, 0x1d))}, op=5, lanes=CE_MANY, csv=[3, 9])
    c = lambda comp: r[comp][0]  # noqa: E731
    open_ = [['change', 5, 8]]
    M = {'csv': [3]}
    scn('ce_open_none', open_ + [['step', 30]], **M)
    scn('ce_open_some', open_ + [['step', 30]], lanes=CE_SOME, **M)
    scn('ce_open_many', open_ + [['step', 30]], lanes=CE_MANY, **M)
    scn('ce_open_all_new', open_ + [['step', 30]], lanes=CE_ALL_NEW, **M)
    scn('ce_open_noslide', open_ + [['step', 30]], lanes=CE_SOME, slide=False, **M)
    scn('ce_open_ingame', open_ + [['step', 30]], lanes=CE_MANY, inGame=True, **M)
    scn('ce_open_ingame_none', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4]], inGame=True, **M)
    for name, comp in (('t_a', 0xa), ('t_b', 0xb), ('t_c', 0xc), ('t_9', 9)):
        scn('ce_tab_' + name, open_ + [['step', 30]] + tap(*c(comp), 2) + [['step', 6]], lanes=CE_MANY, **M)
    scn('ce_tab_seq', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xb), 2) + [['step', 4]] + tap(*c(9), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_tab_seq_ingame', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xb), 2) + [['step', 4]] + tap(*c(9), 2) + [['step', 4]], lanes=CE_MANY, inGame=True, **M)
    scn('ce_pages', open_ + [['step', 30]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0xe), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]]
        + tap(*c(0xe), 2) + [['step', 4]] + tap(*c(0xe), 2) + [['step', 4]] + tap(*c(0xe), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_pages_tab2', open_ + [['step', 30]] + tap(*c(0xc), 2) + [['step', 4]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0xe), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_cells', open_ + [['step', 30]] + tap(*c(0x11), 2) + [['step', 4]] + tap(*c(0x14), 2) + [['step', 4]] + tap(*c(0x1c), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_cell_detail', open_ + [['step', 30]] + tap(*c(0x12), 2) + [['step', 4]] + tap(*c(0x12), 2), lanes=CE_MANY, **M)
    scn('ce_cell_detail_new', open_ + [['step', 30]] + tap(*c(0x11), 2) + [['step', 4]] + tap(*c(0x11), 2), lanes=CE_MANY, **M)
    scn('ce_cell_detail_btn', open_ + [['step', 30]] + tap(*c(0x12), 2) + [['step', 4]] + tap(*c(0x10), 2), lanes=CE_MANY, **M)
    scn('ce_cell_all_seen_award', open_ + [['step', 30]] + tap(*c(0x1c), 2) + [['step', 4]] + tap(*c(0x1c), 2), lanes=CE_LAST_NEW, **M)
    scn('ce_cell_all_new_award', open_ + [['step', 30]] + tap(*c(0x11), 2) + [['step', 4]] + tap(*c(0x11), 2), lanes=CE_ALL_NEW, **M)
    scn('ce_cell_page2', open_ + [['step', 30]] + tap(*c(0xd), 2) + [['step', 4]] + tap(*c(0x15), 2) + [['step', 4]] + tap(*c(0xe), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_cell_tab', open_ + [['step', 30]] + tap(*c(0x14), 2) + [['step', 4]] + tap(*c(0xb), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4]] + tap(*c(0xc), 2) + [['step', 4]], lanes=CE_MANY, **M)
    scn('ce_cell_ingame', open_ + [['step', 30]] + tap(*c(0x11), 2) + [['step', 4]] + tap(*c(0x13), 2) + [['step', 4]] + tap(*c(0x13), 2), lanes=CE_MANY, inGame=True, **M)
    scn('ce_back', open_ + [['step', 30]] + tap(*c(0x1d), 2) + [['step', 30]], lanes=CE_SOME, **M)
    scn('ce_back_noslide', open_ + [['step', 30]] + tap(*c(0x1d), 2) + [['step', 8]], lanes=CE_SOME, slide=False, **M)
    scn('ce_back_ingame', open_ + [['step', 30]] + tap(*c(0x1d), 2) + [['step', 30]], lanes=CE_SOME, inGame=True, **M)
    scn('ce_pause_resume', open_ + [['step', 30], ['pause'], ['step', 2], ['resume'], ['step', 2]], lanes=CE_SOME, inGame=True, **M)
    scn('ce_over_help', open_ + [['step', 30]] + tap(*c(0xa), 2) + [['step', 4]] + tap(*c(0x11), 2) + [['step', 4], ['change', 2, 25], ['step', 20], ['change', 3, 0], ['step', 20]], lanes=CE_MANY, **M)
    import random
    fz = [r[k][0] for k in [9, 0xa, 0xb, 0xc, 0xd, 0xe] + list(range(0x11, 0x1d))] + [(200, 120)]
    for seed in (1, 2, 3, 4):
        rng = random.Random(300 + seed)
        scn('ce_fuzz%d' % seed, open_ + fuzz_script(rng, fz, 45, 30), lanes=(CE_MANY if seed % 2 else CE_ALL_NEW), inGame=(seed >= 3), **M)
    scn('ce_hub_char', open_ + [['step', 30]] + tap(*c(4), 2) + [['step', 30]], lanes=CE_SOME, **M)
    scn('ce_hub_keyword', open_ + [['step', 30]] + tap(*c(5), 2), lanes=CE_SOME, **M)
    scn('ce_hub_mission', open_ + [['step', 30]] + tap(*c(7), 2) + [['step', 30]], lanes=CE_SOME, **M)
    scn('ce_press_drag', open_ + [['step', 30], ['press', *c(0x11)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6],
                                  ['press', *c(0xc)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                  ['press', *c(0x12)], ['step', 2], ['drag', *c(0x12)], ['step', 1], ['drag', *c(0x12)], ['step', 2], ['release', *c(0x12)], ['step', 4],
                                  ['press', *c(0x13)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4],
                                  ['press', *c(0xd)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4]], lanes=CE_MANY, **M)


def main():
    pats = sys.argv[1:] or ['*']
    for prefix, fn in (('mm_', _def_minimap), ('tl_', _def_timeline), ('ms_', _def_mission), ('ce_', _def_colend)):
        if any(fnmatch.fnmatch(prefix + 'x', p) or p.startswith(prefix) or p.startswith('*') or p == '*' for p in pats):
            fn()
    names = [n for pat in (sys.argv[1:] or ['*']) for n in SCENARIOS if fnmatch.fnmatch(n, pat)]
    os.makedirs(OUTDIR, exist_ok=True)
    for n in names:
        script, meta, setup = SCENARIOS[n]()
        trace, o = run_script(script, setup, meta)
        # CollectDetail (ChangeFrame(2, 6)) is another frame's port: the session ends at the entry that requests it
        for k, ent in enumerate(trace):
            if ['ChangeFrame', 2, 6] in ent.get('r', []):
                trace = trace[:k + 1]
                break
        path = os.path.join(OUTDIR, 'frames-%s.json' % n)
        with open(path, 'w') as _f:
            json.dump({'generator': 'tools/rop-audit/rop4-notebook-b-cpu.py', 'scenario': n, 'meta': meta,
                       'frameMs': o.frame_ms, 'trace': trace}, _f, separators=(',', ':'))
        print(n, len(trace), 'entries ->', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
