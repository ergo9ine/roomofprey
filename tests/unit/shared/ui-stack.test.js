import assert from 'node:assert/strict';
import test from 'node:test';

import { createFormStack } from '../../../src/platform/ui-stack/form-stack.js';
import { createAsyncFormPrefetchGate } from '../../../src/platform/ui-stack/prefetch-gate.js';
import {
  advanceCursor,
  createTypographyLayout,
  paginateLines,
  totalLineHeight,
  utf8Step,
  wrapTextLines,
  wrapUtf8Bytes,
} from '../../../src/platform/ui-stack/text-layout.js';
import {
  advanceRoP5,
  lineHeightRoP5,
  utf8RoP5Step,
  wrapRoP5Bytes,
} from '../../../src/packs/rop5/render/text.js';
import {
  advanceRoP6,
  lineHeightRoP6,
  utf8RoP6Step,
  wrapRoP6Bytes,
} from '../../../src/packs/rop6/render/text.js';

function keysOf(entries) {
  return entries.map((entry) => entry.key);
}

function byteMeasureFrom(widths) {
  return (bytes, start, len) => {
    let total = 0;
    for (let index = 0; index < len; index += 1) total += widths[start + index] ?? 0;
    return total;
  };
}

test('form-stack: push copies input, applies defaults and freezes entries', () => {
  const stack = createFormStack();
  const payload = { value: 1 };
  const spec = { key: 'alpha', formId: 42, modal: true, blocksBack: true, focusTrap: true, payload };
  const before = { ...spec, payload: { ...payload } };
  const entry = stack.push(spec);

  assert.deepEqual(spec, before);
  assert.equal(entry.id, 1);
  assert.equal(entry.key, 'alpha');
  assert.equal(entry.formId, 42);
  assert.equal(entry.modal, true);
  assert.equal(entry.blocksBack, true);
  assert.equal(entry.focusTrap, true);
  assert.deepEqual(entry.payload, { value: 1 });
  assert.notEqual(entry.payload, payload);
  assert.ok(Object.isFrozen(entry));

  payload.value = 99;
  assert.equal(entry.payload.value, 1);

  const defaults = stack.push({ key: 'beta' });
  assert.deepEqual(
    {
      formId: defaults.formId,
      modal: defaults.modal,
      blocksBack: defaults.blocksBack,
      focusTrap: defaults.focusTrap,
      payload: defaults.payload,
    },
    { formId: null, modal: false, blocksBack: false, focusTrap: false, payload: {} },
  );
  assert.equal(defaults.id, 2);
  const empty = stack.push();
  assert.equal(empty.id, 3);
  assert.equal(empty.key, '');
});

test('form-stack: push/pop/entries/top/size keep a frozen ordered copy', () => {
  const stack = createFormStack();
  assert.equal(stack.top(), null);
  assert.equal(stack.size(), 0);
  assert.equal(stack.pop(), null);
  assert.deepEqual(stack.entries(), []);
  assert.ok(Object.isFrozen(stack.entries()));

  const first = stack.push({ key: 'first' });
  const second = stack.push({ key: 'second' });
  assert.equal(stack.top(), second);
  assert.equal(stack.size(), 2);
  assert.deepEqual(stack.entries(), [first, second]);
  assert.notEqual(stack.entries(), stack.entries());
  assert.ok(Object.isFrozen(stack.entries()));
  assert.throws(() => stack.entries().push(first), TypeError);

  assert.equal(stack.pop(), second);
  assert.equal(stack.size(), 1);
  assert.equal(stack.pop(), first);
  assert.equal(stack.pop(), null);
  assert.equal(stack.size(), 0);
});

test('form-stack: replaceTop replaces or pushes and notifies exactly once', () => {
  const seen = [];
  const stack = createFormStack({ onChange: (snapshot) => seen.push(snapshot.size) });
  const first = stack.replaceTop({ key: 'first' });
  assert.equal(first.id, 1);
  assert.equal(stack.size(), 1);
  assert.deepEqual(seen, [1]);

  const second = stack.replaceTop({ key: 'second' });
  assert.equal(second.id, 2);
  assert.equal(stack.size(), 1);
  assert.deepEqual(stack.entries(), [second]);
  assert.deepEqual(seen, [1, 1]);

  assert.deepEqual(
    stack.replaceTop({ key: 'third', modal: true }).payload,
    {},
  );
  assert.deepEqual(seen, [1, 1, 1]);
});

