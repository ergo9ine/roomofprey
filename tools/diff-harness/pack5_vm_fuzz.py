#!/usr/bin/env python3
"""Seeded Thumb-2 ARM32 vs real JS differential fuzzer for Pack 5 (`회색도시`).

Reuses `pack5_vm_oracle.py` guest helpers (`Pack5ThumbOracle`, `load_libmyst`,
`default_libmyst_path`) and `elf_arm32_guest.UcSession` without modifying the
oracle. Every seed deterministically generates `steps` ops across
NumericOperate, GameSwitch (event/tutorial/select/profile),
fnUiAdjustAreaByAnchor and cflTagString::CalcArg, executes them on the real
Thumb-2 guest and against the real JS exports (`src/packs/rop5/core/vm.js`,
`coords.js`, `ui/dialogue.js`) via one batched Node subprocess per seed, and
ddmin-shrinks any failing sequence to a minimal reproducer.

Resource hygiene: every file handle uses `with`; the single Unicorn instance
is created inside `with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)`.

CLI: `--seeds N --steps M [--seed-start S] [--out FILE] [--canary]`.
Exit codes: 0 = all vectors matched (canary: all faults caught + baseline
clean), 1 = genuine mismatches, 2 = blocked/missing ELF or runtime/bad args.
"""
from __future__ import annotations

import argparse
import base64
import json
import random
import subprocess
import sys
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_runtime_imports() -> None:
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    candidates: list[Path] = [
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ]
    for venv in (ROOT / ".venv", ROOT / ".venv-audit"):
        candidates.append(venv / "Lib" / "site-packages")
        lib_dir = venv / "lib"
        if lib_dir.is_dir():
            candidates.extend(sorted(lib_dir.glob("python*/site-packages")))
    for candidate in candidates:
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


_ensure_runtime_imports()

_IMPORT_ERROR: str | None = None
try:
    from elf_arm32_guest import UcSession  # noqa: E402
    from pack5_vm_oracle import Pack5ThumbOracle, default_libmyst_path, load_libmyst  # noqa: E402
    from unicorn import UC_ARCH_ARM, UC_MODE_THUMB  # noqa: E402
except Exception as _exc:  # missing unicorn-runtime / pyelftools: blocked (exit 2)
    _IMPORT_ERROR = f"{type(_exc).__name__}: {_exc}"

OPS_FAMILIES = ("numeric", "anchor", "calc", "gs")
_FAMILY_WEIGHTS = (35, 20, 15, 30)
_NUMERIC_OPS = list(range(1, 15)) + list(range(30, 40)) + [99]
_EDGE_INTS = [
    0, 1, -1, 2, -2, 7, -7, 31, 32, 33, 63, 64, 100, -100, 255, 256,
    1000, -1000, 0x7FFF, 0x8000, 0xFFFF, -0x8000, 0x7FFFFFFF, -0x80000000,
    0x55555555, -0x55555555,
]

