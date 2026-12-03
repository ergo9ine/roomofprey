#!/usr/bin/env python3
"""rop4-select-cpu.py - golden vectors for the RoP4 choice box (ops 104-107) from the shipped game under unicorn.

The real game is booted to the first room's free roam (rop4_game_oracle.Game), then for every scenario the guest is
restored to that snapshot and EventMgr::SetSelect is run with a hand-fed operand token (Interpreter::Token::getNextByte
stubbed) on a freshly created TALK scene (BaseFrame::UI_ChangeUIScene(1 | 2)).  Frames are stepped with the real
GameImpl::update + SDKCanvas::paint while pointer / key events are injected between frames exactly like the platform
layer does; after every frame the EvtPopup / EventMgr cells and the frame's draw list are recorded, plus every call of
the observable side effects (SoundMgr::PlaySound, GameData::SetSelectSwitch, EventMgr::KeyPressedInTextBox,
EvtPopup::CloseEvtPopup, EventMgr::SetTextBox).

Output: tests/fixtures/rop4-parity-select/select-vectors.json (consumed by tests/rop4-parity-select.test.js).
Env: ROP4_FREEROAM_SNAP caches the booted snapshot (~25 MB, not committed); ROP4_SEL_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-select', 'select-vectors.json')
os.makedirs(os.path.dirname(OUT), exist_ok=True)

OP_TEXT = (0x6a, 0x6b)


def u32(v):
    return v & 0xffffffff


class Run:
    def __init__(self, game):
        self.g = game
        self.G = game.G
        self.o = game.o
        self.snap = game.snapshot()
        self.log = []
        G = self.G
        self.feed = []
        G.stub('Interpreter::Token::getNextByte()', lambda mu: G.ret(self.feed.pop(0) if self.feed else 0))
        G.stub('SoundMgr::PlaySound(short, int, int)', lambda mu: (self.log.append(['se', G.reg(1) & 0xffff]), G.ret(0)))
        G.stub('GameData::SetSelectSwitch(short, signed char)', lambda mu: (self.log.append(['switch', G.reg(1) & 0xffff, G.reg(2) & 0xff]), G.ret(0)))
        self._hook('EventMgr::KeyPressedInTextBox()', lambda mu: self.log.append(['qkey']))
        self._hook('EvtPopup::CloseEvtPopup()', lambda mu: self.log.append(['close']))
        self._hook('EventMgr::SetTextBox(short, short)', lambda mu: self.log.append(['question', G.reg(1) & 0xffff, G.reg(2) & 0xffff]))

    def _hook(self, name, fn):
        from unicorn import UC_HOOK_CODE
        addr = self.G.addr(name)
        self.G.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: fn(mu), begin=addr, end=addr)

    # ------------------------------------------------------------------ cells
    def cells(self):
        G, g = self.G, self.g
        em, sel = g.em, g.sel
        return {
            'state': GO.s32(G.r32(sel + 0x1c)), 'cur': GO.s16(G.r16(sel)), 'max': GO.s16(G.r16(sel + 2)),
            'secs16': GO.s16(G.r16(sel + 0x18)), 'f16': G.r8(sel + 0x16), 'f17': G.r8(sel + 0x17),
            'limit': G.r32(em + 0x734), 'base': G.r32(em + 0x738), 'acc': G.r32(em + 0x73c),
            'paused': G.r8(em + 0x740), 'variant': G.r8(em + 0x741),
            'open': G.call('EvtPopup::IsSelectPopup()', sel) & 0xff,
            'scene': G.call('BaseFrame::UI_GetSceneIndex()', g.frm) & 0xffff,
            'comps': self.comps(),
        }

    def comps(self):
        """Active / single components of the current UI scene: [index, activated, single, action]."""
        G, g = self.G, self.g
        frm = g.frm
        out = []
        for i in range(G.call('BaseFrame::UI_GetComponentSize()', frm) & 0xffff):
            a = 1 if G.call('UICore::getComponentActivated(short)', frm, i) & 0xff else 0
            s = 1 if G.call('UICore::getComponentSingle(short)', frm, i) & 0xff else 0
            if a or s:
                out.append([i, a, s, G.call('BaseFrame::UI_GetComponentAction(short)', frm, i) & 0xff])
        return out

    # ------------------------------------------------------------------ scenario
    def open(self, op, bts, scene):
        G, g = self.G, self.g
        g.restore(self.snap)
        self.log.clear()
        frm, em = g.frm, g.em
        G.call('GameFrame::SetGFState(signed char)', frm, 2)
        self.feed[:] = list(bts)
        # the VM's call: onFunction stores the op, runs SetDefSkip (which creates the TALK scene) + SetTextNextBut(0), then StopSkip + SetSelect
        G.call('EventMgr::onFunction(short, Interpreter::Token*)', em, op, 0x1234)

    def frame_ops(self):
        """The frame's leaf draw calls (normalized dicts of the UI oracle), without the room (map image, fills)."""
        out = []
        for d in self.o.norm():
            if d['op'] in ('fill', 'fillA', 'fillBlend'):
                continue
            if d['op'] in ('region', 'region2') and d['rec'] == 'df523_0':
                continue
            out.append(d)
        return out

    def run(self, name, op, scene, bts, events, nframes):
        self.open(op, bts, scene)
        o, G = self.o, self.G
        events = sorted(events, key=lambda e: e[0])
        sc = {'name': name, 'op': op, 'scene': scene, 'bytes': list(bts), 'events': events, 'frames': [], 'open': self.cells()}
        sc['open']['log'] = list(self.log)
        self.log.clear()
        ei = 0
        for f in range(nframes):
            rec = {'f': f, 'pre': []}
            while ei < len(events) and events[ei][0] == f:
                ev = events[ei]
                ei += 1
                now = u32(G.clock_ms)
                if ev[1] in ('press', 'release', 'drag'):
                    o.pointer(ev[1], ev[2], ev[3])
                else:
                    o.key('release' if ev[1] == 'keyr' else 'press', ev[2])
                rec['pre'].append({'ev': ev[1:], 'now': now, 'cells': self.cells(), 'log': list(self.log)})
                self.log.clear()
            o.step(1)
            rec['now'] = u32(G.clock_ms)
            rec['cells'] = self.cells()
            rec['log'] = list(self.log)
            rec['ops'] = self.frame_ops()
            self.log.clear()
            sc['frames'].append(rec)
        return sc


