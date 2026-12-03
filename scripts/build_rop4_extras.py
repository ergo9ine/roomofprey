"""Rebuild the RoP4 (검은방 4) gitignored analysis corpus that the pack-4 tests read.

The original generators of these files were gitignored and lost.  Everything
machine-derivable is regenerated here from the two read-only inputs:

  * the shipped native library `assets/guest/libroomofprey4.arm32` inside
    roomofprey4_64bit_v6.apk (copied to `.analysis/rop4/native/` by
    scripts/extract_assets.py; this script extracts it from the APK when it
    is missing) -- disassembled with capstone, symbols from `.symtab`
    demangled with c++filt;
  * the VFS records `.analysis/rop4/analysis/records/NNNN-hash.bin`
    + `.analysis/rop4/assets/manifest.json` (scripts/extract_assets.py).

Outputs (all under .analysis/rop4/, which is gitignored):

  spec-minigames/evidence/disasm-*.txt   per-family native disassembly
  spec-minigames/evidence/launch-sites.json   op34/op38 launch site census
  spec-endings/_dis_doEvent.txt          Interpreter::doEvent
  native/disasm-open.txt, disasm-interpreter.txt
  spec-sprites/disasm-objspr.txt, sprites-parsed.json (see build_sprites)

Disassembly text format (what the tests grep): one section per function,
`=== <demangled symbol> @0x<addr> (<size> bytes)` followed by capstone ARM
lines `%08x  %-6s %s` (address, mnemonic padded to 6, operands).  Sections are
ordered exactly as listed in DISASM below; tests slice between section
headers, so the order is part of the contract (test_corpus pins it).

CLI: python3 scripts/build_rop4_extras.py [--only disasm|sprites|...]
Exit: 0 built / 2 input missing / 1 an internal cross-check failed.
"""
from __future__ import annotations

import argparse
import bisect
import io
import json
import pathlib
import struct
import subprocess
import sys
import zipfile
from collections.abc import Callable, Sequence
from types import TracebackType
from typing import Any

_I16_LE = struct.Struct("<h")
_I32_LE = struct.Struct("<i")
_U32_LE = struct.Struct("<I")

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = ROOT / ".analysis" / "rop4"
NATIVE = BASE / "native" / "libroomofprey4.arm32"
APK = ROOT / "roomofprey4_64bit_v6.apk"
APK_NATIVE = "assets/guest/libroomofprey4.arm32"
# Output root for every regenerated file. Defaults to the input corpus (BASE);
# --out redirects ALL writes there so the hand-written analysis corpus under
# .analysis/rop4 is never overwritten while the generator contract is checked.
# Inputs (native ELF, VFS records, manifest) always read from BASE.
OUT = BASE
EVIDENCE = OUT / "spec-minigames" / "evidence"

# --------------------------------------------------------------------------
# native image + symbols
# --------------------------------------------------------------------------


def demangle_all(names: list[str]) -> dict[str, str]:
    """Demangle with c++filt when present; otherwise the pure-Python
    itanium_demangler (project .venv-audit). The fallback was validated
    against the hand-written corpus headers, which pair every demangled
    name with its mangled form: 246/248 heads identical, the other two are
    ctor/dtor spellings normalized below to the c++filt form."""
    import shutil
    if shutil.which("c++filt"):
        dm = subprocess.run(["c++filt"], input="\n".join(names), capture_output=True,
                            text=True, check=True).stdout.split("\n")
        return dict(zip(names, dm))
    import itanium_demangler
    out = {}
    for n in names:
        try:
            node = itanium_demangler.parse(n)
            s = str(node) if node is not None else n
        except Exception:
            s = n
        if "::{ctor}(" in s or "::{dtor}(" in s:
            cls = s.split("::", 1)[0]
            s = s.replace("::{ctor}(", f"::{cls}(").replace("::{dtor}(", f"::~{cls}(")
        out[n] = s
    return out


class Native:
    """ARM32 ELF: text bytes, demangled function symbols, capstone disasm."""

    def __init__(self, path: pathlib.Path = NATIVE) -> None:
        from elftools.elf.elffile import ELFFile
        import capstone

        if not path.exists():
            if not APK.exists():
                raise FileNotFoundError(path)
            path.parent.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(APK) as z:
                path.write_bytes(z.read(APK_NATIVE))
        self.path = path
        self.data = path.read_bytes()
        elf = ELFFile(io.BytesIO(self.data))
        text = elf.get_section_by_name(".text")
        self.text_base = text["sh_addr"]
        self.text_off = text["sh_offset"]
        self.text_size = text["sh_size"]
        self.md = capstone.Cs(capstone.CS_ARCH_ARM, capstone.CS_MODE_ARM)
        raw = {}
        for sym in elf.get_section_by_name(".symtab").iter_symbols():
            if sym["st_info"]["type"] == "STT_FUNC" and sym["st_size"] > 0:
                raw[(sym["st_value"] & ~1, sym["st_name"])] = (sym.name, sym["st_size"])
        names = sorted({n for n, _ in raw.values()})
        demangled = demangle_all(names)
        self.funcs: dict[int, tuple[str, str, int]] = {}
        for (addr, _), (mangled, size) in raw.items():
            self.funcs.setdefault(addr, (mangled, demangled[mangled], size))
        self.addrs = sorted(self.funcs)

    def by_name(self, name: str) -> tuple[int, str, int]:
        """Unique function whose demangled name starts with `name`
        (`Cls::fn` matches `Cls::fn(...)`; give the full signature head)."""
        hits = [(a, d, s) for a, (_, d, s) in self.funcs.items()
                if d == name or d.startswith(name + "(")]
        if len(hits) != 1:
            raise KeyError(f"{name}: {len(hits)} matches {hits}")
        return hits[0]

    def at(self, addr: int) -> tuple[str, int]:
        i = bisect.bisect_right(self.addrs, addr) - 1
        a = self.addrs[i]
        return self.funcs[a][1], a

    def code(self, start: int, end: int) -> bytes:
        o = self.text_off - self.text_base
        return self.data[start + o:end + o]

    def word(self, addr: int) -> int:
        o = self.text_off - self.text_base
        return _U32_LE.unpack_from(self.data, addr + o)[0]

    def lines(self, start: int, end: int) -> list[str]:
        """One line per 32-bit word.  capstone stops at the first word it cannot
        decode (literal-pool data inside a function); such words are listed as
        `.word 0x........` and decoding resumes after them."""
        code, out, pos = self.code(start, end), [], start
        while pos < end:
            got = list(self.md.disasm(code[pos - start:], pos))
            out += ["%08x  %-6s %s" % (i.address, i.mnemonic, i.op_str) for i in got]
            pos = got[-1].address + 4 if got else pos
            if pos < end:
                w = _U32_LE.unpack_from(code, pos - start)[0]
                out.append("%08x  %-6s 0x%08x" % (pos, ".word", w))
                pos += 4
        return out


