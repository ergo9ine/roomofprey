"""Passive gas-timer observation adapter; import/--plan never starts a guest.

The frozen full-route runner has no factory injection seam. A separately sealed
version wrapper must construct make_observed_driver_class(runner.FullRouteDriver,
abi) instead of FullRouteDriver and save driver.timer_observer.evidence() beside
the unchanged native-lifecycle output. Do not monkeypatch the frozen module.
Its execute body otherwise remains unchanged; the wrapper must retain all source,
runtime, input, allocator, budget, failure and fresh-output gates. The wrapper is
not authorized to add inputs, call a timer, advance time or change guest memory.

Entry snapshots precede the original instruction. outer-return snapshots follow
the existing driver call, NOT each nested timer function return. TimerPause(0)
is resume; there is no separate invented native Resume entry. Snapshot clocks are
the already-owned native.clock_ms integer, never a guest/host clock function.
No 55ms correction, nearest-pixel selection, or full-parity claim follows from
this instrumentation. A fresh original run and structural boundary comparison
against web host_timer are still required.
"""
import argparse
import hashlib
import json
import struct

SCHEMA = 'ROP1_NATIVE_GAS_TIMER_OBSERVER_V1'
GUEST_SHA256 = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930'
RUNNER_SHA256 = '80c12cc1c56dfe68158f9f65e698138eddf4f70372033779d12c6c6b35b2b2cc'
CPU_SHA256 = 'f92ad4741bd553aeeecd00bc50a3f26b97be09f8671bfdaa20e4f45df66b4922'
BASE, MAIN_FRAME = 0x10000000, 587384
REVIEWED_ABI = {'code': 4, 'r0': 66, 'lr': 10}
CONTEXT_OFFSET, CONTEXT_BYTES = 8, 56
MAX_ROWS, MAX_BYTES = 400000, 256 * 1024 * 1024
FUNCTIONS = (
    ('GameFrame_TimerOn', 250180, 76, '7f3d2600acc122b8a1324bb285e9f2c3b52352f12e2349dedddb443bc5f48348'),
    ('GameFrame_TimerPause', 250060, 120, '6bfbf0514b1ff61407aa90eb6a27ffe8e68da7c37966437b1c3070ca4d9c5f93'),
    ('GameFrame_TimerOff', 250344, 60, 'bdc5309232192a1ee7e7c160490fa9f232f78cb4afb4747195a09136c6e491a0'),
    ('GameFrame_drawTimer', 250432, 1176, 'cd3f0c8483d7368e9405c17deae866330c9303b129f61b62a2e612b2bea07d58'),
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf8')


def decode_context(raw, *, gas_witness=False):
    require(type(raw) is bytes and len(raw) == CONTEXT_BYTES, 'Exact 56-byte timer context required')
    require(type(gas_witness) is bool, 'Explicit gas-code witness required')
    limit, start, accumulated = struct.unpack_from('<QQQ', raw, 8)
    # Decimal strings retain all unsigned 64-bit bits through JS/JSON consumers.
    # Raw context survives every owner and every byte value. A timer entry (or
    # the end of that same outer call) is a code-use witness, not proof of an
    # armed timer or of a timer-function return. Other owners remain raw-only.
    gas = None
    interpretation = 'raw-only-no-timer-code-witness'
    if gas_witness:
        interpretation = 'timer-code-witness' if raw[32] in (0, 1) else 'raw-only-unknown-pause-byte'
        if raw[32] in (0, 1):
            gas = {'limit_ms_u64': str(limit), 'start_ms_u64': str(start),
                   'accumulated_ms_u64': str(accumulated), 'paused_u8': raw[32],
                   'image_u32': struct.unpack_from('<I', raw, 52)[0]}
    return {'raw_hex': raw.hex(), 'words_u32_le': list(struct.unpack('<14I', raw)),
            'interpretation': interpretation, 'gas_fields': gas}


def plan():
    return {'schema': SCHEMA, 'guest_sha256': GUEST_SHA256,
            'frozen_runner_sha256': RUNNER_SHA256, 'frozen_cpu_sha256': CPU_SHA256,
            'context': {'symbol': 'mainFrame', 'offset': CONTEXT_OFFSET, 'bytes': CONTEXT_BYTES,
                        'relative_fields': {'limit_u64': 8, 'start_u64': 16,
                                            'accumulated_u64': 24, 'paused_u8': 32, 'image_u32': 52}},
            'entry_symbols': [r[0] for r in FUNCTIONS],
            'resume': 'GameFrame_TimerPause with r0 == 0',
            'entry_prestate_not_nested_return': True,
            'raw_context_always_retained': True,
            'gas_interpretation': 'Only exact timer entry or end of the same outer call with an entry witness; '
                                  'unknown pause byte stays raw-only and never stops observation.',
            'static_context_contract': {'GameFrame_Get': '0x3d084: MainFrame_Get()+8',
                                        'TimerInit': '0x3d1c0: clears +8/+16/+24 u64 and +32 byte',
                                        'non_timer_owner': 'No active gas semantics inferred from stored bytes'},
            'outer_return': 'existing driver.call return or error, exactly once',
            'row_cap': MAX_ROWS, 'serialized_row_bytes_cap': MAX_BYTES,
            'export': 'close then evidence() once transfers rows; no full result deepcopy',
            'python_heap_bound': 'Serialized byte cap is not a Python resident-memory bound; caller must budget resident objects.',
            'failure_policy': 'invalidate sidecar; preserve original call result/exception; never stop or write guest',
            'integration': ['Explicit new launcher; unchanged frozen runner module and source files.',
                            'ObservedDriver = make_observed_driver_class(runner.FullRouteDriver, abi).',
                            'Replace only the driver constructor in a separately sealed execute wrapper.',
                            'Close observer in finally; write evidence to a fresh sidecar with runner.write_new.',
                            'Require sidecar valid/closed plus existing runner seal success before comparison.'],
            'compare': 'Join structural input/loader/menu/render boundaries; preserve original after comparison. '
                       'Use raw limit/start/accumulated/paused with the recorded native clock; '
                       'web running/endsAt/remainingMs with its recorded clock. Do not subtract unrelated absolute clocks.',
            'execution_performed': False, 'full_pack_parity': False}


class NativeTimerObserver:
    """Independent code hooks and memory reads; no replacement native watcher."""
    def __init__(self, native, driver, abi):
        require(type(abi) is dict and set(abi) == {'code', 'r0', 'lr'}, 'Explicit hook/register ABI required')
        require(all(type(v) is int and v > 0 for v in abi.values()), 'Integer ABI constants required')
        require(abi == REVIEWED_ABI, 'Reviewed Unicorn ARM code/r0/lr ABI required')
        require(type(native.clock_ms) is int and native.clock_ms >= 0, 'Existing native integer clock required')
        require(not native.calls, 'Install timer observer before the first driver/guest call')
        self.native, self.driver, self.abi = native, driver, dict(abi)
        self.rows, self.errors, self.handles = [], [], []
        self.row_bytes, self.closed = 0, False
        self.pending_call = None
        self.last_entry_for_call, self.exported = None, False
        expected_object = ('STT_OBJECT', 64)
        require(native.symbol_info.get('mainFrame') == expected_object, 'Reviewed mainFrame object required')
        require(native.symbols.get('mainFrame') == BASE + MAIN_FRAME, 'Reviewed mainFrame address required')
        self.context_address = native.data_pointer({'symbol': 'mainFrame', 'offset': CONTEXT_OFFSET}, CONTEXT_BYTES)
        require(self.context_address == BASE + MAIN_FRAME + CONTEXT_OFFSET, 'Timer context address mismatch')
        addresses = []
        for name, offset, size, digest in FUNCTIONS:
            native.require_function(name)
            address = native.symbols.get(name)
            require(address == BASE + offset and native.symbol_info.get(name) == ('STT_FUNC', size), 'Timer symbol contract drift: ' + name)
            require(hashlib.sha256(bytes(native.cpu.mem_read(address, size))).hexdigest() == digest, 'Mapped timer code drift: ' + name)
            addresses.append(address)
        require(len(set(addresses)) == len(FUNCTIONS), 'Timer observer address alias')
        try:
            for (name, _, _, _), address in zip(FUNCTIONS, addresses):
                def hook(cpu, pc, size, user, entry=name, wanted=address):
                    if self.errors or self.closed:
                        return
                    try:
                        require(cpu is self.native.cpu and pc == wanted and size == 4, 'Exact ARM entry required')
                        require(self.pending_call is not None, 'Timer entry outside forwarded driver call')
                        r0 = cpu.reg_read(self.abi['r0'])
                        require(type(r0) is int and 0 <= r0 < 2 ** 32, 'Native r0 required')
                        action = ('resume' if r0 == 0 else 'pause') if entry == 'GameFrame_TimerPause' else entry
                        self._record('entry', entry, action=action, r0_u32=r0,
                                     return_to_u32=cpu.reg_read(self.abi['lr']), entry_pc_u32=pc)
                        self.last_entry_for_call = {'entry_sequence': len(self.rows) - 1, 'name': entry}
                    except Exception as error:
                        self._fail(error)
                self.handles.append(native.cpu.hook_add(abi['code'], hook, begin=address, end=address))
            # Same reviewed cache invalidation as native.watch; no guest bytes change.
            native.cpu.ctl_remove_cache(BASE, BASE + 0x100000)
            self._record('installed', None)
        except Exception:
            self.close()
            raise

    def _fail(self, error):
        if not self.errors:
            self.errors.append({'sequence': len(self.rows), 'error': type(error).__name__ + ': ' + str(error)[:1024]})

    def _record(self, kind, name, **extra):
        require(not self.closed and not self.errors, 'Invalid/closed timer observer')
        require(len(self.rows) < MAX_ROWS, 'Native timer observation row cap')
        native, driver = self.native, self.driver
        require(type(native.clock_ms) is int and 0 <= native.clock_ms < 2 ** 53, 'Safe existing native clock required')
        require(type(driver.frame) is int and driver.frame >= 0 and type(driver.phase) is str and len(driver.phase) <= 256,
                'Bounded existing driver frame/phase required')
        witness = ({'entry_sequence': len(self.rows), 'name': name} if kind == 'entry'
                   else self.last_entry_for_call if kind in ('outer-return', 'outer-error') else None)
        row = {'sequence': len(self.rows), 'kind': kind, 'name': name,
               'clock_ms': native.clock_ms, 'frame': driver.frame, 'phase': driver.phase,
               'driver_call_index': self.pending_call, 'gas_code_witness': witness,
               'context': decode_context(bytes(native.cpu.mem_read(self.context_address, CONTEXT_BYTES)),
                                         gas_witness=witness is not None), **extra}
        size = len(canonical(row)) + 1
        require(self.row_bytes + size <= MAX_BYTES, 'Native timer observation byte cap')
        self.rows.append(row)
        self.row_bytes += size

    def forward(self, original, name, *args):
        """One unmodified outer call, including the exact original exception object."""
        require(not self.closed, 'Closed timer observer cannot forward another call')
        require(self.pending_call is None, 'Recursive driver forwarding is unsupported')
        self.pending_call = len(self.native.calls)
        self.last_entry_for_call = None
        try:
            result = original(name, *args)
        except BaseException:
            self._observe_outer(name, False)
            raise
        else:
            self._observe_outer(name, True)
            return result
        finally:
            self.pending_call = None
            self.last_entry_for_call = None

    def _observe_outer(self, name, returned):
        if not self.errors and not self.closed:
            try:
                self._record('outer-return' if returned else 'outer-error', name)
            except Exception as error:
                self._fail(error)

    def close(self):
        if self.closed:
            return
        for handle in self.handles:
            try:
                self.native.cpu.hook_del(handle)
            except Exception as error:
                self._fail(error)
        self.closed = True

    def evidence(self):
        # One-shot ownership transfer avoids cloning hundreds of thousands of
        # nested rows. No observer retains the transferred array afterward.
        require(self.closed and not self.exported, 'Closed observer may export evidence exactly once')
        rows, self.rows, self.exported = self.rows, [], True
        return {'schema': SCHEMA, 'valid': not self.errors, 'closed': True,
                'errors': [dict(row) for row in self.errors], 'row_count': len(rows),
                'serialized_row_bytes': self.row_bytes, 'plan': plan(), 'rows': rows}


def make_observed_driver_class(base_driver, abi):
    """Explicit subclass factory; does not mutate base class/module/instance methods."""
    class ObservedDriver(base_driver):
        def __init__(self, native, *args, **kwargs):
            super().__init__(native, *args, **kwargs)
            self.timer_observer = NativeTimerObserver(native, self, abi)

        def call(self, name, *args):
            return self.timer_observer.forward(super().call, name, *args)
    return ObservedDriver


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plan', action='store_true', required=True)
    parser.parse_args()
    print(json.dumps(plan(), sort_keys=True))
