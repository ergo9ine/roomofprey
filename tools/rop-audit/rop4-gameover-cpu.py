#!/usr/bin/env python3
"""rop4-gameover-cpu.py - run the RoP4 guest's DEATH ROLL on the real instruction words
(libroomofprey4.arm32) and write tests/fixtures/rop4-parity-saves/gameover-vectors.json (replayed by
tests/rop4-parity-saves-gameover.test.js against src/render/rop4/gameover.js).

Routine executed (its REAL control flow; only the sprite-engine leaves are stubbed):
  EventMgr::DrawGameOver @0x81864   -> per pump: draw action [+0x143] sub [+0x141]=0 frame [+0x184] at the
                                       display centre (SP_DrawSprite_Res stubbed: the call is RECORDED),
                                       bump the frame, roll the column when frame > SP_GetMaxFrame, and past
                                       column 3 tail into
  EventMgr::FreeGameOver @0x809a0   -> [+0x141]:=0xFF, [+0x143]:=0, SP_FreeAll (stubbed: the release marker)
SP_GetMaxFrame is stubbed with the staged def's per-action `seqs.length - 1` ([6,15,39,4], read from
public/assets4/defs/df1535_0.json) so the loop bound is the shipped data, not a typed constant.

The vectors list, per pump: the draw record (column, sub, frame, x, y, anchor) + the counters after the pump
+ whether FreeGameOver ran; and the post-release pumps (a released roll no longer draws).
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'gameover-vectors.json')
DEF = os.path.join(G.ROOT, 'public', 'assets4', 'defs', 'df1535_0.json')

# The staged def is a base64 sprite-definition resource: its per-action sequence counts come from the repo's
# own parser (src/render/rop4/spritedef.js parseRoP4SpriteDef) via node, so the stubbed SP_GetMaxFrame bound is
# the shipped data (the fixture tests/fixtures/rop4-endingscreen/gameover-columns.json carries the same row).
NODE_SNIPPET = (
    "import fs from 'node:fs';"
    "import {parseRoP4SpriteDef} from './src/packs/rop4/presentation/render/sprite-def.js';"
    "const a=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));"
    "const d=parseRoP4SpriteDef(Buffer.from(a.payloadB64,'base64'));"
    "console.log(JSON.stringify(d.actions.map(x=>x.subs[0].seqs.length-1)));"
)
MAXF = json.loads(subprocess.run(['node', '--input-type=module', '-e', NODE_SNIPPET, DEF], cwd=G.ROOT, capture_output=True, text=True, check=True).stdout)

g = G.Guest()
ev = g.alloc(0x400)
disp = g.alloc(0x40)
sprmgr = g.alloc(0x100)
g.w32(g.cG + 0x98, disp)
g.w32(g.cG + 0xb4, sprmgr)

DW, DH, DX, DY = 400, 240, 3, 5   # display width/height and a non-zero origin (proves the centre formula)
g.w16(disp + 0xa, DX)
g.w16(disp + 0xc, DY)
g.w16(disp + 0xe, DW)
g.w16(disp + 0x10, DH)

draws = []
freed = [0]


def draw_res(gg):
    # SP_DrawSprite_Res(this, gfx, res, action, sub(sp0), frame*(sp4), x(sp8), y(spc), anchor(sp10), r(sp14), r(sp18))
    action = G.s8(gg.reg(3))
    sub = G.s8(gg.stack_arg(0))
    frame = gg.r8(gg.stack_arg(1))
    draws.append(dict(column=action, sub=sub, frame=frame, x=G.s32(gg.stack_arg(2)), y=G.s32(gg.stack_arg(3)),
                      anchor=G.s32(gg.stack_arg(4)), a5=G.s32(gg.stack_arg(5)), a6=G.s32(gg.stack_arg(6))))
    return 0


g.stub('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)', draw_res)
g.stub('SpriteMgr::SP_GetMaxFrame(tag_Sprite*, signed char, signed char)', lambda gg: MAXF[G.s8(gg.reg(2))] & 0xffffffff)
g.stub('SpriteMgr::SP_FreeAll(tag_Sprite_Resource*)', lambda gg: freed.__setitem__(0, freed[0] + 1) or 0)

g.w8(ev + 0x141, 0)
g.w8(ev + 0x143, 0)
g.w8(ev + 0x184, 0)

pumps = []
for n in range(1, 80):
    before_draws = len(draws)
    before_freed = freed[0]
    g.call('EventMgr::DrawGameOver(SDKGraphics*)', ev, 0)
    rec = dict(
        pump=n,
        drew=len(draws) > before_draws,
        draw=draws[-1] if len(draws) > before_draws else None,
        column=g.r8(ev + 0x143),
        frame=g.r8(ev + 0x184),
        hold=g.r8(ev + 0x141),
        released=freed[0] > before_freed,
    )
    pumps.append(rec)

released_at = next(p['pump'] for p in pumps if p['released'])
out = dict(
    maxFrames=MAXF,
    display=dict(x=DX, y=DY, w=DW, h=DH),
    releasedAtPump=released_at,
    totalDraws=sum(1 for p in pumps if p['drew']),
    pumps=pumps,
)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, indent=1)
print(f'maxFrames={MAXF} releasedAtPump={released_at} draws={out["totalDraws"]} -> {OUT}')
