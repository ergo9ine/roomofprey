// M5a platform classic deep-core tests: pure black-box verification of
// int-math, async-guard, ClassicFb565/presenter helpers,
// ClassicSurfaceRenderer (asset-store-less mode, coalesced presents,
// named snapshots), and ClassicHostKernel.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  i32,
  u32,
  s16,
  u16,
  s8,
  u8,
  clamp,
  clamp01,
  clampInt,
} from '../../../src/platform/primitives/int-math.js';
import {
  createLatestGate,
  createSerialQueue,
  runDetached,
  createAbortScope,
} from '../../../src/platform/primitives/async-guard.js';
import {
  ClassicFb565,
  ClassicSurfaceRenderer,
  ClassicHostKernel,
  createClassicPresentHookedNearest,
  createClassicLatchedFbPresenter,
} from '../../../src/platform/classic/index.js';

test('int-math narrowing helpers preserve exact two-complement and masking semantics', () => {
  assert.equal(i32(0xffffffff), -1);
  assert.equal(i32(0x80000000), -2147483648);
  assert.equal(u32(-1), 0xffffffff);
  assert.equal(u32(0x123456789), 0x23456789);
  assert.equal(s16(0x8000), -32768);
  assert.equal(s16(0x7fff), 32767);
  assert.equal(s16(0x1ffff), -1);
  assert.equal(u16(-1), 0xffff);
  assert.equal(u16(0x12345), 0x2345);
  assert.equal(s8(0x80), -128);
  assert.equal(s8(0x7f), 127);
  assert.equal(s8(0x1ff), -1);
  assert.equal(u8(-1), 0xff);
  assert.equal(u8(0x123), 0x23);
});

test('int-math clamp helpers handle bounds, non-finite inputs, and truncation', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(25, 0, 10), 10);
  assert.equal(Number.isNaN(clamp(Number.NaN, 0, 10)), true);

  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(0.4), 0.4);
  assert.equal(clamp01(2), 1);
  assert.equal(clamp01(Number.NaN), 0);
  assert.equal(clamp01(Number.POSITIVE_INFINITY), 0);

  assert.equal(clampInt('3.9', 0, 10), 3);
  assert.equal(clampInt('-2.8', -1, 10), -1);
  assert.equal(clampInt('not-a-number', -5, 5), 0);
  assert.equal(clampInt(undefined, 1, 5), 1);
  assert.equal(clampInt(99.7, 0, 10), 10);
});

test('createLatestGate issues monotonic tokens and invalidates prior ones', () => {
  const gate = createLatestGate();
  assert.equal(gate.current, 0);
  assert.equal(gate.isCurrent(0), false);

  const t1 = gate.next();
  assert.equal(t1, 1);
  assert.equal(gate.isCurrent(t1), true);
  assert.equal(gate.current, 1);

  const t2 = gate.next();
  assert.equal(t2, 2);
  assert.equal(gate.isCurrent(t1), false);
  assert.equal(gate.isCurrent(t2), true);
  assert.equal(gate.isCurrent(2.5), false);

  gate.invalidate();
  assert.equal(gate.current, 0);
  assert.equal(gate.isCurrent(t2), false);

  const t3 = gate.next();
  assert.equal(t3, 3);
  assert.equal(gate.isCurrent(t3), true);
});

test('createSerialQueue executes tasks strictly in order even across rejections', async () => {
  const queue = createSerialQueue();
  const order = [];
  let releaseFirst;
  const firstHold = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const p1 = queue.enqueue(async () => {
    order.push('start-1');
    await firstHold;
    order.push('end-1');
    return 'one';
  });
  const p2 = queue.enqueue(async () => {
    order.push('fail-2');
    throw new Error('boom');
  });
  const p3 = queue.enqueue(() => {
    order.push('run-3');
    return 'three';
  });

  assert.equal(queue.size, 3);
  releaseFirst();
  assert.equal(await p1, 'one');
  await assert.rejects(p2, /boom/);
  assert.equal(await p3, 'three');
  assert.equal(queue.size, 0);
  assert.deepEqual(order, ['start-1', 'end-1', 'fail-2', 'run-3']);
});

