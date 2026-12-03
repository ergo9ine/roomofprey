#!/usr/bin/env python3
"""rop4-ui-frames-cpu.py - run scripted sessions of the SHIPPED pack-4 frames
(TitleFrame, MenuFrame, GameStart, NewLoad, Option, Help, SelSaveSlotFrame,
QuickSave, PopupFrame, ...) under Unicorn and record, per native frame
(GameImpl::update + SDKCanvas::paint), the normalized draw list, the platform
requests (ChangeFrame / SoundMgr / exit) and the UI component state, so
src/ui/rop4/* can be diffed against it (tests/rop4-parity-ui-frames.test.js).

Usage: rop4-ui-frames-cpu.py [scenario ...]   (default: all)
Fixtures: tests/fixtures/rop4-parity-ui/frames-<scenario>.json
"""
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUTDIR = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui')


def run_script(script, setup=None, meta=None):
    """script items: ['step', n] ['press'|'drag'|'release', x, y] ['key', 'press'|'release', code]
    ['change', op, idx].  -> trace list: one entry per native frame ({c, d?, u?, r?}: class, draw list and UI
    state when they changed, requests made during the frame) and one per input ({in: [...], r?}: requests
    made inside the input call itself)."""
    o = O.Oracle(fast=True)
    if meta and meta.get('optHooks'):
        o.hook_requests(O.Oracle.OPTION_REQ_FUNCS)
        for n in ('FileSystem::FS_SaveOptionData()', 'Network::Patch_InitPatchNetwork(signed char)', 'Network::Network_Connect(signed char)',
                  'GameFrame::PlayGameBgMusic()'):
            o.G.stub_ret(n, 0)
    else:
        o.hook_requests()
    if setup:
        setup(o)
    trace = []
    prev_draws = None
    prev_ui = None
    cut = (meta or {}).get('cutAfter')  # stop the session at this request (the frame behind it is not ported)

    def cut_hit():
        return bool(cut) and bool(trace) and any(r[0] == cut for r in trace[-1].get('r', []))
    for item in script:
        if cut_hit():
            break
        kind = item[0]
        if kind == 'step':
            for _ in range(item[1]):
                o.step(1)
                d = o.norm()
                ui = o.ui_state()
                ent = {'c': o.class_name()}
                if d != prev_draws:
                    ent['d'] = d
                    prev_draws = d
                if ui != prev_ui:
                    ent['u'] = ui
                    prev_ui = ui
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                trace.append(ent)
                if cut_hit():
                    break
        elif kind in ('press', 'drag', 'release'):
            o.pointer(kind, item[1], item[2])
            ent = {'in': [kind, item[1], item[2]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        elif kind == 'key':
            o.key(item[1], item[2])
            ent = {'in': ['key', item[1], item[2]]}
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
        elif kind == 'chunk':  # UtilMgr::UM_LoadMultiTextChunk(n): GameFrame::LoadGameRes loads chunk 1 (texts 0..20) for the whole game
            o.G.call('UtilMgr::UM_LoadMultiTextChunk(signed char)', item[1])
            trace.append({'in': ['chunk', item[1]]})
        elif kind == 'csv':  # CSVData::LoadCsvData(3 / 9): GameStart's progress count frees them, the running game has them loaded
            csvp = o.G.r32(o.G.cGVar + 0xa8)
            for c in (3, 9):
                o.G.call('CSVData::LoadCsvData(signed char)', csvp, c)
            trace.append({'in': ['csv']})
        elif kind == 'patch':  # the update server's answer: Network::Patch_Result(code, NULL) on the (zeroed, offline) Network object
            o.G.call('Network::Patch_Result(short, char*)', o.G.r32(o.G.cGVar + 0x114), item[1], 0)
            ent = {'in': ['patch', item[1]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        else:
            raise ValueError(kind)
    return trace, o


def tap(x, y, hold=1):
    return [['press', x, y], ['step', hold], ['release', x, y]]


def rect_center(o, comp, frame):
    """Centre of collision rectangle `frame` of component `comp` in screen space (UICore getters)."""
    G = o.G
    core = G.r32(G.got(0x35c))
    s = lambda v: (v & 0xffff) - 65536 if (v & 0xffff) >= 32768 else v & 0xffff  # noqa: E731
    px = py = 0  # getComponentCollisionX/Y already add the component position (@0xd06c8)
    cx = s(G.call('UICore::getComponentCollisionX(short, short)', core, comp, frame))
    cy = s(G.call('UICore::getComponentCollisionY(short, short)', core, comp, frame))
    cw = s(G.call('UICore::getComponentCollisionW(short, short)', core, comp, frame))
    ch = s(G.call('UICore::getComponentCollisionH(short, short)', core, comp, frame))
    return px + cx + cw // 2, py + cy + ch // 2


SCENARIOS = {}


def scenario(fn):
    SCENARIOS[fn.__name__] = fn
    return fn


@scenario
def title_flow():
    """Boot -> TitleFrame states 1, 0x14, 6 -> tap -> MenuFrame."""
    s = [['step', 240]]
    s += [['press', 200, 120], ['step', 1], ['release', 200, 120], ['step', 12]]
    s += [['step', 40]]
    return s, {}, None


def at_menu(bgm=True):
    """Setup: jump straight to MenuFrame (the BGM already looping as after the title)."""
    def setup(o):
        o.step(2)
        o.change_frame(1, 0)
        o.take_reqs()
        o.snd['bgm'] = 1 if bgm else 0
    return setup


def menu_rects(comp, frames):
    o = O.Oracle(fast=True)
    o.hook_requests()
    o.step(2)
    o.change_frame(1, 0)
    o.step(3)
    return [rect_center(o, comp, j) for j in range(frames)]


ROW_XY = None


def menu_row_centres():
    global ROW_XY
    if ROW_XY is None:
        ROW_XY = menu_rects(0, 7)
    return ROW_XY


def menu_scenario(name, script, bgm=True):
    def fn():
        return [['step', 4]] + script, {'bgm': 1 if bgm else 0, 'start': 'menu'}, at_menu(bgm)
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


def _def_menu_rows():
    for j, (x, y) in enumerate(menu_row_centres()):
        menu_scenario('menu_row%d' % j, tap(x, y, 2) + [['step', 0]])


def _def_menu_extra():
    cen = menu_row_centres()
    yes, no, ok = (173, 169), (236, 169), (206, 166)
    CANCEL = 0x80000
    menu_scenario('menu_quit_no', [['key', 'press', CANCEL], ['step', 6]] + tap(*no, 2) + [['step', 6]])
    menu_scenario('menu_quit_yes', [['key', 'press', CANCEL], ['step', 6]] + tap(*yes, 2) + [['step', 3]])
    menu_scenario('menu_quit_dragoff', [['key', 'press', CANCEL], ['step', 6], ['press', *no], ['step', 2], ['drag', 20, 20], ['step', 1], ['drag', 22, 22],
                                         ['step', 2], ['release', 22, 22], ['step', 3], ['press', *yes], ['step', 2], ['drag', 20, 20], ['step', 1], ['drag', 21, 21], ['step', 2],
                                         ['drag', *yes], ['step', 1], ['drag', *yes], ['step', 2], ['release', *yes], ['step', 3]])
    menu_scenario('menu_cg_popup', tap(*cen[1], 2) + [['step', 8]] + tap(*ok, 2) + [['step', 5]])
    menu_scenario('menu_cg_popup_key', tap(*cen[1], 2) + [['step', 8], ['key', 'press', CANCEL], ['step', 3]] + tap(*ok, 2) + [['step', 5]])
    menu_scenario('menu_drag_out', [['press', *cen[2]], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 1], ['drag', 7, 7], ['step', 2],
                                    ['release', 7, 7], ['step', 4]])
    menu_scenario('menu_drag_to_row', [['press', *cen[0]], ['step', 2], ['drag', *cen[1]], ['step', 1], ['drag', *cen[1]], ['step', 1], ['drag', *cen[1]],
                                       ['step', 2], ['release', *cen[1]], ['step', 2]])
    menu_scenario('menu_tap_empty', [['press', 5, 5], ['step', 2], ['release', 5, 5], ['step', 5], ['press', *cen[4]], ['step', 2], ['release', *cen[4]]])
    menu_scenario('menu_nobgm', tap(*cen[1], 2) + [['step', 4]], bgm=False)
    o = O.Oracle(fast=True)
    o.hook_requests()
    o.step(2)
    o.change_frame(1, 0)
    o.step(3)
    c3, c4 = rect_center(o, 3, 0), rect_center(o, 4, 0)
    menu_scenario('menu_episode3', tap(*c3, 3) + [['step', 0]])
    menu_scenario('menu_episode4', tap(*c4, 3) + [['step', 0]])
    menu_scenario('menu_episode_press_only', [['press', *c3], ['step', 3], ['drag', *c3], ['step', 1], ['drag', 3, 3], ['step', 1], ['drag', 4, 4], ['step', 3], ['release', 4, 4], ['step', 3]])


# ---------------------------------------------------------------------------------------------------------
# GameStart (frame 10, scene 13): scenarios over constructed native GameData / device-store states
# ---------------------------------------------------------------------------------------------------------
def build_profile(o, spec):
    """Native state: GameData setters + (spec['cg']) the Common record + (spec['slots']) saved slot records, all in the
    device store.  spec: {'end': {k: v}, 'kw': {id: v}, 'mission': {id: v}, 'cg': bool, 'buy': {n: v},
    'slots': {k: {'map', 'char', 'lvl', 'ms'}}}."""
    G = o.G
    o.enable_storage()
    gd = G.r32(G.cGVar + 0x90)
    fs = G.r32(G.cGVar + 0xcc)
    for k, v in spec.get('end', {}).items():
        G.call('GameData::SetSwitchEnd(short, signed char)', gd, int(k), v)
    for k, v in spec.get('kw', {}).items():
        G.call('GameData::SetSwitchKeyword(short, signed char)', gd, int(k), v)
    for k, v in spec.get('mission', {}).items():
        G.call('GameData::SetMissionSwitch(short, signed char)', gd, int(k), v)
    for k, v in spec.get('buy', {}).items():
        G.call('GameData::SetBuyItem(signed char, short, signed char)', gd, 0, int(k), v)
    if spec.get('cg'):
        G.call('FileSystem::FS_SaveCommonDGameData()', fs)
        assert G.call('FileSystem::FS_isExistCGData()', fs) == 1
    cg = G.cGVar
    for k, sl in sorted(spec.get('slots', {}).items()):
        # the slot header = cGVar short +4 (room), gd[0] (character), cGVar byte +6 (level) and gd +0x1890 (play time ms)
        keep = (G.r16(cg + 4), G.r8(gd), G.r8(cg + 6), G.rb(gd + 0x1890, 8))
        G.w16(cg + 4, sl['map'])
        G.w8(gd, sl['char'])
        G.w8(cg + 6, sl['lvl'])
        G.wb(gd + 0x1890, struct.pack('<q', sl['ms']))
        G.call('FileSystem::FS_SaveDGameData(signed char)', fs, int(k))
        G.call('FileSystem::FS_SaveSGameData(signed char)', fs, int(k))
        G.w16(cg + 4, keep[0])
        G.w8(gd, keep[1])
        G.w8(cg + 6, keep[2])
        G.wb(gd + 0x1890, keep[3])
        assert G.call('FileSystem::FS_isExistDGData(signed char)', fs, int(k)) & 0xff == 1


def game_snapshot(spec):
    """The GameData / FileSystem / CSV values the frames read (host.game / host.fs / host.csv seams), taken from a scratch
    oracle in the same state.  -> (game, fs, csv)"""
    o = O.Oracle(fast=True)
    o.hook_requests()
    o.step(2)
    build_profile(o, spec)
    G = o.G
    s16 = lambda v: (v & 0xffff) - 0x10000 if (v & 0xffff) >= 0x8000 else v & 0xffff  # noqa: E731
    s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731
    gd = G.r32(G.cGVar + 0x90)
    fsp = G.r32(G.cGVar + 0xcc)
    csvp = G.r32(G.cGVar + 0xa8)
    for c in (5, 9, 3, 7, 6, 3):
        G.call('CSVData::LoadCsvData(signed char)', csvp, c)
    out = {'kwCount': s16(G.call('GameData::GetCountEnableKeywordType(signed char)', gd, 3))}
    out['kwIds'] = [G.rs16(gd + (i + 0x9c) * 2 + 6) for i in range(out['kwCount'])]
    out['mlCount'] = s16(G.call('GameData::GetCountEnableMissionLevel(signed char)', gd, 3))
    out['mlIds'] = [G.rs16(gd + (i + 0xb3c) * 2 + 6) for i in range(out['mlCount'])]
    out['char1'] = s8(G.call('GameData::GetCountEnableChar(bool)', gd, 1))
    out['openKw'] = s16(G.call('GameData::GetCountOpenKeywordType(signed char)', gd, 3))
    out['swKw'] = {str(i): s8(G.call('GameData::GetSwitchKeyword(short)', gd, i)) for i in sorted(set(out['kwIds']) | {0x2d})}
    out['swEnd'] = [s8(G.call('GameData::GetSwitchEnd(short)', gd, k)) for k in range(40)]
    out['mSw'] = {str(i): G.call('GameData::GetMissionSwitch(short)', gd, i) & 0xff for i in out['mlIds']}
    out['buy'] = [s8(G.call('GameData::GetBuyItem(signed char, short)', gd, 0, n)) for n in range(2)]
    fs = {'cg': bool(spec.get('cg')), 'slots': [False, False, False], 'dd': {}, 'kd': {}}
    csv = {'room': {}, 'chr': {}}
    buf = G.alloc(0x100)
    cstr = lambda a: G.rb(a, 64).split(b'\0')[0].hex()  # noqa: E731
    G.call('CSVData::LoadCsvData(signed char)', csvp, 3)
    G.call('CSVData::LoadCsvData(signed char)', csvp, 9)
    for k in range(3):
        ex = G.call('FileSystem::FS_isExistDGData(signed char)', fsp, k) & 0xff
        fs['slots'][k] = bool(ex)
        if not ex:
            continue
        G.wb(buf, bytes(0x46))
        G.call('FileSystem::FS_LoadSlotData(signed char, char*, short)', fsp, k, buf, 0x46)
        G.call('MX_desDecrypt', buf, 0x46)
        d = G.rb(buf, 0x46)
        G.wb(buf + 0x80, bytes(9))
        G.call('FileSystem::FS_LoadSlotKData(signed char, char*, short)', fsp, k, buf + 0x80, 9)
        G.call('MX_desDecrypt', buf + 0x80, 9)
        fs['dd'][str(k)] = d.hex()
        fs['kd'][str(k)] = G.rb(buf + 0x80, 9).hex()
        room = s16(d[0] | (d[1] << 8))
        chr_ = s8(d[2])
        csv['room'][str(room)] = cstr(G.r32(G.r32(csvp + 0x3c) + 12 * room + 4))
        csv['chr'][str(chr_)] = cstr(G.r32(G.r32(csvp + 0x1c) + 0x18 * chr_ + 0xc))
    return out, fs, csv


FRESH = {}
# a mid-game profile: some keywords open (1 = new, 2 = seen), endings seen, missions done, extra mode unlocked
RICH = {'cg': True,
        'end': {str(k): (1 if k % 3 else 2) for k in (0, 1, 2, 5, 7, 8, 11, 14, 15, 20)},
        'kw': {**{str(i): (1 if i % 4 else 2) for i in range(0, 120, 2)}, '45': 1},
        'mission': {str(i): 1 for i in range(0, 24, 3)}}
# the same without the extra-mode keyword (0x2d = 45)
RICH_NOEXTRA = {**RICH, 'kw': {k: v for k, v in RICH['kw'].items() if k != '45'}}

GS_RECTS = None


def gs_rects():
    """Centres of the scene-13 collision rectangles: comp 3 rows 0..3, back buttons 4 / 9, popup buttons 6 / 7 / 8."""
    global GS_RECTS
    if GS_RECTS is None:
        o = O.Oracle(fast=True)
        o.hook_requests()
        o.step(2)
        o.change_frame(1, 10)
        o.step(4)
        c = lambda comp, j=0: rect_center(o, comp, j)  # noqa: E731
        GS_RECTS = {'row': [c(3, j) for j in range(4)], 'back4': c(4), 'back9': c(9), 'close': c(6), 'yes': c(7), 'no': c(8)}
    return GS_RECTS


def gs_scenario(name, script, build=None, slide=True, cut=None, settle=8, pre=None):
    """script runs after the frame has settled (the slide-in takes 5 frames; `settle` extra steps first)."""
    def fn():
        spec = build or FRESH
        game, fsm, csv = game_snapshot(spec)
        meta = {'start': 'gamestart', 'slide': slide, 'game': game, 'fs': fsm, 'csv': csv}
        if cut:
            meta['cutAfter'] = cut

        def setup(o):
            o.step(2)
            if spec:
                build_profile(o, spec)
            if not slide:
                o.G.w8(o.G.cVar + 0x1c, 0)
            o.enable_game_requests()
            o.change_frame(1, 10)
            o.take_reqs()
        return [['step', settle]] + (pre or []) + script, meta, setup
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


def _def_gs():
    r = gs_rects()
    row, yes, no, close = r['row'], r['yes'], r['no'], r['close']
    CH = 'ChangeFrame'
    gs_scenario('gs_idle', [['step', 6]])
    for j in range(4):
        gs_scenario('gs_row%d' % j, tap(*row[j], 2) + [['step', 40]], cut=CH if j < 2 else None)
    gs_scenario('gs_row2_extra', tap(*row[2], 2) + [['step', 40]], build=RICH, cut=CH)
    gs_scenario('gs_back9', tap(*r['back9'], 2) + [['step', 40]], cut=CH)
    gs_scenario('gs_del_no', tap(*row[3], 2) + [['step', 5]] + tap(*no, 2) + [['step', 5]])
    gs_scenario('gs_del_close', tap(*row[3], 2) + [['step', 5]] + tap(*close, 2) + [['step', 5]])
    gs_scenario('gs_del_yes', tap(*row[3], 2) + [['step', 5]] + tap(*yes, 2) + [['step', 5]], build=RICH)
    gs_scenario('gs_del_yes_fresh', tap(*row[3], 2) + [['step', 5]] + tap(*yes, 2) + [['step', 5]])
    gs_scenario('gs_del_drag', tap(*row[3], 2) + [['step', 5], ['press', *yes], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2],
                                                    ['release', 6, 6], ['step', 3], ['press', *no], ['step', 2], ['release', *no], ['step', 4]])
    gs_scenario('gs_del_other', tap(*row[3], 2) + [['step', 5]] + tap(*row[0], 2) + [['step', 5]] + tap(5, 5, 2) + [['step', 3]])
    gs_scenario('gs_drag_row', [['press', *row[0]], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 4]])
    gs_scenario('gs_drag_to_row', [['press', *row[0]], ['step', 2], ['drag', *row[1]], ['step', 1], ['drag', *row[1]], ['step', 2], ['release', *row[1]], ['step', 12]])
    for j in range(4):
        gs_scenario('gs_press%d' % j, [['press', *row[j]], ['step', 3]])
        gs_scenario('gs_press%d_extra' % j, [['press', *row[j]], ['step', 3]], build=RICH)
    gs_scenario('gs_press_back', [['press', *r['back9']], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 3], ['release', 6, 6], ['step', 3]])
    gs_scenario('gs_profile_idle', [['step', 6]], build=RICH)
    gs_scenario('gs_profile_noextra', [['step', 3]] + tap(*row[2], 2) + [['step', 6]], build=RICH_NOEXTRA)
    gs_scenario('gs_profile_row1', tap(*row[1], 2) + [['step', 40]], build=RICH, cut=CH)
    gs_scenario('gs_profile_row2', tap(*row[2], 2) + [['step', 40]], build=RICH, cut=CH)
    # the option byte cVar[0x1c] != 1: no slide, the requests are made at once
    for j in range(3):
        gs_scenario('gs_noslide_row%d' % j, tap(*row[j], 2) + [['step', 6]], slide=False, build=RICH if j == 2 else None, settle=3, cut=CH)
    gs_scenario('gs_noslide_row3', tap(*row[3], 2) + [['step', 5]] + tap(*yes, 2) + [['step', 5]], slide=False, settle=3, build=RICH)
    gs_scenario('gs_noslide_back9', tap(*r['back9'], 2) + [['step', 6]], slide=False, settle=3)
    gs_scenario('gs_noslide_idle', [['step', 3]], slide=False, build=RICH_NOEXTRA, settle=3)
    gs_scenario('gs_noslide_noextra_row2', tap(*row[2], 2) + [['step', 4]], slide=False, build=RICH_NOEXTRA, settle=3)


