#!/usr/bin/env python3
"""rop3-acquire-cpu.py — run the RoP3 guest's acquisition popup (EventMgr_setEvtPopup
@0x42014 + EventMgr_drawEvtPopup @0x42368, MenuFrame_DrawPopupY @0x784ec) for the four
popup types at two LCD sizes and write tests/fixtures/rop3-parity-acquire/native-vectors.json
(replayed by tests/rop3-parity-acquire.test.js through src/render/rop3/acquire.js).
Stubbed (recorded): the 565 fills, GM_DrawEffect / Gbm_DrawGbmImg / Item_drawItemIcon,
the outline text, drawDnArrow, the ItemData_* / Text_getText name sources (tagged
strings), HF_DrawPixel (the message text pixels are hashed).
"""
import sys, struct, os, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop3_dlg_guest import Guest3, s16, s32
g=Guest3(); g.hf_init()
lcd=g.syms['_lcdG']
g.w16(lcd+0x4c,240); g.w16(lcd+0x4e,400); g.w16(lcd+0x48,120); g.w16(lcd+0x4a,200)
calls=[]
def rec(e): calls.append(e); g.ret(0)
g.stub('DM_GET_FRAME_BUFFER_INFO', lambda mu: (g.uc.mem_write(g.reg(0), b'\0'*24), g.ret(0)))
px=[]
g.stub('HF_DrawPixel', lambda mu: (px.append((s32(g.sp_arg(2)), s32(g.sp_arg(3)))), g.ret(0)))
g.stub('DM_FillRectAlphaRGB', lambda mu: rec(['fillA', s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(0)), g.sp_arg(1)&0xff, g.sp_arg(2)&0xffffff]))
g.stub('DM_FillRectRGB', lambda mu: rec(['fill', s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(0)), g.sp_arg(1)&0xffffff]))
g.stub('Gbm_DrawGbmImg', lambda mu: rec(['gbm', s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.sp_arg(0))]))
g.stub('Item_drawItemIcon', lambda mu: rec(['itemIcon', s32(g.reg(0)), s32(g.reg(1)), g.reg(2)&0xff, s32(g.reg(3))]))
names={}
def mkname(tag):
    def f(mu):
        s=f'{tag}{s32(g.reg(0))}'.encode(); p=g.put_cstr(bytes([len(s)])+s); g.ret(p)
    return f
for n in ('ItemData_getName','ItemData_getCharName','ItemData_getKeywordSubect','ItemData_getProfileSubect'): g.stub(n, mkname(n[9:13]))
g.stub('Text_getText', lambda mu: g.ret(g.put_cstr(f'T{g.reg(0)}_{g.reg(1)}'.encode())))
g.stub('ItemData_DrawOutlineText', lambda mu: rec(['outline', s32(g.reg(1)), s32(g.reg(2)), g.cstr(g.reg(3))[1:].decode('latin1') if g.reg(3)>0x1000 else g.reg(3), g.sp_arg(0)&0xffffff, s32(g.sp_arg(1))]))
g.stub('EventMgr_drawDnArrow', lambda mu: rec(['arrow', s16(g.reg(0)), s16(g.reg(1))]))
g.stub('DM_DrawEffect', lambda mu: rec(['effect', s32(g.reg(1)), s32(g.reg(2))]))
import json
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','assets3','manifest.json')) as _f:
    man=json.load(_f)
grec=[r for r in man['records'] if r.get('name')=='i/MGR_GUI'][0]; dims={i['id']:(i['width'],i['height']) for i in man['images']}
kids=[dims[i] for i in grec['imageIds']]
gui=g.syms['_cGUIImage']; arr=g.alloc(0x18*len(kids))
for k,(w,h) in enumerate(kids): g.w16(arr+0x18*k, k); g.w16(arr+0x18*k+2, w); g.w16(arr+0x18*k+4, h)
g.w32(gui, arr); g.w16(gui+4, len(kids))
def gmeff(mu):
    # GM_DrawEffect(target, x, y, gbm-by-value...) : record x,y,mode(sp+0x14),angle(sp+0x18),anchor(sp+0x30) and child tag (struct word0 low half)
    child = g.reg(3) & 0xffff
    rec2=['gmEffect', s32(g.reg(1)), s32(g.reg(2)), child, g.sp_arg(5), g.sp_arg(6), g.sp_arg(7), g.sp_arg(8), g.sp_arg(9), g.sp_arg(10), g.sp_arg(11), g.sp_arg(12)]
    calls.append(rec2); g.ret(0)
