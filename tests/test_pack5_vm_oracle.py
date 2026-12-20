#!/usr/bin/env python3
"""Tests for `tools/diff-harness/pack5_vm_oracle.py` (Pack 5 VM sub-oracle).

Pure/registry checks run anywhere. Live checks are gated on
`libmyst.original.arm32` + Unicorn availability and drive the oracle CLI in
subprocesses, asserting honest structure (genuine full-suite mismatches are
well-formed records, never suppressed).
"""
from __future__ import annotations

import json
from pathlib import Path
import re
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
ORACLE = ROOT / "tools" / "diff-harness" / "pack5_vm_oracle.py"

ELF_CANDIDATES = (
    ROOT / ".cache" / "apk-kb" / "rop5" / "binaries" / "libmyst.original.arm32",
    ROOT / ".analysis" / "rop5" / "native" / "assets" / "guest" / "libmyst.original.arm32",
    ROOT / "reference" / "kb" / "rop5" / "libmyst.original.arm32",
)


def _read_oracle_source() -> str:
    with ORACLE.open("r", encoding="utf-8") as fh:
        return fh.read()


def _unicorn_available() -> bool:
    try:
        import unicorn  # noqa: F401
        return True
    except Exception:
        pass
    for candidate in (
        ROOT / ".venv-audit" / "Lib" / "site-packages",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ):
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))
    try:
        import unicorn  # noqa: F401
        return True
    except Exception:
        return False


