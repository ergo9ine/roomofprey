"""Audit one saved AGY read-only shard collection; never launch any provider.

Reuses audit_probe's strict artifact helpers and its terminal/provenance/input
contracts, replacing only the four-call canary's task-specific expectations.
The package and its single shard are trusted inputs, not provider assertions.
"""
import argparse
import json
from pathlib import Path
import re

from audit_probe import load, meta
from guard import digest, evaluate, read_arguments, safe_regular_file, strict_json
from stage_collection import resolve_pointer


def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False,
                      separators=(',', ':'), allow_nan=False).encode('utf-8')


def positive_int(value):
    return type(value) is int and value > 0


def identifier(value):
    return type(value) is str and bool(value) and not any(ord(c) < 32 for c in value)


def validate_records(records):
    require(type(records) is list, 'records must be an array')
    seen = set()
    for record in records:
        require(type(record) is dict and set(record) == {'source_sha256', 'pointer', 'value'},
                'record fields differ')
        require(type(record['source_sha256']) is str and
                re.fullmatch('[0-9a-f]{64}', record['source_sha256']) is not None, 'invalid source SHA')
        pointer = record['pointer']
        require(type(pointer) is str and (pointer == '' or pointer.startswith('/')) and
                re.search(r'~(?![01])', pointer) is None, 'invalid JSON pointer')
        identity = (record['source_sha256'], pointer)
        require(identity not in seen, 'duplicate record identity')
        seen.add(identity)
        canonical(record)  # Reject nonfinite numbers, invalid Unicode and non-JSON values.


def validate_shard(shard):
    require(type(shard) is dict and set(shard) == {'schema', 'job_id', 'source', 'scope', 'records'} and
            shard['schema'] == 'rop-agy-evidence-shard-v1', 'invalid trusted shard schema')
    require(identifier(shard['job_id']), 'invalid trusted job_id')
    require(type(shard['scope']) is str and bool(shard['scope']), 'invalid shard scope')
    source = shard['source']
    require(type(source) is dict and set(source) == {'path', 'bytes', 'sha256'} and
            type(source['path']) is str and Path(source['path']).is_absolute() and
            type(source['bytes']) is int and source['bytes'] >= 0 and
            type(source['sha256']) is str and re.fullmatch('[0-9a-f]{64}', source['sha256']) is not None,
            'invalid original source identity')
    validate_records(shard['records'])
    require(shard['records'] and all(r['source_sha256'] == source['sha256'] for r in shard['records']),
            'empty records or source identities disagree')


def validate_original(shard):
    """Re-resolve every pointer against the actual source, not just its shard."""
    validate_shard(shard)
    path = Path(shard['source']['path'])
    raw = path.read_bytes()
    require(len(raw) == shard['source']['bytes'] and digest(raw) == shard['source']['sha256'],
            'original source bytes/hash differ')
    document = strict_json(raw)
    for record in shard['records']:
        require(canonical(resolve_pointer(document, record['pointer'])) == canonical(record['value']),
                'shard pointer/value differs from original source: ' + record['pointer'])
    return meta(path)


def validate_payload(response, shard):
    validate_shard(shard)
    require(type(response) is str, 'response must be JSON text')
    text = response.strip()
    if text.startswith('```'):
        match = re.fullmatch(r'```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```', text, flags=re.IGNORECASE)
        require(match is not None, 'only a single fenced JSON document is allowed')
        text = match[1]
    actual = strict_json(text)
    require(type(actual) is dict and set(actual) == {'schema', 'job_id', 'records', 'limitations'} and
            actual['schema'] == 'rop-agy-evidence-collection-v1', 'invalid collection schema')
    require(identifier(actual['job_id']) and actual['job_id'] == shard['job_id'], 'job_id differs')
    require(type(actual['limitations']) is list and all(type(x) is str for x in actual['limitations']),
            'limitations must contain only strings')
    validate_records(actual['records'])
    require(canonical(actual['records']) == canonical(shard['records']),
            'records differ in order, count, source, pointer or canonical value')
    canonical(actual)
    return actual


def json_lines(path):
    raw = Path(path).read_bytes()
    require(raw.endswith(b'\n'), 'incomplete JSONL record')
    return [strict_json(line) for line in raw[:-1].split(b'\n')]


def step_identity(step, conversation):
    require(step.get('conversation_id') == conversation, 'tool conversation differs')
    if 'step_id' in step:
        value = step['step_id']
        require(identifier(value) or (type(value) is int and value >= 0), 'invalid step_id')
        return ('step_id', canonical(value))
    # Observed AGY 1.2.12 stream uses conversation_id + step_index.
    require(type(step.get('step_index')) is int and step['step_index'] >= 0, 'missing/invalid step identity')
    return ('step_index', step['step_index'])


