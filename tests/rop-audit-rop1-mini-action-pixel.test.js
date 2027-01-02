import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { miniActionCases, miniIdleCases, miniActionCommands, browserKey, projectNativeMini, miniStateFrames, verifyNativeCommands, paintOuterArtControl, dispatchMiniPanelKey, compareExpanded565,
  miniId4InvalidCase, miniId5InvalidCase, dispatchUnhandledMiniPanelKey, guardInvalidMiniCapture, miniScreenshotIndices, parseMiniPixelOptions,
  collectMiniCaseResult, emitMiniAuditPhase, guardMiniWrongAnswerCapturePhase } from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';
import * as hud from '../src/platform/classic/native-hud.js';
import { HOST_NAMES, loadMiniExitModules, createMiniExitDom, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');

// Synthetic private fixture only: tests instrumentation, not native gameplay,
// production handler/source binding, OS bubbling or the whole saved18 corpus.
function fakeUnhandledHost(plan, overrides = {}) {
  let time = 100055;
  const routedObjects = [], delivered = [], panel = { className: 'mg-root', _listeners: [] };
  const controller = {
    routeKeyEvent(event) { assert.equal(this, controller); delivered.push(event); const result = { handled: false, action: null }; routedObjects.push(result); return result; },
    routeKeyUp(event) { assert.equal(this, controller); delivered.push(event); return false; },
    ...overrides.controller,
  };
  panel._listeners.push({ type: 'keydown', fn(event) {
    const result = controller.routeKeyEvent(event); if (result?.handled) { event.preventDefault(); event.stopPropagation(); }
  } }, { type: 'keyup', fn(event) { if (controller.routeKeyUp(event)) event.stopPropagation(); } });
  panel.dispatchEvent = function (event) {
    event.target = this;
    for (const listener of [...this._listeners]) if (listener.type === event.type) listener.fn.call(this, event);
    return true;
  };
  Object.assign(panel, overrides.panel);
  const host = { mounted: { controller }, now: () => time, walk: predicate => predicate(panel) ? [panel] : [],
    releaseTime() { time = 100000 + plan.step_ms * (plan.ops[0].frames + plan.ops[1].frames); } };
  return { host, panel, controller, routedObjects, delivered };
}
const invalidEvent = plan => browserKey(plan.id, plan.ops[1].key, -1);
const callbackDescriptors = fixture => [Object.getOwnPropertyDescriptors(fixture.controller),
  ...fixture.panel._listeners.map(listener => Object.getOwnPropertyDescriptors(listener))];

test('reusable mini audit: opt-in invalid recipes have exact finite counts without state writes', () => {
  const expected = [[miniId4InvalidCase(), 6, 59, 29, 275], [miniId5InvalidCase(), 25, 196, 71, 1320]];
  for (const [plan, frames, commands, calls, elapsed] of expected) {
    const recipe = miniActionCommands(plan);
    assert.equal(recipe.length, commands);
    assert.equal(recipe.filter(row => row.call).length, calls);
    assert.equal(recipe.filter(row => row.frame).length, frames);
    assert.equal(recipe.filter(row => row.call === 'MainFrame_Process').length, frames);
    assert.equal(recipe.filter(row => row.call === 'MainFrame_Render').length, frames);
    assert.equal(recipe.filter(row => row.clock_ms !== undefined).at(-1).clock_ms, 100000 + elapsed);
    assert.equal(recipe.some(row => row.write || row.supplied_state), false);
    assert.equal(recipe.some(row => row.call === 'MiniGame_Process' || row.call === 'MiniGame_Render'), false);
    assert.equal(miniActionCases().some(old => old.name === plan.name), false);
    assert.equal(miniIdleCases().some(old => old.name === plan.name), false);
  }
  assert.deepEqual(miniId4InvalidCase().ops, [{ key: 53, frames: 1 }, { key: 49, frames: 3 }, { key: null, frames: 1 }]);
  assert.deepEqual(miniId5InvalidCase().ops, [{ key: 53, frames: 1 }, { key: 57, frames: 20 }, { key: 50, frames: 1 }, { key: null, frames: 1 }, { key: 50, frames: 1 }]);
});
test('reusable mini audit: all-shots is boolean opt-in and legacy screenshot picks remain identical', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({ differing_state_fields: i === 3 ? ['x'] : [], different_pixels: i === 7 ? 100 : 0 }));
  assert.deepEqual(miniScreenshotIndices(rows), [0, 1, 7, 3]);
  assert.deepEqual(miniScreenshotIndices(rows, { allShots: true }), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(parseMiniPixelOptions([], root).allShots, false);
  const args = parseMiniPixelOptions(['--cases', miniId4InvalidCase().name, '--all-shots', '--output', 'new.json'], root);
  assert.equal(args.allShots, true); assert.deepEqual(args.names, [miniId4InvalidCase().name]);
  for (const bad of [['--all-shots', 'true'], ['--all-shots', '--all-shots'], ['--cases'], ['--unknown']])
    assert.throws(() => parseMiniPixelOptions(bad, root));
  assert.throws(() => miniScreenshotIndices(rows, { allShots: 1 }));
});
test('reusable mini audit: old mounted-key dispatcher byte contract is preserved', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-mini-action-pixel-audit.mjs'), 'utf8');
  const start = source.indexOf('export function dispatchMiniPanelKey(host, event, type) {');
  const end = source.indexOf('\nasync function compareCase', start);
  const expected = [
    'export function dispatchMiniPanelKey(host, event, type) {',
    "  assert.ok(type === 'keydown' || type === 'keyup');",
    "  const panels = host.walk(e => (e.className ?? '').split(' ').includes('mg-root'));",
    "  assert.equal(panels.length, 1, 'expected one actual mounted mini panel');",
    '  let handled = false;',
    '  panels[0].dispatchEvent({ ...event, type, bubbles: true,',
    '    preventDefault() { handled = true; }, stopPropagation() {} });',
    '  // Keyup for tap-only families legitimately has no preventDefault. For keydown',
    '  // do not silently accept a controller-only shortcut that skipped view effects.',
    "  if (type === 'keydown') assert.ok(handled, `unhandled mounted mini key ${event.key}`);",
    '  return handled;', '}', '',
  ].join('\n');
  assert.equal(source.slice(start, end), expected);
});
test('reusable mini audit: capture guards permit observed nonzero/different digits but reject bad owner and shape', () => {
  for (const plan of [miniId4InvalidCase(), miniId5InvalidCase()]) {
    const native = { id: plan.id, popup: -1, selectedDigit: 2, digits: [9, 3, 1] };
    const web = { id: plan.id, popup: -1, selectedDigit: 1, digits: [4, 8, 6] };
    guardInvalidMiniCapture(plan, 'op-0-frame-0', 1, native, web);
    for (const change of [{ id: 0 }, { popup: 3 }, { selectedDigit: 3 }, { digits: [0, 0] }, { digits: [10, 0, 0] }, { digits: [0.5, 0, 0] }])
      assert.throws(() => guardInvalidMiniCapture(plan, 'op-0-frame-0', 1, { ...native, ...change }, web));
    assert.throws(() => guardInvalidMiniCapture(plan, 'wrong-label', 1, native, web));
    assert.throws(() => guardInvalidMiniCapture({ ...plan, step_ms: 54 }, 'op-0-frame-0', 1, native, web));
  }
});
test('reusable mini audit: real fake-DOM returns and callback counts are distinct and restored for both new cases', () => {
  for (const plan of [miniId4InvalidCase(), miniId5InvalidCase()]) {
    const fixture = fakeUnhandledHost(plan), before = callbackDescriptors(fixture), records = [], printed = [];
    const routeFunction = fixture.controller.routeKeyEvent, listenerFunction = fixture.panel._listeners[0].fn;
    const down = dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records, { emit: r => printed.push(r) });
    assert.deepEqual(down.dispatch_return, { kind: 'boolean', value: true });
    assert.deepEqual(down.listener_returns, [{ kind: 'undefined' }]);
    assert.equal(down.routed_returns[0].fields.handled.value, false);
    assert.equal(down.callback_invocations, 1); assert.equal(down.route_invocations, 1);
    assert.equal(down.prevent_default_calls, 0); assert.equal(down.stop_propagation_calls, 0);
    fixture.host.releaseTime();
    const up = dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keyup', records, { emit: r => printed.push(r) });
    assert.deepEqual(up.routed_returns, [{ kind: 'boolean', value: false }]);
    assert.deepEqual(callbackDescriptors(fixture), before);
    assert.equal(fixture.controller.routeKeyEvent, routeFunction); assert.equal(fixture.panel._listeners[0].fn, listenerFunction);
    assert.deepEqual(records, printed); assert.deepEqual(records.map(r => r.type), ['keydown', 'keyup']);
    assert.equal(fixture.routedObjects.length, 1); assert.equal(fixture.delivered.length, 2);
    assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keyup', records));
  }
});
test('reusable mini audit: wrong handled result is recorded before denial, with actual callback forwarding preserved', () => {
  const plan = miniId4InvalidCase(), fixture = fakeUnhandledHost(plan, { controller: { routeKeyEvent() { return { handled: true, action: null }; } } });
  const before = callbackDescriptors(fixture), records = [], printed = [];
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records, { emit: r => printed.push(r) }), /actual routed unhandled/);
  assert.equal(records.length, 1); assert.equal(printed[0], records[0]);
  assert.equal(printed[0].routed_returns[0].fields.handled.value, true);
  assert.equal(printed[0].prevent_default_calls, 1); assert.equal(printed[0].stop_propagation_calls, 1);
  assert.deepEqual(callbackDescriptors(fixture), before);
});
test('reusable mini audit: unsupported listener shape, swallowed dispatch and repeated callbacks fail closed', () => {
  const plan = miniId4InvalidCase();
  for (const mutate of [
    f => f.panel._listeners.push({ type: 'keydown', fn() {} }),
    f => f.panel.dispatchEvent = () => true,
    f => f.panel._listeners[0].fn = function (e) { f.controller.routeKeyEvent(e); f.controller.routeKeyEvent(e); },
    f => f.panel._listeners[0].fn = () => false,
  ]) {
    const fixture = fakeUnhandledHost(plan); mutate(fixture);
    const before = callbackDescriptors(fixture), records = [], printed = [];
    assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records, { emit: r => printed.push(r) }));
    assert.equal(printed.length, 1); assert.equal(printed[0], records[0]);
    assert.deepEqual(callbackDescriptors(fixture), before);
  }
});
test('reusable mini audit: getters are not read and original listener errors survive exact restoration', () => {
  const plan = miniId4InvalidCase(); let getterCalls = 0;
  const fixture = fakeUnhandledHost(plan, { controller: { routeKeyEvent() { return Object.defineProperty({ action: null }, 'handled', { get() { getterCalls++; return false; }, enumerable: true }); } } });
  const before = callbackDescriptors(fixture), records = [];
  // Replace only the synthetic listener so it does not itself invoke the getter.
  fixture.panel._listeners[0].fn = function (e) { fixture.controller.routeKeyEvent(e); };
  const afterReplacement = callbackDescriptors(fixture);
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records, { emit() {} }));
  assert.equal(getterCalls, 0); assert.deepEqual(callbackDescriptors(fixture), afterReplacement);
  assert.notDeepEqual(afterReplacement, before);
  const failing = fakeUnhandledHost(plan), originalError = new Error('fake original callback failure');
  failing.panel._listeners[0].fn = () => { throw originalError; };
  const failingBefore = callbackDescriptors(failing), observed = [];
  assert.throws(() => dispatchUnhandledMiniPanelKey(failing.host, plan, invalidEvent(plan), 'keydown', observed, { emit() {} }), e => e === originalError);
  assert.equal(observed[0].dispatch_threw, true); assert.deepEqual(callbackDescriptors(failing), failingBefore);
  const primitive = fakeUnhandledHost(plan);
  primitive.panel._listeners[0].fn = () => { throw 0; };
  const primitiveBefore = callbackDescriptors(primitive); let caught = false;
  try { dispatchUnhandledMiniPanelKey(primitive.host, plan, invalidEvent(plan), 'keydown', [], { emit() {} }); }
  catch (error) { caught = true; assert.equal(error, 0); }
  assert.equal(caught, true); assert.deepEqual(callbackDescriptors(primitive), primitiveBefore);
});
test('reusable mini audit: event/time/receiver denials do not mutate global Date/Error descriptors', () => {
  const globals = Object.getOwnPropertyDescriptors(globalThis), plan = miniId4InvalidCase();
  const fixture = fakeUnhandledHost(plan);
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, { key: '2', code: 'Digit2', repeat: false }, 'keydown', [], { emit() {} }));
  fixture.host.now = () => NaN;
  const records = [];
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records, { emit() {} }), /logical input time/);
  assert.equal(records[0].at_ms_kind, 'NaN'); assert.equal(Number.isNaN(records[0].at_ms), true);
  const wrongReceiver = fakeUnhandledHost(plan);
  wrongReceiver.panel.dispatchEvent = function (e) { this._listeners[0].fn.call({}, e); return true; };
  assert.throws(() => dispatchUnhandledMiniPanelKey(wrongReceiver.host, plan, invalidEvent(plan), 'keydown', [], { emit() {} }), /this\/args/);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'Date'), globals.Date);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'Error'), globals.Error);
});
test('reusable mini audit: original callbacks restore before logger failure and inherited returned toJSON is not invoked', () => {
  const plan = miniId4InvalidCase(), fixture = fakeUnhandledHost(plan), before = callbackDescriptors(fixture);
  const loggerError = new Error('fake logger failure'), records = [];
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', records,
    { emit() { throw loggerError; } }), error => error === loggerError);
  assert.equal(records.length, 1); assert.equal(records[0].descriptors_restored, true);
  assert.deepEqual(callbackDescriptors(fixture), before);
  let inheritedCalls = 0;
  const localPrototype = { toJSON() { inheritedCalls++; throw new Error('returned hook must not run'); } };
  const inherited = fakeUnhandledHost(plan, { controller: {
    routeKeyEvent() { return Object.assign(Object.create(localPrototype), { handled: false, action: null }); },
  } });
  dispatchUnhandledMiniPanelKey(inherited.host, plan, invalidEvent(plan), 'keydown', [], { emit: record => JSON.stringify(record) });
  assert.equal(inheritedCalls, 0);
});
test('reusable mini audit: listener accessors and readonly route descriptors are rejected without speculative callback invocation', () => {
  const plan = miniId4InvalidCase(); let getterCalls = 0;
  const fixture = fakeUnhandledHost(plan), originalListeners = fixture.panel._listeners;
  Object.defineProperty(fixture.panel, '_listeners', { configurable: true, get() { getterCalls++; return originalListeners; } });
  const receipts = [];
  assert.throws(() => dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', receipts, { emit() {} }), /listener array/);
  assert.equal(getterCalls, 0); assert.equal(receipts[0].callback_invocations, 0);
  const readonly = fakeUnhandledHost(plan), before = Object.getOwnPropertyDescriptor(readonly.controller, 'routeKeyEvent');
  Object.defineProperty(readonly.controller, 'routeKeyEvent', { ...before, writable: false });
  const expected = callbackDescriptors(readonly);
  assert.throws(() => dispatchUnhandledMiniPanelKey(readonly.host, plan, invalidEvent(plan), 'keydown', [], { emit() {} }), /writable callback/);
  assert.deepEqual(callbackDescriptors(readonly), expected);
});
test('reusable mini audit: primitive and frozen thrown values preserve emitted receipts in structured case failures', async () => {
  const plan = miniId4InvalidCase();
  for (const thrown of [null, undefined, 0, false, '', 'synthetic string failure', NaN, Infinity, 4n, Symbol('fake'),
    Object.freeze(new Error('frozen synthetic failure')), Object.freeze({ message: 'frozen plain failure' }),
    Object.preventExtensions(new Error('nonextensible synthetic failure'))]) {
    const fixture = fakeUnhandledHost(plan), printed = [];
    fixture.panel._listeners[0].fn = () => { throw thrown; };
    const before = callbackDescriptors(fixture);
    const descriptors = thrown && typeof thrown === 'object' ? Object.getOwnPropertyDescriptors(thrown) : null;
    const outcome = await collectMiniCaseResult(plan.name, receipts =>
      dispatchUnhandledMiniPanelKey(fixture.host, plan, invalidEvent(plan), 'keydown', receipts, { emit: r => printed.push(r) }));
    assert.equal(Object.hasOwn(outcome, 'value'), false);
    assert.equal(outcome.failure.case, plan.name);
    assert.equal(outcome.failure.error_kind, thrown === null ? 'null' : typeof thrown);
    assert.equal(typeof outcome.failure.error, 'string');
    if (thrown === null || (typeof thrown !== 'object' && typeof thrown !== 'function'))
      assert.equal(outcome.failure.error, String(thrown));
    assert.equal(outcome.failure.input_receipts.length, 1);
    assert.equal(outcome.failure.input_receipts[0], printed[0]);
    assert.equal(printed[0].dispatch_threw, true);
    assert.deepEqual(JSON.parse(JSON.stringify(outcome)).failure.input_receipts, printed);
    assert.deepEqual(callbackDescriptors(fixture), before);
    if (descriptors) assert.deepEqual(Object.getOwnPropertyDescriptors(thrown), descriptors);
  }
});
test('reusable mini audit: failure formatting avoids thrown getters, coercion and serialization hooks', async () => {
  let hooks = 0;
  const thrown = Object.freeze({ get stack() { hooks++; throw new Error('stack getter'); },
    get message() { hooks++; throw new Error('message getter'); },
    toString() { hooks++; throw new Error('coercion'); }, toJSON() { hooks++; throw new Error('serialization'); } });
  const opaque = new Proxy({}, { getOwnPropertyDescriptor() { throw new Error('opaque descriptor'); } });
  for (const value of [thrown, opaque, function syntheticThrown() {}]) {
    const receipt = { case: 'fake-source-only', dispatch_threw: true };
    const outcome = await collectMiniCaseResult('fake-source-only', receipts => { receipts.push(receipt); throw value; });
    assert.equal(typeof outcome.failure.error, 'string');
    assert.equal(outcome.failure.input_receipts[0], receipt);
    assert.deepEqual(JSON.parse(JSON.stringify(outcome)).failure.input_receipts, [receipt]);
  }
  assert.equal(hooks, 0);
});
test('reusable mini audit: case boundary keeps success values and handles null before any receipt without a second exception', async () => {
  const value = Object.freeze({ synthetic: true });
  assert.deepEqual(await collectMiniCaseResult('fake-success', () => value), { value });
  assert.deepEqual(await collectMiniCaseResult('fake-null', () => { throw null; }),
    { failure: { case: 'fake-null', error: 'null', error_kind: 'null' } });
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-mini-action-pixel-audit.mjs'), 'utf8');
  assert.equal(source.includes('mini_input_receipts'), false, 'thrown values are no longer mutated for the receipt side channel');
  assert.equal(source.includes('error.stack'), false, 'no unguarded case catch stack access');
  assert.match(source, /mini_audit_cli_failure: miniFailureRecord\('cli', error, \[\]\)/, 'outer CLI catch uses the same null-safe formatter');
  assert.match(source, /collectMiniCaseResult\(j\.job\.name,\s*inputReceipts => compareCase\(root, j\.job, j\.value\.native, directory, \{ allShots, inputReceipts \}\)\)/);
});
test('reusable mini audit: phase diagnostics are bounded JSON without clock or product values', () => {
  const printed = [], globals = Object.getOwnPropertyDescriptors(globalThis), caseName = miniId5InvalidCase().name;
  const phases = ['before-fingerprint-start', 'before-fingerprint-complete', 'native-case-start', 'native-case-complete',
    'web-capture-start', 'web-capture-complete', 'after-fingerprint-start', 'after-fingerprint-complete'];
  for (const phase of phases) {
    const name = phase.startsWith('native-') || phase.startsWith('web-') ? caseName : null;
    const outcome = phase === 'web-capture-complete' ? 'failure' : null;
    const record = emitMiniAuditPhase(phase, name, outcome, line => printed.push(line));
    assert.deepEqual(JSON.parse(printed.at(-1)), { mini_audit_phase: record });
    assert.ok(Buffer.byteLength(printed.at(-1)) < 200);
    assert.deepEqual(Object.keys(record), ['phase', ...(name ? ['case'] : []), ...(outcome ? ['outcome'] : [])]);
  }
  for (const args of [['unknown'], ['native-case-start'], ['before-fingerprint-start', caseName],
    ['web-capture-start', caseName, 'success'], ['web-capture-complete', caseName, 'unknown'],
    ['native-case-start', '4-' + 'x'.repeat(79)]])
    assert.throws(() => emitMiniAuditPhase(...args));
  assert.equal(printed.length, phases.length);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'Date'), globals.Date);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'Error'), globals.Error);
});
test('reusable mini audit: phase calls bracket CLI fingerprint and case operations without changing recipes', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-mini-action-pixel-audit.mjs'), 'utf8');
  const main = source.slice(source.indexOf('async function main() {'));
  const index = text => { const at = main.indexOf(text); assert.ok(at >= 0, text); return at; };
  assert.ok(index("emitMiniAuditPhase('before-fingerprint-start')") < index('const before = fingerprint(root)'));
  assert.ok(index('const before = fingerprint(root)') < index("emitMiniAuditPhase('before-fingerprint-complete')"));
  assert.ok(index("emitMiniAuditPhase('native-case-start', plan.name)") < index('if (cached)'));
  assert.ok(index('verifyNativeCommands(native, commands)') < index("emitMiniAuditPhase('native-case-complete', plan.name)"));
  assert.ok(index("emitMiniAuditPhase('web-capture-start', j.job.name)") < index('const outcome = await collectMiniCaseResult'));
  assert.ok(index('const outcome = await collectMiniCaseResult') < index("emitMiniAuditPhase('web-capture-complete', j.job.name, outcome.failure ? 'failure' : 'success')"));
  assert.ok(index("emitMiniAuditPhase('after-fingerprint-start')") < index('const after = fingerprint(root)'));
  assert.ok(index('const after = fingerprint(root)') < index("emitMiniAuditPhase('after-fingerprint-complete')"));
});
test('mini action plans cover seven components plus explicit wrong answers, without result acknowledgement', () => {
  const cases = miniActionCases(); assert.equal(cases.length, 11); assert.equal(new Set(cases.map(p => p.name)).size, 11);
  assert.deepEqual([...new Set(cases.map(p => p.id))], [0, 1, 2, 3, 4, 5, 6]);
  for (const p of cases) {
    const c = miniActionCommands(p); assert.equal(p.ops[0].key, 53);
    assert.equal(c.filter(r => r.frame).length, 1 + p.ops.reduce((n, o) => n + o.frames, 0));
    assert.equal(c.filter(r => r.call === 'MiniGame_Process' || r.call === 'MiniGame_Render').length, 0);
    assert.equal(c.filter(r => r.write || r.supplied_state).length, 0);
    assert.equal(c.filter(r => r.call === 'MainFrame_Process').length, c.filter(r => r.frame).length);
    assert.equal(c.filter(r => r.call === 'MainFrame_Render').length, c.filter(r => r.frame).length);
    assert.ok(c.findIndex(r => r.call === 'MiniGame_KeyReleased') < c.findIndex(r => r.call === 'MainFrame_KeyPressed'));
    const clocks = c.filter(r => r.clock_ms !== undefined).map(r => r.clock_ms);
    if (p.name === '2-wrong-answer') assert.deepEqual(clocks, [100000, 100050, 100105, 100160]);
    else assert.ok(clocks.every((t, i) => i === 0 || t - clocks[i - 1] === 55));
  }
});
test('ID2 phase-qualified wrong-answer recipe adds only three separate counter reads and exact due clocks', () => {
  const plan = miniActionCases().find(p => p.name === '2-wrong-answer'), commands = miniActionCommands(plan);
  assert.equal(commands.filter(c => c.frame).length, 3);
  assert.deepEqual(commands.filter(c => c.read?.symbol === 'mainFrame'),
    Array.from({ length: 3 }, () => ({ read: { symbol: 'mainFrame', size: 4 } })));
  assert.deepEqual(commands.filter(c => c.clock_ms !== undefined).map(c => c.clock_ms), [100000, 100050, 100105, 100160]);
  let clock = 100000;
  const captures = [], calls = [];
  commands.forEach((command, index) => {
    if (command.clock_ms !== undefined) clock = command.clock_ms;
    if (command.call) calls.push([command.call, clock]);
    if (command.frame) {
      captures.push([command.frame, clock]);
      assert.deepEqual(commands.slice(index - 4, index), [
        { read: { symbol: '_iCurMiniIdx', size: 1 } },
        { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 } },
        { read_heap: { symbol: '_iIDMiniPuz', allocation_size: 10, size: 10 } },
        { read: { symbol: 'mainFrame', size: 4 } },
      ]);
    }
  });
  assert.deepEqual(captures, [['intro', 100050], ['op-0-frame-0', 100105], ['op-1-frame-0', 100160]]);
  assert.deepEqual(calls.filter(([name]) => name === 'MainFrame_Process' || name === 'MainFrame_Render'),
    [100050, 100105, 100160].flatMap(time => [['MainFrame_Process', time], ['MainFrame_Render', time]]));
  assert.equal(commands.some(c => c.write || c.supplied_state), false);
  for (const change of [{ id: 1 }, { step_ms: 54 }, { ops: [{ key: 53, frames: 2 }, { key: -5, frames: 1 }] }])
    assert.throws(() => miniActionCommands({ ...plan, ...change }), /exact ID2 phase-qualified recipe/);
});

