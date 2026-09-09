#!/usr/bin/env python3
"""rop4_world_env.py — a booted pack-4 guest "world" for the room / camera /
cursor / draw parity generators (tools/rop-audit/rop4-*-cpu.py).

Builds on rop4_world_guest.Guest (shipped SDKInputStream/UM_LoadRes code reads
the real VFS records) and brings up the pieces the room code reads through the
`_cGVar` context (GOT +0x328):

  +0x84 Cursor*      +0x88 EventMgr* (zeroed 0x1000-byte block)
  +0x90 GameData*    (zeroed block)       +0x94 Map*   +0x98 Camera*
  +0xa4 Objects*     +0xb0 SoundMgr*      +0xb4 SpriteMgr*
  +0xc0 GameFrame*   (+0x7c/+0x80 origin, +0x84/+0x88 centre, +0x8c/+0x90 size)

and a REAL 400x240 RGB565 SDKGraphics (kernel depth cell +0x4f4 := 16, then
SDKUtils::createImage + SDKGraphics ctor) so GrpMgr / SDKGraphics / SpriteMgr
primitives run as the shipped ARM code on a byte-exact framebuffer.

Platform callees outside the room code are stubbed BY SYMBOL: SoundMgr::*
(returns 0), EventMgr::SetEventData (the event bank is not needed to draw).
"""
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_guest import Guest, ROOT, s8, s16, s32  # noqa: E402

W, H = 400, 240


