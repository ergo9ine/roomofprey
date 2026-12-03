#!/usr/bin/env python3
"""rop4-dialogue-cpu.py - golden vectors for the RoP4 dialogue box (EventMgr text ops) from the shipped game under unicorn.

The real game is booted to the first room (rop4_game_oracle.Game, scene 163); for every scenario the guest is restored
to that snapshot and one text op is executed through EventMgr::onFunction(op, token) (SetDefSkip + SetTextNextBut(0) + SetTextScript) with a hand-fed operand token
(Interpreter::Token::getNextByte stubbed) on a fresh UI scene (SetGFState(2) like the event start does).  Frames are
stepped with the real GameImpl::update + SDKCanvas::paint; key / pointer events are injected between frames.  After
every frame the EventMgr text cells, the UI components (comp state of the TALK page) and the draw list are recorded,
plus the observable calls (KeyPressedInTextBox, InitTextBox, SetTextSpeed, PauseText ...).

Output: tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json (consumed by tests/rop4-parity-dialogue.test.js).
Env: ROP4_FREEROAM_SNAP caches the booted snapshot; ROP4_DLG_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'dialogue-vectors.json')
os.makedirs(os.path.dirname(OUT), exist_ok=True)

# the room (map image), the letterbox bars and the GameFrame HUD (side frames) are not part of the dialogue; the default
# single buttons (df1896_0: hand / skip / info) ARE (EventMgr::DrawDefSingle @0x7eed8 inside GameFrame::PostRender)
DROP_REC = set() if os.environ.get('ROP4_DLG_KEEP_ALL') else {'df523_0', 'df1892_0', 'df1890_0', 'df1895_0', 'df1878_0'}


def u32(v):
    return v & 0xffffffff


EM_CELLS = [('mode', 0x322, 2), ('id', 0x32a, 2), ('start', 0x334, 4), ('cur', 0x34c, 4), ('plen', 0x350, 4), ('size', 0x338, 4),
            ('full', 0x324, 1), ('speed', 0x326, 1), ('sctr', 0x327, 1), ('page', 0x344, 1), ('lock', 0x35c, 4), ('maxl', 0x354, 4),
            ('motion', 0x39c, 2), ('talker', 0x398, 1), ('f318', 0x318, 1), ('f319', 0x319, 1), ('f31a', 0x31a, 1), ('f31d', 0x31d, 1),
            ('f31e', 0x31e, 1), ('f328', 0x328, 1), ('f358', 0x358, 1), ('f368', 0x368, 1), ('f32e', 0x32e, 1), ('f360', 0x360, 4),
            ('op', 0xc8, 2), ('bb', 0xbb, 1), ('w7c5', 0x7c5, 1)]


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
        for name, tag in (('EventMgr::KeyPressedInTextBox()', 'qkey'), ('EventMgr::InitTextBox()', 'init'), ('EventMgr::StopSkip()', 'stopskip')):
            self._hook(name, (lambda t: (lambda mu: self.log.append([t])))(tag))
        # Interpreter::tick() @0xa0300 answers 1 (the script is still running): TickEvent @0x89458 then keeps the event state
        # (GameFrame state 2) after a TickMovie release, so the next op of a script (`chain`) can follow on the same frame
        self._hook('EventMgr::SetTextSpeed(signed char)', lambda mu: self.log.append(['speed', GO.s32(((G.reg(1) & 0xff) ^ 0x80) - 0x80)]))

    def _hook(self, name, fn):
        from unicorn import UC_HOOK_CODE
        addr = self.G.addr(name)
        self.G.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: fn(mu), begin=addr, end=addr)

    def cells(self):
        G, g = self.G, self.g
        em = g.em
        out = {}
        for n, o, w in EM_CELLS:
            v = G.r32(em + o) if w == 4 else G.r16(em + o) if w == 2 else G.r8(em + o)
            out[n] = GO.s32(v) if w == 4 else GO.s16(v) if w == 2 else v
        ef = G.r32(G.cGVar + 0xac)
        # the face machine cells: EventMgr +0x394 (centre x), +0x398 / +0x399 (u8), the two slots +0x39a..+0x3c6 (s16 x 12),
        # per face resource +0x3c8 + 0x48 * k (loaded flag +0x14, frame byte +0x40) and the applied brightness +0x728 + k
        out['face'] = {
            'cx': GO.s32(G.r32(em + 0x394)), 'talker': G.r8(em + 0x398), 'owner': G.r8(em + 0x399),
            'slots': [GO.s16(G.r16(em + 0x39a + 2 * i)) for i in range(12)],
            'res': [[1 if G.r32(em + 0x3c8 + 0x48 * k + 0x14) else 0, G.r8(em + 0x3c8 + 0x48 * k + 0x40)] for k in range(9)],
            'bright': [GO.s32(((G.r8(em + 0x728 + k)) ^ 0x80) - 0x80) for k in range(9)],
        }
        out['pause'] = GO.s32(((G.r8(ef + 0xd)) ^ 0x80) - 0x80)
        out['pauseCount'] = GO.s32(((G.r8(ef + 0xe)) ^ 0x80) - 0x80)
        frm = g.frm
        n = G.call('BaseFrame::UI_GetComponentSize()', frm) & 0xffff
        out['scene'] = G.call('BaseFrame::UI_GetSceneIndex()', frm) & 0xffff
        comps = []
        for i in range(n):
            a = G.call('UICore::getComponentActivated(short)', frm, i) & 0xff
            s = G.call('UICore::getComponentSingle(short)', frm, i) & 0xff
            if a or s:
                comps.append([i, 1 if a else 0, 1 if s else 0])
        out['comps'] = comps
        return out

    def open(self, op, bts, scene=1):
        G, g = self.G, self.g
        g.restore(self.snap)
        # Interpreter::tick() @0xa0300 answers 1 (the script is still running): TickEvent @0x89458 then keeps the event state
        # (GameFrame state 2) after a TickMovie release, so the next op of a script (`chain`) follows on the same frame
        # (patched in memory AFTER the snapshot restore)
        G.stub_ret('Interpreter::tick()', 1)
        a = G.addr('Interpreter::tick()')
        G.uc.ctl_remove_cache(a, a + 8)  # the translated block of the original body is stale
        self.log.clear()
        frm, em = g.frm, g.em
        G.call('GameFrame::SetGFState(signed char)', frm, 2)
        self.seed = self.cells()  # the machine's state before the op (residue of the first room's intro dialogue)
        self.feed[:] = list(bts)
        G.call('EventMgr::onFunction(short, Interpreter::Token*)', em, op, 0x1234)

    def frame_ops(self):
        out = []
        for d in self.o.norm():
            if d['op'] in ('fill', 'fillA', 'fillBlend'):
                out.append(d)
                continue
            if d['op'] in ('region', 'region2') and d['rec'] in DROP_REC:
                continue
            out.append(d)
        return out

    def run(self, name, op, bts, events, nframes, chain=()):
        self.open(op, bts)
        chain = list(chain)
        o, G = self.o, self.G
        events = sorted(events, key=lambda e: e[0])
        sc = {'name': name, 'op': op, 'bytes': list(bts), 'events': events, 'chain': [[c[0], list(c[1])] for c in chain], 'seed': self.seed, 'frames': [], 'open': self.cells()}
        sc['open']['log'] = list(self.log)
        self.log.clear()
        ei = 0
        for f in range(nframes):
            rec = {'f': f, 'pre': []}
            while ei < len(events) and events[ei][0] == f:
                ev = events[ei]
                ei += 1
                if ev[1] in ('press', 'release', 'drag'):
                    o.pointer(ev[1], ev[2], ev[3])
                else:
                    o.key('release' if ev[1] == 'keyr' else 'press', ev[2])
                rec['pre'].append({'ev': ev[1:], 'cells': self.cells(), 'log': list(self.log)})
                self.log.clear()
            # a released op (EventMgr+0xc8 == -1) hands over to the next op of the chain at the start of the frame
            if chain and GO.s16(G.r16(self.g.em + 0xc8)) == -1:
                nop, nbts = chain.pop(0)
                self.feed[:] = list(nbts)
                G.call('EventMgr::onFunction(short, Interpreter::Token*)', self.g.em, nop, 0x1234)
                rec['next'] = {'op': nop, 'bytes': list(nbts), 'cells': self.cells(), 'log': list(self.log)}
                self.log.clear()
            o.step(1)
            rec['cells'] = self.cells()
            rec['log'] = list(self.log)
            rec['ops'] = self.frame_ops()
            self.log.clear()
            sc['frames'].append(rec)
        return sc


def main():
    only = set(filter(None, os.environ.get('ROP4_DLG_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    S = {}

    def add(name, op, bts, events, n=120, chain=()):
        if only and name not in only:
            return
        S[name] = run.run(name, op, bts, events, n, chain)
        print(name, len(S[name]['frames']), file=sys.stderr)

    K = lambda *f: [[x, 'keyr', 0x10] for x in f]
    # op 0x49 (73): [print dir (255 = none), text id] -> SetTextBox(id, 0) in the bottom box
    add('op73-short', 0x49, [255, 3], K(2, 40, 90), 130)
    add('op73-colors', 0x49, [255, 4], K(6, 7, 30, 70), 130)
    add('op73-pause', 0x49, [255, 5], K(30, 31, 60, 100, 140), 190)
    add('op73-twopage', 0x49, [255, 43], K(20, 21, 70, 120), 190)
    add('op73-tap', 0x49, [255, 14], [[10, 'press', 200, 120], [12, 'release', 200, 120], [60, 'press', 200, 120], [62, 'release', 200, 120], [100, 'press', 200, 120], [102, 'release', 200, 120]], 140)
    add('op73-keydown', 0x49, [255, 3], [[10, 'keyp', 0x10], [20, 'keyr', 0x10], [50, 'keyp', 0x10], [60, 'keyr', 0x10]], 100)
    add('op73-skipkey', 0x49, [255, 43], [[6, 'keyr', 0x40000]], 40)
    add('op73-skipbtn', 0x49, [255, 43], [[10, 'press', 381, 223], [12, 'release', 381, 223]], 60)
    add('op73-infobtn', 0x49, [255, 43], [[10, 'press', 381, 100], [12, 'release', 381, 100]], 60)
    add('op61-skipkey', 0x3d, [18, 20], [[6, 'keyr', 0x40000]], 40)
    add('op72-skipkey', 0x48, [3, 7, 1], [[6, 'keyr', 0x40000]], 40)
    KS = lambda a, b, st: K(*range(a, b, st))
    # speaker ops: 66 SetTextBoxWithFace [talker, expression, text], 67 SetTextBoxCenterFace, 73 with a speaker, 62 SetChrFaceOut,
    # 68 ReleaseAllFaceData; `chain` = the next ops of the script, issued when the previous released
    add('face66-single', 0x42, [1, 1, 5], KS(30, 200, 17), 200)
    add('face66-seq', 0x42, [1, 1, 5], KS(30, 700, 17), 700,
        chain=[(0x42, [1, 2, 8]), (0x42, [2, 0, 10]), (0x42, [101, 3, 12]), (0x42, [102, 1, 14]), (0x42, [1, 4, 16])])
    add('face66-sides', 0x42, [3, 1, 5], KS(30, 700, 17), 700,
        chain=[(0x42, [103, 1, 8]), (0x42, [3, 2, 10]), (0x42, [4, 0, 12]), (0x42, [104, 5, 14]), (0x42, [3, 1, 16])])
    add('face67-center', 0x43, [0, 1, 5], KS(30, 400, 17), 400, chain=[(0x43, [0, 2, 8]), (0x43, [2, 1, 10])])
    add('face73-talker', 0x49, [2, 14], KS(30, 400, 17), 400, chain=[(0x49, [2, 16]), (0x49, [5, 18]), (0x49, [255, 20])])
    add('face-out', 0x42, [1, 1, 5], KS(30, 500, 17), 500, chain=[(0x3e, []), (0x42, [4, 1, 8]), (0x44, [])])
    add('face66-skip', 0x42, [1, 1, 5], [[12, 'keyr', 0x40000]], 120, chain=[(0x42, [2, 1, 8])])
    add('op64-cutin', 0x40, [3, 10], [], 40, chain=[(0x49, [255, 3])])
    add('op70-close', 0x46, [3, 12], [], 40, chain=[(0x49, [255, 3])])
    add('op64-key', 0x40, [3, 1], K(10), 40, chain=[(0x49, [255, 3])])
    add('op74-popup', 0x4a, [5, 4], K(40, 41, 80), 130)
    add('op79-params', 0x4f, [1, 20], [], 10, chain=[(0x49, [255, 3])])
    # counted speaker boxes (op 79 flag 1): the box turns / closes its own pages once shown (TickMovie @0x87030)
    add('op79-counted', 0x4f, [1, 12], [], 400, chain=[(0x49, [255, 5]), (0x49, [255, 3]), (0x49, [255, 43])])
    add('op79-counted-face', 0x4f, [1, 20], [], 400, chain=[(0x42, [1, 1, 5]), (0x42, [2, 0, 8]), (0x43, [0, 1, 3])])
    # KeyReleased @0x8623c swallows every key (OK and skip) while a counted speaker box is up
    add('op79-counted-keys', 0x4f, [1, 30], [[5, 'keyr', 0x10], [8, 'keyr', 0x40000], [12, 'keyr', 0x1000], [20, 'press', 200, 120], [22, 'release', 200, 120]], 200,
        chain=[(0x49, [255, 43]), (0x49, [255, 3])])
    add('op79-flag0-keys', 0x4f, [0, 30], K(10, 40, 80), 130, chain=[(0x49, [255, 43])])
    add('op61-center', 0x3d, [7, 1], K(10, 40, 80), 130)
    add('op61-center-b', 0x3d, [18, 20], K(30, 90), 130)
    add('op71', 0x47, [7, 1], K(10, 40, 80), 130)
    add('op72-m5', 0x48, [0, 7, 1], K(10, 40, 80), 130)
    add('op72-m8', 0x48, [3, 7, 1], K(10, 40, 80), 130)
    add('op78', 0x4e, [7], K(10, 40, 80), 130)
    add('op69-close', 0x45, [0, 255, 5], K(10, 40, 80), 130)
    add('op63-cutin', 0x3f, [0, 255, 5], K(10, 40, 80), 130)

    if only and os.path.exists(OUT):  # a partial regeneration updates just those scenarios
        with open(OUT) as _f:
            old = json.load(_f).get('scenes', {})
        old.update(S)
        S = old
    with open(OUT, 'w') as _f:
        json.dump({'scenes': S}, _f, separators=(',', ':'))
    print('wrote', OUT, len(S), file=sys.stderr)


if __name__ == '__main__':
    main()
