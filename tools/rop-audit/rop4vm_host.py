"""rop4_vm_host.py - the pack-4 EventMgr/GameData/Camera/Cursor world on top of rop4vm_guest.Guest4.

Everything VM-relevant runs the REAL guest code: EventMgr (onFunction,
onCondition, TickMovie, MovieSkip, TickEvent, Process, ProcEvt, SetDefSkip
excluded - see STUBS), Interpreter (open/DoEvent/doEvent/doScript/tick),
GameData (all banks and timers), Camera (effect machine), Cursor (move
machine), Item (inventory), Objects. Only the platform / presentation layers
are replaced by host stubs, always by SYMBOL and with every call logged:

  allocator   IMem_Allocate/IMem_Free      -> zeroed bump heap
  resources   UtilMgr::UM_LoadRes(int N)   -> the REAL record `dfN_0` bytes
  clock       GameImpl::getAppTime()       -> the harness clock `now_ms`
  platform    SDK* / MIDAS* / MC_* / _midas_* / AndroidService / CUSTOM_* /
              MX_* / SpriteMgr / GrpMgr / SoundMgr / CSVData / FileSystem /
              Network / BaseFrame / UICore / UIInterpreter / GameFrame::UI_*
  UI chrome   EventMgr::SetDefSkip / SetTextNextBut (UI component toggles
              only; proven in the disassembly: they write no VM cell except
              SetNonKeyFrm's `[+0x7c4] := 8`, which is re-done by the stub)

The G struct offsets used are documented in rop4vm_guest.py.
"""
import json
import os
import struct

from unicorn import UC_HOOK_CODE
from unicorn import arm_const as A

from rop4vm_guest import Guest4, GuestError, RECORDS, ROOT, s8, s16, s32

# EventMgr cells the VM contract is built on (all cited in vm-rop4.js; the
# harness only needs the names).
EM = dict(latch=0xc8, latchPrev=0xca, counter=0xc4, skip=0x7c5, nonkey=0x7c4, cmd=0xc0,
          timerRes=0xea, minigame=0xf4, battleChk=0xf7, qteLive=0xba, qte=0xbc,
          menuRet=0xb8, soundRet=0xb9, gameover=0x141, staff=0x77c, battle=0x320,
          toneBusy=0x764, gate=0x776, title=0x18c, route=0x1d8, routeAns=0x2cb,
          textLive=0x358, textCtr=0x35c, hold7ba=0x7ba, tokenArgs=0xd6, state790=0x790)

STUB_PREFIXES = (
    'SDK', 'MIDAS', 'MC_', '_midas_', 'AndroidService', 'CUSTOM_', 'MX_', 'tempLocal',
    'GrpMgr::', 'SpriteMgr::', 'SoundMgr::', 'CSVData::', 'FileSystem::', 'Network::',
    'BaseFrame::', 'UICore::', 'UIInterpreter::', 'GameFrame::UI_', 'UtilMgr::UM_FreeRes',
    'EventMgr::Draw', 'Map::Draw', 'Map::Eff', 'EFont::Draw', 'UIData::', 'UIComponent',
    'Help::', 'Menu::', 'EvtPopup::Draw', 'QTE::Draw', 'MiniGame::MiniGame_Render',
)
# Exact stubs on top of the prefix families (real code is kept for everything else).
EXTRA_STUBS = (
    'EventMgr::SetDefSkip()', 'EventMgr::SetTextNextBut(signed char)',
    'GameImpl::ChangeFrame(signed char, signed char)',
    'GameFrame::SetGFState(signed char)',
    'GameFrame::SetCollectPopup(signed char, short)',
    'GameFrame::SetSituDraw(bool)',
    'GameFrame::SetMapSetBack(bool)',
    'GameFrame::SkipCollectPopup()',
    'GameFrame::InitCollectPopup()',
    'GameFrame::PlayGameBgMusic()',
    'GameFrame::SoundPause(bool)',
    'GameFrame::GamePause(bool, bool)',
)


