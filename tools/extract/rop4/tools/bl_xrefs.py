"""BL xref scanner for RoP4 guest ARM binary (ARM-mode 32-bit BL encoding).

Usage: python bl_xrefs.py <caller-csv>  # prints target addr -> caller addrs for named symbols
Reads symbol table, scans PT_LOAD code for ARM BL immediates.
"""
import io, sys, pathlib, importlib.util, json, argparse
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from elftools.elf.elffile import ELFFile  # noqa: E402

spec = importlib.util.spec_from_file_location('cg', pathlib.Path(__file__).resolve().parent / 'compare_guest4.py')
cg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cg)

BIN = '.analysis/rop4/native/libroomofprey4.arm32'


class Img:
    def __init__(self, path=BIN):
        self.data = pathlib.Path(path).read_bytes()
        self.elf = ELFFile(io.BytesIO(self.data))
        _, self.syms = cg.load_elf(self.data)
        self.by_addr = {}
        for k, (a, s, raw) in self.syms.items():
            self.by_addr.setdefault(a, k)
        self.segs = [s for s in self.elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        self.calls = {}   # target -> set(caller addrs)
        self.called_by = {}  # caller fn start -> set(targets)
        self._scan()

    def addr_to_file(self, a):
        for s in self.segs:
            if s['p_vaddr'] <= a < s['p_vaddr'] + s['p_filesz']:
                return a - s['p_vaddr'] + s['p_offset']
        return None

    def _scan(self):
        for s in self.segs:
            base, blob = s['p_vaddr'], s.data()
            for off in range(0, len(blob) - 4, 4):
                w = int.from_bytes(blob[off:off + 4], 'little')
                if (w >> 24) & 0xF != 0xB:  # cond * 16 + 0b1011 (101 L)
                    continue
                imm = (w & 0x00FFFFFF) << 2
                if imm & 0x02000000:
                    imm -= 0x04000000
                tgt = (base + off + 8 + imm) & 0xFFFFFFFF
                self.calls.setdefault(tgt, set()).add(base + off)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('targets', nargs='*')
    args = ap.parse_args()
    img = Img()
    if not args.targets:
        print('symbols:', len(img.syms))
    for t in args.targets:
        ent = img.syms.get(t)
        if not ent:
            print(f'{t}: unknown'); continue
        a = ent[0]
        callers = sorted(img.calls.get(a, []))
        named = {}
        for c in callers:
            # enclosing function
            fa = max((x for x in img.by_addr if x <= c), default=None)
            named.setdefault(img.by_addr.get(fa, f'0x{fa:x}'), []).append(hex(c))
        print(f'{t} @{a:#x} callers={len(callers)}')
        for fn, offs in sorted(named.items()):
            print(f'   by {fn}: {offs[:8]}')
