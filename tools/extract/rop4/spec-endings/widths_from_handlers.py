"""Derive per-op operand widths for RoP4 func bank from onFunction handler bodies.

Method: disassemble EventMgr::onFunction; for each of the 121 jump-table bodies,
walk the straight-line region until the shared epilogue (0x8b000/0x8b004) and
count bytes fetched via EventMgr::GetFuncByteToken (bl 0x874a4 with immediate r1)
or shared helpers we resolve separately (SetSwitch pass-through: tier-1 count).
Writes _widths_probe.json.
"""
import pathlib, sys, importlib.util, json, io
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[4] / ".analysis" / "native-audit" / "deps"))
from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM
import probe as P

img = P.Img()
GGBT = 0x874a4
SETSW = 0x87b00
md = Cs(CS_ARCH_ARM, CS_MODE_ARM)

# onFunction jump table
code = img.read_at(0x8add8, 0xc94)
insns = list(md.disasm(code, 0x8add8))
byaddr = {i.address: i for i in insns}
addr_list = sorted(byaddr)

def region(start, limit=0x120):
    out = []
    a = start
    n = 0
    while a in byaddr and n < limit:
        ins = byaddr[a]
        out.append(ins)
        if ins.mnemonic == "b":
            try:
                t = int(ins.op_str.lstrip("#"), 16)
            except ValueError:
                break
            if t in (0x8b000, 0x8b004):  # epilogue
                break
            # follow local unconditional jumps (case fall-in)
            if 0x8add8 <= t < 0x8ba5c and t != a + 8:
                a = t
                continue
            break
        if ins.mnemonic in ("pop", "bx", "ldr", "stm", "ldm") and "pc" in ins.op_str:
            break
        a += 4
        n += 1
    return out

widths = {}
dispatch = {}
for op in range(121):
    entry = 0x8ae14 + 4 * op
    ins = byaddr.get(entry)
    tgt = int(ins.op_str.lstrip("#"), 16) if ins and ins.mnemonic == "b" else None
    n = None
    via = None
    if tgt is not None:
        for ins2 in region(tgt):
            if ins2.mnemonic == "bl":
                try:
                    t = int(ins2.op_str.lstrip("#"), 16)
                except ValueError:
                    continue
                if t == GGBT:
                    # find most recent mov r1,#imm
                    back = ins2.address - 4
                    for _ in range(6):
                        bi = byaddr.get(back)
                        if bi is None:
                            break
                        if bi.mnemonic == "mov" and bi.op_str.startswith("r1, #"):
                            n = (n or 0) + int(bi.op_str.split("#")[1], 0)
                            via = "gbt"
                            break
                        back -= 4
                elif t == SETSW:
                    via = (via or "") + "+setswitch"
                    back = ins2.address - 4
                    for _ in range(8):
                        bi = byaddr.get(back)
                        if bi is None:
                            break
                        if bi.mnemonic == "mov" and bi.op_str.startswith("r1, #"):
                            dispatch[op] = int(bi.op_str.split("#")[1], 0)
                            break
                        if bi.mnemonic == "mov" and bi.op_str == "r1, r6":
                            dispatch[op] = op
                            break
                        back -= 4
    widths[op] = n if n is not None else (0 if tgt is not None and region(tgt) else None)

tier1_reads = {0x6E: 3, 0x6F: 1, 0x70: 3, 0x71: 1, 0x72: 3, 0x73: 1, 0x74: 2, 0x75: 2, 0x76: 3, 0x77: 2, 0x78: 4}
for op, num in list(dispatch.items()):
    if num in tier1_reads:
        widths[op] = tier1_reads[num]
print(json.dumps({"widths": widths, "setswitchNum": dispatch}, indent=0))
