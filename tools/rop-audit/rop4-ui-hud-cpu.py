#!/usr/bin/env python3
"""rop4-ui-hud-cpu.py - golden traces of the in-game HUD of the SHIPPED GameFrame (UI scene 0: the side bar of buttons drawn by
GameFrame::UI_DrawSubMenu @0x94b88, the state-4 system menu SetGFState(4) @0x96d00 / SelectSystemMenu @0x97128, the menu lock popup
@0x95228 / @0x950ec) from the booted game under Unicorn (tools/rop-audit/rop4_game_oracle.py: the first room of a new game, GameFrame state 3).

For every scenario the guest is restored to the booted snapshot, input is injected between frames (GameImpl::appPointer*) and the real
GameImpl::update + SDKCanvas::paint run; per frame the trace records the GameFrame state cells ([+0x99] state, [+0x9a] pressed
component, [+0xa9] lock popup), the UI component table of scene 0, the HUD draw calls (everything the frame draws AFTER the room: the
room image and the letterbox fills are not part of the HUD) and the platform requests (ChangeFrame ...).

Output: tests/fixtures/rop4-parity-ui/hud-<scenario>.json  (consumed by tests/rop4-parity-ui-hud.test.js)
Env: ROP4_FREEROAM_SNAP caches the booted snapshot; ROP4_HUD_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui')
os.makedirs(OUT, exist_ok=True)

ROOM_RECS = {'df523_0'}  # the first room's photo (scene 163); the letterbox fills before it belong to PreRender


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s8(v):
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


class Run:
    def __init__(self, game):
        self.g = game
        self.G = game.G
        self.o = game.o
        self.snap = game.snapshot()
        self.o.hook_requests()
        self.frm = game.frm

    # ------------------------------------------------------------------ cells
    def cells(self):
        G, frm = self.G, self.frm
        return {'gf': s8(G.r8(frm + 0x99)), 'press': s16(G.r16(frm + 0x9a)), 'lock': G.r8(frm + 0xa9), 'hold': G.r8(frm + 0x94),
                'quit': G.r8(frm + 0x95)}

    def comps(self):
        ui = self.o.ui_state()
        return {'scene': ui['scene'], 'comps': ui['comps']}

    def hud_ops(self):
        """The ops drawn after the room photo (HUD side bar / system menu / popups)."""
        ops = self.o.norm()
        start = 0
        for i, d in enumerate(ops):
            if d['op'] in ('region', 'region2') and d['rec'] in ROOM_RECS:
                start = i + 1
        out = []
        for d in ops[start:]:
            if d['op'] == 'fill':  # the letterbox fills of PreRender (after the room)
                continue
            out.append(d)
        return out

    def rect(self, comp, frame):
        G = self.G
        core = G.r32(G.got(0x35c))
        cx = s16(G.call('UICore::getComponentCollisionX(short, short)', core, comp, frame))
        cy = s16(G.call('UICore::getComponentCollisionY(short, short)', core, comp, frame))
        cw = s16(G.call('UICore::getComponentCollisionW(short, short)', core, comp, frame))
        ch = s16(G.call('UICore::getComponentCollisionH(short, short)', core, comp, frame))
        return cx, cy, cw, ch

    def center(self, comp, frame=0):
        x, y, w, h = self.rect(comp, frame)
        return x + (w >> 1), y + (h >> 1)

    # ------------------------------------------------------------------ driver
    def run(self, name, script, opt_slide=None, setup=None, meta=None):
        """script: ['step', n] ['press'|'drag'|'release', x, y] ['pc', 'press'|'release', comp, frame] (a pointer at a component centre)."""
        g, G, o = self.g, self.G, self.o
        g.restore(self.snap)
        o.take_reqs()
        if opt_slide is not None:
            G.w8(G.cVar + 0x1c, opt_slide)
        if setup:
            setup(self)
        trace = []
        prev = {'d': None, 'u': None, 'k': None}
        meta = dict(meta or {})
        meta['opt10'] = s8(G.r8(G.cVar + 0x1c))
        gd = G.r32(G.cGVar + 0x90)
        meta['gd'] = {str(o): G.r8(gd + o) for o in (0x1840 + 0x38, 0x1840 + 0x39, 0x1840 + 0x3a, 0x1840 + 0x3b, 0x1900 + 0x2b)}
        meta['cG'] = {'9': G.r8(G.cGVar + 9), '15': G.r8(G.cGVar + 0xf)}  # the GameImpl statics the menu arms read ([cG+9], [cG+0xf])
        cam = G.r32(G.cGVar + 0x98)
        meta['camera'] = {'x': G.r16(cam + 0xa), 'y': G.r16(cam + 0xc), 'w': G.r16(cam + 0xe), 'h': G.r16(cam + 0x10)}
        meta['bgm'] = s8(G.r8(G.cGVar + 7))  # [cG+7]: the last BGM request GameFrame::PlayGameBgMusic @0x945ec replays
        meta['item'] = -1 if not (G.call('Cursor::IsItemCursor()', G.r32(G.cGVar + 0x84)) & 0xff) else s16(G.call('Cursor::GetCursorItemIdx()', G.r32(G.cGVar + 0x84)))
        csv = G.r32(G.cGVar + 0xa8)
        row = s16(G.r16(G.cGVar + 4))
        meta['miniGate'] = s8(G.r8(G.r32(csv + 0x3c) + 12 * row))  # SelectMenu(3): the CSV 1 row byte of the current map
        meta['delivery'] = G.r8(self.frm + 0xd0)
        meta['k0'] = self.cells()
        meta['u0'] = self.comps()
        meta['rects0'] = {str(c): [self.rect(c, 0)] for c in range(0, 21)}

        def rec(ent):
            d = self.hud_ops()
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
            r = o.take_reqs()
            if r:
                ent['r'] = r
            trace.append(ent)
        def cut():  # the frame behind a ChangeFrame request is not the GameFrame HUD: the session ends there
            return bool(trace) and any(x[0] == 'ChangeFrame' for x in trace[-1].get('r', []))
        for item in script:
            if cut():
                meta['cut'] = 'ChangeFrame'
                break
            kind = item[0]
            if kind == 'step':
                for _ in range(item[1]):
                    o.step(1)
                    rec({'c': o.class_name()})
            elif kind in ('press', 'drag', 'release'):
                o.pointer(kind, item[1], item[2])
                ent = {'in': [kind, item[1], item[2]]}
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                k = self.cells()
                ent['k'] = k
                u = self.comps()
                ent['u'] = u
                prev['k'], prev['u'] = k, u
                trace.append(ent)
            elif kind == 'pc':
                x, y = self.center(item[2], item[3] if len(item) > 3 else 0)
                o.pointer(item[1], x, y)
                ent = {'in': [item[1], x, y]}
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                k = self.cells()
                ent['k'] = k
                u = self.comps()
                ent['u'] = u
                prev['k'], prev['u'] = k, u
                trace.append(ent)
            else:
                raise ValueError(kind)
        return {'name': name, 'meta': meta, 'trace': trace}


def main():
    only = set(filter(None, os.environ.get('ROP4_HUD_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    G = game.G
    S = {}

    def add(name, script, **kw):
        if only and name not in only:
            return
        S[name] = run.run(name, script, **kw)
        print(name, len(S[name]['trace']), file=sys.stderr)

    tap = lambda comp, frame=0, hold=2: [['pc', 'press', comp, frame], ['step', hold], ['pc', 'release', comp, frame]]  # noqa: E731

    add('idle', [['step', 6]])
    # the side bar buttons of state 3: comps 5..12 (4 is the delivery icon, inactive here); press -> held art, release -> SelectMenu arm
    for c in (5, 6, 7, 8, 9, 10, 11):
        add('tap_c%d' % c, tap(c) + [['step', 4]])
    # the gates of the side bar arms (SelectMenu @0x9727c): GameData cells [gd+0x1878..0x187b] (all closed in the first room), the
    # GameImpl static [cG+0xf] and the CSV 1 row byte of the map
    def open_gates(r):
        gd = G.r32(G.cGVar + 0x90)
        for o in (0x1878, 0x1879, 0x187a, 0x187b):
            G.w8(gd + o, 0)
        csv = G.r32(G.cGVar + 0xa8)
        row = s16(G.r16(G.cGVar + 4))
        G.w8(G.r32(csv + 0x3c) + 12 * row, 1)
    for c in (9, 10, 11):
        add('tap_c%d_open' % c, tap(c) + [['step', 4]], setup=open_gates)
    add('tap_c11_clamp', tap(11) + [['step', 4]], setup=lambda r: (open_gates(r), G.w8(G.r32(G.cGVar + 0x90) + 0x1900 + 0x2b, 0x1d)))
    add('tap_c8_cglock', tap(8) + [['step', 4]], setup=lambda r: G.w8(G.cGVar + 0xf, 1))
    add('tap_c12_cglock', tap(12) + [['step', 4]], setup=lambda r: G.w8(G.cGVar + 0xf, 1))
    add('press_drag_off', [['pc', 'press', 9, 0], ['step', 2], ['drag', 5, 5], ['step', 2], ['release', 5, 5], ['step', 3]])
    add('press_drag2_off', [['pc', 'press', 9, 0], ['step', 2], ['drag', 5, 5], ['step', 2], ['drag', 6, 6], ['step', 2], ['release', 6, 6], ['step', 3]])
    add('press_hold', [['pc', 'press', 10, 0], ['step', 12], ['pc', 'release', 10, 0], ['step', 3]])
    # comp 12 (`01_m_menu`) -> SelectMenu(6, 1) -> StopSound + AllTimerPause + SetGFState(4): the system menu
    menu = tap(12) + [['step', 60]]
    add('sys_open_slide', menu, opt_slide=1)
    add('sys_open_noslide', menu, opt_slide=0)
    # a row needs TWO taps (GameFrame::onPressedComponent @0x94628: the first press moves the Menu cursor and shows the row's art
    # 3 + row, the press on the cursor row shows 7 + row; onReleasedComponent @0x97560 runs SelectSystemMenu only past action 6)
    for row in range(4):
        add('sys_row%d' % row, menu + tap(13, row) + [['step', 6]] + tap(13, row) + [['step', 8]], opt_slide=1)
    add('sys_row_once', menu + tap(13, 1) + [['step', 8]], opt_slide=1)
    add('sys_row_switch', menu + tap(13, 1) + [['step', 4]] + tap(13, 3) + [['step', 4]] + tap(13, 3) + [['step', 8]], opt_slide=1)
    add('sys_row0_noslide', menu + tap(13, 0) + [['step', 6]] + tap(13, 0) + [['step', 8]], opt_slide=0)
    add('sys_press_hold', menu + [['pc', 'press', 13, 2], ['step', 10], ['pc', 'release', 13, 2], ['step', 6]], opt_slide=1)
    add('sys_press_drag', menu + [['pc', 'press', 13, 1], ['step', 2], ['drag', 3, 3], ['step', 2], ['release', 3, 3], ['step', 4]], opt_slide=1)
    add('sys_press_drag2', menu + [['pc', 'press', 13, 1], ['step', 2], ['drag', 3, 3], ['step', 2], ['drag', 4, 4], ['step', 2], ['release', 4, 4], ['step', 4]], opt_slide=1)
    add('sys_back_drag2', menu + [['pc', 'press', 17, 0], ['step', 2], ['drag', 3, 3], ['step', 2], ['drag', 4, 4], ['step', 2], ['release', 4, 4], ['step', 4]], opt_slide=1)
    add('sys_back_slide', menu + tap(17) + [['step', 60]], opt_slide=1)
    add('sys_back_noslide', menu + tap(17) + [['step', 8]], opt_slide=0)
    add('sys_back_early', tap(12) + [['step', 3]] + tap(17) + [['step', 60]], opt_slide=1)
    # the Save row with the save gate closed ([gd+0x1840+0x3b] != 0): SetMenuLockPop(true), the next release dismisses
    lock = lambda r: G.w8(G.r32(G.cGVar + 0x90) + 0x1840 + 0x3b, 1)  # noqa: E731
    add('sys_row0_locked', menu + tap(13, 0) + [['step', 6]] + tap(13, 0) + [['step', 20], ['press', 200, 120], ['step', 2], ['release', 200, 120], ['step', 8]], opt_slide=1, setup=lock)
    add('sys_row0_locked_auto', menu + tap(13, 0) + [['step', 6]] + tap(13, 0) + [['step', 50]], opt_slide=1, setup=lock)
    return S


if __name__ == '__main__':
    out = main()
    for name, doc in out.items():
        with open(os.path.join(OUT, 'hud-%s.json' % name), 'w') as f:
            json.dump(doc, f, separators=(',', ':'))