test('form-stack: onChange only fires on mutations and receives frozen snapshots', () => {
  const seen = [];
  const stack = createFormStack({ onChange: (snapshot) => seen.push(snapshot) });
  assert.equal(seen.length, 0);

  const first = stack.push({ key: 'first' });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].size, 1);
  assert.equal(seen[0].top, first);
  assert.deepEqual(seen[0].entries, [first]);
  assert.equal(seen[0].modalTopIndex, -1);
  assert.equal(seen[0].focusTrapped, false);
  assert.ok(Object.isFrozen(seen[0]));
  assert.ok(Object.isFrozen(seen[0].entries));

  stack.top();
  stack.size();
  stack.entries();
  stack.find(() => true);
  stack.findLast(() => true);
  stack.has(() => true);
  stack.modalTopIndex();
  stack.isSuppressed(0);
  stack.isFocusTrapped();
  assert.equal(seen.length, 1);

  stack.pop();
  assert.equal(seen.length, 2);
  assert.equal(seen[1].size, 0);
  assert.equal(seen[1].top, null);
  stack.pop();
  assert.equal(seen.length, 2);

  stack.push({ key: 'a' });
  assert.equal(seen.length, 3);
  stack.replaceTop({ key: 'b' });
  assert.equal(seen.length, 4);
  stack.closeFrom((entry) => entry.key === 'missing');
  assert.equal(seen.length, 4);
  stack.clear();
  assert.equal(seen.length, 5);
  stack.clear();
  assert.equal(seen.length, 5);
});

test('form-stack: closeFrom removes the last match and everything above it', () => {
  const stack = createFormStack();
  for (const key of ['root', 'modal', 'dialog', 'modal', 'toast']) stack.push({ key });
  const indices = [];
  const closed = stack.closeFrom((entry, index) => {
    indices.push(index);
    return entry.key === 'modal';
  });
  assert.equal(closed.closed, true);
  assert.deepEqual(keysOf(closed.removed), ['modal', 'toast']);
  assert.deepEqual(keysOf(stack.entries()), ['root', 'modal', 'dialog']);
  assert.deepEqual(indices, [4, 3]);

  const missing = stack.closeFrom((entry) => entry.key === 'nope');
  assert.deepEqual(missing, { closed: false, removed: [] });
  assert.deepEqual(keysOf(stack.entries()), ['root', 'modal', 'dialog']);
  assert.throws(() => stack.closeFrom(null), TypeError);
});

test('form-stack: clear returns removed entries and only notifies when non-empty', () => {
  let changes = 0;
  const stack = createFormStack({ onChange: () => { changes += 1; } });
  stack.push({ key: 'a' });
  stack.push({ key: 'b' });
  assert.equal(changes, 2);
  const removed = stack.clear();
  assert.deepEqual(keysOf(removed), ['a', 'b']);
  assert.equal(stack.size(), 0);
  assert.equal(changes, 3);
  const second = stack.clear();
  assert.deepEqual(second, []);
  assert.equal(changes, 3);
});

test('form-stack: find, findLast and has scan predicate matches', () => {
  const stack = createFormStack();
  for (const key of ['a', 'b', 'c', 'b']) stack.push({ key });
  assert.equal(stack.find((entry) => entry.key === 'b').id, 2);
  assert.equal(stack.findLast((entry) => entry.key === 'b').id, 4);
  assert.equal(stack.find((entry) => entry.key === 'z'), null);
  assert.equal(stack.findLast((entry) => entry.key === 'z'), null);
  assert.equal(stack.has((entry) => entry.key === 'c'), true);
  assert.equal(stack.has((entry) => entry.key === 'z'), false);
  assert.equal(stack.find((entry, index) => index === 3).key, 'b');
});

