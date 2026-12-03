#!/usr/bin/env python3
"""Streaming 6-APK native/DEX/DWARF/xref extractor for tools/apk-kb/.

Never loads whole APKs into RAM: hashes APK and container entries in 1 MiB
streaming chunks, extracts only bounded ELF/DEX binaries into .cache/apk-kb/,
and emits deterministic minified JSON summaries into reference/kb/rop{1..6}/.
"""
from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import os
import re
import sqlite3
import struct
import sys
import zipfile
from pathlib import Path
from typing import Any

from elftools.elf.elffile import ELFFile
from elftools.elf.sections import SymbolTableSection

KB_FORMAT = "roomofprey-apk-kb-v1"
CHUNK_BYTES = 1024 * 1024  # 1 MiB streaming chunk (never loads 1.21 GB APKs)

PACK_SPECS: dict[int, dict[str, Any]] = {
    1: {
        "slug": "rop1",
        "apk": "roomofprey1_64bit_v6.apk",
        "container": "assets/data.vfs.mp3",
        "guests": [("guest", "assets/guest/libroomofprey1.arm32", None)],
        "bridge": "lib/arm64-v8a/libmidas_bridge.so",
        "package_prefix": "Lio/github/kimd0/modernroomofprey",
        "has_dwarf": True,
    },
    2: {
        "slug": "rop2",
        "apk": "roomofprey2_64bit_v6.apk",
        "container": "assets/data.vfs.mp3",
        "guests": [("guest", "assets/guest/libroomofprey2.arm32", None)],
        "bridge": "lib/arm64-v8a/libmidas_bridge.so",
        "package_prefix": "Lio/github/kimd0/modernroomofprey",
        "has_dwarf": True,
    },
    3: {
        "slug": "rop3",
        "apk": "roomofprey3_64bit_v6.apk",
        "container": "assets/data.vfs.mp3",
        "guests": [("guest", "assets/guest/libroomofprey3.arm32", None)],
        "bridge": "lib/arm64-v8a/libmidas_bridge.so",
        "package_prefix": "Lio/github/kimd0/modernroomofprey",
        "has_dwarf": True,
    },
    4: {
        "slug": "rop4",
        "apk": "roomofprey4_64bit_v6.apk",
        "container": "assets/data.vfs.mp3",
        "guests": [("guest", "assets/guest/libroomofprey4.arm32", None)],
        "bridge": "lib/arm64-v8a/libmidas_bridge.so",
        "package_prefix": "Lio/github/kimd0/modernroomofprey",
        "has_dwarf": True,
    },
    5: {
        "slug": "rop5",
        "apk": "회색도시_64bit_v5.apk",
        "container": "assets/game/city1.offline.pack",
        "guests": [("guest", "assets/guest/libmyst.original.arm32", None)],
        "bridge": "lib/arm64-v8a/libmoderncity_bridge.so",
        "package_prefix": "Lio/github/kimd0/moderncity",
        "has_dwarf": False,
    },
    6: {
        "slug": "rop6",
        "apk": "회색도시2_64bit_v5.apk",
        "container": "assets/game/city2.offline.pack",
        "guests": [
            ("guest", "assets/guest/libmyst2.original.4a6c17d3.arm32", None),
            ("guest_theater", "assets/guest/libmyst2.theater.5579f076.arm32", "reference/assets/rop6/files/004566.bin"),
        ],
        "bridge": "lib/arm64-v8a/libmoderncity2_bridge.so",
        "package_prefix": "Lio/github/kimd0/moderncity/city2",
        "has_dwarf": False,
    },
}

# Host-contract class name hints for tracked Dalvik disassembly in dex-bridge.json
HOST_DISASM_HINTS = (
    "MainActivity",
    "GameActivity",
    "GameSurface",
    "GameView",
    "FixedRenderGeometry",
    "AudioBridge",
    "ClipAudioBridge",
    "NativeBridge",
    "SaveArchive",
    "TouchGestureGate",
    "CommandConsoleBridge",
    "SoundEngine",
    "OfflineServer",
    "MyLoadingView",
    "KeyMapper",
    "WipiKey",
)

# ---------------------------------------------------------------------------
# Streaming I/O helpers (100% context-managed, O(1 MiB) RAM)
# ---------------------------------------------------------------------------


def sha256_file(path: Path) -> tuple[int, str]:
    h = hashlib.sha256()
    total = 0
    with path.open("rb") as f:
        while True:
            chunk = f.read(CHUNK_BYTES)
            if not chunk:
                break
            total += len(chunk)
            h.update(chunk)
    return total, h.hexdigest()


def sha256_zip_member(zf: zipfile.ZipFile, member_name: str) -> tuple[int, str]:
    h = hashlib.sha256()
    total = 0
    with zf.open(member_name, "r") as src:
        while True:
            chunk = src.read(CHUNK_BYTES)
            if not chunk:
                break
            total += len(chunk)
            h.update(chunk)
    return total, h.hexdigest()


def extract_zip_member(zf: zipfile.ZipFile, member_name: str, dst: Path) -> tuple[int, str]:
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(dst.suffix + ".tmp")
    h = hashlib.sha256()
    total = 0
    with zf.open(member_name, "r") as src, tmp.open("wb") as out:
        while True:
            chunk = src.read(CHUNK_BYTES)
            if not chunk:
                break
            total += len(chunk)
            h.update(chunk)
            out.write(chunk)
    os.replace(tmp, dst)
    return total, h.hexdigest()


