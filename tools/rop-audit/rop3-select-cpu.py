#!/usr/bin/env python3
"""rop3-select-cpu.py — run the RoP3 guest's choice select (EventMgr_setSelect
@0x430c8, EventMgr_drawSelect @0x491e0 -> EventMgr_drawSelectBar @0x42b54,
EventMgr_checkTouchSelect @0x41dc4) on the real instruction words and write the
golden vectors tests/rop3-parity-select.test.js replays through
src/render/rop3/select.js.

    python3 tools/rop-audit/rop3-select-cpu.py [tests/fixtures/rop3-parity-select/native-vectors.json]

For EVERY select instruction of the corpus (ops 87..90, public/assets3/maps.json,
operands decoded by the port's own width table) at a 240x400 LCD with the
room show rect y = 45 (Map_getShowY):
  - the _evtNtPopup words setSelect leaves (cursor, rows, x, y, width, timer);
  - per cursor value (none = row count, 0..rows-1) the drawSelect primitive
    calls (DM_FillRectBlendingAlphaRGB / DM_FillRectAlphaRGB — Constant_*
    run for real — MenuFrame_drawCMEff args, EventMgr_drawSTimer) and the
    SHA-1 of the HF text pixels;
  - checkTouchSelect over a 4 px grid: the cursor it writes / the OK it posts.
Stubbed: EventMgr_getString/getStringSize (the scene's strings), STimer*,
Gamedata_makeSelectedData, setCenterFace, MenuFrame_changeCMCursorEff,
GameFrame_drawGameBotUI, Map_getShowY, the pixel sinks.
"""
import hashlib
import json
import os
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_dlg_guest import Guest3, ROOT, s16, s32  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-select', 'native-vectors.json')
LCD_W, LCD_H, SHOW_Y = 240, 400, 45


def corpus_selects():
    """Every op 87..90 site, decoded by the port's own opcode walker."""
    js = r"""
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const out = [];
for (const s of m.scenes) {
  const strs = Object.fromEntries(s.strings.entries.map((e) => [e.id, e.text]));
  for (const ch of s.functions.chunks) {
    const d = decodeRoP3FunctionChunk(ch.hex, {});
    for (const ins of d.instructions ?? d) {
      if (ins.opcode >= 87 && ins.opcode <= 90) out.push({ scene: s.id, op: ins.opcode, operands: [...ins.operands], strings: strs });
    }
  }
}
process.stdout.write(JSON.stringify(out));
"""
    res = subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, check=True)
    return json.loads(res.stdout)


