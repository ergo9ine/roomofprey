"""Independent Python structural audit of original Pack 5 gameui forms.

Reads ``gameui.png`` from a local offline pack, decodes it with
``pack5_ref_raster`` helpers, verifies it byte-for-byte against the
shipped web assets, and decodes each form with a pure ``struct``
reader mirroring ``src/packs/rop5/ui/forms.js`` (no JavaScript).
Import performs no I/O; the raster module is imported lazily.
"""
import struct
import sys
import zipfile
from pathlib import Path

__all__ = ["load_pack_forms", "parse_form", "verify_sprite_sources"]

_HEADER_SIZE = 0x18
_FORM_COUNT = 76
_LEAF_SIZE = {
    0: 0x18, 1: 0x20, 2: 0x1C, 3: 0x18, 4: 0x20, 5: 0x18,
    6: 0x14, 7: 0x14, 11: 0x20, 12: 0x20, 15: 0x24, 16: 0x20,
}
_CONTAINER_SIZE = {8: 0x1C, 9: 0x1C, 14: 0x1C, 17: 0x14}
_KNOWN_KINDS = frozenset(_LEAF_SIZE) | frozenset(_CONTAINER_SIZE)
_MAX_CONTROLS = 10000
_MAX_DEPTH = 512


def _parse_header(data, form_id):
    loc = f"form {form_id}"
    if len(data) < _HEADER_SIZE:
        raise ValueError(f"{loc}: short-form header truncated: {len(data)} < 24 bytes")
    id_word, id16, x, y, w, h = struct.unpack_from("<IHxxhhHH", data, 0)
    count = data[0x10]
    if _HEADER_SIZE + count * 2 > len(data):
        raise ValueError(f"{loc}: short-form child table ({count}) past {len(data)}")
    header = {
        "idWord": id_word, "id16": id16, "x": x, "y": y, "w": w, "h": h,
        "count": count,
        "formMode": struct.unpack_from("<b", data, 0x11)[0],
        "headerParamA": struct.unpack_from("<H", data, 0x12)[0],
        "headerParamB": struct.unpack_from("<H", data, 0x14)[0],
        "headerParamC": struct.unpack_from("<H", data, 0x16)[0],
    }
    offsets = struct.unpack_from(f"<{count}H", data, _HEADER_SIZE)
    return header, offsets


def _read_control(data, at, form_id):
    """Return ``(base_tuple, child_offsets_or_None)`` for one record."""
    loc = f"form {form_id} @{at}"
    if at < 0 or at + 16 > len(data):
        raise ValueError(f"{loc}: truncated-record base record past {len(data)}")
    base = struct.unpack_from("<IHBBhhHH", data, at)
    kind = base[2]
    if kind not in _KNOWN_KINDS:
        raise ValueError(f"{loc}: unknown-control-kind {kind}")
    header_size = _CONTAINER_SIZE.get(kind)
    if header_size is not None:
        if at + header_size > len(data):
            raise ValueError(f"{loc}: truncated-record container header past {len(data)}")
        child_count = data[at + 0x10]
        table_at = at + header_size
        if table_at + child_count * 2 > len(data):
            raise ValueError(f"{loc}: truncated-record child table ({child_count}) past {len(data)}")
        return base, struct.unpack_from(f"<{child_count}H", data, table_at)
    if at + _LEAF_SIZE[kind] > len(data):
        raise ValueError(f"{loc}: truncated-record leaf record past {len(data)}")
    return base, None


