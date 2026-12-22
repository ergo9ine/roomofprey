#!/usr/bin/env python3
"""Pack 6 CommonPop popup review across the theater and original ELFs.

Importing this module only defines constants and functions.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT = (1280, 768)
VARIANTS = ("theater", "original")
REPORT_FORMAT = "rop6-popup-review-v1"
FORM_ID = 3
TITLE = "확인"
BODY = "검수 화면입니다."
TICKS = (1, 5, 8, 9, 10, 12, 16, 30, 45, 46, 50, 53, 54)
TICK_SET = frozenset(TICKS)
STEADY_TICK = 45

# Each case row is id, kind, short, hideCancel and grade or point amount.
CASES = (
    ("ok", "only", 0, False, None),
    ("yn", "only", 1, True, None),
    ("bronze", "medal", 0, False, 0),
    ("silver", "medal", 0, False, 1),
    ("gold", "medal", 0, False, 2),
    ("points", "point", 0, False, 31500),
    ("cap", "point", 0, False, 1234567),
    ("negative", "point", 0, False, -2),
)
SHOW_SYMBOLS = {
    "only": "_ZN9CommonPop18ShowPopup_OnlyTextEPKcS1_sbPvPFvS2_bE",
    "medal": "_ZN9CommonPop15ShowPopup_MedalEPKcaS1_sbPvPFvS2_bE",
    "point": "_ZN9CommonPop15ShowPopup_PointEPKciS1_sbPvPFvS2_bE",
}
OP_FIELDS = (
    "formId", "kind", "setNo", "dataIdx", "cutIdx", "imgNo",
    "x", "y", "w", "h", "srcRect", "flip", "fontSlot",
    "alpha", "color", "outlineColor", "clip", "text",
)
NON_TEXT_OP_FIELDS = ("box", "blend")
WEB_PROGRAM = """
import { runWebPopupOverview } from "./tools/diff-harness/rop6_web_trace.mjs"

