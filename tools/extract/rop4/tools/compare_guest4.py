"""Compare RoP4 guest binary (C++ mangled) vs RoP1/RoP2/RoP3 guests (C names).

Normalizes both naming schemes to Module::function keys, then reports
shared symbols and byte-identical function bodies. Read-only.
Usage: python compare_guest4.py <ref_binary> <rop4_binary> [--json out] [--label ref rop4]
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from elftools.elf.elffile import ELFFile  # noqa: E402

MANGLE_ZN = re.compile(r'^_ZN')
MANGLE_Z = re.compile(r'^_Z(\d+)')
NAME_CHARS = set('abcdefghijklmnopqrstuvwxyz'
                 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.<>$')


def _split_nested(s: str):
    """Parse _ZN<len><name><len><name>...E body into identifier tokens."""
    parts = []
    pos = 0
    while pos < len(s):
        if s[pos] == 'E':  # end of nested-name
            return parts or None
        if not s[pos].isdigit():
            return None
        j = pos
        while j < len(s) and s[j].isdigit():
            j += 1
        n = int(s[pos:j])
        tok = s[j:j + n]
        if len(tok) != n or not (tok[0].isalpha() or tok[0] == '_'):
            return None
        if any(c not in NAME_CHARS for c in tok):
            return None
        parts.append(tok)
        pos = j + n
    return parts or None


def normalize(name: str) -> str:
    if MANGLE_ZN.match(name):
        parts = _split_nested(name[3:])
        if parts:
            return '::'.join(parts)
        return name
    m = MANGLE_Z.match(name)
    if m:
        ln = int(m.group(1))
        return name[len('_Z') + len(m.group(1)):len('_Z') + len(m.group(1)) + ln]
    if '_' in name and not name.startswith('_'):
        mod, _, rest = name.partition('_')
        if mod and rest:
            return f'{mod}::{rest}'
    return name


def load_elf(data: bytes):
    elf = ELFFile(io.BytesIO(data))
    symbols = {}
    for section in elf.iter_sections():
        if section["sh_type"] != "SHT_SYMTAB" and section.name != ".dynsym":
            continue
        for symbol in section.iter_symbols():
            if symbol.name and symbol.entry.st_value:
                key = normalize(symbol.name)
                entry = (symbol.entry.st_value & ~1, symbol.entry.st_size, symbol.name)
                prev = symbols.get(key)
                if prev is None or (not prev[1] and entry[1]):
                    symbols[key] = entry
    return elf, symbols


def read_at(elf, data: bytes, address: int, size: int) -> bytes:
    for segment in elf.iter_segments():
        if segment["p_type"] == "PT_LOAD" and segment["p_vaddr"] <= address < segment["p_vaddr"] + segment["p_filesz"]:
            offset = address - segment["p_vaddr"] + segment["p_offset"]
            return data[offset:offset + size]
    return b""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ref_binary", type=pathlib.Path)
    parser.add_argument("rop4_binary", type=pathlib.Path)
    parser.add_argument("--json", type=pathlib.Path)
    args = parser.parse_args()

    ref = args.ref_binary.read_bytes()
    rop4 = args.rop4_binary.read_bytes()
    elf_r, sym_r = load_elf(ref)
    elf_4, sym_4 = load_elf(rop4)

    shared = sorted(set(sym_r) & set(sym_4))
    identical, differing = [], []
    for name in shared:
        (a1, s1, _), (a2, s2, _) = sym_r[name], sym_4[name]
        if not s1 or not s2 or s1 != s2:
            continue
        b1 = read_at(elf_r, ref, a1, s1)
        b2 = read_at(elf_4, rop4, a2, s2)
        if len(b1) == s1 and len(b2) == s2:
            (identical if hashlib.sha256(b1).digest() == hashlib.sha256(b2).digest() else differing).append(name)
    report = {
        "refSymbols": len(sym_r), "rop4Symbols": len(sym_4), "shared": len(shared),
        "sharedPctOfRef": round(100 * len(shared) / len(sym_r), 1),
        "sharedPctOfRop4": round(100 * len(shared) / len(sym_4), 1),
        "sharedWithSizeMatch": sum(1 for n in shared if sym_r[n][1] and sym_r[n][1] == sym_4[n][1]),
        "identicalCode": len(identical), "differingCode": len(differing),
        "identicalOfSharedPct": round(100 * len(identical) / len(shared), 1) if shared else 0,
        "differing": sorted(differing),
        "onlyRef": sorted(set(sym_r) - set(sym_4)),
        "onlyRop4": sorted(set(sym_4) - set(sym_r)),
        "identicalNames": identical,
    }
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("refSymbols", "rop4Symbols", "shared",
          "sharedPctOfRef", "sharedPctOfRop4", "identicalCode", "differingCode",
          "identicalOfSharedPct")}, indent=2))


if __name__ == "__main__":
    main()