test('form-stack: modal suppression and focus trap follow the top entry', () => {
  const stack = createFormStack();
  stack.push({ key: 'base' });
  assert.equal(stack.modalTopIndex(), -1);
  assert.equal(stack.isSuppressed(0), false);
  assert.equal(stack.isSuppressed(99), false);
  assert.equal(stack.isFocusTrapped(), false);

  stack.push({ key: 'sheet', modal: true });
  assert.equal(stack.modalTopIndex(), 1);
  assert.equal(stack.isSuppressed(0), true);
  assert.equal(stack.isSuppressed(1), false);
  assert.equal(stack.isSuppressed(2), false);
  assert.equal(stack.isFocusTrapped(), true);

  stack.push({ key: 'inner' });
  assert.equal(stack.modalTopIndex(), 1);
  assert.equal(stack.isSuppressed(0), true);
  assert.equal(stack.isSuppressed(1), false);
  assert.equal(stack.isSuppressed(2), false);
  assert.equal(stack.isFocusTrapped(), false);

  stack.push({ key: 'trap', focusTrap: true });
  assert.equal(stack.isFocusTrapped(), true);
  assert.equal(stack.modalTopIndex(), 1);

  stack.pop();
  stack.pop();
  stack.pop();
  assert.equal(stack.modalTopIndex(), -1);
  assert.equal(stack.isFocusTrapped(), false);
});

test('form-stack: dispatchBack handles empty, blocked, callback and popped', () => {
  const empty = createFormStack();
  assert.deepEqual(empty.dispatchBack(), { handled: false, reason: 'empty' });
  assert.deepEqual(empty.dispatchBack({ onBack() {} }), { handled: false, reason: 'empty' });

  const blockedStack = createFormStack();
  const blockedEntry = blockedStack.push({ key: 'blocked', blocksBack: true });
  assert.deepEqual(blockedStack.dispatchBack(), {
    handled: true,
    action: 'blocked',
    entry: blockedEntry,
  });
  assert.equal(blockedStack.size(), 1);

  const callbackStack = createFormStack();
  const callbackEntry = callbackStack.push({ key: 'callback' });
  let callbackSeen = null;
  assert.deepEqual(callbackStack.dispatchBack({ onBack: (entry) => { callbackSeen = entry; } }), {
    handled: true,
    action: 'callback',
    entry: callbackEntry,
  });
  assert.equal(callbackSeen, callbackEntry);
  assert.equal(callbackStack.size(), 1);

  let changes = 0;
  const poppedStack = createFormStack({ onChange: () => { changes += 1; } });
  const poppedEntry = poppedStack.push({ key: 'popped' });
  assert.deepEqual(poppedStack.dispatchBack(), {
    handled: true,
    action: 'popped',
    entry: poppedEntry,
  });
  assert.equal(poppedStack.size(), 0);
  assert.equal(changes, 2);
});

test('prefetch-gate: rejects a non-function loader', () => {
  assert.throws(() => createAsyncFormPrefetchGate({ load: null }), TypeError);
  assert.throws(() => createAsyncFormPrefetchGate({}), TypeError);
});

test('prefetch-gate: loads unique keys, tracks readiness and skips cached keys', async () => {
  const loadedKeys = [];
  const gate = createAsyncFormPrefetchGate({
    load: async (key) => { loadedKeys.push(key); },
  });
  assert.equal(gate.isReady('unknown'), true);
  assert.deepEqual(gate.pendingOf('unknown'), []);
  assert.deepEqual(gate.failuresOf('unknown'), []);

  const result = await gate.prefetchForm('form-a', ['x', 'y', 'x']);
  assert.deepEqual(result, { formKey: 'form-a', ready: true, loaded: ['x', 'y'], failed: [] });
  assert.deepEqual(loadedKeys, ['x', 'y']);
  assert.equal(gate.isReady('form-a'), true);
  assert.deepEqual(gate.pendingOf('form-a'), []);
  assert.deepEqual(gate.failuresOf('form-a'), []);

  const cached = await gate.prefetchForm('form-a', ['x']);
  assert.deepEqual(cached, { formKey: 'form-a', ready: true, loaded: [], failed: [] });
  assert.deepEqual(loadedKeys, ['x', 'y']);

  const empty = await gate.prefetchForm('form-b', []);
  assert.deepEqual(empty, { formKey: 'form-b', ready: true, loaded: [], failed: [] });

  const numeric = await gate.prefetchForm(7, [1, 2]);
  assert.deepEqual(numeric, { formKey: '7', ready: true, loaded: ['1', '2'], failed: [] });
  assert.deepEqual(gate.snapshot().forms['7'], ['1', '2']);
});