class Sel(Guest3):
    def __init__(self):
        super().__init__()
        self.hf_init()
        self.em = self.syms['_eventManager']
        self.pop = self.syms['_evtNtPopup']
        lcd = self.syms['_lcdG']
        self.w16(lcd + 0x4c, LCD_W)
        self.w16(lcd + 0x4e, LCD_H)
        self.w16(lcd + 0x48, LCD_W // 2)
        self.w16(lcd + 0x4a, LCD_H // 2)
        self.w8(self.syms['_isTouchPhone'], 1)
        self.strs = {}
        self.ptrs = {}
        self.calls = []
        self.px = []
        self.stub('HF_DrawPixel', lambda mu: (self.px.append((s32(self.sp_arg(2)), s32(self.sp_arg(3)), self.r32(self.syms['_fontColor']) & 0xffffff)), self.ret(0)))
        self.stub('DM_GET_FRAME_BUFFER_INFO', self._fb)
        self.stub('EventMgr_getString', lambda mu: self.ret(self._ptr(self.reg(0) & 0xff)))
        self.stub('EventMgr_getStringSize', lambda mu: self.ret(len(self.strs.get(self.reg(0) & 0xff, b'')) + 1))
        for name in ('Gamedata_makeSelectedData', 'EventMgr_setCenterFace', 'MenuFrame_changeCMCursorEff',
                     'EventMgr_STimerPause', 'EventMgr_STimerOff', 'EventMgr_closeEvtPopup'):
            self.stub(name, lambda mu: self.ret(0))
        self.stub('EventMgr_STimerOn', lambda mu: self._rec(['timerOn', s32(self.reg(0)), s32(self.reg(2))]))
        self.stub('GameFrame_drawGameBotUI', lambda mu: self.ret(0))
        self.stub('Map_getShowY', lambda mu: self.ret(SHOW_Y))
        self.stub('EventMgr_setTextBox', lambda mu: self._rec(['textBox', self.reg(0) & 0xff, s32(self.reg(1))]))
        self.stub('DM_FillRectBlendingAlphaRGB', lambda mu: self._rec(['blendA', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), s32(self.sp_arg(1)), self.sp_arg(2) & 0xff, self.sp_arg(3) & 0xffffff]))
        self.stub('DM_FillRectAlphaRGB', lambda mu: self._rec(['fillA', s32(self.reg(1)), s32(self.reg(2)), s32(self.reg(3)), s32(self.sp_arg(0)), self.sp_arg(1) & 0xff, self.sp_arg(2) & 0xffffff]))
        # MenuFrame_drawCMEff(struct _SprCMEff by value (17 words: r0-r3 + 13 on the stack), slot, x, y, dir, flags)
        self.stub('MenuFrame_drawCMEff', lambda mu: self._rec(['cmEff', s32(self.sp_arg(13)), s32(self.sp_arg(14)), s32(self.sp_arg(15)), s32(self.sp_arg(16)), s32(self.sp_arg(17))]))
        self.stub('EventMgr_drawSTimer', lambda mu: self._rec(['stimer', s16(self.reg(0)), s16(self.reg(1))]))
        self.okkeys = []
        self.okstub = self.alloc(16)
        self.uc.mem_write(self.okstub, struct.pack('<I', 0xe12fff1e))  # bx lr
        from unicorn import UC_HOOK_CODE
        self.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: self.okkeys.append(s32(self.reg(0))), begin=self.okstub, end=self.okstub)
        self.w32(self.syms['nBASE_KeyPressed'], self.okstub)

    def _ptr(self, i):
        if i not in self.ptrs:
            self.ptrs[i] = self.put_cstr(self.strs.get(i, b''))
        return self.ptrs[i]

    def _rec(self, e):
        self.calls.append(e)
        self.ret(0)

    def _fb(self, mu):
        o = self.reg(0)
        self.uc.mem_write(o, b'\0' * 24)
        self.w32(o + 8, LCD_W)
        self.w32(o + 12, LCD_H)
        self.ret(0)

    def open(self, op, operands, strings):
        self.strs = {int(k): v.encode('cp949') for k, v in strings.items()}
        self.ptrs = {}
        self.calls = []
        self.w8(self.em + 8, op)
        tok_data = self.put_cstr(bytes(operands))
        tok = self.alloc(32)
        self.w32(tok, tok_data)
        self.w32(tok + 8, 0)
        self.call('EventMgr_setSelect', op, tok)
        p = self.pop
        return {
            'cursor': s16(self.r16(p)), 'rows': s16(self.r16(p + 2)), 'x': s16(self.r16(p + 0xc)), 'y': s16(self.r16(p + 0xe)),
            'width': self.r8(p + 0x19), 'timer': s16(self.r16(p + 0x1a)), 'b18': self.r8(p + 0x18), 'phase': s32(self.r32(p + 0x1c)),
            'calls': self.calls,
        }

    def draw(self, cursor, phase=0):
        p = self.pop
        self.w16(p, cursor)
        self.w32(p + 0x1c, phase)
        self.calls, self.px = [], []
        mf = self.call('MainFrame_Get')
        self.w32(mf, 1)  # odd frame: drawSelect's close-phase step (@0x49400) does not run
        self.call('EventMgr_drawSelect')
        px = sorted(set(self.px))
        return {'calls': self.calls, 'pix': hashlib.sha1(';'.join('%d,%d,%06x' % q for q in px).encode()).hexdigest()}

    def touch(self, cursor, x, y):
        p = self.pop
        self.w16(p, cursor)
        self.w16(self.syms['_tPointX'], x)
        self.w16(self.syms['_tPointY'], y)
        self.okkeys = []
        self.call('EventMgr_checkTouchSelect')
        return s16(self.r16(p)), list(self.okkeys)


def main():
    g = Sel()
    sites = corpus_selects()
    seen = set()
    rows = []
    for s in sites:
        key = (s['op'], tuple(s['operands']), tuple(sorted(s['strings'].items())) if False else s['scene'])
        if key in seen:
            continue
        seen.add(key)
        st = g.open(s['op'], s['operands'], s['strings'])
        n = st['rows']
        draws = {str(c): g.draw(c) for c in range(n + 1)}
        for ph in range(1, 8):
            draws['p%d' % ph] = g.draw(0, ph)
        # touch grid: rows rect region +-6 px, 4 px steps (cursor = none, then = row 0)
        grid = []
        for cur in (n, 0):
            for yy in range(st['y'] - 6, st['y'] + 140, 3):
                for xx in (st['x'] - 1, st['x'], st['x'] + 96, st['x'] + st['width'], st['x'] + st['width'] + 1):
                    g.w16(g.pop, cur)
                    after, keys = g.touch(cur, xx, yy)
                    grid.append([cur, xx, yy, after, 1 if keys == [-5] else (0 if not keys else keys)])
        rows.append({'scene': s['scene'], 'op': s['op'], 'operands': s['operands'],
                     'labels': [s['strings'].get(str(i), '') for i in (s['operands'][3:3 + n] if s['op'] in (89, 90) else s['operands'][1:1 + n])],
                     'popup': {k: v for k, v in st.items() if k != 'calls'}, 'openCalls': st['calls'],
                     'draws': draws, 'touch': grid})
    out = {'source': {'sha256': hashlib.sha256(g.raw).hexdigest(), 'lcd': [LCD_W, LCD_H], 'showY': SHOW_Y}, 'selects': rows}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf8') as _f:
        json.dump(out, _f, ensure_ascii=False, separators=(',', ':'))
    print('wrote', OUT, len(rows), 'selects')


if __name__ == '__main__':
    main()
