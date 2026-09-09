#!/usr/bin/env python3
"""rop4-inventory-cpu.py - golden traces of the in-game INVENTORY frame (frame id 3, UI scene 3, class Inventory @0xa1090-0xa3a30
over the Item bag @0xa3aac-0xa45a4 and the EvtPopup item-get notice @0x7e904-0x7ec40) of the SHIPPED game under Unicorn
(tools/rop-audit/rop4_game_oracle.py: the first room of a new game, GameFrame state 3).

For every scenario the guest is restored to the booted snapshot, the bag / the cursor / the pass-character bank are armed, the frame
is opened with the request GameFrame::SelectMenu(1) makes (GameImpl::ChangeFrame(2, 3) @0x97204-era arm) and input is injected between
native frames (GameImpl::appPointer*); the real GameImpl::update + SDKCanvas::paint run.  Per frame the trace records the Inventory
cells ([+0x79..+0xa0]), the three Menu objects ([+0x88] the bag, [+0x8c] the merge partner, [+0x90] the pass characters), the UI
component table of scene 3, the full draw list (the frame owns the screen: PreRender clears it black), the platform / GameData
requests it makes (PlaySound, ChangeFrame, Cursor / timer / mission calls) and the seam state it changes (Item bag + temp cells, Cursor
cells, the GameData use cells, [cG+0xe], the EvtPopup cells).

Output: tests/fixtures/rop4-parity-inventory/inv-<scenario>.json + tables.json (the CSV tables the Item object reads: item rows,
merge rows, disassemble rows).  Consumed by tests/rop4-parity-inventory.test.js.
Env: ROP4_FREEROAM_SNAP caches the booted snapshot; ROP4_INV_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory')
os.makedirs(OUT, exist_ok=True)

s16, s8 = GO.s16, None


def s8(v):  # noqa: F811
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


# native calls whose arguments are logged as requests (the JS seam logs the same entries)
CALL_LOG = {
    'Cursor::SetShow(bool)': ('CursorSetShow', 1, 'b'),
    'GameData::TimerPause(bool)': ('TimerPause', 1, 'b'),
    'GameData::InsTimerPause(bool)': ('InsTimerPause', 1, 'b'),
    'GameData::PausePlayTime(bool)': ('PausePlayTime', 1, 'b'),
    'Cursor::ChangeItem(short, short)': ('CursorChangeItem', 2, 'ss'),
    'Cursor::ChangeHandCursor()': ('ChangeHandCursor', 0, ''),
    'GameData::InitUseData()': ('InitUseData', 0, ''),
    'GameData::SetUseChar(signed char)': ('SetUseChar', 1, 'c'),
    'EvtPopup::CloseEvtPopup()': ('CloseEvtPopup', 0, ''),
    'EvtPopup::SetEvtPopup(signed char, signed char, short)': ('SetEvtPopup', 3, 'ccs'),
    'EventMgr::CheckEventValue(signed char, short)': ('CheckEventValue', 2, 'cs'),
}


class Run:
    def __init__(self, game):
        self.g = game
        self.G = game.G
        self.o = game.o
        self.snap = game.snapshot()
        self.o.hook_requests(extra={k: v for k, v in self.o.OPTION_REQ_FUNCS.items() if k == 'GameFrame::PlayGameBgMusic()'})
        self.o.enable_game_requests()
        self.hook_calls()
        self.frm = game.frm
        self.item = self.G.r32(self.G.cGVar + 0xb8)
        self.cur = self.G.r32(self.G.cGVar + 0x84)
        self.evt = self.G.r32(self.G.cGVar + 0x8c)
        self.check_event = 0  # what EventMgr::CheckEventValue returns (the scene's event 2: scripted by the scenario)

    # ------------------------------------------------------------------ call log
    def hook_calls(self):
        G, o = self.G, self.o
        sg16 = lambda v: (v & 0xffff) - 0x10000 if (v & 0xffff) >= 0x8000 else v & 0xffff  # noqa: E731
        sg8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731

        def mk(tag, n, kinds):
            def fn(mu):
                a = []
                for i, k in enumerate(kinds):
                    r = G.reg(1 + i)
                    a.append(sg16(r) if k == 's' else sg8(r) if k in 'cb' else r)
                o.reqs.append([tag] + a)
            return fn
        for name, (tag, n, kinds) in CALL_LOG.items():
            if name in G.dsyms:
                o._entry(name, mk(tag, n, kinds))
        # EventMgr::CheckEventValue is answered by the scenario (Interpreter::CheckEvent(2) reads the scene script): the call is replaced
        G.stub('EventMgr::CheckEventValue(signed char, short)', lambda mu: G.ret(self.check_event))

    # ------------------------------------------------------------------ cells
    def cells(self):
        G, f = self.G, self.frm
        # the Inventory frame object is [cG+0xc4]
        inv = G.r32(G.cGVar + 0xc4)
        if not inv:
            return None
        out = {
            'st': s8(G.r8(inv + 0x7a)), 'anim': G.r8(inv + 0x79), 'sel': G.r8(inv + 0x7b), 'msel': G.r8(inv + 0x7c),
            'c7e': s16(G.r16(inv + 0x7e)), 'c80': s16(G.r16(inv + 0x80)), 'c82': s16(G.r16(inv + 0x82)), 'c84': s16(G.r16(inv + 0x84)),
            'nch': s8(G.r8(inv + 0x86)), 'mod': G.r8(inv + 0x87), 'press': s16(G.r16(inv + 0xa0)),
            'img': 1 if G.r32(inv + 0x9c) else 0,
        }
        for nm, off in (('m0', 0x88), ('m1', 0x8c), ('m2', 0x90)):
            p = G.r32(inv + off)
            out[nm] = [s16(G.r16(p + 2 * i)) for i in range(11)] if p else None
        for nm, off in (('s0', 0x94), ('s1', 0x98)):
            p = G.r32(inv + off)
            out[nm] = self.o.sdk_string_raw(p) if p else None
        return out

    def seam(self):
        G = self.G
        item, cur, gd, evt = self.item, self.cur, self.g.gd, self.evt
        return {
            'bag': [s16(G.r16(item + 0x2e + 2 * i)) for i in range(16)],
            'temp': [s16(G.r16(item + 2 * i)) for i in range(0x15)],
            'it28': s8(G.r8(item + 0x28)), 'it2a': s16(G.r16(item + 0x2a)), 'it2c': s8(G.r8(item + 0x2c)),
            'cur': [s8(G.r8(cur + 0x14)), s16(G.r16(cur + 0x18)), s16(G.r16(cur + 0x1a)), G.r8(cur + 0x24)],
            'gd': [s16(G.r16(gd + 0x1852)), s8(G.r8(gd + 0x1855)), s8(G.r8(gd))],
            'cg': G.r8(G.cGVar + 0xe),
            'evt': [s16(G.r16(evt + 0x12)), s16(G.r16(evt + 0x14)), s8(G.r8(evt + 0x16)), s8(G.r8(evt + 0x17)), s16(G.r16(evt + 0x18)),
                    1 if G.r32(evt + 0x20) else 0],
        }

    def comps(self):
        ui = self.o.ui_state()
        if ui is None:
            return None
        return {'scene': ui['scene'], 'comps': ui['comps']}

    def rect(self, comp, frame=0):
        G = self.G
        core = G.r32(G.got(0x35c))
        return tuple(s16(G.call('UICore::getComponentCollision%s(short, short)' % n, core, comp, frame)) for n in 'XYWH')

    def center(self, comp, frame=0):
        x, y, w, h = self.rect(comp, frame)
        return x + (w >> 1), y + (h >> 1)

    # ------------------------------------------------------------------ arming
    def arm(self, bag=(), cursor=None, use=None, passchars=(), hero=None, opt_slide=None, check_event=0, extra=None, patch=None):
        """bag: item ids (padded with -1); cursor: (type, item, slot); use: (useItem, useChar); passchars: char ids whose pass switch
        (gd+5, 2 bits MSB first) is 1."""
        G = self.G
        item, cur, gd = self.item, self.cur, self.g.gd
        for i in range(16):
            G.w16(item + 0x2e + 2 * i, (bag[i] if i < len(bag) else -1) & 0xffff)
        if cursor is not None:
            G.w8(cur + 0x14, cursor[0] & 0xff)
            G.w16(cur + 0x18, cursor[1] & 0xffff)
            G.w16(cur + 0x1a, cursor[2] & 0xffff)
        if use is not None:
            G.w16(gd + 0x1852, use[0] & 0xffff)
            G.w8(gd + 0x1855, use[1] & 0xff)
        if hero is not None:
            G.w8(gd, hero)
            G.w8(gd + 0x1855, hero)
        for c in passchars:
            G.w8(gd + 5 + (c >> 2), G.r8(gd + 5 + (c >> 2)) | (1 << (2 * (3 - (c & 3)))))
        if opt_slide is not None:
            G.w8(G.cVar + 0x1c, opt_slide)
        self.check_event = check_event
        if patch:  # CSV rows rewritten in the guest (the shipped tables have no 3-output disassembly): {'dis': {row: [3 s16]}}
            csv = G.r32(G.cGVar + 0xa8)
            for row, vals in patch.get('dis', {}).items():
                for k, v in enumerate(vals):
                    G.w16(G.r32(csv + 0x2c) + 6 * int(row) + 2 * k, v & 0xffff)
        if extra:
            extra(self)

    # ------------------------------------------------------------------ driver
    def run(self, name, script, arm=None, meta=None):
        """script items: ['step', n] | ['press'|'drag'|'release', x, y] | ['pc', kind, comp, frame] | ['ev', v] (CheckEventValue answer)."""
        g, G, o = self.g, self.G, self.o
        g.restore(self.snap)
        o.take_reqs()
        self.check_event = 0
        self.arm(**(arm or {}))
        meta = dict(meta or {})
        meta['opt10'] = s8(G.r8(G.cVar + 0x1c))
        meta['bag0'] = self.seam()['bag']
        meta['seam0'] = self.seam()
        meta['arm'] = {k: v for k, v in (arm or {}).items() if k != 'extra'}
        gd = g.gd
        meta['gd'] = {'hero': s8(G.r8(gd)), 'pass': [G.r8(gd + 5 + i) for i in range(3)]}
        meta['bgm'] = s8(G.r8(G.cGVar + 7))
        cam = G.r32(G.cGVar + 0x98)
        meta['camera'] = {'x': G.r16(cam + 0xa), 'y': G.r16(cam + 0xc), 'w': G.r16(cam + 0xe), 'h': G.r16(cam + 0x10)}
        meta['view'] = {'y': GO.s32(G.r32(self.frm + 0x80)), 'w': GO.s32(G.r32(self.frm + 0x8c))}
        o.change_frame(2, 3)  # GameFrame::SelectMenu(1): ChangeFrame(2, 3) (the request the side bar button makes)
        o.take_reqs()  # (not part of the trace: the page opens the frame the same way)
        trace = []
        prev = {'d': None, 'u': None, 'k': None, 's': None}

        def rec(ent):
            d = o.norm()
            if d != prev['d']:
                ent['d'] = d
                prev['d'] = d
            u = self.comps()
            if u != prev['u']:
                ent['u'] = u
                prev['u'] = u
            k = self.cells()
            if k != prev['k']:
                ent['k'] = k
                prev['k'] = k
            s = self.seam()
            if s != prev['s']:
                ent['s'] = s
                prev['s'] = s
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)

        def cut():
            return bool(trace) and any(x[0] == 'ChangeFrame' for x in trace[-1].get('r', []))

        def after_input(ent):
            r = o.take_reqs()
            if r:
                ent['r'] = r
            k = self.cells()
            ent['k'] = k
            prev['k'] = k
            u = self.comps()
            ent['u'] = u
            prev['u'] = u
            s = self.seam()
            ent['s'] = s
            prev['s'] = s
            trace.append(ent)

        for item in script:
            if cut():
                meta['cut'] = 'ChangeFrame'
                break
            kind = item[0]
            if kind == 'step':
                for _ in range(item[1]):
                    o.step(1)
                    rec({'c': o.class_name()})
                    if cut():
                        break
            elif kind in ('press', 'drag', 'release'):
                o.pointer(kind, item[1], item[2])
                after_input({'in': [kind, item[1], item[2]]})
            elif kind == 'pc':
                x, y = self.center(item[2], item[3] if len(item) > 3 else 0)
                o.pointer(item[1], x, y)
                after_input({'in': [item[1], x, y]})
            elif kind == 'ev':
                self.check_event = item[1]
                trace.append({'ev': item[1]})
            elif kind == 'call':  # Inventory::Pause / Resume (SDKMIDlet pause / resume)
                G.call('Inventory::%s()' % item[1].capitalize(), G.r32(G.cGVar + 0xc4))
                after_input({'call': item[1]})
            elif kind == 'key':
                o.key(item[1], item[2])
                after_input({'key': [item[1], item[2]]})
            else:
                raise ValueError(kind)
        meta['end'] = self.seam()
        if cut():  # ReturnFrame lands on the GameFrame: the item cursor buttons CloseInven left on its components
            o.step(2)
            u = self.comps()
            meta['after'] = {'cls': o.class_name(), 'scene': u['scene'] if u else None, 'hud': {str(c): u['comps'][c] for c in (6, 14)} if u else None,
                             'seam': self.seam()}
        return {'name': name, 'meta': meta, 'trace': trace}


def dump_tables(G):
    csv = G.r32(G.cGVar + 0xa8)
    it = G.r32(csv + 0x24)
    items = []
    for i in range(182):
        row = it + 16 * i
        nm, ds = G.r32(row + 8), G.r32(row + 12)
        items.append({'mix': [s8(G.r8(row + k)) for k in range(4)], 'type': s8(G.r8(row + 4)), 'name': G.cstr(nm).hex() if nm else None,
                      'desc': G.cstr(ds).hex() if ds else None})
    mg = G.r32(csv + 0x28)
    merge = [[s16(G.r16(mg + 8 * i + 2 * k)) for k in range(4)] for i in range(38)]
    dg = G.r32(csv + 0x2c)
    dis = [[s16(G.r16(dg + 6 * i + 2 * k)) for k in range(3)] for i in range(17)]
    return {'items': items, 'merge': merge, 'dis': dis}


def main():
    only = set(filter(None, os.environ.get('ROP4_INV_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    G = game.G
    with open(os.path.join(OUT, 'tables.json'), 'w') as f:
        json.dump(dump_tables(G), f, separators=(',', ':'))
    S = {}

    def add(name, script, **arm):
        if only and name not in only:
            return
        S[name] = run.run(name, script, arm=arm)
        print(name, len(S[name]['trace']), file=sys.stderr)

    tap = lambda comp, frame=0, hold=2: [['pc', 'press', comp, frame], ['step', hold], ['pc', 'release', comp, frame]]  # noqa: E731
    # item ids used below: 1 / 2 merge into 4 (recipe 0), 6 / 8 -> 139, 6 / 9 -> 10; item 5 disassembles into 6 + 7 (disassemble row 0)
    BAG10 = [1, 2, 6, 8, 10, 11, 12, 13, 14, 15]
    ST = [['step', 60]]
    OPEN_STEPS = ST
    add('open_empty', [['step', 40]], bag=[])
    add('open_one', [['step', 40]], bag=[5])
    add('open_noslide', [['step', 40]], bag=BAG10, opt_slide=0)
    add('open_slide', [['step', 40]], bag=BAG10, opt_slide=1)
    add('open_full', [['step', 40]], bag=list(range(1, 17)))
    add('open_eight', [['step', 40]], bag=[1, 2, 6, 8, 10, 11, 12, 13])
    add('open_held', [['step', 40]], bag=BAG10, cursor=(1, 6, 2), use=(6, 1))
    add('open_held_far', [['step', 40]], bag=BAG10, cursor=(1, 14, 8), use=(14, 1))
    # ---- the list: taps on the eight cells (the first tap picks, the second takes), paging, the close arms
    for slide in (1, 0):
        sfx = '' if slide else '_noslide'
        add('cell_pick' + sfx, ST + tap(2, 0) + [['step', 6]] + tap(2, 3) + [['step', 6]] + tap(2, 7) + [['step', 6]], bag=BAG10, opt_slide=slide)
        add('cell_take' + sfx, ST + tap(2, 2) + [['step', 8]] + tap(2, 2) + [['step', 80]], bag=BAG10, opt_slide=slide)
        add('cell_empty' + sfx, ST + tap(2, 7) + [['step', 6]] + tap(2, 6) + [['step', 6]], bag=[1, 2, 6], opt_slide=slide)
        add('page_next' + sfx, ST + tap(26) + [['step', 6]] + tap(26) + [['step', 6]] + tap(26) + [['step', 6]], bag=BAG10, opt_slide=slide)
        add('page_prev' + sfx, ST + tap(27) + [['step', 6]] + tap(27) + [['step', 6]] + tap(27) + [['step', 6]], bag=list(range(20, 36)), opt_slide=slide)
        add('page_pick' + sfx, ST + tap(26) + [['step', 6]] + tap(2, 1) + [['step', 6]] + tap(2, 1) + [['step', 80]], bag=BAG10, opt_slide=slide)
        add('close_x' + sfx, ST + tap(25) + [['step', 80]], bag=BAG10, opt_slide=slide)
        add('close_cancel' + sfx, ST + tap(28) + [['step', 80]], bag=BAG10, opt_slide=slide)
        add('close_tab14' + sfx, ST + tap(14) + [['step', 80]], bag=BAG10, opt_slide=slide)
    add('early_tap', [['step', 3]] + tap(2, 0) + [['step', 6]] + tap(25) + [['step', 80]], bag=BAG10, opt_slide=1)
    add('early_tap_noslide', [['step', 1]] + tap(2, 0) + [['step', 6]] + tap(25) + [['step', 80]], bag=BAG10, opt_slide=0)
    add('press_drag_off', ST + [['pc', 'press', 2, 1], ['step', 2], ['drag', 5, 5], ['step', 2], ['release', 5, 5], ['step', 3]] + [['pc', 'press', 2, 1], ['step', 2], ['drag', 5, 5], ['step', 2], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3]], bag=BAG10)
    add('press_btn_hold', ST + tap(2, 0) + [['step', 4], ['pc', 'press', 1, 1], ['step', 12], ['pc', 'release', 1, 1], ['step', 12]], bag=BAG10)
    add('press_btn_nosel', ST + [['pc', 'press', 1, 0], ['step', 4], ['pc', 'release', 1, 0], ['step', 12]] + tap(1, 2) + [['step', 8]], bag=BAG10)
    add('keys', ST + [['key', 'press', 0x10], ['step', 2], ['key', 'release', 0x10], ['key', 'press', 0x80000], ['step', 2], ['key', 'release', 0x80000], ['step', 4]], bag=BAG10)
    add('pause_resume', ST + [['call', 'pause'], ['step', 2], ['call', 'resume'], ['step', 2]], bag=BAG10)
    # ---- the held item: the close button re-arms the item cursor, the cancel tab drops it only after the bag changed
    add('held_close_x', ST + tap(25) + [['step', 80]], bag=BAG10, cursor=(1, 6, 2), use=(6, 1))
    add('held_close_x_other', ST + tap(2, 4) + [['step', 8]] + tap(25) + [['step', 80]], bag=BAG10, cursor=(1, 6, 2), use=(6, 1))
    add('held_cancel', ST + tap(28) + [['step', 80]], bag=BAG10, cursor=(1, 6, 2), use=(6, 1))
    add('held_take_other', ST + tap(2, 4) + [['step', 8]] + tap(2, 4) + [['step', 80]], bag=BAG10, cursor=(1, 6, 2), use=(6, 1))
    # ---- disassemble (item 5 -> 6 + 7; 63 -> 65 + 66; 142 -> 56), refusals, the notices
    add('dis_ok', ST + tap(2, 2) + [['step', 8]] + tap(1, 0) + [['step', 12]] + tap(2, 0, 3) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 20]], bag=[1, 2, 5, 8])
    add('dis_single', ST + tap(2, 1) + [['step', 8]] + tap(1, 0) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 142, 8])
    add('dis_full_bag', ST + tap(2, 0) + [['step', 8]] + tap(1, 0) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 20]], bag=[5] + list(range(20, 35)))
    add('dis_refuse', ST + tap(2, 0) + [['step', 8]] + tap(1, 0) + [['step', 30]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 5])
    add('dis_three', ST + tap(2, 2) + [['step', 8]] + tap(1, 0) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 3 + [['step', 20]], bag=[1, 2, 5, 8], patch={'dis': {0: [6, 7, 9]}})
    add('dis_event', ST + tap(2, 2) + [['step', 8]] + tap(1, 0) + [['step', 12], ['ev', 1]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 80]], bag=[1, 2, 5, 8])
    add('dis_noslide', ST + tap(2, 2) + [['step', 8]] + tap(1, 0) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 20]], bag=[1, 2, 5, 8], opt_slide=0)
    # ---- merge (1 + 2 -> 4; 13 + 15 -> 17 + 15; 6 + 8 -> 139): partner pick, success, refusals
    MERGE = lambda a, b: tap(2, a) + [['step', 8]] + tap(1, 1) + [['step', 12]] + tap(2, b) + [['step', 8]]  # noqa: E731
    add('merge_ok', ST + MERGE(0, 1) + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] + [['step', 20]], bag=[1, 2, 6, 8])
    add('merge_ok_dbl', ST + MERGE(0, 1) + tap(2, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 6, 8])
    add('merge_ok_rev', ST + MERGE(3, 2) + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 6, 8])
    add('merge_two', ST + MERGE(0, 1) + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 20]], bag=[13, 15, 6, 8])
    add('merge_fail', ST + MERGE(0, 2) + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 6, 8])
    add('merge_same', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12]] + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 6, 8])
    add('merge_same_cell', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12]] + tap(2, 0) + [['step', 12]], bag=[1, 2, 6, 8])
    add('merge_cancel', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12]] + tap(28) + [['step', 20]], bag=[1, 2, 6, 8])
    add('merge_one_item', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1])
    add('merge_paging', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12]] + tap(26) + [['step', 6]] + tap(2, 1) + [['step', 8]] + tap(26) + [['step', 6]] + tap(27) + [['step', 6]] + tap(27) + [['step', 6]] + tap(1, 1) + [['step', 20]], bag=[1] + list(range(20, 29)) + [2])
    add('merge_event', ST + MERGE(0, 1) + tap(1, 1) + [['step', 12], ['ev', 1]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 80]], bag=[1, 2, 6, 8])
    add('merge_press_hold', ST + tap(2, 0) + [['step', 8]] + tap(1, 1) + [['step', 12], ['pc', 'press', 1, 1], ['step', 12], ['pc', 'release', 1, 1], ['step', 12]], bag=[1, 2, 6, 8])
    # ---- pass to a character
    add('pass_none', ST + tap(2, 0) + [['step', 8]] + tap(1, 2) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]], bag=[1, 2, 6, 8])
    add('pass_one', ST + tap(2, 0) + [['step', 8]] + tap(1, 2) + [['step', 12]] + tap(3) + [['step', 80]], bag=[1, 2, 6, 8], passchars=[3])
    add('pass_three', ST + tap(2, 1) + [['step', 8]] + tap(1, 2) + [['step', 12]] + tap(5) + [['step', 8]] + tap(5) + [['step', 8]] + tap(6) + [['step', 8]] + tap(6) + [['step', 8]] + tap(6) + [['step', 8]] + tap(3) + [['step', 80]], bag=[1, 2, 6, 8], passchars=[2, 3, 5])
    add('pass_cancel', ST + tap(2, 0) + [['step', 8]] + tap(1, 2) + [['step', 12]] + tap(28) + [['step', 20]], bag=[1, 2, 6, 8], passchars=[2, 3])
    add('pass_noslide', ST + tap(2, 0) + [['step', 8]] + tap(1, 2) + [['step', 12]] + tap(5) + [['step', 8]] + tap(3) + [['step', 80]], bag=[1, 2, 6, 8], passchars=[2, 3], opt_slide=0)
    add('merge_then_close', ST + MERGE(0, 1) + tap(1, 1) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 30]] + tap(25) + [['step', 80]], bag=[1, 2, 6, 8], cursor=(1, 6, 2), use=(6, 1))
    add('dis_then_cancel', ST + tap(2, 2) + [['step', 8]] + tap(1, 0) + [['step', 12]] + [['press', 200, 140], ['step', 2], ['release', 200, 140], ['step', 20]] * 2 + [['step', 20]] + tap(28) + [['step', 80]], bag=[1, 2, 5, 8], cursor=(1, 6, 2), use=(6, 1))
    return S


if __name__ == '__main__':
    out = main()
    for name, doc in out.items():
        with open(os.path.join(OUT, 'inv-%s.json' % name), 'w') as f:
            json.dump(doc, f, separators=(',', ':'))