let raw = ""
process.stdin.setEncoding("utf8")
for await (const chunk of process.stdin) raw += chunk
const payload = JSON.parse(raw)
const cases = []
for (const entry of payload.cases) {
    cases.push({ id: entry.id, frames: await runWebPopupOverview(entry.opts, payload.ticks) })
}
process.stdout.write(JSON.stringify({ cases }))
""".strip()

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _is_exact_int(value):
    return type(value) is int

def _sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def _prepare_out(out_arg):
    """Return the resolved output path after requiring a new or empty directory."""
    out = Path(out_arg).expanduser().resolve()
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    return out

def _web_opts(case):
    _case_id, kind, short, hide_cancel, value = case
    opts = {"kind": kind, "title": TITLE, "short": short, "hideCancel": hide_cancel}
    if kind == "only":
        opts["text"] = BODY
    else:
        opts["small"] = BODY
        opts["curPoint"] = 0
        opts["grade" if kind == "medal" else "point"] = value
    return opts

def _guest_string(guest, text):
    encoded = text.encode("utf-8")
    pointer = guest.alloc(len(encoded) + 1, zero=True)
    guest.wb(pointer, encoded + b"\x00")
    return pointer

def _require_form3_ops(ops, case_id, tick, source):
    _require(isinstance(ops, list) and bool(ops), f"case {case_id} tick {tick} {source} frame has no ops")
    for index, op in enumerate(ops):
        _require(isinstance(op, dict), f"case {case_id} tick {tick} {source} op {index} is not an object")
        form_id = op.get("formId")
        _require(_is_exact_int(form_id) and form_id == FORM_ID, f"case {case_id} tick {tick} {source} op {index} formId differs from 3")

def _load_web_frames():
    payload = {
        "cases": [{"id": case[0], "opts": _web_opts(case)} for case in CASES],
        "ticks": list(TICKS),
    }
    completed = subprocess.run(
        ["node", "--input-type=module", "-e", WEB_PROGRAM],
        cwd=ROOT,
        input=json.dumps(payload, ensure_ascii=False),
        timeout=600,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    tail = (completed.stderr or "").strip().splitlines()
    _require(completed.returncode == 0, f"web popup trace failed - {tail[-1] if tail else 'no stderr'}")
    result = json.loads(completed.stdout)
    _require(isinstance(result, dict), "web popup trace result is not an object")
    entries = result.get("cases")
    _require(isinstance(entries, list), "web popup trace cases are missing")
    ids = [entry.get("id") if isinstance(entry, dict) else None for entry in entries]
    _require(ids == [case[0] for case in CASES], "web popup trace case ids or count differ")
    by_case = {}
    for entry in entries:
        _require(isinstance(entry, dict), "web popup trace case is not an object")
        case_id, frames = entry["id"], entry.get("frames")
        _require(isinstance(frames, list) and len(frames) == len(TICKS), f"case {case_id} web frame count differs")
        _require(all(isinstance(frame, dict) for frame in frames), f"case {case_id} web frame is not an object")
        ticks = [frame.get("tick") for frame in frames]
        _require(all(_is_exact_int(tick) for tick in ticks) and ticks == list(TICKS), f"case {case_id} web ticks differ from the requested ages")
        for frame in frames:
            tick, forms = frame["tick"], frame.get("forms")
            _require(
                isinstance(forms, list) and len(forms) == 1 and _is_exact_int(forms[0]) and forms[0] == FORM_ID,
                f"case {case_id} tick {tick} web forms differ from form 3",
            )
            _require_form3_ops(frame.get("ops"), case_id, tick, "web")
        by_case[case_id] = {frame["tick"]: frame for frame in frames}
    return by_case

def _capture_native(case, variant, elf_path):
    from pack6_menu_review import _publish_context, _require_symbols
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle

    case_id, kind, short, hide_cancel, value = case
    show_symbol = SHOW_SYMBOLS[kind]
    button_symbol = "_ZN9CommonPop18_sgBut" + ("No" if short else "Ok") + "__OnActionEP13cflUiEventArg"
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"case {case_id} variant {variant} guest chose the wrong ELF")
        ctx = oracle.boot_guest(guest)
        _require(isinstance(ctx, dict) and bool(ctx.get("ui")), f"case {case_id} variant {variant} boot returned no ui pointer")
        ui = ctx["ui"]
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, (show_symbol, button_symbol, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW), variant)
        guest.tick_ms = 1000
        middle = () if kind == "only" else (value,)
        guest.call(
            show_symbol,
            _guest_string(guest, BODY),
            *middle,
            _guest_string(guest, TITLE),
            short,
            int(hide_cancel),
            0,
            0,
            timeout_ms=300000,
        )
        form = oracle._find_form_by_id(guest, ui, FORM_ID)
        _require(bool(form) and guest.r16(form + 0x60) == FORM_ID, f"case {case_id} variant {variant} form 3 is missing after ShowPopup")
        guest.form_ptr_to_id[form] = FORM_ID
        frames = {}
        for age in range(1, 55):
            guest.tick_ms += 16
            guest.call(oracle.SYM_UI_PROCESS, ui, timeout_ms=120000)
            guest.begin_frame()
            guest.call(oracle.SYM_UI_DRAW, ui, timeout_ms=300000)
            frame = guest.end_frame()
            if age in TICK_SET:
                _require(isinstance(frame, dict), f"case {case_id} variant {variant} tick {age} produced no native frame")
                ops = frame.get("ops")
                _require_form3_ops(ops, case_id, age, f"variant {variant}")
                frames[age] = ops
            if age == STEADY_TICK:
                guest.call(button_symbol, form, guest.alloc(512, zero=True), timeout_ms=300000)
        _require(list(frames) == list(TICKS), f"case {case_id} variant {variant} native ticks differ")
        return frames

def _require_raw_variant_ops(theater_ops, original_ops, case_id, tick):
    def dump(ops):
        return json.dumps(ops, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    _require(dump(theater_ops) == dump(original_ops), f"case {case_id} tick {tick} variant raw ops differ")

def _require_matching_fields(native_ops, web_ops, case_id, tick):
    _require(len(native_ops) == len(web_ops), f"case {case_id} tick {tick} native and web op counts differ")
    for index, (native_op, web_op) in enumerate(zip(native_ops, web_ops)):
        _require(isinstance(native_op, dict) and isinstance(web_op, dict), f"case {case_id} tick {tick} op {index} is not an object")
        for field in OP_FIELDS:
            _require(native_op.get(field) == web_op.get(field), f"case {case_id} tick {tick} op {index} field {field} differs")
        if native_op.get("kind") != "text":
            for field in NON_TEXT_OP_FIELDS:
                _require(native_op.get(field) == web_op.get(field), f"case {case_id} tick {tick} op {index} field {field} differs")

def _require_text_and_sprite(ops, case_id, source):
    texts = "".join(op.get("text") for op in ops if op.get("kind") == "text" and isinstance(op.get("text"), str))
    _require(TITLE in texts and BODY in texts, f"case {case_id} tick {STEADY_TICK} {source} text is missing at the steady age")
    _require(any(op.get("kind") == "sprite" for op in ops), f"case {case_id} tick {STEADY_TICK} {source} sprite is missing at the steady age")

def _render(rasterizer, ops, case_id, source, tick):
    canvas, rendered, skipped = rasterizer.render_frame({"ops": ops}, VIEWPORT)
    _require(tuple(canvas.shape) == (VIEWPORT[1], VIEWPORT[0], 4), f"case {case_id} tick {tick} {source} canvas shape differs")
    _require(int(skipped) == 0 and int(rendered) == len(ops), f"case {case_id} tick {tick} {source} raster skipped an op")
    return canvas

def _diff_rgb(left, right, np_module):
    return int(np_module.count_nonzero(np_module.any(left[..., :3] != right[..., :3], axis=2)))

def _review_case(case, elf_by_variant, web_by_case, rasterizer, np_module, image_class, out):
    case_id = case[0]
    native_by_variant = {
        variant: _capture_native(case, variant, elf_by_variant[variant])
        for variant in VARIANTS
    }
    metrics, case_diff, steady = [], 0, {}
    for tick in TICKS:
        theater_ops = native_by_variant["theater"][tick]
        original_ops = native_by_variant["original"][tick]
        web_ops = web_by_case[case_id][tick]["ops"]
        _require_raw_variant_ops(theater_ops, original_ops, case_id, tick)
        _require_matching_fields(theater_ops, web_ops, case_id, tick)
        theater_canvas = _render(rasterizer, theater_ops, case_id, "theater", tick)
        original_canvas = _render(rasterizer, original_ops, case_id, "original", tick)
        variant_diff = _diff_rgb(theater_canvas, original_canvas, np_module)
        _require(variant_diff == 0, f"case {case_id} tick {tick} variant RGB differs at {variant_diff} pixels")
        web_canvas = _render(rasterizer, web_ops, case_id, "web", tick)
        raw_diff = _diff_rgb(theater_canvas, web_canvas, np_module)
        _require(raw_diff == 0, f"case {case_id} tick {tick} native and web RGB differs at {raw_diff} pixels")
        if tick == STEADY_TICK:
            _require(bool(np_module.any(theater_canvas[..., :3] > 0)), f"case {case_id} tick {tick} native rendered no ink")
            _require_text_and_sprite(theater_ops, case_id, "native")
            _require_text_and_sprite(web_ops, case_id, "web")
            steady = {"native": theater_canvas, "web": web_canvas}
        metrics.append({"tick": tick, "nativeOps": len(theater_ops), "webOps": len(web_ops), "rawDiffPixels": raw_diff})
        case_diff += raw_diff
    _require(bool(steady), f"case {case_id} tick {STEADY_TICK} steady frame is missing")
    native_path = out / f"{case_id}.native.png"
    web_path = out / f"{case_id}.web.png"
    for path, canvas in ((native_path, steady["native"]), (web_path, steady["web"])):
        _require(not path.exists() and not path.is_symlink(), f"output file already exists - {path.name}")
        image_class.fromarray(canvas).save(path)
    native_ops_by_variant = {
        variant: sum(len(native_by_variant[variant][tick]) for tick in TICKS)
        for variant in VARIANTS
    }
    record = {
        "id": case_id,
        "nativeFile": native_path.name,
        "nativePngSha256": _sha256_file(native_path),
        "webFile": web_path.name,
        "webPngSha256": _sha256_file(web_path),
        "frames": metrics,
        "rawDiffPixels": case_diff,
    }
    return record, native_ops_by_variant

def _run(out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import numpy as np_module
    import pack6_ref_raster as raster_module
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from PIL import Image

    rasterizer = raster_module.ReferenceRasterizer(raster_module.Pack6AssetStore())
    out = _prepare_out(out_arg)
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    web_by_case = _load_web_frames()
    out.mkdir(parents=True, exist_ok=True)
    records = []
    native_ops_by_variant = {variant: 0 for variant in VARIANTS}
    total_raw_diff = 0
    frame_count = 0
    for case in CASES:
        record, case_native_ops = _review_case(case, ELF_BY_VARIANT, web_by_case, rasterizer, np_module, Image, out)
        records.append(record)
        for variant in VARIANTS:
            native_ops_by_variant[variant] += case_native_ops[variant]
        total_raw_diff += record["rawDiffPixels"]
        frame_count += len(record["frames"])
        print(f"popup case {record['id']} ticks {len(TICKS)} rawDiffPixels {record['rawDiffPixels']}")
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "ticks": list(TICKS),
        "elfSha256": elf_hashes,
        "caseCount": len(records),
        "frameCount": frame_count,
        "nativeOpsByVariant": native_ops_by_variant,
        "totalRawDiffPixels": total_raw_diff,
        "cases": records,
    }
    report_path = out / "popup.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - popup.json")
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        handle.write("\n")
    print(f"popup review cases {len(records)} frames {frame_count} totalRawDiffPixels {total_raw_diff} - popup.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 CommonPop popup review."""
    parser = argparse.ArgumentParser(description="Pack 6 CommonPop popup review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
