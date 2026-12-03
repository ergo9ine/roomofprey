#!/usr/bin/env python3
"""rop4-notebook-c-cpu.py - Unicorn vectors of the pack-4 COSTUME area (agent C): the costume frames CostumePageList 17 /
CostumePageIndividually 18 / CostumePageBuy 19 (scripted sessions of the SHIPPED frames through GameImpl::update +
SDKCanvas::paint, like rop4-notebook-cpu.py) and the GameData costume readers / writers (GetCostume @0x9110c,
GetUserCostume @0x91030, GetEventCostume @0x91010, ChangeEventCostume @0x91040, GetHaveCostume @0x9136c,
SetHaveCostume @0x912c4, ResetCostumeValue @0x90ff8) called directly with seeded GameData.

Usage: rop4-notebook-c-cpu.py [scenario-glob ...]     (default: all; `gd-*` are the GameData vector sets)
Fixtures: tests/fixtures/rop4-parity-notebook-c/frames-<scenario>.json (frame sessions), gd-<name>.json (GameData vectors)
The machinery (oracle, run_script, lane seeding) is rop4-notebook-cpu.py's (not modified); this file adds the scenario
DEFINITIONS of the costume frames and the native seeds they need.

meta of a frame scenario: {'start': 'menu', 'lanes': {...}, 'gd': {'0x1802': [...35 have bytes], '0x2c': [...36 equip bytes],
'0x8': [...36 event bytes], '0x187f': [...9 flags]}}: GameData bytes written at gd + offset after the menu boots; the
CostumeData file is modelled as present (FS_LoadCostumeData @0x8d3e0 reads the equip from the cos_c file, a fresh device would
zero it through FS_InitCostumeData @0x8ce88: the stub keeps the seeded bytes).
"""
import fnmatch
import importlib.util
import json
import os
import random
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rop4_ui_oracle as O  # noqa: E402
from unicorn import arm_const as A  # noqa: E402

_spec = importlib.util.spec_from_file_location('rop4_notebook_cpu', os.path.join(HERE, 'rop4-notebook-cpu.py'))
N = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(N)
run_script, tap, rect_center, bank2 = N.run_script, N.tap, N.rect_center, N.bank2

OUTDIR = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c')
SCENARIOS = {}
GD_SETS = {}
s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731


def seed_gd(o, spec):
    G = o.G
    gd = G.r32(G.cGVar + 0x90)
    for k, v in (spec or {}).items():
        G.wb(gd + int(k, 0), bytes(v if isinstance(v, list) else [v]))


def setup_for(meta):
    base = N.at_menu_seed(meta)

    def setup(o):
        base(o)
        o.G.stub_ret('FileSystem::FS_LoadCostumeData()', 0)  # the cos_c record is present: keep the seeded equip bank
        if meta.get('inGame'):
            # a GameFrame is alive (cGVar+0xa): its pause / sound hooks the pages call are platform-side no-ops here
            o.G.w8(o.G.cGVar + 0xa, 1)
            o.G.stub_ret('GameFrame::PlayTimePause(bool)', 0)
            o.G.stub_ret('GameFrame::CheckAndPlaySound()', 0)
        seed_gd(o, meta.get('gd'))
    return setup


# ---------------------------------------------------------------------------------------------------------
# GameData vectors (direct calls)
# ---------------------------------------------------------------------------------------------------------
def fresh_gd():
    o = base_oracle()
    o.hook_requests()
    o.step(2)
    G = o.G
    return o, G, G.r32(G.cGVar + 0x90)


def seed_costume_state(G, gd, equip, event, flags, have, sw107):
    G.wb(gd + 0x2c, bytes(equip))
    G.wb(gd + 8, bytes(event))
    G.wb(gd + 0x187f, bytes(flags))
    G.wb(gd + 0x1802, bytes(have))
    # GetSwitchEvent(107): bit bank gd+0x5d, LSB first (GetBitSwitch @0x8fefc)
    byte = G.r8(gd + 0x5d + (107 >> 3))
    byte = (byte | (1 << (107 & 7))) if sw107 else (byte & ~(1 << (107 & 7)))
    G.w8(gd + 0x5d + (107 >> 3), byte & 0xff)


def gd_getcostume():
    """GetCostume(b, c, k) over a seeded domain (b 0/1, c 0..8 plus out-of-range, k 0..3, value mixes, mode flags 0/1/2, switch 107)."""
    o, G, gd = fresh_gd()
    rnd = random.Random(0xC057)
    vals = [0, 1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 0x7f, 0x80, 0x81, 0xfe, 0xff]
    out = []
    for n in range(900):
        equip = [rnd.choice(vals) if rnd.random() < 0.6 else 0 for _ in range(36)]
        event = [rnd.choice(vals) if rnd.random() < 0.6 else 0 for _ in range(36)]
        flags = [rnd.choice([0, 1, 2, 2, 3, 0xff]) for _ in range(9)]
        have = [0] * 35
        sw = rnd.random() < 0.5
        seed_costume_state(G, gd, equip, event, flags, have, sw)
        for _ in range(8):
            b = rnd.choice([0, 1])
            c = rnd.choice([0, 0, 1, 2, 3, 4, 5, 6, 7, 8])
            k = rnd.choice([0, 1, 2, 3, 3])
            r = G.call('GameData::GetCostume(bool, signed char, signed char)', gd, b, c, k)
            # [b, c, k, mode flag, switch 107, equip bytes of c, event bytes of c, native result (s8)]
            out.append([b, c, k, flags[c], int(sw), equip[c * 4:c * 4 + 4], event[c * 4:c * 4 + 4], s8(r)])
    return {'kind': 'GetCostume', 'fields': ['b', 'c', 'k', 'flag', 'sw107', 'equip', 'event', 'want'], 'vectors': out}


