"""rop4_event_guest.py - the RoP4 EventMgr text machine under unicorn: a TextGuest (EFont over the real
MX engine) + a real SDKGraphics over a real SDKImage (RGB565, the engine's own fillRect/blend code)
+ the _cGVar world (S/T view structs written by Scene::InitVar @0xa7a04, EFont @+0xac, EventMgr @+0x88)
+ an EventMgr object whose text routines (SetTextBox @0x805e4, SetCurLineLength @0x848c4,
TickTextBox @0x84a50, KeyPressedInTextBox @0x85874, DrawTextFrame @0x83e40, DrawText @0x842a0,
DrawTextNextBut @0x7ee5c, PauseText @0x7f150 ...) run on the real instruction words.

Stubbed (recorded, never guessed): Interpreter::Strings::getString (the string under test),
the art blitters (SDKGraphics::drawRegion/drawImage record their image id + position),
BaseFrame::UI_* component queries, EventMgr::DrawNameBox art (recorded).
"""
import struct

from rop4_text_guest import TextGuest, s16, s32, s8, A, UC_HOOK_CODE  # noqa: F401


class EventGuest(TextGuest):
    def __init__(self, lcd=(400, 240)):
        super().__init__(lcd)
        self.calls = []
        self.lcd = lcd
        # real SDKImage + SDKGraphics
        self.img = self.alloc(0x80)
        self.call('_ZN8SDKImageC1Eii', self.img, lcd[0], lcd[1])
        self.frame = self.r32(self.img + 0x18)
        self.pix = self.r32(self.frame + 0x10)
        self.gfx = self.alloc(0x200)
        self.call('_ZN11SDKGraphicsC1EP8SDKImage', self.gfx, self.img)
        ctx = self.alloc(0x80)
        self.w32(self.gfx + 8, ctx)
        self.w32(ctx + 0x20, 255)
        self.uc.mem_write(ctx, struct.pack('<5I', 1, 0, 0, lcd[0], lcd[1]))
        self.w32(self.impl + 0x158, self.gfx)  # SDK-level graphics (EFont::DrawSDKString -> drawSubString)
        # GameImpl::m_canvas -> canvas object whose +0x38 is the graphics (GameImpl::getGraphics @0x97c1c)
        canvas = self.alloc(0x80)
        self.w32(canvas + 0x38, self.gfx)
        self.w32(self.syms['_ZN8GameImpl8m_canvasE'], canvas)  # `ldr r3,[m_canvas]; ldr r0,[r3,#0x38]` @0x97c2c
        # _cGVar world
        self.gv = self.syms['_cGVar']
        self.S = self.alloc(0x40)
        self.T = self.alloc(0x40)
        self.w32(self.gv + 0x94, self.T)
        self.w32(self.gv + 0x98, self.S)
        self.w32(self.gv + 0xac, self.efont)
        self.em = self.alloc(0x500)
        self.w32(self.gv + 0x88, self.em)
        self.w32(self.gv + 0xc0, self.alloc(0x400))

    # Scene::InitVar @0xa7a04: S/T from the screen and the map size
    def set_view(self, map_w, map_h):
        W, H = self.lcd
        S, T = self.S, self.T
        self.w16(S + 4, 0)
        self.w16(S + 6, W - 0x28)
        self.w16(S + 8, H)
        self.w16(T + 6, map_w)
        self.w16(T + 8, map_h)
        sw, sh = W - 0x28, H
        self.w16(S + 0x12, max(map_w - sw, 0))
        self.w16(S + 0x14, max(map_h - sh, 0))
        self.w16(S + 2, 0)
        if map_w > sw:
            self.w16(S + 0xe, s16(sw))
            self.w16(S + 0xa, 0)  # @0xa7b68 strh r5,[r2,#0xa]
        else:
            self.w16(S + 0xe, map_w)
            self.w16(S + 0xa, (sw - map_w) // 2)
        if map_h > sh:
            self.w16(S + 0x10, sh)
            self.w16(S + 0xc, 0)
        else:
            self.w16(S + 0x10, map_h)
            self.w16(S + 0xc, (sh - map_h) // 2)

    def fb_pixels(self):
        return struct.unpack('<%dH' % (self.lcd[0] * self.lcd[1]), bytes(self.uc.mem_read(self.pix, self.lcd[0] * self.lcd[1] * 2)))

    def clear_fb(self, v=0):
        self.uc.mem_write(self.pix, struct.pack('<H', v) * (self.lcd[0] * self.lcd[1]))


# EventMgr field offsets used by the text machine (all read off the instruction words cited)
EM = {
    'mode': (0x322, 2),      # SetTextBox @0x80634: strh r6,[+0x322]
    'id': (0x328, 2),        # strh r7,[+0x328] (@0x80630 uses 0x328+2 = 0x32a? see set_text)
    'str': (0x330, 4), 'start': (0x334, 4), 'size': (0x338, 4), 'lines': (0x340, 4),
    'cur': (0x34c, 4), 'plen': (0x350, 4), 'maxlines': (0x354, 4), 'wrap': (0x364, 4),
    'full': (0x324, 1), 'speed': (0x326, 1), 'sctr': (0x327, 1), 'page': (0x344, 1), 'keylock': (0x35c, 4),
}


def _set_strings(self, strings):
    """Interpreter::Strings @em+0x2c: [0]=count [4]->int lengths [8]->NUL-joined data (getString @0xa00c8)."""
    n = len(strings)
    lens = self.alloc(4 * max(n, 1))
    data = bytearray()
    for i, s in enumerate(strings):
        self.w32(lens + 4 * i, len(s))
        data += s + b'\0'
    dp = self.put(bytes(data) + b'\0')
    self.w32(self.em + 0x2c, n)
    self.w32(self.em + 0x30, lens)
    self.w32(self.em + 0x34, dp)


EventGuest.set_strings = _set_strings


def _em_get(self, name):
    off, n = EM[name]
    a = self.em + off
    if n == 4:
        return s32(self.r32(a))
    if n == 2:
        return s16(self.r16(a))
    return s8(self.r8(a))


EventGuest.em_get = _em_get


def _stub_ui(self, prefixes=('_ZN9BaseFrame', '_ZN6UICore', '_ZN13UIInterpreter'), skip=()):
    """BaseFrame/UICore/UIInterpreter component queries: recorded (name, r0-r3), return 0."""
    for name, addr in list(self.syms.items()):
        if name.startswith(prefixes) and not any(k in name for k in ('C1E', 'C2E', 'D0E', 'D1E', 'D2E')) and name not in skip:
            def fn(mu, nm=name):
                self.calls.append((nm, [self.reg(i) for i in range(4)]))
                self.ret(self.ui_ret.get(nm, 0))
            self.stub(name, mangled=name, fn=fn)


EventGuest.stub_ui = _stub_ui