class VMHost(Guest4):
    def __init__(self, scenario_records=True):
        super().__init__()
        self.now_ms = 1_000_000
        self.sdk_seed = 0
        self.res_cache = {}
        self.names = None
        self._install_stubs()
        self._build_world()

    # ---- stubs -------------------------------------------------------------------
    def _install_stubs(self):
        self.stub('IMem_Allocate', lambda h: h.alloc(h.reg(0)), log=False)
        self.stub('IMem_Free', log=False)
        done = set()
        for name, addr in list(self.syms.items()):
            if not name.startswith(STUB_PREFIXES):
                continue
            if addr in done or name.startswith('UtilMgr::UM_LoadRes'):
                continue
            done.add(addr)
            self.stub(addr, log=True)
        for n in EXTRA_STUBS:
            self.stub(n, log=True)
        # behavioural stubs
        self.stub('UtilMgr::UM_LoadRes(int)', self._load_res, log=False)
        self.stub('GameImpl::getAppTime()', lambda h: h.now_ms & 0xffffffff, log=False)
        self.stub('MC_knlCurrentTime', lambda h: h.now_ms & 0xffffffff, log=False)
        self.stub('GameImpl::getGraphics()', lambda h: h.gfx, log=False)
        # SDK::GetInstance() is called by several leaf helpers; keep a zeroed object
        self.stub('SDK::GetInstance()', lambda h: h.sdk, log=False)
        # GrpMgr::LoadGbm(int N) -> an image object whose first two words are the
        # record's width/height (record header `88 ff w:u16 h:u16`; Scene::InitVar
        # @0xa7a68 `ldm r0,{r0,r1}` reads them to size the camera room).
        self.stub('GrpMgr::LoadGbm(int)', self._load_gbm, log=False)

    def _record_name_index(self):
        if self.names is None:
            with open(os.path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), encoding='utf8') as _f:
                man = json.load(_f)
            self.names = {r['name']: r['index'] for r in man['records'] if r.get('name')}
        return self.names

    def resource(self, n):
        """record `dfN_0` bytes (UM_LoadRes(int N))."""
        if n in self.res_cache:
            return self.res_cache[n]
        idx = self._record_name_index().get('df%d_0' % n)
        data = self.record_by_index(idx) if idx is not None else None
        self.res_cache[n] = data
        return data

    def _load_gbm(self, h):
        n = s32(h.reg(0))
        data = self.resource(n)
        p = h.alloc(0x40)
        if data is not None and len(data) >= 6 and data[0] == 0x88 and data[1] == 0xff:
            h.w32(p, struct.unpack_from('<H', data, 2)[0])
            h.w32(p + 4, struct.unpack_from('<H', data, 4)[0])
        return p

    def _load_res(self, h):
        n = s32(h.reg(0))
        data = self.resource(n)
        if data is None:
            return 0
        p = h.alloc(len(data) + 8)
        h.wb(p, data)
        return p

    # ---- world -------------------------------------------------------------------
    def _build_world(self):
        G = self.G
        self.gfx = self.alloc(0x100)
        self.w32(self.gfx + 0x20, 400)
        self.w32(self.gfx + 0x24, 240)
        self.sdk = self.alloc(0x400)
        self.gd = self.alloc(0x1940)
        self.w32(G + 0x90, self.gd)
        self.call('GameData::GameData()', self.gd)
        self.em = self.alloc(0x868)
        self.w32(G + 0x88, self.em)
        self.cam = self.alloc(0xf8)
        self.w32(G + 0x98, self.cam)
        self.cur = self.alloc(0x10c)
        self.w32(G + 0x84, self.cur)
        self.item = self.alloc(0x58)
        self.w32(G + 0xb8, self.item)
        self.evp = self.alloc(0x24)
        self.w32(G + 0x8c, self.evp)
        self.frame = self.alloc(0x400)
        self.w32(G + 0xc0, self.frame)
        self.snd = self.alloc(0x110)
        self.w32(G + 0xb0, self.snd)
        self.call('EventMgr::EventMgr()', self.em)
        self.call('Camera::Camera()', self.cam)
        self.call('Cursor::Cursor()', self.cur)
        self.call('Item::Item()', self.item)
        self.call('GameData::InitGameData()', self.gd)
        # new-game state the loader paths add: Item::CreateItem @0xa3b0c (16 x -1,
        # FS_InitItemData @0x8f694) and GameData::InitUseData @0x9371c.
        self.call('Item::CreateItem()', self.item)
        self.call('GameData::InitUseData()', self.gd)

    def load_scene_blob(self, data):
        """EventMgr::SetEventData(blob) minus LoadEventRes (the EventMgr path
        @0x8a434 -> InitEdgeMap, InitValue, [LoadEventRes], Interpreter::open)."""
        p = self.alloc(len(data) + 16)
        self.wb(p, data)
        self.call('EventMgr::InitEdgeMap()', self.em)
        self.call('EventMgr::InitValue()', self.em)
        self.call('Interpreter::open(unsigned char*)', self.em, p)
        return p

    def load_scene(self, scene):
        """Scene::LoadScene(short) @0xab4c0: Map::LoadSceneInfo, Objects::LoadObject
        (map file record), EventMgr::SetEventData (-> Interpreter::open), Scene::InitVar.
        Scene index i is the record `df(172+i)_0` (`idx + 0xac`)."""
        if not getattr(self, 'scene_obj', None):
            self.scene_obj = self.alloc(8)
            self.w32(self.G + 0x9c, self.scene_obj)
        self.call('Scene::LoadScene(short)', self.scene_obj, scene)
        self.scene = scene

    # ---- token helpers --------------------------------------------------------------
    def make_token(self, payload):
        tok = self.alloc(16)
        buf = self.alloc(len(payload) + 8)
        self.wb(buf, bytes(payload))
        self.w32(tok, buf)
        self.w16(tok + 4, 0)
        self.w16(tok + 6, 0)
        self.w16(tok + 8, len(payload))
        return tok

    def tok_pos(self, tok):
        return self.r16(tok + 6)

    # ---- snapshot / diff ---------------------------------------------------------------
    def dump_regions(self):
        G = self.G
        regs = {
            'em': (self.em, 0x868),
            'gd': (self.gd, 0x1940),
            'cam': (self.cam, 0xf8),
            'cur': (self.cur, 0x10c),
            'item': (self.item, 0x58),
            'G': (G, 0x130),
            'B': (self.B, 0x80),
        }
        return {k: self.rb(a, n) for k, (a, n) in regs.items()}

    @staticmethod
    def diff(a, b):
        out = {}
        for k in a:
            ba, bb = a[k], b[k]
            if ba == bb:
                continue
            ch = {}
            for i in range(len(ba)):
                if ba[i] != bb[i]:
                    ch[i] = (ba[i], bb[i])
            out[k] = ch
        return out