# NewLoad (frames 11 / 12, scene 14): pushed from GameStart with CallFrame, like GameStart's rows do
NL_RECTS = None


def nl_rects():
    global NL_RECTS
    if NL_RECTS is None:
        o = O.Oracle(fast=True)
        o.hook_requests()
        o.step(2)
        o.change_frame(1, 10)
        o.step(8)
        o.change_frame(2, 11)
        o.step(3)
        c = lambda comp: rect_center(o, comp, 0)  # noqa: E731
        NL_RECTS = {'row': [c(4), c(5), c(6)], 'back': c(3), 'menu': c(11), 'close': c(8), 'yes': c(9), 'no': c(10)}
    return NL_RECTS


SLOTS3 = {'0': {'map': 3, 'char': 1, 'lvl': 2, 'ms': 3 * 3600000 + 25 * 60000 + 7000 + 321},
          '1': {'map': 12, 'char': 0, 'lvl': 0, 'ms': 59 * 60000 + 59999},
          '2': {'map': 27, 'char': 2, 'lvl': 4, 'ms': 12 * 3600000 + 1000}}
SLOT_1 = {'1': SLOTS3['1']}
SLOT_0 = {'0': SLOTS3['0']}


def _def_nl():
    r = nl_rects()
    row, back, menu, no, yes, close = r['row'], r['back'], r['menu'], r['no'], r['yes'], r['close']
    CH = 'ChangeFrame'
    NEW = [['change', 2, 11], ['step', 4]]
    CONT = [['change', 2, 12], ['step', 4]]
    both = {'buy': {'0': 1, '1': 1}}
    gs_scenario('nl_idle_fresh', [['step', 5]], pre=NEW)
    gs_scenario('nl_idle_fresh_cont', [['step', 5]], pre=CONT)
    gs_scenario('nl_idle_bought', [['step', 5]], build={'buy': {'0': 1}}, pre=NEW)
    gs_scenario('nl_idle_slots', [['step', 5]], build={'cg': True, 'slots': SLOTS3, **both}, pre=CONT)
    gs_scenario('nl_idle_slot1', [['step', 5]], build={'cg': True, 'slots': SLOT_1}, pre=NEW)
    gs_scenario('nl_new_slot0', tap(*row[0], 2) + [['step', 4]], pre=NEW, cut=CH)
    gs_scenario('nl_new_slot1_locked', tap(*row[1], 2) + [['step', 4]], pre=NEW, cut=CH)
    gs_scenario('nl_new_slot2_locked', tap(*row[2], 2) + [['step', 4]], pre=NEW, cut=CH)
    gs_scenario('nl_new_slot1_bought', tap(*row[1], 2) + [['step', 4]], build={'buy': {'0': 1}}, pre=NEW, cut=CH)
    gs_scenario('nl_new_slot2_bought', tap(*row[2], 2) + [['step', 4]], build={'buy': {'1': 1}}, pre=NEW, cut=CH)
    gs_scenario('nl_new_occupied_no', tap(*row[0], 2) + [['step', 5]] + tap(*no, 2) + [['step', 5]], build={'cg': True, 'slots': SLOTS3, **both}, pre=NEW)
    gs_scenario('nl_new_occupied_close', tap(*row[0], 2) + [['step', 5]] + tap(*close, 2) + [['step', 5]], build={'cg': True, 'slots': SLOTS3, **both}, pre=NEW)
    gs_scenario('nl_new_occupied_yes', tap(*row[2], 2) + [['step', 5]] + tap(*yes, 2) + [['step', 4]], build={'cg': True, 'slots': SLOTS3, **both}, pre=NEW, cut=CH)
    gs_scenario('nl_new_occupied_rows_blocked', tap(*row[0], 2) + [['step', 5]] + tap(*row[1], 2) + [['step', 3]] + tap(*back, 2) + [['step', 3]],
                build={'cg': True, 'slots': SLOTS3, **both}, pre=NEW)
    gs_scenario('nl_popup_press', tap(*row[1], 2) + [['step', 5], ['press', *yes], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3],
                                                       ['press', *no], ['step', 3], ['release', *no], ['step', 4]],
                build={'cg': True, 'slots': SLOTS3, **both}, pre=NEW)
    gs_scenario('nl_cont_slot0', tap(*row[0], 2) + [['step', 4]], build={'cg': True, 'slots': SLOTS3, **both}, pre=CONT, cut=CH)
    gs_scenario('nl_cont_slot1', tap(*row[1], 2) + [['step', 4]], build={'cg': True, 'slots': SLOTS3, **both}, pre=CONT, cut=CH)
    gs_scenario('nl_cont_slot2', tap(*row[2], 2) + [['step', 4]], build={'cg': True, 'slots': SLOTS3, **both}, pre=CONT, cut=CH)
    gs_scenario('nl_cont_empty', tap(*row[0], 2) + [['step', 4]], build={'cg': True, 'slots': SLOT_1}, pre=CONT, cut=CH)
    gs_scenario('nl_cont_locked', tap(*row[2], 2) + [['step', 4]], build={'cg': True, 'slots': SLOT_0}, pre=CONT, cut=CH)
    gs_scenario('nl_back', tap(*back, 2) + [['step', 12]], pre=NEW)
    gs_scenario('nl_back_cont', tap(*back, 2) + [['step', 12]], build={'cg': True, 'slots': SLOT_0}, pre=CONT)
    gs_scenario('nl_back_menu', tap(*menu, 2) + [['step', 12]], pre=NEW)
    gs_scenario('nl_hidden_yes', tap(*yes, 2) + [['step', 4]], build={'cg': True, 'slots': SLOT_0}, pre=NEW, cut=CH)
    gs_scenario('nl_hidden_no', tap(*no, 2) + [['step', 4]], pre=NEW)
    gs_scenario('nl_hidden_close', tap(*close, 2) + [['step', 4]], pre=NEW, cut=CH)
    gs_scenario('nl_press_row', [['press', *row[1]], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 3], ['release', 6, 6], ['step', 3],
                                 ['press', *row[2]], ['step', 3], ['release', 5, 5], ['step', 3]], build=both, pre=NEW)
    gs_scenario('nl_press_back', [['press', *back], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 3], ['release', 6, 6], ['step', 3],
                                  ['press', *menu], ['step', 3], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 3], ['release', 8, 8], ['step', 3]], pre=NEW)
    gs_scenario('nl_noslide_new', tap(*row[0], 2) + [['step', 4]], slide=False, pre=NEW, cut=CH)
    gs_scenario('nl_noslide_idle', [['step', 4]], slide=False, build={'cg': True, 'slots': SLOTS3, **both}, pre=CONT)


