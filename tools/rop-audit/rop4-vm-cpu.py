#!/usr/bin/env python3
"""rop4-vm-cpu.py - run the REAL pack-4 EventMgr/Interpreter/GameData/Camera under unicorn
and write the golden vectors tests/rop4-parity-vm.test.js replays through the port.

    node tools/rop-audit/rop4-vm-cases.mjs /tmp/rop4-vm-cases
    python3 tools/rop-audit/rop4-vm-cpu.py /tmp/rop4-vm-cases tests/fixtures/rop4-parity-vm [what ...]

`what` is any of: ops extra curs camx conds condfuzz condalias events skips cams banks chains  (default: all).

What runs natively (guest = .analysis/rop4/native/libroomofprey4.arm32, host =
rop4vm_host.py: every VM routine is the guest's own code, only the
platform/presentation layer is stubbed by symbol, see that file):

  ops       EventMgr::onFunction @0x8add8 once per unique corpus instruction
            (9,969 of them) from FOUR pre-states (the fresh new-game state and
            three seeded random fillings of every banked GameData lane / the
            item bag / the cursor type) x skip flag {0, 1}: the return value
            (0 = yield, 1 = continue), the token cursor after the call (= the
            operand width) and the byte diff of the GameData lanes / the Item
            bag / the cursor type;
  conds     Interpreter::DoEvent @0xa0010 (doEvent @0x9fc94 + the real
            EventMgr::onCondition @0x8ba6c) for every condition chunk of the
            311 banks under the case list's seeded game states (6 per bank, 8
            on the two banks whose cond 3 reads the ending bank): the queued
            function ids and the edge-map bytes (+0xeb..0xee);
  condfuzz  EventMgr::onCondition itself: every code 0..18 x random operands x
            60 random game states: the result, the edge map and the token cursor;
  condalias cond 3 ids 1296..1391 past the event bank (event tail byte + ending
            bank) under 9 writer-built ending states;
  events    CheckAndDoEvent @0x88eb8 then per frame EventMgr::Process @0x8acd8 +
            EventMgr::TickEvent @0x8935c (TickMovie / MovieSkip /
            Interpreter::tick inside) for the function-chunk prefixes of the
            whole corpus with the REAL bank strings: the frame of every
            onFunction call and the frame the event ends;
  skips     a yielding op followed by the skip flag set: the TickMovie /
            MovieSkip @0x86758 release sequence;
  cams      the Camera::ProcCamera machine under every camera/cursor-effect op:
            (state, IsEffOn, count, IsCursorMoving) per frame + the end frame
            (with the real room geometry and event-object positions);
  banks     the scene blob as the real Interpreter::open parses it (counts + SHA-1 per bank);
  chains    hand-built scenarios of the event dispatch (op35 goto, the skip flag
            across InitNewTemp, the onFunction DEFAULT arm for bytes 0x79..0xfe);
  extra     the 19 opcodes no shipped chunk carries, on synthetic operand sets (same row
            format as ops): return class / width / lane diff;
  curs      the scripted cursor ops 9..12 (SetMovePos -> MoveDirectX/Y, SetNextMove) over 8
            scenes x operand sets x 5 skip timings: per frame cursor, busy byte, camera
            effOn / scroll (TickMovie hold arm @0x87120 -> ProcEvtCursor, MovieSkip @0x869ac);
  camx      the camera ops 8 / 84 / 87 (no corpus site) through the same ProcCamera timelines
            as `cams`.
"""
import json
import os
import random
import struct
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4vm_host import VMHost, EventRun, build_blob, s16  # noqa: E402

ON_FUNCTION = 'EventMgr::onFunction(short, Interpreter::Token*)'
ON_CONDITION = 'EventMgr::onCondition(short, Interpreter::Token*)'

# GameData lanes the port banks: (name, gd offset, byte length)
LANES = [('hero', 0, 1), ('char', 2, 3), ('passc', 5, 3), ('charm', 0x50, 3), ('event', 0x5d, 163),
         ('end', 0x100, 11), ('kw', 0x10b, 50), ('prof', 0x2ce, 23), ('param', 0x2fa, 15),
         ('select', 0x309, 100), ('situ', 0x36e, 8), ('situb', 0x376, 23), ('mission', 0x167a, 4),
         ('pass16', 0x16b8, 330), ('useitem', 0x1852, 2), ('ctx', 0x1855, 1), ('menu', 0x1878, 3),
         ('tlsel', 0x187c, 2), ('menub', 0x187b, 1), ('saveb', 0x187e, 1)]
ITEM_CELLS = 0x2e  # Item bag: 16 x s16 at item+0x2e
BANK_IDS = []      # filled by main() from the case lists


def scene_of(bank):
    return bank if bank < 172 else bank - 172


def in_lane(off):
    return any(o <= off < o + n for _, o, n in LANES)