def parse_form(blob, form_id):
    """Decode one blob to ``{formId, header, controls, bytes}``.

    ``controls`` is a flat PREORDER list (depth from 0) with exact keys
    ``offset, depth, kind, idWord, id16, flags8, x, y, w, h, regIndex,
    childCount``; ``regIndex`` is the 0-based pre-order index among
    bit0-registered controls or ``None``; ``bytes`` is the blob length.
    Sibling aliases are allowed (as in forms.js); ancestor cycles,
    unknown kinds, truncation, and guard overflow raise ``ValueError``.
    """
    if isinstance(form_id, bool) or not isinstance(form_id, int) or form_id < 1:
        raise ValueError(f"form_id must be a positive int, got {form_id!r}")
    header, top_offsets = _parse_header(blob, form_id)
    controls, chain, next_reg = [], set(), 0
    stack = [(at, 0, False) for at in reversed(top_offsets)]
    while stack:
        at, depth, is_exit = stack.pop()
        if is_exit:
            chain.discard(at)
            continue
        loc = f"form {form_id} @{at}"
        if depth > _MAX_DEPTH:
            raise ValueError(f"{loc}: expansion guard depth {depth} > {_MAX_DEPTH}")
        if len(controls) >= _MAX_CONTROLS:
            raise ValueError(f"form {form_id}: expansion guard > {_MAX_CONTROLS} controls")
        if at in chain:
            raise ValueError(f"{loc}: record-cycle containment cycle")
        (id_word, id16, kind, flags8, x, y, w, h), children = _read_control(blob, at, form_id)
        reg_index = None
        if id_word & 1:
            reg_index, next_reg = next_reg, next_reg + 1
        controls.append({
            "offset": at, "depth": depth, "kind": kind, "idWord": id_word,
            "id16": id16, "flags8": flags8, "x": x, "y": y, "w": w, "h": h,
            "regIndex": reg_index,
            "childCount": 0 if children is None else len(children),
        })
        if children is not None:
            chain.add(at)
            stack.append((at, 0, True))
            stack.extend((child, depth + 1, False) for child in reversed(children))
    return {"formId": form_id, "header": header, "controls": controls, "bytes": len(blob)}


def _read_file(path, label):
    try:
        return path.read_bytes()
    except FileNotFoundError as exc:
        raise ValueError(f"{label} missing: {path}") from exc
    except OSError as exc:
        raise ValueError(f"{label} unreadable: {path}: {exc}") from exc


def _check_equal(label, pack_bytes, web_bytes):
    if pack_bytes != web_bytes:
        raise ValueError(f"{label}: byte mismatch (pack {len(pack_bytes)}, web {len(web_bytes)})")


def _read_pack_member(pack_path, filename="gameui.png"):
    label = f"pack {pack_path} member '{filename}'"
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
        raise ValueError(f"{label}: malformed or unreadable zip pack: {exc}") from exc


def _import_raster():
    here = str(Path(__file__).resolve().parent)
    if here not in sys.path:
        sys.path.insert(0, here)
    try:
        from pack5_ref_raster import _decode_entry, _parse_container
    except Exception as exc:
        raise ValueError(f"pack5_ref_raster unavailable: {exc}") from exc
    return _parse_container, _decode_entry


def _decode_gameui(container, parse_container, decode_entry):
    """Return ``[info, form1, ..., form76]`` from the actual FTT layout:
    root dir with exactly 2 children — [0] info file, [1] dir of 76 files.
    """
    try:
        root = parse_container(container)
    except Exception as exc:
        raise ValueError(f"malformed gameui.png container: {exc}") from exc
    if not isinstance(root, dict) or root.get("type") != 0:
        raise ValueError("malformed gameui.png container: root is not a dir")
    children = root.get("children")
    if not isinstance(children, (list, tuple)) or len(children) != 2:
        got = len(children) if isinstance(children, (list, tuple)) else None
        raise ValueError(f"malformed gameui.png container: root children length {got} != 2")
    info_entry, forms_dir = children
    if not isinstance(info_entry, dict) or info_entry.get("type") != 1 or info_entry.get("file") is None:
        raise ValueError("malformed gameui.png container: child 0 is not an info file")
    if not isinstance(forms_dir, dict) or forms_dir.get("type") != 0:
        raise ValueError("malformed gameui.png container: child 1 is not a dir")
    form_entries = forms_dir.get("children")
    if not isinstance(form_entries, (list, tuple)) or len(form_entries) != _FORM_COUNT:
        got = len(form_entries) if isinstance(form_entries, (list, tuple)) else None
        raise ValueError(f"malformed gameui.png container: forms dir children length {got} != {_FORM_COUNT}")
    for index, entry in enumerate(form_entries):
        if not isinstance(entry, dict) or entry.get("type") != 1 or entry.get("file") is None:
            raise ValueError(f"malformed gameui.png container: form child {index} is not a file")
    decoded = []
    for index, entry in enumerate([info_entry, *form_entries]):
        try:
            decoded.append(decode_entry(container, entry))
        except Exception as exc:
            raise ValueError(f"malformed gameui.png container child {index} decode failed: {exc}") from exc
    info = decoded[0]
    if len(info) < 12:
        raise ValueError(f"malformed gameui info blob: {len(info)} bytes < 12")
    count = struct.unpack_from("<I", info, 0)[0]
    if count != _FORM_COUNT:
        raise ValueError(f"gameui info form count {count} != {_FORM_COUNT}")
    return decoded


