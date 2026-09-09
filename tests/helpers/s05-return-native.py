"""Execute the APK cursor/frame return paths; no saved audit output is used."""
import json
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[2]
CPU = runpy.run_path(str(ROOT / 'tests/helpers/s05-native.py'))['CPU']


def cursor_reset():
    cpu = CPU()
    cur = 0x10000000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.uc.mem_write(cur + 0x4c, b'\x01')
    rows = []
    # Cursor_changeCursor 0x2fd94..0x2fe20 and setGCurMotion 0x2fc88:
    # selected item resets type/motion/direction/bank frame; no selection
    # changes only type. KeyReleased 0x3cfe4 leaves dash motion3 alive.
    for selected, cursor_type in [(13, 1), (13, 0), (-1, 0)]:
        cpu.w(cpu.addr('_iSelCursorIdx'), selected)
        for offset, value in [(0x28, cursor_type), (0x2c, 3), (0x30, 4), (0x3c, 4)]:
            cpu.w(cur + offset, value)
        for bank in [0, 1]:
            cpu.w(cpu.addr('_sprCursor') + (bank * 7 + 1) * 8 + 4, 2)
        cpu.call('GameFrame_KeyReleased', [54])
        released = cpu.r(cur + 0x2c)
        cpu.call('Cursor_changeCursor', [0])
        result_type = cpu.r(cur + 0x28)
        rows.append({'selected': selected, 'startType': cursor_type, 'releasedMotion': released,
                     'type': result_type, 'motion': cpu.r(cur + 0x2c),
                     'direction': cpu.r(cur + 0x30), 'lastDirection': cpu.r(cur + 0x3c),
                     'frame': cpu.r(cpu.addr('_sprCursor') + (result_type * 7 + 1) * 8 + 4)})
    return rows


if __name__ == '__main__':
    print(json.dumps({'reset': cursor_reset}[sys.argv[1]]()))