test('prefetch-gate: has() short-circuits loads and keeps isReady live after invalidate', async () => {
  let loads = 0;
  let provided = false;
  const gate = createAsyncFormPrefetchGate({
    load: async () => { loads += 1; },
    has: (key) => key === 'provided' || (key === 'asset' && provided),
  });

  const result = await gate.prefetchForm('form', ['provided', 'asset']);
  assert.equal(loads, 1);
  assert.deepEqual(result.loaded, ['asset']);
  assert.equal(gate.isReady('form'), true);

  gate.invalidate('asset');
  assert.equal(gate.isReady('form'), false);
  provided = true;
  assert.equal(gate.isReady('form'), true);
  const skipped = await gate.prefetchForm('form', ['asset']);
  assert.deepEqual(skipped.loaded, []);
  assert.equal(loads, 1);
});

test('prefetch-gate: coalesces one in-flight load per key across forms', async () => {
  let loadCalls = 0;
  let release = null;
  const gate = createAsyncFormPrefetchGate({
    load: () => {
      loadCalls += 1;
      return new Promise((resolve) => { release = resolve; });
    },
  });

  const first = gate.prefetchForm('one', ['shared']);
  const second = gate.prefetchForm('two', ['shared']);
  assert.deepEqual(gate.pendingOf('one'), ['shared']);
  assert.deepEqual(gate.pendingOf('two'), ['shared']);
  assert.equal(loadCalls, 0);

  await Promise.resolve();
  assert.equal(loadCalls, 1);
  release();

  const [firstResult, secondResult] = await Promise.all([first, second]);
  assert.deepEqual(firstResult, { formKey: 'one', ready: true, loaded: ['shared'], failed: [] });
  assert.deepEqual(secondResult, { formKey: 'two', ready: true, loaded: ['shared'], failed: [] });
  assert.equal(loadCalls, 1);
  assert.deepEqual(gate.pendingOf('one'), []);
  assert.deepEqual(gate.pendingOf('two'), []);
});

test('prefetch-gate: waitReady awaits pending loads and reports readiness', async () => {
  let release = null;
  const gate = createAsyncFormPrefetchGate({
    load: () => new Promise((resolve) => { release = resolve; }),
  });
  const progress = gate.prefetchForm('form', ['asset']);
  let waitSettled = false;
  const waiting = gate.waitReady('form').then((ready) => {
    waitSettled = true;
    return ready;
  });

  await Promise.resolve();
  assert.equal(waitSettled, false);
  release();
  assert.equal(await waiting, true);
  assert.deepEqual(await progress, { formKey: 'form', ready: true, loaded: ['asset'], failed: [] });
  assert.equal(await gate.waitReady('form'), true);
  assert.equal(await gate.waitReady('unregistered'), true);
});

test('prefetch-gate: records failures, invokes onError once and retries cleanly', async () => {
  const errors = [];
  let attempts = 0;
  const gate = createAsyncFormPrefetchGate({
    load: async (key) => {
      attempts += 1;
      if (attempts === 1) throw new Error(`boom:${key}`);
    },
    onError: (key, error) => errors.push([key, error.message]),
  });

  const first = await gate.prefetchForm('form', ['asset']);
  assert.deepEqual(first, { formKey: 'form', ready: false, loaded: [], failed: ['asset'] });
  assert.equal(errors.length, 1);
  assert.deepEqual(errors[0], ['asset', 'boom:asset']);
  assert.equal(gate.isReady('form'), false);
  assert.deepEqual(gate.pendingOf('form'), []);
  const failures = gate.failuresOf('form');
  assert.equal(failures.length, 1);
  assert.equal(failures[0].key, 'asset');
  assert.equal(failures[0].error.message, 'boom:asset');
  assert.equal(await gate.waitReady('form'), false);

  const second = await gate.prefetchForm('form', ['asset']);
  assert.deepEqual(second, { formKey: 'form', ready: true, loaded: ['asset'], failed: [] });
  assert.deepEqual(gate.failuresOf('form'), []);
  assert.equal(gate.isReady('form'), true);
  assert.equal(attempts, 2);
});

test('prefetch-gate: coalesced shared failure reports to both forms once', async () => {
  let loadCalls = 0;
  let errorCalls = 0;
  const gate = createAsyncFormPrefetchGate({
    load: async () => {
      loadCalls += 1;
      throw new Error('shared failure');
    },
    onError: () => { errorCalls += 1; },
  });

  const [first, second] = await Promise.all([
    gate.prefetchForm('one', ['shared']),
    gate.prefetchForm('two', ['shared']),
  ]);
  assert.equal(loadCalls, 1);
  assert.equal(errorCalls, 1);
  assert.deepEqual(first, { formKey: 'one', ready: false, loaded: [], failed: ['shared'] });
  assert.deepEqual(second, { formKey: 'two', ready: false, loaded: [], failed: ['shared'] });
});