def gd_havecostume():
    """GetHaveCostume(c, set, part) bit addressing over every (c, set, part) of a pseudo-random bank, and SetHaveCostume(c, set, part, flag)
    bulk stores (flag 4 sets 5 bits starting at part 0; any other flag sets 1 bit; the stored value is the bool)."""
    o, G, gd = fresh_gd()
    rnd = random.Random(0xAB)
    out = []
    for n in range(60):
        have = [rnd.randrange(256) for _ in range(35)]
        G.wb(gd + 0x1802, bytes(have))
        for c in range(9):
            for st in range(6):
                for pt in range(6):
                    r = G.call('GameData::GetHaveCostume(signed char, signed char, signed char)', gd, c, st, pt)
                    if n < 2 or rnd.random() < 0.01:
                        out.append({'have': have, 'c': c, 'set': st, 'part': pt, 'want': r & 0xff})
    sets = []
    for n in range(300):
        have = [rnd.randrange(256) for _ in range(35)]
        G.wb(gd + 0x1802, bytes(have))
        c, st, pt = rnd.randrange(9), rnd.randrange(6), rnd.choice([0, 1, 2, 3, 4, 5])
        v = rnd.choice([0, 1])
        G.call('GameData::SetHaveCostume(signed char, signed char, signed char, bool)', gd, c, st, pt, v)
        sets.append({'have': have, 'c': c, 'set': st, 'part': pt, 'v': v, 'after': list(G.rb(gd + 0x1802, 35))})
    return {'kind': 'Have', 'gets': out, 'sets': sets}


def gd_eventcostume():
    """ChangeEventCostume(c, mode, a, b, d) writes the mode byte gd+0x187f+c and the event triple (mode 1 reads the user bank first)."""
    o, G, gd = fresh_gd()
    rnd = random.Random(0xEC)
    out = []
    vals = [0, 1, 2, 3, 4, 5, 6, 7, 0x7f, 0x80, 0xff]
    for n in range(400):
        equip = [rnd.choice(vals) for _ in range(36)]
        event = [rnd.choice(vals) for _ in range(36)]
        flags = [rnd.choice([0, 1, 2, 0xff]) for _ in range(9)]
        seed_costume_state(G, gd, equip, event, flags, [0] * 35, False)
        c = rnd.choice([0, 1, 2, 3, 4, 5, 6, 7, 8])
        mode = rnd.choice([0, 1, 2])  # t1 domain of op24 (the other modes read uninitialised callee-saved registers)
        a, b, d = rnd.choice(vals), rnd.choice(vals), rnd.choice(vals)
        G.call('GameData::ChangeEventCostume(signed char, signed char, signed char, signed char, signed char)', gd, c, mode, a, b, d)
        out.append({'c': c, 'mode': mode, 'a': a, 'b': b, 'd': d, 'equip': equip, 'event': event, 'flags': flags,
                    'eventAfter': list(G.rb(gd + 8, 36)), 'flagsAfter': list(G.rb(gd + 0x187f, 9))})
    return {'kind': 'ChangeEventCostume', 'vectors': out}


# ---------------------------------------------------------------------------------------------------------
# frame sessions
# ---------------------------------------------------------------------------------------------------------
_BASE = []


def base_oracle():
    """One booted oracle per process: every scenario runs in a FORKED child of it (copy-on-write guest memory), so the ~20 s SDK boot is paid once."""
    if not _BASE:
        _BASE.append(O.Oracle(fast=True))
    return _BASE[0]


def in_child(fn, boot=True):
    """Run fn() in a forked child of the booted oracle and return its (JSON-able) result through a pipe."""
    if boot:
        base_oracle()
    r, w = os.pipe()
    pid = os.fork()
    if pid == 0:
        os.close(r)
        try:
            out = json.dumps({'ok': fn()})
        except BaseException:  # noqa: BLE001
            import traceback
            out = json.dumps({'err': traceback.format_exc()})
        with os.fdopen(w, 'w') as f:
            f.write(out)
        os._exit(0)
    os.close(w)
    with os.fdopen(r) as f:
        data = f.read()
    os.waitpid(pid, 0)
    res = json.loads(data)
    if 'err' in res:
        raise RuntimeError(res['err'])
    return res['ok']


