#!/usr/bin/env python3
"""Tests for the Pack 6 VM differential oracle (tools/diff-harness/pack6_vm_oracle.py).

Two layers:
1. AST/static anti-reward-hacking proofs: the Node harness embedded in the
   oracle imports real production functions from ``src/packs/rop6/**`` and
   contains zero inline collision/frame math lambdas; the Python oracle has
   no hand-patched ARM channel gate and invokes the genuine ``EvtPlaySound``
   gate via a context-managed ``UcSession``.
2. Gated live tests (skipped unless the theater ELF is present): ``--probe``
   and ``--canary`` must exit 0, ``--verify --suite baseline`` must be clean,
   and ``--verify`` (full, the default) must be clean: every suite matches
   the guest bytes with zero mismatches.

Run: node scripts/run-python.mjs -m unittest tests/test_pack6_vm_oracle.py -v
"""
from __future__ import annotations

import ast
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
ORACLE = ROOT / "tools" / "diff-harness" / "pack6_vm_oracle.py"
ELF_CANDIDATES = (
    ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.theater.5579f076.arm32",
    ROOT / "reference" / "kb" / "rop6" / "libmyst2.theater.5579f076.arm32",
    ROOT / ".analysis" / "rop6" / "native" / "assets" / "guest" / "libmyst2.theater.5579f076.arm32",
)


def _elf_present() -> bool:
    return any(p.is_file() for p in ELF_CANDIDATES)


def _module_tree() -> ast.Module:
    with ORACLE.open("r", encoding="utf-8") as fh:
        return ast.parse(fh.read(), filename=str(ORACLE))


def _string_assign(tree: ast.Module, target_name: str) -> str:
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == target_name for t in node.targets
        ):
            if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
                return node.value.value
    raise AssertionError(f"{target_name} string assignment not found")


def _dict_keys(tree: ast.Module, target_name: str) -> set[str]:
    for node in tree.body:
        value = None
        if isinstance(node, ast.Assign) and any(
            isinstance(t, ast.Name) and t.id == target_name for t in node.targets
        ):
            value = node.value
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) \
                and node.target.id == target_name:
            value = node.value
        if isinstance(value, ast.Dict):
            return {k.value for k in value.keys if isinstance(k, ast.Constant)}
    raise AssertionError(f"{target_name} dict assignment not found")


