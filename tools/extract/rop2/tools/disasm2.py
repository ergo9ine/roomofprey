"""Disassemble RoP2 (and RoP1) guest ARM functions by symbol name. Read-only.

Usage: python disasm2.py [--rop2 BIN] [--rop1 APK] [--both] name [name...]
Prints RoP2 (default) or RoP1 listing with symbol annotations.
"""
import argparse
import io
import pathlib
import sys
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM, CS_MODE_THUMB  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402

HERE = pathlib.Path(__file__).resolve().parent
ROP2_DEFAULT = pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "rop2" / "native" / "assets" / "guest" / "libroomofprey2.arm32"


class Guest:
    def __init__(self, data: bytes):
        self.data = data
        self.elf = ELFFile(io.BytesIO(data))
        self.symbols = list(self.elf.get_section_by_name(".dynsym").iter_symbols())
        self.by_address = {s.entry.st_value & ~1: s.name for s in self.symbols if s.name}
        self.by_name = {}
        for s in self.symbols:
            if s.name:
                self.by_name.setdefault(s.name, s)

    def read_at(self, address, size):
        for segment in self.elf.iter_segments():
            if segment["p_type"] == "PT_LOAD" and segment["p_vaddr"] <= address < segment["p_vaddr"] + segment["p_filesz"]:
                offset = address - segment["p_vaddr"] + segment["p_offset"]
                return self.data[offset:offset + size]
        return b""

    def disasm(self, name, out=sys.stdout):
        symbol = self.by_name.get(name)
        if symbol is None:
            print(f"\n!! {name}: no such symbol", file=out)
            return
        address = symbol.entry.st_value & ~1
        size = symbol.entry.st_size or 256
        print(f"\n===== {name} @ 0x{address:x} size {symbol.entry.st_size}", file=out)
        decoder = Cs(CS_ARCH_ARM, CS_MODE_THUMB if symbol.entry.st_value & 1 else CS_MODE_ARM)
        decoder.skipdata = True
        for instruction in decoder.disasm(self.read_at(address, size), address):
            annotation = ""
            if instruction.op_str.startswith("#0x"):
                annotation = self.by_address.get(int(instruction.op_str[1:], 16), "")
            print(f"{instruction.address:08x}  {instruction.mnemonic:8} {instruction.op_str}  {annotation}", file=out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rop2", type=pathlib.Path, default=ROP2_DEFAULT)
    parser.add_argument("--rop1", type=pathlib.Path, default=pathlib.Path("roomofprey1_64bit_v6.apk"))
    parser.add_argument("--which", choices=("rop2", "rop1"), default="rop2")
    parser.add_argument("--out", type=pathlib.Path)
    parser.add_argument("names", nargs="+")
    args = parser.parse_args()
    if args.which == "rop2":
        guest = Guest(args.rop2.read_bytes())
    else:
        with zipfile.ZipFile(args.rop1) as archive:
            guest = Guest(archive.read("assets/guest/libroomofprey1.arm32"))
    if args.out:
        with args.out.open("w", encoding="utf-8") as out:
            for name in args.names:
                guest.disasm(name, out)
        print(f"wrote {args.out}")
    else:
        for name in args.names:
            guest.disasm(name, sys.stdout)


if __name__ == "__main__":
    main()