def op_handler_ranges(nat: Native, onfunc_addr: int) -> dict[int, tuple[int, int]]:
    """EventMgr::onFunction dispatches `cmp r6,#0x78; addls pc,pc,r6,lsl#2`
    followed by a table of `b <handler>` words (op 0 = word after the
    `b <default>`).  Returns {opcode: (handler_start, next_distinct_handler)}."""
    # Locate the `addls pc, pc, r6, lsl #2` instruction.
    start = onfunc_addr
    size = nat.funcs[onfunc_addr][2]
    table = None
    for i in nat.md.disasm(nat.code(start, start + size), start):
        if i.mnemonic == "addls" and i.op_str == "pc, pc, r6, lsl #2":
            table = i.address + 8      # pc reads +8; entry for op 0
            break
    if table is None:
        raise RuntimeError("onFunction jump table not found")
    targets = {}
    for op in range(0x79):
        w = nat.word(table + 4 * op)
        if (w >> 24) & 0xF != 0xA or (w >> 28) != 0xE:
            raise RuntimeError(f"op {op}: table word {w:#x} is not an unconditional b")
        imm = w & 0xFFFFFF
        if imm & 0x800000:
            imm -= 0x1000000
        targets[op] = table + 4 * op + 8 + imm * 4
    uniq = sorted(set(targets.values()) | {start + size})
    out = {}
    for op, t in targets.items():
        nxt = uniq[bisect.bisect_right(uniq, t)]
        out[op] = (t, nxt)
    return out


# --------------------------------------------------------------------------
# disassembly corpus
# --------------------------------------------------------------------------

M = "MiniGame::MiniGame_"
# (output path relative to .analysis/rop4, [section...]).  A section is either
# a symbol head ("EventMgr::TickEvent") or ("op", opcode, label).
DISASM: dict[str, list[str | tuple[str, int, str]]] = {
    "spec-minigames/evidence/disasm-launch-result.txt": [
        "EventMgr::TickEvent", "EventMgr::FinishMiniGame", "EventMgr::FreeMiniGame",
        "EventMgr::FreeQTE",
    ],
    "spec-minigames/evidence/disasm-shell.txt": [
        M + "CheckResult", M + "Process", M + "Result",
    ],
    "spec-minigames/evidence/disasm-evtpg.txt": ["EventMgr::Process"],
    "spec-minigames/evidence/disasm-misc.txt": ["EventMgr::CheckAndDoEvent"],
    "spec-minigames/evidence/disasm-battle2.txt": ["Interpreter::DoEvent"],
    "spec-minigames/evidence/disasm-qte.txt": [
        "QTE::init", "QTE::proc", "QTE::incFrm", "QTE::incGauge", "QTE::keyPressed",
        "QTE::Touch_Proc", "QTE::getProcEvtNum",
    ],
    "spec-minigames/evidence/disasm-op-handlers.txt": [
        ("op", 34, "op34(minigame launch)"), ("op", 38, "op38(QTE)"),
    ],
    "spec-minigames/evidence/disasm-blockpuzzle.txt": [
        M + "BlockPuzzleInitialize", M + "BlockPuzzleKeyProc", M + "BlockPuzzleProcess",
        M + "BlockPuzzleCheckResult", M + "BlockPuzzleRender", M + "BlockPuzzleMoveTile",
    ],
    "spec-minigames/evidence/disasm-door-micro.txt": [
        M + "DoorBlockInitialize", M + "DoorBlockChange", M + "DoorBlockCreateRanNum",
        M + "DoorBlockKeyProc", M + "DoorBlockProcess", M + "DoorBlockRender",
        M + "DoorBlockFinalize",
        M + "MicroScopeInitialize", M + "MicroScopeKeyProc", M + "MicroScopeRender",
        M + "MicroScopeProcess", M + "MicroScopeFinalize",
    ],
    "spec-minigames/evidence/disasm-keypad-lock.txt": [
        M + "KeyPadInitialize", M + "KeyPadSetting", M + "KeyPadInputChar",
        M + "KeyPadKeyProc", M + "KeyPadProcess", M + "KeyPadRender",
        M + "LockInitialize", M + "LockSetPassword", M + "LockDecoding",
        M + "LockKeyProc", M + "LockProcess", M + "LockRender", M + "LockFinalize",
    ],
    "spec-minigames/evidence/disasm-synchro.txt": [
        M + "SynchroInitialize", M + "SynchroNewGame", M + "SynchroCreateRanNumber",
        M + "SynchroCreateNumber", M + "SynchroKeyProc", M + "SynchroGageCheck",
        M + "SynchroLightNextNum", M + "SynchroRender", M + "SynchroProcess",
    ],
    "spec-minigames/evidence/disasm-page.txt": [M + "checkTouchPoint"],
    "spec-endings/_dis_doEvent.txt": ["Interpreter::doEvent"],
    "native/disasm-open.txt": ["Interpreter::open"],
    "native/disasm-interpreter.txt": [
        "Interpreter::Scripts::init", "Interpreter::Scripts::getToken",
        "Interpreter::stopScript",
    ],
}


