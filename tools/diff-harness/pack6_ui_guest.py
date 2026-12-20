#!/usr/bin/env python3
"""Pack 6 Thumb-2 Unicorn guest host for the native UI/staging draw-list oracle.

Executes the shipped ARM32 Thumb-2 `libmyst2.theater.5579f076.arm32` (회색도시 2) under
`UcSession(UC_ARCH_ARM, UC_MODE_THUMB)` from `elf_arm32_guest.py`: real ELF
relocations (including `R_ARM_ABS32`), a first-fit heap, a deterministic VFS
over the staged containers (`public/assets6/containers`,
`public/assets6/blobs/<name>/container.bin`, `public/assets6/fonts`) and the
offline pack (`city2.offline.pack`), Bionic `_tolower_tab_`/`_toupper_tab_`
257-entry case tables, zlib/math/POSIX import leaves (offline sockets fail
fast), a fake JNI surface modelled on the offline host ABI, O(1) GLES2 stubs,
a host-accelerated LZMA path for `fnDecompress2`, and the native render
choke points (form Draw via the verified `form+0x60` form-id word, sprite
draw, DrawImg family, DrawImageNumber/TimerNumber, flDrawText/EFont text
family, flFillRect/FillAlphaRect/flDrawFx) recorded as a canonical draw
list. Interactive input enters only through the genuine
`cGfMain::HandleTouch*` / `cflInput::OnTouchEvent` path; back-button input
through `FunteroMain_procBackButtonNative`.

Resource hygiene: every `open`/`ZipFile` is inside `with`, and the Unicorn
instance is created only via `UcSession` (managed by this class's
`__enter__`/`__exit__`/`close`), so `scripts/check_py_resources.py` stays at
zero violations. Nothing here fabricates draw ops: every op is read from
guest registers/memory at the entry of a shipped function.
"""
from __future__ import annotations

import io
import lzma
import math
import re
import struct
import sys
import time
import zipfile
import zlib
from bisect import bisect_left
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_runtime_imports() -> None:
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    for candidate in (
        ROOT / ".venv-audit" / "Lib" / "site-packages",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ):
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


_ensure_runtime_imports()

from elftools.elf.elffile import ELFFile  # noqa: E402
from unicorn import (  # noqa: E402
    UC_ARCH_ARM,
    UC_HOOK_CODE,
    UC_HOOK_MEM_INVALID,
    UC_MODE_THUMB,
    UC_PROT_ALL,
    UcError,
)
from unicorn.arm_const import (  # noqa: E402
    UC_ARM_REG_C1_C0_2,
    UC_ARM_REG_CPSR,
    UC_ARM_REG_D0,
    UC_ARM_REG_FPEXC,
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_S0,
    UC_ARM_REG_SP,
)

from elf_arm32_guest import FirstFitAllocator, UcSession, s16, s32, s8  # noqa: E402

BASE = 0x10000000
IMAGE_SPAN = 0x1000000
IMPORTS = 0x20000000
IMPORT_SPAN = 0x10000
JNI_AREA = 0x30000000
JNI_SPAN = 0x20000
JNI_ENV_OBJ = 0x30004000
HEAP = 0x34000000
HEAP_SIZE = 0x04000000
STACK = 0x70000000
STACK_SIZE = 0x100000
RETURN_SENTINEL = 0x2000FF00

FIXED_EPOCH = 1767225600  # 2026-01-01T00:00:00Z
_VIEWPORT = (1280, 768)

REGS_ARG = (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)
PASS = object()

_U32 = struct.Struct("<I")
_I32 = struct.Struct("<i")
_U16 = struct.Struct("<H")
_F32 = struct.Struct("<f")
_F64 = struct.Struct("<d")
_PRINTF_RE = re.compile(r"%([-+ 0#]*)(\d*)(?:\.(\d+))?(hh|h|ll|l|z)?([diuxXcsp%])")
_FFMT_RE = re.compile(r"%([-+ 0#]*)(\d*)(?:\.(\d+))?(l)?([feEgG])")

R_ARM_ABS32 = 2
R_ARM_RELATIVE = 23
R_ARM_GLOB_DAT = 21
R_ARM_JUMP_SLOT = 22

# Data imports: GOT must point at storage, not a code trampoline.
_DATA_IMPORTS = {"__stack_chk_guard", "_ctype_", "__sF", "_tolower_tab_", "_toupper_tab_"}

_GL_MAX_TEXTURE_SIZE = 0x0D33
_GL_VIEWPORT = 0x0BA2
_GL_SCISSOR_TEST = 0x0C11
_GL_MAX_VIEWPORT_DIMS = 0x0D3A
_GL_COMPILE_STATUS = 0x8B81
_GL_LINK_STATUS = 0x8B82
_GL_FRAMEBUFFER_COMPLETE = 0x8CD5

# JNI function offsets (byte offsets into the JNIEnv table) with guest-verified
# semantics. The guest's own wrappers use: +0x54 NewGlobalRef (CacheJNI/helper
# 0x1c69f8), +0x5c DeleteLocalRef (JNICall cleanup 0x1c6918), +0x7c
# GetObjectClass (JNICall ctor 0x1c6958), +0x90 CallObjectMethodV-family
# (JNICallObjectMethod 0x1c6958), +0x2a4 GetStringUTFChars / +0x2a8
# ReleaseStringUTFChars (setAppEnv), +0x36c GetJavaVM (CacheJNI). The rest of
# the table is dispatched generically (registration inference + tracked IDs).
_JNI_NEWGLOBALREF = 0x54
_JNI_DELETEGLOBALREF = 0x58
_JNI_DELETELOCALREF = 0x5C
_JNI_GETOBJECTCLASS = 0x7C
_JNI_CALL_OBJECT_V = 0x90
_JNI_NEWSTRINGUTF = 0x29C
_JNI_GETSTRINGUTFLEN = 0x2A0
_JNI_GETSTRINGUTFCHARS = 0x2A4
_JNI_RELEASESTRINGUTFCHARS = 0x2A8
_JNI_GETJAVAVM = 0x36C
_JNI_EXCEPTION_GUESS = {0x38, 0x3C, 0x40, 0x44, 0x390, 0x394}
_JNI_SLOTS = 240