test('ID2 phase-qualified recipe preserves all other cold clocks and the retained ID1 empty recipe exactly', () => {
  const plans = [...miniActionCases(), ...miniIdleCases(), miniId4InvalidCase(), miniId5InvalidCase()]
    .filter(p => p.name !== '2-wrong-answer');
  for (const plan of plans) {
    const commands = miniActionCommands(plan), clocks = commands.filter(c => c.clock_ms !== undefined).map(c => c.clock_ms);
    assert.equal(clocks[0], 100000);
    assert.ok(clocks.every((time, i) => i === 0 || time - clocks[i - 1] === plan.step_ms));
    assert.equal(commands.some(c => c.read?.symbol === 'mainFrame'), false);
    commands.forEach((command, index) => { if (command.frame) {
      assert.equal(commands[index - 3].read.symbol, '_iCurMiniIdx');
      assert.equal(commands[index - 2].read_heap.symbol, '_iIDMiniInfo');
      assert.ok(commands[index - 1].read_heap);
    } });
  }
  const empty = miniActionCommands({ id: 1, ops: [] });
  assert.deepEqual(empty.slice(empty.findIndex(c => c.clock_ms !== undefined)), [
    { clock_ms: 100000 }, { call: 'onMsgLoadMap', args: [19] },
    { call: 'MiniGame_LoadMiniGame', args: [1] }, { call: 'MiniGame_LoadRes' }, { call: 'MiniGame_SetElementFunc' },
    { call: 'MiniGame_KeyReleased', args: [-3] }, { call: 'MainFrame_Process' }, { call: 'MainFrame_Render' },
    { read: { symbol: '_iCurMiniIdx', size: 1 } },
    { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 } },
    { read_heap: { symbol: '_iIDMiniDry', allocation_size: 392, size: 165 } }, { frame: 'intro' },
  ]);
});

