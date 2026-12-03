import importlib.util
import os
import struct
import sys
import unittest
import zipfile
import zlib
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "extract_assets.py"
SPEC = importlib.util.spec_from_file_location("extract_assets", SCRIPT)
assets = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = assets
SPEC.loader.exec_module(assets)


class VfsTests(unittest.TestCase):
    def test_offsets_and_exact_coverage(self):
        data = struct.pack("<II", 7, 3) + b"abc" + struct.pack("<II", 8, 0)
        records = assets.parse_vfs(data)
        self.assertEqual([(r.header_offset, r.payload_offset, r.data) for r in records],
                         [(0, 8, b"abc"), (11, 19, b"")])

    def test_truncation_and_unaccounted_bytes(self):
        for data in (b"123", struct.pack("<II", 4, 7) + b"abc", struct.pack("<II", 4, 0) + b"x"):
            with self.subTest(data=data), self.assertRaises(assets.FormatError):
                assets.parse_vfs(data)

    def test_catalog_requires_hash_match(self):
        name = b"sprite/title"
        data = struct.pack("<II", assets.name_hash(name), 1) + b"x"
        catalog = struct.pack("<I", 1) + name + b"\0"
        data += struct.pack("<II", 42, len(catalog)) + catalog
        self.assertEqual(assets.discover_names(assets.parse_vfs(data)), {assets.name_hash(name): "sprite/title"})


class PngTests(unittest.TestCase):
    def setUp(self):
        self.png = assets.rgba_png(1, 1, b"\xff\0\0\xff")

    def test_exact_end_with_embedded_provenance(self):
        self.assertEqual(assets.parse_png(b"prefix" + self.png + b"suffix", 6), (self.png, 1, 1))

    def test_crc_rejected(self):
        damaged = bytearray(self.png)
        damaged[29] ^= 1
        with self.assertRaisesRegex(assets.FormatError, "CRC"):
            assets.parse_png(bytes(damaged))

    def test_truncated_or_missing_iend_rejected(self):
        for data in (self.png[:-1], self.png[:-12], self.png[:12] + b"\xff\xff\xff\xff"):
            with self.subTest(data=data), self.assertRaises(assets.FormatError):
                assets.parse_png(data)

    def test_trns_removed_before_decode(self):
        inner = assets.rgba_png(1, 1, b"\xff\0\0\xff")
        trns = inner[:33] + assets.png_chunk(b"tRNS", b"\0") + inner[33:]
        stripped, count = assets.strip_trns(trns)
        self.assertEqual(count, 1)
        self.assertNotIn(b"tRNS", stripped)
        self.assertEqual(assets.parse_png(stripped), assets.parse_png(inner))
        with self.assertRaises(assets.FormatError):
            assets.strip_trns(b"not a png")

    def test_group_order_and_length_validation(self):
        for count_width in (2, 4):
            group = (2).to_bytes(count_width, "little") + struct.pack("<I", len(self.png)) + self.png
            group += struct.pack("<I", len(self.png)) + self.png
            images = list(assets.image_candidates(group))
            self.assertEqual([image[5] for image in images], [(0,), (1,)])
            self.assertEqual(images[0][4], count_width + 4)
            with self.assertRaises(assets.FormatError):
                assets.parse_group(group + b"extra", count_width)
            with self.assertRaises(assets.FormatError):
                assets.parse_group(group[:-1], count_width)