class TestPack5VmOracleRegistry(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.source = _read_oracle_source()

    def test_js_runner_imports_real_production_modules(self) -> None:
        for rel in (
            "./src/packs/rop5/core/vm.js",
            "./src/packs/rop5/core/vm-session.js",
            "./src/packs/rop5/core/coords.js",
            "./src/packs/rop5/ui/dialogue.js",
            "./src/packs/rop5/core/audio.js",
        ):
            self.assertIn(rel, self.source, f"oracle JS runner must import {rel}")
        # No imports from other packs / unrelated trees.
        for foreign in ("src/packs/rop6", "src/packs/rop1", "src/packs/rop2",
                        "src/packs/rop3", "src/packs/rop4"):
            self.assertNotIn(foreign, self.source)

    def test_no_inline_js_reimplementations(self) -> None:
        # Production formulas must not be copied into the harness; every JS
        # comparison goes through the real exports imported above.
        banned = [
            r"function\s+rop5MixVol\b",
            r"Math\.trunc\(\(vol\s*\*\s*optVol\)",
            r"const\s+numericOperate\s*=",
            r"function\s+compareOp\b",
            r"function\s+scriptCompare\s*\(",
            r"function\s+loadBlock\s*\(",
            r"function\s+audioHandle\s*\(",
            r"createRoP5GameSwitch\s*=\s*\(",
        ]
        for pattern in banned:
            self.assertIsNone(
                re.search(pattern, self.source),
                f"inline JS re-implementation pattern found: {pattern}",
            )
        # The genuine production exports are actually exercised.
        for needle in (
            "roP5NumericOperate(",
            "roP5CompareOp(",
            "scriptCompare(st, cmd",
            "loadBlock(st, id, sign)",
            "createRoP5GameSwitch({",
            "createRoP5Audio({",
            "audioHandle(st,",
            "rop5MixVol(v.vol, v.opt)",
            "roP5AdjustAreaByAnchor(",
            "calcRoP5Arg(raw, 0,",
        ):
            self.assertIn(needle, self.source, f"missing real-export call: {needle}")

    def test_select_control_symbol_is_wired(self) -> None:
        self.assertIn("call_thumb(SYM_SELECT_CONTROL", self.source)
        # SYM_SELECT_CONTROL must be referenced beyond its definition line.
        self.assertGreaterEqual(self.source.count("SYM_SELECT_CONTROL"), 2)

    def test_suites_canary_and_no_suppression(self) -> None:
        for needle in ("--canary", "--suite", "baseline", "full",
                       "scriptCompare", "selectControl", "goalState", "goalShow",
                       "passChar", "extraMenuLock", "objSwitches", "collData",
                       "extra", "audioMix", "audioState", "allDetected"):
            self.assertIn(needle, self.source, f"missing suite/mode marker: {needle}")
        lowered = self.source.lower()
        self.assertNotIn("expected failure", lowered)
        self.assertNotIn("expectedfailure", lowered)
        self.assertNotIn("xfail", lowered)

    def test_resource_hygiene_shape(self) -> None:
        self.assertIn("with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)", self.source)
        self.assertIsNone(re.search(r"=\s*Uc\(", self.source))
        self.assertIn('path.open("rb")', self.source)


@unittest.skipUnless(
    any(p.is_file() for p in ELF_CANDIDATES) and _unicorn_available(),
    "libmyst.original.arm32 or Unicorn unavailable",
)
class TestPack5VmOracleLive(unittest.TestCase):
    def _run_cli(self, *args: str) -> tuple[subprocess.CompletedProcess[str], dict]:
        proc = subprocess.run(
            [sys.executable, str(ORACLE), *args],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=1200,
        )
        try:
            report = json.loads(proc.stdout)
        except Exception as exc:  # pragma: no cover - diagnostic path
            self.fail(f"oracle stdout is not clean JSON for {args}: {exc}\n{proc.stdout[:2000]}\n{proc.stderr[:2000]}")
        return proc, report

    def test_canary_all_detected(self) -> None:
        proc, report = self._run_cli("--canary")
        self.assertEqual(proc.returncode, 0, f"--canary must exit 0:\n{proc.stdout[:2000]}\n{proc.stderr[:2000]}")
        self.assertTrue(report.get("allDetected"))
        self.assertGreaterEqual(int(report.get("canaryCount", 0)), 10)
        self.assertEqual(report.get("detectedCount"), report.get("canaryCount"))
        for canary in report.get("canaries", []):
            self.assertTrue(canary.get("detected"), canary)
            self.assertTrue(canary.get("cleanMatches"), canary)
        self.assertTrue(report.get("baseline", {}).get("ok"))

    def test_baseline_suite_clean(self) -> None:
        proc, report = self._run_cli("--verify", "--suite", "baseline")
        self.assertEqual(proc.returncode, 0, f"baseline must exit 0:\n{proc.stdout[:2000]}\n{proc.stderr[:2000]}")
        self.assertTrue(report.get("ok"))
        self.assertEqual(report.get("totalChecks"), 74)
        self.assertEqual(report.get("mismatches"), [])

    def test_full_suite_honest_structure(self) -> None:
        # Genuine ARM32-vs-JS mismatches in src/** must be reported, not
        # suppressed: assert well-formed records, never mismatches == [].
        proc, report = self._run_cli("--verify", "--suite", "full")
        self.assertIn(proc.returncode, (0, 1), f"full suite crashed:\n{proc.stderr[:2000]}")
        self.assertNotIn("Traceback", proc.stderr)
        self.assertGreater(int(report.get("totalChecks", 0)), 74)
        counts = report.get("counts", {})
        for key in ("numeric", "anchor", "events", "tuto", "select", "profile",
                    "calc_args", "scriptCompare", "selectControl", "goalState",
                    "goalShow", "passChar", "extraMenuLock", "objSwitches",
                    "collData", "extra", "audioMix", "audioState"):
            self.assertIn(key, counts, f"full suite missing counts[{key}]")
            self.assertGreater(int(counts[key]), 0)
        mismatches = report.get("mismatches")
        self.assertIsInstance(mismatches, list)
        for entry in mismatches:
            self.assertIn("suite", entry)
            self.assertIn("arm", entry)
            self.assertIn("js", entry)
            self.assertIn(entry["suite"], counts)
        if proc.returncode == 0:
            self.assertEqual(mismatches, [])
            self.assertTrue(report.get("ok"))
        else:
            self.assertNotEqual(mismatches, [])
            self.assertFalse(report.get("ok"))


if __name__ == "__main__":
    unittest.main()
