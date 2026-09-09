"""Standalone fixtures verify integrity without APKs, Git LFS or runtime packages."""

import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import struct
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "verify_extracted_assets.py"
SPEC = importlib.util.spec_from_file_location("verify_extracted_assets", SCRIPT)
verifier = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(verifier)


def fingerprint(data):
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


class ExtractedReferenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def write(self, relative, data):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def save(self, manifest):
        return self.write(f"reference/assets/rop{manifest['game']}/manifest.json",
                          (json.dumps(manifest, indent=2) + "\n").encode())

    def fixture(self, game=1, reuse_runtime=False):
        runtime_root = "public/assets" if game == 1 else f"public/assets{game}"
        payloads = [b"first\x00\xff\nrecord", b"second record"]
        entries = []
        container = b""
        runtime_files = {}
        for index, payload in enumerate(payloads):
            relative = (f"{runtime_root}/original{index}.bin" if reuse_runtime
                        else f"reference/assets/rop{game}/raw/{index}.bin")
            self.write(relative, payload)
            record = {"index": index, "path": relative, **fingerprint(payload)}
            if game <= 4:
                record.update(nameHash=100 + index, headerOffset=len(container))
                container += struct.pack("<II", record["nameHash"], len(payload)) + payload
            else:
                record.update(name=f"entry{index}", nameHex=f"{index:02x}")
            entries.append(record)
            if reuse_runtime:
                runtime_files[f"original{index}.bin"] = fingerprint(payload)
        self.write(f"{runtime_root}/scene/data.json", b'{"fixture":true}\n')
        runtime_files["scene/data.json"] = fingerprint(b'{"fixture":true}\n')
        (self.root / runtime_root / "empty-directory").mkdir()
        manifest = {"format": verifier.FORMAT, "game": game,
                    "source": {"apk": {"name": f"game{game}.apk", **fingerprint(b"absent APK")},
                               "container": {"entry": "assets/data.vfs.mp3" if game <= 4
                                             else "assets/game/offline.pack",
                                             **fingerprint(container if game <= 4 else b"ZIP metadata")}},
                    "entries": entries, "runtime": {"root": runtime_root, "files": runtime_files}}
        self.save(manifest)
        return manifest

    def test_all_six_games_without_apk_and_with_empty_directories(self):
        for game in range(1, 7):
            with self.subTest(game=game):
                self.fixture(game)
                result = verifier.verify_game(self.root, game)
                self.assertEqual(result["entries"], 2)
                self.assertEqual(result["runtime_files"], 1)
                self.assertEqual(result["vfs_reconstructed"], game <= 4)
        self.assertFalse(list(self.root.rglob("*.apk")))

    def test_modified_original_or_runtime_bytes_fail(self):
        manifest = self.fixture()
        original = self.root / manifest["entries"][0]["path"]
        old = original.read_bytes()
        original.write_bytes(b"x" * len(old))
        with self.assertRaisesRegex(verifier.VerificationError, "SHA256 mismatch"):
            verifier.verify_game(self.root, 1)
        original.write_bytes(old)
        runtime = self.root / "public/assets/scene/data.json"
        runtime.write_bytes(b'{"fixture":null}\n')
        with self.assertRaisesRegex(verifier.VerificationError, "SHA256 mismatch"):
            verifier.verify_game(self.root, 1)

    def test_missing_original_fails(self):
        manifest = self.fixture()
        (self.root / manifest["entries"][0]["path"]).unlink()
        with self.assertRaisesRegex(verifier.VerificationError, "missing"):
            verifier.verify_game(self.root, 1)

    def test_missing_or_extra_runtime_file_fails(self):
        self.fixture()
        runtime = self.root / "public/assets/scene/data.json"
        old = runtime.read_bytes()
        runtime.unlink()
        with self.assertRaisesRegex(verifier.VerificationError, "file list mismatch; missing="):
            verifier.verify_game(self.root, 1)
        runtime.write_bytes(old)
        self.write("public/assets/unlisted.bin", b"extra")
        with self.assertRaisesRegex(verifier.VerificationError, "extra=.*unlisted"):
            verifier.verify_game(self.root, 1)

    def test_absolute_traversal_and_other_game_paths_fail(self):
        manifest = self.fixture()
        for path in ("../outside.bin", "/tmp/outside.bin", "C:/outside.bin",
                     "reference/assets/rop1/raw/../raw/0.bin",
                     "reference\\assets\\rop1\\raw\\0.bin",
                     "reference/assets/rop2/raw/0.bin", "public/assets2/original0.bin"):
            with self.subTest(path=path):
                changed = copy.deepcopy(manifest)
                changed["entries"][0]["path"] = path
                self.save(changed)
                with self.assertRaises(verifier.VerificationError):
                    verifier.verify_game(self.root, 1)

    def test_runtime_path_escape_and_root_mismatch_fail(self):
        manifest = self.fixture()
        changed = copy.deepcopy(manifest)
        changed["runtime"]["files"]["../escaped.bin"] = fingerprint(b"fixture")
        self.save(changed)
        with self.assertRaisesRegex(verifier.VerificationError, "unsafe relative path"):
            verifier.verify_game(self.root, 1)
        changed = copy.deepcopy(manifest)
        changed["runtime"]["root"] = "public/assets2"
        self.save(changed)
        with self.assertRaisesRegex(verifier.VerificationError, "runtime.root"):
            verifier.verify_game(self.root, 1)

    def test_symlink_original_and_runtime_directory_fail(self):
        manifest = self.fixture()
        original = self.root / manifest["entries"][0]["path"]
        target = self.write("elsewhere.bin", original.read_bytes())
        original.unlink()
        try:
            original.symlink_to(target)
        except (NotImplementedError, OSError):
            self.skipTest("symlink creation unavailable")
        with self.assertRaisesRegex(verifier.VerificationError, "symlink rejected"):
            verifier.verify_game(self.root, 1)
        original.unlink()
        original.write_bytes(target.read_bytes())
        (self.root / "public/assets/link").symlink_to(self.root / "public/assets/scene",
                                                     target_is_directory=True)
        with self.assertRaisesRegex(verifier.VerificationError, "symlink rejected"):
            verifier.verify_game(self.root, 1)

    def test_symlink_manifest_fails(self):
        manifest = self.fixture()
        path = self.root / "reference/assets/rop1/manifest.json"
        target = self.write("elsewhere-manifest.json", path.read_bytes())
        path.unlink()
        try:
            path.symlink_to(target)
        except (NotImplementedError, OSError):
            self.skipTest("symlink creation unavailable")
        with self.assertRaisesRegex(verifier.VerificationError, "symlink rejected"):
            verifier.verify_game(self.root, manifest["game"])

    def test_vfs_order_header_hash_and_container_size_fail(self):
        manifest = self.fixture()
        changes = []
        changed = copy.deepcopy(manifest)
        changed["entries"].reverse()
        changes.append((changed, "record order"))
        changed = copy.deepcopy(manifest)
        changed["entries"][1]["headerOffset"] += 1
        changes.append((changed, "header offset"))
        changed = copy.deepcopy(manifest)
        changed["entries"][0]["nameHash"] += 1
        changes.append((changed, "reconstructed VFS"))
        changed = copy.deepcopy(manifest)
        changed["source"]["container"]["bytes"] += 1
        changes.append((changed, "reconstructed VFS"))
        # Even with self-consistent indices/offsets, reordering payloads fails
        # the complete original VFS digest rather than relying on labels alone.
        changed = copy.deepcopy(manifest)
        changed["entries"].reverse()
        offset = 0
        for index, entry in enumerate(changed["entries"]):
            entry["index"] = index
            entry["headerOffset"] = offset
            offset += 8 + entry["bytes"]
        changes.append((changed, "reconstructed VFS"))
        for changed, error in changes:
            with self.subTest(error=error):
                self.save(changed)
                with self.assertRaisesRegex(verifier.VerificationError, error):
                    verifier.verify_game(self.root, 1)

    def test_zip_duplicate_payload_paths_and_runtime_reuse_are_valid(self):
        for game in (5, 6):
            with self.subTest(game=game):
                manifest = self.fixture(game, reuse_runtime=True)
                duplicate = dict(manifest["entries"][0], index=2, name="duplicate")
                manifest["entries"].append(duplicate)
                self.save(manifest)
                cache = verifier.FileCache()
                result = verifier.verify_game(self.root, game, cache)
                self.assertEqual(result["entries"], 3)
                self.assertEqual(cache.reads, 3)  # Two originals + one runtime-only file.
                duplicate["sha256"] = "0" * 64
                self.save(manifest)
                with self.assertRaisesRegex(verifier.VerificationError, "SHA256 mismatch"):
                    verifier.verify_game(self.root, game)

    def test_cached_fingerprint_does_not_hide_later_file_changes(self):
        manifest = self.fixture(5, reuse_runtime=True)
        cache = verifier.FileCache()
        verifier.verify_game(self.root, 5, cache)
        path = self.root / manifest["entries"][0]["path"]
        old = path.read_bytes()
        path.write_bytes(b"x" * len(old))
        with self.assertRaisesRegex(verifier.VerificationError, "changed during verification"):
            verifier.verify_game(self.root, 5, cache)

    def test_invalid_pin_types_duplicate_indices_and_json_keys_fail(self):
        manifest = self.fixture()
        for field, value in (("bytes", True), ("sha256", "not-a-digest"),
                             ("nameHash", 2**32), ("headerOffset", -1)):
            with self.subTest(field=field):
                changed = copy.deepcopy(manifest)
                changed["entries"][0][field] = value
                self.save(changed)
                with self.assertRaises(verifier.VerificationError):
                    verifier.verify_game(self.root, 1)
        changed = copy.deepcopy(manifest)
        changed["entries"][1]["index"] = 0
        self.save(changed)
        with self.assertRaisesRegex(verifier.VerificationError, "duplicate index"):
            verifier.verify_game(self.root, 1)
        self.write("reference/assets/rop1/manifest.json", b'{"game":1,"game":2}')
        with self.assertRaisesRegex(verifier.VerificationError, "duplicate JSON key"):
            verifier.verify_game(self.root, 1)

    def test_cli_selects_multiple_games_and_returns_nonzero_on_corruption(self):
        self.fixture(1)
        self.fixture(6)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            status = verifier.main(["--root", str(self.root), "--game", "1",
                                    "--game", "6", "--game", "1"])
        self.assertEqual(status, 0)
        self.assertEqual(out.getvalue().count("game 1: OK"), 1)
        self.assertIn("game 6: OK", out.getvalue())
        self.assertIn("ZIP payloads verified", out.getvalue())
        self.write("public/assets6/unlisted.bin", b"extra")
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(verifier.main(["--root", str(self.root), "--game", "6"]), 1)


if __name__ == "__main__":
    unittest.main()