test('ID2 phase-qualified decoder keeps three mini reads strict and requires each separate raw counter witness', () => {
  // Synthetic observation slots test decoding only, not native execution or pixels.
  const plan = miniActionCases().find(p => p.name === '2-wrong-answer');
  const labels = ['intro', 'op-0-frame-0', 'op-1-frame-0'];
  const clocks = [100050, 100105, 100160];
  const observations = labels.flatMap((label, index) => {
    const info = Buffer.alloc(13); info[12] = [0, 255, 3][index];
    const counter = Buffer.alloc(4); counter.writeUInt32LE(index + 1);
    return [{ clock_ms: clocks[index] },
      { read: { symbol: '_iCurMiniIdx', size: 1 }, hex: '02' },
      { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 }, allocation_size: 24, pointer: 0x30000000, hex: info.toString('hex') },
      { read_heap: { symbol: '_iIDMiniPuz', allocation_size: 10, size: 10 }, allocation_size: 10, pointer: 0x30000020, hex: '06000501040203076300' },
      { read: { symbol: 'mainFrame', size: 4 }, hex: counter.toString('hex') }, { frame: label }];
  });
  const decoded = miniStateFrames({ observations }, 2, { wrongAnswerPhase: true });
  assert.deepEqual(decoded.map(row => row.state.popup), [0, -1, 3]);
  decoded.forEach((row, index) => {
    const expected = { clock_ms: clocks[index], mainFrame: index + 1 };
    assert.deepEqual(row.capture_phase, expected);
    assert.deepEqual(guardMiniWrongAnswerCapturePhase(plan, row.frame.frame, index, row.capture_phase, { ...expected }),
      { native: expected, web: expected, matched: true });
  });
  assert.throws(() => miniStateFrames({ observations }, 2), 'legacy decoder must not silently allow a fourth state read');
  assert.throws(() => miniStateFrames({ observations }, 1, { wrongAnswerPhase: true }));
  for (const mutate of [
    rows => rows.splice(4, 1),
    rows => rows.splice(4, 0, structuredClone(rows[4])),
    rows => rows[4].read.size = 3,
    rows => rows[4].hex = '010000',
    rows => rows.splice(0, 1),
    rows => rows.splice(4, 0, structuredClone(rows[3])),
  ]) {
    const bad = structuredClone(observations); mutate(bad);
    assert.throws(() => miniStateFrames({ observations: bad }, 2, { wrongAnswerPhase: true }));
  }
  const legacy = observations.filter(row => row.read?.symbol !== 'mainFrame');
  assert.equal(miniStateFrames({ observations: legacy }, 2).some(row => Object.hasOwn(row, 'capture_phase')), false);
});

