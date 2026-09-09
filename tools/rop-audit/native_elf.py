#!/usr/bin/env python
"""native_elf.py - read the RoP native guest ELFs (arm32) without guessing.

Usage (run from the repo root through the portable launcher):
  node tools/rop-audit/run-native-elf.mjs --bin <elf> dis 0x4f3cc 60 [arm|thumb]
  node tools/rop-audit/run-native-elf.mjs --bin <elf> sym Map_setFocus
  node tools/rop-audit/run-native-elf.mjs --bin <elf> at 0x4f3cc
  node tools/rop-audit/run-native-elf.mjs --bin <elf> xref 0x346d4 [arm|thumb]
  node tools/rop-audit/run-native-elf.mjs --bin <elf> table 0x4f3e0 [arm|thumb]
  node tools/rop-audit/run-native-elf.mjs --bin <elf> got 0x4f3dc 0x4f544
  node tools/rop-audit/run-native-elf.mjs --bin <elf> got 0x1486e0 [slot-lit] [arm|thumb]
  node tools/rop-audit/run-native-elf.mjs --bin <elf> str foo
  node tools/rop-audit/run-native-elf.mjs --bin <elf> read 0x8ba30 4
Every address is a virtual address; the loader maps PT_LOAD segments.
`dis`/`table` default to the binary's dominant code mode (a .dynsym value LSB
marks THUMB functions) and accept an explicit `arm`/`thumb` override.
`xref` defaults to the dominant mode too (accepts `arm`/`thumb`/`all`); THUMB
targets are matched at the even code address (symbol values carry +1).
`xref` resolves FOUR edge kinds: immediate branches (incl. the 32-bit
conditional B/BLX family and long-form `blx #imm` interworking veneers,
capstone-verified); THUMB TBB/TBH jump-table cases bounded by their `cmp
rN,#K`; THUMB computed delta tables (adr + ldr[,lsl#2] + add + bx, bounded by
cmp); and indirect `blx rN`/`bx rN` whose register is loaded from a literal
pool or a GOT slot in the same basic block. Sites that scan met but could
NOT be resolved are EMITTED as `#`-comment lines (unresolved indirect calls,
unreadable tables, long branch families still invisible), never dropped, so
a zero in the xref count can be read correctly.
`got` works for ARM (`add rX, pc, rY` + traced literal + slot literal) and
for THUMB (`ldr rX,[pc] / add rX, pc / ldr rX,[rX(,off)]` chains, or
`add rX, pc, rO` + indexed consumer); the slot's on-disk value plus its
.rel.dyn entry are printed (GOT data pointers are runtime-patched, so the
disk value is the pre-relocation addend).
Symbols are read from SHT_SYMTAB/SHT_DYNSYM section headers, falling back
to .dynsym through PT_DYNAMIC (DT_SYMTAB/DT_STRTAB/DT_HASH/DT_SYMENT); if
neither path yields a table, `sym` fails loudly instead of saying "none".
"""
import os
import struct
import sys

BIN = os.environ.get('NAT_BIN') or '.analysis/rop4/native/libroomofprey1.arm32'  # NAT_BIN=.analysis/rop2/native/assets/guest/libroomofprey2.arm32 for pack 2


def load():
    try:
        with open(BIN, 'rb') as stream:
            b = stream.read()
    except OSError as exc:
        raise SystemExit('cannot read native binary %r: %s' % (BIN, exc))
    if len(b) < 0x34 or b[:4] != b'\x7fELF':
        raise SystemExit('%r is not an ELF file' % BIN)
    if b[4] != 1 or b[5] != 1:
        raise SystemExit('%r is not a 32-bit little-endian ELF' % BIN)
    if struct.unpack_from('<H', b, 0x12)[0] != 40:
        raise SystemExit('%r is not an ARM ELF' % BIN)
    phoff = struct.unpack_from('<I', b, 0x1c)[0]
    phentsize, phnum = struct.unpack_from('<HH', b, 0x2a)
    segs = []
    dyn = None
    for i in range(phnum):
        t, off, va, pa, fsz, msz, fl, al = struct.unpack_from('<8I', b, phoff + i * phentsize)
        if t == 1:
            segs.append((va, off, fsz, fl))
        elif t == 2:
            dyn = (off, fsz)
    shoff = struct.unpack_from('<I', b, 0x20)[0]
    shentsize, shnum, shstrndx = struct.unpack_from('<HHH', b, 0x2e)
    secs = []
    for i in range(shnum):
        nm, t, fl, ad, of, sz, lk, inf, al, ent = struct.unpack_from('<10I', b, shoff + i * shentsize)
        secs.append(dict(name=nm, type=t, addr=ad, off=of, size=sz, link=lk))
    return b, segs, secs, dyn


B, SEGS, SECS, DYNTAB = load()


def off(va):
    for v, o, s, _ in SEGS:
        if v <= va < v + s:
            return va - v + o
    raise SystemExit('vaddr %#x is in no PT_LOAD segment' % va)


def u32(va):
    return struct.unpack_from('<I', B, off(va))[0]


def symtab_entries(entries, str_off, str_end):
    """Decode (name, value, size) for one Elf32_Sym run (iter_unpack tuples),
    names resolved inside [str_off, str_end). A name that does not terminate
    inside the string table is a hard error, not a silently dropped row."""
    for j, (nm, val, sz, info, other, shn) in enumerate(entries):
        if not nm:
            continue
        p = str_off + nm
        if p >= str_end:
            raise SystemExit('symbol %d name offset %#x is outside the string table [%#x,%#x) in %r'
                             % (j, nm, str_off, str_end, BIN))
        e = B.find(b'\0', p, str_end)
        if e < 0:
            raise SystemExit('symbol %d name at file+%#x is not NUL-terminated inside the string table in %r'
                             % (j, p, BIN))
        yield (B[p:e].decode('utf-8', 'replace'), val, sz)


def _section_syms():
    out = []
    for s in SECS:
        if s['type'] in (2, 11):  # SHT_SYMTAB / SHT_DYNSYM
            if not (0 <= s['link'] < len(SECS)) or SECS[s['link']]['type'] != 3:
                raise SystemExit('.symtab/.dynsym section has a non-SHT_STRTAB link (%d) in %r' % (s['link'], BIN))
            st = SECS[s['link']]
            entries = struct.iter_unpack('<IIIBBH', B[s['off']:s['off'] + s['size'] - (s['size'] % 16)])
            out.extend(symtab_entries(entries, st['off'], st['off'] + st['size']))
    return out


