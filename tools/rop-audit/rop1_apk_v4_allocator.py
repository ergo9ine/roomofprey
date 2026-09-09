"""Pure metadata allocator for the explicit APK v4 first-fit host profile.

The pinned bridge uses eight-byte alignment, ordered first-fit, splitting and
adjacent-block coalescing. It preserves reused malloc bytes; this module never
reads, writes, zeroes or poisons a buffer. The caller must zero calloc's requested
extent and separately implement the APK's fixed 64MiB JNI memory service.

Evidence retains the first N immutable receipts plus a commitment to EVERY event;
it is not a claim that truncated receipt history contains the complete stream.
Allocation lifetimes are distinct from raw pointers. After pointer reuse, an old
pointer cannot be distinguished from the new lifetime by its numeric value alone.
"""
from bisect import bisect_left
from dataclasses import dataclass
import hashlib
import json
from types import MappingProxyType


PROFILE = 'apk-v4-first-fit-8'
ARENA_BYTES = 0x1000000
MAX_REQUEST = ARENA_BYTES - 7
ALIGNMENT = 8
LIFETIME_STREAM = 'rop1-apk-v4-allocator-lifetime-v1'


class AllocationTooLarge(MemoryError):
    """APK allocate(size > 0x00fffff9) failure/halt, not a success or reuse."""


class HeapExhausted(MemoryError):
    """APK allocate(no sufficiently large free interval) failure/halt."""


@dataclass(frozen=True, slots=True)
class Allocation:
    base: int
    requested_size: int
    extent: int
    lifetime_id: int
    owner: str


@dataclass(frozen=True, slots=True)
class AllocatorReceipt:
    sequence: int
    operation: str
    address: int | None
    requested_size: int | None
    extent: int | None
    lifetime_id: int | None
    owner: str
    allocation_owner: str | None
    result: str
    reason: str | None

    def stream_fields(self):
        # Fixed ordered fields: no per-event history sort, no pointer omission.
        return [LIFETIME_STREAM, self.sequence, self.operation, self.address,
                self.requested_size, self.extent, self.lifetime_id, self.owner,
                self.allocation_owner, self.result, self.reason]


