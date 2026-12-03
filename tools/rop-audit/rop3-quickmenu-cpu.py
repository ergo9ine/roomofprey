#!/usr/bin/env python3
"""rop3-quickmenu-cpu.py — run the RoP3 guest's QuickMenu (the HUD '3' item
bag: QuickMenu_*) on the real instruction words and write the golden vectors
tests/rop3-parity-title-menu.test.js replays through the port
(src/render/rop3/quickmenu.js).

    python3 tools/rop-audit/rop3-quickmenu-cpu.py \
        [tests/fixtures/rop3-parity-title-menu/quickmenu-vectors.json]

Runs natively (unicorn, guest3.arm32 at its link addresses):
QuickMenu_Render @0x89b6c with drawMainBack/drawInven/drawArrow/drawDownMenu/
drawPass/drawErrorText/drawCurStateStr/drawEmptyCircle/getItemIdx and
Quick_checkLoop; QuickMenu_KeyPressed @0x89a4c (Main/Inven/Merge/PassKey),
QuickMenu_checkTouchPoint @0x87af8, QuickMenu_setState @0x87ef0 and
QuickMenu_OnMsgOpen @0x89dbc, with Item_getItem/Item_getCountAll (the _bag
@0xbe1b0 words), MenuFrame_* and QuickMenu_getItemIdx left native.
Draw leaves are recorded, never rasterised; the item/cursor/game-data/event
side effects are recorded (name + arguments) and answered with 0;
ItemData_getDisAsmIdx answers DISASM(item) below (the test uses the same).
_isTouchPhone = 1 (MainFrame_Initialize @0x6e6e0..0x6e6ec stores
MainFrame_IsTouchPhone() = `mov r0,#1` @0x6da7c).
"""
import json
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_guest import Guest3, s32, s16, s8  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'quickmenu-vectors.json')


def DISASM(item):
    return -1 if item % 3 == 0 else (item * 7) % 11


g = Guest3()
S = g.syms
ADDR = {v: k for k, v in S.items()}
TOK = {}


def tok(s, prefixed=True):
    p = g.alloc(len(s) + 2)
    g.uc.mem_write(p, (bytes([len(s)]) if prefixed else b'') + s.encode() + b'\0')
    TOK[p] = s
    return p


log = []


def norm(v):
    v &= 0xffffffff
    if v in TOK:
        return TOK[v]
    if v in ADDR and v > 0x10000:
        return '&' + ADDR[v]
    return s32(v)


def rec(name, nstack):
    def f(mu):
        args = [g.reg(i) for i in range(4)] + [g.sp_arg(i) for i in range(nstack)]
        log.append([name] + [norm(a) for a in args])
        g.ret(0)
    return f


DRAW = {'Map_drawMap': 0, 'DM_FillRect': 1, 'DM_FillRectAlphaRGB': 3, 'DM_FillRectBlendingAlphaRGB': 4,
        'DM_SetFgColor': 0, 'Gbm_DrawGbmImg': 1, 'HF_DrawText': 0, 'HF_DrawTextAnchorH': 2, 'HF_DrawTextOutline': 2,
        'HF_SetColor': 0, 'ItemData_DrawOutlineText': 2, 'ItemData_DrawOutlineTextAnchor': 3, 'ItemData_DrawText': 0,
        'ItemData_DrawTextAnchor': 2, 'Item_drawItemIcon': 0, 'MenuFrame_drawScrollBar': 1,
        'EventMgr_drawEvtPopup': 0, 'SP_drawSprite': 4}
for n, k in DRAW.items():
    g.stub(n, rec(n, k))
SIDE = ['MainFrame_KeyPressed', 'MainFrame_ElementAt', 'MainFrame_ElementPointXY', 'stuSetPage', 'stuAttachPage',
        'Cursor_changeItem', 'Cursor_changeHandCursor', 'Cursor_setItemCursor', 'Cursor_setCursorMot', 'Cursor_setShow',
        'GameData_initUseChar', 'GameData_setUseChar', 'GameData_setMissionSwitch', 'GameData_incInvenCnt',
        'GameFrame_SetElementFunc', 'GameFrame_TimerPause', 'GameFrame_RTimerPause', 'Item_InitTemp',
        'Item_processItemDisAsm', 'Item_processItemMerge', 'Item_setUseItemMode', 'Item_setMergedItem',
        'Item_setQuickSelectItemIndex', 'EventMgr_closeEvtPopup', 'Item_checkGetItemList']
for n in SIDE:
    g.stub(n, rec(n, 0))


def cmeff(mu):
    log.append(['CMEff', s32(g.sp_arg(13)), s32(g.sp_arg(14)), s32(g.sp_arg(15)), s32(g.sp_arg(17))])
    g.ret(0)


g.stub('MenuFrame_drawCMEff', cmeff)
GBM = {}


