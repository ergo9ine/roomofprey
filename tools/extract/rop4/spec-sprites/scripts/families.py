"""Classify the accepted sprite defs into loader families via id arithmetic.

SP_LoadSpriteRes(res, s16 sprId, s16 imgBase): loads def asset sprId, allocates
GbmMergeData[n] (n = tableCount); slot 0 image = imgBase, slot i = imgBase + table[i].
Call-site constants from libroomofprey4 (see sprite-grammar.md §4).
"""
import json
import pathlib
import struct

RD = pathlib.Path('.analysis/rop4/analysis/records')
SP = pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "rop4" / "spec-sprites"

FIXED = {  # def -> (imgBase, who)
    1527: (1491, 'EventMgr::LoadEvtSpr[0]'),
    1528: (1492, 'EventMgr::LoadEvtSpr[1] / Camera::SetEffCoverIn/Out'),
    1529: (1493, 'EventMgr::LoadFocusLine'),
    1531: (1495, 'Camera::SetEffScroll'),
    1535: (1499, 'EventMgr::LoadGameOver'),
    1536: (1500, 'EventMgr::LoadShowTitle / LoadRouteSelect x2'),
    1573: (1563, 'EventMgr::LoadEyePlay'),
    1879: (1876, 'Cursor::LoadRes#0'),
    1880: (1877, 'Cursor::LoadRes#1'),
    1881: (1878, 'Cursor::LoadRes#2'),
    2119: (2119, '?'),
    2133: (2119, 'GameData::TimerOn'),
    2134: (2121, 'GameFrame::SetCollectPopup'),
    2136: (2125, 'QuickSave::Init'),
    2137: (2126, 'BigPopup::InitPop'),
    2173: (2173, '?'),
    2174: (2174, '?'),
    2177: (2160, 'MiniGame::Lock#0 / DoorBlock'),
    2178: (2160, 'MiniGame::Lock#2'),
    2179: (2173, 'MiniGame::MicroScope'),
    2180: (2174, 'QTE::init'),
    2182: (2160, 'MiniGame::Lock#1'),
    2183: (2160, 'MiniGame::Lock#3'),
    2197: (2197, '?'),
    2198: (2197, 'TitleFrame::SetState'),
}
CHAR_SPR_BASES = [(1686, 'CharMenu::LoadCharSpr / costume (char 0..7, variant A)'),
                  (1695, 'CharMenu::LoadCharSpr (char 0..7, variant B)')]


def u16(b, o):
    return struct.unpack_from('<H', b, o)[0]


def mapfile_ids(b):
    p = 0
    out = []
    for _ in range(3):
        cnt = u16(b, p)
        p += 2
        if cnt > (len(b) - p) // 2:
            raise ValueError('bad count')
        ids = [u16(b, p + 2 * i) for i in range(cnt)]
        p += 2 * cnt
        out.append(ids)
    return out


def main():
    with open(SP / 'sprites-parsed.json', encoding='utf-8') as _f:
        sp = json.load(_f)['sprites']
    accepted = set(int(a) for a in sp)
    with open('.analysis/rop4/spec-scene/id-map.json', encoding='utf-8') as _f:
        m = json.load(_f)
    ids = {int(k): v for k, v in m['ids'].items()}
    fam = {}
    ok_maps = bad_maps = 0
    for aid in range(172):
        e = ids[aid]
        b = (RD / f"{e['index']:04d}-{e['hash']}.bin").read_bytes()
        try:
            t0, t1, t2 = mapfile_ids(b)
            ok_maps += 1
        except Exception:
            bad_maps += 1
            continue
        for i in t0:
            fam.setdefault(938 + i, set()).add('objects-A')
        for i in t1:
            fam.setdefault(1361 + i, set()).add('objects-B')
        for i in t2:
            fam.setdefault(1470 + i, set()).add('objects-C')
    for i in range(8):
        for base, label in CHAR_SPR_BASES:
            fam.setdefault(base + i, set()).add('char-face')
    for d, (img, who) in FIXED.items():
        fam.setdefault(d, set()).add(who.split(' /')[0])
    in_fam = {a for a in accepted if a in fam}
    rest = sorted(accepted - in_fam)
    print(f'accepted {len(accepted)}; explained-by-known-loaders {len(in_fam)}; unexplained {len(rest)}')
    print('unexplained ranges:', _ranges(rest))
    miss = sorted(set(fam) - accepted)
    miss_data = [x for x in miss if ids.get(x, {}).get('class') == 'data']
    print(f'family ids not in accepted: {len(miss)}; data-class among them: {_ranges(miss_data)}')
    print(f'mapfiles head-parsed: {ok_maps} ok, {bad_maps} bad')
    # image-side pairing check: def id family -> expected container present?
    cls_img = 0
    for a in sorted(accepted):
        r = sp[str(a)]
        d = ids.get(a, {})
        base = None
        if 938 <= a < 1361:
            base = a - 938 + 614
        elif 1361 <= a < 1470:
            base = a - 1361 + 1262
        elif 1470 <= a < 1527:
            base = a - 1470 + 1460
        if base is not None:
            if ids.get(base, {}).get('class') in ('image',):
                cls_img += 1
    print(f'family-A/B/C defs with sibling image container at expected id: {cls_img}')


def _ranges(xs):
    xs = sorted(xs)
    out = []
    for x in xs:
        if out and x == out[-1][1] + 1:
            out[-1][1] = x
        else:
            out.append([x, x])
    return [(a, b) if a != b else a for a, b in out]


if __name__ == '__main__':
    main()
