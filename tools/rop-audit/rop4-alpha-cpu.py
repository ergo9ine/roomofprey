#!/usr/bin/env python3
"""rop4-alpha-cpu.py - the RoP4 alpha-line text (ops 55..57: SetPrintAlphaLine @0x807c8, SetPrintAlphaEachLine @0x8079c,
SetNextAlphaLine @0x85234, InitPrintAlphaLine @0x851b0, DrawAlphaLine @0x852d4, the TickMovie arm @0x86e88 and the MovieSkip arm
@0x86a40) frame by frame on the real instruction words, and the counted wait of op 65 (TickMovie @0x87104 / MovieSkip @0x869d4).
Per frame: TickMovie return + the cells (n, current line, per-line state / counter, text box cells) + the DrawTextEvent3 /
EFont::SetAlpha stream of DrawAlphaLine.

    python3 tools/rop-audit/rop4-alpha-cpu.py [out.json]
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_event_guest import EventGuest  # noqa: E402
from rop4_text_guest import s16, s32, s8, ROOT  # noqa: E402

OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text', 'alpha-vectors.json')
STRINGS = [b'a' * 30 + b' hello world text', b'second line of text goes here and goes on for quite a while until it wraps', b'third', b'x', b'z' * 60]


def main(out):
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    rec = []
    alpha = [255]
    g.stub('x', mangled='_ZN6Camera7IsEffOnEv', fn=lambda mu: g.ret(0))

    def setalpha(mu):
        alpha[0] = g.reg(1) & 0xff
        g.ret(0)
    g.stub('x', mangled='_ZN5EFont8SetAlphaEh', fn=setalpha)

    def clen(p):
        n = 0
        while g.r8(p + n):
            n += 1
        return n

    def dte3(mu):
        rec.append([s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(1)), s32(g.sp_arg(2)), s32(g.sp_arg(3)), s32(g.sp_arg(4)),
                    g.r32(g.efont + 4) & 0xffffff, alpha[0], clen(g.sp_arg(0))])
        g.ret(0)
    g.stub('x', mangled='_ZN5EFont14DrawTextEvent3EiiiPciiii', fn=dte3)
    g.set_view(275, 206)
    g.set_strings(STRINGS)
    em = g.em

    def cells():
        return [s16(g.r16(em + 0xc8)), s8(g.r8(em + 0x374)), s8(g.r8(em + 0x375)), g.r16(em + 0x376),
                [s8(g.r8(em + 0x38d + i)) for i in range(3)], [g.r8(em + 0x38a + i) for i in range(3)],
                s16(g.r16(em + 0x32a)), s32(g.r32(em + 0x34c)), s32(g.r32(em + 0x334)), g.r8(em + 0x7c5), s8(g.r8(em + 0x390)),
                [s16(g.r16(em + 0x384 + 2 * i)) for i in range(3)]]
    runs = []
    for op in (0x37, 0x38, 0x39):
        n = op - 0x36
        for flag in (0, 1):
            for hold in (2, 5, 12):
                for ids in ((0, 1, 2), (3, 4, 0), (2, 3, 1)):
                    for sched in ((), ((3, 'key'),), ((2, 'key'), (9, 'key'), (30, 'key'), (80, 'key')), ((6, 'skip'),), ((1, 'key'), (2, 'key'), (3, 'key'), (4, 'key'), (5, 'key'), (6, 'key'), (7, 'key'))):
                        g.call('_ZN8EventMgr11InitTextBoxEv', g.em)
                        g.call('_ZN8EventMgr18InitPrintAlphaLineEv', g.em)
                        g.w8(em + 0x7c5, 0)
                        g.w8(em + 0x375, 0)
                        g.w16(em + 0xc8, op)
                        for i, b in enumerate([flag, hold, ids[0], ids[1], ids[2]]):
                            g.w8(em + 0xd6 + i, b)
                        g.call('_ZN8EventMgr17SetPrintAlphaLineEv', em)
                        trace = [['init', cells()]]
                        keys = dict(sched)
                        for f in range(150):
                            rec.clear()
                            act = keys.get(f)
                            if act == 'key':
                                g.call('_ZN8EventMgr16SetNextAlphaLineEv', em)
                            if act == 'skip':
                                g.w8(em + 0x7c5, 1)
                            r = g.call('_ZN8EventMgr9TickMovieEv', em)
                            cs = cells()
                            if cs[0] == -1:
                                trace.append([f, act, r, cs, []])
                                break
                            g.call('_ZN8EventMgr13DrawAlphaLineEP11SDKGraphics', em, g.gfx)
                            trace.append([f, act, r, cells(), [list(x) for x in rec]])
                        runs.append({'op': op, 'flag': flag, 'hold': hold, 'ids': list(ids[:n]), 'sched': [list(x) for x in sched], 'trace': trace})
    # op 65 counted wait: TickMovie arm @0x87104 / MovieSkip @0x869d4
    counted = []
    for cnt in (0, 1, 2, 5):
        for skipAt in (None, 1, 3):
            g.w16(em + 0xc8, 0x41)
            g.w32(em + 0xc4, cnt)
            g.w8(em + 0x7c5, 0)
            tr = []
            for f in range(12):
                if skipAt == f:
                    g.w8(em + 0x7c5, 1)
                r = g.call('_ZN8EventMgr9TickMovieEv', em)
                tr.append([f, r, s16(g.r16(em + 0xc8)), s32(g.r32(em + 0xc4)), g.r8(em + 0x7c5)])
                if s16(g.r16(em + 0xc8)) == -1:
                    break
            counted.append({'count': cnt, 'skipAt': skipAt, 'trace': tr})
    res = {'view': [275, 206], 'strings': [s.hex() for s in STRINGS], 'runs': runs, 'counted': counted}
    with open(out, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', out, len(runs), 'runs', sum(len(r['trace']) for r in runs), 'frames')


def main_blend(out):
    """EFont::SetAlpha(a) + DrawSDKString of white text over random RGB565 backgrounds: the solid glyph pixel the MX engine writes."""
    import random
    import collections
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    b = b'HI'
    sdk = g.alloc(0x40)
    g.call('_ZN9SDKStringC1EPc', sdk, g.put_cstr(b))
    rnd = random.Random(11)
    rows = []
    for k in range(600):
        bg = rnd.randrange(0x10000) if k >= 40 else (0x0000, 0xffff, 0x8410, 0xf800, 0x07e0, 0x001f)[k % 6]
        a = rnd.randrange(256) if k >= 40 else (0, 1, 15, 16, 17, 31, 32, 127, 128, 254, 255)[k % 11]
        g.clear_fb(bg)
        g.call('_ZN5EFont8SetAlphaEh', g.efont, a)
        g.call('_ZN5EFont13DrawSDKStringEiiiP9SDKStringiiiiiibbb', g.efont, 100, 50, 200, sdk, 0, 0, len(b), 0, 0xffffff, 0x222222, 0, 0, 1)
        px = [v for v in collections.Counter(g.fb_pixels()) if v != bg]
        rows.append([bg, a, px[0] if px else None, len(px)])
    g.call('_ZN5EFont8SetAlphaEh', g.efont, 0xff)
    with open(out, 'w') as _f:
        json.dump({'fore': 0xffffff, 'rows': rows}, _f, separators=(',', ':'))
    print('wrote', out, len(rows))


def main_popup(out):
    """The op 74 popup: SetTextPopup(token0, token1, 4) @0x80540 cells and the DrawText mode 4 stream (DrawTextFrame @0x841f0 /
    @0x8403c: EFont::SetOutColorType + DrawOutText3 per line) for a component-0x18 position / action sweep."""
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    rec = []

    def clen(p):
        n = 0
        while g.r8(p + n):
            n += 1
        return n
    g.stub('x', mangled='_ZN5EFont15SetOutColorTypeEa', fn=lambda mu: (rec.append(['color', s8(g.reg(1))]), g.ret(0)))

    def dot3(mu):
        rec.append(['out', s32(g.reg(1)), s32(g.reg(2)), clen(g.reg(3)), s32(g.sp_arg(0)), s32(g.sp_arg(1)), s32(g.sp_arg(2)), s32(g.sp_arg(3))])
        g.ret(0)
    g.stub('x', mangled='_ZN5EFont12DrawOutText3EiiPciiii', fn=dot3)
    g.stub('x', mangled='_ZN8EvtPopup12DrawEvtPopupEP11SDKGraphics', fn=lambda mu: (rec.append(['evtpopup']), g.ret(0)))
    em = g.em
    strings = [b'Chapter One', b'The beginning of everything', b'x', b'']
    g.set_strings(strings)
    runs = []
    for mw, mh in ((275, 206), (800, 240)):
        g.set_view(mw, mh)
        for ids in ((0, 1), (2, 0), (1, 2)):
            for posx in (-20, 0, 77, 200):
                for act in (0, 1, 2):
                    g.ui_ret['_ZN9BaseFrame24UI_GetComponentPositionXEsb'] = posx & 0xffffffff
                    g.ui_ret['_ZN9BaseFrame21UI_GetComponentActionEs'] = act
                    g.call('_ZN8EventMgr11InitTextBoxEv', em)
                    g.w16(em + 0xc8, 0x4a)
                    g.call('_ZN8EventMgr12SetTextPopupEhhs', em, ids[0], ids[1], 4)
                    cells = [s16(g.r16(em + 0x32a)), s16(g.r16(em + 0x322)), s16(g.r16(em + 0x32c)), s32(g.r32(em + 0x338)), s32(g.r32(em + 0x364)),
                             s32(g.r32(em + 0x35c)), s32(g.r32(em + 0x334)), g.r8(em + 0x324), g.r8(em + 0x344)]
                    rec.clear()
                    g.call('_ZN8EventMgr8DrawTextEP11SDKGraphics', em, g.gfx)
                    runs.append({'view': [mw, mh], 'ids': list(ids), 'posx': posx, 'act': act, 'cells': cells, 'draw': [list(x) for x in rec if x[0] != 'evtpopup'],
                                 'calls': [c[0] for c in g.calls[-6:]]})
    with open(out, 'w') as _f:
        json.dump({'strings': [x.hex() for x in strings], 'runs': runs}, _f, separators=(',', ':'))
    print('wrote', out, len(runs))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'popup':
        main_popup(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(OUT), 'popup-vectors.json'))
    elif len(sys.argv) > 1 and sys.argv[1] == 'blend':
        main_blend(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(OUT), 'alpha-blend-vectors.json'))
    else:
        main(sys.argv[1] if len(sys.argv) > 1 else OUT)