def run_script_c(script, setup, meta):
    """N.run_script with a cut predicate: the session stops after an entry whose requests contain ChangeFrame(op, idx) with
    [op, idx] in meta['cutOn'] (the frame behind it is not ported: QuickSave 13 after an equip, the home TopState)."""
    cut = [tuple(c) for c in (meta.get('cutOn') or [])]
    o = base_oracle()
    # the retired shop: Network_Connect / Network_setCashItem are logged requests, the connection poll and pause are no-ops
    o.hook_requests({'Network::Network_Connect(signed char)': ('Network_Connect', 1, True),
                     'Network::Network_setCashItem(signed char)': ('Network_setCashItem', 1, True)})
    for n in ('Network::Network_Connect(signed char)', 'Network::Network_setCashItem(signed char)', 'Network::Network_Close()'):
        o.G.stub_ret(n, 0)
    if not meta.get('connTime'):  # the native connection poll runs only in the timeout scenarios
        for n in ('Network::Network_checkConnTime()', 'Network::Network_Pause()'):
            o.G.stub_ret(n, 0)
    if setup:
        setup(o)
    trace = []
    prev_draws = prev_ui = None

    def cut_hit():
        return bool(cut) and bool(trace) and any(r[0] == 'ChangeFrame' and (r[1], r[2]) in cut for r in trace[-1].get('r', []))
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
        elif kind == 'change':
            o.change_frame(item[1], item[2])
            ent = {'in': ['change', item[1], item[2]]}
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
        elif kind == 'neterror':  # Network::Network_Error() of the cash server (type 3) while the Buy page is the newest frame (cVar+7 == 0x13)
            net = o.G.r32(o.G.cGVar + 0x114)
            o.G.w8(net + 0x99, 3)
            o.G.w8(net + 0x620, 1)
            o.G.call('Network::Network_Error()', net)
            ent = {'in': ['neterror']}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        elif kind == 'netstamp':  # what Network_NetCon @0xb8368 leaves: [net+0xa0] = MC_knlCurrentTime (u64), [net+0x620] = 1, server type 3
            net = o.G.r32(o.G.cGVar + 0x114)
            lo = o.G.call('MC_knlCurrentTime')
            hi = o.G.uc.reg_read(A.UC_ARM_REG_R1)
            o.G.w32(net + 0xa0, lo)
            o.G.w32(net + 0xa4, hi)
            o.G.w8(net + 0x99, 3)
            o.G.w8(net + 0x620, 1)
            trace.append({'in': ['netstamp']})
        elif kind == 'quiet':  # frames stepped without a record (the timeout wait)
            o.step(item[1])
            trace.append({'in': ['quiet', item[1]]})
        elif kind == 'buyopen':  # cVar+8 := who opens the page (0x11 list / 0x12 per-part), ChangeFrame(2, 0x13)
            o.G.w8(o.G.cVar + 8, item[1])
            o.change_frame(2, 0x13)
            ent = {'in': ['buyopen', item[1]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        elif kind == 'f7d':  # cGVar+0x7d := v (MenuFrame's "an episode screen was entered" cell the pages test @0x59118)
            o.G.w8(o.G.cGVar + 0x7d, item[1])
            trace.append({'in': ['f7d', item[1]]})
        elif kind == 'menusel':  # [[cGVar+0xbc] + 0x7b] := v: the MenuFrame's selected row (3 = an episode was started from it)
            o.G.w8(o.G.r32(o.G.cGVar + 0xbc) + 0x7b, item[1])
            trace.append({'in': ['menusel', item[1]]})
        elif kind == 'buystate':  # CostumePageBuy::SetPopupFlag(true) + SetBuyPopupState(n): the answers of the retired shop
            o.G.call('CostumePageBuy::SetPopupFlag(bool)', o.frame, 1)
            o.G.call('CostumePageBuy::SetBuyPopupState(signed char)', o.frame, item[1])
            ent = {'in': ['buystate', item[1]]}
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        else:
            raise ValueError(kind)
    return trace, o


def full_meta(meta_extra=None):
    meta = {'start': 'menu', 'bgm': 1, 'lanes': N.CHARS4, 'slide': False, 'cutOn': [[2, 13]]}
    meta.update(meta_extra or {})
    return meta


def rects_after(prefix, meta, comps, steps=0):
    """Centres of collision rectangles of the frame a script reaches: comps = {comp: rectangle count}."""
    meta = full_meta(meta)

    def job():
        o = base_oracle()
        o.hook_requests()
        setup_for(meta)(o)
        run_prefix(o, prefix)
        o.step(steps)
        return {str(c): [rect_center(o, c, j) for j in range(n)] for c, n in comps.items()}
    res = in_child(job)
    return {int(c): [tuple(p) for p in v] for c, v in res.items()}


def run_prefix(o, prefix):
    for item in prefix:
        if item[0] == 'step':
            o.step(item[1])
        elif item[0] == 'change':
            o.change_frame(item[1], item[2])
        elif item[0] in ('press', 'drag', 'release'):
            o.pointer(item[0], item[1], item[2])
        elif item[0] == 'buyopen':
            o.G.w8(o.G.cVar + 8, item[1])
            o.change_frame(2, 0x13)
        elif item[0] == 'f7d':
            o.G.w8(o.G.cGVar + 0x7d, item[1])
        elif item[0] == 'menusel':
            o.G.w8(o.G.r32(o.G.cGVar + 0xbc) + 0x7b, item[1])
        elif item[0] == 'buystate':
            o.G.call('CostumePageBuy::SetPopupFlag(bool)', o.frame, 1)
            o.G.call('CostumePageBuy::SetBuyPopupState(signed char)', o.frame, item[1])
        else:
            raise ValueError(item[0])


def scn(name, script, meta_extra=None):
    meta = full_meta(meta_extra)

    def fn():
        return [['step', 4]] + script, meta, setup_for(meta)
    fn.__name__ = name
    SCENARIOS[name] = fn
    return meta


def hv(c, st, part, bank=None):
    """Set the have bit (c, set, part) in a 35-byte have bank."""
    bank = bank if bank is not None else [0] * 35
    bit = c * 30 + st * 6 + part
    bank[bit >> 3] |= 1 << (bit & 7)
    return bank


def have_bank(spec):
    bank = [0] * 35
    for c, st, part in spec:
        hv(c, st, part, bank)
    return bank


def _def_list():
    # char 0 (the CharMenu cursor starts on list slot 0 = character 0): set 1 fully owned (parts 0..5 -> part 4 bit set), set 2 only the
    # head / body parts (3, 2), set 3 only part 1, set 4 / 5 nothing; character 1 owns set 2 completely
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    EQ = [0] * 36
    base = [['change', 2, 4], ['step', 8]]
    meta = {'gd': {'0x1802': HAVE}}
    # enter the list over the CharMenu: tap the costume button (comp 8 of scene 4)
    r4 = rects_after(base, meta, {8: 1, 10: 1, 11: 1})
    enter = tap(*r4[8][0], 2)
    LISTC = {3: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1, 13: 1, 0x20: 1, 0x22: 1}
    r = rects_after(base + enter + [['step', 30]], meta, LISTC)
    c = lambda comp: r[comp][0]  # noqa: E731
    scn('cl_open', base + enter + [['step', 40]], meta)
    scn('cl_open_nohave', base + enter + [['step', 40]], {'gd': {'0x1802': [0] * 35}})
    scn('cl_open_equipped', base + enter + [['step', 40]], {'gd': {'0x1802': HAVE, '0x2c': [0, 1, 1, 1, 0, 2, 2, 2] + [0] * 28}})
    scn('cl_set_owned', base + enter + [['step', 40]] + tap(*c(7), 2) + [['step', 20]], meta)
    scn('cl_set_owned_equip', base + enter + [['step', 40]] + tap(*c(7), 2) + [['step', 12]] + tap(*c(0x20), 2) + [['step', 20]], meta)
    scn('cl_set_partial', base + enter + [['step', 40]] + tap(*c(8), 2) + [['step', 30]], meta)
    scn('cl_set_buy', base + enter + [['step', 40]] + tap(*c(10), 2) + [['step', 30]], meta)
    scn('cl_set06', base + enter + [['step', 40]] + tap(*c(12), 2) + [['step', 30]], meta)
    scn('cl_default', base + enter + [['step', 40]] + tap(*c(7), 2) + [['step', 12]] + tap(*c(13), 2) + [['step', 20]], meta)
    scn('cl_back', base + enter + [['step', 40]] + tap(*c(3), 2) + [['step', 30]], meta)
    scn('cl_home', base + enter + [['step', 40]] + tap(*c(0x22), 2) + [['step', 12]], meta)
    scn('cl_press_drag', base + enter + [['step', 40], ['press', *c(7)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6]], meta)


def _def_indiv():
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    base = [['change', 2, 4], ['step', 8]]
    meta = {'gd': {'0x1802': HAVE}, 'cutOn': [[2, 13], [2, 19]]}
    r4 = rects_after(base, meta, {8: 1})
    enter = tap(*r4[8][0], 2) + [['step', 30]]
    rl = rects_after(base + enter, meta, {12: 1, 8: 1})
    to_ind = tap(*rl[12][0], 2) + [['step', 40]]
    ri = rects_after(base + enter + to_ind, meta, {3: 1, 8: 9, 0x15: 1})
    c8 = ri[8]
    scn('ci_open', base + enter + to_ind, meta)
    scn('ci_open_equipped', base + enter + to_ind, {**meta, 'gd': {'0x1802': HAVE, '0x2c': [0, 2, 2, 2] + [0] * 32}})
    scn('ci_tabs', base + enter + to_ind + tap(*c8[1], 2) + [['step', 12]] + tap(*c8[2], 2) + [['step', 12]] + tap(*c8[0], 2) + [['step', 12]], meta)
    scn('ci_choose', base + enter + to_ind + tap(*c8[4], 2) + [['step', 12]] + tap(*c8[5], 2) + [['step', 12]] + tap(*c8[3], 2) + [['step', 12]], meta)
    scn('ci_choose_twice', base + enter + to_ind + tap(*c8[4], 2) + [['step', 12]] + tap(*c8[4], 2) + [['step', 12]] + tap(*c8[6], 2) + [['step', 12]] + tap(*c8[6], 2) + [['step', 12]], meta)
    scn('ci_tab1_choose', base + enter + to_ind + tap(*c8[2], 2) + [['step', 12]] + tap(*c8[6], 2) + [['step', 12]] + tap(*c8[5], 2) + [['step', 12]], meta)
    scn('ci_buy', base + enter + to_ind + tap(*c8[7], 2) + [['step', 12]] + tap(*c8[7], 2) + [['step', 12]], meta)
    scn('ci_back', base + enter + to_ind + tap(*ri[3][0], 2) + [['step', 20]], meta)
    scn('ci_home', base + enter + to_ind + tap(*ri[0x15][0], 2) + [['step', 12]], meta)
    scn('ci_press_drag', base + enter + to_ind + [['press', *ri[3][0]], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6]], meta)
    # the partial-set button of the list leads here directly (set 2: part 1 missing)
    scn('ci_from_set', base + enter + tap(*rects_after(base + enter, meta, {8: 1})[8][0], 2) + [['step', 40]], meta)


def _def_buy():
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    base = [['change', 2, 4], ['step', 8]]
    meta = {'gd': {'0x1802': HAVE}, 'cutOn': [[2, 13]]}
    r4 = rects_after(base, meta, {8: 1})
    enter = tap(*r4[8][0], 2) + [['step', 30]]
    rl = rects_after(base + enter, meta, {10: 1, 12: 1, 8: 1})
    to_buy = tap(*rl[10][0], 2) + [['step', 40]]  # set 4: none of the parts -> the whole-set purchase
    rb = rects_after(base + enter + to_buy, meta, {3: 1, 12: 1, 13: 1, 14: 1})
    YES, NO = (173, 169), (236, 169)  # BigPopup mode 0 buttons at the screen centre (x - 0x33 / x + 0xc, y + 0x21, 0x30 x 0x20)
    scn('cb_open', base + enter + to_buy, meta)
    scn('cb_buy_yes', base + enter + to_buy + tap(*rb[12][0], 2) + [['step', 12]] + tap(*YES, 2) + [['step', 30]], meta)
    scn('cb_buy_no', base + enter + to_buy + tap(*rb[12][0], 2) + [['step', 12]] + tap(*NO, 2) + [['step', 30]], meta)
    scn('cb_back', base + enter + to_buy + tap(*rb[3][0], 2) + [['step', 30]], meta)
    scn('cb_cancel13', base + enter + to_buy + tap(*rb[13][0], 2) + [['step', 30]], meta)
    scn('cb_home', base + enter + to_buy + tap(*rb[14][0], 2) + [['step', 12]], meta)
    scn('cb_press_drag', base + enter + to_buy + [['press', *rb[12][0]], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6]], meta)
    # the shop's answers (never delivered offline): every SetBuyPopupState arm driven directly, then the popup's own answer
    OK = (206, 166)  # BigPopup mode 1 button at the screen centre
    for st in range(0, 9):
        # every shop answer arrives after the buy button (state 0 computed the missing parts / the price)
        ask = [] if st == 0 else [['buystate', 0], ['step', 6]]
        scn('cb_state%d' % st, base + enter + to_buy + ask + [['buystate', st], ['step', 14]] + tap(*(YES if st in (0, 8) else OK), 2) + [['step', 12]], meta)