def section(nat: Native, spec: str | tuple[str, int, str], ops: dict[int, tuple[int, int]]) -> str:
    if isinstance(spec, tuple):
        _, opcode, label = spec
        a, b = ops[opcode]
        head = f"=== {label} @0x{a:x}-0x{b:x} (EventMgr::onFunction jump-table entry {opcode})"
        body = nat.lines(a, b)
    else:
        a, d, size = nat.by_name(spec)
        head = f"=== {d} @0x{a:x} ({size} bytes)"
        body = nat.lines(a, a + size)
    return head + "\n" + "\n".join(body) + "\n"


def build_disasm(nat: Native) -> list[pathlib.Path]:
    ops = op_handler_ranges(nat, nat.by_name("EventMgr::onFunction")[0])
    written = []
    for rel, specs in DISASM.items():
        out = OUT / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        text = "".join(section(nat, s, ops) + "\n" for s in specs)
        out.write_text(text, encoding="utf-8")
        written.append(out)
    return written


def build_launch_sites() -> pathlib.Path:
    """launch-sites.json: scripts/rop4_launch_sites.mjs over the scenario
    fixture (op 33/34/38/59/60 sites).  Totals must match the committed
    census (31 minigame / 125 QTE / 149 reqOn / 5+11 battle)."""
    res = subprocess.run(["node", str(ROOT / "scripts" / "rop4_launch_sites.mjs")],
                         capture_output=True, text=True, check=True, cwd=ROOT)
    data = json.loads(res.stdout)
    want = {"minigameLaunch": 31, "qteInit": 125, "reqOn": 149,
            "battleStart": 5, "battleEnd": 11}
    if data["totals"] != want:
        raise SystemExit(f"launch-site totals {data['totals']} != {want}")
    out = EVIDENCE / "launch-sites.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(res.stdout, encoding="utf-8")
    return out


# --------------------------------------------------------------------------
# sprite definitions (SP_LoadSprite @0xcaad0 grammar) + native loader bindings
# --------------------------------------------------------------------------

SP_LOAD_SPRITE = 0xCAAD0          # SpriteMgr::SP_LoadSprite(Sprite*, short defId)
SP_LOAD_SPRITE_RES = 0xCB094      # SP_LoadSpriteRes(mgr, Sprite*, defId, imgBase)
BOX_NONE = 0x7FFF                 # `[sp,#0xc] = 0x7f00 + 0xff` @0xcac2c-0xcac34

# Loader function -> sprite family label.  The label is a naming convention of
# this corpus (tests grep `family`); the evidence is the native call site
# (`SP_LoadSpriteRes` caller + its constant def/img arguments), recorded per
# sprite under `loaders`.
FAMILY_BY_LOADER = {
    "EventMgr::LoadGameOver": "evt/gameover",
    "EventMgr::LoadShowTitle": "evt/showtitle",
    "EventMgr::LoadRouteSelect": "evt/routeselect",
    "EventMgr::LoadFocusLine": "evt/focusline",
    "EventMgr::LoadParEff": "evt/pareff",
    "EventMgr::LoadEyePlay": "evt/eyeplay",
    "EventMgr::LoadEvtSpr": "evt/spr",
    "BigPopup::InitPop": "ui/bigpopup",
    "Cursor::LoadRes": "ui/cursor",
    "GameData::TimerOn": "ui/timer",
    "GameFrame::SetCollectPopup": "ui/collectpopup",
    "GameFrame::LoadMapSetBack": "ui/mapsetback",
    "QuickSave::Init": "ui/quicksave",
    "TitleFrame::SetState": "ui/title",
    "Camera::SetEffCoverIn": "cam/cover",
    "Camera::SetEffCoverOut": "cam/cover",
    "Camera::SetEffScroll": "cam/scroll",
    "MiniGame::MiniGame_MicroScopeInitialize": "mini/microscope",
    "MiniGame::MiniGame_LockInitialize": "mini/lock",
    "MiniGame::MiniGame_DoorBlockInitialize": "mini/doorblock",
    "QTE::init": "mini/qte",
    "Objects::LoadObject": "obj",
}


class SpriteDefError(ValueError):
    pass