test('prefetch-gate: a throwing onError callback cannot break the gate', async () => {
  const gate = createAsyncFormPrefetchGate({
    load: async () => { throw new Error('load failed'); },
    onError: () => { throw new Error('handler failed'); },
  });
  const result = await gate.prefetchForm('form', ['asset']);
  assert.deepEqual(result, { formKey: 'form', ready: false, loaded: [], failed: ['asset'] });
  assert.equal(gate.failuresOf('form')[0].key, 'asset');
});

test('prefetch-gate: invalidate drops one key or all cached keys but keeps requirements', async () => {
  const loadedKeys = [];
  const gate = createAsyncFormPrefetchGate({
    load: async (key) => { loadedKeys.push(key); },
  });

  await gate.prefetchForm('form', ['alpha', 'beta']);
  assert.equal(gate.isReady('form'), true);
  gate.invalidate('alpha');
  assert.equal(gate.isReady('form'), false);
  assert.deepEqual(gate.snapshot().readyKeys, ['beta']);

  const retried = await gate.prefetchForm('form', ['alpha', 'beta']);
  assert.deepEqual(retried.loaded, ['alpha']);
  assert.deepEqual(loadedKeys, ['alpha', 'beta', 'alpha']);
  assert.equal(gate.isReady('form'), true);

  gate.invalidate();
  assert.equal(gate.isReady('form'), false);
  assert.deepEqual(gate.snapshot().readyKeys, []);
  assert.deepEqual(gate.snapshot().forms, { form: ['alpha', 'beta'] });

  const reloaded = await gate.prefetchForm('form', ['alpha', 'beta']);
  assert.deepEqual(reloaded.loaded, ['alpha', 'beta']);
  assert.deepEqual(loadedKeys, ['alpha', 'beta', 'alpha', 'alpha', 'beta']);
});

test('prefetch-gate: snapshot is frozen and reports ready, pending, failed and forms', async () => {
  const gate = createAsyncFormPrefetchGate({
    load: async (key) => {
      if (key === 'bad') throw new Error('bad load');
    },
  });
  await gate.prefetchForm('form', ['good', 'bad']);
  const snapshot = gate.snapshot();
  assert.ok(Object.isFrozen(snapshot));
  assert.ok(Object.isFrozen(snapshot.readyKeys));
  assert.ok(Object.isFrozen(snapshot.pendingKeys));
  assert.ok(Object.isFrozen(snapshot.failedKeys));
  assert.ok(Object.isFrozen(snapshot.forms));
  assert.ok(Object.isFrozen(snapshot.forms.form));
  assert.deepEqual(snapshot.readyKeys, ['good']);
  assert.deepEqual(snapshot.failedKeys, ['bad']);
  assert.deepEqual(snapshot.pendingKeys, []);
  assert.deepEqual(snapshot.forms, { form: ['good', 'bad'] });

  let release = null;
  const pendingGate = createAsyncFormPrefetchGate({
    load: () => new Promise((resolve) => { release = resolve; }),
  });
  const progress = pendingGate.prefetchForm('later', ['asset']);
  await Promise.resolve();
  assert.deepEqual(pendingGate.snapshot().pendingKeys, ['asset']);
  release();
  await progress;
  assert.deepEqual(pendingGate.snapshot().pendingKeys, []);
});

test('text-layout: utf8Step matches Pack 5/6 quirk and standard UTF-8 widths', () => {
  for (let value = 0; value <= 0xff; value += 1) {
    const bytes = Uint8Array.of(value);
    assert.equal(utf8Step(bytes, 0), utf8RoP5Step(bytes, 0), `Pack 5 lead ${value}`);
    assert.equal(utf8Step(bytes, 0), utf8RoP6Step(bytes, 0), `Pack 6 lead ${value}`);
    const standard = value >= 0xf0 ? 4 : value >= 0xe0 ? 3 : value >= 0xc0 ? 2 : 1;
    assert.equal(utf8Step(bytes, 0, { cflQuirk: false }), standard, `standard lead ${value}`);
  }
  assert.equal(utf8Step([], 0), 1);
  assert.equal(utf8Step([0x41], 0, { cflQuirk: undefined }), 1);
});

