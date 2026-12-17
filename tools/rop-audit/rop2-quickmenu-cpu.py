#!/usr/bin/env python3
"""rop2-quickmenu-cpu.py — run the RoP2 guest's QUICK item bag (the '3' key /
quick-row cell: QuickMenu_*) on the real instruction words and write the
golden vectors tests/rop2-parity-items-menus.test.js replays through the port
(src/ui/rop2/quickmenu.js + src/render/rop2/quickmenu.js).

    python3 tools/rop-audit/rop2-quickmenu-cpu.py \
        [tests/fixtures/rop2-parity-items-menus/quickmenu-vectors.json]

Runs natively (unicorn, libroomofprey2.arm32 at its link addresses, .rel.dyn
applied): QuickMenu_OnMsgOpen(1) @0x7090c (GameFrame_KeyProc '3' @0x44fc8),
QuickMenu_KeyPressed @0x70a84, QuickMenu_checkTouchPoint @0x6e96c and one
QuickMenu_Render @0x70bfc per frame (Quick_checkLoop, the [+7] confirm, the
[+4] fade latch) with every state/bag/merge/disassembly/notify routine they
reach. The draw leaves are recorded, never rasterised: DM_FillRectAlphaRGB,
DM_FillRoundRectRGB, DM_SetFgColor/DM_FillRect, Gbm_DrawGbmImg, Gbm_getGbm +
GM_DrawEffect, Item_DrawItemIcon2, MenuFrame_drawRoundLineRect,
MenuFrame_drawMenuSelRect, HF_SetColor, HF_DrawTextAnchorH,
ItemData_DrawTextAnchor, Map_drawMap, EventMgr_drawEvtPopup,
GameMenu_drawCancel; the text getters answer tokens (T:bank:id, N:item,
C:char, J:char). CSV_getByte answers from public/assets2/content.json (the
same table readers as tools/rop-audit/rop2-itemmenu-cpu.py).
"""
from pathlib import Path as _Path
import io
import json
import os
import random
import struct
import sys

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32')
with open(os.path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json')) as _f:
    _SYMS_RAW = json.load(_f)
if isinstance(_SYMS_RAW, dict):
    SYMS = _SYMS_RAW['symbols']
else:
    # Shared-tree list format: [{name, value, size}]. func/data addresses never
    # collide (only undefined imports share value 0), so every entry doubles as
    # an ADDR2SYM row; bank pointers are data symbols either way.
    SYMS = {e['name']: {'addr': e['value'], 'type': 'object'} for e in _SYMS_RAW}
with open(os.path.join(ROOT, 'public', 'assets2', 'content.json'), encoding='utf8') as _f:
    CONTENT = json.load(_f)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'quickmenu-vectors.json')
MEMCPY_GOT, MEMSET_GOT = 0x8bd7c, 0x8be24
ADDR2SYM = {v['addr']: k for k, v in SYMS.items() if v['type'] != 'func'}


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


ITEMS = {it['id']: it for it in CONTENT['items']}
RECIPES = {r['id']: r for r in CONTENT['recipes']}
DISASM = {d['id']: d for d in CONTENT['disassembly']}


def csv_byte(table, row, col):
    if table == 2:
        it = ITEMS[row]
        if 2 <= col <= 4:
            return s8(it['mix'][col - 2])
        if col == 5:
            return s8(it['disAsm'])
    elif table == 3:
        r = RECIPES[row]
        return s8([r['in0'], r['in1'], r['result0'], r['result1']][col - 2])
    elif table == 4:
        return s8(DISASM[row]['slots'][col - 2])
    raise RuntimeError(f'CSV_getByte({table},{row},{col}) outside the item tables')


def token(v):
    v &= 0xffffffff
    kind = v >> 24
    if kind == 0x70:
        return f'T:{(v >> 12) & 0xfff}:{v & 0xfff}'
    if kind == 0x71:
        return f'N:{v & 0xffff}'
    if kind == 0x72:
        return f'C:{v & 0xffff}'
    if kind == 0x73:
        return f'J:{v & 0xffff}'
    return f'?{v:#x}'


