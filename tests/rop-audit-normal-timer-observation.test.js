// Pure/inert actual host wiring checks; no app boot, gameplay, CPU guest or pixel proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { parse } from 'acorn';
import { normalHostTimerObservation } from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';

const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const copy = value => JSON.parse(JSON.stringify(value));
function nodes(node, predicate) {
  const found = [];
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (value.type && predicate(value)) found.push(value);
    for (const [key, child] of Object.entries(value)) if (!['start', 'end'].includes(key)) {
      if (Array.isArray(child)) child.forEach(visit); else if (child?.type) visit(child);
    }
  };
  visit(node); return found;
}
function actualArrow(name) {
  const found = nodes(ast, n => n.type === 'VariableDeclarator' && n.id.name === name && n.init?.type === 'ArrowFunctionExpression');
  assert.equal(found.length, 1); return found[0].init;
}
const timer = () => ({ running: true, endsAt: 1300, remainingMs: 900, minutes: 5 });
function harness({ firstEnding = true, timerRun = timer() } = {}) {
  let reads = 0, snapshots = 0;
  const rgba = Buffer.alloc(384000), image = { path: '/inert-existing-frame.png', bytes: 1, sha256: 'a'.repeat(64) };
  const canvas = { hidden: false, getContext: () => ({ getImageData: () => ({ data: rgba }) }) };
  const document = { getElementById: () => null, querySelectorAll: () => [], activeElement: null };
  const state = { screen: 'game', request: 2, session_id: 1, snapshot: { mapId: 19, wait: null }, mini: null, page: 0, reveal: 0 };
  const records = [], report = { rows: [], receipts: [] };
  const context = { assert, Buffer, sha, normalHostTimerObservation, report, firstEnding, earned: true,
    owner: { timerRun, canvas, pagesCache: null }, clock: { now: () => { reads++; return 1000; } },
    check: () => {}, boundedLabel: () => {}, snapshot: () => { snapshots++; return copy(state); },
    currentCanvas: () => canvas, visible: node => Boolean(node), saved: new Map([[sha(rgba), image]]),
    stage: 'inert-timer-observation', pulseCount: 1, inputCount: 2, evidenceOrder: 0,
    compositionObserver: null, env: { dom: { document } }, dom: { document }, inputNodeInfo: () => ({ node_id: null }),
    surfaceInfo: () => null, plain: copy, freezeCopy: value => Object.freeze(copy(value)),
    record: (kind, data) => { records.push({ kind, ...copy(data) }); },
    writeFileSync: () => { throw Error('No writes allowed by inert wiring test'); } };
  const run = name => vm.runInNewContext('(' + source.slice(actualArrow(name).start, actualArrow(name).end) + ')', context)('inert');
  return { run, report, records, timerRun, reads: () => reads, snapshots: () => snapshots };
}

test('host timer observation preserves exact detached primitives and the caller timestamp', () => {
  const live = timer(), result = normalHostTimerObservation(live, 1000);
  assert.deepEqual(result, { clock_ms: 1000, running: true, endsAt: 1300, remainingMs: 900, minutes: 5 });
  assert.notEqual(result, live); assert.equal(Object.isFrozen(result), true);
  for (const field of Object.values(Object.getOwnPropertyDescriptors(result))) {
    assert.ok(Object.hasOwn(field, 'value')); assert.equal(field.get, undefined); assert.equal(field.set, undefined);
    assert.ok(['number', 'boolean'].includes(typeof field.value));
  }
  live.running = false; live.endsAt = 4000; live.remainingMs = 2; live.minutes = 1;
  assert.deepEqual(result, { clock_ms: 1000, running: true, endsAt: 1300, remainingMs: 900, minutes: 5 });
  assert.throws(() => { result.remainingMs = 3; }, TypeError); assert.equal(live.remainingMs, 2);
});

