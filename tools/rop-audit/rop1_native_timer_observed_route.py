"""Explicit fixed-route timer-observation wrapper; import/prepare/check run no guest.

Only --execute may construct the original CPU. The frozen runner is imported by
physical hash-checked path, never patched. Its route, input plan, source/runtime
seals, allocator, call budgets and process-timer cleanup remain authoritative.
The historical route took about 78 minutes; the unchanged 5400-second wall cap
leaves little instrumentation headroom. No automatic retry or budget extension.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sys
import time

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve()
ROOT = HERE.parents[2]
OUTPUT_BOUNDARY = ROOT / 'scratch/rop1-native-timer-observed'
FROZEN_RUNNER = Path('D:/rop1-publish-20261002/tools/rop-audit/rop1_native_full_route_cpu.py')
FROZEN_JOB = Path('D:/rop1-publish-20261002/scratch/native-full-route-apk-v4-20261002-v2/job.json')
RUNNER_SHA = '80c12cc1c56dfe68158f9f65e698138eddf4f70372033779d12c6c6b35b2b2cc'
JOB_SHA = 'e7ca9208f6522d9782f5207ff9ac9627e95e1f9f3b84ea630f8ae52819037b63'
OBSERVER_SHA = '80d0d323b53f2abcafcac8a05cda4d6e63ec03be8936fcd10b72bb6992162cba'
SCHEMA = 'ROP1_NATIVE_TIMER_OBSERVED_ROUTE_V1'
PLAN_CAP = 2 * 1024 * 1024
SUCCESS = 'EARNED_ID6_WRONG_RETURN_REENTRY_SUCCESS_RETURN_OBSERVED'
EXPECTED_ABI = {'code': 4, 'r0': 66, 'lr': 10}
OWN_FILES = ('tools/rop-audit/rop1_native_timer_observed_route.py',
             'tools/rop-audit/rop1_native_timer_observer.py',
             'tests/python/test_rop1_native_timer_observed_route.py',
             'tests/python/test_rop1_native_timer_observer.py')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf8')


def pin(path, expected=None):
    path = Path(path).resolve(strict=True)
    before = path.stat()
    require(path.is_file(), 'Regular pinned file required')
    digest, count = hashlib.sha256(), 0
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk); count += len(chunk)
    after = path.stat()
    require(before.st_size == count == after.st_size and before.st_mtime_ns == after.st_mtime_ns,
            'Pinned file changed while reading: ' + str(path))
    result = {'path': str(path), 'bytes': count, 'sha256': digest.hexdigest()}
    require(expected is None or result['sha256'] == expected, 'Pinned file hash differs: ' + str(path))
    return result


def read_small(path, expected=None):
    receipt = pin(path, expected)
    require(0 < receipt['bytes'] <= PLAN_CAP, 'Bounded JSON plan required')
    raw = Path(receipt['path']).read_bytes()
    require(hashlib.sha256(raw).hexdigest() == receipt['sha256'], 'Plan changed during read')
    return json.loads(raw), raw, receipt


def own_pins():
    return [pin(ROOT / name, OBSERVER_SHA if name.endswith('/rop1_native_timer_observer.py') else None)
            for name in OWN_FILES]


def load_modules(frozen_job):
    """No CPU construction; reject shadow modules before importing frozen code."""
    pin(FROZEN_RUNNER, RUNNER_SHA)
    for path, digest in frozen_job['runtime_before']['files'].items():
        pin(path, digest)
    directory = FROZEN_RUNNER.parent.resolve(strict=True)
    for name, module in tuple(sys.modules.items()):
        if name.startswith('rop1_') and name != 'rop1_timer_frozen_route':
            origin = getattr(module, '__file__', None)
            require(origin is not None and Path(origin).resolve().parent == directory,
                    'Refusing shadow/preloaded original module: ' + name)
    require('rop1_timer_frozen_route' not in sys.modules, 'Fresh wrapper process required')
    sys.path.insert(0, str(directory))
    spec = importlib.util.spec_from_file_location('rop1_timer_frozen_route', FROZEN_RUNNER)
    frozen = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = frozen
    spec.loader.exec_module(frozen)
    observer_path = ROOT / 'tools/rop-audit/rop1_native_timer_observer.py'
    pin(observer_path, OBSERVER_SHA)
    observer_spec = importlib.util.spec_from_file_location('rop1_timer_observation_adapter', observer_path)
    observer = importlib.util.module_from_spec(observer_spec)
    observer_spec.loader.exec_module(observer)
    require(Path(frozen.__file__).resolve() == FROZEN_RUNNER.resolve(), 'Wrong frozen runner imported')
    require(frozen.runtime() == frozen_job['runtime_before'], 'Loaded frozen runtime differs')
    return frozen, observer


def constraints():
    return {'same_fixed_168_suffix_inputs': True, 'extra_guest_calls': 0, 'extra_clock_calls': 0,
            'guest_memory_writes_by_observer': 0, 'original_runner_mutated': False,
            'wall_seconds_unchanged': 5400, 'native_call_timeout_ms_unchanged': 30000,
            'automatic_retry': False, 'resume_or_checkpoint': False,
            'observer_rows_cap': 400000, 'observer_serialized_rows_bytes_cap': 256 * 1024 * 1024,
            'observer_memory_estimate': {'synthetic_rows': 2001, 'synthetic_graph_bytes': 3040413,
                'projected_150000_rows_MiB': 217.4, 'projected_400000_rows_MiB': 579.6,
                'is_hard_RSS_bound': False,
                'caveat': 'Additional to original native evidence/CPU memory. Different row mix and Python allocator vary.'},
            'serialization': 'one-shot row ownership transfer; existing streaming iterencode; release sidecar rows before original evidence serialization',
            'historical_wall_minutes_approx': 78, 'unverified_instrumented_runtime': True,
            'full_pack_parity': False, 'timer_correction_claim': False}


def native_abi(frozen):
    actual = {'code': frozen.cpu.UC_HOOK_CODE, 'r0': frozen.cpu.UC_ARM_REG_R0, 'lr': frozen.cpu.UC_ARM_REG_LR}
    require(all(type(value) is int for value in actual.values()) and actual == EXPECTED_ABI,
            'Actual pinned Unicorn hook/register ABI differs')
    return actual


def build_plan(frozen, observer, frozen_job, frozen_receipt):
    before = own_pins()
    rebuilt = frozen.build_plan(Path(frozen_job['inputs'][0]['path']))
    require(canonical(rebuilt) == canonical(frozen_job), 'Frozen full-route plan differs from complete rebuild')
    frozen.stable(frozen_job)
    result = {'schema': SCHEMA, 'frozen_runner': pin(FROZEN_RUNNER, RUNNER_SHA),
              'frozen_job': frozen_receipt, 'source_files': before,
              'observer_plan': observer.plan(), 'native_abi': native_abi(frozen), 'constraints': constraints()}
    require(before == own_pins(), 'Wrapper source changed during preparation')
    require(pin(FROZEN_JOB, JOB_SHA) == frozen_receipt, 'Frozen job changed during preparation')
    return result


def stable(frozen, frozen_job, prepared):
    require(prepared['schema'] == SCHEMA and prepared['constraints'] == constraints(), 'Wrapper plan contract drift')
    require(own_pins() == prepared['source_files'], 'Wrapper/observer/test source changed')
    require(pin(FROZEN_RUNNER, RUNNER_SHA) == prepared['frozen_runner'], 'Frozen runner changed')
    require(pin(FROZEN_JOB, JOB_SHA) == prepared['frozen_job'], 'Frozen job changed')
    frozen.stable(frozen_job)


def owned_fresh(path, *, directory=False):
    target = Path(path).resolve()
    boundary = OUTPUT_BOUNDARY.resolve()
    require(target != boundary and boundary in target.parents, 'Fresh output must be below wrapper scratch boundary')
    require(not target.exists() and not target.with_suffix(target.suffix + '.partial').exists(), 'Output/partial already exists')
    require(directory or target.suffix == '.json', 'Prepared job must be JSON')
    return target


def execute(frozen, observer, frozen_job, prepared, raw_job, job_path, output):
    """Frozen execute sequence plus explicit subclass and additive observer seal."""
    stable(frozen, frozen_job, prepared)
    abi = native_abi(frozen)
    output = owned_fresh(output, directory=True)
    output.mkdir(parents=True)
    frozen.write_new(output / 'before.json', {'job': frozen_job, 'job_sha256': prepared['frozen_job']['sha256'],
                                             'pid': os.getpid(), 'timer_observed_job': prepared,
                                             'timer_observed_job_sha256': frozen.sha(raw_job)})
    started, timer, driver, native, error = time.perf_counter(), frozen.create_process_timer(), None, None, None
    observed_driver = observer.make_observed_driver_class(frozen.FullRouteDriver, abi)
    try:
        with timer:
            frozen.write_new(output / 'timer-entered.json', timer.receipt)
            native = frozen.FullRouteNative(frozen.ROOT)
            for attach in (native.attach_resources, native.attach_screen, native.attach_environment,
                           native.attach_storage, native.attach_audio):
                attach()
            driver = observed_driver(native, frozen_job['base_job'], started, output)
            driver.run_cycle(frozen_job['base_job']['prefix'])
            driver.boundary('earned155')
            driver.continue_cycle(frozen_job['base_job']['prefix'])
            driver.boundary('next-cycle')
            driver.run_suffix()
            driver.boundary('earned323-id6-first-entry')
            driver.finish_id6()
            driver.boundary('id6-wrong-reentry-415-return-complete')
    except Exception as failure:
        error = str(failure)
    finally:
        if driver is not None:
            driver.timer_observer.close()
    original_failure = error
    frozen.write_new(output / 'timer-closed.json', timer.receipt)
    observer_artifact, observer_summary = None, None
    try:
        frozen.validate_closed_receipt(timer.receipt)
        stable(frozen, frozen_job, prepared)
        require(job_path.read_bytes() == raw_job, 'Prepared timer-observed job changed')
    except Exception as failure:
        error = str(failure) + '; ' + str(error or '')
    # Preserve observer diagnostics even when the ordinary after-proof failed.
    try:
        require(driver is not None, 'Timer-observed driver was not initialized')
        timer_evidence = driver.timer_observer.evidence()
        observer_summary = {key: timer_evidence[key] for key in ('schema', 'valid', 'closed', 'errors', 'row_count', 'serialized_row_bytes')}
        try:
            observer_artifact = frozen.write_new(output / 'native-timer-observer.json', timer_evidence)
        finally:
            del timer_evidence
        require(observer_summary['valid'] is True and observer_summary['closed'] is True,
                'Native timer observer invalid; raw sidecar preserved')
    except Exception as failure:
        error = str(failure) + '; ' + str(error or '')
    status = 'INCOMPLETE' if error else SUCCESS
    result = {'schema': frozen.SCHEMA, 'kind': 'CURRENT_ORIGINAL_ARM_FIXED_FULL_ROUTE_APK_V4',
              'status': status, 'error': error, 'job': frozen_job, 'job_sha256': prepared['frozen_job']['sha256'],
              'source_before': frozen_job['source_before'], 'source_after': frozen.source(),
              'runtime_before': frozen_job['runtime_before'], 'runtime_after': frozen.runtime(),
              'apk_sha256': frozen.cpu.APK_SHA, 'guest_sha256': frozen.cpu.GUEST_SHA, 'vfs_sha256': frozen.cpu.VFS_SHA,
              'allocator_profile': frozen.PROFILE, 'observer_call_binding': 1, 'story_observer_version': 2,
              'process_local_timer': timer.receipt, 'duration_ms': round((time.perf_counter() - started) * 1000),
              'scope': frozen_job['scope'], 'full_pack_parity': False, 'historical_failure_reclassified': False,
              'timer_observer': {'artifact': observer_artifact, 'summary': observer_summary},
              'timer_observed_job': prepared, 'timer_observed_job_sha256': frozen.sha(raw_job),
              'original_route_failure': original_failure}
    artifact = None
    try:
        if native is not None:
            result['allocator_stream_artifact'] = frozen.write_allocator_stream(output / 'allocator-lifetimes.jsonl', native)
        if driver is not None:
            driver.budget('terminal', force=True, stop=False)
            result.update(frames_total=driver.frame, **frozen.captured_data(driver))
        artifact = frozen.write_new(output / 'native-lifecycle.json', result)
    except Exception as failure:
        status, error = 'INCOMPLETE', 'Output/diagnostic failure: ' + str(failure) + '; ' + str(error or '')
        partial = output / 'native-lifecycle.json.partial'
        if partial.exists():
            artifact = frozen.pin(partial)
    try:
        stable(frozen, frozen_job, prepared)
        require(job_path.read_bytes() == raw_job, 'Prepared timer-observed job changed during serialization')
    except Exception as failure:
        status, error = 'INCOMPLETE', 'Final observer seal failure: ' + str(failure) + '; ' + str(error or '')
    seal = frozen.write_new(output / 'seal.json', {'schema': SCHEMA, 'status': status, 'error': error,
        'job_sha256': frozen.sha(raw_job), 'frozen_job_sha256': prepared['frozen_job']['sha256'],
        'source_before': frozen_job['source_before'], 'source_after': frozen.source(),
        'runtime_before': frozen_job['runtime_before'], 'runtime_after': frozen.runtime(), 'inputs': frozen_job['inputs'],
        'final': artifact, 'timer_observer': {'artifact': observer_artifact, 'summary': observer_summary},
        'process_local_timer': timer.receipt, 'original_failure_preserved': True,
        'original_route_failure': original_failure, 'timer_observed_job': prepared})
    print(json.dumps({'status': status, 'error': error, 'final': artifact, 'seal': seal,
                      'timer_observer': observer_artifact}), flush=True)
    return 2 if error else 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    for mode in ('prepare-only', 'check-only', 'execute'):
        modes.add_argument('--' + mode, action='store_true')
    parser.add_argument('--job', type=Path, required=True)
    parser.add_argument('--output-dir', type=Path)
    args = parser.parse_args(argv)
    require(args.execute or args.output_dir is None, '--output-dir requires explicit --execute')
    require(not args.execute or args.output_dir is not None, '--execute requires explicit fresh --output-dir')
    if args.prepare_only:
        job_path = owned_fresh(args.job)
    else:
        job_path = args.job.resolve(strict=True)
        require(OUTPUT_BOUNDARY.resolve() in job_path.parents, 'Prepared job outside wrapper scratch boundary')
    frozen_job, _, frozen_receipt = read_small(FROZEN_JOB, JOB_SHA)
    frozen, observer = load_modules(frozen_job)
    prepared = build_plan(frozen, observer, frozen_job, frozen_receipt)
    if args.prepare_only:
        job_path.parent.mkdir(parents=True, exist_ok=True)
        receipt = frozen.write_new(job_path, prepared)
        print(json.dumps({'status': 'PREPARED_NOT_EXECUTED', 'job': receipt, 'native_runs': 0}))
        return 0
    actual, raw_job, _ = read_small(job_path)
    require(canonical(actual) == canonical(prepared), 'Prepared observer job differs from complete rebuild')
    stable(frozen, frozen_job, prepared)
    if args.check_only:
        print(json.dumps({'status': 'CHECKED_NOT_EXECUTED', 'job_sha256': frozen.sha(raw_job), 'native_runs': 0}))
        return 0
    return execute(frozen, observer, frozen_job, prepared, raw_job, job_path, args.output_dir)


if __name__ == '__main__':
    raise SystemExit(main())