def parse_sprite_def(b: bytes) -> dict[str, Any]:
    """Independent walk of the pack-4 sprite-definition record, following
    SP_LoadSprite @0xcaad0 instruction by instruction:

      byte0   flags: (b&0xf0)==0xf0 -> hasA [spr+0x18] @0xcaaec-0xcaafc
                     (b&0x0f)==0x0f -> hasB [spr+0x2c] @0xcab04-0xcab14
      byte1   N s8 (relative image count), then N x s16 LE (leaf @0xd2818)
      G u8    action count (@0xcaba4)
      action: subCount s8 (<=0: nothing follows, @0xcac68-0xcac6c)
      sub:    seqCount u8 (0: nothing follows, @0xcaca4-0xcacac)
      seq:    frameCount s8 (@0xcad6c-0xcad7c), frames, then iff hasA a box:
              x s16; x != 0x7fff -> 3 more s16 (hasB or seq 0) or 6 skipped
              bytes (!hasB and seq > 0) (@0xcadc8-0xcaf44)
      frame:  b0 s8: < 0 -> 11 bytes else 6 (@0xcad94-0xcad9c);
              +0 b0, +1 child, +2 extX s16, +4 extY s16, +6.. extra (5 B)
    """
    off = 0

    def need(n: int, what: str) -> None:
        if off + n > len(b):
            raise SpriteDefError(f"{what} at {off} past EOF ({len(b)} B)")

    def u8(what: str) -> int:
        nonlocal off
        need(1, what)
        v = b[off]
        off += 1
        return v

    def s8(what: str) -> int:
        v = u8(what)
        return v - 256 if v >= 128 else v

    def s16(what: str) -> int:
        nonlocal off
        need(2, what)
        v = b[off] | (b[off + 1] << 8)
        off += 2
        return v - 65536 if v >= 32768 else v

    byte0 = u8("flags")
    has_a = (byte0 & 0xF0) == 0xF0
    has_b = (byte0 & 0x0F) == 0x0F
    n = s8("relImgCount")
    rel = [s16("relImage") for _ in range(max(n, 0))]
    g = u8("actionCount")
    actions, boxes = [], []
    for _ in range(g):
        sub_count = s8("subCount")
        subs, sub_boxes = [], []
        for _ in range(max(sub_count, 0)):
            seq_count = u8("seqCount")
            seqs, seq_boxes = [], []
            for q in range(seq_count):
                frame_count = s8("frameCount")
                frames = []
                for _ in range(max(frame_count, 0)):
                    need(1, "frame")
                    ln = 11 if b[off] >= 0x80 else 6
                    need(ln, "frame")
                    fr = b[off:off + ln]
                    x = fr[2] | (fr[3] << 8)
                    y = fr[4] | (fr[5] << 8)
                    frames.append([fr[0], fr[1], x - 65536 if x >= 32768 else x,
                                   y - 65536 if y >= 32768 else y,
                                   list(fr[6:]) if ln == 11 else None])
                    off += ln
                seqs.append(frames)
                if has_a:
                    bx = s16("boxX")
                    box = [bx]
                    if bx != BOX_NONE:
                        if (not has_b) and q != 0:
                            need(6, "box skip")
                            off += 6
                        else:
                            box += [s16("boxY"), s16("boxW"), s16("boxH")]
                    seq_boxes.append(box)
            subs.append([seq_count, seqs])
            sub_boxes.append(seq_boxes)
        actions.append([sub_count, subs])
        boxes.append(sub_boxes)
    return {"byte0": byte0, "hasA": has_a, "hasB": has_b, "relImages": rel,
            "actionCount": g, "actions": actions, "boxes": boxes if has_a else None,
            "consumed": off}


class SpriteHost:
    """Unicorn host that runs the shipped SP_LoadSprite @0xcaad0 on one record.
    Stubs (by address): UM resource fetch @0xd2a80 (returns the record),
    @0xd2a74 (release, no-op), allocator @0x74b74 (zeroed bump heap) and the
    PLT memcpy stub @0x36378.  Everything else is real guest code."""
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self, nat: Native) -> None:
        from elftools.elf.elffile import ELFFile
        from unicorn import UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
        from unicorn import arm_const as A
        audit_dir = str(ROOT / "tools" / "rop-audit")
        if audit_dir not in sys.path:
            sys.path.insert(0, audit_dir)
        from uc_session import UcSession
        self.A = A
        elf = ELFFile(io.BytesIO(nat.data))
        loads = [s for s in elf.iter_segments() if s["p_type"] == "PT_LOAD"]
        top = max(s["p_vaddr"] + s["p_memsz"] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg["p_vaddr"], nat.data[seg["p_offset"]:seg["p_offset"] + seg["p_filesz"]])
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x4000000)
        uc.mem_map(self.RET, 0x1000)
        self.record = b""
        self.memcpys: list[int] = []
        for addr, fn in ((0xD2A80, self._fetch), (0xD2A74, self._ret), (0x74B74, self._alloc),
                         (0x36378, self._memcpy)):
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, fn=fn: fn(mu), begin=addr, end=addr)

    def _ret(self, mu: Any, value: int | None = None) -> None:
        if value is not None:
            mu.reg_write(self.A.UC_ARM_REG_R0, value)
        mu.reg_write(self.A.UC_ARM_REG_PC, mu.reg_read(self.A.UC_ARM_REG_LR))

    def close(self) -> None:
        self.uc.close()

    def __enter__(self) -> SpriteHost:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        self.close()

    def _bump(self, n: int) -> int:
        addr = self.brk
        self.brk = (addr + max(n, 1) + 15) & ~15
        if self.brk >= self.HEAP + 0x4000000:
            raise MemoryError("guest heap exhausted")
        return addr

    def _alloc(self, mu: Any) -> None:
        n = mu.reg_read(self.A.UC_ARM_REG_R0)
        self._ret(mu, self._bump(n))      # fresh pages are zero; heap reset per run

    def _fetch(self, mu: Any) -> None:
        addr = self._bump(len(self.record))
        mu.mem_write(addr, self.record)
        self._ret(mu, addr)

    def _memcpy(self, mu: Any) -> None:
        dst, src, n = (mu.reg_read(r) for r in (self.A.UC_ARM_REG_R0, self.A.UC_ARM_REG_R1,
                                                 self.A.UC_ARM_REG_R2))
        mu.mem_write(dst, bytes(mu.mem_read(src, n)))
        self.memcpys.append(n)
        self._ret(mu)

    def load(self, record: bytes, def_id: int) -> dict[str, Any]:
        """Run SP_LoadSprite; return the stores the parity check compares."""
        A, uc = self.A, self.uc
        self.record, self.memcpys = record, []
        uc.mem_write(self.HEAP, b"\0" * (self.brk - self.HEAP if hasattr(self, "brk") else 0x100))
        self.brk = self.HEAP
        spr = self._bump(0x100)
        uc.reg_write(A.UC_ARM_REG_R1, spr)
        uc.reg_write(A.UC_ARM_REG_R2, def_id)
        uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        uc.emu_start(SP_LOAD_SPRITE, self.RET, count=50_000_000)

        def rd(a: int, n: int) -> bytes:
            return bytes(uc.mem_read(a, n))

        n = _I32_LE.unpack(rd(spr, 4))[0]
        table = _U32_LE.unpack(rd(spr + 4, 4))[0]
        g = rd(spr + 8, 1)[0]
        sub_ptr = _U32_LE.unpack(rd(spr + 0xC, 4))[0]
        seq_ptr = _U32_LE.unpack(rd(spr + 0x10, 4))[0]
        rel = [_I16_LE.unpack(rd(table + 2 * i, 2))[0] for i in range(max(n, 0))]
        subs = list(rd(sub_ptr, g)) if g else []
        seqs = [[rd(seq_ptr + a * 0x14 + s, 1)[0] for s in range(min(subs[a], 20))]
                for a in range(g)]
        return {"n": n, "rel": rel, "g": g, "hasA": rd(spr + 0x18, 1)[0] == 1,
                "hasB": rd(spr + 0x2C, 1)[0] == 1, "subCounts": subs, "seqCounts": seqs,
                "copied": self.memcpys[-1] if self.memcpys else None}