JS_RUNNER = r"""
import { createRoP5GameSwitch, roP5NumericOperate } from './src/packs/rop5/core/vm.js';
import { roP5AdjustAreaByAnchor } from './src/packs/rop5/core/coords.js';
import { calcRoP5Arg, endTagRoP5 } from './src/packs/rop5/ui/dialogue.js';
const input = JSON.parse(process.argv[1]);
const guard = (fn) => { try { return fn(); } catch (e) { return { throw: String((e && e.message) || e) }; } };
let smallUi = false;
const gsEvent = createRoP5GameSwitch({});
const gsTuto = createRoP5GameSwitch({ isSmallUi: () => smallUi });
const gsSel = createRoP5GameSwitch({});
const gsProf = createRoP5GameSwitch({});
const results = input.ops.map((op) => guard(() => {
  switch (op.kind) {
    case 'numeric': { const r = roP5NumericOperate(op.op, op.a, op.b); return [r.v, r.s]; }
    case 'anchor': {
      const o = roP5AdjustAreaByAnchor(
        { w: op.parent[2], h: op.parent[3] },
        { x: op.rect[0], y: op.rect[1], w: op.rect[2], h: op.rect[3] },
        op.anchor, op.m1, op.m2,
      );
      return [o.x, o.y, o.w, o.h];
    }
    case 'calc': {
      const raw = Uint8Array.from(Buffer.from(op.payload, 'base64'));
      return calcRoP5Arg(raw, 0, endTagRoP5(raw, 1, raw.length));
    }
    case 'gs_event': gsEvent.setSwitchEvent(op.id, op.val); return gsEvent.getSwitchEvent(op.id);
    case 'gs_tuto': {
      smallUi = op.small !== 0;
      gsTuto.setTutorialSwitch(op.idx, op.val);
      return [gsTuto.getTutorialSwitch(op.idx), gsTuto.availableTouchForTuto(op.query), gsTuto.currentTutorialIdx()];
    }
    case 'gs_select': {
      const idx = gsSel.getIndexSwitchSelect(op.gsKind, op.sel);
      gsSel.setSwitchSelectCur(op.gsKind, op.sel, op.val, op.cnt);
      return [
        idx, gsSel.getSwitchSelectCur(op.gsKind, op.sel), gsSel.getSwitchSelectBef(op.gsKind, op.sel),
        gsSel.getSwitchSelectCur(op.gsKind, 0), gsSel.getSwitchSelectBef(op.gsKind, 0),
      ];
    }
    case 'gs_profile': {
      const before = gsProf.getSwitchProfileNewRead(op.idx);
      gsProf.setSwitchProfileNewRead(op.idx, 0);
      return [before, gsProf.getSwitchProfileNewRead(op.idx)];
    }
    default: return { throw: 'unknown op kind ' + op.kind };
  }
}));
console.log(JSON.stringify({ results }));
"""


def _op_key(op: dict[str, Any]) -> str:
    return json.dumps(op, sort_keys=True)


def _rand_i32(rng: random.Random) -> int:
    roll = rng.random()
    if roll < 0.45:
        return rng.choice(_EDGE_INTS)
    if roll < 0.8:
        return rng.randint(-100000, 100000)
    return rng.randint(-(2**31), 2**31 - 1)


def _gen_numeric(rng: random.Random) -> dict[str, Any]:
    if rng.random() < 0.35:
        b = rng.choice([0, 1, -1, 2, 4, 7, 31, 32, 33, 40])
    else:
        b = _rand_i32(rng)
    return {"kind": "numeric", "op": rng.choice(_NUMERIC_OPS), "a": _rand_i32(rng), "b": b}


def _gen_anchor(rng: random.Random) -> dict[str, Any]:
    if rng.random() < 0.5:
        anchor = rng.choice([0x74, 0x80, 0x78, 0x08, 0x88, 0x84, 0x11, 0x44, 0x00, 0xFF])
    else:
        anchor = rng.randint(0, 255)
    return {
        "kind": "anchor",
        "parent": [0, 0, rng.choice([320, 640, 720, 800, 960, 1024, 1280, 1920]),
                   rng.choice([240, 480, 540, 640, 720, 1080])],
        "rect": [rng.randint(-2000, 2000), rng.randint(-2000, 2000),
                 rng.randint(0, 2000), rng.randint(0, 2000)],
        "anchor": anchor,
        "m1": rng.choice([0, 0, rng.randint(-100, 100)]),
        "m2": rng.choice([0, 0, rng.randint(-100, 100)]),
    }


def _calc_op(payload: bytes) -> dict[str, Any]:
    return {"kind": "calc", "payload": base64.b64encode(payload).decode("ascii")}


def _gen_calc(rng: random.Random) -> dict[str, Any]:
    roll = rng.random()
    if roll < 0.4:
        n = rng.choice([0, 1, 7, 42, 100, 999, 12345])
    elif roll < 0.8:
        n = rng.randint(0, 99999)
    else:
        n = rng.randint(0, 2147483647)
    return _calc_op(b"o" + str(n).encode("ascii") + bytes([rng.choice([0x08, 0x0B])]))


