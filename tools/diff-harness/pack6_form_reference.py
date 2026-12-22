#!/usr/bin/env python3
"""Pack 6 native generic form reference capture.

Import performs no boot and no guest work. Each selected form is built
as an isolated generic ``cflUiForm`` from the blob supplied by
``pack6_form_source`` and inspected through the genuine guest. Layout
rows come from runtime element fields at 100 percent zoom. Hit probes
and one drawn frame are recorded without derived form state.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent

VIEWPORT = (1280, 768)
REFERENCE_FORMAT = "rop6-form-reference-v1"
CONTAINER_KINDS = frozenset((9, 10, 15, 18))
ELF_BY_VARIANT = {
    "theater": ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.theater.5579f076.arm32",
    "original": ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.original.4a6c17d3.arm32",
}

SYM_FORM_CTOR = "_ZN9cflUiFormC1EP5cflUi"
SYM_FORM_CONSTRUCT = "_ZN9cflUiForm9ConstructEPS_P11tag_tUiData"
SYM_FORM_SHOW = "_ZN9cflUiForm4ShowEj"
SYM_FORM_HIT_TEST = "_ZN9cflUiForm7HitTestERiS0_"
FORM_ID_OFFSET = 0x60
FORM_ID_SECOND_OFFSET = 0x62

__all__ = ["main"]


def _elf_path_for_variant(variant):
    """Return the exact local ELF path for a variant or raise when absent."""
    path = ELF_BY_VARIANT.get(variant)
    if path is None:
        raise ValueError(f"unknown variant {variant!r}")
    if not path.is_file():
        raise FileNotFoundError(f"native ELF missing for variant {variant} at {path}")
    return path


def _parse_form_ids(text):
    """Parse the optional comma list into unique form ids in 1..56."""
    if text is None:
        return list(range(1, 57))
    if not str(text).strip():
        raise ValueError("empty --forms value names no form ids")
    selected = []
    for part in str(text).split(","):
        token = part.strip()
        if not token:
            raise ValueError(f"malformed --forms list {text!r}")
        try:
            value = int(token, 10)
        except ValueError as err:
            raise ValueError(f"malformed form id {token!r} in --forms") from err
        if not 1 <= value <= 56:
            raise ValueError(f"form id {value} outside 1..56 in --forms")
        if value in selected:
            raise ValueError(f"duplicate form id {value} in --forms")
        selected.append(value)
    return selected


def _load_form_blobs(selected_ids):
    """Load and validate blob bytes for the selected form ids."""
    try:
        from pack6_form_source import load_form_blobs
    except Exception as err:
        raise RuntimeError("pack6_form_source module unavailable for form blobs") from err
    blobs = load_form_blobs()
    if not isinstance(blobs, dict):
        raise RuntimeError("pack6_form_source.load_form_blobs must return a dict of form id to blob bytes")
    missing = [form_id for form_id in selected_ids if form_id not in blobs]
    if missing:
        raise ValueError(f"form blobs missing for form ids {missing}")
    for form_id in selected_ids:
        blob = blobs[form_id]
        if not isinstance(blob, (bytes, bytearray)) or not blob:
            raise ValueError(f"form {form_id} blob missing or empty in pack6_form_source result")
    return blobs


def _require_symbols(guest, names):
    """Raise when the loaded ELF lacks any symbol needed for capture."""
    missing = [name for name in names if not guest.has_sym(name)]
    if missing:
        raise RuntimeError(f"native guest missing required symbols {missing} in ELF {guest.elf_path}")


def _walk_layout(guest, form, form_id):
    """Return preorder absolute layout rows and a pointer to row index map.

    The root form is excluded and top level rows are depth 0. Offsets
    follow the pack 6 runtime element fields proven in the JS
    interpreter mirror.
    """
    if not form:
        raise ValueError(f"form {form_id} pointer must be non-null")
    rows = []
    by_ptr = {}
    seen = set()
    reg_next = 0
    stack = [(form, -1, 0, 0, True)]
    while stack:
        ptr, depth, base_x, base_y, is_root = stack.pop()
        if not ptr:
            raise RuntimeError(f"null native element at depth {depth} in form {form_id}")
        if ptr in seen:
            raise RuntimeError(f"duplicate or cyclic native element {ptr:#x} in form {form_id}")
        seen.add(ptr)
        if depth > 512 or len(seen) > 10001:
            raise RuntimeError(f"native layout guard exceeded in form {form_id}")
        kind = 0 if is_root else guest.r8(ptr + 0x1A)
        is_container = is_root or kind in CONTAINER_KINDS
        child_count = guest.r8(ptr + 0x3C) if is_container else 0
        abs_x = base_x + guest.rs32(ptr + 0x1C)
        abs_y = base_y + guest.rs32(ptr + 0x20)
        if not is_root:
            reg_index = None
            if guest.r32(ptr + 0x34):
                reg_index = reg_next
                reg_next += 1
            by_ptr[ptr] = len(rows)
            rows.append({
                "depth": depth,
                "kind": kind,
                "id16": guest.r16(ptr + 0x18),
                "idWord": guest.r32(ptr + 0x14),
                "x": abs_x,
                "y": abs_y,
                "w": guest.rs32(ptr + 0x24),
                "h": guest.rs32(ptr + 0x28),
                "regIndex": reg_index,
                "childCount": child_count,
            })
        if child_count:
            children = guest.r32(ptr + 0x40)
            if not children:
                raise RuntimeError(
                    f"container {ptr:#x} in form {form_id} has {child_count} children but a null child array"
                )
            kids = [guest.r32(children + 4 * i) for i in range(child_count)]
            if any(not kid for kid in kids):
                raise RuntimeError(f"container {ptr:#x} in form {form_id} has a null child pointer")
            stack.extend((kid, depth + 1, abs_x, abs_y, False) for kid in reversed(kids))
    return rows, by_ptr


def _hit_points(rows):
    """Return sorted unique in-viewport hit probes for the layout rows."""
    width, height = VIEWPORT
    points = {
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
        (width // 2, height // 2),
    }
    for row in rows:
        cx = row["x"] + row["w"] // 2
        cy = row["y"] + row["h"] // 2
        points.add((cx, cy))
        if row["idWord"] & 0x4000:
            x = row["x"]
            y = row["y"]
            w = row["w"]
            h = row["h"]
            points.update((
                (x - 1, cy),
                (x, cy),
                (x + w - 1, cy),
                (x + w, cy),
                (cx, y - 1),
                (cx, y),
                (cx, y + h - 1),
                (cx, y + h),
            ))
    return sorted((x, y) for x, y in points if 0 <= x < width and 0 <= y < height)


def _hit_tests(guest, form, rows, by_ptr, form_id):
    """Run genuine HitTest per probe and map hits to reference targets."""
    _require_symbols(guest, (SYM_FORM_HIT_TEST,))
    scratch = guest.alloc(8)
    hits = []
    for x, y in _hit_points(rows):
        guest.w32(scratch, x)
        guest.w32(scratch + 4, y)
        hit = guest.call(SYM_FORM_HIT_TEST, form, scratch, scratch + 4, timeout_ms=60000)
        if hit == 0:
            target = -1
        elif hit == form:
            target = -2
        elif hit in by_ptr:
            target = by_ptr[hit]
        else:
            raise RuntimeError(f"HitTest({x}, {y}) in form {form_id} returned unknown pointer {hit:#x}")
        hits.append({"x": x, "y": y, "target": target})
    return hits


def _read_form_id_words(guest, form):
    """Read both runtime form id words from a generic form object."""
    return (guest.r16(form + FORM_ID_OFFSET), guest.r16(form + FORM_ID_SECOND_OFFSET))


def _build_generic_form(guest, ui_ptr, blob, form_id):
    """Build one isolated generic form through C1 plus Construct plus Show."""
    _require_symbols(guest, (SYM_FORM_CTOR, SYM_FORM_CONSTRUCT, SYM_FORM_SHOW))
    blob_ptr = guest.alloc(len(blob))
    guest.wb(blob_ptr, blob)
    form = guest.alloc(0x400, zero=True)
    guest.call(SYM_FORM_CTOR, form, ui_ptr, timeout_ms=120000)
    guest.w16(form + FORM_ID_OFFSET, form_id)
    guest.w16(form + FORM_ID_SECOND_OFFSET, form_id)
    guest.call(SYM_FORM_CONSTRUCT, form, form, blob_ptr, timeout_ms=120000)
    stored = _read_form_id_words(guest, form)
    if stored != (form_id, form_id):
        raise RuntimeError(f"generic form {form_id} id words read {stored} after Construct")
    guest.form_ptr_to_id[form] = form_id
    guest.call(SYM_FORM_SHOW, form, 1, timeout_ms=120000)
    stored = _read_form_id_words(guest, form)
    if stored != (form_id, form_id):
        raise RuntimeError(f"generic form {form_id} id words read {stored} after Show")
    guest.last_form_id = form_id
    return form


def _draw_ops(guest, form, form_id, draw_symbol):
    """Record ops from one genuine Draw call inside a narrow frame."""
    _require_symbols(guest, (draw_symbol,))
    guest.begin_frame()
    try:
        guest.call(draw_symbol, form, timeout_ms=300000)
    finally:
        frame = guest.end_frame()
    ops = frame.get("ops") if isinstance(frame, dict) else None
    if not isinstance(ops, list):
        raise RuntimeError(f"Draw frame for form {form_id} returned no ops list")
    return ops


def _run(out_path, variant, forms_text):
    """Boot once and capture every selected generic form into one document."""
    selected_ids = _parse_form_ids(forms_text)
    elf_path = _elf_path_for_variant(variant)
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    blobs = _load_form_blobs(selected_ids)
    from pack6_ui_guest import Pack6UiGuest
    from pack6_ui_oracle import SYM_FORM_DRAW, boot_guest

    forms = []
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        actual = Path(guest.elf_path).resolve() if getattr(guest, "elf_path", None) else None
        if actual != elf_path.resolve():
            raise RuntimeError(
                f"guest chose ELF {actual} instead of requested {elf_path} for variant {variant}"
            )
        guest.record_sprite_fx = True
        ctx = boot_guest(guest)
        if not isinstance(ctx, dict) or not ctx.get("ui"):
            raise RuntimeError("boot_guest returned no ui pointer")
        guest.gfmain_ptr = ctx.get("gfmain", 0)
        guest.ui_ptr = ctx.get("ui", 0)
        guest.graphics_ptr = ctx.get("gfx", 0)
        snapshot = guest.snapshot()
        for form_id in selected_ids:
            guest.restore(snapshot)
            guest.gfmain_ptr = ctx.get("gfmain", 0)
            guest.ui_ptr = ctx.get("ui", 0)
            guest.graphics_ptr = ctx.get("gfx", 0)
            guest.form_ptr_to_id.clear()
            form = _build_generic_form(guest, ctx["ui"], bytes(blobs[form_id]), form_id)
            layout, by_ptr = _walk_layout(guest, form, form_id)
            hits = _hit_tests(guest, form, layout, by_ptr, form_id)
            ops = _draw_ops(guest, form, form_id, SYM_FORM_DRAW)
            forms.append({"formId": form_id, "layout": layout, "hits": hits, "ops": ops})
            print(
                f"form {form_id} variant {variant} rows {len(layout)} hits {len(hits)} ops {len(ops)}",
                file=sys.stderr,
            )
    document = {
        "format": REFERENCE_FORMAT,
        "variant": variant,
        "surface": {"width": VIEWPORT[0], "height": VIEWPORT[1]},
        "forms": forms,
    }
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", encoding="utf-8", newline="\n") as fh:
        json.dump(document, fh, indent=2, ensure_ascii=False, allow_nan=False)
        fh.write("\n")
    return document


def main(argv=None):
    """CLI entry point with variant and optional form subset selection."""
    parser = argparse.ArgumentParser(description="Pack 6 native generic form reference capture")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--variant", choices=("theater", "original"), default="theater")
    parser.add_argument("--forms", type=str, default=None, help="comma-separated form ids subset of 1..56")
    args = parser.parse_args(argv)
    _run(args.out, args.variant, args.forms)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
