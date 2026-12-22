#!/usr/bin/env python3
"""Independent Pack 6 form source audit.

Reads the gameui and sprite containers from the local offline pack.
Decodes both containers with the Pack 6 raster helpers.
Verifies the staged containers and staged blobs byte for byte against
the packed members and their decoded children.
Importing this module performs no file I/O.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PACK = ROOT / ".analysis" / "rop6" / "native" / "assets" / "game" / "city2.offline.pack"
DEFAULT_ASSETS = ROOT / "public" / "assets6"

__all__ = [
    "DEFAULT_ASSETS",
    "DEFAULT_PACK",
    "FORM_COUNT",
    "build_audit",
    "load_form_blobs",
    "main",
]

FORM_COUNT = 56
_CHUNK_BYTES = 1024 * 1024
_MAX_CONTROLS = 10000
_MAX_DEPTH = 512
_GAMEUI_HEADER_SIZE = 0x1C
_KNOWN_KINDS = frozenset((0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 15, 16, 17, 18))
_CONTAINER_TABLE = {9: 0x20, 10: 0x20, 15: 0x20, 18: 0x18}
_FONT_STAGED_REL = Path("fonts") / "NanumBarunGothic.ttf"
_FONT_NATIVE_REL = Path(".analysis") / "rop6" / "native" / "assets" / "NanumBarunGothic.png"
_FONT_APK_ENTRY = "assets/NanumBarunGothic.png"
_APK_PACK_ENTRY = "assets/game/city2.offline.pack"
_APK_ELF_ENTRIES = (
    "assets/guest/libmyst2.original.4a6c17d3.arm32",
    "assets/guest/libmyst2.theater.5579f076.arm32",
)


def _read_file(path, label):
    """Read one required file or raise ValueError naming the label."""
    try:
        return Path(path).read_bytes()
    except FileNotFoundError as exc:
        raise ValueError(f"{label} missing at {path}") from exc
    except OSError as exc:
        raise ValueError(f"{label} unreadable at {path} ({exc})") from exc


def _check_equal(label, pack_bytes, web_bytes):
    """Raise ValueError when two byte strings differ."""
    if pack_bytes != web_bytes:
        raise ValueError(
            f"{label} byte mismatch pack {len(pack_bytes)} bytes web {len(web_bytes)} bytes"
        )


def _sha256_bytes(data):
    """Return the SHA-256 hex digest of one byte string."""
    return hashlib.sha256(data).hexdigest()


def _update_digest(digest, label, data):
    """Add one labelled blob to a running SHA-256 digest."""
    digest.update(str(label).encode("ascii"))
    digest.update(struct.pack("<Q", len(data)))
    digest.update(data)


def _file_digest(path, label):
    """Return size and SHA-256 for one file using streaming reads."""
    digest = hashlib.sha256()
    total = 0
    try:
        with Path(path).open("rb") as handle:
            while True:
                chunk = handle.read(_CHUNK_BYTES)
                if not chunk:
                    break
                total += len(chunk)
                digest.update(chunk)
    except FileNotFoundError as exc:
        raise ValueError(f"{label} missing at {path}") from exc
    except OSError as exc:
        raise ValueError(f"{label} unreadable at {path} ({exc})") from exc
    return total, digest.hexdigest()


def _zip_member_count(archive, name, label):
    """Return how often one zip member name occurs."""
    count = archive.namelist().count(name)
    if count > 1:
        raise ValueError(f"{label} member {name} duplicate in archive ({count})")
    return count


def _zip_member_digest(archive, name, label):
    """Return size and SHA-256 for one zip member using streaming reads."""
    if _zip_member_count(archive, name, label) == 0:
        raise ValueError(f"{label} member {name} missing from archive")
    digest = hashlib.sha256()
    total = 0
    with archive.open(name, "r") as handle:
        while True:
            chunk = handle.read(_CHUNK_BYTES)
            if not chunk:
                break
            total += len(chunk)
            digest.update(chunk)
    return total, digest.hexdigest()


def _read_pack_member(pack_path, filename="gameui.png"):
    """Read exactly one named member from the offline pack zip."""
    label = f"pack {pack_path} member {filename}"
    if not Path(pack_path).is_file():
        raise ValueError(f"{label} missing pack file at {pack_path}")
    try:
        with zipfile.ZipFile(pack_path) as archive:
            found = archive.namelist().count(filename)
            if found == 0:
                raise ValueError(f"{label} missing from pack")
            if found > 1:
                raise ValueError(f"{label} duplicate in pack ({found})")
            return archive.read(filename)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"{label} malformed or unreadable zip pack ({exc})") from exc


def _import_raster():
    """Import the Pack 6 container helpers without import time I/O."""
    here = str(Path(__file__).resolve().parent)
    if here not in sys.path:
        sys.path.insert(0, here)
    try:
        from pack6_ref_raster import _decode_entry, _parse_container
    except Exception as exc:
        raise ValueError(f"pack6_ref_raster unavailable ({exc})") from exc
    return _parse_container, _decode_entry


def _decode_gameui(container, parse_container, decode_entry):
    """Decode the gameui info blob and all 56 form blobs from a container."""
    try:
        root = parse_container(container)
    except Exception as exc:
        raise ValueError(f"malformed gameui.png container ({exc})") from exc
    if not isinstance(root, dict) or root.get("type") != 0:
        raise ValueError("malformed gameui.png container root is not a dir")
    children = root.get("children")
    if not isinstance(children, (list, tuple)) or len(children) != 2:
        got = len(children) if isinstance(children, (list, tuple)) else None
        raise ValueError(f"malformed gameui.png container root children length {got} != 2")
    info_entry, forms_dir = children
    if not isinstance(info_entry, dict) or info_entry.get("type") != 1 or info_entry.get("file") is None:
        raise ValueError("malformed gameui.png container child 0 is not an info file")
    if not isinstance(forms_dir, dict) or forms_dir.get("type") != 0:
        raise ValueError("malformed gameui.png container child 1 is not a dir")
    form_entries = forms_dir.get("children")
    if not isinstance(form_entries, (list, tuple)) or len(form_entries) != FORM_COUNT:
        got = len(form_entries) if isinstance(form_entries, (list, tuple)) else None
        raise ValueError(f"malformed gameui.png container forms dir children length {got} != {FORM_COUNT}")
    for index, entry in enumerate(form_entries):
        if not isinstance(entry, dict) or entry.get("type") != 1 or entry.get("file") is None:
            raise ValueError(f"malformed gameui.png container form child {index} is not a file")
    decoded = []
    for index, entry in enumerate([info_entry, *form_entries]):
        try:
            decoded.append(decode_entry(container, entry))
        except Exception as exc:
            raise ValueError(f"malformed gameui.png container child {index} decode failed ({exc})") from exc
    info = decoded[0]
    if len(info) < 12:
        raise ValueError(f"malformed gameui info blob {len(info)} bytes < 12")
    count = struct.unpack_from("<I", info, 0)[0]
    if count != FORM_COUNT:
        raise ValueError(f"gameui info form count {count} != {FORM_COUNT}")
    return decoded


def _verify_web_blobs(assets_dir, decoded):
    """Verify staged gameui blobs against decoded container children."""
    blobs_dir = Path(assets_dir) / "blobs" / "gameui.png"
    _check_equal(
        "gameui info blob 0.bin pack vs web",
        decoded[0],
        _read_file(blobs_dir / "0.bin", "web gameui info blob"),
    )
    for form_id in range(1, FORM_COUNT + 1):
        name = f"1_{form_id - 1}.bin"
        _check_equal(
            f"gameui form {form_id} blob {name} pack vs web",
            decoded[form_id],
            _read_file(blobs_dir / name, f"web gameui form blob {name}"),
        )


def _load_gameui(pack_path, assets_dir):
    """Load and verify gameui data returning info blobs and hashes."""
    pack, assets = Path(pack_path), Path(assets_dir)
    container = _read_pack_member(pack)
    _check_equal(
        "gameui.png pack member vs web container",
        container,
        _read_file(assets / "containers" / "gameui.png", "web gameui container"),
    )
    parse_container, decode_entry = _import_raster()
    decoded = _decode_gameui(container, parse_container, decode_entry)
    _verify_web_blobs(assets, decoded)
    blobs = {form_id: decoded[form_id] for form_id in range(1, FORM_COUNT + 1)}
    return {
        "info": decoded[0],
        "blobs": blobs,
        "containerSha256": _sha256_bytes(container),
    }


def load_form_blobs(pack_path=DEFAULT_PACK, assets_dir=DEFAULT_ASSETS):
    """Return Pack 6 form blobs keyed by form id from 1 to 56.

    The packed gameui container and the staged container must match
    byte for byte. Every staged gameui blob must match the decoded
    container child with the same index. Missing files and malformed
    containers and byte mismatches raise ValueError.
    """
    return _load_gameui(pack_path, assets_dir)["blobs"]


def _iter_controls(blob, form_id):
    """Yield offset and kind pairs in pre-order for one form blob."""
    location = f"form {form_id}"
    if len(blob) < _GAMEUI_HEADER_SIZE:
        raise ValueError(f"{location} short form header truncated {len(blob)} bytes")
    count = blob[0x14]
    if _GAMEUI_HEADER_SIZE + count * 2 > len(blob):
        raise ValueError(f"{location} top child table {count} past {len(blob)} bytes")
    offsets = struct.unpack_from(f"<{count}H", blob, _GAMEUI_HEADER_SIZE)
    stack = [(at, 0, False) for at in reversed(offsets)]
    chain = set()
    visits = 0
    while stack:
        at, depth, is_exit = stack.pop()
        if is_exit:
            chain.discard(at)
            continue
        place = f"{location} @{at}"
        if depth > _MAX_DEPTH:
            raise ValueError(f"{place} expansion guard depth {depth} > {_MAX_DEPTH}")
        visits += 1
        if visits > _MAX_CONTROLS:
            raise ValueError(f"{location} expansion guard over {_MAX_CONTROLS} controls")
        if at in chain:
            raise ValueError(f"{place} record-cycle containment cycle")
        if at < 0 or at + 20 > len(blob):
            raise ValueError(f"{place} truncated base record past {len(blob)} bytes")
        kind = blob[at + 6]
        if kind not in _KNOWN_KINDS:
            raise ValueError(f"{place} unknown-control-kind {kind}")
        children = None
        table_at = _CONTAINER_TABLE.get(kind)
        if table_at is not None:
            if at + table_at > len(blob):
                raise ValueError(f"{place} truncated container header past {len(blob)} bytes")
            child_count = blob[at + 0x14]
            if at + table_at + child_count * 2 > len(blob):
                raise ValueError(f"{place} truncated child table {child_count} past {len(blob)} bytes")
            children = struct.unpack_from(f"<{child_count}H", blob, at + table_at)
        elif kind == 3:
            if at + 0x18 > len(blob):
                raise ValueError(f"{place} truncated sprite tail past {len(blob)} bytes")
        elif kind == 4:
            if at + 0x28 > len(blob):
                raise ValueError(f"{place} truncated sprite-group tail past {len(blob)} bytes")
        yield at, kind
        if children is not None:
            chain.add(at)
            stack.append((at, 0, True))
            stack.extend((child, depth + 1, False) for child in reversed(children))


def _collect_sprite_references(blobs):
    """Collect sprite references from every form blob.

    A reference is a tuple of form id and record offset and slot label
    and sprite set number and sprite data index. Slot label is -1 for
    kind 3 records and 0 to 4 for kind 4 records.
    """
    references = []
    empty_slots = 0
    without_data = 0
    control_count = 0
    for form_id in range(1, FORM_COUNT + 1):
        blob = blobs[form_id]
        for at, kind in _iter_controls(blob, form_id):
            control_count += 1
            pairs = []
            if kind == 3:
                pairs.append((-1, struct.unpack_from("<hh", blob, at + 0x14)))
            elif kind == 4:
                for slot in range(5):
                    pairs.append((slot, struct.unpack_from("<hh", blob, at + 0x14 + slot * 4)))
            for slot, pair in pairs:
                set_no, data_idx = pair
                if set_no == -1 and data_idx == -1:
                    empty_slots += 1
                    continue
                if set_no < 0 or data_idx < -1:
                    raise ValueError(
                        f"form {form_id} @{at} invalid sprite reference set {set_no} data {data_idx}"
                    )
                references.append((form_id, at, slot, set_no, data_idx))
                if data_idx == -1:
                    without_data += 1
    stats = {
        "controls": control_count,
        "emptySlots": empty_slots,
        "withoutData": without_data,
    }
    return references, stats


def _sprite_cut_counts(blob, set_no):
    """Return cut counts for every data record in one sprite set blob."""
    if len(blob) < 28:
        raise ValueError(f"sprite set {set_no} truncated header {len(blob)} < 28 bytes")
    frame_count, data_count, area_count = struct.unpack_from("<HHH", blob, 0x12)
    link_count = struct.unpack_from("<I", blob, 0x18)[0]
    cur = 28 + 12 * link_count
    if cur > len(blob):
        raise ValueError(f"sprite set {set_no} truncated link table at {cur} past {len(blob)} bytes")
    try:
        for _ in range(frame_count):
            part_count = struct.unpack_from("<I", blob, cur)[0]
            cur += 8 + 12 * part_count
            if cur > len(blob):
                raise ValueError(f"sprite set {set_no} truncated frame record at {cur} past {len(blob)} bytes")
        cuts = []
        for _ in range(data_count):
            cut_count = blob[cur]
            cuts.append(cut_count)
            cur += 8 + cut_count * 16 + (blob[cur + 6] + blob[cur + 7]) * 8
            if cur > len(blob):
                raise ValueError(f"sprite set {set_no} truncated data record at {cur} past {len(blob)} bytes")
    except (IndexError, struct.error) as exc:
        raise ValueError(f"sprite set {set_no} truncated record at {cur} ({exc})") from exc
    cur += 8 * area_count
    if cur > len(blob):
        raise ValueError(f"sprite set {set_no} truncated area table at {cur} past {len(blob)} bytes")
    if cur != len(blob):
        raise ValueError(f"sprite set {set_no} trailing bytes walk ends {cur} of {len(blob)} bytes")
    return cuts


def _check_extra_blob_files(blobs_dir, expected_names, label):
    """Raise ValueError when the staged blob dir holds unexpected bin files."""
    directory = Path(blobs_dir)
    try:
        names = sorted(
            entry.name
            for entry in directory.iterdir()
            if entry.is_file() and entry.suffix == ".bin"
        )
    except OSError as exc:
        raise ValueError(f"{label} unreadable at {directory} ({exc})") from exc
    for name in names:
        if name not in expected_names:
            raise ValueError(f"{label} unexpected staged blob {name} at {directory}")


def _verify_sprite_archive(pack_path, assets_dir, referenced_sets):
    """Verify the full sprite archive against staged sprite blobs."""
    pack, assets = Path(pack_path), Path(assets_dir)
    container = _read_pack_member(pack, "sprite.png")
    _check_equal(
        "sprite.png pack member vs web container",
        container,
        _read_file(assets / "containers" / "sprite.png", "web sprite container"),
    )
    parse_container, decode_entry = _import_raster()
    try:
        root = parse_container(container)
    except Exception as exc:
        raise ValueError(f"malformed sprite.png container ({exc})") from exc
    children = root.get("children") if isinstance(root, dict) else None
    if not isinstance(children, (list, tuple)) or len(children) != 2:
        got = len(children) if isinstance(children, (list, tuple)) else None
        raise ValueError(f"malformed sprite.png container root children length {got} != 2")
    info_entry, sets_dir = children
    if not isinstance(info_entry, dict) or info_entry.get("type") != 1 or info_entry.get("file") is None:
        raise ValueError("malformed sprite.png container child 0 is not an info file")
    if not isinstance(sets_dir, dict) or sets_dir.get("type") != 0:
        raise ValueError("malformed sprite.png container child 1 is not a dir")
    entries = sets_dir.get("children")
    if not isinstance(entries, (list, tuple)):
        raise ValueError("malformed sprite.png container sets dir children missing")
    for index, entry in enumerate(entries):
        if not isinstance(entry, dict) or entry.get("type") != 1 or entry.get("file") is None:
            raise ValueError(f"malformed sprite.png container set child {index} is not a file")
    try:
        info = decode_entry(container, info_entry)
    except Exception as exc:
        raise ValueError(f"malformed sprite info blob decode failed ({exc})") from exc
    blobs_dir = assets / "blobs" / "sprite.png"
    _check_equal(
        "sprite info blob 0.bin pack vs web",
        info,
        _read_file(blobs_dir / "0.bin", "web sprite info blob"),
    )
    expected_names = {"0.bin"}
    expected_names.update(f"1_{index}.bin" for index in range(len(entries)))
    _check_extra_blob_files(blobs_dir, expected_names, "sprite blobs")
    all_digest = hashlib.sha256()
    referenced_digest = hashlib.sha256()
    cuts_by_set = {}
    decoded_bytes = 0
    for set_no, entry in enumerate(entries):
        try:
            decoded = decode_entry(container, entry)
        except Exception as exc:
            raise ValueError(f"sprite set {set_no} decode failed ({exc})") from exc
        _check_equal(
            f"sprite set {set_no} pack vs web blob",
            decoded,
            _read_file(blobs_dir / f"1_{set_no}.bin", f"web sprite set blob {set_no}"),
        )
        cuts_by_set[set_no] = _sprite_cut_counts(decoded, set_no)
        decoded_bytes += len(decoded)
        _update_digest(all_digest, set_no, decoded)
        if set_no in referenced_sets:
            _update_digest(referenced_digest, set_no, decoded)
    return {
        "archiveCount": len(entries),
        "containerSha256": _sha256_bytes(container),
        "info": info,
        "decodedBytes": decoded_bytes,
        "allDigest": all_digest.hexdigest(),
        "referencedDigest": referenced_digest.hexdigest(),
        "cutsBySet": cuts_by_set,
    }


def _validate_sprite_references(references, archive_count, cuts_by_set):
    """Validate sprite data indexes and count references with zero cuts."""
    empty_cut_refs = 0
    for form_id, at, _slot, set_no, data_idx in references:
        if set_no >= archive_count:
            raise ValueError(
                f"sprite set {set_no} referenced by form {form_id} @{at} has no archive entry ({archive_count} sets)"
            )
        if data_idx == -1:
            continue
        cuts = cuts_by_set[set_no]
        if data_idx >= len(cuts):
            raise ValueError(
                f"form {form_id} @{at} sprite set {set_no} data idx {data_idx} past {len(cuts)} data records"
            )
        if cuts[data_idx] == 0:
            empty_cut_refs += 1
    return empty_cut_refs


def _compare_digests(label, source_size, source_digest, staged_size, staged_digest):
    """Raise ValueError when a source file and a staged file digests differ."""
    if source_size != staged_size or source_digest != staged_digest:
        raise ValueError(
            f"{label} byte mismatch source {source_size} bytes staged {staged_size} bytes"
        )


def _verify_font(assets_dir, apk_path):
    """Compare the staged Pack 6 font against every available genuine source.

    Genuine sources are the optional APK font entry and the extracted
    native font file. The result names how many comparisons ran so an
    unavailable source is never presented as a checked source.
    """
    assets = Path(assets_dir)
    staged_path = assets / _FONT_STAGED_REL
    native_path = ROOT / _FONT_NATIVE_REL
    native_present = native_path.is_file()
    apk_entry_present = False
    apk_digest = None
    if apk_path is not None:
        apk_file = Path(apk_path)
        if not apk_file.is_file():
            raise ValueError(f"apk missing at {apk_file}")
        try:
            with zipfile.ZipFile(apk_file) as archive:
                if _zip_member_count(archive, _FONT_APK_ENTRY, "apk") == 1:
                    apk_entry_present = True
                    apk_digest = _zip_member_digest(archive, _FONT_APK_ENTRY, "apk font entry")
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError(f"apk malformed at {apk_file} ({exc})") from exc
    staged_present = staged_path.is_file()
    source_present = apk_entry_present or native_present
    if not staged_present:
        if source_present:
            raise ValueError(f"staged font missing at {staged_path}")
        return {
            "checked": 0,
            "stagedPresent": False,
            "sourcePresent": False,
            "apkEntryPresent": False,
            "nativePresent": False,
            "bytes": 0,
            "sha256": None,
        }
    staged_size, staged_digest = _file_digest(staged_path, "staged font")
    checked = 0
    if apk_entry_present:
        _compare_digests("font apk entry vs staged font", apk_digest[0], apk_digest[1], staged_size, staged_digest)
        checked += 1
    if native_present:
        native_size, native_digest = _file_digest(native_path, "native font source")
        _compare_digests("font native source vs staged font", native_size, native_digest, staged_size, staged_digest)
        checked += 1
    return {
        "checked": checked,
        "stagedPresent": True,
        "sourcePresent": source_present,
        "apkEntryPresent": apk_entry_present,
        "nativePresent": native_present,
        "bytes": staged_size,
        "sha256": staged_digest,
    }


def _verify_apk(apk_path, pack_path):
    """Compare APK pack and ELF entries against local pack and cached ELFs."""
    apk_file = Path(apk_path)
    if not apk_file.is_file():
        raise ValueError(f"apk missing at {apk_file}")
    local_pack_size, local_pack_digest = _file_digest(Path(pack_path), "local offline pack")
    result = {
        "checked": True,
        "localPack": {"bytes": local_pack_size, "sha256": local_pack_digest},
        "elves": [],
    }
    try:
        with zipfile.ZipFile(apk_file) as archive:

            def entry_digest(name):
                try:
                    return _zip_member_digest(archive, name, "apk")
                except ValueError:
                    raise
                except Exception as exc:
                    raise ValueError(f"apk entry {name} unreadable ({exc})") from exc

            pack_size, pack_digest = entry_digest(_APK_PACK_ENTRY)
            _compare_digests(
                "apk offline pack entry vs local offline pack",
                pack_size,
                pack_digest,
                local_pack_size,
                local_pack_digest,
            )
            result["offlinePack"] = {
                "entry": _APK_PACK_ENTRY,
                "bytes": pack_size,
                "sha256": pack_digest,
                "match": True,
            }
            for entry in _APK_ELF_ENTRIES:
                basename = Path(entry).name
                cache_path = ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / basename
                cache_size, cache_digest = _file_digest(cache_path, f"cached elf {basename}")
                elf_size, elf_digest = entry_digest(entry)
                _compare_digests(
                    f"apk elf {basename} vs cached elf",
                    elf_size,
                    elf_digest,
                    cache_size,
                    cache_digest,
                )
                extracted_path = ROOT / ".analysis" / "rop6" / "native" / "assets" / "guest" / basename
                extracted_present = extracted_path.is_file()
                extracted_match = None
                if extracted_present:
                    extracted_size, extracted_digest = _file_digest(
                        extracted_path, f"extracted elf {basename}"
                    )
                    _compare_digests(
                        f"apk elf {basename} vs extracted elf",
                        elf_size,
                        elf_digest,
                        extracted_size,
                        extracted_digest,
                    )
                    extracted_match = True
                result["elves"].append(
                    {
                        "entry": entry,
                        "bytes": elf_size,
                        "sha256": elf_digest,
                        "cacheMatch": True,
                        "extractedPresent": extracted_present,
                        "extractedMatch": extracted_match,
                    }
                )
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"apk malformed at {apk_file} ({exc})") from exc
    return result


def build_audit(pack_path=DEFAULT_PACK, assets_dir=DEFAULT_ASSETS, apk_path=None):
    """Build the Pack 6 source audit report without writing any file.

    Every staged gameui blob and sprite set blob is compared byte for
    byte against the packed containers. Form sprite references are
    collected from the verified form blobs and validated against the
    verified sprite archive. The staged font is compared against each
    available genuine source. An APK path adds streaming hash proofs
    for the offline pack entry and both guest ELF entries. Any missing
    file or malformed container or byte mismatch raises ValueError.
    """
    pack, assets = Path(pack_path), Path(assets_dir)
    gameui = _load_gameui(pack, assets)
    blobs = gameui["blobs"]
    gameui_blobs_dir = assets / "blobs" / "gameui.png"
    expected_gameui = {"0.bin"}
    expected_gameui.update(f"1_{index}.bin" for index in range(FORM_COUNT))
    _check_extra_blob_files(gameui_blobs_dir, expected_gameui, "gameui blobs")

    references, ref_stats = _collect_sprite_references(blobs)
    referenced_sets = {reference[3] for reference in references}
    sprites = _verify_sprite_archive(pack, assets, referenced_sets)
    empty_cut_refs = _validate_sprite_references(
        references, sprites["archiveCount"], sprites["cutsBySet"]
    )
    font = _verify_font(assets, apk_path)
    apk_result = None
    apk_entries_checked = 0
    if apk_path is not None:
        apk_result = _verify_apk(apk_path, pack)
        apk_entries_checked = 3
        if font["apkEntryPresent"]:
            apk_entries_checked += 1

    forms_digest = hashlib.sha256()
    for form_id in range(1, FORM_COUNT + 1):
        _update_digest(forms_digest, form_id, blobs[form_id])

    info = gameui["info"]
    sprite_info = sprites["info"]
    report = {
        "format": "rop6-source-audit-v1",
        "ok": True,
        "formCount": FORM_COUNT,
        "spriteCount": sprites["archiveCount"],
        "referencedSpriteCount": len(referenced_sets),
        "spriteReferenceCount": len(references),
        "controlCount": ref_stats["controls"],
        "counts": {
            "forms": FORM_COUNT,
            "gameuiBlobs": FORM_COUNT + 1,
            "gameuiInfoBytes": len(info),
            "formBytes": sum(len(blob) for blob in blobs.values()),
            "controls": ref_stats["controls"],
            "spriteArchiveSets": sprites["archiveCount"],
            "spriteSetsVerified": sprites["archiveCount"],
            "spriteInfoBytes": len(sprite_info),
            "spriteDecodedBytes": sprites["decodedBytes"],
            "spriteReferences": len(references),
            "referencedSpriteSets": len(referenced_sets),
            "spriteReferencesWithoutData": ref_stats["withoutData"],
            "emptySpriteSlots": ref_stats["emptySlots"],
            "emptyCutReferences": empty_cut_refs,
            "fontsChecked": font["checked"],
            "apkEntriesChecked": apk_entries_checked,
        },
        "hashes": {
            "gameuiContainerSha256": gameui["containerSha256"],
            "spriteContainerSha256": sprites["containerSha256"],
            "gameuiInfoSha256": _sha256_bytes(info),
            "formsSha256": forms_digest.hexdigest(),
            "spriteInfoSha256": _sha256_bytes(sprite_info),
            "spriteSetsSha256": sprites["allDigest"],
            "referencedSpriteSetsSha256": sprites["referencedDigest"],
            "fontSha256": font["sha256"],
        },
        "coverage": {
            "gameuiInfo": "1/1",
            "forms": f"{FORM_COUNT}/{FORM_COUNT}",
            "spriteArchive": f"{sprites['archiveCount']}/{sprites['archiveCount']}",
            "referencedSpriteSets": f"{len(referenced_sets)}/{len(referenced_sets)}",
            "fonts": "checked" if font["checked"] else "unavailable",
            "apk": "checked" if apk_result is not None else "not-requested",
        },
        "sources": {
            "packMembers": ["gameui.png", "sprite.png"],
            "stagedContainers": ["containers/gameui.png", "containers/sprite.png"],
            "gameuiBlobsDir": "blobs/gameui.png",
            "spriteBlobsDir": "blobs/sprite.png",
            "fontStaged": "fonts/NanumBarunGothic.ttf",
            "fontNative": ".analysis/rop6/native/assets/NanumBarunGothic.png",
            "fontNativePresent": font["nativePresent"],
            "fontApkEntry": _FONT_APK_ENTRY if apk_path is not None else None,
            "fontApkEntryPresent": font["apkEntryPresent"],
        },
        "apk": apk_result if apk_result is not None else {"checked": False},
    }
    if apk_result is not None:
        report["hashes"]["offlinePackSha256"] = apk_result["offlinePack"]["sha256"]
        report["hashes"]["localOfflinePackSha256"] = apk_result["localPack"]["sha256"]
    return report


def main(argv=None):
    """Run the command line audit and write the JSON report to --out."""
    parser = argparse.ArgumentParser(description="Audit Pack 6 form source provenance")
    parser.add_argument("--out", required=True, help="output JSON path")
    parser.add_argument("--pack", default=str(DEFAULT_PACK), help="offline pack path")
    parser.add_argument("--assets", default=str(DEFAULT_ASSETS), help="staged assets6 path")
    parser.add_argument("--apk", default=None, help="optional local APK path")
    args = parser.parse_args(argv)
    try:
        report = build_audit(args.pack, args.assets, args.apk)
    except ValueError as exc:
        print(f"pack6 form source audit failed {exc}", file=sys.stderr)
        return 1
    out_path = Path(args.out)
    try:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    except OSError as exc:
        print(f"pack6 form source audit failed cannot write output ({exc})", file=sys.stderr)
        return 1
    print(f"wrote {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