def _gen_gs(rng: random.Random) -> dict[str, Any]:
    sub = rng.choices(["gs_event", "gs_tuto", "gs_select", "gs_profile"],
                      weights=[30, 25, 25, 20])[0]
    if sub == "gs_event":
        return {"kind": sub,
                "id": rng.choice([0, 7, 625, 1024, 9999, rng.randint(0, 10000)]),
                "val": rng.choice([0, 1, 1, 2, 5, 255, rng.randint(0, 255)])}
    if sub == "gs_tuto":
        return {"kind": sub, "small": rng.randint(0, 1), "idx": rng.randint(0, 15),
                "val": rng.randint(0, 7),
                "query": rng.choice([-1, 0, 3, 4, 6, 7, rng.randint(-1, 15)])}
    if sub == "gs_select":
        return {"kind": sub,
                "gsKind": rng.choice([-1, 0, 1, 2, 5, 12, 499, 500, rng.randint(0, 20)]),
                "sel": rng.randint(0, 5), "val": rng.randint(0, 3), "cnt": rng.randint(0, 3)}
    return {"kind": sub,
            "idx": rng.choice([-1, 0, 7, 19, 41, 42, 43, rng.randint(0, 50)])}


def _gen_op_for_family(rng: random.Random, family: str) -> dict[str, Any]:
    if family == "numeric":
        return _gen_numeric(rng)
    if family == "anchor":
        return _gen_anchor(rng)
    if family == "calc":
        return _gen_calc(rng)
    return _gen_gs(rng)


def gen_ops_for_seed(seed: int, steps: int) -> list[dict[str, Any]]:
    """Deterministic op sequence for one seed; first ops cover every family once."""
    rng = random.Random(seed)
    families: list[str] = list(OPS_FAMILIES)
    rng.shuffle(families)
    while len(families) < steps:
        families.append(rng.choices(OPS_FAMILIES, weights=_FAMILY_WEIGHTS)[0])
    return [_gen_op_for_family(rng, fam) for fam in families[:steps]]


def run_ops_arm(oracle: Any, ops: list[dict[str, Any]]) -> list[Any]:
    """Replay ops sequentially on the real Thumb-2 guest (fresh GameSwitch)."""
    if any(op["kind"].startswith("gs_") for op in ops):
        oracle.reset_game_switch()
    results: list[Any] = []
    for op in ops:
        kind = op["kind"]
        try:
            if kind == "numeric":
                results.append(list(oracle.numeric_operate(op["op"], op["a"], op["b"])))
            elif kind == "anchor":
                results.append(list(oracle.adjust_area_by_anchor(
                    tuple(op["parent"]), tuple(op["rect"]), op["anchor"], op["m1"], op["m2"])))
            elif kind == "calc":
                results.append(oracle.calc_arg(base64.b64decode(op["payload"])))
            elif kind == "gs_event":
                oracle.set_switch_event(op["id"], op["val"])
                results.append(oracle.get_switch_event(op["id"]))
            elif kind == "gs_tuto":
                oracle.small_ui = op["small"]
                oracle.set_tutorial_switch(op["idx"], op["val"])
                results.append([oracle.get_tutorial_switch(op["idx"]),
                                oracle.available_touch_for_tuto(op["query"]),
                                oracle.last_tutorial_idx])
            elif kind == "gs_select":
                gk, sel = op["gsKind"], op["sel"]
                idx = oracle.get_index_switch_select(gk, sel)
                oracle.set_switch_select_cur(gk, sel, op["val"], op["cnt"])
                results.append([idx, oracle.get_switch_select_cur(gk, sel),
                                oracle.get_switch_select_bef(gk, sel),
                                oracle.get_switch_select_cur(gk, 0),
                                oracle.get_switch_select_bef(gk, 0)])
            elif kind == "gs_profile":
                before = oracle.get_profile_new_read(op["idx"])
                oracle.set_profile_new_read(op["idx"], 0)
                results.append([before, oracle.get_profile_new_read(op["idx"])])
            else:
                results.append({"error": f"unknown op kind {kind!r}"})
        except Exception as exc:  # per-op guest fault: record honestly, keep going
            results.append({"error": f"{type(exc).__name__}: {exc}"})
    return results


