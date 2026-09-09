#!/usr/bin/env python3
"""rop3-objects-cpu.py — run the RoP3 guest's room-object state routines
under Unicorn and write the golden vectors tests/rop3-parity-room-objects.test.js
replays through src/render/rop3/room.js planRoomSprites3 (the native model the
room painter in src/game/rop3/boot.js uses).

    python3 tools/rop-audit/rop3-objects-cpu.py [out.json]

What runs natively (.analysis/rop3/native/guest3.arm32): Objects_drawObject
@0x83abc (kinds 1 and 3), Objects_setMotion @0x83694, Objects_setShow
@0x83680, Objects_returnBaseObj, over real _cTObj / _cNorObj records and the
_iIDObjSpr / _iIDAniSpr 0x48-stride resource tables (count words at
[_iIDMap]+0xc / +0xe). Stubbed leaves, with the models the JS mirrors:
  SP_drawSprite / SP_drawSpriteEff  the native prologue clamp @0x8af88-0x8aff4:
      dir < 0 -> 0; s8(frame) > maxFrame or < 0 -> 0; else frame (returned and
      logged as [kind, idx, action, frame-arg, returned])
  SP_getMaxFrame / SP_getActionCnt  the REAL staged records' values (computed
      by src/render/rop3/sprite.js getMaxFrame3 / header.actionCount)
  MainFrame_Get                     a counter word the case drives
Each case is a random sequence of setMotion / setShow / frame steps, where a
frame draws a random subset of the objects (the rest are culled — never
called) in Map_drawMap's def/top order. The compared state after every step:
every record's [+0xa show, +0x17 action, +0x19 hold, +0x1a frame], the kind-3
resource frames (+0x44) and the draw log.
"""
import json
import os
import random
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_world_guest import Guest, ROOT, s8, s32  # noqa: E402

OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-objects', 'native-vectors.json')
if len(sys.argv) > 1:
    OUT = sys.argv[1]

# The synthetic room: kind-3 sprites (two share resource 117) and kind-1
# overlays (byte b -> sao/SPR_AO_(b-1)), all staged records with real motion.
SPRITES = [  # (resourceId, x, y)
    (117, 40, 120), (102, 90, 60), (117, 150, 200), (102, 30, 90),
]
OVERLAYS = [  # (byte, x, y)
    (2, 20, 100), (31, 60, 40), (13, 120, 180),
]

TABLES_JS = r"""
import fs from 'node:fs';
import { parseSpriteRecord3, getMaxFrame3 } from './src/render/rop3/sprite.js';
const sj = JSON.parse(fs.readFileSync('public/assets3/sprites.json', 'utf8'));
const names = JSON.parse(process.argv[1]);
const out = {};
for (const n of names) {
  const s = sj.sprites.find((e) => e.name === n && e.kind === 'definition');
  const r = parseSpriteRecord3(Uint8Array.from(Buffer.from(s.payloadHex, 'hex')), n);
  const ac = r.header.actionCount;
  const mf = [];
  for (let a = 0; a < 4; a += 1) mf.push(a < ac ? getMaxFrame3(r, a, 0) : 0);
  out[n] = { actionCount: ac, maxFrame: mf };
}
console.log(JSON.stringify(out));
"""