class Guest:
    STACK, HEAP, RET, SENT = 0x10000000, 0x20000000, 0x3FF00000, 0x3FE00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg['p_vaddr'], raw[seg['p_offset']:seg['p_offset'] + seg['p_filesz']])
        rel = elf.get_section_by_name('.rel.dyn')
        st = elf.get_section(rel['sh_link'])
        for r in rel.iter_relocations():
            if r['r_info_type'] == 23:
                continue
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if not val:
                continue
            if r['r_info_type'] == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif r['r_info_type'] == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        self.pristine = {}
        for seg in loads:
            a = seg['p_vaddr'] & ~0xFFF
            n = ((seg['p_vaddr'] + seg['p_memsz'] + 0xFFF) & ~0xFFF) - a
            self.pristine[a] = bytes(uc.mem_read(a, n))
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x100000)
        uc.mem_map(self.RET, 0x1000)
        uc.mem_map(self.SENT, 0x1000)
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.log = []
        self.draws = []
        self.roster = []
        R = lambda mu, r: s32(mu.reg_read(r))
        r0 = lambda mu: R(mu, A.UC_ARM_REG_R0)
        r1 = lambda mu: R(mu, A.UC_ARM_REG_R1)
        r2 = lambda mu: R(mu, A.UC_ARM_REG_R2)
        r3 = lambda mu: R(mu, A.UC_ARM_REG_R3)
        sp = lambda mu, o: s32(struct.unpack('<I', bytes(mu.mem_read(mu.reg_read(A.UC_ARM_REG_SP) + o, 4)))[0])
        d = self._draw
        stubs = {
            'CSV_getByte': lambda mu: self._ret(mu, csv_byte(r0(mu), r1(mu), r2(mu))),
            'GameData_getCountEnableChar': lambda mu: self._enable(mu),
            'SM_PlayEff': lambda mu: self._rec(mu, ['sfx']),
            'GameFrame_SetElementFunc': lambda mu: self._leave(mu, ['GameFrame_SetElementFunc']),
            'MainFrame_PointElementAt': lambda mu: self._ret(mu, 0),
            'Text_getText': lambda mu: self._ret(mu, 0x70000000 | ((r0(mu) & 0xfff) << 12) | (r1(mu) & 0xfff)),
            'Text_getTextSize': lambda mu: self._ret(mu, 1000),
            'ItemData_getName': lambda mu: self._ret(mu, 0x71000000 | (r0(mu) & 0xffff)),
            'ItemData_CharGetName': lambda mu: self._ret(mu, 0x72000000 | (r0(mu) & 0xffff)),
            'ItemData_CharGetJob': lambda mu: self._ret(mu, 0x73000000 | (r0(mu) & 0xffff)),
            'Map_drawMap': lambda mu: d(mu, ['map']),
            'GameMenu_drawCancel': lambda mu: d(mu, ['cancel']),
            'EventMgr_drawEvtPopup': lambda mu: d(mu, ['evt', r0(mu)]),
            'DM_FillRectAlphaRGB': lambda mu: d(mu, ['arect', r1(mu), r2(mu), r3(mu), sp(mu, 0), sp(mu, 4), sp(mu, 8) & 0xffffff]),
            'DM_FillRoundRectRGB': lambda mu: d(mu, ['rrect', r1(mu), r2(mu), r3(mu), sp(mu, 0), sp(mu, 4), sp(mu, 8), sp(mu, 12) & 0xffffff]),
            'DM_SetFgColor': lambda mu: d(mu, ['fg', r0(mu) & 0xffffff]),
            'DM_FillRect': lambda mu: d(mu, ['rect', r1(mu), r2(mu), r3(mu), sp(mu, 0)]),
            'Gbm_DrawGbmImg': lambda mu: d(mu, ['img', self._bank(mu.reg_read(A.UC_ARM_REG_R0)), r1(mu), r2(mu), r3(mu), sp(mu, 0)]),
            'Gbm_getGbm': lambda mu: self._getgbm(mu),
            'GM_DrawEffect': lambda mu: d(mu, ['effect', self.last_gbm, r1(mu), r2(mu)] + [sp(mu, o) for o in range(0x0c, 0x2c, 4)]),
            'Item_DrawItemIcon2': lambda mu: d(mu, ['icon2', r0(mu), r1(mu), r2(mu), r3(mu)]),
            'MenuFrame_drawRoundLineRect': lambda mu: d(mu, ['rline', r0(mu), r1(mu), r2(mu), r3(mu), sp(mu, 0), sp(mu, 4) & 0xffffff, sp(mu, 8)]),
            'MenuFrame_drawMenuSelRect': lambda mu: d(mu, ['selrect', r0(mu), r1(mu), r2(mu), r3(mu), sp(mu, 0), sp(mu, 4)]),
            'MenuFrame_drawArrow': lambda mu: d(mu, ['arrow', r0(mu), r1(mu), r2(mu)]),
            'HF_SetColor': lambda mu: d(mu, ['color', r0(mu) & 0xffffff]),
            'HF_DrawTextAnchorH': lambda mu: d(mu, ['text', r1(mu), r2(mu), token(mu.reg_read(A.UC_ARM_REG_R3)), sp(mu, 0), sp(mu, 4)]),
            'ItemData_DrawTextAnchor': lambda mu: d(mu, ['dtext', r1(mu), r2(mu), token(mu.reg_read(A.UC_ARM_REG_R3)), sp(mu, 0)]),
        }
        for name, fn in stubs.items():
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, f=fn: f(mu), begin=addr, end=addr)
        uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: self._rec(mu, ['sentinel-key', s32(mu.reg_read(A.UC_ARM_REG_R0))]), begin=self.SENT, end=self.SENT)
        self.a = {n: SYMS[n]['addr'] for n in (
            '_bag', '_quick', '_quickMenu', '_iQuickLoopCnt', '_evtNtPopup', '_useData', '_countOnChar', '_enAbledCharIdx',
            '_itemPopupEnable', '_itemMergeIdx', '_iMixedItem', '_cntGetItem', '_itemMenuState', '_bInGame', '_tPointX',
            '_tPointY', '_lcdG', '_iIDCursor', '_iCurPlayerIdx', 'nBASE_Render', 'nBASE_KeyPressed', 'mainFrame')}
        self.left = None
        self.last_gbm = None

    def _ret(self, mu, v=None):
        if v is not None:
            mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _rec(self, mu, entry):
        self.log.append(entry)
        self._ret(mu)

    def _draw(self, mu, entry):
        self.draws.append(entry)
        self._ret(mu)

    def _enable(self, mu):
        # GameData_getCountEnableChar(0) @0x40a20 also rebuilds _enAbledCharIdx
        # and _countOnChar (@0x40a44 / @0x40b38): the scenario roster is 0..n-1.
        for i in range(9):
            self.w8(self.a['_enAbledCharIdx'] + i, self.roster[i] if i < len(self.roster) else 0)
        self._ret(mu, len(self.roster))

    def _bank(self, ptr):
        return ADDR2SYM.get(ptr, f'{ptr:#x}')

    def _getgbm(self, mu):
        self.last_gbm = [self._bank(mu.reg_read(A.UC_ARM_REG_R0)), s32(mu.reg_read(A.UC_ARM_REG_R1))]
        self._ret(mu, self.HEAP + 0x800)

    def _leave(self, mu, entry):
        self.log.append(entry)
        self.left = entry
        self.w32(self.a['nBASE_KeyPressed'], self.SENT)
        self.w32(self.a['nBASE_Render'], self.SENT)
        # Native GameFrame_SetElementFunc @0x432f4 tail-calls
        # MainFrame_ElementPointXY @0x43378 (b #0x5bec8), which first calls
        # MainFrame_initTouchPoint @0x5becc (strh -1 to _tPointX/_tPointY
        # @0x5beb0/@0x5beb4) and then tails to the stubbed
        # MainFrame_PointElementAt @0x5bee4. Run that chain for real (LR is
        # untouched, so it returns to the SetElementFunc caller) instead of
        # recording the exiting row with a stale tap point.
        mu.reg_write(A.UC_ARM_REG_PC, SYMS['MainFrame_ElementPointXY']['addr'])

    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        a0, a1, a2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if got == MEMCPY_GOT:
            mu.mem_write(a0, bytes(mu.mem_read(a1, a2)))
        elif got == MEMSET_GOT:
            mu.mem_write(a0, bytes([a1 & 0xff]) * a2)
        else:
            raise RuntimeError(f'unexpected import via GOT {got:#x} @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]

    def call_addr(self, addr, *args):
        for reg, v in zip((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(addr, self.RET, count=2_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def call(self, name, *args):
        return self.call_addr(SYMS[name]['addr'], *args)

    def reset(self, bag, roster, armed, hero=0, pre_q1=0):
        for a, blob in self.pristine.items():
            self.uc.mem_write(a, blob)
        self.uc.mem_write(self.HEAP, b'\0' * 0x1000)
        self.log, self.draws, self.left = [], [], None
        self.roster = list(roster)
        self.w8(self.a['_iCurPlayerIdx'], hero)
        # _quick survives between openings (bss, never re-zeroed): a stale
        # bag cursor from an earlier session is what OnMsgOpen keeps when the
        # world cursor already carries an item (@0x7097c).
        self.w8(self.a['_quick'] + 1, pre_q1)
        lcd = self.a['_lcdG']
        self.w32(lcd, 0xdead0000)
        self.w16(lcd + 0x48, 120)
        self.w16(lcd + 0x4a, 200)
        self.w16(lcd + 0x4c, 240)
        self.w16(lcd + 0x4e, 400)
        cur = self.HEAP
        self.w32(self.a['_iIDCursor'], cur)
        self.w8(cur + 0x20, 1)
        self.w32(self.a['mainFrame'], 0)
        self.w8(self.a['_bInGame'], 1)
        self.call('MainFrame_initTouchPoint')
        self.call('ItemMenu_extern_init')
        self.call('QuickMenu_extern_init')
        self.call('EventMgr_closeEvtPopup')
        for i in range(12):
            self.w16(self.a['_bag'] + 2 * i, bag[i] if i < len(bag) else -1)
        self.w16(self.a['_useData'], -1)
        self.w8(self.a['_useData'] + 2, 0xff)
        self.w8(self.a['_useData'] + 3, hero)
        self.w16(cur + 0x16, -1)
        if armed is not None:
            # The world cursor already carries an item (ItemPop use earlier).
            self.call('Cursor_setItemCursor', bag[armed], armed)
        # GameFrame_KeyProc '3' @0x44fbc: TimerPause(1) + QuickMenu_OnMsgOpen(1).
        self.call('QuickMenu_OnMsgOpen', 1)
        if self.r32(self.a['nBASE_Render']) != SYMS['QuickMenu_Render']['addr']:
            self.left = ['not-opened']

    def frame_counter(self):
        # MainFrame_Get @0x2e61c returns &mainFrame; word 0 is the frame
        # counter MainFrame_InitFrame @0x5bf94 zeroes and MainFrame_Process
        # @0x5bfb4 advances (wrapping past 1000) before the element Render.
        return self.a['mainFrame']

    def element(self):
        if self.left is not None:
            return self.left[0]
        return 'quick'

    def key(self, code):
        self.call_addr(self.r32(self.a['nBASE_KeyPressed']), code)

    def tap(self, x, y):
        # The pointer lands through MainFrame_setTouchPoint @0x5be18 (kept
        # only while no point is pending); the NEXT QuickMenu_Render reaches
        # QuickMenu_checkTouchPoint @0x70cd8 via MainFrame_isTouchState
        # @0x5bf60 (tPointX >= 0) — unless Quick_checkLoop consumed the frame
        # (its MainFrame_initTouchPoint drops the point).
        self.call('MainFrame_setTouchPoint', x, y)

    def frame(self):
        # MainFrame_Process advances the frame word before the element Render.
        fc = self.frame_counter()
        n = self.r32(fc)
        self.w32(fc, 0 if n > 1000 else n + 1)
        self.draws = []
        self.call('QuickMenu_Render')
        return self.draws

    def state(self):
        a, cur = self.a, self.HEAP
        q = [s8(self.r8(a['_quick'] + i)) for i in range(8)]
        return {
            'element': self.element(),
            'q': q,
            'qh': [s16(self.r16(a['_quick'] + o)) for o in (8, 10, 12)],
            'menu': [s8(self.r8(a['_quickMenu'] + i)) for i in range(6)],
            'loop': s8(self.r8(a['_iQuickLoopCnt'])),
            'bag': [s16(self.r16(a['_bag'] + 2 * i)) for i in range(12)],
            'cursor': [s8(self.r8(cur + 0x12)), s8(self.r8(cur + 0x13)), s16(self.r16(cur + 0x16)), s8(self.r8(cur + 0x18)), self.r8(cur + 0x20)],
            'useData': [s16(self.r16(a['_useData'])), s8(self.r8(a['_useData'] + 2)), s8(self.r8(a['_useData'] + 3))],
            'notify': s16(self.r16(a['_evtNtPopup'] + 0x18)) if s8(self.r8(a['_evtNtPopup'] + 0x16)) == 0 else -1,
            'cnt': s8(self.r8(a['_cntGetItem'])),
            'mixed': s16(self.r16(a['_iMixedItem'])),
            'frameWord': self.r32(self.frame_counter()),
            'pop': [s16(self.r16(a['_itemPopupEnable'] + 2 * i)) for i in range(4)],
            'mergeIdx': [s16(self.r16(a['_itemMergeIdx'] + 2 * i)) for i in range(9)],
            'touch': [s16(self.r16(a['_tPointX'])), s16(self.r16(a['_tPointY']))],
        }


FIELDS = ['element', 'q', 'qh', 'menu', 'loop', 'bag', 'cursor', 'useData', 'notify', 'cnt', 'mixed', 'frameWord', 'pop', 'mergeIdx', 'touch', 'log', 'draws']
KEYS = [-5, -16, -1, -2, -3, -4] + [ord(c) for c in '0123456789*#']
BAGROW = [(26 + 21 * k + 10, 192 + 10) for k in range(8)]
CMDROW = [(89 + 21 * k + 10, 170 + 10) for k in range(3)]
PASSROWS = [(120, 114 + 19 * k + 8) for k in range(8)]


def compact(st):
    bag = list(st['bag'])
    while bag and bag[-1] == -1:
        bag.pop()
    row = dict(st)
    row['bag'] = bag
    return [row.get(k) for k in FIELDS]


def step(g, ev):
    if ev[0] == 'key':
        g.key(ev[1])
        return []
    if ev[0] == 'tap':
        g.tap(ev[1], ev[2])
        return []
    return g.frame()


def run(g, rng, spec, n):
    g.reset(spec['bag'], spec['roster'], spec['armed'], spec['hero'], spec['preQ1'])
    events, steps = [], []
    st = g.state()
    st['log'], st['draws'] = [], []
    steps.append(st)
    script = list(spec.get('script', []))
    while len(events) < n + len(spec.get('script', [])):
        if g.left is not None:
            break
        if script:
            ev = script.pop(0)
        else:
            s = steps[-1]
            r = rng.random()
            if r < 0.35:
                ev = ['frame']
            elif r < 0.7:
                state = s['q'][5]
                pool = KEYS
                if state == 2 and rng.random() < 0.5:
                    pool = [-5, -3, -4, 0x34, 0x36, -16]
                if state == 3 and rng.random() < 0.5:
                    pool = [-1, -2, -3, -4, 0x32, 0x38, 0x34, 0x36, -5]
                if state == 0 and rng.random() < 0.5:
                    pool = [-3, -4, -5, -2, 0x38]
                ev = ['key', rng.choice(pool)]
            else:
                x, y = rng.choice(TAPS)
                ev = ['tap', x + rng.randint(-2, 2), y + rng.randint(-2, 2)]
        events.append(ev)
        draws = step(g, ev)
        st = g.state()
        st['log'], st['draws'] = g.log, draws
        g.log = []
        steps.append(st)
    out = {k: spec[k] for k in ('bag', 'roster', 'armed', 'hero', 'preQ1')}
    out.update({'events': events, 'steps': [compact(s) for s in steps]})
    return out


TAPS = BAGROW + CMDROW + PASSROWS + [(120, 216), (120, 176), (178, 212), (160, 188), (120, 395), (215, 380),
                                     (73, 181), (65, 190), (40, 198), (30, 160), (200, 300), (10, 10), (120, 250),
                                     (190, 222), (190, 274), (70, 220), (168, 220), (70, 273), (168, 273), (120, 164),
                                     (120, 180), (80, 175), (20, 175), (230, 175), (120, 150), (20, 150), (220, 150),
                                     (220, 250), (120, 300), (60, 122), (180, 141)]
F = ['frame']
UP, OK, CLR, L, R = ['key', -1], ['key', -5], ['key', -16], ['key', -3], ['key', -4]


def main():
    g = Guest()
    rng = random.Random(0x6e96c)
    items = list(ITEMS)
    recipes = list(RECIPES.values())
    disasm_parents = [d['parentItem'] for d in DISASM.values()]
    cases = []

    def spec(bag, roster=(), armed=None, hero=0, pre=0, script=()):
        seen = []
        bag = [t for t in bag if not (t in seen or seen.append(t))][:12]
        return {'bag': bag, 'roster': list(roster), 'armed': armed, 'hero': hero, 'preQ1': pre, 'script': list(script)}

    # Directed: every command through its confirm frame (sel starts at 1).
    for r in recipes:
        filler = rng.sample(items, rng.randint(0, 5))
        cases.append(run(g, rng, spec([r['in0'], r['in1']] + filler, armed=0, script=[F, F, F, UP, F, OK, F, F, R, F, OK, F, F, OK, F, OK, F, OK]), 6))
        cases.append(run(g, rng, spec(filler[:2] + [r['in1'], r['in0']], armed=None, script=[F, R, R, UP, OK, F, L, F, OK, F, F]), 6))
    for parent in disasm_parents:
        filler = rng.sample(items, rng.randint(0, 9))
        cases.append(run(g, rng, spec([parent] + filler, roster=[1, 4], hero=4, armed=0, script=[F, UP, L, F, OK, F, F, F, OK, F, OK, F, OK, F, OK]), 5))
    for k in range(12):
        roster = sorted(rng.sample(range(9), rng.randint(1, 8)))
        bag = rng.sample(items, rng.randint(1, 12))
        cases.append(run(g, rng, spec(bag, roster=roster, hero=rng.randrange(9), armed=rng.randrange(len(bag)), pre=rng.randrange(12),
                                      script=[F, F, UP, R, F, OK, F, F, ['key', -2], F, ['key', -3], F, ['key', 0x34], ['key', 0x36], F, OK]), 4))
    # Error frames: a non-partner merge and an undisassemblable item.
    for k in range(6):
        bag = rng.sample(items, rng.randint(2, 8))
        cases.append(run(g, rng, spec(bag, armed=0, script=[UP, OK, F, R, OK, F, F, ['key', 0x31], F, UP, L, F, OK, F, F, F, ['key', 0x35], F]), 6))
    # Touch scroll (the _iQuickLoopCnt walker) and every zone.
    for k in range(20):
        bag = rng.sample(items, rng.randint(0, 12))
        roster = sorted(rng.sample(range(9), rng.randint(0, 4)))
        x, y = rng.choice(BAGROW)
        cases.append(run(g, rng, spec(bag, roster=roster, armed=rng.choice([None] + list(range(len(bag)))), pre=rng.randrange(12),
                                      script=[F, ['tap', x, y], F, F, F, F, F, ['tap', *rng.choice(TAPS)], F, F]), 12))
    # Touch through every state's zones (each tap is read by the next frame).
    T = lambda x, y: ['tap', x, y]
    no_disasm = [t for t in items if ITEMS[t]['disAsm'] < 0]
    for k in range(10):
        roster = sorted(rng.sample(range(9), rng.randint(1, 8)))
        bag = rng.sample(items, rng.randint(2, 10))
        row = rng.randrange(len(roster))
        cases.append(run(g, rng, spec(bag, roster=roster, hero=rng.randrange(9), armed=0, script=[
            F, UP, R, F, OK, F, F, T(120, 122 + 19 * row), F, T(71, 274), F, T(169, 274), F, T(169, 274), F,
            T(*rng.choice([(10, 50), (20, 200), (225, 200), (120, 350), (120, 122 + 19 * 7)])), F,
            T(120, 122 + 19 * row), F, T(120, 122 + 19 * row), F, T(191, 275), F]), 4))
        cases.append(run(g, rng, spec(bag, roster=roster, armed=None, script=[
            F, T(120, 180), F, T(99, 180), F, T(99, 180), F, T(141, 180), F, T(141, 180), F, T(120, 164), F,
            T(120, 180), F, T(191, 222), F, T(71, 221), F, T(169, 221), F, T(10, 170), F, T(30, 255), F]), 4))
    for k in range(4):
        bag = [rng.choice(no_disasm)] + rng.sample(items, rng.randint(0, 5))
        cases.append(run(g, rng, spec(bag, armed=0, script=[F, UP, L, F, OK, F, F, T(120, 250), F, F, UP, L, F, OK, F, F, T(10, 10), F, F]), 4))
    # Random walks (stale cursors, wrong keys, taps).
    for i in range(120):
        if i % 3 == 0:
            r = rng.choice(recipes)
            bag = [r['in0'], r['in1']] + rng.sample(items, rng.randint(0, 6))
        elif i % 3 == 1:
            bag = [rng.choice(disasm_parents)] + rng.sample(items, rng.randint(0, 9))
        else:
            bag = rng.sample(items, rng.randint(0, 12))
        rng.shuffle(bag)
        roster = sorted(rng.sample(range(9), rng.choice([0, 1, 3, 9])))
        armed = rng.choice([None, None] + list(range(min(12, len(bag)))))
        cases.append(run(g, rng, spec(bag, roster=roster, armed=armed, hero=rng.randrange(9), pre=rng.randrange(12)), rng.randint(8, 40)))
    # Directed (appended last so the rng stream above is untouched): every
    # bag-row cell centre in state 1, including the 9th (k=1..9 checked
    # @0x6ea50-@0x6eac8; BAGROW/TAPS above only ever tapped cells 1..8).
    # Cell 9's centre is (204,202); a hit parks _iQuickLoopCnt = k-5.
    for k in range(9):
        bag = rng.sample(items, 12)
        cases.append(run(g, rng, spec(bag, armed=0,
                                      script=[F, T(26 + 21 * k + 10, 202), F, F, F, F, F, F]), 0))
    # The 9th cell in state 2 (merge pick): UP/OK through the deferred
    # confirm frame, then the (204,202) tap and its scroll-out.
    cases.append(run(g, rng, spec(rng.sample(items, 6), armed=0,
                                  script=[F, UP, F, OK, F, F, T(204, 202), F, F, F, F, F, F]), 0))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({'format': 'rop2-quickmenu-native-vectors-v1', 'elf': os.path.relpath(BIN, ROOT).replace(os.sep, '/'),
                   'generator': 'tools/rop-audit/rop2-quickmenu-cpu.py', 'fields': FIELDS, 'cases': cases}, f, separators=(',', ':'))
    print(f'{len(cases)} cases, {sum(len(c["events"]) for c in cases)} events -> {OUT}')


if __name__ == '__main__':
    main()
