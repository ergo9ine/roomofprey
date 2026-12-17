#!/usr/bin/env python3
"""rop4-font-cpu.py - bake the RoP4 MX font (gft2 faces UM 1683/1684 + 1685 hangul tables) into
public/assets4/font-mx.json by RUNNING the guest's own MX engine (MX_fntOpen @0x428ec /
MX_fntDrawString @0x449dc -> FntGroup_RowModule @0x3f54c) on the real instruction words.

    python3 tools/rop-audit/rop4-font-cpu.py [public/assets4/font-mx.json]

The MXFont is built exactly like EFont::LoadFont @0x7dbc4 (assets 0x693/0x694 = VFS records
df1683_0/df1684_0, MX_fntInit tables from 0x695 = df1685_0; property 3 = 1). Every glyph is
rendered white-on-0x1234 at (24,24) through the real engine; opacity is always 0xff on this
face (1-bit glyphs), so a glyph is a bitmap. Baked codes: ASCII 0x21..0x7e and every CP949
2-byte code used by any served text (scenario banks, catalogs, text banks) plus all KS X 1001
Hangul (0xb0a1..0xc8fe) and symbol rows (0xa1a1..0xacfe).
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_text_guest import TextGuest, ROOT  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public', 'assets4', 'font-mx.json')
BG = 0x1234
X0 = Y0 = 24


def used_codes():
    codes = set()

    def add_bytes(b):
        i = 0
        while i < len(b):
            if b[i] & 0x80 and i + 1 < len(b):
                codes.add((b[i] << 8) | b[i + 1])
                i += 2
            else:
                i += 1
    with open(os.path.join(ROOT, 'public', 'assets4', 'scenario.json'), encoding='utf8') as _f:
        s = json.load(_f)
    for bank in s['scenes'] + s['systemBanks']:
        for e in bank['strings']['entries']:
            add_bytes(bytes.fromhex(e['hex']))
    for name in ('content.json', 'textbanks.json', 'ui/strings.json'):
        p = os.path.join(ROOT, 'public', 'assets4', name)
        txt = _Path(p).read_text(encoding='utf8')
        for ch in set(txt):
            if ord(ch) > 0x7f:
                try:
                    add_bytes(ch.encode('cp949'))
                except UnicodeEncodeError:
                    pass
    return codes


def render(g, H, raw, mode, fb):
    """one glyph through MX_fntDrawString with property 0 = mode (EFont::DrawSDKString @0x7cc5c/@0x7c75c/@0x7cbdc);
    fore = 0xffffff (565 0xffff), bold/outline colour = 0xff00ff (565 0xf81f)."""
    g.call('MX_fntSetProperty', H, 0, mode)
    fb.clear(BG)
    adv = g.call('MX_fntDrawString', fb.desc, 0, H, X0, Y0, g.put_cstr(raw), len(raw))
    W = fb.w
    rows = []
    for y in range(Y0 - 8, Y0 + 24):
        rowb = bytes(g.uc.mem_read(fb.px + (y * W + X0 - 8) * 2, 40 * 2))
        rows.append(struct.unpack('<40H', rowb))
    fore = [(x - 8, y - 8) for y, r in enumerate(rows) for x, v in enumerate(r) if v == 0xffff]
    bold = [(x - 8, y - 8) for y, r in enumerate(rows) for x, v in enumerate(r) if v == 0xf81f]
    bad = [v for r in rows for v in r if v not in (BG, 0xffff, 0xf81f)]
    assert not bad, (raw.hex(), mode, bad[:3])
    return adv, fore, bold


def pack(fore, bold):
    pts = fore + bold
    if not pts:
        return [0, 0, 0, 0, '', '']
    x1, x2 = min(p[0] for p in pts), max(p[0] for p in pts)
    y1, y2 = min(p[1] for p in pts), max(p[1] for p in pts)
    w, h = x2 - x1 + 1, y2 - y1 + 1

    def bits(ps):
        b = bytearray((w * h + 7) // 8)
        for (px, py) in ps:
            k = (py - y1) * w + (px - x1)
            b[k >> 3] |= 0x80 >> (k & 7)
        return b.hex()
    return [x1, y1, w, h, bits(fore), bits(bold)]


def main():
    g = TextGuest()
    sf = g.r32(g.r32(g.impl + 0x15c))
    H = g.r32(g.r32(sf + 0x20) + 0x44)
    g.call('MX_fntSetForeColor', H, 0xffffff)
    g.call('MX_fntSetBoldColor', H, 0xff00ff)
    fb = g.fb
    used = used_codes()
    ascii_codes = set(range(0x21, 0x7f))
    full = ascii_codes | used
    full |= {(a << 8) | b for a in range(0xb0, 0xc9) for b in range(0xa1, 0xff)}
    full |= {(a << 8) | b for a in range(0xa1, 0xad) for b in range(0xa1, 0xff)}
    modes = {0: sorted(full), 1: sorted(ascii_codes | used), 3: sorted(ascii_codes | used)}
    out_modes, failed, adv_of = {}, [], {}
    for mode, codes in modes.items():
        glyphs = {}
        for code in codes:
            raw = bytes([code]) if code < 0x100 else bytes([code >> 8, code & 255])
            try:
                adv, fore, bold = render(g, H, raw, mode, fb)
            except RuntimeError as e:
                failed.append((mode, code, str(e)[:50]))
                continue
            if mode == 0:
                adv_of[code] = adv
            glyphs['%x' % code] = pack(fore, bold)
        out_modes[str(mode)] = glyphs
    g.call('MX_fntSetProperty', H, 0, 0)
    print('failed codes', len(failed), failed[:6], file=sys.stderr)
    out = {
        'format': 'roomofprey4-font-mx-v2',
        'source': {'bin': 'libroomofprey4.arm32', 'binSha256': hashlib.sha256(g.raw).hexdigest(),
                   'records': ['df1683_0', 'df1684_0', 'df1685_0'],
                   'note': 'baked by running MX_fntDrawString (property 3 = 1) under unicorn: glyph = [dx, dy, w, h, foreBitmapHex, boldBitmapHex] (MSB-first, row-major w*h) relative to the draw origin; mode = MX property 0 (0 normal, 1 bold, 3 outline: EFont::DrawSDKString @0x7cc5c/0x7c75c/0x7cbdc); opacity is always 0xff on this face'},
        'height': 11,
        'advance': {'%x' % c: a for c, a in sorted(adv_of.items()) if c < 0x100},
        'modes': out_modes,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump(out, _f, separators=(',', ':'))
    print('wrote', OUT, {m: len(v) for m, v in out_modes.items()})


if __name__ == '__main__':
    main()