test('ID2 phase-qualified capture refuses same-state clock or global-counter drift without nearest-frame correction', () => {
  const plan = miniActionCases().find(p => p.name === '2-wrong-answer');
  const correct = { clock_ms: 100050, mainFrame: 1 };
  for (const changed of [{ clock_ms: 100000, mainFrame: 1 }, { clock_ms: 100050, mainFrame: 2 },
    { clock_ms: 100050, mainFrame: NaN }, { clock_ms: 100050 }]) {
    assert.throws(() => guardMiniWrongAnswerCapturePhase(plan, 'intro', 0, changed, correct));
    assert.throws(() => guardMiniWrongAnswerCapturePhase(plan, 'intro', 0, correct, changed));
  }
  assert.throws(() => guardMiniWrongAnswerCapturePhase(plan, 'op-0-frame-0', 0, correct, correct));
  assert.throws(() => guardMiniWrongAnswerCapturePhase(plan, 'intro', 3, correct, correct));
  assert.equal(guardMiniWrongAnswerCapturePhase({ ...plan, name: '2-solution' }, 'intro', 0, undefined, undefined), null);
});

test('semantic arrow mapping preserves puzzle numeric cells, popup OK and the documented PC convention', () => {
  assert.equal(browserKey(1, 50, -1).key, 'ArrowUp'); assert.equal(browserKey(4, 56, -1).key, 'ArrowDown');
  assert.equal(browserKey(2, 50, -1).key, '2'); assert.equal(browserKey(2, 53, -1).key, '5');
  assert.equal(browserKey(2, 53, 0).key, 'Enter'); assert.equal(browserKey(2, -5, -1).key, 'Enter');
  assert.equal(browserKey(3, 42, -1).key, '*'); assert.equal(browserKey(3, -16, -1).key, 'Escape');
});