test('paused stale deadline and unarmed zero stay literal, never recomputed or normalized', () => {
  assert.deepEqual(normalHostTimerObservation({ running: false, endsAt: 200, remainingMs: 77, minutes: 5 }, 1000),
    { clock_ms: 1000, running: false, endsAt: 200, remainingMs: 77, minutes: 5 });
  assert.deepEqual(normalHostTimerObservation({ running: false, endsAt: 0, remainingMs: 0, minutes: 0 }, 0),
    { clock_ms: 0, running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
  assert.equal(normalHostTimerObservation({ running: false, endsAt: 0, remainingMs: 12, minutes: 0 }, 500).remainingMs, 12,
    'Existing restored-state values must not be inferred from minutes');
});

test('missing, nonobject and inherited timer fields fail closed', () => {
  for (const value of [null, undefined, 5, 'timer', [], () => {}, {}, Object.create(timer())])
    assert.throws(() => normalHostTimerObservation(value, 1000));
  for (const name of ['running', 'endsAt', 'remainingMs', 'minutes']) {
    const value = timer(); delete value[name]; assert.throws(() => normalHostTimerObservation(value, 1000));
  }
});

test('accessors fail closed without invocation and unrelated methods/getters never escape', () => {
  let invoked = 0;
  for (const name of ['running', 'endsAt', 'remainingMs', 'minutes']) for (const mode of ['get', 'set']) {
    const value = timer(); Object.defineProperty(value, name, { [mode]: () => { invoked++; throw Error('Must not execute'); } });
    assert.throws(() => normalHostTimerObservation(value, 1000), /Own primitive/);
  }
  const value = timer(); Object.defineProperty(value, 'remaining', { get() { invoked++; throw Error('Must not execute'); } });
  value.pause = () => { invoked++; }; value.resume = () => { invoked++; };
  assert.deepEqual(Object.keys(normalHostTimerObservation(value, 1000)), ['clock_ms', 'running', 'endsAt', 'remainingMs', 'minutes']);
  assert.equal(invoked, 0);
});

test('invalid primitive types, nonfinite values, negative values and invalid clocks fail closed without coercion', () => {
  for (const value of [0, 1, null, 'true', {}, new Boolean(true)]) assert.throws(() => normalHostTimerObservation({ ...timer(), running: value }, 1000));
  for (const name of ['endsAt', 'remainingMs', 'minutes']) for (const value of [null, undefined, '1', NaN, Infinity, -Infinity, -1, 1n, {}])
    assert.throws(() => normalHostTimerObservation({ ...timer(), [name]: value }, 1000));
  assert.throws(() => normalHostTimerObservation({ ...timer(), minutes: 1.5 }, 1000));
  const noCoercion = { valueOf() { throw Error('Do not coerce'); }, toString() { throw Error('Do not stringify'); } };
  for (const clock of [undefined, null, '1000', NaN, Infinity, -1, noCoercion]) assert.throws(() => normalHostTimerObservation(timer(), clock));
});

test('actual cross-realm data object is admitted without exposing realm object identity', () => {
  const live = vm.runInNewContext('({ running: false, endsAt: 123, remainingMs: 45, minutes: 5 })');
  const result = normalHostTimerObservation(live, 200);
  assert.equal(Object.getPrototypeOf(result), Object.prototype); assert.notEqual(Object.getPrototypeOf(live), Object.prototype);
  assert.deepEqual(result, { clock_ms: 200, running: false, endsAt: 123, remainingMs: 45, minutes: 5 });
});

test('actual capture wiring reuses its existing clock read and retains a detached timer snapshot', () => {
  const h = harness(); h.run('capture');
  assert.equal(h.reads(), 1); assert.equal(h.snapshots(), 1); assert.equal(h.report.rows.length, 1);
  const row = h.report.rows[0]; assert.equal(row.host_timer.clock_ms, row.clock_ms);
  assert.deepEqual(copy(row.host_timer), { clock_ms: 1000, ...timer() });
  h.timerRun.endsAt = 0; assert.equal(row.host_timer.endsAt, 1300);
});

test('actual read-only earned observation wiring reuses its clock and records detached primitives', () => {
  const h = harness(), observed = h.run('observeEarned');
  assert.equal(h.reads(), 1); assert.equal(h.snapshots(), 1); assert.equal(h.records.length, 1);
  assert.equal(h.records[0].kind, 'earned-read-only-observation');
  assert.equal(observed.host_timer.clock_ms, observed.clock_ms);
  assert.deepEqual(copy(observed.host_timer), { clock_ms: 1000, ...timer() });
  h.timerRun.remainingMs = 7; assert.equal(observed.host_timer.remainingMs, 900); assert.equal(h.records[0].observation.host_timer.remainingMs, 900);
});

test('both actual observation paths fail closed for missing or accessor-backed timers', () => {
  for (const name of ['capture', 'observeEarned']) {
    const missing = harness({ timerRun: null }); assert.throws(() => missing.run(name), /timerRun object/);
    assert.equal(missing.report.rows.length, 0); assert.equal(missing.records.length, 0);
    const bad = timer(); Object.defineProperty(bad, 'running', { get() { throw Error('Accessor executed'); } });
    const h = harness({ timerRun: bad }); assert.throws(() => h.run(name), /Own primitive/);
    assert.equal(h.report.rows.length, 0); assert.equal(h.records.length, 0);
  }
});

test('older profile record shapes stay unchanged and do not read host timer fields', () => {
  const h = harness({ firstEnding: false, timerRun: null }); h.run('capture'); const observed = h.run('observeEarned');
  assert.equal(Object.hasOwn(h.report.rows[0], 'host_timer'), false); assert.equal(Object.hasOwn(observed, 'host_timer'), false);
  assert.equal(h.reads(), 2);
});

test('actual wiring adds no clock calls and the timer copier has no game, clock or accessor calls', () => {
  const clockCalls = node => nodes(node, n => n.type === 'CallExpression' && n.callee.type === 'MemberExpression'
    && n.callee.object.name === 'clock' && n.callee.property.name === 'now');
  assert.equal(clockCalls(actualArrow('capture')).length, 3, 'Same legacy two conditional checks plus one capture timestamp');
  assert.equal(clockCalls(actualArrow('observeEarned')).length, 1, 'Same legacy observation timestamp');
  const helper = ast.body.find(n => n.type === 'ExportNamedDeclaration' && n.declaration?.id?.name === 'normalHostTimerObservation').declaration;
  const calls = nodes(helper, n => n.type === 'CallExpression');
  const allowed = new Set(['assert.ok', 'assert.equal', 'Array.isArray', 'Number.isFinite', 'Number.isInteger', 'Object.getOwnPropertyDescriptors', 'Object.hasOwn', 'Object.freeze']);
  for (const call of calls) assert.ok(allowed.has(source.slice(call.callee.start, call.callee.end)), 'No game/clock/coercion call in passive copier');
  assert.equal(clockCalls(helper).length, 0);
});
