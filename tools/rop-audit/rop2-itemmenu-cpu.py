#!/usr/bin/env python3
"""rop2-itemmenu-cpu.py — run the RoP2 guest's in-game ITEM menu (ItemMenu_*,
ItemPop_*, Item_* bag ops, the CharSelMenu transfer picker) on the real
instruction words and write the golden vectors that
tests/rop2-parity-items-menus.test.js replays through the port owner.

    python3 tools/rop-audit/rop2-itemmenu-cpu.py \
        [tests/fixtures/rop2-parity-items-menus/itemmenu-vectors.json]

What runs natively (unicorn, libroomofprey2.arm32 PT_LOAD segments at their
link addresses, .rel.dyn applied): ItemMenu_OnMsgOpen @0x58b4c (ItemMenu_init
@0x58850), ItemMenu_KeyPressed @0x58a4c and ItemMenu_checkTouchPoint @0x57a64
with everything they reach — ItemPop_select @0x588d0, setMergedItem
@0x57300, processItemMerge @0x57f4c / processItemDisAsm @0x57e4c, the notify
chain (setNotifyItem @0x57e08 / checkGetItemList @0x581f4 / EventMgr_*
EvtPopup), the MenuFrame cursor math, MainFrame_KeyPressed @0x5b834 (the
touch-posted keys go through nBASE_KeyPressed exactly as on the phone),
CharSelMenu_OnMsgOpen @0x2fef8 / _KeyPressed @0x2ff7c and
CharMenu_checkTouchPoint @0x2f664.
Stubbed (recorded, never guessed): CSV_getByte @0x56a10 answers from
public/assets2/content.json (d/DI_2 items: col 2+i mix s8, col 5 disAsm s8;
d/DI_3 recipes: col 2/3 inputs, col 4/5 results; d/DI_4 disassembly: col 2+k
outputs — the provenance block of content.json), GameData_getCountEnableChar
@0x40a20 (the scenario's roster size), SM_PlayEff, and the element swaps that
leave the item menu (GameMenu_select / GameMenu_SetElementFunc /
GameFrame_SetElementFunc / GameMenu_Close / CharInfoMenu_OnMsgOpen /
Collection_OnMsgOpen / QuickMenu_*), which end a scenario.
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
    SYMS = json.load(_f)['symbols']
with open(os.path.join(ROOT, 'public', 'assets2', 'content.json'), encoding='utf8') as _f:
    CONTENT = json.load(_f)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'itemmenu-vectors.json')
MEMCPY_GOT, MEMSET_GOT = 0x8bd7c, 0x8be24


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


ITEMS = {it['id']: it for it in CONTENT['items']}
RECIPES = {r['id']: r for r in CONTENT['recipes']}
DISASM = {d['id']: d for d in CONTENT['disassembly']}


def csv_byte(table, row, col):
    """CSV_getByte(table,row,col): ldrsb of the raw byte (the -1 sentinels are 0xff)."""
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


class Guest:
    STACK, HEAP, RET, SENT = 0x10000000, 0x20000000, 0x3FF00000, 0x3FE00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        self.image = []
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
        self.enable_chars = 0
        stubs = {
            'CSV_getByte': self._csv,
            'GameData_getCountEnableChar': lambda mu: self._ret(mu, self.enable_chars),
            'SM_PlayEff': lambda mu: self._rec(mu, ['sfx', s32(mu.reg_read(A.UC_ARM_REG_R0)), s32(mu.reg_read(A.UC_ARM_REG_R1))]),
            'GameMenu_select': lambda mu: self._leave(mu, ['GameMenu_select', s32(mu.reg_read(A.UC_ARM_REG_R0))]),
            'GameMenu_SetElementFunc': lambda mu: self._leave(mu, ['GameMenu_SetElementFunc']),
            'GameFrame_SetElementFunc': lambda mu: self._leave(mu, ['GameFrame_SetElementFunc']),
            'GameMenu_Close': lambda mu: self._leave(mu, ['GameMenu_Close']),
            'CharInfoMenu_OnMsgOpen': lambda mu: self._leave(mu, ['CharInfoMenu_OnMsgOpen']),
            'Collection_OnMsgOpen': lambda mu: self._leave(mu, ['Collection_OnMsgOpen']),
            'MainFrame_PointElementAt': lambda mu: self._ret(mu, 0),
            'QuickMenu_setState': lambda mu: self._boom('QuickMenu_setState'),
            'QuickMenu_MergeDisasmSuc': lambda mu: self._boom('QuickMenu_MergeDisasmSuc'),
            'QuickMenu_initFrame': lambda mu: self._boom('QuickMenu_initFrame'),
            'QuickMenu_getMergeCurItemSel': lambda mu: self._boom('QuickMenu_getMergeCurItemSel'),
        }
        for name, fn in stubs.items():
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, f=fn: f(mu), begin=addr, end=addr)
        # The sentinel element: keys posted after the menu swapped elements
        # land here and are recorded (the scenario is over by then).
        uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: self._rec(mu, ['sentinel-key', s32(mu.reg_read(A.UC_ARM_REG_R0))]), begin=self.SENT, end=self.SENT)
        self.a = {n: SYMS[n]['addr'] for n in (
            '_bag', '_itemMenu', '_itemPopup', '_itemPopupEnable', '_itemMergeIdx', '_itemMenuState',
            '_iWarningText', '_cntGetItem', '_iMixedItem', '_evtNtPopup', '_useData', '_charMenu',
            '_isCharMenu', '_enAbledCharIdx', '_gameMenu', '_bInGame', '_tPointX', '_tPointY', '_lcdG',
            '_iIDCursor', '_iCurPlayerIdx', '_isQuickIn', 'nBASE_Render', 'nBASE_KeyPressed', '_countOnChar')}
        self.left = None

    # -- plumbing -----------------------------------------------------------
    def _ret(self, mu, v=None):
        if v is not None:
            mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _rec(self, mu, entry):
        self.log.append(entry)
        self._ret(mu)

    def _leave(self, mu, entry):
        self.log.append(entry)
        self.left = entry
        self.w32(self.a['nBASE_KeyPressed'], self.SENT)
        self.w32(self.a['nBASE_Render'], self.SENT)
        self._ret(mu)

    def _boom(self, name):
        raise RuntimeError(f'{name} reached from the game-menu item path')

    def _csv(self, mu):
        t, r, c = (mu.reg_read(x) for x in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        self._ret(mu, csv_byte(t, s32(r), s32(c)))

    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if got == MEMCPY_GOT:
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif got == MEMSET_GOT:
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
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

    # -- scenario ------------------------------------------------------------
    def reset(self, bag, enable_chars):
        for a, blob in self.pristine.items():
            self.uc.mem_write(a, blob)
        self.uc.mem_write(self.HEAP, b'\0' * 0x1000)
        self.log = []
        self.left = None
        self.enable_chars = enable_chars
        lcd = self.a['_lcdG']
        self.w32(lcd, 0xdead0000)
        self.w16(lcd + 0x48, 120)
        self.w16(lcd + 0x4a, 200)
        self.w16(lcd + 0x4c, 240)
        self.w16(lcd + 0x4e, 400)
        cur = self.HEAP
        self.w32(self.a['_iIDCursor'], cur)
        self.w8(cur + 0x20, 1)
        self.w8(self.a['_bInGame'], 1)
        self.w8(self.a['_iCurPlayerIdx'], 0)
        for i in range(9):
            self.w8(self.a['_enAbledCharIdx'] + i, i if i < enable_chars else 0xff)
        self.call('ItemMenu_extern_init')
        for i in range(12):
            self.w16(self.a['_bag'] + 2 * i, bag[i] if i < len(bag) else -1)
        self.w16(self.a['_useData'], -1)
        self.w8(self.a['_useData'] + 2, 0xff)
        self.w16(cur + 0x16, -1)
        # GameMenu_OnMsgOpen @0x4a03c-0x4a040: elem[1] = 6 leaves, elem[0] = the
        # item leaf; EventMgr's popup record starts closed (closeEvtPopup
        # @0x39780 -1s, as EventMgr_initTemp leaves it).
        self.w8(self.a['_gameMenu'], 0)
        self.w8(self.a['_gameMenu'] + 1, 6)
        self.call('EventMgr_closeEvtPopup')
        self.call('ItemMenu_OnMsgOpen', 1)

    def element(self):
        if self.left is not None:
            return self.left[0] if self.left[0] != 'GameMenu_select' else f'GameMenu_select:{self.left[1]}'
        render = self.r32(self.a['nBASE_Render'])
        key = self.r32(self.a['nBASE_KeyPressed'])
        if render == SYMS['ItemMenu_Render']['addr'] and key == SYMS['ItemMenu_KeyPressed']['addr']:
            return 'item'
        if render == SYMS['CharMenu_Render']['addr'] and key == SYMS['CharSelMenu_KeyPressed']['addr']:
            return 'charsel'
        return f'?{render:#x}/{key:#x}'

    def key(self, code):
        self.call_addr(self.r32(self.a['nBASE_KeyPressed']), code)

    def tap(self, x, y):
        self.w16(self.a['_tPointX'], x)
        self.w16(self.a['_tPointY'], y)
        el = self.element()
        if el == 'item':
            self.call('ItemMenu_checkTouchPoint')
        elif el == 'charsel':
            self.call('CharMenu_checkTouchPoint')

    def merge_partners(self):
        return {s16(self.r16(self.a['_itemMergeIdx'] + 2 * i)) for i in range(3)} - {-1}

    def state(self):
        a = self.a
        cur = self.HEAP
        return {
            'element': self.element(),
            'itemState': s8(self.r8(a['_itemMenuState'])),
            'sel': s8(self.r8(a['_itemMenu'])),
            'popupSel': s8(self.r8(a['_itemPopup'])),
            'popupSlot': s16(self.r16(a['_itemPopupEnable'])),
            'mergeCount': s16(self.r16(a['_itemPopupEnable'] + 2)),
            'popupDisAsm': s16(self.r16(a['_itemPopupEnable'] + 4)),
            'transferFlag': s16(self.r16(a['_itemPopupEnable'] + 6)),
            'warningText': s8(self.r8(a['_iWarningText'])),
            'cntGetItem': s8(self.r8(a['_cntGetItem'])),
            'mixedItem': s16(self.r16(a['_iMixedItem'])),
            'notify': [s8(self.r8(a['_evtNtPopup'] + 0x16)), s8(self.r8(a['_evtNtPopup'] + 0x17)), s16(self.r16(a['_evtNtPopup'] + 0x18))],
            'bag': [s16(self.r16(a['_bag'] + 2 * i)) for i in range(12)],
            'useData': [s16(self.r16(a['_useData'])), s8(self.r8(a['_useData'] + 2)), s8(self.r8(a['_useData'] + 3))],
            'cursor': [s8(self.r8(cur + 0x12)), s16(self.r16(cur + 0x16)), s8(self.r8(cur + 0x18)), self.r8(cur + 0x20)],
            'charSel': s8(self.r8(a['_charMenu'])),
            'charTotal': s8(self.r8(a['_charMenu'] + 1)),
        }


FIELDS = ['element', 'itemState', 'sel', 'popupSel', 'popupSlot', 'mergeCount', 'popupDisAsm', 'transferFlag',
          'warningText', 'cntGetItem', 'mixedItem', 'notify', 'bag', 'useData', 'cursor', 'charSel', 'charTotal', 'sfx']


def compact(st):
    bag = list(st['bag'])
    while bag and bag[-1] == -1:
        bag.pop()
    row = dict(st)
    row['bag'] = bag
    row['notify'] = st['notify'][2] if st['notify'][0] == 0 else -1
    row['sfx'] = sum(1 for e in st.get('log', []) if e[0] == 'sfx')
    return [row[k] for k in FIELDS]


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


KEYS = [-5, -16, -1, -2, -3, -4] + [ord(c) for c in '0123456789*#']
GRID = [(53 + 24 * (i % 6) + 10, 129 + 24 * (i // 6) + 10) for i in range(12)]
POPUP = [(63 + 29 * i + 13, 260 + 8) for i in range(4)]
PILLS = [(41 + 27 * i + 11, 12) for i in range(6)]
CHARROWS = [(120, 150 + 19 * i + 7) for i in range(9)]
EDGES = [(53, 129), (74, 150), (75, 129), (77, 129), (53, 150), (53, 151), (62, 260), (63, 260), (89, 276),
         (90, 260), (92, 276), (179, 276), (180, 260), (41, 0), (64, 24), (65, 0), (120, 106), (120, 122),
         (120, 123), (0, 391), (239, 399), (190, 370), (240, 400), (189, 370), (120, 300), (10, 10)]


def interesting_bags(rng):
    mixers = [i for i, it in ITEMS.items() if any(m >= 0 for m in it['mix'])]
    dis = [i for i, it in ITEMS.items() if it['disAsm'] >= 0]
    plain = [i for i, it in ITEMS.items() if all(m < 0 for m in it['mix']) and it['disAsm'] < 0]
    bags = []
    for r in RECIPES.values():
        pool = {r['in0'], r['in1']}
        extra = rng.sample(plain, rng.randint(0, 5))
        bag = list(pool) + [e for e in extra if e not in pool]
        rng.shuffle(bag)
        bags.append(bag[:12])
    for d in DISASM.values():
        n = rng.choice([0, 3, 7, 9, 10, 11])
        extra = [e for e in rng.sample(plain, n) if e != d['parentItem']]
        bag = [d['parentItem']] + extra
        rng.shuffle(bag)
        bags.append(bag[:12])
    for _ in range(40):
        n = rng.randint(0, 12)
        bag = rng.sample(mixers + dis + plain, n)
        bags.append(bag)
    return bags


def script(rng, bag):
    """A key/tap walk that visits every item-menu state."""
    ev = []
    n = rng.randint(4, 26)
    for _ in range(n):
        r = rng.random()
        if r < 0.40:
            ev.append(['key', rng.choice(KEYS[:6] + KEYS[:6] + KEYS[6:])])
        elif r < 0.60:
            x, y = rng.choice(GRID)
            ev.append(['tap', x, y])
        elif r < 0.75:
            x, y = rng.choice(POPUP)
            ev.append(['tap', x, y])
        elif r < 0.83:
            x, y = rng.choice(CHARROWS)
            ev.append(['tap', x, y])
        elif r < 0.90:
            x, y = rng.choice(EDGES)
            ev.append(['tap', x, y])
        elif r < 0.95:
            x, y = rng.choice(PILLS)
            ev.append(['tap', x, y])
        else:
            ev.append(['tap', rng.randint(0, 240), rng.randint(0, 400)])
    return ev


def directed(bag_for):
    """Hand-written walks through each verb (use / merge ok / merge fail /
    merge cancel / disassemble ok / impossible / transfer / refusal)."""
    out = []
    # merge success by keys: recipe 0 (1+2 -> 3)
    out.append({'bag': [5, 1, 2], 'chars': 2, 'events': [['key', -4], ['key', -5], ['key', -4], ['key', -5], ['key', -4], ['key', -4], ['key', -5], ['key', -5], ['key', -5], ['key', -16]]})
    # recipe 3 has two results (13+19 -> 25, 13)
    out.append({'bag': [13, 19, 0], 'chars': 0, 'events': [['key', -5], ['key', -4], ['key', -5], ['key', -4], ['key', -5], ['key', -5], ['key', -5], ['key', -5], ['key', -1]]})
    # merge failure then any key closes
    out.append({'bag': [1, 0, 2], 'chars': 1, 'events': [['key', -5], ['key', -4], ['key', -5], ['key', -4], ['key', -5], ['key', 0x37], ['key', -3], ['key', -5], ['key', -16], ['key', -16]]})
    # merge on the held slot / empty slot is refused; CLR restores the held slot
    out.append({'bag': [1, 2], 'chars': 0, 'events': [['key', -4], ['key', -5], ['key', -4], ['key', -5], ['key', -3], ['key', -5], ['key', -4], ['key', -5], ['key', -4], ['key', -4], ['key', -5], ['key', -16]]})
    # disassemble 118 -> 115,116,117 (3 outputs, notify chain)
    out.append({'bag': [0, 118, 1], 'chars': 0, 'events': [['key', -4], ['key', -5], ['key', -4], ['key', -4], ['key', -5], ['key', -5], ['key', -5], ['key', -5], ['key', -5]]})
    # disassemble impossible (item 0 has no row)
    out.append({'bag': [0, 118], 'chars': 0, 'events': [['key', -5], ['key', -4], ['key', -4], ['key', -5], ['key', 0x35], ['key', -5], ['key', -2]]})
    # popup keys: up/down inert, digits shift left only when transfer is disabled
    out.append({'bag': [0], 'chars': 0, 'events': [['key', -5], ['key', -1], ['key', -2], ['key', 0x38], ['key', 0x31], ['key', 0x37], ['key', -3], ['key', -3], ['key', -4], ['key', -4], ['key', -4]]})
    out.append({'bag': [0], 'chars': 3, 'events': [['key', -5], ['key', -1], ['key', 0x31], ['key', 0x37], ['key', -3], ['key', -3], ['key', -4], ['key', 0x36], ['key', 0x34], ['key', -16]]})
    # transfer by keys, then cancel back, then transfer and pick
    out.append({'bag': [0, 1], 'chars': 3, 'events': [['key', -4], ['key', -5], ['key', -3], ['key', -5], ['key', -2], ['key', -3], ['key', -16], ['key', -5], ['key', -3], ['key', -5], ['key', -2], ['key', -5]]})
    # transfer by taps (pills are dead in the picker)
    out.append({'bag': [7, 1], 'chars': 4, 'events': [['tap', 87, 163], ['tap', 87, 163], ['tap', 63 + 87 + 13, 268], ['tap', 150 + 13, 268], ['tap', 52, 12], ['tap', 120, 176], ['tap', 120, 176], ['tap', 120, 157]]})
    # use by taps
    out.append({'bag': [7, 1], 'chars': 0, 'events': [['tap', 63, 139], ['tap', 63, 139], ['tap', 76, 268], ['tap', 76, 268]]})
    # popup column taps with transfer disabled, then tap-merge
    out.append({'bag': [1, 5, 2], 'chars': 0, 'events': [['tap', 63, 139], ['tap', 163, 268], ['tap', 105, 268], ['tap', 105, 268], ['tap', 111, 163], ['tap', 111, 163], ['tap', 87, 139], ['tap', 87, 139], ['tap', 63, 139], ['tap', 63, 139], ['tap', 100, 300]]})
    # full-bag disassembly (the last output is dropped by Item_insertItem)
    out.append({'bag': [118, 0, 4, 5, 6, 7, 8, 9, 12, 14, 16, 18], 'chars': 0, 'events': [['key', -5], ['key', -4], ['key', -4], ['key', -5], ['key', -5], ['key', -5], ['key', -5]]})
    # pills and subtitle while the popup / merge band stand
    out.append({'bag': [1, 2], 'chars': 0, 'events': [['key', -5], ['tap', 52, 12], ['tap', 120, 114]]})
    out.append({'bag': [1, 2], 'chars': 0, 'events': [['key', -5], ['key', -4], ['key', -5], ['tap', 79, 12]]})
    out.append({'bag': [1, 2], 'chars': 0, 'events': [['key', -5], ['key', -4], ['key', -5], ['tap', 120, 114]]})
    return out


def verb_walks(rng):
    """One merge per recipe (from BOTH input sides) and one disassembly per
    row, driven by taps, then acked through the notify chain."""
    plain = [i for i, it in ITEMS.items() if all(m < 0 for m in it['mix']) and it['disAsm'] < 0]
    out = []
    for r in RECIPES.values():
        for held, partner in ((r['in0'], r['in1']), (r['in1'], r['in0'])):
            fill = [e for e in rng.sample(plain, rng.randint(0, 8)) if e not in (held, partner)]
            bag = fill + [held, partner]
            rng.shuffle(bag)
            hs, ps = bag.index(held), bag.index(partner)
            ev = [['tap'] + list(GRID[hs])] * (1 if hs == 0 else 2) + [['tap'] + list(POPUP[1])] * 2
            ev += [['tap'] + list(GRID[ps])] * (1 if ps == 0 else 2) + [['key', -5]] * 3 + [['tap', 120, 200]]
            out.append({'bag': bag, 'chars': rng.choice([0, 2]), 'events': ev})
    for d in DISASM.values():
        fill = [e for e in rng.sample(plain, rng.randint(0, 11)) if e != d['parentItem']]
        bag = fill + [d['parentItem']]
        rng.shuffle(bag)
        bag = bag[:12]
        if d['parentItem'] not in bag:
            bag[-1] = d['parentItem']
        slot = bag.index(d['parentItem'])
        ev = [['tap'] + list(GRID[slot])] * (1 if slot == 0 else 2) + [['tap'] + list(POPUP[2])] * 2 + [['key', -5]] * 4 + [['key', -4]]
        out.append({'bag': bag, 'chars': 0, 'events': ev})
    return out


def run(g, case):
    g.reset(case['bag'], case['chars'])
    steps = [g.state()]
    for ev in case['events']:
        if g.left is not None:
            break
        if ev[0] == 'key':
            g.key(ev[1])
        else:
            g.tap(ev[1], ev[2])
        st = g.state()
        st['log'] = g.log
        g.log = []
        steps.append(st)
    return steps


def guided(g, rng, bag, chars, n):
    """A state-driven walk: the next input is drawn from what the LIVE native
    state can use (popup rows, merge partners, notify acks, the picker), so
    every ItemMenu state is visited, not just the browse grid."""
    g.reset(bag, chars)
    events = []
    steps = [g.state()]
    for _ in range(n):
        if g.left is not None:
            break
        s = steps[-1]
        r = rng.random()
        if s['element'] == 'charsel':
            if r < 0.3:
                ev = ['key', rng.choice([-1, -2, 0x32, 0x38, -3, -4])]
            elif r < 0.55:
                ev = ['tap'] + list(rng.choice(CHARROWS))
            elif r < 0.8:
                ev = ['key', rng.choice([-5, -16])]
            else:
                ev = ['tap'] + list(rng.choice(EDGES + PILLS))
        elif s['notify'][0] == 0:
            ev = ['key', rng.choice([-5, -5, 0x35, -4, -16])] if r < 0.6 else ['tap'] + list(rng.choice(GRID + EDGES))
        elif s['itemState'] == 1:
            if r < 0.12 and s['popupSel'] != 2 and s['popupDisAsm'] >= 0:
                ev = ['tap'] + list(POPUP[2])
            elif r < 0.2 and s['popupSel'] != 1:
                ev = ['tap'] + list(POPUP[1])
            elif r < 0.45:
                ev = ['key', rng.choice([-3, -4, 0x34, 0x36, -1, -2, 0x31, 0x37, 0x39, 0x30, 0x2a, 0x23])]
            elif r < 0.75:
                ev = ['tap'] + list(rng.choice(POPUP))
            elif r < 0.93:
                ev = ['key', rng.choice([-5, 0x35])]
            else:
                ev = rng.choice([['key', -16], ['tap'] + list(rng.choice(EDGES + PILLS))])
        elif s['itemState'] == 2:
            partners = [i for i, t in enumerate(s['bag']) if t != -1 and t in g.merge_partners()]
            if partners and s['sel'] in partners and r < 0.6:
                ev = rng.choice([['key', -5], ['tap'] + list(GRID[s['sel']])])
            elif partners and r < 0.6:
                x, y = GRID[rng.choice(partners)]
                ev = ['tap', x, y]
            elif r < 0.4:
                ev = ['key', rng.choice([-3, -4, -1, -2, 0x32, 0x38, 0x34, 0x36, 0x31])]
            elif r < 0.7:
                ev = ['tap'] + list(rng.choice(GRID))
            elif r < 0.93:
                ev = ['key', rng.choice([-5, 0x35])]
            else:
                ev = rng.choice([['key', -16], ['tap'] + list(rng.choice(EDGES))])
        elif s['itemState'] in (3, 4):
            ev = ['key', rng.choice(KEYS)] if r < 0.6 else ['tap'] + list(rng.choice(GRID + EDGES + POPUP))
        else:
            if r < 0.35:
                ev = ['key', rng.choice([-3, -4, -1, -2, 0x32, 0x38, 0x34, 0x36, 0x37, 0x39, 0x30])]
            elif r < 0.6:
                ev = ['tap'] + list(rng.choice(GRID))
            elif r < 0.9:
                ev = ['key', rng.choice([-5, 0x35])]
            else:
                ev = rng.choice([['key', rng.choice([-16, 0x31, 0x33])], ['tap'] + list(rng.choice(EDGES + PILLS))])
        events.append(ev)
        if ev[0] == 'key':
            g.key(ev[1])
        else:
            g.tap(ev[1], ev[2])
        st = g.state()
        st['log'] = g.log
        g.log = []
        steps.append(st)
    return {'bag': bag, 'chars': chars, 'events': events, 'steps': steps}


def main():
    g = Guest()
    rng = random.Random(0x2eca4)
    cases = directed(None) + verb_walks(rng)
    for case in cases:
        case['steps'] = run(g, case)
    for bag in interesting_bags(rng):
        for _ in range(1):
            case = {'bag': bag, 'chars': rng.choice([0, 0, 1, 3, 9]), 'events': script(rng, bag)}
            case['steps'] = run(g, case)
            cases.append(case)
        for _ in range(3):
            cases.append(guided(g, rng, bag, rng.choice([0, 1, 2, 4, 9]), rng.randint(10, 40)))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({
            'format': 'rop2-itemmenu-native-vectors-v2',
            'elf': os.path.relpath(BIN, ROOT).replace(os.sep, '/'),
            'generator': 'tools/rop-audit/rop2-itemmenu-cpu.py',
            'fields': FIELDS,
            'cases': [{'bag': c['bag'], 'chars': c['chars'], 'events': c['events'],
                       'steps': [compact(st) for st in c['steps']]} for c in cases],
        }, f, separators=(',', ':'))
    print(f'{len(cases)} cases, {sum(len(c["steps"]) - 1 for c in cases)} events -> {OUT}')


if __name__ == '__main__':
    main()
