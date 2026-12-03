"""RoP4 image container + GBM child codec decoder (validated against guest gbm2native @0x719a8).

Reads .analysis/rop4/analysis/records/*.bin, classifies every record:
  - container: [u32 childCount] then childCount x [u32 len][payload]  (exact EOF)
  - raw single child (payload grammar identical)
Child payload dispatch (guest SDKImage::LoadSDKImage @0x6f34c):
  - 'BM' -> BMP; 89 50 4e 47 -> PNG; else GBM:
      byte0 < 0x80 (type A): flag=(b0>>4)&1, bpp=b0&0xF, palcnt=b1(u8), s16 w, s16 h
      byte0 >= 0x80 (type B): flag=(b0>>6)&1, bpp=b0&0x3F, b1 skipped, s16 w, s16 h, u16 palcnt
      then palette palcnt x u16le RGB565, then h rows x ceil(w*bpp/8) pixel bytes.
Writes sample PNGs under ../png/ and a census JSON. Analysis-only.
"""
import json, math, pathlib, struct, sys, zlib, collections

RD = pathlib.Path('.analysis/rop4/analysis/records')
OUT = pathlib.Path(__file__).resolve().parents[5] / ".analysis" / "rop4" / "spec-scene"
PY = None

def load_manifest():
    with open('.analysis/rop4/assets/manifest.json', encoding='utf-8') as _f:
        return json.load(_f)

def s16(b, o): return struct.unpack_from('<h', b, o)[0]
def u16(b, o): return struct.unpack_from('<H', b, o)[0]

class Child:
    __slots__ = ('kind', 'w', 'h', 'bpp', 'flag', 'palcnt', 'palette', 'pixels',
                 'hdr', 'total', 'transparent_idx', 'raw')

def parse_gbm(buf):
    """Parse one GBM child payload; return Child or None (must consume exactly)."""
    if len(buf) < 4:
        return None
    b0 = buf[0]
    c = Child()
    c.raw = None
    if b0 == 0x42 and len(buf) > 1 and buf[1] == 0x4d:
        c.kind = 'bmp'; return c
    if b0 == 0x89 and buf[1:4] == b'PNG':
        c.kind = 'png'; return c
    if b0 < 0x80:
        c.kind = 'gbmA'
        c.flag = (b0 >> 4) & 1
        c.bpp = b0 & 0x0F
        c.palcnt = buf[1]
        c.w, c.h = u16(buf, 2), u16(buf, 4)
        hdr = 6
    else:
        c.kind = 'gbmB'
        c.flag = (b0 >> 6) & 1
        c.bpp = b0 & 0x3F
        c.w, c.h = u16(buf, 2), u16(buf, 4)
        c.palcnt = u16(buf, 6)
        hdr = 8
    if c.bpp not in (4, 8, 16) or c.w <= 0 or c.h <= 0:
        return None
    stride = (c.w * c.bpp + 7) // 8
    need = hdr + c.palcnt * 2 + stride * c.h
    if need != len(buf):
        return None
    pal = [u16(buf, hdr + 2 * i) for i in range(c.palcnt)]
    c.transparent_idx = next((i for i, p in enumerate(pal) if p == 0xF81F), -1)
    c.palette = pal
    c.pixels = buf[hdr + c.palcnt * 2:]
    c.hdr = need
    c.total = len(buf)
    return c

def parse_container(buf):
    if len(buf) < 8: return None
    n = struct.unpack_from('<I', buf, 0)[0]
    if not (1 <= n <= 64): return None
    cur = 4
    kids = []
    for _ in range(n):
        if cur + 4 > len(buf): return None
        ln = struct.unpack_from('<I', buf, cur)[0]
        if ln < 6 or cur + 4 + ln > len(buf): return None
        kids.append(buf[cur + 4: cur + 4 + ln])
        cur += 4 + ln
    if cur != len(buf): return None
    return kids

def rgb565_rgba(px):
    r = (px >> 11) & 0x1F; g = (px >> 5) & 0x3F; b = px & 0x1F
    return (r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)