# ---------------------------------------------------------------------------------------------------------
# Help (frame 25, scene 21), entered from MenuFrame row 4 as CallFrame(2, 25)
# ---------------------------------------------------------------------------------------------------------
def menu_frame_scenario(name, script, slide=True, bgm=True, build=None, settle=4):
    """Scenario that starts at MenuFrame (as `menu_scenario`) and runs `script` after `settle` steps; `slide` False
    clears the slide-in option byte ([cVar+0x1c])."""
    def fn():
        spec = build
        meta = {'bgm': 1 if bgm else 0, 'start': 'menu', 'slide': slide}
        if spec is not None:
            game, fsm, csv = game_snapshot(spec)
            meta.update({'game': game, 'fs': fsm, 'csv': csv})

        def setup(o):
            at_menu(bgm)(o)
            if spec:
                build_profile(o, spec)
            if not slide:
                o.G.w8(o.G.cVar + 0x1c, 0)
            o.enable_game_requests()
        return [['step', settle]] + script, meta, setup
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


HELP_RECTS = None


def help_rects():
    global HELP_RECTS
    if HELP_RECTS is None:
        o = O.Oracle(fast=True)
        o.hook_requests()
        o.step(2)
        o.change_frame(1, 0)
        o.step(3)
        o.change_frame(2, 25)
        o.step(30)
        c = lambda comp, j=0: rect_center(o, comp, j)  # noqa: E731
        HELP_RECTS = {'back': c(3), 'c4': c(4), 'c5': c(5), 'c6': c(6), 'prev': c(7), 'next': c(8), 'item': [c(9 + k) for k in range(5)], 'close': c(14)}
    return HELP_RECTS