test('idle phase cases use real frames without synthetic keys or extra process calls', () => {
  for(const plan of miniIdleCases()) {
    const commands = miniActionCommands(plan);
    assert.equal(commands.filter(c=>c.frame).length, 26);
    assert.deepEqual(commands.filter(c=>c.call==='MainFrame_KeyPressed').map(c=>c.args), [[53]]);
    assert.deepEqual(commands.filter(c=>c.call==='MainFrame_KeyReleased').map(c=>c.args), [[53]]);
    assert.equal(commands.filter(c=>c.call==='MainFrame_Render').length, 26);
    assert.equal(commands.filter(c=>c.call==='MainFrame_Process').length, 26);
    assert.equal(commands.some(c=>c.write), false);
  }
});
test('observed mini state decodes original signed popup and refuses missing/incorrect evidence', () => {
  const info = Buffer.alloc(13); info[12] = 255;
  assert.deepEqual(projectNativeMini(6, info.toString('hex'), '02040105000000'), { id: 6, popup: -1, selectedDigit: 2, digits: [4, 1, 5] });
  assert.throws(() => projectNativeMini(6, '', '02040105000000'));
  assert.throws(() => miniStateFrames({ observations: [{ frame: 'missing' }] }, 0));
});
test('native reuse rejects nonterminal status, runtime drift, reordered reads and changed input clocks', () => {
  const commands = [{ clock_ms: 100055 }, { call: 'MiniGame_KeyPressed', args: [53] }, { read: { symbol: '_iCurMiniIdx', size: 1 } }];
  const good = { status: 'CALLS_RETURNED', error: null, runtime_before: { x: 1 }, runtime_after: { x: 1 },
    calls: [{ name: 'MiniGame_KeyPressed', args: [53], at_ms: 100055 }],
    observations: [{ clock_ms: 100055 }, { call: 'MiniGame_KeyPressed', r0: 0 }, { read: commands[2].read, hex: '01' }] };
  verifyNativeCommands(good, commands);
  for (const change of [n => n.status = 'INCOMPLETE', n => n.runtime_after.x++, n => n.observations.reverse(),
    n => n.calls[0].at_ms++, n => n.calls[0].args[0]++, n => n.observations[2].hex = '0001']) {
    const n = structuredClone(good); change(n); assert.throws(() => verifyNativeCommands(n, commands));
  }
});
test('single frame helper does not turn 55ms into two render acknowledgements', async () => {
  const m = await loadMiniExitModules(root), env = createMiniExitDom(root), host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const h = createMiniExitHost(host, m, env, 0); let renders = 0;
  try {
    const mini = h.mounted.session, original = mini.didRender.bind(mini);
    mini.didRender = (...args) => { renders++; return original(...args); };
    h.advanceFrame(0); assert.equal(renders, 1); assert.equal(h.now(), 100050);
    h.click('확인'); h.advanceFrame(55); assert.equal(renders, 2); assert.equal(h.now(), 100105);
    h.advance(55); assert.equal(renders, 4); assert.equal(h.now(), 100160);
    assert.throws(() => h.advanceFrame(251)); assert.throws(() => h.advanceFrame(-1));
  } finally { h.close(); env.restore(); }
});

