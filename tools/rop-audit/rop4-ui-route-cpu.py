#!/usr/bin/env python3
"""rop4-ui-route-cpu.py - golden traces of the route select (script op 41 = 0x29: EventMgr::LoadRouteSelect @0x87774, ChangeSelRouteSel @0x82c24,
LoadRouteChr @0x82ae0, DrawPreRouteSelect @0x82680, DrawPostRouteSelect @0x820a4, KeyRouteSel @0x82dd4 / KeyPressRouteSel @0x82d60,
FreeRouteSelect @0x81b4c, the TALK-scene touch arm of EventMgr::onReleasedComponent @0x86644) from the SHIPPED EventMgr under Unicorn
(tools/rop-audit/rop4_game_oracle.py: the first room of a new game, GameFrame state 2 as every script op leaves it).

The op is run through EventMgr::onFunction(0x29) with a hand-fed operand (Interpreter::Token::getNextByte stubbed: the route id), frames are
stepped with the real GameImpl::update + SDKCanvas::paint, key / touch input is injected between frames like the platform layer does. Per frame
the trace records the draw calls (delta against the previous frame), the EventMgr route cells, the UI component table, the platform requests
(PlaySound ...) and the event dispatches (EventMgr::CheckAndDoEvent(-1, dst), stubbed to a HIT so FreeRouteSelect runs).

Output: tests/fixtures/rop4-parity-ui/route-<scenario>.json  (consumed by tests/rop4-parity-ui-route.test.js)
Env: ROP4_FREEROAM_SNAP caches the booted snapshot; ROP4_ROUTE_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui')
os.makedirs(OUT, exist_ok=True)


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
        self.feed = []
        G = self.G
        G.stub('Interpreter::Token::getNextByte()', lambda mu: G.ret(self.feed.pop(0) if self.feed else 0))
        self.events = []

        def hit(mu):  # EventMgr::CheckAndDoEvent(this, s8 who, s16 event): the dispatch is the VM's; a HIT lets TickEvent free the route select
            self.events.append([s8(G.reg(1)), s16(G.reg(2))])
            G.ret(1)
        G.stub('EventMgr::CheckAndDoEvent(signed char, short)', hit)

    def cells(self):
        G, em = self.G, self.g.em
        menu = G.r32(em + 0x270)
        return {
            'op': s16(G.r16(em + 0xc8)), 'st': G.r8(em + 0x1d8), 'rid': G.r8(em + 0x26c), 'n': G.r8(em + 0x26d),
            'x': [s16(G.r16(em + 0x274 + 2 * i)) for i in range(3)],
            'a8': G.r8(em + 0x2c8), 'a9': G.r8(em + 0x2c9), 'aa': G.r8(em + 0x2ca), 'ab': G.r8(em + 0x2cb), 'ac': G.r8(em + 0x2cc), 'ad': G.r8(em + 0x2cd),
            'f1': G.r8(em + 0x1d0), 'img': 1 if G.r32(em + 0x27c) else 0, 'tail': G.r8(em + 0x2c0), 'f21c': G.r8(em + 0x21c),
            'cur': s16(G.r16(menu)) if menu else None, 'max': s16(G.r16(menu + 2)) if menu else None,
            'scene': s16(G.call('BaseFrame::UI_GetSceneIndex()', self.g.frm)), 'gf': s8(G.r8(self.g.frm + 0x99)),
        }

    def cstr(self, p):
        out = bytearray()
        while p:
            c = self.G.r8(p)
            if c == 0 or len(out) > 80:
                break
            out.append(c)
            p += 1
        return out.hex()

    def tables(self, rid):
        """The CSV rows the open route reads (CSVData::Set_RouteSel @0x4e220 stores them field-major: [chars x3][hours x3][minutes x3][img x3][room x3][dst x3]),
        in the catalog's entry order (6 values per entry), the room / character names they name, and the costume reads of the characters."""
        G = self.G
        csv = G.r32(G.cGVar + 0xa8)
        tab = G.r32(csv + 0x48) + rid * 0x12
        b = [s8(G.r8(tab + i)) for i in range(18)]
        raw = [b[f * 3 + k] for k in range(3) for f in range(6)]
        rooms, chars, costume = {}, {}, {}
        rbase, cbase = G.r32(csv + 0x3c), G.r32(csv + 0x1c)
        gd = G.r32(G.cGVar + 0x90)
        for k in range(3):
            c, room = raw[6 * k], raw[6 * k + 4]
            if c == -1:
                continue
            rooms[str(room)] = {'ep': G.r8(rbase + 0xc * room), 'name': self.cstr(G.r32(rbase + 0xc * room + 4))}
            chars[str(c)] = self.cstr(G.r32(cbase + 0x18 * c + 0xc))
            costume[str(c)] = [s8(G.call('GameData::GetCostume(bool, signed char, signed char)', gd, 1, c, p)) for p in range(4)]
        return {'raw': raw, 'rooms': rooms, 'chars': chars, 'costume': costume, 'charSet': G.r8(G.cGVar + 0x16)}

    def comps(self):
        ui = self.o.ui_state()
        return None if ui is None else {'scene': ui['scene'], 'comps': ui['comps']}

    def rect(self, comp, j=0):
        G, g = self.G, self.g
        interp = G.r32(g.frm + 4)
        return [s16(G.call('UIInterpreter::Event_GetComponentCollision%s(short, short)' % n, interp, comp, j)) for n in 'XYWH']

    def run(self, name, rid, script, meta=None):
        g, G, o = self.g, self.G, self.o
        g.restore(self.snap)
        o.take_reqs()
        self.events = []
        em, frm = g.em, g.frm
        G.call('GameFrame::SetGFState(signed char)', frm, 2)
        self.feed[:] = [rid]
        G.call('EventMgr::onFunction(short, Interpreter::Token*)', em, 0x29, 0x1234)
        meta = dict(meta or {})
        meta['rid'] = rid
        meta.update(self.tables(rid))
        meta['setup'] = self.cells()
        meta['u0'] = self.comps()
        rects = {}
        for c in (0x14, 0x15, 0x16, 0x17):
            try:
                rects[str(c)] = [self.rect(c, j) for j in range(3)]
            except Exception:  # noqa: BLE001
                pass
        meta['rects'] = rects
        meta['view'] = {k: s16(G.r16(G.r32(G.cGVar + 0x98) + off)) for k, off in (('x', 2), ('y', 4), ('w', 6), ('h', 8))}
        trace = []
        prev = {'d': None, 'u': None, 'k': None}

        def layer(ops):
            """The frame's draws without the room frame's own letterbox fills (the dialogue / select parity tests drop the same ones: the
            black clear + the background picture are the route's)."""
            return [d for d in ops if not (d['op'] == 'fill' and (d['x'], d['y'], d['w'], d['h']) in ((0, 0, 18, 240), (342, 0, 20, 240), (360, 0, 40, 240), (18, 0, 324, 240)))]

        def rec(ent):
            d = layer(o.norm())
            if d != prev['d']:
                ent['d'] = d
                prev['d'] = d
            u = self.comps()
            if u is not None and u != prev['u']:
                ent['u'] = u
                prev['u'] = u
            k = self.cells()
            if k != prev['k']:
                ent['k'] = k
                prev['k'] = k
            r = o.take_reqs()
            if r:
                ent['r'] = r
            if self.events:
                ent['ev'] = self.events[:]
                self.events.clear()
            trace.append(ent)

        for item in script:
            kind = item[0]
            if kind == 'step':
                for _ in range(item[1]):
                    o.step(1)
                    rec({})
            elif kind == 'key':
                o.key(item[1], item[2])
                ent = {'key': [item[1], item[2]]}
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                ent['k'] = self.cells()
                prev['k'] = ent['k']
                trace.append(ent)
            elif kind in ('press', 'drag', 'release'):
                o.pointer(kind, item[1], item[2])
                ent = {'in': [kind, item[1], item[2]], 'k': self.cells()}
                prev['k'] = ent['k']
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                trace.append(ent)
            elif kind == 'pc':
                x, y, w, h = self.rect(item[2], item[3] if len(item) > 3 else 0)
                px, py = x + (w >> 1), y + (h >> 1)
                o.pointer(item[1], px, py)
                ent = {'in': [item[1], px, py], 'k': self.cells()}
                prev['k'] = ent['k']
                r = o.take_reqs()
                if r:
                    ent['r'] = r
                trace.append(ent)
            else:
                raise ValueError(kind)
        return {'name': name, 'meta': meta, 'trace': trace}