# ---- scene blob builder / event runner -----------------------------------------------

def build_blob(conds, funcs, strings, widths=(1, 1, 1), mapinfo=(0, 0xff, 0, 0)):
    """`[w0][w1][w2][map:4][cond bank][func bank][text bank]` (Interpreter::open
    @0xa0e04: Scripts::init @0xa04f4 reads `[count][len x count][chunks]`, the
    lengths `width` bytes each; Strings::init @0xa03e8 lengths include the NUL)."""
    def bank(chunks, w):
        out = bytearray([len(chunks)])
        for c in chunks:
            out += len(c).to_bytes(w, 'little')
        for c in chunks:
            out += bytes(c)
        return bytes(out)
    return bytes(widths) + bytes(mapinfo) + bank(conds, widths[0]) + bank(funcs, widths[1]) + bank(strings, widths[2])


def _frame_fn(h):
    return h


class EventRun:
    """Drives the REAL EventMgr frame functions: CheckAndDoEvent (the input
    handler) then per frame `EventMgr::Process` + `EventMgr::TickEvent`
    (GameFrame::Process @0x9678c / EventMgr::PreRender @0x8a924 order)."""

    ON_FUNCTION = 'EventMgr::onFunction(short, Interpreter::Token*)'

    def __init__(self, host):
        self.h = host
        self.frame = 0
        self.ops = []          # (frame, op, operand bytes, skipflag)
        self.calls = []        # (frame, stub name, args)
        addr = host.sym(self.ON_FUNCTION)
        host.uc.hook_add(UC_HOOK_CODE, self._on_function, begin=addr, end=addr)

    def _on_function(self, mu, a, sz, _):
        h = self.h
        op = s16(h.reg(1))
        tok = h.reg(2)
        data = h.r32(tok)
        pos = h.r16(tok + 6)
        end = h.r16(tok + 8)
        w = None
        self.ops.append([self.frame, op, bytes(h.rb(data + pos, max(0, min(12, end - pos)))), h.r8(h.em + 0x7c5)])

    def dispatch(self, trigger, event):
        h = self.h
        h.calllog.clear()
        self.frame = 0
        r = h.call('EventMgr::CheckAndDoEvent(signed char, short)', h.em, trigger & 0xff, event)
        self._drain_calls()
        return r & 0xff

    def _drain_calls(self):
        for c in self.h.calllog:
            self.calls.append((self.frame, c[0], c[1]))
        self.h.calllog.clear()

    def tick(self):
        h = self.h
        self.frame += 1
        h.call('EventMgr::Process()', h.em)
        r = h.call('EventMgr::TickEvent()', h.em)
        self._drain_calls()
        return r & 0xff

    def cur_token(self):
        return self.h.r32(self.h.em + 0x3c)

    def queue_count(self):
        q = self.h.r32(self.h.em + 0x38)
        return self.h.r32(q + 4)

    def latch(self):
        return s16(self.h.r16(self.h.em + 0xc8))