test('native reuse compares watch commands exactly rather than discarding observation slots', () => {
  const good = { status: 'CALLS_RETURNED', error: null, runtime_before: {}, runtime_after: {}, calls: [],
    observations: [{ watch: 'EventMgr_onFunctions' }] };
  verifyNativeCommands(good, [{ watch: 'EventMgr_onFunctions' }]);
  assert.throws(() => verifyNativeCommands(good, [{ watch: 'different' }]));
  assert.throws(() => verifyNativeCommands({ ...good, observations: [{ watch: 'EventMgr_onFunctions', unexpected: true }] }, [{ watch: 'EventMgr_onFunctions' }]));
});
test('outer-art control cannot erase a later slate cancel icon by clearing the outer bands', () => {
  const draws = [], ui = []; ui[hud.HUD_CHILD_DECO] = 'deco'; ui[hud.HUD_CHILD_RULE] = 'rule';
  paintOuterArtControl({ drawImage: (...a) => draws.push(a), fillRect: () => assert.fail('no band clears in this control') }, ui, hud);
  assert.equal(draws.filter(d => d[0] === 'deco').length, hud.HUD_DECO_COUNT * hud.HUD_DECO_Y.length);
  assert.equal(draws.filter(d => d[0] === 'rule').length, hud.HUD_RULE_POS.length);
});