def getgbm(mu):
    idx = s32(g.reg(1))
    p = g.alloc(0x40)
    g.w32(p, 0x6000000 + idx)
    GBM[p] = (norm(g.reg(0)), idx)
    g.ret(p)


g.stub('Gbm_getGbm', getgbm)


def draw_effect(name):
    def f(mu):
        st = [s32(g.sp_arg(i)) for i in range(14)]
        gbm = g.reg(3)
        src = next((list(c) for p, c in GBM.items() if g.r32(p) == gbm), None)
        # (source, x, y, flip @+0x14, angle @+0x18, sx, sy, blend @+0x24, alpha @+0x28, mode, anchor)
        log.append([name, src, s32(g.reg(1)), s32(g.reg(2))] + st[5:13])
        g.ret(0)
    return f


g.stub('DM_DrawEffect', draw_effect('DM_DrawEffect'))
g.stub('GM_DrawEffect', draw_effect('GM_DrawEffect'))
g.stub('Text_getText', lambda mu: g.ret(tok('T:%d:%d' % (s32(g.reg(0)), s32(g.reg(1))), prefixed=False)))
for n, k in (('ItemData_getName', 'N'), ('ItemData_getDsc', 'D'), ('ItemData_getCharName', 'C'), ('ItemData_getCharJob', 'J')):
    g.stub(n, (lambda kk: (lambda mu: g.ret(tok('%s:%d' % (kk, s32(g.reg(0)))))))(k))
g.stub('ItemData_getDisAsmIdx', lambda mu: g.ret(DISASM(s32(g.reg(0))) & 0xffffffff))
NT = [0]
g.stub('EventMgr_isNtPopup', lambda mu: g.ret(NT[0]))
g.stub('stuExistActCode', lambda mu: g.ret(0))
g.stub('MainFrame_isTouchState', lambda mu: g.ret(0))
g.stub('MainFrame_initTouchPoint', lambda mu: g.ret(0))
ACT = [0]
g.stub('stuGetActCode', lambda mu: g.ret(ACT[0]))
COUNTCHAR = [3]
g.stub('GameData_getCountEnableChar', lambda mu: g.ret(COUNTCHAR[0]))


def sprintk(mu):
    dst, fmt = g.reg(0), g.cstr(g.reg(1)).decode('latin1')
    args = [g.reg(2), g.reg(3)] + [g.sp_arg(i) for i in range(6)]
    k = [0]

    def sub(m):
        a = args[k[0]]
        k[0] += 1
        return g.cstr(a).decode('latin1') if m.group(0).endswith('s') else m.group(0) % s32(a)
    out = re.sub(r'%[0-9]*[sd]', sub, fmt)
    g.uc.mem_write(dst, out.encode('latin1') + b'\0')
    TOK[dst] = out
    g.ret(len(out))


g.stub('MC_knlSprintk', sprintk)

g.w16(S['_lcdG'] + 0x48, 120)
g.w16(S['_lcdG'] + 0x4a, 200)
g.w16(S['_lcdG'] + 0x4c, 240)
g.w16(S['_lcdG'] + 0x4e, 400)
g.w8(S['_isTouchPhone'], 1)
CUR = g.alloc(0x40)
g.w32(S['_iIDCursor'], CUR)
g.w8(CUR + 0x22, 1)
FRAME = S['mainFrame']  # MainFrame_Get @0x84df8 returns &mainFrame; word 0 = the frame counter
Q = S['_quick']
QM = S['_quickMenu']
PM = S['_quickPassMenu']
CM = S['_cEffSprMot']


def setup(v):
    g.w16(Q, v['cur0'])
    g.w16(Q + 2, v['sel'])
    g.w8(Q + 4, v['count4'])
    g.w16(Q + 6, v['held6'])
    g.w8(Q + 8, v['init8'])
    g.w8(Q + 9, v['state'])
    g.w8(Q + 0xa, v['anim'] & 0xff)
    g.w8(Q + 0xb, 0)
    g.w16(Q + 0xc, v['disasm'])
    g.w16(Q + 0xe, v['mergeItem'])
    g.w16(Q + 0x10, v['partner'])
    for i in range(16):
        g.w16(S['_bag'] + 2 * i, v['bag'][i])
    g.call('MenuFrame_setSelMenu', QM, 3, 1, 3, v['menuCur'])
    chars = v['chars']
    g.w8(S['_countOnChar'], chars)
    COUNTCHAR[0] = chars
    g.call('MenuFrame_setMenu', PM, max(chars, 0), 1, max(chars, 0))
    g.call('MenuFrame_setPage', PM, 6)
    g.w16(PM, v['passCur'])
    for i in range(8):
        g.w8(S['_enAbledCharIdx'] + i, (i * 2 + 1) & 0xff)
    g.w32(FRAME, v['frame'])
    g.w8(S['_iQuickLoopCnt'], v['loop'] & 0xff)
    g.w16(CUR + 0x16, v['cursorItem'])
    NT[0] = v.get('nt', 0)
    for i, (a, c) in enumerate(v['cm']):
        g.w8(CM + 2 * i, a)
        g.w8(CM + 2 * i + 1, c)


