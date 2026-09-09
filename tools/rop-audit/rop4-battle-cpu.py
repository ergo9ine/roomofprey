#!/usr/bin/env python3
"""rop4-battle-cpu.py - run pack 4's NATIVE EventMgr battle lane (libroomofprey4.arm32) under Unicorn, step by step, and
write the golden traces tests/rop4-parity-battle.test.js replays through src/game/rop4/battle4.js.

    python3 tools/rop-audit/rop4-battle-cpu.py [--out FILE] [--full FILE] [--scenarios N] [--seed S]

Natively executed (nothing re-implemented): EventMgr::EventMgr + InitValue (the scene-start state), BattleStart @0x83320,
BattleEnd @0x898ac, ReleaseBattle @0x80c88, ReleaseAllFaceData @0x80bc8, ReleaseFace @0x80b80, LoadFace @0x82e10,
CalcBattleParam @0x89b44, SetBattleGaugeMot @0x7ec98, InitBattleTextBox @0x81d2c, SetTextBox_BattleTwo @0x89bd4, the
per-frame EventMgr::PostRender @0x8a464 (battle arm @0x8a690: DrawBattle @0x89604, DrawBattleFace @0x811ac, DrawBattleGauge
@0x7f318, DrawBattleNameTag @0x7f200, DrawBattleComponent @0x7f28c), the PreRender back (DrawBattleBack @0x802c4) and
UI_OnSpriteEndFrame @0x8992c. Leaf calls (sprite draws, alpha fills, UI components, sounds, script hooks) are recorded
(rop4_battle_guest.py). After every step the whole battle window of the EventMgr object and the normalised leaf-call log
are hashed.
"""
import argparse
import json
import os
import random
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_battle_guest import BattleGuest, s8, s16, s32  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-battle', 'vectors.json')


def crc(b):
    return zlib.crc32(bytes(b)) & 0xffffffff


def norm_log(log):
    return json.dumps([list(e) for e in log], separators=(',', ':'))


FN = {
    'start': 'EventMgr::BattleStart(signed char, signed char, signed char, signed char, signed char)',
    'end': 'EventMgr::BattleEnd(signed char)',
    'calc': 'EventMgr::CalcBattleParam(signed char)',
    'two': 'EventMgr::SetTextBox_BattleTwo(signed char, signed char, signed char, signed char, signed char, unsigned char, signed char)',
    'gmot': 'EventMgr::SetBattleGaugeMot()',
    'inittb': 'EventMgr::InitBattleTextBox()',
    'rel': 'EventMgr::ReleaseBattle()',
    'frame': 'EventMgr::PostRender(SDKGraphics*)',
    'back': 'EventMgr::DrawBattleBack(SDKGraphics*)',
    'check': 'EventMgr::LoadEyePlay(signed char)',
    'sprend': 'EventMgr::UI_OnSpriteEndFrame(short, short)',
}


COMPS = (0, 1, 2, 3, 4, 5, 6, 0xf, 0x10)


def run_step(g, st, view, maxf):
    comps = {str(c): (st['comps'] >> i) & 1 for i, c in enumerate(COMPS)}
    g.set_env(view, st['cv'], st['scene'], comps, st['sel'], st['efont'], maxf)
    for off, hx in st.get('pokes', []):
        if off >= 0x10000:
            g.wbytes(g.gd + off - 0x10000, bytes.fromhex(hx))
        else:
            g.wbytes(g.em + off, bytes.fromhex(hx))
    g.log.clear()
    k = st['k']
    em = g.em
    a = st.get('a', [])
    if k == 'start':
        r = g.call(FN[k], em, *a)
    elif k == 'two':
        r = g.call(FN[k], em, *a)
    elif k in ('end', 'calc', 'check'):
        r = g.call(FN[k], em, *a)
    elif k in ('gmot', 'inittb', 'rel'):
        r = g.call(FN[k], em)
    elif k in ('frame', 'back'):
        r = g.call(FN[k], em, g.gr)
    elif k == 'sprend':
        r = g.call(FN[k], em, *a)
    else:
        raise ValueError(k)
    return r & 0xffffffff


def rnd_view(rng):
    w = rng.choice([360, 360, 360, 320, 300, 200])
    h = 240
    x = 0 if w == 360 else (360 - w) // 2
    return [x, 0, w, h, rng.choice([0, 20, 40, x, 0]), rng.choice([0, 100, 180, w, 320, 360, 54])]