test('pixel audit sends actual panel key events and rejects swallowed keydown', () => {
  const received = [], panel = { className: 'mg-root', dispatchEvent(e) { received.push(e); if(e.type==='keydown')e.preventDefault(); } };
  const host = { walk: pred => pred(panel) ? [panel] : [] };
  assert.equal(dispatchMiniPanelKey(host, { key:'5', code:'Digit5' }, 'keydown'), true);
  assert.equal(dispatchMiniPanelKey(host, { key:'5', code:'Digit5' }, 'keyup'), false);
  assert.deepEqual(received.map(e=>[e.type,e.key,e.bubbles]), [['keydown','5',true],['keyup','5',true]]);
  panel.dispatchEvent = () => {};
  assert.throws(()=>dispatchMiniPanelKey(host, {key:'5'}, 'keydown'), /unhandled mounted/);
  assert.throws(()=>dispatchMiniPanelKey({walk:()=>[]}, {key:'5'}, 'keydown'), /actual mounted/);
});

test('RGBA export control exposes channel differences hidden by repacking to RGB565', () => {
  const native = Buffer.alloc(240 * 400 * 2), rgba = new Uint8ClampedArray(240 * 400 * 4);
  for(let i=3;i<rgba.length;i+=4)rgba[i]=255;
  assert.deepEqual(compareExpanded565(native,rgba), {different_pixels:0,max_channel_delta:0});
  rgba[0]=7; rgba[1]=3; rgba[2]=7;
  assert.equal(((rgba[0]>>3)<<11)|((rgba[1]>>2)<<5)|(rgba[2]>>3),0);
  assert.deepEqual(compareExpanded565(native,rgba), {different_pixels:1,max_channel_delta:7});
  rgba[3]=254;
  assert.equal(compareExpanded565(native,rgba).different_pixels,1);
  native.writeUInt16LE(0xffff,0); rgba.set([255,255,255,255]);
  assert.deepEqual(compareExpanded565(native,rgba), {different_pixels:0,max_channel_delta:0});
  assert.throws(()=>compareExpanded565(Buffer.alloc(0),rgba));
});
test('native heap observation validates global pointer, exact allocator extent and bounds without writes', () => {
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const script = `import sys
sys.path.insert(0, sys.argv[1])
from rop1_native_cpu import NativePack1
n = NativePack1.__new__(NativePack1)
n.symbol_info = {'ptr': ('STT_OBJECT', 4), 'small': ('STT_OBJECT', 1), 'func': ('STT_FUNC', 99)}
n.symbols = {'ptr': 4096, 'small': 8192, 'func': 12288}
n.allocations = {0x30000000: 8}
n.read_u32 = lambda p: 0x30000000
class CPU:
 def mem_read(self, p, size):
  assert p == 0x30000000
  return bytes(range(size))
n.cpu = CPU()
good = {'symbol': 'ptr', 'allocation_size': 8, 'size': 7}
assert n.read_heap(good)['hex'] == '00010203040506'
for bad in [dict(good, size=9), dict(good, size=True), dict(good, allocation_size=7), dict(good, symbol='small'), dict(good, symbol='func'), dict(good, address=0)]:
 try: n.read_heap(bad)
 except ValueError: pass
 else: raise AssertionError(bad)
n.read_u32 = lambda p: 0
try: n.read_heap(good)
except ValueError: pass
else: raise AssertionError('null accepted')
print('bounded read-only heap tests passed')`;
  assert.match(execFileSync(python, ['-c', script, resolve(root, 'tools/rop-audit')], { encoding: 'utf8', windowsHide: true }), /passed/);
});
