import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

MODULE_DIR = Path(__file__).resolve().parents[2] / 'tools/rop-audit/agy-readonly'
sys.path.insert(0, str(MODULE_DIR))
import stage_collection as target


class StageCollectionTests(unittest.TestCase):
    def test_pointer_values_and_escapes(self):
        doc = {'a/b': {'~': [False, None, 1, '1']}}
        self.assertIs(target.resolve_pointer(doc, '/a~1b/~0/0'), False)
        self.assertIsNone(target.resolve_pointer(doc, '/a~1b/~0/1'))
        self.assertEqual(target.resolve_pointer(doc, ''), doc)

    def test_pointer_rejects_noncanonical_or_missing(self):
        for pointer in ['a', '/a/01', '/a/-1', '/a/-', '/a/true', '/a/3', '/b', '/a~2']:
            with self.subTest(pointer=pointer), self.assertRaises((ValueError, IndexError, KeyError)):
                target.resolve_pointer({'a': [0]}, pointer)

    def test_long_opaque_values_stay_in_trusted_raw(self):
        target.bounded_value({'state': [True, None, '0' * 128]})
        with self.assertRaises(ValueError):
            target.bounded_value({'state': [{'bytes': '0' * 129}]})

    def test_failed_input_never_prepares_provider_workspace(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(target, 'prepare') as prepare:
            path = Path(tmp) / 'source.json'
            path.write_text('{"a":1,"a":2}', encoding='utf-8')
            with self.assertRaises(ValueError):
                target.stage('test', path, ['/a'], Path(tmp) / 'jobs')
            path.write_text(json.dumps({'a': 'x' * 33000}), encoding='utf-8')
            with self.assertRaises(ValueError):
                target.stage('test', path, ['/a'], Path(tmp) / 'jobs')
            with self.assertRaises(ValueError):
                target.stage('../bad', path, ['/a'], Path(tmp) / 'jobs')
            with self.assertRaises(ValueError):
                target.stage('test', path, ['/a', '/a'], Path(tmp) / 'jobs')
            prepare.assert_not_called()


if __name__ == '__main__':
    unittest.main()
