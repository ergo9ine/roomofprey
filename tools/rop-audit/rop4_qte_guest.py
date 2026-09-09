"""rop4_qte_guest.py - a Unicorn host for the pack-4 QTE object (.analysis/rop4/native/libroomofprey4.arm32, class QTE, 0x74
bytes) on top of rop4_mini_guest.MiniGuest (same ELF mapping, libc PLT, leaf-call log and world cells).

Everything inside class QTE runs as the shipped ARM code (the constructor @0xc5788, init @0xc55cc, initMotion @0xc4d2c,
incGauge @0xc4f90, keyPressed @0xc5068, Touch_Proc @0xc5154, incFrm @0xc5238, proc @0xc5560, draw @0xc4a7c, ...). Real
callees kept: UtilMgr::UM_Rand (seed in _cVar[0], entry hooked), UtilMgr::UM_getKeyValue, GameImpl::Touch_IsPressState /
Touch_IsReleaseState / Touch_IsInRegion / Touch_InitTouchAll, SpriteMgr::SP_InitAll.  Stubbed leaves are the ones of the
MiniGuest (SP_LoadSpriteRes 'L', SP_GetMaxFrame (count - 1 of the staged definition), SP_DrawSprite_Res 'D', GameData::
TimerPause 'G', ...).

World (read off the instruction words): `_cGVar + 0xb4` SpriteMgr*, `+0x90` GameData* (byte +0x18b8 = the timer-paused flag
QTE::proc @0xc5584 reads), `+0xc0` GameFrame* (+0x7c / +0x80 = the touch rectangle origin, +0x8c / +0x90 = its size,
GameFrame::InitValue @0x968c8).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_mini_guest import MiniGuest, s8  # noqa: E402,F401

QTE_SIZE = 0x74
TIMER_PAUSED = 0x18b8


class QteGuest(MiniGuest):
    # tag_Sprite_Resource images pointer (res + 0x44) is a host-side cell: masked out of the snapshot
    QMASK = [(0x44, 4)]

    def set_frame_rect(self, x, y, w, h):
        gf = self.gf
        self.w32(gf + 0x7c, x)
        self.w32(gf + 0x80, y)
        self.w32(gf + 0x8c, w)
        self.w32(gf + 0x90, h)

    def set_timer_paused(self, v):
        self.w8(self.gd + TIMER_PAUSED, v)

    def new_qte(self, x, y, w, h):
        """operator new(0x74) + QTE::QTE(short, short, short, short) (the shipped constructor)."""
        q = self.alloc(QTE_SIZE)
        self.base = q
        self.call('_ZN3QTEC1Essss', q, x, y, w, h)
        return q

    def qte_snapshot(self, q):
        b = bytearray(self.rbytes(q, QTE_SIZE))
        for o, n in self.QMASK:
            b[o:o + n] = bytes(n)
        return bytes(b)