def _def_base():
    """CostumePageBase (frame 16): called over the CharMenu (the in-game picker; the menu run reaches it through ChangeFrame(2, 16))."""
    base = [['change', 2, 4], ['step', 8]]
    cut = [[2, 13], [5, 20], [5, 21], [5, 22], [5, 29], [4, 0]]
    meta = {'cutOn': cut}
    to_base = [['change', 2, 16]]
    rb = rects_after(base + to_base + [['step', 40]], meta, {3: 1, 4: 1, 5: 1, 7: 1, 0x1b: 1, 0x1c: 1, 0x1d: 1, 0x20: 1, 0x21: 1, 0x22: 1})
    c = lambda comp: rb[comp][0]  # noqa: E731
    scn('cp_open', base + to_base + [['step', 40]], meta)
    scn('cp_open_slide', base + to_base + [['step', 50]], {**meta, 'slide': True})
    scn('cp_next_prev', base + to_base + [['step', 40]] + tap(*c(0x1b), 2) + [['step', 12]] + tap(*c(0x1b), 2) + [['step', 12]] + tap(*c(0x1c), 2) + [['step', 12]] + tap(*c(0x1c), 2) + [['step', 12]], meta)
    scn('cp_equipped', base + to_base + [['step', 40]], {**meta, 'gd': {'0x2c': [0, 1, 1, 1, 0, 2, 2, 2] + [0] * 28, '0x8': [0, 3, 3, 3] + [0] * 32}})
    scn('cp_back', base + to_base + [['step', 40]] + tap(*c(3), 2) + [['step', 20]], meta)
    scn('cp_open_slide_f7d', [['f7d', 1]] + base + to_base + [['step', 50]], {**meta, 'slide': True})
    scn('cp_back_slide', base + to_base + [['step', 50]] + tap(*c(3), 2) + [['step', 30]], {**meta, 'slide': True})
    scn('cp_list7', base + to_base + [['step', 40]] + tap(*c(7), 2) + [['step', 30]], meta)
    scn('cp_list32', base + to_base + [['step', 40]] + tap(*c(0x20), 2) + [['step', 30]], meta)
    scn('cp_home', base + to_base + [['step', 40]] + tap(*c(0x1d), 2) + [['step', 20]], meta)
    scn('cp_tab4', base + to_base + [['step', 40]] + tap(*c(4), 2) + [['step', 12]], meta)
    scn('cp_tab5', base + to_base + [['step', 40]] + tap(*c(5), 2) + [['step', 12]], meta)
    scn('cp_tab33', base + to_base + [['step', 40]] + tap(*c(0x21), 2) + [['step', 12]], meta)
    scn('cp_tab34', base + to_base + [['step', 40]] + tap(*c(0x22), 2) + [['step', 12]], meta)
    scn('cp_press_drag', base + to_base + [['step', 40], ['press', *c(0x1b)], ['step', 2], ['drag', 5, 5], ['step', 1], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 6]], meta)