def _verify_web_blobs(assets_dir, decoded):
    blobs_dir = assets_dir / "blobs" / "gameui.png"
    _check_equal("gameui info blob 0.bin pack vs web", decoded[0],
                 _read_file(blobs_dir / "0.bin", "web gameui info blob"))
    for form_id in range(1, _FORM_COUNT + 1):
        name = f"1_{form_id - 1}.bin"
        _check_equal(f"gameui form {form_id} blob {name} pack vs web", decoded[form_id],
                     _read_file(blobs_dir / name, f"web gameui form blob {name}"))


def load_pack_forms(pack_path, assets_dir):
    """Return ``(report, blobs)`` auditing pack forms vs. web assets.

    ``blobs`` maps 1..76 to decoded bytes; ``report`` is
    ``{"format": "rop5-form-source-v1", "forms": [parse_form(...)]}``.
    Raises ``ValueError`` on missing/duplicate/malformed input, byte
    mismatch, or a form count other than exactly 76.
    """
    pack, assets = Path(pack_path), Path(assets_dir)
    container = _read_pack_member(pack)
    _check_equal("gameui.png pack member vs web container", container,
                 _read_file(assets / "containers" / "gameui.png", "web gameui container"))
    parse_container, decode_entry = _import_raster()
    decoded = _decode_gameui(container, parse_container, decode_entry)
    _verify_web_blobs(assets, decoded)
    blobs = {form_id: decoded[form_id] for form_id in range(1, _FORM_COUNT + 1)}
    forms = [parse_form(blobs[form_id], form_id) for form_id in range(1, _FORM_COUNT + 1)]
    return {"format": "rop5-form-source-v1", "forms": forms}, blobs


def _sprite_cut_counts(blob, set_no):
    """Cut count per data record of one sprite set; truncated records fail."""
    if len(blob) < 28:
        raise ValueError(f"sprite set {set_no}: truncated header ({len(blob)} < 28 bytes)")
    frame_count, data_count = struct.unpack_from("<HH", blob, 0x12)
    link_count = struct.unpack_from("<I", blob, 0x18)[0]
    cur, cuts = 28 + 12 * link_count, []
    try:
        for _ in range(frame_count):
            cur += 8 + 12 * struct.unpack_from("<I", blob, cur)[0]
        for _ in range(data_count):
            cut_count = blob[cur]
            cuts.append(cut_count)
            cur += 8 + cut_count * 16 + (blob[cur + 6] + blob[cur + 7]) * 8
    except (IndexError, struct.error) as exc:
        raise ValueError(f"sprite set {set_no}: truncated record at {cur}: {exc}") from exc
    if cur > len(blob):
        raise ValueError(f"sprite set {set_no}: truncated record ends {cur} past {len(blob)}")
    return cuts


