"""Verify extracted originals and runtime assets against reviewed Git manifests.

No APK, Git LFS, or third-party package is required. APK fingerprints are recorded
provenance, not independently verified here. Games 1-4 reconstruct the complete
VFS byte stream. Games 5-6 verify every ZIP entry payload; original ZIP metadata
was not retained, so their container fingerprints cannot be reconstructed.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import stat
import struct
import sys
from collections.abc import Iterable, Sequence
from pathlib import Path
from typing import Any, NoReturn, Protocol


FORMAT = "roomofprey-extracted-reference-v1"
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
CHUNK_BYTES = 1024 * 1024
_U32X2_LE = struct.Struct("<II")


class _HashUpdater(Protocol):
    def update(self, data: bytes, /) -> None: ...


class VerificationError(ValueError):
    """The manifest or an extracted file failed verification."""


def require_object(value: Any, label: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise VerificationError(f"{label}: expected an object")
    return value


def require_int(value: Any, label: str, maximum: int | None = None) -> int:
    if type(value) is not int or value < 0 or (maximum is not None and value > maximum):
        raise VerificationError(f"{label}: expected a nonnegative integer"
                                + (f" <= {maximum}" if maximum is not None else ""))
    return value


def require_string(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value:
        raise VerificationError(f"{label}: expected a nonempty string")
    return value


def pin(value: Any, label: str) -> tuple[int, str]:
    value = require_object(value, label)
    size = require_int(value.get("bytes"), f"{label}.bytes")
    digest = value.get("sha256")
    if not isinstance(digest, str) or SHA256.fullmatch(digest) is None:
        raise VerificationError(f"{label}.sha256: expected 64 lowercase hex digits")
    return size, digest


def path_parts(value: Any, label: str) -> tuple[str, ...]:
    """Accept canonical, portable relative paths without silently normalizing."""
    value = require_string(value, label)
    parts = tuple(value.split("/"))
    if ("\\" in value or "\0" in value or ":" in value
            or any(part in ("", ".", "..") for part in parts)):
        raise VerificationError(f"{label}: unsafe relative path {value!r}")
    return parts


def checked_path(root: Path, relative: str, label: str, directory: bool = False) -> Path:
    parts = path_parts(relative, label)
    path = root
    for number, part in enumerate(parts):
        path = path / part
        try:
            mode = path.lstat().st_mode
        except FileNotFoundError as error:
            raise VerificationError(f"{label}: missing {relative}") from error
        if stat.S_ISLNK(mode):
            raise VerificationError(f"{label}: symlink rejected: {path.relative_to(root)}")
        needs_directory = number < len(parts) - 1 or directory
        if needs_directory and not stat.S_ISDIR(mode):
            raise VerificationError(f"{label}: not a directory: {path.relative_to(root)}")
        if not needs_directory and not stat.S_ISREG(mode):
            raise VerificationError(f"{label}: not a regular file: {relative}")
    return path


def no_duplicate_keys(pairs: Iterable[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise VerificationError(f"manifest: duplicate JSON key {key!r}")
        result[key] = value
    return result


class FileCache:
    """Cache fingerprints shared by originals, duplicate ZIP entries and runtime."""

    def __init__(self) -> None:
        self.values: dict[Path, tuple[int, str]] = {}
        self.signatures: dict[Path, tuple[int, ...]] = {}
        self.reads = 0

    @staticmethod
    def signature(path: Path) -> tuple[int, ...]:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode):
            raise VerificationError(f"not a regular file (symlink rejected): {path}")
        return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns

    def fingerprint(self, path: Path, container: _HashUpdater | None = None) -> tuple[int, str]:
        previous = self.values.get(path)
        before = self.signature(path)
        if (previous is not None and container is None
                and self.signatures.get(path) == before):
            return previous
        digest = hashlib.sha256()
        size = 0
        # An ordered VFS reconstruction must consume the payload even when the
        # same path was fingerprinted previously. Runtime checks reuse the cache.
        with path.open("rb") as stream:
            self.reads += 1
            while chunk := stream.read(CHUNK_BYTES):
                size += len(chunk)
                digest.update(chunk)
                if container is not None:
                    container.update(chunk)
        if self.signature(path) != before:
            raise VerificationError(f"file changed during verification: {path}")
        result = size, digest.hexdigest()
        if previous is not None and previous != result:
            raise VerificationError(f"file changed during verification: {path}")
        self.values[path] = result
        self.signatures[path] = before
        return result

    def verify(self, path: Path, expected: tuple[int, str], label: str,
               container: _HashUpdater | None = None) -> None:
        actual = self.fingerprint(path, container)
        if actual != expected:
            raise VerificationError(f"{label}: size/SHA256 mismatch: {path}")


def tree_files(root: Path) -> set[str]:
    result = set()

    def fail(error: OSError) -> NoReturn:
        raise VerificationError(f"runtime tree: {error}") from error

    for directory, directories, files in os.walk(root, followlinks=False, onerror=fail):
        for name in directories + files:
            path = Path(directory) / name
            mode = path.lstat().st_mode
            relative = path.relative_to(root).as_posix()
            if stat.S_ISLNK(mode):
                raise VerificationError(f"runtime tree: symlink rejected: {relative}")
            if not stat.S_ISDIR(mode) and not stat.S_ISREG(mode):
                raise VerificationError(f"runtime tree: not a regular file: {relative}")
            if stat.S_ISREG(mode):
                result.add(relative)
    return result


def verify_game(root: Path, game: int, cache: FileCache | None = None) -> dict[str, Any]:
    if type(game) is not int or game not in range(1, 7):
        raise VerificationError("game must be an integer from 1 to 6")
    root = Path(root).resolve(strict=True)
    if not root.is_dir():
        raise VerificationError(f"repository root is not a directory: {root}")
    cache = cache if cache is not None else FileCache()
    reference_root = f"reference/assets/rop{game}"
    manifest_path = checked_path(root, f"{reference_root}/manifest.json", "manifest")
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"),
                              object_pairs_hook=no_duplicate_keys)
    except (json.JSONDecodeError, UnicodeError) as error:
        raise VerificationError(f"manifest: invalid JSON: {manifest_path}") from error
    manifest = require_object(manifest, "manifest")
    if manifest.get("format") != FORMAT:
        raise VerificationError(f"manifest.format: expected {FORMAT!r}")
    if type(manifest.get("game")) is not int or manifest["game"] != game:
        raise VerificationError(f"manifest.game: expected {game}")
    source = require_object(manifest.get("source"), "source")
    apk = require_object(source.get("apk"), "source.apk")
    require_string(apk.get("name"), "source.apk.name")
    pin(apk, "source.apk")  # Provenance only: the APK intentionally is not needed.
    source_container = require_object(source.get("container"), "source.container")
    require_string(source_container.get("entry"), "source.container.entry")
    container_pin = pin(source_container, "source.container")
    runtime = require_object(manifest.get("runtime"), "runtime")
    runtime_root = "public/assets" if game == 1 else f"public/assets{game}"
    if runtime.get("root") != runtime_root:
        raise VerificationError(f"runtime.root: expected {runtime_root!r}")
    runtime_files = require_object(runtime.get("files"), "runtime.files")
    entries = manifest.get("entries")
    if not isinstance(entries, list):
        raise VerificationError("entries: expected an array")

    container_hash = hashlib.sha256() if game <= 4 else None
    container_bytes = 0
    indices = set()
    allowed_roots = [tuple(reference_root.split("/")), tuple(runtime_root.split("/"))]
    for position, entry in enumerate(entries):
        label = f"entries[{position}]"
        entry = require_object(entry, label)
        index = require_int(entry.get("index"), f"{label}.index")
        if index in indices:
            raise VerificationError(f"{label}.index: duplicate index {index}")
        indices.add(index)
        relative = require_string(entry.get("path"), f"{label}.path")
        parts = path_parts(relative, f"{label}.path")
        if not any(parts[:len(prefix)] == prefix and len(parts) > len(prefix)
                   for prefix in allowed_roots):
            raise VerificationError(f"{label}.path: outside this game's original/runtime roots")
        expected = pin(entry, label)
        if "name" in entry and not isinstance(entry["name"], str):
            raise VerificationError(f"{label}.name: expected a string")
        if "nameHex" in entry:
            value = entry["nameHex"]
            if (not isinstance(value, str) or len(value) % 2
                    or re.fullmatch(r"[0-9a-fA-F]*", value) is None):
                raise VerificationError(f"{label}.nameHex: expected hex bytes")
        if container_hash is not None:
            if index != position:
                raise VerificationError(f"{label}.index: VFS record order mismatch")
            header_offset = require_int(entry.get("headerOffset"), f"{label}.headerOffset")
            if header_offset != container_bytes:
                raise VerificationError(f"{label}.headerOffset: VFS header offset mismatch")
            name_hash = require_int(entry.get("nameHash"), f"{label}.nameHash", 0xFFFFFFFF)
            require_int(expected[0], f"{label}.bytes", 0xFFFFFFFF)
            container_hash.update(_U32X2_LE.pack(name_hash, expected[0]))
            container_bytes += 8 + expected[0]
        path = checked_path(root, relative, f"{label}.path")
        cache.verify(path, expected, label, container_hash)

    if container_hash is not None:
        actual = container_bytes, container_hash.hexdigest()
        if actual != container_pin:
            raise VerificationError("source.container: reconstructed VFS size/SHA256 mismatch")

    runtime_path = checked_path(root, runtime_root, "runtime.root", directory=True)
    for relative, expected in runtime_files.items():
        path_parts(relative, f"runtime.files[{relative!r}]")
        pin(expected, f"runtime.files[{relative!r}]")
    actual_files = tree_files(runtime_path)
    expected_files = set(runtime_files)
    if actual_files != expected_files:
        missing = sorted(expected_files - actual_files)
        extra = sorted(actual_files - expected_files)
        raise VerificationError(f"runtime.files: file list mismatch; missing={missing[:5]!r},"
                                f" extra={extra[:5]!r}")
    for relative, expected in runtime_files.items():
        path = checked_path(root, f"{runtime_root}/{relative}", "runtime file")
        cache.verify(path, pin(expected, "runtime file"), f"runtime/{relative}")
    return {"game": game, "entries": len(entries), "runtime_files": len(runtime_files),
            "vfs_reconstructed": container_hash is not None}


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0],
        epilog="APK hashes are recorded provenance. Games 5-6 verify all entry payloads; "
               "ZIP metadata was not retained, so the archive hash is not reconstructed.")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1],
                        help="repository root (default: this script's repository)")
    parser.add_argument("--game", type=int, choices=range(1, 7), action="append",
                        help="verify one game; repeat to select multiple (default: all six)")
    args = parser.parse_args(argv)
    cache = FileCache()
    failed = False
    for game in dict.fromkeys(args.game or range(1, 7)):
        try:
            result = verify_game(args.root, game, cache)
        except (VerificationError, OSError) as error:
            print(f"game {game}: FAIL: {error}", file=sys.stderr)
            failed = True
            continue
        scope = "VFS reconstructed" if result["vfs_reconstructed"] else "ZIP payloads verified"
        print(f"game {game}: OK: {result['entries']} originals, "
              f"{result['runtime_files']} runtime files; {scope}")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
