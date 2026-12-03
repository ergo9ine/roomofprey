#!/usr/bin/env python3
"""rop4-hsb-cpu.py - golden vectors for GrpMgr::ChangeHSB @0x9ce94 (hue 0, saturation 0, brightness b) from the shipped code under
unicorn: a synthetic SDKImage (transparent key +0x2c = 0xf81f, palette count +0x34, palette +0x38, saved palette +0x40) holding the
65,535 palette words 0..0xfffe is run through the real routine for the brightness levels the dialogue faces use (EventMgr::SetBright
@0x84aac: -30 * fade, 0 / -30 / -60 / -90) and one positive level; the result palettes are stored as sha256 of the little-endian bytes.
Output: tests/fixtures/rop4-parity-dialogue/hsb-vectors.json (consumed by tests/rop4-parity-dialogue.test.js)."""
import hashlib
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_guest as RG  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'hsb-vectors.json')
KEY = 0xF81F


def run(G, level, words):
    n = len(words)
    pal = G.alloc(n * 2 + 16)
    orig = G.alloc(n * 2 + 16)
    G.wb(pal, struct.pack('<%dH' % n, *words))
    G.wb(orig, struct.pack('<%dH' % n, *words))
    img = G.alloc(0x80)
    G.wb(img, bytes(0x80))
    G.w32(img + 0x2c, KEY)
    G.w16(img + 0x34, n)
    G.w32(img + 0x38, pal)
    G.w32(img + 0x40, orig)
    G.call('GrpMgr::ChangeHSB(SDKImage*, int, int, int)', img, 0, 0, level & 0xffffffff)
    return bytes(G.rb(pal, n * 2))


def main():
    G = RG.Guest4()
    words = list(range(0, 65535))
    levels = {}
    for level in (-30, -60, -90, 30):
        levels[str(level)] = hashlib.sha256(run(G, level, words)).hexdigest()
    with open(OUT, 'w') as _f:
        json.dump({'key': KEY, 'count': len(words), 'levels': levels}, _f, indent=1)
    print('wrote', OUT, levels)


if __name__ == '__main__':
    main()