def _c_div_trunc(a: int, b: int) -> tuple[int, int]:
    if b == 0:
        return (0, 0)
    q = int(abs(a) // abs(b))
    if (a < 0) ^ (b < 0):
        q = -q
    return (q, a - q * b)


def _argb_hex(value: int) -> str:
    """Native colour word is 0xAABBGGRR -> '#rrggbb'."""
    v = value & 0xFFFFFFFF
    return "#{:02x}{:02x}{:02x}".format(v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF)


def _decode_guest_text(raw: bytes) -> str:
    if not raw:
        return ""
    for enc in ("utf-8", "euc-kr", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


class Pack6UiGuest:
    """Thumb-2 guest over `libmyst2.theater.5579f076.arm32` with draw-list recording."""

    def __init__(
        self,
        elf_path: Path | None = None,
        *,
        viewport: tuple[int, int] = _VIEWPORT,
        pack_path: Path | None = None,
        containers_dir: Path | None = None,
        fonts_dir: Path | None = None,
    ) -> None:
        self.viewport = viewport
        self.failure: str | None = None
        self.host_count = 0
        self.tick_ms = 0
        self._load_elf_source(elf_path)
        self._build_vfs_index(pack_path, containers_dir, fonts_dir)
        self._init_host_state()
        self.session = UcSession(UC_ARCH_ARM, UC_MODE_THUMB)
        self.cpu = self.session.uc
        assert self.cpu is not None
        self.allocator = FirstFitAllocator(HEAP, HEAP_SIZE)
        self.stack_top = STACK + STACK_SIZE - 0x1000
        self._map_memory()
        self._setup_jni_area()
        self._enable_vfp()
        self.session.hook_add(UC_HOOK_CODE, self._on_import, begin=IMPORTS, end=IMPORTS + IMPORT_SPAN - 1)
        self.session.hook_add(UC_HOOK_CODE, self._on_jni_stub, begin=JNI_AREA + 0x6000, end=JNI_AREA + 0x6000 + _JNI_SLOTS * 16 - 1)
        self.session.hook_add(UC_HOOK_MEM_INVALID, self._on_invalid)
        self._func_hooks: dict[int, list] = {}
        self.install_draw_hooks()
        self.install_platform_stubs()
        self.install_event_hooks()

    # ------------------------------------------------------------ lifecycle
    def close(self) -> None:
        self._func_hooks.clear()
        self.session.close()
        self.cpu = None

    def __enter__(self) -> "Pack6UiGuest":
        return self

    def __exit__(self, *_exc) -> None:
        self.close()

    # ------------------------------------------------------------ ELF load
    def _load_elf_source(self, elf_path: Path | None) -> None:
        candidates = []
        if elf_path is not None:
            candidates.append(Path(elf_path))
        candidates.extend([
            ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.theater.5579f076.arm32",
            ROOT / ".analysis" / "rop6" / "native" / "assets" / "guest" / "libmyst2.theater.5579f076.arm32",
        ])
        chosen: Path | None = None
        for cand in candidates:
            if cand.is_file():
                chosen = cand
                break
        if chosen is None:
            raise FileNotFoundError("libmyst2.theater.5579f076.arm32 not found (.cache/apk-kb/rop6 or .analysis/rop6)")
        self.elf_path = chosen
        with chosen.open("rb") as fh:
            elf_bytes = fh.read()
        image = bytearray(IMAGE_SPAN)
        symbols: dict[str, int] = {}
        sizes: dict[str, int] = {}
        self.rw_segments: list[tuple[int, int]] = []
        dynsym_names: list[str] = []
        dynsym_values: list[int] = []
        relocs: list[tuple[int, int, int]] = []
        with io.BytesIO(elf_bytes) as bio:
            elf = ELFFile(bio)
            for seg in elf.iter_segments():
                if seg["p_type"] != "PT_LOAD":
                    continue
                vaddr = int(seg["p_vaddr"])
                memsz = int(seg["p_memsz"])
                if vaddr + memsz > IMAGE_SPAN:
                    raise ValueError(f"PT_LOAD span 0x{vaddr + memsz:x} exceeds IMAGE_SPAN 0x{IMAGE_SPAN:x}")
                data = seg.data()
                image[vaddr : vaddr + len(data)] = data
                if seg["p_flags"] & 2:
                    self.rw_segments.append((BASE + vaddr, memsz))
            dynsym = elf.get_section_by_name(".dynsym")
            if dynsym is not None:
                for sym in dynsym.iter_symbols():
                    dynsym_names.append(sym.name or "")
                    dynsym_values.append(int(sym["st_value"]))
                    if sym.name and sym["st_value"]:
                        if sym.name not in symbols:
                            symbols[sym.name] = BASE + int(sym["st_value"])
                            sizes[sym.name] = int(sym["st_size"])
            for sec in elf.iter_sections():
                if not sec.name.startswith(".rel"):
                    continue
                for rel in sec.iter_relocations():
                    relocs.append((int(rel["r_offset"]), int(rel["r_info_type"]), int(rel["r_info_sym"])))
        self.symbols = symbols
        self.symbol_sizes = sizes
        self.addr_to_symbol: dict[int, str] = {}
        for name, addr in symbols.items():
            if not name.startswith("$"):
                self.addr_to_symbol.setdefault(addr & ~1, name)
        self._sorted_syms = sorted(self.addr_to_symbol.items())
        # Import slots (deterministic encounter order) + data-import storage.
        self.imports: dict[int, str] = {}
        self.data_imports: dict[str, int] = {}
        slot_by_name: dict[str, int] = {}
        next_import = IMPORTS
        data_bump = JNI_AREA + 0x18000

        def data_addr(name: str) -> int:
            nonlocal data_bump
            if name not in self.data_imports:
                self.data_imports[name] = data_bump
                data_bump += 0x400 if name == "_ctype_" else (0x300 if name == "__sF" else (0x420 if name in ("_tolower_tab_", "_toupper_tab_") else 0x10))
            return self.data_imports[name]

        for r_off, r_type, r_sym in relocs:
            if r_type == R_ARM_RELATIVE:
                cur = _U32.unpack_from(image, r_off)[0]
                _U32.pack_into(image, r_off, (cur + BASE) & 0xFFFFFFFF)
            elif r_type in (R_ARM_GLOB_DAT, R_ARM_JUMP_SLOT):
                name = dynsym_names[r_sym] if r_sym < len(dynsym_names) else ""
                val = dynsym_values[r_sym] if r_sym < len(dynsym_values) else 0
                if val != 0:
                    _U32.pack_into(image, r_off, (BASE + val) & 0xFFFFFFFF)
                elif name in _DATA_IMPORTS:
                    _U32.pack_into(image, r_off, data_addr(name))
                else:
                    if name not in slot_by_name:
                        slot_by_name[name] = next_import
                        self.imports[next_import] = name
                        next_import += 4
                    _U32.pack_into(image, r_off, slot_by_name[name])
            elif r_type == R_ARM_ABS32:
                name = dynsym_names[r_sym] if r_sym < len(dynsym_names) else ""
                val = dynsym_values[r_sym] if r_sym < len(dynsym_values) else 0
                if val != 0:
                    _U32.pack_into(image, r_off, (BASE + val) & 0xFFFFFFFF)
                elif name in _DATA_IMPORTS:
                    _U32.pack_into(image, r_off, data_addr(name))
                else:
                    if name not in slot_by_name:
                        slot_by_name[name] = next_import
                        self.imports[next_import] = name
                        next_import += 4
                    _U32.pack_into(image, r_off, slot_by_name[name])
            else:
                raise ValueError(f"Unsupported ARM relocation {r_type}")
        self._image = bytes(image)
        self._data_bump_end = data_bump

    def _map_memory(self) -> None:
        assert self.cpu is not None
        self.session.map(BASE, IMAGE_SPAN, UC_PROT_ALL)
        self.session.map(IMPORTS, IMPORT_SPAN, UC_PROT_ALL)
        self.session.map(JNI_AREA, JNI_SPAN, UC_PROT_ALL)
        self.session.map(HEAP, HEAP_SIZE, UC_PROT_ALL)
        self.session.map(STACK, STACK_SIZE, UC_PROT_ALL)
        self.cpu.mem_write(BASE, self._image)
        for addr in self.imports:
            self.cpu.mem_write(addr, _U32.pack(0xE12FFF1E))  # ARM `bx lr`
        self.cpu.mem_write(RETURN_SENTINEL, _U32.pack(0xE12FFF1E))
        if "__stack_chk_guard" in self.data_imports:
            guard = self.data_imports["__stack_chk_guard"]
            self.w32(guard, 0xA5D34C19)
        if "_ctype_" in self.data_imports:
            self._init_ctype_table(self.data_imports["_ctype_"])
        if "_tolower_tab_" in self.data_imports:
            self._init_case_table(self.data_imports["_tolower_tab_"], upper=False)
        if "_toupper_tab_" in self.data_imports:
            self._init_case_table(self.data_imports["_toupper_tab_"], upper=True)
        if "__sF" in self.data_imports:
            sfile = self.data_imports["__sF"]
            for idx, fd in enumerate((0, 1, 2)):
                self.w32(sfile + idx * 0x100, fd)

    def _init_ctype_table(self, addr: int) -> None:
        # 256 u16 entries, glibc-compatible class bits (approximate; the guest
        # only uses this for isspace/isdigit-style tests on ASCII text).
        table = bytearray(512)
        _U16 = struct.Struct("<H")
        for i in range(256):
            bits = 0
            if 65 <= i <= 90:
                bits |= 0x0100 | 0x0400 | 0x0200  # upper, alpha, (xdigit-ish)
            elif 97 <= i <= 122:
                bits |= 0x0200 | 0x0400
            if 48 <= i <= 57:
                bits |= 0x0800 | 0x0400
            if i in (9, 10, 11, 12, 13, 32):
                bits |= 0x2000
            if 33 <= i <= 126 and not (48 <= i <= 57 or 65 <= i <= 90 or 97 <= i <= 122):
                bits |= 0x4000
            if i < 32 or i == 127:
                bits |= 0x8000
            _U16.pack_into(table, i * 2, bits & 0xFFFF)
        self.wb(addr, bytes(table))

    def _init_case_table(self, addr: int, *, upper: bool) -> None:
        # Bionic 257-entry short tables indexed by (c + 128) for c in
        # [-128, 128] (index 127 is EOF=-1); negative entries are identity.
        table = bytearray(257 * 2)
        for idx in range(257):
            c = idx - 128
            if c < 0:
                val = c
            elif upper:
                val = ord(chr(c).upper()) if 65 <= c <= 122 else c
            else:
                val = ord(chr(c).lower()) if 65 <= c <= 90 or 97 <= c <= 122 else c
            if upper and 97 <= c <= 122:
                val = c - 32
            if not upper and 65 <= c <= 90:
                val = c + 32
            struct.pack_into("<h", table, idx * 2, val)
        self.wb(addr, bytes(table))

    def _enable_vfp(self) -> None:
        assert self.cpu is not None
        self.cpu.reg_write(UC_ARM_REG_C1_C0_2, self.cpu.reg_read(UC_ARM_REG_C1_C0_2) | 0xF00000)
        self.cpu.reg_write(UC_ARM_REG_FPEXC, 0x40000000)

    # ------------------------------------------------------------ VFS index
    def _build_vfs_index(self, pack_path, containers_dir, fonts_dir) -> None:
        self.containers_dir = containers_dir or (ROOT / "public" / "assets6" / "containers")
        self.fonts_dir = fonts_dir or (ROOT / "public" / "assets6" / "fonts")
        self.pack_path = pack_path or (ROOT / ".analysis" / "rop6" / "native" / "assets" / "game" / "city2.offline.pack")
        self._container_files: dict[str, Path] = {}
        if self.containers_dir.is_dir():
            for entry in self.containers_dir.iterdir():
                if entry.is_file():
                    self._container_files[entry.name] = entry
        self._font_files: dict[str, Path] = {}
        if self.fonts_dir.is_dir():
            for entry in self.fonts_dir.iterdir():
                if entry.is_file():
                    self._font_files[entry.name] = entry
        # Pack 6 blob containers: public/assets6/blobs/<name>/container.bin
        # (xlsx.png, script000.png, cmd.png, ...). The staged containers/
        # files (image.png, image00..193.png, gameui.png, sprite.png,
        # costume.png, slm.png) take precedence in lookup_read_bytes.
        self.blobs_dir = self.containers_dir.parent / "blobs"
        self._blob_files: dict[str, Path] = {}
        if self.blobs_dir.is_dir():
            for entry in self.blobs_dir.iterdir():
                if entry.is_dir():
                    container = entry / "container.bin"
                    if container.is_file():
                        self._blob_files[entry.name] = container
        self._pack_index: dict[str, tuple[int, int, int, int]] = {}
        if self.pack_path.is_file():
            with zipfile.ZipFile(self.pack_path, "r") as archive:
                for info in archive.infolist():
                    base = info.filename.replace("\\", "/").rsplit("/", 1)[-1]
                    self._pack_index[base] = (info.header_offset, info.compress_size, info.file_size, info.compress_type)

    def _basename(self, name: str) -> str:
        return name.replace("\\", "/").rstrip("/").rsplit("/", 1)[-1]

    def _read_pack_entry(self, basename: str) -> bytes | None:
        meta = self._pack_index.get(basename)
        if meta is None:
            return None
        header_offset, comp_size, _file_size, comp_type = meta
        if comp_type != 0:
            with zipfile.ZipFile(self.pack_path, "r") as archive:
                try:
                    return archive.read(basename)
                except KeyError:
                    for info in archive.infolist():
                        if self._basename(info.filename) == basename:
                            return archive.read(info.filename)
                    return None
        with self.pack_path.open("rb") as fh:
            fh.seek(header_offset)
            local = fh.read(30)
            if len(local) < 30:
                return None
            name_len, extra_len = struct.unpack_from("<HH", local, 26)
            fh.seek(name_len + extra_len, 1)
            return fh.read(comp_size)

    def lookup_read_bytes(self, raw_name: str) -> bytes | None:
        base = self._basename(raw_name)
        if base in self._container_files:
            with self._container_files[base].open("rb") as fh:
                return fh.read()
        if base in self._blob_files:
            with self._blob_files[base].open("rb") as fh:
                return fh.read()
        if base in self._font_files:
            with self._font_files[base].open("rb") as fh:
                return fh.read()
        if base.endswith(".png"):
            ttf = base[:-4] + ".ttf"
            if ttf in self._font_files:
                with self._font_files[ttf].open("rb") as fh:
                    return fh.read()
        return self._read_pack_entry(base)

    def _init_host_state(self) -> None:
        self.overlay: dict[str, bytearray] = {}
        self.fds: dict[int, dict] = {}
        self.file_ptrs: dict[int, dict] = {}
        self.next_fd = 3
        self.next_file_obj = HEAP + 0x1000  # (allocated properly in fopen instead)
        self.ops: list[dict] = []
        self.reqs: list[list] = []
        # Cumulative genuine side-effect timeline for the current scenario
        # (reset by restore()/clear_event_reqs()). `reqs` is the per-frame
        # slice cleared by begin_frame(); `event_reqs` survives frame
        # boundaries so multi-tick event scenarios can report every req
        # fired during ticks/inputs/transitions, not only during Draw.
        self.event_reqs: list[list] = []
        self._vib_ctrl_depth = 0
        self._playbgm_tail = False
        self._form_open_ids: set[int] = set()
        self._form_close_ids: set[int] = set()
        self._closed_form_ptrs: set[int] = set()
        self._live_form_keys: set[tuple[int, int]] = set()
        self.gfmain_ptr = 0
        self.ui_ptr = 0
        self.boot_ops: list[dict] = []
        self.in_frame = False
        self.frame_forms: list[int] = []
        self.form_stack: list[int] = []
        self.last_form_id = 0
        self.form_ptr_to_id: dict[int, int] = {}
        self.pending_image: list[dict] = []
        self.pending_sprite_context: list[dict] = []
        self.pending_loadimgset: list[int] = []
        self.set_ptr_to_no: dict[int, int] = {}
        self._sprite_set_cache: dict[int, int] = {}
        self._image_set_cache: dict[int, int] = {}
        self._sprite_ctrl_cached: int | None = None
        self._image_ctrl_cached: int | None = None
        self._img_ptr_cache: dict[int, tuple[int, int]] = {}
        self._img_ptr_map: dict[int, tuple[int, int]] | None = None
        self._number_depth = 0
        self._impl_depth = 0
        self._blit_depth = 0
        self.font_slot = 0
        self.efont_slot = 0
        self.efont_color = 0xFFFFFFFF
        self.efont_outline = 0xFF000000
        self.efont_alpha_pct = 100
        # Per-EFont-instance host state, keyed by the guest `this` pointer.
        # ARM32 proof (libmyst2.theater.5579f076.arm32):
        #   EFont::SetFontAlpha @0x1e49f8 stores only the flag
        #   (pct != 100) at this+8 and forwards pct to the shared face at
        #   gfx+0x98 (cflFont::flSetFxParam_Alpha @0x276404 -> face+0x20);
        #   with no face selected it is a no-op. EFont::SetCurFont
        #   @0x1e48b0 stores the face render height at this+4 (slot itself
        #   lives in the graphics font selection). EFont is a singleton
        #   (gClEFont via GetInstance @0x1e48f8), but stack temporaries
        #   must never inherit another instance's alpha/slot state.
        self._efont_by_this: dict[int, dict] = {}
        self.suppress_tokens: list[dict] = []
        self.scissor: list[int] | None = None
        self.scissor_enabled = False
        self.graphics_ptr = 0
        self.viewport_state = [0, 0, self.viewport[0], self.viewport[1]]
        self.clip_stack: list[list[int] | None] = []
        self.gl_counters = {"texture": 0, "buffer": 0, "framebuffer": 0, "renderbuffer": 0, "shader": 0, "program": 0}
        self.gl_shader_types: dict[int, int] = {}
        self.gl_uniform_names: dict[int, str] = {}
        self.pthread_keys: dict[int, int] = {}
        self.next_pthread_key = 1
        self.tls_values: dict[int, int] = {}
        self.errno_addr = 0
        self.rng_state = 1
        self.jmp_bufs: dict[int, dict] = {}
        self.once_done: set[int] = set()
        self.socket_fds: set[int] = set()
        self.stderr_log: list[str] = []
        # JNI tracking (filled by _setup_jni_area).
        self.jni_strings: dict[int, str] = {}
        self.jni_classes: dict[int, str] = {}
        self.jni_objects: dict[int, tuple[str, object]] = {}
        self.jni_methods: dict[int, tuple[str, str, bool]] = {}
        self.jni_byte_arrays: dict[int, bytearray] = {}
        self.jni_buffers: dict[int, tuple[bytearray, int]] = {}
        self._jni_bump = JNI_AREA + 0x8000
        self._jni_class_cache: dict[str, int] = {}
        self._jni_method_cache: dict[tuple[str, str, str], int] = {}

    # ------------------------------------------------------------ memory
    def r8(self, addr: int) -> int:
        assert self.cpu is not None
        return self.cpu.mem_read(addr, 1)[0]

    def r16(self, addr: int) -> int:
        assert self.cpu is not None
        return _U16.unpack(self.cpu.mem_read(addr, 2))[0]

    def rs16(self, addr: int) -> int:
        return s16(self.r16(addr))

    def r32(self, addr: int) -> int:
        assert self.cpu is not None
        return _U32.unpack(self.cpu.mem_read(addr, 4))[0]

    def rs32(self, addr: int) -> int:
        return s32(self.r32(addr))

    def w8(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, struct.pack("<B", value & 0xFF))

    def w16(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, _U16.pack(value & 0xFFFF))

    def w32(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, _U32.pack(value & 0xFFFFFFFF))

    def rb(self, addr: int, size: int) -> bytes:
        assert self.cpu is not None
        return bytes(self.cpu.mem_read(addr, size))

    def wb(self, addr: int, data: bytes) -> None:
        assert self.cpu is not None
        if data:
            self.cpu.mem_write(addr, data)

    def zero_region(self, addr: int, size: int) -> None:
        assert self.cpu is not None
        chunk = bytes(1024 * 1024)
        pos, remaining = addr, size
        while remaining >= len(chunk):
            self.cpu.mem_write(pos, chunk)
            pos += len(chunk)
            remaining -= len(chunk)
        if remaining:
            self.cpu.mem_write(pos, bytes(remaining))

    def alloc(self, size: int, *, zero: bool = False) -> int:
        # Always zero: fresh guest heap pages are zero on Android, and the
        # shipped code (e.g. XlsxSetController::IsLoaded flag arrays)
        # relies on it for reused blocks too.
        addr = self.allocator.allocate(max(1, size))
        if size > 0:
            self.zero_region(addr, size)
        return addr

    def cstr(self, addr: int, limit: int = 65536, *, bounded: bool = False) -> bytes:
        assert self.cpu is not None
        if addr == 0:
            return b""
        out = bytearray()
        pos = addr
        while len(out) < limit:
            step = min(64, limit - len(out))
            chunk = bytes(self.cpu.mem_read(pos, step))
            nul = chunk.find(0)
            if nul != -1:
                out.extend(chunk[:nul])
                return bytes(out)
            out.extend(chunk)
            pos += step
        if bounded:
            return bytes(out)
        raise ValueError(f"Unterminated guest string at {addr:#x}")

    def cstr_text(self, addr: int, limit: int = 65536) -> str:
        return _decode_guest_text(self.cstr(addr, limit, bounded=True))

    def sym(self, name: str) -> int:
        return self.symbols[name]

    def has_sym(self, name: str) -> bool:
        return name in self.symbols

    def sym_name(self, addr: int) -> str:
        exact = self.addr_to_symbol.get(addr & ~1)
        if exact is not None:
            return exact
        return f"0x{(addr & ~1) - BASE:x}"

    def where(self, addr: int) -> str:
        lo = bisect_left(self._sorted_syms, ((addr & ~1) + 1, "")) - 1
        if lo >= 0:
            base_a, name = self._sorted_syms[lo]
            return f"{name}+0x{(addr & ~1) - base_a:x}"
        return hex(addr)

    def args(self, count: int = 4) -> list[int]:
        assert self.cpu is not None
        out = [self.cpu.reg_read(r) for r in REGS_ARG[: min(count, 4)]]
        if count > 4:
            sp = self.cpu.reg_read(UC_ARM_REG_SP)
            out.extend(self.r32(sp + 4 * (i - 4)) for i in range(4, count))
        return out

    def ret(self, value: int | None = 0) -> None:
        assert self.cpu is not None
        if value is not None:
            self.cpu.reg_write(UC_ARM_REG_R0, value & 0xFFFFFFFF)
        self.cpu.reg_write(UC_ARM_REG_PC, self.cpu.reg_read(UC_ARM_REG_LR))

    def _set_float_return(self, value: float) -> None:
        assert self.cpu is not None
        bits = _F32.unpack(_F32.pack(float(value)))[0]
        self.cpu.reg_write(UC_ARM_REG_R0, int(bits) & 0xFFFFFFFF)
        try:
            self.cpu.reg_write(UC_ARM_REG_S0, int(bits) & 0xFFFFFFFF)
        except Exception:
            pass

    def _set_double_return(self, value: float) -> None:
        assert self.cpu is not None
        lo, hi = struct.unpack("<II", _F64.pack(float(value)))
        self.cpu.reg_write(UC_ARM_REG_R0, lo)
        self.cpu.reg_write(UC_ARM_REG_R1, hi)
        try:
            self.cpu.reg_write(UC_ARM_REG_D0, lo | (hi << 32))
        except Exception:
            pass

    def _float_arg0(self) -> float:
        assert self.cpu is not None
        return _F32.unpack(_U32.pack(self.cpu.reg_read(UC_ARM_REG_R0)))[0]

    def _double_arg0(self) -> float:
        a = self.args(2)
        return _F64.unpack(struct.pack("<II", a[0], a[1]))[0]

    # ------------------------------------------------------------ execution
    def call(self, target: str | int, *args: int, timeout_ms: int = 60000, count: int = 0) -> int:
        assert self.cpu is not None
        addr = self.symbols[target] if isinstance(target, str) else target
        self.failure = None
        thumb = bool(addr & 1)
        cpsr = self.cpu.reg_read(UC_ARM_REG_CPSR)
        self.cpu.reg_write(UC_ARM_REG_CPSR, (cpsr | 0x20) if thumb else (cpsr & ~0x20))
        sp = self.stack_top - (((max(0, len(args) - 4) * 4) + 7) & ~7)
        for i, val in enumerate(args[4:]):
            self.w32(sp + i * 4, val)
        for i, val in enumerate(args[:4]):
            self.cpu.reg_write(REGS_ARG[i], val & 0xFFFFFFFF)
        self.cpu.reg_write(UC_ARM_REG_SP, sp)
        self.cpu.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | (1 if thumb else 0))
        try:
            self.cpu.emu_start(addr, RETURN_SENTINEL, timeout=timeout_ms * 1000, count=count)
        except UcError as err:
            pc = self.cpu.reg_read(UC_ARM_REG_PC)
            lr = self.cpu.reg_read(UC_ARM_REG_LR)
            raise RuntimeError(
                self.failure or f"{err} in {target} pc={pc:#x} ({self.where(pc)}) lr={lr:#x} ({self.where(lr)})"
            ) from err
        if self.failure:
            raise RuntimeError(self.failure)
        return self.cpu.reg_read(UC_ARM_REG_R0)

    def _on_invalid(self, cpu, access, address, size, value, _user) -> bool:
        pc = cpu.reg_read(UC_ARM_REG_PC)
        lr = cpu.reg_read(UC_ARM_REG_LR)
        regs = [cpu.reg_read(r) for r in REGS_ARG]
        self.failure = (
            f"Invalid memory access access={access} addr=0x{address:x} size={size} "
            f"pc=0x{pc:x} ({self.where(pc)}) lr=0x{lr:x} ({self.where(lr)}) "
            f"r0=0x{regs[0]:x} r1=0x{regs[1]:x} r2=0x{regs[2]:x} r3=0x{regs[3]:x}"
        )
        print(self.failure, file=sys.stderr)
        return False

    def hook_function(self, name_or_addr: str | int, callback) -> int:
        addr = self.symbols[name_or_addr] if isinstance(name_or_addr, str) else name_or_addr
        addr &= ~1
        holder = self._func_hooks.get(addr)
        if holder is not None:
            holder[0] = callback
            return addr
        holder = [callback]
        self._func_hooks[addr] = holder

        def _dispatch(mu, _pc, _size, _user, h=holder, a=addr):
            try:
                res = h[0](self)
                if res is PASS:
                    return
                self.ret(res)
            except Exception as err:  # noqa: BLE001 - surfaced as guest failure below
                self.failure = f"hook {self.sym_name(a)}: {err!r}"
                print(self.failure, file=sys.stderr)
                mu.emu_stop()

        self.session.hook_add(UC_HOOK_CODE, _dispatch, begin=addr, end=addr + 1)
        return addr

    def patch_ret_thumb(self, name_or_addr: str | int, value: int = 0) -> None:
        addr = self.symbols[name_or_addr] if isinstance(name_or_addr, str) else name_or_addr
        addr &= ~1
        if not (0 <= value <= 255):
            raise ValueError("patch_ret_thumb supports only 0..255")
        self.wb(addr, struct.pack("<HH", 0x2000 | value, 0x4770))
        self.cpu.ctl_remove_cache(addr, addr + 4) if self.cpu is not None else None

    # ------------------------------------------------------------ snapshot
    def snapshot(self) -> dict:
        assert self.cpu is not None
        heap_end = self.allocator.high_end
        jni_end = max(JNI_AREA + 0x6000, self._jni_bump, self._data_bump_end)
        ctx = self.cpu.context_save()
        return {
            "ctx": ctx,
            "rw": [(a, self.rb(a, s)) for a, s in self.rw_segments],
            "heap_end": heap_end,
            "heap": self.rb(HEAP, heap_end - HEAP) if heap_end > HEAP else b"",
            "stack": self.rb(STACK, STACK_SIZE),
            "jni_end": jni_end,
            "jni": self.rb(JNI_AREA, jni_end - JNI_AREA),
            "allocator": self.allocator.snapshot(),
            "host": {
                "overlay": {k: bytes(v) for k, v in self.overlay.items()},
                "tick_ms": self.tick_ms,
                "next_fd": self.next_fd,
                "gl_counters": dict(self.gl_counters),
                "gl_shader_types": dict(self.gl_shader_types),
                "scissor": list(self.scissor) if self.scissor else None,
                "scissor_enabled": self.scissor_enabled,
                "viewport_state": list(self.viewport_state),
                "jni_strings": dict(self.jni_strings),
                "jni_classes": dict(self.jni_classes),
                "jni_objects": dict(self.jni_objects),
                "jni_methods": dict(self.jni_methods),
                "jni_byte_arrays": {k: bytearray(v) for k, v in self.jni_byte_arrays.items()},
                "jni_buffers": {k: (bytearray(v[0]), v[1]) for k, v in self.jni_buffers.items()},
                "jni_bump": self._jni_bump,
                "jni_class_cache": dict(self._jni_class_cache),
                "jni_method_cache": dict(self._jni_method_cache),
                "pthread_keys": dict(self.pthread_keys),
                "tls_values": dict(self.tls_values),
                "once_done": set(self.once_done),
                "rng_state": self.rng_state,
                "host_count": self.host_count,
                "font_slot": self.font_slot,
                "efont_slot": self.efont_slot,
                "efont_color": self.efont_color,
                "efont_outline": self.efont_outline,
                "efont_alpha_pct": self.efont_alpha_pct,
                "efont_by_this": {k: dict(v) for k, v in self._efont_by_this.items()},
                # Snapshots are taken between guest calls, when no
                # DrawImageImpl or flBlit* frame is live, so these are 0 in
                # practice; restore() resets them to 0 regardless.
                "_impl_depth": int(self._impl_depth),
                "_blit_depth": int(self._blit_depth),
            },
        }

    def restore(self, snap: dict) -> None:
        assert self.cpu is not None
        cur_heap_end = self.allocator.high_end
        if cur_heap_end > snap["heap_end"]:
            self.zero_region(snap["heap_end"], cur_heap_end - snap["heap_end"])
        if snap["heap"]:
            self.wb(HEAP, snap["heap"])
        for addr, data in snap["rw"]:
            self.wb(addr, data)
        self.wb(STACK, snap["stack"])
        self.wb(JNI_AREA, snap["jni"])
        self.allocator.restore(snap["allocator"])
        self.cpu.context_restore(snap["ctx"])
        hs = snap["host"]
        self.overlay = {k: bytearray(v) for k, v in hs["overlay"].items()}
        self.fds = {}
        self.file_ptrs = {}
        self.tick_ms = hs["tick_ms"]
        self.next_fd = hs["next_fd"]
        self.gl_counters = dict(hs["gl_counters"])
        self.gl_shader_types = dict(hs["gl_shader_types"])
        self.scissor = list(hs["scissor"]) if hs["scissor"] else None
        self.scissor_enabled = hs["scissor_enabled"]
        self.viewport_state = list(hs["viewport_state"])
        self.jni_strings = dict(hs["jni_strings"])
        self.jni_classes = dict(hs["jni_classes"])
        self.jni_objects = dict(hs["jni_objects"])
        self.jni_methods = dict(hs["jni_methods"])
        self.jni_byte_arrays = {k: bytearray(v) for k, v in hs["jni_byte_arrays"].items()}
        self.jni_buffers = {k: (bytearray(v[0]), v[1]) for k, v in hs["jni_buffers"].items()}
        self._jni_bump = hs["jni_bump"]
        self._jni_class_cache = dict(hs["jni_class_cache"])
        self._jni_method_cache = dict(hs["jni_method_cache"])
        self.pthread_keys = dict(hs["pthread_keys"])
        self.tls_values = dict(hs["tls_values"])
        self.once_done = set(hs["once_done"])
        self.rng_state = hs["rng_state"]
        self.host_count = hs["host_count"]
        self.failure = None
        self.ops = []
        self.reqs = []
        self.event_reqs = []
        self._vib_ctrl_depth = 0
        self._playbgm_tail = False
        self._form_open_ids = set()
        self._form_close_ids = set()
        self._closed_form_ptrs = set()
        self._live_form_keys = set()
        self.in_frame = False
        self.frame_forms = []
        self.form_stack = []
        self.pending_image = []
        self.pending_sprite_context = []
        self.pending_loadimgset = []
        self.suppress_tokens = []
        self.clip_stack = []
        self._sprite_set_cache = {}
        self._image_set_cache = {}
        self._sprite_ctrl_cached = None
        self._image_ctrl_cached = None
        self._img_ptr_cache = {}
        self._img_ptr_map = None
        self._number_depth = 0
        self._impl_depth = 0
        self._blit_depth = 0
        self.font_slot = hs.get("font_slot", 0)
        self.efont_slot = hs.get("efont_slot", 0)
        self.efont_color = hs.get("efont_color", 0xFFFFFFFF)
        self.efont_outline = hs.get("efont_outline", 0xFF000000)
        self.efont_alpha_pct = hs.get("efont_alpha_pct", 100)
        self._efont_by_this = {k: dict(v) for k, v in hs.get("efont_by_this", {}).items()}

    # ------------------------------------------------------------ frames / ops
    def begin_frame(self) -> None:
        self.ops = []
        self.reqs = []
        self.frame_forms = []
        self._number_depth = 0
        self._impl_depth = 0
        self._blit_depth = 0
        self.efont_slot = 0
        self.efont_color = 0xFFFFFFFF
        self.efont_outline = 0xFF000000
        self.efont_alpha_pct = 100
        self.in_frame = True

    def end_frame(self) -> dict:
        forms = sorted({f for f in self.frame_forms if f and f > 0})
        frame = {"forms": forms, "ops": list(self.ops), "reqs": [list(r) for r in self.reqs]}
        self.in_frame = False
        self.ops = []
        self.reqs = []
        return frame

    def current_form_id(self) -> int:
        if self.form_stack:
            fid = self.form_stack[-1]
        else:
            fid = self.last_form_id
        if fid and self.in_frame and fid not in self.frame_forms:
            self.frame_forms.append(fid)
        return int(fid or 0)

    def _screen_clip_box(self, gfx: int) -> list[int] | None:
        """clipBox (gfx+0x48) in true screen coordinates.

        The stored clipBox is in viewBox-local coordinates (the same
        space caller boxes are given in before the engine adds the
        viewBox at gfx+0x38), so shift it by the viewBox origin and
        clamp it to the viewport before recording.
        """
        if not gfx:
            return None
        try:
            box = self._read_box(gfx + 0x48)
            if not box or box[2] <= 0 or box[3] <= 0:
                return None
            vb = self._view_box(gfx)
            x0 = max(0, int(box[0]) + int(vb[0]))
            y0 = max(0, int(box[1]) + int(vb[1]))
            x1 = min(int(self.viewport[0]), int(box[0]) + int(vb[0]) + int(box[2]))
            y1 = min(int(self.viewport[1]), int(box[1]) + int(vb[1]) + int(box[3]))
            return [x0, y0, max(0, x1 - x0), max(0, y1 - y0)]
        except Exception:
            return None

    def current_clip(self) -> list[int] | None:
        if self.clip_stack:
            top = self.clip_stack[-1]
            return list(top) if top else None
        gfx = getattr(self, "graphics_ptr", 0)
        clip = self._screen_clip_box(gfx)
        if clip is not None:
            return clip
        if self.scissor_enabled and self.scissor:
            return list(self.scissor)
        return None

    def _emit(self, op: dict) -> None:
        if self.in_frame:
            self.ops.append(op)
        else:
            self.boot_ops.append(op)

    def _fx_info(self, fx: int) -> tuple[int, int, bool]:
        if not fx:
            return (100, 0, False)
        try:
            flags = self.r32(fx + 4)
            alpha = self.r8(fx + 0x13)
            return (alpha, flags, bool(flags & 4))
        except Exception:
            return (100, 0, False)

    @staticmethod
    def _round_half_up(v: float) -> int:
        return int(math.floor(float(v) + 0.5))

    def _scaled_sprite_rect(
        self, gfx: int, dx: int, dy: int, w: int, h: int, fx: int, pt_local: tuple[int, int] | None
    ) -> tuple[int, int, int, int]:
        """True rendered screen rect for a DrawImageImpl part.

        tBLIT_FX layout (libmyst2.theater.5579f076.arm32 @0x14ee8c Clear,
        @0x1b1728 SetScale2D): +4 flags, +8 tint, +0xc zoomX (u16
        percent), +0xe zoomY, +0x13 alpha. Root zoom comes from
        SetScale2D (flags bit 0x100 on the sprite FX; DrawCut @0x192205
        pushes a model matrix via flModelMatrixTansformWithAxis
        @0x1bc3d4 dividing the zoom words by 100.0 @0x1bc4a8, about the
        cut point passed to DrawSpriteCut). Link scales live in the
        transform param node at fx+0x20: sub-node list at +0x38 holds
        {tag, sx, sy} records (AddParamSpriteTransform @0x1b2f6c,
        apply @0x1b1bf5); tag 0x100 scales about the part centre
        (oes2DoSpriteTransform @0x1bdac2 centre branch), tag 0x101
        about the part top-left (web sprite.js applyRoP5PartTransforms
        mirrors the same tags). Both transforms compose in that order.
        """
        vb = self._view_box(gfx)
        x, y = int(dx + vb[0]), int(dy + vb[1])
        w, h = int(w), int(h)
        if not fx or (w <= 0 and h <= 0):
            return (x, y, w, h)
        try:
            zoom_x = self.rs16(fx + 0xC)
            zoom_y = self.rs16(fx + 0xE)
        except Exception:
            return (x, y, w, h)
        if (zoom_x != 100 or zoom_y != 100) and zoom_x > 0 and zoom_y > 0:
            if pt_local is not None:
                px, py = int(pt_local[0] + vb[0]), int(pt_local[1] + vb[1])
            else:
                px, py = x + w / 2.0, y + h / 2.0
            x = self._round_half_up(px + (x - px) * zoom_x / 100.0)
            y = self._round_half_up(py + (y - py) * zoom_y / 100.0)
            w = self._round_half_up(w * zoom_x / 100.0)
            h = self._round_half_up(h * zoom_y / 100.0)
        # Link transforms: param node at fx+0x20, {tag,sx,sy} sub-list
        # at node+0x38 linked by each sub-node's +8 word.
        try:
            sub = self.r32(self.r32(fx + 0x20) + 0x38) if self.r32(fx + 0x20) else 0
        except Exception:
            sub = 0
        hops = 0
        while sub and hops < 8:
            hops += 1
            try:
                tag = self.r32(sub) & 0xFFFFFFFF
                sx = self.rs16(sub + 4)
                sy = self.rs16(sub + 6)
                nxt = self.r32(sub + 8)
            except Exception:
                break
            if tag in (0x100, 0x101) and (sx != 100 or sy != 100) and sx > 0 and sy > 0:
                if tag == 0x100:
                    px, py = x + w / 2.0, y + h / 2.0
                else:
                    px, py = float(x), float(y)
                x = self._round_half_up(px + (x - px) * sx / 100.0)
                y = self._round_half_up(py + (y - py) * sy / 100.0)
                w = self._round_half_up(w * sx / 100.0)
                h = self._round_half_up(h * sy / 100.0)
            sub = nxt
        return (int(x), int(y), int(w), int(h))

    # tBLIT_FX blend-mode flag bits in the FX flags word (fx+4), proven by
    # AddParamBlending @0x1b291c -> mode table [0x10, 0x400, 0x1000, 0x20000,
    # 0x400000] for selectors 0..4 (multiply/lighter/screen/color-dodge/
    # hard-light; cf. ROP6_LINKBLEND_MODES in src/packs/rop6/render/sprite.js)
    # and AddParamBlendAlpha @0x1b2858 setting 0x200 for plain alpha blends.
    # The web trace records the Canvas2D composite string, so normalize the
    # raw flags word to that canonical name (first set mode bit wins; the
    # remaining bits are flip/scale/alpha tags, e.g. 0x90 = multiply|0x80,
    # 0x280 = alpha|0x80, 0x100 = scale).
    _BLEND_MODE_BITS = (
        (0x10, "multiply"),
        (0x400, "lighter"),
        (0x1000, "screen"),
        (0x20000, "color-dodge"),
        (0x400000, "hard-light"),
    )
    _BLEND_MODE_MASK = 0x10 | 0x400 | 0x1000 | 0x20000 | 0x400000 | 0x8000 | 0x200
    # Photoshop blend modes (AddParamPhotoshopBlend @0x1b2735): setting bit
    # 0x8000 in the FX flags word selects a param node at fx+0x1c whose
    # +0x18 byte is the mode index and +0x19 byte the alpha percent. The
    # GLSL at 0x283e58 consumes the same index (mode 7 outputs `1 - dst`,
    # i.e. Canvas2D 'difference' against white).
    _PS_BLEND_MODES = (
        "multiply",
        "lighter",
        "screen",
        "color-dodge",
        "hard-light",
        "color-burn",
        "overlay",
        "difference",
    )

    def _blend_fields(self, flags: int, ps_mode: int | None = None) -> dict:
        raw = int(flags) & 0xFFFFFFFF
        if raw & 0x8000 and ps_mode is not None and 0 <= int(ps_mode) <= 7:
            return {"blend": self._PS_BLEND_MODES[int(ps_mode)], "rawBlend": raw}
        name = "source-over"
        for bit, mode in self._BLEND_MODE_BITS:
            if raw & bit:
                name = mode
                break
        fields: dict = {"blend": name}
        if raw & self._BLEND_MODE_MASK:
            fields["rawBlend"] = raw
        return fields

    def _fx_ps_mode(self, fx: int) -> int | None:
        """Photoshop blend index for a tBLIT_FX*, or None when the FX does
        not carry the 0x8000 Photoshop-blend bit / param node."""
        if not fx:
            return None
        try:
            if not (self.r32(fx + 4) & 0x8000):
                return None
            param = self.r32(fx + 0x1C)
            if not param:
                return None
            return int(self.r8(param + 0x18))
        except Exception:
            return None

    def _fx_blend_fields(self, fx: int) -> dict:
        """Blend fields for a genuine tBLIT_FX* (flags + Photoshop mode)."""
        if not fx:
            return {"blend": "source-over"}
        try:
            flags = self.r32(fx + 4)
        except Exception:
            return {"blend": "source-over"}
        return self._blend_fields(flags, self._fx_ps_mode(fx))

    def _read_box(self, ptr: int) -> list[int] | None:
        if not ptr:
            return None
        try:
            return [self.rs32(ptr + 4 * i) for i in range(4)]
        except Exception:
            return None

    def _read_point(self, ptr: int) -> tuple[int, int]:
        if not ptr:
            return (0, 0)
        try:
            return (self.rs32(ptr), self.rs32(ptr + 4))
        except Exception:
            return (0, 0)

    @staticmethod
    def _alpha255(pct: int) -> int:
        """Native FX/FillFullAlphaRect alpha is a 0..100 percent; the
        normalized trace format uses 0..255 (100 -> 255, 50 -> 128).
        Pure-integer round-half-up, matching Canvas2D's
        Math.round(pct * 255 / 100) (Python's round() is banker's
        rounding and drifts by 1 at .5 boundaries: 30% -> 76 vs 77)."""
        p = max(0, min(100, int(pct)))
        return (p * 255 + 50) // 100

    def _view_box(self, gfx: int) -> list[int]:
        """cflGraphics viewBox tFL_BOX at gfx+0x38 (flSetViewBox @0x1b22a4)."""
        if not gfx:
            return [0, 0, 0, 0]
        try:
            return [int(self.rs32(gfx + 0x38 + 4 * i)) for i in range(4)]
        except Exception:
            return [0, 0, 0, 0]

    def _ctrl_from_got_literal(self, literal_va: int, add_pc_va: int) -> int:
        """Resolve a PC-relative GOT singleton: the literal word at
        `literal_va` is the byte offset from the `add reg, pc` instruction
        (PC = add_pc_va + 4) to the GOT entry; the GOT entry holds the
        address of the global instance slot, which holds the controller
        pointer (the native code dereferences twice, e.g. SetSprite
        @0x1f4240 `ldr.w r8,[r8]` then `ldr.w r0,[r8]`)."""
        off = _U32.unpack_from(self._image, literal_va)[0]
        got_entry = BASE + add_pc_va + 4 + off
        slot = self.r32(got_entry)
        return self.r32(slot) if slot else 0

    def empty_std_string_data_ptr(self) -> int:
        """Address of GCC 4.x libstdc++ `_S_empty_rep_storage + 0xc`
        (the shared empty `std::string::_M_p` data pointer), resolved
        from `ItemPriceInfo::SetPointItemInfo` @0x1a04e8..0x1a04ee."""
        try:
            off = _U32.unpack_from(self._image, 0x1A0514)[0]
            got_entry = BASE + 0x1A04EA + 4 + off
            empty_rep = self.r32(got_entry)
            return (empty_rep + 0xC) if empty_rep else 0
        except Exception:
            return 0

    def _sprite_ctrl_ptr(self) -> int:
        if not self._sprite_ctrl_cached:
            ctrl = 0
            try:
                # GameUtilDraw::SetSprite @0x1f4238..0x1f4244 loads the
                # cGameSpriteSetController singleton through this GOT slot.
                ctrl = self._ctrl_from_got_literal(0x1F42B8, 0x1F423E)
            except Exception:
                ctrl = 0
            if ctrl:
                self._sprite_ctrl_cached = ctrl
        return self._sprite_ctrl_cached or 0

    def ft_memory_instance(self) -> int:
        """cflFreeTypeMemory singleton (FreeType library holder):
        resolved through cflFreeTypeMemory::Instance @0x297dfc."""
        try:
            off = _U32.unpack_from(self._image, 0x297E04)[0]
            slot = (BASE + 0x297DFE + 4 + off) & 0xFFFFFFFF
            return self.r32(slot)
        except Exception:
            return 0

    def _image_ctrl_ptr(self) -> int:
        if not self._image_ctrl_cached:
            ctrl = 0
            try:
                # cGameImageSetController::GetInstance @0x24c9aa..0x24c9b0.
                ctrl = self._ctrl_from_got_literal(0x24C9D4, 0x24C9AC)
            except Exception:
                ctrl = 0
            if ctrl:
                self._image_ctrl_cached = ctrl
        return self._image_ctrl_cached or 0

    def _scan_sprite_sets(self) -> None:
        """Reverse map sprite set ptr -> setNo from the controller array
        (ctrl+8, proven at SetSprite @0x1f4256; 0 <= setNo < 2000)."""
        ctrl = self._sprite_ctrl_ptr()
        if not ctrl:
            return
        try:
            arr = self.r32(ctrl + 8)
            if not arr or not (HEAP <= arr < HEAP + HEAP_SIZE or BASE <= arr < BASE + IMAGE_SPAN):
                return
            for no in range(2000):
                ptr = self.r32(arr + no * 4)
                if ptr:
                    self._sprite_set_cache[ptr] = no
        except Exception:
            pass

    def _scan_image_sets(self) -> None:
        """Reverse map image set ptr -> setNo. cGameImageSetController::
        GetImageSet @0x24b6fc reads count at +4 and the sets array at
        +0x14; also scan the +8 array (0 <= setNo < 2100) as a fallback
        source, preferring the GetImageSet layout on conflicts."""
        ctrl = self._image_ctrl_ptr()
        if not ctrl:
            return
        try:
            arr = self.r32(ctrl + 0x14)
            count = self.r32(ctrl + 4)
            if arr and 0 < count <= 10000:
                for no in range(min(count, 2100)):
                    ptr = self.r32(arr + no * 4)
                    if ptr:
                        self._image_set_cache[ptr] = no
        except Exception:
            pass
        try:
            arr8 = self.r32(ctrl + 8)
            # +8 only holds a sets array on some controller layouts; on
            # this binary it is a scalar (1), so guard to mapped ranges.
            if arr8 and (HEAP <= arr8 < HEAP + HEAP_SIZE or BASE <= arr8 < BASE + IMAGE_SPAN):
                for no in range(2100):
                    ptr = self.r32(arr8 + no * 4)
                    if ptr and ptr not in self._image_set_cache:
                        self._image_set_cache[ptr] = no
        except Exception:
            pass

    def _resolve_sprite_set_no(self, set_ptr: int) -> int:
        if not set_ptr:
            return -1
        if set_ptr in self._sprite_set_cache:
            return self._sprite_set_cache[set_ptr]
        self._scan_sprite_sets()
        if set_ptr in self._sprite_set_cache:
            return self._sprite_set_cache[set_ptr]
        # Loader-proven fallback: SetSpriteSetInfo @0x24cd9c stores the
        # blob header setNo (== set index for every shipped set) at +0x28.
        try:
            cand = self.rs32(set_ptr + 0x28)
            if 0 <= cand < 2000:
                self._sprite_set_cache[set_ptr] = int(cand)
                return int(cand)
        except Exception:
            pass
        return -1

    def _resolve_image_set_no(self, set_ptr: int) -> int:
        if not set_ptr:
            return -1
        if set_ptr in self._image_set_cache:
            return self._image_set_cache[set_ptr]
        if set_ptr in self.set_ptr_to_no:
            return self.set_ptr_to_no[set_ptr]
        self._scan_image_sets()
        if set_ptr in self._image_set_cache:
            return self._image_set_cache[set_ptr]
        return -1

    def _resolve_img_no(self, image_set_ptr: int, img_ptr: int) -> int:
        """Image index inside a cGameImageSet: images base at +0x10,
        stride 0x44, count at +0xc (GetImage @0x24badc)."""
        if not image_set_ptr or not img_ptr:
            return -1
        key = (image_set_ptr, img_ptr)
        if key in self._img_ptr_cache:
            return self._img_ptr_cache[key][1]
        no = -1
        try:
            base = self.r32(image_set_ptr + 0x10)
            count = self.r32(image_set_ptr + 0xC)
            if base and 0 < count <= 100000:
                delta = img_ptr - base
                if delta >= 0 and delta % 0x44 == 0 and delta // 0x44 < count:
                    no = delta // 0x44
        except Exception:
            no = -1
        if no >= 0:
            self._img_ptr_cache[key] = (image_set_ptr, no)
        return no

    def _img_set_contains(self, set_ptr: int, img_ptr: int) -> int:
        """Return imgNo if `img_ptr` lies in `cGameImageSet`'s +0x10 array
        (stride 0x44, count at +0xc, proven at GetImage @0x24badc), else -1."""
        if not set_ptr:
            return -1
        try:
            base = self.r32(set_ptr + 0x10)
            cnt = self.r32(set_ptr + 0xC)
            if base and 0 < cnt <= 100000:
                delta = img_ptr - base
                if delta >= 0 and delta % 0x44 == 0 and delta // 0x44 < cnt:
                    return delta // 0x44
        except Exception:
            pass
        return -1

    def _lookup_img_ptr(self, img_ptr: int) -> tuple[int, int]:
        """(setNo, imgNo) for a bare cGameImage* / cflImage* from the
        image-set controller arrays (base at +0x10, stride 0x44, count at
        +0xc, proven at cGameImageSet::GetImage @0x24badc) and LoadImgSet
        records. Builds a one-shot reverse map over all loaded sets,
        validating cached hits in O(1) so recycled heap blocks never alias;
        sets loaded later are resolved via direct range scan. Genuinely
        assetless runtime pixel buffers (banners, scratch-FG tiles) are
        absent from every cGameImageSet and honestly report (-1, -1)."""
        if not img_ptr:
            return (-1, -1)
        ctrl = self._image_ctrl_ptr()
        arr = 0
        count = 0
        if ctrl:
            try:
                arr = self.r32(ctrl + 0x14)
                count = self.r32(ctrl + 4)
            except Exception:
                arr = 0
                count = 0
        if self._img_ptr_map is None:
            self._img_ptr_map = {}
            if arr and 0 < count <= 10000:
                try:
                    for set_no in range(min(count, 2100)):
                        sp = self.r32(arr + set_no * 4)
                        if not sp:
                            continue
                        base = self.r32(sp + 0x10)
                        cnt = self.r32(sp + 0xC)
                        if base and 0 < cnt <= 100000:
                            for idx in range(cnt):
                                self._img_ptr_map[base + idx * 0x44] = (set_no, idx)
                except Exception:
                    pass
            for sp, set_no in self.set_ptr_to_no.items():
                try:
                    base = self.r32(sp + 0x10)
                    cnt = self.r32(sp + 0xC)
                    if base and 0 < cnt <= 100000:
                        for idx in range(cnt):
                            self._img_ptr_map.setdefault(base + idx * 0x44, (int(set_no), idx))
                except Exception:
                    pass
        hit = self._img_ptr_map.get(img_ptr)
        if hit is not None:
            h_set, h_idx = hit
            valid = False
            if arr and 0 <= h_set < min(count, 2100):
                try:
                    sp = self.r32(arr + h_set * 4)
                    if sp and self._img_set_contains(sp, img_ptr) == h_idx:
                        valid = True
                except Exception:
                    valid = False
            if not valid:
                for sp, set_no in self.set_ptr_to_no.items():
                    if int(set_no) == h_set and self._img_set_contains(sp, img_ptr) == h_idx:
                        valid = True
                        break
            if valid:
                return hit
            self._img_ptr_map.pop(img_ptr, None)
        # Late-loaded set: direct range scan over the live controller sets
        # and LoadImgSet records for this pointer only.
        if arr and 0 < count <= 10000:
            try:
                for set_no in range(min(count, 2100)):
                    sp = self.r32(arr + set_no * 4)
                    idx = self._img_set_contains(sp, img_ptr)
                    if idx >= 0:
                        hit = (set_no, idx)
                        self._img_ptr_map[img_ptr] = hit
                        return hit
            except Exception:
                pass
        for sp, set_no in self.set_ptr_to_no.items():
            idx = self._img_set_contains(sp, img_ptr)
            if idx >= 0:
                hit = (int(set_no), idx)
                self._img_ptr_map[img_ptr] = hit
                return hit
        return (-1, -1)

    def _resolve_set_no(self, set_ptr: int) -> int:
        return self._resolve_image_set_no(set_ptr)

    # ------------------------------------------------------------ event hooks
    def _record_event(self, req: list) -> None:
        entry = list(req)
        self.reqs.append(entry)
        self.event_reqs.append(list(entry))

    def drain_reqs(self) -> list[list]:
        out = [list(r) for r in self.reqs]
        self.reqs = []
        return out

    def clear_event_reqs(self) -> None:
        self.reqs = []
        self.event_reqs = []
        self._form_open_ids = set()
        self._form_close_ids = set()
        self._closed_form_ptrs = set()
        self._live_form_keys = set()
        self._vib_ctrl_depth = 0
        self._playbgm_tail = False

    def _form_id_of(self, form_ptr: int) -> int:
        if not form_ptr:
            return 0
        fid = self.form_ptr_to_id.get(form_ptr, 0)
        if fid:
            return int(fid)
        try:
            cand = self.r16(form_ptr + 0x60)
        except Exception:
            return 0
        return int(cand) if 1 <= cand <= 60 else 0

    def _record_form_open(self, form_id: int, form_ptr: int = 0) -> None:
        fid = int(form_id)
        if fid <= 0:
            return
        if form_ptr:
            key = (int(form_ptr), fid)
            if key in self._live_form_keys:
                return
            self._live_form_keys.add(key)
            # A heap block reused for a fresh form must be closable again.
            self._closed_form_ptrs.discard(int(form_ptr))
        elif fid in self._form_open_ids and fid not in self._form_close_ids:
            # ShowForm/CreateForm entry (pointer not known yet) for an ID
            # that is already live-open with no intervening close: the
            # native entry returns the existing form, so no new req.
            return
        self._form_open_ids.add(fid)
        self._form_close_ids.discard(fid)
        self._record_event(["form_open", fid])

    def _record_form_close(self, form_ptr: int) -> None:
        fid = self._form_id_of(form_ptr)
        if fid <= 0:
            return
        ptr = int(form_ptr or 0)
        # __CloseForm may run BEFORE SetDead for the same form object;
        # dedup by pointer so the later SetDead is not a second close,
        # while a genuinely reopened form ID (new pointer, or the same
        # ID shown again after its close) still records each transition.
        if ptr and ptr in self._closed_form_ptrs:
            return
        if fid in self._form_close_ids and fid not in self._form_open_ids:
            if ptr:
                self._closed_form_ptrs.add(ptr)
            return
        if ptr:
            self._closed_form_ptrs.add(ptr)
            self._live_form_keys.discard((ptr, fid))
        self._form_close_ids.add(fid)
        self._form_open_ids.discard(fid)
        self._record_event(["form_close", fid])

    def install_event_hooks(self) -> None:
        """Non-intrusive (PASS) entry hooks on genuine ARM32 C++ leaves.

        ABI (verified by Capstone disassembly of every leaf on
        libmyst2.theater.5579f076.arm32): all cSoundEngineController /
        cAndMediaMgr / GameScreenEffect_* methods are NON-static member
        functions, so `this` is r0 and the explicit arguments follow in
        r1, r2, r3 (stack only beyond that). Task notation a1/a2/a3 below
        means the first/second/third EXPLICIT argument: a1=r1, a2=r2,
        a3=r3. Signedness comes from the mangled signature (s=s16,
        a=s8, i=s32).
        """
        def on(sym: str, build) -> None:
            if not self.has_sym(sym):
                return

            def _hook(g: "Pack6UiGuest", _build=build) -> object:
                _build(g)
                return PASS

            self.hook_function(sym, _hook)

        # --- sound engine leaves (Pack 6 ABI: member fns, this=r0) ---
        # PlayUISoundFx(const char*) @0x18e774 keys playback by the
        # UISND string-pool key; record the exact guest string.
        def _ui_sound_str(g: "Pack6UiGuest") -> None:
            a = g.args(2)
            key = g.cstr_text(a[1], 256) if a[1] else ""
            g._record_event(["ui_sound_str", key])

        on("_ZN22cSoundEngineController13PlayUISoundFxEPKc", _ui_sound_str)
        on("_ZN22cSoundEngineController21PlayUISoundFx_byIndexEs",
           lambda g: g._record_event(["ui_sound", int(s16(g.args(2)[1]))]))

        def _opt_sound_str(g: "Pack6UiGuest") -> None:
            a = g.args(3)
            key = g.cstr_text(a[2], 256) if a[2] else ""
            g._record_event(["option_sound_str", int(s8(a[1])), key])

        on("_ZN22cSoundEngineController22PlayUISoundFxForOptionEaPKc", _opt_sound_str)
        on("_ZN22cSoundEngineController30PlayUISoundFxForOption_byIndexEas",
           lambda g: g._record_event([
               "option_sound", int(s8(g.args(3)[1])), int(s16(g.args(3)[2])),
           ]))

        # ChPlaySound(a=channel, i=index, a, s, j) @0x18e318: record the
        # bus slot (first explicit arg) and the sound index.
        def _ch_play(g: "Pack6UiGuest") -> None:
            a = g.args(6)
            g._record_event([
                "ch_play_sound", int(s8(a[1])), int(s32(a[2])), int(s8(a[3])), int(s16(a[4])),
            ])

        on("_ZN22cSoundEngineController11ChPlaySoundEaiasj", _ch_play)
        on("_ZN22cSoundEngineController11ChStopSoundEaa",
           lambda g: g._record_event(["ch_stop_sound", int(s8(g.args(3)[1])), int(s8(g.args(3)[2]))]))
        on("_ZN22cSoundEngineController9ChStopAllEv",
           lambda g: g._record_event(["ch_stop_all"]))
        on("_ZN22cSoundEngineController12EvtPlaySoundEaasaass",
           lambda g: g._record_event([
               "evt_sound", int(s8(g.args(4)[1])), int(s8(g.args(4)[2])),
               int(s16(g.args(4)[3])),
           ]))
        on("_ZN22cSoundEngineController12EvtChangeVolEaass",
           lambda g: g._record_event([
               "evt_change_vol", int(s8(g.args(4)[1])), int(s8(g.args(4)[2])),
               int(s16(g.args(4)[3])),
           ]))
        # Genuine save/load leaves (observable side effects of the
        # in-game Save/Load flow): Save(a,a,a?) / Load(a,a,a) shapes are
        # recorded from the mangled signatures present in this ELF.
        def _save_load(kind: str):
            def _hook(g: "Pack6UiGuest") -> None:
                a = g.args(4)
                g._record_event([kind, int(s8(a[1])), int(s8(a[2])), int(s8(a[3]))])

            return _hook

        on("_ZN12GameUtilSave4SaveEaaa", _save_load("save_game"))
        on("_ZN12GameUtilSave4LoadEaaa", _save_load("load_game"))

        # --- vibration leaves ---
        # cSoundEngineController::PlayVib(this, type, a, b) @0x10e79c:
        # type==1 vibrates through the [this+4] sub-object's vtable+0x24
        # (the cAndMediaMgr::PlayVib delegate), type==0 stops through
        # vtable+0x2c. Record once at the controller entry and suppress
        # the nested delegate record while _vib_ctrl_depth > 0; direct
        # cAndMediaMgr::PlayVib calls (depth == 0) still record.
        # Exit pops at +0x1e/+0x2c/+0x36 (pop {r4,pc}) balance the depth.
        vib_ctrl = "_ZN22cSoundEngineController7PlayVibEiii"
        if self.has_sym(vib_ctrl):
            def _vib_ctrl(g: "Pack6UiGuest") -> object:
                g._record_event(["vib_play", int(s32(g.args(2)[1]))])
                g._vib_ctrl_depth += 1
                return PASS

            def _vib_ctrl_exit(g: "Pack6UiGuest") -> object:
                if g._vib_ctrl_depth > 0:
                    g._vib_ctrl_depth -= 1
                return PASS

            base = self.sym(vib_ctrl) & ~1
            self.hook_function(base, _vib_ctrl)
            for off in (0x18, 0x24, 0x36):  # pop{..pc} @+0x18/+0x24/+0x36
                self.hook_function(base + off, _vib_ctrl_exit)

        def _media_play_vib(g: "Pack6UiGuest") -> None:
            if g._vib_ctrl_depth == 0:
                g._record_event(["vib_play", int(s32(g.args(2)[1]))])

        on("_ZN12cAndMediaMgr7PlayVibEii", _media_play_vib)
        on("_ZN12cAndMediaMgr7StopVibEv",
           lambda g: g._record_event(["vib_stop"]))

        # --- form lifecycle ---
        on("_ZN9cflUiForm7SetDeadEj",
           lambda g: g._record_form_close(g.args(1)[0]))
        for _sym in list(self.symbols):
            if "__CloseFormE" in _sym or _sym.endswith("9CloseFormEv"):
                on(_sym, lambda g: g._record_form_close(g.args(1)[0]))
            elif "_ZN5cflUi8ShowFormI" in _sym and _sym.endswith("EEPT_jiji"):
                # ShowForm<T>(ui, formId=r1, ...): r1 proven at the
                # cFormTitle_B instantiation @0x1788a0 (r6=r1 saved as
                # the CreateForm formId argument).
                on(_sym, lambda g: g._record_form_open(int(s32(g.args(2)[1]))))
            elif "_ZN5cflUi10CreateFormI" in _sym and _sym.endswith("EEPT_jijj"):
                on(_sym, lambda g: g._record_form_open(int(s32(g.args(2)[1]))))

        # --- ScreenFx state transitions (this=r0, state=r1 s8) ---
        on("_ZN22GameScreenEffect_Frame11ChangeStateEa",
           lambda g: g._record_event(["screenfx_state", "frame", int(s8(g.args(2)[1]))]))
        on("_ZN24GameScreenEffect_OldFilm11ChangeStateEa",
           lambda g: g._record_event(["screenfx_state", "oldfilm", int(s8(g.args(2)[1]))]))
        on("_ZN26GameScreenEffect_Flashback11ChangeStateEas",
           lambda g: g._record_event(["screenfx_state", "flashback", int(s8(g.args(2)[1]))]))
        on("_ZN25GameScreenEffect_Negative11ChangeStateEas",
           lambda g: g._record_event(["screenfx_state", "negative", int(s8(g.args(2)[1]))]))

    # ------------------------------------------------------------ touch input
    def _gfmain_instance(self) -> int:
        if self.gfmain_ptr:
            return self.gfmain_ptr
        for sym in ("_ZN7cGfMain11GetInstanceEv", "_ZN7cGfMain14CreateInstanceEv"):
            if self.has_sym(sym):
                try:
                    self.gfmain_ptr = self.call(sym, timeout_ms=60000)
                except Exception:
                    self.gfmain_ptr = 0
                if self.gfmain_ptr:
                    return self.gfmain_ptr
        return 0

    def update_input(self) -> int:
        """cflInput::Update: drains the tagTOUCH_SET queue filled by
        HandleTouch* (cflInput::OnTouchEvent) and converts it into
        typed parser events (press=6/move=7/release=10) on the single
        -touch parser the forms poll. This is the pump cGfMain::Run
        performs every frame before form Process/Draw."""
        if not self.has_sym("_ZN8cflInput11GetInstanceEv"):
            return 0
        inp = self.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000)
        if inp and self.has_sym("_ZN8cflInput6UpdateEv"):
            self.call("_ZN8cflInput6UpdateEv", inp, timeout_ms=120000)
        return inp

    def _step_ui_after_touch(self, form: int = 0, ui: int | None = None) -> None:
        """Step the genuine UI pump after a HandleTouch* call queued the
        event into cflInput: cflInput::Update converts the queue, then
        cflUi::Process(ui) when the ui manager is known (it polls the
        input parser and dispatches to the focused form), otherwise
        the form's own ProcessTick."""
        self.update_input()
        # ui=None means "use the stored ui manager"; an explicit ui=0
        # means queue-and-convert only (no cflUi::Process), which is
        # what parser-polling forms (lockpick __Update) need.
        ui_ptr = self.ui_ptr if ui is None else ui
        if ui_ptr and self.has_sym("_ZN5cflUi7ProcessEv"):
            self.call("_ZN5cflUi7ProcessEv", ui_ptr, timeout_ms=120000)
            return
        if form and self.has_sym("_ZN9cflUiForm11ProcessTickEv"):
            self.call("_ZN9cflUiForm11ProcessTickEv", form, timeout_ms=120000)

    def send_touch_press(self, x: int, y: int, form: int = 0, ui: int | None = None) -> int:
        main = self._gfmain_instance()
        if not main or not self.has_sym("_ZN7cGfMain16HandleTouchPressEii"):
            return 0
        result = self.call("_ZN7cGfMain16HandleTouchPressEii", main, int(x), int(y), timeout_ms=120000)
        self._step_ui_after_touch(form, ui)
        return result

    def send_touch_move(self, x: int, y: int, form: int = 0, ui: int | None = None) -> int:
        main = self._gfmain_instance()
        if not main or not self.has_sym("_ZN7cGfMain16HandleTouchMovedEii"):
            return 0
        result = self.call("_ZN7cGfMain16HandleTouchMovedEii", main, int(x), int(y), timeout_ms=120000)
        self._step_ui_after_touch(form, ui)
        return result

    def send_touch_release(self, x: int, y: int, form: int = 0, ui: int | None = None) -> int:
        main = self._gfmain_instance()
        if not main or not self.has_sym("_ZN7cGfMain18HandleTouchReleaseEii"):
            return 0
        result = self.call("_ZN7cGfMain18HandleTouchReleaseEii", main, int(x), int(y), timeout_ms=120000)
        self._step_ui_after_touch(form, ui)
        return result

    def send_raw_touch(
        self, action: int, x: int, y: int, session_id: int = 1,
        ui: int | None = None, step_ui: bool = True,
    ) -> int:
        """Dispatch one genuine raw touch sample through
        cflInput::OnTouchEvent (the Android hook's entry, InvokeHookCB
        @0x1c7730): builds a 0x34-byte tagTOUCH_SET (count=1, session id,
        action 1=press/4=move/2=release, position duplicated into
        posA/posB), queues it via OnTouchEvent, converts the queue with
        cflInput::Update, optionally pumps one cflUi::Process tick (the
        focused-form hit-test/dispatch), and always Unlocks the input
        (the per-frame mask clear cGfMain::Run performs last)."""
        if not self.has_sym("_ZN8cflInput11GetInstanceEv"):
            return 0
        inp = self.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000)
        result = 0
        if inp and self.has_sym("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET"):
            touch_set = self.alloc(0x34, zero=True)
            self.wb(touch_set, struct.pack(
                "<HHHHHHHH", 1, 0, int(session_id) & 0xFFFF, int(action) & 0xFFFF,
                int(x) & 0xFFFF, int(y) & 0xFFFF, int(x) & 0xFFFF, int(y) & 0xFFFF,
            ))
            result = self.call(
                "_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET", inp, touch_set,
                timeout_ms=120000,
            )
        self.update_input()
        if step_ui:
            ui_ptr = self.ui_ptr if ui is None else ui
            if ui_ptr and self.has_sym("_ZN5cflUi7ProcessEv"):
                self.call("_ZN5cflUi7ProcessEv", ui_ptr, timeout_ms=120000)
        if inp and self.has_sym("_ZN8cflInput6UnlockEv"):
            self.call("_ZN8cflInput6UnlockEv", inp, timeout_ms=60000)
        return int(result)

    # ------------------------------------------------------------ draw hooks
    def install_draw_hooks(self) -> None:
        syms = self.symbols

        def addr_of(name: str) -> int | None:
            return (syms[name] & ~1) if name in syms else None

        # cflUiForm::Draw entry/exit (epilogue at +0xba from disassembly).
        draw_addr = addr_of("_ZN9cflUiForm4DrawEv")
        if draw_addr is not None:
            def on_form_draw(g: "Pack6UiGuest") -> object:
                this = g.args(1)[0]
                fid = 0
                try:
                    cand = g.r16(this + 0x60)
                    if 1 <= cand <= 60:
                        fid = cand
                except Exception:
                    pass
                if not fid:
                    fid = g.form_ptr_to_id.get(this, 0)
                if not fid:
                    fid = g.last_form_id
                g.form_ptr_to_id[this] = fid
                g.form_stack.append(fid)
                g.last_form_id = fid
                if g.in_frame and fid and fid not in g.frame_forms:
                    g.frame_forms.append(fid)
                return PASS

            def on_form_draw_exit(g: "Pack6UiGuest") -> object:
                if g.form_stack:
                    g.form_stack.pop()
                return PASS

            self.hook_function(draw_addr, on_form_draw)
            self.hook_function(draw_addr + 0x22, on_form_draw_exit)  # pop{..pc} @Draw+0x22 (all exits funnel here)

        # cGameSprite::Draw context (core op is emitted at DrawSpriteCut).
        sprite_draw = addr_of("_ZN11cGameSprite4DrawEP9tFL_POINTj")
        if sprite_draw is not None:
            def on_sprite_draw(g: "Pack6UiGuest") -> object:
                a0 = g.args(2)
                this = a0[0]
                try:
                    # cGameSprite::Draw @0x192ac6..0x192adc: [+4] -> r2
                    # (data/action index), [+6] -> r3 (cut index),
                    # [+0xa] -> stack0 (argC), this+0x18 -> stack1 (fx).
                    # r1 is the tFL_POINT* cut origin (root-zoom pivot).
                    ctx = {
                        "this": this,
                        "set_ptr": g.r32(this + 0x44),
                        "data_idx": g.rs16(this + 4),
                        "cut_idx": g.rs16(this + 6),
                        "argC": g.rs16(this + 0xA),
                        "fx": this + 0x18,
                        "pt": g._read_point(a0[1]) if len(a0) > 1 and a0[1] else None,
                    }
                except Exception:
                    ctx = {"this": this, "set_ptr": 0, "data_idx": -1, "cut_idx": -1, "argC": -1, "fx": 0}
                g.pending_sprite_context.append(ctx)
                return PASS

            def on_sprite_draw_exit(g: "Pack6UiGuest") -> object:
                if g.pending_sprite_context:
                    g.pending_sprite_context.pop()
                return PASS

            self.hook_function(sprite_draw, on_sprite_draw)
            self.hook_function(sprite_draw + 0x48, on_sprite_draw_exit)  # pop epilogue @+0x48  # pop {..,pc} epilogue

        # DrawSpriteCut core: push the enclosing cut context; the actual
        # per-piece sprite ops are emitted at DrawImageImpl (each frame
        # part blit), exactly where the native code computes the final
        # (dx, dy) and image (w, h).
        cut_addr = addr_of("_ZN18cGameSpriteSetInfo13DrawSpriteCutEP9tFL_POINTiiiP8tBLIT_FX")
        if cut_addr is not None:
            def on_cut(g: "Pack6UiGuest") -> object:
                a = g.args(6)
                this_set = a[0]
                # Proven at cGameSprite::Draw @0x192ac6..0x192adc and at
                # DrawSpriteCut @0x19162e (GetSpriteData(r2) indexes the
                # sprite-data array): r2 = dataIdx, r3 = cutIdx,
                # stack0 = argC, stack1 = tBLIT_FX*.
                img_set = 0
                try:
                    img_set = g.r32(this_set + 0xC) if this_set else 0
                except Exception:
                    img_set = 0
                g.pending_sprite_context.append({
                    "this": 0,
                    "set_ptr": this_set,
                    "image_set_ptr": img_set,
                    "data_idx": s16(a[2]),
                    "cut_idx": s16(a[3]),
                    "argC": s16(a[4]),
                    "fx": a[5],
                    # r1 is the tFL_POINT* cut origin (root-zoom pivot).
                    "pt": g._read_point(a[1]) if len(a) > 1 and a[1] else None,
                })
                return PASS

            def on_cut_exit(g: "Pack6UiGuest") -> object:
                # The DrawSpriteCut frame is on top here; the enclosing
                # cGameSprite::Draw fallback context (when present) stays
                # below it until its own epilogue pops it.
                if g.pending_sprite_context:
                    g.pending_sprite_context.pop()
                return PASS

            self.hook_function(cut_addr, on_cut)
            self.hook_function(cut_addr + 0x2E, on_cut_exit)  # pop epilogue @+0x2E  # pop epilogue @0x191648

        # DrawImg core context -> DrawImageImpl emission.
        # DrawImg @0x18161d args (this ignored): r1=set*, r2=imgNo,
        # r3=x, stack0=y, stack1=fx, stack2=flags, stack3=align.
        core_addr = addr_of("_ZN12GameUtilDraw7DrawImgEP13cGameImageSetsssP8tBLIT_FXiib")
        if core_addr is not None:
            def on_drawimg(g: "Pack6UiGuest") -> object:
                a = g.args(8)
                g.pending_image.append({
                    "set_ptr": a[1], "img_no": s16(a[2]), "x": s16(a[3]), "y": s16(a[4]),
                    "fx": a[5], "flags": s32(a[6]), "align": s32(a[7]),
                })
                return PASS

            self.hook_function(core_addr, on_drawimg)

        # DrawImageImpl is a static leaf (callers pass gfx in r0):
        # (gfx, img, dx, dy, fx, flags) -- dx/dy are the exact piece
        # destinations (cut offset + part offset already applied by
        # DrawFrameImplFx @0x19215a / DrawImg alignment @0x181696), and
        # the cflGraphics viewBox (gfx+0x38) shifts them to screen space
        # exactly as flFixSourceAndTargetAreas does at blit time.
        impl_addr = addr_of("_ZN13cGameImageSet13DrawImageImplEP11cflGraphicsP10cGameImageiiP8tBLIT_FXi")
        if impl_addr is not None:
            def on_impl(g: "Pack6UiGuest") -> object:
                # Track live DrawImageImpl frames: the flBlit/flBlitFx leaf
                # reached from inside here is the SAME draw already emitted
                # below (token matching fails whenever the leaf clips the
                # rect or the cflImage* pointer differs from the
                # cGameImage* pointer), so _on_blit suppresses its emission
                # while _impl_depth > 0. Balanced by the epilogue hook.
                g._impl_depth += 1
                a = g.args(6)
                gfx, img_ptr = a[0], a[1]
                dx, dy = s32(a[2]), s32(a[3])
                w = h = 0
                if img_ptr:
                    try:
                        w, h = g.r16(img_ptr + 4), g.r16(img_ptr + 6)
                    except Exception:
                        w = h = 0
                vb = g._view_box(gfx)
                x, y = int(dx + vb[0]), int(dy + vb[1])
                if g.pending_image:
                    ctx = g.pending_image.pop()
                    fx = ctx.get("fx") or a[4]
                    alpha_pct, _blend, fx_flip = g._fx_info(fx)
                    blend_fields = g._fx_blend_fields(fx)
                    set_no = g._resolve_image_set_no(ctx.get("set_ptr", 0))
                    img_flags = ctx.get("flags", 0)
                    sx, sy, sw, sh = g._scaled_sprite_rect(gfx, dx, dy, w, h, fx, None)
                    g._emit({
                        "kind": "image", "formId": g.current_form_id(), "setNo": int(set_no),
                        "imgNo": int(ctx.get("img_no", -1)),
                        "x": sx, "y": sy, "w": int(sw), "h": int(sh),
                        "srcRect": [0, 0, int(w), int(h)] if (w or h) else None,
                        "alpha": g._alpha255(alpha_pct), **blend_fields,
                        "flip": bool(fx_flip or (img_flags & 3)),
                        "align": int(ctx.get("align", 0)),
                        "clip": g.current_clip(),
                    })
                    g.suppress_tokens.append({"kind": "blit", "img": img_ptr, "x": int(dx), "y": int(dy), "w": int(w), "h": int(h)})
                    return PASS
                if g.pending_sprite_context:
                    # One sprite op per frame-part piece, carrying the
                    # enclosing (setNo, dataIdx, cutIdx) -- the same
                    # normalization the web tracer applies per drawImage.
                    sctx = g.pending_sprite_context[-1]
                    fx = a[4]
                    alpha_pct, blend, fx_flip = g._fx_info(fx)
                    blend_fields = g._fx_blend_fields(fx)
                    flags = s32(a[5])
                    img_no = g._resolve_img_no(sctx.get("image_set_ptr", 0), img_ptr)
                    sx, sy, sw, sh = g._scaled_sprite_rect(gfx, dx, dy, w, h, fx, sctx.get("pt"))
                    g._emit({
                        "kind": "sprite", "formId": g.current_form_id(),
                        "setNo": int(g._resolve_sprite_set_no(sctx.get("set_ptr", 0))),
                        "dataIdx": int(sctx.get("data_idx", -1)), "cutIdx": int(sctx.get("cut_idx", -1)),
                        "argC": int(sctx.get("argC", -1)), "imgNo": int(img_no),
                        "x": sx, "y": sy, "w": int(sw), "h": int(sh),
                        "srcRect": [0, 0, int(w), int(h)] if (w or h) else None,
                        "alpha": g._alpha255(alpha_pct), **blend_fields,
                        "flip": bool(fx_flip or (flags & 3)),
                        "clip": g.current_clip(),
                    })
                    g.suppress_tokens.append({"kind": "blit", "img": img_ptr, "x": int(dx), "y": int(dy), "w": int(w), "h": int(h)})
                    return PASS
                # Direct DrawImageImpl (DrawImage wrapper / tiling leaf):
                # emit an image op; identity resolved from the image-set
                # controller scans when possible. Runtime-created
                # cflImage surfaces (e.g. MiniGame_Scratch fore-image
                # tiles, verified against both controller arrays) have
                # no set membership and honestly stay (-1, -1).
                fx = a[4]
                alpha_pct, _blend, fx_flip = g._fx_info(fx)
                blend_fields = g._fx_blend_fields(fx)
                flags = s32(a[5])
                sx, sy, sw, sh = g._scaled_sprite_rect(gfx, dx, dy, w, h, fx, None)
                direct_set_no, direct_img_no = g._lookup_img_ptr(img_ptr)
                g._emit({
                    "kind": "image", "formId": g.current_form_id(), "setNo": int(direct_set_no),
                    "imgNo": int(direct_img_no),
                    "x": sx, "y": sy, "w": int(sw), "h": int(sh),
                    "srcRect": [0, 0, int(w), int(h)] if (w or h) else None,
                    "alpha": g._alpha255(alpha_pct), **blend_fields,
                    "flip": bool(fx_flip or (flags & 3)),
                    "align": 0,
                    "clip": g.current_clip(),
                })
                g.suppress_tokens.append({"kind": "blit", "img": img_ptr, "x": int(dx), "y": int(dy), "w": int(w), "h": int(h)})
                return PASS

            def on_impl_exit(g: "Pack6UiGuest") -> object:
                if g._impl_depth > 0:
                    g._impl_depth -= 1
                return PASS

            self.hook_function(impl_addr, on_impl)
            # Single epilogue @0x191d6e (`add sp,#0x1c; pop {r4-r7,pc}` at
            # impl_addr+0x54; every return path branches to it, verified by
            # disassembly of the 0x58-byte body @0x191d1a).
            self.hook_function(impl_addr + 0x48, on_impl_exit)  # pop epilogue @+0x48

        # DrawImg wrappers are covered by the core/impl pair (no double count).
        # Universal blit leaves: cflOpenglGraphics::flBlitFx (+0xc0) and
        # flBlit (+0xbc), the texture-quad choke points every image path
        # funnels through (DrawImageImpl, the cflUiImage tiling helper
        # @0x192544, DrawImgClip, DrawImageNumber digits). Calls already
        # emitted at the higher choke points are consumed via tokens;
        # digit blits inside DrawImageNumber are covered by the number
        # op. Everything else is emitted here as an image op with
        # identity resolved from the image-set reverse map.
        # Args: (gfx, x, y, img, sx, sy, sw, sh, fx|flags).
        def _blit_consumed(g: "Pack6UiGuest", img_ptr: int, x: int, y: int, w: int, h: int) -> bool:
            for idx, tok in enumerate(g.suppress_tokens):
                if tok.get("kind") != "blit":
                    continue
                if tok.get("img") not in (None, img_ptr):
                    continue
                if tok.get("x") == x and tok.get("y") == y and tok.get("w") == w and tok.get("h") == h:
                    g.suppress_tokens.pop(idx)
                    return True
            return False

        def _on_blit(g: "Pack6UiGuest", has_fx: bool) -> object:
            # flBlitFx (@0x2813dc) delegates to flBlit (@0x282b4c) when
            # fx->flags & ~0xc == 0 and !img->IsAlpha() (e.g. fmt=8 banner
            # default images 301:6 / 302:6), and flBlit delegates to flBlitFx
            # when img->IsAlpha() != 0. Guard both entrypoints with a shared
            # re-entrancy depth counter balanced at their single epilogues
            # (+0x62 / +0x28) so delegated calls are never double-recorded.
            nested = g._blit_depth > 0
            g._blit_depth += 1
            if nested:
                return PASS
            a = g.args(9)
            gfx, x, y, img_ptr = a[0], s32(a[1]), s32(a[2]), a[3]
            sx, sy, sw, sh = s32(a[4]), s32(a[5]), s32(a[6]), s32(a[7])
            if g._number_depth > 0:
                return PASS
            if g._impl_depth > 0:
                # Leaf blit of a DrawImageImpl call already emitted at the
                # impl choke point above; never emit a duplicate IMG here.
                return PASS
            if _blit_consumed(g, img_ptr, x, y, sw, sh):
                return PASS
            vb = g._view_box(gfx)
            if has_fx:
                alpha_pct, _blend, fx_flip = g._fx_info(a[8])
                alpha = g._alpha255(alpha_pct)
                flip = bool(fx_flip)
                blend_fields = g._fx_blend_fields(a[8])
            else:
                alpha = 255
                flip = bool(s32(a[8]) & 4)
                blend_fields = {"blend": "source-over"}
            set_no, img_no = g._lookup_img_ptr(img_ptr)
            g._emit({
                "kind": "image", "formId": g.current_form_id(), "setNo": int(set_no),
                "imgNo": int(img_no),
                "x": int(x + vb[0]), "y": int(y + vb[1]), "w": int(sw), "h": int(sh),
                "srcRect": [int(sx), int(sy), int(sw), int(sh)],
                "alpha": int(alpha), **blend_fields, "flip": bool(flip),
                "align": 0,
                "clip": g.current_clip(),
            })
            return PASS

        def _on_blit_exit(g: "Pack6UiGuest") -> object:
            if g._blit_depth > 0:
                g._blit_depth -= 1
            return PASS

        for _blit_name, _has_fx, _exit_off in (
            # Single pop.w {r4-r8,sb,sl,fp,pc} epilogues verified by Capstone:
            # flBlitFx @0x2813dc + 0x62 = 0x28143e; flBlit @0x282b4c + 0x28 = 0x282b74.
            ("_ZN17cflOpenglGraphics8flBlitFxEiiP8cflImageiiiiP8tBLIT_FX", True, 0x62),
            ("_ZN17cflOpenglGraphics6flBlitEiiP8cflImageiiiij", False, 0x28),
        ):
            _blit_addr = addr_of(_blit_name)
            if _blit_addr is not None:
                def _make_blit(has_fx: bool):
                    def _hook(g: "Pack6UiGuest") -> object:
                        return _on_blit(g, has_fx)
                    return _hook

                self.hook_function(_blit_addr, _make_blit(_has_fx))
                self.hook_function(_blit_addr + _exit_off, _on_blit_exit)

        # DrawImgClip direct emission. Args @0x1817a4 (this ignored):
        # r1=setNo, r2=imgNo, r3=x, stack0=y, stack1=sx, stack2=sy,
        # stack3=sw, stack4=sh.
        clip_addr = addr_of("_ZN12GameUtilDraw11DrawImgClipEssssssssP8tBLIT_FX")
        if clip_addr is not None:
            def on_clip(g: "Pack6UiGuest") -> object:
                a = g.args(10)
                vb = g._view_box(g.graphics_ptr)
                fx = a[9] if len(a) > 9 else 0
                alpha_pct, _blend, fx_flip = g._fx_info(fx)
                g._emit({
                    "kind": "image", "formId": g.current_form_id(), "setNo": int(s16(a[1])),
                    "imgNo": int(s16(a[2])),
                    "x": int(s16(a[3]) + vb[0]), "y": int(s16(a[4]) + vb[1]),
                    "w": int(s16(a[7])), "h": int(s16(a[8])),
                    "srcRect": [int(s16(a[5])), int(s16(a[6])), int(s16(a[7])), int(s16(a[8]))],
                    "alpha": g._alpha255(alpha_pct), **g._fx_blend_fields(fx),
                    "flip": bool(fx_flip), "align": 0, "clip": g.current_clip(),
                })
                g.suppress_tokens.append({"kind": "blit", "img": None, "x": int(s16(a[3])), "y": int(s16(a[4])), "w": int(s16(a[7])), "h": int(s16(a[8]))})
                return PASS

            self.hook_function(clip_addr, on_clip)

        # LoadImgSet set-ptr mapping (entry push, epilogue r4 = set ptr).
        loadset_addr = addr_of("_ZN12GameUtilDraw10LoadImgSetEij")
        if loadset_addr is not None:
            def on_loadset(g: "Pack6UiGuest") -> object:
                g.pending_loadimgset.append(s16(g.args(2)[1]))
                return PASS

            def on_loadset_exit(g: "Pack6UiGuest") -> object:
                set_no = g.pending_loadimgset.pop() if g.pending_loadimgset else -1
                assert g.cpu is not None
                from unicorn.arm_const import UC_ARM_REG_R4
                set_ptr = g.cpu.reg_read(UC_ARM_REG_R4)
                if set_ptr and set_no >= 0:
                    g.set_ptr_to_no[set_ptr] = int(set_no)
                    g._image_set_cache[set_ptr] = int(set_no)
                return PASS

            self.hook_function(loadset_addr, on_loadset)
            self.hook_function(loadset_addr + 0x30, on_loadset_exit)  # pop epilogue @+0x30

        # DrawImageNumber.
        number_addr = addr_of("_ZN12GameUtilDraw15DrawImageNumberEP7tFL_BOXiiiiiiibh")
        if number_addr is not None:
            def on_number(g: "Pack6UiGuest") -> object:
                a = g.args(11)
                box = g._read_box(a[1]) or [0, 0, 0, 0]
                vb = g._view_box(g.graphics_ptr)
                box = [box[0] + vb[0], box[1] + vb[1], box[2], box[3]]
                g._emit({
                    "kind": "number", "formId": g.current_form_id(), "box": [int(v) for v in box],
                    "value": int(s32(a[2])), "setNo": int(s16(a[4])), "baseImg": int(s32(a[5])),
                    "digits": int(s32(a[3])), "align": int(s16(a[10])), "leadingZero": bool(a[9] & 0xFF),
                    "clip": g.current_clip(),
                })
                g._number_depth += 1
                return PASS

            def on_number_exit(g: "Pack6UiGuest") -> object:
                if g._number_depth > 0:
                    g._number_depth -= 1
                return PASS

            self.hook_function(number_addr, on_number)
            self.hook_function(number_addr + 0x128, on_number_exit)  # pop epilogue @+0x128  # epilogue pop @0x18199c

        # cflGraphics::flDrawText family. The box form is the core (the
        # iiii form at 0x1b1eac delegates to it with a stack box); the
        # font lives at gfx+0x98 (null -> the engine draws nothing, which
        # is why native font-slot init matters), its color word at +0x2c
        # and outline at +0x30 (flGetColor/flGetOutlineColor), both
        # 0xAABBGGRR. Caller boxes are in viewBox-local space; the
        # engine adds the viewBox (gfx+0x38) at glyph-draw time, so the
        # recorded box is shifted to 1280x768 screen space here. The
        # null-box fallback uses the clipBox (gfx+0x48), which is in
        # the same viewBox-local space, so it is shifted/clamped to
        # screen space by _screen_clip_box as well.
        def _font_style(g: "Pack6UiGuest", font: int) -> tuple[int, int, int]:
            color, outline, pct = 0, 0, 100
            if font:
                try:
                    color, outline = g.r32(font + 0x2C), g.r32(font + 0x30)
                    raw_pct = g.r16(font + 0x20)
                    if 0 < raw_pct <= 100:
                        pct = raw_pct
                except Exception:
                    pass
            aa = (color >> 24) & 0xFF
            alpha = round(aa * pct / 100) if aa else g._alpha255(pct)
            return color, outline, alpha

        text_addr = addr_of("_ZN11cflGraphics10flDrawTextEP7tFL_BOXPKcj")
        if text_addr is not None:
            def on_text(g: "Pack6UiGuest") -> object:
                this, box_ptr, text_ptr, align = g.args(4)
                text = g.cstr_text(text_ptr, 8192) if text_ptr else ""
                if not text:
                    return PASS
                # Consume a pending iiii-form token (see below); the box
                # form still emits exactly once for this call.
                for idx, tok in enumerate(g.suppress_tokens):
                    if tok.get("kind") == "text-ii" and tok.get("text") == text:
                        g.suppress_tokens.pop(idx)
                        break
                vb = g._view_box(this)
                if box_ptr:
                    box = g._read_box(box_ptr) or [0, 0, g.viewport[0], g.viewport[1]]
                    box = [box[0] + vb[0], box[1] + vb[1], box[2], box[3]]
                else:
                    box = g._screen_clip_box(this) or [0, 0, g.viewport[0], g.viewport[1]]
                try:
                    font = g.r32(this + 0x98)
                except Exception:
                    font = 0
                color, outline, alpha = _font_style(g, font)
                g._emit({
                    "kind": "text", "formId": g.current_form_id(), "text": text,
                    "box": [int(v) for v in box], "align": int(align), "fontSlot": int(g.font_slot),
                    "color": _argb_hex(color), "outlineColor": _argb_hex(outline),
                    "alpha": int(alpha), "clip": g.current_clip(),
                })
                # Return 0 (do not fall through into FreeType): the op is
                # already captured at this choke point, and the real
                # SmartCacheFont path blocks for minutes under emulation
                # (and faults when gfx+0x98 has no loaded face).
                return 0

            self.hook_function(text_addr, on_text)

        # cflGraphics::flDrawText(x, y, w, h, text, align): builds the
        # stack box and delegates to the box form above. Recorded so the
        # delegation is consumed exactly once (token) instead of counted
        # twice; the box-form hook emits the op.
        text2_addr = addr_of("_ZN11cflGraphics10flDrawTextEiiiiPKcj")
        if text2_addr is not None:
            def on_text2(g: "Pack6UiGuest") -> object:
                a = g.args(6)
                text = g.cstr_text(a[4], 8192) if len(a) > 4 and a[4] else ""
                if text:
                    g.suppress_tokens.append({"kind": "text-ii", "text": text})
                return PASS

            self.hook_function(text2_addr, on_text2)

        # cSmartCacheFont::flDrawText (direct calls; nested ones under
        # flDrawText are suppressed by the token above). Args:
        # r1/r2 are the caller's int params (kept as align/fontSlot
        # fallbacks), r3 = box*, stack0 = text*.
        smart_addr = addr_of("_ZN15cSmartCacheFont10flDrawTextEiiP7tFL_BOXPKc")
        if smart_addr is not None:
            def on_smart(g: "Pack6UiGuest") -> object:
                a = g.args(5)
                this, ai, bi, box_ptr, text_ptr = a[0], a[1], a[2], a[3], a[4]
                text = g.cstr_text(text_ptr, 8192) if text_ptr else ""
                for idx, tok in enumerate(g.suppress_tokens):
                    if tok.get("kind") == "text" and tok.get("text") == text:
                        g.suppress_tokens.pop(idx)
                        return 0
                if not text:
                    return 0
                gfx = g.graphics_ptr
                vb = g._view_box(gfx)
                if box_ptr:
                    box = g._read_box(box_ptr) or [0, 0, g.viewport[0], g.viewport[1]]
                    box = [box[0] + vb[0], box[1] + vb[1], box[2], box[3]]
                else:
                    box = g._screen_clip_box(gfx) or [0, 0, g.viewport[0], g.viewport[1]]
                color, outline, alpha = _font_style(g, this)
                g._emit({
                    "kind": "text", "formId": g.current_form_id(), "text": text,
                    "box": [int(v) for v in box], "align": int(ai), "fontSlot": int(g.font_slot),
                    "color": _argb_hex(color), "outlineColor": _argb_hex(outline),
                    "alpha": int(alpha), "clip": g.current_clip(),
                })
                return 0

            self.hook_function(smart_addr, on_smart)

        # flFillRect.
        fill_addr = addr_of("_ZN17cflOpenglGraphics10flFillRectEP7tFL_BOXjP8tBLIT_FX")
        if fill_addr is not None:
            def on_fill(g: "Pack6UiGuest") -> object:
                this, box_ptr, color, fx = g.args(4)
                for idx, tok in enumerate(g.suppress_tokens):
                    if tok.get("kind") == "rect" and (color & 0xFFFFFFFF) == tok.get("color"):
                        g.suppress_tokens.pop(idx)
                        return PASS
                if box_ptr:
                    box = g._read_box(box_ptr) or [0, 0, g.viewport[0], g.viewport[1]]
                    vb = g._view_box(this)
                    box = [box[0] + vb[0], box[1] + vb[1], box[2], box[3]]
                else:
                    box = g._screen_clip_box(this) or [0, 0, g.viewport[0], g.viewport[1]]
                alpha, _blend, _flip = g._fx_info(fx)
                g._emit({
                    "kind": "rect", "formId": g.current_form_id(),
                    "box": [int(v) for v in box], "color": _argb_hex(color),
                    "alpha": g._alpha255(alpha), **g._fx_blend_fields(fx),
                    "clip": g.current_clip(),
                })
                return PASS

            self.hook_function(fill_addr, on_fill)

        # FillAlphaRect/DrawAlphaRect ABI verified @0x1f49dc/@0x1f4b08:
        # (this, R, G, B, alphaPct, x, y, w, h) -- the colour word is
        # packed R | G<<8 | B<<16 | 0xff000000 (@0x1f4a8e), alphaPct is
        # the first stack argument fed to the FX builder, and the box
        # (x, y, w, h) is the remaining four stack arguments stored at
        # [sp]/[sp+4]/[sp+8]/[sp+12] (@0x1f4a88-0x1f4aa0).
        for _rect_sym in (
            "_ZN12GameUtilDraw13FillAlphaRectEiiiiiiii",
            "_ZN12GameUtilDraw13DrawAlphaRectEiiiiiiii",
        ):
            _rect_addr = addr_of(_rect_sym)
            if _rect_addr is None:
                continue

            def _on_alpha_rect(g: "Pack6UiGuest") -> object:
                a = g.args(9)
                r_ch, g_ch, b_ch, alpha_pct = a[1], a[2], a[3], a[4]
                color = (r_ch & 0xFF) | ((g_ch & 0xFF) << 8) | ((b_ch & 0xFF) << 16) | 0xFF000000
                vb = g._view_box(g.graphics_ptr)
                rx, ry, rw, rh = s32(a[5]), s32(a[6]), s32(a[7]), s32(a[8])
                if rx == -1 and ry == -1 and rw == -1 and rh == -1:
                    box = g._screen_clip_box(g.graphics_ptr) or [0, 0, int(g.viewport[0]), int(g.viewport[1])]
                else:
                    box = [int(rx + vb[0]), int(ry + vb[1]), int(rw), int(rh)]
                g._emit({
                    "kind": "rect", "formId": g.current_form_id(),
                    "box": box,
                    "color": _argb_hex(color), "alpha": g._alpha255(s32(alpha_pct)),
                    "blend": "source-over",
                    "clip": g.current_clip(),
                })
                g.suppress_tokens.append({"kind": "rect", "color": color})
                return PASS

            self.hook_function(_rect_addr, _on_alpha_rect)

        # flDrawFx (Photoshop-blend filled rects): ScreenFx layers such as
        # Flashback/Negative build a tBLIT_FX with AddParamPhotoshopBlend
        # (bit 0x8000, param at fx+0x1c) and call flDrawFx, which goes
        # directly to oes2DrawFx (never flFillRect). Record the rect at
        # entry from the genuine FX param node: mode byte @param+0x18,
        # alpha percent @param+0x19, ABGR colour word @param+0x10.
        fx_addr = addr_of("_ZN17cflOpenglGraphics8flDrawFxEP7tFL_BOXP8tBLIT_FX")
        if fx_addr is not None:
            def on_draw_fx(g: "Pack6UiGuest") -> object:
                gfx, box_ptr, fx = g.args(3)
                if not fx:
                    return PASS
                try:
                    flags = g.r32(fx + 4)
                    if not (flags & 0x8000):
                        return PASS
                    param = g.r32(fx + 0x1C)
                    ps_mode: int | None = None
                    alpha_pct = 100
                    rgba = 0xFFFFFFFF
                    if param:
                        ps_mode = int(g.r8(param + 0x18))
                        alpha_pct = int(g.r8(param + 0x19))
                        rgba = g.r32(param + 0x10)
                except Exception:
                    return PASS
                rgba_a = (rgba >> 24) & 0xFF
                eff_alpha = (rgba_a * alpha_pct + 50) // 100 if alpha_pct < 100 else rgba_a
                color = _argb_hex(rgba)
                if box_ptr:
                    box = g._read_box(box_ptr) or [0, 0, int(g.viewport[0]), int(g.viewport[1])]
                    vb = g._view_box(gfx)
                    box = [box[0] + vb[0], box[1] + vb[1], box[2], box[3]]
                else:
                    box = g._screen_clip_box(gfx) or [0, 0, int(g.viewport[0]), int(g.viewport[1])]
                g._emit({
                    "kind": "rect", "formId": g.current_form_id(),
                    "box": [int(v) for v in box], "color": color,
                    "alpha": int(eff_alpha), **g._blend_fields(flags, ps_mode),
                    "clip": g.current_clip(),
                })
                return PASS

            self.hook_function(fx_addr, on_draw_fx)

        # Host-accelerated LZMA for fnDecompress2.
        lzma_addr = addr_of("fnDecompress2")
        if lzma_addr is not None:
            def on_lzma(g: "Pack6UiGuest") -> int:
                return g._handle_fn_decompress2()

            self.hook_function(lzma_addr, on_lzma)

    def install_platform_stubs(self) -> None:
        """Host leaves whose real implementation reads Java-side state that
        the offline JNI fake cannot supply (version string, model strings).
        Each stub keeps the guest-side layout contract (buffer at this+0)
        and returns immediately; form/draw code around them stays genuine."""
        if self.has_sym("_ZN12GameUtilUtil16GetAppVersionStrEv"):
            def _version(g: "Pack6UiGuest") -> int:
                this = g.args(1)[0]
                if this:
                    try:
                        g.wb(this, b"1.0.0\x00")
                    except Exception:
                        pass
                return this

            self.hook_function("_ZN12GameUtilUtil16GetAppVersionStrEv", _version)

        # Fresh-profile leaves: an empty inventory is the correct offline
        # initial state and avoids null in-game-state reads in form ctors.
        if self.has_sym("_ZN4Item13GetItemAllCntEv"):
            self.hook_function("_ZN4Item13GetItemAllCntEv", lambda g: 0)
        # Tutorial sprite objects are only staged by the in-game event
        # loader; the index setter's observable effect is the stored index
        # (values match the JS GameSwitch tutorial lane).
        if self.has_sym("_ZN8Tutorial14SetTutorialIdxEs"):
            def _tuto_idx(g: "Pack6UiGuest") -> int:
                a = g.args(2)
                g.last_tutorial_idx = s16(a[1])
                return a[0]

            self.last_tutorial_idx = -1
            self.hook_function("_ZN8Tutorial14SetTutorialIdxEs", _tuto_idx)

        # Offline network leaf: StartNetwork otherwise drives the HTTP/JNI
        # stack and aborts the guest when no server answers. Returning
        # immediately leaves the caller (e.g. cGameMainMenuForm::CreateForm
        # -> NetCB registration via SetNetworkCB) on its offline path;
        # form construction/state setup around it stays genuine.
        if self.has_sym("_ZN15GameUtilNetwork12StartNetworkEiPvPFvS0_iiiE5int64S3_S3_S3_"):
            self.hook_function(
                "_ZN15GameUtilNetwork12StartNetworkEiPvPFvS0_iiiE5int64S3_S3_S3_",
                lambda g: 0,
            )
        if self.has_sym("_ZN15GameUtilNetwork18StartNoticeNetworkEPvPFvS0_iiiE"):
            self.hook_function(
                "_ZN15GameUtilNetwork18StartNoticeNetworkEPvPFvS0_iiiE",
                lambda g: 0,
            )

        # FreeType TTF loader (cflFreeTypeFont::LoadFontFile, the font-file
        # load inside cGameManager::LoadGameDataOnlyOne) and the font face
        # completions: both block for minutes under Thumb emulation and
        # are not needed to capture draw ops (EFont/flDrawText hooks below
        # record text at the choke points). Return 0 immediately.
        if self.has_sym("_ZN15cflFreeTypeFont12LoadFontFileEPP11FT_FaceRec_"):
            self.hook_function("_ZN15cflFreeTypeFont12LoadFontFileEPP11FT_FaceRec_", lambda g: 0)
        if self.has_sym("_ZN15cSmartCacheFont14flCompleteInitEv"):
            self.hook_function("_ZN15cSmartCacheFont14flCompleteInitEv", lambda g: 0)
        if self.has_sym("_ZN15cflFreeTypeFont14flCompleteInitEv"):
            self.hook_function("_ZN15cflFreeTypeFont14flCompleteInitEv", lambda g: 0)
        if self.has_sym("_ZN13cAndCacheFont14flCompleteInitEv"):
            self.hook_function("_ZN13cAndCacheFont14flCompleteInitEv", lambda g: 0)

        # EFont state tracking + text capture. Pack 6 UI forms draw text
        # through EFont (and cflUiLabelStr/Num on top of it), not through
        # cflGraphics::flDrawText directly. Setters only record host-side
        # state (the real ones need the FreeType face at gfx+0x98); draw
        # entrypoints emit the text op and return 0 so FreeType is never
        # entered and no double-emit happens.
        def _efont_state(g: "Pack6UiGuest", this: int) -> dict:
            # Per-instance mirror (see _init_host_state for the ARM32
            # layout proof). First touch seeds from the legacy globals so
            # the long-lived singleton keeps its boot-time state; setter
            # hooks then diverge per `this` only.
            st = g._efont_by_this.get(this) if this else None
            if st is None:
                st = {
                    "slot": int(g.efont_slot), "color": int(g.efont_color),
                    "outline": int(g.efont_outline), "alpha_pct": int(g.efont_alpha_pct),
                }
                if this:
                    g._efont_by_this[this] = st
            return st

        def _efont_emit(g: "Pack6UiGuest", this: int, x: int, y: int, w: int, align: int, text: str) -> int:
            if not text:
                return 0
            st = _efont_state(g, this)
            vb = g._view_box(g.graphics_ptr)
            line_h = 28 if st["slot"] == 0 else 24
            g._emit({
                "kind": "text", "formId": g.current_form_id(), "text": text,
                "box": [int(x + vb[0]), int(y + vb[1]), int(w), int(line_h)],
                "align": int(s8(align)), "fontSlot": int(st["slot"]),
                "color": _argb_hex(st["color"]), "outlineColor": _argb_hex(st["outline"]),
                "alpha": g._alpha255(st["alpha_pct"]), "clip": g.current_clip(),
            })
            return 0

        def _efont_tag_text(g: "Pack6UiGuest", tp: int) -> str:
            # Proven by disassembly: inside cflTagString*, the parsed
            # cflString subobject buffer is at r32(tp+0x28) (raw base
            # cflString buffer at r32(tp+0x0c)).
            cp = 0
            raw_fallback = False
            if tp:
                try:
                    cp = g.r32(tp + 0x28)
                    if not cp:
                        cp = g.r32(tp + 0x0C)
                        raw_fallback = bool(cp)
                except Exception:
                    cp = 0
            text = g.cstr_text(cp, 8192) if cp else ""
            if raw_fallback and text:
                # The raw buffer still carries inline colour tags
                # ("\x07" + one selector char, "\x0b" reset) that EFont
                # interprets while drawing but that are not part of the
                # visible glyphs; strip them so the recorded text is
                # the clean drawn string.
                out: list[str] = []
                i = 0
                while i < len(text):
                    ch = text[i]
                    if ch == "\x07":
                        i += 2
                        continue
                    if ch == "\x0b":
                        i += 1
                        continue
                    out.append(ch)
                    i += 1
                text = "".join(out)
            return text

        if self.has_sym("_ZN5EFont10SetCurFontEa"):
            def _cur_font(g: "Pack6UiGuest") -> int:
                a = g.args(2)
                slot = int(a[1] & 0xFF)
                g.font_slot = slot
                g.efont_slot = slot
                _efont_state(g, a[0])["slot"] = slot
                return 0

            self.hook_function("_ZN5EFont10SetCurFontEa", _cur_font)
        if self.has_sym("_ZN5EFont14SetFontInColorEjb"):
            def _font_color(g: "Pack6UiGuest") -> int:
                a = g.args(3)
                color = int(a[1] & 0xFFFFFFFF)
                g.efont_color = color
                st = _efont_state(g, a[0])
                st["color"] = color
                if a[2] & 0xFF:
                    # bool=true branch (@0x1e4954): face.flClearFx()
                    # (@0x275b68) resets the face alpha percent to 100
                    # (face+0x20/+0x1e/+0x1c) before flSetTextColor.
                    g.efont_alpha_pct = 100
                    st["alpha_pct"] = 100
                return 0

            self.hook_function("_ZN5EFont14SetFontInColorEjb", _font_color)
        if self.has_sym("_ZN5EFont15SetNOLFontColorEaj"):
            def _font_nol_color(g: "Pack6UiGuest") -> int:
                # ARM32 @0x1e4974: SetCurFont(this, slot) then tail-calls
                # SetFontInColor(this, color, true). The slot argument
                # therefore DOES select the current font (the old hook
                # dropped it); the bool=true in-color path also clears
                # face FX (alpha back to 100, see _font_color).
                a = g.args(3)
                slot = int(a[1] & 0xFF)
                outline = int(a[2] & 0xFFFFFFFF)
                g.font_slot = slot
                g.efont_slot = slot
                g.efont_outline = outline
                st = _efont_state(g, a[0])
                st["slot"] = slot
                st["outline"] = outline
                g.efont_alpha_pct = 100
                st["alpha_pct"] = 100
                return 0

            self.hook_function("_ZN5EFont15SetNOLFontColorEaj", _font_nol_color)
        if self.has_sym("_ZN5EFont15SetFontOutColorEj"):
            def _font_out_color(g: "Pack6UiGuest") -> int:
                a = g.args(2)
                outline = int(a[1] & 0xFFFFFFFF)
                g.efont_outline = outline
                _efont_state(g, a[0])["outline"] = outline
                return 0

            self.hook_function("_ZN5EFont15SetFontOutColorEj", _font_out_color)
        if self.has_sym("_ZN5EFont20SetCurFontInOutColorEajj"):
            def _font_in_out(g: "Pack6UiGuest") -> int:
                # ARM32 @0x1e49ac: SetCurFont(slot) + SetFontInColor(in,
                # false) + SetFontOutColor(out).
                a = g.args(4)
                slot = int(a[1] & 0xFF)
                g.font_slot = slot
                g.efont_slot = slot
                g.efont_color = int(a[2] & 0xFFFFFFFF)
                g.efont_outline = int(a[3] & 0xFFFFFFFF)
                st = _efont_state(g, a[0])
                st["slot"] = slot
                st["color"] = int(a[2] & 0xFFFFFFFF)
                st["outline"] = int(a[3] & 0xFFFFFFFF)
                return 0

            self.hook_function("_ZN5EFont20SetCurFontInOutColorEajj", _font_in_out)
        if self.has_sym("_ZN5EFont12SetFontAlphaEh"):
            def _font_alpha(g: "Pack6UiGuest") -> int:
                # ARM32 @0x1e49f8: face = [gfx+0x98]; if there is no face
                # the call is a no-op (this+8 and the face alpha stay
                # untouched). Otherwise pct clamps to 100, the flag
                # (pct != 100) is stored at this+8, and pct is forwarded
                # to the face (flSetFxParam_Alpha -> face+0x20). The
                # percent itself is never stored on the EFont object.
                a = g.args(2)
                pct = min(100, int(a[1] & 0xFF))
                face = 0
                if g.graphics_ptr:
                    try:
                        face = g.r32(g.graphics_ptr + 0x98)
                    except Exception:
                        face = 0
                if not face:
                    return 0
                g.efont_alpha_pct = pct
                _efont_state(g, a[0])["alpha_pct"] = pct
                if a[0]:
                    try:
                        g.w8(a[0] + 8, 1 if pct != 100 else 0)
                    except Exception:
                        pass
                return 0

            self.hook_function("_ZN5EFont12SetFontAlphaEh", _font_alpha)
        for _lh_sym in (
            "_ZN5EFont21GetTxtLineHeightPixelEP12cflTagStringi",
            "_ZN5EFont21GetTxtLineHeightPixelEPKci",
        ):
            if self.has_sym(_lh_sym):
                self.hook_function(
                    _lh_sym,
                    lambda g: 28 if _efont_state(g, g.args(1)[0])["slot"] == 0 else 24,
                )

        # Raw-cstring draws with (x, y, w, align) / (x, y) arguments.
        for _ds_sym in ("_ZN5EFont10DrawStringEiiiaPKc", "_ZN5EFont10DrawStringEiiiaPc"):
            if self.has_sym(_ds_sym):
                def _ds_w(g: "Pack6UiGuest") -> int:
                    a = g.args(6)
                    text = g.cstr_text(a[5], 8192) if a[5] else ""
                    return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), s32(a[3]), a[4], text)

                self.hook_function(_ds_sym, _ds_w)
        for _ds_sym in ("_ZN5EFont10DrawStringEiiPKc", "_ZN5EFont10DrawStringEiiPc"):
            if self.has_sym(_ds_sym):
                def _ds_xy(g: "Pack6UiGuest") -> int:
                    a = g.args(4)
                    text = g.cstr_text(a[3], 8192) if a[3] else ""
                    return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), 0, 0, text)

                self.hook_function(_ds_sym, _ds_xy)
        for _ds_sym in ("_ZN5EFont16DrawTypingStringEiiaPKc", "_ZN5EFont16DrawTypingStringEiiaPc"):
            if self.has_sym(_ds_sym):
                def _ds_typing(g: "Pack6UiGuest") -> int:
                    a = g.args(5)
                    text = g.cstr_text(a[4], 8192) if a[4] else ""
                    return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), 0, a[3], text)

                self.hook_function(_ds_sym, _ds_typing)
        # TagString draws: (x, y, w, align, tp) / (x, y, w, tp) / (x, y, tp)
        # / typing (x, y, align, tp).
        if self.has_sym("_ZN5EFont10DrawStringEiiiaP12cflTagString"):
            def _ds_tag_w(g: "Pack6UiGuest") -> int:
                a = g.args(6)
                return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), s32(a[3]), a[4], _efont_tag_text(g, a[5]))

            self.hook_function("_ZN5EFont10DrawStringEiiiaP12cflTagString", _ds_tag_w)
        if self.has_sym("_ZN5EFont10DrawStringEiiiP12cflTagString"):
            def _ds_tag_3(g: "Pack6UiGuest") -> int:
                a = g.args(5)
                return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), s32(a[3]), 0, _efont_tag_text(g, a[4]))

            self.hook_function("_ZN5EFont10DrawStringEiiiP12cflTagString", _ds_tag_3)
        if self.has_sym("_ZN5EFont10DrawStringEiiP12cflTagString"):
            def _ds_tag_2(g: "Pack6UiGuest") -> int:
                a = g.args(4)
                return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), 0, 0, _efont_tag_text(g, a[3]))

            self.hook_function("_ZN5EFont10DrawStringEiiP12cflTagString", _ds_tag_2)
        if self.has_sym("_ZN5EFont16DrawTypingStringEiiaP12cflTagString"):
            def _ds_tag_typing(g: "Pack6UiGuest") -> int:
                a = g.args(5)
                return _efont_emit(g, a[0], s32(a[1]), s32(a[2]), 0, a[3], _efont_tag_text(g, a[4]))

            self.hook_function("_ZN5EFont16DrawTypingStringEiiaP12cflTagString", _ds_tag_typing)

        for sym_name in (
            "_ZN14AndroidService8getModelEv",
            "_ZN14AndroidService15getManufacturerEv",
            "_ZN14AndroidService12getOSVersionEv",
            "_ZN14AndroidService7getIMEIEv",
            "_ZN14AndroidService7getIMSIEv",
            "_ZN14AndroidService6getMinEv",
        ):
            if self.has_sym(sym_name):
                self.hook_function(sym_name, lambda g: g._str_midas)

    def _handle_fn_decompress2(self) -> int:
        a = self.args(5)
        in_ptr, out_ptr, out_size, in_size, lo = a[0], a[1], a[2], a[3], a[4]
        if (lo & 0x7F) != 6:
            return -1 if out_size else 0
        if not in_ptr or not out_ptr or in_size < 13:
            return -1
        comp = self.rb(in_ptr, in_size)
        dict_size = struct.unpack_from("<I", comp, 5)[0] or 0x10000
        filt = [{"id": lzma.FILTER_LZMA1, "dict_size": dict_size, "lc": 0, "lp": 0, "pb": 0}]
        try:
            dec = lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=filt)
            out = dec.decompress(comp[13:], out_size if out_size else -1)
        except lzma.LZMAError:
            return -1
        if out:
            self.wb(out_ptr, out)
        return out_size if out_size else len(out)

    # ------------------------------------------------------------ JNI area
    def _jni_alloc(self, size: int) -> int:
        addr = self._jni_bump
        self._jni_bump += (max(4, size) + 7) & ~7
        return addr

    def _jni_new_string(self, text: str) -> int:
        ptr = self._jni_alloc(16)
        self.w32(ptr, 0)
        self.jni_strings[ptr] = text
        self.jni_objects[ptr] = ("java/lang/String", text)
        return ptr

    def _jni_new_class(self, name: str) -> int:
        if name in self._jni_class_cache:
            return self._jni_class_cache[name]
        ptr = self._jni_alloc(16)
        self.w32(ptr, 0)
        self.jni_classes[ptr] = name
        self._jni_class_cache[name] = ptr
        return ptr

    def _jni_new_object(self, class_name: str = "java/lang/Object", data: object = None) -> int:
        ptr = self._jni_alloc(16)
        self.w32(ptr, 0)
        self.jni_objects[ptr] = (class_name, data)
        return ptr

    def _jni_new_method(self, name: str, sig: str, is_static: bool) -> int:
        key = (name, sig, bool(is_static))
        # Method IDs are per (class,name,sig) in reality; the guest caches them
        # in per-class globals, so name+sig is a sufficient deterministic key
        # for the bridge classes this oracle drives.
        cache_key = (name, sig, bool(is_static))
        if cache_key in self._jni_method_cache and any(
            n == name and s == sig for (n, s, _st) in self.jni_methods.values()
        ):
            for mid, val in self.jni_methods.items():
                if val[0] == name and val[1] == sig:
                    return mid
        ptr = self._jni_alloc(16)
        self.w32(ptr, 0)
        self.jni_methods[ptr] = (name, sig, bool(is_static))
        self._jni_method_cache[cache_key] = ptr
        return ptr

    def _setup_jni_area(self) -> None:
        stub_base = JNI_AREA + 0x6000
        for i in range(_JNI_SLOTS):
            self.wb(stub_base + i * 16, b"\x70\x47" + b"\x00" * 14)  # thumb bx lr
        env_vtable = JNI_AREA + 0x5000
        for i in range(_JNI_SLOTS):
            self.w32(env_vtable + i * 4, (stub_base + i * 16) | 1)
        vm_vtable = JNI_AREA + 0x0000
        for i in range(8):
            self.w32(vm_vtable + i * 4, (stub_base + i * 16) | 1)
        self.w32(JNI_ENV_OBJ, env_vtable)
        vm_obj = JNI_AREA + 0x1000
        self.w32(vm_obj, vm_vtable)
        self._vm_obj = vm_obj
        # Static strings in the upper JNI scratch (deterministic addresses).
        s = JNI_AREA + 0x10000
        self._str_gl_version = s
        self.wb(s, b"OpenGL ES 2.0\x00")
        s += 0x100
        self._str_unicorn = s
        self.wb(s, b"Unicorn\x00")
        s += 0x100
        self._str_c = s
        self.wb(s, b"C\x00")
        s += 0x100
        self._str_utc = s
        self.wb(s, b"UTC\x00")
        s += 0x100
        self._str_midas = s
        self.wb(s, b"MIDAS\x00")
        self._fake_clazz = self._jni_new_class("com/ftt/gof2d/main/GofManager")
        self._fake_env_clazz = self._fake_clazz

    def _jni_string_value(self, ptr: int) -> str:
        if ptr in self.jni_strings:
            return self.jni_strings[ptr]
        obj = self.jni_objects.get(ptr)
        if obj is not None and isinstance(obj[1], str):
            return obj[1]
        # Guest may pass a raw char* in some helper paths.
        try:
            raw = self.cstr(ptr, 4096, bounded=True)
            text = _decode_guest_text(raw)
            if text and all(32 <= ord(c) < 127 or ord(c) >= 128 for c in text):
                return text
        except Exception:
            pass
        return ""

    def _on_jni_stub(self, uc, address: int, _size: int, _user) -> None:
        idx = (address - (JNI_AREA + 0x6000)) // 16
        offset = idx * 4
        a = self.args(6)
        try:
            self.host_count += 1
            value = self._dispatch_jni(offset, a)
            self.ret(value)
        except Exception as err:  # noqa: BLE001
            self.failure = f"jni offset=0x{offset:x}: {err!r}"
            print(self.failure, file=sys.stderr)
            uc.emu_stop()

    def _jni_return_for_sig(self, sig: str, name: str) -> int:
        ret_type = ""
        if sig and ")" in sig:
            ret_type = sig.split(")", 1)[1]
        if ret_type in ("Z", "B", "C", "S", "I"):
            return 0
        if ret_type == "J":
            assert self.cpu is not None
            self.cpu.reg_write(UC_ARM_REG_R1, 0)
            return 0
        if ret_type == "F":
            self._set_float_return(0.0)
            return self.cpu.reg_read(UC_ARM_REG_R0)  # type: ignore[union-attr]
        if ret_type == "D":
            self._set_double_return(0.0)
            return 0
        if ret_type == "V":
            return 0
        if ret_type == "Ljava/lang/String;":
            return self._jni_new_string("")
        if ret_type.startswith("[B"):
            ptr = self._jni_alloc(16)
            self.jni_byte_arrays[ptr] = bytearray()
            self.jni_objects[ptr] = ("[B", None)
            return ptr
        if ret_type.startswith("["):
            return self._jni_new_object(ret_type, None)
        if ret_type.startswith("L"):
            cls = ret_type[1:-1] if ret_type.endswith(";") else ret_type[1:]
            return self._jni_new_object(cls, None)
        # Unknown sig: object-shaped synthetic keeps null-checks happy.
        return self._jni_new_object("java/lang/Object", None)

    def _record_req(self, name: str, arg: int) -> None:
        """Record only observable game side-effects in frame reqs.

        Internal JNI queries (getDocumentsPath, asset/env lookups, font
        metrics, ...) are host plumbing, not game-visible effects, and
        must never leak into the trace reqs (they produced hundreds of
        bogus req_mismatch diffs against the web trace). Audio triggers
        and form open/close transitions are recorded in their canonical
        ["audio"|"form_open"|"form_close", arg] form.
        """
        # Genuine C++ leaves are now recorded at their ELF entry points
        # by install_event_hooks() (ui_sound/option_sound/bgm_play/
        # vib_play/form_open/form_close/screenfx_state with the exact
        # signed arguments). Recording the Java/JNI bridge again here
        # would double-count the same side effect under a legacy
        # ["audio", v] / ["form_open", v] shape, so JNI dispatch records
        # nothing observable.
        _ = (name, arg)
        return

    def _dispatch_jni(self, offset: int, a: list[int]) -> int:
        env = a[0]
        # JavaVM table (called on the VM object, offsets 0x10/0x14/0x18).
        if env == self._vm_obj or (JNI_AREA <= env < JNI_AREA + 0x2000):
            if offset in (0x10, 0x14, 0x18):
                if a[1]:
                    try:
                        self.w32(a[1], JNI_ENV_OBJ)
                    except Exception:
                        pass
                return 0
            return 0
        if offset == _JNI_GETJAVAVM:
            if a[1]:
                try:
                    self.w32(a[1], self._vm_obj)
                except Exception:
                    pass
            return 0
        if offset in (0x0C,):
            return 0x00010006  # JNI_VERSION_1_6
        if offset == _JNI_NEWGLOBALREF:
            return a[1]
        if offset in (_JNI_DELETEGLOBALREF, _JNI_DELETELOCALREF):
            return 0
        if offset in _JNI_EXCEPTION_GUESS:
            return 0
        if offset == _JNI_GETSTRINGUTFCHARS:
            text = self._jni_string_value(a[1])
            raw = text.encode("utf-8", "surrogateescape") + b"\x00"
            buf = self.alloc(len(raw))
            self.wb(buf, raw)
            if a[2]:
                try:
                    self.w32(a[2], 0)
                except Exception:
                    pass
            return buf
        if offset == _JNI_RELEASESTRINGUTFCHARS:
            return 0
        if offset == _JNI_GETSTRINGUTFLEN:
            return len(self._jni_string_value(a[1]).encode("utf-8", "surrogateescape"))
        if offset == _JNI_NEWSTRINGUTF:
            return self._jni_new_string(self.cstr_text(a[1]))
        if offset == _JNI_GETOBJECTCLASS:
            known = self.jni_objects.get(a[1])
            cls_name = known[0] if known else self.jni_classes.get(a[1], "java/lang/Object")
            return self._jni_new_class(cls_name)
        if offset == _JNI_CALL_OBJECT_V:
            mid = a[2]
            name, sig, _st = self.jni_methods.get(mid, ("", "", False))
            self._record_req(name, a[3] if len(a) > 3 else 0)
            return self._jni_return_for_sig(sig, name)
        # Registration-shaped calls: (env, clazz, name, sig) at r1..r3.
        name_txt = ""
        sig_txt = ""
        try:
            name_txt = self.cstr_text(a[2], 512) if a[2] else ""
            sig_txt = self.cstr_text(a[3], 512) if a[3] else ""
        except Exception:
            name_txt, sig_txt = "", ""
        looks_sig = sig_txt.startswith("(") and ")" in sig_txt
        looks_name = bool(name_txt) and all(32 <= ord(c) < 127 for c in name_txt) and len(name_txt) < 256
        # FindClass-shaped: (env, name) with a class-path string in r1.
        r1_txt = ""
        try:
            r1_txt = self.cstr_text(a[1], 512) if a[1] else ""
        except Exception:
            r1_txt = ""
        looks_class = bool(r1_txt) and ("/" in r1_txt or "." in r1_txt or r1_txt[0].isupper())
        if looks_name and looks_sig:
            is_static = offset >= 0x100
            return self._jni_new_method(name_txt, sig_txt, is_static)
        if looks_class and not looks_name:
            return self._jni_new_class(r1_txt)
        # Call*Method family: mid is normally in r2.
        mid = a[2] if len(a) > 2 else 0
        if mid in self.jni_methods:
            name, sig, _st = self.jni_methods[mid]
            self._record_req(name, a[3] if len(a) > 3 else 0)
            return self._jni_return_for_sig(sig, name)
        # NewByteArray / array-length shaped calls by tracked pointers.
        if a[1] in self.jni_byte_arrays:
            return len(self.jni_byte_arrays[a[1]])
        if offset in (0x2A0, 0x29C):
            text = self._jni_string_value(a[1])
            return len(text.encode("utf-8", "surrogateescape")) if offset == 0x2A0 else self._jni_new_string(text)
        # Generic object-shaped result (keeps guest null checks satisfied).
        return self._jni_new_object("java/lang/Object", None)

    # ------------------------------------------------------------ VFS files
    def _overlay_key(self, raw_name: str) -> str:
        return raw_name.replace("\\", "/").lstrip("/")

    def _open_file(self, raw_name: str, mode: str) -> int:
        key = self._overlay_key(raw_name)
        base = self._basename(raw_name)
        m = mode or "r"
        want_write = any(c in m for c in "wa+")
        append = "a" in m
        data: bytearray | None = None
        if key in self.overlay:
            data = bytearray(self.overlay[key])
        elif want_write and not m.startswith("r"):
            data = bytearray()
        else:
            raw = self.lookup_read_bytes(raw_name)
            if raw is None:
                if m.startswith("r") and "+" not in m:
                    return 0
                data = bytearray()
            else:
                data = bytearray(raw)
        if "w" in m and "r" not in m:
            data = bytearray()
        writable = want_write or key in self.overlay or "r+" in m or "w" in m or "a" in m
        fd = self.next_fd
        self.next_fd += 1
        entry = {
            "key": key, "base": base, "buf": data, "pos": len(data) if append else 0,
            "writable": writable, "mode": m, "fd": fd,
        }
        self.fds[fd] = entry
        file_ptr = self.alloc(0x80, zero=True)
        self.w32(file_ptr, fd)
        self.file_ptrs[file_ptr] = entry
        return file_ptr

    def _file_entry(self, file_ptr: int) -> dict | None:
        return self.file_ptrs.get(file_ptr)

    def _sync_overlay(self, entry: dict) -> None:
        if entry.get("writable"):
            self.overlay[entry["key"]] = bytearray(entry["buf"])
            # Also index by basename so later reads find it first.
            self.overlay[entry["base"]] = bytearray(entry["buf"])

    # ------------------------------------------------------------ printf
    def _varargs(self, start_reg: int) -> list[int]:
        assert self.cpu is not None
        regs = [self.cpu.reg_read(r) for r in REGS_ARG]
        sp = self.cpu.reg_read(UC_ARM_REG_SP)
        stack = []
        for i in range(24):
            try:
                stack.append(self.r32(sp + i * 4))
            except Exception:
                break
        return regs[start_reg:] + stack

    def _format_printf_words(self, fmt: str, words: list[int]) -> str:
        out: list[str] = []
        pos = 0
        wi = 0

        def take() -> int:
            nonlocal wi
            v = words[wi] if wi < len(words) else 0
            wi += 1
            return v & 0xFFFFFFFF

        # Float directives first (they consume double pairs).
        tokens = list(_PRINTF_RE.finditer(fmt))
        ffmts = list(_FFMT_RE.finditer(fmt))
        fmap = {m.start(): m for m in ffmts if m.group(4) in "feEgG"}
        for m in tokens:
            start = m.start()
            if start in fmap:
                fm = fmap[start]
                out.append(fmt[pos:fm.start()])
                pos = fm.end()
                lo = take()
                hi = take()
                # ll-style alignment for varargs doubles is handled by the
                # guest's va_list prologue in soft ABI; pairs are contiguous.
                val = _F64.unpack(struct.pack("<II", lo, hi))[0]
                spec = "%" + (fm.group(1) or "") + (fm.group(2) or "") + (("." + fm.group(3)) if fm.group(3) else "") + fm.group(4)
                try:
                    out.append(spec % val)
                except Exception:
                    out.append(str(val))
                continue
            out.append(fmt[pos:start])
            pos = m.end()
            flags, width, prec, length, conv = m.groups()
            if conv == "%":
                out.append("%")
                continue
            if length == "ll":
                wi = (wi + 1) & ~1
                lo = take()
                hi = take()
                val = lo | (hi << 32)
                if conv in "di" and val & (1 << 63):
                    val -= 1 << 64
            else:
                val = take()
                if conv in "di":
                    val = s32(val)
                elif conv == "c":
                    out.append(chr(val & 0xFF))
                    continue
                elif conv == "p":
                    out.append(f"0x{val:x}")
                    continue
                elif conv == "s":
                    txt = self.cstr_text(val)
                    if prec:
                        txt = txt[: int(prec)]
                    out.append(txt.rjust(int(width)) if width and "-" not in flags else txt.ljust(int(width)) if width else txt)
                    continue
            if conv in "diu":
                txt = str(val)
            elif conv == "x":
                txt = f"{val & 0xFFFFFFFF:x}"
            elif conv == "X":
                txt = f"{val & 0xFFFFFFFF:X}"
            else:
                txt = str(val)
            if width:
                w = int(width)
                if "-" in flags:
                    txt = txt.ljust(w)
                elif "0" in flags and conv != "s":
                    neg = txt.startswith("-")
                    txt = ("-" if neg else "") + txt.lstrip("-").rjust(w - (1 if neg else 0), "0")
                else:
                    txt = txt.rjust(w)
            out.append(txt)
        out.append(fmt[pos:])
        return "".join(out)

    def _handle_sscanf(self, src_text: str, fmt: str, words: list[int]) -> int:
        # Minimal %d/%i/%u/%x/%s/%c/%f scanner over the input string.
        count = 0
        si = 0
        wi = 0
        fi = 0
        s = src_text
        while fi < len(fmt):
            if fmt[fi] == "%" and fi + 1 < len(fmt):
                fi += 1
                if fmt[fi] == "%":
                    fi += 1
                    continue
                while fi < len(fmt) and fmt[fi] in "-+ 0123456789.*lh":
                    fi += 1
                if fi >= len(fmt):
                    break
                conv = fmt[fi]
                fi += 1
                while si < len(s) and s[si].isspace() and conv != "c":
                    si += 1
                dest = words[wi] if wi < len(words) else 0
                wi += 1
                if conv in "di":
                    m = re.compile(r"[+-]?\d+").match(s, si)
                    if not m:
                        break
                    if dest:
                        self.w32(dest, int(m.group(0)) & 0xFFFFFFFF)
                    si = m.end()
                    count += 1
                elif conv in "uxX":
                    m = re.compile(r"[+-]?0[xX][0-9a-fA-F]+|[+-]?\d+").match(s, si)
                    if not m:
                        break
                    tok = m.group(0)
                    val = int(tok, 16) if "x" in tok.lower() and "0x" in tok.lower() else int(tok, 10)
                    if dest:
                        self.w32(dest, val & 0xFFFFFFFF)
                    si = m.end()
                    count += 1
                elif conv == "s":
                    m = re.compile(r"\S+").match(s, si)
                    if not m:
                        break
                    if dest:
                        self.wb(dest, m.group(0).encode("utf-8", "surrogateescape") + b"\x00")
                    si = m.end()
                    count += 1
                elif conv == "c":
                    if si >= len(s):
                        break
                    if dest:
                        self.w8(dest, ord(s[si]))
                    si += 1
                    count += 1
                elif conv in "feEgG":
                    m = re.compile(r"[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?").match(s, si)
                    if not m:
                        break
                    if dest:
                        self.wb(dest, _F32.pack(float(m.group(0))))
                    si = m.end()
                    count += 1
                continue
            if fmt[fi].isspace():
                while si < len(s) and s[si].isspace():
                    si += 1
            elif si < len(s) and s[si] == fmt[fi]:
                si += 1
            fi += 1
        return count

    # ------------------------------------------------------------ imports
    def _on_import(self, cpu, address: int, _size: int, _user) -> None:
        name = self.imports.get(address)
        if name is None:
            return
        a = self.args(6)
        try:
            self.host_count += 1
            value = self._dispatch_import(name, a)
            if value is not PASS:
                cpu.reg_write(UC_ARM_REG_R0, int(value) & 0xFFFFFFFF)
        except Exception as err:  # noqa: BLE001
            lr_now = cpu.reg_read(UC_ARM_REG_LR)
            self.failure = (
                f"import {name}: {err!r} args={[hex(v) for v in a[:4]]} "
                f"lr=0x{lr_now:x} ({self.where(lr_now)})"
            )
            print(self.failure, file=sys.stderr)
            cpu.emu_stop()

    def _dispatch_import(self, name: str, a: list[int]) -> int | object:
        r0, r1, r2, r3 = a[0], a[1], a[2], a[3]
        # GLES2 (O(1) stubs).
        if name.startswith("gl"):
            return self._dispatch_gl(name, a)
        if name in ("malloc", "_Znwj", "_Znaj"):
            return self.alloc(r0)
        if name == "calloc":
            total = r0 * r1
            return self.alloc(total, zero=True) if total <= HEAP_SIZE else 0
        if name in ("free", "_ZdlPv", "_ZdaPv"):
            self.allocator.deallocate(r0)
            return 0
        if name == "realloc":
            if r0 == 0:
                return self.alloc(r1)
            old_size = 0
            try:
                old_size = self.allocator.snapshot()["live"].get(r0, (0, 0))[0]  # type: ignore[attr-defined]
            except Exception:
                old_size = 0
            new_ptr = self.alloc(r1)
            if old_size and new_ptr:
                n = min(old_size, r1)
                if n:
                    self.wb(new_ptr, self.rb(r0, n))
            self.allocator.deallocate(r0)
            return new_ptr
        if name in ("memcpy", "__aeabi_memcpy", "__aeabi_memcpy4", "__aeabi_memcpy8", "memmove", "__aeabi_memmove"):
            if r2 > 0x4000000:
                raise ValueError(f"unbounded {name} size=0x{r2:x}")
            if r2:
                self.wb(r0, self.rb(r1, r2))
            return r0
        if name in ("memset", "__aeabi_memset"):
            if r2 > 0x4000000:
                raise ValueError(f"unbounded memset size=0x{r2:x}")
            if r2:
                self.wb(r0, bytes([r1 & 0xFF]) * r2)
            return r0
        if name == "memcmp":
            left, right = self.rb(r0, r2), self.rb(r1, r2)
            return (left > right) - (left < right)
        if name == "memchr":
            data = self.rb(r0, r2)
            idx = data.find(bytes([r1 & 0xFF]))
            return r0 + idx if idx != -1 else 0
        if name == "strlen":
            return len(self.cstr(r0, 0x1000000, bounded=True))
        if name == "strcpy":
            self.wb(r0, self.cstr(r1, 0x1000000, bounded=True) + b"\x00")
            return r0
        if name == "strncpy":
            data = self.cstr(r1, r2, bounded=True)
            if r2:
                self.wb(r0, data + bytes(r2 - len(data)))
            return r0
        if name == "strcat":
            dlen = len(self.cstr(r0, 0x1000000, bounded=True))
            self.wb(r0 + dlen, self.cstr(r1, 0x1000000, bounded=True) + b"\x00")
            return r0
        if name == "strcmp":
            left, right = self.cstr(r0, 0x100000, bounded=True), self.cstr(r1, 0x100000, bounded=True)
            return (left > right) - (left < right)
        if name == "strncmp":
            left = self.cstr(r0, r2, bounded=True)
            right = self.cstr(r1, r2, bounded=True)
            if left == right:
                return 0
            return -1 if left < right else 1
        if name == "strchr":
            data = self.cstr(r0, 0x100000, bounded=True)
            idx = data.find(bytes([r1 & 0xFF]))
            return r0 + idx if idx != -1 else 0
        if name == "strrchr":
            data = self.cstr(r0, 0x100000, bounded=True)
            idx = data.rfind(bytes([r1 & 0xFF]))
            return r0 + idx if idx != -1 else 0
        if name == "strstr":
            hay = self.cstr(r0, 0x100000, bounded=True)
            needle = self.cstr(r1, 0x100000, bounded=True)
            idx = hay.find(needle)
            return r0 + idx if idx != -1 else 0
        if name == "strspn":
            hay = self.cstr_text(r0, 0x100000)
            chars = self.cstr_text(r1, 0x100000)
            n = 0
            while n < len(hay) and hay[n] in chars:
                n += 1
            return n
        if name == "strdup":
            data = self.cstr(r0, 0x100000, bounded=True) + b"\x00"
            ptr = self.alloc(len(data))
            self.wb(ptr, data)
            return ptr
        if name in ("atoi", "atol"):
            txt = self.cstr_text(r0, 4096).strip()
            m = re.match(r"^[+-]?\d+", txt)
            return int(m.group(0)) if m else 0
        if name == "strtod":
            txt = self.cstr_text(r0, 4096).strip()
            m = re.match(r"^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?", txt)
            val = float(m.group(0)) if m else 0.0
            if r1:
                self.w32(r1, r0 + (m.end() if m else 0))
            self._set_double_return(val)
            return PASS
        if name in ("sprintf", "vsprintf"):
            fmt = self.cstr_text(r1)
            rendered = self._format_printf_words(fmt, self._varargs(2))
            enc = rendered.encode("utf-8", "surrogateescape")
            self.wb(r0, enc + b"\x00")
            return len(enc)
        if name == "vsnprintf":
            fmt = self.cstr_text(r2)
            rendered = self._format_printf_words(fmt, self._varargs(3))
            enc = rendered.encode("utf-8", "surrogateescape")
            if r1:
                self.wb(r0, enc[: max(0, r1 - 1)] + b"\x00")
            return len(enc)
        if name == "snprintf":
            fmt = self.cstr_text(r1)
            rendered = self._format_printf_words(fmt, self._varargs(2))
            enc = rendered.encode("utf-8", "surrogateescape")
            if r0:
                self.wb(r0, enc[: max(0, r2 - 1)] + b"\x00")
            return len(enc)
        if name == "sscanf":
            src = self.cstr_text(r0)
            fmt = self.cstr_text(r1)
            return self._handle_sscanf(src, fmt, self._varargs(2))
        if name == "__aeabi_idiv":
            q, _r = _c_div_trunc(s32(r0), s32(r1))
            return q & 0xFFFFFFFF
        if name == "__aeabi_idivmod":
            q, rem = _c_div_trunc(s32(r0), s32(r1))
            assert self.cpu is not None
            self.cpu.reg_write(UC_ARM_REG_R1, rem & 0xFFFFFFFF)
            return q & 0xFFFFFFFF
        if name == "__aeabi_uidiv":
            return (r0 // r1) if r1 else 0
        if name == "__aeabi_uidivmod":
            q, rem = divmod(r0, r1) if r1 else (0, 0)
            assert self.cpu is not None
            self.cpu.reg_write(UC_ARM_REG_R1, rem)
            return q
        if name in ("__aeabi_ldivmod", "__aeabi_ldiv0"):
            q, rem = _c_div_trunc(s32(r0), s32(r1))
            assert self.cpu is not None
            self.cpu.reg_write(UC_ARM_REG_R1, rem & 0xFFFFFFFF)
            return q & 0xFFFFFFFF
        if name == "__errno":
            if not self.errno_addr:
                self.errno_addr = self.alloc(4, zero=True)
            return self.errno_addr
        if name in ("__cxa_atexit", "__cxa_finalize", "__cxa_guard_acquire", "__cxa_guard_release"):
            if name == "__cxa_guard_acquire":
                guard = self.r32(r0) & 1
                if not guard:
                    self.w32(r0, 1)
                return 0 if guard else 1
            return 0
        if name == "__stack_chk_fail":
            raise RuntimeError("guest __stack_chk_fail")
        if name == "__isinf":
            val = self._double_arg0()
            return 1 if math.isinf(val) else 0
        if name in ("ceil", "ceilf"):
            val = self._double_arg0() if name == "ceil" else self._float_arg0()
            result = float(math.ceil(val))
            if name == "ceilf":
                self._set_float_return(result)
            else:
                self._set_double_return(result)
            return PASS
        if name in ("floorf",):
            self._set_float_return(float(math.floor(self._float_arg0())))
            return PASS
        if name == "sqrt":
            self._set_double_return(math.sqrt(max(0.0, self._double_arg0())))
            return PASS
        if name in ("sin", "cos", "tan"):
            fn = {"sin": math.sin, "cos": math.cos, "tan": math.tan}[name]
            self._set_double_return(fn(self._double_arg0()))
            return PASS
        if name in ("sinf", "cosf", "tanf", "acosf", "atanf", "logf"):
            fn = {
                "sinf": math.sin, "cosf": math.cos, "tanf": math.tan,
                "acosf": lambda v: math.acos(max(-1.0, min(1.0, v))),
                "atanf": math.atan, "logf": lambda v: math.log(v) if v > 0 else float("-inf"),
            }[name]
            self._set_float_return(fn(self._float_arg0()))
            return PASS
        if name in ("wcslen",):
            n = 0
            while self.r16(r0 + n * 2):
                n += 1
            return n
        if name in ("wmemcpy", "wmemmove"):
            if r2:
                self.wb(r0, self.rb(r1, r2 * 2))
            return r0
        if name == "wmemset":
            if r2:
                self.wb(r0, struct.pack("<H", r1 & 0xFFFF) * r2)
            return r0
        if name == "wmemcmp":
            return (self.rb(r0, r2 * 2) > self.rb(r1, r2 * 2)) - (self.rb(r0, r2 * 2) < self.rb(r1, r2 * 2))
        if name == "wmemchr":
            needle = struct.pack("<H", r1 & 0xFFFF)
            data = self.rb(r0, r2 * 2)
            idx = data.find(needle)
            return r0 + idx if idx != -1 else 0
        if name in ("mbrtowc",):
            text = self.cstr_text(r1, 64) if r1 else ""
            if r0 and text:
                self.w32(r0, ord(text[0]))
            return 1 if text else 0
        if name in ("wcrtomb",):
            if r1:
                ch = chr(self.r32(r1))
                self.wb(r0, ch.encode("utf-8", "replace"))
            return 1
        if name in ("btowc",):
            return r0 & 0xFF
        if name in ("wctob",):
            return r0 & 0xFF if r0 < 256 else -1
        if name in ("towlower", "towupper"):
            ch = chr(r0 & 0xFFFF) if r0 else ""
            return ord(ch.lower() if name == "towlower" else ch.upper()) if ch else r0
        if name in ("iswctype", "wctype"):
            return 0
        if name in ("strcoll", "wcscoll"):
            return 0
        if name in ("strxfrm", "wcsxfrm"):
            return 0
        if name == "setlocale":
            return self._str_c
        if name == "strerror":
            return self._str_c
        if name == "sysconf":
            return 4096 if r0 in (30, 31) else 1
        if name == "raise":
            raise RuntimeError(f"guest raise({r0})")
        if name == "abort":
            raise RuntimeError("guest abort()")
        if name == "qsort":
            return self._handle_qsort(a)
        if name == "setjmp":
            return self._handle_setjmp(r0)
        if name == "longjmp":
            return self._handle_longjmp(r0, r1)
        if name == "__gnu_Unwind_Find_exidx":
            return 0
        if name == "syscall":
            return -1
        # ---- stdio / VFS ----
        if name == "fopen":
            return self._handle_stdio_dispatch(name, a)
        if name in ("fread", "fwrite", "fseek", "ftell", "fclose", "fputs", "fputc",
                    "fflush", "fgets", "getc", "fgetc", "ungetc", "fscanf", "freopen"):
            return self._handle_stdio_dispatch(name, a)
        if name in ("puts", "printf"):
            return self._handle_stdio_dispatch(name, a)
        if name in ("remove", "rename"):
            return self._handle_stdio_dispatch(name, a)
        if name == "fcntl":
            return 0
        if name == "close":
            self.fds.pop(r0, None)
            for ptr, entry in list(self.file_ptrs.items()):
                # entry keyed by fd value stored at file_ptr
                try:
                    if self.r32(ptr) == r0:
                        self._sync_overlay(entry)
                except Exception:
                    pass
            return 0
        if name == "write":
            if r0 in (1, 2):
                self.stderr_log.append(_decode_guest_text(self.rb(r1, r2) if r2 else b""))
                return r2
            return r2
        if name == "pipe":
            fd1, fd2 = self.next_fd, self.next_fd + 1
            self.next_fd += 2
            if r0:
                self.w32(r0, fd1)
                self.w32(r0 + 4, fd2)
            return 0
        # ---- deterministic time ----
        if name == "gettimeofday":
            sec = FIXED_EPOCH + self.tick_ms // 1000
            usec = (self.tick_ms % 1000) * 1000
            if r0:
                self.w32(r0, sec & 0xFFFFFFFF)
                self.w32(r0 + 4, usec)
            if r1:
                self.zero_region(r1, 8)
            return 0
        if name == "time":
            sec = FIXED_EPOCH + self.tick_ms // 1000
            if r0:
                self.w32(r0, sec & 0xFFFFFFFF)
            return sec & 0xFFFFFFFF
        if name in ("localtime", "gmtime_r", "localtime_r"):
            return self._handle_localtime(r0, r1)
        if name == "strftime":
            return self._handle_strftime(a)
        if name in ("usleep",):
            self.tick_ms += max(0, r0) // 1000
            return 0
        if name in ("nanosleep", "sched_yield"):
            if name == "nanosleep" and r0:
                try:
                    self.tick_ms += self.r32(r0) * 1000 + self.r32(r0 + 4) // 1000000
                except Exception:
                    pass
            return 0
        # ---- pthread (single-threaded deterministic) ----
        if name.startswith("pthread_"):
            return self._handle_pthread(name, a)
        # ---- sockets / epoll (offline: fail fast) ----
        if name == "socket":
            fd = self.next_fd
            self.next_fd += 1
            self.socket_fds.add(fd)
            return fd
        if name == "epoll_create":
            return 3
        if name == "getaddrinfo":
            if len(a) > 3 and a[3]:
                self.w32(a[3], 0)
            return -1
        if name in ("ioctl", "connect", "sendmsg", "recvmsg", "setsockopt", "getsockopt", "epoll_ctl", "freeaddrinfo"):
            if name == "getsockopt" and len(a) > 4 and a[4]:
                try:
                    self.w32(a[4], 0)
                except Exception:
                    pass
            return -1 if name != "freeaddrinfo" else 0
        if name == "epoll_wait":
            return -1
        # ---- Pack 6 imports: zlib (real inflate/deflate/crc32) ----
        if name == "crc32":
            crc = r0
            if r1 and r2:
                crc = zlib.crc32(self.rb(r1, r2), crc) & 0xFFFFFFFF
            return crc
        if name in ("compress", "compress2"):
            if not r0 or not r1 or not r2:
                return -2
            src = self.rb(r2, r3) if r3 else b""
            out = zlib.compress(src, 6)
            dest_len_ptr = r1
            cap = r0 if name != "compress2" else a[4]
            if len(out) > cap:
                return -5
            self.wb(r0 if name == "compress2" else r0, out)
            self.w32(dest_len_ptr, len(out))
            return 0
        if name == "uncompress":
            if not r0 or not r1 or not r2 or not r3:
                return -2
            cap_ptr = r1
            cap = self.r32(cap_ptr)
            src = self.rb(r2, r3)
            try:
                out = zlib.decompress(src)
            except zlib.error:
                try:
                    out = zlib.decompress(src, -zlib.MAX_WBITS)
                except zlib.error:
                    return -3
            if len(out) > cap:
                return -5
            self.wb(r0, out)
            self.w32(cap_ptr, len(out))
            return 0
        if name in ("inflateInit_", "inflateInit2_", "deflateInit_", "deflateInit2_"):
            streams = getattr(self, "_zlib_streams", None)
            if streams is None:
                streams = {}
                self._zlib_streams = streams
            stream_ptr = r0
            streams[stream_ptr] = {
                "mode": "inflate" if name.startswith("inflate") else "deflate",
                "decomp": None, "comp": None, "done": False,
            }
            if stream_ptr:
                self.w32(stream_ptr + 24, 0)  # msg = NULL
            return 0
        if name in ("inflate", "deflate"):
            return self._handle_zstream(name, a)
        if name in ("inflateEnd", "deflateEnd", "inflateReset", "deflateReset", "inflateSync"):
            streams = getattr(self, "_zlib_streams", {})
            streams.pop(r0, None)
            return 0
        if name == "deflateBound":
            return r2 + (r2 // 100) + 64 if r2 else 64
        # ---- Pack 6 imports: math (double/float intrinsics) ----
        if name in ("acos", "asin", "atan", "cosh", "sinh", "tanh", "exp", "log", "log10"):
            fn = {
                "acos": lambda v: math.acos(max(-1.0, min(1.0, v))),
                "asin": lambda v: math.asin(max(-1.0, min(1.0, v))),
                "atan": math.atan, "cosh": math.cosh, "sinh": math.sinh,
                "tanh": math.tanh, "exp": math.exp,
                "log": lambda v: math.log(v) if v > 0 else float("-inf"),
                "log10": lambda v: math.log10(v) if v > 0 else float("-inf"),
            }[name]
            self._set_double_return(fn(self._double_arg0()))
            return PASS
        if name in ("atan2", "pow", "fmod", "hypot"):
            aa = self.args(4)
            y = _F64.unpack(struct.pack("<II", aa[0], aa[1]))[0]
            x = _F64.unpack(struct.pack("<II", aa[2], aa[3]))[0]
            fn = {"atan2": math.atan2, "pow": math.pow, "fmod": math.fmod, "hypot": math.hypot}[name]
            try:
                result = fn(y, x)
            except (ValueError, OverflowError):
                result = float("nan")
            self._set_double_return(result)
            return PASS
        if name in ("fabs", "floor", "trunc", "rint", "round"):
            v = self._double_arg0()
            fn = {"fabs": abs, "floor": lambda z: float(math.floor(z)),
                  "trunc": lambda z: float(math.trunc(z)),
                  "rint": lambda z: float(round(z)), "round": lambda z: float(math.floor(z + 0.5))}[name]
            self._set_double_return(fn(v))
            return PASS
        if name in ("acosf", "asinf", "atanf", "atan2f", "coshf", "sinhf", "tanhf",
                    "expf", "exp2f", "logf", "log10f", "fabsf", "floorf", "ceilf",
                    "truncf", "rintf", "roundf", "powf", "fmodf", "sqrtf", "__isinff"):
            if name == "__isinff":
                return 1 if math.isinf(self._float_arg0()) else 0
            if name in ("atan2f", "powf", "fmodf"):
                aa = self.args(2)
                y = _F32.unpack(_U32.pack(aa[0]))[0]
                x = _F32.unpack(_U32.pack(aa[1]))[0]
                fn = {"atan2f": math.atan2, "powf": math.pow, "fmodf": math.fmod}[name]
                try:
                    result = fn(y, x)
                except (ValueError, OverflowError):
                    result = float("nan")
                self._set_float_return(result)
                return PASS
            v = self._float_arg0()
            fnmap = {
                "acosf": lambda z: math.acos(max(-1.0, min(1.0, z))),
                "asinf": lambda z: math.asin(max(-1.0, min(1.0, z))),
                "atanf": math.atan, "coshf": math.cosh, "sinhf": math.sinh,
                "tanhf": math.tanh, "expf": math.exp, "exp2f": lambda z: 2.0 ** z,
                "logf": lambda z: math.log(z) if z > 0 else float("-inf"),
                "log10f": lambda z: math.log10(z) if z > 0 else float("-inf"),
                "fabsf": abs, "floorf": lambda z: float(math.floor(z)),
                "ceilf": lambda z: float(math.ceil(z)),
                "truncf": lambda z: float(math.trunc(z)),
                "rintf": lambda z: float(round(z)),
                "roundf": lambda z: float(math.floor(z + 0.5)),
                "sqrtf": lambda z: math.sqrt(max(0.0, z)),
            }
            self._set_float_return(fnmap[name](v))
            return PASS
        if name in ("lrint", "llrint", "lrintf", "llrintf"):
            if name.endswith("f"):
                val = self._float_arg0()
            else:
                val = self._double_arg0()
            iv = int(round(val)) & 0xFFFFFFFF
            if name.startswith("ll"):
                assert self.cpu is not None
                self.cpu.reg_write(UC_ARM_REG_R1, (iv >> 31) & 1 if iv & 0x80000000 else 0)
            return iv
        if name == "ldexp":
            aa = self.args(3)
            v = _F64.unpack(struct.pack("<II", aa[0], aa[1]))[0]
            self._set_double_return(math.ldexp(v, s32(aa[2])))
            return PASS
        if name == "modf":
            v = self._double_arg0()
            frac, whole = math.modf(v)
            if r2:
                self.wb(r2, _F64.pack(whole))
            self._set_double_return(frac)
            return PASS
        if name == "frexp":
            v = self._double_arg0()
            mant, expo = math.frexp(v)
            if r2:
                self.w32(r2, expo)
            self._set_double_return(mant)
            return PASS
        # ---- Pack 6 imports: integer parsing / strings / misc libc ----
        if name in ("strtol", "strtoul", "strtoll", "strtoull"):
            txt = self.cstr_text(r0, 4096).strip()
            m = re.match(r"^[+-]?(?:0[xX][0-9a-fA-F]+|\d+)", txt)
            val = 0
            consumed = 0
            if m:
                tok = m.group(0)
                neg = tok.startswith("-")
                body = tok.lstrip("+-")
                val = int(body, 16) if body.lower().startswith("0x") else int(body, 10)
                if neg:
                    val = -val
                consumed = m.end()
            if r1:
                self.w32(r1, r0 + consumed)
            if name in ("strtoll", "strtoull"):
                assert self.cpu is not None
                self.cpu.reg_write(UC_ARM_REG_R1, (val >> 32) & 0xFFFFFFFF)
            return val & 0xFFFFFFFF
        if name == "atoll":
            txt = self.cstr_text(r0, 4096).strip()
            m = re.match(r"^[+-]?\d+", txt)
            val = int(m.group(0)) if m else 0
            assert self.cpu is not None
            self.cpu.reg_write(UC_ARM_REG_R1, (val >> 32) & 0xFFFFFFFF)
            return val & 0xFFFFFFFF
        if name == "strcspn":
            hay = self.cstr_text(r0, 0x100000)
            chars = self.cstr_text(r1, 0x100000)
            n = 0
            while n < len(hay) and hay[n] not in chars:
                n += 1
            return n
        if name == "strpbrk":
            hay = self.cstr(r0, 0x100000, bounded=True)
            chars = self.cstr(r1, 0x100000, bounded=True)
            for i, b in enumerate(hay):
                if bytes([b]) in chars:
                    return r0 + i
            return 0
        if name == "strncat":
            dlen = len(self.cstr(r0, 0x1000000, bounded=True))
            data = self.cstr(r1, r2, bounded=True)
            self.wb(r0 + dlen, data + b"\x00")
            return r0
        if name in ("srand48", "srand"):
            self.rng_state = (r0 & 0x7FFFFFFF) or 1
            return 0
        if name in ("lrand48", "rand"):
            self.rng_state = (self.rng_state * 1103515245 + 12345) & 0x7FFFFFFF
            return self.rng_state
        if name == "clock":
            return (self.tick_ms * 1000) & 0xFFFFFFFF
        if name == "difftime":
            aa = self.args(4)
            t1 = _F64.unpack(struct.pack("<II", aa[0], aa[1]))[0]
            t0 = _F64.unpack(struct.pack("<II", aa[2], aa[3]))[0]
            self._set_double_return(t1 - t0)
            return PASS
        if name == "mktime":
            return FIXED_EPOCH + self.tick_ms // 1000
        if name == "isatty":
            return 0
        if name == "strerror_r":
            msg = b"Unknown error\x00"
            if r1 and r2:
                self.wb(r1, msg[:r2])
            return r1
        if name == "gethostname":
            if r0 and r1:
                self.wb(r0, b"localhost\x00"[:r1])
            return 0
        if name == "system":
            return -1
        if name == "exit":
            raise RuntimeError(f"guest exit({s32(r0)})")
        if name == "__assert2":
            raise RuntimeError(f"guest __assert2: {self.cstr_text(r2, 256) if r2 else ''}")
        if name == "__android_log_print":
            return 0
        if name in ("__srget", "__swbuf"):
            return 0 if name == "__swbuf" else -1
        if name == "bsearch":
            return self._handle_bsearch(a)
        # ---- Pack 6 imports: POSIX IO / mmap / sockets (offline) ----
        if name == "open":
            raw = self.cstr_text(r0) if r0 else ""
            flags = r1
            mode = "r+" if (flags & 2) == 2 else ("w+" if (flags & 0x240) else ("w" if (flags & 0x1) else "r"))
            if flags & 0x200:
                mode = "a" + mode[1:]
            text_mode = self.alloc(4)
            self.wb(text_mode, mode.encode("ascii") + b"\x00")
            fptr = self._handle_stdio_dispatch("fopen", [r0, text_mode, 0, 0])
            if not fptr:
                return -1
            entry = self._file_entry(fptr)
            return entry["fd"] if entry is not None and "fd" in entry else -1
        if name == "read":
            entry = self.fds.get(r0)
            if entry is None:
                return -1
            chunk = bytes(entry["buf"][entry["pos"]: entry["pos"] + r2])
            if chunk:
                self.wb(r1, chunk)
            entry["pos"] += len(chunk)
            return len(chunk)
        if name == "lseek":
            entry = self.fds.get(r0)
            if entry is None:
                # maybe a FILE* was passed; resolve through file_ptrs
                entry = self._file_entry(r0)
            if entry is None:
                return -1
            off = s32(r1) | (s32(r2) << 32)
            whence = r3
            if whence == 0:
                entry["pos"] = max(0, off)
            elif whence == 1:
                entry["pos"] = max(0, entry["pos"] + off)
            else:
                entry["pos"] = max(0, len(entry["buf"]) + off)
            return entry["pos"] & 0xFFFFFFFF
        if name in ("mmap",):
            size = r2
            return self.alloc(size) if 0 < size <= HEAP_SIZE else 0
        if name in ("munmap", "memalign", "valloc", "aligned_alloc"):
            if name == "munmap":
                return 0
            size = a[1] if len(a) > 1 else r0
            size2 = a[2] if len(a) > 2 else r1
            need = size2 if name != "memalign" else size
            total = need if need else size2
            return self.alloc(total) if total else self.alloc(r0)
        if name in ("fflush", "setvbuf"):
            return 0
        if name in ("getc", "getchar", "fgetc"):
            entry = self._file_entry(r0) if name != "getchar" else None
            if entry is None:
                return -1
            if entry["pos"] >= len(entry["buf"]):
                return -1
            val = entry["buf"][entry["pos"]]
            entry["pos"] += 1
            return val
        if name in ("fgets", "gets"):
            if name == "gets":
                buf, size, stream = r0, 0x10000, None
            else:
                buf, size, stream = r0, r1, r2
            entry = self._file_entry(stream) if stream else None
            if entry is None:
                return 0
            raw = bytes(entry["buf"][entry["pos"]:])
            nl = raw.find(b"\n")
            line = raw[: nl + 1] if nl != -1 else raw
            if size and len(line) >= size:
                line = line[: size - 1]
            if not line:
                return 0
            self.wb(buf, line + b"\x00")
            entry["pos"] += len(line)
            return buf
        if name in ("putc", "putchar"):
            if name == "putchar":
                self.stderr_log.append(chr(r0 & 0xFF))
                return r0 & 0xFF
            entry = self._file_entry(r1)
            if entry is not None:
                pos = entry["pos"]
                buf = entry["buf"]
                if pos > len(buf):
                    buf.extend(b"\x00" * (pos - len(buf)))
                buf[pos: pos + 1] = bytes([r0 & 0xFF])
                entry["pos"] = pos + 1
                self._sync_overlay(entry)
            return r0 & 0xFF
        if name == "ungetc":
            entry = self._file_entry(r1)
            if entry is not None and entry["pos"] > 0:
                entry["pos"] -= 1
                return r0 & 0xFF
            return -1
        if name == "freopen":
            return self._handle_stdio_dispatch("fopen", [r0, r1, 0, 0])
        if name == "fscanf":
            src = ""
            stream = r0
            entry = self._file_entry(stream)
            if entry is not None:
                src = _decode_guest_text(bytes(entry["buf"][entry["pos"]:]))
                # consume one whitespace-delimited token best-effort
                m = re.match(r"\s*\S+", src)
                if m:
                    entry["pos"] += m.end()
            fmt = self.cstr_text(r1, 512) if r1 else ""
            return self._handle_sscanf(src, fmt, self._varargs(2))
        if name in ("scanf",):
            fmt = self.cstr_text(r0, 512) if r0 else ""
            return self._handle_sscanf("", fmt, self._varargs(1))
        if name in ("stat", "fstat"):
            return -1
        if name in ("accept", "bind", "listen", "shutdown", "send", "sendto",
                    "recv", "recvfrom", "getpeername", "getsockname", "getnameinfo"):
            return -1
        if name == "poll":
            if r0 and r1:
                # zero revents for each pollfd (fd,events,revents = 8 bytes)
                for i in range(min(r1, 64)):
                    try:
                        self.w16(r0 + i * 8 + 6, 0)
                    except Exception:
                        break
            return 0
        if name == "inet_aton":
            return 0
        if name == "gai_strerror":
            return self._str_c
        if name == "wcsftime":
            return 0
        if name == "tmpfile":
            return self._handle_stdio_dispatch("fopen", [r0, r1, 0, 0])
        if name == "tmpnam":
            if r0:
                self.wb(r0, b"/tmp/ro6tmp\x00")
                return r0
            return 0
        if name == "mkstemp":
            if r0:
                self.wb(r0, b"/tmp/ro6XXXXXX\x00"[: len(self.cstr(r0, 64, bounded=True))])
            return 3
        raise ValueError(f"Unimplemented import: {name}")

    def _handle_stdio_dispatch(self, name: str, a: list[int]) -> int:
        r0, r1, r2, r3 = a[0], a[1], a[2], a[3]
        if name == "fopen":
            raw = self.cstr_text(r0) if r0 else ""
            mode = self.cstr_text(r1, 64) if r1 else "r"
            return self._open_file(raw, mode)
        if name == "puts":
            text = self.cstr(r0) if r0 else b""
            self.stderr_log.append(_decode_guest_text(text))
            return 0
        if name == "printf":
            fmt = self.cstr_text(r0) if r0 else ""
            rendered = self._format_printf_words(fmt, self._varargs(1))
            self.stderr_log.append(rendered)
            return len(rendered.encode("utf-8", "surrogateescape"))
        if name in ("fflush", "setvbuf"):
            return 0
        if name == "fclose":
            entry = self._file_entry(r0)
            if entry is not None:
                self._sync_overlay(entry)
                self.file_ptrs.pop(r0, None)
            return 0
        if name == "fread":
            # Bionic fread(ptr, size, nmemb, stream): r0=ptr, r3=stream.
            entry = self._file_entry(r3)
            if entry is None:
                return 0
            total = r1 * r2
            start = entry["pos"]
            chunk = bytes(entry["buf"][start : start + total])
            if chunk:
                self.wb(r0, chunk)
            entry["pos"] = start + len(chunk)
            return len(chunk) // max(1, r1)
        if name == "fwrite":
            entry = self._file_entry(r3 if r3 in self.file_ptrs else r0)
            # AAPCS fwrite(ptr, size, nmemb, stream): r0=ptr in some ABIs, but
            # Bionic is fwrite(const void*, size_t, size_t, FILE*).
            stream = r3
            entry = self._file_entry(stream)
            if entry is None:
                entry = self._file_entry(r0)
                stream = r0
            if entry is None:
                return 0
            total = r1 * r2
            data = self.rb(r0, total) if total else b""
            pos = entry["pos"]
            buf = entry["buf"]
            if pos > len(buf):
                buf.extend(b"\x00" * (pos - len(buf)))
            buf[pos : pos + len(data)] = data
            entry["pos"] = pos + len(data)
            self._sync_overlay(entry)
            return r2
        if name == "fseek":
            entry = self._file_entry(r0)
            if entry is None:
                return -1
            off = s32(r1)
            if r2 == 0:
                entry["pos"] = max(0, off)
            elif r2 == 1:
                entry["pos"] = max(0, entry["pos"] + off)
            else:
                entry["pos"] = max(0, len(entry["buf"]) + off)
            return 0
        if name == "ftell":
            entry = self._file_entry(r0)
            return entry["pos"] if entry is not None else -1
        if name == "fputs":
            entry = self._file_entry(r1)
            text = self.cstr(r0) if r0 else b""
            if entry is not None:
                pos = entry["pos"]
                buf = entry["buf"]
                if pos > len(buf):
                    buf.extend(b"\x00" * (pos - len(buf)))
                buf[pos : pos + len(text)] = text
                entry["pos"] = pos + len(text)
                self._sync_overlay(entry)
            else:
                self.stderr_log.append(_decode_guest_text(text))
            return 0
        if name == "fputc":
            entry = self._file_entry(r1)
            if entry is not None:
                pos = entry["pos"]
                buf = entry["buf"]
                if pos > len(buf):
                    buf.extend(b"\x00" * (pos - len(buf)))
                buf[pos : pos + 1] = bytes([r0 & 0xFF])
                entry["pos"] = pos + 1
                self._sync_overlay(entry)
            return r0 & 0xFF
        if name == "remove":
            raw = self.cstr_text(r0)
            removed = self.overlay.pop(self._overlay_key(raw), None)
            if removed is None:
                removed = self.overlay.pop(self._basename(raw), None)
            return 0 if removed is not None else -1
        if name == "rename":
            src = self._overlay_key(self.cstr_text(r0))
            dst = self._overlay_key(self.cstr_text(r1))
            if src in self.overlay:
                self.overlay[dst] = self.overlay.pop(src)
                return 0
            return -1
        return 0

    def _handle_localtime(self, t_ptr_in: int, out_ptr: int) -> int:
        # localtime(t*) returns tm*; gmtime_r(t*, tm*) writes and returns tm*.
        # Caller conventions differ; handle both shapes conservatively.
        dest = out_ptr if out_ptr else t_ptr_in
        try:
            sec_val = self.r32(t_ptr_in) if t_ptr_in else (FIXED_EPOCH + self.tick_ms // 1000)
        except Exception:
            sec_val = FIXED_EPOCH + self.tick_ms // 1000
        tm = time.gmtime(sec_val)
        vals = [tm.tm_sec, tm.tm_min, tm.tm_hour, tm.tm_mday, tm.tm_mon, tm.tm_year - 1900, (tm.tm_wday + 1) % 7, tm.tm_yday, tm.tm_isdst]
        buf = self.alloc(44, zero=True)
        for i, v in enumerate(vals):
            self.w32(buf + i * 4, v & 0xFFFFFFFF)
        self.w32(buf + 36, 0)
        self.w32(buf + 40, self._str_utc)
        if out_ptr and out_ptr != dest:
            self.wb(out_ptr, self.rb(buf, 44))
            return out_ptr
        if dest == t_ptr_in and t_ptr_in:
            # localtime_r style was not used; return static buffer.
            return buf
        return buf

    def _handle_strftime(self, a: list[int]) -> int:
        buf, _maxsize, fmt_ptr, tm_ptr = a[0], a[1], a[2], a[3]
        fmt = self.cstr_text(fmt_ptr, 1024) if fmt_ptr else ""
        try:
            vals = [self.rs32(tm_ptr + i * 4) for i in range(9)]
        except Exception:
            vals = [0, 0, 0, 1, 0, 126, 4, 0, 0]
        sec, minute, hour, mday, mon, year, wday, yday, _isdst = vals
        mapping = {
            "%Y": f"{1900 + year:04d}", "%y": f"{(1900 + year) % 100:02d}",
            "%m": f"{mon + 1:02d}", "%d": f"{mday:02d}", "%H": f"{hour:02d}",
            "%M": f"{minute:02d}", "%S": f"{sec:02d}", "%j": f"{yday + 1:03d}",
            "%p": "AM" if hour < 12 else "PM", "%%": "%",
        }
        out = fmt
        for k, v in mapping.items():
            out = out.replace(k, v)
        enc = out.encode("utf-8", "surrogateescape")
        if buf:
            self.wb(buf, enc + b"\x00")
        return len(enc)

    def _handle_pthread(self, name: str, a: list[int]) -> int:
        if name in ("pthread_mutex_lock", "pthread_mutex_unlock", "pthread_mutex_init",
                    "pthread_mutex_destroy", "pthread_mutexattr_init", "pthread_mutexattr_settype",
                    "pthread_cond_init", "pthread_cond_destroy", "pthread_cond_signal",
                    "pthread_cond_broadcast", "pthread_detach", "pthread_join", "pthread_create"):
            return 0
        if name == "pthread_cond_wait":
            return 0
        if name == "pthread_cond_timedwait":
            return 110  # ETIMEDOUT: take the timeout path instead of spinning
        if name == "pthread_key_create":
            key = self.next_pthread_key
            self.next_pthread_key += 1
            if a[0]:
                self.w32(a[0], key)
            self.pthread_keys[key] = a[1] if len(a) > 1 else 0
            return 0
        if name == "pthread_key_delete":
            self.pthread_keys.pop(a[0], None)
            return 0
        if name == "pthread_setspecific":
            self.tls_values[a[0]] = a[1]
            return 0
        if name == "pthread_getspecific":
            return self.tls_values.get(a[0], 0)
        if name == "pthread_once":
            if a[0] not in self.once_done:
                self.once_done.add(a[0])
                try:
                    self.w32(a[0], 1)
                except Exception:
                    pass
            return 0
        return 0

    def _handle_qsort(self, a: list[int]) -> int:
        base, num, size, compar = a[0], a[1], a[2], a[3], a[4] if len(a) > 4 else 0
        # NOTE: args() above only returns 6 values; compar is a[3].
        compar = a[3]
        if not base or num < 2 or size == 0 or not compar:
            return 0
        try:
            items = [self.rb(base + i * size, size) for i in range(num)]
        except Exception:
            return 0
        # Guest-comparator sort via context save/restore around nested calls.
        assert self.cpu is not None
        cpu = self.cpu

        def cmp_guest(x: bytes, y: bytes) -> int:
            px = self.alloc(size)
            py = self.alloc(size)
            self.wb(px, x)
            self.wb(py, y)
            ctx = cpu.context_save()
            try:
                cpu.reg_write(UC_ARM_REG_R0, px)
                cpu.reg_write(UC_ARM_REG_R1, py)
                cpu.reg_write(UC_ARM_REG_SP, self.stack_top)
                cpu.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
                cpsr = cpu.reg_read(UC_ARM_REG_CPSR)
                cpu.reg_write(UC_ARM_REG_CPSR, cpsr | 0x20)
                cpu.emu_start(compar | 1, RETURN_SENTINEL, timeout=10_000_000)
                r = s32(cpu.reg_read(UC_ARM_REG_R0))
            finally:
                cpu.context_restore(ctx)
            return r

        from functools import cmp_to_key
        try:
            items.sort(key=cmp_to_key(cmp_guest))
        except Exception:
            items.sort()
        for i, item in enumerate(items):
            self.wb(base + i * size, item)
        return 0

    def _handle_setjmp(self, env: int) -> int:
        assert self.cpu is not None
        sp = self.cpu.reg_read(UC_ARM_REG_SP)
        lr = self.cpu.reg_read(UC_ARM_REG_LR)
        from unicorn.arm_const import (
            UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7,
            UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11,
        )
        regs = [self.cpu.reg_read(r) for r in (UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7, UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11)]
        vals = [sp, lr] + regs
        for i, v in enumerate(vals):
            self.w32(env + i * 4, v)
        self.jmp_bufs[env] = {"sp": sp, "lr": lr, "regs": regs}
        return 0

    def _handle_longjmp(self, env: int, val: int) -> int:
        assert self.cpu is not None
        saved = self.jmp_bufs.get(env)
        if saved is None:
            try:
                vals = [self.r32(env + i * 4) for i in range(10)]
                saved = {"sp": vals[0], "lr": vals[1], "regs": vals[2:10]}
            except Exception as err:
                raise RuntimeError(f"longjmp to unknown buffer {env:#x}") from err
        from unicorn.arm_const import (
            UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7,
            UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11,
        )
        cpu = self.cpu
        for reg, v in zip((UC_ARM_REG_R4, UC_ARM_REG_R5, UC_ARM_REG_R6, UC_ARM_REG_R7, UC_ARM_REG_R8, UC_ARM_REG_R9, UC_ARM_REG_R10, UC_ARM_REG_R11), saved["regs"]):
            cpu.reg_write(reg, v)
        cpu.reg_write(UC_ARM_REG_SP, saved["sp"])
        cpu.reg_write(UC_ARM_REG_R0, (val if val else 1) & 0xFFFFFFFF)
        cpu.reg_write(UC_ARM_REG_CPSR, (cpu.reg_read(UC_ARM_REG_CPSR) | 0x20) if (saved["lr"] & 1) else (cpu.reg_read(UC_ARM_REG_CPSR) & ~0x20))
        cpu.reg_write(UC_ARM_REG_PC, saved["lr"])
        return PASS  # type: ignore[return-value]

    def _handle_zstream(self, name: str, a: list[int]) -> int:
        # Bionic z_stream: next_in@0, avail_in@4, total_in@8, next_out@12,
        # avail_out@16, total_out@20, msg@24.
        strm = a[0]
        streams = getattr(self, "_zlib_streams", {})
        state = streams.get(strm)
        if state is None:
            self.w32(strm + 24, 0)
            return -2
        next_in = self.r32(strm)
        avail_in = self.r32(strm + 4)
        next_out = self.r32(strm + 12)
        avail_out = self.r32(strm + 16)
        if name == "inflate":
            if state.get("decomp") is None:
                chunks = []
                for wbits in (zlib.MAX_WBITS, -zlib.MAX_WBITS):
                    try:
                        state["decomp"] = zlib.decompressobj(wbits)
                        break
                    except zlib.error:
                        state["decomp"] = None
                if state["decomp"] is None:
                    return -3
                state["chunks"] = chunks
            data = self.rb(next_in, avail_in) if next_in and avail_in else b""
            try:
                out = state["decomp"].decompress(data, avail_out if avail_out else 0)
            except zlib.error:
                self.w32(strm + 24, 0)
                return -3
            state["chunks"].append(out)
            if out and next_out:
                self.wb(next_out, out)
            produced = len(out)
            self.w32(strm + 4, avail_in - len(data) + len(state["decomp"].unused_data))
            self.w32(strm + 8, self.r32(strm + 8) + (avail_in - (self.r32(strm + 4))))
            self.w32(strm + 12, next_out + produced)
            self.w32(strm + 16, avail_out - produced)
            self.w32(strm + 20, self.r32(strm + 20) + produced)
            if state["decomp"].eof:
                return 1
            return 0 if produced or avail_in else -5
        # deflate
        if state.get("comp") is None:
            state["comp"] = zlib.compressobj(6)
        data = self.rb(next_in, avail_in) if next_in and avail_in else b""
        flush_mode = a[1] if len(a) > 1 else 0
        try:
            out = state["comp"].compress(data)
            if flush_mode == 4:  # Z_FINISH
                out += state["comp"].flush()
        except zlib.error:
            return -2
        if out and next_out:
            self.wb(next_out, out[:avail_out] if avail_out else out)
            out = out[:avail_out] if avail_out else out
        self.w32(strm + 4, 0)
        self.w32(strm + 12, next_out + len(out))
        self.w32(strm + 16, avail_out - len(out))
        self.w32(strm + 20, self.r32(strm + 20) + len(out))
        return 1 if flush_mode == 4 else 0

    def _handle_bsearch(self, a: list[int]) -> int:
        key, base, num, size, compar = a[0], a[1], a[2], a[3], a[4] if len(a) > 4 else 0
        if not base or not compar or num == 0 or size == 0:
            return 0
        assert self.cpu is not None
        cpu = self.cpu
        for i in range(num):
            elem = base + i * size
            ctx = cpu.context_save()
            try:
                cpu.reg_write(UC_ARM_REG_R0, key)
                cpu.reg_write(UC_ARM_REG_R1, elem)
                cpu.reg_write(UC_ARM_REG_SP, self.stack_top)
                cpu.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
                from unicorn.arm_const import UC_ARM_REG_CPSR as _CPSR
                cpu.reg_write(_CPSR, cpu.reg_read(_CPSR) | 0x20)
                cpu.emu_start(compar | 1, RETURN_SENTINEL, timeout=10_000_000)
                r = s32(cpu.reg_read(UC_ARM_REG_R0))
            finally:
                cpu.context_restore(ctx)
            if r == 0:
                return elem
        return 0

    def _dispatch_gl(self, name: str, a: list[int]) -> int:
        r0, r1, r2, r3 = a[0], a[1], a[2], a[3]
        if name in ("glGenTextures", "glGenBuffers", "glGenFramebuffers", "glGenRenderbuffers"):
            kind = {"glGenTextures": "texture", "glGenBuffers": "buffer",
                    "glGenFramebuffers": "framebuffer", "glGenRenderbuffers": "renderbuffer"}[name]
            n, ptr = r0, r1
            for i in range(min(n, 1024)):
                self.gl_counters[kind] += 1
                if ptr:
                    self.w32(ptr + i * 4, self.gl_counters[kind])
            return 0
        if name == "glCreateShader":
            self.gl_counters["shader"] += 1
            self.gl_shader_types[self.gl_counters["shader"]] = r0
            return self.gl_counters["shader"]
        if name == "glCreateProgram":
            self.gl_counters["program"] += 1
            return self.gl_counters["program"]
        if name == "glGetShaderiv":
            ptr = r2
            val = 1 if r1 in (_GL_COMPILE_STATUS, 0x8B80) else (self.gl_shader_types.get(r0, 0x8B30) if r1 == 0x8B00 else 0)
            if ptr:
                self.w32(ptr, val)
            return 0
        if name == "glGetProgramiv":
            ptr = r2
            val = 1 if r1 in (_GL_LINK_STATUS, 0x8B8D) else 0
            if ptr:
                self.w32(ptr, val)
            return 0
        if name == "glCheckFramebufferStatus":
            return _GL_FRAMEBUFFER_COMPLETE
        if name == "glGetString":
            if r0 in (0x1F02, 0x1F03):
                return self._str_gl_version
            return self._str_unicorn
        if name == "glGetUniformLocation":
            try:
                self.gl_uniform_names[r0] = self.cstr_text(r1, 256) if r1 else ""
            except Exception:
                pass
            return 1
        if name == "glGetIntegerv":
            ptr = r1
            values: dict[int, list[int]] = {
                _GL_MAX_TEXTURE_SIZE: [2048],
                _GL_VIEWPORT: [0, 0, self.viewport[0], self.viewport[1]],
                _GL_MAX_VIEWPORT_DIMS: [2048, 2048],
                0x0D33: [2048],
                0x84C0: [0x84C0],
                0x0BA0: [8, 8, 8, 8],
            }
            vals = values.get(r0, [0])
            if ptr:
                for i, v in enumerate(vals):
                    self.w32(ptr + i * 4, v & 0xFFFFFFFF)
            return 0
        if name == "glScissor":
            self.scissor = [s32(r0), s32(r1), s32(r2), s32(r3)]
            return 0
        if name == "glEnable":
            if r0 == _GL_SCISSOR_TEST:
                self.scissor_enabled = True
            return 0
        if name == "glDisable":
            if r0 == _GL_SCISSOR_TEST:
                self.scissor_enabled = False
            return 0
        if name == "glViewport":
            self.viewport_state = [s32(r0), s32(r1), s32(r2), s32(r3)]
            return 0
        if name == "glReadPixels":
            width, height = r2, r3
            total = width * height * 4
            if r0 and 0 < total <= 0x4000000:
                try:
                    self.zero_region(r0, total)
                except Exception:
                    pass
            return 0
        if name == "glIsEnabled":
            return 1 if (r0 == _GL_SCISSOR_TEST and self.scissor_enabled) else 0
        return 0