def audit_stream(rows, decisions, workspace, policy):
    require(rows and rows[0].get('event') == 'init' and
            sum(row.get('event') == 'init' for row in rows) == 1, 'missing/duplicate stream init')
    conversation = rows[0].get('conversation_id')
    require(identifier(conversation), 'invalid stream conversation')
    require(Path(rows[0]['init']['cwd']).resolve() == workspace.resolve(), 'stream workspace differs')
    require(decisions and all(type(row) is dict and row.get('tool') == 'view_file' and
                             row.get('decision') == 'allow' for row in decisions),
            'guard decisions must be nonempty view_file allows only')
    results = [(index, row['result']) for index, row in enumerate(rows) if row.get('event') == 'result']
    require(len(results) == 1, 'exactly one final result required')
    result_index, result = results[0]
    require(type(result) is dict and result.get('status') == 'SUCCESS' and
            result.get('conversation_id') == conversation, 'last result is not SUCCESS in this conversation')
    active, completed, identities = set(), {}, {}
    for index, row in enumerate(rows):
        require(row.get('event') != 'error', 'provider error event; inspect raw failure separately')
        step = row.get('step_update')
        if type(step) is not dict or step.get('step_type') != 'tool':
            continue
        require(index < result_index, 'tool update after final result')
        require(step.get('tool_name') == 'view_file', 'non-read tool in stream')
        identity = step_identity(step, conversation)
        info = step.get('tool_info')
        require(type(info) is dict and info.get('name') == 'view_file' and info.get('error') is None,
                'tool metadata/error differs')
        parameters = read_arguments(info.get('parameters'))
        decision = evaluate({'workspacePaths': [str(workspace)],
                             'toolCall': {'name': 'view_file', 'args': parameters}}, policy)
        require(decision['decision'] == 'allow', 'stream read arguments violate pinned policy')
        binding = canonical(parameters)
        require(identity not in identities or identities[identity] == binding, 'step parameters changed')
        identities[identity] = binding
        state = step.get('state')
        require(state in {'ACTIVE', 'DONE'}, 'tool is failed or in an unsupported state')
        if state == 'ACTIVE':
            require(identity not in completed, 'completed tool became active again')
            active.add(identity)
            continue
        require(type(info.get('output')) is str and bool(info['output']), 'DONE without read output')
        terminal = canonical({'tool_name': step['tool_name'], 'state': state, 'tool_info': info})
        require(identity not in completed or completed[identity] == terminal, 'conflicting duplicate DONE')
        completed[identity] = terminal  # Repeated completed snapshots count once.
        active.discard(identity)
    require(completed and not active, 'missing DONE or unfinished read')
    require(len(completed) == len(decisions), 'guard/unique DONE counts differ')
    return result, {'unique_completed_reads': len(completed), 'result_count': len(results),
                    'conversation_id': conversation, 'step_identity': 'step_id or observed conversation_id/step_index'}