def restore_all(h, snap):
    for key, addr in (('em', h.em), ('gd', h.gd), ('cam', h.cam), ('cur', h.cur), ('item', h.item), ('G', h.G), ('B', h.B)):
        h.wb(addr, snap[key])


# ------------------------------------------------------------------ ops

def mk_state(rnd):
    st = {}
    for name, off, n in LANES:
        if name == 'hero':
            b = [rnd.randrange(0, 4)]
        elif name == 'param':
            b = [rnd.randrange(-10, 11) & 0xff for _ in range(n)]
        elif name == 'pass16':
            b = []
            for _ in range(n // 2):
                v = rnd.choice([-1, -1, 0, rnd.randrange(0, 40), rnd.randrange(0, 200)])
                b += [v & 0xff, (v >> 8) & 0xff]
        elif name == 'useitem':
            v = rnd.choice([-1, -1, rnd.randrange(0, 181)])
            b = [v & 0xff, (v >> 8) & 0xff]
        elif name == 'ctx':
            b = [rnd.randrange(0, 4)]
        elif name == 'menu':
            b = [rnd.randrange(2) for _ in range(3)]
        elif name in ('menub', 'saveb'):
            b = [rnd.randrange(0, 4)]
        elif name == 'tlsel':
            b = [rnd.randrange(0, 33), rnd.randrange(0, 33)]
        else:
            b = [rnd.randrange(256) if rnd.random() < 0.6 else 0 for _ in range(n)]
        st[name] = b
    k = rnd.randrange(0, 17)
    st['items'] = [rnd.randrange(1, 181) for _ in range(k)] + [-1] * (16 - k)
    st['cursorType'] = rnd.choice([0, 1, 1, 2, 3])
    return st


def apply_raw_state(h, st):
    for name, off, n in LANES:
        h.wb(h.gd + off, bytes(st[name]))
    h.wb(h.item + ITEM_CELLS, b''.join(struct.pack('<h', v) for v in st['items']))
    h.w8(h.cur + 0x14, st['cursorType'])


def gen_ops(h, cases, out):
    h.load_scene(0)
    init = h.dump_regions()
    rnd = random.Random(777)
    states = [mk_state(rnd) for _ in range(3)]
    rows = []
    for e in cases:
        per = []
        for si in range(-1, 3):          # -1 = the fresh new-game state
            for skip in (0, 1):
                restore_all(h, init)
                if si >= 0:
                    apply_raw_state(h, states[si])
                h.w8(h.em + 0x7c5, skip)
                pre = h.dump_regions()
                tok = h.make_token(bytes(e['operands']) + b'\0' * 4)
                try:
                    r = h.call(ON_FUNCTION, h.em, e['op'], tok)
                except Exception as ex:  # noqa: BLE001
                    per.append({'err': str(ex)[:50]})
                    continue
                post = h.dump_regions()
                d = h.diff(pre, post)
                gd = {str(int(k)): v[1] for k, v in d.get('gd', {}).items() if in_lane(int(k))}
                cells = {}
                for k, v in d.get('item', {}).items():
                    k = int(k)
                    if ITEM_CELLS <= k < ITEM_CELLS + 32:
                        cells[(k - ITEM_CELLS) // 2] = True
                it = {str(c): struct.unpack_from('<h', post['item'], ITEM_CELLS + 2 * c)[0] for c in cells}
                per.append([r & 0xff, h.tok_pos(tok), gd, it, post['cur'][0x14]])
        rows.append([e['op'], e['operands'], per])
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-ops-v1', 'lanes': LANES, 'states': states, 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


# ------------------------------------------------------------------ conds

def apply_state(h, st):
    gd = h.gd
    for i, v in st['event']:
        h.call('GameData::SetSwitchEvent(short, signed char)', gd, i, v)
    for i, v in st['keyword']:
        h.call('GameData::SetSwitchKeyword(short, signed char)', gd, i, v)
    for i, v in st['param']:
        h.call('GameData::SetParamValue(signed char, signed char)', gd, i & 0xff, v & 0xff)
    for i, v in st['select']:
        h.call('GameData::SetSelectSwitch(short, signed char)', gd, i, v)
    for i, v in st['situ']:
        h.call('GameData::SetSwitchSitu(short, signed char)', gd, i, v)
    for i, v in st['end']:
        h.call('GameData::SetSwitchEnd(short, signed char)', gd, i, v)
    for i in st['items']:
        h.call('Item::InsertItem(short)', h.item, i)
    h.w8(h.cur + 0x14, st['cursorType'] & 0xff)
    h.w16(gd + 0x1852, st['useItem'] & 0xffff)
    h.w8(gd + 0x1855, st['contextByte'] & 0xff)
    h.w8(h.G + 0xf, st['contextFlag'])


def gen_conds(h, cases, out):
    from unicorn import UC_HOOK_CODE
    fn_addr = h.sym('Interpreter::Scripts::getToken(Interpreter::Token*, int)')
    log = []
    h.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: log.append((h.reg(0), h.reg(2))), begin=fn_addr, end=fn_addr)
    clean = h.dump_regions()  # new-game state, before any scene: every bank starts from it
    banks = []
    for c in cases:
        for key, addr in (('gd', h.gd), ('item', h.item), ('cur', h.cur)):
            h.wb(addr, clean[key])
        h.load_scene(scene_of(c['bank']))
        base = h.dump_regions()
        runs = []
        for st in c['states']:
            h.wb(h.gd, base['gd'])
            h.wb(h.item, base['item'])
            h.wb(h.cur, base['cur'])
            apply_state(h, st)
            row = []
            for cid in c['chunks']:
                log.clear()
                h.wb(h.em + 0xeb, b'\0\0\0\0')
                q = h.r32(h.em + 0x38)
                h.w32(q + 4, 0)
                h.w32(h.em + 0x3c, 0)
                h.call('Interpreter::DoEvent(int)', h.em, cid)
                fs = [i for (r0, i) in log if r0 == h.em + 4]
                edges = list(h.rb(h.em + 0xeb, 4))
                row.append([fs, edges] if any(edges) else [fs])
            runs.append(row)
        banks.append(runs)
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-conds-v1', 'banks': banks}, _f, separators=(',', ':'))
    return len(banks)


COND_WIDTHS = [1, 2, 1, 6, 0, 1, 1, 2, 3, 1, 2, 1, 2, 1, 1, 0, 6, 4, 2]


COND_NOW_MS = 1_000_000  # the harness clock (VMHost.now_ms)


def timer_cells(rnd):
    """Random chapter-timer cells: unarmed (limit 0), armed paused or armed running."""
    kind = rnd.choice(['off', 'paused', 'running', 'running', 'paused'])
    if kind == 'off':
        return {'limit': 0, 'stamp': 0, 'elapsed': rnd.randrange(0, 5), 'pause': rnd.randrange(2)}
    limit = rnd.choice([1000, 5000, 20000, rnd.randrange(1, 400000)])
    elapsed = rnd.randrange(0, limit + 1) if rnd.random() < 0.8 else rnd.randrange(0, limit * 2 + 1)
    stamp = COND_NOW_MS - rnd.randrange(0, 30000)
    return {'limit': limit, 'stamp': stamp, 'elapsed': elapsed, 'pause': 1 if kind == 'paused' else 0}


def apply_timer_cells(h, t):
    gd = h.gd
    h.w32(gd + 0x18a0, t['limit'] & 0xffffffff)
    h.w32(gd + 0x18a4, (t['limit'] >> 32) & 0xffffffff)
    h.w32(gd + 0x18a8, t['stamp'] & 0xffffffff)
    h.w32(gd + 0x18ac, 0)
    h.w32(gd + 0x18b0, t['elapsed'] & 0xffffffff)
    h.w32(gd + 0x18b4, (t['elapsed'] >> 32) & 0xffffffff)
    h.w8(gd + 0x18b8, t['pause'])


def mk_cond_state(rnd):
    return {
        'event': [(rnd.randrange(0, 1230), 1) for _ in range(rnd.randrange(0, 120))],
        'keyword': [(rnd.randrange(0, 200), rnd.randrange(4)) for _ in range(60)],
        'param': [(i, rnd.randrange(-4, 11)) for i in range(15)],
        'select': [(rnd.randrange(0, 400), rnd.randrange(3)) for _ in range(80)],
        'situ': [(rnd.randrange(0, 64), 1) for _ in range(rnd.randrange(0, 20))],
        'end': [(rnd.randrange(0, 40), 1) for _ in range(rnd.randrange(0, 10))],
        'items': [rnd.randrange(1, 181) for _ in range(rnd.randrange(0, 6))],
        'cursorType': rnd.choice([0, 1, 1, 2, 3]),
        'useItem': rnd.choice([-1] + list(range(0, 40))),
        'contextByte': rnd.randrange(0, 256),
        'contextFlag': rnd.randrange(2),
        'buy': rnd.randrange(4),
        # cond 13 reads the EventMgr trigger byte [em+0xc0]; cond 12 reads the chapter timer cells
        # gd+0x189a.. (limit u64 +0x18a0, stamp +0x18a8, elapsed +0x18b0, pause +0x18b8) at the clock `now`
        'trigger': rnd.choice([0, 1, 2, 3, 255, rnd.randrange(256)]),
        'timer': timer_cells(rnd),
    }


def gen_condfuzz(h, out):
    rnd = random.Random(4242)
    h.load_scene(0)
    base = h.dump_regions()
    cases = []
    for _ in range(60):
        st = mk_cond_state(rnd)
        h.wb(h.gd, base['gd'])
        h.wb(h.item, base['item'])
        h.wb(h.cur, base['cur'])
        apply_state(h, st)
        h.w8(h.gd + 0x1847, st['buy'])
        h.now_ms = COND_NOW_MS
        apply_timer_cells(h, st['timer'])
        h.w8(h.em + 0xc0, st['trigger'])
        rows = []
        for code in range(19):
            for _ in range(14):
                ops = [rnd.randrange(256) for _ in range(COND_WIDTHS[code])]
                if code in (5, 11, 9, 14, 6) and COND_WIDTHS[code]:
                    ops[0] = rnd.choice([ops[0], rnd.randrange(0, 40), st['contextByte'], st['useItem'] & 0xff])
                if code == 1:
                    ops[0] = rnd.randrange(0, 5)
                if code == 8:
                    ops[0] = rnd.randrange(0, 15)
                    ops[1] = rnd.randrange(0, 12)
                    ops[2] = rnd.randrange(2)
                if code == 3:
                    ops = [rnd.choice([255, rnd.randrange(0, 60), 200 + rnd.randrange(50)]) if i % 2 == 0 else rnd.choice([0, 255, 0]) for i in range(6)]
                if code == 7:
                    ops = [rnd.randrange(0, 60), rnd.choice([1, 2, 0, 3])]
                if code == 10:
                    ops = [rnd.randrange(0, 60), rnd.randrange(0, 4)]
                if code == 18:
                    ops = [rnd.randrange(0, 5), rnd.randrange(0, 6)]
                if code == 0:
                    ops = [rnd.randrange(0, 4)]
                if code == 12:
                    ops = [rnd.choice([rnd.randrange(0, 256), rnd.randrange(0, 40)]), rnd.choice([0, 1, 2, 255])]
                if code == 13:
                    ops = [rnd.choice([0, 1, 2, 3, 255, st['trigger']])]
                tok = h.make_token(bytes(ops) + b'\0' * 8)
                h.wb(h.em + 0xeb, b'\0\0\0\0')
                r = h.call(ON_CONDITION, h.em, code, tok) & 0xff
                rows.append([code, ops, r, list(h.rb(h.em + 0xeb, 4)), h.tok_pos(tok)])
        cases.append({'state': st, 'rows': rows})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-condfuzz-v1', 'widths': COND_WIDTHS, 'cases': cases}, _f, separators=(',', ':'))
    return len(cases)


# ------------------------------------------------------------------ condalias

# cond 3 (OnCondDefaultSw @0x88d4c -> GameData::GetSwitchEvent @0x90428 = GetBitSwitch(gd+0x5d, id), no guard) past
# the 0xa3-byte event bank: ids 1296..1303 = the event bank's last byte gd+0xff, 1304..1391 = the 11-byte ending bank
# gd+0x100 (2-bit MSB-first fields). States use the real writers only: SetSwitchEnd (op111 writes 1, ColEnd /
# CollectDetail write 2; 3 has no shipped writer) and SetSwitchEvent (ids <= 0x513).
ALIAS_IDS = list(range(1296, 1392))
ALIAS_COMBOS = [[1310, 1299, -1], [-1, -1, 1310], [1299, -1, 1311]]
ALIAS_STATES = [
    [],
    [['end', 0, 1]],
    [['end', 0, 1], ['end', 0, 2]],
    [['end', 0, 2], ['end', 0, 1]],
    [['end', 0, 3]],
    [['end', i, 1] for i in range(40)],
    [['end', i, 2] for i in range(40)],
    [['end', i, i % 3] for i in range(40)] + [['end', 5, 3], ['end', 38, 3]],
    [['event', 1299, 1], ['event', 1296, 1], ['end', 1, 1]],
]


def gen_condalias(h, out):
    h.load_scene(0)
    base = h.dump_regions()
    states = []
    for writes in ALIAS_STATES:
        h.wb(h.gd, base['gd'])
        for kind, i, v in writes:
            fn = 'GameData::SetSwitchEnd(short, signed char)' if kind == 'end' else 'GameData::SetSwitchEvent(short, signed char)'
            h.call(fn, h.gd, i & 0xffff, v & 0xff)
        rows = []
        for ids in [[i, -1, -1] for i in ALIAS_IDS] + ALIAS_COMBOS:
            tok = h.make_token(b''.join(struct.pack('<h', x) for x in ids) + b'\0' * 8)
            r = h.call(ON_CONDITION, h.em, 3, tok) & 0xff
            rows.append([r, h.tok_pos(tok)])
        states.append({'writes': writes, 'tail': h.r8(h.gd + 0xff), 'end': list(h.rb(h.gd + 0x100, 11)), 'rows': rows})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-condalias-v1', 'ids': ALIAS_IDS, 'combos': ALIAS_COMBOS, 'states': states},
                  _f, separators=(',', ':'))
    return len(states)


