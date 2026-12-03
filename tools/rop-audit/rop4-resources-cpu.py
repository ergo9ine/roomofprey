#!/usr/bin/env python3
"""rop4-resources-cpu.py - pack 4 resource / content exactness vectors, produced by
RUNNING the native library (.analysis/rop4/native/libroomofprey4.arm32) under Unicorn
over the real VFS of roomofprey4_64bit_v6.apk (assets/data.vfs.mp3), never from the port.

    python3 tools/rop-audit/rop4-resources-cpu.py vfs      # APK VFS record walk (hash/size/sha256)
    python3 tools/rop-audit/rop4-resources-cpu.py census   # native getAssetSizeFromVFS + resource table
    python3 tools/rop-audit/rop4-resources-cpu.py images   # every GBM child: gbm2native + native drawRegion
    python3 tools/rop-audit/rop4-resources-cpu.py defs     # SP_LoadSprite over every sprite definition
    python3 tools/rop-audit/rop4-resources-cpu.py banks    # Scripts::init/Strings::init over 311 banks
    python3 tools/rop-audit/rop4-resources-cpu.py maps     # Objects::LoadObject over the 172 map files
    python3 tools/rop-audit/rop4-resources-cpu.py scenes   # resource ids requested by every scene load
    python3 tools/rop-audit/rop4-resources-cpu.py csv      # CSVData::LoadCsvData read coverage, 13 groups
    python3 tools/rop-audit/rop4-resources-cpu.py chars    # character sprite def/container id tables
    python3 tools/rop-audit/rop4-resources-cpu.py text     # UI string bank (t_ko) via getString
    python3 tools/rop-audit/rop4-resources-cpu.py audio    # SoundMgr id bounds + df%04d_0 names
    python3 tools/rop-audit/rop4-resources-cpu.py all

Writes tests/fixtures/rop4-parity-resources/<mode>-native.json (consumed by
tests/rop4-parity-resources.test.js).  The resource layer is NOT stubbed beyond the
Java/JNI boundary: SDKImpl::loadResourceData runs on the real "index" record,
SDKImpl::findResource / SDKInputStream::Load(int) / UtilMgr::UM_LoadRes resolve every
resource id natively; only CUSTOM_knlGetResourceID / MC_knlGetResource (the JNI
getUniqueNumberFromStrings + asset reader) are answered from the VFS with the native name
rule (tempLocalGetExactFilename @0x3dca4 strips one leading '/' or '\\\\', MIDAS name hash
@0xdebcc = djb2) -- tools census proves getAssetSizeFromVFS @0xdee90 returns the same
(offset,size) for all 2,205 named records.
"""
import hashlib
import json
import os
import struct
import sys
import time
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rop4_res_guest import ResGuest, ROOT, s32  # noqa: E402
from unicorn import UC_HOOK_CODE, UC_HOOK_MEM_READ  # noqa: E402

APK = os.path.join(ROOT, 'roomofprey4_64bit_v6.apk')
OUTDIR = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-resources')


def sha(b):
    return hashlib.sha256(bytes(b)).hexdigest()


def djb2(b):
    v = 5381
    for c in b:
        v = (v * 33 + c) & 0xffffffff
    return v


