"""Parse EventMgr::onFunction / onCondition jump tables from RoP4 guest binary.

Finds `cmp rN,#imm ; addls pc,pc,rN,lsl#2` dispatch prologue in a function and
reads the u32 absolute/relative branch-table of handler targets, then maps each
opcode to the handlers it calls (BL targets resolved to symbol names).
"""
import io, sys, pathlib, importlib.util, struct, json, argparse
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from elftools.elf.elffile import ELFFile  # noqa: E402
spec = importlib.util.spec_from_file_location('cg', pathlib.Path(__file__).resolve().parent / 'compare_guest4.py')
cg = importlib.util.module_from_spec(spec); spec.loader.exec_module(cg)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM  # noqa: E402
from bl_xrefs import Img  # noqa: E402


def find_dispatch(elf, data, by_addr):
    """Return list of (func_addr, max_op, table_vaddr) for cmp/addls pc dispatches."""
    funcs = {}
    md = Cs(CS_ARCH_ARM, CS_MODE_ARM); md.detail = False
    results = []
    for s in elf.iter_sections():
        if s['sh_type'] != 'SHT_SYMTAB' and s['name'] != '.dynsym':
            continue
        for sy in s.iter_symbols():
            if sy['st_value'] and sy['st_size'] and (sy['st_info']['type'] == 'STT_FUNC' or sy['st_size'] > 4):
                funcs[sy['st_value'] & ~1] = (cg.normalize(sy.name), sy['st_size'])
    return funcs


def decode_table(data, elf, disp_target, nops):
    # read ARM branch instructions in table: each 4 bytes = b #addr (cond AL: 0xEA??????)
    seg = None
    for s in elf.iter_segments():
        if s['p_type'] == 'PT_LOAD' and s['p_vaddr'] <= disp_target < s['p_vaddr'] + s['p_filesz']:
            seg = s
    targets = []
    base = disp_target
    for i in range(nops):
        w = int.from_bytes(data[base - seg['p_vaddr'] + seg['p_offset'] + i*4:][:4], 'little')
        tgt = base + i*4 + 8 + ((w & 0x00FFFFFF) << 2)
        targets.append(tgt & 0xFFFFFFFF)
    return targets


def handlers_for(img, start, end, calls_map):
    """collect BL targets made within [start,end)."""
    out = []
    for tgt, callers in calls_map.items():
        for c in callers:
            if start <= c < end:
                out.append((c, img.by_addr.get(tgt, f'0x{tgt:x}')))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--func', required=True)
    ap.add_argument('--json')
    args = ap.parse_args()
    img = Img()
    data = img.data
    faddr, fsize = img.syms[args.func][0], img.syms[args.func][1]
    md = Cs(CS_ARCH_ARM, CS_MODE_ARM); md.detail = False
    code = None
    for s in img.elf.iter_segments():
        if s['p_type'] == 'PT_LOAD' and s['p_vaddr'] <= faddr < s['p_vaddr'] + s['p_filesz']:
            code = data[faddr - s['p_vaddr'] + s['p_offset']:][:fsize]
    ins = list(md.disasm(code, faddr))
    # find cmp rN,#imm followed by addls pc,pc,rN,lsl#2
    for i in range(len(ins) - 1):
        a, b = ins[i], ins[i + 1]
        if a.mnemonic.startswith('cmp') and b.mnemonic.startswith('add') and 'pc, pc' in b.op_str and 'lsl #2' in b.op_str:
            nops = int(a.op_str.split('#')[1], 16) + 1
            reg = a.op_str.split(',')[0].strip()
            # branch after addls is default target
            default = ins[i + 2].op_str if ins[i + 2].mnemonic == 'b' else None
            disp_pc = b.address + 8  # addls pc,pc,rN,lsl#2 => base = addr+8
            print(f'DISPATCH {args.func}: 0..{nops-1} opcodes ({nops}), default={default}')
            table = decode_table(img.data, img.elf, disp_pc, nops)
            rows = []
            for op, tgt in enumerate(table):
                # handler may be inline (b) to a block; record block target + its BLs
                hs = handlers_for(img, tgt, tgt + 400, img.calls)
                names = sorted({img.by_addr.get(t & ~1, '') or t for t, _ in [] } | {n for _, n in hs})
                names = sorted(set(n for _, n in hs))
                rows.append({'op': op, 'handler': f'0x{tgt:x}', 'calls': names})
            if args.json:
                pathlib.Path(args.json).write_text(json.dumps({'func': args.func, 'nops': nops, 'default': default, 'rows': rows}, ensure_ascii=False, indent=1), encoding='utf-8')
            for r in rows:
                print(f"  op{r['op']:3d} @{r['handler']}: {', '.join(x.split('::')[-1] for x in r['calls'][:6])}")
            break
    else:
        print('no dispatch pattern found')


if __name__ == '__main__':
    main()