# ------------------------------------------------------------------ events

def gen_events(h, cases, out, lim=100):
    ev = EventRun(h)
    clean = h.dump_regions()
    cur = None
    snap = None
    res = []
    for c in cases:
        bank = c['bank']
        if bank != cur:
            for key, addr in (('gd', h.gd), ('item', h.item), ('cur', h.cur), ('cam', h.cam), ('G', h.G), ('B', h.B)):
                h.wb(addr, clean[key])
            h.load_scene(scene_of(bank))
            cur = bank
            snap = h.dump_regions()
        else:
            restore_all(h, snap)
        # the dispatch trigger is cond chunk 1 (-> function 0); chunk 0 stays empty
        blob = build_blob([b'', bytes([0])], [bytes.fromhex(c['hex'])], [bytes.fromhex(x) for x in c['strings']],
                          widths=(1, 2, c['sw']))
        p = h.alloc(len(blob) + 16)
        h.wb(p, blob)
        h.call('EventMgr::SetEventData(signed char*)', h.em, p)
        ev.ops.clear()
        ev.calls.clear()
        ev.dispatch(0xff, 1)

        def finished():
            return ev.cur_token() == 0 and ev.queue_count() == 0 and ev.latch() == -1
        end = None
        if finished():
            end = 0
        else:
            for _ in range(lim):
                if c['stalls'] and len(ev.ops) >= c['nops']:
                    break
                t = ev.tick()
                if t == 0 and finished():
                    end = ev.frame
                    break
        cb = h.rb(h.cam, 0xf8)
        fw, fh = struct.unpack_from('<hh', cb, 6)
        vw, vh = struct.unpack_from('<hh', cb, 0x0e)
        mx, my = struct.unpack_from('<hh', cb, 0x12)
        img = [(mx + fw) if cb[0x26] else vw, (my + fh) if cb[0x27] else vh]
        obj = h.r32(h.G + 0xa4)
        pos = {}
        for o in ev.ops:
            if o[1] in (0, 1, 5, 10, 12) and len(o[2]) >= 2:
                k = o[2][0] - 256 if o[2][0] > 127 else o[2][0]
                e = o[2][1]
                pos['%d,%d' % (o[2][0], e)] = [s16(h.call('Objects::GetEvtObjectGetX(signed char, short)', obj, k, e)),
                                               s16(h.call('Objects::GetEvtObjectGetY(signed char, short)', obj, k, e))]
        res.append({'ops': [[o[0], o[1]] for o in ev.ops], 'end': end, 'img': img, 'pos': pos})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-events-v1', 'rows': res}, _f, separators=(',', ':'))
    return len(res)


