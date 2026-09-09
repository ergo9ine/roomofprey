#!/usr/bin/env python
"""Fresh bounded original-ARM owner-loop evidence for explicit allocator profiles.

The room0 lane is the existing native-story tool test, not a title, minigame,
whole-route or Android certificate. No guest state, result or frame is restored.
Historical bump evidence remains separate from APK-v4 first-fit evidence.
"""
import argparse
import base64
import json
from pathlib import Path
import time
import zlib

from rop1_native_cpu import NativePack1, ROOT, APK_SHA, GUEST_SHA, VFS_SHA, sha
from rop1_native_story_cpu import StoryDriver, runtime as story_runtime

PROFILES = ('monotonic-bump-no-reuse', 'apk-v4-first-fit-8')
JOB = dict(start_map=0, max_frames=500, step_ms=55, confirm_every=1, actions=[])
WALL_SECONDS = 180


class SmokeDriver(StoryDriver):
    """Check wall deadline between original calls without changing guest clock."""
    def __init__(self, native, deadline):
        super().__init__(native)
        self.deadline = deadline

    def call(self, name, *args):
        if time.perf_counter() >= self.deadline:
            raise TimeoutError('Allocator smoke wall deadline reached')
        return super().call(name, *args)


def runtime():
    result = story_runtime()
    result['files'][str(Path(__file__).resolve())] = sha(Path(__file__).read_bytes())
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--allocator-profile', choices=PROFILES, required=True)
    args = parser.parse_args()
    if args.output.exists() or not args.output.parent.is_dir():
        raise ValueError('Fresh output in an existing evidence directory is required')
    started, before = time.perf_counter(), runtime()
    capacity = 0x1000000 if args.allocator_profile == PROFILES[1] else 0x4000000
    native = NativePack1(args.root, host_call_limit=10000000,
                         heap_limit_bytes=capacity, allocator_profile=args.allocator_profile)
    for attach in (native.attach_resources, native.attach_screen, native.attach_environment,
                   native.attach_storage, native.attach_audio):
        attach()
    heap_before = native.heap_evidence()
    partition_before = native.allocator.verify_invariants() if native.allocator is not None else None
    driver, error = SmokeDriver(native, started + WALL_SECONDS), None
    try:
        driver.run(JOB)
    except Exception as failure:
        error = str(failure)
    after = runtime()
    if before != after:
        error = 'Allocator smoke CPU/runtime changed during audit'
    raster = bytes(native.cpu.mem_read(native.framebuffer, 240 * 400 * 2))
    trace = dict(schema_version=1, kind='original-arm-stateful-story-owner-loop',
                 status='INCOMPLETE' if error else 'STORY_BOUNDARIES_REACHED', error=error,
                 job=JOB, apk_sha256=APK_SHA, guest_sha256=GUEST_SHA, vfs_sha256=VFS_SHA,
                 runtime_before=before, runtime_after=after, calls=native.calls,
                 observations=driver.observations, observed_calls=native.observed_calls,
                 instructions=driver.instructions, script_buffers=driver.buffers,
                 frames=driver.frames, phases=driver.phases, inputs=driver.input_events,
                 boot_banks=driver.boot_banks, key_steps=driver.key_steps,
                 observer_call_binding=1, story_observer_version=2,
                 resource_reads=native.resource_reads, storage_events=native.storage_events,
                 audio_events=native.audio_events,
                 host_trace=dict(total=native.host_count, by_name=native.host_counts,
                                 ordered_sha256=native.host_digest.hexdigest(), budget=native.host_call_limit))
    result = dict(schema='ROP1_NATIVE_ALLOCATOR_BOUNDED_SMOKE_V1',
                  status='INCOMPLETE' if error else 'BOUNDED_OWNER_LOOP_RETURNED', error=error,
                  allocator_profile=args.allocator_profile, full_pack_parity=False,
                  wall_budget=dict(seconds=WALL_SECONDS, checked='between original calls',
                                   original_call_timeout_ms=30000, not_hard_process_isolation=True),
                  heap_before=heap_before, heap_after=native.heap_evidence(), trace=trace,
                  final_frame=dict(width=240, height=400, format='RGB565LE', bytes=len(raster),
                                   capture_after_call_count=len(native.calls),
                                   last_explicit_render_call_index=next((i for i in range(len(native.calls)-1, -1, -1)
                                                                       if native.calls[i]['name']=='MainFrame_Render'), None),
                                   sha256=sha(raster), deflate_base64=base64.b64encode(zlib.compress(raster)).decode('ascii')),
                  duration_ms=round((time.perf_counter()-started)*1000),
                  qualification='Original room0 bootstrap/process/render with existing explicit host boundaries; no title, full-route, minigame, physical Android, audio or web pixel parity claim.')
    if native.allocator is not None:
        result['allocator_diagnostics'] = dict(
            partition_before=partition_before,
            partition_after=native.allocator.verify_invariants(),
            retained_receipts=[r.stream_fields() for r in native.allocator.receipts],
            receipt_policy='Bounded first-N only; every event counted and hashed. Not a complete event log.',
            capacity_qualification='Explicit16MiB profile matches reviewed v4 runtime source; allocation rules/request bounds/JNI memory are APK-byte-backed, but arena initialization in APK and whole host equivalence are not yet certified.')
    with args.output.open('x', encoding='utf8') as stream:
        stream.write(json.dumps(result, indent=2)+'\n')
    print(json.dumps(dict(output=str(args.output), status=result['status'], error=error,
                          duration_ms=result['duration_ms'], frames=driver.frame,
                          calls=len(native.calls), host_calls=native.host_count,
                          heap_after=result['heap_after'], framebuffer_sha256=sha(raster))), flush=True)
    return 2 if error else 0


if __name__ == '__main__':
    raise SystemExit(main())
