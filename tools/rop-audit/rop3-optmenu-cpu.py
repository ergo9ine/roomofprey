#!/usr/bin/env python3
"""rop3-optmenu-cpu.py — run the RoP3 guest's option pages (OptMainMenu +
the Sound / Graphics / Speed sub-pages) on the real instruction words and
write the golden vectors tests/rop3-parity-title-menu.test.js replays through
the port (src/render/rop3/optmenu.js).

    python3 tools/rop-audit/rop3-optmenu-cpu.py \
        [tests/fixtures/rop3-parity-title-menu/optmenu-vectors.json]

Render vectors: OptMainMenu_Render @0x58b94, OptSndMenu_Render @0x5810c,
OptGrpMenu_Render @0x57b0c, OptSpdMenu_Render @0x5729c with the draw leaves
recorded, never rasterised (DM_FillRectRGB, DM_SetFgColor + DM_FillRect,
HF_SetColor, HF_DrawText, HF_DrawTextOutline, HF_DrawText2,
Constant_drawBorderRect, DM_FillRectBlendingRGB, Gbm_DrawGbmImg,
Gbm_getGbm + DM_DrawEffect, MenuFrame_drawCMEff (slot, x, y)); Text_getText
answers 'T:bank:id' tokens. _isSndVolOnOffMode is 1 — MainFrame_Initialize
@0x6e68c `mov r6,#1` / @0x6e6d8 `strb r6,[_isSndVolOnOffMode]` (the Android
build: the sound page's row 0 is an on/off checkbox, not the level slider).

Input vectors: the four KeyPressed handlers (@0x59da0 / @0x59a9c / @0x599a4 /
@0x597a4) and checkTouchPoint handlers (@0x55e38 / @0x538f0 / @0x525f8 /
@0x52458) run natively together with MenuFrame_keyUpDown/shiftRow,
OptMainMenu_keyLR/setValue/afterSetValue/select/OnMsgOpen/synch/
ifChangeThenSave, the sub-page OnMsgOpen routines, DetailMenu_Close and
MenuFrame_changeCMCursorEff; the platform/sound/frame calls they reach are
recorded (name + args) and answered with 0.
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_guest import Guest3, s32, s16, s8  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-title-menu', 'optmenu-vectors.json')

g = Guest3()
S = g.syms
TOK = {}


def tok(s):
    p = g.alloc(len(s) + 1)
    g.uc.mem_write(p, s.encode() + b'\0')
    TOK[p] = s
    return p


log = []


def norm(v):
    v &= 0xffffffff
    if v in TOK:
        return TOK[v]
    return s32(v)


def rec(name, nstack):
    def f(mu):
        args = [g.reg(i) for i in range(4)] + [g.sp_arg(i) for i in range(nstack)]
        log.append([name] + [norm(a) for a in args])
        g.ret(0)
    return f


DRAW = {'DM_FillRectRGB': 2, 'HF_SetColor': 0, 'HF_DrawText': 0, 'HF_DrawTextOutline': 2,
        'Constant_drawBorderRect': 3, 'DM_SetFgColor': 0, 'DM_FillRect': 1, 'Gbm_DrawGbmImg': 1,
        'DM_FillRectBlendingRGB': 3, 'HF_DrawText2': 2, 'GameMenu_drawDefaultBg': 0, 'MainMenu_drawTitle': 0}
for n, k in DRAW.items():
    g.stub(n, rec(n, k))


def cmeff(mu):
    log.append(['CMEff', s32(g.sp_arg(13)), s32(g.sp_arg(14)), s32(g.sp_arg(15))])
    g.ret(0)


g.stub('MenuFrame_drawCMEff', cmeff)
g.stub('Text_getText', lambda mu: g.ret(tok('T:%d:%d' % (s32(g.reg(0)), s32(g.reg(1))))))
GBM = {}


def getgbm(mu):
    idx = s32(g.reg(1))
    p = g.alloc(0x40)
    g.w32(p, 0x6000000 + idx)
    GBM[p] = idx
    g.ret(p)


g.stub('Gbm_getGbm', getgbm)


def draw_effect(mu):
    # DM_DrawEffect(fb, x, y, gbm word0, gbm words 1..5 @sp+0..0x10, flip @0x14,
    # p @0x18, sx @0x1c, sy @0x20, ang @0x24, alpha @0x28, mode @0x2c, anchor @0x30)
    st = [s32(g.sp_arg(i)) for i in range(13)]
    gbm = g.reg(3)
    child = next((c for p, c in GBM.items() if g.r32(p) == gbm), None)
    log.append(['DM_DrawEffect', child, s32(g.reg(1)), s32(g.reg(2)), st[5], st[10], st[12]])
    g.ret(0)


g.stub('DM_DrawEffect', draw_effect)
ACT = [0]
g.stub('stuExistActCode', lambda mu: g.ret(0))
g.stub('stuGetActCode', lambda mu: g.ret(ACT[0]))
for n in ('MainFrame_KeyPressed', 'MainFrame_initTouchPoint', 'MainFrame_ElementAt', 'stuSetPage', 'stuAttachPage',
          'res_freeBGMSound', 'SM_StopSound', 'SM_PlayMenu', 'SM_Vibrator', 'SM_getPlayBgIdx', 'SM_loadBgSoundClip',
          'SM_PlayBg', 'SM_SetVolume', 'SM_SetPlayBGM', 'SM_SetPlayEff', 'SM_SetVibrator', 'MyTimer_changeDefaultFps',
          'GameData_saveType', 'GameMenu_changeGmUiState', 'GameMenu_changePaperState', 'GameMenu_closePaperMot',
          'GameMenu_OnMsgOpen', 'GameMenu_LeftRight', 'GameMenu_select', 'MainMenu_OnMsgOpen', 'NetMenu_setConnType',
          'NetMenu_changeNetState', 'SM_ReleaseMenuSnd'):
    g.stub(n, rec(n, 0))

# _lcdG +0x48 = CX, +0x4a = CY (DM_Initialize @0x3f5e0 on the 240x400 LCD).
g.w16(S['_lcdG'] + 0x48, 120)
g.w16(S['_lcdG'] + 0x4a, 200)
g.w8(S['_isSndVolOnOffMode'], 1)
# MainFrame_Initialize @0x6e69c..0x6e6dc copies _iOptionSpeed_Set1 into _iOptionSpeed.
for i in range(5):
    g.w8(S['_iOptionSpeed'] + i, g.r8(S['_iOptionSpeed_Set1'] + i))
MENUS = {'main': '_optMainMenu', 'snd': '_optSndMenu', 'grp': '_optGrpMenu', 'spd': '_optSpdMenu'}
ROWS = {'main': 4, 'snd': 3, 'grp': 3, 'spd': 3}
RENDER = {'main': 'OptMainMenu_Render', 'snd': 'OptSndMenu_Render', 'grp': 'OptGrpMenu_Render', 'spd': 'OptSpdMenu_Render'}
KEYS = {'main': 'OptMainMenu_KeyPressed', 'snd': 'OptSndMenu_KeyPressed', 'grp': 'OptGrpMenu_KeyPressed', 'spd': 'OptSpdMenu_KeyPressed'}
TOUCH = {'main': 'OptMainMenu_checkTouchPoint', 'snd': 'OptSndMenu_checkTouchPoint', 'grp': 'OptGrpMenu_checkTouchPoint', 'spd': 'OptSpdMenu_checkTouchPoint'}
CMEFF = S['_cEffSprMot']


def setup(page, in_game, paper, cur, sel, cm=None, rows=None):
    g.w8(S['_bInGame'], in_game)
    g.w8(S['_iGmPaperSprMot'], paper & 0xff)
    m = S[MENUS[page]]
    # MenuFrame_setSelMenu(menu, rows, cols 1, lines rows) layout: [0] cur,
    # [2] count, [4] lines, [5] cols — set it through the guest routine.
    g.call('MenuFrame_setMenu', m, rows if rows is not None else (ROWS[page] if in_game else (5 if page == 'main' else ROWS[page])), 1, rows if rows is not None else (ROWS[page] if in_game else (5 if page == 'main' else ROWS[page])))
    g.w16(m, cur)
    for i, v in enumerate(sel):
        g.w8(S['_iOptionSel'] + i, v)
        g.w8(S['_iOptBefSel'] + i, v)
    for i, (a, c) in enumerate(cm or [(0, 0)] * 5):
        g.w8(CMEFF + 2 * i, a)
        g.w8(CMEFF + 2 * i + 1, c)


def state(page):
    return {
        'cur': s16(g.r16(S[MENUS[page]])),
        'sel': [g.r8(S['_iOptionSel'] + i) for i in range(10)],
        'cm': [[s8(g.r8(CMEFF + 2 * i)), s8(g.r8(CMEFF + 2 * i + 1))] for i in range(5)],
    }


rng = random.Random(0x0973)
renders = []
for page in ('main', 'snd', 'grp', 'spd'):
    for in_game in (1, 0):
        rows = ROWS[page] if in_game else (5 if page == 'main' else ROWS[page])
        settled = (0xd if page == 'main' else 0xe) if in_game else 0x11
        for cur in range(rows):
            for k in range(3):
                sel = [rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2),
                       rng.randrange(2), rng.randrange(5), rng.randrange(2), rng.randrange(2), rng.randrange(2)]
                for paper in ((settled,) if k else (settled, 0xb if in_game else 0xf)):
                    setup(page, in_game, paper, cur, sel)
                    log.clear()
                    TOK.clear()
                    g.call(RENDER[page])
                    renders.append({'page': page, 'inGame': in_game, 'paper': paper, 'cur': cur, 'sel': sel,
                                    'calls': [e for e in log if e[0] not in ('GameMenu_drawDefaultBg', 'MainMenu_drawTitle')]})

# Native key codes the handlers branch on: -16 CLR, -5 OK, -4/-3 RIGHT/LEFT,
# -2/-1 DOWN/UP, digits '1' '2' '3' '4' '5' '6' '8' and an inert '0'.
KEYCODES = [-16, -5, -4, -3, -2, -1, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x38, 0x30]
inputs = []
for page in ('main', 'snd', 'grp', 'spd'):
    in_game = 1
    settled = 0xd if page == 'main' else 0xe
    for cur in range(ROWS[page]):
        for key in KEYCODES:
            for paper in (settled, 0xb):
                sel = [rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2),
                       rng.randrange(2), rng.randrange(5), rng.randrange(2), rng.randrange(2), rng.randrange(2)]
                cm = [(rng.randrange(0x14), rng.randrange(4)) for _ in range(5)]
                setup(page, in_game, paper, cur, sel, cm)
                log.clear()
                g.call(KEYS[page], key & 0xffffffff)
                inputs.append({'kind': 'key', 'page': page, 'paper': paper, 'cur': cur, 'sel': sel, 'cm': [list(c) for c in cm],
                               'key': key, 'out': state(page), 'calls': log[:]})
        for act in range(15000, 15016):
            sel = [rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2),
                   rng.randrange(2), rng.randrange(5), rng.randrange(2), rng.randrange(2), rng.randrange(2)]
            cm = [(rng.randrange(0x14), rng.randrange(4)) for _ in range(5)]
            setup(page, in_game, settled, cur, sel, cm)
            ACT[0] = act
            log.clear()
            g.call(TOUCH[page])
            inputs.append({'kind': 'touch', 'page': page, 'paper': settled, 'cur': cur, 'sel': sel, 'cm': [list(c) for c in cm],
                           'act': act, 'out': state(page), 'calls': log[:]})

# Sub-page open / main re-open (OnMsgOpen) side effects on the menu + CMEff.
opens = []
for page, fn in (('snd', 'OptSndMenu_OnMsgOpen'), ('grp', 'OptGrpMenu_OnMsgOpen'), ('spd', 'OptSpdMenu_OnMsgOpen'), ('main', 'OptMainMenu_OnMsgOpen')):
    for arg in ((1, 0) if page == 'main' else (None,)):
        for _ in range(3):
            sel = [rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2), rng.randrange(2),
                   rng.randrange(2), rng.randrange(5), rng.randrange(2), rng.randrange(2), rng.randrange(2)]
            setup(page, 1, 0xd, 2, sel, [(0x13, 2)] * 5)
            log.clear()
            if arg is None:
                g.call(fn)
            else:
                g.call(fn, arg)
            opens.append({'page': page, 'arg': arg, 'sel': sel, 'out': state(page), 'calls': log[:]})

# [P3-C27] Out of game (_bInGame 0): the main page's five rows, the td/T_D_MM act bands and
# OptMainMenu_OnMsgOpen's 0xf / 0x11 papers (@0x558c4 / @0x558a0). Appended with their own RNG
# so every in-game entry above stays byte-identical.
rng_out = random.Random(0x5b12)


def sel_out():
    return [rng_out.randrange(2), rng_out.randrange(2), rng_out.randrange(2), rng_out.randrange(2), rng_out.randrange(2),
            rng_out.randrange(2), rng_out.randrange(5), rng_out.randrange(2), rng_out.randrange(2), rng_out.randrange(2)]


for page in ('main', 'snd', 'grp', 'spd'):
    rows = 5 if page == 'main' else ROWS[page]
    for cur in range(rows):
        for key in KEYCODES:
            for paper in (0x11, 0xf):
                sel = sel_out()
                cm = [(rng_out.randrange(0x14), rng_out.randrange(4)) for _ in range(5)]
                setup(page, 0, paper, cur, sel, cm)
                log.clear()
                g.call(KEYS[page], key & 0xffffffff)
                inputs.append({'kind': 'key', 'inGame': 0, 'page': page, 'paper': paper, 'cur': cur, 'sel': sel,
                               'cm': [list(c) for c in cm], 'key': key, 'out': state(page), 'calls': log[:]})
        for act in range(15000, 15016):
            sel = sel_out()
            cm = [(rng_out.randrange(0x14), rng_out.randrange(4)) for _ in range(5)]
            setup(page, 0, 0x11, cur, sel, cm)
            ACT[0] = act
            log.clear()
            g.call(TOUCH[page])
            inputs.append({'kind': 'touch', 'inGame': 0, 'page': page, 'paper': 0x11, 'cur': cur, 'sel': sel,
                           'cm': [list(c) for c in cm], 'act': act, 'out': state(page), 'calls': log[:]})
for page, fn in (('snd', 'OptSndMenu_OnMsgOpen'), ('grp', 'OptGrpMenu_OnMsgOpen'), ('spd', 'OptSpdMenu_OnMsgOpen'), ('main', 'OptMainMenu_OnMsgOpen')):
    for arg in ((1, 0) if page == 'main' else (None,)):
        for _ in range(3):
            sel = sel_out()
            setup(page, 0, 0x11, 2, sel, [(0x13, 2)] * 5)
            log.clear()
            if arg is None:
                g.call(fn)
            else:
                g.call(fn, arg)
            opens.append({'page': page, 'arg': arg, 'inGame': 0, 'sel': sel, 'out': state(page), 'calls': log[:]})

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as _f:
    json.dump({'generator': 'tools/rop-audit/rop3-optmenu-cpu.py', 'renders': renders, 'inputs': inputs, 'opens': opens},
              _f, indent=None, separators=(',', ':'))
print(OUT, len(renders), 'renders', len(inputs), 'inputs', len(opens), 'opens')