def _dynamic_syms():
    """Read .dynsym the way the Android linker does, through PT_DYNAMIC
    (DT_HASH=4, DT_STRTAB=5, DT_SYMTAB=6, DT_STRSZ=10, DT_SYMENT=11,
    DT_GNU_HASH=0x6ffffef5). DT_HASH gives the count; a fully-null entry
    terminates the walk as a fallback."""
    if not DYNTAB:
        return []
    tags = {}
    d_off, d_size = DYNTAB
    for i in range(d_size // 8):
        tag, val = struct.unpack_from('<II', B, d_off + i * 8)
        if tag == 0:
            break
        if tag in (4, 5, 6, 10, 11, 0x6FFFFEF5):
            tags[tag] = val
    if 6 not in tags or 5 not in tags:
        return []
    entsize = tags.get(11, 16)
    if entsize != 16:
        raise SystemExit('PT_DYNAMIC DT_SYMENT=%d: this reader decodes 16-byte Elf32 sym entries only (%r)' % (entsize, BIN))
    tab_va = tags[6]
    str_off = off(tags[5])
    str_end = str_off + tags.get(10, len(B) - str_off)
    count = None
    if 4 in tags:  # DT_HASH: [nbucket, nchain]; nchain == number of symbols
        count = u32(tags[4] + 4)
    elif 0x6FFFFEF5 in tags:  # DT_GNU_HASH: symoffset at +4, nchain at 8+8*nbucket... too layout-deep; walk instead
        count = None
    if count is None:
        base = off(tab_va)
        count = 0
        while base + (count + 1) * 16 <= len(B):
            rec = struct.unpack_from('<IIIBBH', B, base + count * 16)
            if not any(rec):
                break
            count += 1
    entries = struct.iter_unpack('<IIIBBH', B[off(tab_va):off(tab_va) + count * 16])
    return list(symtab_entries(entries, str_off, str_end))


def symbols():
    """(symbols, source-label). A binary can carry both .dynsym and the more
    complete .symtab; keep the most informative size for exact duplicates.
    If the section-header path finds no table (shnum == 0, stripped headers),
    fall back to PT_DYNAMIC."""
    source = 'section headers'
    try:
        out = _section_syms()
    except SystemExit:
        out = []
        source = None
    if not out and (source is None or not any(s['type'] in (2, 11) for s in SECS)):
        out = _dynamic_syms()
        source = 'PT_DYNAMIC (.dynsym)'
    if not out:
        return [], source or 'section headers'
    unique = {}
    for name, value, size in out:
        key = (name, value)
        unique[key] = max(size, unique.get(key, 0))
    return [(name, value, size) for (name, value), size in unique.items()], source


SYMS, SYMS_SOURCE = symbols()


def symbol_at(va):
    matches = [(nm, val & ~1, sz) for nm, val, sz in SYMS if (val & ~1) <= va < (val & ~1) + max(sz, 4)]
    if not matches:
        return None
    # Prefer the closest (and then narrowest) containing symbol when symbol
    # tables contain aliases or an outer range overlapping a real function.
    return sorted(matches, key=lambda item: (-item[1], max(item[2], 4), item[0]))[0]


def _dominant_mode():
    sized = [val for _, val, sz in SYMS if sz > 0]
    odd = sum(1 for val in sized if val & 1)
    return 'thumb' if sized and odd * 2 > len(sized) else 'arm'


DEFAULT_MODE = _dominant_mode()


def resolve_mode(va, explicit=None):
    if explicit:
        return explicit
    if va & 1:
        return 'thumb'
    for _, val, sz in SYMS:
        if val & 1 and (val & ~1) <= va < (val & ~1) + max(sz, 4):
            return 'thumb'
    return DEFAULT_MODE


_CS = {}


def cs(mode):
    try:
        import capstone
    except ModuleNotFoundError:
        raise SystemExit('capstone is required for dis/table; use run-native-elf.mjs to select a compatible Python')
    if mode not in _CS:
        if mode not in ('arm', 'thumb'):
            raise SystemExit('unknown mode %r (arm|thumb)' % mode)
        _CS[mode] = capstone.Cs(capstone.CS_ARCH_ARM,
                                capstone.CS_MODE_ARM if mode == 'arm' else capstone.CS_MODE_THUMB)
        _CS[mode].detail = True
    return _CS[mode]


def md():
    return cs('arm')


def cmd_dis(va, n=40, mode=None):
    mode = resolve_mode(va, mode)
    m = cs(mode)
    addr = va & ~1 if mode == 'thumb' else va
    seg_end = next((v + s for v, _, s, _ in SEGS if v <= addr < v + s), None)
    printed = 0
    while printed < n:
        if seg_end is not None and addr >= seg_end:
            break
        ins = list(m.disasm(B[off(addr):off(addr) + 4], addr))
        if not ins:
            print('%08x  .short 0x%04x  (cannot decode in %s)' % (addr, struct.unpack_from('<H', B, off(addr))[0], mode))
            addr += 2 if mode == 'thumb' else 4
            printed += 1
            continue
        for one in ins[:1]:
            found = symbol_at(one.address)
            sym = ''
            if found:
                nm, val, _ = found
                sym = ' <%s+%#x>' % (nm, one.address - val) if one.address != val else ' <%s>' % nm
            hexs = ' '.join('%02x' % c for c in one.bytes)
            print('%08x  %-11s %-8s %s%s' % (one.address, hexs, one.mnemonic, one.op_str, sym))
            addr += one.size
            printed += 1


def cmd_sym(sub):
    if not SYMS:
        raise SystemExit('sym FAILED: %r yielded 0 symbols (%s): .dynsym is neither reachable through '
                         'section headers nor through PT_DYNAMIC (DT_SYMTAB/DT_STRTAB) - refusing to '
                         'report an unreadable table as "no symbols"' % (BIN, SYMS_SOURCE or 'no table found'))
    hits = 0
    for nm, val, sz in sorted(SYMS, key=lambda t: t[1]):
        if sub.lower() in nm.lower():
            print('%08x size=%-6d %s' % (val, sz, nm))
            hits += 1
    print('# %d match(es) for %r in %d symbol(s) read from %s' % (hits, sub, len(SYMS), SYMS_SOURCE))


def cmd_at(va):
    best = symbol_at(va & ~1)
    print('%#x -> %s' % (va, ('%s+%#x (size %d)' % (best[0], (va & ~1) - best[1], best[2])) if best else 'no symbol'))


_CC = ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le']


def _arm_branches(seg):
    """Every ARM b / bl (cond) in an executable segment, by a word scan (no
    linear disassembly, so literal pools cannot desync it and backward
    branches are found like forward ones). bits[27:25]=101 is the branch
    class, bit24 separates b (0) from bl (1); the whole 24-bit immediate is
    the word offset (capstone-verified on 2000+ bl sites in pack 4's
    libroomofprey1 - word bit0 is part of the offset, NOT a thumb bit). The
    old scan also routed cond=0xF words to a 'blx' formula that added 2 -
    a mis-decode; no immediate-form blx exists in any scanned segment of
    this binary family (0 words decode as `blx #imm`), so it is dropped."""
    v, o, s, fl = seg
    for i in range((s - (s % 4)) // 4):
        w, = struct.unpack_from('<I', B, o + 4 * i)
        if (w >> 25) & 7 != 5:
            continue
        a = v + 4 * i
        imm = w & 0xFFFFFF
        if imm & 0x800000:
            imm -= 0x1000000
        cond = w >> 28
        suffix = _CC[cond] if cond < 0xE else ''
        mn = 'bl' + suffix if (w >> 24) & 1 else 'b' + suffix
        yield a, mn, a + 8 + (imm << 2)


def _thumb_branches(seg):
    """THUMB b / b.cond (16-bit) and B.W / BL (32-bit) in an executable
    segment. Encodings byte-verified against four known sites in pack 5's
    libmyst (bl @0x14f146->0x14f0fa, b.w @0x14f15a->0x14f094,
    b.w @0x150d44->0x14f110, bl @0x17af3a->0x150e58):
      w1 = 11110 S imm10 ; w2 = 1 (0=B.W 1=BL) J1 1 J2 imm11
      fixed bits: w2[15]=1, w2[12]=1 ; J1=w2[13], J2=w2[11], imm11=w2[10:0]
      I1=~(J1^S); I2=~(J2^I1); imm32=S:I1:I2:imm10:imm11:0; target=addr+4+imm32
    The historic 0xD400 mask (bit14=1 AND bit12=1 AND bit10=1) required a BL
    AND imm11 bit10 set, which hid every B.W and half the BLs - including the
    only caller of LoadField. bit14 selects BL vs B.W, imm11 is free.
    A 32-bit match consumes 4 bytes so the second halfword is never
    re-matched as a 16-bit branch."""
    v, o, s, fl = seg
    i = 0
    while i + 2 <= s:
        a = v + i
        w1, = struct.unpack_from('<H', B, o + i)
        hi = (w1 & 0xF800)
        if hi == 0xF000 and i + 4 <= s:
            w2, = struct.unpack_from('<H', B, o + i + 2)
            if (w2 & 0x9000) == 0x9000:
                sgn = (w1 >> 10) & 1
                imm10 = w1 & 0x3FF
                j1 = (w2 >> 13) & 1
                j2 = (w2 >> 11) & 1
                imm11 = w2 & 0x7FF
                i1 = (~(j1 ^ sgn)) & 1
                i2 = (~(j2 ^ i1)) & 1
                imm = (sgn << 24) | (i1 << 23) | (i2 << 22) | (imm10 << 12) | (imm11 << 1)
                if sgn:
                    imm -= 1 << 25
                yield a, ('bl' if (w2 & 0x4000) else 'b.w'), a + 4 + imm
                i += 4
                continue
        elif hi == 0xE000:
            imm = (w1 & 0x7FF) << 1
            if imm & 0x1000:
                imm -= 0x2000
            yield a, 'b', a + 4 + imm
        elif (w1 & 0xF000) == 0xD000 and ((w1 >> 8) & 0xF) < 0xE:
            imm = (w1 & 0xFF) << 1
            if imm & 0x100:
                imm -= 0x200
            yield a, 'b' + ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le'][(w1 >> 8) & 0xF], a + 4 + imm
        i += 2


# ---------------------------------------------------------------------------
# Cross-reference engine: immediate branches + TBB/TBH tables + computed-delta
# tables (adr/ldr/add/bx) + indirect blx rN / bx rN with literal-pool and GOT
# def chains. Unresolvable sites are REPORTED (as `#` lines by cmd_xref),
# never silently dropped.

_CLOBBED_BY_CALL = ('r0', 'r1', 'r2', 'r3', 'r12', 'lr')
_RN = {i: ('r%d' % i if i < 13 else ('sp' if i == 13 else ('lr' if i == 14 else 'pc')))
       for i in range(16)}


def _seg_of(va):
    for v, o, s, _ in SEGS:
        if v <= va < v + s:
            return v, o, s
    return None


def _peek_u32(va):
    seg = _seg_of(va)
    if seg is None or va % 4:
        return None
    return struct.unpack_from('<I', B, seg[1] + va - seg[0])[0]


def _peek_s32(va):
    v = _peek_u32(va)
    return None if v is None else struct.unpack('<i', struct.pack('<I', v))[0]


def _peek_u16(va):
    seg = _seg_of(va)
    if seg is None or va % 2:
        return None
    return struct.unpack_from('<H', B, seg[1] + va - seg[0])[0]


def _peek_u8(va):
    seg = _seg_of(va)
    return None if seg is None else B[seg[1] + va - seg[0]]


def _in_exec(va):
    va &= ~1
    return any(fl & 1 and v <= va < v + s for v, o, s, fl in SEGS)


_CODE_WINDOWS = {}


def _code_windows(seg, mode):
    """Sub-ranges of an executable PT_LOAD that hold CODE for this scan:
    every EXECINSTR SHT_PROGBITS section inside the segment (.text, .plt,
    .init, ...). With no usable section headers the whole segment is
    scanned (old behaviour, named in V-tools2 as the permissive mode).
    `.plt` is scanned ONLY in ARM mode: these THUMB binaries carry an ARM
    PLT (pack 6: `add r12,pc,#...; add pc,r12,rI,lsl#2` at 0x10e1a4+), and
    halfword-scanning it as THUMB invents branch/table/indirect sites."""
    v, o, s, fl = seg
    key = (v, mode)
    if key in _CODE_WINDOWS:
        return _CODE_WINDOWS[key]
    out = None
    if SECS and struct.unpack_from('<HHH', B, 0x2e)[2] < len(SECS):
        shoff = struct.unpack_from('<I', B, 0x20)[0]
        shentsize, shnum, shstrndx = struct.unpack_from('<HHH', B, 0x2e)
        shstr = struct.unpack_from('<I', B, shoff + shstrndx * shentsize + 16)[0]
        spans = []
        for i in range(shnum):
            nm, t, flags, ad, of, sz, lk, inf, al, ent = struct.unpack_from('<10I', B, shoff + i * shentsize)
            if t != 1 or not (flags & 4) or not sz:
                continue
            e = B.find(b'\0', shstr + nm, shstr + 4096)
            name = B[shstr + nm:e].decode('ascii', 'replace')
            is_plt = name == '.plt' or name.endswith('.plt')
            if mode == 'thumb' and is_plt:
                continue
            if v <= ad and ad + sz <= v + s:
                spans.append((ad, ad + sz, is_plt))
        if spans:
            spans.sort()
            out = spans
    if out is None:
        out = [(v, v + s, False)]
    _CODE_WINDOWS[key] = out
    return out


def _decode_range(start, end, mode):
    """Decode [start, end) exactly with capstone; a clean list of ins or None."""
    m = cs(mode)
    out = []
    cur = start
    while cur < end:
        try:
            o = off(cur)
        except SystemExit:
            return None
        ins = list(m.disasm(B[o:o + 4], cur))
        if not ins or cur + ins[0].size > end:
            return None
        out.append(ins[0])
        cur += ins[0].size
    return out if cur == end and out else None


def _win(site_va, mode, back=0x120, min_ins=6):
    """A backward-aligned window [site-k, site) that decodes cleanly and
    holds at least min_ins instructions: the SHORTEST such window. The
    minimum matters — the shortest CLEAN window could otherwise be a
    one-instruction mid-word slice (data halves decode fine) that omits the
    literal load or the `cmp #K` the caller needs. If no window this large
    is clean (pool desync), callers get None and say so; they never guess."""
    step = 2 if mode == 'thumb' else 4
    k = min_ins
    while step * k <= back:
        got = _decode_range(site_va - step * k, site_va, mode)
        if got and len(got) >= min_ins:
            return got
        k += 1
    return None


def _hist(ins_list, mode):
    """[(ins, defs_before_it)] with block semantics: an UNCONDITIONAL
    transfer (b/b.w/bx rN/blx rN/tbb/tbh, or pop/ldm carrying pc) clears all
    defs; a call (bl/blx #imm) clears only the ABI-clobbered registers.
    A trailing (None, defs) sentinel carries the state AT the window end, so
    `_def_before(hist, len(ins_list))` sees the last real instruction's
    writes too."""
    import capstone
    m = cs(mode)
    hist = []
    defs = {}
    for x in ins_list:
        hist.append((x, dict(defs)))
        try:
            _, writes = x.regs_access()
        except Exception:
            writes = []
        names = [m.reg_name(r) for r in writes]
        for n in names:
            defs[n] = len(hist) - 1
        is_call = x.mnemonic in ('bl', 'bl.w') or (x.mnemonic == 'blx' and x.operands
                                                   and x.operands[-1].type == capstone.CS_OP_IMM)
        is_transfer = (x.mnemonic in ('b', 'b.w', 'bx', 'tbb', 'tbh')
                       or (x.mnemonic == 'blx' and not is_call)
                       or ('pc' in names and x.mnemonic in ('pop', 'ldmia', 'ldm')))
        if is_transfer:
            defs.clear()
        elif is_call:
            for r in _CLOBBED_BY_CALL:
                defs.pop(r, None)
            defs.pop('lr', None)
    hist.append((None, defs))
    return hist


def _def_before(hist, idx, name):
    return hist[idx][1].get(name)


def _value_of(hist, idx, name, mode, depth=0):
    """Statically resolve what `name` holds just before hist[idx].
    Returns (value|None, note, kind) where kind in
    lit | got | adr | imm | gotbase | '?'."""
    import capstone
    if depth > 5:
        return None, 'def chain deeper than 5 at %s' % name, '?'
    if name in ('pc', 'sp', 'lr'):
        return None, '%s holds no statically-resolvable value' % name, '?'
    di = _def_before(hist, idx, name)
    if di is None:
        return None, 'no def of %s in window' % name, '?'
    x, dmap = hist[di]
    m = cs(mode)
    mn = x.mnemonic
    ops = x.operands
    a = x.address

    def operand_value(regname):
        # value of `regname` as READ by this def instruction = last write
        # strictly before di (dmap), resolved through its own def.
        if dmap.get(regname) is None:
            return None, 'no def of %s before %#x' % (regname, a), '?'
        return _value_of(hist, di, regname, mode, depth + 1)

    def rname(o):
        return m.reg_name(o.reg) if o.type == capstone.CS_OP_REG else None

    if mn in ('adr', 'adr.w') and len(ops) == 2 and rname(ops[0]) == name and ops[1].type == capstone.CS_OP_IMM:
        base = (a + 8 + ops[1].imm) if mode == 'arm' else (((a + 4) & ~3) + ops[1].imm)
        return base, 'adr %#x @%#x' % (base, a), 'adr'
    if mn == 'orr' and mode == 'arm' and len(ops) == 3 and rname(ops[1]) == 'pc' and ops[2].type == capstone.CS_OP_IMM:
        return (a + 8 + ops[2].imm) & ~3, 'adr(orr) @%#x' % a, 'adr'
    if mn in ('mov', 'mov.w', 'movs', 'movs.w') and len(ops) == 2 and rname(ops[0]) == name and ops[1].type == capstone.CS_OP_REG:
        return operand_value(rname(ops[1]))
    if mn == 'movw' and len(ops) == 2 and ops[1].type == capstone.CS_OP_IMM:
        return ops[1].imm & 0xFFFF, 'movw @%#x' % a, 'imm'
    if mn == 'movt' and len(ops) == 2 and ops[1].type == capstone.CS_OP_IMM:
        prev, why, _ = operand_value(name)
        if prev is None:
            return None, 'movt without movw: %s' % why, '?'
        return (prev & 0xFFFF) | ((ops[1].imm & 0xFFFF) << 16), 'movw/movt @%#x' % a, 'imm'
    if mn in ('add', 'add.w', 'addw'):
        pc_term = next((i for i, o in enumerate(ops[1:], 1) if rname(o) == 'pc'), None)
        if pc_term is None:
            return None, 'def `add %s` @%#x has no pc term' % (x.op_str, a), '?'
        pc_base = (a + 8) if mode == 'arm' else ((a + 4) if x.size == 2 else ((a + 4) & ~3))
        acc = pc_base
        if len(ops) == 2:
            # `add rX, pc` folds the rX value defined before it (the GOT
            # offset literal load); a bare pc add with no prior def is not a
            # GOT base.
            v, why, _k = operand_value(name)
            if v is None:
                return None, 'add %s: %s' % (x.op_str, why), '?'
            acc += v
        for i, o in enumerate(ops[1:], 1):
            if i == pc_term:
                continue
            if o.type == capstone.CS_OP_REG:
                if o.shift and o.shift.type:
                    return None, 'add %s @%#x: shifted operand unhandled' % (x.op_str, a), '?'
                v, why, _k = operand_value(rname(o))
                if v is None:
                    return None, 'add %s: %s' % (x.op_str, why), '?'
                acc += v
            elif o.type == capstone.CS_OP_IMM:
                acc += o.imm
            else:
                return None, 'add %s @%#x: unexpected operand kind' % (x.op_str, a), '?'
        return acc & 0xFFFFFFFF, 'add-pc base %#x @%#x' % (acc & 0xFFFFFFFF, a), 'gotbase'
    if mn in ('ldr', 'ldr.w') and len(ops) == 2 and ops[1].type == capstone.CS_OP_MEM:
        mm = ops[1].mem
        base_name = m.reg_name(mm.base) if mm.base else None
        shift = getattr(ops[1], 'shift', None)
        if base_name == 'pc' and not mm.index:
            lit_addr = ((a + 8 + mm.disp) if mode == 'arm'
                        else (((a + 4) & ~3) + mm.disp))
            val = _peek_u32(lit_addr & ~3)
            if val is None:
                return None, 'literal @%#x unreadable' % lit_addr, '?'
            return val, 'literal %#x @%#x' % (val, lit_addr & ~3), 'lit'
        if base_name is None:
            return None, 'def `ldr %s` @%#x: no base register' % (x.op_str, a), '?'
        bv, why, bkind = operand_value(base_name)
        if bv is None:
            return None, 'ldr %s: base %s' % (x.op_str, why), '?'
        addr = bv + mm.disp
        kind = 'got' if bkind == 'gotbase' else ('adr' if bkind == 'adr' else 'ptr')
        if mm.index:
            iv, why, _ = operand_value(m.reg_name(mm.index))
            if iv is None:
                return None, 'ldr %s: index %s' % (x.op_str, why), '?'
            scale = (1 << shift.value) if (shift and shift.type) else 1
            addr += iv * scale
        val = _peek_u32(addr & ~3)
        if val is None:
            return None, 'u32 @%#x unreadable' % (addr & ~3), '?'
        return val, 'u32 [%s] -> %#x @%#x' % (x.op_str, val, addr & ~3), kind
    return None, 'def `%s %s` @%#x is not a literal/adr/mov/add/ldr form' % (mn, x.op_str, a), '?'


def _cmp_bound(hist, idx, regname, mode='thumb'):
    """Switch bound: the value K of the last `cmp rN,#K` (or 2-op `subs`) on
    `regname` strictly before hist[idx], or None."""
    import capstone
    m = cs(mode)
    for i in range(idx - 1, -1, -1):
        x = hist[i][0]
        if x.mnemonic in ('cmp', 'subs', 'cmp.w', 'subs.w') and len(x.operands) == 2 \
                and x.operands[1].type == capstone.CS_OP_IMM \
                and x.cc in (0, 15):
            try:
                if m.reg_name(x.operands[0].reg) == regname:
                    return x.operands[1].imm
            except Exception:
                continue
    return None


def _relocs():
    """slot vaddr -> (r_type, sym_index, sym_name) from SHT_REL sections."""
    global _RELOC_CACHE
    if _RELOC_CACHE is not None:
        return _RELOC_CACHE
    _RELOC_CACHE = {}
    for s in SECS:
        if s['type'] != 9 or not s['size']:
            continue
        names = []
        if 0 <= s['link'] < len(SECS):
            st = SECS[s['link']]
            if 0 <= st['link'] < len(SECS) and SECS[st['link']]['type'] == 3:
                strsec = SECS[st['link']]
                for nm, val, sz, info, other, shndx in struct.iter_unpack('<IIIBBH', B[st['off']:st['off'] + st['size'] - (st['size'] % 16)]):
                    if nm:
                        e = B.find(b'\0', strsec['off'] + nm, strsec['off'] + strsec['size'])
                        names.append(B[strsec['off'] + nm:e].decode('ascii', 'replace') if e >= 0 else '?')
                    else:
                        names.append('')
        for j in range(s['size'] // 8):
            r_off, r_info = struct.unpack_from('<II', B, s['off'] + j * 8)
            si = r_info >> 8
            _RELOC_CACHE[r_off] = (r_info & 0xFF, si, names[si] if si < len(names) else '?')
    return _RELOC_CACHE


_RELOC_CACHE = None


def _barrier_edges(a, tb_mn, idx_reg, want):
    """TBB/TBH case edges: table base = barrier + 4, sized by the last
    `cmp rN,#K` on the index register. Returns (edges, reason_or_None)."""
    win = _win(a, 'thumb')
    if win is None:
        return [], 'no clean decode window before the barrier'
    hist = _hist(win, 'thumb')
    k = _cmp_bound(hist, len(win), idx_reg)
    if k is None:
        return [], 'no `cmp %s,#K` before the barrier (table cannot be sized)' % idx_reg
    base = a + 4
    edges = []
    bad = 0
    for i in range(k + 1):
        entry = _peek_u16(base + 2 * i) if tb_mn == 'tbh' else _peek_u8(base + i)
        if entry is None:
            bad += 1
            continue
        t = base + 2 * entry
        if not _in_exec(t):
            bad += 1
            continue
        if t == want:
            edges.append((a, '%s#%d' % (tb_mn, i), t))
    reason = ('%d of %d case(s) unreadable or outside code' % (bad, k + 1)) if bad else None
    return edges, reason


def _lut_edges(bx_a, bx_reg, want):
    """Computed-delta dispatch: `adr rB,#K` + `ldr rX,[rB,rI,lsl#2]` +
    `add rB,rX` + `bx rB`, sized by `cmp rI,#M`. The game-op stage-2 table
    (adr @0x148e6c, ldr @0x148e6e, add @0x148e72, bx @0x148e74, bounded by
    cmp r3,#0xbb @0x148e66) is the real pack-6 instance."""
    import capstone
    win = _win(bx_a, 'thumb')
    if win is None or len(win) < 3:
        return [], 'no clean window before bx %s' % bx_reg, False
    hist = _hist(win, 'thumb')
    m = cs('thumb')
    x1, x2, x3 = win[-3], win[-2], win[-1]
    why = 'adr+ldr+add+bx idiom not in the %d bytes before the site' % len(win)
    if x1.mnemonic not in ('adr', 'adr.w') or x2.mnemonic not in ('ldr', 'ldr.w') or x3.mnemonic not in ('add', 'add.w'):
        return [], why, False
    if x3.cc not in (0, 15) or len(x1.operands) != 2 or x1.operands[1].type != capstone.CS_OP_IMM:
        return [], why, False
    rB = m.reg_name(x1.operands[0].reg)
    rX = m.reg_name(x2.operands[0].reg)
    if rX is None or rB is None or rX == rB:
        return [], why, False
    mm2 = x2.operands[1].mem
    if not (mm2.base and m.reg_name(mm2.base) == rB):
        return [], why, False
    rI = m.reg_name(mm2.index) if mm2.index else None
    if rI is None or rI == rB:
        return [], why, False
    shift2 = getattr(x2.operands[1], 'shift', None)
    stride = (1 << shift2.value) if (shift2 and shift2.type) else 1
    a3 = [m.reg_name(o.reg) for o in x3.operands if o.type == capstone.CS_OP_REG]
    if sorted(a3) != sorted([rB, rX]):
        return [], why, False
    if m.reg_name(x3.operands[0].reg) != bx_reg:
        return [], why, False
    k = _cmp_bound(hist, len(win) - 3, rI)
    if k is None:
        return [], 'no `cmp %s,#K` bound for the delta table' % rI, False
    if k > 0xFFF:
        return [], 'cmp %s,#%x: refusing a %d-slot table' % (rI, k, k + 1), False
    base = ((x1.address + 4) & ~3) + x1.operands[1].imm
    edges = []
    bad = 0
    for i in range(k + 1):
        d = _peek_s32(base + stride * i)
        if d is None:
            bad += 1
            continue
        t = (base + d) & ~1
        if not _in_exec(t):
            bad += 1
            continue
        if t == want:
            edges.append((bx_a, 'bx.lut#%d' % i, t))
    why = ('%d of %d delta(s) unreadable or outside code' % (bad, k + 1)) if bad else None
    return edges, why, True


def _indirect_edge(a, mn, regname, mode, want):
    """Resolve `blx rN` / `bx rN` at a via the def chain in the same block.
    Returns (edges, unresolved_reason_or_None, is_bx_lr)."""
    if mode == 'thumb' and mn == 'bx' and regname not in ('lr', 'sp', 'pc'):
        edges, why, resolved = _lut_edges(a, regname, want)
        if resolved:
            return edges, None, False
        if why and 'idiom not in' not in why:
            return [], 'delta table: %s' % why, False
    if regname == 'lr':
        return [], None, True
    win = _win(a, mode)
    if win is None:
        return [], 'no clean decode window before the site (block start out of reach)', False
    hist = _hist(win, mode)
    val, note, kind = _value_of(hist, len(win), regname, mode)
    if val is None:
        return [], note, False
    if not val:
        return [], 'resolves to 0x0 (%s): NULL pointer slot, not a function' % note, False
    if mode == 'thumb' and not val & 1:
        # A real THUMB blx/bx function pointer in a pool carries the thumb
        # bit; an EVEN value here is a data address (literal pools decode
        # cleanly as instructions often enough to matter — e.g. theater
        # 0x59774c is the low half of pool word 0x350047a4). Report, don't
        # fabricate.
        return [], 'resolves to %#x (%s): even value in THUMB mode = data or ARM target, not a thumb function' % (val, note), False
    if not val or not _in_exec(val):
        return [], 'resolves to %#x (%s) which is not in code' % (val, note), False
    if val & ~1 != want:
        return [], None, False
    tag = kind if kind in ('lit', 'got', 'adr', 'imm') else 'lit'
    return [(a, '%s.%s' % (mn, tag), val & ~1)], None, False


def _thumb_events(seg):
    """One halfword-synchronized pass over an executable segment. THUMB-2
    first halfwords (w1 >= 0xE800) consume 4 bytes, 16-bit words consume 2 —
    the rule is exact for real code, so table/indirect/branch events never
    fire on the second half of a 32-bit instruction. Literal pools can still
    desync the walk (named in V-tools2); every event is byte- or
    capstone-checked before it becomes an edge."""
    import capstone
    v, o, s, fl = seg
    m = cs('thumb')
    i = 0
    while i + 2 <= s:
        a = v + i
        w1, = struct.unpack_from('<H', B, o + i)
        if w1 >= 0xE800:
            if i + 4 > s:
                i += 2
                continue
            w2, = struct.unpack_from('<H', B, o + i + 2)
            if (w1 & 0xF800) == 0xF000 and (w2 & 0x9000) == 0x9000:
                sgn = (w1 >> 10) & 1
                imm10 = w1 & 0x3FF
                j1 = (w2 >> 13) & 1
                j2 = (w2 >> 11) & 1
                imm11 = w2 & 0x7FF
                i1 = (~(j1 ^ sgn)) & 1
                i2 = (~(j2 ^ i1)) & 1
                imm = (sgn << 24) | (i1 << 23) | (i2 << 22) | (imm10 << 12) | (imm11 << 1)
                if sgn:
                    imm -= 1 << 25
                yield ('br', a, 'bl' if (w2 & 0x4000) else 'b.w', a + 4 + imm)
                i += 4
                continue
            if (w1 & 0xF800) == 0xF000 and (w2 & 0x1000) == 0:
                # 32-bit conditional B/BL family and the long-form `blx #imm`
                # interworking veneer (w2 bits15:14=11, bit12=0 — e.g.
                # @0x1486ec -> 0x764544 in pack 6's GameScript): capstone
                # resolves the target; keep only branch mnemonics that land
                # in code.
                ins = list(m.disasm(B[o + i:o + i + 4], a))
                if ins and ins[0].size == 4 and ins[0].mnemonic[:1] == 'b' \
                        and len(ins[0].operands) == 1 and ins[0].operands[0].type == capstone.CS_OP_IMM \
                        and _in_exec(ins[0].operands[0].imm):
                    yield ('br', a, ins[0].mnemonic, ins[0].operands[0].imm)
                i += 4
                continue
            if w1 == 0xE8DF and (w2 & 0xFFF0) in (0xF000, 0xF010):
                ins = list(m.disasm(B[o + i:o + i + 4], a))
                if ins and ins[0].mnemonic in ('tbb', 'tbh') and '[pc' in ins[0].op_str:
                    yield ('tb', a, ins[0].mnemonic, m.reg_name(ins[0].operands[0].mem.index))
                i += 4
                continue
            i += 4
            continue
        if (w1 & 0xF800) == 0xE000:
            imm = (w1 & 0x7FF) << 1
            if imm & 0x1000:
                imm -= 0x2000
            yield ('br', a, 'b', a + 4 + imm)
        elif (w1 & 0xF000) == 0xD000 and ((w1 >> 8) & 0xF) < 0xE:
            imm = (w1 & 0xFF) << 1
            if imm & 0x100:
                imm -= 0x200
            yield ('br', a, 'b' + _CC[(w1 >> 8) & 0xF], a + 4 + imm)
        elif (w1 & 0xFF00) in (0xB100, 0xB900):
            ins = list(m.disasm(B[o + i:o + i + 2], a))
            if ins and ins[0].mnemonic in ('cbz', 'cbnz') and len(ins[0].operands) == 2 \
                    and ins[0].operands[1].type == capstone.CS_OP_IMM and _in_exec(ins[0].operands[1].imm):
                yield ('br', a, ins[0].mnemonic, ins[0].operands[1].imm)
        elif (w1 & 0xFF00) == 0x4700 and (w1 & 0x0007) == 0:
            rm = (w1 >> 3) & 0xF
            if rm not in (13, 15):
                yield ('ind', a, 'blx' if (w1 & 0x0080) else 'bx', _RN[rm])
        i += 2


def _arm_events(seg):
    """One word-synchronized pass: the classic b/bl scan plus `blx rN`/
    `bx rN` and `ldr pc,[rB,rI,lsl#2]` computed tables (capstone-verified).
    ARM addls tables need nothing extra: their entries are themselves
    branch words the b/bl scan already catches."""
    v, o, s, fl = seg
    for j in range(s // 4):
        w, = struct.unpack_from('<I', B, o + 4 * j)
        a = v + 4 * j
        if (w >> 25) & 7 == 5:
            imm = w & 0xFFFFFF
            if imm & 0x800000:
                imm -= 0x1000000
            cond = w >> 28
            suffix = _CC[cond] if cond < 0xE else ''
            yield ('br', a, ('bl' if (w >> 24) & 1 else 'b') + suffix, a + 8 + (imm << 2))
            continue
        if (w & 0x0FFFFFF0) in (0x012FFF10, 0x012FFF30):
            yield ('ind', a, 'blx' if (w & 0x20) else 'bx', _RN[w & 0xF])
            continue
        if (w & 0x0FF0F070) == 0x05D0F000:
            yield ('ldrpc', a, w)


def _arm_ldpc_edges(a, w, want):
    """ARM `LDR PC,[rB,rI,lsl#2]`: resolve rB (literal / add pc / adr),
    size by the last cmp on rI, emit the u32 entries."""
    import capstone
    m = cs('arm')
    ins = list(m.disasm(B[off(a):off(a) + 4], a))
    if not ins or ins[0].mnemonic != 'ldr' or not ins[0].op_str.startswith('pc, [r'):
        return [], 'not `ldr pc,[rB,rI,shift]`'
    ops = ins[0].operands
    if len(ops) != 2 or ops[1].type != capstone.CS_OP_MEM or not ops[1].mem.index:
        return [], 'ldr pc: unexpected operand shape'
    win = _win(a, 'arm')
    if win is None:
        return [], 'no clean decode window before the ldr pc'
    hist = _hist(win, 'arm')
    bv, note, kind = _value_of(hist, len(win), m.reg_name(ops[1].mem.base), 'arm')
    if bv is None or not _seg_of(bv & ~3):
        return [], 'table base: %s' % note
    shift = getattr(ops[1], 'shift', None)
    stride = (1 << shift.value) if (shift and shift.type) else 4
    rI = m.reg_name(ops[1].mem.index)
    k = _cmp_bound(hist, len(win), rI, 'arm')
    if k is None:
        return [], 'no `cmp %s,#K` bound for the ldr pc table' % rI
    if k > 0xFFF:
        return [], 'cmp %s,#%x: refusing a %d-slot table' % (rI, k, k + 1)
    edges = []
    for i in range(k + 1):
        t = _peek_u32((bv + stride * i) & ~3)
        if t is None or not _in_exec(t):
            continue
        if (t & ~1) == want:
            edges.append((a, 'ldr.pc#%d' % i, t & ~1))
    return edges, None


def cmd_xref(target, mode=None):
    """Every edge this scanner can resolve INTO `target`:
      - immediate branches (16/32-bit B, B.cond, BL, the capstone-checked
        32-bit conditional family and long `blx #imm` veneers, CBZ/CBNZ;
        ARM b/bl, whose addls jump tables are already caught word-scanwise),
      - THUMB TBB/TBH jump-table cases sized by their `cmp rN,#K`,
      - THUMB computed delta tables (adr+ldr+add+bx sized by cmp),
      - indirect `blx rN`/`bx rN` whose register is loaded from a literal
        pool, a GOT slot, an adr/movw-movt constant or a mov chain in the
        same basic block.
    THUMB targets match the even code address (function symbols carry +1).
    Default mode is the binary's dominant code mode; pass `all` for both.
    Sites the scan met but could NOT resolve are EMITTED as `# unres-*`
    comment lines and counted in the footer: a zero xref count means no
    RESOLVED edge, never "no caller" (V-tools2 names what still stays
    invisible)."""
    if mode not in (None, 'arm', 'thumb', 'all'):
        raise SystemExit('unknown xref mode %r (arm|thumb|all)' % mode)
    mode = mode or DEFAULT_MODE
    want = target & ~1
    edges = []
    unres = []
    tbl_unres = []
    bxlrs = 0
    for seg in SEGS:
        v, o, s, fl = seg
        if not (fl & 1):
            continue
        if mode in ('thumb', 'all'):
            for va0, va1, _ip in _code_windows(seg, 'thumb'):
                for ev in _thumb_events((va0, off(va0), va1 - va0, fl)):
                    edges, unres, tbl_unres, bxlrs = _consume_xref(ev, want, edges, unres, tbl_unres, bxlrs)
        if mode in ('arm', 'all'):
            for va0, va1, _ip in _code_windows(seg, 'arm'):
                for ev in _arm_events((va0, off(va0), va1 - va0, fl)):
                    edges, unres, tbl_unres, bxlrs = _consume_xref_arm(ev, want, edges, unres, tbl_unres, bxlrs)
    _report_xref(edges, unres, tbl_unres, bxlrs, want, mode)


def _consume_xref(ev, want, edges, unres, tbl_unres, bxlrs):
    if ev[0] == 'br':
        _, a, mn, d = ev
        if d & ~1 == want:
            edges.append((a, mn, d & ~1))
    elif ev[0] == 'tb':
        _, a, mn, rmid = ev
        got, why = _barrier_edges(a, mn, rmid, want)
        edges += got
        if why:
            tbl_unres.append((a, '%s [%s]: %s' % (mn, rmid, why)))
    elif ev[0] == 'ind':
        _, a, mn, rn = ev
        got, why, islr = _indirect_edge(a, mn, rn, 'thumb', want)
        edges += got
        if islr:
            bxlrs += 1
        elif why:
            unres.append((a, '%s %s: %s' % (mn, rn, why)))
    return edges, unres, tbl_unres, bxlrs


def _consume_xref_arm(ev, want, edges, unres, tbl_unres, bxlrs):
    if ev[0] == 'br':
        _, a, mn, d = ev
        if d & ~1 == want:
            edges.append((a, mn, d & ~1))
    elif ev[0] == 'ind':
        _, a, mn, rn = ev
        got, why, islr = _indirect_edge(a, mn, rn, 'arm', want)
        edges += got
        if islr:
            bxlrs += 1
        elif why:
            unres.append((a, '%s %s: %s' % (mn, rn, why)))
    elif ev[0] == 'ldrpc':
        got, why = _arm_ldpc_edges(ev[1], ev[2], want)
        edges += got
        if why:
            tbl_unres.append((ev[1], 'ldr pc: %s' % why))
    return edges, unres, tbl_unres, bxlrs


def _report_xref(edges, unres, tbl_unres, bxlrs, want, mode):
    for a, mn, d in sorted(edges):
        found = symbol_at(a)
        nm = ' <%s+%#x>' % (found[0], a - found[1]) if found else ''
        print('%08x  %s #%#x%s' % (a, mn, d, nm))
    print('# %d xref(s) to %#x (%s)' % (len(edges), want, mode))
    for a, txt in sorted(unres):
        print('# unres-indirect %08x %s' % (a, txt))
    for a, txt in sorted(tbl_unres):
        print('# unres-table %08x %s' % (a, txt))
    print('# scan met %d unresolved indirect call/jump site(s), %d unreadable table(s), %d bx-lr return(s)'
          % (len(unres), len(tbl_unres), bxlrs))


def cmd_table(cmp_va, mode=None):
    mode = resolve_mode(cmp_va, mode)
    m = cs(mode)
    if mode == 'arm':
        """cmp_va = the `cmp rN,#K` address; the addls follows, base = addls+8."""
        ins = list(m.disasm(B[off(cmp_va):off(cmp_va) + 16], cmp_va))
        k = None
        addls = None
        for i in ins:
            if i.mnemonic.startswith('cmp'):
                k = int(i.op_str.split('#')[1], 0)
            if i.mnemonic.startswith('add') and 'pc, pc' in i.op_str:
                addls = i.address
                break
        if addls is None or k is None:
            print('# no `cmp #K` + `addls pc,pc,rN,lsl#2` pair at %#x' % cmp_va)
            return
        base = addls + 8
        print('# cmp #%d at %#x, addls at %#x, table base %#x (PC+8), default = %#x (fall-through)'
              % (k, cmp_va, addls, base, addls + 4))
        for i in range(k + 1):
            for j in m.disasm(B[off(base + i * 4):off(base + i * 4) + 4], base + i * 4):
                print('  case %-3d %08x  %-6s %s' % (i, j.address, j.mnemonic, j.op_str))
        return
    # THUMB: `cmp rN,#K` ... `tbb [pc,rN]` / `tbh [pc,rN]`; the table follows
    # the 4-byte barrier instruction (base = tbb_addr + 4), entries are
    # byte/halfword offsets in halfword units: target = base + 2*entry.
    k = None
    barrier = None
    tbh = False
    addr = cmp_va & ~1
    for _ in range(32):
        ins = list(m.disasm(B[off(addr):off(addr) + 4], addr))
        if not ins:
            break
        one = ins[0]
        if one.mnemonic == 'cmp' and '#' in one.op_str:
            k = int(one.op_str.split('#')[-1].split(',')[0], 0)
        if one.mnemonic in ('tbb', 'tbh'):
            barrier = one.address
            tbh = one.mnemonic == 'tbh'
            break
        addr += one.size
    if barrier is None:
        print('# no `tbb`/`tbh` within 32 THUMB instructions from %#x (for ARM addls tables pass mode `arm`)' % cmp_va)
        return
    if k is None:
        print('# no `cmp rN,#K` before tbb at %#x (found from %#x); refusing to size the table' % (barrier, cmp_va))
        return
    base = barrier + 4
    print('# cmp #%d, %s at %#x, table base %#x (PC+4), default = fall-through past cmp guard'
          % (k, 'tbh' if tbh else 'tbb', barrier, base))
    for i in range(k + 1):
        entry = (struct.unpack_from('<H' if tbh else '<B', B, off(base + (2 * i if tbh else i)))[0])
        print('  case %-3d target %#x' % (i, base + 2 * entry))


def cmd_got(add_pc_va, lit_va=None, mode=None):
    """Resolve a GOT-pointer chain at an `add ...pc...` site.

    ARM: straight-line `add rX, pc, rY` from rY's literal load, plus a slot
    literal (unchanged contract).
    THUMB: `ldr rX,[pc,#L]` / `add rX, pc` (+ `ldr rY,[rX(,#imm|,rO)]`)
    chains — pack 6's GetScriptValue @0x1486e0 is the real instance. The
    slot's on-disk u32 is the PRE-RELOCATION addend (GOT data pointers are
    runtime-patched); the .rel.dyn entry for the slot is printed when present.
    A neighbouring PC-relative load may initialize a different register.
    Ambiguous/clobbered definitions fail closed instead of printing an address.
    """
    if mode is None:
        mode = resolve_mode(add_pc_va)
    if mode == 'arm':
        return _got_arm(add_pc_va, lit_va)
    if mode != 'thumb':
        raise SystemExit('got mode must be arm|thumb (got %r)' % mode)
    return _got_thumb(add_pc_va & ~1, lit_va)


def _got_arm(add_pc_va, lit_va):
    import capstone
    from capstone.arm import ARM_CC_AL, ARM_INS_ADD, ARM_INS_LDR, ARM_OP_MEM, ARM_OP_REG, ARM_REG_PC

    if lit_va is None:
        raise SystemExit('ARM got needs the slot literal address: got <add_va> <slot_lit> [arm]')
    if add_pc_va % 4:
        raise SystemExit('GOT add address must be ARM-word aligned')
    m = md()
    m.detail = True
    site = list(m.disasm(B[off(add_pc_va):off(add_pc_va) + 4], add_pc_va))
    if len(site) != 1:
        raise SystemExit('cannot decode GOT add at %#x' % add_pc_va)
    add = site[0]
    operands = add.operands
    if (add.id != ARM_INS_ADD or add.cc != ARM_CC_AL or len(operands) != 3
            or any(op.type != ARM_OP_REG for op in operands)
            or operands[1].reg != ARM_REG_PC or operands[2].shift.type):
        raise SystemExit('expected unconditional unshifted `add rX, pc, rY` at %#x' % add_pc_va)
    wanted = operands[2].reg
    if wanted == ARM_REG_PC:
        raise SystemExit('GOT offset register cannot be pc')
    lit = None
    segment_start = next(v for v, _, size, _ in SEGS if v <= add_pc_va < v + size)
    for va in range(add_pc_va - 4, max(segment_start, add_pc_va - 64) - 1, -4):
        decoded = list(m.disasm(B[off(va):off(va) + 4], va))
        if len(decoded) != 1:
            raise SystemExit('cannot trace GOT offset through undecodable word at %#x' % va)
        ins = decoded[0]
        if any(ins.group(group) for group in (capstone.CS_GRP_JUMP, capstone.CS_GRP_CALL, capstone.CS_GRP_RET)):
            raise SystemExit('cannot trace GOT offset across control flow at %#x' % va)
        _, written = ins.regs_access()
        if wanted not in written:
            continue
        ops = ins.operands
        if (ins.id != ARM_INS_LDR or ins.cc != ARM_CC_AL or len(ops) != 2
                or ops[0].type != ARM_OP_REG or ops[0].reg != wanted
                or ops[1].type != ARM_OP_MEM or ops[1].mem.base != ARM_REG_PC
                or ops[1].mem.index or ins.writeback):
            raise SystemExit('GOT offset register %s has a non-literal/clobbered definition at %#x'
                             % (ins.reg_name(wanted), va))
        lit = (va + 8 + ops[1].mem.disp) & 0xffffffff
        break
    if lit is None:
        raise SystemExit('no matching PC-relative literal for GOT offset register before %#x' % add_pc_va)
    base = (add_pc_va + 8 + u32(lit)) & 0xffffffff
    slot = u32(lit_va)
    addr = (base + slot) & 0xffffffff
    val = u32(addr)
    print('GOT base %#x (literal %#x at %#x); slot %#x -> entry %#x -> value %#x'
          % (base, u32(lit), lit, slot, addr, val))
    _got_report(addr, val)
    cmd_at(val)


def _got_thumb(site, lit_va):
    import capstone
    m = cs('thumb')
    if site % 2:
        raise SystemExit('THUMB got address must be halfword aligned')
    ins = list(m.disasm(B[off(site):off(site) + 4], site))
    if not ins:
        raise SystemExit('cannot decode GOT add at %#x' % site)
    x = ins[0]
    if x.mnemonic not in ('add', 'adr'):
        raise SystemExit('expected `add rX, pc[, rY]` or `adr rX,#imm` at %#x, got `%s %s`'
                         % (site, x.mnemonic, x.op_str))
    dest = m.reg_name(x.operands[0].reg)
    if any(o.type == capstone.CS_OP_REG and m.reg_name(o.reg) == 'pc' for o in x.operands[1:]):
        pass
    elif x.mnemonic == 'adr':
        pass
    else:
        raise SystemExit('no pc term in `add %s` at %#x' % (x.op_str, site))
    win = _win(site, 'thumb')
    if win is None:
        raise SystemExit('no clean decode window before %#x (cannot trace the GOT offset)' % site)
    hist = _hist(win, 'thumb')
    import capstone as _cp
    # Emulate the SITE instruction itself (its dest's prior def is only the
    # offset, not the slot address).
    pc_base = (site + 4) if x.size == 2 else ((site + 4) & ~3)
    if x.mnemonic in ('adr', 'adr.w'):
        base = (pc_base + x.operands[1].imm) & 0xFFFFFFFF
        note = 'adr %#x @%#x' % (base, site)
    else:
        acc = pc_base
        note = ''
        if len(x.operands) == 2:
            # `add rX, pc`: the slot address is rX's prior value (the GOT
            # offset literal) plus this pc; the prior def lives in the window.
            v, why, _k = _value_of(hist, len(win), dest, 'thumb')
            if v is None:
                raise SystemExit('GOT base unresolved at %#x: %s' % (site, why))
            acc = (acc + v) & 0xFFFFFFFF
            note = why
        else:
            for o in x.operands[2:]:
                if o.type == _cp.CS_OP_REG and m.reg_name(o.reg) == 'pc':
                    continue
                if o.type == _cp.CS_OP_REG:
                    v, why, _k = _value_of(hist, len(win), m.reg_name(o.reg), 'thumb')
                    if v is None:
                        raise SystemExit('GOT base unresolved at %#x: %s' % (site, why))
                    acc = (acc + v) & 0xFFFFFFFF
                    note = why
                elif o.type == _cp.CS_OP_IMM:
                    acc = (acc + o.imm) & 0xFFFFFFFF
                else:
                    raise SystemExit('unexpected operand `%s` in GOT add at %#x' % (x.op_str, site))
        base = acc & 0xFFFFFFFF
    if lit_va is not None:
        addr = (base + u32(lit_va)) & 0xFFFFFFFF
        via = 'explicit slot literal %#x' % u32(lit_va)
    else:
        addr = base
        via = 'direct [r%s] consumer' % dest
        cur = site + x.size
        for _ in range(8):
            nxt = list(cs('thumb').disasm(B[off(cur):off(cur) + 4], cur))
            if not nxt:
                break
            y = nxt[0]
            if y.mnemonic[:1] == 'b':
                break
            if y.mnemonic in ('ldr', 'ldr.w') and len(y.operands) == 2 and y.operands[1].type == capstone.CS_OP_MEM \
                    and y.operands[1].mem.base and cs('thumb').reg_name(y.operands[1].mem.base) == dest:
                mm = y.operands[1].mem
                addr = (base + mm.disp) & 0xFFFFFFFF
                via = 'consumer `%s` @%#x' % (y.op_str, cur)
                if mm.index:
                    iv, why, _ = _value_of(hist, len(win), cs('thumb').reg_name(mm.index), 'thumb')
                    if iv is None:
                        raise SystemExit('GOT index register unresolved at %#x: %s' % (site, why))
                    shift = getattr(y.operands[1], 'shift', None)
                    scale = (1 << shift.value) if (shift and shift.type) else 1
                    addr = (addr + iv * scale) & 0xFFFFFFFF
                break
            cur += y.size
    if not _seg_of(addr):
        raise SystemExit('GOT slot %#x (%s) is in no PT_LOAD segment' % (addr, via))
    val = _peek_u32(addr)
    if val is None:
        raise SystemExit('GOT slot %#x (%s) is unreadable (unaligned?)' % (addr, via))
    print('THUMB %s: base/slot %#x (%s); via %s; entry %#x -> value %#x'
          % (m.reg_name(x.operands[0].reg), addr, note, via, addr, val))
    _got_report(addr, val)
    cmd_at(val)


def _got_report(addr, val):
    r = _relocs().get(addr)
    if r:
        print('  .rel.dyn @%#x: R_ARM type %d sym %s' % (addr, r[0], r[1]))
    if val is not None and not _seg_of(val):
        print('  note: on-disk value %#x is outside every PT_LOAD; GOT data pointers are '
              'runtime-patched, the disk value is the pre-relocation addend' % val)


def cmd_str(sub):
    pat = sub.encode()
    i = 0
    n = 0
    while True:
        i = B.find(pat, i + 1)
        if i < 0 or n > 60:
            break
        s = i
        while s > 0 and 0x20 <= B[s - 1] < 0x7f:
            s -= 1
        e = i
        while e < len(B) and 0x20 <= B[e] < 0x7f:
            e += 1
        va = None
        for v, o, sz, _ in SEGS:
            if o <= s < o + sz:
                va = s - o + v
        print('%s  %r' % (('%08x' % va) if va else 'file+%#x' % s, B[s:e].decode('ascii', 'replace')))
        n += 1
        i = e


def cmd_read(va, n=16):
    d = B[off(va):off(va) + n]
    print(' '.join('%02x' % c for c in d))
    if n == 4:
        print('u32 = %#x (%d)' % (struct.unpack('<I', d)[0], struct.unpack('<i', d)[0]))
    if n == 2:
        print('u16 = %#x  s16 = %d' % (struct.unpack('<H', d)[0], struct.unpack('<h', d)[0]))


def _mode_word(args, index):
    if index < len(args) and args[index] in ('arm', 'thumb', 'all'):
        return args[index]
    return None


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        print(__doc__)
        raise SystemExit(0)
    c = a[0]
    if c == 'dis':
        mode = _mode_word(a, 2)
        n = int(a[2]) if len(a) > 2 and a[2] not in ('arm', 'thumb') else 40
        cmd_dis(int(a[1], 0), n, mode)
    elif c == 'sym':
        cmd_sym(a[1])
    elif c == 'at':
        cmd_at(int(a[1], 0))
    elif c == 'xref':
        cmd_xref(int(a[1], 0), _mode_word(a, 2))
    elif c == 'table':
        cmd_table(int(a[1], 0), _mode_word(a, 2))
    elif c == 'got':
        ga = [x for x in a[1:] if x not in ('arm', 'thumb')]
        gm = 'thumb' if 'thumb' in a[1:] else ('arm' if 'arm' in a[1:] else None)
        cmd_got(int(ga[0], 0), int(ga[1], 0) if len(ga) > 1 else None, gm)
    elif c == 'str':
        cmd_str(a[1])
    elif c == 'read':
        cmd_read(int(a[1], 0), int(a[2]) if len(a) > 2 else 16)
    else:
        print(__doc__)
        raise SystemExit(2)