class FrameRun(EventRun):
    """EventRun plus the GameFrame state machine the frame order depends on.

    `GameFrame::Process @0x9678c`: `[frame+0xce] != 0` -> `EventMgr::OnMsgMapLoaded
    @0x8a404` (entry event = CheckAndDoEvent(-1, 0)), then by `[frame+0x99]`:
    state 2 (an event runs) -> `EventMgr::Process`; state 3 (room) ->
    `Camera::ProcCamera` (tail @0x9688c; the cursor half is left out). Then
    `EventMgr::PreRender @0x8a924` -> `TickEvent` every frame. `SetGFState`
    is replaced by its VM-visible effect (`[+0x99]`, `[+0xce]`): state 1 (the
    scene change TickEvent requests when `[G+2] > 0`) runs the real
    `ChangeFreeRes`/`ChangeLoadRes` right after TickEvent returns (the call is
    the last thing TickEvent does) and arms `[+0xce]`.
    """

    def __init__(self, host):
        super().__init__(host)
        self.gf_state = 3
        self.pending_scene = False
        self.scene_log = []
        host.w8(host.frame + 0x99, 3)
        host.stub('GameFrame::SetGFState(signed char)', self._set_gf_state, log=True)

    def _set_gf_state(self, h):
        st = s8(h.reg(1))
        h.w8(h.frame + 0xce, 0)
        h.w8(h.frame + 0x99, st & 0xff)
        self.gf_state = st
        if st == 1:
            self.pending_scene = True
        return None

    def start_scene(self):
        """Mark the freshly loaded scene as `LoadGameRes`/`ChangeLoadRes` leave it."""
        self.h.w8(self.h.frame + 0xce, 1)

    def tick(self):
        h = self.h
        self.frame += 1
        if h.r8(h.frame + 0xce):
            h.call('EventMgr::OnMsgMapLoaded()', h.em)
            self._drain_calls()
        st = s8(h.r8(h.frame + 0x99))
        if st == 2:
            h.call('EventMgr::Process()', h.em)
        elif st == 3:
            h.call('Camera::ProcCamera()', h.cam)
        r = h.call('EventMgr::TickEvent()', h.em)
        self._drain_calls()
        if self.pending_scene:
            self.pending_scene = False
            h.call('GameFrame::ChangeFreeRes()', h.frame)
            h.call('GameFrame::ChangeLoadRes()', h.frame)
            h.w8(h.frame + 0xce, 1)
            self.scene_log.append((self.frame, s16(h.r16(h.G + 2))))
        return r & 0xff
