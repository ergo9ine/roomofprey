#!/usr/bin/env python3
"""rop2-vm-residuals-cpu.py — emulate what a map load leaves the RoP2 camera
with, and write the golden vectors tests/rop2-parity-vm-residuals.test.js
replays through the port.

    python3 tools/rop-audit/rop2-vm-residuals-cpu.py \
        [tests/fixtures/rop2-parity-vm-residuals/native-vectors.json]

`Map_loadMap @0x60f60` callocs a FRESH camera block (0x64, @0x60fa8) and runs
`Map_initVar @0x5c334` over it, but the procCamera state byte is NOT in that
block: `Map_setCameraState @0x5c4a8` / `Map_getCameraState @0x5d1e4` address
the separate global `_iCameraState @0xa2d18`, which no load path writes (its
only writers are Map_extern_init at boot and Map_setCameraState). So an
effect state armed before a map change keeps running on the new map's fresh
block. For every carried state 0..21 and three map sizes this runs, on the
real guest (unicorn, the Guest harness of rop2-camera-moves-cpu.py):

  load_map(w, h)            fresh 0x64 block + Map_initVar + the cursor
                            block's Cursor_initValue position half
  _iCameraState := state    (what the previous map left behind)
  Map_procCamera x N        GameFrame_Render @0x45854 room-idle frames

and records the camera / cursor tuple (rop2-camera-moves-cpu.py FIELDS, with
[camera+0x29] included) after every call, until the state has read 0 for two
frames or CAP calls. UM_Random is stubbed to 0 (UM_Rand(lo, hi) = lo).
"""
from pathlib import Path as _Path
import hashlib
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('cammoves', os.path.join(HERE, 'rop2-camera-moves-cpu.py'))
cm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cm)

ROOT = cm.ROOT
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    ROOT, 'tests', 'fixtures', 'rop2-parity-vm-residuals', 'native-vectors.json')
CAP = 40
MAPS = [(240, 220), (320, 220), (350, 220)]
STATES = list(range(0, 22))


def run(g, w, h, state):
    g.load_map(w, h)
    g.set_skip(0)
    g.w8(g.state_addr, state)
    frames = [g.tup(0, True)]
    zero = 0
    for _ in range(CAP):
        g.call('Map_procCamera')
        frames.append(g.tup(0, True))
        if cm.s8(g.r8(g.state_addr)) == 0:
            zero += 1
            if zero >= 2:
                break
    return frames


def main():
    g = cm.Guest()
    cases = []
    for (w, h) in MAPS:
        for st in STATES:
            cases.append({'map': [w, h], 'state': st, 'frames': run(g, w, h, st)})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {
                'binary': '.analysis/rop2/native/assets/guest/libroomofprey2.arm32',
                'sha256': hashlib.sha256(_Path(cm.BIN).read_bytes()).hexdigest(),
                'generator': 'tools/rop-audit/rop2-vm-residuals-cpu.py',
                'routines': ['Map_initVar@0x5c334', 'Map_procCamera@0x60698', 'Cursor_moveCenter@0x311d0'],
                'stubs': ['Cursor_checkMapEdge', 'Cursor_checkObject', 'GM_LoadImage', 'GM_DestroyImage',
                          'MC_knlGetFreeMemory', 'SM_Vibrator', 'UM_Random=0', 'memcpy', 'memset'],
                'cap': CAP,
            },
            'fields': cm.FIELDS,
            'cases': cases,
        }, _f, separators=(',', ':'))
    print(f'{len(cases)} carried-state cases -> {OUT}')


if __name__ == '__main__':
    main()