def main():
    only = set(filter(None, os.environ.get('ROP4_SEL_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    G, g = run.G, run.g
    # collision rectangles per (scene, comp): taken from the guest's UI engine at the opened state
    rects = {}

    def comp_rects(scene, comp, nsub):
        key = (scene, comp)
        if key not in rects:
            run.open(0x6b, [5, 1, 3, 4, 5, 7], scene)
            frm = g.frm
            x = GO.s16(G.call('UICore::getComponentPositionX(short, bool)', frm, comp, 1))
            y = GO.s16(G.call('UICore::getComponentPositionY(short, bool)', frm, comp, 1))
            interp = G.r32(frm + 4)
            rs = []
            for j in range(nsub):
                # UIInterpreter::Event_GetComponentCollisionX/Y/W/H(comp, frame)
                cx = GO.s16(G.call('UIInterpreter::Event_GetComponentCollisionX(short, short)', interp, comp, j))
                cy = GO.s16(G.call('UIInterpreter::Event_GetComponentCollisionY(short, short)', interp, comp, j))
                cw = GO.s16(G.call('UIInterpreter::Event_GetComponentCollisionW(short, short)', interp, comp, j))
                ch = GO.s16(G.call('UIInterpreter::Event_GetComponentCollisionH(short, short)', interp, comp, j))
                rs.append([cx, cy, cw, ch])
            rects[key] = rs
        return rects[key]

    def centre(scene, comp, nsub, j):
        r = comp_rects(scene, comp, nsub)[j]
        return [r[0] + r[2] // 2, r[1] + r[3] // 2]

    S = {}

    def add(name, op, scene, bts, events, n=100):
        if only and name not in only:
            return
        S[name] = run.run(name, op, scene, bts, events, n)
        print(name, len(S[name]['frames']), file=sys.stderr)

    # ---- geometry probes (scene 1: comp 15/16/17/18; scene 2: comp 15/16)
    geom = {}
    for scene, comps in ((1, (15, 16, 17, 18)), (2, (15, 16))):
        for c in comps:
            nsub = {15: 2, 16: 2 if scene == 1 else 3, 17: 3, 18: 3}[c]
            geom['%d:%d' % (scene, c)] = comp_rects(scene, c, nsub)

    def tap(f, scene, comp, nsub, j):
        x, y = centre(scene, comp, nsub, j)
        return [[f, 'press', x, y], [f + 1, 'release', x, y]]

    # 6b (2 choices, question, timed variant -> comp 16 in scene 1), 8 s
    add('6b-timed-move-commit', 0x6b, 1, [8, 1, 3, 4, 5, 7], tap(14, 1, 16, 2, 0) + tap(24, 1, 16, 2, 0))
    add('6b-timed-second-row', 0x6b, 1, [8, 1, 3, 4, 5, 7], tap(14, 1, 16, 2, 1) + tap(20, 1, 16, 2, 0) + tap(26, 1, 16, 2, 0))
    add('6b-untimed', 0x6b, 1, [0, 1, 3, 4, 5, 7], tap(14, 1, 16, 2, 1) + tap(24, 1, 16, 2, 1))
    add('6b-novariant-timed', 0x6b, 1, [6, 0, 3, 4, 5, 9], tap(14, 1, 15, 2, 0) + tap(22, 1, 15, 2, 1) + tap(30, 1, 15, 2, 1))
    add('6a-three-timed', 0x6a, 1, [10, 1, 3, 4, 5, 6, 7], tap(14, 1, 18, 3, 2) + tap(22, 1, 18, 3, 1) + tap(30, 1, 18, 3, 1))
    add('6a-novariant', 0x6a, 1, [0, 0, 3, 4, 5, 6, 11], tap(14, 1, 17, 3, 0) + tap(22, 1, 17, 3, 2) + tap(30, 1, 17, 3, 2))
    # early taps (opening animation ignores input), taps outside, press/release on different bars
    add('6b-early-taps', 0x6b, 1, [8, 1, 3, 4, 5, 7], tap(2, 1, 16, 2, 0) + tap(5, 1, 16, 2, 1) + tap(12, 1, 16, 2, 1) + tap(20, 1, 16, 2, 1))
    px, py = centre(1, 16, 2, 0)
    qx, qy = centre(1, 16, 2, 1)
    add('6b-press-release-mismatch', 0x6b, 1, [8, 1, 3, 4, 5, 7],
        [[14, 'press', px, py], [15, 'release', qx, qy], [18, 'press', 5, 5], [19, 'release', 5, 5], [22, 'press', qx, qy], [23, 'release', qx, qy], [27, 'press', qx, qy], [28, 'release', qx, qy]])
    # expiry: 3 s timer, move the cursor once and wait for the answer to fire by itself
    add('6b-expiry-after-move', 0x6b, 1, [3, 1, 3, 4, 5, 7], tap(14, 1, 16, 2, 1), 160)
    add('6a-expiry-after-move', 0x6a, 1, [2, 0, 3, 4, 5, 6, 7], tap(14, 1, 17, 3, 2), 160)
    add('6b-paused-never-expires', 0x6b, 1, [1, 1, 3, 4, 5, 7], [], 160)
    # keys: OK without a cursor (ignored), then a tap moves the cursor and OK answers
    add('6b-keys', 0x6b, 1, [8, 1, 3, 4, 5, 7],
        [[12, 'keyr', 0x10], [13, 'keyp', 0x10], [16, 'keyr', 0x1000]] + tap(18, 1, 16, 2, 1) + [[24, 'keyr', 0x10]])
    add('6a-keys-1000', 0x6a, 1, [0, 0, 3, 4, 5, 6, 7], tap(14, 1, 17, 3, 1) + [[20, 'keyr', 0x1000]])
    # taps while answered / closing are ignored
    add('6b-late-taps', 0x6b, 1, [0, 1, 3, 4, 5, 7], tap(14, 1, 16, 2, 0) + tap(20, 1, 16, 2, 0) + tap(22, 1, 16, 2, 1) + tap(26, 1, 16, 2, 0))
    # quarrel page: ops 104 / 105 (scene 2: comp 16 = 3 bars, comp 15 = 2 bars), timed (invisible countdown) and untimed
    add('68-scene2-timed', 0x68, 2, [10, 12, 13, 14, 15], tap(14, 2, 16, 3, 1) + tap(22, 2, 16, 3, 1))
    add('68-scene2-expiry', 0x68, 2, [2, 12, 13, 14, 15], tap(14, 2, 16, 3, 2), 160)
    add('69-scene2-untimed', 0x69, 2, [0, 12, 13, 5], tap(14, 2, 15, 2, 1) + tap(22, 2, 15, 2, 0) + tap(30, 2, 15, 2, 0))
    add('69-scene2-expiry', 0x69, 2, [2, 12, 13, 5], tap(14, 2, 15, 2, 0), 160)
    # collision edges: points on / around the first bar of the 6b box (x inclusive both ends, y exclusive top / inclusive bottom)
    r0 = comp_rects(1, 16, 2)[0]
    edges = []
    f = 12
    for (ex, ey) in ((r0[0] - 1, r0[1] + 5), (r0[0], r0[1] + 5), (r0[0] + r0[2], r0[1] + 5), (r0[0] + r0[2] + 1, r0[1] + 5),
                     (r0[0] + 5, r0[1]), (r0[0] + 5, r0[1] + 1), (r0[0] + 5, r0[1] + r0[3]), (r0[0] + 5, r0[1] + r0[3] + 1)):
        edges += [[f, 'press', ex, ey], [f + 1, 'release', ex, ey]]
        f += 4
    add('6b-edges', 0x6b, 1, [0, 1, 3, 4, 5, 7], edges, 60)

    res = {'scenes': S, 'geom': geom, 'frameMs': game.o.frame_ms}
    with open(OUT, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', OUT, len(S))


if __name__ == '__main__':
    main()
