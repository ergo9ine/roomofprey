#!/usr/bin/env python3
"""rop4-minigame-cpu.py - run pack 4's NATIVE MiniGame object (libroomofprey4.arm32: MiniGame::MiniGame_Initialize
@0xb26d0, MiniGame_checkTouchPoint @0xb1cf4, MiniGame_Process @0xb0818, MiniGame_Render @0xb1c40 and every body
routine behind them) under Unicorn, frame by frame, for all 11 game indices with random + boundary-targeted
touch / clock / switch / RNG inputs, and write the golden traces tests/rop4-parity-minigames.test.js replays
through src/game/rop4/minigame4/*.js.

    python3 tools/rop-audit/rop4-minigame-cpu.py [--out FILE] [--full FILE] [--frames N]

Per frame (GameImpl::update then draw): the _cVar touch latches and the scripted clock are written,
checkTouchPoint runs when a latch is set, then MiniGame_Process, then MiniGame_Render. Recorded per frame: the
CRC32 of the whole 0x358-byte object, and the CRC32 of the normalised leaf-call log (draw leaves, sounds,
UM_Rand arguments, sprite calls, verdict calls; see rop4_mini_guest.py). `--full` also keeps the raw object
snapshots and logs (for debugging a divergence).
"""
import argparse
import json
import os
import random
import sys
import zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_mini_guest import MiniGuest, GBM_ID, gbm_sizes, OBJ_SIZE, s32  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-minigames', 'vectors.json')

# touch-zone boundary offsets (from the instruction words of each checkTouchPoint arm) used to aim the taps
EDGES = {
    'block': ([0x20, -0x1f, -0x5e], [0x13, -0x2c, -0x6b]),
    'micro': ([-100, -70, 0x56, 0x56 + 0x1e], [-14, 16]),
    'lock': ([-0x44, -0x20, 0x20, 0x44, -0x72, -0x4b, 0x4d, 0x74], [0x27, 0x48, 0x50, 0x73]),
    'keypad': ([-0x45, 0x47, 0x1e, -0x13], [-0x15, 0x5d, 0x43, 0x26, 8]),
    'door': ([-0x2a, 0x1a, -0x50, -0x3c, 0x42, 0x56, 0xc, 0x1e], [7, 0x55, 0x34, 0x4b, 0x52, 0x61]),
    'synchro': ([-0x32, 0x57, 0x30, -3], [-0x20, 0x61, 0x3a, 0xd]),
}
PLAN = [(1.0, 0.0), (0.95, 0.0), (0.7, 0.05), (0.0, 0.0), (1.0, 0.05), (0.3, 0.3), (1.0, 0.0), (0.6, 0.0)]
FAMILY = {0: 'block', 1: 'block', 2: 'micro', 3: 'micro', 4: 'door', 5: 'synchro', 6: 'synchro', 7: 'keypad', 8: 'keypad', 9: 'keypad', 10: 'lock'}


def gd_sentinel():
    """A GameData minigame record with the no-best-time sentinel (0x15752618) at +0x30 (0x1870)."""
    b = bytearray(0x40)
    b[0x30:0x34] = (0x15752618).to_bytes(4, 'little')
    return bytes(b)


def crc(b):
    return zlib.crc32(bytes(b)) & 0xffffffff


def norm_log(log):
    return json.dumps([list(e) for e in log], separators=(',', ':'))


def pick_point(rng, fam, cx, cy):
    xs, ys = EDGES[fam]
    r = rng.random()
    if r < 0.45:
        return (cx + rng.choice(xs) + rng.choice([-1, 0, 1, 2]), cy + rng.choice(ys) + rng.choice([-1, 0, 1, 2]))
    if r < 0.85:
        return (cx + rng.randint(-140, 140), cy + rng.randint(-130, 150))
    return (rng.randint(-5, 400), rng.randint(-5, 240))