def write_minified_json(path: Path, obj: Any) -> tuple[int, str]:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = (json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    with path.open("wb") as f:
        f.write(raw)
    return len(raw), hashlib.sha256(raw).hexdigest()


# ---------------------------------------------------------------------------
# AndroidManifest.xml (AXML) lightweight string-pool metadata extractor
# ---------------------------------------------------------------------------


def parse_axml_meta(raw: bytes) -> dict[str, Any]:
    """Extract UTF-16LE / UTF-8 strings from compiled AndroidManifest.xml."""
    strings: list[str] = []
    if len(raw) >= 36 and struct.unpack_from("<HH", raw, 0) == (0x0003, 0x0008):
        pos = 8
        while pos + 8 <= len(raw):
            ctype, hdr_sz, csize = struct.unpack_from("<HHI", raw, pos)
            if csize < 8 or pos + csize > len(raw):
                break
            if ctype == 0x0001 and csize >= 28:  # RES_STRING_POOL_TYPE
                str_cnt, _style_cnt, flags, str_start, _style_start = struct.unpack_from("<5I", raw, pos + 8)
                is_utf8 = bool(flags & (1 << 8))
                offsets_base = pos + hdr_sz
                data_base = pos + str_start
                for i in range(min(str_cnt, 512)):
                    if offsets_base + 4 * (i + 1) > pos + csize:
                        break
                    off = struct.unpack_from("<I", raw, offsets_base + 4 * i)[0]
                    p = data_base + off
                    if p >= pos + csize:
                        continue
                    try:
                        if is_utf8:
                            n = raw[p]
                            p += 2 if (n & 0x80) else 1
                            blen = raw[p]
                            if blen & 0x80:
                                blen = ((blen & 0x7F) << 8) | raw[p + 1]
                                p += 2
                            else:
                                p += 1
                            strings.append(raw[p:p + blen].decode("utf-8", "replace"))
                        else:
                            ulen = struct.unpack_from("<H", raw, p)[0]
                            p += 2
                            if ulen & 0x8000:
                                ulen = ((ulen & 0x7FFF) << 16) | struct.unpack_from("<H", raw, p)[0]
                                p += 2
                            strings.append(raw[p:p + 2 * ulen].decode("utf-16le", "replace"))
                    except Exception:
                        continue
                break
            pos += csize
    pkg = next((s for s in strings if s.startswith("io.github.kimd0.")), None)
    activities = [s for s in strings if "Activity" in s and len(s) < 120][:12]
    versions = [s for s in strings if re.fullmatch(r"\d+\.\d+(?:\.\d+)*", s)][:4]
    return {
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "package": pkg,
        "activities": activities,
        "versionCandidates": versions,
    }


# ---------------------------------------------------------------------------
# ELF symbol, string, DWARF & xref extraction
# ---------------------------------------------------------------------------


def parse_elf_symbols_and_layout(elf_path: Path, arch: str) -> tuple[dict[str, Any], list[list[Any]], list[str], list[list[Any]], bytes]:
    with elf_path.open("rb") as f:
        raw = f.read()
    with elf_path.open("rb") as f:
        elf = ELFFile(f)
        is_arm32 = arch == "arm32"
        entry_point = int(elf.header["e_entry"])
        segments: list[list[int]] = []
        for seg in elf.iter_segments():
            if seg["p_type"] == "PT_LOAD":
                segments.append([
                    int(seg["p_vaddr"]),
                    int(seg["p_offset"]),
                    int(seg["p_filesz"]),
                    int(seg["p_memsz"]),
                    int(seg["p_flags"]),
                ])

        sections_meta: list[list[Any]] = []
        dwarf_sections: list[dict[str, Any]] = []
        for sec in elf.iter_sections():
            sname = sec.name
            if sname.startswith(".debug_"):
                dwarf_sections.append({"name": sname, "bytes": int(sec["sh_size"])})
            if sname in (".text", ".rodata", ".data", ".bss", ".plt", ".got", ".dynsym", ".symtab"):
                sections_meta.append([sname, int(sec["sh_addr"]), int(sec["sh_offset"]), int(sec["sh_size"]), int(sec["sh_flags"])])

        symtab_count = 0
        dynsym_count = 0
        merged: dict[tuple[int, str], list[Any]] = {}
        imports_set: set[str] = set()

        for sec_name, src_code in ((".symtab", "s"), (".dynsym", "d")):
            sec = elf.get_section_by_name(sec_name)
            if not isinstance(sec, SymbolTableSection):
                continue
            count = 0
            for sym in sec.iter_symbols():
                name = sym.name
                if not name:
                    continue
                count += 1
                st_val = int(sym["st_value"])
                st_size = int(sym["st_size"])
                st_type = sym["st_info"]["type"]
                if st_val == 0:
                    if sym["st_shndx"] == "SHN_UNDEF":
                        imports_set.add(name)
                    continue
                if is_arm32:
                    is_thumb = bool(st_val & 1)
                    va = st_val & ~1
                    mode = "t" if is_thumb else "a"
                else:
                    va = st_val
                    mode = "6"
                if name.startswith("Java_") or name in ("JNI_OnLoad", "JNI_OnUnload"):
                    kind = "j"
                elif st_type == "STT_FUNC":
                    kind = "f"
                elif st_type == "STT_OBJECT":
                    kind = "o"
                else:
                    kind = "u"
                key = (va, name)
                prev = merged.get(key)
                if prev is None:
                    merged[key] = [va, st_size, name, mode, src_code, kind]
                else:
                    if st_size > prev[1]:
                        prev[1] = st_size
                    if src_code == "s":
                        prev[4] = "s"
                    if kind == "j" or (prev[5] == "u" and kind != "u"):
                        prev[5] = kind
                    if is_arm32 and mode == "t":
                        prev[3] = "t"
            if src_code == "s":
                symtab_count = count
            else:
                dynsym_count = count

    defined = sorted(merged.values(), key=lambda r: (r[0], -r[1], r[2]))
    imports = sorted(imports_set)

    arm_funcs = sum(1 for r in defined if r[3] == "a" and r[5] in ("f", "j"))
    thumb_funcs = sum(1 for r in defined if r[3] == "t" and r[5] in ("f", "j"))
    if is_arm32:
        dominant_mode = "thumb" if thumb_funcs > arm_funcs else "arm"
    else:
        dominant_mode = "aarch64"

    jni_exports = [[r[0], r[1], r[2]] for r in defined if r[5] == "j"]

    meta = {
        "arch": arch,
        "entryPoint": entry_point,
        "dominantMode": dominant_mode,
        "symtabCount": symtab_count,
        "dynsymCount": dynsym_count,
        "definedCount": len(defined),
        "importCount": len(imports),
        "armFuncs": arm_funcs,
        "thumbFuncs": thumb_funcs,
        "jniExportsCount": len(jni_exports),
        "dwarfSections": dwarf_sections,
        "segments": segments,
        "sections": sections_meta,
    }
    return meta, defined, imports, jni_exports, raw


def _decode_dwarf_str(val: Any) -> str:
    if isinstance(val, bytes):
        return val.decode("utf-8", "replace")
    return str(val)


def _decode_member_offset(attr: Any) -> int | None:
    if attr is None:
        return None
    val = attr.value
    if isinstance(val, int):
        return val
    if isinstance(val, list) and len(val) >= 2 and val[0] == 0x23:  # DW_OP_plus_uconst
        res = 0
        shift = 0
        for b in val[1:]:
            res |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
        return res
    return None


def extract_dwarf_summary(elf_path: Path, pack_id: int) -> dict[str, Any]:
    with elf_path.open("rb") as f:
        elf = ELFFile(f)
        dwarf_sections = [
            {"name": s.name, "bytes": int(s["sh_size"])}
            for s in elf.iter_sections()
            if s.name.startswith(".debug_")
        ]
        if not elf.has_dwarf_info() or not dwarf_sections:
            return {
                "format": KB_FORMAT,
                "pack": pack_id,
                "stripped": True,
                "dwarfSections": [],
            }

        di = elf.get_dwarf_info()
        compile_units: list[str] = []
        file_table: list[str] = []
        file_index: dict[str, int] = {}

        def intern_file(name: str) -> int:
            idx = file_index.get(name)
            if idx is None:
                idx = len(file_table)
                file_index[name] = idx
                file_table.append(name)
            return idx

        funcs_by_key: dict[tuple[int, str], list[Any]] = {}
        structs_by_key: dict[tuple[str, int], dict[str, Any]] = {}
        enums_by_key: dict[tuple[str, int], dict[str, Any]] = {}

        for cu in di.iter_CUs():
            top = cu.get_top_DIE()
            cu_name_attr = top.attributes.get("DW_AT_name")
            cu_name = _decode_dwarf_str(cu_name_attr.value) if cu_name_attr else ""
            if cu_name:
                compile_units.append(cu_name)

            # Build CU file index from line program
            cu_files: list[str] = []
            try:
                lp = di.line_program_for_CU(cu)
                if lp is not None:
                    hdr = lp.header
                    fe_list = hdr.get("file_entry", [])
                    for fe in fe_list:
                        cu_files.append(_decode_dwarf_str(fe.name))
            except Exception:
                cu_files = []

            # Pass 1: index DIEs in this CU by offset for fast type & specification lookup
            die_by_off: dict[int, Any] = {}
            all_dies: list[Any] = []
            for die in cu.iter_DIEs():
                die_by_off[die.offset] = die
                all_dies.append(die)

            def resolve_ref_die(attr: Any) -> Any | None:
                if attr is None:
                    return None
                form = attr.form
                val = attr.value
                if not isinstance(val, int):
                    return None
                if form == "DW_FORM_ref_addr":
                    return die_by_off.get(val)
                return die_by_off.get(cu.cu_offset + val)

            type_cache: dict[int, str] = {}

            def resolve_type_name(die: Any | None, depth: int = 0) -> str:
                if die is None or depth > 6:
                    return "void"
                if die.offset in type_cache:
                    return type_cache[die.offset]
                tag = die.tag
                name_attr = die.attributes.get("DW_AT_name")
                tname = _decode_dwarf_str(name_attr.value) if name_attr else ""
                if tag == "DW_TAG_pointer_type":
                    inner = resolve_type_name(resolve_ref_die(die.attributes.get("DW_AT_type")), depth + 1)
                    res = f"{inner}*"
                elif tag == "DW_TAG_reference_type":
                    inner = resolve_type_name(resolve_ref_die(die.attributes.get("DW_AT_type")), depth + 1)
                    res = f"{inner}&"
                elif tag == "DW_TAG_const_type":
                    inner = resolve_type_name(resolve_ref_die(die.attributes.get("DW_AT_type")), depth + 1)
                    res = f"const {inner}"
                elif tag == "DW_TAG_array_type":
                    inner = resolve_type_name(resolve_ref_die(die.attributes.get("DW_AT_type")), depth + 1)
                    res = f"{inner}[]"
                elif tag == "DW_TAG_typedef":
                    res = tname or resolve_type_name(resolve_ref_die(die.attributes.get("DW_AT_type")), depth + 1)
                elif tname:
                    res = tname
                else:
                    res = tag.replace("DW_TAG_", "")
                type_cache[die.offset] = res
                return res

            # Pass 1b: map anonymous struct/union/enum DIE offsets to enclosing typedef names
            anon_typedef_names: dict[int, str] = {}
            for die in all_dies:
                if die.tag == "DW_TAG_typedef":
                    tnm = die.attributes.get("DW_AT_name")
                    ttgt = resolve_ref_die(die.attributes.get("DW_AT_type"))
                    if tnm and ttgt and "DW_AT_name" not in ttgt.attributes:
                        anon_typedef_names.setdefault(ttgt.offset, _decode_dwarf_str(tnm.value))

            # Pass 2: collect functions, structs/classes/unions, enums
            for die in all_dies:
                tag = die.tag
                if tag == "DW_TAG_subprogram":
                    low_attr = die.attributes.get("DW_AT_low_pc")
                    if low_attr is None:
                        continue
                    low_pc = int(low_attr.value)
                    high_attr = die.attributes.get("DW_AT_high_pc")
                    if high_attr is not None:
                        if high_attr.form == "DW_FORM_addr":
                            high_pc = int(high_attr.value)
                        else:
                            high_pc = low_pc + int(high_attr.value)
                    else:
                        high_pc = low_pc

                    spec_die = resolve_ref_die(die.attributes.get("DW_AT_specification")) or resolve_ref_die(
                        die.attributes.get("DW_AT_abstract_origin")
                    )
                    nm_attr = die.attributes.get("DW_AT_name") or (
                        spec_die.attributes.get("DW_AT_name") if spec_die else None
                    )
                    lnk_attr = (
                        die.attributes.get("DW_AT_linkage_name")
                        or die.attributes.get("DW_AT_MIPS_linkage_name")
                        or (
                            spec_die.attributes.get("DW_AT_linkage_name")
                            or spec_die.attributes.get("DW_AT_MIPS_linkage_name")
                            if spec_die
                            else None
                        )
                    )
                    fname = _decode_dwarf_str(nm_attr.value) if nm_attr else ""
                    linkage = _decode_dwarf_str(lnk_attr.value) if lnk_attr else ""
                    if not fname and not linkage:
                        continue
                    decl_file_attr = die.attributes.get("DW_AT_decl_file") or (
                        spec_die.attributes.get("DW_AT_decl_file") if spec_die else None
                    )
                    decl_line_attr = die.attributes.get("DW_AT_decl_line") or (
                        spec_die.attributes.get("DW_AT_decl_line") if spec_die else None
                    )
                    fidx = -1
                    if decl_file_attr and isinstance(decl_file_attr.value, int) and 1 <= decl_file_attr.value <= len(cu_files):
                        fidx = intern_file(cu_files[decl_file_attr.value - 1])
                    dline = int(decl_line_attr.value) if decl_line_attr and isinstance(decl_line_attr.value, int) else 0

                    params: list[str] = []
                    for child in die.iter_children():
                        if child.tag == "DW_TAG_formal_parameter":
                            pn_attr = child.attributes.get("DW_AT_name")
                            pn = _decode_dwarf_str(pn_attr.value) if pn_attr else ""
                            pt = resolve_type_name(resolve_ref_die(child.attributes.get("DW_AT_type")))
                            params.append(f"{pt} {pn}".strip())

                    key = (low_pc, linkage or fname)
                    if key not in funcs_by_key or len(params) > len(funcs_by_key[key][6]):
                        funcs_by_key[key] = [low_pc, high_pc, fname, linkage, fidx, dline, params]

                elif tag in ("DW_TAG_structure_type", "DW_TAG_class_type", "DW_TAG_union_type"):
                    if "DW_AT_declaration" in die.attributes:
                        continue
                    nm_attr = die.attributes.get("DW_AT_name")
                    sz_attr = die.attributes.get("DW_AT_byte_size")
                    sname = _decode_dwarf_str(nm_attr.value) if nm_attr is not None else anon_typedef_names.get(die.offset, "")
                    if not sname or sz_attr is None:
                        continue
                    bsize = int(sz_attr.value)
                    members: list[list[Any]] = []
                    for child in die.iter_children():
                        if child.tag == "DW_TAG_member":
                            mn_attr = child.attributes.get("DW_AT_name")
                            mn = _decode_dwarf_str(mn_attr.value) if mn_attr else "<anon>"
                            moff = _decode_member_offset(child.attributes.get("DW_AT_data_member_location"))
                            mtype = resolve_type_name(resolve_ref_die(child.attributes.get("DW_AT_type")))
                            members.append([mn, moff if moff is not None else 0, mtype])
                    kind = "s" if tag == "DW_TAG_structure_type" else ("c" if tag == "DW_TAG_class_type" else "u")
                    skey = (sname, bsize)
                    prev = structs_by_key.get(skey)
                    if prev is None or len(members) > len(prev["m"]):
                        structs_by_key[skey] = {"n": sname, "sz": bsize, "k": kind, "m": members}

                elif tag == "DW_TAG_enumeration_type":
                    nm_attr = die.attributes.get("DW_AT_name")
                    sz_attr = die.attributes.get("DW_AT_byte_size")
                    ename = _decode_dwarf_str(nm_attr.value) if nm_attr else ""
                    if not ename:
                        continue
                    bsize = int(sz_attr.value) if sz_attr else 4
                    vals: list[list[Any]] = []
                    for child in die.iter_children():
                        if child.tag == "DW_TAG_enumerator":
                            cn_attr = child.attributes.get("DW_AT_name")
                            cv_attr = child.attributes.get("DW_AT_const_value")
                            if cn_attr is not None and cv_attr is not None:
                                vals.append([_decode_dwarf_str(cn_attr.value), int(cv_attr.value)])
                    if vals:
                        ekey = (ename, bsize)
                        prev = enums_by_key.get(ekey)
                        if prev is None or len(vals) > len(prev["e"]):
                            enums_by_key[ekey] = {"n": ename, "sz": bsize, "e": vals}

    functions = sorted(funcs_by_key.values(), key=lambda r: (r[0], r[2]))
    structs = sorted(structs_by_key.values(), key=lambda s: (s["n"], s["sz"]))
    enums = sorted(enums_by_key.values(), key=lambda e: (e["n"], e["sz"]))

    return {
        "format": KB_FORMAT,
        "pack": pack_id,
        "stripped": False,
        "dwarfSections": dwarf_sections,
        "compileUnits": compile_units,
        "files": file_table,
        "functionFields": ["lowPc", "highPc", "name", "linkageName", "fileIdx", "declLine", "params"],
        "functions": functions,
        "structs": structs,
        "enums": enums,
    }


# ---------------------------------------------------------------------------
# Fast direct-branch & switch-table scanner (ARM32 / Thumb-2 / AArch64)
# ---------------------------------------------------------------------------


def _in_exec(va: int, exec_ranges: list[tuple[int, int]]) -> bool:
    for lo, hi in exec_ranges:
        if lo <= va < hi:
            return True
    return False


def scan_xrefs(
    raw: bytes,
    meta: dict[str, Any],
    defined_syms: list[list[Any]],
) -> tuple[list[tuple[int, int, str, int, int]], list[list[int]], list[dict[str, Any]]]:
    """Scan executable PT_LOAD segments for direct branches/calls and Thumb TBB/TBH tables.

    Returns (instruction_edges, call_graph_rows, switch_tables).
    Every emitted destination VA is strictly verified within an executable segment
    (preventing unsigned-wrap / bkpt artifacts from old .edges.json dumps).
    """
    segments = meta["segments"]
    arch = meta["arch"]
    dominant = meta["dominantMode"]

    exec_segs = [(va, off, fsz) for va, off, fsz, _msz, fl in segments if (fl & 1) and fsz > 0]
    exec_ranges = [(va, va + fsz) for va, _off, fsz in exec_segs]

    # Build sorted function starts for fast O(log N) address -> symbol index lookup
    func_starts: list[int] = []
    func_ends: list[int] = []
    func_indices: list[int] = []
    for idx, sym in enumerate(defined_syms):
        if sym[5] in ("f", "j"):
            va = sym[0]
            sz = sym[1]
            if func_starts and func_starts[-1] == va:
                if sz > (func_ends[-1] - va):
                    func_ends[-1] = va + sz
                    func_indices[-1] = idx
                continue
            func_starts.append(va)
            func_ends.append(va + sz if sz > 0 else 0)
            func_indices.append(idx)
    # Fill missing ends using next function start (capped at 64 KiB)
    for i in range(len(func_starts)):
        if func_ends[i] == 0:
            nxt = func_starts[i + 1] if i + 1 < len(func_starts) else func_starts[i] + 0x1000
            func_ends[i] = min(nxt, func_starts[i] + 0x10000)

    def sym_at(va: int) -> int:
        pos = bisect.bisect_right(func_starts, va) - 1
        if pos >= 0 and func_starts[pos] <= va < func_ends[pos]:
            return func_indices[pos]
        return -1

    edges: list[tuple[int, int, str, int, int]] = []
    call_counts: dict[tuple[int, int], int] = {}
    switch_tables: list[dict[str, Any]] = []

    def record_edge(src_va: int, dst_va: int, kind: str) -> None:
        c_idx = sym_at(src_va)
        t_idx = sym_at(dst_va)
        c_va = defined_syms[c_idx][0] if c_idx >= 0 else 0
        t_va = defined_syms[t_idx][0] if t_idx >= 0 else 0
        edges.append((src_va, dst_va, kind, c_va, t_va))
        if c_idx >= 0 and t_idx >= 0 and c_idx != t_idx:
            # Record inter-function calls and tail-calls
            if kind in ("bl", "blx", "b_tail", "tbb", "tbh") or (kind == "b" and dst_va == defined_syms[t_idx][0]):
                key = (c_idx, t_idx)
                call_counts[key] = call_counts.get(key, 0) + 1

    if arch == "aarch64":
        for seg_va, seg_off, seg_fsz in exec_segs:
            end_off = seg_off + (seg_fsz & ~3)
            va = seg_va
            for (w,) in struct.iter_unpack("<I", raw[seg_off:end_off]):
                op6 = w & 0xFC000000
                if op6 == 0x94000000 or op6 == 0x14000000:
                    imm26 = w & 0x3FFFFFF
                    if imm26 & 0x2000000:
                        imm26 -= 0x4000000
                    dst = va + (imm26 << 2)
                    if _in_exec(dst, exec_ranges):
                        record_edge(va, dst, "bl" if op6 == 0x94000000 else "b")
                va += 4

    elif dominant == "arm":
        for seg_va, seg_off, seg_fsz in exec_segs:
            end_off = seg_off + (seg_fsz & ~3)
            va = seg_va
            for (w,) in struct.iter_unpack("<I", raw[seg_off:end_off]):
                cond = w >> 28
                if cond != 0xF:
                    if (w & 0x0E000000) == 0x0A000000:
                        imm24 = w & 0xFFFFFF
                        if imm24 & 0x800000:
                            imm24 -= 0x1000000
                        dst = (va + 8 + (imm24 << 2)) & 0xFFFFFFFF
                        if _in_exec(dst, exec_ranges):
                            is_bl = bool(w & 0x01000000)
                            record_edge(va, dst, "bl" if is_bl else "b")
                elif (w & 0xFE000000) == 0xFA000000:
                    imm24 = w & 0xFFFFFF
                    if imm24 & 0x800000:
                        imm24 -= 0x1000000
                    hbit = (w >> 24) & 1
                    dst = (va + 8 + (imm24 << 2) + (hbit << 1)) & 0xFFFFFFFF
                    if _in_exec(dst, exec_ranges):
                        record_edge(va, dst, "blx")
                va += 4

    else:  # Thumb-2 dominant (Packs 5 & 6)
        # First scan any ARM-mode functions explicitly marked mode == 'a'
        arm_spans: list[tuple[int, int]] = []
        for sym in defined_syms:
            if sym[3] == "a" and sym[5] in ("f", "j") and sym[1] >= 4:
                arm_spans.append((sym[0], sym[0] + sym[1]))
        arm_spans.sort()

        for seg_va, seg_off, seg_fsz in exec_segs:
            n_hw = seg_fsz // 2
            if n_hw < 2:
                continue
            hws = struct.unpack_from(f"<{n_hw}H", raw, seg_off)
            i = 0
            limit = n_hw - 1
            while i < limit:
                hw1 = hws[i]
                # 32-bit Thumb-2 instruction prefixes: 11101, 11110, 11111
                top5 = hw1 >> 11
                if top5 == 0x1E:  # 0xF000..0xF7FF (BL / BLX / B.W)
                    hw2 = hws[i + 1]
                    if hw2 & 0x8000:
                        pc = seg_va + (i << 1)
                        s = (hw1 >> 10) & 1
                        j1 = (hw2 >> 13) & 1
                        j2 = (hw2 >> 11) & 1
                        i1 = (~(j1 ^ s)) & 1
                        i2 = (~(j2 ^ s)) & 1
                        kind = None
                        if (hw2 & 0xD000) == 0xD000:  # BL T1
                            imm = (s << 24) | (i1 << 23) | (i2 << 22) | ((hw1 & 0x3FF) << 12) | ((hw2 & 0x7FF) << 1)
                            if s:
                                imm -= 1 << 25
                            dst = (pc + 4 + imm) & 0xFFFFFFFF
                            kind = "bl"
                        elif (hw2 & 0xD001) == 0xC000:  # BLX T2
                            imm = (s << 24) | (i1 << 23) | (i2 << 22) | ((hw1 & 0x3FF) << 12) | ((hw2 & 0x7FE) << 1)
                            if s:
                                imm -= 1 << 25
                            dst = (((pc + 4) & ~3) + imm) & 0xFFFFFFFF
                            kind = "blx"
                        elif (hw2 & 0xD000) == 0x9000:  # B.W unconditional T4
                            imm = (s << 24) | (i1 << 23) | (i2 << 22) | ((hw1 & 0x3FF) << 12) | ((hw2 & 0x7FF) << 1)
                            if s:
                                imm -= 1 << 25
                            dst = (pc + 4 + imm) & 0xFFFFFFFF
                            kind = "b"
                        if kind is not None and _in_exec(dst, exec_ranges):
                            record_edge(pc, dst, kind)
                        i += 2
                        continue
                elif hw1 == 0xE8DF:  # TBB/TBH [pc, rM(, lsl #1)]
                    hw2 = hws[i + 1]
                    if (hw2 & 0xFFE0) == 0xF000:
                        is_tbh = bool((hw2 >> 4) & 1)
                        pc = seg_va + (i << 1)
                        # Look back up to 8 halfwords for `cmp rN, #imm8` (0x2800..0x2FFF) or `cmp.w rN, #imm`
                        bound = None
                        for back in range(1, min(9, i + 1)):
                            bhw = hws[i - back]
                            if (bhw & 0xF800) == 0x2800:
                                bound = (bhw & 0xFF) + 1
                                break
                            if back >= 2 and (hws[i - back] & 0xFBF0) == 0xF1B0 and (hws[i - back + 1] & 0x8F00) == 0x0F00:
                                # Thumb-2 cmp.w rN, #const (only handle simple unshifted imm8/rotated common cases)
                                w1, w2 = hws[i - back], hws[i - back + 1]
                                imm12 = ((w1 & 0x0400) << 1) | ((w2 & 0x7000) >> 4) | (w2 & 0xFF)
                                if imm12 < 256:
                                    bound = imm12 + 1
                                    break
                        if bound is not None and 2 <= bound <= 512:
                            tbl_off = seg_off + ((i + 2) << 1)
                            targets: list[int] = []
                            ok = True
                            if is_tbh:
                                if tbl_off + bound * 2 <= len(raw):
                                    entries = struct.unpack_from(f"<{bound}H", raw, tbl_off)
                                    for delta in entries:
                                        t = pc + 4 + (delta << 1)
                                        if not _in_exec(t, exec_ranges) or delta == 0:
                                            ok = False
                                            break
                                        targets.append(t)
                                else:
                                    ok = False
                            else:
                                if tbl_off + bound <= len(raw):
                                    entries = raw[tbl_off:tbl_off + bound]
                                    for delta in entries:
                                        t = pc + 4 + (delta << 1)
                                        if not _in_exec(t, exec_ranges) or delta == 0:
                                            ok = False
                                            break
                                        targets.append(t)
                                else:
                                    ok = False
                            if ok and targets:
                                kind = "tbh" if is_tbh else "tbb"
                                caller_idx = sym_at(pc)
                                switch_tables.append({
                                    "va": pc,
                                    "kind": kind,
                                    "count": bound,
                                    "symIdx": caller_idx,
                                    "targets": targets[:32],  # cap preview in tracked summary; full edges in SQLite
                                    "uniqueTargets": len(set(targets)),
                                })
                                for t in targets:
                                    record_edge(pc, t, kind)
                                # Skip past the jump table bytes so data isn't parsed as code!
                                tbl_hws = bound if is_tbh else ((bound + 1) // 2)
                                i += 2 + tbl_hws
                                continue
                    i += 2
                    continue
                elif top5 in (0x1D, 0x1F):  # other 32-bit Thumb-2 instruction
                    i += 2
                    continue
                i += 1

        # Scan explicit ARM-mode functions in Packs 5-6 (e.g. PLT/interworking stubs)
        for alo, ahi in arm_spans:
            for seg_va, seg_off, seg_fsz in exec_segs:
                if seg_va <= alo and ahi <= seg_va + seg_fsz:
                    off0 = seg_off + (alo - seg_va)
                    span = (ahi - alo) & ~3
                    va = alo
                    for (w,) in struct.iter_unpack("<I", raw[off0:off0 + span]):
                        if (w >> 28) != 0xF and (w & 0x0E000000) == 0x0A000000:
                            imm24 = w & 0xFFFFFF
                            if imm24 & 0x800000:
                                imm24 -= 0x1000000
                            dst = (va + 8 + (imm24 << 2)) & 0xFFFFFFFF
                            if _in_exec(dst, exec_ranges):
                                record_edge(va, dst, "bl" if (w & 0x01000000) else "b")
                        va += 4
                    break

    call_graph = sorted(([k[0], k[1], cnt] for k, cnt in call_counts.items()), key=lambda r: (r[0], r[1]))
    return edges, call_graph, switch_tables


# ---------------------------------------------------------------------------
# .rodata string extraction
# ---------------------------------------------------------------------------

HIGH_SIGNAL_RE = re.compile(
    r"(?:^|[/\\._])(?:assets?|guest|data|vfs|pack|png|mp3|ogg|ttf|otf|json|bin|xml|http|https|/api/|Java_|NativeBridge|JNI_|lib[a-z0-9_]+\.|df%d|SCR_|SPR_|IMG_|BG_|EFF_|T_|M_|c/|s/|o/|p/|t/|ms/|mf/|snd/|audio|save|script|font|map|mini|event|scene|sound|touch|render|screen|error|fail|theater|myst|city|room|prey)",
    re.IGNORECASE,
)


def extract_rodata_strings(raw: bytes, meta: dict[str, Any], keep_all: bool, max_tracked: int) -> tuple[list[list[Any]], list[list[Any]]]:
    """Return (all_strings, tracked_strings) as [[va, text], ...]."""
    ro_sec = next((s for s in meta["sections"] if s[0] == ".rodata"), None)
    if not ro_sec:
        return [], []
    sec_va, sec_off, sec_sz = ro_sec[1], ro_sec[2], ro_sec[3]
    blob = raw[sec_off:sec_off + sec_sz]
    all_strs: list[list[Any]] = []
    min_len = 3 if keep_all else 4
    i = 0
    n = len(blob)
    while i < n:
        # Skip non-printable
        while i < n and not (0x20 <= blob[i] <= 0x7E):
            i += 1
        start = i
        while i < n and (0x20 <= blob[i] <= 0x7E or blob[i] in (0x09, 0x0A, 0x0D)):
            i += 1
        if i < n and blob[i] == 0 and (i - start) >= min_len:
            text = blob[start:min(i, start + 240)].decode("ascii", "replace").strip()
            if len(text) >= min_len:
                all_strs.append([sec_va + start, text])
        i += 1

    if keep_all:
        tracked = all_strs[:max_tracked]
    else:
        tracked = [row for row in all_strs if HIGH_SIGNAL_RE.search(row[1])][:max_tracked]
    return all_strs, tracked


# ---------------------------------------------------------------------------
# Generic Dalvik (.dex) parser & disassembler (all 6 APKs)
# ---------------------------------------------------------------------------


def _build_dex_ops() -> tuple[dict[int, tuple[str, str]], dict[str, int]]:
    t: dict[int, tuple[str, str]] = {
        0x00: ("nop", "10x"), 0x01: ("move", "12x"), 0x02: ("move/from16", "22x"), 0x03: ("move/16", "32x"),
        0x04: ("move-wide", "12x"), 0x05: ("move-wide/from16", "22x"), 0x06: ("move-wide/16", "32x"),
        0x07: ("move-object", "12x"), 0x08: ("move-object/from16", "22x"), 0x09: ("move-object/16", "32x"),
        0x0A: ("move-result", "11x"), 0x0B: ("move-result-wide", "11x"), 0x0C: ("move-result-object", "11x"),
        0x0D: ("move-exception", "11x"), 0x0E: ("return-void", "10x"), 0x0F: ("return", "11x"),
        0x10: ("return-wide", "11x"), 0x11: ("return-object", "11x"), 0x12: ("const/4", "11n"),
        0x13: ("const/16", "21s"), 0x14: ("const", "31i"), 0x15: ("const/high16", "21h"),
        0x16: ("const-wide/16", "21s"), 0x17: ("const-wide/32", "31i"), 0x18: ("const-wide", "51l"),
        0x19: ("const-wide/high16", "21h"), 0x1A: ("const-string", "21c"), 0x1B: ("const-string/jumbo", "31c"),
        0x1C: ("const-class", "21c"), 0x1D: ("monitor-enter", "11x"), 0x1E: ("monitor-exit", "11x"),
        0x1F: ("check-cast", "21c"), 0x20: ("instance-of", "22c"), 0x21: ("array-length", "12x"),
        0x22: ("new-instance", "21c"), 0x23: ("new-array", "22c"), 0x24: ("filled-new-array", "35c"),
        0x25: ("filled-new-array/range", "3rc"), 0x26: ("fill-array-data", "31t"), 0x27: ("throw", "11x"),
        0x28: ("goto", "10t"), 0x29: ("goto/16", "20t"), 0x2A: ("goto/32", "30t"), 0x2B: ("packed-switch", "31t"),
        0x2C: ("sparse-switch", "31t"), 0x2D: ("cmpl-float", "23x"), 0x2E: ("cmpg-float", "23x"),
        0x2F: ("cmpl-double", "23x"), 0x30: ("cmpg-double", "23x"), 0x31: ("cmp-long", "23x"),
    }
    for i, n in enumerate(["if-eq", "if-ne", "if-lt", "if-ge", "if-gt", "if-le"]):
        t[0x32 + i] = (n, "22t")
    for i, n in enumerate(["if-eqz", "if-nez", "if-ltz", "if-gez", "if-gtz", "if-lez"]):
        t[0x38 + i] = (n, "21t")
    for i, s in enumerate(["", "-wide", "-object", "-boolean", "-byte", "-char", "-short"]):
        t[0x44 + i] = ("aget" + s, "23x")
        t[0x4B + i] = ("aput" + s, "23x")
        t[0x52 + i] = ("iget" + s, "22c")
        t[0x59 + i] = ("iput" + s, "22c")
        t[0x60 + i] = ("sget" + s, "21c")
        t[0x67 + i] = ("sput" + s, "21c")
    for i, n in enumerate(["invoke-virtual", "invoke-super", "invoke-direct", "invoke-static", "invoke-interface"]):
        t[0x6E + i] = (n, "35c")
        t[0x74 + i] = (n + "/range", "3rc")
    un = [
        "neg-int", "not-int", "neg-long", "not-long", "neg-float", "neg-double", "int-to-long", "int-to-float",
        "int-to-double", "long-to-int", "long-to-float", "long-to-double", "float-to-int", "float-to-long",
        "float-to-double", "double-to-int", "double-to-long", "double-to-float", "int-to-byte", "int-to-char",
        "int-to-short",
    ]
    for i, n in enumerate(un):
        t[0x7B + i] = (n, "12x")
    binop = ["add", "sub", "mul", "div", "rem", "and", "or", "xor", "shl", "shr", "ushr"]
    k = 0x90
    for ty in ("int", "long"):
        for b in binop:
            t[k] = (f"{b}-{ty}", "23x")
            k += 1
    for ty in ("float", "double"):
        for b in binop[:5]:
            t[k] = (f"{b}-{ty}", "23x")
            k += 1
    k = 0xB0
    for ty in ("int", "long"):
        for b in binop:
            t[k] = (f"{b}-{ty}/2addr", "12x")
            k += 1
    for ty in ("float", "double"):
        for b in binop[:5]:
            t[k] = (f"{b}-{ty}/2addr", "12x")
            k += 1
    for i, n in enumerate(["add", "rsub", "mul", "div", "rem", "and", "or", "xor"]):
        t[0xD0 + i] = (f"{n}-int/lit16", "22s")
    for i, n in enumerate(["add", "rsub", "mul", "div", "rem", "and", "or", "xor", "shl", "shr", "ushr"]):
        t[0xD8 + i] = (f"{n}-int/lit8", "22b")
    t[0xFA] = ("invoke-polymorphic", "45cc")
    t[0xFB] = ("invoke-polymorphic/range", "4rcc")
    t[0xFC] = ("invoke-custom", "35c")
    t[0xFD] = ("invoke-custom/range", "3rc")
    t[0xFE] = ("const-method-handle", "21c")
    t[0xFF] = ("const-method-type", "21c")
    sizes = {
        "10x": 1, "12x": 1, "11n": 1, "11x": 1, "10t": 1, "20t": 2, "22x": 2, "21t": 2, "21s": 2, "21h": 2,
        "21c": 2, "23x": 2, "22b": 2, "22t": 2, "22s": 2, "22c": 2, "30t": 3, "32x": 3, "31i": 3, "31t": 3,
        "31c": 3, "35c": 3, "3rc": 3, "51l": 5, "45cc": 4, "4rcc": 4,
    }
    return t, sizes


DEX_OPS, DEX_SIZES = _build_dex_ops()


def _uleb(d: bytes, p: int) -> tuple[int, int]:
    r = 0
    s = 0
    while True:
        b = d[p]
        p += 1
        r |= (b & 0x7F) << s
        if not (b & 0x80):
            return r, p
        s += 7


class DexReader:
    def __init__(self, data: bytes) -> None:
        self.d = data
        (
            self.string_ids_size, self.string_ids_off,
            self.type_ids_size, self.type_ids_off,
            self.proto_ids_size, self.proto_ids_off,
            self.field_ids_size, self.field_ids_off,
            self.method_ids_size, self.method_ids_off,
            self.class_defs_size, self.class_defs_off,
        ) = struct.unpack_from("<12I", data, 0x38)
        self._strings: dict[int, str] = {}

    def string(self, i: int) -> str:
        s = self._strings.get(i)
        if s is None:
            off = struct.unpack_from("<I", self.d, self.string_ids_off + 4 * i)[0]
            _, p = _uleb(self.d, off)
            e = self.d.index(b"\0", p)
            s = self.d[p:e].decode("utf-8", "replace")
            self._strings[i] = s
        return s

    def type(self, i: int) -> str:
        return self.string(struct.unpack_from("<I", self.d, self.type_ids_off + 4 * i)[0])

    def proto(self, i: int) -> str:
        _shorty, ret, params = struct.unpack_from("<III", self.d, self.proto_ids_off + 12 * i)
        plist: list[str] = []
        if params:
            n = struct.unpack_from("<I", self.d, params)[0]
            plist = [self.type(struct.unpack_from("<H", self.d, params + 4 + 2 * k)[0]) for k in range(n)]
        return f"({''.join(plist)}){self.type(ret)}"

    def field_parts(self, i: int) -> tuple[str, str, str]:
        c, t, n = struct.unpack_from("<HHI", self.d, self.field_ids_off + 8 * i)
        return self.type(c), self.string(n), self.type(t)

    def field(self, i: int) -> str:
        c, n, t = self.field_parts(i)
        return f"{c}->{n}:{t}"

    def method_parts(self, i: int) -> tuple[str, str, str]:
        c, p, n = struct.unpack_from("<HHI", self.d, self.method_ids_off + 8 * i)
        return self.type(c), self.string(n), self.proto(p)

    def method(self, i: int) -> str:
        c, n, p = self.method_parts(i)
        return f"{c}->{n}{p}"

    def classes(self):
        for i in range(self.class_defs_size):
            cidx, acc, sup, _ifs, _src, _ann, cdata, _sval = struct.unpack_from("<8I", self.d, self.class_defs_off + 32 * i)
            yield {
                "idx": i,
                "name": self.type(cidx),
                "acc": acc,
                "super": self.type(sup) if sup != 0xFFFFFFFF else None,
                "data": cdata,
            }

    def class_members(self, c: dict[str, Any]) -> tuple[list[list[Any]], list[dict[str, Any]]]:
        if not c["data"]:
            return [], []
        d = self.d
        p = c["data"]
        sf, p = _uleb(d, p)
        inf, p = _uleb(d, p)
        dm, p = _uleb(d, p)
        vm, p = _uleb(d, p)
        fields: list[list[Any]] = []
        for fkind, n in (("s", sf), ("i", inf)):
            idx = 0
            for _ in range(n):
                diff, p = _uleb(d, p)
                idx += diff
                acc, p = _uleb(d, p)
                _, fn, ft = self.field_parts(idx)
                fields.append([fn, ft, acc, fkind])
        methods: list[dict[str, Any]] = []
        for mkind, n in (("direct", dm), ("virtual", vm)):
            idx = 0
            for _ in range(n):
                diff, p = _uleb(d, p)
                idx += diff
                acc, p = _uleb(d, p)
                code, p = _uleb(d, p)
                _cls, mn, mp = self.method_parts(idx)
                info: dict[str, Any] = {
                    "kind": mkind,
                    "name": mn,
                    "proto": mp,
                    "midx": idx,
                    "acc": acc,
                    "codeOff": code,
                }
                if code:
                    regs, ins, outs, _tries, _dbg, insns_size = struct.unpack_from("<HHHHII", d, code)
                    info["regs"] = regs
                    info["ins"] = ins
                    info["outs"] = outs
                    info["insnsSize"] = insns_size
                methods.append(info)
        return fields, methods

    def disasm(self, off: int) -> list[str]:
        _regs, _ins, _outs, _tries, _dbg, size = struct.unpack_from("<HHHHII", self.d, off)
        d = self.d
        base = off + 16
        pos = 0
        out: list[str] = []

        def u16(i: int) -> int:
            return struct.unpack_from("<H", d, base + 2 * i)[0]

        def s16(i: int) -> int:
            return struct.unpack_from("<h", d, base + 2 * i)[0]

        def u32(i: int) -> int:
            return u16(i) | (u16(i + 1) << 16)

        def s32(i: int) -> int:
            v = u32(i)
            return v - (1 << 32) if v & 0x80000000 else v

        while pos < size:
            w = u16(pos)
            op = w & 0xFF
            if w in (0x0100, 0x0200, 0x0300):
                if w == 0x0100:
                    n = u16(pos + 1)
                    first = s32(pos + 2)
                    tg = [s32(pos + 4 + 2 * k) for k in range(n)]
                    out.append(f"{pos:04x}: packed-switch-payload first={first} targets={tg}")
                    pos += 4 + 2 * n
                elif w == 0x0200:
                    n = u16(pos + 1)
                    keys = [s32(pos + 2 + 2 * k) for k in range(n)]
                    tg = [s32(pos + 2 + 2 * n + 2 * k) for k in range(n)]
                    out.append(f"{pos:04x}: sparse-switch-payload {dict(zip(keys, tg))}")
                    pos += 2 + 4 * n
                else:
                    width = u16(pos + 1)
                    n = u32(pos + 2)
                    out.append(f"{pos:04x}: fill-array-data-payload width={width} n={n}")
                    pos += 4 + (width * n + 1) // 2
                continue
            name, fmt = DEX_OPS.get(op, (f"op{op:02x}", "10x"))
            sz = DEX_SIZES[fmt]
            a = (w >> 8) & 0xF
            b = (w >> 12) & 0xF
            aa = (w >> 8) & 0xFF
            txt = ""
            if fmt == "12x":
                txt = f"v{a}, v{b}"
            elif fmt == "11n":
                v = b - 16 if b & 8 else b
                txt = f"v{a}, #{v}"
            elif fmt == "11x":
                txt = f"v{aa}"
            elif fmt == "10t":
                v = aa - 256 if aa & 0x80 else aa
                txt = f":{pos + v:04x}"
            elif fmt == "20t":
                txt = f":{pos + s16(pos + 1):04x}"
            elif fmt == "22x":
                txt = f"v{aa}, v{u16(pos + 1)}"
            elif fmt == "21t":
                txt = f"v{aa}, :{pos + s16(pos + 1):04x}"
            elif fmt == "21s":
                txt = f"v{aa}, #{s16(pos + 1)}"
            elif fmt == "21h":
                v = s16(pos + 1)
                txt = f"v{aa}, #{v}<<{16 if name == 'const/high16' else 48}"
            elif fmt == "21c":
                k = u16(pos + 1)
                if name.startswith("const-string"):
                    txt = f'v{aa}, "{self.string(k)}"'
                elif name in ("const-class", "check-cast", "new-instance"):
                    txt = f"v{aa}, {self.type(k)}"
                elif name.startswith("sget") or name.startswith("sput"):
                    txt = f"v{aa}, {self.field(k)}"
                else:
                    txt = f"v{aa}, @{k}"
            elif fmt == "23x":
                txt = f"v{aa}, v{u16(pos + 1) & 0xFF}, v{u16(pos + 1) >> 8}"
            elif fmt == "22b":
                v = u16(pos + 1) >> 8
                v = v - 256 if v & 0x80 else v
                txt = f"v{aa}, v{u16(pos + 1) & 0xFF}, #{v}"
            elif fmt == "22t":
                txt = f"v{a}, v{b}, :{pos + s16(pos + 1):04x}"
            elif fmt == "22s":
                txt = f"v{a}, v{b}, #{s16(pos + 1)}"
            elif fmt == "22c":
                k = u16(pos + 1)
                if name.startswith("iget") or name.startswith("iput"):
                    txt = f"v{a}, v{b}, {self.field(k)}"
                else:
                    txt = f"v{a}, v{b}, {self.type(k)}"
            elif fmt == "30t":
                txt = f":{pos + s32(pos + 1):04x}"
            elif fmt == "32x":
                txt = f"v{u16(pos + 1)}, v{u16(pos + 2)}"
            elif fmt == "31i":
                txt = f"v{aa}, #{s32(pos + 1)}"
            elif fmt == "31t":
                txt = f"v{aa}, :{pos + s32(pos + 1):04x}"
            elif fmt == "31c":
                txt = f'v{aa}, "{self.string(u32(pos + 1))}"'
            elif fmt == "35c":
                cnt = (w >> 12) & 0xF
                k = u16(pos + 1)
                r = u16(pos + 2)
                regs = [r & 0xF, (r >> 4) & 0xF, (r >> 8) & 0xF, (r >> 12) & 0xF, a][:cnt]
                ref = self.type(k) if name.startswith("filled-new-array") else self.method(k)
                txt = "{" + ", ".join(f"v{x}" for x in regs) + "}, " + ref
            elif fmt == "3rc":
                cnt = aa
                k = u16(pos + 1)
                first = u16(pos + 2)
                ref = self.type(k) if name.startswith("filled-new-array") else self.method(k)
                txt = "{" + ", ".join(f"v{first + i}" for i in range(cnt)) + "}, " + ref
            elif fmt == "51l":
                v = u16(pos + 1) | (u16(pos + 2) << 16) | (u16(pos + 3) << 32) | (u16(pos + 4) << 48)
                txt = f"v{aa}, #{v if v < (1 << 63) else v - (1 << 64)}"
            out.append(f"{pos:04x}: {name} {txt}".rstrip())
            pos += sz
        return out


def _jni_mangle_part(text: str) -> str:
    return text.replace("_", "_1").replace("$", "_00024")


def expected_jni_name(class_desc: str, method_name: str) -> str:
    inner = class_desc[1:-1] if class_desc.startswith("L") and class_desc.endswith(";") else class_desc
    parts = [_jni_mangle_part(p) for p in inner.split("/")]
    return "Java_" + "_".join(parts) + "_" + _jni_mangle_part(method_name)


def extract_dex_bridge(
    dex_path: Path,
    pack_id: int,
    package_prefix: str,
    bridge_jni_exports: list[list[Any]],
    full_cache_path: Path,
) -> tuple[dict[str, Any], dict[str, Any]]:
    with dex_path.open("rb") as f:
        data = f.read()
    dex_sha = hashlib.sha256(data).hexdigest()
    dx = DexReader(data)

    jni_by_name = {row[2]: (row[0], row[1], row[2]) for row in bridge_jni_exports}
    host_classes: list[dict[str, Any]] = []
    jni_bindings: list[dict[str, Any]] = []
    host_disasm: dict[str, dict[str, list[str]]] = {}
    full_disasm: dict[str, dict[str, list[str]]] = {}
    native_count = 0

    for c in dx.classes():
        cname = c["name"]
        if not cname.startswith("Lio/github/kimd0/"):
            continue
        fields, methods = dx.class_members(c)
        short = cname.rsplit("/", 1)[-1].rstrip(";")
        include_tracked_disasm = pack_id <= 4 or any(h in short for h in HOST_DISASM_HINTS)

        cls_disasm_tracked: dict[str, list[str]] = {}
        cls_disasm_full: dict[str, list[str]] = {}

        for m in methods:
            if m["acc"] & 0x0100:  # ACC_NATIVE
                native_count += 1
                exp = expected_jni_name(cname, m["name"])
                hit = jni_by_name.get(exp)
                if hit is None:
                    # Try overloaded JNI prefix match (Java_pkg_Cls_method__...)
                    for jname, jval in jni_by_name.items():
                        if jname.startswith(exp + "__") or jname.endswith("_" + _jni_mangle_part(m["name"])):
                            hit = jval
                            break
                jni_bindings.append({
                    "className": cname,
                    "methodName": m["name"],
                    "proto": m["proto"],
                    "midx": m["midx"],
                    "expectedJniSymbol": exp,
                    "bridgeSymbol": hit[2] if hit else None,
                    "bridgeVa": hit[0] if hit else None,
                    "bridgeSize": hit[1] if hit else None,
                })
            elif m["codeOff"]:
                lines = dx.disasm(m["codeOff"])
                mkey = f"{m['name']}{m['proto']}"
                cls_disasm_full[mkey] = lines
                if include_tracked_disasm and len(lines) <= 400:
                    cls_disasm_tracked[mkey] = lines

        host_classes.append({
            "name": cname,
            "super": c["super"],
            "acc": c["acc"],
            "fields": fields,
            "methods": methods,
        })
        if cls_disasm_tracked:
            host_disasm[cname] = cls_disasm_tracked
        if cls_disasm_full:
            full_disasm[cname] = cls_disasm_full

    # Write full host DEX disassembly to local .cache/apk-kb/
    write_minified_json(full_cache_path, {
        "format": KB_FORMAT,
        "pack": pack_id,
        "dexSha256": dex_sha,
        "classes": host_classes,
        "disasm": full_disasm,
    })

    summary = {
        "format": KB_FORMAT,
        "pack": pack_id,
        "dexBytes": len(data),
        "dexSha256": dex_sha,
        "packagePrefix": package_prefix,
        "stats": {
            "totalClasses": dx.class_defs_size,
            "totalMethods": dx.method_ids_size,
            "totalStrings": dx.string_ids_size,
            "hostClasses": len(host_classes),
            "nativeMethods": native_count,
            "matchedJniBindings": sum(1 for j in jni_bindings if j["bridgeVa"] is not None),
        },
        "jniBindings": jni_bindings,
        "classes": host_classes,
        "hostDisasm": host_disasm,
    }
    dex_meta = {
        "entry": "classes.dex",
        "bytes": len(data),
        "sha256": dex_sha,
        "classCount": dx.class_defs_size,
        "methodCount": dx.method_ids_size,
        "stringCount": dx.string_ids_size,
        "packagePrefix": package_prefix,
        "hostClassCount": len(host_classes),
        "nativeMethodCount": native_count,
        "matchedJniCount": summary["stats"]["matchedJniBindings"],
    }
    return summary, dex_meta


# ---------------------------------------------------------------------------
# SQLite full edge & string index builder (.cache/apk-kb/ropN/edges-full.sqlite)
# ---------------------------------------------------------------------------


def write_edges_sqlite(
    db_path: Path,
    symbols_by_role: dict[str, list[list[Any]]],
    edges_by_role: dict[str, list[tuple[int, int, str, int, int]]],
    strings_by_role: dict[str, list[list[Any]]],
) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = db_path.with_suffix(".sqlite.tmp")
    if tmp.exists():
        tmp.unlink()
    conn = sqlite3.connect(str(tmp))
    try:
        cur = conn.cursor()
        cur.execute("PRAGMA journal_mode=OFF")
        cur.execute("PRAGMA synchronous=OFF")
        cur.execute(
            "CREATE TABLE symbols (bin TEXT NOT NULL, va INTEGER NOT NULL, size INTEGER NOT NULL, "
            "name TEXT NOT NULL, mode TEXT NOT NULL, src TEXT NOT NULL, kind TEXT NOT NULL)"
        )
        cur.execute(
            "CREATE TABLE edges (bin TEXT NOT NULL, src_va INTEGER NOT NULL, dst_va INTEGER NOT NULL, "
            "kind TEXT NOT NULL, caller_va INTEGER NOT NULL, callee_va INTEGER NOT NULL)"
        )
        cur.execute("CREATE TABLE strings (bin TEXT NOT NULL, va INTEGER NOT NULL, text TEXT NOT NULL)")
        for role, syms in symbols_by_role.items():
            cur.executemany(
                "INSERT INTO symbols VALUES (?,?,?,?,?,?,?)",
                ((role, s[0], s[1], s[2], s[3], s[4], s[5]) for s in syms),
            )
        for role, ed in edges_by_role.items():
            cur.executemany(
                "INSERT INTO edges VALUES (?,?,?,?,?,?)",
                ((role, e[0], e[1], e[2], e[3], e[4]) for e in ed),
            )
        for role, strs in strings_by_role.items():
            cur.executemany(
                "INSERT INTO strings VALUES (?,?,?)",
                ((role, s[0], s[1]) for s in strs),
            )
        cur.execute("CREATE INDEX idx_edges_dst ON edges(bin, dst_va)")
        cur.execute("CREATE INDEX idx_edges_src ON edges(bin, src_va)")
        cur.execute("CREATE INDEX idx_edges_callee ON edges(bin, callee_va)")
        cur.execute("CREATE INDEX idx_symbols_va ON symbols(bin, va)")
        cur.execute("CREATE INDEX idx_strings_va ON strings(bin, va)")
        conn.commit()
    finally:
        conn.close()
    os.replace(tmp, db_path)


# ---------------------------------------------------------------------------
# Per-pack orchestration
# ---------------------------------------------------------------------------


def build_pack(root: Path, apk_dir: Path, pack_id: int, force: bool = False) -> dict[str, Any]:
    spec = PACK_SPECS[pack_id]
    slug = spec["slug"]
    apk_path = apk_dir / spec["apk"]
    if not apk_path.exists():
        raise FileNotFoundError(f"Pack {pack_id} APK not found: {apk_path}")

    kb_dir = root / "reference" / "kb" / slug
    cache_dir = root / ".cache" / "apk-kb" / slug
    bin_dir = cache_dir / "binaries"
    kb_dir.mkdir(parents=True, exist_ok=True)
    bin_dir.mkdir(parents=True, exist_ok=True)

    # 1. Stream APK SHA-256 (O(1 MiB) RAM)
    apk_bytes, apk_sha = sha256_file(apk_path)

    # Incremental skip check if existing KB + cache already match APK SHA-256
    manifest_path = kb_dir / "manifest.json"
    if not force and manifest_path.exists():
        try:
            with manifest_path.open("r", encoding="utf-8") as f:
                existing = json.load(f)
            if (
                existing.get("format") == KB_FORMAT
                and existing.get("apk", {}).get("sha256") == apk_sha
                and (cache_dir / "edges-full.sqlite").exists()
                and all((kb_dir / fn).exists() for fn in ("symbols.json", "dwarf.json", "dex-bridge.json", "strings.json", "xrefs-summary.json"))
                and all((root / g["cachePath"]).exists() for g in existing.get("guests", []))
                and (root / existing["bridge"]["cachePath"]).exists()
                and (root / existing["dex"]["cachePath"]).exists()
            ):
                return {"pack": pack_id, "skipped": True, "apkSha256": apk_sha}
        except Exception:
            pass

    # 2. Stream APK members using zipfile (never read whole APK into RAM)
    guests_meta: list[dict[str, Any]] = []
    extra_assets: list[dict[str, Any]] = []
    known_entries = {spec["container"], spec["bridge"], "classes.dex", "AndroidManifest.xml"}
    for _role, entry, _ref_path in spec["guests"]:
        known_entries.add(entry)

    with zipfile.ZipFile(apk_path, "r") as zf:
        container_bytes, container_sha = sha256_zip_member(zf, spec["container"])

        guest_files: list[tuple[str, str, Path, int, str, str | None]] = []
        for role, entry, ref_asset_path in spec["guests"]:
            dst = bin_dir / Path(entry).name
            g_bytes, g_sha = extract_zip_member(zf, entry, dst)
            guest_files.append((role, entry, dst, g_bytes, g_sha, ref_asset_path))

        bridge_dst = bin_dir / Path(spec["bridge"]).name
        bridge_bytes, bridge_sha = extract_zip_member(zf, spec["bridge"], bridge_dst)

        dex_dst = bin_dir / "classes.dex"
        dex_bytes, dex_sha = extract_zip_member(zf, "classes.dex", dex_dst)

        with zf.open("AndroidManifest.xml", "r") as mf:
            axml_raw = mf.read()
        android_meta = parse_axml_meta(axml_raw)

        for info in sorted(zf.infolist(), key=lambda x: x.filename):
            name = info.filename
            if name in known_entries:
                continue
            if name.startswith(("META-INF/", "assets/licenses/", "kotlin/")):
                continue
            if info.is_dir():
                continue
            eb, esha = sha256_zip_member(zf, name)
            extra_assets.append({"entry": name, "bytes": eb, "sha256": esha})

    # 3. Parse guest ELFs + bridge ELF (symbols, strings, xrefs)
    symbols_doc: dict[str, Any] = {
        "format": KB_FORMAT,
        "pack": pack_id,
        "fields": ["va", "size", "name", "mode", "src", "kind"],
        "modeLegend": {"a": "arm", "t": "thumb", "6": "aarch64"},
        "srcLegend": {"s": "symtab", "d": "dynsym"},
        "kindLegend": {"f": "func", "o": "obj", "j": "jni", "u": "other"},
        "binaries": {},
    }
    strings_doc: dict[str, Any] = {
        "format": KB_FORMAT,
        "pack": pack_id,
        "fields": ["va", "text"],
        "binaries": {},
    }
    xrefs_doc: dict[str, Any] = {
        "format": KB_FORMAT,
        "pack": pack_id,
        "callGraphFields": ["callerSymIdx", "calleeSymIdx", "count"],
        "binaries": {},
    }

    symbols_for_sqlite: dict[str, list[list[Any]]] = {}
    edges_for_sqlite: dict[str, list[tuple[int, int, str, int, int]]] = {}
    strings_for_sqlite: dict[str, list[list[Any]]] = {}

    for role, entry, g_path, g_bytes, g_sha, ref_asset_path in guest_files:
        meta, defined, imports, jni_exp, raw = parse_elf_symbols_and_layout(g_path, "arm32")
        edges, call_graph, switch_tables = scan_xrefs(raw, meta, defined)
        keep_all_strs = pack_id <= 4
        max_strs = 3500 if pack_id <= 4 else 2500
        all_strs, tracked_strs = extract_rodata_strings(raw, meta, keep_all=keep_all_strs, max_tracked=max_strs)

        symbols_doc["binaries"][role] = {
            "entry": entry,
            "sha256": g_sha,
            "arch": "arm32",
            "dominantMode": meta["dominantMode"],
            "symtabCount": meta["symtabCount"],
            "dynsymCount": meta["dynsymCount"],
            "symbols": defined,
            "imports": imports,
        }
        strings_doc["binaries"][role] = {
            "totalCount": len(all_strs),
            "trackedCount": len(tracked_strs),
            "strings": tracked_strs,
        }
        xrefs_doc["binaries"][role] = {
            "stats": {
                "totalEdges": len(edges),
                "callGraphEdges": len(call_graph),
                "switchTables": len(switch_tables),
            },
            "callGraph": call_graph,
            "switchTables": switch_tables,
        }
        symbols_for_sqlite[role] = defined
        edges_for_sqlite[role] = edges
        strings_for_sqlite[role] = all_strs

        g_entry_meta: dict[str, Any] = {
            "role": role,
            "entry": entry,
            "cachePath": g_path.relative_to(root).as_posix(),
            "bytes": g_bytes,
            "sha256": g_sha,
            "arch": "arm32",
            "entryPoint": meta["entryPoint"],
            "dominantMode": meta["dominantMode"],
            "symtabCount": meta["symtabCount"],
            "dynsymCount": meta["dynsymCount"],
            "definedCount": meta["definedCount"],
            "armFuncs": meta["armFuncs"],
            "thumbFuncs": meta["thumbFuncs"],
            "dwarfSections": [d["name"] for d in meta["dwarfSections"]],
        }
        if ref_asset_path:
            ref_abs = root / ref_asset_path
            if ref_abs.exists():
                rb, rsha = sha256_file(ref_abs)
                g_entry_meta["referenceAssetPath"] = ref_asset_path
                g_entry_meta["referenceAssetMatch"] = (rb == g_bytes and rsha == g_sha)
        guests_meta.append(g_entry_meta)

    # Bridge AArch64 .so
    b_meta, b_defined, b_imports, b_jni, b_raw = parse_elf_symbols_and_layout(bridge_dst, "aarch64")
    b_edges, b_call_graph, b_switches = scan_xrefs(b_raw, b_meta, b_defined)
    b_all_strs, b_tracked_strs = extract_rodata_strings(b_raw, b_meta, keep_all=False, max_tracked=1500)

    symbols_doc["binaries"]["bridge"] = {
        "entry": spec["bridge"],
        "sha256": bridge_sha,
        "arch": "aarch64",
        "dominantMode": "aarch64",
        "symtabCount": b_meta["symtabCount"],
        "dynsymCount": b_meta["dynsymCount"],
        "jniExports": b_jni,
        "symbols": b_defined,
        "imports": b_imports,
    }
    strings_doc["binaries"]["bridge"] = {
        "totalCount": len(b_all_strs),
        "trackedCount": len(b_tracked_strs),
        "strings": b_tracked_strs,
    }
    xrefs_doc["binaries"]["bridge"] = {
        "stats": {
            "totalEdges": len(b_edges),
            "callGraphEdges": len(b_call_graph),
            "switchTables": len(b_switches),
        },
        "callGraph": b_call_graph,
        "switchTables": b_switches,
    }
    symbols_for_sqlite["bridge"] = b_defined
    edges_for_sqlite["bridge"] = b_edges
    strings_for_sqlite["bridge"] = b_all_strs

    bridge_meta = {
        "role": "bridge",
        "entry": spec["bridge"],
        "cachePath": bridge_dst.relative_to(root).as_posix(),
        "bytes": bridge_bytes,
        "sha256": bridge_sha,
        "arch": "aarch64",
        "entryPoint": b_meta["entryPoint"],
        "symtabCount": b_meta["symtabCount"],
        "dynsymCount": b_meta["dynsymCount"],
        "definedCount": b_meta["definedCount"],
        "importCount": b_meta["importCount"],
        "jniExportsCount": b_meta["jniExportsCount"],
    }

    # 4. DWARF summary (Packs 1-4; stripped marker for Packs 5-6)
    primary_guest_path = guest_files[0][2]
    dwarf_doc = extract_dwarf_summary(primary_guest_path, pack_id)

    # 5. DEX & JNI host bridge
    dex_doc, dex_meta = extract_dex_bridge(
        dex_dst,
        pack_id,
        spec["package_prefix"],
        b_jni,
        cache_dir / "dex-full.json",
    )
    dex_meta["cachePath"] = dex_dst.relative_to(root).as_posix()

    # 6. Write full local SQLite index (.cache/apk-kb/ropN/edges-full.sqlite)
    write_edges_sqlite(
        cache_dir / "edges-full.sqlite",
        symbols_for_sqlite,
        edges_for_sqlite,
        strings_for_sqlite,
    )

    # 7. Write tracked JSONs in reference/kb/ropN/
    write_minified_json(kb_dir / "symbols.json", symbols_doc)
    write_minified_json(kb_dir / "dwarf.json", dwarf_doc)
    write_minified_json(kb_dir / "dex-bridge.json", dex_doc)
    write_minified_json(kb_dir / "strings.json", strings_doc)
    write_minified_json(kb_dir / "xrefs-summary.json", xrefs_doc)

    # Cross-check against reference/assets/ropN/manifest.json
    ref_manifest_rel = f"reference/assets/{slug}/manifest.json"
    ref_manifest_abs = root / ref_manifest_rel
    ref_binding: dict[str, Any] = {"manifestPath": ref_manifest_rel}
    if ref_manifest_abs.exists():
        with ref_manifest_abs.open("r", encoding="utf-8") as f:
            rm = json.load(f)
        src_apk = rm.get("source", {}).get("apk", {})
        src_cont = rm.get("source", {}).get("container", {})
        ref_binding.update({
            "format": rm.get("format"),
            "apkSha256Match": src_apk.get("sha256") == apk_sha and src_apk.get("bytes") == apk_bytes,
            "containerSha256Match": src_cont.get("sha256") == container_sha and src_cont.get("bytes") == container_bytes,
            "entryCount": len(rm.get("entries", [])),
            "runtimeRoot": rm.get("runtime", {}).get("root"),
            "runtimeFileCount": len(rm.get("runtime", {}).get("files", {})),
        })

    manifest_doc = {
        "format": KB_FORMAT,
        "pack": pack_id,
        "slug": slug,
        "apk": {"name": spec["apk"], "bytes": apk_bytes, "sha256": apk_sha},
        "container": {"entry": spec["container"], "bytes": container_bytes, "sha256": container_sha},
        "referenceAssets": ref_binding,
        "guests": guests_meta,
        "bridge": bridge_meta,
        "dex": dex_meta,
        "androidManifest": android_meta,
        "extraApkAssets": extra_assets,
        "kbFiles": {},  # populated by build.mjs after opcodes-and-formats & assets-index
    }
    write_minified_json(manifest_path, manifest_doc)

    return {
        "pack": pack_id,
        "skipped": False,
        "apkSha256": apk_sha,
        "containerSha256": container_sha,
        "guests": [(g["role"], g["definedCount"], g["sha256"][:12]) for g in guests_meta],
        "bridgeDefined": bridge_meta["definedCount"],
        "jniMatched": dex_meta["matchedJniCount"],
        "jniTotal": dex_meta["nativeMethodCount"],
        "dwarfFuncs": len(dwarf_doc.get("functions", [])),
        "dwarfStructs": len(dwarf_doc.get("structs", [])),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Extract 6-APK native/DEX/DWARF/xref KB")
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--apk-dir", type=Path, default=None)
    parser.add_argument("--pack", default="all")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)

    root = args.root.resolve()
    apk_dir = args.apk_dir.resolve() if args.apk_dir else root
    if args.pack == "all":
        packs = [1, 2, 3, 4, 5, 6]
    else:
        packs = [int(p.strip()) for p in args.pack.split(",") if p.strip()]

    results = []
    for p in packs:
        results.append(build_pack(root, apk_dir, p, force=args.force))
    print(json.dumps({"ok": True, "packs": results}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
