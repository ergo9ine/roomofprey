#!/usr/bin/env python3
"""rop4_dex_dis.py - a small Dalvik (.dex) reader + disassembler for the launcher classes of the RoP APKs
(`roomofprey4_64bit_v6.apk` -> `classes.dex`): list classes / methods and disassemble one method with its
string / type / field / method references resolved. Read-only; written for the pack-4 audit of the audio
bridge (clamps, gain override), vibration, orientation and the activity lifecycle (no external dex tools
exist on the audit host).

    python3 tools/rop-audit/rop4_dex_dis.py classes                 # all class descriptors
    python3 tools/rop-audit/rop4_dex_dis.py methods <class-substr>  # methods of matching classes
    python3 tools/rop-audit/rop4_dex_dis.py dis <class-substr> [<method-substr>]
    python3 tools/rop-audit/rop4_dex_dis.py strings <substr>
"""
import os
import re
import struct
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
APK = os.path.join(ROOT, 'roomofprey4_64bit_v6.apk')

# opcode -> (mnemonic, format)
OPS = {}


def _reg(rng, name, fmt):
    for i, n in enumerate(name if isinstance(name, list) else [name]):
        pass


def _fill():
    t = {
        0x00: ('nop', '10x'), 0x01: ('move', '12x'), 0x02: ('move/from16', '22x'), 0x03: ('move/16', '32x'),
        0x04: ('move-wide', '12x'), 0x05: ('move-wide/from16', '22x'), 0x06: ('move-wide/16', '32x'),
        0x07: ('move-object', '12x'), 0x08: ('move-object/from16', '22x'), 0x09: ('move-object/16', '32x'),
        0x0a: ('move-result', '11x'), 0x0b: ('move-result-wide', '11x'), 0x0c: ('move-result-object', '11x'),
        0x0d: ('move-exception', '11x'), 0x0e: ('return-void', '10x'), 0x0f: ('return', '11x'),
        0x10: ('return-wide', '11x'), 0x11: ('return-object', '11x'), 0x12: ('const/4', '11n'),
        0x13: ('const/16', '21s'), 0x14: ('const', '31i'), 0x15: ('const/high16', '21h'),
        0x16: ('const-wide/16', '21s'), 0x17: ('const-wide/32', '31i'), 0x18: ('const-wide', '51l'),
        0x19: ('const-wide/high16', '21h'), 0x1a: ('const-string', '21c'), 0x1b: ('const-string/jumbo', '31c'),
        0x1c: ('const-class', '21c'), 0x1d: ('monitor-enter', '11x'), 0x1e: ('monitor-exit', '11x'),
        0x1f: ('check-cast', '21c'), 0x20: ('instance-of', '22c'), 0x21: ('array-length', '12x'),
        0x22: ('new-instance', '21c'), 0x23: ('new-array', '22c'), 0x24: ('filled-new-array', '35c'),
        0x25: ('filled-new-array/range', '3rc'), 0x26: ('fill-array-data', '31t'), 0x27: ('throw', '11x'),
        0x28: ('goto', '10t'), 0x29: ('goto/16', '20t'), 0x2a: ('goto/32', '30t'), 0x2b: ('packed-switch', '31t'),
        0x2c: ('sparse-switch', '31t'), 0x2d: ('cmpl-float', '23x'), 0x2e: ('cmpg-float', '23x'),
        0x2f: ('cmpl-double', '23x'), 0x30: ('cmpg-double', '23x'), 0x31: ('cmp-long', '23x'),
    }
    for i, n in enumerate(['if-eq', 'if-ne', 'if-lt', 'if-ge', 'if-gt', 'if-le']):
        t[0x32 + i] = (n, '22t')
    for i, n in enumerate(['if-eqz', 'if-nez', 'if-ltz', 'if-gez', 'if-gtz', 'if-lez']):
        t[0x38 + i] = (n, '21t')
    sfx = ['', '-wide', '-object', '-boolean', '-byte', '-char', '-short']
    for i, s in enumerate(sfx):
        t[0x44 + i] = ('aget' + s, '23x')
        t[0x4b + i] = ('aput' + s, '23x')
        t[0x52 + i] = ('iget' + s, '22c')
        t[0x59 + i] = ('iput' + s, '22c')
        t[0x60 + i] = ('sget' + s, '21c')
        t[0x67 + i] = ('sput' + s, '21c')
    for i, n in enumerate(['invoke-virtual', 'invoke-super', 'invoke-direct', 'invoke-static', 'invoke-interface']):
        t[0x6e + i] = (n, '35c')
        t[0x74 + i] = (n + '/range', '3rc')
    un = ['neg-int', 'not-int', 'neg-long', 'not-long', 'neg-float', 'neg-double', 'int-to-long', 'int-to-float',
          'int-to-double', 'long-to-int', 'long-to-float', 'long-to-double', 'float-to-int', 'float-to-long',
          'float-to-double', 'double-to-int', 'double-to-long', 'double-to-float', 'int-to-byte', 'int-to-char',
          'int-to-short']
    for i, n in enumerate(un):
        t[0x7b + i] = (n, '12x')
    binop = ['add', 'sub', 'mul', 'div', 'rem', 'and', 'or', 'xor', 'shl', 'shr', 'ushr']
    k = 0x90
    for ty in ('int', 'long'):
        for b in binop:
            t[k] = (f'{b}-{ty}', '23x')
            k += 1
    for ty in ('float', 'double'):
        for b in binop[:5]:
            t[k] = (f'{b}-{ty}', '23x')
            k += 1
    k = 0xb0
    for ty in ('int', 'long'):
        for b in binop:
            t[k] = (f'{b}-{ty}/2addr', '12x')
            k += 1
    for ty in ('float', 'double'):
        for b in binop[:5]:
            t[k] = (f'{b}-{ty}/2addr', '12x')
            k += 1
    for i, n in enumerate(['add', 'rsub', 'mul', 'div', 'rem', 'and', 'or', 'xor']):
        t[0xd0 + i] = (f'{n}-int/lit16', '22s')
    for i, n in enumerate(['add', 'rsub', 'mul', 'div', 'rem', 'and', 'or', 'xor', 'shl', 'shr', 'ushr']):
        t[0xd8 + i] = (f'{n}-int/lit8', '22b')
    t[0xfa] = ('invoke-polymorphic', '45cc')
    t[0xfb] = ('invoke-polymorphic/range', '4rcc')
    t[0xfc] = ('invoke-custom', '35c')
    t[0xfd] = ('invoke-custom/range', '3rc')
    t[0xfe] = ('const-method-handle', '21c')
    t[0xff] = ('const-method-type', '21c')
    OPS.update(t)