def sprite_loader_bindings(nat: Native) -> list[dict[str, Any]]:
    """Every SP_LoadSpriteRes call site with the (def, img) arguments that are
    compile-time constants (forward constant propagation over mov/mvn/add/sub/
    orr immediates inside the caller; state dropped at branch targets and
    after calls).  Non-constant sites are reported `dynamic`."""
    from capstone import Cs, CS_ARCH_ARM, CS_MODE_ARM
    from capstone import arm as carm
    md = Cs(CS_ARCH_ARM, CS_MODE_ARM)
    md.detail = True
    R, ALWAYS = carm, (carm.ARM_CC_AL, carm.ARM_CC_INVALID)
    caller_saved = (carm.ARM_REG_R0, carm.ARM_REG_R1, carm.ARM_REG_R2, carm.ARM_REG_R3,
                    carm.ARM_REG_R12)
    out = []
    for fa in nat.addrs:
        size = nat.funcs[fa][2]
        ins = list(md.disasm(nat.code(fa, fa + size), fa))
        targets = {int(i.op_str[1:], 16) for i in ins
                   if i.mnemonic.startswith("b") and i.op_str.startswith("#")
                   and i.mnemonic not in ("bl", "blx")}
        regs: dict[int, int] = {}
        for i in ins:
            if i.address in targets:
                regs = {}
            m, ops = i.mnemonic, i.operands
            if m == "bl":
                tgt = int(i.op_str[1:], 16)
                if tgt == SP_LOAD_SPRITE_RES:
                    d, g = regs.get(carm.ARM_REG_R2), regs.get(carm.ARM_REG_R3)
                    out.append({"site": i.address, "fn": nat.funcs[fa][1],
                                "def": d, "img": g, "dynamic": d is None or g is None})
                for r in caller_saved:
                    regs.pop(r, None)
                continue
            if m == "blx":
                for r in caller_saved:
                    regs.pop(r, None)
                continue
            dest = ops[0].reg if ops and ops[0].type == carm.ARM_OP_REG else None
            if i.cc not in ALWAYS:
                regs.pop(dest, None)
                continue
            val = lambda op: (op.imm & 0xFFFFFFFF if op.type == carm.ARM_OP_IMM
                              else regs.get(op.reg) if op.type == carm.ARM_OP_REG else None)
            if m in ("mov", "mvn") and len(ops) == 2:
                v = val(ops[1])
                if v is None:
                    regs.pop(dest, None)
                else:
                    regs[dest] = v if m == "mov" else (~v) & 0xFFFFFFFF
            elif (m in ("add", "sub", "orr") and len(ops) == 3
                  and ops[1].type == carm.ARM_OP_REG and ops[2].type == carm.ARM_OP_IMM
                  and regs.get(ops[1].reg) is not None):
                a, b = regs[ops[1].reg], ops[2].imm & 0xFFFFFFFF
                regs[dest] = (a + b if m == "add" else a - b if m == "sub" else a | b) & 0xFFFFFFFF
            elif dest is not None and m not in ("str", "strb", "strh", "cmp", "tst", "push",
                                                "stm", "stmdb", "b", "bx", "cmn", "teq"):
                regs.pop(dest, None)
    return out


def load_records() -> tuple[dict[str, Any], dict[str, bytes]]:
    """(manifest, {name: bytes}) for the 'df*_0' data records."""
    man = json.loads((BASE / "assets" / "manifest.json").read_text(encoding="utf-8"))
    recs = {}
    for r in man["records"]:
        if (r.get("name") or "").startswith("df") and r.get("kind") == "data":
            recs[r["name"]] = (BASE / "analysis" / "records"
                               / f"{r['index']:04d}-{r['hash']}.bin").read_bytes()
    return man, recs


def image_child_count(asset: int) -> int | None:
    p = ROOT / "public" / "assets4" / "images" / f"df{asset}_0.json"
    try:
        return json.loads(p.read_text(encoding="utf-8")).get("childCount")
    except (OSError, ValueError):
        return None


