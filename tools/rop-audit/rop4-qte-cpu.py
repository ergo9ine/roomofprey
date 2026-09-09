#!/usr/bin/env python3
"""rop4-qte-cpu.py - run pack 4's NATIVE QTE object (libroomofprey4.arm32: QTE::QTE @0xc5788, QTE::init @0xc55cc,
Touch_Proc @0xc5154, keyPressed @0xc5068, proc @0xc5560 -> incFrm @0xc5238, draw @0xc4a7c and every helper behind them)
under Unicorn, frame by frame, for every prompt kind with scripted taps / keys / holds / mashes / timing presses, and write
the golden traces tests/rop4-parity-qte.test.js replays through src/game/rop4/qte4.js.

    python3 tools/rop-audit/rop4-qte-cpu.py [--out FILE] [--full FILE] [--frames N] [--seeds N]

Native frame (EventMgr::KeyPressed @0x847c8 when a key arrives; GameImpl::update: EventMgr::Touch_Proc @0x89124 ->
QTE::Touch_Proc, then EventMgr::Process @0x8acd8 -> QTE::proc; GameImpl::draw: EventMgr::PostRender @0x8a464 -> QTE::draw).
When proc returns anything but 0xff the prompt is over (TimerPause(1), FreeQTE, CheckAndDoEvent(-1, getProcEvtNum)) and no
further call reaches the object.  Recorded per frame: [crc32 of the 0x74-byte object, crc32 of the normalised leaf-call log,
log length, proc return, getProcEvtNum].  `--full` also keeps the raw object snapshots and logs (for debugging a divergence).
"""
import argparse
import json
import os
import random
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_qte_guest import QteGuest  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-qte', 'vectors.json')

NUMERAL_KEYS = [1 << (7 + n) for n in range(10)]   # key bits 0x80 .. 0x10000 = '0'..'9'
DIR_KEYS = {10: 8, 11: 2, 12: 4, 13: 1}            # required 10..13 = up / down / left / right
STRATEGIES = ['idle', 'tap', 'early', 'mash', 'hold', 'timing', 'keys', 'chaos']


def crc(b):
    return zlib.crc32(bytes(b)) & 0xffffffff


def norm_log(log):
    return json.dumps([list(e) for e in log], separators=(',', ':'))


def s8(v):
    return v - 256 if v >= 128 else v


def rect_point(rng, rect, mode=None):
    """A touch point: mostly inside the GameFrame rectangle, some on / around its edges."""
    x, y, w, h = rect
    r = rng.random() if mode is None else mode
    if r < 0.7:
        return (rng.randint(x, x + w), rng.randint(y, y + h))
    if r < 0.9:
        return (rng.choice([x - 2, x - 1, x, x + 1, x + w - 1, x + w, x + w + 1, x + w + 2]),
                rng.choice([y - 2, y - 1, y, y + 1, y + h - 1, y + h, y + h + 1, y + h + 2]))
    return (rng.randint(-5, 420), rng.randint(-5, 260))


def plan_step(rng, sc, snap, i, state):
    """The events of frame `i` read off the object bytes: {'key', 'touch'} (either may be None)."""
    strat = sc['strategy']
    phase = s8(snap[0x5d])
    kind = s8(snap[0x54])
    rect = sc['rect']
    key = None
    touch = None

    def tap(mode=None, release=True):
        p = rect_point(rng, rect, mode)
        t = {'press': p}
        if release:
            t['release'] = p if rng.random() < 0.8 else rect_point(rng, rect, mode)
        return t

    if strat == 'idle':
        pass
    elif strat == 'tap':
        if phase == 1 and rng.random() < 0.12:
            touch = tap(0.0 if rng.random() < 0.9 else None)
        elif rng.random() < 0.01:
            touch = tap()
    elif strat == 'early':
        if phase == 0 and rng.random() < 0.3:
            touch = tap(0.0)
        elif rng.random() < 0.02:
            touch = tap()
    elif strat == 'mash':
        if rng.random() < state.setdefault('mashp', rng.choice([0.15, 0.35, 0.7, 1.0])):
            touch = tap(0.0 if rng.random() < 0.9 else None, release=rng.random() < 0.5)
    elif strat == 'hold':
        if state.get('holding'):
            state['left'] -= 1
            if state['left'] <= 0:
                state['holding'] = False
                touch = {'release': rect_point(rng, rect, 0.0 if rng.random() < 0.9 else None)}
            elif rng.random() < 0.05:
                touch = {'press': rect_point(rng, rect, 0.0)}   # a second finger down while holding
        elif rng.random() < 0.08:
            touch = {'press': rect_point(rng, rect, 0.0 if rng.random() < 0.9 else None)}
            state['holding'] = True
            state['left'] = rng.randint(1, 80)
    elif strat == 'timing':
        target = state.setdefault('target', sc.get('target', rng.choice([13, 14, 15, 16, 20, 24, 25, 26, rng.randint(0, 40)])))
        if s8(snap[0x66]) == target and rng.random() < 0.9:
            touch = tap(0.0)
        elif rng.random() < 0.01:
            touch = tap()
    elif strat == 'keys':
        if rng.random() < 0.2:
            req = s8(snap[0x5a])
            r = rng.random()
            if r < 0.5:
                key = NUMERAL_KEYS[req] if 0 <= req <= 9 else DIR_KEYS.get(req, 0x10)
            elif r < 0.8:
                key = rng.choice(NUMERAL_KEYS + list(DIR_KEYS.values()) + [0x10, 0x40000, 0x20000])
            else:
                key = rng.choice([0, 1, 2, 3, 5, 0x20, 0x40, 0x80000, 0x100000, 0xffffffff, 0x7fffffff, rng.getrandbits(20)])
            if rng.random() < 0.3:
                touch = tap(0.0)
    else:  # chaos
        r = rng.random()
        if r < 0.15:
            touch = tap(None, release=rng.random() < 0.6)
        elif r < 0.22:
            touch = {'release': rect_point(rng, rect)}
        elif r < 0.27:
            key = rng.choice(NUMERAL_KEYS + list(DIR_KEYS.values()) + [0x10, 0x40000, 0, 1, 0x7fffffff])
    return key, touch