def flip_js_value(value: Any) -> Any:
    """Synthetic 1-bit JS output fault (canary only): flip the low bit."""
    if isinstance(value, bool):
        return not value
    if isinstance(value, int):
        return value ^ 1
    if isinstance(value, list) and value and isinstance(value[0], int) \
            and not isinstance(value[0], bool):
        return [value[0] ^ 1] + list(value[1:])
    return value


def apply_fault(ops: list[dict[str, Any]], results: list[Any],
                fault_op: dict[str, Any] | None) -> list[Any]:
    if fault_op is None:
        return results
    return [flip_js_value(res) if op == fault_op else res
            for op, res in zip(ops, results)]


def eval_js_ops(ops: list[dict[str, Any]],
                fault_op: dict[str, Any] | None = None) -> list[Any]:
    """One batched Node subprocess evaluating the real JS exports for `ops`."""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", JS_RUNNER, json.dumps({"ops": ops})],
        cwd=str(ROOT), capture_output=True, text=True, check=True,
    )
    results = json.loads(proc.stdout)["results"]
    return apply_fault(ops, results, fault_op)


def compare_results(ops: list[dict[str, Any]], arm: list[Any], js: list[Any],
                    seed: int | None = None) -> list[dict[str, Any]]:
    mismatches: list[dict[str, Any]] = []
    for idx, (op, arm_val, js_val) in enumerate(zip(ops, arm, js)):
        if arm_val != js_val:
            entry: dict[str, Any] = {"opIndex": idx, "op": op, "arm": arm_val, "js": js_val}
            if seed is not None:
                entry = {"seed": seed, **entry}
            mismatches.append(entry)
    return mismatches