def _def_ingame():
    """The pages inside a game (cGVar+0xa != 0): the hub lists the in-game characters (gd+2 bank), the home / back arms use the in-game
    targets, the list's character comes from the picker (the menu row 3 case) or the hub."""
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    CH = bank2({0: 1, 1: 1, 2: 2, 4: 1})
    meta = {'inGame': True, 'lanes': {}, 'gd': {'0x1802': HAVE, '0x2': CH, '0x0': [1]}, 'cutOn': [[2, 13], [4, 2]]}
    base = [['change', 2, 4], ['step', 8]]
    r4 = rects_after(base, meta, {8: 1})
    enter = tap(*r4[8][0], 2) + [['step', 30]]
    rl = rects_after(base + enter, meta, {3: 1, 7: 1, 8: 1, 12: 1, 0x20: 1, 0x22: 1})
    c = lambda comp: rl[comp][0]  # noqa: E731
    scn('cg_list_open', base + enter + [['step', 30]], meta)
    scn('cg_list_equip', base + enter + [['step', 30]] + tap(*c(7), 2) + [['step', 10]] + tap(*c(0x20), 2) + [['step', 12]], meta)
    scn('cg_list_back', base + enter + [['step', 30]] + tap(*c(3), 2) + [['step', 20]], meta)
    scn('cg_list_home', base + enter + [['step', 30]] + tap(*c(0x22), 2) + [['step', 12]], meta)
    scn('cg_list_set06', base + enter + [['step', 30]] + tap(*c(12), 2) + [['step', 30]], meta)
    to_base = [['change', 2, 16]]
    rb = rects_after(base + to_base + [['step', 40]], meta, {3: 1, 7: 1, 0x1b: 1, 0x1c: 1, 0x1d: 1, 0x20: 1})
    b = lambda comp: rb[comp][0]  # noqa: E731
    scn('cg_base_open', base + to_base + [['step', 40]], meta)
    scn('cg_base_next', base + to_base + [['step', 40]] + tap(*b(0x1b), 2) + [['step', 12]] + tap(*b(0x1b), 2) + [['step', 12]], meta)
    scn('cg_base_back', base + to_base + [['step', 40]] + tap(*b(3), 2) + [['step', 20]], meta)
    scn('cg_base_home', base + to_base + [['step', 40]] + tap(*b(0x1d), 2) + [['step', 20]], meta)
    scn('cg_base_slide', base + to_base + [['step', 50]] + tap(*b(3), 2) + [['step', 30]], {**meta, 'slide': True})
    # the picker (a started episode: the menu row is 3) hands its character to the list page
    scn('cg_base_list', [['menusel', 3]] + base + to_base + [['step', 40]] + tap(*b(0x1b), 2) + [['step', 12]] + tap(*b(7), 2) + [['step', 40]], meta)
    scn('cg_base_list_menu', [['step', 2]] + [['menusel', 3]] + base + to_base + [['step', 40]] + tap(*b(0x1b), 2) + [['step', 12]] + tap(*b(0x20), 2) + [['step', 40]], {**meta, 'inGame': False, 'lanes': N.CHARS4, 'gd': {'0x1802': HAVE}})