# ------------------------------------------------------------------ skips

def gen_skips(h, cases, out):
    import collections
    random.seed(5)
    byop = collections.defaultdict(list)
    for e in cases:
        byop[e['op']].append(e)
    sample = []
    for op, lst in sorted(byop.items()):
        random.shuffle(lst)
        sample += lst[:25]
    sample.sort(key=lambda e: e['at'][0])
    cur = None
    snap = None
    rows = []
    for e in sample:
        bank = e['at'][0]
        if bank != cur:
            h.load_scene(scene_of(bank))
            cur = bank
            snap = h.dump_regions()
        else:
            restore_all(h, snap)
        tok = h.make_token(bytes(e['operands']) + b'\0' * 4)
        h.w8(h.em + 0x7c5, 0)
        try:
            r = h.call(ON_FUNCTION, h.em, e['op'], tok)
        except Exception:  # noqa: BLE001
            continue
        row = [e['op'], e['operands'], r & 0xff, None]
        if r & 0xff == 0:
            h.w8(h.em + 0x7c5, 1)
            seq = []
            for _ in range(6):
                t = h.call('EventMgr::TickMovie()', h.em) & 0xff
                seq.append(t)
                if t == 0:
                    break
            row[3] = seq
        rows.append(row)
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-skips-v1', 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