def child_rgba(c):
    w, h = c.w, c.h
    img = bytearray(w * h * 4)
    stride = (w * c.bpp + 7) // 8
    for y in range(h):
        row = c.pixels[y * stride:(y + 1) * stride]
        if c.bpp == 16:
            for x in range(w):
                v = u16(row, 2 * x)
                o = (y * w + x) * 4
                if v == 0xF81F:
                    img[o:o + 4] = bytes(4)
                else:
                    img[o:o + 3] = bytes(rgb565_rgba(v)); img[o + 3] = 255
        else:
            per = 2 if c.bpp == 4 else 1
            for x in range(w):
                if c.bpp == 4:
                    byte = row[x >> 1]
                    idx = (byte >> 4) if (x & 1) == 0 else (byte & 0xF)  # high nibble first
                else:
                    idx = row[x]
                o = (y * w + x) * 4
                if c.bpp == 16 or idx >= len(c.palette):
                    return None
                v = c.palette[idx]
                if idx == c.transparent_idx or v == 0xF81F:
                    img[o:o + 4] = bytes(4)
                else:
                    img[o:o + 3] = bytes(rgb565_rgba(v)); img[o + 3] = 255
    return bytes(img)

def write_png(path, w, h, rgba):
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xFFFFFFFF)
    raw = b''.join(b'\x00' + rgba[y * w * 4:(y + 1) * w * 4] for y in range(h))
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(raw, 6))
           + chunk(b'IEND', b''))
    path.write_bytes(png)

def main():
    m = load_manifest()
    census = collections.Counter()
    details = {}
    fails = []
    png_done = 0
    targets = set(int(i) for i in (sys.argv[1:] or []))
    pngdir = OUT / 'png'
    pngdir.mkdir(exist_ok=True)
    for r in m['records']:
        if r['kind'] == 'ogg':
            census['ogg'] += 1
            continue
        b = (RD / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()
        name = r['name'] or f"rec{r['index']}"
        aid = None
        if name.startswith('df') and name.endswith('_0'):
            aid = int(name[2:-2])
        kids = parse_container(b)
        if kids is not None:
            kids_parsed = [parse_gbm(k) for k in kids]
            ok = all(k and k.kind.startswith('gbm') for k in kids_parsed)
            kinds = collections.Counter(k.kind if k else 'unparsed' for k in kids_parsed)
            census[f"container:{'exact' if ok else 'mixed'}"] += 1
            rec = {'mode': 'container', 'children': len(kids), 'kinds': dict(kinds)}
            kids_info = []
            for k, kb in zip(kids_parsed, kids):
                if k and k.kind.startswith('gbm'):
                    kids_info.append({'w': k.w, 'h': k.h, 'bpp': k.bpp, 'pal': k.palcnt,
                                      'flag': k.flag, 'gkind': k.kind, 'len': len(kb),
                                      'trans': k.transparent_idx})
                else:
                    kids_info.append({'len': len(kb), 'gkind': k['kind'] if k else 'unparsed',
                                      'head': kb[:6].hex() if k is None else ''})
            rec['kids'] = kids_info
            details[name] = rec
            if not ok:
                fails.append((name, 'container-child', kinds))
            if aid is not None and aid in targets and png_done < len(targets) * 8:
                for i, (k, kb) in enumerate(zip(kids_parsed, kids)):
                    if k and k.kind.startswith('gbm'):
                        im = child_rgba(k)
                        if im:
                            write_png(pngdir / f"{name}_c{i}.png", k.w, k.h, im)
                            png_done += 1
            continue
        k = parse_gbm(b)
        if k is not None and k.kind.startswith('gbm'):
            census['raw-single'] += 1
            details[name] = {'mode': 'raw', 'w': k.w, 'h': k.h, 'bpp': k.bpp, 'pal': k.palcnt,
                             'flag': k.flag, 'gkind': k.kind, 'len': len(b), 'trans': k.transparent_idx}
            if aid is not None and aid in targets:
                im = child_rgba(k)
                if im:
                    write_png(pngdir / f"{name}_r0.png", k.w, k.h, im)
                    png_done += 1
            continue
        if k is not None and k.kind in ('bmp', 'png'):
            census[f"raw-{k.kind}"] += 1
            details[name] = {'mode': 'raw', 'gkind': k.kind, 'len': len(b)}
            continue
        census['unclassified'] += 1
        fails.append((name, 'unclassified', b[:8].hex()))
    out = {'census': dict(census),
           'sizes': {}, 'records': details}
    for n, d in details.items():
        pass
    with open(OUT / 'images-census.json', 'w', encoding='utf-8') as _f:
        json.dump(out, _f, indent=1)
    print('CENSUS', dict(census))
    print('FAILS', len(fails))
    for f in fails[:25]:
        print('  ', f)
    print('png written:', sorted(p.name for p in pngdir.glob('*.png')))

if __name__ == '__main__':
    main()