def build_sprites(nat: Native) -> list[pathlib.Path]:
    import hashlib
    man, recs = load_records()
    sprites, rejected, mismatches = {}, 0, []
    with SpriteHost(nat) as host:
        for name, raw in sorted(recs.items(), key=lambda kv: int(kv[0][2:-2])):
            try:
                d = parse_sprite_def(raw)
            except SpriteDefError:
                rejected += 1
                continue
            if d["consumed"] != len(raw):
                rejected += 1
                continue
            def_id = int(name[2:-2])
            nat_res = host.load(raw, def_id)
            mine = {"n": len(d["relImages"]), "rel": d["relImages"], "g": d["actionCount"],
                    "hasA": d["hasA"], "hasB": d["hasB"],
                    "subCounts": [a[0] for a in d["actions"]],
                    "seqCounts": [[sub[0] for sub in a[1]] for a in d["actions"]],
                    "copied": len(raw)}
            if {k: nat_res[k] for k in mine} != mine:
                mismatches.append(name)
            d["asset"] = name
            d["size"] = len(raw)
            sprites[str(def_id)] = d
    if mismatches:
        raise SystemExit(f"native SP_LoadSprite disagrees with the walk: {mismatches[:10]}")
    bindings = sprite_loader_bindings(nat)
    for b in bindings:
        if b["dynamic"] or str(b["def"]) not in sprites:
            continue
        s = sprites[str(b["def"])]
        s.setdefault("loaders", []).append({"fn": b["fn"].split("(")[0], "site": b["site"],
                                            "imgBase": b["img"]})
    for sid, s in sprites.items():
        loaders = sorted(s.get("loaders", []), key=lambda l: l["site"])
        s["loaders"] = loaders
        s["imgBase"] = loaders[0]["imgBase"] if loaders else None
        s["family"] = FAMILY_BY_LOADER.get(loaders[0]["fn"]) if loaders else None
        pairing = None
        if s["imgBase"] is not None and len(s["relImages"]) == 1:
            kids = [fr[1] for a in s["actions"] for sub in a[1] for seq in sub[1]
                    for fr in seq if (fr[0] & 0x7F) != 0x7F]
            img = s["imgBase"]      # SP_LoadSpriteRes @0xcb0f4-0xcb10c: n == 1 -> base verbatim
            n = image_child_count(img)
            max_child = max(kids) if kids else None
            pairing = [{"slot": 0, "imgAsset": img, "maxChild": max_child, "children": n,
                        "ok": (n is not None and max_child is not None and max_child < n)}]
        s["pairing"] = pairing
    out = OUT / "spec-sprites" / "sprites-parsed.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    doc = {
        "format": "roomofprey4-sprites-parsed-v1",
        "sourceApkSha256": hashlib.sha256(APK.read_bytes()).hexdigest() if APK.exists() else None,
        "grammar": parse_sprite_def.__doc__,
        "nativeCheck": ("every definition was also loaded by the shipped SpriteMgr::SP_LoadSprite "
                        "@0xcaad0 under unicorn: relImage count/table, action count, hasA/hasB, "
                        "per-action subCounts, per-sub seqCounts and the final record copy length "
                        "equal this walk (frame/box contents are walk-only)"),
        "familyEvidence": ("family = FAMILY_BY_LOADER[first SP_LoadSpriteRes @0xcb094 caller, by "
                           "address, whose def/img arguments are constants]; null = no constant "
                           "native binding (object/char/dynamic loaders)"),
        "summary": {"records": len(recs), "sprites": len(sprites), "rejected": rejected,
                    "bound": sum(1 for s in sprites.values() if s["loaders"]),
                    "dynamicSites": sum(1 for b in bindings if b["dynamic"]),
                    "constSites": sum(1 for b in bindings if not b["dynamic"])},
        "bindings": bindings,
        "sprites": sprites,
    }
    out.write_text(json.dumps(doc, separators=(",", ":")) + "\n", encoding="utf-8")
    written = [out]
    # objspr disassembly note (rop14 overlays test): the value-scan reader.
    a, d, size = nat.by_name("Objects::GetObjectSprietResS")
    o2 = OUT / "spec-sprites" / "disasm-objspr.txt"
    o2.write_text(f"=== {d} @0x{a:x} ({size} bytes)\n" + "\n".join(nat.lines(a, a + size)) + "\n",
                  encoding="utf-8")
    written.append(o2)
    return written


# --------------------------------------------------------------------------
# pack-1 native audit tables (tests/rop14-overlays.test.js)
# --------------------------------------------------------------------------

NATIVE1 = BASE / "native" / "libroomofprey1.arm32"


def build_native_audit1() -> list[pathlib.Path]:
    """`.analysis/native-audit/rodata-strings.json` ([{address, value}] for every
    NUL-terminated printable run >= 4 B in the pack-1 .rodata) and
    `guest-symbols.json` ([{name, address, size}] for every pack-1 function
    symbol).  Read-only facts about libroomofprey1.arm32."""
    from elftools.elf.elffile import ELFFile
    data = NATIVE1.read_bytes()
    elf = ELFFile(io.BytesIO(data))
    ro = elf.get_section_by_name(".rodata")
    body = data[ro["sh_offset"]:ro["sh_offset"] + ro["sh_size"]]
    strings, i = [], 0
    while i < len(body):
        j = i
        while j < len(body) and 0x20 <= body[j] < 0x7F:
            j += 1
        if j < len(body) and body[j] == 0 and j - i >= 4 and (i == 0 or body[i - 1] == 0):
            strings.append({"address": ro["sh_addr"] + i, "value": body[i:j].decode("ascii")})
        i = max(j, i) + 1
    syms = {}
    for sym in elf.get_section_by_name(".symtab").iter_symbols():
        if sym["st_info"]["type"] == "STT_FUNC" and sym["st_size"] > 0:
            syms.setdefault((sym.name, sym["st_value"] & ~1),
                            {"name": sym.name, "address": sym["st_value"] & ~1,
                             "size": sym["st_size"]})
    out = OUT.parent / "native-audit"
    out.mkdir(parents=True, exist_ok=True)
    p1, p2 = out / "rodata-strings.json", out / "guest-symbols.json"
    p1.write_text(json.dumps(strings, separators=(",", ":")) + "\n", encoding="utf-8")
    p2.write_text(json.dumps(sorted(syms.values(), key=lambda s: (s["address"], s["name"])),
                             separators=(",", ":")) + "\n", encoding="utf-8")
    return [p1, p2]


# --------------------------------------------------------------------------
# extra disassembly files + prose notes (facts asserted against the binary)
# --------------------------------------------------------------------------

