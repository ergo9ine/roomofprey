"""Cross-check sprite<->map binding for RoP3: parse all 50 mf/FILE_M_* with the
RoP1/RoP2 room grammar (maps2.py read_map section order) and correlate sprite
instances with sprite-grammar ids / event ids. Read-only."""
import json
import pathlib
import struct

RECDIR = pathlib.Path('.analysis/rop3/analysis/records')
ROOT = pathlib.Path('.analysis/rop3')


class R:
    def __init__(self, d, p=0):
        self.d, self.p = d, p

    def u8(self):
        v = self.d[self.p]
        self.p += 1
        return v

    def u16(self):
        v = struct.unpack('<H', self.d[self.p:self.p + 2])[0]
        self.p += 2
        return v

    def take(self, n):
        v = self.d[self.p:self.p + n]
        self.p += n
        return v


def read_objects(r, size):
    out = []
    for _ in range(r.u8()):
        s = r.p
        e = {'resourceIndex': r.u8(), 'x': r.u16(), 'y': r.u16()}
        if size == 6:
            e['eventId'] = r.u8() & 0x7F
        out.append(e)
    return out


def read_map(data):
    r = R(data)
    r.u8(); r.u8()          # music, image ids (RoP3: music moved to SCR header)
    r.take(r.u8())          # floor text
    r.take(r.u8())          # name text
    ao = list(r.take(r.u8()))
    objs = {k: read_objects(r, 5) for k in ('default', 'top', 'bottom')}
    doors = read_objects(r, 6)
    spr_ids = list(r.take(r.u8()))
    sprites = []
    for _ in range(r.u8()):
        rid = r.u8()
        rx = r.u16()
        y = r.u16()
        evt = r.u8() if rx & 0x8000 else None
        sprites.append({'resourceId': rid, 'x': rx & 0x7FFF, 'y': y, 'eventId': evt})
    return {'ao': ao, 'objects': objs, 'doors': doors,
            'spriteResources': spr_ids, 'sprites': sprites,
            'exactEof': r.p == len(data), 'trailing': len(data) - r.p}


def main():
    man = json.loads((ROOT / 'assets/manifest.json').read_text(encoding='utf-8'))
    byname = {r['name']: r for r in man['records'] if r.get('name')}
    parsed = json.loads((ROOT / 'spec-sprites/sprites-parsed.json').read_text(encoding='utf-8'))
    defs = {s['name'] for s in parsed['sprites']}
    rooms = {}
    n_exact = 0
    for name, r in sorted(byname.items()):
        if not name.startswith('mf/'):
            continue
        d = (RECDIR / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()
        m = read_map(d)
        rooms[name] = m
        n_exact += bool(m['exactEof'])
    tot = {k: 0 for k in ('sprites', 'withEvt', 'ao', 'sprRes', 'doors')}
    evt_ids = set()
    bad_res = []
    bad_def = []
    missing_in_res = []
    for name, m in rooms.items():
        tot['ao'] += len(m['ao'])
        tot['doors'] += len(m['doors'])
        tot['sprRes'] += len(m['spriteResources'])
        for sp in m['sprites']:
            tot['sprites'] += 1
            if sp['eventId'] is not None:
                tot['withEvt'] += 1
                evt_ids.add(sp['eventId'])
            res = f"sno/SPR_NO_{sp['resourceId']:02d}"
            if res not in defs:
                bad_def.append((name, sp['resourceId']))
            if sp['resourceId'] not in m['spriteResources']:
                missing_in_res.append((name, sp['resourceId']))
        for rid in m['spriteResources']:
            if f"sno/SPR_NO_{rid:02d}" not in defs:
                bad_res.append((name, rid))
    used = {sp['resourceId'] for m in rooms.values() for sp in m['sprites']}
    res_used = {rid for m in rooms.values() for rid in m['spriteResources']}
    ao_used = {a for m in rooms.values() for a in m['ao'] if a}
    out = {
        'rooms': len(rooms), 'exactEofRooms': n_exact, **tot,
        'distinctSpriteIdsInMaps': len(used),
        'spriteIdsNotInAnyResList': len(missing_in_res),
        'resListIdsWithoutDef': sorted(set(bad_res)),
        'instanceIdsWithoutDef': sorted(set(bad_def)),
        'eventIdRange': [min(evt_ids), max(evt_ids)],
        'unusedSnoDefs': sorted(
            {int(n.split('_')[-1]) for n in defs if n.startswith('sno/')} - used,
        )[:60],
        'aoIdsUsed': len(ao_used),
    }
    print(json.dumps(out, indent=1, ensure_ascii=False))


if __name__ == '__main__':
    main()
