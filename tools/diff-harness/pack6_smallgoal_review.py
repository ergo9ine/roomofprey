#!/usr/bin/env python3
"""Pack 6 SmallGoalManager review against both ELFs.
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
REPORT_FORMAT, PAYLOAD_FORMAT = "rop6-smallgoal-review-v1", "rop6-smallgoal-traces-v1"
SCHEDULES = (
    (((0, 72, 0),), 367, 96, 285),
    (((0, 72, 1),), 367, 76, 276),
    (((0, 72, 0), (0, 75, 0), (0, 25, 0)), 355, 194, 870),
    (((0, 72, 1), (0, 75, 0), (0, 25, 0)), 367, 174, 801),
    (((0, 72, 0), (10, 72, 1)), 355, 172, 564),
    (((0, 72, 1), (36, 75, 0), (54, 25, 1)), 355, 154, 795),
    (((0, 72, 1), (0, 75, 1), (50, 25, 1)), 355, 154, 843),
)
FRAMES_PER_VARIANT = sum(schedule[2] for schedule in SCHEDULES)
OPS_PER_VARIANT = sum(schedule[3] for schedule in SCHEDULES)
SYM_LOAD_XLS = "_ZN11GameUtilXls11LoadXlsDataEa"
SYM_GET_XLS_COUNT = "_ZN11GameUtilXls11GetXlsCountEa"
SYM_SGM_SLOT = "_ZN9SingletonI16SmallGoalManagerE10_pInstanceE"
SYM_SGM_CTOR = "_ZN16SmallGoalManagerC1Ev"
SYM_SGM_ADD = "_ZN16SmallGoalManager12AddSmallGoalEsbi"
SYM_SGM_DRAW = "_ZN16SmallGoalManager4DrawEv"
SYM_TEXT_WIDTH = "_ZN15cSmartCacheFont22flGetRenderStringWidthEPKcj"
SYM_ZOOM_ALPHA = "_ZN17cflOpenglGraphics16flSetAlphaInZoomEjijj"
SYMBOLS = (
    SYM_LOAD_XLS, SYM_GET_XLS_COUNT, SYM_SGM_SLOT, SYM_SGM_CTOR,
    SYM_SGM_ADD, SYM_SGM_DRAW, SYM_TEXT_WIDTH, SYM_ZOOM_ALPHA,
)

def _require(condition, message):
    """Raise a ValueError when a required evidence condition fails."""
    if not condition:
        raise ValueError(message)

def _canonical(value):
    """Return the canonical JSON text for one value."""
    return json.dumps(
        value, ensure_ascii=False, allow_nan=False,
        sort_keys=True, separators=(",", ":"),
    )

def _sha256_json(value):
    """Return the SHA-256 hex digest of the canonical JSON for one value."""
    return hashlib.sha256(_canonical(value).encode("utf-8")).hexdigest()

def _require_int(value, label, low=None, high=None):
    """Require one exact integer inside the given bounds."""
    _require(type(value) is int, f"{label} is not an exact integer")
    _require(low is None or value >= low, f"{label} is below {low}")
    _require(high is None or value <= high, f"{label} exceeds {high}")

def _require_color(value, label, field):
    """Require one lowercase or uppercase six digit hex colour string."""
    _require(
        type(value) is str and len(value) == 7 and value[0] == "#"
        and all(char in "0123456789abcdefABCDEF" for char in value[1:]),
        f"{label} {field} differs from a six digit hex colour",
    )
    return value

def _box(value, label, field):
    """Require one native four item integer box and return it as a list."""
    _require(
        isinstance(value, list) and len(value) == 4,
        f"{label} {field} differs from a four item list",
    )
    _require(
        all(type(item) is int for item in value),
        f"{label} {field} items are not exact integers",
    )
    _require(value[2] >= 0 and value[3] >= 0, f"{label} {field} size is negative")
    return list(value)

def _op_int(op, field, label):
    """Return one native op field after requiring an exact integer."""
    value = op.get(field)
    _require(type(value) is int, f"{label} {field} is not an exact integer")
    return value

def _validate_op(op, label):
    """Require one supplied normalized op against the shared contract."""
    _require(
        isinstance(op, list) and bool(op) and type(op[0]) is str,
        f"{label} op differs from a nonempty list",
    )
    kind = op[0]
    if kind == "rect":
        _require(len(op) == 7, f"{label} rect op length differs")
        for index in range(1, 5):
            _require_int(op[index], f"{label} rect item {index}")
        _require(op[3] >= 0 and op[4] >= 0, f"{label} rect size is negative")
        _require_color(op[5], label, "colour")
        _require_int(op[6], f"{label} rect alpha", 0, 255)
    elif kind == "text":
        _require(len(op) == 10, f"{label} text op length differs")
        for index in range(1, 5):
            _require_int(op[index], f"{label} text item {index}")
        _require(op[3] >= 0 and op[4] >= 0, f"{label} text size is negative")
        _require(
            type(op[5]) is str and bool(op[5]),
            f"{label} text content differs from nonempty text",
        )
        _require_int(op[6], f"{label} text slot", 0)
        _require_int(op[7], f"{label} text align")
        _require_color(op[8], label, "colour")
        _require_int(op[9], f"{label} text alpha", 0, 255)
    elif kind == "sprite":
        _require(len(op) == 9, f"{label} sprite op length differs")
        for index in range(1, 9):
            _require_int(op[index], f"{label} sprite item {index}")
        _require(
            op[1] >= 0 and op[2] >= 0 and op[3] >= 0,
            f"{label} sprite identity is negative",
        )
        _require(op[6] >= 0 and op[7] >= 0, f"{label} sprite size is negative")
        _require_int(op[8], f"{label} sprite alpha", 0, 255)
    else:
        _require(False, f"{label} kind {kind} is unsupported")

def _validate_payload(payload):
    """Require payload shape and exact scalars and return the frame lists."""
    _require(
        isinstance(payload, dict) and set(payload) == {"format", "runs"},
        "payload keys differ",
    )
    _require(
        _canonical(payload["format"]) == _canonical(PAYLOAD_FORMAT),
        "payload format differs",
    )
    runs = payload["runs"]
    _require(
        isinstance(runs, list) and len(runs) == len(SCHEDULES),
        "payload run count differs",
    )
    frames_by_run = []
    for index, (events, width, ticks, expected_ops) in enumerate(SCHEDULES):
        run = runs[index]
        label = f"run {index + 1} events {events} width {width}"
        _require(
            isinstance(run, dict) and set(run) == {"events", "width", "frames"},
            f"{label} keys differ",
        )
        expected_events = [list(event) for event in events]
        _require(
            _canonical(run["events"]) == _canonical(expected_events),
            f"{label} events differ",
        )
        _require(
            type(run["width"]) is int and run["width"] == width,
            f"{label} width differs",
        )
        frames = run["frames"]
        _require(
            isinstance(frames, list) and len(frames) == ticks,
            f"{label} frame count differs",
        )
        _require(frames[-1] == [], f"{label} final frame differs from an empty list")
        ops_total = 0
        for frame_index, frame in enumerate(frames):
            _require(
                isinstance(frame, list),
                f"{label} frame {frame_index} differs from a list",
            )
            ops_total += len(frame)
            for op_index, op in enumerate(frame):
                _validate_op(op, f"{label} frame {frame_index} op {op_index + 1}")
        _require(
            ops_total == expected_ops,
            f"{label} supplied ops differ from {expected_ops}",
        )
        frames_by_run.append(frames)
    return frames_by_run

def _load_payload():
    """Run the fixed sibling Node trace builder and validate its payload."""
    completed = subprocess.run(
        ["node", str(HERE / "rop6_smallgoal_review.mjs")],
        check=True, capture_output=True, text=True, encoding="utf-8", cwd=ROOT,
    )
    return _validate_payload(json.loads(completed.stdout))

def _first_diff(supplied_text, native_text):
    """Return a compact snippet around the first canonical difference."""
    limit = min(len(supplied_text), len(native_text))
    index = next(
        (pos for pos in range(limit) if supplied_text[pos] != native_text[pos]),
        limit,
    )
    start = max(0, index - 40)
    return (
        f"at {index} supplied {supplied_text[start:index + 80]} "
        f"native {native_text[start:index + 80]}"
    )

def _native_frame(ops, zoom_calls, label):
    """Convert one native guest frame to normalized ops in draw order.

    The guest text fill travels in the outlineColor field because the
    SetNOLFontColor hook stores the fill word there. Text alpha is read
    directly from the guest op. A sprite with preceding text alpha below
    255 consumes the next zoom alpha percent and uses its rounded byte.
    """
    _require(isinstance(ops, list), f"{label} native ops differ from a list")
    converted = []
    last_text_alpha = None
    zoom_index = 0
    for op_index, op in enumerate(ops):
        op_label = f"{label} op {op_index + 1}"
        _require(isinstance(op, dict), f"{op_label} is not an object")
        kind = op.get("kind")
        _require(type(kind) is str, f"{op_label} kind is not text")
        if kind == "rect":
            box = _box(op.get("box"), op_label, "box")
            color = _require_color(op.get("color"), op_label, "colour")
            alpha = _op_int(op, "alpha", op_label)
            _require_int(alpha, f"{op_label} rect alpha", 0, 255)
            converted.append(
                ["rect", box[0], box[1], box[2], box[3], color, alpha]
            )
        elif kind == "text":
            box = _box(op.get("box"), op_label, "box")
            text = op.get("text")
            _require(
                type(text) is str and bool(text),
                f"{op_label} text content differs from nonempty text",
            )
            slot = _op_int(op, "fontSlot", op_label)
            _require_int(slot, f"{op_label} text slot", 0)
            align = _op_int(op, "align", op_label)
            color = _require_color(op.get("outlineColor"), op_label, "fill")
            alpha = _op_int(op, "alpha", op_label)
            _require_int(alpha, f"{op_label} text alpha", 0, 255)
            last_text_alpha = alpha
            converted.append(
                ["text", box[0], box[1], box[2], box[3], text, slot, align, color, alpha]
            )
        elif kind == "sprite":
            set_no = _op_int(op, "setNo", op_label)
            data_idx = _op_int(op, "dataIdx", op_label)
            cut_idx = _op_int(op, "cutIdx", op_label)
            _require(
                set_no >= 0 and data_idx >= 0 and cut_idx >= 0,
                f"{op_label} sprite identity is negative",
            )
            x_value = _op_int(op, "x", op_label)
            y_value = _op_int(op, "y", op_label)
            w_value = _op_int(op, "w", op_label)
            h_value = _op_int(op, "h", op_label)
            _require(
                w_value >= 0 and h_value >= 0,
                f"{op_label} sprite size is negative",
            )
            raw_alpha = _op_int(op, "alpha", op_label)
            _require_int(raw_alpha, f"{op_label} sprite alpha", 0, 255)
            _require(
                last_text_alpha is not None,
                f"{op_label} sprite has no preceding text",
            )
            if last_text_alpha < 255:
                _require(
                    zoom_index < len(zoom_calls),
                    f"{op_label} sprite zoom alpha is missing",
                )
                pct = zoom_calls[zoom_index]
                zoom_index += 1
                _require_int(pct, f"{op_label} zoom percent", 0, 100)
                alpha = (pct * 255 + 50) // 100
                _require(
                    alpha == last_text_alpha,
                    f"{op_label} zoom alpha differs from preceding text alpha",
                )
            else:
                alpha = raw_alpha
                if zoom_index < len(zoom_calls):
                    pct = zoom_calls[zoom_index]
                    if (
                        type(pct) is int and 0 <= pct <= 100
                        and (pct * 255 + 50) // 100 == 255
                    ):
                        zoom_index += 1
            converted.append(
                [
                    "sprite", set_no, data_idx, cut_idx,
                    x_value, y_value, w_value, h_value, alpha,
                ]
            )
        else:
            _require(False, f"{op_label} kind {kind} is unsupported")
    _require(
        zoom_index == len(zoom_calls),
        f"{label} zoom alpha calls were not exhausted",
    )
    return converted

def _load_sheets(guest, ctx, variant):
    """Load sheets 16 and 15 and 17 and require positive row counts."""
    label = f"variant {variant}"
    for sheet in (16, 15, 17):
        guest.call(SYM_LOAD_XLS, ctx["xls"], sheet, timeout_ms=120000)
        count = guest.call(SYM_GET_XLS_COUNT, ctx["xls"], sheet, timeout_ms=120000)
        _require(
            type(count) is int and count > 0,
            f"{label} sheet {sheet} count is not positive",
        )

def _run_variant(variant, elf_path, frames_by_run):
    """Boot one variant once and generate all seven native runs in order."""
    from pack6_menu_review import _publish_context, _require_symbols
    from pack6_ui_guest import PASS
    import pack6_ui_oracle as oracle
    width_box = [SCHEDULES[0][1]]
    alpha_calls = []

    def _zoom_hook(gg):
        """Record one zoom alpha percent and let the genuine setter run."""
        alpha_calls.append(gg.args(5)[2])
        return PASS

    runs, ops_counts = [], []
    with oracle.Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(
            Path(guest.elf_path).resolve() == Path(elf_path).resolve(),
            f"variant {variant} guest chose the wrong ELF",
        )
        _require_symbols(guest, SYMBOLS, variant)
        guest.hook_function(SYM_TEXT_WIDTH, lambda gg: width_box[0])
        guest.hook_function(SYM_ZOOM_ALPHA, _zoom_hook)
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _load_sheets(guest, ctx, variant)
        sm = oracle._singleton_ensure(guest, SYM_SGM_SLOT, SYM_SGM_CTOR, 0x2000)
        _require(bool(sm), f"variant {variant} SmallGoalManager singleton is missing")
        _require(
            guest.r32(sm + 4) == sm + 4,
            f"variant {variant} SmallGoalManager queue is not empty at start",
        )
        for index, (events, width, ticks, expected_ops) in enumerate(SCHEDULES):
            width_box[0] = width
            supplied_frames = frames_by_run[index]
            run_label = f"variant {variant} run {index + 1} events {events} width {width}"
            native_frames, native_ops = [], 0
            for age in range(ticks):
                label = f"{run_label} tick {age}"
                for event_age, goal_idx, complete_bit in events:
                    if event_age == age:
                        guest.call(
                            SYM_SGM_ADD, sm, goal_idx, complete_bit,
                            0xFFFFFFFF, timeout_ms=120000,
                        )
                guest.tick_ms += 33
                alpha_calls.clear()
                guest.begin_frame()
                guest.call(SYM_SGM_DRAW, sm, timeout_ms=120000)
                frame = guest.end_frame()
                queue_empty = guest.r32(sm + 4) == sm + 4
                _require(
                    queue_empty == (age == ticks - 1),
                    f"{label} queue empty state differs at terminal tick {ticks - 1}",
                )
                _require(
                    isinstance(frame, dict),
                    f"{label} native frame is not an object",
                )
                native = _native_frame(frame.get("ops"), alpha_calls, label)
                supplied_text = _canonical(supplied_frames[age])
                native_text = _canonical(native)
                _require(
                    native_text == supplied_text,
                    f"{label} canonical frame differs "
                    f"{_first_diff(supplied_text, native_text)}",
                )
                native_frames.append(native)
                native_ops += len(native)
            _require(
                native_ops == expected_ops,
                f"{run_label} native ops differ from {expected_ops}",
            )
            ops_counts.append(native_ops)
            runs.append(
                {
                    "events": [list(event) for event in events],
                    "width": width,
                    "frames": native_frames,
                }
            )
    return {"ops": ops_counts, "runs": runs}

def _run(out_arg):
    """Run the SmallGoalManager review and write smallgoal.json on success."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from pack6_menu_review import _sha256_file
    out = Path(out_arg).expanduser().resolve()
    _require(
        not out.exists() or (out.is_dir() and not any(out.iterdir())),
        "output path must be a new or empty directory",
    )
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(
            elf_path is not None and Path(elf_path).is_file(),
            f"native ELF missing for variant {variant}",
        )
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(
            elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant),
            f"native ELF sha256 differs for variant {variant}",
        )
    frames_by_run = _load_payload()
    results = {
        variant: _run_variant(variant, ELF_BY_VARIANT[variant], frames_by_run)
        for variant in VARIANTS
    }
    _require(
        _canonical(results["theater"]["runs"])
        == _canonical(results["original"]["runs"]),
        "variant native runs disagree",
    )
    verified_runs = results["theater"]["runs"]
    trace_hashes = [_sha256_json(run) for run in verified_runs]
    traces_sha256 = _sha256_json(verified_runs)
    schedules = []
    for (events, width, ticks, _ops), native_ops in zip(
        SCHEDULES, results["theater"]["ops"]
    ):
        schedules.append(
            {
                "events": [list(event) for event in events],
                "width": width,
                "ticks": ticks,
                "ops": native_ops,
                "nativeOps": native_ops,
            }
        )
    widths = list(dict.fromkeys(schedule[1] for schedule in SCHEDULES))
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "framesPerVariant": FRAMES_PER_VARIANT,
        "opsPerVariant": OPS_PER_VARIANT,
        "mismatches": 0,
        "schedules": schedules,
        "widthInjection": {
            "symbol": SYM_TEXT_WIDTH,
            "mode": "per schedule return value",
            "widths": widths,
        },
        "limitations": [
            "Text width is injected by hooking flGetRenderStringWidth "
            "to return the schedule width",
            "Native font measuring is bypassed for every schedule",
        ],
        "variants": {
            variant: {
                "sha256": elf_hashes[variant],
                "frames": FRAMES_PER_VARIANT,
                "ops": OPS_PER_VARIANT,
                "mismatches": 0,
                "tracesSha256": traces_sha256,
                "hashes": trace_hashes,
            }
            for variant in VARIANTS
        },
    }
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "smallgoal.json"
    _require(
        not report_path.exists() and not report_path.is_symlink(),
        "output file already exists - smallgoal.json",
    )
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(
            report, handle, ensure_ascii=False,
            separators=(",", ":"), allow_nan=False,
        )
    print(
        f"smallgoal review runs {len(verified_runs)} "
        f"frames {FRAMES_PER_VARIANT} ops {OPS_PER_VARIANT} "
        "mismatches 0 - smallgoal.json"
    )
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 SmallGoalManager review."""
    parser = argparse.ArgumentParser(description="Pack 6 SmallGoalManager review")
    parser.add_argument(
        "--out-dir", type=Path, required=True,
        help="new or empty output directory",
    )
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
