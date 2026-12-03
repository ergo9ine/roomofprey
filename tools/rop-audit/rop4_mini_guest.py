"""rop4_mini_guest.py - a Unicorn host for the pack-4 MiniGame object
(.analysis/rop4/native/libroomofprey4.arm32, class MiniGame, 0x358 bytes).

Built on rop4_guest.Guest (PT_LOAD mapping, libc PLT, stubs by demangled name).
Everything inside class MiniGame runs as the shipped ARM code (Initialize,
Process, checkTouchPoint, every per-body KeyProc / Process / Render, Result,
SetPop / SelectPop / DrawPopup, TimerSet / TimerPause). Real callees kept:
UtilMgr::UM_Rand (the seed lives in _cVar[0]; entry hooked to log its args),
GameImpl::Touch_IsReleaseState / Touch_IsMoveState / Touch_InitTouchAll,
GrpMgr::getGbm (over a synthetic GbmMergeData), GrpMgr::InitGbmData,
SpriteMgr::SP_InitAll.

Stubbed leaves (every call appended to `self.log` as a normalised tuple the JS
port reproduces):
  GrpMgr::DrawEffectClip ('E'), GrpMgr::DrawFillRectAlphaRGB ('F'),
  SoundMgr::PlaySound ('S'), EventMgr::FinishMiniGame ('V'),
  SpriteMgr::SP_DrawSprite_Res ('D') / SP_DrawSprite ('d') (the frame byte is
  clamped like SP_DrawSpriteEff: > max or < 0 -> 0), SpriteMgr::SP_GetMaxFrame,
  SP_LoadSpriteRes / SP_FreeAll, GrpMgr::LoadGbmMerGer / DestroyGbmMerGer,
  BigPopup::* ('P'), EFont::SetColor ('C') / DrawText ('T'),
  MiniGamePage::SetMiniGameState, FileSystem::FS_SaveMiniGame ('Z'),
  GameData::GetSwitchEvent / TimerPause, GameImpl::getAppTime (the scripted
  clock), GameImpl::getGraphics.

World (all read off the instruction words):
  _cGVar +0xa (byte, GameFrame::Init @0x9773c = 1), +0x88 EventMgr*, +0x90 GameData*,
  +0xac EFont*, +0xb0 SoundMgr*, +0xb4 SpriteMgr*, +0xc0 GameFrame* (+0x84 / +0x88 = the
  centre 180 / 120: GameFrame::InitValue @0x968c8), +0xfc MiniGamePage*;
  _cVar +0 rand seed, +0x3c / +0x40 press x / y, +0x44 / +0x48 release x / y,
  +0x4c drag x, +0x54 drag start x, +0x5c drag flag.
"""
import json
import os
import struct

from rop4_guest import Guest, s8, s16, s32, A  # noqa: F401
from unicorn import UC_HOOK_CODE

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IMAGES = os.path.join(ROOT, 'public', 'assets4', 'images')
SPRITES = os.path.join(ROOT, 'public', 'assets4', 'ui', 'sprites.json')

# LoadRes @0xb262c: idx -> GbmMergeData resource id (0x870 + n)
GBM_ID = {0: 0x876, 1: 0x876, 2: 0x87a, 3: 0x87a, 4: 0x878, 5: 0x875, 6: 0x875, 7: 0x877, 8: 0x877, 9: 0x877, 10: 0x879}

OBJ_SIZE = 0x358
_sizes_cache = {}


def gbm_sizes(res_id):
    """[(w, h)] of the staged children of df<res_id>_0 (the GbmMergeData image array)."""
    if res_id not in _sizes_cache:
        with open(os.path.join(IMAGES, f'df{res_id}_0.json')) as _f:
            d = json.load(_f)
        _sizes_cache[res_id] = [(c['w'], c['h']) for c in d['children']]
    return _sizes_cache[res_id]


_seqs = None