class TestStaticAntiRewardHacking(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tree = _module_tree()
        cls.script = _string_assign(cls.tree, "_NODE_VERIFY_SCRIPT")
        with ORACLE.open("r", encoding="utf-8") as fh:
            cls.source = fh.read()

    def test_node_script_imports_real_production_functions(self) -> None:
        required_imports = [
            "from './src/packs/rop6/core/vm.js'",
            "from './src/packs/rop6/core/save.js'",
            "from './src/packs/rop6/core/minigames/qte.js'",
            "from './src/packs/rop6/core/timer.js'",
            "from './src/packs/rop6/core/audio.js'",
            "from './src/packs/rop6/ui/screens.js'",
            "from './src/packs/rop6/host/boot.js'",
            "from './src/packs/rop6/host/boot-verdicts.js'",
        ]
        for needle in required_imports:
            self.assertIn(needle, self.script)
        required_calls = [
            "createRoP6QteModel(", "roP6QteSpec(135", "roP6QteSpec(138",
            "roP6QteSlideGrid(", "ROP6_QTE_ELEMENT_STATE.current",
            "rop6MapTitleMaskOps(", "roP6FullViewFrame(", "rop6ChannelOk(",
            "createRoP6GameSwitch(", "createRoP6Session(", "createRoP6EventTimer(",
            "rop6RegisterVerdictsRt(", "setSwitchExtra(", "getRealCosDataForNetwork(",
        ]
        for needle in required_calls:
            self.assertIn(needle, self.script, needle)

    def test_node_script_has_no_inline_collision_or_frame_math(self) -> None:
        forbidden = [
            "(px - cx)", "(py - cy)", "px-cx", "dx * dx", "dy * dy",
            "r * r", "rad * rad", "Math.fround(zoom)", "110.0",
            "3 * (fw / 5)", "3 * (fw/5)", "a[0] < b[0]",
        ]
        for needle in forbidden:
            self.assertNotIn(needle, self.script, needle)
        # No arrow-function body in the harness may contain collision math:
        # encoding shifts/masks for synthetic commands are permitted, the
        # distance/box formulas of the abolished inline versions are not.
        for line in self.script.splitlines():
            if "=>" in line:
                self.assertNotIn("- cx", line)
                self.assertNotIn("- cy", line)
                self.assertNotIn("* (fw", line)
                self.assertNotIn("dx * dx", line)
                self.assertNotIn("Math.fround", line)

    def test_python_has_no_hand_patched_channel_gate(self) -> None:
        self.assertNotIn("bus == 1 and slot > 2", self.source)
        self.assertNotIn("slot > 2", self.source)
        # The genuine caller gate is invoked in Unicorn instead.
        self.assertIn("evt_play_sound_gate", self.source)
        self.assertIn('"evt_play_sound"', self.source)
        self.assertIn("with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session", self.source)

    def test_target_symbols_cover_required_guest_routines(self) -> None:
        keys = _dict_keys(self.tree, "TARGET_SYMBOLS")
        required = {
            "numeric_operate", "script_compare", "qte_circle", "qte_slide_node",
            "box_to_box", "frame_buffer_size", "evt_play_sound", "ch_stop_sound",
            "play_touch_se", "get_cos_data", "set_cos_data", "get_real_cos_data",
            "return_script_cos_data", "get_bit_switch", "set_bit_switch",
            "get_2bit_switch", "set_2bit_switch", "get_4bit_switch",
            "set_4bit_switch", "set_show_goal", "get_show_goal",
            "get_switch_char_profile", "set_switch_char_profile",
            "get_switch_extra", "set_switch_extra", "add_challenge_cnt",
            "get_challenge_grade", "set_switch_obj_on_and_motion",
            "set_switch_obj_door_open", "set_switch_obj_motion",
            "get_switch_obj_door_open", "get_switch_obj_motion",
            "insert_item", "remove_item_idx", "is_have_item_idx", "item_add_item",
            "timer_start", "timer_add", "timer_set_checkpoint",
        }
        self.assertTrue(required.issubset(keys), sorted(required - keys))

    def test_python_resources_clean(self) -> None:
        proc = subprocess.run(
            ["node", "scripts/run-python.mjs", "scripts/check_py_resources.py",
             "tools/diff-harness/pack6_vm_oracle.py", "tests/test_pack6_vm_oracle.py"],
            cwd=ROOT, capture_output=True, text=True, timeout=120,
        )
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("0 violations", proc.stdout)


@unittest.skipUnless(_elf_present(), "Pack 6 theater ELF not present")
class TestLiveOracle(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.runs: dict[str, subprocess.CompletedProcess] = {}
        for name, args in (
            ("probe", ["--probe"]),
            ("baseline", ["--verify", "--suite", "baseline"]),
            ("full", ["--verify"]),
            ("canary", ["--canary"]),
        ):
            cls.runs[name] = subprocess.run(
                ["node", "scripts/run-python.mjs",
                 "tools/diff-harness/pack6_vm_oracle.py", *args],
                cwd=ROOT, capture_output=True, text=True, timeout=900,
            )

    def _json(self, name: str) -> dict:
        proc = self.runs[name]
        try:
            return json.loads(proc.stdout)
        except json.JSONDecodeError as exc:
            self.fail(f"{name} did not emit JSON (rc={proc.returncode}):\n{proc.stdout}\n{proc.stderr}\n{exc}")

    def test_probe_exit_zero(self) -> None:
        proc = self.runs["probe"]
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        report = self._json("probe")
        self.assertTrue(report["ok"])
        self.assertGreaterEqual(report["symbolCount"], 50)
        probes = report["probes"]
        self.assertTrue(probes["evt_gate_fx2"])
        self.assertFalse(probes["evt_gate_fx3"])
        self.assertEqual(
            probes["play_touch_se_777"],
            [["stop", 1, 2], ["setvol", 1, 100, 2], ["play", 1, 2, 777, 1]],
        )

    def test_baseline_verify_clean(self) -> None:
        proc = self.runs["baseline"]
        report = self._json("baseline")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertTrue(report["ok"])
        self.assertEqual(report["checked"], report["passed"])
        self.assertEqual(report["mismatches"], [])

    def test_canary_detects_all_faults(self) -> None:
        proc = self.runs["canary"]
        report = self._json("canary")
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertTrue(report["ok"])
        self.assertGreaterEqual(report["total"], 12)
        self.assertEqual(report["detected"], report["total"])
        self.assertEqual(report["detectionRate"], 1.0)
        suites = {f["suite"] for f in report["faults"]}
        for required in ("numeric", "qteCircle", "qteSlide", "boxToBox", "frame",
                         "channelOk", "costume248", "bits1", "bits2", "bits4",
                         "showGoal", "charProfile", "extra", "challenge",
                         "mapset", "item", "itemMerge", "timer", "timerCheckpoint",
                         "timerAdd", "qteTouchSE"):
            self.assertIn(required, suites)

    def test_full_verify_clean(self) -> None:
        proc = self.runs["full"]
        report = self._json("full")
        # All Phase 2 VM/audio/QTE bugs are fixed in src/** and the full
        # oracle is clean: every checked vector matches the guest bytes.
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertEqual(report["suite"], "full")
        self.assertTrue(report["ok"])
        self.assertGreater(report["checked"], 0)
        self.assertEqual(report["checked"], report["passed"])
        self.assertEqual(report["mismatches"], [])
        # FULL_SUITES in tools/diff-harness/pack6_vm_oracle.py (the canary
        # faults cover a subset of these): all must be present and non-empty.
        for required in (
            "numeric", "compare", "qteCircle", "qteSlide", "boxToBox", "itoa",
            "frame", "clampVol", "channelOk", "mixVol",
            "costume", "costume248", "bits1", "bits2", "bits4", "showGoal",
            "charProfile", "extra", "challenge", "mapset", "item", "itemMerge",
            "timer", "timerAdd", "timerCheckpoint", "qteTouchSE",
        ):
            self.assertIn(required, report["counts"], required)
            self.assertGreater(report["counts"][required], 0, required)


if __name__ == "__main__":
    unittest.main()