def _def_help():
    r = help_rects()
    H = [['change', 2, 25]]
    S = [['step', 30]]
    nxt, prv, item, back, close = r['next'], r['prev'], r['item'], r['back'], r['close']
    for slide in (True, False):
        tag = '' if slide else 'noslide_'
        menu_frame_scenario('help_%sidle' % tag, H + [['step', 40]], slide=slide)
        menu_frame_scenario('help_%sback' % tag, H + S + tap(*back, 2) + [['step', 30]], slide=slide)
        menu_frame_scenario('help_%sclose' % tag, H + S + tap(*close, 2) + [['step', 30]], slide=slide)
        menu_frame_scenario('help_%sitems' % tag, H + S + sum([tap(*item[k], 2) + [['step', 2]] for k in (2, 4, 0, 3, 1)], []) + [['step', 4]], slide=slide)
        menu_frame_scenario('help_%spages_fwd' % tag, H + S + sum([tap(*nxt, 2) + [['step', 3]] for _ in range(6)], []) + [['step', 4]], slide=slide)
        menu_frame_scenario('help_%spages_back' % tag, H + S + sum([tap(*prv, 2) + [['step', 3]] for _ in range(6)], []) + [['step', 4]], slide=slide)
    menu_frame_scenario('help_last_entry', H + S + tap(*nxt, 2) + [['step', 2]] + tap(*nxt, 2) + [['step', 2]] + tap(*nxt, 2) + [['step', 2]]
                        + tap(*item[1], 2) + [['step', 4]] + tap(*item[0], 2) + [['step', 2]] + tap(*item[1], 2) + [['step', 3]])
    menu_frame_scenario('help_press_drag', H + S + [['press', *back], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3],
                                                    ['press', *nxt], ['step', 3], ['drag', 7, 7], ['step', 1], ['drag', 8, 8], ['step', 3], ['release', 8, 8], ['step', 3],
                                                    ['press', *item[3]], ['step', 3], ['drag', 9, 9], ['step', 1], ['drag', 9, 9], ['step', 3], ['release', 9, 9], ['step', 3],
                                                    ['press', *close], ['step', 3], ['release', *close], ['step', 20]])
    menu_frame_scenario('help_buttons56', H + S + tap(*r['c5'], 2) + [['step', 3]] + tap(*r['c6'], 2) + [['step', 3]] + tap(*r['c4'], 2) + [['step', 3]])
    menu_frame_scenario('help_in_slide', H + [['step', 3]] + tap(*back, 2) + [['step', 2]] + tap(*close, 2) + [['step', 30]])
    menu_frame_scenario('help_taps_empty', H + S + tap(5, 5, 2) + [['step', 3]] + tap(*item[2], 2) + [['step', 3]] + tap(5, 230, 2) + [['step', 3]])


