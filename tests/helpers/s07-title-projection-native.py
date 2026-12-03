"""Execute the APK's display projection and main-menu touch Render."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
# This committed loader opens the repository APK and explicitly installs the
# pyelftools/Unicorn runtime paths, independently of the caller's PYTHONPATH.
with contextlib.redirect_stdout(io.StringIO()):
    native = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))


def title_render(point):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        r0, r1, r2, r3, sp, lr, pc = [native[f'UC_ARM_REG_{name}']
            for name in ['R0', 'R1', 'R2', 'R3', 'SP', 'LR', 'PC']]
        lcd, menu, tx, ty = 0x40010000, 0x40011000, 0x40012000, 0x40013000
        stop, stack = 0x400f0000, 0x40080000
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value & 0xffffffff))
        # GOT operands in MenuFrame_Render0x5209c, checkTouchPoint0x51ec0,
        # Menu_ProcessTouchMenuList0x51c84 and initTouchPoint0x4df50.
        for slot, target in [(0x7c0, lcd), (0x2a4, menu), (0x7cc, tx), (0x52c, ty)]:
            word(0x766b0 + slot, target)
        for offset, value in [(0x44, 240), (0x48, 400), (0x4c, 120)]:
            word(lcd + offset, value)

        def call(address, *args):
            machine.reg_write(sp, stack)
            machine.reg_write(lr, stop)
            for register, value in zip([r0, r1, r2, r3], args):
                machine.reg_write(register, value)
            machine.emu_start(address, stop, count=10000)
            assert machine.reg_read(pc) == stop

        # MenuFrame_Initialize0x5223c..0x52264 configures five rows,
        # width240/height30/step37 via these unchanged ARM setters.
        call(0x5152c, menu, 5, 1, 5)
        call(0x51554, menu, 240, 30, 37)
        machine.mem_write(menu + 3, b'\x01')  # Options is selected before DOWN.
        word(tx, point[0])
        word(ty, point[1])
        origin = []

        def observe_origin(uc, address, size, user):
            origin.extend([uc.reg_read(r0), uc.reg_read(r1)])

        machine.hook_add(native['UC_HOOK_CODE'], observe_origin, begin=0x51eb0, end=0x51eb0)
        machine.reg_write(sp, stack)
        machine.reg_write(lr, stop)
        # Execute Render's actual origin arithmetic, touch test and consumption;
        # stop on the drawing branch before any sprite or graphics dependency.
        machine.emu_start(0x5208c, 0x520c0, count=10000)
        assert machine.reg_read(pc) == 0x520c0
        return dict(origin=origin, selected=machine.mem_read(menu + 3, 1)[0],
            consumed=list(struct.unpack('<ii', machine.mem_read(tx, 4) + machine.mem_read(ty, 4))))


geometry = {}
# FixedRenderGeometry.<init>/touchX/touchY code_items, resolved from DEX
# class_data: float margin0.5 survives input but the host draw truncates it.
native['execute_dex'](0x3c62c, [geometry, 240, 401, 240, 400])
display = native['display'](240, 401)  # ARM64 host0x1a9e34..0x1a9ed0.
cases = []
for y in [99, 100]:
    point = [native['execute_dex'](0x3c4f8, [geometry, native['f32'](120), 240]),
             native['execute_dex'](0x3c548, [geometry, native['f32'](y), 401])]
    cases.append(dict(physical=[120, y], point=point, **title_render(point)))
print(json.dumps(dict(geometry=geometry, drawOffset=[display['drawX'], display['drawY']], cases=cases)))