test('runDetached resolves after success, error, or throwing onError', async () => {
  let seen = null;
  await runDetached(() => 'ok', (err) => {
    seen = err;
  });
  assert.equal(seen, null);

  await runDetached(async () => {
    throw new Error('detached-fail');
  }, (err) => {
    seen = err;
  });
  assert.match(String(seen?.message), /detached-fail/);

  await runDetached(() => {
    throw new Error('ignored');
  }, () => {
    throw new Error('handler-throws');
  });
});

test('createAbortScope links native and custom parent signals and disposes idempotently', () => {
  const parent = new AbortController();
  const child = createAbortScope(parent.signal);
  assert.equal(child.isAborted, false);
  parent.abort('parent-stop');
  assert.equal(child.isAborted, true);
  assert.equal(child.signal.reason, 'parent-stop');
  child.dispose();
  child.dispose();

  const already = new AbortController();
  already.abort('early');
  const fromAlready = createAbortScope(already.signal);
  assert.equal(fromAlready.isAborted, true);

  const listeners = new Map();
  let removed = 0;
  const fakeParent = {
    aborted: false,
    reason: undefined,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) {
        listeners.delete(type);
        removed += 1;
      }
    },
  };
  const customScope = createAbortScope(/** @type {AbortSignal} */ (/** @type {unknown} */ (fakeParent)));
  assert.equal(customScope.isAborted, false);
  customScope.dispose();
  assert.equal(customScope.isAborted, true);
  assert.equal(removed, 1);
  customScope.dispose();
  assert.equal(removed, 1);
});

test('ClassicFb565 clone preserves words/clip/stack and invokes onMutate', () => {
  let mutations = 0;
  const fb = new ClassicFb565(16, 16, { onMutate: () => { mutations += 1; } });
  fb.fillRect565(1, 2, 3, 2, 0xf800);
  assert.ok(mutations >= 1);

  fb.saveClip();
  fb.setClip(2, 2, 8, 8);
  const copy = fb.clone();
  assert.ok(copy instanceof ClassicFb565);
  assert.notEqual(copy.words, fb.words);
  assert.deepEqual(copy.words, fb.words);
  assert.deepEqual(copy.clip, { x: 2, y: 2, w: 8, h: 8 });
  copy.words[0] = 0x1234;
  assert.notEqual(fb.words[0], 0x1234);

  copy.restoreClip();
  assert.deepEqual(copy.clip, { x: 0, y: 0, w: 16, h: 16 });
});

test('createClassicPresentHookedNearest honours hookProp and null layouts', () => {
  const factory = createClassicPresentHookedNearest('__ropTestHooked');
  assert.equal(factory({}), null);

  let presents = 0;
  let disposed = 0;
  const nearest = factory({
    present() { presents += 1; },
    presenter: { dispose() { disposed += 1; } },
  });
  nearest.present({ getContext: () => ({}) });
  assert.equal(presents, 1);
  nearest.present({ getContext: () => ({ __ropTestHooked: true }) });
  assert.equal(presents, 1);
  nearest.dispose();
  assert.equal(disposed, 1);
});

test('createClassicLatchedFbPresenter returns null when canvas cannot yield a presenter', () => {
  assert.equal(createClassicLatchedFbPresenter(null), null);
});