# ------------------------------------------------------------------ cams

CAM_OPS = {0, 1, 2, 3, 4, 5, 6, 82, 84, 87, 89, 91, 92, 99, 101, 102, 103}


def gen_cams(h, cases, out, ops=None):
    ev = EventRun(h)
    cs = sorted((e for e in cases if e['op'] in (ops or CAM_OPS)), key=lambda e: e['at'][0])
    cur = None
    snap = None
    rows = []
    for e in cs:
        bank = e['at'][0]
        if bank != cur:
            h.wb(h.cam, bytes(0xf8))
            h.load_scene(scene_of(bank))
            cur = bank
            snap = h.dump_regions()
        else:
            restore_all(h, snap)
        chunk = bytes([e['op']] + e['operands'])
        blob = build_blob([bytes([0])], [chunk], [b'x\0'])
        p = h.alloc(len(blob) + 16)
        h.wb(p, blob)
        h.call('EventMgr::SetEventData(signed char*)', h.em, p)
        ev.ops.clear()
        ev.calls.clear()
        ev.dispatch(0xff, 0)
        tl = []

        def sample():
            c = h.rb(h.cam, 0xf8)
            tl.append([c[0], c[0xc1], c[0xbc], c[0xc6]])
        sample()
        end = None
        if ev.cur_token() == 0 and ev.queue_count() == 0:
            end = 0
        else:
            for _ in range(60):
                t = ev.tick()
                sample()
                if t == 0 and ev.cur_token() == 0 and ev.queue_count() == 0:
                    end = ev.frame
                    break
        cb = h.rb(h.cam, 0xf8)
        fw, fh = struct.unpack_from('<hh', cb, 6)
        vw, vh = struct.unpack_from('<hh', cb, 0x0e)
        mx, my = struct.unpack_from('<hh', cb, 0x12)
        img = [(mx + fw) if cb[0x26] else vw, (my + fh) if cb[0x27] else vh]
        pos = None
        if e['op'] in (0, 1, 5, 10, 12):
            obj = h.r32(h.G + 0xa4)
            k = e['operands'][0] - 256 if e['operands'][0] > 127 else e['operands'][0]
            pos = [s16(h.call('Objects::GetEvtObjectGetX(signed char, short)', obj, k, e['operands'][1])),
                   s16(h.call('Objects::GetEvtObjectGetY(signed char, short)', obj, k, e['operands'][1]))]
        rows.append({'op': e['op'], 'operands': e['operands'], 'img': img, 'pos': pos, 'end': end, 'tl': tl})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-cams-v1', 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