_fill()

SIZES = {'10x': 1, '12x': 1, '11n': 1, '11x': 1, '10t': 1, '20t': 2, '22x': 2, '21t': 2, '21s': 2, '21h': 2, '21c': 2,
         '23x': 2, '22b': 2, '22t': 2, '22s': 2, '22c': 2, '30t': 3, '32x': 3, '31i': 3, '31t': 3, '31c': 3,
         '35c': 3, '3rc': 3, '51l': 5, '45cc': 4, '4rcc': 4}


def uleb(d, p):
    r = 0
    s = 0
    while True:
        b = d[p]
        p += 1
        r |= (b & 0x7f) << s
        if not b & 0x80:
            return r, p
        s += 7


def mutf8(d, p):
    _, p = uleb(d, p)
    e = d.index(b'\0', p)
    return d[p:e].decode('utf8', 'replace')


class Dex:
    def __init__(self, data):
        self.d = d = data
        (self.string_ids_size, self.string_ids_off, self.type_ids_size, self.type_ids_off, self.proto_ids_size,
         self.proto_ids_off, self.field_ids_size, self.field_ids_off, self.method_ids_size, self.method_ids_off,
         self.class_defs_size, self.class_defs_off) = struct.unpack_from('<12I', d, 0x38)
        self._strings = {}

    def string(self, i):
        if i not in self._strings:
            off = struct.unpack_from('<I', self.d, self.string_ids_off + 4 * i)[0]
            self._strings[i] = mutf8(self.d, off)
        return self._strings[i]

    def type(self, i):
        return self.string(struct.unpack_from('<I', self.d, self.type_ids_off + 4 * i)[0])

    def proto(self, i):
        shorty, ret, params = struct.unpack_from('<III', self.d, self.proto_ids_off + 12 * i)
        plist = []
        if params:
            n = struct.unpack_from('<I', self.d, params)[0]
            plist = [self.type(struct.unpack_from('<H', self.d, params + 4 + 2 * k)[0]) for k in range(n)]
        return f"({''.join(plist)}){self.type(ret)}"

    def field(self, i):
        c, t, n = struct.unpack_from('<HHI', self.d, self.field_ids_off + 8 * i)
        return f'{self.type(c)}->{self.string(n)}:{self.type(t)}'

    def method(self, i):
        c, p, n = struct.unpack_from('<HHI', self.d, self.method_ids_off + 8 * i)
        return f'{self.type(c)}->{self.string(n)}{self.proto(p)}'

    def classes(self):
        for i in range(self.class_defs_size):
            cidx, acc, sup, ifs, src, ann, cdata, sval = struct.unpack_from('<8I', self.d, self.class_defs_off + 32 * i)
            yield {'idx': i, 'name': self.type(cidx), 'acc': acc, 'super': self.type(sup) if sup != 0xffffffff else None,
                   'data': cdata}

    def class_methods(self, c):
        if not c['data']:
            return
        d = self.d
        p = c['data']
        sf, p = uleb(d, p)
        inf, p = uleb(d, p)
        dm, p = uleb(d, p)
        vm, p = uleb(d, p)
        for _ in range(sf + inf):
            _, p = uleb(d, p)
            _, p = uleb(d, p)
        for kind, n in (('direct', dm), ('virtual', vm)):
            idx = 0
            for _ in range(n):
                diff, p = uleb(d, p)
                idx += diff
                acc, p = uleb(d, p)
                code, p = uleb(d, p)
                yield {'kind': kind, 'name': self.method(idx), 'acc': acc, 'code': code}

    def code(self, off):
        regs, ins, outs, tries, dbg, size = struct.unpack_from('<HHHHII', self.d, off)
        return {'regs': regs, 'ins': ins, 'outs': outs, 'size': size, 'insns': off + 16}

    def disasm(self, off):
        c = self.code(off)
        d = self.d
        pos = 0
        out = []
        base = c['insns']

        def u16(i):
            return struct.unpack_from('<H', d, base + 2 * i)[0]

        def s16(i):
            return struct.unpack_from('<h', d, base + 2 * i)[0]

        def u32(i):
            return u16(i) | (u16(i + 1) << 16)

        def s32(i):
            v = u32(i)
            return v - (1 << 32) if v & 0x80000000 else v
        while pos < c['size']:
            w = u16(pos)
            op = w & 0xff
            if w in (0x0100, 0x0200, 0x0300):  # payload pseudo-ops
                if w == 0x0100:
                    n = u16(pos + 1)
                    first = s32(pos + 2)
                    tg = [s32(pos + 4 + 2 * k) for k in range(n)]
                    out.append((pos, f'packed-switch-payload first={first} targets={tg}'))
                    pos += 4 + 2 * n
                elif w == 0x0200:
                    n = u16(pos + 1)
                    keys = [s32(pos + 2 + 2 * k) for k in range(n)]
                    tg = [s32(pos + 2 + 2 * n + 2 * k) for k in range(n)]
                    out.append((pos, f'sparse-switch-payload {dict(zip(keys, tg))}'))
                    pos += 2 + 4 * n
                else:
                    width = u16(pos + 1)
                    n = u32(pos + 2)
                    out.append((pos, f'fill-array-data-payload width={width} n={n}'))
                    pos += 4 + (width * n + 1) // 2
                continue
            name, fmt = OPS.get(op, (f'op{op:02x}', '10x'))
            sz = SIZES[fmt]
            a = (w >> 8) & 0xf
            b = (w >> 12) & 0xf
            aa = (w >> 8) & 0xff
            txt = ''
            if fmt == '10x':
                txt = ''
            elif fmt == '12x':
                txt = f'v{a}, v{b}'
            elif fmt == '11n':
                v = b - 16 if b & 8 else b
                txt = f'v{a}, #{v}'
            elif fmt == '11x':
                txt = f'v{aa}'
            elif fmt == '10t':
                v = aa - 256 if aa & 0x80 else aa
                txt = f':{pos + v:04x}'
            elif fmt == '20t':
                txt = f':{pos + s16(pos + 1):04x}'
            elif fmt == '22x':
                txt = f'v{aa}, v{u16(pos + 1)}'
            elif fmt == '21t':
                txt = f'v{aa}, :{pos + s16(pos + 1):04x}'
            elif fmt == '21s':
                txt = f'v{aa}, #{s16(pos + 1)}'
            elif fmt == '21h':
                v = s16(pos + 1)
                txt = f'v{aa}, #{v}<<{16 if name == "const/high16" else 48}'
            elif fmt == '21c':
                k = u16(pos + 1)
                if name.startswith('const-string'):
                    txt = f'v{aa}, "{self.string(k)}"'
                elif name in ('const-class', 'check-cast', 'new-instance'):
                    txt = f'v{aa}, {self.type(k)}'
                elif name.startswith('sget') or name.startswith('sput'):
                    txt = f'v{aa}, {self.field(k)}'
                else:
                    txt = f'v{aa}, @{k}'
            elif fmt == '23x':
                txt = f'v{aa}, v{u16(pos + 1) & 0xff}, v{u16(pos + 1) >> 8}'
            elif fmt == '22b':
                v = u16(pos + 1) >> 8
                v = v - 256 if v & 0x80 else v
                txt = f'v{aa}, v{u16(pos + 1) & 0xff}, #{v}'
            elif fmt == '22t':
                txt = f'v{a}, v{b}, :{pos + s16(pos + 1):04x}'
            elif fmt == '22s':
                txt = f'v{a}, v{b}, #{s16(pos + 1)}'
            elif fmt == '22c':
                k = u16(pos + 1)
                if name.startswith('iget') or name.startswith('iput'):
                    txt = f'v{a}, v{b}, {self.field(k)}'
                else:
                    txt = f'v{a}, v{b}, {self.type(k)}'
            elif fmt == '30t':
                txt = f':{pos + s32(pos + 1):04x}'
            elif fmt == '32x':
                txt = f'v{u16(pos + 1)}, v{u16(pos + 2)}'
            elif fmt == '31i':
                txt = f'v{aa}, #{s32(pos + 1)}'
            elif fmt == '31t':
                txt = f'v{aa}, :{pos + s32(pos + 1):04x}'
            elif fmt == '31c':
                txt = f'v{aa}, "{self.string(u32(pos + 1))}"'
            elif fmt == '35c':
                cnt = (w >> 12) & 0xf
                k = u16(pos + 1)
                r = u16(pos + 2)
                regs = [r & 0xf, (r >> 4) & 0xf, (r >> 8) & 0xf, (r >> 12) & 0xf, a]
                regs = regs[:cnt]
                ref = self.type(k) if name.startswith('filled-new-array') else self.method(k)
                txt = '{' + ', '.join(f'v{x}' for x in regs) + '}, ' + ref
            elif fmt == '3rc':
                cnt = aa
                k = u16(pos + 1)
                first = u16(pos + 2)
                ref = self.type(k) if name.startswith('filled-new-array') else self.method(k)
                txt = '{' + ', '.join(f'v{first + i}' for i in range(cnt)) + '}, ' + ref
            elif fmt == '51l':
                v = u16(pos + 1) | (u16(pos + 2) << 16) | (u16(pos + 3) << 32) | (u16(pos + 4) << 48)
                txt = f'v{aa}, #{v if v < (1 << 63) else v - (1 << 64)}'
            else:
                txt = '?'
            out.append((pos, f'{name} {txt}'.rstrip()))
            pos += sz
        return c, out


def load():
    with zipfile.ZipFile(APK) as z:
        return Dex(z.read('classes.dex'))


if __name__ == '__main__':
    dx = load()
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'classes'
    if cmd == 'classes':
        for c in dx.classes():
            print(c['name'])
    elif cmd == 'strings':
        pat = sys.argv[2]
        for i in range(dx.string_ids_size):
            s = dx.string(i)
            if pat.lower() in s.lower():
                print(i, repr(s))
    else:
        pat = sys.argv[2]
        mpat = sys.argv[3] if len(sys.argv) > 3 else ''
        for c in dx.classes():
            if pat not in c['name']:
                continue
            print('CLASS', c['name'], 'extends', c['super'])
            for m in dx.class_methods(c):
                if mpat not in m['name']:
                    continue
                print(f"  {m['kind']:7s} acc={m['acc']:#x} {m['name']} code={m['code']:#x}")
                if cmd == 'dis' and m['code']:
                    cd, lines = dx.disasm(m['code'])
                    print(f"    regs={cd['regs']} ins={cd['ins']} outs={cd['outs']} insns={cd['size']}")
                    for pos, txt in lines:
                        print(f'    {pos:04x}: {txt}')