test('ClassicSurfaceRenderer supports useAssetStore: false, named snapshots, coalescing, and idempotent dispose', async () => {
  const canvas = { width: 16, height: 16 };
  let presents = 0;
  let disposals = 0;
  const renderer = new ClassicSurfaceRenderer(canvas, {
    width: 16,
    height: 16,
    useAssetStore: false,
    coalescePresents: true,
    useNamedSnapshots: true,
    createPresenter: () => ({
      presentFb() {
        presents += 1;
        return true;
      },
      dispose() {
        disposals += 1;
      },
    }),
  });

  assert.equal(renderer.assetStore, null);
  assert.equal(renderer.cache, null);
  await assert.rejects(renderer.loadImage('/missing.png', 'png'), /asset store unavailable/);

  // Named snapshots capture and restore framebuffer contents.
  renderer.fb.fillRect565(0, 0, 2, 2, 0x07e0);
  assert.equal(renderer.hasSnapshot('base'), false);
  const snap = renderer.captureSnapshot('base');
  assert.ok(snap);
  assert.equal(renderer.hasSnapshot('base'), true);
  renderer.fb.fillRect565(0, 0, 2, 2, 0xf800);
  assert.equal(renderer.fb.words[0], 0xf800);
  assert.equal(renderer.restoreSnapshot('base'), true);
  assert.equal(renderer.fb.words[0], 0x07e0);
  assert.equal(renderer.clearSnapshot('base'), true);
  assert.equal(renderer.restoreSnapshot('base'), false);
  renderer.captureSnapshot('extra');
  renderer.clearAllSnapshots();
  assert.equal(renderer.hasSnapshot('extra'), false);

  // Coalesced presents batch multiple mutations inside begin/endPresentBatch.
  await Promise.resolve();
  const baseline = presents;
  renderer.beginPresentBatch();
  renderer.fb.fillRect565(1, 1, 1, 1, 0x001f);
  renderer.fb.fillRect565(2, 2, 1, 1, 0x001f);
  await Promise.resolve();
  assert.equal(presents, baseline, 'present must remain deferred while batched');
  renderer.endPresentBatch();
  await Promise.resolve();
  assert.equal(presents, baseline + 1, 'batched mutations flush once');

  // Calling present() falls back to the reusable presenter and disposes cleanly.
  assert.equal(renderer.present(), true);
  assert.equal(presents, baseline + 2);
  renderer.dispose();
  assert.equal(disposals, 1);
  assert.equal(renderer.present(), false);
  renderer.dispose();
  assert.equal(disposals, 1);
});

test('ClassicHostKernel binds events with abort signal, exposes gate/queue, and disposes idempotently', async () => {
  const kernel = new ClassicHostKernel();
  assert.equal(kernel.disposed, false);
  assert.equal(kernel.signal.aborted, false);

  const target = new EventTarget();
  let calls = 0;
  const unsub = kernel.bindEvent(target, 'ping', () => { calls += 1; });
  target.dispatchEvent(new Event('ping'));
  assert.equal(calls, 1);

  const caller = new AbortController();
  let callerCalls = 0;
  kernel.bindEvent(target, 'pong', () => { callerCalls += 1; }, { signal: caller.signal });
  target.dispatchEvent(new Event('pong'));
  assert.equal(callerCalls, 1);
  caller.abort();
  target.dispatchEvent(new Event('pong'));
  assert.equal(callerCalls, 1);

  const token = kernel.latestGate.next();
  assert.equal(kernel.latestGate.isCurrent(token), true);
  assert.equal(await kernel.serialQueue.enqueue(() => 42), 42);

  unsub();
  target.dispatchEvent(new Event('ping'));
  assert.equal(calls, 1);

  let kernelBoundCalls = 0;
  kernel.bindEvent(target, 'baz', () => { kernelBoundCalls += 1; });
  kernel.dispose();
  assert.equal(kernel.disposed, true);
  assert.equal(kernel.signal.aborted, true);
  assert.equal(kernel.latestGate.isCurrent(token), false);
  target.dispatchEvent(new Event('baz'));
  assert.equal(kernelBoundCalls, 0);

  // Idempotent second dispose does not throw.
  kernel.dispose();
  assert.equal(kernel.disposed, true);
});