# ------------------------------------------------------------------ curs

def gen_curs(h, cases, out):
    """Scripted cursor moves (ops 9..12): the REAL SetMovePos -> Cursor::MoveDirectX/Y / SetNextMove, then per
    frame EventMgr::Process + TickEvent (TickMovie hold arm @0x87120 -> Cursor::ProcEvtCursor, MovieSkip slot
    @0x869ac) after Scene::LoadScene + Cursor::InitValue (GameFrame::ChangeLoadRes @0x96964-0x9696c).
    Per frame: [cursor x, y, busy [+0x23], camera effOn, camera curX, curY]."""
    ev = EventRun(h)
    clean = h.dump_regions()
    cur = None
    snap = None
    rows = []
    for c in cases:
        bank = c['bank']
        if bank != cur:
            for key, addr in (('gd', h.gd), ('item', h.item), ('cur', h.cur), ('G', h.G), ('B', h.B)):
                h.wb(addr, clean[key])
            h.wb(h.cam, bytes(0xf8))
            h.load_scene(scene_of(bank))
            h.call('Cursor::InitValue()', h.cur)
            cur = bank
            snap = h.dump_regions()
        for skip_at in (None, 'pre', 0, 1, 2):
            restore_all(h, snap)
            blob = build_blob([b'', bytes([0])], [bytes.fromhex(c['hex'])], [b'x\0'])
            p = h.alloc(len(blob) + 16)
            h.wb(p, blob)
            h.call('EventMgr::SetEventData(signed char*)', h.em, p)
            ev.ops.clear()
            ev.calls.clear()
            tl = []

            def sample():
                cb = h.rb(h.cam, 0xf8)
                kb = h.rb(h.cur, 0x30)
                tl.append([s16(kb[0xc] | (kb[0xd] << 8)), s16(kb[0xe] | (kb[0xf] << 8)), kb[0x23], cb[0xc1],
                           s16(cb[0x16] | (cb[0x17] << 8)), s16(cb[0x18] | (cb[0x19] << 8))])
            if skip_at == 'pre':
                h.w8(h.em + 0x7c5, 1)
            ev.dispatch(0xff, 1)
            if skip_at == 0:
                h.w8(h.em + 0x7c5, 1)
            sample()
            end = None
            if ev.cur_token() == 0 and ev.queue_count() == 0 and ev.latch() == -1:
                end = 0
            else:
                for f in range(1, 80):
                    t = ev.tick()
                    sample()
                    if skip_at == f:
                        h.w8(h.em + 0x7c5, 1)
                    if t == 0 and ev.cur_token() == 0 and ev.queue_count() == 0 and ev.latch() == -1:
                        end = ev.frame
                        break
            cb = h.rb(h.cam, 0xf8)
            fw, fh = struct.unpack_from('<hh', cb, 6)
            vw, vh = struct.unpack_from('<hh', cb, 0x0e)
            mx, my = struct.unpack_from('<hh', cb, 0x12)
            img = [(mx + fw) if cb[0x26] else vw, (my + fh) if cb[0x27] else vh]
            pos = None
            if c['op'] in (10, 12):
                obj = h.r32(h.G + 0xa4)
                k = c['operands'][0] - 256 if c['operands'][0] > 127 else c['operands'][0]
                pos = [s16(h.call('Objects::GetEvtObjectGetX(signed char, short)', obj, k, c['operands'][1])),
                       s16(h.call('Objects::GetEvtObjectGetY(signed char, short)', obj, k, c['operands'][1]))]
            rows.append({'bank': bank, 'op': c['op'], 'operands': c['operands'], 'skipAt': skip_at, 'img': img, 'pos': pos,
                         'ops': [[o[0], o[1]] for o in ev.ops], 'end': end, 'tl': tl})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-curs-v1', 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