def verify_sprite_sources(pack_path, assets_dir, forms, blobs):
    """Verify sprite sets referenced by selected ``parse_form`` rows vs pack+web.

    Returns ``{"references", "sets", "unassigned", "emptyCuts"}``; malformed
    input, byte mismatch, truncation, and invalid indices raise ValueError.
    """
    if not isinstance(forms, (list, tuple)):
        raise ValueError(f"forms must be a list of source rows, got {forms!r}")
    refs, seen, set_nos, unassigned = [], set(), set(), 0
    for form in forms:
        form_id = form.get("formId") if isinstance(form, dict) else None
        controls = form.get("controls") if isinstance(form, dict) else None
        blob = blobs.get(form_id) if hasattr(blobs, "get") and isinstance(form_id, int) else None
        if (isinstance(form_id, bool) or not isinstance(form_id, int) or form_id < 1
                or not isinstance(controls, (list, tuple))
                or not isinstance(blob, (bytes, bytearray, memoryview))):
            raise ValueError(f"form row needs int formId>=1, controls list and blob bytes, got {form!r}")
        if form_id in seen:
            raise ValueError(f"duplicate form row: {form_id}")
        seen.add(form_id)
        for control in controls:
            if not isinstance(control, dict) or control.get("kind") != 3:
                continue
            offset = control.get("offset")
            if (isinstance(offset, bool) or not isinstance(offset, int) or offset < 0
                    or offset + 20 > len(blob)):
                raise ValueError(f"form {form_id}: bad sprite offset {offset!r} (truncated tail)")
            set_no, data_idx = struct.unpack_from("<hh", blob, offset + 16)
            refs.append((form_id, offset, set_no, data_idx))
            if data_idx == -1:
                unassigned += 1
            if data_idx < -1 or (data_idx != -1 and set_no < 0):
                raise ValueError(f"form {form_id} @{offset}: invalid sprite ({set_no}, {data_idx})")
            if set_no >= 0:
                set_nos.add(set_no)
    pack, assets = Path(pack_path), Path(assets_dir)
    container = _read_pack_member(pack, "sprite.png")
    _check_equal("sprite.png pack member vs web container", container,
                 _read_file(assets / "containers" / "sprite.png", "web sprite container"))
    parse_container, decode_entry = _import_raster()
    try:
        root = parse_container(container)
    except Exception as exc:
        raise ValueError(f"malformed sprite.png container: {exc}") from exc
    children = root.get("children") if isinstance(root, dict) else None
    sets_dir = children[1] if isinstance(children, (list, tuple)) and len(children) >= 2 else None
    entries = sets_dir.get("children") if isinstance(sets_dir, dict) else None
    if not isinstance(entries, (list, tuple)):
        raise ValueError("malformed sprite.png container: root.children[1].children missing")
    cuts_by_set = {}
    for set_no in sorted(set_nos):
        if set_no >= len(entries):
            raise ValueError(f"sprite set {set_no}: no entry in sprite.png ({len(entries)} sets)")
        try:
            decoded = decode_entry(container, entries[set_no])
        except Exception as exc:
            raise ValueError(f"sprite set {set_no}: decode failed: {exc}") from exc
        _check_equal(f"sprite set {set_no} pack vs web blob", decoded,
                     _read_file(assets / "blobs" / "sprite.png" / f"1_{set_no}.bin", "web sprite set blob"))
        cuts_by_set[set_no] = _sprite_cut_counts(decoded, set_no)
    empty_cuts = []
    for form_id, offset, set_no, data_idx in refs:
        if data_idx == -1:
            continue
        if data_idx >= len(cuts_by_set[set_no]):
            raise ValueError(f"form {form_id} @{offset}: sprite set {set_no} dataIdx {data_idx} past datas")
        if cuts_by_set[set_no][data_idx] == 0:
            empty_cuts.append({"formId": form_id, "offset": offset, "setNo": set_no, "dataIdx": data_idx})
    return {"references": len(refs), "sets": len(set_nos), "unassigned": unassigned, "emptyCuts": empty_cuts}