test('text-layout: advanceCursor matches Pack 5/6 and wraps only past maxX', () => {
  const states = [
    { x: 0, maxX: 10 },
    { x: 5, maxX: 9 },
    { x: 18, maxX: 20 },
    { x: 1, maxX: 1 },
    { x: 0, maxX: 0 },
  ];
  for (const state of states) {
    for (const charWidth of [0, 1, 4, 7, 25]) {
      for (const letterSpace of [0, 2, 5]) {
        const expected = advanceRoP5({ ...state }, charWidth, letterSpace);
        assert.deepEqual(advanceCursor(state, charWidth, letterSpace), expected);
        assert.deepEqual(advanceCursor(state, charWidth, letterSpace), advanceRoP6({ ...state }, charWidth, letterSpace));
      }
    }
  }
  assert.deepEqual(advanceCursor({ x: 0, maxX: 20 }, 4, 2), { x: 7, wrapped: false });
  assert.deepEqual(advanceCursor({ x: 0, maxX: 5 }, 4, 0), { x: 5, wrapped: false });
  assert.deepEqual(advanceCursor({ x: 0, maxX: 4 }, 4, 0), { x: 0, wrapped: true });
  assert.deepEqual(advanceCursor({ x: 0, maxX: 10 }, 3), { x: 4, wrapped: false });
});

test('text-layout: wrapUtf8Bytes matches Pack 5 exact-fit and Pack 6 non-break modes', () => {
  const fixtures = [
    { name: 'ascii', bytes: [0x41, 0x42, 0x43, 0x44], widths: [8, 8, 8, 8] },
    { name: 'two-byte lead', bytes: [0xc2, 0xa0, 0x41, 0x42], widths: [7, 4, 9, 3] },
    { name: 'three-byte cjk', bytes: [0xea, 0xb0, 0x80, 0x41, 0xeb, 0x9d, 0xbc], widths: [6, 5, 7, 4, 10, 2, 8] },
    { name: 'four-byte lead', bytes: [0xf0, 0x9f, 0x98, 0x80, 0x41], widths: [3, 3, 3, 3, 11] },
  ];
  for (const fixture of fixtures) {
    const bytes = Uint8Array.from(fixture.bytes);
    const measure = byteMeasureFrom(fixture.widths);
    for (const maxWidth of [0, 5, 10, 15, 20, 35, 100]) {
      for (const maxLines of [0, 1, 2, 3, 10]) {
        const pack5 = wrapRoP5Bytes(bytes, 0, bytes.length, maxWidth, maxLines, measure);
        assert.deepEqual(
          wrapUtf8Bytes(bytes, 0, bytes.length, {
            maxWidth, maxLines, measure, breakOnExactFit: true,
          }),
          pack5,
          `Pack 5 ${fixture.name} width=${maxWidth} lines=${maxLines}`,
        );
        const pack6 = wrapRoP6Bytes(bytes, 0, bytes.length, maxWidth, maxLines, measure);
        assert.deepEqual(
          wrapUtf8Bytes(bytes, 0, bytes.length, {
            maxWidth, maxLines, measure, breakOnExactFit: false,
          }),
          pack6,
          `Pack 6 ${fixture.name} width=${maxWidth} lines=${maxLines}`,
        );
      }
    }
  }
});

test('text-layout: wrapUtf8Bytes honors start/end and standard UTF-8 stepping', () => {
  const subset = wrapUtf8Bytes([0x41, 0x42, 0x43, 0x44], 1, 3, {
    maxWidth: 100, maxLines: 10, measure: () => 5,
  });
  assert.deepEqual(subset, { bytes: 2, lines: 0 });

  const bytes = Uint8Array.of(0xc2, 0xa0, 0x41);
  const fixed = () => 10;
  const standard = wrapUtf8Bytes(bytes, 0, 3, {
    maxWidth: 10, maxLines: 10, measure: fixed, breakOnExactFit: true, cflQuirk: false,
  });
  assert.deepEqual(standard, { bytes: 3, lines: 2 });
  const quirk = wrapUtf8Bytes(bytes, 0, 3, {
    maxWidth: 10, maxLines: 10, measure: fixed, breakOnExactFit: true, cflQuirk: true,
  });
  assert.deepEqual(quirk, { bytes: 3, lines: 3 });
});

