#!/usr/bin/env python3
"""Pack 6 tutorial review against both ELFs.
Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT, VARIANTS = (1280, 768), ("theater", "original")
REPORT_FORMAT, PAYLOAD_FORMAT = "rop6-tutorial-review-v1", "rop6-tutorial-traces-v1"
EXPECTED_SITES = 131
IDS = (15, 16, 22, 23, 45)
PAIRS = ((None, None), (1, 4), (24, 27), (26, 29), (28, 31), (45, 48), (54, 63))
SCHEDULE = tuple((idx, down, release) for idx in IDS for down, release in PAIRS)
TICKS = 80
EXPECTED_RUNS, EXPECTED_FRAMES, EXPECTED_DRAWS = 35, 2800, 3270
BLEND_SOURCE_OVER = "source-over"
FORM_ID = 36
TOUCH_X, TOUCH_Y = 640, 384
SYM_TUTORIAL_RUN = "_ZN8Tutorial3RunEiPvPFvS0_ibEb"

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _sha256_json(value):
    """Return the sha256 of the canonical compact JSON encoding of value."""
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")).hexdigest()

def _run_sha256(run):
    return _sha256_json({"id": run["id"], "down": run["down"], "release": run["release"], "frames": run["frames"], "paints": run["paints"]})

def _runs_sha256(runs):
    return _sha256_json([{"id": run["id"], "down": run["down"], "release": run["release"], "frames": run["frames"], "paints": run["paints"]} for run in runs])

def _draw_count(runs):
    return sum(len(paint_frame) for run in runs for paint_frame in run["paints"])

def _validate_frame(frame, label):
    _require(isinstance(frame, list) and len(frame) <= 2, f"{label} frame differs from the required triplet list shape")
    for triplet_index, triplet in enumerate(frame):
        triplet_label = f"{label} triplet {triplet_index + 1}"
        _require(isinstance(triplet, list) and len(triplet) == 3, f"{triplet_label} differs from an exact triplet")
        _require(all(type(value) is int for value in triplet), f"{triplet_label} values are not exact integers")

def _validate_paint(paint, label):
    _require(isinstance(paint, list) and len(paint) == 6, f"{label} differs from an exact paint tuple")
    x, y, w, h, alpha, blend = paint
    _require(type(x) is int and type(y) is int, f"{label} x and y are not exact integers")
    _require(type(w) is int and w > 0, f"{label} w is not a positive exact integer")
    _require(type(h) is int and h > 0, f"{label} h is not a positive exact integer")
    _require(type(alpha) is int and 1 <= alpha <= 255, f"{label} alpha differs from the required integer range")
    _require(type(blend) is str and blend == BLEND_SOURCE_OVER, f"{label} blend differs from source-over")

def _validate_run(run, expected):
    idx, down, release = expected
    label = f"run id {idx} down {down} release {release}"
    _require(isinstance(run, dict) and set(run) == {"id", "down", "release", "frames", "paints"}, f"{label} keys differ from the required shape")
    _require(type(run["id"]) is int and run["id"] == idx, f"{label} id differs from the required id")
    for field, required in (("down", down), ("release", release)):
        value = run[field]
        if required is None:
            _require(value is None, f"{label} {field} differs from null")
        else:
            _require(type(value) is int and value == required, f"{label} {field} differs from the required tick")
    frames = run["frames"]
    _require(isinstance(frames, list) and len(frames) == TICKS, f"{label} frame count differs from {TICKS}")
    paints = run["paints"]
    _require(isinstance(paints, list) and len(paints) == TICKS, f"{label} paint frame count differs from {TICKS}")
    for tick, frame in enumerate(frames):
        tick_label = f"{label} tick {tick}"
        _validate_frame(frame, tick_label)
        paint_frame = paints[tick]
        _require(isinstance(paint_frame, list) and len(paint_frame) == len(frame), f"{tick_label} paint count differs from the frame part count")
        for paint_index, paint in enumerate(paint_frame):
            _validate_paint(paint, f"{tick_label} paint {paint_index + 1}")

def _validate_payload(payload):
    _require(isinstance(payload, dict) and set(payload) == {"format", "sites", "runs"}, "tutorial payload keys differ from the required shape")
    _require(payload["format"] == PAYLOAD_FORMAT, "tutorial payload format differs from the required format")
    _require(type(payload["sites"]) is int and payload["sites"] == EXPECTED_SITES, "tutorial payload sites differ from the required count")
    runs = payload["runs"]
    _require(isinstance(runs, list) and len(runs) == EXPECTED_RUNS, "tutorial run count differs from the required count")
    _require(len(SCHEDULE) == EXPECTED_RUNS, "tutorial schedule count differs from the required count")
    _require(len({item[0] for item in SCHEDULE}) == len(IDS), "tutorial schedule ids are not unique")
    for run, expected in zip(runs, SCHEDULE):
        _validate_run(run, expected)
    _require(_draw_count(runs) == EXPECTED_DRAWS, "tutorial payload draw count differs from the required count")

def _native_parts(frame, label):
    _require(isinstance(frame, dict) and isinstance(frame.get("ops"), list), f"{label} native frame has no ops list")
    triplets = []
    paints = []
    for op in frame["ops"]:
        _require(isinstance(op, dict), f"{label} native op is not an object")
        if op.get("formId") != FORM_ID:
            continue
        alpha = op.get("alpha")
        _require(type(alpha) is int, f"{label} native alpha is not an exact integer")
        if alpha <= 0:
            continue
        _require(op.get("kind") == "sprite", f"{label} native form 36 op differs from sprite")
        row = []
        for field in ("setNo", "dataIdx", "cutIdx"):
            value = op.get(field)
            _require(type(value) is int, f"{label} native sprite {field} is not an exact integer")
            row.append(value)
        paint = [op.get("x"), op.get("y"), op.get("w"), op.get("h"), alpha, op.get("blend")]
        _validate_paint(paint, f"{label} native paint {len(paints) + 1}")
        triplets.append(row)
        paints.append(paint)
    return triplets, paints

def _run_variant(variant, elf_path, runs):
    from pack6_menu_review import _publish_context, _require_symbols, _unlock_input
    import pack6_ui_oracle as oracle

    mismatches = 0
    with oracle.Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, (SYM_TUTORIAL_RUN, oracle.SYM_UI_DRAW), variant)
        snap = guest.snapshot()
        for run in runs:
            label = f"variant {variant} id {run['id']} down {run['down']} release {run['release']}"
            guest.restore(snap)
            _publish_context(guest, ctx, variant)
            guest.form_ptr_to_id.clear()
            guest.last_form_id = 0
            returned = guest.call(SYM_TUTORIAL_RUN, run["id"], 0, 0, 1 if run["id"] == 45 else 0)
            _require(bool(returned), f"{label} Tutorial Run returned zero")
            down, release = run["down"], run["release"]
            for tick in range(TICKS):
                tick_label = f"{label} tick {tick}"
                if down is not None and tick == down:
                    guest.send_touch_press(TOUCH_X, TOUCH_Y, ui=0)
                elif release is not None and tick == release:
                    guest.send_touch_release(TOUCH_X, TOUCH_Y, ui=0)
                else:
                    guest.update_input()
                oracle._ui_ticks(guest, ctx["ui"], 1)
                guest.begin_frame()
                guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=120000)
                frame = guest.end_frame()
                _unlock_input(guest)
                row, paints = _native_parts(frame, tick_label)
                expected = run["frames"][tick]
                expected_paints = run["paints"][tick]
                mismatches += row != expected
                _require(row == expected, f"{tick_label} native triplets {row} differ from supplied triplets {expected}")
                mismatches += paints != expected_paints
                _require(paints == expected_paints, f"{tick_label} native paint {paints} differs from supplied paint {expected_paints}")
    return mismatches

def _run(out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    out = Path(out_arg).expanduser().resolve()
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = hashlib.sha256(Path(elf_path).read_bytes()).hexdigest()
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    completed = subprocess.run(["node", str(HERE / "rop6_tutorial_review.mjs")], check=True, capture_output=True, text=True, cwd=ROOT)
    payload = json.loads(completed.stdout)
    _validate_payload(payload)
    runs = payload["runs"]
    mismatches_by_variant = {}
    for variant in VARIANTS:
        mismatches_by_variant[variant] = _run_variant(variant, ELF_BY_VARIANT[variant], runs)
    mismatches = sum(mismatches_by_variant.values())
    _require(mismatches == 0, "native and supplied tutorial triplets differ")
    total_frames = sum(len(run["frames"]) for run in runs)
    _require(total_frames == EXPECTED_FRAMES, "tutorial frame total differs from the required total")
    total_draws = _draw_count(runs)
    _require(total_draws == EXPECTED_DRAWS, "tutorial draw total differs from the required total")
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "tutorial.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - tutorial.json")
    trace_hashes = [_run_sha256(run) for run in runs]
    traces_sha256 = _runs_sha256(runs)
    variants_report = {variant: {"sha256": elf_hashes[variant], "frames": total_frames, "draws": total_draws, "mismatches": mismatches_by_variant[variant], "tracesSha256": traces_sha256, "hashes": trace_hashes} for variant in VARIANTS}
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "ids": list(IDS),
        "sites": EXPECTED_SITES,
        "traces": len(runs),
        "frames": total_frames,
        "draws": total_draws,
        "mismatches": mismatches,
        "variants": variants_report,
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"tutorial review traces {len(runs)} frames {total_frames} mismatches {mismatches} - tutorial.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 tutorial review."""
    parser = argparse.ArgumentParser(description="Pack 6 tutorial review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
