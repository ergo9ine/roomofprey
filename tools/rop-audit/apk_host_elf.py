#!/usr/bin/env python
"""Read an APK's ARM64 host ELF in memory; never extract or execute it.

python apk_host_elf.py --apk PACK.apk --entry lib/arm64-v8a/libmidas_bridge.so sym NativeBridge_pause
python apk_host_elf.py --apk PACK.apk --entry lib/arm64-v8a/libmidas_bridge.so dis 0xADDRESS 80
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import struct
import zipfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apk', required=True)
    parser.add_argument('--entry', required=True)
    parser.add_argument('command', choices=['meta', 'sym', 'dis', 'xref', 'str', 'read', 'adr'])
    parser.add_argument('value', nargs='?')
    parser.add_argument('count', nargs='?', type=int, default=80)
    args = parser.parse_args()
    if args.command != 'meta' and not args.value:
        parser.error(args.command + ' requires a nonempty value')
    archive = Path(args.apk).read_bytes()
    with zipfile.ZipFile(io.BytesIO(archive)) as apk:
        members = [x for x in apk.infolist() if x.filename == args.entry]
        if len(members) != 1 or members[0].file_size > 64 * 1024 * 1024:
            raise ValueError('Expected exactly one bounded ELF entry')
        data = apk.read(members[0])  # ZIP CRC checked by zipfile
    if data[:6] != b'\x7fELF\x02\x01' or struct.unpack_from('<H', data, 18)[0] != 183:
        raise ValueError('Expected little-endian AArch64 ELF64')
    phoff, shoff = struct.unpack_from('<QQ', data, 32)
    phstride, phcount, shstride, shcount = struct.unpack_from('<HHHH', data, 54)
    segments, sections = [], []
    for i in range(phcount):
        typ, flags, off, va, _, size, _, _ = struct.unpack_from('<IIQQQQQQ', data, phoff + i * phstride)
        if typ == 1:
            segments.append((va, off, size, flags))
    for i in range(shcount):
        _, typ, flags, va, off, size, link, _, _, stride = struct.unpack_from('<IIQQQQIIQQ', data, shoff + i * shstride)
        sections.append((typ, off, size, link, stride, va, flags))
    symbols = {}
    for typ, off, size, link, stride, _, _ in sections:
        if typ not in (2, 11):
            continue
        if stride != 24:
            raise ValueError('Unexpected ELF64 symbol stride')
        strings = sections[link][1]
        for p in range(off, off + size, stride):
            name, _, _, _, value, length = struct.unpack_from('<IBBHQQ', data, p)
            if name:
                start = strings + name
                text = data[start:data.index(0, start)].decode('utf8', 'replace')
                key = (value, text)
                symbols[key] = max(length, symbols.get(key, 0))
    ordered = sorted((value, text, size) for (value, text), size in symbols.items())

    def read(address, size):
        for va, off, length, _ in segments:
            if va <= address and address + size <= va + length:
                return data[off + address - va:off + address - va + size]
        raise ValueError('Address not file-backed')

    def label(address):
        matches = [(value, text, size) for value, text, size in ordered if value <= address < value + max(size, 4)]
        if not matches:
            return ''
        value, text, _ = sorted(matches, key=lambda x: (-x[0], max(x[2], 4), x[1]))[0]
        return '%s+0x%x' % (text, address - value)

    if args.command == 'meta':
        print(json.dumps({'apk_sha256': hashlib.sha256(archive).hexdigest(), 'entry': args.entry,
                          'elf_sha256': hashlib.sha256(data).hexdigest(), 'size': len(data), 'symbols': len(ordered)}))
    elif args.command == 'sym':
        if args.value is None:
            raise ValueError('sym requires a substring')
        for value, text, size in ordered:
            if args.value.lower() in text.lower():
                print('%08x size=%-7d %s' % (value, size, text))
    elif args.command == 'str':
        needle = args.value.encode('utf8')
        pos = data.find(needle)
        while pos >= 0:
            addresses = [va + pos - off for va, off, size, _ in segments if off <= pos < off + size]
            end = data.find(b'\0', pos)
            print(json.dumps({'file_offset': pos, 'addresses': addresses, 'text': data[pos:min(end if end >= 0 else pos + 240, pos + 240)].decode('utf8', 'replace')}))
            pos = data.find(needle, pos + len(needle))
    elif args.command == 'read':
        if not 1 <= args.count <= 1024:
            raise ValueError('read requires 1..1024 bytes')
        print(read(int(args.value, 0), args.count).hex())
    elif args.command == 'adr':
        # Candidate locator only. The caller must inspect surrounding code;
        # no general AArch64 register/control-flow proof is implied.
        import capstone
        target = int(args.value, 0)
        decoder = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
        decoder.detail = True
        for va, off, size, flags in segments:
            if not flags & 1:
                continue
            for j in range(0, size - 3, 4):
                word = struct.unpack_from('<I', data, off + j)[0]
                kind = word & 0x9f000000
                if kind not in (0x90000000, 0x10000000):
                    continue
                candidate = list(decoder.disasm(data[off+j:off+min(j+24,size)], va+j))
                if kind == 0x10000000:
                    if candidate and candidate[0].operands[1].imm == target:
                        print('%08x direct ADR' % (va+j))
                    continue
                if not candidate or candidate[0].operands[1].imm != target & ~4095:
                    continue
                reg = candidate[0].operands[0].reg
                for ins in candidate[1:]:
                    ops = ins.operands
                    if ins.mnemonic == 'add' and len(ops) == 3 and ops[1].type == capstone.CS_OP_REG and ops[1].reg == reg and ops[2].type == capstone.CS_OP_IMM and ops[2].imm == target & 4095:
                        print('%08x -> %08x candidate' % (va+j, ins.address))
    elif args.command == 'dis':
        import capstone
        address = int(args.value, 0)
        if address % 4 or not 1 <= args.count <= 150:
            raise ValueError('Aligned address and 1..150 instructions required')
        decoder = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
        decoded = list(decoder.disasm(read(address, args.count * 4), address))
        for ins in decoded:
            target = label(int(ins.op_str[1:], 16)) if ins.mnemonic in ('b', 'bl') and ins.op_str.startswith('#0x') else ''
            print('%08x  %-8s %-38s <%s>%s' % (ins.address, ins.mnemonic, ins.op_str, label(ins.address), ' -> ' + target if target else ''))
        if len(decoded) != args.count:
            print('Stopped at undecodable/literal bytes; not a complete requested span')
    else:
        target = int(args.value, 0)
        for va, off, size, flags in segments:
            if not flags & 1:
                continue
            for j in range(0, size - 3, 4):
                word = struct.unpack_from('<I', data, off + j)[0]
                if word & 0x7c000000 != 0x14000000:
                    continue
                offset = word & 0x3ffffff
                if offset & 0x2000000:
                    offset -= 0x4000000
                if va + j + offset * 4 == target:
                    print('%08x %s' % (va + j, label(va + j)))


if __name__ == '__main__':
    main()
