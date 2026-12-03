#!/usr/bin/env python3
"""rop4-ui-assets-cpu.py - which VFS records do the pack-4 UI frames load?

Boots the shipped game under Unicorn (rop4_ui_oracle.py) and drives each frame
class this audit covers; every record the SDK asks the VFS for (CUSTOM_knlGet
ResourceID names, 'df<N>_0') is collected. The union is written to
tests/fixtures/rop4-parity-ui/loaded-resources.json, which
scripts/rop4-stage-ui.mjs stages (so staging follows the binary, not id ranges).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'loaded-resources.json')
FRAMES = {'MenuFrame': (1, 0), 'TitleFrame': (1, 1), 'GameStart': (1, 10), 'NewLoad': (1, 11), 'Option': (1, 27), 'Help': (1, 25),
          'Contact': (1, 24), 'SelSaveSlotFrame': (1, 28), 'PopupFrame': (1, 30), 'CharMenu': (1, 4)}


def main():
    union = {}
    for tag, (op, idx) in FRAMES.items():
        o = O.Oracle(log_draws=False)
        o.step(2)
        o.change_frame(op, idx)
        o.step(8)
        for rid, name in o.id_name.items():
            union.setdefault(name, []).append(tag)
    names = sorted((n for n in union if n.startswith('df')), key=lambda n: int(n[2:-2]))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-ui-assets-cpu.py', 'frames': FRAMES,
                   'names': names, 'usedBy': {n: sorted(set(union[n])) for n in names}}, _f, indent=1)
    print(len(names), 'records ->', OUT)


if __name__ == '__main__':
    main()
