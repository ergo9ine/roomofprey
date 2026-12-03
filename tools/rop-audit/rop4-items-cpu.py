#!/usr/bin/env python3
"""rop4-items-cpu.py - golden vectors for the RoP4 item bag (class Item @0xa3aac-0xa45a4) from the shipped game under unicorn.

The real game is booted to the first room (rop4_game_oracle.Game); the Item object (_cGVar +0xb8) is then driven
through random sequences of its own routines on a freshly created 16-slot bag (Item::CreateItemBag(16): 16 s16 slots at
+0x2e, -1 = free): InsertItem, RemoveItem(slot), RemoveItemIndex(id), HaveItem, GetCountAll, GetItem, GetItemSlotNum,
FindBlankSlot, IsSameTypeItem.  Every call records its result and the resulting bag.

Output: tests/fixtures/rop4-parity-items/bag-vectors.json (consumed by tests/rop4-parity-items.test.js).
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_game_oracle as GO  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-items', 'bag-vectors.json')
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def main():
    game = GO.Game(fast=True, log_draws=False).boot_free_roam()
    G = game.G
    item = G.r32(G.cGVar + 0xb8)
    SIG = {
        'insert': ('Item::InsertItem(short)', 1),
        'removeAt': ('Item::RemoveItem(short)', 1),
        'removeId': ('Item::RemoveItemIndex(short)', 1),
        'have': ('Item::HaveItem(short)', 1),
        'count': ('Item::GetCountAll()', 0),
        'get': ('Item::GetItem(short)', 1),
        'slotNum': ('Item::GetItemSlotNum(short)', 1),
        'blank': ('Item::FindBlankSlot(signed char)', 1),
        'same': ('Item::IsSameTypeItem(short, signed char)', 2),
    }

    def bag():
        return [GO.s16(G.r16(item + 0x2e + 2 * i)) for i in range(16)]

    def call(op, *args):
        name, n = SIG[op]
        r = G.call(name, item, *[a & 0xffffffff for a in args[:n]])
        if op in ('insert', 'have'):
            return r & 0xff
        if op in ('count', 'blank', 'slotNum'):
            return GO.s32(((r & 0xff) ^ 0x80) - 0x80)
        if op == 'get':
            return GO.s16(r)
        if op == 'same':
            return r & 0xff
        return 0

    rnd = random.Random(0x1735)
    runs = []
    for run in range(40):
        G.call('Item::CreateItemBag(int)', item, 16)
        seq = []
        ids = rnd.sample(range(1, 181), 12) + [0, 255, 256, 300, 65535, -1]
        for _ in range(120):
            k = rnd.random()
            if k < 0.34:
                a = ('insert', rnd.choice(ids))
            elif k < 0.48:
                a = ('removeAt', rnd.choice([0, 1, 2, 3, 5, 8, 12, 14, 15]))
            elif k < 0.6:
                a = ('removeId', rnd.choice(ids))
            elif k < 0.7:
                a = ('have', rnd.choice(ids))
            elif k < 0.76:
                a = ('count',)
            elif k < 0.84:
                a = ('get', rnd.choice([0, 1, 7, 15]))
            elif k < 0.9:
                a = ('slotNum', rnd.choice(ids))
            elif k < 0.95:
                a = ('blank', rnd.choice([0, 1, 5, 15, 16]))
            else:
                a = ('same', rnd.choice(ids), rnd.choice([0, 1, 7, 15]))
            r = call(*a)
            seq.append([list(a), r, bag()])
        runs.append(seq)
    with open(OUT, 'w') as _f:
        json.dump({'runs': runs}, _f, separators=(',', ':'))
    print('wrote', OUT, len(runs), file=sys.stderr)


if __name__ == '__main__':
    main()
