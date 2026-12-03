#!/usr/bin/env python3
"""rop4-gray-cpu.py - Camera::SetGrayPalMap @0xaace8 (the op94 "gray scale") under Unicorn on every scene's room photo.

    python3 tools/rop-audit/rop4-gray-cpu.py [out.json]    -> tests/fixtures/rop4-parity-room/gray-vectors.json

The chain is Camera::SetGrayPalMap -> Map::SetGrayPalMapImg @0xa9778 -> GrpMgr::ChangeGrayPal @0x9c6b8 (flag 1) /
GrpMgr::RestorePal @0x9ce6c (flag 0) over `[map+0xc]` (the room photo), + Map::SetGrayPalBgi / SetGrayPalFgi and
Objects::SetObjectsGray -> SpriteMgr::SP_SetGrayScale @0xca514 (every colAni / ncolAni image container). For each scene:
Scene::LoadScene runs for real, then the photo's palette (u16 entries at [img+0x38], count [img+0x34], transparent key
[img+0x2c]) is recorded before / after the gray pass and after the restore. The object sprite resources
(`[objs+0x14]` colAni x `[objs+0x26]`, `[objs+0x18]` ncolAni x `[objs+0x28]`, 0x4c bytes each, the resource at +4, its
GbmMergeData at +0x44) are walked the way SpriteMgr::SP_SetGrayScale @0xca514 does (GrpMgr::getGbm @0x9ad80 child by
child); each child's palette is recorded as a sha256 (count, key, before, gray, restored). Also recorded: the Bgi / Fgi
gate bytes ([map+0x64] / [map+0x11], -1 = the arm returns at @0xa973c / @0xaac8c) and whether a second Scene::LoadScene of the
same scene finds the photo palette restored (a scene change reloads the images fresh).
"""
from pathlib import Path as _Path
import hashlib
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop4_world_env import World, ROOT  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'gray-vectors.json')
BIN = os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')


def sha(b):
    return hashlib.sha256(bytes(b)).hexdigest()[:24]


def s8(v):
    return v - 0x100 if v & 0x80 else v


def s16(v):
    return v - 0x10000 if v & 0x8000 else v


def object_images(g, w):
    """[(kind, record, child, imgPtr)] over every colAni / ncolAni sprite resource's merged images."""
    objs = w.objs
    out = []
    for kind, cnt_off, arr_off in ((1, 0x26, 0x14), (2, 0x28, 0x18)):
        cnt = s16(g.r16(objs + cnt_off))
        base = g.r32(objs + arr_off)
        for i in range(max(0, cnt)):
            res = base + 0x4c * i + 4
            merge = g.r32(res + 0x44)
            if not merge:
                continue
            n = s16(g.r16(merge + 4))
            if n <= 0 or not g.r32(merge):
                continue
            for j in range(n):
                out.append((kind, i, j, g.call('GrpMgr::getGbm(GbmMergeData*, short)', merge, j)))
    return out


def img_pal(g, img):
    n = g.r16(img + 0x34)
    return n, g.rb(g.r32(img + 0x38), n * 2), g.r32(img + 0x2c), g.r8(img + 0x44)


def main():
    out = []
    w = None
    uses = 0
    for sid in range(0, 172):
        if w is None or uses >= 8:
            w = World()
            uses = 0
        uses += 1
        g = w.g
        try:
            g.call('GameData::InitGameData()', g.r32(w.cG + 0x90))
            w.load_scene(sid)
            img = g.r32(w.map + 0xc)
            if not img:
                out.append({'scene': sid, 'error': 'no image'})
                continue
            n = g.r16(img + 0x34)
            pal_ptr = g.r32(img + 0x38)
            bak_ptr = g.r32(img + 0x40)
            key = g.r32(img + 0x2c)

            def pal():
                return g.rb(pal_ptr, n * 2)
            before = pal()
            bgi, fgi = s8(g.r8(w.map + 0x64)), s8(g.r8(w.map + 0x11))
            oimgs = object_images(g, w)
            obefore = [img_pal(g, im)[1] for (_k, _i, _j, im) in oimgs]
            g.call('Camera::SetGrayPalMap(bool)', w.cam, 1)
            gray = pal()
            flag_gray = g.r8(img + 0x44)
            ogray = [img_pal(g, im)[1] for (_k, _i, _j, im) in oimgs]
            oflag = [g.r8(im + 0x44) for (_k, _i, _j, im) in oimgs]
            g.call('Camera::SetGrayPalMap(bool)', w.cam, 0)
            restored = pal()
            orest = [img_pal(g, im)[1] for (_k, _i, _j, im) in oimgs]
            # gray again, then change scene: the reloaded photo / objects carry the original palette
            g.call('Camera::SetGrayPalMap(bool)', w.cam, 1)
            g.call('GameData::InitGameData()', g.r32(w.cG + 0x90))
            w.load_scene(sid)
            img2 = g.r32(w.map + 0xc)
            reload_fresh = g.rb(g.r32(img2 + 0x38), n * 2) == before
            objs2 = [img_pal(g, im)[1] for (_k, _i, _j, im) in object_images(g, w)]
            out.append({
                'scene': sid, 'n': n, 'key': key, 'before': before.hex(), 'gray': gray.hex(), 'restored_ok': restored == before,
                'flag': flag_gray, 'bgiGate': bgi, 'fgiGate': fgi, 'reloadFresh': reload_fresh,
                'objects': [
                    {'kind': k, 'rec': i, 'child': j, 'n': len(b) // 2, 'before': sha(b), 'gray': sha(gr), 'flag': fl,
                     'restoredOk': rs == b}
                    for (k, i, j, _im), b, gr, fl, rs in zip(oimgs, obefore, ogray, oflag, orest)],
                'objectsReloadFresh': objs2 == obefore,
            })
        except Exception as e:  # noqa: BLE001
            out.append({'scene': sid, 'error': str(e)[:200]})
            w = None
    with open(OUT, 'w') as _f:
        json.dump({'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                              'generator': 'tools/rop-audit/rop4-gray-cpu.py'}, 'scenes': out}, _f, separators=(',', ':'))
    print(f'{len(out)} scenes -> {OUT}; errors', sum(1 for o in out if 'error' in o))


if __name__ == '__main__':
    main()