test('text-layout: totalLineHeight matches Pack 5/6 and clamps non-positive lines', () => {
  for (const lineCount of [0, -1, 1, 2, 5]) {
    for (const fontHeight of [0, 10, 14]) {
      for (const lineHeight of [0, 3, 7]) {
        const expected = lineHeightRoP5(fontHeight, lineHeight, lineCount);
        assert.equal(totalLineHeight(lineCount, fontHeight, lineHeight), expected);
        assert.equal(totalLineHeight(lineCount, fontHeight, lineHeight), lineHeightRoP6(fontHeight, lineHeight, lineCount));
      }
    }
  }
  assert.equal(totalLineHeight(0, 14, 3), 0);
  assert.equal(totalLineHeight(-5, 14, 3), 0);
  assert.equal(totalLineHeight(1, 14, 3), 14);
  assert.equal(totalLineHeight(3, 14, 3), 48);
  assert.equal(totalLineHeight(2, 14), 28);
});

test('text-layout: wrapTextLines measures ASCII/CJK, splits paragraphs and wraps cleanly', () => {
  assert.deepEqual(wrapTextLines('AB\n한글\r\nC', { maxWidth: 100 }), {
    lines: [
      { text: 'AB', width: 16 },
      { text: '한글', width: 32 },
      { text: 'C', width: 8 },
    ],
    truncated: false,
  });

  assert.deepEqual(wrapTextLines('ABCDE', { maxWidth: 20 }), {
    lines: [
      { text: 'AB', width: 16 },
      { text: 'CD', width: 16 },
      { text: 'E', width: 8 },
    ],
    truncated: false,
  });

  assert.deepEqual(wrapTextLines('ABC', { maxWidth: 20, letterSpace: 2 }), {
    lines: [
      { text: 'AB', width: 18 },
      { text: 'C', width: 8 },
    ],
    truncated: false,
  });
  assert.deepEqual(wrapTextLines('A', { maxWidth: 100, letterSpace: 5 }).lines, [
    { text: 'A', width: 8 },
  ]);
  assert.deepEqual(wrapTextLines('AB', {}).lines, [{ text: 'AB', width: 16 }]);
});

test('text-layout: wrapTextLines breakOnExactFit distinguishes zero-width tails', () => {
  const measureChar = (char) => (char === '+' ? 0 : 8);
  const loose = wrapTextLines('AB+', { maxWidth: 16, measureChar });
  const strict = wrapTextLines('AB+', { maxWidth: 16, measureChar, breakOnExactFit: true });
  assert.deepEqual(loose.lines, [{ text: 'AB+', width: 16 }]);
  assert.deepEqual(strict.lines, [
    { text: 'AB', width: 16 },
    { text: '+', width: 0 },
  ]);
  assert.equal(loose.truncated, false);
  assert.equal(strict.truncated, false);
});

test('text-layout: wrapTextLines caps lines and reports only non-empty clipping', () => {
  assert.deepEqual(wrapTextLines('ABCD', { maxWidth: 16, maxLines: 1 }), {
    lines: [{ text: 'AB', width: 16 }],
    truncated: true,
  });
  assert.deepEqual(wrapTextLines('ABCD', { maxWidth: 16, maxLines: 2 }), {
    lines: [
      { text: 'AB', width: 16 },
      { text: 'CD', width: 16 },
    ],
    truncated: false,
  });
  assert.deepEqual(wrapTextLines('ABCD', { maxWidth: 16, maxLines: 3 }), {
    lines: [
      { text: 'AB', width: 16 },
      { text: 'CD', width: 16 },
    ],
    truncated: false,
  });
  assert.deepEqual(wrapTextLines('ABCD', { maxWidth: 16, maxLines: 0 }), {
    lines: [],
    truncated: true,
  });
  assert.deepEqual(wrapTextLines('A\nB', { maxWidth: 100, maxLines: 1 }), {
    lines: [{ text: 'A', width: 8 }],
    truncated: true,
  });
  assert.deepEqual(wrapTextLines('A\n\n', { maxWidth: 100, maxLines: 1 }), {
    lines: [{ text: 'A', width: 8 }],
    truncated: false,
  });
  assert.deepEqual(wrapTextLines('ABCD', { maxWidth: 16, maxLines: 1.9 }), {
    lines: [{ text: 'AB', width: 16 }],
    truncated: true,
  });
});

