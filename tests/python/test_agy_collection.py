"""Pure saved-file fixtures only: no AGY, hook, game or browser process launch."""
import copy
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

MODULE_DIR = Path(__file__).resolve().parents[2] / 'tools/rop-audit/agy-readonly'
sys.path.insert(0, str(MODULE_DIR))
import audit_collection as target


class CollectionAuditTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='rop-agy-collection-test-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        self.base, self.workspace = self.root / 'package', self.root / 'package/workspace'
        self.run = self.base / 'supervisor'
        self.run.mkdir(parents=True)
        (self.workspace / 'inputs').mkdir(parents=True)
        (self.workspace / '.agents').mkdir()
        self.original = self.root / 'original.json'
        self.document = {'values': [True, 1, 1.0, None, '한글', {'long': '0' * 286}], 'a/b': {'~': False}}
        self.write(self.original, self.document)
        raw = self.original.read_bytes()
        self.shard = {'schema': 'rop-agy-evidence-shard-v1', 'job_id': 'test-job',
            'source': {'path': str(self.original), 'bytes': len(raw), 'sha256': target.digest(raw)},
            'scope': 'Saved evidence extraction only.',
            'records': [{'source_sha256': target.digest(raw), 'pointer': '/values', 'value': self.document['values']},
                        {'source_sha256': target.digest(raw), 'pointer': '/a~1b/~0', 'value': False}]}
        self.staged = self.workspace / 'inputs/evidence-shard.json'
        self.shard_original = self.root / 'evidence-shard.json'
        self.write(self.staged, self.shard)
        self.shard_original.write_bytes(self.staged.read_bytes())
        self.package = {'schema': 'rop-agy-readonly-package-v1', 'base': str(self.base), 'workspace': str(self.workspace),
            'sources': [{'path': str(self.staged), 'original': str(self.shard_original),
                         'bytes': self.staged.stat().st_size, 'sha256': target.digest(self.staged.read_bytes())}],
            'guard': str(self.base / 'guard.py'), 'policy': str(self.base / 'policy.json'),
            'hook': str(self.workspace / '.agents/hooks.json'), 'audit': str(self.base / 'decisions.jsonl')}
        Path(self.package['guard']).write_text('# inert test fixture, never executed\n', encoding='utf8')
        self.write(Path(self.package['hook']), {'fixture': 'not executed'})
        self.policy = {'schema': 'rop-agy-readonly-v1', 'workspace': str(self.workspace),
            'files': [{key: self.package['sources'][0][key] for key in ('path', 'bytes', 'sha256')}]}
        self.write(Path(self.package['policy']), self.policy)
        for key in ('guard', 'policy', 'hook'):
            self.package[key + '_sha256'] = target.digest(Path(self.package[key]).read_bytes())
        self.package_path = self.base / 'package.json'
        self.write(self.package_path, self.package)
        prompt = self.base / 'request.md'
        prompt.write_text('Read the one fixture shard only.', encoding='utf8')
        self.launch = {'session_id': 'fixture-session', 'supervisor_pid': 200,
            'supervisor_creation_filetime_100ns': 1000, 'prompt': str(prompt),
            'prompt_sha256': target.digest(prompt.read_bytes()), 'version': 'fixture-not-a-provider-run',
            'permission_override_flags': [], 'hard_timeout': None, 'model': None, 'effort': None}
        self.write(self.base / 'launch.json', self.launch)
        self.status = {'session_id': 'fixture-session', 'alive': False, 'exit_code': 0, 'phase': 'succeeded',
            'child_pid': 201, 'supervisor': {'ok': True}, 'staging_cleanup': {'ok': True}}
        self.write(self.run / 'status.json', self.status)
        self.command = {'provider': 'agy', 'session_id': 'fixture-session', 'workspace': str(self.workspace),
            'child': {'flags': ['--add-dir', '--input-format', '--output-format']},
            'pid': 201, 'provenance': {'pid': 201, 'prompt_source': 'stdin-stream-json', 'prompt_sha256': self.launch['prompt_sha256'],
                'process_identities': {'supervisor': {'pid': 200, 'creation_filetime_100ns': 1000},
                                      'provider_launcher_child': {'pid': 201, 'creation_filetime_100ns': 1001}}}}
        self.write(self.run / 'command.json', self.command)
        self.ledger = [{'seq': 1, 'kind': 'process_launched', 'details': {'pid': 201}},
                       {'seq': 2, 'kind': 'process_exited', 'details': {'pid': 201, 'exit_code': 0}}]
        self.write_lines(self.run / 'events.jsonl', self.ledger)
        self.decisions = [{'tool': 'view_file', 'decision': 'allow', 'reason': 'fixture'}]
        self.write_lines(Path(self.package['audit']), self.decisions)
        step = {'conversation_id': 'fixture-conversation', 'step_index': 2, 'state': 'ACTIVE',
            'step_type': 'tool', 'tool_name': 'view_file',
            'tool_info': {'name': 'view_file', 'parameters': {'AbsolutePath': str(self.staged)}}}
        done = copy.deepcopy(step)
        done.update(state='DONE', duration_seconds=1.0)
        done['tool_info']['output'] = f'1 lines, {self.staged.stat().st_size} bytes'
        self.payload = {'schema': 'rop-agy-evidence-collection-v1', 'job_id': 'test-job',
            'records': copy.deepcopy(self.shard['records']), 'limitations': ['Saved fixture only.']}
        self.rows = [{'event': 'init', 'conversation_id': 'fixture-conversation', 'init': {'cwd': str(self.workspace)}},
                     {'event': 'step_update', 'step_update': step}, {'event': 'step_update', 'step_update': done},
                     {'event': 'result', 'result': {'conversation_id': 'fixture-conversation',
                                                   'status': 'SUCCESS', 'response': json.dumps(self.payload)}}]
        self.write_lines(self.run / 'stdout.jsonl', self.rows)

    def write(self, path, value):
        path.write_text(json.dumps(value, ensure_ascii=False) + '\n', encoding='utf8')

    def write_lines(self, path, rows):
        path.write_text(''.join(json.dumps(row, ensure_ascii=False) + '\n' for row in rows), encoding='utf8')

    def audit(self):
        return target.audit(self.package_path)

    def replace_json_and_reject(self, path, update):
        saved = path.read_bytes()
        value = json.loads(saved)
        update(value)
        self.write(path, value)
        try:
            with self.assertRaises((ValueError, KeyError, IndexError)):
                self.audit()
        finally:
            path.write_bytes(saved)

    def test_valid_audit_resolves_actual_original(self):
        result = self.audit()
        self.assertEqual(result['status'], 'AGY_READONLY_EVIDENCE_COLLECTION_PASSED')
        self.assertEqual(result['record_count'], 2)
        self.assertTrue(result['all_pointers_resolved_against_original'])
        self.assertEqual(result['stream']['unique_completed_reads'], 1)
        self.assertEqual(result['original_source']['sha256'], self.shard['source']['sha256'])

    def test_plain_and_single_fenced_payload(self):
        raw = json.dumps(self.payload, ensure_ascii=False)
        for text in (raw, ' \n' + raw + '\n ', '```json\n' + raw + '\n```', '```\n' + raw + '\n```'):
            with self.subTest(text=text[:15]):
                self.assertEqual(target.validate_payload(text, self.shard), self.payload)

    def test_prose_multiple_fences_and_nonjson_rejected(self):
        raw = json.dumps(self.payload)
        for text in ('prefix ' + raw, raw + ' trailing', '```python\n' + raw + '\n```',
                     '```json\n' + raw + '\n```\n```json\n{}\n```', '[1]', 'true'):
            with self.subTest(text=text[:15]), self.assertRaises(ValueError):
                target.validate_payload(text, self.shard)

    def test_duplicates_and_nonfinite_json_rejected(self):
        raw = json.dumps(self.payload)
        for text in (raw.replace('"job_id": "test-job"', '"job_id":"test-job","job_id":"test-job"'),
                     raw.replace('true', 'NaN'), raw.replace('true', 'Infinity'), raw.replace('true', '1e400')):
            with self.subTest(text=text[:15]), self.assertRaises(ValueError):
                target.validate_payload(text, self.shard)

    def test_payload_record_mutations_rejected(self):
        changes = {
            'order': lambda p: p['records'].reverse(),
            'missing': lambda p: p['records'].pop(),
            'duplicate': lambda p: p['records'].append(copy.deepcopy(p['records'][0])),
            'fake-pointer': lambda p: p['records'][0].__setitem__('pointer', '/invented'),
            'other-source': lambda p: p['records'][0].__setitem__('source_sha256', 'f' * 64),
            'boolean-to-integer': lambda p: p['records'][0]['value'].__setitem__(0, 1),
            'integer-to-boolean': lambda p: p['records'][0]['value'].__setitem__(1, True),
            'float-to-integer': lambda p: p['records'][0]['value'].__setitem__(2, 1),
            'null-to-false': lambda p: p['records'][0]['value'].__setitem__(3, False),
            'truncated-long-string': lambda p: p['records'][0]['value'][5].__setitem__('long', '0' * 284),
            'extra-field': lambda p: p['records'][0].__setitem__('confidence', 1),
            'limitations-boolean': lambda p: p.__setitem__('limitations', [False]),
            'job-boolean': lambda p: p.__setitem__('job_id', True),
            'wrong-job': lambda p: p.__setitem__('job_id', 'another-job'),
            'top-extra-field': lambda p: p.__setitem__('success', True),
        }
        for name, change in changes.items():
            bad = copy.deepcopy(self.payload); change(bad)
            with self.subTest(name=name), self.assertRaises(ValueError):
                target.validate_payload(json.dumps(bad), self.shard)

    def test_trusted_shard_duplicates_invalid_pointer_and_boolean_size(self):
        for change in (lambda s: s['records'].append(copy.deepcopy(s['records'][0])),
                       lambda s: s['records'][0].__setitem__('pointer', '/x~2'),
                       lambda s: s['source'].__setitem__('bytes', True),
                       lambda s: s['source'].__setitem__('path', 'relative.json')):
            bad = copy.deepcopy(self.shard); change(bad)
            with self.assertRaises(ValueError): target.validate_payload(json.dumps(self.payload), bad)

    def test_original_tamper_and_pointer_rewrite_rejected(self):
        original_bytes = self.original.read_bytes()
        self.original.write_bytes(original_bytes + b' ')
        with self.assertRaises(ValueError): self.audit()
        self.original.write_bytes(original_bytes)
        for pointer in ('/missing', '/values/01', '/values/-', '/values/100', '/values/1/x'):
            bad = copy.deepcopy(self.shard); bad['records'][0]['pointer'] = pointer
            with self.subTest(pointer=pointer), self.assertRaises((ValueError, KeyError, IndexError)):
                target.validate_original(bad)

    def test_matching_forged_shard_and_response_still_fail_original(self):
        bad = copy.deepcopy(self.shard)
        bad['records'][0]['value'][0] = 1  # bool/int equality must not hide forgery.
        payload = copy.deepcopy(self.payload); payload['records'] = bad['records']
        target.validate_payload(json.dumps(payload), bad)  # Equal copies alone are insufficient.
        with self.assertRaises(ValueError): target.validate_original(bad)

    def test_identical_done_snapshots_deduplicated(self):
        rows = copy.deepcopy(self.rows)
        duplicate = copy.deepcopy(rows[2]); duplicate['step_update']['duration_seconds'] = 9.0
        rows.insert(3, duplicate)
        self.write_lines(self.run / 'stdout.jsonl', rows)
        self.assertEqual(self.audit()['stream']['unique_completed_reads'], 1)

    def test_step_id_supported_with_strict_types(self):
        rows = copy.deepcopy(self.rows)
        for row in rows[1:3]:
            row['step_update']['step_id'] = 'tool-2'
            row['step_update'].pop('step_index')
        rows.insert(3, copy.deepcopy(rows[2]))
        self.write_lines(self.run / 'stdout.jsonl', rows)
        self.assertEqual(self.audit()['stream']['unique_completed_reads'], 1)
        rows[1]['step_update']['step_id'] = True
        self.write_lines(self.run / 'stdout.jsonl', rows)
        with self.assertRaises(ValueError): self.audit()

    def test_conflicting_or_error_done_rejected(self):
        for change in (lambda s: s['tool_info'].__setitem__('output', 'different'),
                       lambda s: s.__setitem__('state', 'ERROR'),
                       lambda s: s.__setitem__('tool_name', 'run_command')):
            rows = copy.deepcopy(self.rows)
            duplicate = copy.deepcopy(rows[2]); change(duplicate['step_update']); rows.insert(3, duplicate)
            self.write_lines(self.run / 'stdout.jsonl', rows)
            with self.assertRaises(ValueError): self.audit()

    def test_unfinished_missing_and_post_result_tool_rejected(self):
        variants = [self.rows[:2] + self.rows[-1:], self.rows[:1] + self.rows[-1:], self.rows + [self.rows[2]]]
        for rows in variants:
            self.write_lines(self.run / 'stdout.jsonl', rows)
            with self.assertRaises(ValueError): self.audit()

    def test_stream_read_scope_and_parameters_rejected(self):
        for value in (str(self.original), str(self.workspace / '.agents/hooks.json'), 'relative.json'):
            rows = copy.deepcopy(self.rows)
            for row in rows[1:3]: row['step_update']['tool_info']['parameters']['AbsolutePath'] = value
            self.write_lines(self.run / 'stdout.jsonl', rows)
            with self.assertRaises(ValueError): self.audit()

    def test_boolean_step_index_rejected(self):
        rows = copy.deepcopy(self.rows)
        for row in rows[1:3]: row['step_update']['step_index'] = True
        self.write_lines(self.run / 'stdout.jsonl', rows)
        with self.assertRaises(ValueError): self.audit()

    def test_guard_denies_empty_and_mismatch_rejected(self):
        for rows in ([], [{'tool': 'view_file', 'decision': 'deny'}],
                     [{'tool': 'run_command', 'decision': 'allow'}], self.decisions * 2):
            self.write_lines(Path(self.package['audit']), rows)
            with self.assertRaises(ValueError): self.audit()

    def test_exactly_one_success_result_required(self):
        rows = copy.deepcopy(self.rows)
        prior = copy.deepcopy(rows[-1]); prior['result']['status'] = 'ERROR'
        rows.insert(-1, prior)
        self.write_lines(self.run / 'stdout.jsonl', rows)
        with self.assertRaisesRegex(ValueError, 'exactly one'): self.audit()
        rows = copy.deepcopy(self.rows)
        rows[-1]['result']['status'] = 'ERROR'
        self.write_lines(self.run / 'stdout.jsonl', rows)
        with self.assertRaisesRegex(ValueError, 'last result'): self.audit()

    def test_incomplete_jsonl_and_launch_overrides_rejected(self):
        raw = (self.run / 'stdout.jsonl').read_bytes()
        (self.run / 'stdout.jsonl').write_bytes(raw.rstrip(b'\n'))
        with self.assertRaisesRegex(ValueError, 'incomplete JSONL'): self.audit()
        (self.run / 'stdout.jsonl').write_bytes(raw)
        for key, value in [('hard_timeout', 10), ('model', 'override'), ('effort', 'high'),
                           ('permission_override_flags', ['--sandbox'])]:
            self.replace_json_and_reject(self.base / 'launch.json', lambda s, k=key, v=value: s.__setitem__(k, v))
        self.replace_json_and_reject(self.run / 'command.json',
            lambda c: c['child'].__setitem__('flags', ['--print']))

    def test_terminal_bool_and_provenance_tampering(self):
        for key, value in (('alive', True), ('alive', 0), ('exit_code', False), ('phase', 'running'), ('child_pid', True)):
            self.replace_json_and_reject(self.run / 'status.json', lambda s, k=key, v=value: s.__setitem__(k, v))
        for update in (lambda s: s['supervisor'].__setitem__('ok', 1),
                       lambda s: s['staging_cleanup'].__setitem__('ok', False)):
            self.replace_json_and_reject(self.run / 'status.json', update)
        for update in (lambda c: c.__setitem__('provider', 'other'), lambda c: c.__setitem__('session_id', 'other'),
                       lambda c: c.__setitem__('workspace', str(self.root)),
                       lambda c: c['provenance']['process_identities']['supervisor'].__setitem__('pid', True),
                       lambda c: c['provenance']['process_identities']['provider_launcher_child'].__setitem__('creation_filetime_100ns', True)):
            self.replace_json_and_reject(self.run / 'command.json', update)

    def test_event_ledger_tampering(self):
        variants = [self.ledger * 2, list(reversed(self.ledger)),
                    [{'seq': 0, **{k: v for k, v in self.ledger[0].items() if k != 'seq'}}, self.ledger[1]],
                    [{'seq': True, **{k: v for k, v in self.ledger[0].items() if k != 'seq'}}, self.ledger[1]],
                    self.ledger + [{'seq': 3, 'kind': 'supervision_failed', 'details': {}}]]
        for rows in variants:
            self.write_lines(self.run / 'events.jsonl', rows)
            with self.assertRaises(ValueError): self.audit()

    def test_guard_policy_hook_prompt_and_copy_tampering(self):
        for path in [Path(self.package[k]) for k in ('guard', 'policy', 'hook')] + [Path(self.launch['prompt']), self.staged, self.shard_original]:
            raw = path.read_bytes(); path.write_bytes(raw + b'changed')
            try:
                with self.assertRaises(ValueError): self.audit()
            finally: path.write_bytes(raw)

    def test_extra_workspace_file_and_extra_input_rejected(self):
        extra = self.workspace / 'unexpected.txt'; extra.write_text('x')
        with self.assertRaises(ValueError): self.audit()
        extra.unlink()
        self.replace_json_and_reject(self.package_path, lambda p: p['sources'].append(copy.deepcopy(p['sources'][0])))

    def test_input_size_boolean_rejected(self):
        self.replace_json_and_reject(self.package_path, lambda p: p['sources'][0].__setitem__('bytes', True))

    def test_cli_exclusive_output_without_external_process(self):
        output = self.root / 'proof.json'
        with patch.object(sys, 'argv', ['audit_collection.py', '--package', str(self.package_path), '--output', str(output)]):
            with patch('sys.stdout', new=io.StringIO()): target.main()
            original = output.read_bytes()
            with self.assertRaisesRegex(ValueError, 'existing output'): target.main()
        self.assertEqual(output.read_bytes(), original)


if __name__ == '__main__':
    unittest.main()
