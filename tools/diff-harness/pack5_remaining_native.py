#!/usr/bin/env python3
"""Pack 5 remaining native inspection: generic Construct + driver ShowForm.

Import-safe CLI (boot and output happen only in ``main``). Layout, hits and
frames are read from the genuine guest, never fabricated. Form 30 draws
tick 0 only: the original ``cGameSprite::NextCut`` faults on tick 1 in
that orphan template, so no later tick is attempted for it.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
_PACK = ROOT / ".analysis/rop5/native/assets/game/city1.offline.pack"
_ASSETS = ROOT / "public/assets5"
_CONTAINERS = frozenset((8, 9, 14, 17))
_TICKS = tuple(range(46))
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import pack5_ui_oracle as o  # noqa: E402
from pack5_driver_probe import capture_driver, draw_frames  # noqa: E402
from pack5_form_source import load_pack_forms, verify_sprite_sources  # noqa: E402
from pack5_ui_guest import BASE  # noqa: E402

__all__ = ["main"]


def _load_targets(path):
    """Load and validate targets: unique int formId 1..76, driver str|None, u32 idWord."""
    try:
        data = json.loads(Path(path).read_bytes())
    except OSError as err:
        raise ValueError(f"targets missing/unreadable: {path}: {err}") from err
    except ValueError as err:
        raise ValueError(f"targets malformed JSON: {path}: {err}") from err
    if not isinstance(data, list) or not data:
        raise ValueError(f"targets must be a non-empty JSON array: {path}")
    seen, entries = set(), []
    for i, entry in enumerate(data):
        if not isinstance(entry, dict) or not {"formId", "driver", "idWord"} <= entry.keys():
            raise ValueError(f"targets[{i}] must be an object with formId, driver and idWord")
        fid, drv, idw = entry["formId"], entry["driver"], entry["idWord"]
        if isinstance(fid, bool) or not isinstance(fid, int) or not 1 <= fid <= 76:
            raise ValueError(f"targets[{i}].formId must be an int in 1..76, got {fid!r}")
        if fid in seen:
            raise ValueError(f"targets[{i}].formId duplicate: {fid}")
        seen.add(fid)
        if isinstance(idw, bool) or not isinstance(idw, int) or not 0 <= idw <= 0xFFFFFFFF:
            raise ValueError(f"targets[{i}].idWord must be a u32 int, got {idw!r}")
        if drv is not None and (not isinstance(drv, str) or not drv.strip()):
            raise ValueError(f"targets[{i}].driver must be null or a non-empty string, got {drv!r}")
        entries.append({"formId": fid, "driver": drv, "idWord": idw})
    return entries


def _walk_layout(g, form):
    """Return ``(rows, ptr->index)``: flat PREORDER absolute rows, form skipped.

    Root depth is -1; children follow ``+0x38`` arrays only for the form or
    container kinds 8/9/14/17 (count at ``+0x34``). Null, duplicate/cyclic
    and runaway trees raise ``RuntimeError``; ``regIndex`` counts bit-0
    rows in preorder, else ``None``.
    """
    if not form:
        raise ValueError(f"form must be non-null, got {form!r}")
    rows, by_ptr, seen = [], {}, set()
    reg_next = 0
    stack = [(form, -1, 0, 0, True)]
    while stack:
        ptr, depth, base_x, base_y, is_root = stack.pop()
        if not ptr:
            raise RuntimeError(f"null native element at depth {depth} in form {form:#x}")
        if ptr in seen:
            raise RuntimeError(f"duplicate/cyclic native element {ptr:#x} in form {form:#x}")
        seen.add(ptr)
        if depth > 512 or len(seen) > 10001:
            raise RuntimeError(f"native layout guard exceeded in form {form:#x}")
        kind = 0 if is_root else g.r8(ptr + 0x1A)
        child_count = g.r8(ptr + 0x34) if is_root or kind in _CONTAINERS else 0
        abs_x = base_x + g.rs32(ptr + 0x1C)
        abs_y = base_y + g.rs32(ptr + 0x20)
        if not is_root:
            id_word = g.r32(ptr + 0x14)
            reg_index = None
            if id_word & 1:
                reg_index, reg_next = reg_next, reg_next + 1
            by_ptr[ptr] = len(rows)
            rows.append({
                "depth": depth, "kind": kind, "idWord": id_word,
                "x": abs_x, "y": abs_y,
                "w": g.rs32(ptr + 0x24), "h": g.rs32(ptr + 0x28),
                "regIndex": reg_index, "childCount": child_count,
            })
        if child_count:
            children = g.r32(ptr + 0x38)
            if not children:
                raise RuntimeError(f"container {ptr:#x} has {child_count} children but a null array")
            kids = [g.r32(children + 4 * i) for i in range(child_count)]
            if any(not kid for kid in kids):
                raise RuntimeError(f"container {ptr:#x} has a null child pointer")
            stack.extend((kid, depth + 1, abs_x, abs_y, False) for kid in reversed(kids))
    return rows, by_ptr


def _hit_points(rows, viewport):
    """Sorted/deduped in-viewport probes: corners+centre, row centres, touchable edges."""
    width, height = viewport
    points = {(0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1),
              (width // 2, height // 2)}
    for row in rows:
        cx, cy = row["x"] + row["w"] // 2, row["y"] + row["h"] // 2
        points.add((cx, cy))
        if row["idWord"] & 0x4000:
            x, y, w, h = row["x"], row["y"], row["w"], row["h"]
            points.update((
                (x - 1, cy), (x, cy), (x + w - 1, cy), (x + w, cy),
                (cx, y - 1), (cx, y), (cx, y + h - 1), (cx, y + h),
            ))
    return sorted((x, y) for x, y in points if 0 <= x < width and 0 <= y < height)


def _hit_tests(g, form, rows, by_ptr):
    """Native ``HitTest`` per probe: row index, -1 null, -2 form; unknown pointers fail."""
    scratch = g.alloc(8)
    hits = []
    for x, y in _hit_points(rows, o.VIEWPORT):
        g.w32(scratch, x)
        g.w32(scratch + 4, y)
        hit = g.call("_ZN9cflUiForm7HitTestERiS0_", form, scratch, scratch + 4)
        if hit == 0:
            target = -1
        elif hit == form:
            target = -2
        elif hit in by_ptr:
            target = by_ptr[hit]
        else:
            raise RuntimeError(f"HitTest({x},{y}) returned unknown pointer {hit:#x}")
        hits.append({"x": x, "y": y, "target": target})
    return hits


def _inspect_form(g, form):
    """Native inspection callback: fresh runtime layout + hit tests per call."""
    rows, by_ptr = _walk_layout(g, form)
    return {"layout": rows, "hits": _hit_tests(g, form, rows, by_ptr)}


def _generic_form(g, ctx, snap, blob, form_id):
    """Generic Construct+Show from a restored snapshot."""
    g.restore(snap)
    ptr = g.alloc(len(blob))
    g.wb(ptr, blob)
    # Field assignments mirror native CreateForm @0x150c08; the generic
    # Form Register is a no-op, so regIndex counts idWord bit 0 (walker).
    form = g.alloc(0x200, zero=True)
    g.call("_ZN9cflUiFormC1EP5cflUi", form, ctx["ui"])
    g.w16(form + 0x58, form_id)
    g.w16(form + 0x5A, form_id)
    g.call("_ZN9cflUiForm9ConstructEPS_P11tag_tUiData", form, form, ptr)
    g.w32(form + 0x54, 0)
    g.bind_live_form(form, form_id)
    g.call(o.SYM_FORM_SHOW, form, 1)
    g.last_form_id = form_id
    return form


def _check_sprite_anomaly(sprites, selected_ids):
    """Require each known form-30 empty cut exactly once when form 30 is
    selected, and no empty cuts when it is not; duplicates refuse."""
    empty = sprites.get("emptyCuts") if isinstance(sprites, dict) else None
    if not isinstance(empty, list):
        raise RuntimeError(f"sprite evidence malformed: {sprites!r}")
    expected = [(30, 84, data_idx) for data_idx in range(4, 10)] if 30 in selected_ids else []
    got = [(i.get("formId"), i.get("setNo"), i.get("dataIdx")) if isinstance(i, dict)
           else (None, None, None) for i in empty]
    if sorted(got, key=repr) != sorted(expected, key=repr):
        raise RuntimeError(
            f"sprite empty cuts mismatch (form 30 {'selected' if 30 in selected_ids else 'unselected'}): "
            f"got {sorted(got, key=repr)} expected {sorted(expected, key=repr)}")


def _run(targets_path, out_path):
    """Boot once, inspect every target, then write the single strict JSON document."""
    entries = _load_targets(targets_path)
    if out_path.exists():
        raise ValueError(f"out file must be fresh (already exists): {out_path}")
    if not out_path.parent.is_dir():
        raise ValueError(f"out parent directory missing: {out_path.parent}")
    source, blobs = load_pack_forms(_PACK, _ASSETS)
    selected_ids = [entry["formId"] for entry in entries]
    by_id = {row["formId"]: row for row in source["forms"]}
    sprites = verify_sprite_sources(_PACK, _ASSETS, [by_id[fid] for fid in selected_ids], blobs)
    _check_sprite_anomaly(sprites, set(selected_ids))
    source["sprites"] = sprites
    forms = []
    # containers_dir=_PACK (a file, not a directory): the guest indexes no
    # staged containers and reads the offline pack VFS instead.
    with o.Pack5UiGuest(viewport=o.VIEWPORT, pack_path=_PACK, containers_dir=_PACK) as g:
        ctx = o.boot_guest(g)
        g.gfmain_ptr = ctx["gfmain"]
        g.ui_ptr = ctx["ui"]
        snap = g.snapshot()
        for entry in entries:
            fid, idw = entry["formId"], entry["idWord"]
            try:
                static_id = g.r32(BASE + idw)
            except Exception as err:
                raise RuntimeError(f"form {fid}: cannot read static ID at BASE+{idw:#x}") from err
            if static_id != fid:
                raise RuntimeError(f"form {fid}: static ID at BASE+{idw:#x} is {static_id}")
        for entry in entries:
            fid = entry["formId"]
            ticks = (0,) if fid == 30 else _TICKS
            form = _generic_form(g, ctx, snap, blobs[fid], fid)
            inspection = _inspect_form(g, form)
            layout, hits = inspection["layout"], inspection["hits"]
            frames = draw_frames(g, form, ticks)
            settled = {**_inspect_form(g, form), "tick": 45} if ticks[-1] == 45 else None
            driver = None
            if entry["driver"]:
                driver = capture_driver(g, ctx, snap, entry, ticks=ticks, inspect_form=_inspect_form)
            forms.append({"formId": fid, "layout": layout, "hits": hits,
                          "frames": frames, "driver": driver, "settled": settled})
    document = {"format": "rop5-remaining-native-v1", "source": source, "forms": forms}
    with out_path.open("x", encoding="utf-8", newline="\n") as fh:
        json.dump(document, fh, indent=2, ensure_ascii=False, allow_nan=False)
        fh.write("\n")


def main(argv=None):
    """CLI entry point: ``--targets <JSON array file> --out <fresh JSON file>``."""
    parser = argparse.ArgumentParser(description="Pack 5 remaining native inspection")
    parser.add_argument("--targets", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    _run(args.targets, args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
