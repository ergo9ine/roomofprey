#!/usr/bin/env python3
"""Pack 6 EventTalkMono timed narrative review against the theater and original ELFs.
Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT, VARIANTS = (1280, 768), ("theater", "original")
REPORT_FORMAT, EXPECTED_COUNTS = "rop6-mono-review-v1", (533, 54)
LIST_SPECS = (("automatic", 112, 10299, True), ("tapped", 30, 2357, False))
TAPPED_PARS = ((1, 10, 60, 20), (2, 10, 170, 20, 70, 100, 20), (2, 20, 80, 20, 20, 60, 20))
TAPPED_TAPS = ((1,), (5, 10), (15,), (22, 38), (24, 28, 30, 32), (32, 33, 34, 35), (86,), (103,), (196,), (6, 8, 9))
TEXT_A, TEXT_B = "가로등 아래", "다시 걷자"
SYM_INSTANCE, SYM_CREATE = "_ZN9SingletonI13EventTalkMonoE10_pInstanceE", "_ZN9SingletonI13EventTalkMonoE14CreateInstanceEv"
SYM_SET, SYM_KEY = "_ZN13EventTalkMono7SetMonoEaPKcsssS1_sss", "_ZN13EventTalkMono16KeypressMonoFadeEP13cflUiEventArg"
SYM_PROC, SYM_DRAW = "_ZN13EventTalkMono12ProcMonoFadeEv", "_ZN13EventTalkMono12DrawMonoFadeEv"
SYMBOLS = (SYM_INSTANCE, SYM_CREATE, SYM_SET, SYM_KEY, SYM_PROC, SYM_DRAW)

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _require_ints(value, label):
    _require(isinstance(value, list) and all(type(item) is int for item in value), f"{label} is not an int list")
    return value

def _validate_run(run, label, automatic):
    _require(isinstance(run, dict) and set(run) == {"par", "taps", "frames"}, f"{label} keys differ from the required shape")
    par = _require_ints(run["par"], f"{label} par")
    _require(len(par) >= 1 and par[0] in (1, 2), f"{label} win differs from 1 or 2")
    _require(len(par) == (4 if par[0] == 1 else 7), f"{label} par length differs for win {par[0]}")
    _require(all(1 <= value <= 32767 for value in par[1:]), f"{label} par timing is outside the valid tick range")
    frames = run["frames"]
    _require(isinstance(frames, list) and bool(frames), f"{label} frames are missing")
    for index, frame in enumerate(frames):
        _require_ints(frame, f"{label} frame {index + 1}")
        _require(len(frame) == 4 and frame[0] in (-1, 0, 1, 2) and frame[1] in (-1, 0, 1, 2), f"{label} frame {index + 1} shape or phase differs")
        _require(all((alpha == -1 if phase == -1 else 0 <= alpha <= 100) and (phase != 2 or alpha == 100) for phase, alpha in ((frame[0], frame[2]), (frame[1], frame[3]))) and (par[0] == 2 or (frame[1], frame[3]) == (-1, -1)), f"{label} frame {index + 1} alpha differs from its phase")
    _require(frames[-1] == [-1, -1, -1, -1], f"{label} final frame is not the hidden tick")
    taps = _require_ints(run["taps"], f"{label} taps")
    _require(all(1 <= tap <= 450 for tap in taps) and all(second > first for first, second in zip(taps, taps[1:])), f"{label} taps are not increasing ticks in the 1..450 range")
    _require((not taps) if automatic else bool(taps), f"{label} taps differ from the required automatic or tapped shape")

def _validate_payload(payload):
    _require(isinstance(payload, dict) and set(payload) == {"counts", "automatic", "tapped"}, "mono payload keys differ from the required shape")
    _require(payload["counts"] == list(EXPECTED_COUNTS), "mono counts differ from the required counts")
    for label, expected_cases, expected_frames, automatic in LIST_SPECS:
        _require(isinstance(payload[label], list) and len(payload[label]) == expected_cases, f"{label} case count differs")
        for index, run in enumerate(payload[label]):
            _validate_run(run, f"{label} {index + 1}", automatic)
        _require(sum(len(run["frames"]) for run in payload[label]) == expected_frames, f"{label} frame count differs")
        keys = [tuple(run["par"]) for run in payload[label]] if automatic else [(tuple(run["par"]), tuple(run["taps"])) for run in payload[label]]
        _require(len(set(keys)) == len(keys) and (not automatic or keys == sorted(keys)), f"{label} runs are not distinct and sorted as required")
        _require(automatic or set(keys) == {(par, taps) for par in TAPPED_PARS for taps in TAPPED_TAPS}, f"{label} combinations differ from the required tapped pars and taps")

def _list_sha256(runs):
    return hashlib.sha256(json.dumps([{"par": run["par"], "taps": run["taps"], "frames": run["frames"]} for run in runs], ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")).hexdigest()

def _native_row(guest, mo, frame, label):
    _require(isinstance(frame, dict) and isinstance(frame.get("ops"), list), f"{label} native frame has no ops list")
    phases = [-1 if value == 255 else value for value in guest.rb(mo + 5, 2)]
    _require(len(phases) == 2 and all(phase in (-1, 0, 1, 2) for phase in phases), f"{label} native slot phase differs from the valid range")
    alphas = [-1, -1]
    for op in frame["ops"]:
        _require(isinstance(op, dict), f"{label} native op is not an object")
        if op.get("kind") == "text":
            text = op.get("text")
            _require(text in (TEXT_A, TEXT_B), f"{label} native text op differs from the mono texts")
            slot = 0 if text == TEXT_A else 1
            _require(alphas[slot] == -1 and phases[slot] != -1, f"{label} native slot {slot} is duplicated or hidden but drawn")
            alpha = 100 if phases[slot] == 2 else guest.r8(mo + 11 + 2 * slot + phases[slot])
            _require(0 <= alpha <= 100, f"{label} native slot {slot} font alpha is outside the percent range")
            alphas[slot] = alpha
    return [phases[0], phases[1], alphas[0], alphas[1]]

def _run_variant(variant, elf_path, runs):
    from pack6_menu_review import _publish_context, _require_symbols
    from pack6_popup_review import _guest_string
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle
    mismatches = 0
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, SYMBOLS, variant)
        mo = guest.r32(guest.sym(SYM_INSTANCE))
        if not mo:
            guest.call(SYM_CREATE)
            mo = guest.r32(guest.sym(SYM_INSTANCE))
        _require(bool(mo), f"EventTalkMono instance is missing for variant {variant}")
        text_a, text_b = _guest_string(guest, TEXT_A), _guest_string(guest, TEXT_B)
        arg = guest.alloc(32, zero=True)
        key = guest.alloc(32, zero=True)
        guest.w32(arg + 0x10, key)
        guest.w8(key + 6, 10)
        for group, index, run in runs:
            label = f"variant {variant} {group} {index}"
            win, in_a, hold_a, out_a = run["par"][:4]
            in_b, hold_b, out_b = (run["par"][4:7] if win == 2 else (-1, -1, -1))
            guest.call(SYM_SET, mo, win, text_a, out_a, hold_a, in_a, text_b if win == 2 else 0, out_b, hold_b, in_b)
            taps, expected = set(run["taps"]), run["frames"]
            for tick in range(1, len(expected) + 1):
                guest.tick_ms += 33
                if tick in taps:
                    guest.call(SYM_KEY, mo, arg)
                guest.call(SYM_PROC, mo)
                guest.begin_frame()
                guest.call(SYM_DRAW, mo)
                row = _native_row(guest, mo, guest.end_frame(), f"{label} tick {tick}")
                mismatches += row != expected[tick - 1]
                _require(row == expected[tick - 1], f"{label} tick {tick} native frame {row} differs from web frame {expected[tick - 1]}")
                if guest.r8(mo + 4) == 255:
                    break
            _require(guest.r8(mo + 4) == 255 and tick == len(expected), f"{label} native completion differs before the final hidden tick")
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
    completed = subprocess.run(["node", str(HERE / "rop6_mono_review.mjs")], check=True, capture_output=True, text=True, cwd=ROOT)
    payload = json.loads(completed.stdout)
    _validate_payload(payload)
    runs = [("automatic", index + 1, run) for index, run in enumerate(payload["automatic"])] + [("tapped", index + 1, run) for index, run in enumerate(payload["tapped"])]
    mismatches = sum(_run_variant(variant, ELF_BY_VARIANT[variant], runs) for variant in VARIANTS)
    _require(mismatches == 0, "native and web mono frames differ")
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "mono.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - mono.json")
    report = {"format": REPORT_FORMAT, "ok": True, "elfSha256": elf_hashes, "counts": list(payload["counts"]),
              "automatic": {"cases": len(payload["automatic"]), "frames": sum(len(run["frames"]) for run in payload["automatic"]), "sha256": _list_sha256(payload["automatic"])},
              "tapped": {"cases": len(payload["tapped"]), "frames": sum(len(run["frames"]) for run in payload["tapped"]), "sha256": _list_sha256(payload["tapped"])}, "mismatches": mismatches}
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"mono review automatic {report['automatic']['cases']} tapped {report['tapped']['cases']} frames {report['automatic']['frames'] + report['tapped']['frames']} mismatches {mismatches} - mono.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 mono review."""
    parser = argparse.ArgumentParser(description="Pack 6 mono review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2
if __name__ == "__main__":
    raise SystemExit(main())