# ---------------------------------------------------------------------------------------------------------
# Option (frame 27, scene 15), entered from MenuFrame row 2 as CallFrame(2, 27)
# ---------------------------------------------------------------------------------------------------------
def opt_scenario(name, script, slide=True, in_game=False, opts=None, settle=4):
    """`opts`: {byte index: value} written to cVar[0x12 + i] before the frame opens (the stored option record)."""
    def fn():
        meta = {'bgm': 1, 'start': 'menu', 'slide': slide, 'optHooks': True, 'inGame': in_game, 'opts': opts}

        def setup(o):
            at_menu(True)(o)
            if not slide:
                o.G.w8(o.G.cVar + 0x1c, 0)
            for i, v in (opts or {}).items():
                o.G.w8(o.G.cVar + 0x12 + int(i), v)
            if in_game:
                o.G.w8(o.G.cGVar + 0xa, 1)
        return [['step', settle]] + script, meta, setup
    fn.__name__ = name
    SCENARIOS[name] = fn
    return fn


OPT_RECTS = None


def opt_rects():
    global OPT_RECTS
    if OPT_RECTS is None:
        o = O.Oracle(fast=True)
        o.hook_requests()
        o.step(2)
        o.change_frame(1, 0)
        o.step(3)
        o.change_frame(2, 27)
        o.step(6)
        c = lambda comp, j=0: rect_center(o, comp, j)  # noqa: E731
        OPT_RECTS = {'back': c(3), 'row': [c(5, j) for j in range(5)], 'save': c(6), 'close': c(8), 'snd': [c(7, j) for j in range(7)],
                     'gfx': [c(10, j) for j in range(6)], 'spd': [c(11, j) for j in range(7)], 'vib': [c(12, j) for j in range(2)],
                     'scr': [c(13, j) for j in range(2)], 'small': c(21), 'update': c(26)}
    return OPT_RECTS