def _def_buy_net():
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    base = [['change', 2, 4], ['step', 8]]
    meta = {'gd': {'0x1802': HAVE}, 'cutOn': [[2, 13]]}
    r4 = rects_after(base, meta, {8: 1})
    enter = tap(*r4[8][0], 2) + [['step', 30]]
    rl = rects_after(base + enter, meta, {10: 1})
    to_buy = tap(*rl[10][0], 2) + [['step', 40]]
    rb = rects_after(base + enter + to_buy, meta, {12: 1})
    YES = (173, 169)
    OK = (206, 166)
    pre = base + enter + to_buy + tap(*rb[12][0], 2) + [['step', 12]] + tap(*YES, 2) + [['step', 6]]
    # the shop's failure: Network_Error (cash server, Buy newest frame) -> SetBuyPopupState(3) -> OK -> back to the list
    scn('cb_neterror', pre + [['neterror'], ['step', 14]] + tap(*OK, 2) + [['step', 20]], meta)
    # the 30 s connection timeout of Network_checkConnTime (the native poll runs; the stamp is what NetCon leaves)
    scn('cb_timeout', pre + [['netstamp'], ['quiet', 1190], ['step', 24]] + tap(*OK, 2) + [['step', 12]], {**meta, 'connTime': True})


def _def_buy_variants():
    """The purchase page over a partly owned set (count 1 / 2) and for one part (from the per-part page): the state arms by direct calls."""
    HAVE = have_bank([(0, 1, p) for p in range(6)] + [(0, 2, 3), (0, 2, 2), (0, 3, 1), (1, 2, 4)])
    base = [['change', 2, 4], ['step', 8]]
    meta = {'gd': {'0x1802': HAVE}, 'cutOn': [[2, 13]]}
    r4 = rects_after(base, meta, {8: 1})
    enter = tap(*r4[8][0], 2) + [['step', 30]]
    rl = rects_after(base + enter, meta, {7: 1, 8: 1, 9: 1, 3: 1})
    # the list's menu keeps its selection when the per-part page (set 2 / 3) is left again
    ind = lambda comp: tap(*rl[comp][0], 2)  # noqa: E731
    to_ind = ind(8) + [['step', 40]]
    ri = rects_after(base + enter + to_ind, meta, {3: 1})
    back_to_list = tap(*ri[3][0], 2) + [['step', 30]]
    OK = (206, 166)
    YES = (173, 169)
    # count 1: set 2 (part 1 missing) -> Buy over the list
    pre1 = base + enter + to_ind + back_to_list + [['buyopen', 0x11], ['step', 40]]
    for st in (0, 2, 3):
        scn('cb1_state%d' % st, pre1 + [['buystate', st], ['step', 14]] + tap(*(YES if st == 0 else OK), 2) + [['step', 12]], meta)
    # count 2: set 3 (parts 3 and 2 missing)
    to_ind3 = ind(9) + [['step', 40]]
    pre2 = base + enter + to_ind3 + back_to_list + [['buyopen', 0x11], ['step', 40]]
    scn('cb2_state0', pre2 + [['buystate', 0], ['step', 14]] + tap(*YES, 2) + [['step', 12]], meta)
    scn('cb2_state2_twice', pre2 + [['buystate', 0], ['step', 6], ['buystate', 2], ['step', 8], ['buystate', 2], ['step', 8]] + tap(*OK, 2) + [['step', 8]], meta)
    scn('cb2_state3_idx', pre2 + [['buystate', 0], ['step', 6], ['buystate', 2], ['step', 8], ['buystate', 3], ['step', 14]] + tap(*OK, 2) + [['step', 12]], meta)
    # one part: the per-part page's unowned item twice -> Buy (cVar+8 = 0x12)
    r0 = rects_after(base + enter + to_ind, meta, {8: 9})
    pre3 = base + enter + to_ind + tap(*r0[8][6], 2) + [['step', 8]] + tap(*r0[8][6], 2) + [['step', 40]]
    for st in (0, 2, 3):
        scn('cb3_state%d' % st, pre3 + [['buystate', st], ['step', 14]] + tap(*(YES if st == 0 else OK), 2) + [['step', 12]], meta)
    scn('cb3_yes', pre3 + [['buystate', 0], ['step', 14]] + tap(*YES, 2) + [['step', 20]], meta)
    scn('cb3_back', pre3 + tap(*rects_after(pre3, meta, {3: 1})[3][0], 2) + [['step', 30]], meta)


