#!/usr/bin/env python3
"""rop3-notebook-cpu.py — run the RoP3 guest's notebook / collection leaf
renders on the real instruction words and write the call lists that
tests/rop3-parity-notebook.test.js replays through src/render/rop3/notebook.js.

    python3 tools/rop-audit/rop3-notebook-cpu.py [tests/fixtures/rop3-parity-notebook/native-vectors.json]

Every case writes the leaf's globals (cursor structs, flags, the paper motion)
into the guest, answers the GameData_* switch getters from the case tables,
calls the leaf's Render (or draw routine) and records each leaf primitive as
[name, args...]: the 565 fills, Gbm_DrawGbmImg, GM/DM_DrawEffect (child
resolved), the HF / ItemData text calls (strings are tokens: Text_getText ->
'T<bank>:<id>', ItemData_get<X>(id) -> '<X>:<id>' — pascal and C views both),
Item_drawItemIcon, MenuFrame_drawCMEff (slot, x, y, dir, flags), the shared
frame helpers (GameMenu_draw*, Map_drawMap, MainMenu_draw*, MenuFrame_draw*)
as markers, and SP_drawSprite (real, its draw leaves stubbed) with its
returned cell. Values equal to the LCD buffer read 'BUF'; addresses of data
symbols read '@<symbol>'.
"""
import hashlib
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop3_dlg_guest import Guest3, ROOT, s8, s16, s32  # noqa: E402
from unicorn import arm_const as A  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-notebook', 'native-vectors.json')

class _G(Guest3):
    HEAP_SIZE = 0x4000000  # sprite reloads per case (CharMenu_selChar) + every item-data bank


