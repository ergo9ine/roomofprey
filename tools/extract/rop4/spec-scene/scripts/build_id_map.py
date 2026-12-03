"""Build id-map.json: assetID -> record/class/detail map for RoP4 (analysis-only).

Combines manifest + record classification (scene/bank/mapfile/catalog/audio/image/data).
"""
import json, pathlib, struct, collections

RD = pathlib.Path('.analysis/rop4/analysis/records')
OUT = pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "rop4" / "spec-scene"

CATALOGS = {
    1582: 'ItemUseData', 1583: 'ItemMergeData', 1584: 'ItemDisassemble',
    1585: 'CharData', 1586: 'CharListData', 1587: 'Keyword', 1588: 'Ending',
    1589: 'Mission', 1590: 'TimeLine', 1591: 'Room', 1592: 'Goal',
    1593: 'RouteSel', 1594: 'Costume',
}

def u16(b, o): return struct.unpack_from('<H', b, o)[0]

def bank(b, cur, w):
    N = b[cur]; cur += 1
    lens = []
    for _ in range(N):
        v = u16(b, cur) if w > 1 else b[cur]
        lens.append(v); cur += w
    return cur + sum(lens), N, lens

def parse_scene(b):
    w0, w1, w2 = b[0], b[1], b[2]
    c1, n1, _ = bank(b, 7, w0)
    c2, n2, _ = bank(b, c1, w1)
    c3, n3, _ = bank(b, c2, w2)
    return {'widths': [w0, w1, w2], 'mapFileIdx': b[3], 'byte4': b[4],
            'byte5_s8': struct.unpack_from('<b', b, 5)[0],
            'bgId_s8': struct.unpack_from('<b', b, 6)[0],
            'chunks': {'cond': n1, 'func': n2, 'text': n3},
            'exactEof': c3 == len(b)}

def main():
    with open('.analysis/rop4/assets/manifest.json', encoding='utf-8') as _f:
        m = json.load(_f)
    with open(OUT / 'images-census.json', encoding='utf-8') as _f:
        det = json.load(_f)['records']
    ids = {}
    others = {}
    for r in m['records']:
        name = r['name']
        if not name:
            others[f"rec{r['index']}"] = {'index': r['index'], 'hash': r['hash'], 'size': r['size'], 'class': 'unnamed'}
            continue
        if not name.startswith('df'):
            others[name] = {'index': r['index'], 'hash': r['hash'], 'size': r['size'], 'class': 'font'}
            continue
        aid = int(name[2:-2])
        b = (RD / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()
        ent = {'index': r['index'], 'hash': r['hash'], 'size': r['size']}
        if r['kind'] == 'ogg':
            ent['class'] = 'audio'
            ent['ogg'] = f"assets/audio/{r['hash']}.ogg"
        elif aid < 172:
            ent['class'] = 'mapfile'
        elif aid < 344:
            ent['class'] = 'scene'
            try:
                ent['scene'] = parse_scene(b)
            except Exception as ex:
                ent['scene'] = {'error': repr(ex)}
        elif aid < 483:
            ent['class'] = 'bank'
            try:
                ent['scene'] = parse_scene(b)
            except Exception as ex:
                ent['scene'] = {'error': repr(ex)}
        elif aid == 483:
            ent['class'] = 'image'
        elif aid < 612:
            ent['class'] = 'map-bg'
        elif aid in CATALOGS:
            ent['class'] = 'catalog'
            ent['catalog'] = CATALOGS[aid]
            ent['rows'] = u16(b, 0)
        elif 1596 <= aid <= 1682:
            ent['class'] = 'audio-gap'
        else:
            ent['class'] = 'image' if name in det else 'data'
        if name in det:
            v = det[name]
            if v.get('mode') == 'container':
                ent['image'] = {'mode': 'container', 'children': v['children'],
                                'kids': [{k: kk[k] for k in ('w', 'h', 'bpp', 'pal', 'flag', 'trans') if k in kk}
                                         for kk in v['kids']]}
            elif v.get('mode') == 'raw':
                ent['image'] = {k: v[k] for k in ('w', 'h', 'bpp', 'pal', 'flag', 'trans') if k in v}
                ent['image']['mode'] = 'raw'
        ids[aid] = ent
    band = {'A': [0, 171, 'map files (Objects::LoadObject tables), referenced by scene header byte[3]'],
            'B': [172, 343, '172 scene assets = [3 widths][4B map record][cond][func][text]'],
            'C': [344, 482, '139 standalone script banks, same framing (event/system)'],
            'C+': [483, 483, 'image container (182 children)'],
            'D': [484, 611, '128 map backgrounds (raw GBM, h=240, scrollable w)'],
            'E': [612, 1581, 'mixed sprite/effect/icon containers + data tables'],
            'F': [1582, 1594, '13 binary CSV catalogs (u16 row-count header)'],
            'G': [1596, 1682, '87 Ogg audio'],
            'H': [1683, None, 'mixed images + data (post-audio ids)']}
    out = {'schema': 1, 'note': 'assetID -> VFS record df<id>_0; bands per PORT_PLAN §3, verified here',
           'idMin': min(ids), 'idMax': max(ids), 'idCount': len(ids),
           'gaps': sorted(set(range(min(ids), max(ids) + 1)) - set(ids)),
           'nonDfRecords': others, 'bands': band, 'ids': ids}
    with open(OUT / 'id-map.json', 'w', encoding='utf-8') as _f:
        json.dump(out, _f, indent=1)
    cc = collections.Counter(e['class'] for e in ids.values())
    print('classes:', dict(cc))
    print('gaps:', out['gaps'])
    sc = [e for e in ids.values() if e.get('class') == 'scene']
    print('scenes exactEof:', sum(1 for e in sc if e.get('scene', {}).get('exactEof')), '/', len(sc))
    bk = [e for e in ids.values() if e.get('class') == 'bank']
    print('banks exactEof:', sum(1 for e in bk if e.get('scene', {}).get('exactEof')), '/', len(bk))
    print('bgId range:', min(e['scene']['bgId_s8'] for e in sc), max(e['scene']['bgId_s8'] for e in sc))
    print('byte4 range:', collections.Counter(e['scene']['byte4'] for e in sc).most_common(6))

if __name__ == '__main__':
    main()
