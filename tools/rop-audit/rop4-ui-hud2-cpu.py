#!/usr/bin/env python3
"""rop4-ui-hud2-cpu.py - golden traces of the in-game HUD parts that tools/rop-audit/rop4-ui-hud-cpu.py does not cover, from the
SHIPPED GameFrame under Unicorn (the first room of a new game, GameFrame state 3):

  timer_*     GameData::DrawTimer @0x92214 (the PostRender arm @0x9653c): the stopwatch sprite (def 2133, images 2119) and the eight
              digit clips of the strip df2120 (state 3, current user = the hero); the non-hero arm draws the user's name instead
              (@0x96544)
  item_*      the held item: Item::DrawItemIcon @0xa3f1c over comp 6 (@0x96508), SetDeliveryUI @0x94884, the hand / item toggle
              (SelectMenu(0) @0x972d8 -> GameFrame::ChangeCursorType @0x949b8 -> Cursor::ChangeCursor @0x5e360)
  collect_*   the collect popup (GameFrame::SetCollectPopup @0x95d6c / DrawCollectPopup @0x9544c / SkipCollectPopup @0x953f4,
              kinds 0..4)
  qs_*        the quick-save hold of comp 16 (Touch_Proc @0x94ca8 -> UI_OnSpriteEndFrame @0x96ff8 -> ChangeFrame(2, 13))

Per frame the trace records the HUD draw calls (everything after the room photo, as rop4-ui-hud-cpu.py), the GameFrame cells, the UI
component table, the platform requests, and the live inputs of the seam (`meta` / per-frame `s`): the timer remaining time, the
held item, the cursor type. Output: tests/fixtures/rop4-parity-ui/hud2-<scenario>.json (consumed by tests/rop4-parity-ui-hud2.test.js).
Env: ROP4_FREEROAM_SNAP caches the booted snapshot; ROP4_HUD2_ONLY=<name,name> limits scenarios.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui')
os.makedirs(OUT, exist_ok=True)

ROOM_RECS = {'df523_0'}
POPUP_TEXT_AT = {(90, 40), (90, 58), (305, 118), (305, 136)}  # the collect popup's two lines (channel 0 / channel 1)
GDT = 0x1880  # the timer cells of GameData: +0x18a0/+0x18a4 limit, +0x18b8 paused, +0x18b9 show


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s8(v):
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


def s64(lo, hi):
    v = (hi << 32) | lo
    return v - (1 << 64) if v & (1 << 63) else v


class Run:
    def __init__(self, game):
        self.g = game
        self.G = game.G
        self.o = game.o
        self.snap = game.snapshot()
        self.o.hook_requests()
        self.frm = game.frm
        self.only_recs = None

    def cells(self):
        G, frm = self.G, self.frm
        return {
            'gf': s8(G.r8(frm + 0x99)), 'press': s16(G.r16(frm + 0x9a)), 'lock': G.r8(frm + 0xa9), 'hold': G.r8(frm + 0x94),
            'quit': G.r8(frm + 0x95), 'qhold': s16(G.r16(frm + 0x96)), 'deliv': G.r8(frm + 0xd0),
            # the collect popup channels: [+0xac..+0xb4] (kinds 0..3) and [+0xbc..+0xc4] (kind 4)
            'cp': [G.r8(frm + 0xa8 + k) for k in range(4, 0xd)] + [G.r8(frm + 0xb8 + k) for k in range(4, 0xd)],
        }

    def seam(self):
        """The live inputs the JS HUD reads through host.gf (recorded after every frame)."""
        G = self.G
        gd = self.g.gd
        cur = G.r32(G.cGVar + 0x84)
        rem = G.call('GameData::GetCurRemainTime()', gd)
        # GetCurRemainTime returns a 64-bit value in r0:r1
        lo, hi = rem & 0xffffffff, G.reg(1) & 0xffffffff
        s = {
            'limit': (G.r32(gd + GDT + 0x20) | G.r32(gd + GDT + 0x24)) != 0,
            'show': G.r8(gd + GDT + 0x39),
            'remain': s64(lo, hi),
            'hero': G.r8(gd + 0x1855) == G.r8(gd),
            'isItem': G.call('Cursor::IsItemCursor()', cur) & 0xff,
            'item': s16(G.call('Cursor::GetCursorItemIdx()', cur)),
            'ctype': G.r8(cur + 0x14),
            'useChar': s8(G.r8(gd + 0x1855)),
            'heroChar': s8(G.r8(gd)),
            'fprev': G.r8(cur + 0x1c),
            'curShow': G.r8(cur + 0x24),
            'have': G.call('Item::HaveItem(short)', G.r32(G.cGVar + 0xb8), s16(G.call('Cursor::GetCursorItemIdx()', cur))) & 0xff,
            'skip': G.r8(G.r32(G.cGVar + 0x88) + 0x7c5),
        }
        return s

    def comps(self):
        ui = self.o.ui_state()
        if ui is None:
            return None
        return {'scene': ui['scene'], 'comps': ui['comps']}

    def hud_ops(self):
        ops = self.o.norm()
        start = 0
        for i, d in enumerate(ops):
            if d['op'] in ('region', 'region2') and d['rec'] in ROOM_RECS:
                start = i + 1
        out = [d for d in ops[start:] if d['op'] != 'fill']
        if self.only_recs is not None:  # state-2 scenarios: the event frame's own draws (the choice box ...) are not the HUD's
            out = [d for d in out if (d['op'] == 'text' and (d['x'], d['y']) in POPUP_TEXT_AT) or d.get('rec') in self.only_recs]
        return out

    def rect(self, comp, frame=0):
        G = self.G
        core = G.r32(G.got(0x35c))
        return tuple(s16(G.call('UICore::getComponentCollision%s(short, short)' % n, core, comp, frame)) for n in 'XYWH')

    def run(self, name, script, setup=None, meta=None, setup_spec=None, only_recs=None):
        """script items: ['step', n] | ['press'|'drag'|'release', x, y] | ['pc', kind, comp, frame] | ['call', fn]."""
        g, G, o = self.g, self.G, self.o
        g.restore(self.snap)
        o.take_reqs()
        self.only_recs = only_recs
        if only_recs is not None:
            meta = dict(meta or {}, onlyRecs=list(only_recs), onlyText=[list(p) for p in sorted(POPUP_TEXT_AT)])
        if setup:
            setup(self)
        trace = []
        prev = {'d': None, 'u': None, 'k': None, 's': None}
        meta = dict(meta or {})
        cam = G.r32(G.cGVar + 0x98)
        meta['camera'] = {'x': G.r16(cam + 0xa), 'y': G.r16(cam + 0xc), 'w': G.r16(cam + 0xe), 'h': G.r16(cam + 0x10)}
        meta['opt10'] = s8(G.r8(G.cVar + 0x1c))
        gd = g.gd
        meta['gd'] = {str(x): G.r8(gd + x) for x in (0x1840 + 0x38, 0x1840 + 0x39, 0x1840 + 0x3a, 0x1840 + 0x3b, 0x1900 + 0x2b)}
        meta['cG'] = {'9': G.r8(G.cGVar + 9), '15': G.r8(G.cGVar + 0xf)}
        meta['bgm'] = s8(G.r8(G.cGVar + 7))
        meta['k0'] = self.cells()
        meta['s0'] = self.seam()
        meta['u0'] = self.comps()
        csv = G.r32(G.cGVar + 0xa8)
        crow = G.r32(csv + 0x1c)
        meta['charNames'] = [G.cstr(G.r32(crow + 0x18 * i + 0xc)).hex() for i in range(9)]  # the CSV 'characters' rows (GameFrame::PostRender @0x96574)
        meta['setup'] = list(setup_spec or [])

        def rec(ent):
            d = self.hud_ops()
            if d != prev['d']:
                ent['d'] = d
                prev['d'] = d
            u = self.comps() if self.only_recs is None else None  # (the event frame's UI scene replaces scene 0 in state 2)
            if u is not None and u != prev['u']:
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

        def after_input(ent):
            r = o.take_reqs()
            if r:
                ent['r'] = r
            ent['k'] = self.cells()
            u = self.comps() if self.only_recs is None else None
            if u is not None:
                ent['u'] = u
                prev['u'] = u
            prev['k'] = ent['k']
            s = self.seam()
            ent['s'] = s
            prev['s'] = s
            trace.append(ent)

        def cut():
            return bool(trace) and any(x[0] == 'ChangeFrame' for x in trace[-1].get('r', []))

        for item in script:
            if cut():
                meta['cut'] = 'ChangeFrame'
                break
            kind = item[0]
            if kind == 'step':
                for _ in range(item[1]):
                    o.step(1)
                    ent = {'c': o.class_name()}
                    rec(ent)
                    if cut():
                        break
            elif kind in ('press', 'drag', 'release'):
                o.pointer(kind, item[1], item[2])
                after_input({'in': [kind, item[1], item[2]]})
            elif kind == 'pc':
                x0, y0, w, h = self.rect(item[2], item[3] if len(item) > 3 else 0)
                x, y = x0 + (w >> 1), y0 + (h >> 1)
                o.pointer(item[1], x, y)
                after_input({'in': [item[1], x, y]})
            elif kind == 'call':
                item[1](self)
                ent = {'call': item[2]}
                after_input(ent)
            else:
                raise ValueError(kind)
        return {'name': name, 'meta': meta, 'trace': trace}


def main():
    only = set(filter(None, os.environ.get('ROP4_HUD2_ONLY', '').split(',')))
    game = GO.Game(fast=True, log_draws=True).boot_free_roam()
    run = Run(game)
    G = game.G
    S = {}

    def add(name, script, **kw):
        if only and name not in only:
            return
        S[name] = run.run(name, script, **kw)
        print(name, len(S[name]['trace']), file=sys.stderr)

    cur = lambda: G.r32(G.cGVar + 0x84)  # noqa: E731
    item = lambda: G.r32(G.cGVar + 0xb8)  # noqa: E731
    gd = lambda: game.gd  # noqa: E731
    frm = lambda: game.frm  # noqa: E731

    # ---- the stopwatch (GameData::DrawTimer @0x92214): TimerOn(limit, show), AllTimerPause(0) as GameFrame::Process state 3 runs it
    def timer_on(limit_ms, show=1):
        def f(r):
            G.call('GameData::TimerOn(long long, bool)', gd(), 0, limit_ms & 0xffffffff, (limit_ms >> 32) & 0xffffffff, show)
            G.call('GameData::AllTimerPause(bool)', gd(), 0)
        return f
    for tag, limit in (('a', 200000), ('b', 3725000), ('c', 61005), ('d', 9999), ('e', 600), ('f', 36000000), ('g', 5999999)):
        add('timer_%s' % tag, [['step', 6]], setup=timer_on(limit))
    add('timer_noshow', [['step', 4]], setup=timer_on(90000, 0))
    add('timer_off', [['step', 4]])
    # a window of the countdown: 40 frames (the digits tick every 10 ms of the 25 ms frames)
    add('timer_run', [['step', 40]], setup=timer_on(62000))

    # the use char differs from the hero: GameFrame::PostRender @0x96544 draws the user's name at comp 14 + (0x24, 0xb)
    def timer_nonhero(r):
        timer_on(120000)(r)
        G.w8(gd() + 0x1855, (G.r8(gd()) + 1) & 7)
    add('timer_nonhero', [['step', 4]], setup=timer_nonhero)

    # ---- the held item (Item::DrawItemIcon over comp 6) and the hand / item toggle
    def hold_item(idx):
        def f(r):
            G.call('Item::CreateItemBag(int)', item(), 16)  # the booted bag of the snapshot is not a created one (GetCountAll reads 16)
            G.call('Item::InsertItem(short)', item(), idx)
            G.call('Cursor::SetItemCursor(short, short)', cur(), idx, 0)
            G.call('GameFrame::SetDeliveryUI()', frm())
        return f
    DELIVERY = [{'op': 'deliveryUI'}]
    for idx in (5, 0, 1, 33, 120, 179):
        add('item_held_%d' % idx, [['step', 4]], setup=hold_item(idx), setup_spec=DELIVERY)
    add('item_toggle', [['step', 3], ['pc', 'press', 6, 0], ['step', 2], ['pc', 'release', 6, 0], ['step', 4],
                        ['pc', 'press', 6, 0], ['step', 2], ['pc', 'release', 6, 0], ['step', 4]], setup=hold_item(5), setup_spec=DELIVERY)
    add('item_toggle_c7', [['step', 3], ['pc', 'press', 7, 0], ['step', 2], ['pc', 'release', 7, 0], ['step', 4]], setup=hold_item(5), setup_spec=DELIVERY)
    add('item_toggle_none', [['step', 3], ['pc', 'press', 6, 0], ['step', 2], ['pc', 'release', 6, 0], ['step', 4]])

    def hold_unheld(r):  # the cursor remembers an item the bag lost: SetDeliveryUI drops back to the hand cursor
        G.call('Item::CreateItemBag(int)', item(), 16)
        G.call('Item::InsertItem(short)', item(), 9)
        G.call('Cursor::SetItemCursor(short, short)', cur(), 7, 0)
        G.call('GameFrame::SetDeliveryUI()', frm())
    add('item_unheld', [['step', 4]], setup=hold_unheld, setup_spec=DELIVERY)

    # the held item with the use char != the hero (op 13 / the pass verb): comp 14 plays action 0 and the name replaces the stopwatch
    def hold_nonhero(r):
        hold_item(5)(r)
        G.w8(gd() + 0x1855, (G.r8(gd()) + 2) & 7)
        G.call('GameFrame::SetDeliveryUI()', frm())
    add('item_nonhero', [['step', 3], ['pc', 'press', 6, 0], ['step', 2], ['pc', 'release', 6, 0], ['step', 4]], setup=hold_nonhero, setup_spec=DELIVERY)

    # ---- the collect popup (GameFrame::SetCollectPopup(kind, id), a free-running card; no script hold)
    def popup(*calls):
        def f(r):
            for kind, ident in calls:
                G.call('GameFrame::SetCollectPopup(signed char, short)', frm(), kind, ident)
        return f
    spec = lambda *calls: [{'op': 'collect', 'kind': k, 'id': i} for k, i in calls]  # noqa: E731
    for kind, ident in ((0, 5), (0, 120), (1, 3), (1, 30), (2, 7), (2, 90), (3, 2), (3, 8), (4, 1), (4, 9)):
        add('collect_%d_%d' % (kind, ident), [['step', 75]], setup=popup((kind, ident)), setup_spec=spec((kind, ident)))
    add('collect_queue', [['step', 130]], setup=popup((0, 5), (2, 7), (1, 3)), setup_spec=spec((0, 5), (2, 7), (1, 3)))
    add('collect_two_channels', [['step', 130]], setup=popup((0, 5), (4, 1)), setup_spec=spec((0, 5), (4, 1)))
    # a second popup while one runs (queued behind it), and the state-2 skip (EventMgr +0x7c5 -> Process -> SkipCollectPopup)
    add('collect_late_queue', [['step', 12], ['call', lambda r: popup((1, 3))(r), {'op': 'collect', 'kind': 1, 'id': 3}], ['step', 100]],
        setup=popup((0, 5)), setup_spec=spec((0, 5)))

    feed = []
    G.stub('Interpreter::Token::getNextByte()', lambda mu: G.ret(feed.pop(0) if feed else 0))

    def state2(r):  # a running script keeps GameFrame in state 2 (an idle EventMgr hands it straight back to 3): an untimed choice box
        G.call('GameFrame::SetGFState(signed char)', frm(), 2)
        feed[:] = [0, 1, 3, 4, 5, 7]
        G.call('EventMgr::onFunction(short, Interpreter::Token*)', game.em, 0x6b, 0x1234)
        popup((0, 5), (2, 7))(r)
    POP = ('df2121_0', 'df2124_0', 'df483_0')
    add('collect_state2', [['step', 20]], setup=state2, setup_spec=spec((0, 5), (2, 7)) + [{'op': 'state', 'state': 2}], only_recs=POP)

    def skipping(r):
        G.w8(G.r32(G.cGVar + 0x88) + 0x7c5, 1)
    add('collect_skip', [['step', 6], ['call', skipping, {'op': 'skip'}], ['step', 12]], setup=state2,
        setup_spec=spec((0, 5), (2, 7)) + [{'op': 'state', 'state': 2}], only_recs=POP)

    # ---- the quick-save hold (comp 16): press + hold inside its collision rect; the animation then asks for QuickSave (2, 13)
    add('qs_hold', [['pc', 'press', 16, 0], ['step', 50]])
    # (a release before the hold is long enough hands the gesture to the world arm - cursor move + OK press, the page's - so those scenarios
    # end with the finger down; a long hold's release is the HUD's own: InitSaveFrame @0x93e64)
    add('qs_short_hold', [['pc', 'press', 16, 0], ['step', 12]])
    add('qs_release_late', [['pc', 'press', 16, 0], ['step', 26], ['pc', 'release', 16, 0], ['step', 6]])
    add('qs_drag_out', [['pc', 'press', 16, 0], ['step', 10], ['drag', 200, 120], ['step', 8]])
    add('qs_outside', [['press', 200, 120], ['step', 40]])
    return S, game


def strings_doc(game):
    """The CSV strings the collect popup reads (the guest's own tables), for the ids the scenarios use."""
    G = game.G
    csv = G.r32(G.cGVar + 0xa8)
    hx = lambda p: G.cstr(G.r32(p)).hex()  # noqa: E731
    items, chars, profiles, keywords, missions = G.r32(csv + 0x24), G.r32(csv + 0x1c), G.r32(csv + 0x20), G.r32(csv + 0x34), G.r32(csv + 0x40)
    return {
        'items': {str(i): hx(items + 16 * i + 8) for i in (0, 1, 5, 33, 120, 179)},
        'chars': {str(i): hx(chars + 0x18 * i + 0xc) for i in range(9)},
        'profiles': {str(i): hx(profiles + 16 * i + 4) for i in (3, 30)},
        'keywords': {str(i): hx(keywords + 16 * i + 8) for i in (7, 90)},
        'missions': {str(i): hx(missions + 12 * i) for i in (1, 9)},
    }


if __name__ == '__main__':
    out, game = main()
    for name, doc in out.items():
        with open(os.path.join(OUT, 'hud2-%s.json' % name), 'w') as f:
            json.dump(doc, f, separators=(',', ':'))
    if not os.environ.get('ROP4_HUD2_ONLY'):
        with open(os.path.join(OUT, 'hud2-strings.json'), 'w') as f:
            json.dump(strings_doc(game), f, separators=(',', ':'))