class Env(ResGuest):
    """ResGuest + the real VFS behind the platform boundary."""

    def __init__(self):
        super().__init__()
        with zipfile.ZipFile(APK) as _apk:
            self.vfs = vfs = _apk.read('assets/data.vfs.mp3')
        self.recs = []
        o = 0
        while o < len(vfs):
            h, s = struct.unpack_from('<II', vfs, o)
            self.recs.append((h, o + 8, s))
            o += 8 + s
        self.byhash = {}
        for i, (h, _, _) in enumerate(self.recs):
            self.byhash.setdefault(h, i)
        self.kern = kern = self.alloc(0x1000)
        self.w32(kern + 0x610, 7)
        self.w32(kern + 0x614, 0)
        self.w32(kern + 0x618, len(vfs))
        self.w32(kern + 0x4f4, 16)  # MC_grpCreateOffScreenFrameBuffer: 16-bit surfaces
        self.fp = self.alloc(16)
        self.pos = [0]
        self.stub('MIDASKernelManager::getInstance', lambda mu: self.ret(kern))
        self.stub('AndroidService::getInstance', lambda mu: self.ret(self.alloc(0x100)))
        self.plt_override('dup', lambda mu: 99)
        self.plt_override('fdopen', lambda mu: self.fp)
        self.plt_override('fclose', lambda mu: 0)

        def fseek(mu):
            off, wh = s32(self.reg(1)), self.reg(2)
            self.pos[0] = off if wh == 0 else self.pos[0] + off if wh == 1 else len(vfs) + off
            return 0

        def fread(mu):
            buf, sz, n = self.reg(0), self.reg(1), self.reg(2)
            k = min(sz * n, len(vfs) - self.pos[0])
            self.wr(buf, vfs[self.pos[0]:self.pos[0] + k])
            self.pos[0] += k
            return k // sz
        self.plt_override('fseek', fseek)
        self.plt_override('fread', fread)
        self.stub('MX_sdGetSize', lambda mu: self.ret(0))  # no SD-card override files

        def getrid(mu):
            name = self.cstr(self.reg(0))
            if name[:1] in (b'/', b'\\'):  # tempLocalGetExactFilename @0x3dca4
                name = name[1:]
            i = self.byhash.get(djb2(name))
            if i is None:
                self.ret(0xfffffff4)
                return
            if self.reg(1):
                self.w32(self.reg(1), self.recs[i][2])
            self.ret(i + 1)

        def getres(mu):
            rid, buf, sz = self.reg(0), self.reg(1), self.reg(2)
            _, o, s = self.recs[rid - 1]
            self.wr(buf, vfs[o:o + min(s, sz)])
            self.ret(0)
        self.stub('CUSTOM_knlGetResourceID', getrid)
        self.stub('MC_knlGetResource', getres)
        self.impl = self.alloc(0x2000)  # SDKImpl: [+0x18c] = 4 (RGB565)
        self.w32(self.impl + 0x18c, 4)
        cell = self.alloc(16)
        self.w32(cell, self.impl)
        self.stub('SDK::GetInstance', lambda mu: self.ret(cell))
        self.call('SDKImpl::loadResourceData', self.impl)
        with open(os.path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')) as _f:
            man = json.load(_f)
        self.rbyname = {r['name']: r for r in man['records'] if r.get('name')}

    def payload(self, rid):
        h, o, s = self.recs[self.rbyname['df%d_0' % rid]['index']]
        return self.vfs[o:o + s]


def container_kids(b):
    if len(b) < 8:
        return None
    n = struct.unpack_from('<I', b, 0)[0]
    if not 1 <= n <= 64:
        return None
    pos, kids = 4, []
    for _ in range(n):
        if pos + 4 > len(b):
            return None
        ln = struct.unpack_from('<I', b, pos)[0]
        if pos + 4 + ln > len(b) or ln < 6 or b[pos + 4] < 0x80:
            return None
        kids.append(b[pos + 4:pos + 4 + ln])
        pos += 4 + ln
    return kids if pos == len(b) else None


def raw_image_ok(b):
    if len(b) < 8 or b[0] < 0x80:
        return False
    bpp = b[0] & 0x3f
    w, h, pc = struct.unpack_from('<hhH', b, 2)
    if bpp not in (4, 8, 16) or w <= 0 or h <= 0:
        return False
    return 8 + pc * 2 + ((w * bpp + 7) // 8) * h == len(b)


def write(name, obj):
    os.makedirs(OUTDIR, exist_ok=True)
    p = os.path.join(OUTDIR, name)
    with open(p, 'w') as _f:
        json.dump(obj, _f, separators=(',', ':'))
    print('wrote', p, os.path.getsize(p), 'bytes')


# ----------------------------------------------------------------------------- census
def run_census(e):
    """MIDASKernelManager::getAssetSizeFromVFS @0xdee90 over every record name, the MIDAS
    name hash @0xdebcc, and SDKImpl::findResource @0x700bc over the real 'index' table."""
    sz = e.alloc(8)
    names = []
    for r in e.rbyname.values():
        nm = e.put_cstr(r['name'].encode())
        res = s32(e.call('MIDASKernelManager::getAssetSizeFromVFS', e.kern, nm, sz))
        names.append([r['name'], r['index'], res, e.r32(sz)])
    # name hash through the native routine (r1 = char*)
    hashes = []
    for r in e.rbyname.values():
        nm = e.put_cstr(r['name'].encode())
        hashes.append([r['name'], e.call(0xdebcc, 0, nm)])
    info = e.alloc(16)
    table = []
    for rid in range(2201):
        e.wr(info, b'\0' * 16)
        e.call('SDKImpl::findResource', e.impl, rid, info)
        table.append(list(struct.unpack('<III', e.rd(info, 12))))
    tail = []
    for rid in (2201, 2202, 5000):
        e.wr(info, b'\xff' * 16)
        e.call('SDKImpl::findResource', e.impl, rid, info)
        tail.append([rid] + list(struct.unpack('<III', e.rd(info, 12))))
    return {
        'source': 'MIDASKernelManager::getAssetSizeFromVFS @0xdee90, name hash @0xdebcc, SDKImpl::findResource @0x700bc over the real /index record (loadResourceData @0x70e90)',
        'vfsSha256': sha(e.vfs), 'records': len(e.recs),
        'lookup': names,   # [name, recordIndex, getAssetSizeFromVFS return (size or -err), payloadOffset]
        'hash': hashes,    # [name, native hash]
        'resourceTable': table,  # per resid: [fileNumber, offset, length]
        'resourceTableTail': tail,
        'resourceCount': e.r16(e.impl + 0x162),
    }


def run_vfs(e):
    """The APK's assets/data.vfs.mp3 walked record by record (u32 hash, u32 size, payload): the
    header offset, hash, size and payload sha256 of all 2,206 records, for the manifest census."""
    rows = []
    off = 0
    for i, (h, po, size) in enumerate(e.recs):
        rows.append([i, off, '%08x' % h, size, sha(e.vfs[po:po + size])])
        off = po + size
    assert off == len(e.vfs)
    return {'source': 'roomofprey4_64bit_v6.apk assets/data.vfs.mp3 (the file MIDASKernelManager::setVFSInfo @0xdebbc points getAssetSizeFromVFS/loadAssetFromVFS at)',
            'vfsSize': len(e.vfs), 'vfsSha256': sha(e.vfs), 'records': rows}


# ----------------------------------------------------------------------------- images
def dump_img(e, b):
    w, h = s32(e.r32(b)), s32(e.r32(b + 4))
    bpp, pc, st = e.r8(b + 0x32), e.r16(b + 0x34), e.r16(b + 0x36)
    pal = e.rd(e.r32(b + 0x38), pc * 2) if pc else b''
    pix = e.rd(e.r32(b + 0x3c), st * h)
    return dict(w=w, h=h, bpp=bpp, pc=pc, stride=st, flag=e.r8(b + 0x31), transp=e.r8(b + 0x30),
                key=e.r32(b + 0x2c), pal=pal, pix=pix)


SENT = 0x1234


def native_draw(e, kid_bytes):
    """Decode through the SDKImage ctor (gbm2native) and draw it with SDKGraphics::drawImage ->
    drawRegion @0x682a4 over a 0x1234-filled RGB565 surface (anchor 0, transform 0)."""
    mark = e.brk
    img = e.alloc(0x48)
    data = e.put(kid_bytes)
    e.call(0x6f4d8, img, data, 0, len(kid_bytes))   # SDKImage::SDKImage(signed char*, int, int)
    d = dump_img(e, img)
    tgt = e.alloc(0x48)
    e.call(0x6f808, tgt, d['w'], d['h'])            # SDKImage::SDKImage(int, int) offscreen
    g = e.call('SDKImage::getGraphics', tgt)
    fb = e.r32(tgt + 0x18)
    n = d['w'] * d['h']
    e.wr(e.r32(fb + 0x10), struct.pack('<H', SENT) * n)
    e.call(0x6cb20, g, img, 0, 0, 0)                # SDKGraphics::drawImage(SDKImage*, x, y, anchor)
    out = e.rd(e.r32(fb + 0x10), n * 2)
    e.reset_heap(mark)
    return d, out


def run_images(e):
    cnt = e.alloc(8)
    rows = []
    t0 = time.time()
    for rid in range(2201):
        if 1596 <= rid <= 1682:
            continue
        b = e.payload(rid)
        kids = container_kids(b)
        cls = 'c' if kids else ('r' if raw_image_ok(b) else None)
        if cls is None:
            continue
        kids = kids or [b]
        # native container walk: GrpMgr::CreateGbmMergerImgPtr -> LoadMergerImg per child
        walked = None
        if cls == 'c':
            mark = e.brk
            arr = e.call('GrpMgr::CreateGbmMergerImgPtr', cnt, rid)
            n = e.r16(cnt)
            walked = [dump_img(e, arr + i * 0x48) for i in range(n)]
            e.reset_heap(mark)
            assert n == len(kids), (rid, n, len(kids))
        for i, kb in enumerate(kids):
            d, out = native_draw(e, kb)
            if walked is not None:
                w = walked[i]
                assert (w['w'], w['h'], w['bpp'], w['pc'], w['pal'], w['pix']) == (d['w'], d['h'], d['bpp'], d['pc'], d['pal'], d['pix'])
            pal = struct.unpack('<%dH' % d['pc'], d['pal']) if d['pc'] else ()
            rows.append({
                'rid': rid, 'i': i, 'cls': cls, 'w': d['w'], 'h': d['h'], 'bpp': d['bpp'], 'flag': d['flag'],
                'pc': d['pc'], 'stride': d['stride'], 'key': d['key'], 'transp': d['transp'],
                'keyEntries': sum(1 for p in pal if p == 0xf81f),
                'palSha': sha(d['pal']), 'pixSha': sha(d['pix']), 'drawSha': sha(out),
                'transparentPx': sum(1 for k in range(0, len(out), 2) if out[k] == (SENT & 255) and out[k + 1] == (SENT >> 8)),
            })
    print('images', len(rows), 'children in', round(time.time() - t0, 1), 's')
    return {'source': 'SDKImage::SDKImage(signed char*,int,int) @0x6f4d8 -> gbm2native @0x719a8; GrpMgr::CreateGbmMergerImgPtr @0x9e96c; SDKGraphics::drawImage @0x6cb20 -> drawRegion @0x682a4 over a 0x1234 sentinel surface',
            'sentinel': SENT, 'children': rows}


# ----------------------------------------------------------------------------- sprite defs
def run_defs(e):
    memlog = []

    def mc(mu):
        d, s, n = e.reg(0), e.reg(1), e.reg(2)
        memlog.append((d, s, n))
        mu.mem_write(d, bytes(mu.mem_read(s, n)))
        return d
    e.plt_override('memcpy', mc)
    e.plt_override('memmove', mc)
    out = []
    for rid in range(2201):
        if 1596 <= rid <= 1682:
            continue
        b = e.payload(rid)
        if container_kids(b) or raw_image_ok(b):
            continue
        slot = e.alloc(0x60)
        del memlog[:]
        try:
            e.call(0xcaad0, 0, slot, rid, count=3_000_000)   # SpriteMgr::SP_LoadSprite(tag_Sprite*, short)
        except Exception:
            continue
        dst = e.r32(slot + 0x14)
        cp = [m for m in memlog if m[0] == dst]
        if not cp or cp[-1][2] != len(b):
            continue   # not a definition record: the native walk does not end on the record boundary
        subc, tab = e.r32(slot + 0xc), e.r32(slot + 0x10)
        nact = e.r8(slot + 8)
        actions = []
        for a in range(nact):
            sc = e.r8(subc + a)
            subs = []
            for s in range(max(0, sc - 256 if sc >= 128 else sc)):
                qc = e.r8(tab + a * 0x14 + s)
                offs = []
                if qc:
                    arr = e.r32(tab + a * 0x14 + 4 + s * 4)
                    offs = [e.r32(arr + 4 * q) for q in range(qc)]
                subs.append([qc, offs])
            actions.append([sc, subs])
        hi, lo = e.r8(slot + 0x18), e.r8(slot + 0x2c)
        trailer = []
        if hi and not lo:   # per-action value of the last sub's first sequence (+3 words unless 0x7fff)
            for a in range(nact):
                v = struct.unpack('<h', e.rd(e.r32(slot + 0x1c) + a * 2, 2))[0]
                tr = [v]
                if v != 0x7fff:
                    tr += [struct.unpack('<h', e.rd(e.r32(slot + o) + a * 2, 2))[0] for o in (0x20, 0x24, 0x28)]
                trailer.append(tr)
        rel = [struct.unpack('<h', e.rd(e.r32(slot + 4) + 2 * i, 2))[0] for i in range(max(0, s32(e.r32(slot))))]
        # SpriteMgr accessors on the loaded slot: SP_GetActionCnt @0xc996c, SP_GetMaxFrame @0xc993c
        # (seqCount-1 of (action, sub)), SP_GetColX/Y/W/H @0xc9974/0xc9994/0xc99b4/0xc99d4 (action).
        acc = {'actionCnt': ((e.call(0xc996c, 0, slot) & 0xff) ^ 0x80) - 0x80, 'maxFrame': [], 'col': []}
        for a in range(nact):
            acc['maxFrame'].append([((e.call(0xc993c, 0, slot, a, sub) & 0xff) ^ 0x80) - 0x80 for sub in range(4)])
            if hi and not lo:
                acc['col'].append([((e.call(f, 0, slot, a) & 0xffff) ^ 0x8000) - 0x8000 for f in (0xc9974, 0xc9994, 0xc99b4, 0xc99d4)])
        out.append({'rid': rid, 'size': len(b), 'sha256': sha(b), 'consumed': cp[-1][2], 'hi': hi, 'lo': lo,
                    'rel': rel, 'nact': nact, 'actions': actions, 'trailer': trailer, 'acc': acc})
    print('defs', len(out))
    return {'source': 'SpriteMgr::SP_LoadSprite @0xcaad0 (SP_LoadSpriteRes @0xcb094 helper); a record is a definition iff the native walk ends exactly on its last byte',
            'defs': out}


# ----------------------------------------------------------------------------- script banks
def run_banks(e):
    with open(os.path.join(ROOT, 'public', 'assets4', 'scenario.json')) as _f:
        sc = json.load(_f)
    ids = [b['assetId'] for b in sc['scenes'] + sc['systemBanks']]
    out = []
    for aid in ids:
        b = e.payload(aid)
        mark = e.brk
        data = e.put(b)
        w0, w1, w2 = b[0], b[1], b[2]
        s1, s2, s3 = e.alloc(0x40), e.alloc(0x40), e.alloc(0x40)
        pos = 3 + 4   # EventMgr::onInitScene @0x7ddbc returns 4 (the 4-byte scene map record)
        n1 = e.call('Interpreter::Scripts::init', s1, data + pos, w0, 0)
        pos += n1
        n2 = e.call('Interpreter::Scripts::init', s2, data + pos, w1, 0)
        pos += n2
        e.call('Interpreter::Strings::init', s3, data + pos, w2)

        def scripts(s):
            n = e.r32(s)
            cum = struct.unpack('<%dH' % (n + 1), e.rd(e.r32(s + 4), 2 * (n + 1)))
            blob = e.rd(e.r32(s + 0xc), cum[-1]) if cum[-1] else b''
            return [sha(blob[cum[i]:cum[i + 1]]) for i in range(n)], cum[-1]
        c1, t1 = scripts(s1)
        c2, t2 = scripts(s2)
        ns = e.r32(s3)
        lens = struct.unpack('<%dI' % ns, e.rd(e.r32(s3 + 4), 4 * ns)) if ns else ()
        blob = e.rd(e.r32(s3 + 8), sum(x + 1 for x in lens)) if ns else b''
        strs, p = [], 0
        for ln in lens:
            strs.append(sha(blob[p:p + ln + 1]))   # string + the NUL the loader appends
            p += ln + 1
        consumed = 7 + n1 + n2 + 1 + ns * (2 if w2 > 1 else 1) + sum(lens) if ns else 7 + n1 + n2 + 1
        out.append({'asset': aid, 'size': len(b), 'consumed': consumed, 'widths': [w0, w1, w2],
                    'first': {'n': len(c1), 'bytes': t1, 'sha': c1}, 'second': {'n': len(c2), 'bytes': t2, 'sha': c2},
                    'strings': {'n': ns, 'lens': list(lens), 'sha': strs}})
        e.reset_heap(mark)
    print('banks', len(out))
    return {'source': 'Interpreter::Scripts::init @0xa04f4 (x2) + Interpreter::Strings::init @0xa03e8, as called by Interpreter::open @0xa0e04 after EventMgr::onInitScene @0x7ddbc (=4)',
            'banks': out}


# ----------------------------------------------------------------------------- map files
def run_maps_full(e):
    """Objects::LoadObject writes the five record counts into the Map struct (bytes +0 col,
    +1 ncol, +2 zones, +3 doors, +4 par: @0xbd600/@0xbd828/@0xbd360/@0xbd7a0/@0xbd9a4);
    with the scene global's Map pointer null they land at address 0..4, which is read back."""
    out = []
    for rid in range(172):
        mark = e.brk
        b = e.payload(rid)
        data = e.put(b)
        obj = e.alloc(0x2c)
        e.call(0xbb378, obj)
        e.wr(0, b'\0' * 8)  # a fresh Map per scene (Scene::FreeScene @0xaa9bc deletes it; Map::Map @0xa91a0 zeroes it)
        mx = [0]

        def hk(mu, acc, addr, size, val, _):
            mx[0] = max(mx[0], addr - data + size)
        h = e.uc.hook_add(UC_HOOK_MEM_READ, hk, begin=data, end=data + len(b) - 1)
        e.uc.ctl_flush_tb()   # hooks added after code was translated need a TB flush
        e.call(0xbcf78, obj, data, 0)
        e.uc.hook_del(h)
        mb = e.rd(0, 5)
        cnt = {'col': mb[0], 'ncol': mb[1], 'zones': mb[2], 'doors': mb[3], 'par': mb[4]}

        def s16(off):
            return struct.unpack('<h', e.rd(off, 2))[0]

        def recs(off, n, stride, fields):
            base = e.r32(obj + off)
            return [[s16(base + i * stride + f) for f in fields] for i in range(n)]
        rec = {
            'doors': recs(0, cnt['doors'], 0x1c, [0, 2, 0x16, 0x18, 0x14]),
            'zones': recs(4, cnt['zones'], 0x1c, [0, 2, 0x16, 0x18, 0x14]),
            'col': recs(8, cnt['col'], 0x1c, [0, 2, 4, 0x14]),
            'ncol': recs(0xc, cnt['ncol'], 0x1c, [0, 2, 4]),
            'par': recs(0x10, cnt['par'], 0x18, [0, 2, 4]),
        }
        out.append({'rid': rid, 'size': len(b), 'readExtent': mx[0], 'n': [e.r16(obj + 0x26 + 2 * i) for i in range(3)], 'counts': cnt, 'rec': rec})
        e.reset_heap(mark)
    print('maps', len(out))
    return {'source': 'Objects::LoadObject @0xbcf78 (+ BaseObj/ZoneObj setters @0xbb090-0xbb1a4): X,Y,imgIdx,evtIdx,W,H of every placement record; readExtent = highest map-file byte the loader read',
            'fieldOrder': {'doors': 'x,y,w,h,evt', 'zones': 'x,y,w,h,evt', 'col': 'x,y,img,evt', 'ncol': 'x,y,img', 'par': 'x,y,img'},
            'maps': out}


# ----------------------------------------------------------------------------- scene resource sets
def run_scenes(e):
    """Every resource id a scene load requests: Scene::LoadScene @0xab4bc loads df<172+id> (the
    bank), its A-band map file df<[b3]> through Objects::LoadObject @0xbcf78 (which loads the colAni /
    ncolAni / par sprite definitions + image containers) and the background df<0x1e4+s8(b6)>
    (Map::LoadMapImage @0xaac30 -> GrpMgr::LoadGbm). Captured at the single resource entry points
    SDKInputStream::Load(int) @0x73d58 and SDKInputStream::loadGbmMergerObject @0x73af0."""
    loads = []

    def h1(mu, a, sz, _):
        loads.append(e.reg(1))

    def h2(mu, a, sz, _):
        loads.append(e.reg(0))
    e.uc.hook_add(UC_HOOK_CODE, h1, begin=0x73d58, end=0x73d58)
    e.uc.hook_add(UC_HOOK_CODE, h2, begin=0x73af0, end=0x73af0)
    e.uc.ctl_flush_tb()
    out = []
    for sid in range(311):
        bank = e.payload(172 + sid)
        if len(bank) <= 10 and not any(bank):
            continue   # df436: 10 zero bytes, not a room
        mapfile, bg = bank[3], (bank[6] - 256 if bank[6] >= 128 else bank[6])
        del loads[:]
        mark = e.brk
        data = e.put(e.payload(mapfile))
        obj = e.alloc(0x2c)
        e.call(0xbb378, obj)
        e.call(0xbcf78, obj, data, 0)
        e.call(0x73fa0, 0x1e4 + bg)          # SDKInputStream::loadImageObject (GrpMgr::LoadGbm)
        out.append({'scene': sid, 'bank': 172 + sid, 'mapFile': mapfile, 'bg': bg, 'resources': sorted(set(loads))})
        e.reset_heap(mark)
    return {'source': 'Objects::LoadObject @0xbcf78 + Map::LoadMapImage @0xaac30 resource requests (SDKInputStream::Load(int) @0x73d58, loadGbmMergerObject @0x73af0) per scene id 0..310', 'scenes': out}


# ----------------------------------------------------------------------------- CSV catalogs
LAY = {0: 'b b b b b t t', 1: 's s s s', 2: 's s s', 3: 'b s b t t t t', 4: 'b b t b t', 5: 'b b b b b t t',
       6: 'b b t t t t s', 7: 't t b', 8: 'b t s', 9: 'b t s s', 10: 't t', 11: ' '.join(['b'] * 18), 12: 'b b t t t t'}


def run_csv(e):
    rng = [0, 0]
    reads, s16calls, memcpys = [], [], []

    def after_load(mu, a, sz, _):
        rng[0] = e.reg(0)
    e.uc.hook_add(UC_HOOK_CODE, after_load, begin=0x4f8e8, end=0x4f8e8)

    def on_read(mu, acc, addr, size, val, _):
        if rng[0] and rng[0] <= addr < rng[1]:
            reads.append((addr - rng[0], size))
    e.uc.hook_add(UC_HOOK_MEM_READ, on_read, begin=e.HEAP, end=e.HEAP + e.HEAP_SIZE)

    def on_s16(mu, a, sz, _):
        if rng[0] and rng[0] <= e.reg(0) < rng[1]:
            s16calls.append(e.reg(0) - rng[0] + e.reg(1))
    e.uc.hook_add(UC_HOOK_CODE, on_s16, begin=0xd2818, end=0xd2818)

    def mc(mu):
        d, s, n = e.reg(0), e.reg(1), e.reg(2)
        if rng[0] and rng[0] <= s < rng[1]:
            memcpys.append((s - rng[0], n))
        mu.mem_write(d, bytes(mu.mem_read(s, n)))
        return d
    e.plt_override('memcpy', mc)
    e.uc.ctl_flush_tb()
    out = []
    for i in range(13):
        obj = e.alloc(0x400)
        e.call(0x4fa44, obj)                            # CSVData::CSVData()
        b = e.payload(1582 + i)
        rng[0] = 0
        reads.clear(); s16calls.clear(); memcpys.clear()

        def fix(mu, a, sz, _):
            rng[1] = e.reg(0) + len(b)
        h = e.uc.hook_add(UC_HOOK_CODE, fix, begin=0x4f8e8, end=0x4f8e8)
        e.uc.ctl_flush_tb()
        e.call(0x4f8bc, obj, i)                         # CSVData::LoadCsvData(signed char)
        e.uc.hook_del(h)
        covered = set()
        for o, s in reads:
            covered.update(range(o, o + s))
        for o, n in memcpys:
            covered.update(range(o, o + n))
        out.append({'group': i, 'asset': 1582 + i, 'size': len(b), 'header': struct.unpack_from('<h', b, 0)[0],
                    'covered': len(covered), 'maxRead': max(covered) + 1,
                    'coveredSha': sha(','.join(map(str, sorted(covered))).encode()),
                    's16Offsets': s16calls[:], 'layout': LAY[i]})
    return {'source': 'CSVData::LoadCsvData @0x4f8bc -> Set_* @0x4e220-0x4f110: every record byte the loader reads (direct loads, UM_ByteToInt16 @0xd2818 offsets, Set_Text @0x4e4f0 memcpy ranges)',
            'groups': out}


# ----------------------------------------------------------------------------- character sprites
def run_chars(e):
    """SpriteMgr::SP_GetCharSprIdx @0xc978c (definition id of a character sprite) and
    SP_GetCharGbmIdx @0xc97d8 (image container id table, 9 characters x 4 variants), swept over
    the whole signed-char argument domain (-128..127, sign-extended in the register); only the
    non -1 answers are stored (every other argument pair answers -1)."""
    g = e.r32(0xf1b58 + 0x270)   # the global SP_GetCharSprIdx reads [+0x16] from
    spr = {}
    for flag in (0, 1, 2, 255):
        e.w8(g + 0x16, flag)
        spr[str(flag)] = [[c, r] for c in range(-128, 128) for r in [s32(e.call(0xc978c, 0, c & 0xffffffff))] if r != -1]
    gbm = []
    for c in range(-128, 128):
        for v in range(-128, 128):
            r = s32(e.call(0xc97d8, 0, c & 0xffffffff, v & 0xffffffff))
            if r != -1:
                gbm.append([c, v, r])
    return {'source': 'SpriteMgr::SP_GetCharSprIdx @0xc978c (def = 0x690+6 when [G+0x16]==1 else 0x690+0xf, plus the character) and SP_GetCharGbmIdx @0xc97d8 (jump table + 9x4 u32 container ids)',
            'domain': 'signed char -128..127 for every argument', 'spr': spr, 'gbm': gbm}


# ----------------------------------------------------------------------------- UI string bank
def run_text(e):
    """GameImpl::dynamic_ctor @0x98b50 boots the UI strings with UM_InitMultiText(1) (Korean,
    constant) -> loadTextHeader(df1595) -> SDKUtils::loadStringsChunk(i) (reads the `t_ko`
    record) -> SDKUtils::getString @0x77748; every string id is read back natively."""
    e.call(0xd2a84, 1)
    impl = e.impl
    nch = e.r8(impl + 0x3d)
    tab = e.r32(impl + 0x1c)
    counts = [e.r16(tab + 2 * i) for i in range(nch)]
    for c in range(nch):
        e.call(0x77ee4, c)
    strings = []
    for i in range(sum(counts)):
        p = e.call(0x77748, i, 0)
        ptr, off, ln = e.r32(p), e.r32(p + 4), e.r16(p + 8)
        chars = struct.unpack('<%dH' % ln, e.rd(ptr + off, ln * 2)) if ln else ()
        strings.append(''.join(map(chr, chars)))
    return {'source': 'UtilMgr::UM_InitMultiText @0xd2a84 (language 1 = the constant GameImpl::dynamic_ctor passes @0x98b70), SDKUtils::loadTextHeader @0x779d4, loadStringsChunk @0x77ee4, getString @0x77748',
            'language': e.r8(impl + 0x48), 'languageNames': [e.cstr(e.r32(e.r32(impl + 0x18) + 4 * i), 8).decode() for i in range(e.r8(impl + 0x49))],
            'chunkCounts': counts, 'strings': strings}


# ----------------------------------------------------------------------------- audio
def run_audio(e):
    def pred(sym):
        return [i for i in range(0, 2300) if e.call(sym, 0, i) & 0xff]
    bgm, eff, menu = pred('SoundMgr::IsBGSound'), pred('SoundMgr::IsEffSound'), pred('SoundMgr::IsMenuSound')
    names = []
    for rid in range(1596, 1683):
        nm = ('df%04d_0' % rid).encode()
        names.append([rid, nm.decode(), '%08x' % djb2(nm), e.rbyname['df%d_0' % rid]['hash'],
                      e.rbyname['df%d_0' % rid]['sha256']])
    fmt = e.cstr(0xe7ca0).decode()
    clip = e.cstr(0xe7c90).decode()
    return {'source': 'SoundMgr::IsBGSound @0xc90e0 / IsEffSound @0xc90fc / IsMenuSound @0xc9118 swept over ids 0..2299; SM_LoadBGMSound @0xc91ac and SM_LoadEffectSound @0xc923c file-name format',
            'bgm': [bgm[0], bgm[-1], len(bgm)], 'effect': [eff[0], eff[-1], len(eff)],
            'menuFrom': menu[0], 'menuCount': len(menu), 'nameFormat': fmt, 'clipType': clip, 'names': names}


def main():
    modes = sys.argv[1:] or ['all']
    if modes == ['all']:
        modes = ['vfs', 'census', 'images', 'defs', 'banks', 'maps', 'scenes', 'csv', 'text', 'chars', 'audio']
    e = Env()
    for m in modes:
        if m == 'vfs':
            write('vfs-native.json', run_vfs(e))
        elif m == 'census':
            write('census-native.json', run_census(e))
        elif m == 'images':
            write('images-native.json', run_images(e))
        elif m == 'defs':
            write('defs-native.json', run_defs(e))
        elif m == 'banks':
            write('banks-native.json', run_banks(e))
        elif m == 'maps':
            write('maps-native.json', run_maps_full(e))
        elif m == 'scenes':
            write('scenes-native.json', run_scenes(e))
        elif m == 'csv':
            write('csv-native.json', run_csv(e))
        elif m == 'chars':
            write('chars-native.json', run_chars(e))
        elif m == 'text':
            write('text-native.json', run_text(e))
        elif m == 'audio':
            write('audio-native.json', run_audio(e))
        else:
            raise SystemExit('unknown mode ' + m)


if __name__ == '__main__':
    main()