POP_YES, POP_NO, POP_OK = (173, 169), (236, 169), (206, 166)


def _def_opt():
    r = opt_rects()
    O27 = [['change', 2, 27]]
    S = [['step', 40]]
    row = r['row']

    def pick(k, twice=True):
        """select list row k, then (twice) enter its page."""
        return tap(*row[k], 2) + [['step', 2]] + (tap(*row[k], 2) + [['step', 4]] if twice else [])
    for slide in (True, False):
        t = '' if slide else 'noslide_'
        opt_scenario('opt_%sidle' % t, O27 + [['step', 50]], slide=slide)
        opt_scenario('opt_%sback_main' % t, O27 + S + tap(*r['back'], 2) + [['step', 40]], slide=slide)
        opt_scenario('opt_%sclose_main' % t, O27 + S + tap(*r['close'], 2) + [['step', 40]], slide=slide)
    opt_scenario('opt_rows', O27 + S + sum([tap(*row[k], 2) + [['step', 2]] for k in (0, 1, 2, 3, 4, 0)], []) + tap(*r['save'], 2)[:1] + [['step', 3], ['release', 1, 1], ['step', 3]])
    opt_scenario('opt_sound', O27 + S + pick(0) + tap(*r['snd'][0], 2) + [['step', 2]] + tap(*r['snd'][1], 2) + [['step', 2]]
                 + sum([tap(*r['snd'][3], 2) + [['step', 2]] for _ in range(6)], []) + sum([tap(*r['snd'][2], 2) + [['step', 2]] for _ in range(6)], [])
                 + tap(*r['snd'][0], 2) + tap(*r['snd'][1], 2) + [['press', *r['snd'][0]], ['step', 3], ['release', *r['snd'][0]], ['step', 2], ['press', *r['snd'][4]], ['step', 2], ['release', 1, 1], ['step', 2]]
                 + tap(*r['back'], 2) + [['step', 3]])
    opt_scenario('opt_vibration', O27 + S + pick(1) + tap(*r['vib'][0], 2) + [['step', 2]] + tap(*r['vib'][1], 2) + [['step', 2]] + tap(*r['vib'][0], 2) + [['step', 2]]
                 + tap(*r['back'], 2) + [['step', 3]])
    opt_scenario('opt_graphic', O27 + S + pick(2) + sum([tap(*r['gfx'][k], 2) + [['step', 2]] for k in (0, 1, 2, 3, 4, 5, 0, 5)], []) + tap(*r['back'], 2) + [['step', 3]])
    opt_scenario('opt_screen', O27 + S + pick(3) + tap(*r['scr'][0], 2) + [['step', 2]] + tap(*r['scr'][1], 2) + [['step', 2]] + tap(*r['back'], 2) + [['step', 3]])
    opt_scenario('opt_speed', O27 + S + pick(4) + sum([tap(*r['spd'][k], 2) + [['step', 2]] for k in (3, 3, 3, 3, 2, 2, 2, 2, 2, 0, 1, 1, 4, 5, 6)], [])
                 + tap(*r['small'], 2) + [['step', 2]] + tap(*r['back'], 2) + [['step', 3]])
    opt_scenario('opt_apply_yes', O27 + S + pick(0) + tap(*r['snd'][1], 2) + [['step', 2]] + tap(*r['close'], 2) + [['step', 6]] + tap(*POP_YES, 2) + [['step', 40]])
    opt_scenario('opt_apply_no', O27 + S + pick(3) + tap(*r['scr'][0], 2) + tap(*r['close'], 2) + [['step', 6]] + tap(*POP_NO, 2) + [['step', 40]], opts={7: 0})
    opt_scenario('opt_apply_flip_no', O27 + S + pick(3) + tap(*r['scr'][0], 2) + [['step', 2]] + tap(*r['close'], 2) + [['step', 6]] + tap(*POP_NO, 2) + [['step', 40]], opts={7: 1})
    opt_scenario('opt_popup_rows_blocked', O27 + S + pick(0) + tap(*r['close'], 2) + [['step', 6]] + tap(*r['back'], 2) + [['step', 2]] + tap(*r['snd'][0], 2) + [['step', 2]]
                 + [['press', *POP_YES], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3]] + tap(*POP_NO, 2) + [['step', 30]])
    # the 'Data save' button (comp 6) opens DSPMenu state 0 (BigPopup mode 1, string 217), whose OK leads to the yes/no popup (string 220)
    opt_scenario('opt_dsp_ok_no', O27 + S + tap(*r['save'], 2) + [['step', 6]] + tap(*POP_OK, 2) + [['step', 6]] + tap(*POP_NO, 2) + [['step', 8]])
    opt_scenario('opt_dsp_press_ok', O27 + S + tap(*r['save'], 2) + [['step', 6], ['press', *POP_OK], ['step', 3], ['drag', 5, 5], ['step', 2], ['release', 5, 5], ['step', 4]]
                 + tap(*POP_OK, 2) + [['step', 6]])
    opt_scenario('opt_update_ok_no', O27 + S + tap(*r['update'], 2) + [['step', 6]] + tap(*POP_OK, 2) + [['step', 6]] + tap(*POP_NO, 2) + [['step', 6]])
    opt_scenario('opt_update_yes', O27 + S + tap(*r['update'], 2) + [['step', 6]] + tap(*POP_OK, 2) + [['step', 6]] + tap(*POP_YES, 2) + [['step', 6], ['patch', 1], ['step', 6]]
                 + tap(*POP_OK, 2) + [['step', 6]])
    for code in (0x32, 0x33, 0, 0x65, 0x6b, 0x66, 7):
        opt_scenario('opt_patch_%x' % code, O27 + S + tap(*r['update'], 2) + [['step', 6]] + tap(*POP_OK, 2) + [['step', 6]] + tap(*POP_YES, 2) + [['step', 4], ['patch', code], ['step', 6]]
                     + tap(*POP_OK, 2) + [['step', 6]])
    opt_scenario('opt_pressed_art', O27 + S + [['press', *r['back']], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3],
                                               ['press', *row[2]], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3],
                                               ['press', *r['close']], ['step', 3], ['release', *r['close']], ['step', 40]])
    opt_scenario('opt_ingame_idle', O27 + [['step', 50]], in_game=True)
    opt_scenario('opt_ingame_close', O27 + S + tap(*r['close'], 2) + [['step', 40]], in_game=True)
    opt_scenario('opt_ingame_noslide_close', O27 + S + tap(*r['close'], 2) + [['step', 10]], in_game=True, slide=False)
    opt_scenario('opt_ingame_apply', O27 + S + pick(0) + tap(*r['snd'][0], 2) + tap(*r['back'], 2) + [['step', 4]] + tap(*r['close'], 2) + [['step', 6]] + tap(*POP_YES, 2) + [['step', 40]], in_game=True)
    opt_scenario('opt_stored_opts', O27 + S + pick(0) + [['step', 4]] + tap(*r['snd'][2], 2) + tap(*r['back'], 2) + [['step', 4]] + pick(2) + [['step', 4]] + tap(*r['back'], 2) + [['step', 4]],
                 opts={0: 3, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 1, 8: 4, 9: 0, 10: 1})