g = _G()
g.hf_init()
S = g.syms
lcd = S['_lcdG']
W, H = 240, 400
g.w16(lcd + 0x4c, W); g.w16(lcd + 0x4e, H); g.w16(lcd + 0x48, W // 2); g.w16(lcd + 0x4a, H // 2)
for fn in ('LoadFrame_loadCommon', 'ItemData_loadItemData', 'GameFrame_loadRes'):
    g.call(fn)
for bank, name in ((0, b't/T_SYS'), (1, b't/T_GM'), (3, b't/T_GAME'), (5, b't/T_MAINM')):
    g.call('Text_loadText', bank, g.put_cstr(name))

DATA = {}
for k, v in sorted(S.items()):
    if isinstance(v, int) and v >= 0xa0000 and k.startswith('_') and not k.startswith('_Z') and v not in DATA:
        DATA[v] = k
BUF = [None]
TOK = {}


def token(name):
    b = name.encode()
    p = g.alloc(len(b) + 2)
    g.uc.mem_write(p, bytes([len(b)]) + b + b'\0')
    TOK[p] = name
    TOK[p + 1] = name
    return p


def norm(v):
    v &= 0xffffffff
    if BUF[0] is not None and v == BUF[0]:
        return 'BUF'
    if v in TOK:
        return TOK[v]
    if v in DATA:
        return '@' + DATA[v]
    return s32(v)


def cstr_or(v):
    v &= 0xffffffff
    if v in TOK:
        return TOK[v]
    if 0x20000000 <= v < 0x28000000 or 0x10000000 <= v < 0x10100000:
        return 'S:' + g.cstr(v, 200).decode('cp949', 'replace')
    return norm(v)


log = []
SPEC = {  # name: (registers, stack words, string arg positions in the flat arg list)
    'Gbm_DrawGbmImg': (4, 1, ()), 'DM_FillRectBlendingRGB': (4, 3, ()), 'DM_FillRectRGB': (4, 2, ()),
    'DM_FillRectAlphaRGB': (4, 3, ()), 'DM_SetFgColor': (1, 0, ()), 'DM_FillRect': (4, 1, ()),
    'DM_FillRoundRectRGB': (4, 4, ()), 'Constant_drawBorderRect': (4, 3, ()), 'Constant_drawBorderRectBlending': (4, 3, ()),
    'HF_SetColor': (1, 0, ()), 'HF_DrawText': (4, 0, (3,)), 'HF_DrawText3': (4, 4, (4,)), 'HF_DrawTextAnchorH': (4, 2, (3,)),
    'HF_DrawTextAnchorH2': (4, 5, (4,)), 'HF_DrawItemTextAnchorH2': (4, 5, (4,)), 'HF_DrawItemTextOutlineH2': (4, 6, (4,)),
    'HF_DrawTextOutline': (4, 2, (3,)), 'ItemData_DrawText': (4, 0, (3,)), 'ItemData_DrawTextAnchor': (4, 2, (4,)),
    'ItemData_DrawOutlineText': (4, 2, (3,)), 'ItemData_DrawOutlineTextAnchor': (4, 3, (3,)), 'Item_drawItemIcon': (4, 0, ()),
    'MenuFrame_drawScrollBar': (4, 1, ()), 'MenuFrame_DrawPopupY': (1, 0, ()),
    'MenuFrame_drawPopupOnlyMsgY': (4, 0, (3,)), 'MainMenu_drawCollTitle': (1, 0, ()), 'MainMenu_drawSubTitle': (2, 0, (0,)),
    'MainMenu_drawTitle': (2, 0, ()), 'Title_drawUDGra': (0, 0, ()), 'GameMenu_drawDefaultBg': (0, 0, ()), 'GameMenu_drawPaper': (1, 0, ()),
    'GameMenu_drawBg': (0, 0, ()), 'GameMenu_drawMainPaper': (1, 0, ()), 'GameMenu_drawNum13': (4, 0, ()), 'GameMenu_drawTitle': (1, 0, ()),
    'GameMenu_drawUpMenu': (0, 0, ()), 'Map_drawMap': (1, 0, ()), 'EventMgr_drawDnArrow': (2, 0, ()), 'GameFrame_drawCloseUpImage': (2, 0, ()),
}


def mk(name):
    nr, ns, strs = SPEC[name]

    def f(mu):
        args = [g.reg(i) for i in range(nr)] + [g.sp_arg(i) for i in range(ns)]
        log.append([name] + [cstr_or(a) if i in strs else norm(a) for i, a in enumerate(args)])
        g.ret(0)
    return f


for n in SPEC:
    g.stub(n, mk(n))


def page_text(mu):
    pt = S['_pageText']
    h16 = lambda o: s16(g.r16(pt + o))
    log.append(['pageText', h16(0x24), h16(0x26), h16(0x28), h16(0x2a), h16(0), h16(2), h16(4), h16(0x1a), h16(0x18),
                h16(0x2c), h16(0x2e), h16(0x30), h16(0x10), cstr_or(g.r32(pt + 0x14))])
    g.ret(0)


g.stub('MenuFrame_drawPageText', page_text)

# GM_DrawEffect / DM_DrawEffect: (buf, x, y, struct by value r3 + sp0..4, mode, angle, sx, sy, blend, alpha, q, anchor)
GBMS = {}


def learn_gbm(sym):
    base = S[sym]
    n = s16(g.r16(base + 4))
    arr = g.r32(base)
    for k in range(max(0, n)):
        GBMS[g.r32(arr + 0x18 * k)] = (sym, k)


INSP = [None]
FAKE = {}


def get_gbm(mu):
    # Gbm_getGbm(gbm, child) answered with a tagged entry so a DM/GM_DrawEffect
    # names its bank and child even when that bank is not loaded here.
    sym = DATA.get(g.reg(0) & 0xffffffff, '?').lstrip('@')
    child = s32(g.reg(1))
    key = (sym, child)
    if key not in FAKE:
        blk = g.alloc(0x18)
        tag = 0x7e000000 + len(FAKE)
        base = g.reg(0) & 0xffffffff
        arr = g.r32(base) if base else 0
        if arr and 0 <= child < s16(g.r16(base + 4)):  # the real entry (w +2 / h +4) under the tag
            g.uc.mem_write(blk, bytes(g.uc.mem_read(arr + 0x18 * child, 0x18)))
        g.w32(blk + 0x14, tag)  # the struct's last word (stack arg 4 of the by-value DrawEffect call)
        FAKE[key] = blk
        GBMS[tag] = key
    g.ret(FAKE[key])


g.stub('Gbm_getGbm', get_gbm)


def eff(name):
    def f(mu):
        if INSP[0] is not None:
            g.ret(0)
            return
        w0 = g.sp_arg(4)
        if w0 not in GBMS:  # banks loaded after start-up (GameMenu / closeup art)
            for sym in ('_cGUIImage', '_cGMImage', '_cItemImage', '_cCMImage', '_cCloseUpFrame'):
                if sym in S and g.r32(S[sym]):
                    learn_gbm(sym)
        who = GBMS.get(w0, ('?', -1))
        log.append([name, s32(g.reg(1)), s32(g.reg(2)), who[0], who[1]] + [s32(g.sp_arg(i)) for i in range(5, 13)])
        g.ret(0)
    return f


g.stub('GM_DrawEffect', eff('GM_DrawEffect'))
g.stub('DM_DrawEffect', eff('DM_DrawEffect'))
# MenuFrame_drawCMEff runs for real: its SP_drawSprite (struct copy on the stack) logs as 'sp' 'STK'.
# SP_drawSprite: real (cell clamp), its draw leaves silent
for n in ('DM_DrawImage', 'DM_DrawImageMirror'):
    g.stub(n, lambda mu: g.ret(0))
SPR = {}


def sp_in(mu, a, sz, _):
    INSP[0] = len(log)
    r1 = g.reg(1)
    log.append(['sp', 'STK' if g.STACK <= r1 < g.STACK + 0x100000 else norm(r1), s32(g.reg(2)), s32(g.reg(3)), s8(g.sp_arg(0) & 0xff), s32(g.sp_arg(1)), s32(g.sp_arg(2)), s32(g.sp_arg(3))])


def sp_out(mu, a, sz, _):
    if INSP[0] is not None:
        log[INSP[0]].append(s8(g.reg(0) & 0xff))
    INSP[0] = None


g.uc.hook_add(4, sp_in, begin=S['SP_drawSprite'], end=S['SP_drawSprite'])
g.uc.hook_add(4, sp_out, begin=0x8afa8, end=0x8afa8)
for n in ('stuExistActCode', 'MainFrame_isTouchState'):
    g.stub(n, lambda mu: g.ret(0))

# Text_getText / ItemData getters -> tokens
TOKS = {}


def tok_cached(name):
    if name not in TOKS:
        TOKS[name] = token(name)
    return TOKS[name]


# Real text: Text_getText / the ItemData text getters run for real (their
# widths and line counts are the native ones); every returned pointer is
# registered as its token ('T<bank>:<id>' / '<Getter>:<id>').
REALTXT = {}
for bank, n in ((0, 0x40), (1, 0x30), (3, 0x40), (5, 0x30)):
    for i in range(n):
        ptr = g.call('Text_getText', bank, i)
        if ptr:
            TOK.setdefault(ptr, 'T%d:%d' % (bank, i))
            TOK.setdefault(ptr + 1, 'T%d:%d' % (bank, i))
for k in range(0, 11):
    try:
        g.call('ItemData_loadWhichItemData', k)
    except RuntimeError:
        pass
TEXT_GETTERS = {'Name': 174, 'CharName': 12, 'CharJob': 12, 'KeywordSubect': 210, 'KeywordDsc': 210, 'ProfileSubect': 100, 'ProfileDsc': 100,
                'MissionTitle': 20, 'MissionDsc': 20, 'GoalTitle': 93, 'GoalDsc': 93, 'RoomTitle': 45, 'TimeLineDsc': 118,
                'EndTitle': 30, 'EndSummary': 30, 'EndHint': 30, 'EndDsc': 30}  # catalogs.json row counts
for getter, n in TEXT_GETTERS.items():
    fn = 'ItemData_get' + getter
    if fn not in S:
        continue
    got = 0
    for i in range(n):
        ptr = g.call(fn, i)
        if ptr and ptr not in TOK:
            TOK[ptr] = '%s:%d' % (getter, i)
            TOK[ptr + 1] = '%s:%d' % (getter, i)
            got += 1
    REALTXT[getter] = got
print('text tokens', REALTXT, file=sys.stderr)

SW = {}


def sw_getter(name):
    def f(mu):
        tab = SW.get(name, [])
        i = s32(g.reg(0))
        g.ret(tab[i] if 0 <= i < len(tab) else 0)
    return f


for n in ('GameData_getMissionSwitch', 'GameData_getSwitchChar', 'GameData_getSwitchKeyword', 'GameData_getSwitchProfile',
          'GameData_getSwitchShowChar', 'GameData_getSwitchEnd', 'GameData_getSwitchTimeCharOn', 'GameData_getSwitchListUpChar',
          'GameData_getSwitchPassChar', 'GameData_getShowCharArrayIdx'):
    if n in S:
        g.stub(n, sw_getter(n))

if not g.r32(lcd):
    g.w32(lcd, g.alloc(64))
BUF[0] = g.r32(lcd)
for sym in ('_cGUIImage', '_cGMImage', '_cItemImage', '_cCMImage'):
    if sym in S:
        learn_gbm(sym)


def poke(sym, typ, value, off=0):
    a = S[sym] + off
    if typ == 'u8' or typ == 's8':
        g.w8(a, value)
    elif typ in ('s16', 'u16'):
        g.w16(a, value)
    else:
        g.w32(a, value)


def run_case(case):
    for k, tab in case.get('sw', {}).items():
        SW[k] = tab
    for pre in case.get('pre', []):
        if pre[0] == '_poke':
            poke(*pre[1:2], pre[2], pre[4], pre[3])
        elif pre[0] == '_clamp':  # cur := min(cur, count-1) on a MenuFrame (the real menus never hold a cursor past the list)
            cnt = s16(g.r16(S[pre[1]] + 2))
            if cnt > 0 and s16(g.r16(S[pre[1]])) >= cnt:
                g.w16(S[pre[1]], cnt - 1)
        elif pre[0] == '_callcur':  # fn(menu.cur)
            g.call(pre[1], s16(g.r16(S[pre[2]])) & 0xffffffff)
        elif pre[0] == '_bytes':
            for k, v in enumerate(pre[2]):
                g.w8(S[pre[1]] + k, v & 0xff)
        else:
            g.call(pre[0], *[a & 0xffffffff for a in pre[1:]])
    for sym, typ, off, val in case.get('poke', []):
        poke(sym, typ, val, off)
    log.clear()
    for _ in range(case.get('frames', 1)):
        g.call(case['fn'])
    return [list(x) for x in log]


CASES = []


def add(leaf, fn, poke_, sw=None, note='', pre=None, frames=1):
    c = {'leaf': leaf, 'fn': fn, 'poke': poke_, 'sw': sw or {}, 'note': note}
    if pre:
        c['pre'] = pre
    if frames != 1:
        c['frames'] = frames
    CASES.append(c)


# ---- MissionMenu_Render @0x8784c (MissionMenu_Init @0x87958 = setMenu(3,5,20) + setPage(15)) ----
for in_game in (1, 0):
    for paper in (0x11, 0x0d):
        for cur in (0, 3, 11, 14, 15, 19):
            sw = [((i * 7 + cur) % 3) for i in range(32)]
            sw = [1 if v == 2 else v for v in sw]
            add('mission', 'MissionMenu_Render', [('_bInGame', 'u8', 0, in_game), ('_iGmPaperSprMot', 's8', 0, paper),
                                                  ('_iOpenMission', 's8', 0, (cur * 3) % 21), ('_missionMenu', 's16', 0, cur)],
                {'GameData_getMissionSwitch': sw}, pre=[('MissionMenu_Init',), ('MenuFrame_changeCMCursorEff', 0, 0xf), ('MenuFrame_changeCMCursorEff', 1, 0x11)],
                frames=2 if cur == 3 else 1)
# ---- MiniMap_Render @0x86bd0 ----
for on in (1, 0):
    for paper in (0x11, 0x0f):
        for mini, goal, floor, mot in ((3, 2, 1, 4), (0, -1, 0, 0), (-1, 5, 2, 1), (17, 0, 7, 3)):
            add('minimap', 'MiniMap_Render', [('_isMipimapOn', 'u8', 0, on), ('_iGmPaperSprMot', 's8', 0, paper), ('_iMiniMapIdx', 's8', 0, mini),
                                              ('_iGoalIdx', 's8', 0, goal), ('_iMnMapFloor', 's8', 0, floor), ('_iMnMapMotIdx', 's8', 0, mot)])

# ---- CharMenu_Render @0x33f34 (CharMenu_init(1) @0x34004 + selChar @0x33460) ----
CHAR_SETS = (
    [1, 1, 2, 1, 1, 0, 1, 2, 1, 1],
    [1, 0, 0, 1, 2, 0, 0, 0, 0, 1],
    [2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
)
for in_game in (1, 0):
    for si, chars in enumerate(CHAR_SETS):
        n = sum(1 for v in chars if v in (1, 2))
        for cur in sorted({0, 1, n - 1, min(7, n - 1), min(6, n - 1)}):
            for paper in ((6, 7) if in_game else (0x11,)):
                show = [1 if (i + si) % 4 else 0 for i in range(16)]
                showidx = [i if i < 6 else -1 for i in range(16)]
                add('char', 'CharMenu_Render', [('_bInGame', 'u8', 0, in_game), ('_iGmPaperSprMot', 's8', 0, paper), ('_iCharCnt', 's16', 0, 37 + si)],
                    {'GameData_getSwitchChar': chars, 'GameData_getSwitchListUpChar': chars, 'GameData_getSwitchShowChar': show,
                     'GameData_getShowCharArrayIdx': showidx, 'GameData_getSwitchPassChar': [1] * 10},
                    pre=[('_poke', '_bInGame', 'u8', 0, in_game), ('CharMenu_init', 1), ('CharMenu_selChar', cur)], frames=2 if cur == 1 else 1)

# ---- CharInfoMenu_Render @0x332ac / CharDscMenu_Render @0x326e0 ----
PROF = [((i * 5 + 3) % 7) % 4 for i in range(104)]
for in_game in (1, 0):
    for chars, ccur in ((CHAR_SETS[0], 0), (CHAR_SETS[0], 3), (CHAR_SETS[2], 8)):
        cnt = sum(1 for k in range((chars and ccur) * 0, 0))  # placeholder
        for icur in (0, 2, 5):
            sw = {'GameData_getSwitchChar': chars, 'GameData_getSwitchListUpChar': chars, 'GameData_getSwitchShowChar': [1, 0, 1, 1] * 4,
                  'GameData_getShowCharArrayIdx': [0, -1, 1, -1, 2, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1, -1],
                  'GameData_getSwitchPassChar': [1] * 10, 'GameData_getSwitchProfile': PROF}
            base = [('_poke', '_bInGame', 'u8', 0, in_game), ('CharMenu_init', 1), ('CharMenu_selChar', ccur), ('CharInfoMenu_Init', ccur),
                    ('_poke', '_charInfoMenu', 's16', 0, icur)]
            for paper in ((7, 8) if in_game else (0x11,)):
                add('charinfo', 'CharInfoMenu_Render', [('_bInGame', 'u8', 0, in_game), ('_iGmPaperSprMot', 's8', 0, paper)], sw,
                    pre=base + [('MenuFrame_changeCMCursorEff', 0, 7)], frames=2 if icur == 2 else 1)
            for opt7 in (0, 1):
                for scroll in (0, 1, 3):
                    add('chardsc', 'CharDscMenu_Render', [('_bInGame', 'u8', 0, in_game), ('_iGmPaperSprMot', 's8', 0, 8 if in_game else 0x11)], sw,
                        pre=base + [('_poke', '_iOptionSel', 'u8', 7, opt7), ('CharDscMenu_selectInfo', icur)] + [('MenuFrame_keyPageText', -2)] * scroll)

# ---- KeywordMenu_Render @0x6c878 / KeywordDscMenu_Render @0x6b514 ----
KW = [((i * 7 + 2) % 9) % 4 for i in range(212)]
KW0 = [0] * 212
for in_game in (1, 0):
    for cat in (0, 1, 2):
        for sw, curs in ((KW, (0, 3, 6, 7, 20, 21, 30)), (KW0, (0,))):
            for cur in curs:
                pre = [('_poke', '_bInGame', 'u8', 0, in_game), ('_poke', '_keyWordType', 's8', 0, cat), ('_poke', '_keyWordTab', 'u8', 0, 0),
                       ('KeywordMenu_init',), ('MenuFrame_changeCMCursorEff', 0, 9), ('MenuFrame_changeCMCursorEff', 1, 7)]
                pokes = [('_bInGame', 'u8', 0, in_game), ('_iMiniMapIdx', 's8', 0, (cur * 5) % 40), ('_iKeyCnt', 's16', 0, 77)]
                add('keyword', 'KeywordMenu_Render', pokes + [('_iGmPaperSprMot', 's8', 0, 0xd if in_game else 0x11)], {'GameData_getSwitchKeyword': sw},
                    pre=pre + [('_poke', '_keyWordMenu', 's16', 0, cur), ('_clamp', '_keyWordMenu')], frames=2 if cur == 3 else 1)
                if sw is KW and cur in (0, 7, 21):
                    for img in (0, 1):
                        add('keyworddsc', 'KeywordDscMenu_Render', pokes + [('_iGmPaperSprMot', 's8', 0, 0xe if in_game else 0x11), ('_isKeyImgShow', 'u8', 0, img)],
                            {'GameData_getSwitchKeyword': sw}, pre=pre + [('_poke', '_keyWordMenu', 's16', 0, cur), ('_clamp', '_keyWordMenu'), ('_poke', '_iOptionSel', 'u8', 7, 0),
                                                                          ('_callcur', 'KeywordDscMenu_selectKeyword', '_keyWordMenu')])
# ---- TimeLine_Render @0x58fa0 (TimeLine_Init @0x54e00) ----
TLD = [(0xff if (i * 5) % 7 < 3 else (i * 11) % 118) for i in range(132)]
for quick in (0, 1):
    for ccur, tcur in ((0, 0), (1, 5), (3, 10), (2, 32), (0, 27)):
        for paper in ((0xd, 9) if not quick else (0x11, 0xf)):
            add('timeline', 'TimeLine_Render', [('_iGmPaperSprMot', 's8', 0, paper)], {'GameData_getSwitchTimeCharOn': [1, 0, 1, 1]},
                pre=[('_poke', '_bInGame', 'u8', 0, 1), ('_poke', '_isTimeQuick', 'u8', 0, quick), ('_poke', '_iTimeCharCurIdx', 's8', 0, ccur),
                     ('_poke', '_iTimeTimeCurIdx', 's8', 0, tcur), ('TimeLine_Init',), ('_bytes', '_iTimeLData', TLD)], frames=2 if tcur == 5 else 1)

# ---- collection: CollMain_Render @0x8d52c / EndingMenu_Render @0x8d198 / EndDscMenu_Render @0x8c110 ----
# MenuFrame_DrawPopupY @0x784ec runs for real (its four GM_DrawEffect quads log
# with the _cGUIImage child 0x16 they draw); the collection counters are the
# checkCompPercent globals poked per case.
g.stub('MenuFrame_DrawPopupY', lambda mu: None)
g.call('CollMain_loadRes')  # _cGUIImage = i/MGR_GUI (the popup quad child 0x16 sizes)
COLL_SETS = ((100, 210, 30, 20), (37, 101, 4, 9), (0, 0, 0, 0), (99, 209, 29, 19))
for st_ in range(7):
    for cur in ((0, 1, 2, 3) if st_ == 0 else (2,)):
        for k, (cc, kc, ec, mc) in enumerate(COLL_SETS if st_ == 0 else COLL_SETS[1:2]):
            cur_cnt = cc + kc + ec + mc
            add('collmain', 'CollMain_Render', [('_bInGame', 'u8', 0, 0), ('_iGmPaperSprMot', 's8', 0, 0x11), ('_iCollMainState', 's8', 0, st_),
                                                ('_iCollAllCnt', 's16', 0, 0x168), ('_iCollCurCnt', 's16', 0, cur_cnt),
                                                ('_iCompPercent', 's8', 0, (cur_cnt * 100) // 0x168)],
                pre=[('MenuFrame_setMenu', S['_collMenu'], 4, 1, 4), ('_poke', '_collMenu', 's16', 0, cur), ('MenuFrame_changeCMCursorEff', 0, 1)],
                frames=2 if cur == 1 else 1)
add('collmain', 'CollMain_Render', [('_bInGame', 'u8', 0, 0), ('_iGmPaperSprMot', 's8', 0, 0x0f)], pre=[('MenuFrame_setMenu', S['_collMenu'], 4, 1, 4)])
END_SW = [((i * 7 + 3) % 5 == 0) * 1 for i in range(30)]
END_ALL = [1] * 30
for sw, ecnt in ((END_SW, 6), (END_ALL, 30), ([0] * 30, 0)):
    for cur in (0, 1, 6, 7, 20, 21, 29):
        pk = [('_bInGame', 'u8', 0, 0), ('_iGmPaperSprMot', 's8', 0, 0x11), ('_iEndingCnt', 's16', 0, ecnt)]
        pre = [('EndingMenu_Init',), ('MenuFrame_changeCMCursorEff', 1, 7), ('_poke', '_endMenu', 's16', 0, cur)]
        add('ending', 'EndingMenu_Render', pk, {'GameData_getSwitchEnd': sw}, pre=pre, frames=2 if cur == 1 else 1)
        if cur in (0, 6, 21):
            for scroll in (0, 1, 2):
                add('enddsc', 'EndDscMenu_Render', pk, {'GameData_getSwitchEnd': sw},
                    pre=pre + [('_poke', '_iOptionSel', 'u8', 7, 0), ('_callcur', 'EndDscMenu_selectEnding', '_endMenu')] + [('MenuFrame_keyPageText', -2)] * scroll)
add('ending', 'EndingMenu_Render', [('_bInGame', 'u8', 0, 0), ('_iGmPaperSprMot', 's8', 0, 0x0f)], {'GameData_getSwitchEnd': END_SW}, pre=[('EndingMenu_Init',)])
add('enddsc', 'EndDscMenu_Render', [('_bInGame', 'u8', 0, 0), ('_iGmPaperSprMot', 's8', 0, 0x0f)], {'GameData_getSwitchEnd': END_SW}, pre=[('EndingMenu_Init',)])

out_cases = []
for c in CASES:
    calls = run_case(c)
    out_cases.append({**c, 'calls': calls})
# ---- MenuFrame key arithmetic (keyUpDownRow @0x77920 / keyLeftRight @0x77378 / getCurPage) ----
MF = []
mf = g.alloc(16)
for b4, cols, count, per in ((3, 5, 20, 15), (3, 7, 30, 21), (1, 1, 5, 5), (3, 3, 10, 9), (2, 4, 7, 8)):
    for cur in range(count):
        row = []
        for key in (-1, -2, -3, -4, 0x32, 0x38, 0x34, 0x36):
            g.call('MenuFrame_setMenu', mf, b4, cols, count)
            g.call('MenuFrame_setPage', mf, per)
            g.w16(mf, cur)
            fn = 'MenuFrame_keyUpDownRow' if key in (-1, -2, 0x32, 0x38) else 'MenuFrame_keyLeftRight'
            r = g.call(fn, mf, key & 0xffffffff)
            row.append([key, s32(r), s16(g.r16(mf)), s8(g.call('MenuFrame_getCurPage', mf) & 0xff)])
        MF.append({'cfg': [b4, cols, count, per], 'cur': cur, 'keys': row,
                   'struct': [s16(g.r16(mf + 2)), s8(g.r8(mf + 4)), s8(g.r8(mf + 5)), s8(g.r8(mf + 6)), s8(g.r8(mf + 7))]})
FLOORMOT = []
for idx in range(-1, 64):
    fl = s8(g.call('MiniMap_getCurFloor', idx & 0xffffffff) & 0xff)
    FLOORMOT.append([idx, fl, s8(g.call('MiniMap_getCurMapMot', fl & 0xffffffff, idx & 0xffffffff) & 0xff)])
# ---- input: the leaves' KeyPressed / KeyProc / checkTouchPoint on the real words ----
# Side-effect callees are logged (not run); the state after the call is read back.
INLOG = []
SIDE = ('GameMenu_select', 'GameMenu_LeftRight', 'DetailMenu_Close', 'CollMain_OnMsgOpen', 'GameFrame_SetElementFunc', 'CharInfoMenu_OnMsgOpen',
        'CharMenu_OnMsgOpen', 'CharDscMenu_OnMsgOpen', 'KeywordDscMenu_OnMsgOpen', 'KeywordMenu_OnMsgOpen', 'Minimap_freeRes', 'CharMenu_releaseSprite',
        'KeywordMenu_freeRes', 'TimeLine_ReleaseRes', 'MainFrame_initTouchPoint', 'stuSetPage', 'stuAttachPage', 'stuDetachPage',
        'KeywordDscMenu_loadKeywordImg', 'KeywordDscMenu_releaseKeywordImg', 'CharMenu_loadSprite', 'MainFrame_KeyPressed', 'stuInitActCode')
ACT = [0]


def side(name):
    def f(mu):
        INLOG.append([name, s32(g.reg(0)), s32(g.reg(1))])
        g.ret(0)
    return f


def run_input(case):
    saved = {}
    for n in SIDE:
        if n in S:
            g.stub(n, side(n))
    g.stub('stuGetActCode', lambda mu: g.ret(ACT[0] & 0xffffffff))
    g.stub('MC_knlCurrentTime', lambda mu: (g.uc.reg_write(A.UC_ARM_REG_R1, 0), g.ret(1000)))
    for k, tab in case.get('sw', {}).items():
        SW[k] = tab
    for pre in case.get('pre', []):
        if pre[0] == '_poke':
            poke(pre[1], pre[2], pre[4], pre[3])
        elif pre[0] == '_clamp':
            cnt = s16(g.r16(S[pre[1]] + 2))
            if cnt > 0 and s16(g.r16(S[pre[1]])) >= cnt:
                g.w16(S[pre[1]], cnt - 1)
        elif pre[0] == '_bytes':
            for k, v in enumerate(pre[2]):
                g.w8(S[pre[1]] + k, v & 0xff)
        elif pre[0] == '_callcur':
            g.call(pre[1], s16(g.r16(S[pre[2]])) & 0xffffffff)
        else:
            g.call(pre[0], *[a & 0xffffffff for a in pre[1:]])
    for sym, typ, off, val in case.get('poke', []):
        poke(sym, typ, val, off)
    g.w32(S['_iKeyCode'], (-9999) & 0xffffffff)
    g.w32(S['_lMouseCTime'], 0)
    g.w32(S['_lMouseCTime'] + 4, 0)
    cm0 = [[s8(g.r8(S['_cEffSprMot'] + 2 * i)), s8(g.r8(S['_cEffSprMot'] + 2 * i + 1))] for i in range(4)]
    INLOG.clear()
    for step in case['steps']:
        if step[0] == 'key':
            g.call(case['keyFn'], step[1] & 0xffffffff)
            if case.get('procFn'):
                g.call(case['procFn'])
        elif step[0] == 'age':  # the key has been held: _lMouseCTime := step[1] (now reads 1000)
            g.w32(S['_lMouseCTime'], step[1])
            g.w32(S['_lMouseCTime'] + 4, 0)
        elif step[0] == 'proc':  # one more frame of the element's KeyProc over the latch
            g.call(case['procFn'])
        else:
            ACT[0] = step[1]
            g.call(case['tapFn'])
    st = {}
    for sym in case.get('read', []):
        st[sym] = [s16(g.r16(S[sym])), s16(g.r16(S[sym] + 2))]
    for sym in case.get('read8', []):
        st[sym] = s8(g.r8(S[sym]))
    for sym in case.get('read16', []):
        st[sym] = s16(g.r16(S[sym]))
    st['ptPos'] = s16(g.r16(S['_pageText'] + 0x1a))
    st['keyCode'] = s32(g.r32(S['_iKeyCode']))
    st['mouseCTime'] = s32(g.r32(S['_lMouseCTime']))
    st['_cEffSprMot'] = [[s8(g.r8(S['_cEffSprMot'] + 2 * i)), s8(g.r8(S['_cEffSprMot'] + 2 * i + 1))] for i in range(4)]
    return {'log': [list(x) for x in INLOG], 'state': st, 'cm0': cm0}


INPUT = []


def inp(leaf, keyFn, tapFn, pre, pokes, steps, read=(), read8=(), read16=(), sw=None, procFn=None):
    INPUT.append({'leaf': leaf, 'keyFn': keyFn, 'tapFn': tapFn, 'procFn': procFn, 'pre': pre, 'poke': pokes, 'steps': steps,
                  'read': list(read), 'read8': list(read8), 'read16': list(read16), 'sw': sw or {}})


KEYS = [-1, -2, -3, -4, -5, -16, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]
# MissionMenu
for in_game in (1, 0):
    for paper in (0x11, 0x0f):
        for cur in (0, 4, 5, 14, 15, 19):
            pre = [('_poke', '_bInGame', 'u8', 0, in_game), ('MissionMenu_Init',), ('_poke', '_missionMenu', 's16', 0, cur)]
            pk = [('_iGmPaperSprMot', 's8', 0, paper)]
            for k in KEYS:
                inp('mission', 'MissionMenu_KeyPressed', None, pre, pk, [['key', k]], read=['_missionMenu'])
            if paper == 0x11:
                for a in range(15000, 15019):
                    inp('mission', None, 'MissionMenu_checkTouchPoint', pre, pk, [['tap', a]], read=['_missionMenu'])
# MiniMap
for on, idx in ((1, 3), (0, 3), (1, -1)):
    for paper in (0x11, 0x0f):
        pk = [('_isMipimapOn', 'u8', 0, on), ('_iMiniMapIdx', 's8', 0, idx), ('_iGmPaperSprMot', 's8', 0, paper),
              ('_isTouchPhone', 'u8', 0, 1), ('_tPointX', 's16', 0, 120), ('_tPointY', 's16', 0, 200)]
        for k in KEYS:
            inp('minimap', 'MiniMap_KeyPressed', None, [], pk, [['key', k]])
        for a in (14999, 15000, 15001, 15002):
            inp('minimap', None, 'MiniMap_checkTouchPoint', [], pk, [['tap', a]])
# CharMenu / CharInfoMenu / CharDscMenu
CSW = {'GameData_getSwitchChar': CHAR_SETS[0], 'GameData_getSwitchListUpChar': CHAR_SETS[0], 'GameData_getSwitchShowChar': [1] * 16,
       'GameData_getShowCharArrayIdx': [-1] * 16, 'GameData_getSwitchPassChar': [1] * 10, 'GameData_getSwitchProfile': PROF}
for in_game in (1, 0):
    for cur in (0, 3, 6, 7, 8):
        pre = [('_poke', '_bInGame', 'u8', 0, in_game), ('CharMenu_init', 1), ('CharMenu_selChar', cur)]
        pk = [('_iGmPaperSprMot', 's8', 0, 6 if in_game else 0x11)]
        for k in KEYS:
            inp('char', 'CharMenu_KeyPressed', None, pre, pk, [['key', k]], read=['_charMenu'], sw=CSW)
        for a in range(15000, 15015):
            inp('char', None, 'CharMenu_checkTouchPoint', pre, pk, [['tap', a]], read=['_charMenu'], sw=CSW)
    for ccur, icur in ((0, 0), (0, 2), (3, 1)):
        pre = [('_poke', '_bInGame', 'u8', 0, in_game), ('CharMenu_init', 1), ('CharMenu_selChar', ccur), ('CharInfoMenu_Init', ccur),
               ('_poke', '_charInfoMenu', 's16', 0, icur), ('_clamp', '_charInfoMenu')]
        pk = [('_iGmPaperSprMot', 's8', 0, 7 if in_game else 0x11)]
        for k in KEYS:
            inp('charinfo', 'CharInfoMenu_KeyPressed', None, pre, pk, [['key', k]], read=['_charInfoMenu'], sw=CSW)
        for a in range(15000, 15016):
            inp('charinfo', None, 'CharInfoMenu_checkTouchPoint', pre, pk, [['tap', a]], read=['_charInfoMenu'], sw=CSW)
        pre2 = pre + [('_poke', '_iOptionSel', 'u8', 7, 0), ('_callcur', 'CharDscMenu_selectInfo', '_charInfoMenu')]
        pk2 = [('_iGmPaperSprMot', 's8', 0, 8 if in_game else 0x11)]
        for k in KEYS:
            inp('chardsc', 'CharDscMenu_KeyPressed', None, pre2, pk2, [['key', k]], read=['_charInfoMenu', '_pageText'], read8=['_charDscIdx'], sw=CSW)
        for a in range(15000, 15010):
            inp('chardsc', None, 'CharDscMenu_checkTouchPoint', pre2, pk2, [['tap', a]], read=['_charInfoMenu'], sw=CSW)
# KeywordMenu / KeywordDscMenu (touch phone)
for in_game in (1, 0):
    for cat, cur in ((0, 0), (0, 6), (1, 7), (1, 20), (2, 3)):
        pre = [('_poke', '_bInGame', 'u8', 0, in_game), ('_poke', '_isTouchPhone', 'u8', 0, 1), ('_poke', '_keyWordType', 's8', 0, cat),
               ('_poke', '_keyWordTab', 'u8', 0, 0), ('KeywordMenu_init',), ('MenuFrame_changeCMCursorEff', 0, 9), ('MenuFrame_changeCMCursorEff', 1, 7),
               ('_poke', '_keyWordMenu', 's16', 0, cur), ('_clamp', '_keyWordMenu')]
        pk = [('_iGmPaperSprMot', 's8', 0, 0xd if in_game else 0x11)]
        sw = {'GameData_getSwitchKeyword': KW}
        for k in KEYS:
            inp('keyword', 'KeywordMenu_KeyPressed', None, pre, pk, [['key', k]], read=['_keyWordMenu'], read8=['_keyWordType', '_keyWordTab'], sw=sw,
                procFn='KeywordMenu_KeyProc')
        for a in range(15000, 15032):
            inp('keyword', None, 'KeywordMenu_checkTouchPoint', pre, pk, [['tap', a]], read=['_keyWordMenu'], read8=['_keyWordType'], sw=sw)
        pre2 = pre + [('_poke', '_iOptionSel', 'u8', 7, 0), ('_callcur', 'KeywordDscMenu_selectKeyword', '_keyWordMenu')]
        for img in (0, 1):
            pk2 = [('_iGmPaperSprMot', 's8', 0, 0xe if in_game else 0x11), ('_isKeyImgShow', 'u8', 0, img)]
            for k in KEYS:
                inp('keyworddsc', 'KeywordDscMenu_KeyPressed', None, pre2, pk2, [['key', k]], read=['_keyWordMenu', '_pageText'],
                    read8=['_keyDscIdx', '_isKeyImgShow'], sw=sw)
            for a in range(15000, 15012):
                inp('keyworddsc', None, 'KeywordDscMenu_checkTouchPoint', pre2, pk2, [['tap', a]], read8=['_isKeyImgShow'], sw=sw)
# TimeLine
for quick in (0, 1):
    for ccur, tcur in ((0, 0), (1, 5), (3, 32), (2, 10)):
        pre = [('_poke', '_bInGame', 'u8', 0, 1), ('_poke', '_isTimeQuick', 'u8', 0, quick), ('_poke', '_iTimeCharCurIdx', 's8', 0, ccur),
               ('_poke', '_iTimeTimeCurIdx', 's8', 0, tcur), ('TimeLine_Init',)]
        pk = [('_iGmPaperSprMot', 's8', 0, 0x11 if quick else 0xd)]
        rd = dict(read=['_timeCharMenu', '_timeTimeMenu'], read16=['_iTimeCharStartIdx', '_iTimeTimeStartIdx'])
        for k in KEYS:
            inp('timeline', 'TimeLine_KeyPressed', None, pre, pk, [['key', k]], procFn='TimeLine_KeyProc', **rd)
        for a in range(15000, 15037):
            inp('timeline', None, 'TimeLine_checkTouchPoint', pre, pk, [['tap', a]], **rd)

# Hold-to-repeat: KeywordMenu_KeyProc @0x6cdfc / TimeLine_KeyProc @0x59f6c over a held key
# (_lMouseCTime aged past 500 ms -> pressUDLRKey(key, 1) / timeSetCurPage(0, 0, key) every frame).
for cat, cur in ((0, 0), (0, 6), (0, 7), (1, 13), (1, 20), (2, 3)):
    pre = [('_poke', '_bInGame', 'u8', 0, 1), ('_poke', '_isTouchPhone', 'u8', 0, 1), ('_poke', '_keyWordType', 's8', 0, cat),
           ('_poke', '_keyWordTab', 'u8', 0, 0), ('KeywordMenu_init',), ('MenuFrame_changeCMCursorEff', 0, 9), ('MenuFrame_changeCMCursorEff', 1, 7),
           ('_poke', '_keyWordMenu', 's16', 0, cur), ('_clamp', '_keyWordMenu')]
    for k in (-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38):
        for steps in ([['key', k], ['proc'], ['proc']], [['key', k], ['age', 400], ['proc']], [['key', k], ['age', 499], ['proc']],
                      [['key', k], ['age', 1], ['proc'], ['proc'], ['proc'], ['proc'], ['proc'], ['proc'], ['proc'], ['proc']]):
            inp('kwhold', 'KeywordMenu_KeyPressed', None, pre, [('_iGmPaperSprMot', 's8', 0, 0xd)], steps, read=['_keyWordMenu'],
                sw={'GameData_getSwitchKeyword': KW}, procFn='KeywordMenu_KeyProc')
for ccur, tcur in ((0, 0), (1, 5), (3, 32), (2, 10)):
    pre = [('_poke', '_bInGame', 'u8', 0, 1), ('_poke', '_isTimeQuick', 'u8', 0, 0), ('_poke', '_iTimeCharCurIdx', 's8', 0, ccur),
           ('_poke', '_iTimeTimeCurIdx', 's8', 0, tcur), ('TimeLine_Init',)]
    for k in (-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38):
        for steps in ([['key', k], ['proc'], ['proc']], [['key', k], ['age', 400], ['proc']],
                      [['key', k], ['age', 1], ['proc'], ['proc'], ['proc'], ['proc'], ['proc'], ['proc']]):
            inp('tlhold', 'TimeLine_KeyPressed', None, pre, [('_iGmPaperSprMot', 's8', 0, 0xd)], steps, procFn='TimeLine_KeyProc',
                read=['_timeCharMenu', '_timeTimeMenu'], read16=['_iTimeCharStartIdx', '_iTimeTimeStartIdx'])

# Collection hub / ending gallery / ending description
SIDE += ('MissionMenu_OnMsgOpen', 'EndingMenu_OnMsgOpen', 'EndDscMenu_OnMsgOpen', 'StartMenu_OnMsgOpen', 'CollMain_freeRes', 'MenuFrame_keyPressPopupMsg')
for st_ in range(7):
    for paper in ((0x11, 0x0f) if st_ == 0 else (0x11,)):
        for cur in ((0, 1, 3) if st_ == 0 else (2,)):
            pre = [('MenuFrame_setMenu', S['_collMenu'], 4, 1, 4), ('_poke', '_collMenu', 's16', 0, cur), ('_poke', '_iCollMainState', 's8', 0, st_)]
            pk = [('_iGmPaperSprMot', 's8', 0, paper)]
            for k in KEYS:
                inp('collmain', 'CollMain_KeyPressed', None, pre, pk, [['key', k]], read=['_collMenu'], read8=['_iCollMainState'])
            if paper == 0x11:
                for a in range(14999, 15007):
                    inp('collmain', None, 'CollMain_checkTouchPoint', pre, pk, [['tap', a]], read=['_collMenu'], read8=['_iCollMainState'])
for cur in (0, 1, 6, 7, 20, 21, 27, 29):
    pre = [('EndingMenu_Init',), ('MenuFrame_changeCMCursorEff', 1, 7), ('_poke', '_endMenu', 's16', 0, cur)]
    for paper in (0x11, 0x0f):
        pk = [('_iGmPaperSprMot', 's8', 0, paper)]
        for k in KEYS:
            inp('ending', 'EndingMenu_KeyPressed', None, pre, pk, [['key', k]], read=['_endMenu'])
    for a in range(14998, 15026):
        inp('ending', None, 'EndingMenu_checkTouchPoint', pre, [('_iGmPaperSprMot', 's8', 0, 0x11)], [['tap', a]], read=['_endMenu'])
    if cur in (0, 6, 29):
        pre2 = pre + [('_poke', '_iOptionSel', 'u8', 7, 0), ('_callcur', 'EndDscMenu_selectEnding', '_endMenu')]
        for paper in (0x11, 0x0f):
            for k in KEYS:
                inp('enddsc', 'EndDscMenu_KeyPressed', None, pre2, [('_iGmPaperSprMot', 's8', 0, paper)], [['key', k]], read=['_endMenu', '_pageText'],
                    sw={'GameData_getSwitchEnd': END_SW})
        for a in range(14999, 15005):
            inp('enddsc', None, 'EndDscMenu_checkTouchPoint', pre2, [('_iGmPaperSprMot', 's8', 0, 0x11)], [['tap', a]], read=['_endMenu'],
                sw={'GameData_getSwitchEnd': END_SW})

# ---- CollMain_checkCompPercent @0x8dd94 + CollMain_Proc @0x8da30 + the popup keys ----
CNT = {}
HAVE = set()
PLOG = []
for n, key in (('GameData_getOpenProfileAllCnt', 'char'), ('GameData_getCountAllOpenKeyword', 'key'), ('GameData_getOpenEndCnt', 'end'),
               ('GameData_getOpenMissionCnt', 'mission')):
    g.stub(n, (lambda k: (lambda mu: g.ret(CNT.get(k, 0))))(key))
g.stub('GameData_getCollItemSwitch', lambda mu: g.ret(CNT['coll'][s32(g.reg(0))] if 0 <= s32(g.reg(0)) < 4 else 0))
g.stub('GameData_getMissionSwitch', lambda mu: g.ret(CNT['ms'].get(s32(g.reg(0)), 0)))
g.stub('Item_haveItem', lambda mu: g.ret(1 if s32(g.reg(0)) in HAVE else 0))


def plog(name):
    def f(mu):
        PLOG.append([name, s32(g.reg(0)), s32(g.reg(1))])
        if name == 'Item_insertItem':
            HAVE.add(s32(g.reg(0)))
        elif name == 'GameData_setCollItemSwitch':
            CNT['coll'][s32(g.reg(0))] = s32(g.reg(1))
        elif name == 'GameData_setMissionSwitch':
            CNT['ms'][s32(g.reg(0))] = s32(g.reg(1))
        g.ret(0)
    return f


for n in ('Item_insertItem', 'GameData_setMissionSwitch', 'GameData_setCollItemSwitch', 'GameData_setCashSwitch', 'GameData_saveType', 'CollMain_select'):
    g.stub(n, plog(n))
FLAGS = ('_isCompChar', '_isCompKey', '_isCompEnd', '_isCompMission', '_isMissionChar', '_isMissionKey', '_isMissionEnd')
PROC = []
for cc, kc, ec, mc in ((100, 210, 30, 20), (100, 0, 0, 0), (0, 210, 0, 0), (0, 0, 30, 0), (0, 0, 0, 20), (37, 101, 4, 9), (99, 209, 29, 19), (100, 210, 0, 0)):
    for coll in ((0, 0, 0, 0), (1, 1, 1, 1), (1, 0, 1, 0)):
        for ms in ({}, {16: 1, 17: 1, 18: 1}, {17: 1}):
            for have in ((), (0xa6, 0xa7, 0xa8, 0xa9)):
                CNT.clear()
                CNT.update({'char': cc, 'key': kc, 'end': ec, 'mission': mc, 'coll': list(coll), 'ms': dict(ms)})
                HAVE.clear()
                HAVE.update(have)
                for f in FLAGS:
                    g.w8(S[f], 0)
                g.w8(S['_iCollMainState'], 0)
                g.w8(S['_iGmPaperSprMot'], 0x11)
                PLOG.clear()
                g.call('CollMain_checkCompPercent', 1)
                trace = [{'after': 'open', 'state': s8(g.r8(S['_iCollMainState'])), 'flags': [g.r8(S[f]) for f in FLAGS],
                          'cnt': [s16(g.r16(S[x])) for x in ('_iCharCnt', '_iKeyCnt', '_iEndingCnt', '_iMissionCnt', '_iCollCurCnt', '_iCollAllCnt')],
                          'pct': s8(g.r8(S['_iCompPercent'])), 'log': list(PLOG)}]
                for step in ['proc', 'key-5', 'proc', 'proc', 'key-5', 'proc'] * 5:
                    PLOG.clear()
                    if step == 'proc':
                        g.call('CollMain_Proc')
                    else:
                        g.call('CollMain_KeyPressed', (-5) & 0xffffffff)
                    trace.append({'after': step, 'state': s8(g.r8(S['_iCollMainState'])), 'flags': [g.r8(S[f]) for f in FLAGS], 'log': list(PLOG)})
                PROC.append({'cnt': [cc, kc, ec, mc], 'coll': list(coll), 'ms': {str(k): v for k, v in ms.items()}, 'have': list(have), 'trace': trace})
g.stub('CollMain_select', lambda mu: None)  # real again for the input vectors
MAINMENU_ORDER = [s8(g.r8(S['_iMainMenuOrder'] + i)) for i in range(5)]
GUI16 = [s16(g.r16(g.r32(S['_cGUIImage']) + 0x18 * 0x16 + 2)), s16(g.r16(g.r32(S['_cGUIImage']) + 0x18 * 0x16 + 4))]

MAXF = {}
for sym in ('_SprCMEff',):
    if sym in S:
        MAXF[sym] = [s8(g.call('SP_getMaxFrame', S[sym] + 8, a, 0) & 0xff) for a in range(24)]
for c in INPUT:
    c['out'] = run_input(c)
out = {'proc': PROC, 'mainMenuOrder': MAINMENU_ORDER, 'gui16': GUI16, 'input': INPUT, 'floorMot': FLOORMOT, 'maxFrame': MAXF, 'menuFrame': MF, 'source': {'sha256': hashlib.sha256(g.raw).hexdigest(), 'lcd': [W, H]},
       'notes': 'Generated by tools/rop-audit/rop3-notebook-cpu.py — see the header.', 'cases': out_cases}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf8') as _f:
    json.dump(out, _f, ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, len(out_cases))