def sprite_seq_counts(def_id):
    """{action: [seqCount per sub]} of a sprite definition (tests/fixtures/rop4-parity-minigames/sprite-seqs.json,
    written from the staged definitions by the JS decoder src/render/rop4/spritedef.js: SP_GetMaxFrame @0xc993c
    reads `count - 1` of the sequence table)."""
    global _seqs
    if _seqs is None:
        with open(os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-minigames', 'sprite-seqs.json')) as _f:
            _seqs = json.load(_f)
    return {int(a): subs for a, subs in _seqs[str(def_id)].items()}


class MiniGuest(Guest):
    def __init__(self, lcd=(400, 240)):
        super().__init__()
        self.log = []
        self.clock = 1000
        self.switches = {}          # GetSwitchEvent(id) -> value
        self.lcd = lcd
        self.res_def = {}           # sprite resource address -> def id
        self.base = 0
        self.seq_counts = {}
        self.oob = 0                # the byte an out-of-table SP_GetMaxFrame read returns (see max_frame)
        cG = self.cG
        self.cVar = self.addr('_cVar')
        self.ev = self.alloc(0x900)
        self.gd = self.alloc(0x2000)
        self.snd = self.alloc(0x200)
        self.spr = self.alloc(0x100)
        self.gf = self.alloc(0x400)
        self.page = self.alloc(0x100)
        self.net = self.alloc(0x100)
        self.efont = self.alloc(0x100)
        self.gr = self.alloc(0x200)       # SDKGraphics: +0x20 w, +0x24 h
        self.w32(self.gr + 0x20, lcd[0])
        self.w32(self.gr + 0x24, lcd[1])
        self.w8(cG + 0xa, 1)
        self.w32(cG + 0x88, self.ev)
        self.w32(cG + 0x90, self.gd)
        self.w32(cG + 0xac, self.efont)
        self.w32(cG + 0xb0, self.snd)
        self.w32(cG + 0xb4, self.spr)
        self.w32(cG + 0xc0, self.gf)
        self.w32(cG + 0xfc, self.page)
        self.w32(cG + 0x114, self.net)
        self.w32(self.gf + 0x84, (lcd[0] - 0x28) // 2)
        self.w32(self.gf + 0x88, lcd[1] // 2)
        self.touch_clear()
        self.popup_auto = 0xffffffff
        self.popup_touch = 0xffffffff
        self._install()

    # ------------------------------------------------------------- touch
    def touch_clear(self):
        c = self.cVar
        for off in (0x3c, 0x40, 0x44, 0x48, 0x4c, 0x50, 0x54, 0x58):
            self.w32(c + off, 0xffffffff)
        self.w8(c + 0x5c, 0)

    def touch_set(self, press=None, release=None, drag=None, drag_start=None, drag_flag=0):
        """Write the _cVar latches (None = -1)."""
        c = self.cVar
        self.touch_clear()
        if press:
            self.w32(c + 0x3c, press[0] & 0xffffffff)
            self.w32(c + 0x40, press[1] & 0xffffffff)
        if release:
            self.w32(c + 0x44, release[0] & 0xffffffff)
            self.w32(c + 0x48, release[1] & 0xffffffff)
        if drag:
            self.w32(c + 0x4c, drag[0] & 0xffffffff)
            self.w32(c + 0x50, drag[1] & 0xffffffff)
        if drag_start:
            self.w32(c + 0x54, drag_start[0] & 0xffffffff)
            self.w32(c + 0x58, drag_start[1] & 0xffffffff)
        self.w8(c + 0x5c, drag_flag)

    def touch_state(self):
        c = self.cVar
        r = lambda o: s32(self.r32(c + o))
        return {'press': (r(0x3c), r(0x40)), 'release': (r(0x44), r(0x48)), 'drag': (r(0x4c), r(0x50)),
                'dragStart': (r(0x54), r(0x58)), 'dragFlag': self.r8(c + 0x5c)}

    # ------------------------------------------------------------- stubs
    def _cstr(self, a, limit=64):
        out = bytearray()
        while len(out) < limit and self.r8(a + len(out)) != 0:
            out.append(self.r8(a + len(out)))
        return bytes(out)

    def _install(self):
        g = self
        L = self.log

        def stub(name, fn):
            self.stub(name, fn)

        def img_key(p):
            return self.r32(p + 8)

        def draw_effect(gs):
            a = [g.reg(i) for i in range(4)] + [g.stack_arg(i) for i in range(11)]
            L.append(('E', s32(a[2]), s32(a[3]), s32(a[4]), s32(a[5]), s32(a[6]), s32(a[7]), s32(a[8]), s32(a[9]),
                      a[10] & 0xff, a[11] & 0xff, a[12] & 0xff, s32(a[13]), s32(a[14]), img_key(a[1])))
        stub('GrpMgr::DrawEffectClip(SDKGraphics*, SDKImage*, int, int, int, int, int, int, int, int, unsigned char, unsigned char, unsigned char, int, int)', draw_effect)
        stub('GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)',
             lambda gs: L.append(('F', s32(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)), s32(g.stack_arg(0)), g.stack_arg(1))))
        stub('SoundMgr::PlaySound(short, int, int)', lambda gs: L.append(('S', s16(g.reg(1)), s32(g.reg(2)), s32(g.reg(3)))))

        def app_time(gs):
            return g.clock & 0xffffffff
        stub('GameImpl::getAppTime()', app_time)

        def switch(gs):
            return g.switches.get(s16(g.reg(1)), 0)
        stub('GameData::GetSwitchEvent(short)', switch)
        stub('GameData::TimerPause(bool)', lambda gs: L.append(('G', g.reg(1) & 0xff)))
        stub('EventMgr::FinishMiniGame(bool)', lambda gs: L.append(('V', g.reg(1) & 0xff)))

        def sp_load(gs):
            res, d, i = g.reg(1), s16(g.reg(2)), s16(g.reg(3))
            if g.r32(res + 0x44) == 0:   # SP_LoadSpriteRes: `ldr r5,[r1,#0x44]; cmp r5,#0; bne return`
                g.res_def[res] = d
                g.w32(res + 0x44, 1)
                g.seq_counts[d] = sprite_seq_counts(d)
                L.append(('L', res - g.base, d, i))
        stub('SpriteMgr::SP_LoadSpriteRes(tag_Sprite_Resource*, short, short)', sp_load)

        def sp_free(gs):
            res = g.reg(1)
            g.res_def.pop(res, None)
            g.w32(res + 0x44, 0)
            L.append(('X', res - g.base))
        stub('SpriteMgr::SP_FreeAll(tag_Sprite_Resource*)', sp_free)

        def max_frame(res, action, sub):
            # SpriteMgr::SP_GetMaxFrame @0xc993c: `if (res[+0x14] == 0) return 0; return table[res[+0x10] + 0x14 * action + sub] - 1`
            d = g.res_def.get(res)
            if d is None:
                return 0
            counts = g.seq_counts[d]
            if action not in counts or sub >= len(counts[action]):
                # an out-of-table read (e.g. action -1): the bytes before / after the table are not part of the port;
                # `g.oob` is the value read, logged so a trace that depends on it can be told apart
                L.append(('O', action, sub))
                return s8(g.oob)
            return s8(counts[action][sub] - 1)

        def sp_getmax(gs):
            return max_frame(g.reg(1), s8(g.reg(2)), s8(g.reg(3))) & 0xffffffff
        stub('SpriteMgr::SP_GetMaxFrame(tag_Sprite*, signed char, signed char)', sp_getmax)

        def sp_draw_res(gs):
            # (this, g, res, action, | sub, frame*, x, y, anchor, sA, sB)
            res, action = g.reg(2), s8(g.reg(3))
            sub = s8(g.stack_arg(0))
            fp = g.stack_arg(1)
            d = g.res_def.get(res)
            if d is None:
                L.append(('D?', res - g.base, action))
                return
            mx = max_frame(res, action, sub)
            f = s8(g.r8(fp))
            if f > mx or f < 0:
                f = 0
                g.w8(fp, 0)
            L.append(('D', d, action, sub, f, s32(g.stack_arg(2)), s32(g.stack_arg(3)), s32(g.stack_arg(4)),
                      s16(g.stack_arg(5)), s16(g.stack_arg(6))))
        stub('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)', sp_draw_res)

        def sp_draw(gs):
            # (this, g, res(tag_Sprite*), gbm, | action, sub, frame*, x, y, anchor)
            res = g.reg(2)
            action, sub = s8(g.stack_arg(0)), s8(g.stack_arg(1))
            fp = g.stack_arg(2)
            d = g.res_def.get(res)
            if d is None:
                L.append(('d?', res - g.base, action))
                return
            mx = max_frame(res, action, sub)
            f = s8(g.r8(fp))
            if f > mx or f < 0:
                f = 0
                g.w8(fp, 0)
            L.append(('d', d, action, sub, f, s32(g.stack_arg(3)), s32(g.stack_arg(4)), s32(g.stack_arg(5))))
        stub('SpriteMgr::SP_DrawSprite(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int)', sp_draw)

        def load_gbm(gs):
            gbm, res = g.reg(0), g.reg(1)
            L.append(('M', res))
            sizes = gbm_sizes(res)
            arr = g.alloc(0x48 * len(sizes))
            for i, (w, h) in enumerate(sizes):
                g.w32(arr + 0x48 * i, w)
                g.w32(arr + 0x48 * i + 4, h)
                g.w32(arr + 0x48 * i + 8, (res << 8) | i)   # identity tag (not read by the guest)
            g.w32(gbm, arr)
            g.w16(gbm + 4, len(sizes))
        stub('GrpMgr::LoadGbmMerGer(GbmMergeData*, int)', load_gbm)
        stub('GrpMgr::DestroyGbmMerGer(GbmMergeData*)', lambda gs: L.append(('M-',)))
        stub('BigPopup::BigPopup()', lambda gs: L.append(('P', 'ctor')))
        stub('BigPopup::~BigPopup()', lambda gs: L.append(('P', 'dtor')))
        stub('BigPopup::InitPop(short, short, short, short, short, signed char, signed char, bool)',
             lambda gs: L.append(('P', 'init', s16(g.reg(1)), s16(g.reg(2)), s16(g.reg(3)), s16(g.stack_arg(0)), s16(g.stack_arg(1)),
                                  s8(g.stack_arg(2)), s8(g.stack_arg(3)), g.stack_arg(4) & 0xff)))
        stub('BigPopup::FreePop()', lambda gs: L.append(('P', 'free')))
        stub('BigPopup::DrawPopup(SDKGraphics*)', lambda gs: L.append(('P', 'draw')))
        stub('BigPopup::AutoClosePopup()', lambda gs: (L.append(('P', 'auto')), g.popup_auto)[1])
        stub('BigPopup::Touch_Proc()', lambda gs: (L.append(('P', 'touch')), g.popup_touch)[1])
        stub('EFont::SetColor(int)', lambda gs: L.append(('C', s32(g.reg(1)))))
        stub('EFont::DrawText(int, int, char*)', lambda gs: L.append(('T', s32(g.reg(1)), s32(g.reg(2)), g._cstr(g.reg(3)).hex())))
        stub('MiniGamePage::SetMiniGameState(signed char)', lambda gs: L.append(('Q', s8(g.reg(1)))))
        stub('FileSystem::FS_SaveMiniGame()', lambda gs: L.append(('Z',)))
        stub('GameImpl::getGraphics()', lambda gs: g.gr)
        self.stub('operator new(unsigned int, char*, int)', lambda gs: g.alloc(g.reg(0)))

        # UM_Rand stays real; log its arguments at entry (hook only, no skip)
        rand_addr = self.addr('UtilMgr::UM_Rand(int, int)')

        def rand_hook(mu, a, sz, _):
            L.append(('R', s32(g.reg(0)), s32(g.reg(1))))
        self.uc.hook_add(UC_HOOK_CODE, rand_hook, begin=rand_addr, end=rand_addr)

    # ------------------------------------------------------------- object
    def new_object(self):
        """operator new(0x358) + MiniGame::MiniGame() (the shipped constructor)."""
        mg = self.alloc(OBJ_SIZE)
        self.base = mg
        self.call('_ZN8MiniGameC1Ev', mg)
        return mg

    # host-pointer cells of the object (the GbmMergeData array pointer, the BigPopup pointer and the
    # tag_Sprite_Resource images pointers) hold addresses of host allocations: masked out of every snapshot
    MASK = [(0x10, 4), (0x34c, 4)] + [(r + 0x44, 4) for r in (0x148, 0x1b0, 0x1f8, 0x240, 0x288, 0x304)]

    def snapshot(self, mg):
        b = bytearray(self.rbytes(mg, OBJ_SIZE))
        for o, n in self.MASK:
            b[o:o + n] = bytes(n)
        return bytes(b) + self.rbytes(self.gd + 0x1840, 0x40)

    def take_log(self):
        out = list(self.log)
        self.log.clear()
        return out