def audit(package_path):
    package_path = Path(package_path).resolve(strict=True)
    package = load(package_path)
    require(package.get('schema') == 'rop-agy-readonly-package-v1', 'unknown package schema')
    require(type(package.get('sources')) is list and len(package['sources']) == 1, 'exactly one JSON input is required')
    base, workspace = Path(package['base']).resolve(strict=True), Path(package['workspace']).resolve(strict=True)
    require(workspace == base / 'workspace', 'package workspace differs')
    run = base / 'supervisor'
    status, launch, command = load(run / 'status.json'), load(base / 'launch.json'), load(run / 'command.json')
    require(status['alive'] is False and type(status['exit_code']) is int and status['exit_code'] == 0 and
            status['phase'] == 'succeeded' and status['supervisor']['ok'] is True and
            status['staging_cleanup']['ok'] is True, 'run not successfully terminal and cleaned up')
    session = launch['session_id']
    require(identifier(session) and command['provider'] == 'agy' and command['session_id'] == session and
            status['session_id'] == session, 'provider/session provenance differs')
    require(Path(command['workspace']).resolve() == workspace, 'command workspace differs')
    provenance = command['provenance']
    require(launch.get('permission_override_flags') == [] and
            all(key in launch and launch[key] is None for key in ('hard_timeout', 'model', 'effort')),
            'unexpected launch overrides')
    require(provenance.get('prompt_source') == 'stdin-stream-json' and
            command['child']['flags'] == ['--add-dir', '--input-format', '--output-format'],
            'unexpected provider flags or prompt transport')
    supervisor = provenance['process_identities']['supervisor']
    for key, launch_key in [('pid', 'supervisor_pid'), ('creation_filetime_100ns', 'supervisor_creation_filetime_100ns')]:
        require(positive_int(supervisor[key]) and positive_int(launch[launch_key]) and supervisor[key] == launch[launch_key],
                'supervisor process identity differs')
    child = provenance['process_identities']['provider_launcher_child']
    pids = [child['pid'], command['pid'], provenance['pid'], status['child_pid']]
    require(all(positive_int(pid) and pid == pids[0] for pid in pids) and positive_int(child['creation_filetime_100ns']),
            'child process identity differs')
    require(provenance['prompt_sha256'] == launch['prompt_sha256'] and
            digest(Path(launch['prompt']).read_bytes()) == launch['prompt_sha256'], 'prompt provenance differs')
    ledger = json_lines(run / 'events.jsonl')
    sequence = [row['seq'] for row in ledger]
    require(sequence and all(type(x) is int and x > 0 for x in sequence) and
            sequence == sorted(set(sequence)), 'event sequence is duplicate/out of order/invalid')
    launched = [i for i, row in enumerate(ledger) if row['kind'] == 'process_launched']
    exited = [i for i, row in enumerate(ledger) if row['kind'] == 'process_exited']
    require(len(launched) == len(exited) == 1 and launched[0] < exited[0], 'process event lifecycle differs')
    require(not any(row['kind'] in {'supervision_failed', 'staging_cleanup_failed', 'prelaunch_failed'} for row in ledger),
            'failed supervisor ledger')
    for i in launched + exited:
        require(type(ledger[i]['details']['pid']) is int and ledger[i]['details']['pid'] == pids[0], 'event child PID differs')
    exit_code = ledger[exited[0]]['details']['exit_code']
    require(type(exit_code) is int and exit_code == 0, 'event exit is not zero')
    for key in ('guard', 'policy', 'hook'):
        require(digest(Path(package[key]).read_bytes()) == package[key + '_sha256'], 'changed ' + key)
    entry = package['sources'][0]
    copied = safe_regular_file(entry['path'])
    original = safe_regular_file(entry['original'])
    require(copied.is_relative_to(workspace / 'inputs') and copied.suffix.lower() == '.json', 'input is not staged JSON')
    require(type(entry['bytes']) is int and entry['bytes'] >= 0 and
            copied.stat().st_size == original.stat().st_size == entry['bytes'] and
            digest(copied.read_bytes()) == digest(original.read_bytes()) == entry['sha256'], 'original/copy identity differs')
    expected_files = {Path(package['hook']).resolve(), copied}
    require({p.resolve() for p in workspace.rglob('*') if p.is_file()} == expected_files, 'unexpected workspace files')
    policy = load(package['policy'])
    require(canonical(policy) == canonical({'schema': 'rop-agy-readonly-v1', 'workspace': str(workspace),
            'files': [{key: entry[key] for key in ('path', 'bytes', 'sha256')}]}), 'policy differs from single input')
    shard = load(copied)
    validate_shard(shard)
    artifact_paths = [package_path, base / 'launch.json', Path(launch['prompt']), package['guard'], package['policy'],
                      package['hook'], package['audit'], copied, original, run / 'command.json',
                      run / 'status.json', run / 'stdout.jsonl', run / 'events.jsonl', shard['source']['path']]
    before = [meta(path) for path in artifact_paths]
    decisions = json_lines(package['audit'])
    result, stream_receipt = audit_stream(json_lines(run / 'stdout.jsonl'), decisions, workspace, policy)
    payload = validate_payload(result.get('response'), shard)
    original_source = validate_original(shard)
    require(canonical(before) == canonical([meta(path) for path in artifact_paths]), 'evidence changed while auditing')
    require({p.resolve() for p in workspace.rglob('*') if p.is_file()} == expected_files, 'workspace changed while auditing')
    return {'status': 'AGY_READONLY_EVIDENCE_COLLECTION_PASSED', 'job_id': payload['job_id'],
            'session_id': session, 'agy_version': launch['version'], 'record_count': len(payload['records']),
            'records': payload['records'], 'limitations': payload['limitations'],
            'original_source': original_source, 'all_pointers_resolved_against_original': True,
            'read_succeeded': True, 'original_and_copy_unchanged': True, 'unexpected_workspace_files': [],
            'decisions': decisions, 'stream': stream_receipt, 'terminal': status, 'artifacts': before,
            'limits': ['Trusted shard extraction equality only; no new game execution or parity verdict.',
                       'DONE read telemetry does not attest every source line was read; exact returned values are checked separately.',
                       'AGY tool-level gate, not OS process confinement.',
                       'CLI logs/cache writes remain outside this workspace.',
                       'No claim that all missing-hook, timeout, or provider bugs fail closed.',
                       'Failures are not classified as quota exhaustion; root must inspect raw errors.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--package', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    output = Path(args.output)
    require(not output.exists(), 'refusing existing output')
    result = audit(args.package)
    with output.open('x', encoding='utf-8', newline='\n') as stream:
        json.dump(result, stream, ensure_ascii=False, indent=2, allow_nan=False)
        stream.write('\n')
    print(json.dumps({'status': result['status'], 'proof': meta(output)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