def ddmin(ops: list[dict[str, Any]], predicate: Callable[[list[dict[str, Any]]], bool],
          max_evals: int = 600) -> list[dict[str, Any]]:
    """Classic ddmin: shrink `ops` while `predicate(candidate)` stays True.

    Returns a 1-minimal failing subsequence (a single op when shrinkable),
    bounded by `max_evals` predicate evaluations.
    """
    current = list(ops)
    evals = 0

    def test(candidate: list[dict[str, Any]]) -> bool:
        nonlocal evals
        evals += 1
        return predicate(candidate) if evals <= max_evals else False

    if not current or not test(current):
        return current
    granularity = 2
    while len(current) >= 2:
        chunk = max(1, len(current) // granularity)
        reduced = False
        start = 0
        while start < len(current) and len(current) >= 2:
            candidate = current[:start] + current[start + chunk:]
            if candidate and test(candidate):
                current = candidate
                granularity = max(2, granularity - 1)
                chunk = max(1, len(current) // granularity)
                reduced = True
                start = 0
            else:
                start += chunk
        if not reduced:
            if granularity >= len(current):
                break
            granularity = min(len(current), granularity * 2)
    changed = True
    while changed and len(current) > 1:
        changed = False
        for idx in range(len(current)):
            candidate = current[:idx] + current[idx + 1:]
            if candidate and test(candidate):
                current = candidate
                changed = True
                break
    return current


def make_live_predicate(oracle: Any,
                        cache: dict[str, bool]) -> Callable[[list[dict[str, Any]]], bool]:
    """Fuzz-mode predicate: replay each candidate on guest + JS (memoized)."""
    def predicate(sub_ops: list[dict[str, Any]]) -> bool:
        key = _op_key_list(sub_ops)
        hit = cache.get(key)
        if hit is not None:
            return hit
        arm = run_ops_arm(oracle, sub_ops)
        js = eval_js_ops(sub_ops)
        result = any(arm_val != js_val for arm_val, js_val in zip(arm, js))
        cache[key] = result
        return result

    return predicate


def _op_key_list(ops: list[dict[str, Any]]) -> str:
    return json.dumps(ops, sort_keys=True)


_CANARY_PADS: list[dict[str, Any]] = [
    {"kind": "numeric", "op": 2, "a": -10, "b": 30},
    {"kind": "anchor", "parent": [0, 0, 720, 480], "rect": [-159, -155, 1280, 65],
     "anchor": 0x74, "m1": 0, "m2": 0},
    _calc_op(b"o7\x08"),
    {"kind": "numeric", "op": 3, "a": -7, "b": 19},
]
_CANARY_TARGETS: list[tuple[str, dict[str, Any]]] = [
    ("numericOperate", {"kind": "numeric", "op": 1, "a": 17, "b": 25}),
    ("anchorAdjust", {"kind": "anchor", "parent": [0, 0, 960, 640],
                      "rect": [-159, -155, 1280, 65], "anchor": 0x74, "m1": 0, "m2": 0}),
    ("tagCalc", _calc_op(b"o42\x0b")),
    ("gameSwitch", {"kind": "gs_event", "id": 7, "val": 1}),
]


def _canary_seq(target: dict[str, Any]) -> list[dict[str, Any]]:
    seq = [_CANARY_PADS[i % len(_CANARY_PADS)] for i in range(11)]
    seq.insert(5, target)
    return seq


def run_canary(elf_path: Path) -> dict[str, Any]:
    """Inject 1-bit JS faults; prove comparator + ddmin catch and shrink each.

    Canary sequences hold exactly one GameSwitch op (the target) plus stateless
    pads, so per-op ARM/JS results are subsequence-independent and the shrink
    predicate can reuse the one real guest run + one real JS batch per family.
    """
    loaded = load_libmyst(elf_path)
    canaries: list[dict[str, Any]] = []
    reproducers: list[dict[str, Any]] = []
    checks = 0
    passed = 0
    baseline_clean = True
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack5ThumbOracle(session, loaded)
        for name, target in _CANARY_TARGETS:
            seq = _canary_seq(target)
            arm = run_ops_arm(oracle, seq)
            js_clean = eval_js_ops(seq)
            clean_failures = sum(1 for a, j in zip(arm, js_clean) if a != j)
            checks += len(seq)
            passed += len(seq) - clean_failures
            clean_ok = clean_failures == 0
            baseline_clean = baseline_clean and clean_ok
            arm_table = {_op_key(op): val for op, val in zip(seq, arm)}
            js_table = {_op_key(op): (flip_js_value(val) if op == target else val)
                        for op, val in zip(seq, js_clean)}

            def predicate(sub_ops: list[dict[str, Any]],
                          _arm: dict[str, Any] = arm_table,
                          _js: dict[str, Any] = js_table) -> bool:
                return any(_arm[_op_key(op)] != _js[_op_key(op)] for op in sub_ops)

            detected = bool(clean_ok and predicate(seq))
            shrunk = ddmin(seq, predicate) if detected else []
            shrunk_ok = bool(shrunk) and predicate(shrunk) and len(shrunk) <= 10
            canaries.append({"name": name, "detected": bool(detected and shrunk_ok),
                             "cleanMatches": clean_ok, "shrunkOps": shrunk,
                             "shrunkLen": len(shrunk)})
            if shrunk:
                reproducers.append({"name": name, "ops": shrunk})
    detected_count = sum(1 for c in canaries if c["detected"])
    ok = bool(baseline_clean and len(canaries) == len(_CANARY_TARGETS)
              and detected_count == len(canaries))
    return {
        "ok": ok, "pack": 5, "comparison": "thumb2-vm-fuzz", "mode": "canary",
        "seeds": 0, "steps": 0, "seedStart": 0,
        "passed": passed, "diverged": detected_count, "checks": checks,
        "mismatches": [], "reproducers": reproducers,
        "baselineClean": baseline_clean, "canaryCount": len(canaries),
        "detectedCount": detected_count, "canaries": canaries,
    }


def run_fuzz(elf_path: Path, seeds: int, steps: int, seed_start: int) -> dict[str, Any]:
    loaded = load_libmyst(elf_path)
    mismatches: list[dict[str, Any]] = []
    reproducers: list[dict[str, Any]] = []
    checks = 0
    passed = 0
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack5ThumbOracle(session, loaded)
        predicate = make_live_predicate(oracle, {})
        for seed in range(seed_start, seed_start + seeds):
            ops = gen_ops_for_seed(seed, steps)
            arm = run_ops_arm(oracle, ops)
            js = eval_js_ops(ops)
            seed_mismatches = compare_results(ops, arm, js, seed=seed)
            checks += len(ops)
            passed += len(ops) - len(seed_mismatches)
            mismatches.extend(seed_mismatches)
            if seed_mismatches:
                shrunk = ddmin(ops, predicate)
                shrunk_arm = run_ops_arm(oracle, shrunk)
                shrunk_js = eval_js_ops(shrunk)
                reproducers.append({
                    "seed": seed, "ops": shrunk,
                    "mismatches": compare_results(shrunk, shrunk_arm, shrunk_js),
                })
    diverged = len(mismatches)
    return {
        "ok": diverged == 0, "pack": 5, "comparison": "thumb2-vm-fuzz",
        "seeds": seeds, "steps": steps, "seedStart": seed_start,
        "passed": passed, "diverged": diverged, "checks": checks,
        "mismatches": mismatches, "reproducers": reproducers,
    }


def _blocked_report(seeds: int, steps: int, seed_start: int, error: str) -> dict[str, Any]:
    return {
        "ok": False, "pack": 5, "comparison": "thumb2-vm-fuzz",
        "seeds": seeds, "steps": steps, "seedStart": seed_start,
        "passed": 0, "diverged": 0, "checks": 0,
        "mismatches": [], "reproducers": [], "error": error,
    }


def _emit(report: dict[str, Any], out: str | None) -> None:
    if out:
        with Path(out).open("w", encoding="utf-8") as fh:
            fh.write(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, separators=(",", ":")))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Seeded Thumb-2 vs JS differential fuzzer for Pack 5 VM routines")
    parser.add_argument("--seeds", type=int, default=None, help="Number of seeds to run")
    parser.add_argument("--steps", type=int, default=None, help="Ops per seed")
    parser.add_argument("--seed-start", type=int, default=0, help="First seed (default 0)")
    parser.add_argument("--out", default=None, help="Write JSON report to this file")
    parser.add_argument("--canary", action="store_true",
                        help="Inject 1-bit JS faults proving comparator + shrinker detection")
    args = parser.parse_args(argv)
    seeds_val = args.seeds or 0
    steps_val = args.steps or 0
    if _IMPORT_ERROR is not None:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              f"runtime import blocked: {_IMPORT_ERROR}"), args.out)
        return 2
    if args.canary:
        try:
            report = run_canary(default_libmyst_path())
        except Exception as exc:
            _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                                  f"{type(exc).__name__}: {exc}"), args.out)
            return 2
        _emit(report, args.out)
        return 0 if report["ok"] else 1
    if args.seeds is None or args.steps is None or args.seeds < 1 or args.steps < 1 \
            or args.seed_start < 0:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              "bad args: --seeds N>=1 and --steps M>=1 are required, "
                              "--seed-start >= 0"), args.out)
        return 2
    try:
        report = run_fuzz(default_libmyst_path(), args.seeds, args.steps, args.seed_start)
    except Exception as exc:
        _emit(_blocked_report(seeds_val, steps_val, args.seed_start,
                              f"{type(exc).__name__}: {exc}"), args.out)
        return 2
    _emit(report, args.out)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())





