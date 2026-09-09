#!/usr/bin/env python3
"""rop4-credits-cpu.py - run the RoP4 guest's STAFF ROLL (op43) on the real instruction words
(libroomofprey4.arm32) and write tests/fixtures/rop4-parity-saves/credits-vectors.json (replayed by
tests/rop4-parity-saves-credits.test.js against src/render/rop4/credits.js).

Routines executed (REAL control flow; only the text/sprite-engine leaves are stubbed and RECORDED):
  EventMgr::LoadStaff @0x83630  -> step/base/max 3/3/15, scrollY := [cam+8], threshold = sdiv(16L+M8-5, base),
                                   counter := 0   (UM_LoadMultiTextChunk / SDKUtils::getString / EFont::GetTextSize /
                                   EFont::GetLineCount stubbed: the line count L is the vector's input)
  EventMgr::KeyStaff  @0x7e720  -> step := max
  EventMgr::DrawStaff @0x81e2c  -> black fill, scroll step, counter (+1 normal / +max/base fast), centred
                                   EFont::DrawSDKString (recorded), the 4 band passes (DrawFillRectAlphaRGB
                                   recorded; UM_changeHexColorAlpha real), completion -> FreeStaff @0x7ff90
                                   (UM_FreeMultiTextChunk recorded)
`[cam+2/4/6/8]` (the Camera block at [_cGVar+0x98]: frameX / frameY / frameW / frameH) are the vector's inputs.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'credits-vectors.json')

g = G.Guest()
ev = g.alloc(0x900)
cam = g.alloc(0x100)
efont = g.alloc(0x40)
gfx = g.alloc(0x40)
sdkstr = g.alloc(0x40)
g.w32(g.cG + 0x98, cam)
g.w32(g.cG + 0xac, efont)

log = []
TEXT_LEN = [0]
LINES = [0]


def stub(name, fn):
    g.stub(name, fn)


stub('UtilMgr::UM_LoadMultiTextChunk(signed char)', lambda gg: log.append(('loadChunk', G.s8(gg.reg(0)))) or 0)
stub('UtilMgr::UM_FreeMultiTextChunk(signed char)', lambda gg: log.append(('freeChunk', G.s8(gg.reg(0)))) or 0)
stub('SDKUtils::getString(int, SDKString*)', lambda gg: log.append(('getString', G.s32(gg.reg(0)))) or 0)
stub('EFont::GetTextSize(SDKString*)', lambda gg: TEXT_LEN[0])
stub('EFont::GetLineCount(SDKString*, int, int)', lambda gg: log.append(('lineCount', G.s32(gg.reg(2)), G.s32(gg.reg(3)))) or LINES[0])
stub('SDKString::length()', lambda gg: TEXT_LEN[0])
stub('SDKString::~SDKString()', lambda gg: 0)
stub('operator delete(void*)', lambda gg: 0)


def draw_text(gg):
    a = [G.s32(gg.reg(1)), G.s32(gg.reg(2)), G.s32(gg.reg(3))] + [G.s32(gg.stack_arg(i)) for i in range(10)]
    # x, y, width, [str ptr, start, count, end, mode, fcolor, bcolor, sb, fp, b3]
    log.append(('text', dict(x=a[0], y=a[1], width=a[2], start=a[4], count=a[5], end=a[6], mode=a[7], fcolor=a[8] & 0xffffffff,
                             bcolor=a[9], sb=a[10], fp=a[11], b3=a[12])))
    return 0


def fill_rect(gg):
    log.append(('fill', dict(x=G.s32(gg.reg(1)), y=G.s32(gg.reg(2)), w=G.s32(gg.reg(3)), h=G.s32(gg.stack_arg(0)),
                             argb=gg.stack_arg(1) & 0xffffffff)))
    return 0


stub('EFont::DrawSDKString(int, int, int, SDKString*, int, int, int, int, int, int, bool, bool, bool)', draw_text)
stub('GrpMgr::DrawFillRectAlphaRGB(SDKGraphics*, int, int, int, int, int)', fill_rect)


def snapshot():
    return dict(
        busy=g.r8(ev + 0x77c), step=G.s8(g.r8(ev + 0x780)), base=G.s8(g.r8(ev + 0x781)), max=G.s8(g.r8(ev + 0x782)),
        scrollY=G.s16(g.r16(ev + 0x77e)), threshold=G.s16(g.r16(ev + 0x784)), counter=G.s16(g.r16(ev + 0x786)),
    )


def scenario(name, frameX, frameY, frameW, frameH, lines, textLen, keyFrames=(), keepDraws=(0, 1, 2)):
    TEXT_LEN[0] = textLen
    LINES[0] = lines
    g.w16(cam + 2, frameX)
    g.w16(cam + 4, frameY)
    g.w16(cam + 6, frameW)
    g.w16(cam + 8, frameH)
    g.w32(ev + 0x778, sdkstr)
    g.w8(ev + 0x77c, 0)
    log.clear()
    g.call('EventMgr::LoadStaff()', ev)
    load = dict(log=list(log), state=snapshot())
    frames = []
    done_at = None
    for n in range(0, 20000):
        log.clear()
        if n in keyFrames:
            g.call('EventMgr::KeyStaff(int)', ev, 0x40000)
        g.call('EventMgr::DrawStaff(SDKGraphics*)', ev, gfx)
        rec = dict(n=n, key=(n in keyFrames), state=snapshot(), freed=any(e[0] == 'freeChunk' for e in log))
        if n in keepDraws or rec['freed']:
            rec['calls'] = [dict(kind=e[0], **(e[1] if isinstance(e[1], dict) else {'arg': e[1]})) for e in log]
        frames.append(rec)
        if rec['freed']:
            done_at = n
            break
    return dict(name=name, cam=dict(frameX=frameX, frameY=frameY, frameW=frameW, frameH=frameH), lines=lines, textLen=textLen,
                keyFrames=list(keyFrames), load=load, frames=frames, freedAtFrame=done_at)


out = dict(scenarios=[
    scenario('device-360x240-plain', 0, 0, 360, 240, 192, 1304),
    scenario('device-360x240-taps', 0, 0, 360, 240, 192, 1304, keyFrames=(3, 4, 40, 41, 42)),
    scenario('probe-offsets', 3, 5, 356, 232, 77, 900, keyFrames=(0,)),
    scenario('probe-small', 0, 0, 200, 150, 9, 120, keyFrames=(1, 2, 3, 4, 5, 6, 7, 8)),
])
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, indent=1)
for s in out['scenarios']:
    print(s['name'], 'threshold', s['load']['state']['threshold'], 'freed@', s['freedAtFrame'], 'load log', s['load']['log'])