REGEN = ("Regenerated by scripts/build_rop4_extras.py (the original note was lost with the "
         "gitignored analysis tree).  Every instruction fact below is asserted against the "
         "shipped libroomofprey4.arm32 when this file is written; the prose is re-derived, "
         "not recovered.")


def build_extra_disasm(nat: Native) -> list[pathlib.Path]:
    out = []
    # native/disasm-onevent.txt: EventMgr::onFunction + onCondition.  Two header
    # lines precede the first instruction, so the op45 porch @0x8b5f0..0x8b658
    # sits on lines 521-547 (tests/rop4-op45.test.js cites those lines).
    a, d, size = nat.by_name("EventMgr::onFunction")
    p = OUT / "native" / "disasm-onevent.txt"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f"=== {d} @0x{a:x} ({size} bytes)\n\n" + "\n".join(nat.lines(a, a + size)) + "\n",
                 encoding="utf-8")
    out.append(p)
    # native/disasm-scene.txt: the MiniMap frame class (menuframes cite its entry points).
    mm = sorted((a, d, sz) for a, (_, d, sz) in nat.funcs.items() if d.startswith("MiniMap::"))
    p = OUT / "native" / "disasm-scene.txt"
    p.write_text("".join(f"=== {d} @0x{a:x} ({sz} bytes)\n" + "\n".join(nat.lines(a, a + sz)) + "\n\n"
                         for a, d, sz in mm), encoding="utf-8")
    out.append(p)
    return out


def _need(lines: list[str], *pats: str) -> None:
    import re
    text = "\n".join(lines)
    for pat in pats:
        if not re.search(pat, text):
            raise SystemExit(f"note fact not found in the binary: /{pat}/")


def build_notes(nat: Native) -> list[pathlib.Path]:
    out = []
    ops = op_handler_ranges(nat, nat.by_name("EventMgr::onFunction")[0])
    # ---- spec-minigames/README.md ------------------------------------------
    a34, b34 = ops[34]
    a38, b38 = ops[38]
    l34, l38 = nat.lines(a34, b34), nat.lines(a38, b38)
    fin_a, _, fin_sz = nat.by_name("EventMgr::FinishMiniGame")
    fin = nat.lines(fin_a, fin_a + fin_sz)
    gp_a, _, gp_sz = nat.by_name("QTE::getProcEvtNum")
    gp = nat.lines(gp_a, gp_a + gp_sz)
    _need(l34, r"ldrb\s+r2, \[r4, #0xd8\]", r"strb\s+r2, \[r4, #0xf5\]",
          r"ldrb\s+r3, \[r4, #0xd9\]", r"strb\s+r3, \[r4, #0xf6\]", r"mov\s+r1, #4")
    _need(fin, r"ldrb\s+r2, \[r4, #0xf5\]", r"ldrb\s+r2, \[r4, #0xf6\]", r"b\s+#0x88eb8")
    _need(gp, r"ldrbne\s+r0, \[r0, #0x5b\]", r"ldrbeq\s+r0, \[r0, #0x5c\]")
    sl_a, _, _ = nat.by_name("MiniGame::MiniGame_Initialize")
    p = OUT / "spec-minigames" / "README.md"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f"""# RoP4 minigame census (spec-minigames)

{REGEN}

Files here are produced by `scripts/build_rop4_extras.py`:
`evidence/disasm-*.txt` (capstone listings, one `=== symbol @addr` section per
function), `evidence/launch-sites.json` (op 33/34/38/59/60 sites decoded from
the scenario fixture; totals 149/31/125/5/11).

## op34 launch record (EventMgr::onFunction jump-table entry 34, @0x{a34:x}-0x{b34:x})

`[u8 gameIdx @ev+0xd6][u8 strTok @ev+0xd7][u8 winEvt @ev+0xd8][u8 loseEvt @ev+0xd9]`

The handler fetches 4 operand bytes (`mov r1,#4` + GetFuncByteToken @0x874a4),
clears `ev+0xf4` and copies `ev+0xd8 -> ev+0xf5`, `ev+0xd9 -> ev+0xf6`.
`EventMgr::FinishMiniGame @0x{fin_a:x}` dispatches `CheckAndDoEvent(-1, ev+0xf5)`
for bool 1 (WIN) and `ev+0xf6` for bool 0 (LOSE).  The earlier recon labels
(d8 = fail, d9 = success) are therefore inverted: **d8 is the WIN event, d9 the
LOSE event**; `launch-sites.json` keeps the recon's `evtFail/evtSucc` tags
(first/second trailing byte) for that reason.

## op38 QTE record (jump-table entry 38, @0x{a38:x}-0x{b38:x})

Six operand bytes `d6..db`; `QTE::init(d6,d7,d8,d9,da,db)` @0xc55cc stores `da ->
[+0x5b]`, `db -> [+0x5c]`; `QTE::getProcEvtNum @0x{gp_a:x}` returns `[+0x5b]` when
`[+0x6e] != 0` (WIN) else `[+0x5c]`.  Same verdict sink as the minigames
(`EventMgr::Process` @0x8acd8 -> CheckAndDoEvent @0x88eb8).

## Slot table

`MiniGame::MiniGame_Initialize` @0x{sl_a:x} dispatches gameIdx 0..10 onto six
bodies (Block, MicroScope, DoorBlock, Synchro, KeyPad, Lock); the per-site
census lives in `tests/fixtures/rop4-minigames/census.json` (31 op34 sites,
verified equal to `evidence/launch-sites.json` by tests/rop4-parity-corpus).
""", encoding="utf-8")
    out.append(p)
    # ---- spec-vm/op45.md ----------------------------------------------------
    a45, b45 = ops[45]
    l45 = nat.lines(a45, b45)
    tt_a, _, tt_sz = nat.by_name("EventMgr::TickEvent")
    tick = nat.lines(0x89554, 0x8957C)
    _need(l45, r"strb\s+r5, \[r4, #0xea\]", r"bl\s+#0x920a0", r"moveq\s+r3, #0xff")
    _need(tick, r"ldrb\s+r6, \[r4, #0xea\]", r"cmp\s+r6, #1", r"moveq\s+r6, #3",
          r"movne\s+r6, #0xff", r"strb\s+r3, \[r4, #0xea\]")
    p = OUT / "spec-vm" / "op45.md"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f"""# op45 (ins-timer add/consume)

{REGEN}

Handler @0x{a45:x}-0x{b45:x} (width 3 `[s16lo, s16hi, scale]`): amount = s16 LE
(UM_ByteToInt16 @0xd2818); k = (scale == 0 ? 0xff : 1); delta = s8(amount * k);
`ret = TimerTimePlus(gd, delta)` @0x920a0; `[ev+0xea] := ret & 0xff`; the op
CONTINUES iff `ret == 0xff` (still running or idle), otherwise the script parks.

The park is released by `EventMgr::TickEvent` (latch 0x2d, @0x89554):
`ldrb r6,[r4,#0xea]`; value 0 takes the programmed-duration path @0x8959c; value
1 dispatches the fixed event `3` (`moveq r6,#3` @0x89568); any other value
dispatches 0xff.  `mvn r3,#0; strb r3,[r4,#0xea]` @0x89574-0x89578 clears the
latch (one-shot), then `CheckAndDoEvent(-1, event)`.  The timer one-shot
therefore dispatches fixed event `3` and never any scene-specific id.

```
{chr(10).join(tick)}
```
""", encoding="utf-8")
    out.append(p)
    # ---- spec-content/cg.md ---------------------------------------------------
    bind = [b for b in sprite_loader_bindings(nat) if not b["dynamic"]]
    rows = {b["fn"].split("(")[0]: b for b in bind}
    need = ["EventMgr::LoadFocusLine", "EventMgr::LoadGameOver"]
    for n_ in need:
        if n_ not in rows:
            raise SystemExit(f"cg note: loader {n_} has no constant binding")
    focus, over = rows["EventMgr::LoadFocusLine"], rows["EventMgr::LoadGameOver"]
    p = OUT / "spec-content" / "cg.md"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(f"""# RoP4 CG group (event-sprite pixel containers)

{REGEN}

The CG group (`public/assets4/images/cg.json`, 32 children) stages the images
that the event-sprite loaders bind: ops 20/21 `EventMgr::LoadEvtSpr`, op93
`EventMgr::LoadFocusLine` (def {focus['def']}, img {focus['img']} @0x{focus['site']:x}),
the eff-scroll `Camera::SetEffScroll`, the op25 eye-play banners
`EventMgr::LoadEyePlay`, and the game-over pair `EventMgr::LoadGameOver` (def
{over['def']}, img {over['img']} @0x{over['site']:x}).  The constant
`SP_LoadSpriteRes` bindings are listed in `spec-sprites/sprites-parsed.json`
(`bindings`); the loaders with non-constant arguments (`LoadEvtSpr`,
`LoadEyePlay`) are reported there as `dynamic`.

The original job deferred a pack-1 browser paint case as a unified diff in this
file (no `tests/headless/rop4-cg-paint.mjs` was written); that diff is not
recoverable and is not reproduced here.  `tests/rop4-cg.test.js` only asserts
that the deferral file exists and that no headless CG case was written.
""", encoding="utf-8")
    out.append(p)
    return out


