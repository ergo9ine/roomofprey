"""Execute the APK's DEX touch map and ARM options hit test, without PYTHONPATH."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
# Reuse the committed APK loader / bytecode interpreter. It explicitly adds
# the repository's Python runtime directories and opens the checkout APK.
with contextlib.redirect_stdout(io.StringIO()):
    native = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))

execute = native['execute_dex']
f32 = native['f32']


def project(width, height, px, py):
    geometry = {}
    # FixedRenderGeometry.<init> code_item0x3c62c, touchX0x3c4f8,
    # touchY0x3c548: execute bytecode, including float-to-int and clamps.
    execute(0x3c62c, [geometry, width, height, 240, 400])
    return [execute(0x3c4f8, [geometry, f32(px), width]),
            execute(0x3c548, [geometry, f32(py), height])]


def options_keys(x, y):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        r0, r1 = native['UC_ARM_REG_R0'], native['UC_ARM_REG_R1']
        sp, lr, pc = native['UC_ARM_REG_SP'], native['UC_ARM_REG_LR'], native['UC_ARM_REG_PC']
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value & 0xffffffff))
        lcd, tx, ty, callback_ptr, option = 0x40010000, 0x40011000, 0x40012000, 0x40013000, 0x40014000
        callback, stop = 0x400f1000, 0x400f0000
        for slot, target in [(0x7c0, lcd), (0x7cc, tx), (0x52c, ty),
                             (0x1c0, callback_ptr), (0x5cc, option), (0x1d8, option + 8)]:
            word(0x766b0 + slot, target)
        word(lcd + 0x44, 240)
        word(lcd + 0x48, 400)
        word(tx, x)
        word(ty, y)
        word(callback_ptr, callback)
        keys = []

        def observe(uc, address, size, user):
            key = uc.reg_read(r0)
            keys.append(key if key < 0x80000000 else key - 0x100000000)
            uc.reg_write(pc, uc.reg_read(lr))

        machine.hook_add(native['UC_HOOK_CODE'], observe, begin=callback, end=callback)
        machine.reg_write(sp, 0x40080000)
        machine.reg_write(lr, stop)
        machine.reg_write(r0, 67)
        machine.reg_write(r1, 120)
        # OptionMenu_checkTouchPoint0x5a814 -> select list0x4dd04 ->
        # isPointInZone0x4db3c; no replacement for the actual hit calculation.
        machine.emu_start(0x5a814, stop, count=10000)
        assert machine.reg_read(pc) == stop
        return keys


cases = [(640, 960, 191.9000064, 283.3000113),
         (640, 960, 192.9000064, 283.3000113),
         (640, 960, -10, -10), (640, 960, 650, 970),
         (288, 600, 132, 530), (800, 1200, 239.875008, 354.125014)]
print(json.dumps({'cases': [dict(width=w, height=h, physical=[x, y], point=project(w, h, x, y))
                            for w, h, x, y in cases],
                  'optionsKeys': [options_keys(66, 118), options_keys(67, 118)]}))
