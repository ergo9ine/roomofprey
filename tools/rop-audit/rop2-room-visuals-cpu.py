#!/usr/bin/env python3
"""rop2-room-visuals-cpu.py — emulate the RoP2 guest's room-visual routines
and write the golden vectors tests/rop2-parity-room-visuals.test.js replays
through the port.

    python3 tools/rop-audit/rop2-room-visuals-cpu.py \
        [tests/fixtures/rop2-parity-room-visuals/native-vectors.json]

What runs natively (unicorn, libroomofprey2.arm32 PT_LOAD segments at their
link addresses, .rel.dyn applied — the rop2-camera-moves-cpu.py loader):

  cursorOk  Cursor_pressOkKey @0x30c2c + Cursor_drawCursor @0x30eb8 frame by
            frame (the OK motion, Cursor_doingOkKey @0x30dd4 when the drawn
            cell reaches SP_getMaxFrame(action 1)), plus Cursor_moveAndCheck
            @0x31c94 / Cursor_forTouchMoveY @0x315fc / a second pressOkKey
            while the motion plays. The real SP_getMaxFrame reads a table
            built from the staged s/SPR_C_0 / s/SPR_C_1 cell counts;
            SP_drawSprite runs its real head up to the cell clamp (@0x72060)
            and returns the clamped cell (no pixels).
  sky       EventMgr_loadSkyImg @0x3e288 (GM_LoadImage writes the staged
            i/IMG_SKY_0/1 sizes) then, per event frame, EventMgr_tickMovie
            @0x3dcf8 with the op25 movie byte and EventMgr_drawSkyImg
            @0x3c1b0 with the draw primitives hooked (DM_change255Alpha real).
  fgi       Map_setFgi @0x5dd6c (the map-load arm of Map_eventSceneInfo),
            Map_setFgiRgbType @0x5dc98 (condition 12) and Map_drawFgi
            @0x5d45c per frame (MainFrame counter toggling), draw primitives
            hooked.
  drawMap   Map_drawMap @0x5f0a8 over real scenes (object tables filled from
            public/assets2/maps.json, collision from the port's parsed sno
            records): the ordered call list with Objects_drawObject /
            Map_drawMapImg / Map_drawFgi / Cursor_drawCursor / the DM fills
            hooked and Objects_getEvtObjCol (the culling bounds) REAL.

Every vector records inputs and the native outputs only; the port side lives
in the test.
"""
from pathlib import Path as _Path
import io
import json
import os
import struct
import subprocess
import sys

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32')
with open(os.path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json')) as _f:
    SYMS = json.load(_f)['symbols']
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-room-visuals', 'native-vectors.json')
MEMCPY_GOT, MEMSET_GOT = 0x8bd7c, 0x8be24
LCD_SURFACE = 0xdead0000

STUBBED = [
    # cursor
    'Cursor_checkObject', 'GameFrame_TimerPause', 'EventMgr_OnEventMsgOkKey', 'EventMgr_onMsgMoveEdge',
    'ItemData_DrawItemIcon', 'Cursor_checkMapEdge', 'Map_moveCameraX', 'Map_moveCameraY', 'MC_knlCurrentTime',
    # draw primitives
    'GM_DrawEffectClip', 'GM_DrawEffect', 'DM_FillRectRGB', 'DM_FillRectAlphaRGB', 'DM_FillRectBlendingRGB',
    'DM_FillRectBlendingAlphaRGB', 'DM_MaskShape', 'DM_ProcLcdShape', 'SP_drawSprite',
    # loaders
    'GM_LoadImage', 'GM_DestroyImage', 'MC_knlGetFreeMemory', 'MC_knlSprintk', 'SP_loadSpResS', 'SP_releaseSpResS',
    'MainFrame_Get', 'EventMgr_stopSkip',
    # drawMap leaves
    'Map_drawMapImg', 'Objects_drawObject', 'Cursor_drawCursor', 'Map_drawFgi', 'Cursor_getCursorX',
    'Cursor_getCursorY', 'Map_freePinLight', 'EventMgr_freeEvtSprIdx',
]


PASS = object()  # a stub handler returning PASS lets the real routine run


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


class Guest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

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
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x400000)
        uc.mem_map(self.RET, 0x1000)
        uc.mem_map(LCD_SURFACE, 0x1000)
        self.brk = self.HEAP
        self.active = {}
        self.log = []
        for name in STUBBED:
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, n=name: self._stub(mu, n), begin=addr, end=addr)
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.lcd = SYMS['_lcdG']['addr']
        self.ev = SYMS['_eventManager']['addr']

    # ---- plumbing -------------------------------------------------------
    def _stub(self, mu, name):
        fn = self.active.get(name)
        if fn is None:
            return  # run the real routine
        ret = fn()
        if ret is PASS:
            return
        if ret is not None:
            mu.reg_write(A.UC_ARM_REG_R0, ret & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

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

    def alloc(self, n):
        a = self.brk
        self.brk = (a + n + 15) & ~15
        self.uc.mem_write(a, b'\0' * n)
        return a

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]

    def reg(self, i):
        return s32(self.uc.reg_read((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3)[i]))

    def stk(self, off):
        return s32(self.r32(self.uc.reg_read(A.UC_ARM_REG_SP) + off))

    def call(self, name, *args):
        for reg, v in zip((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        addr = SYMS[name]['addr'] if isinstance(name, str) else name
        self.uc.emu_start(addr, self.RET, count=5_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def lcd_words(self, w, h):
        self.w32(self.lcd, LCD_SURFACE)
        self.w16(self.lcd + 0x48, w >> 1)
        self.w16(self.lcd + 0x4a, h >> 1)
        self.w16(self.lcd + 0x4c, w)
        self.w16(self.lcd + 0x4e, h)

    def image(self, addr, w, h, handle=0x1234):
        """GM image struct (16 bytes): +0 u16 handle, +2 u16 width, +4 u16
        height (GM_DrawEffect @0x4bef8/@0x4befc reads +2/+4)."""
        self.uc.mem_write(addr, b'\0' * 16)
        self.w16(addr, handle)
        self.w16(addr + 2, w)
        self.w16(addr + 4, h)

    # the GM_DrawEffectClip / GM_DrawEffect argument records
    def clip_args(self):
        # (lcd, x, y, clipW, [sp]=clipH, [sp+4..0x13] image, srcX, srcY, flip,
        #  angle, scaleX, scaleY, blend, alpha, mode, anchor)
        img = self.uc.reg_read(A.UC_ARM_REG_SP) + 4
        return {'x': self.reg(1), 'y': self.reg(2), 'clipW': self.reg(3), 'clipH': self.stk(0),
                'img': [self.r16(img + 2), self.r16(img + 4)],
                'srcX': self.stk(0x14), 'srcY': self.stk(0x18), 'flip': self.stk(0x1c) & 0xff,
                'angle': self.stk(0x20), 'scaleX': self.stk(0x24), 'scaleY': self.stk(0x28),
                'blend': self.stk(0x2c) & 0xff, 'alpha': self.stk(0x30) & 0xff, 'mode': self.stk(0x34) & 0xff,
                'anchor': self.stk(0x38) & 0xff}

    def effect_args(self):
        # (lcd, x, y, image by value: r3 + [sp..sp+0xb], flip, angle, scaleX,
        #  scaleY, blend, alpha, mode, anchor)
        r3 = self.uc.reg_read(A.UC_ARM_REG_R3)
        return {'x': self.reg(1), 'y': self.reg(2), 'img': [(r3 >> 16) & 0xffff, self.stk(0) & 0xffff],
                'flip': self.stk(0xc) & 0xff, 'angle': self.stk(0x10), 'scaleX': self.stk(0x14),
                'scaleY': self.stk(0x18), 'blend': self.stk(0x1c) & 0xff, 'alpha': self.stk(0x20) & 0xff,
                'mode': self.stk(0x24) & 0xff, 'anchor': self.stk(0x28) & 0xff}

    def fill_args(self, extra):
        base = [self.reg(1), self.reg(2), self.reg(3), self.stk(0)]
        return base + [self.stk(4 * (i + 1)) & 0xffffffff for i in range(extra)]


def port_data():
    """Everything the vectors need from the staged corpus, decoded by the
    PORT's own parsers (node): cursor cell counts, sky/fgi image sizes, and the
    room object tables of the drawMap scenes."""
    script = r"""
import fs from 'node:fs';
import { parseSpriteRecord, getMaxFrame } from './src/packs/rop2/presentation/render/sprite.js';
import { rop2MapViewRect } from './src/packs/rop2/domain/cursor.js';
import { STRICT_ORIGINAL_ROP2_POLICY, setActiveRoP2PatchPolicy } from './src/packs/rop2/domain/patches/policy.js';
// Pin the strict-original policy before parsing room data: the vectors are
// native outputs, and the patched default (ROP2-B17) rewrites colX=-1
// sprite collisions that the native loader keeps verbatim.
setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
const m = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
const man = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
const sp = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
const imgs = new Map(man.images.map((i) => [i.id, i]));
const dimOf = (name) => { const r = man.records.find((x) => x.name === name); const i = r && imgs.get(r.imageIds[0]); return i ? [i.width, i.height] : null; };
const raw = new Map((sp.raw?.sprites ?? sp.sprites ?? []).map((e) => [e.name, e]));
const rec = (name) => { const e = raw.get(name); return e ? parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g).map((h) => parseInt(h, 16))), name) : null; };
const cells = (r) => r.actions.map((a, ai) => Array.from({ length: 4 }, (_, d) => getMaxFrame(r, ai, d) + 1));
const cursor = [rec('s/SPR_C_0'), rec('s/SPR_C_1')].map(cells);
const roomImage = new Map(m.maps.map((r) => [r.id, r.imageId]));
const scenes = {};
for (const id of [0, 1, 15, 60, 63]) {
  const sc = m.scenes.find((s) => s.id === id);
  if (!sc) continue;
  const room = m.maps.find((r) => r.id === sc.header.scene);
  const dims = dimOf('mt/IMG_M_' + String(roomImage.get(sc.header.scene)).padStart(2, '0'));
  const sprites = (room.sprites ?? []).map((s, i) => {
    const r = rec('sno/SPR_NO_' + String(s.resourceId).padStart(2, '0'));
    return { i, x: s.x, y: s.y, res: s.resourceId, col: r?.collision ?? null, actions: r ? r.actions.length : 0 };
  });
  const overlays = [];
  for (const g of ['default', 'top', 'bottom']) for (const o of room.objects?.[g] ?? []) overlays.push({ x: o.x, y: o.y, res: o.resourceIndex });
  const doors = (room.doors ?? []).map((d) => ({ x: d.x, y: d.y }));
  scenes[id] = { room: room.id, dims, view: rop2MapViewRect(dims[0], dims[1]), sprites, overlays, doors };
}
// A synthetic Y-scrolling room that exercises the cull (no staged pack-2 room
// is taller than the DP box, so the corpus never culls — the formula is still
// the native one and is pinned here).
const box = (colX, colY, colW, colH) => ({ colX, colY, colW, colH });
scenes.cull = {
  room: -1, dims: [480, 400], view: rop2MapViewRect(480, 400),
  sprites: [
    { i: 0, x: 10, y: 5, res: 900, col: [box(-30, -40, 20, 500)] },
    { i: 1, x: 200, y: 150, res: 901, col: [box(-10, -10, 20, 20)] },
    { i: 2, x: 5, y: 0, res: 902, col: [box(0, -20, 10, 500)] },
    { i: 3, x: 300, y: 10, res: 903, col: [box(-700, -50, 30, 600)] },
    { i: 4, x: 60, y: 30, res: 904, col: [box(0, 0, 0, 0), box(-200, -90, 5, 700)] },
    { i: 5, x: 32752, y: 12, res: 905, col: [box(-40, -30, 70, 460)] },
    { i: 6, x: 40, y: 390, res: 906, col: [box(-100, -800, 300, 900)] },
  ],
  overlays: [{ x: 0, y: 0, res: 1 }, { x: 5, y: 400, res: 1 }, { x: 239, y: 2, res: 2 }, { x: 65535, y: 1, res: 2 }],
  doors: [{ x: 3, y: 4 }, { x: 400, y: 300 }],
};
process.stdout.write(JSON.stringify({ cursor, sky: [dimOf('i/IMG_SKY_0'), dimOf('i/IMG_SKY_1')], fgi: dimOf('fgi/IMG_FGI_00'), scenes }));
"""
    out = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, check=True,
                         capture_output=True, text=True).stdout
    return json.loads(out)


# ------------------------------------------------------------------ cursorOk
CUR_BANKS = 0x9c464  # _sprCursor (2 x 0x44): +8 sprite struct, +0x40 cell
HOVER = 0x9c461      # _bCursorCheckPoint (GOT+0x278)
HALF = 0x9c462       # _iPlayMotCnt (GOT+0x2e8)


def cursor_setup(g, data):
    cam = g.alloc(0x64)
    g.w32(SYMS['_iIDCamera']['addr'], cam)
    g.w16(cam + 8, 0)
    g.w16(cam + 0xa, 90)
    g.w16(cam + 0xc, 240)
    g.w16(cam + 0xe, 220)
    cur = g.alloc(0x24)
    g.w32(SYMS['_iIDCursor']['addr'], cur)
    for bank in (0, 1):
        spr = CUR_BANKS + bank * 0x44 + 8
        counts = data['cursor'][bank]
        table = g.alloc(len(counts) * 0x644)
        for a, per in enumerate(counts):
            for d, n in enumerate(per):
                g.w8(table + a * 0x644 + d, max(n, 0))
        g.w32(spr + 0x1c, table)
        g.w32(spr + 0x24, 1)  # image bound (SP_drawSprite @0x71ffc)
    return cam, cur


def cursor_vectors(g, data):
    cam, cur = cursor_setup(g, data)
    uc = g.uc
    frame_log = []
    ok_log = []

    def early_ret(mu, addr, size, _):
        # @0x72060: sl holds the clamped cell; unwind SP_drawSprite's frame.
        sl = mu.reg_read(A.UC_ARM_REG_R10)
        sp = mu.reg_read(A.UC_ARM_REG_SP) + 0x5c
        regs = struct.unpack('<9I', bytes(mu.mem_read(sp, 36)))
        for r, v in zip((A.UC_ARM_REG_R4, A.UC_ARM_REG_R5, A.UC_ARM_REG_R6, A.UC_ARM_REG_R7, A.UC_ARM_REG_R8,
                         A.UC_ARM_REG_R9, A.UC_ARM_REG_R10, A.UC_ARM_REG_R11), regs[:8]):
            mu.reg_write(r, v)
        mu.reg_write(A.UC_ARM_REG_SP, sp + 36)
        mu.reg_write(A.UC_ARM_REG_R0, sl)
        frame_log[-1]['drawn'] = s8(sl)
        mu.reg_write(A.UC_ARM_REG_PC, regs[8])
    h1 = uc.hook_add(UC_HOOK_CODE, early_ret, begin=0x72060, end=0x72060)
    ok_addr = SYMS['Cursor_doingOkKey']['addr']
    h2 = uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: ok_log.append(len(frame_log)), begin=ok_addr, end=ok_addr)

    def draw_hook():
        frame_log.append({'action': g.reg(2), 'dir': g.reg(3), 'cell': s8(g.stk(0))})
        return PASS
    g.active = {
        'SP_drawSprite': draw_hook, 'Cursor_checkObject': lambda: 0, 'GameFrame_TimerPause': lambda: 0,
        'EventMgr_OnEventMsgOkKey': lambda: 1, 'EventMgr_onMsgMoveEdge': lambda: 0,
        'ItemData_DrawItemIcon': lambda: 0, 'Cursor_checkMapEdge': lambda: 0, 'Map_moveCameraX': lambda: 0,
        'Map_moveCameraY': lambda: 0, 'MC_knlCurrentTime': lambda: 0,
    }
    out = []
    for ctype in (0, 2, 1):
        for hover in (0, 1):
            for pre in (0, 1, 2, 3):
                for edge in (100, 2):
                    uc.mem_write(cur, b'\0' * 0x24)
                    g.w16(cur + 0xa, 120)
                    g.w16(cur + 0xc, 110)
                    g.w8(cur + 0x12, ctype)
                    g.w8(cur + 0x1e, edge)
                    g.w16(cur + 0x1c, 7 if edge == 100 else -999)
                    g.w8(cur + 0x20, 1)
                    g.w8(cur + 0x22, 5)
                    g.w8(HOVER, hover)
                    g.w8(HALF, 0)
                    g.w8(CUR_BANKS + 0x40, 0)
                    g.w8(CUR_BANKS + 0x44 + 0x40, 0)
                    frame_log.clear()
                    ok_log.clear()
                    for _ in range(pre):  # idle frames before the press
                        g.call('Cursor_drawCursor')
                    pre_state = {'half': g.r8(HALF), 'cells': [g.r8(CUR_BANKS + 0x40), g.r8(CUR_BANKS + 0x44 + 0x40)]}
                    frame_log.clear()
                    g.call('Cursor_pressOkKey')
                    after_press = {'motion': g.r8(cur + 0x13), 'latch': g.r8(cur + 0x21)}
                    frames = []
                    blocked = None
                    for f in range(20):
                        n0 = len(frame_log)
                        k0 = len(ok_log)
                        g.call('Cursor_drawCursor')
                        rec = frame_log[n0:]
                        frames.append({'draws': [[d['action'], d['dir'], d['cell'], d.get('drawn')] for d in rec],
                                       'motion': g.r8(cur + 0x13), 'type': g.r8(cur + 0x12),
                                       'latch': g.r8(cur + 0x21), 'okDone': len(ok_log) > k0,
                                       'cells': [g.r8(CUR_BANKS + 0x40), g.r8(CUR_BANKS + 0x44 + 0x40)],
                                       'half': g.r8(HALF)})
                        if f == 1 and blocked is None:
                            x0, y0 = g.r16(cur + 0xa), g.r16(cur + 0xc)
                            g.call('Cursor_moveAndCheck', 3)
                            touched = g.call('Cursor_forTouchMoveY', 200)
                            m0 = g.r8(cur + 0x13)
                            g.call('Cursor_pressOkKey')
                            blocked = {'moved': [g.r16(cur + 0xa) - x0, g.r16(cur + 0xc) - y0],
                                       'touchY': touched, 'repress': [m0, g.r8(cur + 0x13)],
                                       'motion': g.r8(cur + 0x13)}
                        if any(fr['okDone'] for fr in frames[:-1]):
                            break
                    out.append({'type': ctype, 'hover': hover, 'pre': pre, 'edge': edge, 'preState': pre_state,
                                'afterPress': after_press, 'frames': frames, 'blocked': blocked})
    uc.hook_del(h1)
    uc.hook_del(h2)
    g.active = {}
    return out


# ----------------------------------------------------------------------- sky
def sky_vectors(g, data):
    (w0, h0), (w1, h1) = data['sky']
    log = []
    loads = []

    def load_image():
        slot = g.reg(0)
        i = len(loads)
        loads.append(slot)
        g.image(slot, *((w0, h0) if i == 0 else (w1, h1)), handle=0x100 + i)
        return 1

    def rec(kind, fmt):
        def fn():
            log.append([kind, fmt()])
            return 0
        return fn
    out = []
    for lw, lh in ((240, 400), (240, 320), (320, 480), (480, 800)):
        for skip_at in (None, 5, 25):
            g.lcd_words(lw, lh)
            g.uc.mem_write(g.ev + 0x4c0, b'\0' * 0x28)
            loads.clear()
            g.active = {
                'MC_knlSprintk': lambda: 0, 'GM_LoadImage': load_image,
                'GM_DrawEffectClip': rec('clip', g.clip_args), 'GM_DrawEffect': rec('effect', g.effect_args),
                'DM_FillRectRGB': rec('fill', lambda: g.fill_args(1)),
                'DM_FillRectAlphaRGB': rec('alphaFill', lambda: g.fill_args(2)),
            }
            g.call('EventMgr_loadSkyImg')
            load = {'loaded': g.r8(g.ev + 0x4e0), 'phase': s8(g.r8(g.ev + 0x4e1)), 'hold': s8(g.r8(g.ev + 0x4e2)),
                    'counter': g.r8(g.ev + 0x4e3)}
            frames = []
            g.w8(g.ev + 0x17, 0)
            for f in range(70):
                if f > 0:
                    if skip_at is not None and f == skip_at:
                        g.w8(g.ev + 0x17, 1)
                    g.w8(g.ev + 8, 25)
                    busy = g.call('EventMgr_tickMovie')
                else:
                    busy = None  # the load frame: the op itself yielded
                log.clear()
                skipping = g.r8(g.ev + 0x17) != 0
                if not skipping:  # EventMgr_Render @0x3fb6c returns before any draw while skipping
                    g.call('EventMgr_drawSkyImg')
                frames.append({'busy': busy, 'draws': [list(x) for x in log], 'phase': s8(g.r8(g.ev + 0x4e1)),
                               'counter': g.r8(g.ev + 0x4e3)})
                if busy == 0 and f > 1:
                    frames[-1]['released'] = True
                    if len([x for x in frames if x.get('released')]) >= 2:
                        break
            g.active = {'GM_DestroyImage': lambda: 0, 'MC_knlGetFreeMemory': lambda: 0}
            g.call('EventMgr_freeSkyImg')
            freed = {'loaded': g.r8(g.ev + 0x4e0), 'phase': s8(g.r8(g.ev + 0x4e1))}
            g.w8(g.ev + 8, 25)
            g.w8(g.ev + 0x17, 0)
            after_free_busy = g.call('EventMgr_tickMovie')
            out.append({'lcd': [lw, lh], 'skipAt': skip_at, 'load': load, 'frames': frames, 'freed': freed,
                        'afterFreeBusy': after_free_busy})
    g.active = {}
    return out


# ----------------------------------------------------------------------- fgi
def fgi_draw_tuple(kind, a):
    """Compact canonical draw record (the test builds the same tuples)."""
    if kind == 'clip':
        return ['clip', a['x'], a['y'], a['clipW'], a['clipH'], a['srcX'], a['srcY'], a['flip'], a['angle'],
                a['scaleX'], a['scaleY'], a['blend'], a['alpha'], a['mode'], a['anchor']]
    if kind == 'effect':
        return ['effect', a['x'], a['y'], a['img'][0], a['img'][1], a['flip'], a['angle'], a['scaleX'],
                a['scaleY'], a['blend'], a['alpha'], a['mode'], a['anchor']]
    return [kind] + list(a)


def fgi_vectors(g, data):
    import hashlib
    fw, fh = data['fgi']
    mp = g.alloc(0x80)
    g.w32(SYMS['_iIDMap']['addr'], mp)
    cam = g.alloc(0x64)
    g.w32(SYMS['_iIDCamera']['addr'], cam)
    mainframe = g.alloc(0x10)
    opt = SYMS['_iOptionSel']['addr']
    log = []

    def rec(kind, fmt):
        def fn():
            log.append(fgi_draw_tuple(kind, fmt()))
            return 0
        return fn

    def load_image():
        g.image(g.reg(0), g.fw, g.fh, handle=0x77)
        return 1
    out = []
    shows = [[0, 90, 240, 220], [20, 125, 200, 150], [0, 50, 240, 300], [5, 90, 230, 220]]
    sizes = [[fw, fh], [100, 60], [60, 300], [240, 220]]
    for ftype in (0, 2, 3, 4, 5):
        for size in sizes:
            for show in shows:
                for rgb in ([None, None], [2, 50], [7, 100], [4, 100]):
                    if rgb[0] in (7, 4) and size != [fw, fh]:
                        continue
                    g.fw, g.fh = size
                    g.lcd_words(240, 400)
                    g.uc.mem_write(mp, b'\0' * 0x80)
                    g.uc.mem_write(cam, b'\0' * 0x64)
                    for i, v in enumerate(show):
                        g.w16(cam + 8 + 2 * i, v)
                    g.w16(mp + 0x22, 0)  # fgi id 0 (Map_eventSceneInfo @0x5ded4)
                    g.w8(mp + 0x24, ftype)
                    g.active = {'MC_knlSprintk': lambda: 0, 'GM_LoadImage': load_image, 'SP_loadSpResS': lambda: 0,
                                'MainFrame_Get': lambda: mainframe}
                    g.call('Map_setFgi', 0)
                    init = [s16(g.r16(mp + 0x38)), g.r8(mp + 0x25), g.r8(mp + 0x26)]
                    if rgb[0] is not None:
                        g.call('Map_setFgiRgbType', 0, rgb[0], rgb[1])
                    set_rgb = [g.r8(mp + 0x25), g.r8(mp + 0x26)]
                    g.active.update({
                        'GM_DrawEffectClip': rec('clip', g.clip_args), 'GM_DrawEffect': rec('effect', g.effect_args),
                        'SP_drawSprite': rec('sprite', lambda: [g.reg(2), g.reg(3)]),
                    })
                    frames = []
                    span = size[0] if ftype in (4, 5) else size[1] if ftype in (2, 3) else 1
                    nframes = 2 * span + 8
                    for f in range(nframes):
                        g.w32(mainframe, f)
                        for on in ((0, 1) if f % 7 == 3 else (1,)):
                            g.w8(opt + 4, on)
                            log.clear()
                            g.call('Map_drawFgi')
                            frames.append([f, on, s16(g.r16(mp + 0x38)), [list(x) for x in log]])
                    canon = json.dumps(frames, separators=(',', ':'))
                    out.append({'type': ftype, 'img': size, 'show': show, 'rgb': rgb, 'init': init,
                                'setRgb': set_rgb, 'nframes': nframes, 'frameCount': len(frames),
                                'head': frames[:12], 'sha': hashlib.sha256(canon.encode()).hexdigest()})
    # no-fgi map (id 0xff): the @0x5d494 gate
    g.w16(mp + 0x22, 0xff)
    g.w8(opt + 4, 1)
    log.clear()
    g.call('Map_drawFgi')
    none = [list(x) for x in log]
    g.active = {}
    return {'cases': out, 'noFgi': none}


# ------------------------------------------------------------------- drawMap
DEF_LIST, TOP_LIST = 0xa2cc8, 0xa2cc4
ANI, DOOR, ZONE, TOBJ, ANISPR = 0xa38b8, 0xa3418, 0xa3530, 0xa379c, 0xa38b4


def drawmap_setup(g, sc, cam_xy, extra):
    uc = g.uc
    view = sc['view']
    cam = g.alloc(0x64)
    g.w32(SYMS['_iIDCamera']['addr'], cam)
    for i, k in enumerate(('showX', 'showY', 'showW', 'showH')):
        g.w16(cam + 8 + 2 * i, view[k])
    g.w16(cam + 0x10, view['maxCamX'])
    g.w16(cam + 0x12, view['maxCamY'])
    g.w16(cam + 0x14, cam_xy[0])
    g.w16(cam + 0x16, cam_xy[1])
    for k, v in (extra.get('cam') or {}).items():
        off, width = k
        (g.w8 if width == 1 else g.w16 if width == 2 else g.w32)(cam + off, v)
    mp = g.alloc(0x80)
    g.w32(SYMS['_iIDMap']['addr'], mp)
    # sprite defs: one 0x48 entry per distinct resource, colX/Y/W/H arrays
    res_ids = []
    for s in sc['sprites']:
        if s['res'] not in res_ids:
            res_ids.append(s['res'])
    table = g.alloc(0x48 * max(1, len(res_ids)))
    g.w32(ANISPR, table)
    g.w16(mp + 0xc, len(res_ids))
    for i, rid in enumerate(res_ids):
        ent = table + i * 0x48
        g.w16(ent, rid)
        spr = ent + 0xc
        sprite = next(s for s in sc['sprites'] if s['res'] == rid)
        col = sprite['col'] or []
        n = max(1, len(col))
        for j, key in enumerate(('colX', 'colY', 'colW', 'colH')):
            arr = g.alloc(2 * n + 2)
            for a, c in enumerate(col):
                g.w16(arr + 2 * a, c[key])
            g.w32(spr + 0x28 + 4 * j, arr)
    uc.mem_write(ANI, b'\0' * 560)
    uc.mem_write(DOOR, b'\0' * 280)
    uc.mem_write(ZONE, b'\0' * 616)
    uc.mem_write(TOBJ, b'\0' * 280)

    def node(base, idx, x, y, kind, res=0, action=0, show=1):
        a = base + idx * 0x1c
        g.w16(a, x)
        g.w16(a + 2, y)
        g.w16(a + 4, res)
        g.w8(a + 6, kind)
        g.w16(a + 8, idx)
        g.w8(a + 0xa, show)
        g.w8(a + 0x17, action)
        return a
    hidden = extra.get('hidden', set())
    actions = extra.get('actions', {})
    defs = []
    for s in sc['sprites'][:20]:
        defs.append(node(ANI, s['i'], s['x'], s['y'], 3, s['res'], actions.get(s['i'], 0), 0 if ('s', s['i']) in hidden else 1))
    for i, d in enumerate(sc['doors'][:10]):
        defs.append(node(DOOR, i, d['x'], d['y'], 2))
    # the def list order the port computes (y ascending, stable) — Map_drawMap
    # walks whatever order the list holds; the vectors pin the walk + cull.
    defs.sort(key=lambda a: s16(g.r16(a + 2)))  # stable: wire order wins ties
    tops = []
    for i, o in enumerate(sc['overlays'][:10]):
        tops.append(node(TOBJ, i, o['x'], o['y'], 1, o['res'], 0, 0 if ('o', i) in hidden else 1))
    tops.sort(key=lambda a: s16(g.r16(a + 2)))
    for lst_ptr, nodes in ((DEF_LIST, defs), (TOP_LIST, tops)):
        lst = g.alloc(0x10)
        g.w32(lst_ptr, lst)
        g.w32(lst, nodes[0] if nodes else 0)
        g.w32(lst + 8, len(nodes))
        for a, b in zip(nodes, nodes[1:] + [0]):
            g.w32(a + 0x10, b)
    return cam


def drawmap_vectors(g, data):
    log = []

    def rec(kind, fmt):
        def fn():
            log.append([kind] + fmt())
            return 0
        return fn
    opt = SYMS['_iOptionSel']['addr']
    state = SYMS['_iCameraState']['addr']
    active = {
        'Map_drawMapImg': rec('mapImg', lambda: [g.reg(0), g.reg(1)]),
        'Objects_drawObject': rec('obj', lambda: [g.reg(0), g.reg(1), g.reg(2), g.reg(3), g.stk(0), g.stk(4) & 0xff, g.stk(8)]),
        'Map_drawFgi': rec('fgi', lambda: []),
        'Cursor_drawCursor': rec('cursor', lambda: []),
        'Cursor_getCursorX': lambda: 130, 'Cursor_getCursorY': lambda: 100,
        'DM_MaskShape': rec('mask', lambda: [g.reg(0), g.reg(1), g.reg(2), g.reg(3)]),
        'DM_FillRectRGB': rec('fill', lambda: g.fill_args(1)),
        'DM_FillRectAlphaRGB': rec('alphaFill', lambda: g.fill_args(2)),
        'DM_FillRectBlendingRGB': rec('blendFill', lambda: g.fill_args(2)),
        'DM_FillRectBlendingAlphaRGB': rec('blendAlphaFill', lambda: g.fill_args(3)),
        'DM_ProcLcdShape': rec('lcdShape', lambda: []),
        'GM_DrawEffect': rec('effect', lambda: [g.effect_args()]),
        'Map_freePinLight': rec('freePinLight', lambda: []),
        'EventMgr_freeEvtSprIdx': rec('freeEvtSpr', lambda: [g.reg(0)]),
    }
    out = []
    scenes = data['scenes']
    variants = [
        ('idle', {}, 0),
        ('fgiOption', {'opt': 1}, 0),
        ('flashlight', {'cam': {(0x2f, 1): 1, (0x38, 2): 70}, 'opt': 1}, 0),
        ('tone+udada', {'cam': {(0x3c, 1): 1, (0x4f, 1): 0, (0x3e, 1): 40, (0x40, 4): 0x00ff0000, (0x3d, 1): 2}}, 0),
        ('pinlight', {'cam': {(0x29, 1): 12, (0x54, 4): 0x1234 | (84 << 16), (0x58, 2): 320}}, 20),
        ('zoomHold', {'cam': {(0x2e, 1): 1, (0x1c, 2): 150, (0x1e, 2): 100}}, 0),
        ('reverse', {'cam': {(0x36, 1): 1}}, 0),
        ('shake', {'cam': {(0x22, 1): 3, (0x23, 1): 0xfe}}, 4),
        ('covered', {'cam': {(0x2d, 1): 1}}, 0),
        ('mapDelete', {'cam': {(0x3b, 1): 1, (0x48, 4): 0x00123456}}, 0),
    ]
    for sid, sc in scenes.items():
        v = sc['view']
        xs = sorted({0, v['maxCamX'] // 2, v['maxCamX']} | ({17, 100, 239} if sid == 'cull' else set()))
        ys = sorted({0, v['maxCamY'] // 2, v['maxCamY']})
        acts = {4: 1} if sid == 'cull' else {}
        for cx in xs:
            for cy in ys:
                for name, extra, cstate in variants:
                    if name != 'idle' and (cx, cy) != (xs[-1], ys[0]):
                        continue
                    g.lcd_words(240, 400)
                    drawmap_setup(g, sc, (cx, cy), {**extra, 'actions': acts})
                    g.w8(opt + 4, extra.get('opt', 0))
                    g.w8(state, cstate)
                    g.w8(g.ev + 0x17, 0)
                    g.active = dict(active)
                    log.clear()
                    g.call('Map_drawMap')
                    out.append({'scene': sid, 'cam': [cx, cy], 'variant': name, 'state': cstate,
                                'calls': [list(x) for x in log]})
    # hidden objects: the draw call is still made (the [+0xa] gate lives in
    # Objects_drawObject @0x6d708/@0x6d88c) — pinned by words in the test.
    g.active = {}
    return out


def main():
    data = port_data()
    g = Guest()
    vectors = {
        'binSha': None,
        'cursorOk': cursor_vectors(g, data),
        'sky': sky_vectors(g, data),
        'fgi': fgi_vectors(g, data),
        'drawMap': drawmap_vectors(g, data),
        # the scene inputs the drawMap cases ran over (object tables as the
        # PORT decodes them + the synthetic Y-scrolling cull room)
        'drawMapScenes': data['scenes'],
    }
    import hashlib
    vectors['binSha'] = hashlib.sha256(_Path(BIN).read_bytes()).hexdigest()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as fh:
        json.dump(vectors, fh, separators=(',', ':'))
    print(f'wrote {OUT}: cursorOk {len(vectors["cursorOk"])}, sky {len(vectors["sky"])}, '
          f'fgi {len(vectors["fgi"]["cases"])}, drawMap {len(vectors["drawMap"])}')


if __name__ == '__main__':
    main()
