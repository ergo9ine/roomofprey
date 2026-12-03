"""Execute pack-1 input latches/menu selection from the checkout's original APK."""
import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent / 'lib'))
from unicorn_arm_guest import ArmElfGuest, read_apk_members

guest_bytes, dex = read_apk_members(
    ROOT / 'roomofprey1_64bit_v6.apk',
    'assets/guest/libroomofprey1.arm32',
    'classes.dex',
)


def dex_call(address):
    word, method, registers = struct.unpack_from('<HHH', dex, address)
    assert word & 0xff in (0x6e, 0x70)  # invoke-virtual / invoke-direct, format 35c
    method_table = struct.unpack_from('<I', dex, 0x5c)[0]
    string_index = struct.unpack_from('<I', dex, method_table + method * 8 + 4)[0]
    string_table = struct.unpack_from('<I', dex, 0x3c)[0]
    offset = struct.unpack_from('<I', dex, string_table + string_index * 4)[0]
    while dex[offset] & 0x80:
        offset += 1
    offset += 1  # skip uleb128 UTF-16 length; the method name is ASCII
    name = dex[offset:dex.index(0, offset)].decode('ascii')
    args = [(registers >> (4 * i)) & 15 for i in range(4)] + [(word >> 8) & 15]
    return {'name': name, 'registers': args[:word >> 12]}


# onTouchEvent stores touchX's move-result v6 (0x3c998) and touchY's
# move-result v13 (0x3c9b0) before passing both to queueTouch (0x3c9d0).
dex_calls = [dex_call(address) for address in (0x3c992, 0x3c9aa, 0x3c9d0)]
assert struct.unpack_from('<H', dex, 0x3c998)[0] == 0x060a
assert struct.unpack_from('<H', dex, 0x3c9b0)[0] == 0x0d0a

with ArmElfGuest(
    guest_bytes,
    image_size=0x100000,
    regions=((0x1000000, 0x200000),),
    sp=0x11FFF00,
    lr=0x1000000,
) as guest:
    # MainFrame_setTouchPoint 0x4df0c..0x4df38: the first positive X wins.
    # Resolve its two GOT cells from the ELF instructions, rather than naming
    # duplicate static symbols. MainFrame_NullPoint 0x4d97c is the PointXY UP.
    got = 0x4DF14 + 8 + guest.read(0x4DF3C, 'i')
    touch_x = guest.read(got + guest.read(0x4DF40, 'i'), 'I')
    touch_y = guest.read(got + guest.read(0x4DF44, 'i'), 'I')

    def point():
        return [guest.read(touch_x, 'i'), guest.read(touch_y, 'i')]

    guest.call('MainFrame_initTouchPoint', count=10000)
    guest.call('MainFrame_setTouchPoint', 120, 150, count=10000)
    first = point()
    guest.call('MainFrame_setTouchPoint', 239, 270, count=10000)
    latched = point()
    guest.call('MainFrame_NullPoint', 239, 270, count=10000)
    released = point()

    # MenuFrame_Initialize 0x5223c..0x52264 configures 5 rows, 30px height,
    # 37px pitch. MenuFrame_Render 0x520a4..0x520b0/0x5218c..0x52198
    # supplies (lcdG.halfWidth - 120, ((lcdG.height - 185) >> 1) - 8).
    menu = 0x1010000
    guest.call('setMenu', menu, 5, 1, 5, count=10000)
    guest.call('Menu_setTouchZone', menu, 240, 30, 37, count=10000)
    rows = []
    for x, y in [(120, 150), (239, 270)]:
        guest.uc.mem_write(menu + 3, b'\x00')
        guest.call('MainFrame_initTouchPoint', count=10000)
        guest.call('MainFrame_setTouchPoint', x, y, count=10000)
        guest.call('Menu_ProcessTouchMenuList', menu, 120 - 120, ((400 - 185) >> 1) - 8, count=10000)
        rows.append(guest.read(menu + 3, 'B'))

print(json.dumps({'first': first, 'latched': latched, 'released': released,
                  'points': [[120, 150], [239, 270]], 'rows': rows, 'dex_calls': dex_calls}))