SCENARIO_DEFS = [_def_list, _def_indiv, _def_buy, _def_base, _def_ingame, _def_buy_variants, _def_buy_net]


def make_save_guest():
    """The light native guest of the save routines (rop4_save_guest.py): the file layer is captured (UM_FileSave) / served (UM_FileRead)
    through `files` / `fin` keyed by the (format, arg) the sprintf built, encryption is the identity."""
    import rop4_save_guest as SG
    g = SG.Guest()
    gd = g.alloc(0x2000)
    fs = g.alloc(0x100)
    frame = g.alloc(0x100)
    g.w32(g.cG + 0x90, gd)
    g.w32(g.cG + 0xcc, fs)
    g.w32(g.cG + 0xc0, frame)
    g.w32(g.cG + 0xb4, g.alloc(0x100))
    last = [None]
    files = {}
    fin = {}

    def sprintk(gg):
        buf, arg = gg.reg(0), gg.reg(2)
        s_ = b''
        n = 0
        while gg.r8(arg + n):
            s_ += bytes([gg.r8(arg + n)])
            n += 1
        name = s_.decode()
        # the per-slot files (dg_o / se_h / kg_b / it_c) carry the slot in r3; the satellites (cash, costume) have no slot argument
        last[0] = (name, gg.reg(3) if name.startswith(('dg', 'se', 'kg', 'it')) else 0)
        gg.wbytes(buf, s_ + b'\0')
        return 0

    def fread(gg):
        d = fin.get(last[0])
        if d is None:
            return 0
        gg.wbytes(gg.reg(1), d)
        return 1
    g.stub('MC_knlSprintk', sprintk)
    g.stub('MX_desEncrypt', lambda gg: 0)
    g.stub('MX_desDecrypt', lambda gg: 0)
    g.stub('UtilMgr::UM_FileSave(char*, char*, unsigned short)',
           lambda gg: files.__setitem__(last[0], gg.rbytes(gg.reg(1), gg.reg(2))) or 1)
    g.stub('UtilMgr::UM_FileRead(char*, char*, unsigned short)', fread)
    g.stub('GameImpl::getAppTime()', lambda gg: 0)
    for k in list(g.dsyms):
        for pfx in ('SpriteMgr::SP_LoadSpriteRes', 'SpriteMgr::SP_FreeAll', 'GrpMgr::LoadGbmMerGer', 'GrpMgr::DestroyGbmMerGer'):
            if k.startswith(pfx):
                g.stub(k, lambda gg: 0)
    return g, gd, fs, files, fin


def gd_dgame_costume():
    """The DGame record lane of the event costume bank: FS_SaveDGameData @0x8eb30 stores gd+8..0x2b (36 B) at record +0x1559,
    FS_LoadDGameData @0x8d90c brings it back verbatim; the mode bytes gd+0x187f.. are in no record (a load leaves them as they are)."""
    g, gd, fs, files, fin = make_save_guest()
    rnd = random.Random(0xD6A3)
    out = []
    for _ in range(40):
        event = [rnd.choice([0, 1, 2, 3, 4, 5, 6, 0x7f, 0x80, 0xff]) for _ in range(36)]
        flags = [rnd.choice([0, 1, 2, 0xff]) for _ in range(9)]
        g.wbytes(gd, bytes(0x2000))
        g.wbytes(gd + 8, bytes(event))
        g.wbytes(gd + 0x187f, bytes(flags))
        files.clear()
        g.call('FileSystem::FS_SaveDGameData(signed char)', fs, 0)
        key = list(files)[0]
        rec = files[key]
        fin[key] = rec
        other = [rnd.choice([0, 1, 2, 3]) for _ in range(9)]
        g.wbytes(gd, bytes(0x2000))
        g.wbytes(gd + 0x187f, bytes(other))
        g.call('FileSystem::FS_LoadDGameData(signed char, bool)', fs, 0, 0)
        out.append({'event': event, 'recordAt': list(rec[0x1559:0x1559 + 36]), 'after': list(g.rbytes(gd + 8, 36)),
                    'flagsBefore': other, 'flagsAfter': list(g.rbytes(gd + 0x187f, 9))})
    return {'kind': 'DGameEventCostume', 'recordOffset': 0x1559, 'vectors': out}


