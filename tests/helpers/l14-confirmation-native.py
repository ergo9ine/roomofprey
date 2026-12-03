"""Execute the local APK's 601x1000 DEX projection and ARM confirmation."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
# The committed loader opens roomofprey1_64bit_v6.apk and installs the
# repository's pyelftools/Unicorn paths; the caller needs no PYTHONPATH.
with contextlib.redirect_stdout(io.StringIO()):
    native = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))


def confirmation(x, y):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        r0, sp, lr, pc = [native[f'UC_ARM_REG_{name}'] for name in ['R0', 'SP', 'LR', 'PC']]
        lcd, tx, ty, mode, selected, new_index, checkpoint, popup, key_ptr = [
            0x40010000 + i * 0x1000 for i in range(9)]
        stop = 0x400f0000

        def word(at, value):
            machine.mem_write(at, struct.pack('<I', value & 0xffffffff))

        # GOT operands re-derived from NewGameSub_checkTouchPoint0x59744,
        # NewGameSub_KeyPressed0x59fac and NewGameSub_isNew0x59528.
        for slot, target in [(0x7c0, lcd), (0x7cc, tx), (0x52c, ty),
                             (0x464, mode), (0x25c, selected), (0x7f4, new_index),
                             (0x1cc, checkpoint), (0x5e8, popup), (0x1c0, key_ptr)]:
            word(0x766b0 + slot, target)
        for offset, value in [(0x44, 240), (0x48, 400), (0x4c, 120), (0x50, 200)]:
            word(lcd + offset, value)
        word(tx, x)
        word(ty, y)
        machine.mem_write(mode, b'\x01')
        machine.mem_write(selected, b'\x00')  # Yes already selected.
        machine.mem_write(new_index, b'\xff')  # Fresh, not Continue.
        machine.mem_write(checkpoint, b'\x00')
        word(key_ptr, 0x59fac)  # The real confirmation key owner.
        keys, loaders = [], []

        def observe(uc, address, size, _):
            value = uc.reg_read(r0)
            if address == 0x59fac:
                keys.append(value if value < 0x80000000 else value - 0x100000000)
            else:
                # Bound the loader's execution, not its selection: the original
                # KeyPressed0x5a268..0x5a270 must itself request loader6.
                loaders.append(value)
                uc.reg_write(pc, uc.reg_read(lr))

        for address in [0x59fac, 0x4d548]:
            machine.hook_add(native['UC_HOOK_CODE'], observe, begin=address, end=address)
        machine.reg_write(sp, 0x40080000)
        machine.reg_write(lr, stop)
        # Render0x599d0 computes halfHeight+33=233 and passes it at0x59c58.
        # checkTouchPoint0x59828 adds19, then SelectTwo0x4dda0 tests x65..120
        # before x120..175. The inclusive overlap at120 belongs to Yes.
        machine.reg_write(r0, 233)
        machine.emu_start(0x59744, stop, count=10000)
        assert machine.reg_read(pc) == stop
        return dict(point=[x, y], keys=keys, loaders=loaders,
                    selection=machine.mem_read(selected, 1)[0])


geometry = {}
native['execute_dex'](0x3c62c, [geometry, 601, 1000, 240, 400])
point = [native['execute_dex'](0x3c4f8, [geometry, native['f32'](302.6), 601]),
         native['execute_dex'](0x3c548, [geometry, native['f32'](650), 1000])]
display = native['display'](601, 1000)
print(json.dumps(dict(geometry=geometry, point=point,
    drawOffset=[display['drawX'], display['drawY']],
    cases=[confirmation(*point), confirmation(121, 260)])))