def state():
    return {
        'cur0': s16(g.r16(Q)), 'sel': s16(g.r16(Q + 2)), 'count4': s8(g.r8(Q + 4)), 'held6': s16(g.r16(Q + 6)),
        'init8': g.r8(Q + 8), 'state': s8(g.r8(Q + 9)), 'anim': s8(g.r8(Q + 0xa)), 'disasm': s16(g.r16(Q + 0xc)),
        'mergeItem': s16(g.r16(Q + 0xe)), 'partner': s16(g.r16(Q + 0x10)), 'menuCur': s16(g.r16(QM)),
        'passCur': s16(g.r16(PM)), 'loop': s8(g.r8(S['_iQuickLoopCnt'])), 'frame': s32(g.r32(FRAME)),
        'cm': [[s8(g.r8(CM + 2 * i)), s8(g.r8(CM + 2 * i + 1))] for i in range(5)],
    }


rng = random.Random(0x3a3)
ITEMS = [0, 0x36, 0x3b, 0x3c, 0x3d] + list(range(1, 0x40))


def rand_bag(n):
    items = rng.sample(ITEMS, n)
    return items + [-1] * (16 - n)


def rand_v(**over):
    n = over.pop('n', rng.choice([0, 1, 2, 3, 5, 8, 15, 16]))
    bag = rand_bag(n)
    v = {
        'bag': bag, 'state': rng.randrange(8), 'sel': rng.randrange(16), 'cur0': rng.randrange(16),
        'count4': n, 'held6': rng.randrange(16), 'init8': 0, 'anim': 0, 'disasm': rng.randrange(-1, 9),
        'mergeItem': rng.choice(ITEMS), 'partner': -1, 'menuCur': rng.randrange(3), 'chars': rng.randrange(0, 9),
        'passCur': 0, 'frame': rng.randrange(0, 6), 'loop': 0, 'cursorItem': rng.choice([-1, 0, 1, 3]),
        'cm': [(rng.randrange(0x14), rng.randrange(4)) for _ in range(5)],
    }
    v.update(over)
    if v['chars'] > 0:
        v['passCur'] = min(v['passCur'], v['chars'] - 1) if 'passCur' in over else rng.randrange(v['chars'])
    return v


renders = []
for st in range(8):
    for _ in range(14):
        v = rand_v(state=st)
        if rng.random() < 0.4:
            v['anim'] = rng.choice([-1, 1])
        if st == 1 and rng.random() < 0.5:
            v['init8'] = 1
        if rng.random() < 0.2:
            v['loop'] = rng.choice([-2, -1, 1, 2])
        if st == 2 and rng.random() < 0.3:
            v['cur0'] = v['held6']
        setup(v)
        log.clear()
        g.call('QuickMenu_Render')
        renders.append({'in': v, 'calls': log[:], 'out': state()})

KEYS = [-16, -5, -4, -3, -2, -1, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x38]
inputs = []
for st in range(8):
    for key in KEYS:
        for _ in range(3):
            v = rand_v(state=st)
            if st == 2 and rng.random() < 0.3:
                v['cur0'] = v['held6']
            if rng.random() < 0.15:
                v['nt'] = 1
            setup(v)
            log.clear()
            g.call('QuickMenu_KeyPressed', key & 0xffffffff)
            inputs.append({'kind': 'key', 'key': key, 'in': v, 'calls': log[:], 'out': state()})
    for act in range(15000, 15012):
        for _ in range(2):
            v = rand_v(state=st)
            if rng.random() < 0.15:
                v['nt'] = 1
            setup(v)
            ACT[0] = act
            log.clear()
            g.call('QuickMenu_checkTouchPoint')
            inputs.append({'kind': 'touch', 'act': act, 'in': v, 'calls': log[:], 'out': state()})

opens = []
for st in range(8):
    for full in (0, 1):
        for _ in range(3):
            v = rand_v(state=rng.randrange(8))
            setup(v)
            log.clear()
            g.call('QuickMenu_setState', st, full)
            opens.append({'fn': 'setState', 'args': [st, full], 'in': v, 'calls': log[:], 'out': state()})
for a0 in (0, 1):
    for _ in range(4):
        v = rand_v()
        setup(v)
        log.clear()
        g.call('QuickMenu_OnMsgOpen', a0, 1)
        opens.append({'fn': 'OnMsgOpen', 'args': [a0, 1], 'in': v, 'calls': log[:], 'out': state()})

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as _f:
    json.dump({'generator': 'tools/rop-audit/rop3-quickmenu-cpu.py', 'disasm': 'item%3==0 ? -1 : (item*7)%11',
               'renders': renders, 'inputs': inputs, 'opens': opens}, _f, separators=(',', ':'))
print(OUT, len(renders), 'renders', len(inputs), 'inputs', len(opens), 'opens')