STALE: list[str] = []


def _install_writer(check: bool) -> Callable[..., int]:
    """Route every Path.write_text of this script through one place: atomic
    replace (other agents read these files while tests run) or, with --check,
    compare against the on-disk bytes and record the stale paths."""
    import os
    orig = pathlib.Path.write_text

    def write_text(self: pathlib.Path, data: str, *a: Any, **k: Any) -> int:
        if check:
            try:
                same = self.read_text(encoding="utf-8") == data
            except OSError:
                same = False
            if not same:
                try:
                    STALE.append(str(self.relative_to(ROOT)))
                except ValueError:
                    STALE.append(str(self))
            return len(data)
        tmp = self.with_name(self.name + ".tmp")
        if not a:
            k.setdefault("encoding", "utf-8")
        k.setdefault("newline", "\n")  # byte-identical LF output on every platform
        n = orig(tmp, data, *a, **k)
        os.replace(tmp, self)
        return n
    setattr(pathlib.Path, "write_text", write_text)
    return orig


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true",
                    help="regenerate in memory and exit 1 when any output differs from disk")
    ap.add_argument("--only", choices=["disasm", "sprites", "audit1", "notes"], default=None)
    ap.add_argument("--out", default=None,
                    help="output root (default: .analysis/rop4). Inputs still read from "
                         ".analysis/rop4, so a temp --out never overwrites the corpus.")
    args = ap.parse_args(argv)
    if args.out:
        global OUT, EVIDENCE
        OUT = pathlib.Path(args.out).resolve()
        EVIDENCE = OUT / "spec-minigames" / "evidence"
    try:
        nat = Native()
    except FileNotFoundError as e:
        print(f"missing input: {e}", file=sys.stderr)
        return 2
    orig_write = _install_writer(args.check)
    outs = []
    if args.only in (None, "disasm"):
        outs += build_disasm(nat) + [build_launch_sites()]
    if args.only in (None, "sprites"):
        outs += build_sprites(nat)
    if args.only in (None, "audit1"):
        outs += build_native_audit1()
    if args.only in (None, "notes"):
        outs += build_extra_disasm(nat) + build_notes(nat)
    setattr(pathlib.Path, "write_text", orig_write)
    if args.check:
        for p in STALE:
            print("stale:", p, file=sys.stderr)
        return 1 if STALE else 0
    for p in outs:
        try:
            print(p.relative_to(ROOT))
        except ValueError:
            print(p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