def run_scenario(g, sc, keep_full):
    g.take_log()
    g.touch_clear()
    g.res_def.clear()
    g.w32(g.cVar, sc['seed'])
    g.set_frame_rect(*sc['rect'])
    g.set_timer_paused(0)
    q = g.new_qte(*sc['cam'])
    g.take_log()
    g.call('QTE::init(signed char, signed char, signed char, signed char, signed char, signed char)',
           q, sc['a'] & 0xffffffff, sc['b'] & 0xffffffff, sc['kind'] & 0xffffffff, sc['x'] & 0xffffffff, sc['da'] & 0xffffffff, sc['db'] & 0xffffffff)
    frames = []

    def record(snap, log, ret=None, ev=None):
        if any(e[0] == 'O' for e in log):
            sc['_oob'] = True
        rec = [crc(snap), crc(norm_log(log).encode()), len(log), ret, ev]
        if keep_full:
            rec.append({'snap': snap.hex(), 'log': [list(e) for e in log]})
        frames.append(rec)

    # frame 0: the draw of the frame the prompt was created in
    g.call('QTE::draw(SDKGraphics*)', q, g.gr)
    record(g.qte_snapshot(q), g.take_log())
    rng = random.Random(sc['seed'] ^ 0x51e7)
    state = {}
    steps = []
    for i in range(sc['frames']):
        snap = g.qte_snapshot(q)
        key, touch = plan_step(rng, sc, snap, i, state)
        gd = sc['gd'][i] if i < len(sc['gd']) else 0
        steps.append({'key': key, 'touch': touch, 'gd': gd})
        for pk in sc['pokes']:
            if pk['at'] == i:
                g.wbytes(q + pk['off'], bytes.fromhex(pk['hex']))
        g.set_timer_paused(gd)
        g.touch_clear()
        if key is not None:
            g.call('QTE::keyPressed(int)', q, key)
        if touch:
            g.touch_set(press=touch.get('press'), release=touch.get('release'))
        g.call('QTE::Touch_Proc()', q)
        ret = s8(g.call('QTE::proc()', q) & 0xff)
        if ret != -1:
            ev = s8(g.call('QTE::getProcEvtNum()', q) & 0xff)
            record(g.qte_snapshot(q), g.take_log(), ret, ev)
            break
        g.call('QTE::draw(SDKGraphics*)', q, g.gr)
        record(g.qte_snapshot(q), g.take_log(), ret, None)
    sc['steps'] = steps
    return frames


