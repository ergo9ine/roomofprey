"""RoP4 spec-endings probe: symbol lookup, ARM disasm by address, jump-table parse.

Read-only vs the guest binary. Usage:
  python probe.py sym <addr>...          # symbol containing each address
  python probe.py dis <addr> <len>       # disassemble with call-target names
  python probe.py jt <base> <count>      # print jump-table targets (+owning symbol)
"""
import io, pathlib, sys, importlib.util, bisect

HERE = pathlib.Path(__file__).resolve().parent
ROOT = pathlib.Path(__file__).resolve().parents[4] / ".analysis"
sys.path.insert(0, str(ROOT / "native-audit" / "deps"))
sys.path.insert(0, str(HERE.parent / "tools"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402
import compare_guest4 as cg  # noqa: E402

BIN = ROOT / "rop4" / "native" / "libroomofprey4.arm32"


class Img:
    def __init__(self, path=BIN):
        self.data = pathlib.Path(path).read_bytes()
        self.elf = ELFFile(io.BytesIO(self.data))
        _, self.syms = cg.load_elf(self.data)
        self.addr2name = {}
        for k, (a, s, raw) in self.syms.items():
            self.addr2name.setdefault(a, k)
        self.starts = sorted(self.addr2name)
        self.segs = [s for s in self.elf.iter_segments() if s["p_type"] == "PT_LOAD"]

    def read_at(self, a, n):
        for s in self.segs:
            if s["p_vaddr"] <= a < s["p_vaddr"] + s["p_filesz"]:
                off = a - s["p_vaddr"] + s["p_offset"]
                return self.data[off:off + n]
        return b""

    def name_of(self, a):
        i = bisect.bisect_right(self.starts, a) - 1
        if i < 0:
            return f"0x{a:x}"
        st = self.starts[i]
        key = self.addr2name[st]
        size = self.syms[key][1]
        if size and a >= st + size:
            return f"0x{a:x}"
        return key if st == a else f"{key}+0x{a - st:x}"


def main():
    img = Img()
    cmd = sys.argv[1]
    if cmd == "sym":
        for a in sys.argv[2:]:
            print(a, "->", img.name_of(int(a, 16) if str(a).startswith("0x") else int(a)))
    elif cmd == "dis":
        a, n = int(sys.argv[2], 16), int(sys.argv[3], 16 if sys.argv[3].startswith("0x") else 10)
        md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
        for ins in md.disasm(img.read_at(a, n), a):
            note = ""
            if ins.mnemonic in ("bl", "b"):
                try:
                    note = "  ; " + img.name_of(int(ins.op_str, 16))
                except ValueError:
                    pass
            print(f"{ins.address:08x}  {ins.mnemonic:6s} {ins.op_str}{note}")
    elif cmd == "jt":
        base, cnt = int(sys.argv[2], 16), int(sys.argv[3], 0)
        code = img.read_at(base, 4 * cnt)
        for k in range(cnt):
            w = int.from_bytes(code[4 * k:4 * k + 4], "little")
            if (w >> 24) & 0xF == 0xA:
                tgt = base + 4 * k + 8 + ((w & 0x00FFFFFF) << 2)
                if w & 0x02000000:
                    pass
                imm = (w & 0x00FFFFFF) << 2
                if imm & 0x02000000:
                    imm -= 0x04000000
                tgt = base + 4 * k + 8 + imm
                print(f"[{k:#x}] 0x{base + 4 * k:x} -> 0x{tgt:x}  {img.name_of(tgt)}")
            else:
                print(f"[{k:#x}] 0x{base + 4 * k:x} -> not-b: {w:08x}")


if __name__ == "__main__":
    main()
