#!/usr/bin/env python3
"""rop3-dialogue-cpu.py — run the RoP3 guest's dialogue textbox (EventMgr_setTextScript
/ setTextBox / tickMovie / tickTextBox / keyPressedInTextBox / drawText and the HF_*
drawer) on the real instruction words and write the golden vectors that
tests/rop3-parity-dialogue.test.js replays through src/render/rop3/textbox.js.

    python3 tools/rop-audit/rop3-dialogue-cpu.py [tests/fixtures/rop3-parity-dialogue/native-vectors.json]

Corpus: every scene string of public/assets3/maps.json (CP949 round-trip).
For EVERY string (unique, first-occurrence order):
  - spans at the mode-0 ladder (wrap 220, 3 lines) and the op48/54 ladder
    (wrap 200, 5 lines): HF_GetByteLenPrintableForPanicR @0x6350c page walk;
  - the fully-drawn page pixels (HF_DrawTextAnchorH2ForPanicR @0x6631c at the
    mode-0 pen (10, lcdH-70), pause skip high), SHA-1 of the sorted
    "x,y,rrggbb" list per page, base colour #c7c1b8 (HF_SetColor @0x47530).
For a SAMPLE (every string with a speed/look/pause char or ASCII, plus a
stride over the rest) the whole machine runs frame by frame through
EventMgr_tickMovie @0x49d48 + EventMgr_drawText @0x48874 with OK pressed only
when the box waits (paused, or page fully typed): per frame the cursor,
page start, page length, pause state, speed mode, talker motion, dwell, and
the chrome calls (DM_FillRectBlendingRGB / DM_DrawEffect / Gbm_DrawGbmImg).

Stubbed (recorded, never guessed): EventMgr_getString/getStringSize (the
string under test), the art blitters (DM_DrawEffect, Gbm_DrawGbmImg,
DM_FillRect*), the face/close-image loaders, Map_getShow* (a 240x400 show
rect), MenuFrame_DrawPopupY, EventMgr_drawNameBox / drawNormalFace.
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_dlg_guest import Guest3, ROOT, s8, s16, s32  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-dialogue', 'native-vectors.json')
LCD_W, LCD_H = 240, 400


class Dlg(Guest3):
    def __init__(self, keep=(), real_fb=False):
        super().__init__(rgb_pixels=not real_fb)
        if real_fb:
            self.dm_init()
        self.keep = set(keep)
        self.hf_init()
        self.em = self.syms['_eventManager']
        self.lcd = self.syms['_lcdG']
        self.w16(self.lcd + 0x4c, LCD_W)
        self.w16(self.lcd + 0x4e, LCD_H)
        self.w16(self.lcd + 0x48, LCD_W // 2)
        self.w16(self.lcd + 0x4a, LCD_H // 2)
        self.w8(self.syms['_isTouchPhone'], 1)
        self.px = []
        self.calls = []
        self.text = b''
        self.text_ptr = 0
        self.stub('HF_DrawPixel', self._pix)
        self.stub('DM_GET_FRAME_BUFFER_INFO', self._fb)
        self.stub('EventMgr_getString', lambda mu: self.ret(self.text_ptr))
        self.stub('EventMgr_getStringSize', lambda mu: self.ret(len(self.text) + 1))
        self.stub('EventMgr_getTextScriptToken', lambda mu: self.ret(0))
        self.stub('EventMgr_freeCloseImage', lambda mu: self.ret(0))
        self.stub('EventMgr_loadCloseImage', lambda mu: self.ret(0))
        self.stub('EventMgr_drawNormalFace', lambda mu: self._rec(['face']))
        self.stub('EventMgr_drawNameBox', lambda mu: self._rec(['nameBox', s16(self.reg(0)), s16(self.reg(1)), s32(self.reg(2)), s32(self.reg(3))]))
        self.stub('EventMgr_isSelectPopup', lambda mu: self.ret(0))
        self.stub('DM_FillRectBlendingRGB', lambda mu: self._rec(['blend', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), s32(self.sp_arg(1)), self.sp_arg(2) & 0xffffff]))
        self.stub('DM_FillRectRGB', lambda mu: self._rec(['fill', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), s32(self.sp_arg(1)) & 0xffffff]))
        self.stub('EventMgr_drawDnArrow', lambda mu: self._rec(['arrow', s16(self.reg(0)), s16(self.reg(1))]))
        self.stub('EventMgr_drawContinue', lambda mu: self._rec(['continue', s16(self.reg(0)), s16(self.reg(1))]))
        self.stub('HF_DrawItemTextOutlineH2', lambda mu: self._rec(['itemText', s16(self.reg(1)), s16(self.reg(2)), s32(self.reg(3))]))
        self.stub('Gbm_DrawGbmImg', lambda mu: self._rec(['gbm', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0))]))
        self.stub('Map_getShowX', lambda mu: self.ret(0))
        self.stub('Map_getShowY', lambda mu: self.ret(0))
        self.stub('Map_getShowW', lambda mu: self.ret(LCD_W))
        self.stub('Map_getShowH', lambda mu: self.ret(LCD_H))
        self.stub('MenuFrame_DrawPopupY', lambda mu: self._rec(['popupY', s32(self.reg(0))]))
        # a fake _cGUIImage Gbm: 31 children of 0x18 bytes with the served dims
        import json as _j
        with open(os.path.join(ROOT, 'public', 'assets3', 'manifest.json'), encoding='utf8') as _f:
            man = _j.load(_f)
        rec = [r for r in man['records'] if r.get('name') == 'i/MGR_GUI'][0]
        dims = {i['id']: (i['width'], i['height']) for i in man['images']}
        kids = [dims[i] for i in rec['imageIds']]
        arr = self.alloc(0x18 * len(kids))
        for k, (w, h) in enumerate(kids):
            self.w16(arr + 0x18 * k + 0, k)  # child tag (read back by the DM_DrawEffect stub)
            self.w16(arr + 0x18 * k + 2, w)
            self.w16(arr + 0x18 * k + 4, h)
        gui = self.syms['_cGUIImage']
        self.w32(gui, arr)
        self.w16(gui + 4, len(kids))
        self.gui_arr = arr

    def stub(self, name, fn):
        if name in getattr(self, 'keep', ()):
            return
        super().stub(name, fn)

    def _rec(self, entry):
        self.calls.append(entry)
        self.ret(0)

    def _pix(self, mu):
        self.px.append((s32(self.sp_arg(2)), s32(self.sp_arg(3)), self.r32(self.syms['_fontColor']) & 0xffffff))
        self.ret(0)

    def _fb(self, mu):
        o = self.reg(0)
        self.uc.mem_write(o, b'\0' * 24)
        self.w32(o + 8, LCD_W)
        self.w32(o + 12, LCD_H)
        self.ret(0)

    def set_text(self, b):
        self.text = b
        self.text_ptr = self.put_cstr(b)

    # ------------------------------------------------------------- HF level
    def spans(self, width, lines):
        out, start = [], 0
        n = len(self.text)
        while start < n and len(out) < 200:
            ln = s32(self.call('HF_GetByteLenPrintableForPanicR', self.text_ptr, n, start, width, lines))
            out.append(ln)
            if ln <= 0:
                break
            start += ln
        return out

    def draw_page(self, start, end, x, y, width, anchor):
        self.px = []
        self.w8(self.syms['_iPauseSkipCnt'], 0x7f)
        self.call('HF_SetColor', 0xc7c1b8)
        self.call('HF_DrawTextAnchorH2ForPanicR', 0, x, y, width, self.text_ptr, start, 0, end, anchor)
        self.w8(self.syms['_iPauseSkipCnt'], 0)
        return sorted(set(self.px))


    # ------------------------------------------------------------ machine
    EM = {'cursor': (0x98, 4), 'start': (0x90, 4), 'pagelen': (0x9c, 4), 'dwell': (0x80, 4),
          'speed': (0x8a, 1), 'motion': (0xc0, 1), 'id': (0x86, 2), 'mode': (0x84, 2)}

    def em_get(self, k):
        off, n = self.EM[k]
        a = self.em + off
        return s32(self.r32(a)) if n == 4 else (s16(self.r16(a)) if n == 2 else s8(self.r8(a)))

    def run_box(self, op, operands, key_policy='wait', frames=400):
        mf = self.call('MainFrame_Get')
        self.call('EventMgr_initTextBox')
        self.w8(self.em + 0x17, 0)
        self.w8(self.em + 0xbc, 0)
        self.w8(self.em + 0x8, op)
        self.w8(self.em + 0xc0, 0)  # talker motion: the box under test starts at motion 0
        self.w8(self.em + 0xc1, 0)
        for k, v in enumerate(operands):
            self.w8(self.em + 0xe + k, v)
        self.call('EventMgr_setTextScript', op)
        trace = []
        page_frames = 0
        last_start = -1
        for f in range(frames):
            self.w32(mf, f)
            self.call('EventMgr_tickMovie')
            if self.em_get('id') < 0:
                trace.append(['closed', f])
                break
            self.px, self.calls = [], []
            self.call('EventMgr_drawText')
            st = self.em_get('start')
            page_frames = page_frames + 1 if st == last_start else 1
            last_start = st
            pause = s8(self.r8(self.syms['_iPauseState']))
            row = [f, self.em_get('cursor'), st, self.em_get('pagelen'), pause, self.em_get('speed'),
                   self.em_get('motion'), self.em_get('dwell'), pixhash(sorted(set(self.px)))[:12],
                   [c for c in self.calls if c[0] in ('arrow', 'continue', 'blend', 'itemText', 'gbm', 'nameBox', 'popupY', 'fill')]]
            press = False
            if key_policy == 'wait':
                press = pause == 1 or self.em_get('cursor') >= self.em_get('pagelen')
            elif key_policy == 'early':
                press = page_frames == 2 or pause == 1 or self.em_get('cursor') >= self.em_get('pagelen')
            if press:
                self.call('EventMgr_keyPressedInTextBox')
                row.append('key')
            trace.append(row)
        return trace


def pixhash(px):
    return hashlib.sha1(';'.join('%d,%d,%06x' % p for p in px).encode()).hexdigest()


def main():
    d = Dlg()
    import json as _j
    with open(os.path.join(ROOT, 'public', 'assets3', 'maps.json'), encoding='utf8') as _f:
        maps = _j.load(_f)
    seen, corpus = set(), []
    for sc in maps['scenes']:
        for e in sc['strings']['entries']:
            t = e['text']
            if t in seen:
                continue
            seen.add(t)
            corpus.append(t)
    eng = list(d.raw[0xa808c - 0x1000:0xa808c - 0x1000 + 0x5e])
    rows = []
    reuse = os.environ.get('ROP3_DLG_REUSE_CORPUS')  # dev: reuse a previous run's corpus rows
    if reuse:
        with open(reuse, encoding='utf8') as _f:
            rows = _j.load(_f)['corpus']
        assert [r['text'] for r in rows] == corpus
    for i, t in enumerate(corpus if not reuse else []):
        b = t.encode('cp949')
        d.set_text(b)
        sp0 = d.spans(LCD_W - 20, 3)
        sp2 = d.spans(LCD_W - 40, 5)
        hashes, pos = [], 0
        for ln in sp0:
            hashes.append(pixhash(d.draw_page(pos, pos + ln, 10, LCD_H - 70, LCD_W - 20, 0)))
            pos += ln
        rows.append({'text': t, 'spans220x3': sp0, 'spans200x5': sp2, 'pix220': hashes})
        if i % 1000 == 0:
            print(i, len(corpus), file=sys.stderr)
    import random
    rnd = random.Random(3)
    pick = []
    for i, t in enumerate(corpus):
        if ("'" in t or '#' in t) and len(pick) < 400:
            pick.append(i)
    for i, t in enumerate(corpus):
        if '`' in t and i not in pick and len([p for p in pick if '`' in corpus[p]]) < 250:
            pick.append(i)
    pick += [i for i in rnd.sample(range(len(corpus)), 250) if i not in pick]
    machine = []
    plan = [(56, [0, 0], 'wait'), (56, [0, 0], 'early')]
    for n, i in enumerate(pick):
        b = corpus[i].encode('cp949')
        d.set_text(b)
        runs = list(plan)
        if n % 4 == 0:
            runs += [(48, [0, 20], 'wait'), (54, [0, 1], 'wait'), (55, [3, 0, 30], 'wait'), (60, [0], 'wait')]
        if n % 4 == 1:
            runs += [(48, [0, 1], 'early'), (55, [0, 0, 1], 'wait'), (55, [1, 0, 30], 'wait')]
        for op, ops, pol in runs:
            machine.append({'i': i, 'op': op, 'operands': ops, 'policy': pol, 'trace': d.run_box(op, ops, pol)})
    keep = {'blend', 'arrow', 'continue', 'gbm'}

    def norm(tr):
        return [r if r[0] == 'closed' else r[:9] + [[c for c in r[9] if c[0] in keep]] + r[10:] for r in tr]
    compact = []
    for k, m in enumerate(machine):
        tr = norm(m['trace'])
        e = {'i': m['i'], 'op': m['op'], 'operands': m['operands'], 'policy': m['policy'], 'frames': len(tr),
             'sha1': hashlib.sha1(json.dumps(tr, separators=(',', ':')).encode()).hexdigest()}
        if k < 160:
            e['trace'] = tr
        compact.append(e)
    out = {
        'source': {'sha256': hashlib.sha256(d.raw).hexdigest(), 'lcd': [LCD_W, LCD_H]},
        'iWidthEng': eng,
        'notes': 'Generated by tools/rop-audit/rop3-dialogue-cpu.py (unicorn over guest3.arm32). corpus: every unique scene string of public/assets3/maps.json; machine: tickMovie+drawText+keyPressedInTextBox frame traces [frame,cursor,pageStart,pageLen,pauseState,speed(s8),motion,dwell,pixSha1[:12],chrome(blend/arrow/continue/gbm),key?], sha1 over the JSON of the whole trace.',
        'corpus': rows,
        'machine': compact,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf8') as _f:
        json.dump(out, _f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', OUT, len(rows))


if __name__ == '__main__':
    main()
