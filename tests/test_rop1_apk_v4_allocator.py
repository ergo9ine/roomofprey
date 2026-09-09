"""Pure allocator controls with independent bitmap reference; zero guest runs."""
from dataclasses import FrozenInstanceError
import hashlib
import importlib.util
import json
from pathlib import Path
import random
import sys
import unittest

PATH = Path(__file__).resolve().parents[1] / 'tools' / 'rop-audit' / 'rop1_apk_v4_allocator.py'
spec = importlib.util.spec_from_file_location('rop1_apk_v4_allocator', PATH)
mod = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = mod
spec.loader.exec_module(mod)
Heap = mod.ApkV4FirstFitAllocator
BASE = 0x30000000


class BitmapReference:
    """Independent cell occupancy, not a free-list/split/coalesce translation."""
    def __init__(self, capacity):
        self.cells = [None] * (capacity // 8)
        self.live = {}
        self.next_lifetime = 0

    def allocate(self, requested, owner):
        needed = max(1, (requested + 7) // 8)
        for start in range(len(self.cells) - needed + 1):
            if all(c is None for c in self.cells[start:start + needed]):
                self.next_lifetime += 1
                address = BASE + start * 8
                for i in range(start, start + needed):
                    self.cells[i] = self.next_lifetime
                self.live[address] = (requested, needed * 8, self.next_lifetime, owner)
                return address
        raise MemoryError

    def free(self, address):
        item = self.live.pop(address, None)
        if item is not None:
            start = (address - BASE) // 8
            self.cells[start:start + item[1] // 8] = [None] * (item[1] // 8)


class AllocatorTests(unittest.TestCase):
    def test_exact_profile_constants_and_default_capacity(self):
        self.assertEqual(mod.PROFILE, 'apk-v4-first-fit-8')
        self.assertEqual(mod.MAX_REQUEST, 0x00fffff9)
        heap = Heap(BASE)
        self.assertEqual(heap.heap_evidence()['limit_bytes'], 0x1000000)
        self.assertTrue(heap.heap_evidence()['configured_capacity_matches_profile'])
        self.assertFalse(Heap(BASE, 32).heap_evidence()['configured_capacity_matches_profile'])
        self.assertEqual(Heap(BASE, 32).heap_evidence()['profile_arena_bytes'], 0x1000000)
        self.assertEqual(heap.verify_invariants()['covered_bytes'], 0x1000000)

    def test_constructor_and_owner_validation(self):
        for base, cap in [(0, 32), (BASE + 1, 32), (BASE, 7), (BASE, 9),
                          (BASE, 0x1000008), (0xfffffff8, 16), (True, 32)]:
            with self.subTest(base=base, cap=cap), self.assertRaises(ValueError):
                Heap(base, cap)
        for limit in [-1, 10001, True, 1.5]:
            with self.assertRaises(ValueError): Heap(BASE, 32, receipt_limit=limit)
        heap = Heap(BASE, 32)
        for owner in ['', None, 'x' * 129, '\U0001f600' * 33]:
            with self.assertRaises(ValueError): heap.allocate(1, owner=owner)
        for bad in [-1, True, None, 1.1, 0x100000000]:
            with self.assertRaises(ValueError): heap.allocate(bad)
            with self.assertRaises(ValueError): heap.deallocate(bad)
        self.assertEqual(heap.heap_evidence()['event_count'], 0)

    def test_zero_minimum_and_eight_byte_alignment(self):
        heap = Heap(BASE, 64)
        addresses = [heap.allocate(size) for size in [0, 1, 8, 9, 15]]
        self.assertEqual(addresses, [BASE, BASE + 8, BASE + 16, BASE + 24, BASE + 40])
        self.assertEqual([heap.live_allocation(p).extent for p in addresses], [8, 8, 8, 16, 16])
        self.assertEqual(heap.requested_sizes[BASE], 0)
        self.assertEqual(heap.heap_evidence()['used_bytes'], 56)
        heap.verify_invariants()

    def test_maximum_request_consumes_exact_arena_and_larger_halts(self):
        heap = Heap(BASE)
        p = heap.allocate(mod.MAX_REQUEST)
        self.assertEqual(heap.live_allocation(p).extent, 0x1000000)
        self.assertEqual(heap.heap_evidence()['free_bytes'], 0)
        with self.assertRaises(mod.HeapExhausted): heap.allocate(0)
        heap.deallocate(p)
        for size in [0x00fffffa, 0x1000000, 0xffffffff]:
            with self.assertRaises(mod.AllocationTooLarge): heap.allocate(size)
        self.assertEqual(heap.heap_evidence()['free_bytes'], 0x1000000)
        self.assertEqual(heap.heap_evidence()['failed_allocation_count'], 4)
        heap.verify_invariants()

    def test_exact_fit_and_first_fit_skips_small_lower_hole(self):
        heap = Heap(BASE, 64)
        a, b, c, d = [heap.allocate(n) for n in [8, 16, 8, 32]]
        heap.deallocate(a); heap.deallocate(d)
        self.assertEqual(heap.allocate(16), d)
        self.assertEqual(heap.allocate(8), a)
        heap.verify_invariants()

    def test_address_order_not_release_order(self):
        heap = Heap(BASE, 48)
        a, b, c, d, e, f = [heap.allocate(8) for _ in range(6)]
        heap.deallocate(e); heap.deallocate(a); heap.deallocate(c)
        self.assertEqual([heap.allocate(8) for _ in range(3)], [a, c, e])
        heap.verify_invariants()

    def test_split_remainder_then_both_sided_coalesce(self):
        heap = Heap(BASE, 64)
        a, b, c, d = [heap.allocate(16) for _ in range(4)]
        heap.deallocate(a); heap.deallocate(c)
        heap.deallocate(b)
        self.assertEqual(heap.heap_evidence()['largest_free_bytes'], 48)
        x = heap.allocate(9)
        self.assertEqual(x, a)
        self.assertEqual(heap.heap_evidence()['largest_free_bytes'], 32)
        heap.deallocate(d); heap.deallocate(x)
        self.assertEqual(heap.heap_evidence()['largest_free_bytes'], 64)
        self.assertEqual(heap.heap_evidence()['free_block_count'], 1)
        heap.verify_invariants()

    def test_left_right_and_both_coalesce_independent_controls(self):
        for order in [(0, 1, 2), (2, 1, 0), (0, 2, 1), (1, 0, 2)]:
            heap = Heap(BASE, 24)
            addresses = [heap.allocate(8) for _ in range(3)]
            for i in order:
                heap.deallocate(addresses[i]); heap.verify_invariants()
            self.assertEqual(heap.heap_evidence()['free_block_count'], 1)
            self.assertEqual(heap.heap_evidence()['largest_free_bytes'], 24)

    def test_fragmentation_failure_despite_sufficient_total_free(self):
        heap = Heap(BASE, 64)
        addresses = [heap.allocate(8) for _ in range(8)]
        for p in addresses[::2]: heap.deallocate(p)
        self.assertEqual(heap.heap_evidence()['free_bytes'], 32)
        self.assertEqual(heap.heap_evidence()['largest_free_bytes'], 8)
        with self.assertRaises(mod.HeapExhausted): heap.allocate(9)
        self.assertEqual(heap.heap_evidence()['used_bytes'], 32)
        heap.verify_invariants()

    def test_live_views_lifetimes_and_history_are_separate(self):
        heap = Heap(BASE, 32)
        requested = heap.requested_sizes
        p = heap.allocate(9, owner='host:screen')
        old = heap.live_allocation(p)
        self.assertEqual((old.base, old.requested_size, old.extent, old.lifetime_id, old.owner),
                         (p, 9, 16, 1, 'host:screen'))
        with self.assertRaises(FrozenInstanceError): old.owner = 'changed'
        with self.assertRaises(TypeError): requested[p] = 42
        with self.assertRaises(TypeError): heap.live_allocations[p] = old
        with self.assertRaises(TypeError): heap.last_lifetime_by_base[p] = 42
        heap.deallocate(p)
        self.assertNotIn(p, requested)
        self.assertIsNone(heap.live_allocation(p))
        self.assertEqual(heap.last_lifetime_by_base[p], 1)
        self.assertEqual(heap.allocate(0, owner='guest:malloc'), p)
        self.assertEqual(requested[p], 0)
        self.assertEqual(heap.live_allocation(p).lifetime_id, 2)
        self.assertEqual(old.lifetime_id, 1)
        self.assertEqual(heap.heap_evidence()['allocation_count'], 2)
        self.assertEqual(heap.heap_evidence()['live_allocation_count'], 1)
        heap.verify_invariants()

    def test_null_invalid_interior_and_double_free_noop_with_receipts(self):
        heap = Heap(BASE, 32)
        p = heap.allocate(16)
        heap.deallocate(0); heap.deallocate(p + 8); heap.deallocate(BASE + 0x1000)
        self.assertEqual(heap.heap_evidence()['used_bytes'], 16)
        heap.deallocate(p); heap.deallocate(p)
        self.assertEqual(heap.heap_evidence()['used_bytes'], 0)
        self.assertEqual(heap.heap_evidence()['null_free_count'], 1)
        self.assertEqual(heap.heap_evidence()['invalid_free_count'], 3)
        self.assertEqual(heap.receipts[-1].reason, 'already-freed-base')
        self.assertEqual(heap.receipts[-1].lifetime_id, 1)
        self.assertEqual(heap.receipts[2].reason, 'not-live-base')
        heap.verify_invariants()

    def test_stale_reused_numeric_pointer_not_claimed_detectable(self):
        heap = Heap(BASE, 16)
        old = heap.allocate(8); heap.deallocate(old)
        new = heap.allocate(8)
        self.assertEqual(old, new)
        heap.deallocate(old)  # Raw value is the current live base; no false UAF claim.
        self.assertEqual(heap.receipts[-1].result, 'freed')
        self.assertEqual(heap.receipts[-1].lifetime_id, 2)
        self.assertEqual(heap.heap_evidence()['invalid_free_count'], 0)

    def test_reused_malloc_bytes_preserved_by_metadata_only_allocator(self):
        memory = bytearray(b'Z' * 32)
        heap = Heap(BASE, len(memory))
        p = heap.allocate(9)
        memory[p - BASE:p - BASE + 9] = b'old-bytes'
        before = bytes(memory)
        heap.deallocate(p)
        self.assertEqual(heap.allocate(9), p)
        self.assertEqual(bytes(memory), before)
        self.assertEqual(heap.heap_evidence()['reused_bytes'], 16)
        self.assertEqual(heap.heap_evidence()['reused_allocation_count'], 1)

    def test_calloc_caller_zeroes_requested_bytes_not_padding(self):
        memory = bytearray(b'Z' * 32)
        heap = Heap(BASE, len(memory))
        p = heap.allocate(9)
        heap.deallocate(p)
        q = heap.allocate(9, owner='guest:calloc')
        self.assertEqual(q, p)
        self.assertEqual(memory[:16], b'Z' * 16)
        memory[q - BASE:q - BASE + 9] = b'\0' * 9  # Integration's sole responsibility.
        self.assertEqual(memory[:16], b'\0' * 9 + b'Z' * 7)

    def test_receipts_bounded_but_digest_commits_every_ordered_event(self):
        heaps = [Heap(BASE, 32, receipt_limit=k) for k in [0, 1, 2, 10000]]
        for heap in heaps:
            p = heap.allocate(0, owner='test:α')
            heap.deallocate(p, owner='test:free')
            heap.deallocate(p, owner='test:invalid')
        self.assertEqual([len(h.receipts) for h in heaps], [0, 1, 2, 3])
        self.assertEqual(len({h.heap_evidence()['lifetime_sha256'] for h in heaps}), 1)
        fields = [
            [mod.LIFETIME_STREAM, 1, 'allocate', BASE, 0, 8, 1, 'test:α', 'test:α', 'allocated', None],
            [mod.LIFETIME_STREAM, 2, 'free', BASE, 0, 8, 1, 'test:free', 'test:α', 'freed', None],
            [mod.LIFETIME_STREAM, 3, 'free', BASE, None, None, 1, 'test:invalid', None, 'noop', 'already-freed-base'],
        ]
        digest = hashlib.sha256(b''.join(json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode('utf8') + b'\n' for f in fields)).hexdigest()
        self.assertEqual(heaps[0].heap_evidence()['lifetime_sha256'], digest)
        with self.assertRaises(FrozenInstanceError): heaps[-1].receipts[0].result = 'changed'
        self.assertEqual(heaps[0].heap_evidence()['event_count'], 3)
        self.assertNotIn('receipts', heaps[-1].heap_evidence())  # No huge repeated checkpoint copies.

    def test_explicit_full_coverage_detects_overlap_gap_and_uncoalesced_free(self):
        heap = Heap(BASE, 32)
        p = heap.allocate(8)
        heap._free_bases[0] += 8
        old = heap._free_sizes.pop(BASE + 8)
        heap._free_sizes[BASE + 16] = old
        with self.assertRaisesRegex(AssertionError, 'coverage gap'): heap.verify_invariants()
        heap = Heap(BASE, 32)
        heap._free_bases = [BASE, BASE + 8]
        heap._free_sizes = {BASE: 8, BASE + 8: 24}
        with self.assertRaisesRegex(AssertionError, 'Uncoalesced'): heap.verify_invariants()

    def test_full_invariant_walk_not_called_in_allocate_free_hot_path(self):
        heap = Heap(BASE, 32)
        heap.verify_invariants = lambda: self.fail('Unexpected full partition walk')
        for _ in range(100):
            p = heap.allocate(8); heap.deallocate(p); heap.heap_evidence()

    def test_explicit_evidence_checks_event_and_lifetime_accounting(self):
        heap = Heap(BASE, 32)
        heap.allocate(8)
        heap._free_count += 1
        with self.assertRaisesRegex(AssertionError, 'lifetime count'): heap.verify_invariants()
        heap._free_count -= 1
        heap._event_count += 1
        with self.assertRaisesRegex(AssertionError, 'event accounting'): heap.verify_invariants()

    def test_randomized_independent_bitmap_reference_5000_events(self):
        rng = random.Random(0xA32A64)
        heap, ref = Heap(BASE, 256, receipt_limit=11), BitmapReference(256)
        for step in range(5000):
            if rng.random() < 0.63:
                size, owner = rng.randrange(73), 'test:%d' % (step % 7)
                try:
                    expected = ref.allocate(size, owner)
                except MemoryError:
                    with self.assertRaises(mod.HeapExhausted): heap.allocate(size, owner=owner)
                else:
                    self.assertEqual(heap.allocate(size, owner=owner), expected)
            else:
                candidates = list(ref.live) + [0, BASE + 1, BASE + 0x1000]
                address = rng.choice(candidates)
                ref.free(address); heap.deallocate(address)
            self.assertEqual(dict(heap.requested_sizes), {p: a[0] for p, a in ref.live.items()})
            self.assertEqual({p: (a.requested_size, a.extent, a.lifetime_id, a.owner) for p, a in heap.live_allocations.items()}, ref.live)
            self.assertEqual(heap.heap_evidence()['used_bytes'], 8 * sum(c is not None for c in ref.cells))
            heap.verify_invariants()
        self.assertEqual(heap.heap_evidence()['event_count'], 5000)
        self.assertEqual(len(heap.receipts), 11)


if __name__ == '__main__':
    unittest.main()
