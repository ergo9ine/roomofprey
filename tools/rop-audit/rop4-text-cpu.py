#!/usr/bin/env python3
"""rop4-text-cpu.py - run the RoP4 guest's EFont layout routines (GetByteLenPrintable @0x7c22c,
GetLineCount @0x7c464, GetNextLenEvent @0x7c0c0, GetNextWordEvent @0x7bdbc, GetRealEngWidth
@0x7bf9c / MX_fntGetStringWidth @0x3fd60) on the real instruction words over the whole
scenario text corpus and write tests/fixtures/rop4-parity-text/layout-vectors.json.

    python3 tools/rop-audit/rop4-text-cpu.py layout [out.json]

Corpus: every unique string of public/assets4/scenario.json (172 scenes + 139 system banks),
the CP949 bytes as stored (NUL stripped).
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_text_guest import TextGuest, ROOT, s32, s16, s8, A  # noqa: E402

OUT_DIR = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text')


def corpus():
    with open(os.path.join(ROOT, 'public', 'assets4', 'scenario.json'), encoding='utf8') as _f:
        s = json.load(_f)
    seen, out = set(), []
    for bank in s['scenes'] + s['systemBanks']:
        for e in bank['strings']['entries']:
            h = e['hex']
            if h in seen:
                continue
            seen.add(h)
            b = bytes.fromhex(h)
            assert b[-1] == 0, e
            out.append(b[:-1])
    return out


class Layout(TextGuest):
    def sdkstring(self, b):
        s = self.alloc(0x40)
        self.call('_ZN9SDKStringC1EPc', s, self.put_cstr(b))
        return s


def sha(o):
    return hashlib.sha1(json.dumps(o, separators=(',', ':')).encode()).hexdigest()


def main_layout(out):
    g = Layout()
    # MX widths of every byte (the oracle behind EFONT_ENG_WIDTHS)
    eng = [s32(g.call('_ZN5EFont15GetRealEngWidthEP9SDKStrings', g.efont, g.sdkstring(bytes([c, 0x41])), 0)) for c in range(0x20, 0x7f)]
    eng_all = [s32(g.call('_ZN5EFont15GetRealEngWidthEP9SDKStrings', g.efont, g.sdkstring(bytes([c, 0x41])), 0)) for c in range(0, 0x80)]
    cps = corpus()
    widths = [30, 60, 100, 140, 200, 260, 310, 326, 360]
    lines = [1, 2, 3, 5]
    spans = {}
    for k, b in enumerate(cps):
        s = g.sdkstring(b)
        row = {}
        for w in widths:
            for ln in lines:
                out_spans, pos = [], 0
                for _ in range(400):
                    n = s32(g.call('_ZN5EFont19GetByteLenPrintableEP9SDKStringiiii', g.efont, s, len(b), pos, w, ln))
                    out_spans.append(n)
                    if n <= 0:
                        break
                    pos += n
                row['%d/%d' % (w, ln)] = out_spans
            row['lc%d' % w] = s32(g.call('_ZN5EFont12GetLineCountEP9SDKStringii', g.efont, s, len(b), w))
        spans[k] = row
        if k % 500 == 0:
            print(k, len(cps), file=sys.stderr)
    # GetNextLenEvent / GetNextWordEvent / GetWidth at page starts and inside the string
    ev = []
    for k, b in enumerate(cps):
        if k % 3:
            continue
        s = g.sdkstring(b)
        starts = [0]
        pos = 0
        for n in spans[k]['200/3'][:-1]:
            pos += n
            starts.append(pos)
        row = []
        for st in starts[:4]:
            for cur in (0, 1, 2, 3, 7, max(len(b) // 2 - st, 0)):
                for flag in (0, 1):
                    row.append(['len', st, cur, flag, s32(g.call('_ZN5EFont15GetNextLenEventEP9SDKStringiiib', g.efont, s, len(b), st, cur, flag))])
                row.append(['word', st, cur, s32(g.call('_ZN5EFont16GetNextWordEventEP9SDKStringiii', g.efont, s, len(b), st, cur))])
            for w in (0, 60, 140, 260):
                for b3 in (0, 1):
                    row.append(['gw', st, w, b3, s32(g.call('_ZN5EFont8GetWidthEP9SDKStringiiib', g.efont, s, len(b), st, w, b3))])
        ev.append([k, row])
    def row_list(k):
        r = spans[k]
        return [r['%d/%d' % (w, ln)] for w in widths for ln in lines] + [r['lc%d' % w] for w in widths]
    res = {
        'source': {'bin': 'libroomofprey4.arm32', 'sha256': hashlib.sha256(g.raw).hexdigest()},
        'engWidths20_7e': eng, 'engWidthsAll': eng_all,
        'widths': widths, 'lines': lines,
        'corpus': [b.hex() for b in cps],
        'spanSha1': [sha(row_list(k)) for k in range(len(cps))],
        'spanSample': {str(k): row_list(k) for k in range(0, len(cps), 170)},
        'eventSha1': {str(k): sha(row) for k, row in ev},
        'eventSample': {str(k): row for k, row in ev[::60]},
    }
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', out, len(cps))


def main_draw(out):
    """EFont::DrawTextEvent3/DrawOutText3/DrawBoldText3 -> DrawSDKString @0x7c6d8 with SDKUtils::drawSubString
    stubbed to record [idx, count, x, y] + the live MX state (property 0, fore, bold) and EventMgr::SetTextSpeed /
    SetTalkerMotion / PauseText recorded: the placement / control-code / colour oracle of the port's drawSDKString."""
    from rop4_event_guest import EventGuest
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    sf = g.r32(g.r32(g.impl + 0x15c))
    MXO = g.r32(sf + 0x20)
    H = g.r32(MXO + 0x44)
    rec = []

    def sub(mu):
        rec.append(['d', s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(0)), g.r8(H + 0x28), g.r32(MXO + 0x5c) & 0xffffff, g.r32(MXO + 0x60) & 0xffffff, g.uc.reg_read(A.UC_ARM_REG_R6), g.uc.reg_read(A.UC_ARM_REG_R7)])
        g.ret(0)
    g.stub('x', mangled='_ZN8SDKUtils13drawSubStringEP9SDKStringiiiii', fn=sub)
    g.stub('x', mangled='_ZN8EventMgr12SetTextSpeedEa', fn=lambda mu: (rec.append(['speed', s8(g.reg(1))]), g.ret(0)))
    g.stub('x', mangled='_ZN8EventMgr15SetTalkerMotionEa', fn=lambda mu: (rec.append(['look', s8(g.reg(1))]), g.ret(0)))
    g.stub('x', mangled='_ZN8EventMgr9PauseTextEbi', fn=lambda mu: (rec.append(['pause', g.reg(1) & 1, s32(g.reg(2))]), g.ret(0)))
    cps = corpus()
    import random
    rnd = random.Random(4)
    sample = [k for k, b in enumerate(cps) if any(c in b for c in b';&|${}`#>_') or b'\x20' in b][:int(os.environ.get("ROP4_DRAW_N", "1500"))] + rnd.sample(range(len(cps)), int(os.environ.get("ROP4_DRAW_N", "1500")))
    rows = []
    for k in sample:
        b = cps[k]
        sp = g.put_cstr(b)
        pages, pos = [], 0
        s = g.sdkstring(b)
        for _ in range(60):
            n = s32(g.call('_ZN5EFont19GetByteLenPrintableEP9SDKStringiiii', g.efont, s, len(b), pos, 200, 3))
            if n <= 0:
                break
            pages.append(pos)
            pos += n
        for case in range(4):
            start = pages[min(case, len(pages) - 1)] if pages else 0
            span = (pages[1] if len(pages) > 1 else len(b)) if case == 0 else len(b)
            end = len(b) if case % 2 == 0 else max(start + 1, (start + len(b)) // 2)
            mode = case % 3
            pc = case % 3
            fcol, bcol = (0xc7c1b8, 0x3b352c) if case < 2 else (0xffffff, 0x000000)
            variant = ['text', 'out', 'bold'][case % 3] if case < 3 else 'text'
            rec.clear()
            g.w8(g.efont + 0xe, pc)
            g.w32(g.efont + 4, fcol)
            g.w32(g.efont + 8, bcol)
            # DrawTextEvent3 (sb=0,fp=0,ip=1) / DrawOutText3 (sb=1) / DrawBoldText3 (fp=1)
            try:
                if variant == 'text':
                    g.call('_ZN5EFont14DrawTextEvent3EiiiPciiii', g.efont, 200, 60, 170, sp, start, 0, end, mode)
                elif variant == 'out':
                    g.call('_ZN5EFont12DrawOutText3EiiPciiii', g.efont, 200, 60, sp, 170, start, 0, end) if False else g.call('_ZN5EFont13DrawSDKStringEiiiP9SDKStringiiiiiibbb', g.efont, 200, 60, 170, s, start, 0, end, mode, fcol, bcol, 1, 0, 1)
                else:
                    g.call('_ZN5EFont13DrawSDKStringEiiiP9SDKStringiiiiiibbb', g.efont, 200, 60, 170, s, start, 0, end, mode, fcol, bcol, 0, 1, 1)
            except RuntimeError as e:
                rows.append({'k': k, 'case': case, 'err': str(e)[:80]})
                continue
            rows.append({'k': k, 'case': case, 'start': start, 'end': end, 'mode': mode, 'pc': pc, 'variant': variant,
                         'fcol': fcol, 'bcol': bcol, 'rec': [list(r) for r in rec], 'ctl': 1})
    res = {'corpus': {str(k): cps[k].hex() for k in set(r['k'] for r in rows)}, 'rows': rows}
    with open(out, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', out, len(rows))


def main_pixels(out):
    """The REAL pixel path: EFont::DrawSDKString -> SDKUtils::drawSubString -> SDKGraphics::drawMXFont ->
    MX_fntDrawString over a real SDKGraphics/SDKImage; the whole RGB565 frame is hashed per case."""
    from rop4_event_guest import EventGuest
    import random
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    cps = corpus()
    rnd = random.Random(5)
    n = int(os.environ.get('ROP4_PIX_N', '400'))
    sample = [k for k, b in enumerate(cps) if any(c in b for c in b';&|${}`#>_')][:n // 2] + rnd.sample(range(len(cps)), n // 2)
    rows = []
    for k in sample:
        b = cps[k]
        s = g.sdkstring(b)
        for case in range(3):
            variant = ['text', 'out', 'bold'][case]
            fcol, bcol = [(0xc7c1b8, 0x3b352c), (0xffffff, 0x222222), (0xd78330, 0x000000)][case]
            mode = case
            g.clear_fb(0x0841)
            g.w8(g.efont + 0xe, 0)
            g.w32(g.efont + 4, fcol)
            g.w32(g.efont + 8, bcol)
            end = len(b)
            try:
                g.call('_ZN5EFont13DrawSDKStringEiiiP9SDKStringiiiiiibbb', g.efont, 190, 30, 160, s, 0, 0, end, mode, fcol, bcol, 1 if variant == 'out' else 0, 1 if variant == 'bold' else 0, 1)
            except RuntimeError as e:
                rows.append({'k': k, 'case': case, 'err': str(e)[:80]})
                continue
            raw = bytes(g.uc.mem_read(g.pix, g.lcd[0] * g.lcd[1] * 2))
            rows.append({'k': k, 'case': case, 'variant': variant, 'mode': mode, 'fcol': fcol, 'bcol': bcol,
                         'sha1': hashlib.sha1(raw).hexdigest(), 'n': sum(1 for i in range(0, len(raw), 2) if raw[i:i + 2] != b'\x41\x08')})
    res = {'bg': 0x0841, 'lcd': list(g.lcd), 'corpus': {str(k): cps[k].hex() for k in set(r['k'] for r in rows)}, 'rows': rows}
    with open(out, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', out, len(rows))


def main_machine(out):
    """The EventMgr dialogue machine frame by frame: TickTextBox @0x84a50 (-> SetCurLineLength @0x848c4) then
    DrawText @0x842a0 (-> DrawTextFrame @0x83e40 -> EFont::DrawTextEvent3 -> PauseText @0x7f150 at a pause char),
    KeyPressedInTextBox @0x85874 under two key policies. State bytes + the drawSubString stream hash + the
    RGB565 frame hash per frame."""
    from rop4_event_guest import EventGuest
    import random
    g = EventGuest()
    g.call('_ZN8EventMgrC1Ev', g.em)
    g.ui_ret = {}
    g.stub_ui()
    rec = []
    sf = g.r32(g.r32(g.impl + 0x15c))
    MXO = g.r32(sf + 0x20)

    def sub(mu):
        rec.append([s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(0)), g.r8(g.r32(MXO + 0x44) + 0x28), g.r32(MXO + 0x5c) & 0xffffff, g.r32(MXO + 0x60) & 0xffffff])
        g.ret(0)
    g.stub('x', mangled='_ZN8SDKUtils13drawSubStringEP9SDKStringiiiii', fn=sub)
    EMO = [('mode', 0x322, 2), ('id', 0x32a, 2), ('start', 0x334, 4), ('cur', 0x34c, 4), ('plen', 0x350, 4), ('full', 0x324, 1),
           ('speed', 0x326, 1), ('sctr', 0x327, 1), ('page', 0x344, 1), ('lock', 0x35c, 4), ('motion', 0x39c, 2)]

    def state():
        row = []
        for _, o, n in EMO:
            row.append(s32(g.r32(g.em + o)) if n == 4 else s16(g.r16(g.em + o)) if n == 2 else s8(g.r8(g.em + o)))
        row += [s8(g.r8(g.efont + 0xd)), s8(g.r8(g.efont + 0xe))]
        return row
    cps = corpus()
    rnd = random.Random(7)
    pick = [k for k, b in enumerate(cps) if any(c in b for c in b'`#>') and len(b) < 400][:int(os.environ.get('ROP4_MACH_N', '60'))]
    pick += rnd.sample([k for k, b in enumerate(cps) if len(b) < 400], int(os.environ.get('ROP4_MACH_N', '60')))
    if os.environ.get('ROP4_MACH_ONLY'):
        pick = [int(x) for x in os.environ['ROP4_MACH_ONLY'].split(',')]
    keep_all = bool(os.environ.get('ROP4_MACH_ONLY'))
    runs = []
    maps = [(275, 206), (800, 240)]
    frames_max = int(os.environ.get('ROP4_MACH_FRAMES', '220'))
    for k in pick:
        b = cps[k]
        for (opid, mode, maxl, lock) in ((0x3f, 2, 2, -1), (0x3f, 5, 3, -1), (0x40, 8, 3, -1), (0x3f, 1, 2, -1), (0x3f, 9, 2, -1), (0x40, 3, 3, -1)):
            for policy in ('wait', 'early'):
                for mw, mh in maps[:1 if policy == 'early' else 2]:
                    g.set_view(mw, mh)
                    g.w32(g.efont + 4, 0xc7c1b8)
                    g.w32(g.efont + 8, 0x3b352c)
                    g.w8(g.efont + 0xd, 0)
                    g.w8(g.efont + 0xe, 0)
                    g.set_strings([b])
                    g.call('_ZN8EventMgr11InitTextBoxEv', g.em)
                    g.w16(g.em + 0xc8, opid)
                    g.call('_ZN8EventMgr10SetTextBoxEss', g.em, 0, mode)
                    g.w32(g.em + 0x354, maxl)
                    g.w32(g.em + 0x35c, lock)
                    trace, pf, last = [], 0, -1
                    for f in range(frames_max):
                        rec.clear()
                        g.call('_ZN8EventMgr11TickTextBoxEv', g.em)
                        g.call('_ZN8EventMgr8DrawTextEP11SDKGraphics', g.em, g.gfx)
                        st = state()
                        row = [f] + st + [hashlib.sha1(json.dumps(rec, separators=(',', ':')).encode()).hexdigest()[:8]]
                        if os.environ.get('ROP4_MACH_DEBUG'):
                            row.append(json.dumps(rec, separators=(',', ':')))
                        start, cur, plen, efd = st[2], st[3], st[4], st[11]
                        pf = pf + 1 if start == last else 1
                        last = start
                        press = (efd == 1 or cur >= plen) if policy == 'wait' else (pf == 2 or efd == 1 or cur >= plen)
                        if press:
                            g.call('_ZN8EventMgr19KeyPressedInTextBoxEv', g.em)
                            row.append('key')
                            row.append(state())
                        trace.append(row)
                        if s16(g.r16(g.em + 0x32a)) == -1:
                            trace.append(['closed', f])
                            break
                    runs.append({'k': k, 'op': opid, 'mode': mode, 'maxl': maxl, 'lock': lock, 'policy': policy, 'map': [mw, mh], 'n': len(trace),
                                 'sha1': hashlib.sha1(json.dumps(trace, separators=(',', ':')).encode()).hexdigest(),
                                 'trace': trace if (keep_all or len(runs) < 40) else None})
        if len(runs) % 40 == 0:
            print(len(runs), file=sys.stderr)
    res = {'frames': frames_max, 'fields': [n for n, _, _ in EMO] + ['efontPause', 'efontPauseCount'], 'corpus': {str(k): cps[k].hex() for k in set(r['k'] for r in runs)}, 'runs': runs}
    with open(out, 'w') as _f:
        json.dump(res, _f, separators=(',', ':'))
    print('wrote', out, len(runs))


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'layout'
    if mode == 'machine':
        main_machine(sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT_DIR, 'machine-vectors.json'))
    if mode == 'pixels':
        main_pixels(sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT_DIR, 'pixel-vectors.json'))
    if mode == 'draw':
        main_draw(sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT_DIR, 'draw-vectors.json'))
    if mode == 'layout':
        main_layout(sys.argv[2] if len(sys.argv) > 2 else os.path.join(OUT_DIR, 'layout-vectors.json'))
