"""rop4_ui_oracle.py - boot the shipped RoP4 game under Unicorn and drive it
frame by frame (GameImpl::update + SDKCanvas::paint), recording the leaf draw
calls the native UI emits.  Shared by the rop4-ui-*-cpu.py vector generators.

Boot sequence = SDKMIDlet::startApp @0x748b4 minus the platform timers: kernel
manager with a 400x240 565 screen descriptor (MC_grpGetScreenFrameBuffer @0xd75a4
reads kern+0x4e0 {w,h,stride,depth,fb}), SDK::loadSDK @0x6164c, SDKCanvas ctor
@0x61f90 (EntryPoint::createGame -> GameImpl ctor -> init_pointers + dynamic_ctor
@0x98b50 -> ChangeFrame(1,1) = TitleFrame), MC_grpInitContext @0xd6be0.
Stubbed (platform only, by symbol): MX_desInit,
(the text banks load natively through UM_LoadRes/findResource),
FS_isExistOptionData (fresh device), Network ctor, SoundMgr/MC_mda*/AndroidService.
"""
import hashlib
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_guest as RG  # noqa: E402
from unicorn import UC_HOOK_CODE  # noqa: E402
from unicorn import arm_const as A  # noqa: E402

W, H = 400, 240


class Oracle:
    def __init__(self, log_draws=True, fast=False):
        G = self.G = RG.Guest4()
        self.W, self.H = W, H
        kern = G.alloc(0x700)
        self.fb = G.alloc(W * H * 2)
        G.wb(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.fb))
        G.w32(kern + 0x4f4, 16)
        G.w32(G.got(0x2d4), kern)  # MIDASKernelManager::instance
        for n in ['MX_desInit',
                  'FileSystem::FS_isExistOptionData()', 'Network::Network()', 'SoundMgr::SoundMgr()',
                  'CUSTOM_grpFlushLcd']:
            G.stub_ret(n, 0)
        for d in list(G.dsyms):
            if d.startswith(('MC_mda', 'AndroidService::', 'SoundMgr::SM_', 'SoundMgr::Play', 'SoundMgr::Stop',
                             'SoundMgr::Init', 'MC_snd')) and 'getInstance' not in d:
                G.stub_ret(d, 0)
        self.draws = []
        self.last_name = None
        self._hook_resource_names()
        if log_draws:
            self._hook_draws()
        if fast:
            # draw lists only: the leaf blitters become no-ops AFTER their entry hooks
            # recorded the arguments (the framebuffer stays black)
            for n in ['SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)',
                      'SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int, int, int)',
                      'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int)',
                      'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int, int, int)',
                      'SDKGraphics::fillRect(int, int, int, int, int)',
                      'SDKGraphics::fillRect(int, int, int, int)',
                      'GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)']:
                G.stub_ret(n, 0)
        G.call('SDK::GetInstance()')
        G.call('SDK::loadSDK()')
        self.canvas = G.alloc(0x100)
        G.call('SDKCanvas::SDKCanvas()', self.canvas)
        self.ctx = G.alloc(0x100)
        G.call('MC_grpInitContext', self.ctx)
        self.game = G.r32(self.canvas)
        self.frame_no = 0
        self.frame_ms = 1000 // G.call('SDKConfig::getMaxFPS()')

    # ---------------------------------------------------------- hooks
    def _hook_resource_names(self):
        """Identify every drawn SDKImage by (record name, child index): the loaders
        take an SDK resource id (SDKInputStream::loadGbmMergerObject(id) @0x73af0,
        loadImageObject(id) @0x73fa0), build the record name 'df<N>_0' and fetch it
        through CUSTOM_knlGetResourceID, which this hook sees."""
        G = self.G
        orig = G._res_id
        self.cur_id = None
        self.id_name = {}
        self.mergers = []      # (GbmMergeData*, sdk id)
        self.single = {}       # SDKImage* -> sdk id
        self.strid = {}        # SDKString* -> text id of the last SDKUtils::getString into it

        def res_id(mu):
            name = G.cstr(G.reg(0)).decode('latin1').lstrip('/')
            self.last_name = name
            if self.cur_id is not None:
                self.id_name[self.cur_id] = name
                self.cur_id = None
            orig(mu)

        def set_cur(mu):
            self.cur_id = G.reg(0)
        G.stub('CUSTOM_knlGetResourceID', res_id)
        G.stub('MC_knlGetResourceID', res_id)
        self._entry('SDKInputStream::loadGbmMergerObject(int)', set_cur)
        self._entry('SDKInputStream::loadImageObject(int)', set_cur)
        self._entry('GrpMgr::LoadGbmMerGer(GbmMergeData*, int)', lambda mu: self.mergers.append((G.reg(0), G.reg(1))))
        self._entry('SDKUtils::getString(int, SDKString*)', lambda mu: self.strid.__setitem__(G.reg(1), G.reg(0)))
        self._entry('SDKImage::initFromGlobalResource(int)', lambda mu: self.single.__setitem__(G.reg(0), G.reg(1)))
        self._entry('SDKImage::AddToGlobalResource(int, int)', lambda mu: self.single.__setitem__(G.reg(0), G.reg(1)))

    def norm(self):
        """The frame's draw calls as plain dicts (what the JS ports must reproduce)."""
        out = []
        sg = lambda v: v - (1 << 32) if v >= 1 << 31 else v  # noqa: E731
        for d in self.draws:
            k, a = d[0], d[1]
            if k in ('region', 'rot'):
                rec, child = d[5]
                out.append({'op': k, 'rec': rec, 'child': child, 'sx': sg(a[2]), 'sy': sg(a[3]), 'w': sg(a[4]), 'h': sg(a[5]),
                            't': sg(a[6]), 'x': sg(a[7]), 'y': sg(a[8]), 'anchor': sg(a[9]), 'alpha': d[2], 'mode': d[3]})
            elif k in ('region2', 'rot2'):
                rec, child = d[5]
                out.append({'op': k, 'rec': rec, 'child': child, 'sx': sg(a[2]), 'sy': sg(a[3]), 'w': sg(a[4]), 'h': sg(a[5]),
                            't': sg(a[6]), 'x': sg(a[7]), 'y': sg(a[8]), 'pctW': sg(a[9]), 'pctH': sg(a[10]), 'anchor': sg(a[11]),
                            'alpha': d[2], 'mode': d[3]})
            elif k == 'fill':
                out.append({'op': 'fill', 'x': sg(a[1]), 'y': sg(a[2]), 'w': sg(a[3]), 'h': sg(a[4]), 'rgb': d[4] & 0xffffff})
            elif k == 'fillA':
                out.append({'op': 'fillA', 'x': sg(a[1]), 'y': sg(a[2]), 'w': sg(a[3]), 'h': sg(a[4]), 'argb': a[5]})
            elif k == 'fillBlend':
                out.append({'op': 'fillBlend', 'x': sg(a[1]), 'y': sg(a[2]), 'w': sg(a[3]), 'h': sg(a[4]), 'mode': a[5] & 0xff, 'argb': a[6]})
            elif k == 'text':
                out.append({'op': 'text', 'x': sg(a[1]), 'y': sg(a[2]), 'w': sg(a[3]), 'id': d[4], 'enc': d[3][0] if d[3] else None,
                            'hex': d[3][2] if d[3] else None, 'args': [sg(v) for v in a[5:]]})
            else:
                out.append({'op': k, 'args': [sg(v) for v in a]})
        return out

    def sdk_string(self, p):
        """Decode an SDKStringImpl (data +0, offset +4, u16 length +8, u8 flags +0xc:
        &0x3f -> 8-bit chars, else UTF-16BE; SDKString::charCodeAt @0x759b0)."""
        G = self.G
        if not p:
            return None
        try:
            data, off, n, fl = G.r32(p), G.r32(p + 4), G.r16(p + 8), G.r8(p + 0xc)
            if n > 400:
                return None
            if fl & 0x3f:
                return G.rb(data + off, n).decode('latin1')
            raw = G.rb(data + off, 2 * n)
            return raw.decode('utf-16-be', 'replace')
        except Exception:
            return None

    def sdk_string_raw(self, p):
        """(flags, hex of the stored bytes) of an SDKStringImpl."""
        G = self.G
        try:
            data, off, n, fl = G.r32(p), G.r32(p + 4), G.r16(p + 8), G.r8(p + 0xc)
            nb = n if fl & 0x3f else 2 * n
            if n > 400:
                return None
            return (fl, n, G.rb(data + off, nb).hex())
        except Exception:
            return None

    def image_ref(self, ptr):
        """-> (record name | None, child | None) for a drawn SDKImage*."""
        G = self.G
        for g, rid in self.mergers:
            base = G.r32(g)
            if not base:
                continue
            cnt = G.rs16(g + 4)
            if base <= ptr < base + 0x48 * cnt and (ptr - base) % 0x48 == 0:
                return (self.id_name.get(rid, 'id%d' % rid), (ptr - base) // 0x48)
        if ptr in self.single:
            rid = self.single[ptr]
            return (self.id_name.get(rid, 'id%d' % rid), None)
        return (None, None)

    def _entry(self, name, fn):
        addr = self.G.addr(name)
        self.G.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: fn(mu), begin=addr, end=addr)

    def _hook_draws(self):
        G = self.G

        def rec(kind, *names):
            def fn(mu):
                self.draws.append((kind,) + tuple(G.reg(i) for i in range(len(names))) + ())
            return fn
        # leaf-ish primitives (args read at function entry)
        specs = {
            'SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int)': ('region', 10),
            'SDKGraphics::drawRegion(SDKImage*, int, int, int, int, int, int, int, int, int, int)': ('region2', 12),
            'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int)': ('rot', 10),  # (the shipped spelling)
            'SDKGraphics::drawRegionRoatate(SDKImage*, int, int, int, int, int, int, int, int, int, int)': ('rot2', 12),
            'SDKGraphics::fillRect(int, int, int, int, int)': ('fillA', 6),
            'SDKGraphics::fillRect(int, int, int, int)': ('fill', 5),
            'GrpMgr::DrawFillRectBlendingAlphaRGB(SDKGraphics*, int, int, int, int, unsigned char, int)': ('fillBlend', 7),
            'EFont::DrawSDKString(int, int, int, SDKString*, int, int, int, int, int, int, bool, bool, bool)': ('text', 14),
        }
        for name, (kind, n) in specs.items():
            def mk(kind=kind, n=n):
                def fn(mu):
                    args = [G.reg(i) for i in range(n)]
                    if kind in ('region', 'region2', 'rot', 'rot2', 'fill'):
                        g = args[0]
                        ref = self.image_ref(args[1]) if kind != 'fill' else None  # resolved NOW: a later free forgets the image
                        self.draws.append((kind, args, G.r8(g + 0x19), G.r8(g + 0x1a), G.r32(g + 0x1c), ref))
                    elif kind == 'text':
                        self.draws.append((kind, args, self.sdk_string(args[4]), self.sdk_string_raw(args[4]), self.strid.get(args[4])))
                    else:
                        self.draws.append((kind, args))
                return fn
            self._entry(name, mk())

    # ---------------------------------------------------------- requests
    # name -> (tag, arg count, is_member): member functions skip r0 (this)
    REQ_FUNCS = {
        'GameImpl::ChangeFrame(signed char, signed char)': ('ChangeFrame', 2, False),
        'SoundMgr::PlaySound(short, int, int)': ('PlaySound', 3, True),
        'SoundMgr::StopSound()': ('StopSound', 0, True),
        'SoundMgr::SM_Pause()': ('SM_Pause', 0, True),
        'SoundMgr::SM_Resume()': ('SM_Resume', 0, True),
        'SoundMgr::SM_SetEffectVolume(signed char)': ('SetEffectVolume', 1, True),
        'SoundMgr::SM_SetBgmVolume(signed char)': ('SetBgmVolume', 1, True),
        'SoundMgr::SM_StopBgmSound()': ('StopBgm', 0, True),
        'SoundMgr::SM_StopEffectSound(int)': ('StopEff', 1, True),
        'SoundMgr::SM_PlayEffSound(int, bool)': ('PlayEff', 2, True),
        'SoundMgr::SM_PlayBgmSound(int, bool)': ('PlayBgm', 2, True),
        'SoundMgr::Vibrate(int)': ('Vibrate', 1, True),
        'MC_knlExit': ('Exit', 1, False),
    }
    SIGNED8 = ('ChangeFrame', 'SetEffectVolume', 'SetBgmVolume')

    # opt-in (hook_requests(extra=OPTION_REQ_FUNCS)): the option layer's platform effects and the retired network entry points
    OPTION_REQ_FUNCS = {
        'SDKConfig::setMaxFPS(int)': ('SetMaxFPS', 1, False),
        'GrpMgr::UsedRotateFramebuffer(signed char)': ('RotateFramebuffer', 1, False),
        'FileSystem::FS_SaveOptionData()': ('FS_SaveOptionData', 0, True),
        'Network::Patch_InitPatchNetwork(signed char)': ('Patch_InitPatchNetwork', 1, True),
        'Network::Network_Connect(signed char)': ('Network_Connect', 1, True),
        'GameFrame::PlayGameBgMusic()': ('PlayGameBgMusic', 0, True),
    }

    def hook_requests(self, extra=None):
        """Log every platform-facing request the frames make (name, args) with the frame number, and
        model the SoundMgr state the frames query (IsLoopSoundBGM @0xc9134 = [sm+0x10d], IsPauseCheck
        @0xc913c = [sm+0x10e]) the way PlaySound @0xc9574 / SM_StopBgmSound @0xc9544 / SM_Pause @0xc93fc /
        SM_Resume @0xc9380 maintain it with a working media layer (the oracle stubs MC_mda*)."""
        G = self.G
        self.reqs = []
        self.snd = {'bgm': 0, 'paused': 0}
        cv = G.cVar

        def play_sound(sid, a):
            opt_bgm = G.r8(cv + 0x13)
            opt_eff = G.r8(cv + 0x14)
            is_bg = ((sid - 0x63c) & 0xffff) <= 0x150
            is_eff = ((sid - 0x652) & 0xffff) <= 0x40
            if opt_bgm == 0 and is_bg:
                return
            if opt_eff == 0 and is_eff:
                return
            if a == -1 and is_bg:
                self.snd['bgm'] = 1
        for name, (tag, n, member) in {**self.REQ_FUNCS, **(extra or {})}.items():
            if name not in G.dsyms:
                continue

            def mk(tag=tag, n=n, member=member):
                def fn(mu):
                    base = 1 if member else 0
                    a = [G.reg(base + i) for i in range(n)]
                    if tag in self.SIGNED8:
                        a = [((v & 0xff) - 256) if (v & 0xff) >= 128 else (v & 0xff) for v in a]
                    elif tag == 'PlaySound':
                        a = [((a[0] & 0xffff) - 0x10000 if (a[0] & 0xffff) >= 0x8000 else (a[0] & 0xffff))] + [v - (1 << 32) if v >= 1 << 31 else v for v in a[1:]]
                        play_sound(a[0], a[1])
                    elif tag in ('PlayEff', 'PlayBgm'):
                        a = [a[0] - (1 << 32) if a[0] >= 1 << 31 else a[0], a[1] & 0xff]
                    else:
                        a = [v - (1 << 32) if v >= 1 << 31 else v for v in a]
                    if tag in ('StopSound', 'StopBgm'):
                        self.snd['bgm'] = 0
                    elif tag == 'SM_Pause':
                        self.snd['paused'] = 1
                    elif tag == 'SM_Resume':
                        if G.r8(cv + 0x13) != 0 and G.r8(cv + 0x14) != 0:
                            self.snd['paused'] = 0
                    self.reqs.append([tag] + a)
                return fn
            self._entry(name, mk())

        def ret_state(key):
            def fn(mu):
                G.ret(self.snd[key])
            return fn
        # IsLoopSoundBGM / IsPauseCheck return the modelled flags (code hooks: stub() installs an entry hook that
        # the shared stub mechanism turns into a return)
        G.stub('SoundMgr::IsLoopSoundBGM()', ret_state('bgm'))
        G.stub('SoundMgr::IsPauseCheck()', ret_state('paused'))

    def take_reqs(self):
        r, self.reqs = self.reqs, []
        return r

    # GameData / FileSystem mutations the frames make (opt-in: enable_game_requests): name -> (tag, arg kind)
    GAME_REQ_FUNCS = {
        'GameData::SetSwitchKeyword(short, signed char)': ('SetSwitchKeyword', 'ss'),
        'GameData::SetSwitchEnd(short, signed char)': ('SetSwitchEnd', 'ss'),
        'GameData::SetMissionSwitch(short, signed char)': ('SetMissionSwitch', 'ss'),
        'FileSystem::FS_RemoveAllDFile()': ('FS_RemoveAllDFile', ''),
        'FileSystem::FS_RemoveAllKFile()': ('FS_RemoveAllKFile', ''),
        'FileSystem::FS_RemoveCommonDGameData()': ('FS_RemoveCommonDGameData', ''),
        'FileSystem::FS_SaveCommonDGameData()': ('FS_SaveCommonDGameData', 'pct'),
        'FileSystem::FS_LoadDataType(signed char, signed char)': ('FS_LoadDataType', 'bb'),
        'FileSystem::FS_InitKGameData()': ('FS_InitKGameData', ''),
        'FileSystem::FS_InitCommonDGameData()': ('FS_InitCommonDGameData', ''),
        'GameData::InsertBonusItemInInventory()': ('InsertBonusItemInInventory', ''),
    }

    def enable_game_requests(self):
        """Also log the GameData setters and the FileSystem wipes / Common save the frames call (the JS ports reach
        them through the host.game / host.fs seam and log the same entries)."""
        G = self.G
        s16 = lambda v: (v & 0xffff) - 0x10000 if (v & 0xffff) >= 0x8000 else v & 0xffff  # noqa: E731
        s8 = lambda v: (v & 0xff) - 0x100 if (v & 0xff) >= 0x80 else v & 0xff  # noqa: E731

        def mk(tag, kind):
            def fn(mu):
                if kind == 'ss':
                    self.reqs.append([tag, s16(G.reg(1)), s8(G.reg(2))])
                elif kind == 'bb':
                    self.reqs.append([tag, s8(G.reg(1)), s8(G.reg(2))])
                elif kind == 'pct':
                    self.reqs.append([tag, G.r8(G.r32(G.cGVar + 0x90) + 0x192a)])
                else:
                    self.reqs.append([tag])
            return fn
        for name, (tag, kind) in self.GAME_REQ_FUNCS.items():
            self._entry(name, mk(tag, kind))

    def enable_storage(self):
        """Give the guest a working device store (the MX_sd* record file 'kickass' under /data): the kernel manager
        gets its storage directories and free space, and MX_sdGetSize (hidden by default so a fresh device has no
        records) runs natively."""
        G = self.G
        kern = G.r32(G.got(0x2d4))
        s = G.alloc(16)
        G.wb(s, b'/data\0')
        G.w32(kern + 0x540, s)
        G.w32(kern + 0x544, s)
        G.stub_ret('MIDASKernelManager::getAvailableStorageSpace(int)', 100)
        G.stubs[G.addr('MX_sdGetSize')][1] = lambda mu: None

    def ui_state(self):
        """Native component state of the current frame's UI scene (UICore getters)."""
        G = self.G
        core = G.r32(G.got(0x35c))
        if not core:
            return None
        out = {'scene': None}
        n = G.call('UICore::getComponentsSize()', core) & 0xffff
        n = n - 0x10000 if n >= 0x8000 else n
        comps = []
        sg8 = lambda v: (v & 0xff) - 256 if (v & 0xff) >= 128 else v & 0xff  # noqa: E731
        sg16 = lambda v: (v & 0xffff) - 65536 if (v & 0xffff) >= 32768 else v & 0xffff  # noqa: E731
        for i in range(max(n, 0)):
            comps.append([G.call('UICore::getComponentActivated(short)', core, i) & 0xff,
                          G.call('UICore::getComponentSingle(short)', core, i) & 0xff,
                          sg8(G.call('UICore::getComponentAction(short)', core, i)),
                          sg8(G.r8(G.call('UICore::getComponentFrame(short)', core, i))),  # the getter returns the frame byte's address (Event_GetComponentFrame @0xd0348)
                          sg16(G.call('UICore::getComponentPositionX(short, bool)', core, i, 1)),
                          sg16(G.call('UICore::getComponentPositionY(short, bool)', core, i, 1))])
        out['scene'] = sg16(G.call('UICore::getSceneIndex()', core))
        out['comps'] = comps
        return out

    # ---------------------------------------------------------- driving
    def step(self, n=1):
        G = self.G
        for _ in range(n):
            # SDKMIDlet::run @0x74324/@0x74330 re-reads the applied FPS each frame.
            # The ctor's 40 is overridden by option application (fresh speed byte 2 -> 30).
            self.frame_ms = 1000 // G.call('SDKConfig::getMaxFPS()')
            G.clock_ms += self.frame_ms
            G.call('GameImpl::update(unsigned int)', self.game, 40)
            self.draws = []
            G.call('SDKCanvas::paint(_MC_GrpContext*)', self.canvas, self.ctx)
            self.frame_no += 1

    def change_frame(self, op, idx):
        """GameImpl::ChangeFrame(op, idx) @0x97bc8: op 1 change, 2 call (push), 3 return, 4 top, 5 second state."""
        self.G.call('GameImpl::ChangeFrame(signed char, signed char)', op, idx)

    def class_name(self):
        f = self.frame
        if not f:
            return None
        vt = self.G.r32(f)
        return self.G.where(vt - 8).replace('vtable for ', '').split('+')[0] if vt else None

    def pointer(self, kind, x, y):
        fn = {'press': 'GameImpl::appPointerPressed(int, int, unsigned int)',
              'drag': 'GameImpl::appPointerDragged(int, int, unsigned int)',
              'release': 'GameImpl::appPointerReleased(int, int, unsigned int)'}[kind]
        self.G.call(fn, self.game, x, y, 0)

    def key(self, kind, code):
        fn = {'press': 'GameImpl::appKeyPressed(int, unsigned int)', 'release': 'GameImpl::appKeyReleased(int, unsigned int)'}[kind]
        self.G.call(fn, self.game, code, 0)

    def fbytes(self):
        return self.G.rb(self.fb, W * H * 2)

    def fbhash(self):
        return hashlib.md5(self.fbytes()).hexdigest()[:10]

    @property
    def frame(self):
        return self.G.r32(self.G.cGVar + 0x80)
