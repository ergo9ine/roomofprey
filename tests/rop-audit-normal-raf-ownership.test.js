// Synthetic modules only. No actual app/game, VM product module, Canvas or oracle.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { Session } from 'node:inspector';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (typeof vm.SourceTextModule !== 'function') {
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
import { createNormalRealm, rafOwnershipSites, NORMAL_APP_OBSERVER } from '../tools/rop-audit/rop1-normal-realm.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const MINI = `
const defaultScheduler = () => {
  const raf = globalThis.requestAnimationFrame?.bind(globalThis);
  const caf = globalThis.cancelAnimationFrame?.bind(globalThis);
  return { requestFrame: raf, cancelFrame: caf };
};
export function createMiniGameController() {
  const scheduler = defaultScheduler();
  return {
    _frameId: null, count: 0,
    _frame(t) { this._frameId = null; this.count++; this.last = t; this._schedule(); },
    _schedule() { if (this._frameId === null) this._frameId = scheduler.requestFrame((t) => this._frame(t)); },
    _stopFrames() { if (this._frameId !== null) { scheduler.cancelFrame(this._frameId); this._frameId = null; } },
    unknown() { return scheduler.requestFrame((t) => this._frame(t)); },
  };
}
export const makeController = createMiniGameController;
`;
const APP = `
import { makeController } from './minigames/controller.js';
export const controller = makeController(), calls = [];
export let stopMini = false;
export function setStop() { stopMini = true; }
export function frameLoop(t) { calls.push([t, Date.now()]); if (stopMini) controller._stopFrames(); requestAnimationFrame(frameLoop); }
export async function boot() { await Promise.resolve(); return requestAnimationFrame(frameLoop); }
export const requestProvider = globalThis.requestAnimationFrame, cancelProvider = globalThis.cancelAnimationFrame;
export function unknown() { return requestAnimationFrame(frameLoop); }
export function appCancel(id) { return cancelAnimationFrame(id); }
export function evalDenied() { return new Function('return 1')(); }
`;

function queue() {
  let next = 0; const pending = new Map(), events = [], callbacks = [];
  const capability = {
    request(role, callback, ownership) {
      const id = ++next; pending.set(id, { role, callback });
      events.push({ kind: 'raf-request', id, role, ownership: structuredClone(ownership) });
      callbacks.push(callback); return id;
    },
    cancel(id, ownership) {
      const old = pending.get(id); pending.delete(id);
      events.push({ kind: 'raf-cancel', id, role: old?.role ?? null, ownership: structuredClone(ownership) });
    },
  };
  function pulse(time) {
    const started = [...pending.keys()], ran = [], cancelled = [];
    for (const id of started) {
      const row = pending.get(id);
      if (!row) { cancelled.push(id); continue; }
      pending.delete(id); events.push({ kind: 'raf-callback', id, role: row.role });
      row.callback(time); ran.push({ id, role: row.role });
    }
    return { started, ran, cancelled, pending: [...pending].map(([id, row]) => ({ id, role: row.role })) };
  }
  return { capability, pending, events, callbacks, pulse };
}
let sequence = 0;
function fixture(t, sources = { 'app.js': APP, 'minigames/controller.js': MINI }, options = {}) {
  const root = resolve('scratch', 'normal-raf-owned-synthetic-' + ++sequence), sourceRoot = resolve(root, 'src');
  const files = new Map(Object.entries(sources).map(([name, source]) => [resolve(sourceRoot, name), Buffer.from(source)]));
  const q = queue(), observations = [];
  const realm = createNormalRealm({ root, readSource(path) { assert.ok(files.has(path)); return files.get(path); },
    platform: {}, bridge: false, observe: row => observations.push(row), frameQueue: q.capability, ...options });
  t.after(() => { if (!realm.summary().closed) realm.close(); });
  return { realm, q, root, sourceRoot, files, observations, path: name => resolve(sourceRoot, name) };
}
const rows = (realm, kind) => realm.rafLedger().filter(row => row.kind === kind);

async function compileSyntheticInspectorScript(contextId, identifier) {
  const session = new Session(); session.connect();
  const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, value) => error ? reject(error) : resolve(value)));
  try {
    await post('Runtime.enable');
    const result = await post('Runtime.compileScript', { expression: 'void 0', sourceURL: identifier, persistScript: true, executionContextId: contextId });
    assert.ok(result.scriptId && !result.exceptionDetails, 'Only compile a synthetic inert script; no product execution');
  } finally { session.disconnect(); }
}

test('Inspector compilation admits a clockless app and unused controller before any RAF call', async t => {
  const app = APP.replace('calls.push([t, Date.now()])', 'calls.push([t])');
  const f = fixture(t, { 'app.js': app, 'minigames/controller.js': MINI }), entry = await f.realm.evaluateEntry();
  const receipts = f.realm.rafScriptReceipts(); assert.equal(receipts.length, 2);
  assert.deepEqual(receipts.map(row => row.identifier), [pathToFileURL(f.path('app.js')).href, pathToFileURL(f.path('minigames/controller.js')).href]);
  assert.deepEqual(receipts.map(row => row.source_sha256), [sha(app), sha(MINI)]);
  assert.deepEqual(receipts.map(row => row.compiled_sha256), [sha(app), sha(MINI)]);
  assert.notEqual(receipts[0].script_id, receipts[1].script_id); assert.equal(receipts[0].execution_context_id, receipts[1].execution_context_id);
  assert.equal(f.realm.summary().reads, 0); assert.deepEqual(f.realm.rafLedger(), [], 'Admission must not be derived from operation receipts');
  await entry.boot(); entry.controller._schedule();
  for (const row of rows(f.realm, 'raf-owner-request')) {
    const compiled = receipts.find(record => record.identifier === row.ownership.identifier);
    assert.equal(row.ownership.script_id, compiled.script_id); assert.equal(row.ownership.execution_context_id, compiled.execution_context_id);
    assert.equal(row.ownership.compiled_sha256, compiled.compiled_sha256);
  }
  assert.equal(f.realm.summary().reads, 0);
});

test('RAF Inspector admission snapshots cannot mutate retained records and survive close as saved metadata', async t => {
  const f = fixture(t); await f.realm.evaluateEntry();
  const original = f.realm.rafScriptReceipts(), modified = f.realm.rafScriptReceipts();
  modified[0].script_id = '999999'; modified[0].source_sha256 = '0'.repeat(64); modified.push({ identifier: 'spoof' });
  assert.deepEqual(f.realm.rafScriptReceipts(), original); f.realm.close(); assert.deepEqual(f.realm.rafScriptReceipts(), original);
  assert.equal(f.realm.summary().security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX');
});

test('disabled RAF compilation admission is empty even for evaluated app/controller modules', async t => {
  const f = fixture(t, undefined, { frameQueue: undefined }); assert.deepEqual(f.realm.rafScriptReceipts(), []);
  await f.realm.evaluateEntry(); assert.deepEqual(f.realm.rafScriptReceipts(), []); f.realm.close(); assert.deepEqual(f.realm.rafScriptReceipts(), []);
});

test('unloaded fixed owner is not replaced by an invented compiler receipt', async t => {
  const f = fixture(t, { 'app.js': 'export function frameLoop() { requestAnimationFrame(frameLoop); } export function boot() { return requestAnimationFrame(frameLoop); }' });
  assert.deepEqual(f.realm.rafScriptReceipts(), []); await f.realm.evaluateEntry();
  assert.equal(f.realm.rafScriptReceipts().length, 1); assert.equal(f.realm.rafScriptReceipts()[0].identifier, pathToFileURL(f.path('app.js')).href);
});

test('unknown fixed-owner script in the private context fails compiler admission closed', async t => {
  const f = fixture(t, { 'app.js': 'export const unused = 1;' }); await f.realm.evaluateEntry();
  const before = f.realm.rafScriptReceipts();
  await compileSyntheticInspectorScript(before[0].execution_context_id, pathToFileURL(f.path('minigames/controller.js')).href);
  assert.throws(() => f.realm.rafScriptReceipts(), /Unknown fixed RAF script compilation/);
  assert.deepEqual(f.realm.rafLedger(), []); assert.equal(f.realm.summary().reads, 0);
});

test('duplicate or mismatched fixed-owner compilation cannot be selected from the private context', async t => {
  const f = fixture(t); await f.realm.evaluateEntry(); const before = f.realm.rafScriptReceipts();
  await compileSyntheticInspectorScript(before[0].execution_context_id, before[0].identifier);
  assert.throws(() => f.realm.rafScriptReceipts(), /Exactly one Inspector compilation for the original RAF module/);
  assert.deepEqual(f.realm.rafLedger(), []); assert.equal(f.realm.summary().reads, 0);
});

test('fixed AST RAF sites admit only exact app and controller operation shapes', () => {
  assert.deepEqual(rafOwnershipSites(APP, 'app.js').map(row => [row.operation, row.role, row.function_name]),
    [['request', 'app', 'frameLoop'], ['request', 'app', 'boot']]);
  assert.deepEqual(rafOwnershipSites(MINI, 'minigames/controller.js').map(row => [row.operation, row.role, row.function_name]),
    [['request', 'imported-mini', '_schedule'], ['cancel', 'imported-mini', '_stopFrames']]);
  assert.deepEqual(rafOwnershipSites(APP, 'other/app.js'), []);
  assert.deepEqual(rafOwnershipSites(MINI, 'minigames/other.js'), []);
  for (const row of rafOwnershipSites(MINI, 'minigames/controller.js')) {
    assert.equal(row.sha256, sha(MINI.slice(row.start, row.end)));
    assert.equal(row.call_line, row.line); assert.ok(row.column > row.call_column);
  }
});

test('modular Pack-1 host lanes and the mini controller declare the fixed RAF ownership sites', () => {
  const sources = [
    ['src/packs/rop1/adapters/frame-loop.js', [['request', 'app', 'frameLoopBody']]],
    ['src/packs/rop1/adapters/boot.js', [['request', 'app', 'startFramePump']]],
    ['src/packs/rop1/presentation/minigames/controller.js', [['cancel', 'imported-mini', '_stopFrames'], ['request', 'imported-mini', '_schedule']]],
  ];
  for (const [path, expected] of sources) {
    const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8'), sites = rafOwnershipSites(source, path);
    assert.deepEqual(sites.map(row => [row.operation, row.role, row.function_name]), expected, path);
    for (const row of sites) assert.equal(row.sha256, sha(source.slice(row.start, row.end)), path);
  }
});

test('nested function names do not borrow the original app or controller owner', () => {
  const app = 'function outer() { function boot() { requestAnimationFrame(frameLoop); } function frameLoop() { requestAnimationFrame(frameLoop); } }';
  assert.deepEqual(rafOwnershipSites(app, 'app.js'), []);
  const mini = MINI.replace('export function createMiniGameController()', 'export function otherFactory()');
  assert.deepEqual(rafOwnershipSites(mini, 'minigames/controller.js'), []);
});

for (const [name, oldText, newText] of [
  ['computed request property', 'scheduler.requestFrame(', 'scheduler["requestFrame"]('],
  ['optional request property', 'scheduler.requestFrame(', 'scheduler?.requestFrame('],
  ['optional request call', 'scheduler.requestFrame(', 'scheduler.requestFrame?.('],
  ['async callback', '(t) => this._frame(t)', 'async (t) => this._frame(t)'],
  ['block callback', '(t) => this._frame(t)', '(t) => { this._frame(t); }'],
  ['different callback argument', '(t) => this._frame(t)', '(t) => this._frame(1)'],
]) test('RAF AST rejects unqualified controller shape: ' + name, () => {
  const source = MINI.replaceAll(oldText, newText);
  assert.equal(rafOwnershipSites(source, 'minigames/controller.js').filter(row => row.operation === 'request').length, 0);
});

test('bound default scheduler is attributed to the actual original lexical call site', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  assert.equal(await entry.boot(), 1); entry.controller._schedule();
  assert.equal(entry.calls.length, 0); assert.equal(entry.controller.count, 0, 'Broker must not invoke callbacks inline');
  assert.deepEqual([...f.q.pending].map(([id, row]) => [id, row.role]), [[1, 'app'], [2, 'imported-mini']]);
  const ownerRows = rows(f.realm, 'raf-owner-request'); assert.equal(ownerRows.length, 2);
  for (const [index, row] of ownerRows.entries()) {
    const path = index ? f.path('minigames/controller.js') : f.path('app.js');
    const source = index ? MINI : APP, sourcePath = index ? 'minigames/controller.js' : 'app.js';
    assert.equal(row.index, index); assert.equal(row.clock_ms, 100000); assert.equal(row.id, index + 1);
    assert.equal(row.ownership.identifier, pathToFileURL(path).href);
    assert.equal(row.ownership.source_sha256, sha(source)); assert.equal(row.ownership.compiled_sha256, sha(source));
    assert.ok(/^\d+$/.test(row.ownership.script_id)); assert.ok(Number.isSafeInteger(row.ownership.execution_context_id));
    assert.deepEqual(row.ownership.site, rafOwnershipSites(source, sourcePath).find(s => s.function_name === (index ? '_schedule' : 'boot')));
    assert.deepEqual(f.q.events[index].ownership, row.ownership);
  }
  assert.equal(ownerRows[0].ownership.execution_context_id, ownerRows[1].ownership.execution_context_id);
  assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.clock.now(), 100000);
});

test('actual registration order, next-pulse deferral and exact callback identity are preserved', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry(); await entry.boot(); entry.controller._schedule();
  assert.equal(f.q.callbacks[0], entry.frameLoop, 'Exact original callback, not wrapper');
  f.realm.clock.advance(100055); const pulse = f.q.pulse(100055);
  assert.deepEqual(pulse.started, [1, 2]); assert.deepEqual(pulse.ran, [{ id: 1, role: 'app' }, { id: 2, role: 'imported-mini' }]);
  assert.deepEqual(pulse.pending, [{ id: 3, role: 'app' }, { id: 4, role: 'imported-mini' }]);
  assert.deepEqual(Array.from(entry.calls[0]), [100055, 100055]); assert.equal(entry.calls.length, 1);
  assert.equal(entry.controller.count, 1); assert.equal(entry.controller.last, 100055);
  assert.deepEqual(rows(f.realm, 'raf-owner-request').map(row => row.id), [1, 2, 3, 4]);
  assert.equal(f.realm.summary().reads, 1, 'Only actual product clock call reads logical time');
});

test('earlier callback cancellation removes later queued mini callback without extra ticks', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry(); await entry.boot(); entry.controller._schedule(); entry.setStop();
  f.realm.clock.advance(100055); const pulse = f.q.pulse(100055);
  assert.deepEqual(pulse.started, [1, 2]); assert.deepEqual(pulse.ran, [{ id: 1, role: 'app' }]); assert.deepEqual(pulse.cancelled, [2]);
  assert.equal(entry.controller.count, 0); assert.equal(entry.controller._frameId, null);
  assert.deepEqual(rows(f.realm, 'raf-owner-cancel').map(row => [row.id, row.ownership.role]), [[2, 'imported-mini']]);
  assert.equal(f.q.events.find(row => row.kind === 'raf-cancel').role, 'imported-mini');
});

test('own already-run and already-cancelled IDs keep normal queue no-op cancellation semantics', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry(); entry.controller._schedule();
  f.realm.clock.advance(100055); f.q.pulse(100055);
  entry.controller._frameId = 1; entry.controller._stopFrames();
  entry.controller._frameId = 1; entry.controller._stopFrames();
  assert.deepEqual(f.q.events.filter(row => row.kind === 'raf-cancel').map(row => row.role), [null, null]);
  assert.equal(rows(f.realm, 'raf-owner-cancel').length, 2);
});

test('clock inventory, summary and lifecycle event shapes remain legacy-compatible', async t => {
  const routed = fixture(t), normal = fixture(t, { 'app.js': APP, 'minigames/controller.js': MINI }, { frameQueue: undefined });
  await routed.realm.evaluateEntry(); await normal.realm.evaluateEntry();
  assert.deepEqual(Object.keys(routed.realm.summary()), Object.keys(normal.realm.summary()));
  assert.deepEqual(routed.realm.inventory(), normal.realm.inventory().map(row => ({ ...row,
    path: row.path.replace(normal.sourceRoot, routed.sourceRoot), identifier: row.identifier.replace(pathToFileURL(normal.sourceRoot).href, pathToFileURL(routed.sourceRoot).href) })));
  await routed.realm.exported(routed.path('app.js'), 'boot')();
  assert.ok(routed.realm.ledger().every(row => !row.kind.startsWith('raf-')));
  assert.ok(routed.observations.every(row => !row.kind.startsWith('raf-')));
  assert.deepEqual(normal.realm.rafLedger(), []); assert.equal(normal.realm.rafSummary().enabled, false);
});

test('unselected default RAF platform functions and their descriptors are unchanged', async t => {
  const request = fn => 91, cancel = id => id, platform = { requestAnimationFrame: request, cancelAnimationFrame: cancel };
  const before = Object.getOwnPropertyDescriptors(platform);
  const f = fixture(t, { 'app.js': 'export const request = globalThis.requestAnimationFrame, cancel = globalThis.cancelAnimationFrame; export const id = request(() => {});' },
    { platform, frameQueue: undefined });
  const entry = await f.realm.evaluateEntry(); assert.equal(entry.request, request); assert.equal(entry.cancel, cancel); assert.equal(entry.id, 91);
  assert.deepEqual(Object.getOwnPropertyDescriptors(platform), before); assert.deepEqual(f.realm.rafLedger(), []);
});

test('fixed routed globals leave all host and supplied platform descriptors untouched', async t => {
  const host = ['requestAnimationFrame', 'cancelAnimationFrame'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const platform = { requestAnimationFrame: () => { throw new Error('Wrong platform used'); }, cancelAnimationFrame() {} };
  const before = Object.getOwnPropertyDescriptors(platform);
  const source = 'export const descriptors = [Object.getOwnPropertyDescriptor(globalThis,"requestAnimationFrame"), Object.getOwnPropertyDescriptor(globalThis,"cancelAnimationFrame")];';
  const f = fixture(t, { 'app.js': source }, { platform }); const entry = await f.realm.evaluateEntry();
  for (const descriptor of entry.descriptors) { assert.equal(descriptor.writable, false); assert.equal(descriptor.configurable, false); }
  assert.deepEqual(Object.getOwnPropertyDescriptors(platform), before);
  for (const [name, descriptor] of host) assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, name), descriptor);
});

test('read-only app observer is the only compiled suffix and remains exact', async t => {
  const bindings = [...NORMAL_APP_OBSERVER.matchAll(/\b(screen|session|renderer|request|gate|halt|lastSnap|gameFrame|titleFrame|titleMenu|titleMount|nativeMenu|secondary|mg|pendingActions|paintOwner|titlePaintBusy|revealShown|pageIndex|lastGeometry|splash|splashTitleReady|secondaryMount|timerRun|profile|appHidden|canvas|isRoomIdle)\b/g)].map(row => row[1]);
  const source = 'const ' + [...new Set(bindings)].map(name => name + '=null').join(',') + ';\nexport function frameLoop() { requestAnimationFrame(frameLoop); }\nexport function boot() { return requestAnimationFrame(frameLoop); }';
  const f = fixture(t, { 'app.js': source }, { bridge: true }); const entry = await f.realm.evaluateEntry(); entry.boot();
  const saved = f.realm.inventory()[0]; assert.equal(saved.source, source); assert.equal(saved.sha256, sha(source));
  assert.equal(saved.compiled_sha256, sha(source + NORMAL_APP_OBSERVER)); assert.equal(saved.observer_appended, true);
  assert.equal(rows(f.realm, 'raf-owner-request')[0].ownership.compiled_sha256, saved.compiled_sha256);
  const compilation = f.realm.rafScriptReceipts(); assert.equal(compilation.length, 1);
  assert.equal(compilation[0].source_sha256, saved.sha256); assert.equal(compilation[0].compiled_sha256, saved.compiled_sha256);
  assert.equal(compilation[0].script_id, rows(f.realm, 'raf-owner-request')[0].ownership.script_id);
});

test('RAF ownership copies cannot mutate retained receipts or future ledger copies', async t => {
  const f = fixture(t); f.q.capability.request = (role, callback, receipt) => { receipt.role = 'spoof'; receipt.site.line = 999; return 1; };
  // The factory already captured its own function descriptors, not later edits.
  const entry = await f.realm.evaluateEntry(); await entry.boot();
  let saved = f.realm.rafLedger(); saved[0].ownership.role = 'spoof'; saved[0].ownership.site.line = 999;
  saved = f.realm.rafLedger(); assert.equal(saved[0].ownership.role, 'app'); assert.notEqual(saved[0].ownership.site.line, 999);
  assert.equal(f.q.events.length, 1);
});

test('queue cannot mutate the original ownership receipt passed through its data function', async t => {
  const q = queue(), capability = { request(role, callback, receipt) { const id = q.capability.request(role, callback, receipt); receipt.role = 'spoof'; receipt.site.line = 999; return id; },
    cancel: q.capability.cancel };
  const f = fixture(t, undefined, { frameQueue: capability }); const entry = await f.realm.evaluateEntry(); await entry.boot();
  assert.equal(f.realm.rafLedger()[0].ownership.role, 'app'); assert.notEqual(f.realm.rafLedger()[0].ownership.site.line, 999);
});

test('host calls to exported providers fail closed without reaching the queue', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.requestProvider(() => {}), /NORMAL_RAF_UNSUPPORTED/);
  assert.throws(() => entry.cancelProvider(1), /NORMAL_RAF_UNSUPPORTED/);
  assert.equal(f.q.events.length, 0); assert.equal(f.realm.rafSummary().denied, 2);
});

test('unknown app functions and app cancellation sites fail closed', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.unknown(), /NORMAL_RAF_UNSUPPORTED/); assert.throws(() => entry.appCancel(1), /NORMAL_RAF_UNSUPPORTED/);
  assert.equal(f.q.events.length, 0); assert.equal(f.realm.rafSummary().denied, 2);
});

test('unknown controller method cannot borrow the bound scheduler ownership', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.controller.unknown(), /NORMAL_RAF_UNSUPPORTED/); assert.equal(f.q.events.length, 0);
});

test('another admitted module cannot acquire app RAF by copying its function name and shape', async t => {
  const f = fixture(t, { 'app.js': 'export { boot } from "./other.js";', 'other.js': 'function frameLoop() { requestAnimationFrame(frameLoop); } export function boot() { return requestAnimationFrame(frameLoop); }' });
  const entry = await f.realm.evaluateEntry(); assert.throws(() => entry.boot(), /NORMAL_RAF_UNSUPPORTED/); assert.equal(f.q.events.length, 0);
});

test('exact source and exact identifier in another VM context cannot impersonate a bound controller', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  const admitted = f.realm.rafScriptReceipts();
  const context = vm.createContext({ requestAnimationFrame: entry.requestProvider, cancelAnimationFrame: entry.cancelProvider });
  const cloned = new vm.SourceTextModule(MINI, { context, identifier: pathToFileURL(f.path('minigames/controller.js')).href });
  await cloned.link(() => { throw new Error('No imports in synthetic controller'); }); await cloned.evaluate();
  assert.throws(() => cloned.namespace.makeController()._schedule(), /NORMAL_RAF_UNSUPPORTED/);
  const denied = rows(f.realm, 'raf-owner-denied')[0]; assert.equal(denied.site_found, true);
  assert.equal(denied.actual_script_hash, denied.expected_script_hash); assert.notEqual(denied.actual_context_id, denied.expected_context_id);
  assert.deepEqual(f.realm.rafScriptReceipts(), admitted, 'Foreign compilation cannot become an admitted receipt');
  assert.equal(f.q.events.length, 0);
});

test('same filename with modified bytes cannot impersonate the compiled source', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  const admitted = f.realm.rafScriptReceipts();
  const context = vm.createContext({ requestAnimationFrame: entry.requestProvider, cancelAnimationFrame: entry.cancelProvider });
  const cloned = new vm.SourceTextModule(MINI.replace('count: 0', 'count: 9'), { context, identifier: pathToFileURL(f.path('minigames/controller.js')).href });
  await cloned.link(() => {}); await cloned.evaluate();
  assert.throws(() => cloned.namespace.makeController()._schedule(), /NORMAL_RAF_UNSUPPORTED/);
  const denied = rows(f.realm, 'raf-owner-denied')[0]; assert.equal(denied.site_found, true);
  assert.notEqual(denied.actual_script_hash, denied.expected_script_hash); assert.equal(f.q.events.length, 0);
  assert.deepEqual(f.realm.rafScriptReceipts(), admitted, 'Modified foreign compilation cannot replace the original receipt');
});

test('host fake filename and matching call position cannot acquire private VM context ownership', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  const site = rafOwnershipSites(APP, 'app.js').find(row => row.function_name === 'boot');
  const text = '\n'.repeat(site.line - 1) + ' '.repeat(site.column - 1) + 'requestAnimationFrame(frameLoop);';
  const script = new vm.Script(text, { filename: pathToFileURL(f.path('app.js')).href });
  assert.throws(() => script.runInNewContext({ requestAnimationFrame: entry.requestProvider, frameLoop() {} }), /NORMAL_RAF_UNSUPPORTED/);
  assert.equal(f.q.events.length, 0); const denied = rows(f.realm, 'raf-owner-denied')[0]; assert.notEqual(denied.actual_context_id, denied.expected_context_id);
});

for (const [name, value] of [['boolean', true], ['zero', 0], ['negative', -1], ['fraction', 1.5], ['unsafe', Number.MAX_SAFE_INTEGER + 1], ['unknown', 999]]) {
  test('controller cancellation rejects ' + name + ' ID before touching queue', async t => {
    const f = fixture(t), entry = await f.realm.evaluateEntry(); entry.controller._frameId = value;
    assert.throws(() => entry.controller._stopFrames(), /RAF cancellation must name this source owner/); assert.equal(f.q.events.length, 0);
  });
}

test('mini cancellation cannot cancel an app-owned ID', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry(); const id = await entry.boot(); entry.controller._frameId = id;
  assert.throws(() => entry.controller._stopFrames(), /RAF cancellation must name this source owner/);
  assert.equal(f.q.pending.size, 1); assert.equal(rows(f.realm, 'raf-owner-cancel').length, 0);
});

test('closed realm rejects both operations and preserves final clock ledger event', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry(); entry.controller._schedule(); f.realm.close();
  const n = f.q.events.length, ledger = f.realm.ledger(), ownership = f.realm.rafLedger();
  assert.throws(() => entry.frameLoop(100000), /RAF request outside admitted module execution|Clock read outside admitted module execution/);
  assert.throws(() => entry.controller._stopFrames(), /RAF request outside admitted module execution/);
  assert.equal(f.q.events.length, n); assert.deepEqual(f.realm.ledger(), ledger); assert.deepEqual(f.realm.rafLedger(), ownership);
  assert.equal(ledger.at(-1).kind, 'realm-closed');
});

test('RAF routing retains code-generation denial and explicit non-security scope', async t => {
  const f = fixture(t), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.evalDenied(), /Code generation from strings disallowed/);
  assert.equal(f.realm.summary().security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX');
  assert.equal(f.realm.rafSummary().callback_execution, 'TRUSTED_QUEUE_OWNED_NOT_EXECUTED_BY_REALM_BROKER');
});

for (const [name, capability] of [
  ['null', null], ['prototype fake', Object.create({ request() {}, cancel() {} })],
  ['extra key', { request() {}, cancel() {}, allow() {} }], ['getter', { get request() { throw new Error('Must not invoke getter'); }, cancel() {} }],
  ['nonfunction', { request: 1, cancel() {} }], ['missing cancel', { request() {} }],
]) test('malformed queue capability is rejected: ' + name, () => {
  assert.throws(() => createNormalRealm({ root: resolve('scratch', 'normal-raf-malformed'), readSource() { throw new Error('Must not read'); },
    platform: {}, bridge: false, frameQueue: capability }));
});

for (const [name, id] of [['boolean', true], ['zero', 0], ['fraction', 1.5], ['unsafe', Number.MAX_SAFE_INTEGER + 1]]) {
  test('queue must return fresh positive safe-integer IDs: ' + name, async t => {
    const f = fixture(t, undefined, { frameQueue: { request() { return id; }, cancel() {} } }); const entry = await f.realm.evaluateEntry();
    await assert.rejects(entry.boot(), /Fresh positive RAF id required/); assert.equal(rows(f.realm, 'raf-owner-request').length, 0);
  });
}

test('queue ID reuse is rejected even after that ID was cancelled', async t => {
  const f = fixture(t, undefined, { frameQueue: { request() { return 1; }, cancel() {} } }); const entry = await f.realm.evaluateEntry();
  entry.controller._schedule(); entry.controller._stopFrames(); assert.throws(() => entry.controller._schedule(), /Fresh positive RAF id required/);
  assert.equal(rows(f.realm, 'raf-owner-request').length, 1); assert.equal(rows(f.realm, 'raf-owner-cancel').length, 1);
});

test('RAF module import is inert and performs no source reads or queue work', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  assert.equal(typeof createNormalRealm, 'function'); assert.equal(typeof rafOwnershipSites, 'function');
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame'), before);
});