# ---------------------------------------------------------------------------------------------------------
# SelSaveSlotFrame (frame 28, scene 16): the in-game save slot picker, CallFrame(2, 28)
# ---------------------------------------------------------------------------------------------------------
SS_RECTS = None


def ss_rects():
    global SS_RECTS
    if SS_RECTS is None:
        o = O.Oracle(fast=True)
        o.hook_requests()
        o.step(2)
        o.change_frame(1, 0)
        o.step(3)
        o.change_frame(2, 28)
        o.step(4)
        c = lambda comp, j=0: rect_center(o, comp, j)  # noqa: E731
        SS_RECTS = {'back3': c(3), 'row': [c(4), c(5), c(6)], 'back': c(0xb), 'close': c(8), 'yes': c(9), 'no': c(10)}
    return SS_RECTS


def _def_ss():
    r = ss_rects()
    scn = gs_scenario
    CH = 'ChangeFrame'
    SS = [['chunk', 1], ['change', 2, 28], ['csv']]  # the running game has text chunk 1 (GameFrame) and the room / character CSV tables loaded
    row, yes, no, close = r['row'], r['yes'], r['no'], r['close']
    both = {'buy': {'0': 1, '1': 1}}
    full = {'cg': True, 'slots': SLOTS3, **both}
    scn('ss_idle_fresh', SS + [['step', 20]])
    scn('ss_idle_slots', SS + [['step', 20]], build=full)
    scn('ss_idle_bought', SS + [['step', 20]], build={'cg': True, 'slots': SLOT_1, 'buy': {'0': 1}})
    scn('ss_noslide_idle', SS + [['step', 12]], build=full, slide=False)
    scn('ss_row0_empty', SS + [['step', 12]] + tap(*row[0], 2) + [['step', 4]], cut=CH)
    scn('ss_row1_unbought', SS + [['step', 12]] + tap(*row[1], 2) + [['step', 4]], cut=CH)
    scn('ss_row2_unbought', SS + [['step', 12]] + tap(*row[2], 2) + [['step', 4]], build={'buy': {'0': 1}}, cut=CH)
    scn('ss_row1_bought_empty', SS + [['step', 12]] + tap(*row[1], 2) + [['step', 4]], build={'cg': True, 'slots': SLOT_0, 'buy': {'0': 1}}, cut=CH)
    scn('ss_warn_yes', SS + [['step', 12]] + tap(*row[1], 2) + [['step', 14]] + tap(*yes, 2) + [['step', 14]], build=full, cut=CH)
    scn('ss_warn_no', SS + [['step', 12]] + tap(*row[0], 2) + [['step', 14]] + tap(*no, 2) + [['step', 14]], build=full)
    scn('ss_warn_close', SS + [['step', 12]] + tap(*row[2], 2) + [['step', 14]] + tap(*close, 2) + [['step', 14]], build=full)
    scn('ss_warn_early_taps', SS + [['step', 12]] + tap(*row[0], 2) + [['step', 2]] + tap(*yes, 2) + [['step', 2]] + tap(*no, 2) + [['step', 20]], build=full)
    scn('ss_warn_blocked', SS + [['step', 12]] + tap(*row[0], 2) + [['step', 14]] + tap(*row[1], 2) + [['step', 3]] + tap(*r['back'], 2) + [['step', 3]] + tap(*r['back3'], 2) + [['step', 3]],
                build=full)
    scn('ss_warn_press', SS + [['step', 12]] + tap(*row[0], 2) + [['step', 14], ['press', *yes], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3],
                                                                                         ['press', *no], ['step', 3], ['release', *no], ['step', 14]], build=full)
    scn('ss_back', SS + [['step', 12]] + tap(*r['back'], 2) + [['step', 12]], build=full)
    scn('ss_back3', SS + [['step', 12]] + tap(*r['back3'], 2) + [['step', 12]], build=full)
    scn('ss_press_rows', SS + [['step', 12]] + sum([[['press', *row[k]], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3]] for k in range(3)], [])
                + [['press', *r['back']], ['step', 3], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3], ['press', *r['back3']], ['step', 3], ['release', 5, 5], ['step', 3]],
                build=full)
    scn('ss_noslide_warn_yes', SS + [['step', 8]] + tap(*row[0], 2) + [['step', 8]] + tap(*yes, 2) + [['step', 6]], build=full, slide=False, cut=CH)
    scn('ss_noslide_warn_no', SS + [['step', 8]] + tap(*row[2], 2) + [['step', 8]] + tap(*no, 2) + [['step', 8]], build=full, slide=False)


def main():
    import fnmatch
    names = [n for pat in (sys.argv[1:] or ['*']) for n in SCENARIOS if fnmatch.fnmatch(n, pat)]
    os.makedirs(OUTDIR, exist_ok=True)
    for n in names:
        script, meta, setup = SCENARIOS[n]()
        trace, o = run_script(script, setup, meta)
        cut = (meta or {}).get('cutAfter')
        if cut:
            for k, ent in enumerate(trace):
                if any(r[0] == cut for r in ent.get('r', [])):
                    trace = trace[:k + 1]
                    break
            else:
                raise SystemExit('%s: no %s request to cut after' % (n, cut))
        path = os.path.join(OUTDIR, 'frames-%s.json' % n)
        with open(path, 'w') as _f:
            json.dump({'generator': 'tools/rop-audit/rop4-ui-frames-cpu.py', 'scenario': n, 'meta': meta,
                       'frameMs': o.frame_ms, 'trace': trace}, _f, separators=(',', ':'))
        print(n, len(trace), 'entries ->', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    _def_menu_rows()
    _def_menu_extra()
    _def_gs()
    _def_nl()
    _def_help()
    _def_opt()
    _def_ss()
    main()
