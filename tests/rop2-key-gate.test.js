/** Pack-2 hidden-key gates (F03).
 *
 * v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) requires started &&
 * !failed && !guestPaused && !activityPauseRequested before NativeBridge
 * .key: key DOWN/UP while a pause is requested are dropped, never
 * delivered. The pack-2 key handlers therefore consult rop2AppHidden
 * first - hidden keys never gesture, unlock audio, or dispatch.
 *
 * Real production behavior, never source-string checks: the ACTUAL key
 * callbacks are extracted from `src/app.js` (never re-typed, never
 * imported - the app module boots on import) and executed in a `node:vm`
 * sandbox with controlled fakes. Fails closed on shape change
 * (exactly-one-match assertions, no fallbacks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { hostContext, invoke, listenerSource, loadFunctions, pointer, settle } from './helpers/host-input-source.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
// addEventListener(type, callback) callbacks whose source contains fragment.
function oneListener(type, fragment, label) {
  const matches = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression' || node.callee?.type !== 'MemberExpression') return;
    if (node.callee.property?.name !== 'addEventListener') return;
    if (node.arguments?.[0]?.value !== type || !node.arguments?.[1]) return;
    if (appSource.slice(node.arguments[1].start, node.arguments[1].end).includes(fragment)) {
      matches.push(node.arguments[1]);
    }
  });
  assert.equal(matches.length, 1, `exactly one ${label}`);
  return appSource.slice(matches[0].start, matches[0].end);
}

test('pack-2 keydown while hidden is dropped before any gesture or dispatch (mid 188)', () => {
  const src = oneListener('keydown', 'rop2GameFrameKeyPressed', 'pack-2 keydown listener');
  const event = () => ({ target: {}, key: '5', preventDefault: () => {}, stopPropagation: () => {} });
  const fire = (sandbox) => {
    const context = hostContext(2, sandbox);
    vm.runInContext(`__key = (${src});`, context);
    vm.runInContext('__key(__event)', Object.assign(context, { __event: event() }));
    return context;
  };
  // Hidden: dropped at the gate - no audio unlock, no menu-handoff touch.
  {
    let gestures = 0;
    const context = fire({
      rop2AppHidden: true,
      rop2MenuKeyConsumed: false,
      rop2Host: { audio: { noteGesture: () => { gestures += 1; } } },
      gate: { isCurrent: () => true },
      token: 7,
    });
    assert.equal(gestures, 0, 'a hidden keydown never unlocks audio');
    assert.equal(context.rop2MenuKeyConsumed, false, 'and touches no handoff state');
  }
  // Visible control: the handler proceeds past the gate.
  {
    let gestures = 0;
    const context = fire({
      rop2AppHidden: false,
      rop2MenuKeyConsumed: true,
      rop2Host: { audio: { noteGesture: () => { gestures += 1; } } },
      gate: { isCurrent: () => true },
      token: 7,
    });
    assert.equal(gestures, 1, 'a visible keydown still unlocks audio');
    assert.equal(context.rop2MenuKeyConsumed, false, 'and still consumes the handoff flag');
  }
});

test('pack-2 keyup while hidden is dropped; visible still releases (mid 188)', () => {
  const src = oneListener('keyup', 'rop2KeyReleaseRoute', 'pack-2 keyup listener');
  const event = () => ({ target: {}, key: '5', preventDefault: () => {}, stopPropagation: () => {} });
  const fire = (sandbox) => {
    const context = hostContext(2, sandbox);
    vm.runInContext(`__key = (${src});`, context);
    vm.runInContext('__key(__event)', Object.assign(context, { __event: event() }));
    return context;
  };
  // Hidden: dropped at the gate.
  {
    let consulted = 0;
    let releases = 0;
    fire({
      gate: { isCurrent: () => true },
      token: 7,
      rop2AppHidden: true,
      isEditableKeyTarget: () => { consulted += 1; return false; },
      rop2NativeKeyForBrowserKey: () => 5,
      rop2KeyReleaseRoute: () => { releases += 1; },
    });
    assert.equal(consulted, 0, 'a hidden keyup never reaches the target check');
    assert.equal(releases, 0, 'and never releases');
  }
  // Visible control: the legacy release path still runs.
  {
    let releases = 0;
    fire({
      gate: { isCurrent: () => true },
      token: 7,
      rop2AppHidden: false,
      isEditableKeyTarget: () => false,
      rop2NativeKeyForBrowserKey: () => 5,
      rop2KeyReleaseRoute: () => { releases += 1; },
    });
    assert.equal(releases, 1, 'a visible keyup still releases');
  }
});

test('pack-2 queued menu keys recheck the v6 gate at execution', async () => {
  const queue = [], keys = [];
  const context = hostContext(2, {
    rop2SoftkeyStarted: true, rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture() {} } },
    rop2Menu: { isOpen: () => true, key: key => { keys.push(key); return {}; } },
    rop2BrowserKeyIntent: () => 'down', rop2MenuTapQueue: queue,
    drainRoP2MenuTapQueue() {}, executeRoP2MenuIntent: async () => {}, renderRoP2MenuFrame: async () => {},
  });
  const source = listenerSource('keydown', 'rop2MenuTapQueue.push');
  const event = { key: 'ArrowDown', preventDefault() {} };
  invoke(context, source, event);
  assert.equal(queue.length, 1, 'live menu input was queued');
  context.rop2AppHidden = true;
  await queue.shift()();
  assert.deepEqual(keys, [], 'hide before queued execution drops the key');
  invoke(context, source, event);
  assert.equal(queue.length, 0, 'hidden ingress also drops');
  context.rop2AppHidden = false;
  invoke(context, source, event);
  await queue.shift()();
  assert.deepEqual(keys, ['down'], 'visible positive control dispatches');
});

test('pack-2 canvas and margin tap wrapper admits two ids, tracks rejected contacts and drops hidden input', async () => {
  const calls = [];
  const context = hostContext(2, {
    rop2SoftkeyTapBusy: false, isPrimaryPointerButton: () => true,
    eventLogicalPoint: event => ({ x: event.clientX, y: event.clientY }),
    handleRoP2SoftkeyTap: async event => calls.push(event.pointerId),
  });
  loadFunctions(context, ['runRoP2SoftkeyTap']);
  for (const event of [pointer(9, 10, 20, true), pointer(2, 30, 40, false), pointer(3, 50, 60, false)]) {
    context.runRoP2SoftkeyTap(event); await settle();
  }
  assert.deepEqual(calls, [9, 2]);
  assert.deepEqual(context.rop2Gesture.contactIds, [2, 3, 9]);
  context.rop2AppHidden = true;
  context.runRoP2SoftkeyTap(pointer(4, 50, 60, true)); await settle();
  assert.deepEqual(calls, [9, 2]);
});
