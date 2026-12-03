"""Project APK touches and execute the unchanged ARM notebook hit tests."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
# The committed loader opens the checkout APK and installs both repository
# Python runtime paths explicitly, so no caller PYTHONPATH is required.
with contextlib.redirect_stdout(io.StringIO()):
    native = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))


def project(px, py):
    geometry = {}
    execute = native['execute_dex']
    # FixedRenderGeometry.<init> code_item 0x3c62c; touchX/Y 0x3c4f8/0x3c548.
    execute(0x3c62c, [geometry, 640, 960, 240, 400])
    return [execute(0x3c4f8, [geometry, native['f32'](px), 640]),
            execute(0x3c548, [geometry, native['f32'](py), 960])]


def menu_keys(owner, x, y):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        regs = [native[f'UC_ARM_REG_R{i}'] for i in range(4)]
        sp, lr, pc = [native[f'UC_ARM_REG_{name}'] for name in ['SP', 'LR', 'PC']]
        menu, tx, ty, callback_ptr = 0x40010000, 0x40011000, 0x40012000, 0x40013000
        callback, stop, stack = 0x400f1000, 0x400f0000, 0x40080000
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value & 0xffffffff))
        # GOT references re-derived at Menu_ProcessTouchListPage 0x51bbc..cc
        # and Menu_ProcessTouchTable 0x51d68..a4, callback 0x51e84..94.
        for slot, target in [(0x7cc, tx), (0x52c, ty), (0x1c0, callback_ptr)]:
            word(0x766b0 + slot, target)
        word(tx, x)
        word(ty, y)
        word(callback_ptr, callback)
        keys = []

        def observe(uc, address, size, user):
            key = uc.reg_read(regs[0])
            keys.append(key if key < 0x80000000 else key - 0x100000000)
            uc.reg_write(pc, uc.reg_read(lr))

        machine.hook_add(native['UC_HOOK_CODE'], observe, begin=callback, end=callback)

        def call(address, *args):
            machine.reg_write(sp, stack)
            machine.reg_write(lr, stop)
            for register, value in zip(regs, args):
                machine.reg_write(register, value)
            for i, value in enumerate(args[4:]):
                word(stack + 4 * i, value)
            machine.emu_start(address, stop, count=10000)
            assert machine.reg_read(pc) == stop

        if owner == 'recipient':
            call(0x5152c, menu, 5, 1, 2)
            # CharSelMenu_OnMsgOpen 0x2fb04..10 sets width92/height11/step21.
            # CharMenu_drawBg 0x2f754..60/0x2f918..20 supplies (68, H/2-80).
            call(0x51554, menu, 92, 11, 21)
            call(0x51b4c, menu, 68, 120)
        else:
            # ItemMenu_init 0x4b2f8..304 sets 3 rows, 5 columns, 15 slots.
            # OnMsgOpen 0x4b340..350 sets width19/height19/step22;
            # checkTouchPoint 0x4ac28..44 passes 22 for both table strides.
            call(0x5152c, menu, 3, 5, 15)
            call(0x51554, menu, 19, 19, 22)
            call(0x51d30, menu, 63, 129, 22, 22)
        return keys


cases = []
for owner, px, py in [('recipient', 194.3000064, 300.1),
                      ('recipient', 195.3000064, 300.1),
                      ('slot', 182.3000064, 310.1),
                      ('slot', 183.3000064, 310.1)]:
    point = project(px, py)
    cases.append(dict(owner=owner, physical=[px, py], point=point,
                      keys=menu_keys(owner, *point)))
print(json.dumps(cases))