# ------------------------------------------------------------------ banks

def gen_banks(h, out):
    """The scene blob as the REAL Interpreter::open / Scripts::init / Strings::init parse it
    (Scene::LoadScene -> EventMgr::SetEventData): per bank the cond / function / text chunk
    counts and a SHA-1 over the chunk bytes in index order (text lengths exclude the NUL
    natively; the digest appends it back)."""
    import hashlib
    rows = []
    lp = h.alloc(8)
    for bank in sorted(BANK_IDS):
        h.load_scene(scene_of(bank))
        em = h.em
        row = {'bank': bank}
        for name, base in (('cond', em + 0x18), ('func', em + 4)):
            cnt = h.r32(base)
            tab = h.r32(base + 4)
            data = h.r32(h.r32(base + 0x10))
            offs = [h.r16(tab + 2 * i) for i in range(cnt + 1)]
            sha = hashlib.sha1()
            for i in range(cnt):
                sha.update(h.rb(data + offs[i], offs[i + 1] - offs[i]))
                sha.update(b'|')
            row[name] = [cnt, sha.hexdigest()]
        sbase = em + 0x2c
        scount = h.r32(sbase)
        sha = hashlib.sha1()
        for i in range(scount):
            ptr = h.call('Interpreter::Strings::getString(short, int*)', sbase, i, lp)
            sha.update((h.rb(ptr, h.r32(lp)) if ptr else b'') + b'\0|')
        row['text'] = [scount, sha.hexdigest()]
        rows.append(row)
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-banks-v1', 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


# ------------------------------------------------------------------ chains

def run_chain(h, funcs, conds, skip_at=None, n=14, scene=0):
    ev = EventRun(h)
    h.load_scene(scene)
    blob = build_blob(conds, funcs, [b'x\0'], widths=(1, 2, 1))
    p = h.alloc(len(blob) + 16)
    h.wb(p, blob)
    h.call('EventMgr::SetEventData(signed char*)', h.em, p)
    if skip_at == 'pre':
        h.w8(h.em + 0x7c5, 1)
    ev.dispatch(0xff, 1)
    if skip_at == 0:
        h.w8(h.em + 0x7c5, 1)
    for f in range(1, n):
        ev.tick()
        if skip_at == f:
            h.w8(h.em + 0x7c5, 1)
    return [[o[0], o[1] & 0xff] for o in ev.ops]