def tables():
    names = [f'sno/SPR_NO_{r:02d}' for r, _, _ in SPRITES] + [f'sao/SPR_AO_{b - 1:02d}' for b, _, _ in OVERLAYS]
    names = sorted(set(names))
    js = subprocess.run(['node', '--input-type=module', '-e', TABLES_JS, json.dumps(names)],
                        cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return json.loads(js)


def main():
    tab = tables()
    g = Guest()
    rec1 = g.addr('_cTObj')
    rec3 = g.addr('_cNorObj')
    # resource tables: one entry per DISTINCT resource, in first-use order
    res3 = []
    for r, _, _ in SPRITES:
        if r not in res3:
            res3.append(r)
    res1 = [b for b, _, _ in OVERLAYS]
    t3 = g.alloc(0x48 * len(res3))
    t1 = g.alloc(0x48 * len(res1))
    mapblk = g.alloc(0xbc)
    g.w32(g.addr('_iIDMap'), mapblk)
    g.w16(mapblk + 0xc, len(res1))
    g.w16(mapblk + 0xe, len(res3))
    g.w32(g.addr('_iIDObjSpr'), t1)
    g.w32(g.addr('_iIDAniSpr'), t3)
    opt = g.addr('_iOptionSel')
    g.w8(opt + 3, 1)
    counter = g.alloc(16)
    g.stub('MainFrame_Get', lambda gg: counter)

    def res_of(ptr):
        e = ptr - 0xc
        if t3 <= e < t3 + 0x48 * len(res3):
            return f'sno/SPR_NO_{res3[(e - t3) // 0x48]:02d}'
        return f'sao/SPR_AO_{res1[(e - t1) // 0x48] - 1:02d}'

    def maxf(gg):
        t = tab[res_of(gg.reg(0))]
        a = s8(gg.reg(1))
        return t['maxFrame'][a] if 0 <= a < 4 else 0
    g.stub('SP_getMaxFrame', maxf)
    g.stub('SP_getActionCnt', lambda gg: tab[res_of(gg.reg(0))]['actionCount'])
    log = []
    cur = [None]

    def draw(gg):
        name = res_of(gg.reg(0))
        a, d, f = s8(gg.reg(2)), s8(gg.reg(3)), s8(gg.stack_arg(0))
        if d < 0:
            ret = 0
        else:
            m = tab[name]['maxFrame'][a] if 0 <= a < 4 else 0
            ret = 0 if (f > s8(m) or f < 0) else f
        log.append([cur[0][0], cur[0][1], a, f, ret])
        return ret
    g.stub('SP_drawSprite', draw)
    g.stub('SP_drawSpriteEff', draw)

    def reset():
        for i, (r, x, y) in enumerate(SPRITES):
            a = rec3 + 0x1c * i
            g.wbytes(a, b'\0' * 0x1c)
            g.w16(a, x); g.w16(a + 2, y); g.w16(a + 4, r); g.w8(a + 6, 3)
            g.w16(a + 8, res3.index(r)); g.w8(a + 0xa, 1); g.w8(a + 0x19, 1)
        for j, (b, x, y) in enumerate(OVERLAYS):
            a = rec1 + 0x1c * j
            g.wbytes(a, b'\0' * 0x1c)
            g.w16(a, x); g.w16(a + 2, y); g.w16(a + 4, b); g.w8(a + 6, 1)
            g.w16(a + 8, j); g.w8(a + 0xa, 1); g.w8(a + 0x19, 1)
        for k, r in enumerate(res3):
            g.wbytes(t3 + 0x48 * k, b'\0' * 0x48)
            g.w16(t3 + 0x48 * k, r)
        for k, b in enumerate(res1):
            g.wbytes(t1 + 0x48 * k, b'\0' * 0x48)
            g.w16(t1 + 0x48 * k, b)

    def state():
        recs = []
        for i in range(len(SPRITES)):
            a = rec3 + 0x1c * i
            recs.append([3, i, g.r8(a + 0xa), s8(g.r8(a + 0x17)), g.r8(a + 0x19), g.r8(a + 0x1a)])
        for j in range(len(OVERLAYS)):
            a = rec1 + 0x1c * j
            recs.append([1, j, g.r8(a + 0xa), s8(g.r8(a + 0x17)), g.r8(a + 0x19), g.r8(a + 0x1a)])
        frames3 = {str(r): g.r8(t3 + 0x48 * k + 0x44) for k, r in enumerate(res3)}
        return [recs, frames3]

    # Map_drawMap's walk order: def list (kind-3, s16-y ascending, stable),
    # then the top list (kind-1, s16-y ascending, stable).
    order = sorted(range(len(SPRITES)), key=lambda i: (SPRITES[i][2], i))
    order = [(3, i) for i in order] + [(1, j) for j in sorted(range(len(OVERLAYS)), key=lambda j: (OVERLAYS[j][2], j))]
    rnd = random.Random(20261001)
    cases = []
    for ci in range(400):
        reset()
        frame_no = rnd.randint(0, 3)
        steps = []
        trace = []
        for _ in range(rnd.randint(10, 60)):
            r = rnd.random()
            log.clear()
            if r < 0.12:
                kind = rnd.choice([1, 3])
                n = len(SPRITES) if kind == 3 else len(OVERLAYS)
                idx = rnd.randrange(n)
                tname = (f'sno/SPR_NO_{SPRITES[idx][0]:02d}' if kind == 3 else f'sao/SPR_AO_{OVERLAYS[idx][0] - 1:02d}')
                ac = tab[tname]['actionCount']
                # kind 3 also probes action == actionCount (the @0x83d54 skip);
                # kind 1 has no such guard and an out-of-range action reads
                # past the record's frame table, so it stays in range
                act = rnd.choice([0, 0] + list(range(ac)) + ([ac] if kind == 3 else []))
                hold = rnd.choice([0, 1, 1, -1])
                g.call('Objects_setMotion', kind, idx, act, hold)
                steps.append(['motion', kind, idx, act, hold])
            elif r < 0.2:
                kind = rnd.choice([1, 3])
                idx = rnd.randrange(len(SPRITES) if kind == 3 else len(OVERLAYS))
                v = rnd.choice([0, 1, 1])
                g.call('Objects_setShow', kind, idx, v)
                steps.append(['show', kind, idx, v])
            else:
                frame_no += 1
                g.w32(counter, frame_no)
                drawn = [o for o in order if rnd.random() < 0.7]
                for kind, idx in drawn:
                    cur[0] = (kind, idx)
                    x, y = (SPRITES[idx][1:] if kind == 3 else OVERLAYS[idx][1:])
                    eff = rnd.choice([-1, -1, 0x11])
                    g.call('Objects_drawObject', kind, idx, x, y, eff, 0xff, 0)
                steps.append(['frame', frame_no, [[k, i] for k, i in drawn]])
            trace.append([state(), [list(e) for e in log]])
        cases.append({'steps': steps, 'trace': trace})
    # SP_drawSprite / SP_drawSpriteEff RETURN for a zeroed cell word (blob
    # offset 0, no parts), run for real: the caller stores this back.
    sp_ret = []
    g2 = Guest()
    spr = g2.alloc(0x100); tbl = g2.alloc(0x644 * 2 + 0x100); blob = g2.alloc(0x40); imgs = g2.alloc(0x10); img0 = g2.alloc(0x100)
    g2.w32(spr + 0x1c, tbl); g2.w32(spr + 0x24, blob); g2.w32(imgs, img0)
    for maxframe in (-1, 0, 5):
        g2.stub('SP_getMaxFrame', lambda gg, m=maxframe: m & 0xffffffff)
        for f in (-1, 0, 1, 3, 5, 6, 0x7f):
            for d in (0, -1):
                a = g2.call('SP_drawSprite', spr, imgs, 0, d & 0xffffffff, f & 0xffffffff, 10, 10, 0x12)
                b = g2.call('SP_drawSpriteEff', spr, imgs, 0, d & 0xffffffff, f & 0xffffffff, 10, 10, 0x12, 0xffffffff, 0xffffffff)
                sp_ret.append([maxframe, f, d, s32(a), s32(b)])
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump({
            'generator': 'tools/rop-audit/rop3-objects-cpu.py',
            'binary': '.analysis/rop3/native/guest3.arm32',
            'sprites': SPRITES, 'overlays': OVERLAYS, 'tables': tab, 'cases': cases, 'spZeroWordReturn': sp_ret,
        }, f, separators=(',', ':'))
    print(f'wrote {len(cases)} cases -> {OUT}')


if __name__ == '__main__':
    main()