g.stub('GM_DrawEffect', gmeff)
out={'source':{'sha256':hashlib.sha256(g.raw).hexdigest()},'cases':[]}
for (W,H) in ((240,400),(320,480)):
    g.w16(lcd+0x4c,W); g.w16(lcd+0x4e,H); g.w16(lcd+0x48,W//2); g.w16(lcd+0x4a,H//2)
    for t in range(4):
        for (a,b) in ((7,3),(23,41)):
            calls.clear(); px.clear()
            g.call('EventMgr_setEvtPopup', t, a, b)
            g.call('EventMgr_drawEvtPopup')
            pxs=sorted(set(px))
            out['cases'].append({'lcd':[W,H],'type':t,'arg':a,'item':b,'calls':calls[:],'textPixels':len(pxs)})
# outline text (HF_DrawTextOutlineH2 via ItemData_DrawOutlineTextAnchor): final pixel map
g.stub('HF_DrawOutlinePixel', lambda mu: (px.append((s32(g.sp_arg(2)), s32(g.sp_arg(3)), 0x36342c)), g.ret(0)))
g.stub('HF_DrawPixel', lambda mu: (px.append((s32(g.sp_arg(2)), s32(g.sp_arg(3)), g.r32(g.syms['_fontColor']) & 0xffffff)), g.ret(0)))
def fbinfo(mu):
    o=g.reg(0); g.uc.mem_write(o, b'\0'*24); g.w32(o+8,240); g.w32(o+12,400); g.ret(0)
g.stub('DM_GET_FRAME_BUFFER_INFO', fbinfo)
out['outline'] = []
g.w16(lcd+0x4c,240); g.w16(lcd+0x4e,400)
for text in ['가나다', 'AB가!', '{가}&나', '서태준', '류태현 :', '안승범.']:
    b = text.encode('cp949'); p = g.put_cstr(bytes([len(b)]) + b)
    for anchor in (0, 2):
        px.clear()
        g.call('HF_SetColor', 0xffffff)
        g.call('ItemData_DrawOutlineTextAnchor', 0, 120, 50, p, 0x36342c, anchor, 1)
        fin = {}
        for x, y, c in px: fin[(x, y)] = c
        out['outline'].append({'text': text, 'anchor': anchor, 'x': 120, 'y': 50,
            'sha1': hashlib.sha1(';'.join('%d,%d,%06x' % (x, y, fin[(x, y)]) for (x, y) in sorted(fin)).encode()).hexdigest()})
# op57 text popup (EventMgr_setTextPopup @0x41b48 + drawText mode 4 @0x489d8 ->
# MenuFrame_DrawPopupY + drawTextFrame @0x47714-0x47848): every corpus title/body
# pair; the draw list at two LCD sizes and the final outline-text pixels.
import subprocess
pairs = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', '''
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const out = new Set();
for (const sc of m.scenes) for (const ch of sc.functions.chunks) for (const i of decodeRoP3FunctionChunk(ch.hex)) {
  if (i.opcode === 57) out.add(JSON.stringify([sc.strings.entries[i.operands[0]].text, sc.strings.entries[i.operands[1]].text]));
}
process.stdout.write(JSON.stringify([...out].map((x) => JSON.parse(x))));
'''], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')))
em = g.syms['_eventManager']
strs = {}
g.stub('EventMgr_getString', lambda mu: g.ret(strs[g.reg(0) & 0xff][0]))
g.stub('EventMgr_getStringSize', lambda mu: g.ret(strs[g.reg(0) & 0xff][1]))
g.stub('EventMgr_getTextScriptToken', lambda mu: g.ret(0))  # operands are poked at em+0xe..
for n in ('Map_getShowX', 'Map_getShowY'): g.stub(n, lambda mu: g.ret(0))
g.stub('EventMgr_drawContinue', lambda mu: rec(['continue', s16(g.reg(0)), s16(g.reg(1))]))
colr = [0]
real_setcolor = None
out['textPopup'] = []
# the outline colour is the global HF_DrawItemTextOutlineH2 stores (_rgbOutlineBufMemID, read @0x63818)
g.stub('HF_DrawOutlinePixel', lambda mu: (px.append((s32(g.sp_arg(2)), s32(g.sp_arg(3)), g.r32(g.syms['_rgbOutlineBufMemID']) & 0xffffff)), g.ret(0)))
for (W, H) in ((240, 400), (320, 480)):
    g.w16(lcd+0x4c,W); g.w16(lcd+0x4e,H); g.w16(lcd+0x48,W//2); g.w16(lcd+0x4a,H//2)
    g.stub('Map_getShowW', lambda mu, W=W: g.ret(W)); g.stub('Map_getShowH', lambda mu, H=H: g.ret(H))
    def fbinfo2(mu, W=W, H=H):
        o=g.reg(0); g.uc.mem_write(o, b'\0'*24); g.w32(o+8,W); g.w32(o+12,H); g.ret(0)
    g.stub('DM_GET_FRAME_BUFFER_INFO', fbinfo2)
    for title, body in pairs:
        tb, bb = title.encode('cp949'), body.encode('cp949')
        strs[0] = (g.put_cstr(tb), len(tb) + 1); strs[1] = (g.put_cstr(bb), len(bb) + 1)
        g.call('EventMgr_initTextBox')
        g.w8(em + 0x17, 0); g.w8(em + 0xbc, 0); g.w8(em + 8, 57); g.w8(em + 0xe, 0); g.w8(em + 0xf, 1)
        g.call('EventMgr_setTextScript', 57)
        g.call('EventMgr_tickMovie')
        calls.clear(); px.clear()
        g.call('EventMgr_drawText')
        fin = {}
        for x, y, c in px: fin[(x, y)] = c
        out['textPopup'].append({'lcd': [W, H], 'title': title, 'body': body, 'calls': calls[:],
            'sha1': hashlib.sha1(';'.join('%d,%d,%06x' % (x, y, fin[(x, y)]) for (x, y) in sorted(fin)).encode()).hexdigest(), 'pixels': len(fin), 'colors': sorted(set(fin.values()))})
# ... and the two HF_DrawItemTextOutlineH2 calls (@0x477d0 / @0x47844) on the REAL
# 565 framebuffer (DM_Initialize; glyph + outline colours as the LCD stores them).
g2 = Guest3(rgb_pixels=False); g2.dm_init(240, 400); g2.hf_init()
lcd2 = g2.syms['_lcdG']
g2.w16(lcd2+0x4c,240); g2.w16(lcd2+0x4e,400); g2.w16(lcd2+0x48,120); g2.w16(lcd2+0x4a,200)
out['textPopupFb'] = []
y0 = 200 - 0x4a
for title, body in pairs:
    g2.fb_clear(0x1234)
    for text, y, rgb in ((title, y0 + 15, 0xffffff), (body, y0 + 15 + 0x13, 0xc6beaf)):
        b = text.encode('cp949'); p = g2.put_cstr(b)
        g2.call('HF_SetColor', rgb)
        g2.call('HF_DrawItemTextOutlineH2', g2.r32(lcd2), 120, y, 240 - 0x32, p, 0, 0, len(b) + 1, 0x3b352c, 1)
    fb = struct.unpack('<%dH' % (240 * 400), g2.fb565())
    lit = [(i % 240, i // 240, w) for i, w in enumerate(fb) if w != 0x1234]
    out['textPopupFb'].append({'title': title, 'body': body, 'pixels': len(lit),
        'sha1': hashlib.sha1(';'.join('%d,%d,%04x' % t for t in lit).encode()).hexdigest()})
# battle line (drawBattleText @0x47aa4 -> HF_DrawItemTextOutlineH2ForPanicR, outline 0x111111,
# colour 0xc7c1b8, first page typed whole) for every op44/45 string, real framebuffer.
btexts = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', '''
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const out = new Set();
for (const sc of m.scenes) for (const ch of sc.functions.chunks) for (const i of decodeRoP3FunctionChunk(ch.hex)) {
  if (i.opcode === 44) out.add(JSON.stringify([sc.strings.entries[i.operands[7]].text, 3]));
  if (i.opcode === 45) out.add(JSON.stringify([sc.strings.entries[i.operands[5]].text, 2]));
}
process.stdout.write(JSON.stringify([...out].map((x) => JSON.parse(x))));
'''], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')))
out['battleTextFb'] = []
for text, lines in btexts:
    b = text.encode('cp949'); p = g2.put_cstr(b)
    width = 180 if lines == 2 else 0x74
    end = s32(g2.call('HF_GetByteLenPrintableForPanicR', p, len(b), 0, width, lines))
    g2.fb_clear(0x1234)
    g2.w8(g2.syms['_iPauseSkipCnt'], 0x7f)
    g2.call('HF_SetColor', 0xc7c1b8)
    g2.call('HF_DrawItemTextOutlineH2ForPanicR', g2.r32(lcd2), 30, 202, width, p, 0, 0, end, 0x111111, 0)
    g2.w8(g2.syms['_iPauseSkipCnt'], 0)
    fb = struct.unpack('<%dH' % (240 * 400), g2.fb565())
    lit = [(i % 240, i // 240, w) for i, w in enumerate(fb) if w != 0x1234]
    out['battleTextFb'].append({'text': text, 'width': width, 'lines': lines, 'end': end, 'pixels': len(lit),
        'sha1': hashlib.sha1(';'.join('%d,%d,%04x' % t for t in lit).encode()).hexdigest()})
OUT=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','tests','fixtures','rop3-parity-acquire','native-vectors.json')
os.makedirs(os.path.dirname(OUT),exist_ok=True)
with open(OUT,'w') as _f:
    json.dump(out,_f,separators=(',',':'))
print('wrote',OUT,len(out['cases']))
