#!/usr/bin/env python3
"""Pack 6 typed narration review for op69 win 0 against both ELFs.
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
REPORT_FORMAT, PAYLOAD_FORMAT = "rop6-typing-review-v1", "rop6-typing-frames-v1"
EXPECTED_SITES, EXPECTED_BLOCKS = 1251, 374
EXPECTED_AUTOMATIC, EXPECTED_TAPPED = 60, 16
EXPECTED_RUNS = EXPECTED_AUTOMATIC + EXPECTED_TAPPED
MAX_TICKS, MAX_FRAMES = 600, 601
AUTO_WIDTH = 153
EXPECTED_PAIR_SHA256 = "97bd7b1def61c8b0afc8702265f292b3481776dde88538d5309643b9e14cfa04"
TAPPED_PARAMS = ((40, 10, 153), (60, 10, 320), (130, 15, 999), (66, 8, 17))
TAPPED_TAPS = ((1, 2, 3, 4, 5, 6), (7, 11, 25), (15,), (17, 18, 57, 60))
TAPPED_RUNS = tuple((hold, out, width, taps) for hold, out, width in TAPPED_PARAMS for taps in TAPPED_TAPS)
PHASE_RANK = {0: 0, 2: 1, 1: 2, -1: 3}
SYM_FONT_ALPHA = "_ZN5EFont12SetFontAlphaEh"
SYM_TEXT_WIDTH = "_ZN16cflTagLineString11flTextWidthEP11cflGraphics"
SYM_TYPING_END = "_ZN5EFont20IsPrintTextTypingEndEv"
SYM_FONT_INSTANCE = "gClEFont"
DRAW_TYPING_SYMBOLS = (
    "_ZN5EFont16DrawTypingStringEiiaPKc",
    "_ZN5EFont16DrawTypingStringEiiaPc",
    "_ZN5EFont16DrawTypingStringEiiaP12cflTagString",
)

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _require_ints(value, label):
    _require(isinstance(value, list) and all(type(item) is int for item in value), f"{label} is not an int list")
    return value

def _sha256_json(value):
    """Return the sha256 of the canonical compact JSON encoding of value."""
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")).hexdigest()

def _runs_sha256(runs):
    return _sha256_json([{"hold": run["hold"], "out": run["out"], "width": run["width"], "taps": run["taps"], "frames": run["frames"]} for run in runs])

def _validate_run(run, index):
    label = f"run {index + 1}"
    _require(isinstance(run, dict) and set(run) == {"hold", "out", "width", "taps", "frames"}, f"{label} keys differ from the required shape")
    for field in ("hold", "out", "width"):
        _require(type(run[field]) is int, f"{label} {field} is not an exact integer")
    _require(1 <= run["hold"] <= 32767, f"{label} hold differs from the valid tick range")
    _require(1 <= run["out"] <= 32767, f"{label} out differs from the valid tick range")
    _require(run["width"] >= 1, f"{label} width differs from the valid range")
    taps = _require_ints(run["taps"], f"{label} taps")
    _require(all(1 <= tap <= MAX_TICKS for tap in taps) and all(second > first for first, second in zip(taps, taps[1:])), f"{label} taps are not increasing ticks in the valid range")
    frames = run["frames"]
    _require(isinstance(frames, list) and 2 <= len(frames) <= MAX_FRAMES, f"{label} frame count differs from the valid range")
    rank = -1
    for frame_index, frame in enumerate(frames):
        frame_label = f"{label} frame {frame_index}"
        _require_ints(frame, frame_label)
        _require(len(frame) == 5, f"{frame_label} shape differs from five fields")
        phase, alpha, cur_line, revealed, ended = frame
        _require(phase in PHASE_RANK, f"{frame_label} phase differs from the valid range")
        _require(-1 <= alpha <= 100 and (alpha == -1) == (phase == -1), f"{frame_label} alpha differs from its phase")
        _require(phase != 2 or alpha == 100, f"{frame_label} hold alpha differs from 100")
        _require(0 <= cur_line <= 8, f"{frame_label} curLine differs from the single line range")
        _require(0 <= revealed <= run["width"] + 10, f"{frame_label} revealed differs from the supplied width range")
        _require(ended in (0, 1), f"{frame_label} ended differs from 0 or 1")
        _require(PHASE_RANK[phase] >= rank, f"{frame_label} phase differs from the forward phase order")
        rank = PHASE_RANK[phase]
        _require(frame_index == len(frames) - 1 or phase != -1, f"{frame_label} hidden phase is earlier than the final frame")
    _require(frames[0][0] == 0, f"{label} first phase differs from the initial phase")
    _require(frames[-1][0] == -1 and frames[-1][1] == -1, f"{label} final frame is not the hidden frame")
    _require(frames[-1][2:] == frames[-2][2:], f"{label} hidden frame differs from the previous font fields")

def _validate_payload(payload):
    _require(isinstance(payload, dict) and set(payload) == {"format", "sites", "blocks", "runs"}, "typing payload keys differ from the required shape")
    _require(payload["format"] == PAYLOAD_FORMAT, "typing payload format differs from the required format")
    _require(type(payload["sites"]) is int and type(payload["blocks"]) is int, "typing payload counts are not exact integers")
    _require(payload["sites"] == EXPECTED_SITES and payload["blocks"] == EXPECTED_BLOCKS, "typing payload counts differ from the required counts")
    runs = payload["runs"]
    _require(isinstance(runs, list) and len(runs) == EXPECTED_RUNS, "typing run count differs from the required count")
    for index, run in enumerate(runs):
        _validate_run(run, index)
    pairs = [[run["hold"], run["out"]] for run in runs[:EXPECTED_AUTOMATIC]]
    _require(all(first < second for first, second in zip(pairs, pairs[1:])), "automatic pairs are not distinct and sorted")
    _require(_sha256_json(pairs) == EXPECTED_PAIR_SHA256, "automatic pairs differ from the required shipped pair hash")
    _require(all(run["width"] == AUTO_WIDTH and run["taps"] == [] for run in runs[:EXPECTED_AUTOMATIC]), "automatic runs differ from the required width and taps")
    tapped = [(run["hold"], run["out"], run["width"], tuple(run["taps"])) for run in runs[EXPECTED_AUTOMATIC:]]
    _require(tapped == list(TAPPED_RUNS), "tapped runs differ from the required order")

def _phase_at(guest, mo, label):
    raw = guest.r8(mo + 5)
    _require(raw in (0, 1, 2, 255), f"{label} native phase byte {raw} differs from the valid range")
    return -1 if raw == 255 else raw

def _require_font_setup(guest, font, label):
    _require(guest.r32(font + 0x0C) == 1, f"{label} native font line total differs from a single line")
    _require(guest.r8(font + 9) == 8, f"{label} native font lines per page differs from 8")
    _require(guest.r32(font + 0x20) == 10, f"{label} native font typing pixel differs from 10")
    _require(guest.r32(font + 0x24) == 10, f"{label} native font typing budget differs from 10")
    _require(guest.r32(font + 0x28) == 1280, f"{label} native font box width differs from 1280")

def _visible_native_row(guest, mo, font, alpha_values, phase, draw_symbol, end_symbol, label):
    guest.begin_frame()
    guest.call(draw_symbol, mo)
    guest.end_frame()
    _require(len(alpha_values) == 2, f"{label} native alpha call count differs from 2")
    _require(type(alpha_values[0]) is int and 0 <= alpha_values[0] <= 100, f"{label} native first alpha differs from the percent range")
    _require(alpha_values[1] == 100, f"{label} native second alpha differs from the reset value 100")
    _require(_phase_at(guest, mo, label) == phase, f"{label} native phase differs after draw")
    cur_line = guest.r32(font + 0x14)
    revealed = guest.r32(font + 0x1C)
    ended = guest.call(end_symbol, font)
    _require(type(ended) is int and ended in (0, 1), f"{label} native typing end differs from 0 or 1")
    return [phase, alpha_values[0], cur_line, revealed, ended]

def _run_variant(variant, elf_path, runs):
    from pack6_menu_review import _publish_context, _require_symbols
    from pack6_mono_review import SYM_CREATE, SYM_DRAW, SYM_INSTANCE, SYM_KEY, SYM_PROC, SYM_SET, TEXT_A
    from pack6_popup_review import _guest_string
    from pack6_ui_guest import PASS, Pack6UiGuest
    import pack6_ui_oracle as oracle

    symbols = (SYM_INSTANCE, SYM_CREATE, SYM_SET, SYM_KEY, SYM_PROC, SYM_DRAW, SYM_FONT_ALPHA, SYM_TEXT_WIDTH, SYM_TYPING_END, SYM_FONT_INSTANCE) + DRAW_TYPING_SYMBOLS
    alpha_values = []
    width_holder = {"value": AUTO_WIDTH}

    def _capture_alpha(gg):
        alpha_values.append(gg.args(2)[1])
        return PASS

    mismatches = 0
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, symbols, variant)
        mo = guest.r32(guest.sym(SYM_INSTANCE))
        if not mo:
            guest.call(SYM_CREATE)
            mo = guest.r32(guest.sym(SYM_INSTANCE))
        _require(bool(mo), f"EventTalkMono instance is missing for variant {variant}")
        for name in DRAW_TYPING_SYMBOLS:
            guest.hook_function(name, lambda gg: PASS)
        guest.hook_function(SYM_TEXT_WIDTH, lambda gg: width_holder["value"])
        guest.hook_function(SYM_FONT_ALPHA, _capture_alpha)
        txt = _guest_string(guest, TEXT_A)
        arg = guest.alloc(32, zero=True)
        key = guest.alloc(32, zero=True)
        guest.w32(arg + 0x10, key)
        guest.w8(key + 6, 10)
        for run_index, run in enumerate(runs):
            label = f"variant {variant} run {run_index + 1}"
            width_holder["value"] = run["width"]
            guest.call(SYM_SET, mo, 0, txt, run["out"], run["hold"], -1, 0, -1, -1, -1)
            font = guest.r32(guest.sym(SYM_FONT_INSTANCE))
            _require(bool(font), f"{label} EFont singleton is missing")
            _require_font_setup(guest, font, label)
            expected = run["frames"]
            taps = set(run["taps"])
            previous = None
            completed = False
            for tick, expected_frame in enumerate(expected):
                frame_label = f"{label} tick {tick}"
                alpha_values.clear()
                if tick:
                    guest.tick_ms += 33
                    if tick in taps:
                        guest.call(SYM_KEY, mo, arg)
                    guest.call(SYM_PROC, mo)
                phase = _phase_at(guest, mo, frame_label)
                window = guest.r8(mo + 4)
                _require(window in (0, 255), f"{frame_label} native window byte {window} differs from 0 or 255")
                _require((window == 255) == (phase == -1), f"{frame_label} native window {window} differs from phase {phase}")
                if phase == -1:
                    _require(previous is not None, f"{frame_label} native hidden frame has no previous draw")
                    _require(not alpha_values, f"{frame_label} hidden native frame captured a font alpha")
                    _require(tick == len(expected) - 1, f"{frame_label} native hidden frame is earlier than the supplied final frame")
                    row = [-1, -1, previous[2], previous[3], previous[4]]
                    completed = True
                else:
                    row = _visible_native_row(guest, mo, font, alpha_values, phase, SYM_DRAW, SYM_TYPING_END, frame_label)
                    previous = row
                mismatches += row != expected_frame
                _require(row == expected_frame, f"{frame_label} native frame {row} differs from supplied frame {expected_frame}")
                if completed:
                    break
            _require(completed, f"{label} native completion differs before the final hidden tick")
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
    completed = subprocess.run(["node", str(HERE / "rop6_typing_review.mjs")], check=True, capture_output=True, text=True, cwd=ROOT)
    payload = json.loads(completed.stdout)
    _validate_payload(payload)
    runs = payload["runs"]
    mismatches_by_variant = {}
    for variant in VARIANTS:
        mismatches_by_variant[variant] = _run_variant(variant, ELF_BY_VARIANT[variant], runs)
    mismatches = sum(mismatches_by_variant.values())
    _require(mismatches == 0, "native and supplied typing frames differ")
    total_frames = sum(len(run["frames"]) for run in runs)
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "typing.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - typing.json")
    automatic_runs = runs[:EXPECTED_AUTOMATIC]
    tapped_runs = runs[EXPECTED_AUTOMATIC:]
    pairs = [[run["hold"], run["out"]] for run in automatic_runs]
    variants_report = {variant: {"sha256": elf_hashes[variant], "frames": total_frames, "mismatches": mismatches_by_variant[variant]} for variant in VARIANTS}
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "sites": EXPECTED_SITES,
        "blocks": EXPECTED_BLOCKS,
        "automatic": EXPECTED_AUTOMATIC,
        "tapped": EXPECTED_TAPPED,
        "frames": total_frames,
        "variants": variants_report,
        "elfSha256": elf_hashes,
        "pairsSha256": _sha256_json(pairs),
        "automaticSha256": _runs_sha256(automatic_runs),
        "tappedSha256": _runs_sha256(tapped_runs),
        "runsSha256": _runs_sha256(runs),
        "mismatches": mismatches,
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"typing review automatic {EXPECTED_AUTOMATIC} tapped {EXPECTED_TAPPED} frames {total_frames} mismatches {mismatches} - typing.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 typing review."""
    parser = argparse.ArgumentParser(description="Pack 6 typing review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
