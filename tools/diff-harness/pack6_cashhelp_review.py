#!/usr/bin/env python3
"""Pack 6 CashShop help review against both ELFs.
Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT, VARIANTS = (1280, 768), ("theater", "original")
REPORT_FORMAT, PAYLOAD_FORMAT = "rop6-cashhelp-review-v1", "rop6-cashhelp-traces-v1"
ROW_ID, FORM_ID, SWITCH_ID = 38, 36, 33
BODY_SET, TAG_SET = 562, 478
EXPECTED_ROW = {"id": ROW_ID, "formId": FORM_ID, "switchId": SWITCH_ID, "steps": [562, 3]}
SCHEDULE = ((None, None), (5, 8), (51, 54))
TICKS = 80
EXPECTED_RUNS, EXPECTED_TICKS_PER_VARIANT, EXPECTED_DRAWS_PER_VARIANT = 3, 240, 355
EXPECTED_DRAWS_BY_RUN = (132, 132, 91)
EXPECTED_MILESTONES = (
    {"firstPositiveAlphaAge": 0, "fullAlphaAge": 9, "tagAge": 28, "closingStartAge": None, "goneAge": None},
    {"firstPositiveAlphaAge": 0, "fullAlphaAge": 9, "tagAge": 28, "closingStartAge": None, "goneAge": None},
    {"firstPositiveAlphaAge": 0, "fullAlphaAge": 9, "tagAge": 28, "closingStartAge": 54, "goneAge": 63},
)
CASH_FORM_ID, PARENT_FORM_ID, CASH_TICK = 26, 25, 45
TOUCH_X, TOUCH_Y = 640, 384
SYM_HELP_ACTION = "_ZN12CashShopMenu21m_sgHelpBtn__OnActionEP13cflUiEventArg"
FIRST_PAYLOAD_FORMAT = "rop6-cash-first-v1"
FIRST_STATES = (0, 1, 2, 3)
FIRST_SEEN_STATE = 2
FIRST_DELAY_TICKS = 9
FIRST_DOWN_TICK, FIRST_RELEASE_TICK, FIRST_GONE_TICK = 60, 63, 72
FIRST_TICKS_PER_VARIANT, FIRST_DRAWS_PER_VARIANT = 320, 273
FIRST_DRAWS_PER_SHOWING_RUN = 91
FIRST_REQUESTS_PER_VARIANT = 3
FIRST_SAVE_CASE = 7
FIRST_AFTER_BY_STATE = (2, 2, 2, 3)
SYM_START_NETWORK = "_ZN15GameUtilNetwork12StartNetworkEiPvPFvS0_iiiE5int64S3_S3_S3_"
TUTORIAL_DONE_TASK = 14

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _milestones(frames, paints):
    first = next((tick for tick, paint in enumerate(paints) if paint), None)
    full = next((tick for tick, paint in enumerate(paints) if paint and paint[0][4] == 255), None)
    tag = next((tick for tick, frame in enumerate(frames) if len(frame) > 1), None)
    closing = next((tick for tick, frame in enumerate(frames) if [BODY_SET, 2, 0] in frame), None)
    gone = next((tick for tick, frame in enumerate(frames) if tick > 0 and not frame), None)
    _require(first is not None and full is not None and tag is not None, "cash help milestones are missing a required age")
    return {"firstPositiveAlphaAge": first, "fullAlphaAge": full, "tagAge": tag, "closingStartAge": closing, "goneAge": gone}

def _draw_count(runs):
    return sum(len(paint_frame) for run in runs for paint_frame in run["paints"])

def _validate_run(run, expected, expected_draws, expected_milestones):
    down, release = expected
    label = f"cash help run down {down} release {release}"
    _require(isinstance(run, dict) and set(run) == {"id", "down", "release", "frames", "paints"}, f"{label} keys differ from the required shape")
    _require(type(run["id"]) is int and run["id"] == ROW_ID, f"{label} id differs from row 38")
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
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_tutorial_review import _validate_frame, _validate_paint
    for tick, frame in enumerate(frames):
        tick_label = f"{label} tick {tick}"
        _validate_frame(frame, tick_label)
        paint_frame = paints[tick]
        _require(isinstance(paint_frame, list) and len(paint_frame) == len(frame), f"{tick_label} paint count differs from the frame part count")
        for paint_index, paint in enumerate(paint_frame):
            _validate_paint(paint, f"{tick_label} paint {paint_index + 1}")
    draws = sum(len(paint_frame) for paint_frame in paints)
    _require(draws == expected_draws, f"{label} draw count differs from {expected_draws}")
    _require(_milestones(frames, paints) == expected_milestones, f"{label} supplied milestones differ from the pinned milestones")

def _validate_payload(payload):
    _require(isinstance(payload, dict) and set(payload) == {"format", "row", "runs"}, "cash help payload keys differ from the required shape")
    _require(payload["format"] == PAYLOAD_FORMAT, "cash help payload format differs from the required format")
    _require(payload["row"] == EXPECTED_ROW, "cash help payload row differs from SET_08 row 38")
    runs = payload["runs"]
    _require(isinstance(runs, list) and len(runs) == EXPECTED_RUNS, "cash help run count differs from the required count")
    _require(len(SCHEDULE) == EXPECTED_RUNS, "cash help schedule count differs from the required count")
    for run, expected, expected_draws, expected_milestones in zip(runs, SCHEDULE, EXPECTED_DRAWS_BY_RUN, EXPECTED_MILESTONES):
        _validate_run(run, expected, expected_draws, expected_milestones)
    _require(_draw_count(runs) == EXPECTED_DRAWS_PER_VARIANT, "cash help draw total differs from the required total")
    return runs

def _expected_first_paints(manual_paints, state):
    """Return blank paints for the seen state and the delayed manual paints otherwise."""
    if state == FIRST_SEEN_STATE:
        return [[] for _ in range(TICKS)]
    return [[] for _ in range(FIRST_DELAY_TICKS)] + list(manual_paints[: TICKS - FIRST_DELAY_TICKS])

def _validate_first_run(run, state, manual_paints):
    """Validate one first-visit run against the delayed manual paints and the pinned save leg."""
    label = f"cash first run state {state}"
    _require(isinstance(run, dict) and set(run) == {"state", "paints", "requests", "saveCases", "after"}, f"{label} keys differ from the required shape")
    _require(type(run["state"]) is int and run["state"] == state, f"{label} state differs from the required state")
    expected_paints = _expected_first_paints(manual_paints, state)
    paints = run["paints"]
    _require(isinstance(paints, list) and len(paints) == TICKS, f"{label} paint frame count differs from {TICKS}")
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_tutorial_review import _validate_paint
    for tick, paint_frame in enumerate(paints):
        tick_label = f"{label} tick {tick}"
        _require(isinstance(paint_frame, list) and len(paint_frame) == len(expected_paints[tick]), f"{tick_label} paint count differs from the expected count")
        for paint_index, paint in enumerate(paint_frame):
            _validate_paint(paint, f"{tick_label} paint {paint_index + 1}")
    _require(paints == expected_paints, f"{label} paints differ from the delayed manual paints")
    expected_draws = 0 if state == FIRST_SEEN_STATE else FIRST_DRAWS_PER_SHOWING_RUN
    draws = sum(len(paint_frame) for paint_frame in paints)
    _require(draws == expected_draws, f"{label} draw count differs from {expected_draws}")
    expected_requests = [] if state == FIRST_SEEN_STATE else [[FIRST_GONE_TICK, SWITCH_ID]]
    requests = run["requests"]
    _require(isinstance(requests, list), f"{label} requests differ from the required list")
    for request_index, request in enumerate(requests):
        valid = isinstance(request, list) and len(request) == 2 and all(type(value) is int for value in request)
        _require(valid, f"{label} request {request_index + 1} differs from an exact integer pair")
    _require(requests == expected_requests, f"{label} requests differ from the required requests")
    expected_saves = [] if state == FIRST_SEEN_STATE else [FIRST_SAVE_CASE]
    saves = run["saveCases"]
    valid = isinstance(saves, list) and all(type(value) is int for value in saves)
    _require(valid, f"{label} saveCases differ from exact integers")
    _require(saves == expected_saves, f"{label} saveCases differ from the required save cases")
    _require(type(run["after"]) is int and run["after"] == FIRST_AFTER_BY_STATE[state], f"{label} after state differs from the required state")

def _validate_first_payload(payload, manual_runs):
    """Validate the first-visit payload and return its runs in state order."""
    _require(isinstance(payload, dict) and set(payload) == {"format", "runs"}, "cash first payload keys differ from the required shape")
    _require(payload["format"] == FIRST_PAYLOAD_FORMAT, "cash first payload format differs from the required format")
    runs = payload["runs"]
    _require(isinstance(runs, list) and len(runs) == len(FIRST_STATES), "cash first run count differs from the required count")
    manual_paints = manual_runs[-1]["paints"]
    for run, state in zip(runs, FIRST_STATES):
        _validate_first_run(run, state, manual_paints)
    _require(_draw_count(runs) == FIRST_DRAWS_PER_VARIANT, "cash first draw total differs from the required total")
    return runs

def _load_first_payload(manual_runs):
    """Load and validate the JS first-visit proof through the local review module."""
    completed = subprocess.run(
        ["node", str(HERE / "rop6_cashhelp_review.mjs"), "--first-visit"],
        check=True, capture_output=True, text=True, cwd=ROOT,
    )
    return _validate_first_payload(json.loads(completed.stdout), manual_runs)

def _load_payload():
    completed = subprocess.run(["node", str(HERE / "rop6_cashhelp_review.mjs")], check=True, capture_output=True, text=True, cwd=ROOT)
    return _validate_payload(json.loads(completed.stdout))

def _run_variant(variant, elf_path, items, runs, first_runs):
    from pack6_cashshop_review import CASHSHOP_SPEC, _seed_point_items
    from pack6_menu_review import (
        SYM_GET_TUTORIAL, SYM_SET_TUTORIAL, _advance_ui, _publish_context,
        _require_symbols, _seed_tutorial, _set_verified, _show_verified, _unlock_input,
    )
    from pack6_tutorial_review import _native_parts
    import pack6_ui_oracle as oracle

    mismatches = 0
    first_mismatches = 0
    native_milestones = []
    first_runs_report = []
    with oracle.Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, (CASHSHOP_SPEC["action"], CASHSHOP_SPEC["callback"], SYM_HELP_ACTION, SYM_START_NETWORK, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW), variant)
        tutorials = [_seed_tutorial(guest, ctx, variant, index) for index in (0, 25)]
        _require([record["index"] for record in tutorials] == [0, 25], f"tutorial seed indexes differ for variant {variant}")
        _require(all(record["verifiedValue"] == 2 for record in tutorials), f"tutorial seeds are not seen for variant {variant}")
        seeded = _set_verified(guest, ctx, variant, SYM_SET_TUTORIAL, SYM_GET_TUTORIAL, (SWITCH_ID, 0, 0), 0, f"tutorial switch {SWITCH_ID}")
        _require(seeded == 0, f"tutorial switch {SWITCH_ID} differs from 0 before the cash shop action for variant {variant}")
        scenario = oracle.seed_scenario(guest, ctx["gs"], "mainmenu_rest")
        _require(isinstance(scenario, dict), f"scenario seed is not a dict for variant {variant}")
        parent = _show_verified(oracle, guest, ctx, PARENT_FORM_ID, scenario, "mainmenu_rest", variant)
        _advance_ui(guest, ctx, oracle, 60)
        pre_action = guest.snapshot()

        def _restore_pre_action():
            """Restore the parent-only pre-action state and publish the boot context."""
            guest.restore(pre_action)
            _publish_context(guest, ctx, variant)
            guest.form_ptr_to_id.clear()
            guest.last_form_id = 0
            _require(guest.r16(parent + 0x60) == PARENT_FORM_ID, f"parent form id word differs after restore for variant {variant}")
            guest.form_ptr_to_id[parent] = PARENT_FORM_ID

        def _set_switch(state):
            """Set switch 33 to one pinned state and verify it through the getter."""
            verified = _set_verified(guest, ctx, variant, SYM_SET_TUTORIAL, SYM_GET_TUTORIAL, (SWITCH_ID, state, 0), state, f"tutorial switch {SWITCH_ID}")
            _require(verified == state, f"tutorial switch {SWITCH_ID} differs from {state} for variant {variant}")

        def _open_cashshop():
            """Open the cash shop from the parent form and fill it through callback T21."""
            guest.call(CASHSHOP_SPEC["action"], parent, 0, timeout_ms=300000)
            _advance_ui(guest, ctx, oracle, 12)
            opened = oracle._find_form_by_id(guest, ctx["ui"], CASH_FORM_ID)
            _require(bool(opened), f"form {CASH_FORM_ID} is missing after the MainMenu action for variant {variant}")
            _require(guest.r16(opened + 0x60) == CASH_FORM_ID, f"form id word differs from {CASH_FORM_ID} for variant {variant}")
            guest.form_ptr_to_id[opened] = CASH_FORM_ID
            point_items = _seed_point_items(guest, items, variant)
            _require(point_items["rows"] == 5 and point_items["verifiedRows"] == 5, f"T21 point item count differs for variant {variant}")
            guest.call(CASHSHOP_SPEC["callback"], opened, 21, 0, 0, timeout_ms=300000)
            return opened

        native_requests = []
        tick_box = [None]
        active_box = [False]

        def _start_network(active_guest):
            """Record the task and switch of an active dispatch and stay offline."""
            if active_box[0]:
                arguments = active_guest.args(4)
                native_requests.append([tick_box[0], arguments[0], arguments[3]])
            return 0

        guest.hook_function(SYM_START_NETWORK, _start_network)
        for expected_run in first_runs:
            state = expected_run["state"]
            showing = state != FIRST_SEEN_STATE
            down, release = (FIRST_DOWN_TICK, FIRST_RELEASE_TICK) if showing else (None, None)
            label = f"variant {variant} first visit state {state}"
            _restore_pre_action()
            _set_switch(state)
            _open_cashshop()
            native_requests.clear()
            run_mismatches = 0
            active_box[0] = True
            try:
                for tick in range(TICKS):
                    tick_box[0] = tick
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
                    native_row, paints = _native_parts(frame, tick_label)
                    _require(len(native_row) == len(paints), f"{tick_label} native triplet count differs from the paint count")
                    expected_paints = expected_run["paints"][tick]
                    run_mismatches += paints != expected_paints
                    _require(paints == expected_paints, f"{tick_label} native paint {paints} differs from supplied paint {expected_paints}")
            finally:
                active_box[0] = False
                tick_box[0] = None
            task_requests = [[request[1], request[2]] for request in native_requests]
            direct_requests = [[request[0], request[2]] for request in native_requests]
            expected_task_requests = [[TUTORIAL_DONE_TASK, SWITCH_ID]] if showing else []
            run_mismatches += task_requests != expected_task_requests
            _require(task_requests == expected_task_requests, f"{label} native task requests {task_requests} differ from {expected_task_requests}")
            run_mismatches += direct_requests != expected_run["requests"]
            _require(direct_requests == expected_run["requests"], f"{label} native requests {direct_requests} differ from supplied requests {expected_run['requests']}")
            first_mismatches += run_mismatches
            draws = sum(len(paint_frame) for paint_frame in expected_run["paints"])
            first_runs_report.append({
                "state": state, "frames": TICKS, "draws": draws,
                "requests": direct_requests, "taskRequests": task_requests, "mismatches": run_mismatches,
            })
        _restore_pre_action()
        _set_switch(FIRST_SEEN_STATE)
        form = _open_cashshop()
        _advance_ui(guest, ctx, oracle, CASH_TICK)
        guest.begin_frame()
        guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=120000)
        initial_frame = guest.end_frame()
        _unlock_input(guest)
        _require(initial_frame.get("forms") == CASHSHOP_SPEC["expectedForms"], f"initial cash shop forms differ for variant {variant}")
        initial_ops = len(initial_frame.get("ops") or [])
        _require(initial_ops == CASHSHOP_SPEC["expectedOps"][variant], f"initial cash shop ops {initial_ops} differ for variant {variant}")
        initial = {"forms": list(initial_frame["forms"]), "ops": initial_ops}
        snap = guest.snapshot()
        for run, expected_milestones in zip(runs, EXPECTED_MILESTONES):
            down, release = run["down"], run["release"]
            label = f"variant {variant} down {down} release {release}"
            guest.restore(snap)
            _publish_context(guest, ctx, variant)
            guest.form_ptr_to_id.clear()
            guest.last_form_id = 0
            _require(guest.r16(parent + 0x60) == PARENT_FORM_ID, f"parent form id word differs after restore for variant {variant}")
            _require(guest.r16(form + 0x60) == CASH_FORM_ID, f"cash shop form id word differs after restore for variant {variant}")
            guest.form_ptr_to_id[parent] = PARENT_FORM_ID
            guest.form_ptr_to_id[form] = CASH_FORM_ID
            guest.call(SYM_HELP_ACTION, form, 0, timeout_ms=300000)
            native_frames, native_paints = [], []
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
                native_frames.append(row)
                native_paints.append(paints)
                expected = run["frames"][tick]
                expected_paints = run["paints"][tick]
                mismatches += row != expected
                _require(row == expected, f"{tick_label} native triplets {row} differ from supplied triplets {expected}")
                mismatches += paints != expected_paints
                _require(paints == expected_paints, f"{tick_label} native paint {paints} differs from supplied paint {expected_paints}")
            milestones = _milestones(native_frames, native_paints)
            _require(milestones == expected_milestones, f"{label} native milestones differ from the pinned milestones")
            native_milestones.append(milestones)
    first_frames = sum(record["frames"] for record in first_runs_report)
    first_draws = sum(record["draws"] for record in first_runs_report)
    first_requests = sum(len(record["taskRequests"]) for record in first_runs_report)
    _require(first_frames == FIRST_TICKS_PER_VARIANT, f"first visit frame total differs for variant {variant}")
    _require(first_draws == FIRST_DRAWS_PER_VARIANT, f"first visit draw total differs for variant {variant}")
    _require(first_requests == FIRST_REQUESTS_PER_VARIANT, f"first visit request total differs for variant {variant}")
    first_visit = {"mismatches": first_mismatches, "frames": first_frames, "draws": first_draws, "requests": first_requests, "runs": first_runs_report}
    return {"mismatches": mismatches, "initial": initial, "milestones": native_milestones, "firstVisit": first_visit}

def _run(out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_cashshop_review import _load_web_payload
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from pack6_menu_review import _sha256_file
    from pack6_tutorial_review import _run_sha256, _runs_sha256
    out = Path(out_arg).expanduser().resolve()
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    runs = _load_payload()
    first_runs = _load_first_payload(runs)
    items, _web_frame = _load_web_payload()
    _require(isinstance(items, list) and len(items) == 5, "T21 point items differ from five rows")
    results = {variant: _run_variant(variant, ELF_BY_VARIANT[variant], items, runs, first_runs) for variant in VARIANTS}
    _require(results["theater"]["milestones"] == results["original"]["milestones"], "variant cash help milestones disagree")
    mismatches = sum(results[variant]["mismatches"] for variant in VARIANTS)
    _require(mismatches == 0, "native and supplied cash help triplets differ")
    first_mismatches = sum(results[variant]["firstVisit"]["mismatches"] for variant in VARIANTS)
    _require(first_mismatches == 0, "native and supplied first visit paints differ")
    _require(results["theater"]["firstVisit"]["runs"] == results["original"]["firstVisit"]["runs"], "variant first visit runs disagree")
    for variant in VARIANTS:
        _require(results[variant]["firstVisit"]["frames"] == FIRST_TICKS_PER_VARIANT, f"first visit frames differ for variant {variant}")
        _require(results[variant]["firstVisit"]["draws"] == FIRST_DRAWS_PER_VARIANT, f"first visit draws differ for variant {variant}")
        _require(results[variant]["firstVisit"]["requests"] == FIRST_REQUESTS_PER_VARIANT, f"first visit requests differ for variant {variant}")
    total_draws = _draw_count(runs)
    _require(total_draws == EXPECTED_DRAWS_PER_VARIANT, "cash help draw total differs from the required total")
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "cashhelp.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - cashhelp.json")
    trace_hashes = [_run_sha256(run) for run in runs]
    traces_sha256 = _runs_sha256(runs)
    schedules = []
    for run, milestones in zip(runs, results["theater"]["milestones"]):
        schedules.append({"down": run["down"], "release": run["release"], "ticks": TICKS,
                          "draws": sum(len(paint_frame) for paint_frame in run["paints"]), "milestones": milestones})
    variants_report = {variant: {"sha256": elf_hashes[variant], "frames": EXPECTED_TICKS_PER_VARIANT, "draws": total_draws,
                                 "mismatches": results[variant]["mismatches"], "initial": results[variant]["initial"],
                                 "tracesSha256": traces_sha256, "hashes": trace_hashes} for variant in VARIANTS}
    first_variants_report = {variant: {"sha256": elf_hashes[variant], "frames": FIRST_TICKS_PER_VARIANT, "draws": FIRST_DRAWS_PER_VARIANT,
                                       "mismatches": results[variant]["firstVisit"]["mismatches"], "requests": FIRST_REQUESTS_PER_VARIANT,
                                       "runs": results[variant]["firstVisit"]["runs"]} for variant in VARIANTS}
    first_visit_report = {
        "framesPerVariant": FIRST_TICKS_PER_VARIANT,
        "drawsPerVariant": FIRST_DRAWS_PER_VARIANT,
        "mismatches": first_mismatches,
        "requestsPerVariant": FIRST_REQUESTS_PER_VARIANT,
        "states": list(FIRST_STATES),
        "variants": first_variants_report,
    }
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "row": dict(EXPECTED_ROW),
        "action": SYM_HELP_ACTION,
        "seed": {"tutorialsSeen": [0, 25, 33], "parentFormId": PARENT_FORM_ID, "cashShopFormId": CASH_FORM_ID, "pointItemRows": 5},
        "schedules": schedules,
        "ticksPerVariant": EXPECTED_TICKS_PER_VARIANT,
        "framesPerVariant": EXPECTED_TICKS_PER_VARIANT,
        "drawsPerVariant": total_draws,
        "mismatches": mismatches,
        "variants": variants_report,
        "firstVisit": first_visit_report,
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"cashhelp review runs {len(runs)} frames {EXPECTED_TICKS_PER_VARIANT} mismatches {mismatches} - cashhelp.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 CashShop help review."""
    parser = argparse.ArgumentParser(description="Pack 6 CashShop help review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