def rnd_sel(rng):
    return [rng.choice([0xff, 0xff, 0xff, 1]), rng.choice([-1, -1, 0, 5, 12]), rng.choice([0, 0, 1, 2, 3, 4])]


def rnd_env(rng, base=None):
    comps = rng.getrandbits(len(COMPS))
    maxf = {}
    for act in range(0, 36):
        maxf['%d,0' % act] = rng.choice([0, 1, 2, 3, 5, 8])
    e = {
        'view': rnd_view(rng), 'cv': rng.choice([0, 1, 2, 3, 7, 8, 100, 101, 0x7fffffff, 0xffffffff, rng.randint(0, 5000)]),
        'scene': rng.choice([2, 2, 2, 1, 0, 3]), 'comps': comps, 'sel': rnd_sel(rng), 'efont': rng.choice([0, 1, 1, 2, 0xff]),
        'maxf': maxf,
    }
    if base is not None:
        e['view'] = base['view']
        e['maxf'] = base['maxf']
        if rng.random() < 0.8:
            e['scene'] = base['scene']
            e['sel'] = base['sel']
            e['efont'] = base['efont']
    return e


def cell(off, width, value):
    return [off, int(value & ((1 << (8 * width)) - 1)).to_bytes(width, 'little').hex()]


def rnd_pokes(rng, idx_pool=None):
    p = []
    n = rng.randint(0, 6)
    for _ in range(n):
        r = rng.random()
        if r < 0.10:
            p.append(cell(0x31b, 1, rng.choice([0, 1, 2, 3, 4, 5, 10, 0x80, 0xff, rng.randint(0, 255)])))
        elif r < 0.18:
            p.append(cell(0x31d, 1, rng.choice([0, 1, 2, 3])))
        elif r < 0.26:
            p.append(cell(0x31f, 1, rng.choice([0, 1, 0xff])))
        elif r < 0.34:
            p.append(cell(0x320, 1, rng.choice([0, 1, 2, 3, 4, 5, 0xff, 7])))
        elif r < 0.40:
            p.append(cell(0x319, 1, rng.choice([0, 1])))
        elif r < 0.46:
            p.append(cell(0x31a, 1, rng.choice([0, 1])))
        elif r < 0.56:
            p.append(cell(rng.choice([0x3be, 0x3a8]), 2, rng.choice([0, 1, -1, 4, 5, -4, -5, 6, -6, 3, rng.randint(-9, 9), 0x7fff, 0x8000])))
        elif r < 0.64:
            p.append(cell(rng.choice([0x3b8, 0x3a2]), 2, rng.choice([0, 1, 2, 3, -1, 5])))
        elif r < 0.70:
            p.append(cell(rng.choice([0x3a6, 0x3bc]), 2, rng.choice([0, 1, 2, 3, 4, 0xffff])))
        elif r < 0.76:
            p.append(cell(0x34c, 4, rng.choice([0, 1, 5, -1])))
            p.append(cell(0x350, 4, rng.choice([0, 1, 5, 10])))
        elif r < 0.82:
            p.append(cell(0x32a, 2, rng.choice([0xffff, 0, 5, 0x8000, 0x7fff])))
        elif r < 0.88:
            p.append(cell(0xc8, 2, rng.choice([0x19, 0x3a, 0x37, 0x38, 0x39, 0x3b, 0, 0xffff, 0x3e, 0x40, 0x45])))
        elif r < 0.92:
            p.append(cell(0x394, 4, rng.randint(0, 400)))
        elif r < 0.96:
            p.append(cell(0x3c8 + 0x48 * 0 + 0x40, 1, rng.randint(0, 255)))
        elif r < 0.98:
            p.append(cell(0x31e, 1, rng.choice([0, 1, 8, 0xff])))
        else:
            p.append(cell(rng.choice([0xf7, 0x138, 0x140]), 1, rng.choice([0, 1, 2, 5, 0xff])))
    return p


def neutral_pokes(rng):
    """The cells PostRender's non-battle arms read, neutral (the lane never raises them)."""
    return [cell(0xbb, 1, 1), cell(0x141, 1, 0xff), cell(0x1d8, 1, 0xff), cell(0x751, 1, 0), cell(0xba, 1, 0),
            cell(0xf7, 1, 0), cell(0x7c5, 1, rng.choice([0, 0, 0, 0, 1])), cell(0x18c, 1, 0xff), cell(0x2ce, 1, 0xff),
            cell(0x75c, 1, 0), cell(0x774, 1, 0), cell(0x769, 1, 0), cell(0x790, 1, 0)]