def main():
    only = set(filter(None, os.environ.get('ROP4_ROUTE_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    S = {}

    def add(name, rid, script, **kw):
        if only and name not in only:
            return
        S[name] = run.run(name, rid, script, **kw)
        print(name, len(S[name]['trace']), file=sys.stderr)

    # every route row shape: 1 option (rows 0, 9, 20), 2 options (5), 3 options (13): the open animation, the steady frame, an OK (the fade out, the commit, FreeRouteSelect)
    for rid in (0, 5, 9, 13, 20):
        add('open_%d' % rid, rid, [['step', 30], ['key', 'release', 0x10], ['step', 14]])
    # the keys: left / right (with the alternate pad codes 0x100 / 0x400), wrap, the alternate OK 0x1000, a '#' skip key (ignored)
    add('keys_5', 5, [['step', 20], ['key', 'release', 8], ['step', 12], ['key', 'release', 8], ['step', 12], ['key', 'release', 4], ['step', 12],
                      ['key', 'release', 0x100], ['step', 6], ['key', 'release', 0x400], ['step', 6], ['key', 'release', 0x40000], ['step', 3],
                      ['key', 'release', 4], ['step', 10], ['key', 'release', 0x1000], ['step', 14]])
    add('keys_13', 13, [['step', 20], ['key', 'release', 8], ['step', 10], ['key', 'release', 8], ['step', 10], ['key', 'release', 8], ['step', 10],
                        ['key', 'release', 4], ['step', 10], ['key', 'release', 0x10], ['step', 14]])
    # keys while the open flash runs (state 0) and the fade out (state 2) do nothing
    add('early_5', 5, [['step', 3], ['key', 'release', 8], ['step', 2], ['key', 'release', 0x10], ['step', 10], ['key', 'release', 0x10], ['step', 4],
                       ['key', 'release', 8], ['key', 'release', 0x10], ['step', 12]])
    # the touch: the arrows (comps 0x14 right, 0x15 left) and the OK button (0x16) answer on the RELEASE, a tap outside the buttons does nothing
    add('touch_5', 5, [['step', 20], ['pc', 'press', 0x14], ['step', 2], ['pc', 'release', 0x14], ['step', 12], ['pc', 'press', 0x15], ['step', 2],
                       ['pc', 'release', 0x15], ['step', 12], ['press', 180, 120], ['step', 2], ['release', 180, 120], ['step', 6],
                       ['pc', 'press', 0x16], ['step', 2], ['pc', 'release', 0x16], ['step', 14]])
    add('touch_13', 13, [['step', 20], ['pc', 'press', 0x14], ['step', 2], ['pc', 'release', 0x14], ['step', 10], ['pc', 'press', 0x14], ['step', 2],
                         ['pc', 'release', 0x14], ['step', 10], ['pc', 'press', 0x15], ['step', 2], ['pc', 'release', 0x15], ['step', 10],
                         ['pc', 'press', 0x16], ['step', 2], ['pc', 'release', 0x16], ['step', 14]])
    return S


if __name__ == '__main__':
    out = main()
    for name, doc in out.items():
        with open(os.path.join(OUT, 'route-%s.json' % name), 'w') as f:
            json.dump(doc, f, separators=(',', ':'))
