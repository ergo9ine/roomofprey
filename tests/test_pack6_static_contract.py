"""Tests for the Pack 6 static binary contract verifier.

Runs the real verifier subprocesses:
  * `--canary` must exit 0 with 100% synthetic-fault detection (OOB
    sprite/image/costume/slm, SpriteGroup tail-schema truncation, kind-map
    and Form-42 registry drift, missing ev1/ev3 wiring, hydration).
  * `--check --json` must complete without crashing, exit 0 iff
    summary.errorCount == 0, and report the shipped asset census with the
    SpriteGroup 7-word tail schema, Form 42 registry and zoom band all
    matching the theater binary (zero form_tree_parity /
    hydration_hidden_mismatch findings) and zero OOB errors on the
    staged assets.
"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "tools" / "rop-audit" / "rop6_static_contract.py"


def run_verifier(*args):
    return subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True, text=True, timeout=600, cwd=str(ROOT),
    )


class TestPack6StaticContractCanary(unittest.TestCase):
    def test_canary_exit_zero_100pct_detection(self):
        proc = run_verifier("--canary")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertNotIn("Traceback", proc.stderr)
        out = proc.stdout
        self.assertIn("13/13 injected faults detected (100.0%)", out)
        for label in (
            "oob_sprite_set",
            "oob_sprite_data",
            "oob_image_set",
            "oob_image_img",
            "oob_costume",
            "oob_slm_id",
            "spritegroup_truncation",
            "kind_map_missing_spritegroup",
            "form42_registry_drift",
            "wiring_ev1_missing",
            "wiring_ev3_painter_hook",
            "hydration_hidden",
        ):
            self.assertIn(label, out)
        self.assertNotIn("detected=NO", out)


class TestPack6StaticContractCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proc = run_verifier("--check", "--json")
        cls.report = json.loads(cls.proc.stdout)
        cls.summary = cls.report["summary"]
        cls.findings = cls.report["findings"]

    def test_check_completes_cleanly_and_exit_matches_errorcount(self):
        # "--check cleanly": no crash/traceback; exit code is exactly the
        # documented semantics (0 iff errorCount == 0).
        self.assertNotIn("Traceback", self.proc.stderr)
        expected_rc = 1 if self.summary["errorCount"] > 0 else 0
        self.assertEqual(self.proc.returncode, expected_rc)

    def test_report_schema_and_asset_census(self):
        self.assertEqual(self.report["format"], "rop6-static-contract-v1")
        s = self.summary
        for key in (
            "formsParsed", "spriteSets", "imageSets", "costumeDefs",
            "slmMaps", "onConstructFunctions", "extractedBindings",
            "matchedEv1", "missingEv1Active", "matchedEv3",
            "missingEv3Active", "errorCount", "warningCount", "byCategory",
        ):
            self.assertIn(key, s)
        self.assertEqual(s["formsParsed"], 56)
        self.assertEqual(s["spriteSets"], 1156)
        self.assertEqual(s["imageSets"], 1940)
        self.assertEqual(s["costumeDefs"], 28)
        self.assertEqual(s["slmMaps"], 542)
        self.assertEqual(s["theaterFormIds"], 56)
        self.assertEqual(s["guestFormIds"], 41)
        for cat in (
            "oob_sprite", "oob_image", "oob_costume", "oob_slm",
            "form_tree_parity", "hydration_hidden_mismatch",
            "wiring_ev1_missing", "wiring_ev3_painter_hook",
        ):
            self.assertIn(cat, s["byCategory"])
        # All 56 forms present in the per-form section.
        self.assertEqual(len(self.report["forms"]), 56)
        self.assertEqual(
            self.report["forms"]["42"]["className"],
            "cBaseFormMiniGame_PasswordDecode")

    def test_zero_missing_assets(self):
        by_cat = self.summary["byCategory"]
        for cat in ("oob_sprite", "oob_image", "oob_costume", "oob_slm"):
            self.assertEqual(by_cat[cat], 0, cat)
            self.assertEqual(self.summary[cat], 0, cat)

    def test_spritegroup_tail_schema_matches_binary(self):
        # All 7 u32 tail words mapped: 5 ChangeState slots + parent-link
        # word at rec+0x28 + sound-name word at rec+0x2c.
        self.assertFalse(self.summary["spriteGroupDrift"])
        self.assertEqual(self.report["jsSchema"]["sgSlots"], 5)
        self.assertEqual(self.report["jsSchema"]["sgParentLinkOff"], 0x28)
        self.assertEqual(self.report["jsSchema"]["sgSoundOff"], 0x2c)
        sg = self.report["binarySchema"]["spriteGroup"]
        self.assertEqual(sg["tailWords"], 7)
        self.assertEqual(sg["slotBases"], [20, 24, 28, 32, 36])
        self.assertEqual(sg["controls"], 1156)
        hits = [
            f for f in self.findings
            if f["category"] == "form_tree_parity"
            and "SpriteGroup" in f["message"]
        ]
        self.assertEqual(hits, [], "no SpriteGroup drift may be reported")

    def test_form42_registry_matches_theater(self):
        self.assertFalse(self.summary["form42Drift"])
        row = self.report["jsSchema"]["form42"]
        self.assertEqual(row["base"], "cBaseFormMiniGame_PasswordDecode")
        self.assertEqual(row["driver"], "MiniGame_PassDecode")
        self.assertEqual(row["verdict"], "local")
        hits = [
            f for f in self.findings
            if f["formId"] == 42
            and f["category"] == "form_tree_parity"
            and "PasswordDecode" in f["message"]
        ]
        self.assertEqual(hits, [], "no Form 42 drift may be reported")

    def test_form_tree_parity_and_hydration_clean(self):
        by_cat = self.summary["byCategory"]
        self.assertEqual(by_cat["form_tree_parity"], 0)
        self.assertEqual(by_cat["hydration_hidden_mismatch"], 0)
        self.assertEqual(self.summary["errorCount"], 0)

    def test_factory_kind_map_matches_binary(self):
        kinds = self.report["binarySchema"]["factoryKinds"]
        self.assertEqual(kinds["4"], "SpriteGroup")
        self.assertEqual(kinds["5"], "Button")
        self.assertEqual(kinds["18"], "SplitCell")
        self.assertIsNone(kinds["11"])
        self.assertIsNone(kinds["14"])
        # JS map must agree with the binary factory (no kind errors).
        kind_errors = [
            f for f in self.findings
            if f["severity"] == "error"
            and "control kind" in f["message"]
        ]
        self.assertEqual(kind_errors, [])

    def test_wiring_ev1_ev3_split_and_binder_matches(self):
        by_cat = self.summary["byCategory"]
        self.assertGreater(by_cat["wiring_ev1_missing"], 0)
        self.assertGreater(by_cat["wiring_ev3_painter_hook"], 0)
        self.assertGreater(self.summary["matchedEv1"], 0)
        wiring = self.report["wiring"]["forms"]
        # Talent (form 23): structured binder rows match native binds.
        self.assertGreaterEqual(wiring["23"]["matchedEv1"], 2)
        self.assertGreaterEqual(wiring["23"]["matchedEv3"], 11)
        # Keypad (form 11): all 14 derived ev1 cell binds matched.
        self.assertGreaterEqual(wiring["11"]["matchedEv1"], 14)
        # Dead/server-fed classification is separate from active forms.
        self.assertEqual(wiring["24"]["verdictClass"], "dead/server-fed")
        self.assertEqual(wiring["42"]["verdictClass"], "active")
        self.assertIn(42, self.summary["activeForms"])
        self.assertNotIn(42, self.summary["deadServerForms"])


if __name__ == "__main__":
    unittest.main()