def gen_chains(h, out):
    """Hand-built dispatch scenarios (cond chunk 0 is empty, chunk 1 -> function 0, chunk 2 ->
    function 1, chunk 24 -> function 2 unless the scenario brings its own cond bank).
    Every row: name, funcs / conds (hex), skipAt, the native op schedule."""
    base = [b'', bytes([0]), bytes([1])] + [bytes([0])] * 21 + [bytes([2])]
    two = [b'', bytes([0, 1]), bytes([1])]       # chunk 1 queues TWO functions
    scenarios = [
        ('op35-goto', [bytes([35, 24]), bytes([17]), bytes([17, 17, 17])], base),
        ('op35-goto-then-op16', [bytes([35, 24]), bytes([17]), bytes([16, 5, 17])], base),
        ('op16-then-op17', [bytes([16, 5, 17]), bytes([17]), bytes([17])], base),
        ('op90-chain', [bytes([90, 1, 0, 0, 0, 0, 17, 17]), bytes([17]), bytes([17])], base),
        # BattleEnd dispatches its result chunk INLINE (CheckAndDoEvent @0x89928 -> TickEvent)
        ('op59-result-inline', [bytes([59, 2]), bytes([17, 16, 3, 17]), bytes([17])], base),
        # op59 stays the LAST op: native stopScript @0x9fbbc frees the live token while doScript still holds it,
        # so ops after a BattleEnd that returned 1 (skip) run on freed memory (allocator-dependent UB)
        ('op59-no-result-chunk', [bytes([59, 30]), bytes([17]), bytes([17])], base),
        ('op91-then-op17', [bytes([91, 1, 0, 5, 17]), bytes([17]), bytes([17])], base),
        ('op64-then-op17', [bytes([64, 1, 5, 17]), bytes([17]), bytes([17])], base),
        # two queued functions: the second starts when the first ends (same tick), after a yield
        ('twofunc-plain', [bytes([17, 17]), bytes([17, 16, 2, 17])], two),
        ('twofunc-yield-then-next', [bytes([90, 1, 0, 0, 0, 0]), bytes([17, 17])], two),
        ('twofunc-delay-then-next', [bytes([16, 3]), bytes([17, 17])], two),
        ('twofunc-op59-abandons', [bytes([59, 30]), bytes([17, 17])], two),
        # onFunction DEFAULT arm @0x8b000: bytes 0x79..0xfe (the op is the SIGN-EXTENDED byte, doScript
        # @0xa01b0) read no token and return the skip flag: a one-frame yield, or continue while skipping
        ('unknown-121', [bytes([121, 17, 17]), bytes([17]), bytes([17])], base),
        ('unknown-127-then-op16', [bytes([127, 16, 2, 17]), bytes([17]), bytes([17])], base),
        ('unknown-128', [bytes([128, 17]), bytes([17]), bytes([17])], base),
        ('unknown-200-chain', [bytes([200, 201, 202, 17]), bytes([17]), bytes([17])], base),
        ('unknown-254-twofunc', [bytes([254, 17]), bytes([254, 17])], two),
    ]
    rows = []
    for name, funcs, conds in scenarios:
        for skip_at in (None, 'pre', 0, 1, 2):
            h2 = VMHost()
            sched = run_chain(h2, funcs, conds, skip_at)
            rows.append({'name': name, 'funcs': [f.hex() for f in funcs], 'conds': [c.hex() for c in conds],
                         'skipAt': skip_at, 'ops': sched})
    with open(out, 'w') as _f:
        json.dump({'format': 'rop4-parity-vm-chains-v1', 'rows': rows}, _f, separators=(',', ':'))
    return len(rows)


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    cdir, odir = sys.argv[1], sys.argv[2]
    what = sys.argv[3:] or ['all']
    os.makedirs(odir, exist_ok=True)
    t0 = time.time()

    def want(k):
        return 'all' in what or k in what

    def load(name):
        with open(os.path.join(cdir, name)) as _f:
            return json.load(_f)
    BANK_IDS[:] = [c['bank'] for c in load('cond-cases.json')]
    # every stage starts from a FRESH host (a new-game GameData / EventMgr / Camera / Cursor):
    # the previous stage's writes must not leak into the next one's "clean" snapshot.
    if want('ops'):
        print('ops', gen_ops(VMHost(), load('corpus-ops.json'), os.path.join(odir, 'ops-vectors.json')), time.time() - t0)
    if want('extra'):
        # the 19 opcodes without a corpus site, synthetic operand sets (same row format as ops)
        print('extra', gen_ops(VMHost(), load('extra-ops.json'), os.path.join(odir, 'ops-extra-vectors.json')), time.time() - t0)
    if want('curs'):
        print('curs', gen_curs(VMHost(), load('curs-cases.json'), os.path.join(odir, 'curs-vectors.json')), time.time() - t0)
    if want('camx'):
        # the camera ops without a corpus site (8 FlashLightZoom, 84 CircleOnOff, 87 ChangeToneAlpha), synthetic operands
        print('camx', gen_cams(VMHost(), load('camx-cases.json'), os.path.join(odir, 'cam-extra-vectors.json'), ops={8, 84, 87}), time.time() - t0)
    if want('conds'):
        print('conds', gen_conds(VMHost(), load('cond-cases.json'), os.path.join(odir, 'cond-vectors.json')), time.time() - t0)
    if want('condfuzz'):
        print('condfuzz', gen_condfuzz(VMHost(), os.path.join(odir, 'condfuzz-vectors.json')), time.time() - t0)
    if want('condalias'):
        print('condalias', gen_condalias(VMHost(), os.path.join(odir, 'cond-alias-vectors.json')), time.time() - t0)
    if want('events'):
        print('events', gen_events(VMHost(), load('event-cases.json'), os.path.join(odir, 'events-vectors.json')), time.time() - t0)
    if want('skips'):
        print('skips', gen_skips(VMHost(), load('corpus-ops.json'), os.path.join(odir, 'skip-vectors.json')), time.time() - t0)
    if want('cams'):
        print('cams', gen_cams(VMHost(), load('corpus-ops.json'), os.path.join(odir, 'cam-vectors.json')), time.time() - t0)
    if want('banks'):
        print('banks', gen_banks(VMHost(), os.path.join(odir, 'bank-vectors.json')), time.time() - t0)
    if want('chains'):
        print('chains', gen_chains(None, os.path.join(odir, 'chain-vectors.json')), time.time() - t0)
    return 0


if __name__ == '__main__':
    sys.exit(main())