test('text-layout: wrapTextLines handles empty text, blank paragraphs and custom measures', () => {
  assert.deepEqual(wrapTextLines(''), { lines: [], truncated: false });
  assert.deepEqual(wrapTextLines('', { maxLines: 0 }), { lines: [], truncated: false });
  assert.deepEqual(wrapTextLines('A\n', { maxWidth: 100 }), {
    lines: [
      { text: 'A', width: 8 },
      { text: '', width: 0 },
    ],
    truncated: false,
  });

  const seen = [];
  const custom = wrapTextLines('ab', {
    maxWidth: 100,
    measureChar: (char) => {
      seen.push(char);
      return 5;
    },
  });
  assert.deepEqual(seen, ['a', 'b']);
  assert.deepEqual(custom.lines, [{ text: 'ab', width: 10 }]);
});

test('text-layout: paginateLines validates and slices into pages', () => {
  const lines = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(paginateLines(lines, 2), {
    pages: [['a', 'b'], ['c', 'd'], ['e']],
    pageCount: 3,
  });
  assert.deepEqual(paginateLines(['a', 'b'], 2), {
    pages: [['a', 'b']],
    pageCount: 1,
  });
  assert.deepEqual(paginateLines([], 3), { pages: [], pageCount: 0 });
  assert.deepEqual(paginateLines(Object.freeze(['a', 'b', 'c']), 2), {
    pages: [['a', 'b'], ['c']],
    pageCount: 2,
  });
  for (const bad of [0, -1, 1.5, '2', null, undefined]) {
    assert.throws(() => paginateLines(lines, bad), RangeError);
  }
});

test('text-layout: createTypographyLayout binds defaults and allows per-call overrides', () => {
  const layout = createTypographyLayout({
    cflQuirk: false,
    breakOnExactFit: true,
    letterSpace: 2,
    lineHeight: 4,
    maxWidth: 16,
    maxLines: 3,
    measure: byteMeasureFrom([8, 8, 8, 8]),
  });
  assert.ok(Object.isFrozen(layout));
  assert.equal(layout.utf8Step(Uint8Array.of(0xf0), 0), 4);
  assert.equal(layout.utf8Step(Uint8Array.of(0xf0), 0, { cflQuirk: true }), 3);
  assert.deepEqual(layout.advanceCursor({ x: 0, maxX: 10 }, 3), { x: 6, wrapped: false });
  assert.deepEqual(layout.advanceCursor({ x: 0, maxX: 10 }, 3, 0), { x: 4, wrapped: false });
  assert.deepEqual(
    layout.wrapUtf8Bytes(Uint8Array.of(0x41, 0x42), 0, 2, {}),
    { bytes: 2, lines: 1 },
  );
  assert.deepEqual(
    layout.wrapUtf8Bytes(Uint8Array.of(0x41, 0x42), 0, 2, { breakOnExactFit: false }),
    { bytes: 2, lines: 0 },
  );
  assert.equal(layout.totalLineHeight(2, 10), 24);
  assert.deepEqual(layout.wrapTextLines('AB'), {
    lines: [
      { text: 'A', width: 8 },
      { text: 'B', width: 8 },
    ],
    truncated: false,
  });
  assert.deepEqual(layout.paginateLines(['a', 'b', 'c'], 2), {
    pages: [['a', 'b'], ['c']],
    pageCount: 2,
  });
});

test('text-layout: createTypographyLayout without defaults mirrors the direct helpers', () => {
  const layout = createTypographyLayout();
  const bytes = Uint8Array.of(0x41, 0x42, 0x43);
  const measure = () => 8;
  assert.deepEqual(
    layout.wrapUtf8Bytes(bytes, 0, 3, { maxWidth: 16, maxLines: 5, measure }),
    wrapUtf8Bytes(bytes, 0, 3, { maxWidth: 16, maxLines: 5, measure }),
  );
  assert.deepEqual(
    layout.wrapTextLines('AB', { maxWidth: 16 }),
    wrapTextLines('AB', { maxWidth: 16 }),
  );
  assert.equal(layout.totalLineHeight(3, 10), totalLineHeight(3, 10));
  assert.equal(layout.utf8Step(bytes, 0), utf8Step(bytes, 0));
  assert.deepEqual(
    layout.advanceCursor({ x: 0, maxX: 10 }, 3),
    advanceCursor({ x: 0, maxX: 10 }, 3),
  );
  assert.deepEqual(layout.paginateLines([1, 2, 3], 2), paginateLines([1, 2, 3], 2));
});