def gen_steps(rng, idx, frames, cx, cy, sc_noisy=True):
    fam = FAMILY[idx]
    steps = []
    for _ in range(frames):
        st = {'dt': rng.choice([0, 16, 25, 25, 25, 33, 40, 50, 100, 400, 1000] if sc_noisy else [16, 25, 25, 33, 40]), 'touch': None}
        r = rng.random()
        if r < 0.35:
            p = pick_point(rng, fam, cx, cy)
            st['touch'] = {'press': p, 'release': p if rng.random() < 0.85 else pick_point(rng, fam, cx, cy)}
        elif r < 0.40:
            p = pick_point(rng, fam, cx, cy)
            st['touch'] = {'press': p}
        elif r < 0.50:
            p = pick_point(rng, fam, cx, cy)
            q = pick_point(rng, fam, cx, cy)
            st['touch'] = {'press': p, 'drag': q, 'dragStart': p, 'dragFlag': 1, 'release': q if rng.random() < 0.6 else None}
        if rng.random() < 0.08:
            st['popup'] = [rng.choice([-1, -1, 0, 1]), rng.choice([-1, -1, 0, 1])]
        # the HUD back button (MiniGame::onReleasedComponent @0xafbb8: comp 0x13 gives the game up unless the menu gate [ev+0x7c4] > 0)
        if len(steps) >= 30 and rng.random() < 0.006:
            st['back'] = [rng.choice([0x13, 0x13, 0x13, 0x16, 0x12, 0, -0x7fed]), rng.choice([0, 0, 0, 1, 0x7f, 0x80, 0xff])]
        steps.append(st)
    return steps


def u8(snap, o):
    return snap[o]


def s8(v):
    return v - 256 if v >= 128 else v


def inside(rng, lo, hi):
    """A random integer in the half-open interval (lo, hi]."""
    return rng.randint(lo + 1, hi)


def cell_point(rng, cols, rows, col, row):
    return (inside(rng, *cols[col]), inside(rng, *rows[row]))


GOAL = {0: 1, 1: 4, 2: 7, 3: 2, 4: 5, 5: 8, 6: 3, 7: 6}


def block_solution(board, limit=12):
    """Shortest gap-move path (list of (a, b) taps) to the MoveTile goal, or None within `limit` moves."""
    from collections import deque
    start = tuple(board)
    seen = {start}
    q = deque([(start, [])])
    while q:
        b, path = q.popleft()
        if all(b[k] == v for k, v in GOAL.items()):
            return path
        if len(path) >= limit:
            continue
        gi = b.index(0)
        ga, gb = divmod(gi, 3)
        for da, db in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            a, bb = ga + da, gb + db
            if 0 <= a <= 2 and 0 <= bb <= 2:
                nb = list(b)
                nb[gi], nb[3 * a + bb] = nb[3 * a + bb], 0
                nb = tuple(nb)
                if nb not in seen:
                    seen.add(nb)
                    q.append((nb, path + [(a, bb)]))
    return None