def make_scenarios(seeds, max_frames):
    scs = []
    k = 0
    kinds = [0, 1, 2, 3, 4, 5, 6, 7]
    odd = [8, -1, 9, 127, -128]
    for si, strat in enumerate(STRATEGIES):
        for kind in kinds + odd:
            n = (seeds * 3 if strat == 'keys' else seeds) if kind in kinds else 1
            for rep in range(n):
                rng = random.Random(0x4757 + 131 * k + 17 * rep)
                k += 1
                camx = rng.choice([0, 0, 0, 20, -10, 100])
                camy = rng.choice([0, 0, 0, 8, -6, 30])
                camw = rng.choice([360, 360, 360, 300, 200, 90])
                camh = rng.choice([240, 240, 240, 200, 120, 77])
                rect = rng.choice([(0, 0, 360, 240), (0, 0, 360, 240), (0, 0, 360, 240), (0, 0, 320, 200), (10, 12, 300, 180)])
                x = rng.choice([0, 0, 1, 1, 2, 2, 3, 4, 6, 9, -1, -3, 20, 127])
                if strat == 'idle' and rep == 0 and kind in kinds:
                    x = 0
                gd = [1 if rng.random() < 0.2 else 0 for _ in range(max_frames)] if rng.random() < 0.3 else []
                sc = {
                    'strategy': strat, 'kind': kind,
                    'a': rng.choice([50, 50, 25, 75, 0, 100, -20, 127, -128, rng.randint(-128, 127)]),
                    'b': rng.choice([50, 40, 60, 0, 100, -20, 127, -128, rng.randint(-128, 127)]),
                    'x': x, 'da': rng.randint(0, 40), 'db': rng.randint(0, 40),
                    'cam': (camx, camy, camw, camh), 'rect': rect,
                    'seed': rng.getrandbits(32), 'frames': max_frames, 'gd': gd,
                }
                scs.append(sc)
    # the timing prompt's verdict window ([+0x6b] in 15..24 @0xc53e4): a press at every frame around both edges
    for kind in (3, 7):
        for t in range(12, 28):
            for x in (0, 2):
                rng = random.Random(0x7131 + 977 * kind + 31 * t + x)
                scs.append({
                    'strategy': 'timing', 'kind': kind, 'a': 50, 'b': 40, 'x': x, 'da': rng.randint(0, 40), 'db': rng.randint(0, 40),
                    'cam': (0, 0, 360, 240), 'rect': (0, 0, 360, 240), 'seed': rng.getrandbits(32), 'frames': max_frames, 'gd': [],
                    'target': t,
                })
    # the keyboard branches ([+0x72] == 0 is never stored after QTE::init @0xc562c: poked in to run the dead arms too)
    for kind in range(8):
        for strat in ('keys', 'tap', 'mash', 'hold', 'timing', 'chaos'):
            for rep in range(2):
                rng = random.Random(0x6b65 + 61 * kind + 7 * rep + len(strat))
                scs.append({
                    'strategy': strat, 'kind': kind, 'a': 50, 'b': 40, 'x': rng.choice([0, 1, 2]), 'da': rng.randint(0, 40), 'db': rng.randint(0, 40),
                    'cam': (0, 0, 360, 240), 'rect': (0, 0, 360, 240), 'seed': rng.getrandbits(32), 'frames': max_frames, 'gd': [],
                    'pokes': [{'at': rng.randint(0, 6), 'off': 0x72, 'hex': '00'}],
                })
    for sc in scs:
        sc.setdefault('pokes', [])
    return scs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--full', default=None)
    ap.add_argument('--frames', type=int, default=900)
    ap.add_argument('--seeds', type=int, default=3)
    a = ap.parse_args()
    g = QteGuest()
    scs = make_scenarios(a.seeds, a.frames)
    out = []
    full = []
    verdicts = {}
    oob_runs = 0
    for sc in scs:
        g.oob = 0
        frames = run_scenario(g, sc, a.full is not None)
        if sc.pop('_oob', False):
            # an out-of-table SP_GetMaxFrame read (action -1 while a mash press lands in the result phase): the bytes read are
            # not part of the port, so the trace must not depend on them
            oob_runs += 1
            for v in (1, 9, 0x7f, 0xf0):
                g.oob = v
                again = run_scenario(g, dict(sc), False)
                sc.pop('_oob', None)
                if [f[:5] for f in again] != [f[:5] for f in frames]:
                    raise SystemExit(f'scenario {sc["strategy"]}/kind {sc["kind"]}: the trace depends on an out-of-table SP_GetMaxFrame read ({v})')
        last = frames[-1]
        done = last[3] is not None
        if done:
            key = (sc['kind'] if 0 <= sc['kind'] <= 7 else 'odd', last[3], last[4] == sc['da'])
            verdicts[key] = verdicts.get(key, 0) + 1
        rec = {k: (list(v) if isinstance(v, tuple) else v) for k, v in sc.items()}
        rec['frames'] = [f[:5] for f in frames]
        out.append(rec)
        if a.full is not None:
            full.append({'sc': rec, 'frames': frames})
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, 'w') as f:
        json.dump({'scenarios': out}, f, separators=(',', ':'))
    if a.full is not None:
        with open(a.full, 'w') as f:
            json.dump(full, f)
    kinds = {}
    for r in out:
        k = r['kind']
        res = r['frames'][-1][3]
        kinds.setdefault(k, {}).setdefault(res, 0)
        kinds[k][res] += 1
    print(f'{len(out)} scenarios, {sum(len(r["frames"]) for r in out)} frames -> {a.out} ({oob_runs} with an out-of-table sprite read, trace independent of it)')
    for k in sorted(kinds):
        print(f'  kind {k:>4}: results {dict(sorted(kinds[k].items(), key=lambda kv: str(kv[0])))}')


if __name__ == '__main__':
    main()