def gd_cash_costume():
    """The satellite records: FS_SaveCashData @0x8e5e4 (0x26 bytes: gd+0x1845, gd+0x1846, the 35 unlock bytes gd+0x1802, gd+0x1847) /
    FS_LoadCashData @0x8e6c4 (no file: FS_InitCashData zero + SetBuyItem(2, 0, 1)); FS_SaveCostumeData @0x8e0c0 (the 36 equip bytes gd+0x2c) /
    FS_LoadCostumeData @0x8d3e0 (no file: FS_InitCostumeData zero)."""
    g, gd, fs, files, fin = make_save_guest()
    rnd = random.Random(0xCA5)
    cash = []
    costume = []
    for _ in range(30):
        buy = [rnd.choice([0, 1, 2, 3, 255]) for _ in range(3)]
        have = [rnd.randrange(256) for _ in range(35)]
        g.wbytes(gd, bytes(0x2000))
        g.wbytes(gd + 0x1845, bytes(buy[:2]))
        g.wbytes(gd + 0x1847, bytes([buy[2]]))
        g.wbytes(gd + 0x1802, bytes(have))
        files.clear()
        g.call('FileSystem::FS_SaveCashData()', fs)
        key = list(files)[0]
        rec = files[key]
        fin[key] = rec
        g.wbytes(gd, bytes([0x55]) * 0x2000)
        g.call('FileSystem::FS_LoadCashData()', fs)
        cash.append({'buy': buy, 'have': have, 'record': list(rec), 'afterBuy': [g.r8(gd + 0x1845), g.r8(gd + 0x1846), g.r8(gd + 0x1847)],
                     'afterHave': list(g.rbytes(gd + 0x1802, 35))})
        equip = [rnd.choice([0, 1, 2, 3, 4, 5, 6, 0x80, 0xff]) for _ in range(36)]
        g.wbytes(gd + 0x2c, bytes(equip))
        files.clear()
        g.call('FileSystem::FS_SaveCostumeData()', fs)
        key = list(files)[0]
        rec = files[key]
        fin[key] = rec
        g.wbytes(gd + 0x2c, bytes([0x55]) * 36)
        g.call('FileSystem::FS_LoadCostumeData()', fs)
        costume.append({'equip': equip, 'record': list(rec), 'after': list(g.rbytes(gd + 0x2c, 36))})
    # no file: the default installs
    fin.clear()
    g.wbytes(gd, bytes([0x55]) * 0x2000)
    g.call('FileSystem::FS_LoadCashData()', fs)
    default_cash = {'buy': [g.r8(gd + 0x1845), g.r8(gd + 0x1846), g.r8(gd + 0x1847)], 'have': list(g.rbytes(gd + 0x1802, 35))}
    g.wbytes(gd + 0x2c, bytes([0x55]) * 36)
    g.call('FileSystem::FS_LoadCostumeData()', fs)
    default_costume = list(g.rbytes(gd + 0x2c, 36))
    return {'kind': 'CashCostume', 'cash': cash, 'costume': costume, 'defaultCash': default_cash, 'defaultCostume': default_costume}


def gd_init():
    """Which GameData bytes each Init function writes (perturbation map over gd+0..0x1a00): FS_InitDGameData @0x8f8e8 (a New Game),
    FS_InitCostumeData @0x8ce88, FS_InitCashData @0x8cfe0, GameData::InitializeUseGD @0x8ff98."""
    g, gd, fs, files, fin = make_save_guest()
    size = 0x1a00
    out = {}
    for name, fn, this in (('FS_InitDGameData', 'FileSystem::FS_InitDGameData()', fs), ('FS_InitCostumeData', 'FileSystem::FS_InitCostumeData()', fs),
                           ('FS_InitCashData', 'FileSystem::FS_InitCashData()', fs), ('InitializeUseGD', 'GameData::InitializeUseGD()', gd)):
        g.wbytes(gd, bytes([0xaa]) * size)
        g.call(fn, this)
        post = g.rbytes(gd, size)
        runs = []
        for i in range(size):
            if post[i] != 0xaa:
                if runs and runs[-1][0] + runs[-1][1] == i:
                    runs[-1][1] += 1
                else:
                    runs.append([i, 1])
        out[name] = runs
    return {'kind': 'Init', 'runs': out}


GD_SETS.update({'gd-getcostume': gd_getcostume, 'gd-have': gd_havecostume, 'gd-eventcostume': gd_eventcostume, 'gd-dgame-costume': gd_dgame_costume, 'gd-cash-costume': gd_cash_costume, 'gd-init': gd_init})


def main():
    pats = sys.argv[1:] or ['*']
    os.makedirs(OUTDIR, exist_ok=True)
    for n, fn in GD_SETS.items():
        if not any(fnmatch.fnmatch(n, p) for p in pats):
            continue
        doc = in_child(fn, boot=n not in ('gd-dgame-costume', 'gd-cash-costume', 'gd-init'))
        doc['generator'] = 'tools/rop-audit/rop4-notebook-c-cpu.py'
        path = os.path.join(OUTDIR, '%s.json' % n)
        with open(path, 'w') as _f:
            json.dump(doc, _f, separators=(',', ':'))
        print(n, os.path.getsize(path), 'bytes ->', path)
    for d in SCENARIO_DEFS:
        d()
    for n in SCENARIOS:
        if not any(fnmatch.fnmatch(n, p) for p in pats):
            continue
        script, meta, setup = SCENARIOS[n]()

        def job(script=script, meta=meta, setup=setup, n=n):
            trace, o = run_script_c(script, setup, meta)
            path = os.path.join(OUTDIR, 'frames-%s.json' % n)
            with open(path, 'w') as _f:
                json.dump({'generator': 'tools/rop-audit/rop4-notebook-c-cpu.py', 'scenario': n, 'meta': meta,
                           'frameMs': o.frame_ms, 'trace': trace}, _f, separators=(',', ':'))
            return [len(trace), path, os.path.getsize(path)]
        k, path, size = in_child(job)
        print(n, k, 'entries ->', path, size, 'bytes', flush=True)


if __name__ == '__main__':
    main()