class PackedImageTests(unittest.TestCase):
    def test_odd_width_rows_transparency_and_nibble_order(self):
        # Three pixels per row: the unused low nibble must not become a pixel.
        data = struct.pack("<BBHHHH", 0x14, 2, 3, 2, 0xF81F, 0xF800) + b"\x01\x1f\x10\x0f"
        png, width, height, metadata = assets.decode_packed_image(data)
        self.assertEqual((width, height, metadata["rowStride"]), (3, 2, 2))
        idat_start = png.index(b"IDAT")
        idat_length = struct.unpack_from(">I", png, idat_start - 4)[0]
        raw = zlib.decompress(png[idat_start + 4:idat_start + 4 + idat_length])
        transparent = b"\xff\0\xff\0"
        red = b"\xff\0\0\xff"
        self.assertEqual(raw, b"\0" + transparent + red + red + b"\0" + red + transparent + transparent)

    def test_invalid_palette_index_and_lengths(self):
        data = struct.pack("<BBHHHH", 4, 2, 2, 1, 0, 0xFFFF)
        for payload in (b"\x20", b"", b"\x01\x00"):
            with self.subTest(payload=payload), self.assertRaises(assets.FormatError):
                assets.decode_packed_image(data + payload)

    def test_eight_bit_opaque_image(self):
        data = struct.pack("<BBHHHH", 8, 2, 1, 1, 0, 0x07E0) + b"\x01"
        png, width, height, metadata = assets.decode_packed_image(data)
        self.assertEqual(assets.parse_png(png)[1:], (1, 1))
        self.assertIsNone(metadata["firstMagentaIndex"])

    def test_magenta_transparent_without_flag_bit(self):
        # Native renderer skips RGB565 zero independent of type 0x10: the
        # first 0xF81F entry converts even when the flag bit is absent.
        data = struct.pack("<BBHHHH", 0x04, 2, 2, 1, 0xF81F, 0xF800) + b"\x10"
        png, width, height, metadata = assets.decode_packed_image(data)
        self.assertEqual(metadata["firstMagentaIndex"], 0)
        idat_start = png.index(b"IDAT")
        idat_length = struct.unpack_from(">I", png, idat_start - 4)[0]
        raw = zlib.decompress(png[idat_start + 4:idat_start + 4 + idat_length])
        self.assertEqual(raw, b"\0" + b"\xff\0\0\xff" + b"\xff\0\xff\0")

    def test_black_zero_skipped_and_only_first_magenta_converts(self):
        # Plain black (0x0000) is skipped like converted magenta, but a
        # second 0xF81F entry stays opaque magenta.
        data = struct.pack("<BBHHHHH", 0x08, 3, 3, 1, 0x0000, 0xF81F, 0xF81F)
        png, width, height, metadata = assets.decode_packed_image(data + b"\x00\x01\x02")
        self.assertEqual(metadata["firstMagentaIndex"], 1)
        idat_start = png.index(b"IDAT")
        idat_length = struct.unpack_from(">I", png, idat_start - 4)[0]
        raw = zlib.decompress(png[idat_start + 4:idat_start + 4 + idat_length])
        self.assertEqual(raw, b"\0" + b"\0\0\0\0" + b"\xff\0\xff\0" + b"\xff\0\xff\xff")


class ActualArchiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        default_apk = Path(__file__).resolve().parents[2] / "roomofprey1_64bit_v6.apk"
        cls.path = Path(os.environ.get("ROOMOFPREY_APK", str(default_apk)))
        if not cls.path.exists():
            raise unittest.SkipTest("Set ROOMOFPREY_APK to enable original archive verification")
        with zipfile.ZipFile(cls.path) as archive:
            cls.data = archive.read(assets.VFS_ENTRY)
        cls.records = assets.parse_vfs(cls.data)

    def test_all_records_account_for_every_byte(self):
        self.assertEqual(len(self.records), 522)
        self.assertEqual(len(self.data), 3_871_981)
        self.assertEqual(sum(8 + len(record.data) for record in self.records), len(self.data))
        self.assertEqual(len(assets.discover_names(self.records)), 521)

    def test_actual_trns_discarded_before_decode(self):
        by_hash = {record.hash: record for record in self.records}
        for name in ("s/RPA", "s/RMT", "p/RMKW", "s/06"):
            payload = by_hash[assets.name_hash(name)].data
            png = next(image[0] for image in assets.image_candidates(payload))
            stripped, count = assets.strip_trns(png)
            self.assertGreaterEqual(count, 1, name)
            self.assertNotIn(b"tRNS", stripped)
            assets.parse_png(stripped)

    def test_all_original_pngs_are_crc_valid_and_audio_complete(self):
        pngs = packed = audio = 0
        for record in self.records:
            if record.data.startswith(b"OggS"):
                self.assertGreater(assets.validate_ogg(record.data), 0)
                audio += 1
                continue
            for image in assets.image_candidates(record.data):
                assets.parse_png(image[0])
                pngs += image[3] == "png"
                packed += image[3] == "rgb565-indexed"
        self.assertEqual(pngs, 565)
        self.assertEqual(packed, 142)
        self.assertEqual(audio, 20)


if __name__ == "__main__":
    unittest.main()