class World:
    def __init__(self, with_scene=None):
        g = self.g = Guest()
        self.cG = g.cGVar
        cG = self.cG
        # The SCREEN graphics exactly as SDKCanvas::paint @0x61d38 builds it (the
        # recipe tools/rop-audit/rop4-primitives-cpu.py proves): a kernel screen
        # descriptor (400x240, 16 bpp) -> SDK::loadSDK -> MC_grpInitContext ->
        # SDKGraphics() @0x6ea70 + init(_MC_GrpContext*) @0x6e878 (which builds the
        # 18 KB blend table at graphics+0x85, hence the large block).
        kern = g.alloc(0x700)
        self.screen = g.alloc(W * H * 2)
        g.wb(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.screen))
        g.w32(kern + 0x4f4, 16)
        g.w32(g.got(0x2d4), kern)
        g.call('SDK::GetInstance()')
        g.call('SDK::loadSDK()')
        self.ctx = g.alloc(0x100)
        g.call('MC_grpInitContext', self.ctx)
        self.gr = g.alloc(0x6000)
        g.call('SDKGraphics::SDKGraphics()', self.gr)
        g.call('SDKGraphics::init(_MC_GrpContext*)', self.gr, self.ctx)
        self.fb = self.screen
        sm = g.alloc(0x100)
        g.call('SpriteMgr::SpriteMgr()', sm)
        g.w32(cG + 0xb4, sm)
        g.w32(cG + 0x90, g.alloc(0x8000))
        g.call('GameData::InitGameData()', g.r32(cG + 0x90))  # new-game defaults (ncol/par/zone show + door exist lanes = 0xff)
        g.w32(cG + 0x88, g.alloc(0x1000))
        g.w32(cG + 0xc0, g.alloc(0x100))
        self.lcd = g.r32(cG + 0xc0)
        # [cG+0xc0] is the GameFrame: GameFrame::InitValue @0x968c8 sets origin
        # +0x7c/+0x80 = 0, content width +0x8c = lcdW - 0x28 (the 40 px right
        # strip is cleared black by PreRender @0x96664), content height +0x90 =
        # lcdH, centre +0x84/+0x88 = (+0x7c + (+0x8c >> 1), +0x80 + (lcdH >> 1)).
        g.w32(self.lcd + 0x7c, 0)
        g.w32(self.lcd + 0x80, 0)
        g.w32(self.lcd + 0x8c, W - 0x28)
        g.w32(self.lcd + 0x90, H)
        g.w32(self.lcd + 0x84, (W - 0x28) >> 1)
        g.w32(self.lcd + 0x88, H >> 1)
        # _cVar option cells at their first-run defaults (GameImpl::dynamic_ctor
        # @0x98cd8-0x98d08 / FS_OptSetFirstValue @0x8e46c-0x8e494): +0x12=2,
        # +0x13..+0x18=1, +0x19=0, +0x1a=2, +0x1b=1, +0x1c=1. +0x17/+0x18 gate the
        # par / colAni object draws in Objects::DrawObject @0xbbb98 / @0xbbc44.
        self.cVar = g.cVar
        for off, v in ((0x12, 2), (0x13, 1), (0x14, 1), (0x15, 1), (0x16, 1), (0x17, 1),
                       (0x18, 1), (0x19, 0), (0x1a, 2), (0x1b, 1), (0x1c, 1)):
            g.w8(self.cVar + off, v)
        # SDKInputStream::Load(int) / UtilMgr::UM_LoadRes(int) run as shipped code over the VFS
        # seam (CUSTOM_knlGetResourceID / MC_knlGetResource, Guest._res_id/_res_get), exactly like
        # tools/rop-audit/rop4_ui_oracle.py: a df-number stub here mis-fed the merger loaders.
        for n in list(g.dsyms):
            if n.startswith('SoundMgr::') and '~' not in n and n != 'SoundMgr::SoundMgr()':
                g.stub_ret(n, 0)
        g.stub_ret('EventMgr::SetEventData(signed char*)', 0)
        g.stub('GameImpl::getGraphics()', lambda mu: g.ret(self.gr))
        if with_scene is not None:
            self.load_scene(with_scene)

    # -------------------------------------------------------------- objects
    @property
    def map(self):
        return self.g.r32(self.cG + 0x94)

    @property
    def cam(self):
        return self.g.r32(self.cG + 0x98)

    @property
    def objs(self):
        return self.g.r32(self.cG + 0xa4)

    def load_scene(self, sid):
        g = self.g
        # a real scene change runs FreeObject first; a bed that re-loads on the same Map would
        # otherwise keep the previous scene's zone / door / par counts when the new map file
        # carries no such section (the record is only rewritten for sections that exist)
        if self.map:
            g.wb(self.map, b'\0' * 5)
        g.call('Scene::LoadScene(short)', 0, sid, count=400_000_000)

    def clear_fb(self, value=0):
        self.g.wb(self.fb, struct.pack('<H', value) * (W * H))

    def frame(self):
        """The RGB565 framebuffer as a list of u16 (row-major 400x240)."""
        return struct.unpack('<%dH' % (W * H), self.g.rb(self.fb, W * H * 2))

    def png(self, path):
        import zlib
        px = self.frame()
        raw = bytearray()
        for y in range(H):
            raw.append(0)
            for x in range(W):
                v = px[y * W + x]
                r = ((v >> 11) & 31) * 255 // 31
                gg = ((v >> 5) & 63) * 255 // 63
                b = (v & 31) * 255 // 31
                raw += bytes((r, gg, b))

        def chunk(t, d):
            c = struct.pack('>I', len(d)) + t + d
            return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
        with open(path, 'wb') as f:
            f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0))
                    + chunk(b'IDAT', zlib.compress(bytes(raw), 6)) + chunk(b'IEND', b''))


def resolve(g, prefix):
    """Address of the unique demangled symbol that starts with `prefix`."""
    if prefix in g.dsyms:
        return g.dsyms[prefix]
    hits = sorted({v for k, v in g.dsyms.items() if k.startswith(prefix)})
    if len(hits) != 1:
        raise KeyError('%s: %d matches' % (prefix, len(hits)))
    return hits[0]


def hook_calls(world, names, log, nstack=6):
    """Log every entry to the guest functions in `names` (demangled): appends
    (name, [r0..r3, stack0..]) to `log`. Pure observer (the callee still runs)."""
    from unicorn import UC_HOOK_CODE
    from unicorn import arm_const as A
    g = world.g
    for n in names:
        a = resolve(g, n)

        def cb(mu, addr, size, user, n=n):
            r = [mu.reg_read(getattr(A, 'UC_ARM_REG_R%d' % i)) for i in range(4)]
            sp = mu.reg_read(A.UC_ARM_REG_SP)
            st = struct.unpack('<%dI' % nstack, bytes(mu.mem_read(sp, 4 * nstack)))
            log.append((n.split('(')[0], r + list(st)))
        g.uc.hook_add(UC_HOOK_CODE, cb, begin=a, end=a)