class ApkV4FirstFitAllocator:
    """Address-ordered first-fit metadata, default exact 16MiB APK arena.

    Smaller arenas are allowed for isolated unit controls; production integration
    must explicitly admit the exact APK capacity. Capacity is never above 16MiB.
    All public live/history views are read-only. Event hot paths update local
    free-list neighbors and counters only; full partition walks are explicit.
    """

    def __init__(self, base, capacity=ARENA_BYTES, *, receipt_limit=2048):
        if (type(base) is not int or base <= 0 or base % ALIGNMENT or
                type(capacity) is not int or not ALIGNMENT <= capacity <= ARENA_BYTES or
                capacity % ALIGNMENT or base + capacity > 0x100000000):
            raise ValueError('APK allocator requires aligned nonzero ARM32 base and arena in 8..16MiB')
        if type(receipt_limit) is not int or not 0 <= receipt_limit <= 10000:
            raise ValueError('Allocator receipt limit must be in 0..10000')
        self.base, self.capacity = base, capacity
        self.receipt_limit = receipt_limit
        self._free_bases = [base]
        self._free_sizes = {base: capacity}
        self._live = {}
        self._requested_sizes = {}
        self._live_view = MappingProxyType(self._live)
        self._requested_view = MappingProxyType(self._requested_sizes)
        # Last assigned lifetime per raw base is history, never live authority.
        self._last_lifetime_by_base = {}
        self._history_view = MappingProxyType(self._last_lifetime_by_base)
        self._receipts = []
        self._digest = hashlib.sha256()
        self._event_count = self._allocation_count = self._free_count = 0
        self._invalid_free_count = self._null_free_count = 0
        self._failed_allocation_count = self._reused_allocation_count = 0
        self._reused_bytes = self._used = self._peak = 0
        self._high_end = base

    @staticmethod
    def _owner(owner):
        if not isinstance(owner, str) or not owner or len(owner.encode('utf8')) > 128:
            raise ValueError('Allocator owner must be nonempty UTF8 text up to 128 bytes')
        return owner

    def _record(self, operation, address, requested, extent, lifetime, owner,
                allocation_owner, result, reason=None):
        self._event_count += 1
        receipt = AllocatorReceipt(self._event_count, operation, address,
                                   requested, extent, lifetime, owner,
                                   allocation_owner, result, reason)
        body = json.dumps(receipt.stream_fields(), ensure_ascii=False,
                          separators=(',', ':')).encode('utf8') + b'\n'
        self._digest.update(body)
        if len(self._receipts) < self.receipt_limit:
            self._receipts.append(receipt)

    @property
    def requested_sizes(self):
        """Stable read-only live mapping (raw base -> requested byte count)."""
        return self._requested_view

    @property
    def live_allocations(self):
        return self._live_view

    @property
    def last_lifetime_by_base(self):
        """Separate historical summary; not a complete event/allocation log."""
        return self._history_view

    @property
    def receipts(self):
        return tuple(self._receipts)

    def live_allocation(self, address):
        return self._live.get(address)

    def allocate(self, size, *, owner='guest:malloc'):
        owner = self._owner(owner)
        if type(size) is not int or not 0 <= size <= 0xffffffff:
            raise ValueError('Allocation request must be an unsigned ARM32 size')
        if size > MAX_REQUEST:
            self._failed_allocation_count += 1
            self._record('allocate', None, size, None, None, owner, None,
                         'failed', 'request-too-large')
            raise AllocationTooLarge('Guest heap allocation is too large: %d' % size)
        extent = max(ALIGNMENT, (size + ALIGNMENT - 1) & ~(ALIGNMENT - 1))
        for index, address in enumerate(self._free_bases):
            available = self._free_sizes[address]
            if available >= extent:
                break
        else:
            self._failed_allocation_count += 1
            self._record('allocate', None, size, extent, None, owner, None,
                         'failed', 'no-fitting-free-block')
            raise HeapExhausted('Guest heap exhausted (requested=%d, used=%d, peak=%d)' %
                                (extent, self._used, self._peak))
        assert address not in self._live
        del self._free_sizes[address]
        remainder = available - extent
        if remainder:
            self._free_bases[index] = address + extent
            self._free_sizes[address + extent] = remainder
        else:
            self._free_bases.pop(index)
        self._allocation_count += 1
        allocation = Allocation(address, size, extent, self._allocation_count, owner)
        self._live[address] = allocation
        self._requested_sizes[address] = size
        self._last_lifetime_by_base[address] = allocation.lifetime_id
        self._used += extent
        self._peak = max(self._peak, self._used)
        reused = min(extent, max(0, self._high_end - address))
        self._reused_bytes += reused
        self._reused_allocation_count += bool(reused)
        self._high_end = max(self._high_end, address + extent)
        self._record('allocate', address, size, extent, allocation.lifetime_id,
                     owner, owner, 'allocated')
        return address

    def deallocate(self, address, *, owner='guest:free'):
        owner = self._owner(owner)
        if type(address) is not int or not 0 <= address <= 0xffffffff:
            raise ValueError('Free address must be an unsigned ARM32 pointer')
        if address == 0:
            self._null_free_count += 1
            self._record('free', address, None, None, None, owner, None, 'noop', 'null')
            return
        allocation = self._live.pop(address, None)
        if allocation is None:
            self._invalid_free_count += 1
            lifetime = self._last_lifetime_by_base.get(address)
            self._record('free', address, None, None, lifetime, owner, None, 'noop',
                         'already-freed-base' if lifetime is not None else 'not-live-base')
            return
        del self._requested_sizes[address]
        self._used -= allocation.extent
        self._free_count += 1
        free_base, free_size = address, allocation.extent
        index = bisect_left(self._free_bases, address)
        if index:
            previous = self._free_bases[index - 1]
            if previous + self._free_sizes[previous] == free_base:
                free_base = previous
                free_size += self._free_sizes.pop(previous)
                self._free_bases.pop(index - 1)
                index -= 1
        if index < len(self._free_bases):
            following = self._free_bases[index]
            if free_base + free_size == following:
                free_size += self._free_sizes.pop(following)
                self._free_bases.pop(index)
        assert free_base not in self._free_sizes
        self._free_bases.insert(index, free_base)
        self._free_sizes[free_base] = free_size
        self._record('free', address, allocation.requested_size, allocation.extent,
                     allocation.lifetime_id, owner, allocation.owner, 'freed')

    def heap_evidence(self):
        """Small current summary: never copies/sorts complete event history."""
        return {'allocator': PROFILE, 'base': self.base, 'limit_bytes': self.capacity,
                'configured_arena_bytes': self.capacity, 'profile_arena_bytes': ARENA_BYTES,
                'configured_capacity_matches_profile': self.capacity == ARENA_BYTES,
                'alignment_bytes': ALIGNMENT, 'max_request_bytes': MAX_REQUEST,
                'used_bytes': self._used, 'free_bytes': self.capacity - self._used,
                'largest_free_bytes': max(self._free_sizes.values(), default=0),
                'free_block_count': len(self._free_bases), 'peak_used_bytes': self._peak,
                'peak_address_extent_bytes': self._high_end - self.base,
                'allocation_count': self._allocation_count,
                'live_allocation_count': len(self._live), 'free_count': self._free_count,
                'null_free_count': self._null_free_count, 'invalid_free_count': self._invalid_free_count,
                'failed_allocation_count': self._failed_allocation_count,
                'reused_allocation_count': self._reused_allocation_count,
                'reused_bytes': self._reused_bytes, 'event_count': self._event_count,
                'lifetime_digest_schema': LIFETIME_STREAM,
                'lifetime_sha256': self._digest.hexdigest(),
                'receipt_count': len(self._receipts), 'receipt_limit': self.receipt_limit,
                'receipt_policy': 'first-N; all-events-counted-and-sha256'}

    def verify_invariants(self):
        """Explicit expensive complete partition check, also active under -O."""
        def require(condition, message):
            if not condition:
                raise AssertionError(message)

        require(self._free_bases == sorted(self._free_sizes), 'Free index/key mismatch')
        require(set(self._live) == set(self._requested_sizes), 'Live/requested key mismatch')
        require(self._allocation_count - self._free_count == len(self._live), 'Live lifetime count mismatch')
        require(self._event_count == self._allocation_count + self._failed_allocation_count +
                self._free_count + self._null_free_count + self._invalid_free_count,
                'Allocation/free event accounting mismatch')
        require(len(self._receipts) == min(self._event_count, self.receipt_limit), 'Receipt bound mismatch')
        parts = []
        live_bytes = 0
        for address, a in self._live.items():
            require(a.base == address and address % ALIGNMENT == 0, 'Live base/alignment mismatch')
            require(0 <= a.requested_size <= MAX_REQUEST, 'Live requested size out of range')
            require(a.extent == max(ALIGNMENT, (a.requested_size + 7) & ~7), 'Live extent mismatch')
            require(self._requested_sizes[address] == a.requested_size, 'Live requested size mismatch')
            require(self._last_lifetime_by_base[address] == a.lifetime_id, 'Live/history lifetime mismatch')
            require(1 <= a.lifetime_id <= self._allocation_count, 'Live lifetime out of range')
            live_bytes += a.extent
            parts.append((address, a.extent, 'live', a.lifetime_id))
        for address in self._free_bases:
            extent = self._free_sizes[address]
            require(address % ALIGNMENT == 0 and extent > 0 and extent % ALIGNMENT == 0,
                    'Free alignment/extent mismatch')
            parts.append((address, extent, 'free', None))
        parts.sort()
        cursor, previous_kind = self.base, None
        for address, extent, kind, lifetime in parts:
            require(address == cursor, 'Live/free overlap or coverage gap')
            require(not (kind == previous_kind == 'free'), 'Uncoalesced adjacent free blocks')
            cursor += extent
            previous_kind = kind
        require(cursor == self.base + self.capacity, 'Incomplete arena coverage')
        require(live_bytes == self._used, 'Live extent sum/used mismatch')
        require(0 <= self._used <= self._peak <= self.capacity, 'Used/peak out of range')
        require(self.base <= self._high_end <= self.base + self.capacity, 'Historical extent out of range')
        body = json.dumps(parts, separators=(',', ':')).encode('ascii')
        return {'status': 'PASS', 'covered_bytes': cursor - self.base,
                'live_blocks': len(self._live), 'free_blocks': len(self._free_bases),
                'partition_sha256': hashlib.sha256(body).hexdigest()}