def gen_scenario(rng, g):
    kind = rng.choice(['flow', 'flow', 'fuzz', 'fuzz', 'flow2', 'face', 'face'])
    steps = []
    base = rnd_env(rng)
    arg_a = rng.choice([0, 8, 8, -1, 1, 2, 3, 4, 5, 6, 7])
    arg_c = rng.choice([0, 1, 8, 2, 3, -1, 4])
    start = {'k': 'start', 'a': [arg_a, rng.choice([4, 6, 8, 0, 1, 2, 3, 5, 7, 9, -1, -2, -3]), arg_c,
                                 rng.choice([1, 8, 0, 2, 3, 4, 5, 6, 7, 9, -1, -2, -3]), rng.choice([4, 5, 8, 0, 3, 10, 12, -1, -3])],
             'pokes': [] if rng.random() < 0.7 else rnd_pokes(rng)}
    start.update(rnd_env(rng, base))
    steps.append(start)
    nframes = rng.randint(6, 40) if kind != 'fuzz' else rng.randint(10, 60)
    for i in range(nframes):
        r = rng.random()
        env = rnd_env(rng, base)
        if kind == 'flow' or kind == 'flow2':
            # frames dominate; script ops sprinkled in
            if r < 0.70:
                step = {'k': 'frame', 'pokes': neutral_pokes(rng) if i % 7 == 0 or i == 0 else []}
            elif r < 0.78:
                step = {'k': 'two', 'a': [rng.choice([0, 1]), rng.choice([0, 1, 2, 3, 8]), rng.choice([0, 2, 4, 6, 8, 9]),
                                          rng.choice([0, 2, 4, 8, 10]), rng.choice([0, 1, 2]), rng.randint(0, 255),
                                          rng.choice([0, 1, 2, 3, 5, 6, 8, 10, -3, -2, -1, 4, 9])],
                        'pokes': []}
            elif r < 0.82:
                step = {'k': 'check', 'a': [rng.choice([0, 1, 2, 3, 8, 4, 5, 6, 7, 9, -1, -2, 127])], 'pokes': []}
            elif r < 0.84:
                step = {'k': 'calc', 'a': [rng.choice([0, 1, 2, 3, 5, 6, 8, 10, -3, -2, -1, 4, 9, 127, -128])], 'pokes': []}
            elif r < 0.88:
                step = {'k': 'sprend', 'a': [rng.choice([3, 3, 5, 0]), rng.choice([0xb, 0xb, 1, 0, 2])], 'pokes': []}
            elif r < 0.91:
                step = {'k': 'back', 'pokes': []}
            elif r < 0.94:
                step = {'k': 'gmot', 'pokes': []}
            elif r < 0.96:
                step = {'k': 'inittb', 'pokes': []}
            elif r < 0.98:
                step = {'k': 'end', 'a': [rng.choice([1, 4, 5, 9, 10, 35, 0x14, -1, 127, -128])], 'pokes': []}
            else:
                step = {'k': 'rel', 'pokes': []}
        elif kind == 'face':
            # DrawBattleFace / PostRender arms: the face-offset cells around their turning points, the 0x31f == 1 arm
            pk = neutral_pokes(rng) + [cell(0x31f, 1, rng.choice([0, 1, 1, 1])), cell(0x31b, 1, rng.choice([3, 3, 3, 1, 2, 4, 0, 10])),
                                       cell(0x31d, 1, rng.choice([0, 1, 2])), cell(0x320, 1, rng.choice([2, 3, 3, 4, 1, 0, 5])),
                                       cell(0x3be, 2, rng.choice([-6, -5, -4, -3, 0, 3, 4, 5, 6, 0x7fff])),
                                       cell(0x3a8, 2, rng.choice([-6, -5, -4, -3, 0, 3, 4, 5, 6, 0x7fff])),
                                       cell(0x3bc, 2, rng.choice([1, 3, 3, 4, 0xffff, 0])), cell(0x3a6, 2, rng.choice([1, 0, 2, 4])),
                                       cell(0x3b8, 2, rng.choice([0, 1, 2, 3])), cell(0x3a2, 2, rng.choice([0, 1, 2, 3])),
                                       cell(0x319, 1, rng.choice([0, 1, 1])), cell(0x318, 1, 1)]
            if rng.random() < 0.5:
                pk = [x for x in pk if x[0] not in (0x3be, 0x3a8, 0x3bc)]
            step = {'k': 'frame', 'pokes': pk}
        else:
            if r < 0.78:
                step = {'k': 'frame', 'pokes': neutral_pokes(rng) + rnd_pokes(rng)}
            elif r < 0.84:
                step = {'k': 'back', 'pokes': rnd_pokes(rng)}
            elif r < 0.90:
                step = {'k': 'start', 'a': [rng.choice([0, 8, -1, 3]), rng.choice([4, 6, 8, 1, -1]), rng.choice([0, 1, 8, 5]),
                                            rng.choice([1, 8, 2, -3]), rng.choice([4, 5, 8, 12])], 'pokes': []}
            else:
                step = {'k': 'two', 'a': [rng.choice([0, 1]), rng.choice([0, 1, 2, 3, 8]), rng.choice([0, 2, 4, 6, 8, 9]),
                                          rng.choice([0, 2, 4, 8, 10]), rng.choice([0, 1, 2]), rng.randint(0, 255),
                                          rng.choice([0, 1, 2, 3, 5, 6, 8, 10, -3, -2, -1, 4, 9])],
                        'pokes': rnd_pokes(rng)}
        step.update(env)
        if step['k'] == 'frame' and not step['pokes']:
            step['pokes'] = []
        # every frame needs the PostRender guards open at least once
        if step['k'] == 'frame' and i == 0:
            step['pokes'] = neutral_pokes(rng) + step['pokes']
        steps.append(step)
    # make sure the PostRender guard cells are open from the start of the scenario
    steps[0]['pokes'] = steps[0]['pokes'] + neutral_pokes(rng)
    return steps


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--full', default=None)
    ap.add_argument('--scenarios', type=int, default=160)
    ap.add_argument('--seed', type=int, default=0x4a5b)
    args = ap.parse_args()
    rng = random.Random(args.seed)
    g = BattleGuest()
    res = {'format': 'roomofprey4-battle-vectors-v1', 'seed': args.seed, 'scenarios': []}
    full = {'scenarios': []}
    for si in range(args.scenarios):
        g.boot_em()
        boot = bytearray(g.rbytes(g.em, 0x1000))
        boot[0:0x40] = bytes(0x40)          # the vtable / sub-object pointer cells are host addresses
        if 'boot' not in res:
            res['boot'] = bytes(boot).hex()
        assert res['boot'] == bytes(boot).hex()
        steps = gen_scenario(rng, g)
        view = steps[0].pop('view')
        maxf = steps[0].pop('maxf')
        for st in steps[1:]:
            st.pop('view')
            st.pop('maxf')
        recs = []
        frecs = []
        # the oracle pokes the gd gauge cell too (param cell 0) through the start step; fresh game data per scenario
        g.wbytes(g.gd, bytes(0x2000))
        for st in steps:
            try:
                ret = run_step(g, st, view, maxf)
            except Exception as exc:  # noqa: BLE001
                from unicorn import arm_const as _A
                pc = g.uc.reg_read(_A.UC_ARM_REG_PC)
                print('FAIL scenario', si, 'step', st['k'], st.get('a'), 'pc', hex(pc), g.byaddr.get(pc), 'lr', hex(g.uc.reg_read(_A.UC_ARM_REG_LR)), exc, file=sys.stderr)
                print([list(e) for e in g.log][-5:], file=sys.stderr)
                raise
            snap = g.snapshot()
            log = g.take_log()
            recs.append([crc(snap), crc(norm_log(log).encode()), len(log), ret if st['k'] in ('calc', 'two') else None])
            frecs.append({'snap': snap.hex(), 'log': [list(e) for e in log]})
        res['scenarios'].append({'view': view, 'maxf': maxf, 'steps': steps, 'recs': recs})
        full['scenarios'].append(frecs)
    with open(args.out, 'w') as f:
        json.dump(res, f, separators=(',', ':'))
    if args.full:
        with open(args.full, 'w') as f:
            json.dump(full, f, separators=(',', ':'))
    print('wrote', args.out, len(res['scenarios']), 'scenarios', sum(len(s['steps']) for s in res['scenarios']), 'steps')


if __name__ == '__main__':
    main()
