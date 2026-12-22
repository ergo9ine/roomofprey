#!/usr/bin/env python3
"""Pack 6 overlay review against both ELFs.
Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse, hashlib, json
import subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT, VARIANTS = (1280, 768), ("theater", "original")
REPORT_FORMAT, PAYLOAD_FORMAT = "rop6-overlay-review-v1", "rop6-overlay-traces-v1"
SCHEDULES = (
    (6, 0, (), 66, 431), (6, 1, (), 66, 592),
    (15, 0, ((35, 37),), 62, 657), (15, 1, ((35, 37),), 62, 657),
    (15, 0, ((5, 7), (19, 25), (35, 37)), 62, 657),
    (15, 1, ((5, 7), (19, 25), (35, 37)), 62, 657),
)
FRAMES_PER_VARIANT, OPS_PER_VARIANT = sum(s[3] for s in SCHEDULES), sum(s[4] for s in SCHEDULES)
STATE_OFFSETS = {6: (0xCD, 0xC0, 0xC4), 15: (0xCC, 0xD0, None)}
SYM_LOAD_XLS, SYM_GET_XLS_COUNT = "_ZN11GameUtilXls11LoadXlsDataEa", "_ZN11GameUtilXls11GetXlsCountEa"
SYM_SLM_SLOT, SYM_SLM_CTOR = "_ZN9SingletonI4cSlmE10_pInstanceE", "_ZN4cSlmC1Ev"
SYM_SLM_INIT, SYM_SLM_SHOW_FIELD = "_ZN4cSlm7InitSlmEv", "_ZN4cSlm9ShowFieldEiiiib"
SYM_SET_MISSION_IDX, SYM_ITEM_START_POP = "_ZN15EventMapMission13SetMissionIdxEib", "_ZN7ItemPop8StartPopEa"

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _canonical(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":"))

def _sha256_json(value):
    return hashlib.sha256(_canonical(value).encode("utf-8")).hexdigest()

def _require_int(value, label, low=None, high=None):
    _require(type(value) is int, f"{label} is not an exact integer")
    _require(low is None or value >= low, f"{label} is below {low}")
    _require(high is None or value <= high, f"{label} exceeds {high}")

def _validate_payload(payload):
    """Require payload shape and exact scalars and return the frame lists."""
    _require(isinstance(payload, dict) and set(payload) == {"format", "runs"}, "payload keys differ")
    _require(_canonical(payload["format"]) == _canonical(PAYLOAD_FORMAT), "payload format differs")
    runs = payload["runs"]
    _require(isinstance(runs, list) and len(runs) == len(SCHEDULES), "payload run count differs")
    frames_by_run = []
    for index, (form_id, flag, taps, ticks, _ops) in enumerate(SCHEDULES):
        run = runs[index]
        label = f"run {index + 1} form {form_id} flag {flag} taps {taps}"
        _require(isinstance(run, dict) and set(run) == {"form", "flag", "taps", "frames"}, f"{label} keys differ")
        expected = {"form": form_id, "flag": flag, "taps": [list(pair) for pair in taps]}
        _require(_canonical({key: run[key] for key in expected}) == _canonical(expected), f"{label} scalars differ")
        frames = run["frames"]
        _require(isinstance(frames, list) and len(frames) == ticks, f"{label} frame count differs")
        _require(all(isinstance(frame, list) and len(frame) == 4 for frame in frames), f"{label} a frame differs")
        frames_by_run.append(frames)
    return frames_by_run

def _load_payload():
    """Run the fixed sibling Node trace builder and validate its payload."""
    completed = subprocess.run(["node", str(HERE / "rop6_overlay_review.mjs")], check=True, capture_output=True, text=True, encoding="utf-8", cwd=ROOT)
    return _validate_payload(json.loads(completed.stdout))

def _first_diff(supplied_text, native_text):
    """Return a compact snippet around the first canonical difference."""
    limit = min(len(supplied_text), len(native_text))
    index = next((pos for pos in range(limit) if supplied_text[pos] != native_text[pos]), limit)
    start = max(0, index - 40)
    return f"at {index} supplied {supplied_text[start:index + 80]} native {native_text[start:index + 80]}"


def _op_int(op, field, label):
    value = op.get(field)
    _require(type(value) is int, f"{label} {field} is not an exact integer")
    return value

def _rect(value, label, field):
    _require(isinstance(value, list) and len(value) == 4, f"{label} {field} differs from a four item list")
    _require(all(type(item) is int for item in value), f"{label} {field} items are not exact integers")
    _require(value[2] >= 0 and value[3] >= 0, f"{label} {field} size is negative")
    return list(value)

def _layers_from_ops(ops, form_id, label):
    """Convert native ops for one form to shared overlay layers in order."""
    layers = []
    for op_index, op in enumerate(ops):
        op_label = f"{label} op {op_index + 1}"
        _require(isinstance(op, dict), f"{op_label} is not an object")
        _require(type(op.get("formId")) is int and op.get("formId") == form_id, f"{op_label} form differs")
        kind = op.get("kind")
        _require(type(kind) is str, f"{op_label} kind is not text")
        if kind == "sprite":
            set_no, data_idx, cut_idx, img_no = (_op_int(op, f, op_label) for f in ("setNo", "dataIdx", "cutIdx", "imgNo"))
            _require(min(set_no, data_idx, cut_idx, img_no) >= 0, f"{op_label} sprite identity is negative")
            clip = _rect(op.get("clip"), op_label, "clip")
            last = layers[-1] if layers else None
            if last and last[0] == "s" and tuple(last[1:5]) == (set_no, data_idx, cut_idx, clip):
                last[5].append(img_no)
            else:
                layers.append(["s", set_no, data_idx, cut_idx, clip, [img_no]])
        elif kind == "image":
            set_no, img_no, x, y, w, h, alpha = (_op_int(op, f, op_label) for f in ("setNo", "imgNo", "x", "y", "w", "h", "alpha"))
            _require(set_no >= 0 and img_no >= 0, f"{op_label} image identity is negative")
            _require(w > 0 and h > 0, f"{op_label} image size is not positive")
            _require_int(alpha, f"{op_label} image alpha", 0, 255)
            layers.append(["i", set_no, img_no, x, y, w, h, alpha, _rect(op.get("clip"), op_label, "clip")])
        elif kind == "text":
            font_slot, align, alpha = (_op_int(op, f, op_label) for f in ("fontSlot", "align", "alpha"))
            text = op.get("text")
            box = _rect(op.get("box"), op_label, "box")
            _require(font_slot >= 0, f"{op_label} text font slot is negative")
            _require(type(text) is str, f"{op_label} text content is not text")
            _require_int(alpha, f"{op_label} text alpha", 0, 255)
            layers.append(["t", font_slot, text, box[0], box[1], box[2], align, alpha])
        elif kind == "rect":
            alpha = _op_int(op, "alpha", op_label)
            box = _rect(op.get("box"), op_label, "box")
            _require(op.get("color") == "#000000", f"{op_label} rect color differs from black")
            _require(box[2] > 0 and box[3] > 0, f"{op_label} rect size is not positive")
            _require_int(alpha, f"{op_label} rect alpha", 0, 255)
            layers.append(["d", box[0], box[1], box[2], box[3], alpha])
        else:
            _require(False, f"{op_label} kind {kind} is unsupported")
    return layers

def _native_frame(guest, form_ptr, form_id, frame, age, ticks, label):
    """Build one native frame without reading fields from a removed form."""
    _require(isinstance(frame, dict), f"{label} native frame is not an object")
    forms, ops = frame.get("forms"), frame.get("ops")
    _require(isinstance(forms, list) and all(type(form) is int for form in forms), f"{label} native forms differ")
    _require(isinstance(ops, list), f"{label} native ops differ from a list")
    if age == 0 or age == ticks - 1:
        _require(forms == [], f"{label} edge forms differ from an empty list")
        _require(not ops, f"{label} edge ops differ from an empty list")
        return [None, None, None, []]
    _require(forms == [form_id], f"{label} native forms differ from only form {form_id}")
    offsets = STATE_OFFSETS.get(form_id)
    _require(offsets is not None, f"{label} native form {form_id} is unsupported")
    state_offset, alpha_offset, counter_offset = offsets
    state = guest.r8(form_ptr + state_offset)
    alpha = guest.r32(form_ptr + alpha_offset)
    counter = guest.r32(form_ptr + counter_offset) if counter_offset is not None else None
    if counter_offset is not None:
        _require_int(counter, f"{label} native counter", 0)
    _require_int(state, f"{label} native state", 0, 2)
    _require_int(alpha, f"{label} native alpha", 0, 100)
    return [state, alpha, counter, _layers_from_ops(ops, form_id, label)]

def _ops_count(frames):
    return sum(len(layer[5]) if layer[0] == "s" else 1 for frame in frames for layer in frame[3])

def _load_sheets(guest, ctx, sheets, label):
    for sheet in sheets:
        guest.call(SYM_LOAD_XLS, ctx["xls"], sheet, timeout_ms=120000)
        count = guest.call(SYM_GET_XLS_COUNT, ctx["xls"], sheet, timeout_ms=120000)
        _require(type(count) is int and count > 0, f"{label} sheet {sheet} count is not positive")

def _show_form(oracle, guest, ctx, form_id, label):
    """Show one form and require its stored id word."""
    form_ptr = oracle.show_form(guest, ctx["ui"], form_id)
    _require(bool(form_ptr) and guest.r16(form_ptr + 0x60) == form_id, f"{label} form id word differs")
    guest.form_ptr_to_id[form_ptr] = form_id
    return form_ptr

def _setup_banner(guest, ctx, variant, flag):
    """Show the banner through the SLM field flow and seed field 1 goal 7."""
    import pack6_ui_oracle as oracle
    label = f"variant {variant} banner"
    _load_sheets(guest, ctx, (16, 15), label)
    slm = oracle._singleton_ensure(guest, SYM_SLM_SLOT, SYM_SLM_CTOR, 0x2000)
    _require(bool(slm), f"{label} SLM singleton is missing")
    guest.call(SYM_SLM_INIT, slm, timeout_ms=120000)
    field = guest.call(SYM_SLM_SHOW_FIELD, slm, 1, 0xFFFFFFFF, 0, 0, 0, timeout_ms=120000)
    _require(bool(field) and field == guest.r32(slm + 0x50) and not guest.r32(slm + 0x54), f"{label} field differs")
    _require(bool(guest.r32(field + 0x64)), f"{label} field name is missing")
    form_ptr = _show_form(oracle, guest, ctx, 6, label)
    guest.call(SYM_SET_MISSION_IDX, form_ptr, 7, flag, timeout_ms=120000)
    return form_ptr

def _setup_item(guest, ctx, variant, flag):
    """Show the item form with item 1 and the given non-inventory variant."""
    import pack6_ui_oracle as oracle
    label = f"variant {variant} item"
    _load_sheets(guest, ctx, (11,), label)
    form_ptr = _show_form(oracle, guest, ctx, 15, label)
    guest.w16(form_ptr + 0xCE, 1)
    _require(guest.r16(form_ptr + 0xCE) == 1, f"{label} item index differs from 1")
    _require(guest.r8(form_ptr + 0xD4) == 0, f"{label} inventory flag differs from zero")
    guest.call(SYM_ITEM_START_POP, form_ptr, flag, timeout_ms=120000)
    return form_ptr

def _native_run(variant, elf_path, index, schedule, supplied_frames):
    """Generate one native run in a fresh guest and compare every tick."""
    from pack6_menu_review import _publish_context, _require_symbols, _unlock_input
    import pack6_ui_oracle as oracle
    form_id, flag, taps, ticks, expected_ops = schedule
    press_ages = {press for press, _release in taps}
    release_ages = {_release for _press, _release in taps}
    run_label = f"variant {variant} run {index + 1} form {form_id} flag {flag} taps {taps}"
    symbols = (SYM_LOAD_XLS, SYM_GET_XLS_COUNT, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW)
    symbols += (SYM_SLM_SLOT, SYM_SLM_CTOR, SYM_SLM_INIT, SYM_SLM_SHOW_FIELD, SYM_SET_MISSION_IDX) if form_id == 6 else (SYM_ITEM_START_POP,)
    native_frames = []
    with oracle.Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"{run_label} guest chose the wrong ELF")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, symbols, variant)
        setup = _setup_banner if form_id == 6 else _setup_item
        form_ptr = setup(guest, ctx, variant, flag)
        ui = ctx["ui"]
        for age in range(ticks):
            label = f"{run_label} tick {age}"
            if age:
                guest.tick_ms += 33
                if age in press_ages:
                    guest.send_touch_press(640, 400, ui=0)
                elif age in release_ages:
                    guest.send_touch_release(640, 400, ui=0)
                else:
                    guest.update_input()
                guest.call(oracle.SYM_UI_PROCESS, ui, timeout_ms=120000)
            guest.begin_frame()
            guest.call(oracle.SYM_UI_DRAW, ui, timeout_ms=120000)
            frame = guest.end_frame()
            _unlock_input(guest)
            native = _native_frame(guest, form_ptr, form_id, frame, age, ticks, label)
            supplied_text = _canonical(supplied_frames[age])
            native_text = _canonical(native)
            _require(native_text == supplied_text, f"{label} canonical frame differs {_first_diff(supplied_text, native_text)}")
            native_frames.append(native)
    _require(_ops_count(native_frames) == expected_ops, f"{run_label} native ops differ from {expected_ops}")
    return native_frames

def _milestones(frames):
    """Summarize one native run without copying its layers."""
    first = lambda index, expected: next((a for a, f in enumerate(frames) if type(f[index]) is int and f[index] == expected), None)
    ended = frames and frames[-1] == [None, None, None, []]
    return {
        "firstVisibleAge": next((age for age, frame in enumerate(frames) if frame[3]), None),
        "firstPositiveAlphaAge": next((age for age, frame in enumerate(frames) if type(frame[1]) is int and frame[1] > 0), None),
        "fullAlphaAge": first(1, 100),
        "settledAge": first(0, 1),
        "closingStartAge": first(0, 2),
        "goneAge": len(frames) - 1 if ended else None,
    }

def _run_variant(variant, elf_path, frames_by_run):
    """Generate all six native runs for one variant."""
    milestones, ops, verified_runs = [], [], []
    for index, schedule in enumerate(SCHEDULES):
        form_id, flag, taps = schedule[:3]
        frames = _native_run(variant, elf_path, index, schedule, frames_by_run[index])
        milestones.append(_milestones(frames))
        ops.append(_ops_count(frames))
        verified_runs.append({"form": form_id, "flag": flag, "taps": [list(pair) for pair in taps], "frames": frames})
    return {"milestones": milestones, "ops": ops, "runs": verified_runs}

def _run(out_arg):
    """Run the overlay review and write overlay.json on full success."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from pack6_menu_review import _sha256_file
    out = Path(out_arg).expanduser().resolve()
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    frames_by_run = _load_payload()
    results = {variant: _run_variant(variant, ELF_BY_VARIANT[variant], frames_by_run) for variant in VARIANTS}
    _require(results["theater"]["milestones"] == results["original"]["milestones"], "variant native milestones disagree")
    for index, milestone in enumerate(results["theater"]["milestones"]):
        complete = milestone["firstVisibleAge"] is not None and milestone["goneAge"] == SCHEDULES[index][3] - 1
        _require(complete, f"run {index + 1} native milestones are incomplete")
    verified_runs = results["theater"]["runs"]
    trace_hashes = [_sha256_json(run) for run in verified_runs]
    traces_sha256 = _sha256_json(verified_runs)
    schedules = []
    for (form_id, flag, taps, ticks, _ops), native_ops, milestone in zip(SCHEDULES, results["theater"]["ops"], results["theater"]["milestones"]):
        schedules.append({"form": form_id, "flag": flag, "taps": [list(pair) for pair in taps], "ticks": ticks,
                          "ops": native_ops, "nativeOps": native_ops, "milestones": milestone})
    report = {
        "format": REPORT_FORMAT, "ok": True, "framesPerVariant": FRAMES_PER_VARIANT,
        "opsPerVariant": OPS_PER_VARIANT, "mismatches": 0, "schedules": schedules,
        "variants": {variant: {"sha256": elf_hashes[variant], "frames": FRAMES_PER_VARIANT, "ops": OPS_PER_VARIANT,
                               "mismatches": 0, "tracesSha256": traces_sha256, "hashes": trace_hashes} for variant in VARIANTS},
    }
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "overlay.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - overlay.json")
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"overlay review runs {len(verified_runs)} frames {FRAMES_PER_VARIANT} ops {OPS_PER_VARIANT} mismatches 0 - overlay.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 overlay review."""
    parser = argparse.ArgumentParser(description="Pack 6 overlay review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