def adaptive_touch(rng, idx, snap, sc, cx, cy):
    """A tap that plays the body on purpose (read off the object bytes): None when the body has nothing to do."""
    fam = FAMILY[idx]
    if fam == 'synchro':
        if s8(snap[0x48]) == 2:
            n = s8(snap[0x6c])
            if n >= s8(snap[0x6b]) and rng.random() >= sc['noise']:
                return None
            d = snap[0x4c + n] if 0 <= n < 30 else 1
            if d == 0xff or rng.random() < sc['noise']:
                d = rng.randint(1, 9)
            col, row = (d - 1) % 3, (d - 1) // 3
            cols = [(cx - 0x32, cx - 3), (cx - 3, cx + 0x30), (cx + 0x30, cx + 0x57)]
            rows = [(cy - 0x20, cy + 0xd), (cy + 0xd, cy + 0x3a), (cy + 0x3a, cy + 0x61)]
            p = cell_point(rng, cols, rows, col, row)
            return {'press': p, 'release': p}
        return None
    if fam == 'keypad':
        n = s8(snap[0x12a])
        ans = bytes(snap[0x101:0x101 + snap[0x100]])
        if s8(snap[0xff]) == 0:
            if n < len(ans) and rng.random() >= sc['noise']:
                ch = chr(ans[n]) if n >= 0 else '1'
                num = {'*': 10, '0': 11, '#': 12}.get(ch, int(ch) if ch.isdigit() else 1)
            else:
                num = rng.randint(1, 12)
        else:
            # multi-tap: type the letters of the answer (assumes no two consecutive letters on one key)
            groups = {2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ'}
            typed = snap[0x115:0x115 + 20]
            cur = typed[n] if 0 <= n < 20 else 0xff
            if cur == 0xff:
                t = 0
            elif n < len(ans) and cur == ans[n]:
                t = n + 1
            else:
                t = n
            if t >= len(ans):
                if rng.random() >= sc['noise']:
                    return None
                num = rng.randint(2, 9)
            elif rng.random() < sc['noise']:
                num = rng.randint(2, 9)
            else:
                num = next((k for k, v in groups.items() if chr(ans[t]) in v), 2)
        col, row = (num - 1) % 3, (num - 1) // 3
        cols = [(cx - 0x45, cx - 0x13), (cx - 0x13, cx + 0x1e), (cx + 0x1e, cx + 0x46)]
        rows = [(cy - 0x15, cy + 8), (cy + 8, cy + 0x26), (cy + 0x26, cy + 0x43), (cy + 0x43, cy + 0x5c)]
        p = cell_point(rng, cols, rows, col, row)
        return {'press': p, 'release': p}
    if fam == 'block':
        if s8(snap[0xe8]) != 1:
            return None
        ga, gb = s8(snap[0xf2]), s8(snap[0xf3])
        opts = [(ga + d, gb) for d in (-1, 1)] + [(ga, gb + d) for d in (-1, 1)]
        opts = [(a, b) for a, b in opts if 0 <= a <= 2 and 0 <= b <= 2]
        sol = block_solution(list(snap[0xe9:0xf2])) if rng.random() >= sc['noise'] else None
        a, b = sol[0] if sol else rng.choice(opts)
        xs = [(cx - 0x5e, cx - 0x1f), (cx - 0x1f, cx + 0x20), (cx + 0x20, cx + 0x5e)]
        ys = [(cy - 0x6b, cy - 0x2c), (cy - 0x2c, cy + 0x13), (cy + 0x13, cy + 0x5e)]
        p = (inside(rng, *xs[a]), inside(rng, *ys[b]))
        return {'press': p, 'release': p}
    if fam == 'door':
        w = s8(snap[0x131])
        t, o = s8(snap[0x138 + 2 * w]), s8(snap[0x139 + 2 * w])
        g_ = s8(snap[0x136])
        want = (s8(snap[0x13e + 2 * g_]), s8(snap[0x13f + 2 * g_])) if 0 <= g_ < 3 else (0, 0)
        zones = {'submit': ((cx - 0x2a, cx + 0x1a), (cy + 7, cy + 0x55)), 'prev': ((cx - 0x51, cx - 0x3c), (cy + 0x34, cy + 0x4b)),
                 'next': ((cx + 0x42, cx + 0x56), (cy + 0x34, cy + 0x4b)), 'flip': ((cx + 0xc, cx + 0x1e), (cy + 0x52, cy + 0x61))}
        if t == want[0] and o == want[1]:
            z = 'submit'
        elif t == want[0]:
            z = 'flip'
        else:
            z = 'next'
        if rng.random() < sc['noise']:
            z = rng.choice(list(zones))
        (x0, x1), (y0, y1) = zones[z]
        p = (inside(rng, x0, x1), inside(rng, y0, y1))
        return {'press': p, 'release': p}
    if fam == 'lock':
        if s8(snap[0x198]) != 1:
            return None
        gi = s8(snap[0x19f])
        cnt = snap[0x1a0]
        if not (0 <= gi < cnt):
            return None
        letter, d1, d2 = snap[0x1a1 + 3 * gi], s8(snap[0x1a2 + 3 * gi]), s8(snap[0x1a3 + 3 * gi])
        wheel = s8(snap[0x199])
        zones = {'up': ((cx - 0x44, cx - 0x20), (cy + 0x27, cy + 0x48)), 'down': ((cx + 0x20, cx + 0x44), (cy + 0x27, cy + 0x48)),
                 'L': ((cx - 0x72, cx - 0x4b), (cy + 0x50, cy + 0x73)), 'R': ((cx + 0x4d, cx + 0x74), (cy + 0x50, cy + 0x73))}
        if wheel != d2:
            z = 'up' if letter == 0x4c else 'down'
        else:
            z = 'L' if letter == 0x4c else 'R'
        if rng.random() < sc['noise']:
            z = rng.choice(list(zones))
        (x0, x1), (y0, y1) = zones[z]
        p = (inside(rng, x0, x1), inside(rng, y0, y1))
        return {'press': p, 'release': p}
    return None


def gen_pokes(rng, idx, sc, nframes):
    """[{'at': frame, 'off': offset, 'hex': bytes}]: rare-state injections (same bytes into the native object and the port)."""
    pokes = []
    at = rng.randint(3, 25)
    if idx in (0, 1) and rng.random() < 0.7:
        b = [1, 4, 7, 2, 5, 8, 3, 6, 0]
        # a solved board with 0..2 random gap moves undone
        gi = 8
        for _ in range(rng.randint(0, 2)):
            ga, gb = divmod(gi, 3)
            da, db = rng.choice([(-1, 0), (0, -1)])
            a, bb = ga + da, gb + db
            if 0 <= a <= 2 and 0 <= bb <= 2:
                b[gi], b[3 * a + bb] = b[3 * a + bb], 0
                gi = 3 * a + bb
        pokes.append({'at': at, 'off': 0xe9, 'hex': bytes(b).hex()})
        pokes.append({'at': at, 'off': 0xf2, 'hex': bytes([gi // 3, gi % 3]).hex()})
        pokes.append({'at': at, 'off': 0xf8, 'hex': bytes([rng.choice([0, 1, 1, 2, 3, 9, 10, 11, 25])]).hex()})
    if idx == 4 and rng.random() < 0.5:
        # DoorBlockProcess @0xafdc0 terminal / check states (+0x130): 2 check, 3 next, 4 flip, 5 win, 6 lose
        pokes.append({'at': at + 5, 'off': 0x130, 'hex': bytes([rng.choice([2, 2, 3, 4, 5, 6, 6])]).hex()})
    if idx == 4 and rng.random() < 0.5:
        pokes.append({'at': at, 'off': 0x136, 'hex': bytes([rng.choice([0, 1, 2, 3])]).hex()})
        pokes.append({'at': at, 'off': 0x131, 'hex': bytes([rng.choice([0, 1, 2, 0xff])]).hex()})
    if idx in (5, 6) and rng.random() < 0.8:
        n = rng.choice([3, 4, 5, 12])
        digits = []
        while len(digits) < 30:
            d = rng.randint(1, 9)
            if not digits or digits[-1] != d:
                digits.append(d)
        pokes.append({'at': at, 'off': 0x49, 'hex': bytes([rng.choice([2, 3, 4, 5, 9, 10, 11, 14, 15] + ([2, 2] if idx == 5 else [4, 4]))]).hex()})
        pokes.append({'at': at, 'off': 0x6b, 'hex': bytes([n]).hex()})
        pokes.append({'at': at, 'off': 0x4c, 'hex': bytes(digits).hex()})
    if idx == 10 and rng.random() < 0.4:
        # LockProcess @0xafc54 terminal states (+0x198): 2 win, 3 lose
        pokes.append({'at': at + 8, 'off': 0x198, 'hex': bytes([rng.choice([2, 3, 3])]).hex()})
    if idx == 10 and rng.random() < 0.8:
        pokes.append({'at': at, 'off': 0x19c, 'hex': bytes([rng.choice([0, 9, 10, 13, 14, 20, 33, 120])]).hex()})
        pokes.append({'at': at, 'off': 0x199, 'hex': bytes([rng.randint(0, 9)]).hex()})
        pokes.append({'at': at, 'off': 0x19e, 'hex': bytes([rng.randint(0, 1)]).hex()})
    return pokes


def run_scenario(g, sc, keep_full):
    g.take_log()
    g.clock = sc['clock0']
    g.switches = {int(k): v for k, v in sc['switches'].items()}
    g.w8(g.cG + 0xa, sc['inGame'])
    g.w32(g.cVar, sc['seed'])
    g.touch_clear()
    g.res_def.clear()
    g.wbytes(g.gd + 0x1840, bytes.fromhex(sc['gd']))
    g.popup_auto = 0xffffffff
    g.popup_touch = 0xffffffff
    mg = g.new_object()
    g.take_log()
    strp = 0
    if sc['str'] is not None:
        b = bytes.fromhex(sc['str'])
        strp = g.alloc(len(b) + 1)
        g.wbytes(strp, b + b'\0')
    g.call('MiniGame::MiniGame_Initialize(signed char, char*)', mg, sc['idx'], strp)
    frames = []
    snap = g.snapshot(mg)
    log = g.take_log()
    rec = {'h': crc(snap), 'l': crc(norm_log(log).encode()), 'n': len(log)}
    if keep_full:
        rec['snap'] = snap.hex()
        rec['log'] = [list(e) for e in log]
    frames.append(rec)
    verdict_at = None
    arng = random.Random(sc['seed'] ^ 0x5eed)
    cx, cy = ((400 - 0x28) // 2, 120) if sc['inGame'] else (200, 120)
    for i, st in enumerate(sc['steps']):
        if arng.random() < sc['smart']:
            at = adaptive_touch(arng, sc['idx'], g.snapshot(mg), sc, cx, cy)
            if at is not None:
                st['touch'] = at
        for pk in sc['pokes']:
            if pk['at'] == i:
                g.wbytes(mg + pk['off'], bytes.fromhex(pk['hex']))
        g.clock += st['dt']
        pa, pt = st.get('popup', (-1, -1))
        g.popup_auto, g.popup_touch = pa & 0xffffffff, pt & 0xffffffff
        g.touch_clear()
        if st.get('back'):
            g.w8(g.ev + 0x7c4, st['back'][1])
            g.call('MiniGame::onReleasedComponent(short, short)', mg, st['back'][0] & 0xffff, 0)
        t = st['touch']
        if t:
            g.touch_set(press=t.get('press'), release=t.get('release'), drag=t.get('drag'), drag_start=t.get('dragStart'), drag_flag=t.get('dragFlag', 0))
            g.call('MiniGame::MiniGame_checkTouchPoint()', mg)
        g.call('MiniGame::MiniGame_Process()', mg)
        g.call('MiniGame::MiniGame_Render(SDKGraphics*)', mg, g.gr)
        snap = g.snapshot(mg)
        log = g.take_log()
        rec = {'h': crc(snap), 'l': crc(norm_log(log).encode()), 'n': len(log)}
        if keep_full:
            rec['snap'] = snap.hex()
            rec['log'] = [list(e) for e in log]
        frames.append(rec)
        if verdict_at is None and any(e[0] == 'V' for e in log):
            verdict_at = i
        if verdict_at is not None and i >= verdict_at + 3:
            sc['steps'] = sc['steps'][:i + 1]
            break
    return frames


def build(frames_per, seeds_per, full):
    g = MiniGuest()
    rng = random.Random(0x4d494e49)
    scenarios = []
    needed_res = set()
    for idx in range(11):
        needed_res.add(GBM_ID[idx])
        for k in range(seeds_per):
            in_game = 1 if k % 4 != 2 else 0
            cx, cy = ((400 - 0x28) // 2, 120) if in_game else (200, 120)
            sc = {
                'idx': idx, 'seed': rng.getrandbits(32), 'clock0': rng.choice([0, 1000, 123456, 0x7ffffff0]),
                'inGame': in_game, 'switches': {}, 'str': None, 'smart': PLAN[k % len(PLAN)][0], 'noise': PLAN[k % len(PLAN)][1],
                'gd': rng.choice([bytes(0x40), bytes(rng.getrandbits(8) for _ in range(0x40)), gd_sentinel()]).hex(),
            }
            if idx == 7:
                sc['str'] = b'TWOTEN'.hex()
            elif idx == 8:
                sc['str'] = rng.choice([b'1234', b'4*7#', b'0000', b'9', b'12345678', b'8363']).hex()
            elif idx == 10:
                sc['str'] = rng.choice([b'R14L33R22', b'L10R05', b'R99', b'L01R02L03R04']).hex()
            elif idx == 9:
                sc['switches'] = rng.choice([{}, {'800': 1}, {'801': 1}, {'802': 1}, {'800': 1, '801': 1}])
            elif idx in (2, 3):
                sc['switches'] = rng.choice([{}, {'800': 1}, {'801': 1}, {'802': 1}, {'801': 1, '802': 1}])
            sc['steps'] = gen_steps(rng, idx, frames_per, cx, cy, sc_noisy=(k % 3 != 0))
            sc['pokes'] = gen_pokes(rng, idx, sc, frames_per)
            sc['frames'] = run_scenario(g, sc, full)
            scenarios.append(sc)
            print(f'idx {idx} seed#{k}: {len(sc["steps"])} frames', file=sys.stderr)
    gbm = {str(r): gbm_sizes(r) for r in sorted(needed_res)}
    return {'format': 'rop4-minigame-vectors-v1', 'gbm': gbm, 'scenarios': scenarios}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--full', default=None)
    ap.add_argument('--frames', type=int, default=400)
    ap.add_argument('--seeds', type=int, default=8)
    a = ap.parse_args()
    data = build(a.frames, a.seeds, a.full is not None)
    if a.full:
        with open(a.full, 'w') as _f:
            json.dump(data, _f)
        for sc in data['scenarios']:
            for f in sc['frames']:
                f.pop('snap', None)
                f.pop('log', None)
    with open(a.out, 'w') as _f:
        json.dump(data, _f, separators=(',', ':'))


if __name__ == '__main__':
    main()
