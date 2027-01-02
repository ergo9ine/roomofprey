import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deriveNormalRafSites, verifyNormalRafEvidence, NORMAL_RAF_EVIDENCE_LIMITS } from '../tools/rop-audit/rop1-normal-raf-evidence.mjs';

// Deliberately synthetic saved records: no producer/DOM/realm/game/runtime import.
const APP = 'function frameLoop() { requestAnimationFrame(frameLoop); }\nasync function boot() { requestAnimationFrame(frameLoop); }\n';
const MINI = 'function createMiniGameController(session) {\n const controller = {\n  _schedule() { this._frameId = scheduler.requestFrame((t) => this._frame(t)); },\n  _stopFrames() { scheduler.cancelFrame(this._frameId); },\n };\n return controller;\n}\n';
const sha = value => createHash('sha256').update(value).digest('hex');
const copy = value => structuredClone(value);
const moduleRecord = (path, source) => ({ path, identifier: pathToFileURL(path).href, bytes: Buffer.byteLength(source), sha256: sha(source),
  compiled_sha256: sha(source), observer_appended: false, source, sites: [] });

/** Public synthetic fixture for independent suite tests; it does not run RAF. */
export function buildSyntheticNormalRafFixture({ mini = false, checkpoints = true, cancelDuringCallback = false, repeatedNoopCancel = false } = {}) {
  const root = resolve('scratch', 'synthetic-normal-raf-admission');
  const modules = [moduleRecord(resolve(root, 'src/app.js'), APP), moduleRecord(resolve(root, 'src/packs/rop1/presentation/minigames/controller.js'), MINI)];
  const events = [], owners = [], ownerCheckpoints = [], pending = new Map();
  let clock = 100000, id = 0, requests = 0, cancels = 0;
  const emit = (kind, detail) => events.push({ index: events.length, kind, clock_ms: clock, ...copy(detail) });
  const owner = (operation, role, functionName) => {
    const m = modules[role === 'app' ? 0 : 1];
    const site = deriveNormalRafSites(m.source, role).find(s => s.operation === operation && (!functionName || s.function_name === functionName));
    assert.ok(site, 'Synthetic fixture has its explicit request/cancel source site');
    return { operation, role, identifier: m.identifier, source_sha256: m.sha256, compiled_sha256: m.compiled_sha256,
      script_id: role === 'app' ? '11' : '12', execution_context_id: 7, site: copy(site) };
  };
  const request = (role, functionName = role === 'app' && !requests ? 'boot' : undefined) => {
    const next = ++id, receipt = owner('request', role, functionName);
    pending.set(next, role); requests++; emit('raf-request', { id: next, role, ownership: receipt });
    owners.push({ index: owners.length, kind: 'raf-owner-request', clock_ms: clock, id: next, ownership: copy(receipt) }); return next;
  };
  const cancel = target => {
    const receipt = owner('cancel', 'imported-mini'), old = pending.get(target) ?? null;
    pending.delete(target); cancels++; emit('raf-cancel', { id: target, role: old, ownership: receipt });
    owners.push({ index: owners.length, kind: 'raf-owner-cancel', clock_ms: clock, id: target, ownership: copy(receipt) });
  };
  const pairs = () => [...pending].map(([id, role]) => ({ id, role }));
  const checkpoint = (boundary, mini = null) => {
    if (checkpoints) ownerCheckpoints.push({ index: ownerCheckpoints.length, after_event_index: events.length - 1, boundary,
      clock_ms: clock, app: [...pending.values()].filter(role => role === 'app').length, mini: copy(mini) });
  };
  const pulse = fn => {
    clock += 55; const started = [...pending.keys()], ran = [], cancelled = []; emit('raf-pulse-begin', { started });
    for (const next of started) {
      if (!pending.has(next)) { cancelled.push(next); continue; }
      const role = pending.get(next); pending.delete(next); emit('raf-callback', { id: next, role });
      fn(next, role); ran.push({ id: next, role });
    }
    emit('raf-pulse-end', { started, ran, cancelled, pending: pairs() });
  };
  const activeMini = frame_id => ({ id: 0, active: true, finished: false, destroyed: false, frame_id });
  const firstApp = request('app', 'boot');
  if (mini) {
    checkpoint('boot'); const firstMini = request('imported-mini'); checkpoint('mini-live', activeMini(firstMini));
    let nextMini;
    pulse((next, role) => {
      if (role === 'app') {
        request('app', 'frameLoop');
        if (cancelDuringCallback) { cancel(firstMini); nextMini = request('imported-mini'); }
      } else nextMini = request('imported-mini');
    });
    checkpoint('mini-live', activeMini(nextMini)); cancel(nextMini);
    if (repeatedNoopCancel) cancel(nextMini);
    checkpoint('ack-retired'); pulse((next, role) => { assert.equal(role, 'app'); request('app', 'frameLoop'); }); checkpoint('post-ack-app-pulse');
  } else {
    assert.equal(firstApp, 1); checkpoint('before-pulse'); pulse(() => request('app', 'frameLoop')); checkpoint('after-pulse');
    checkpoint('before-pulse'); pulse(() => request('app', 'frameLoop')); checkpoint('after-pulse');
  }
  emit('raf-clear', { pending: pairs() }); pending.clear(); if (mini) checkpoint('cleared');
  return { evidence: { schema_version: 1, clock_start_ms: 100000, pulse_ms: 55, events, owner_checkpoints: ownerCheckpoints },
    expectedAdmission: { root, modules, realm_raf_ledger: owners,
      realm_raf_summary: { enabled: true, requests, cancels, denied: 0, scope: 'EXACT_ORIGINAL_LEXICAL_SOURCE_SITES_PRIVATE_CONTEXT_AND_COMPILED_HASH',
        callback_execution: 'TRUSTED_QUEUE_OWNED_NOT_EXECUTED_BY_REALM_BROKER' } } };
}

const verify = (f, requirement = false) => verifyNormalRafEvidence(f.evidence, { expectedAdmission: f.expectedAdmission, requireMiniRetirement: requirement });
const find = (f, kind, ordinal = 0) => f.evidence.events.filter(e => e.kind === kind)[ordinal];
const reject = (name, mutation, { mini = false, requirement = false, cancelDuringCallback = false } = {}) => test(name, () => {
  const f = buildSyntheticNormalRafFixture({ mini, cancelDuringCallback }); mutation(f); assert.throws(() => verify(f, requirement));
});
function mutateOwnership(f, ownerIndex, mutation) {
  const rows = f.evidence.events.filter(e => ['raf-request', 'raf-cancel'].includes(e.kind));
  mutation(rows[ownerIndex].ownership); f.expectedAdmission.realm_raf_ledger[ownerIndex].ownership = copy(rows[ownerIndex].ownership);
}

test('RAF source constants and limits are immutable, bounded metadata only', () => {
  assert.equal(Object.isFrozen(NORMAL_RAF_EVIDENCE_LIMITS), true); assert.equal(NORMAL_RAF_EVIDENCE_LIMITS.max_pulses, 4096);
  const result = verify(buildSyntheticNormalRafFixture()); assert.equal(Object.isFrozen(result), true);
  assert.deepEqual({ events: result.events, requests: result.requests, cancels: result.cancels, callbacks: result.callbacks, pulses: result.pulses,
    ownership_records: result.ownership_records, owner_checkpoints: result.owner_checkpoints },
  { events: 10, requests: 3, cancels: 0, callbacks: 2, pulses: 2, ownership_records: 3, owner_checkpoints: 4 });
  for (const field of ['game_result_ack', 'fresh_room_renderer', 'actual_game_reachability', 'stack_pointer', 'instruction_trace', 'physical_os_input', 'security_sandbox', 'full_pack_parity'])
    assert.equal(result[field], 'NOT_PROVEN', field);
  assert.equal(result.accepted_scoped_result, false); assert.equal(result.game_pixel_credit, 0); assert.equal(result.mini_retirement_observed, false);
});

test('RAF explicit synthetic mini sequence retires pending owner and requires a fresh later app-only pulse', () => {
  const result = verify(buildSyntheticNormalRafFixture({ mini: true }), true);
  assert.deepEqual({ events: result.events, requests: result.requests, cancels: result.cancels, callbacks: result.callbacks, pulses: result.pulses,
    ownership_records: result.ownership_records, owner_checkpoints: result.owner_checkpoints },
  { events: 14, requests: 5, cancels: 1, callbacks: 3, pulses: 2, ownership_records: 6, owner_checkpoints: 6 });
  assert.equal(result.mini_retirement_observed, true); assert.equal(result.post_retirement_app_pulses, 1);
  assert.equal(result.mini_retirement_scope, 'SAVED_CONTROLLER_FIELDS_AND_QUEUE_ONLY_NOT_GAME_ACK_PROOF');
  assert.equal(result.game_result_ack, 'NOT_PROVEN'); assert.equal(result.mini_controller_identity_generation, 'NOT_RECORDED');
});

test('RAF callback cancellation skips only captured mini and replacement request waits for a later pulse', () => {
  const f = buildSyntheticNormalRafFixture({ mini: true, cancelDuringCallback: true });
  assert.deepEqual(find(f, 'raf-pulse-end').cancelled, [2]); assert.deepEqual(find(f, 'raf-pulse-end').ran, [{ id: 1, role: 'app' }]);
  assert.deepEqual(find(f, 'raf-pulse-end').pending, [{ id: 3, role: 'app' }, { id: 4, role: 'imported-mini' }]);
  const result = verify(f, true); assert.equal(result.callbacks, 2); assert.equal(result.cancels, 2);
});

test('RAF same-owned already-cancelled ID can cancel again as an observed no-op', () => {
  const f = buildSyntheticNormalRafFixture({ mini: true, repeatedNoopCancel: true }); assert.equal(find(f, 'raf-cancel', 1).role, null);
  assert.equal(verify(f, true).cancels, 2);
});

test('RAF observed paused and finished controller fields require no retained callback', () => {
  for (const boundary of ['mini-paused', 'mini-finished']) {
    const f = buildSyntheticNormalRafFixture({ mini: true }), ack = f.evidence.owner_checkpoints[3];
    f.evidence.owner_checkpoints.splice(3, 0, { ...copy(ack), boundary,
      mini: { id: 0, active: false, finished: boundary === 'mini-finished', destroyed: false, frame_id: null } });
    f.evidence.owner_checkpoints.forEach((row, index) => { row.index = index; });
    assert.equal(verify(f, true).mini_retirement_observed, true);
  }
});

test('RAF queue-only evidence makes absent checkpoint and retirement proof explicit', () => {
  const f = buildSyntheticNormalRafFixture({ checkpoints: false }); const result = verify(f);
  assert.equal(result.owner_checkpoints, 0); assert.equal(result.mini_retirement_scope, 'NOT_PROVEN'); assert.equal(result.pending_after_clear, 0);
  assert.throws(() => verify(f, true), /Complete optional/);
});

test('RAF original source files are parsed without importing or executing product modules', () => {
  const frameLoop = readFileSync(resolve('src/packs/rop1/adapters/frame-loop.js'), 'utf8');
  const boot = readFileSync(resolve('src/packs/rop1/adapters/boot.js'), 'utf8');
  const mini = readFileSync(resolve('src/packs/rop1/presentation/minigames/controller.js'), 'utf8');
  const loopSites = deriveNormalRafSites(frameLoop, 'app'), bootSites = deriveNormalRafSites(boot, 'app'),
    miniSites = deriveNormalRafSites(mini, 'imported-mini');
  assert.deepEqual(loopSites.map(s => [s.operation, s.function_name]), [['request', 'frameLoopBody']]);
  assert.deepEqual(bootSites.map(s => [s.operation, s.function_name]), [['request', null]]);
  assert.deepEqual(miniSites.map(s => [s.operation, s.function_name]), [['cancel', '_stopFrames'], ['request', '_schedule']]);
  for (const [source, sites, slices] of [
    [frameLoop, loopSites, ['rop1RequestFrame(c, loop)']],
    [boot, bootSites, ['requestAnimationFrame(callback)']],
    [mini, miniSites, ['scheduler.cancelFrame(this._frameId)', 'scheduler.requestFrame((t) => this._frame(t))']],
  ]) {
    assert.deepEqual(sites.map(s => source.slice(s.start, s.end)), slices);
    for (const site of sites) {
      assert.equal(site.sha256, sha(source.slice(site.start, site.end))); assert.equal(Object.isFrozen(site), true);
    }
  }
});

test('RAF saved compiled observer hash is caller admission, not a suffix or live context proof', () => {
  const f = buildSyntheticNormalRafFixture(), m = f.expectedAdmission.modules[0]; m.observer_appended = true; m.compiled_sha256 = sha(m.source + '\n/*synthetic caller-admitted observer*/');
  for (let i = 0; i < f.expectedAdmission.realm_raf_ledger.length; i++) mutateOwnership(f, i, o => { if (o.role === 'app') o.compiled_sha256 = m.compiled_sha256; });
  const result = verify(f); assert.equal(result.compiled_observer_suffix, 'CALLER_ADMITTED_COMPILED_HASH_NOT_SUFFIX_BYTES_REDERIVED_HERE');
  assert.equal(result.script_context_binding, 'RECORDED_SCRIPT_CONTEXT_RECEIPTS_CHECKED_NOT_LIVE_INSPECTOR_REPROVED');
});

for (const [name, source, role] of [
  ['nested app shadow', 'function boot(){ function shadow(){ requestAnimationFrame(frameLoop); } }', 'app'],
  ['optional app call', 'function boot(){ requestAnimationFrame?.(frameLoop); }', 'app'],
  ['wrong app argument', 'function boot(){ requestAnimationFrame(other); }', 'app'],
  ['mini computed scheduler', MINI.replace('scheduler.requestFrame', 'scheduler["requestFrame"]').replace('scheduler.cancelFrame', 'scheduler["cancelFrame"]'), 'imported-mini'],
  ['mini async callback', MINI.replace('(t) => this._frame(t)', 'async (t) => this._frame(t)').replace('scheduler.cancelFrame(this._frameId)', 'scheduler.cancelFrame(other)'), 'imported-mini'],
  ['mini callback block', MINI.replace('(t) => this._frame(t)', '(t) => { this._frame(t); }').replace('scheduler.cancelFrame(this._frameId)', 'scheduler.cancelFrame(other)'), 'imported-mini'],
  ['mini wrong parameter', MINI.replace('this._frame(t)', 'this._frame(u)').replace('scheduler.cancelFrame(this._frameId)', 'scheduler.cancelFrame(other)'), 'imported-mini'],
  ['mini wrong factory', MINI.replace('createMiniGameController', 'notOriginalFactory'), 'imported-mini'],
]) test('RAF fixed AST site rejects ' + name, () => assert.throws(() => deriveNormalRafSites(source, role), /fixed RAF call sites/));

reject('RAF rejects missing expected admission', f => { f.expectedAdmission = undefined; });
reject('RAF rejects schema changes', f => { f.evidence.schema_version = 2; });
reject('RAF rejects extra evidence fields', f => { f.evidence.promoted = true; });
reject('RAF rejects unknown event kind and saved failed-pulse records', f => { find(f, 'raf-pulse-end').kind = 'raf-pulse-failed'; });
reject('RAF rejects non-dense event indices', f => { f.evidence.events[1].index = 2; });
reject('RAF rejects array holes', f => { delete f.evidence.events[1]; });
reject('RAF rejects array extra fields', f => { f.evidence.events.extra = true; });
test('RAF rejects event accessor without reading it', () => {
  const f = buildSyntheticNormalRafFixture(); let reads = 0;
  Object.defineProperty(f.evidence.events[0], 'kind', { enumerable: true, get() { reads++; return 'raf-request'; } });
  assert.throws(() => verify(f), /Own data event kind/); assert.equal(reads, 0);
});
reject('RAF rejects source byte count drift', f => { f.expectedAdmission.modules[0].bytes++; });
reject('RAF rejects source content drift behind a saved hash', f => { f.expectedAdmission.modules[0].source += ' '; });
reject('RAF rejects missing original app module', f => { f.expectedAdmission.modules.shift(); });
reject('RAF rejects duplicate admitted source path', f => { f.expectedAdmission.modules.push(copy(f.expectedAdmission.modules[0])); });
reject('RAF rejects nonabsolute admission root', f => { f.expectedAdmission.root = 'relative'; });
reject('RAF rejects identifier path mismatch', f => { f.expectedAdmission.modules[0].identifier += '?another'; });
reject('RAF rejects changed unmodified compiled source hash', f => { f.expectedAdmission.modules[0].compiled_sha256 = 'a'.repeat(64); });
reject('RAF rejects boolean observer flag', f => { f.expectedAdmission.modules[0].observer_appended = 1; });
reject('RAF rejects non-dense caller clock sites', f => { f.expectedAdmission.modules[0].sites = new Array(1); });
reject('RAF rejects omitted inline ownership', f => { find(f, 'raf-request').ownership = null; });
reject('RAF rejects inline versus separate ownership mismatch', f => { find(f, 'raf-request').ownership.script_id = '99'; });
reject('RAF rejects missing separate realm operation', f => { f.expectedAdmission.realm_raf_ledger.pop(); });
reject('RAF rejects additional separate realm operation', f => { f.expectedAdmission.realm_raf_ledger.push(copy(f.expectedAdmission.realm_raf_ledger[0])); });
reject('RAF rejects non-dense separate realm operation index', f => { f.expectedAdmission.realm_raf_ledger[0].index = 1; });
reject('RAF rejects separate operation ID mismatch', f => { f.expectedAdmission.realm_raf_ledger[0].id++; });
reject('RAF rejects separate operation logical-clock mismatch', f => { f.expectedAdmission.realm_raf_ledger[0].clock_ms++; });
reject('RAF rejects ownership operation mismatch', f => mutateOwnership(f, 0, o => { o.operation = 'cancel'; }));
reject('RAF rejects original owner module impersonation', f => mutateOwnership(f, 0, o => { o.identifier = f.expectedAdmission.modules[1].identifier; }));
reject('RAF rejects ownership source hash mismatch', f => mutateOwnership(f, 0, o => { o.source_sha256 = 'b'.repeat(64); }));
reject('RAF rejects ownership compiled source hash mismatch', f => mutateOwnership(f, 0, o => { o.compiled_sha256 = 'b'.repeat(64); }));
reject('RAF rejects fabricated source line', f => mutateOwnership(f, 0, o => { o.site.line++; }));
reject('RAF rejects fabricated source column', f => mutateOwnership(f, 0, o => { o.site.column++; }));
reject('RAF rejects fabricated source slice hash', f => mutateOwnership(f, 0, o => { o.site.sha256 = 'c'.repeat(64); }));
reject('RAF rejects fabricated source ancestry', f => mutateOwnership(f, 0, o => { o.site.function_name = 'other'; }));
reject('RAF rejects different recorded execution contexts', f => mutateOwnership(f, 1, o => { o.execution_context_id++; }));
reject('RAF rejects boolean execution context', f => mutateOwnership(f, 0, o => { o.execution_context_id = true; }));
reject('RAF rejects nondecimal script ID', f => mutateOwnership(f, 0, o => { o.script_id = 'NaN'; }));
reject('RAF rejects changing original module script ID', f => mutateOwnership(f, 1, o => { o.script_id = '21'; }));
reject('RAF rejects distinct source modules sharing a recorded script ID', f => mutateOwnership(f, 1, o => { o.script_id = '11'; }), { mini: true });
reject('RAF rejects disabled ownership summary', f => { f.expectedAdmission.realm_raf_summary.enabled = false; });
reject('RAF rejects any recorded ownership denial', f => { f.expectedAdmission.realm_raf_summary.denied = 1; });
reject('RAF rejects forged request count', f => { f.expectedAdmission.realm_raf_summary.requests++; });
reject('RAF rejects forged cancel count', f => { f.expectedAdmission.realm_raf_summary.cancels++; });
reject('RAF rejects forged callback execution policy', f => { f.expectedAdmission.realm_raf_summary.callback_execution = 'EXECUTED_BY_REALM_BROKER'; });
reject('RAF rejects duplicate request ID', f => { find(f, 'raf-request', 1).id = 1; });
reject('RAF rejects gaps in request IDs', f => { find(f, 'raf-request').id = 2; });
reject('RAF rejects boolean request ID', f => { find(f, 'raf-request').id = true; });
reject('RAF rejects unsupported owner role', f => { find(f, 'raf-request').role = 'browser'; });
reject('RAF rejects second pending frame of the same actual owner', f => {
  const row = copy(find(f, 'raf-request', 1)); row.clock_ms = 100000; row.ownership.site = copy(find(f, 'raf-request').ownership.site);
  f.evidence.events.splice(1, 0, row); f.evidence.events.forEach((e, i) => { e.index = i; });
  f.expectedAdmission.realm_raf_ledger[1].clock_ms = 100000; f.expectedAdmission.realm_raf_ledger[1].ownership = copy(row.ownership);
});
reject('RAF rejects unknown-ID cancellation', f => { find(f, 'raf-cancel').id = 999; }, { mini: true });
reject('RAF rejects cross-owner cancellation of app ID', f => {
  const row = find(f, 'raf-cancel'); row.id = 3; row.role = 'app'; f.expectedAdmission.realm_raf_ledger[4].id = 3;
}, { mini: true });
reject('RAF rejects forged cancel oldrole', f => { find(f, 'raf-cancel').role = null; }, { mini: true });
reject('RAF rejects backwards logical pulse clock', f => { find(f, 'raf-pulse-begin').clock_ms = 99999; });
reject('RAF rejects unearned extra logical pulse time', f => { find(f, 'raf-pulse-begin').clock_ms++; });
reject('RAF rejects boolean logical start time', f => { f.evidence.clock_start_ms = true; });
reject('RAF rejects zero logical pulse step', f => { f.evidence.pulse_ms = 0; });
reject('RAF rejects request clock outside current pulse', f => { find(f, 'raf-request', 1).clock_ms++; });
reject('RAF rejects unsafe event clocks', f => { f.evidence.events[0].clock_ms = Number.MAX_SAFE_INTEGER + 1; });
reject('RAF rejects missing pulse-start captured IDs', f => { find(f, 'raf-pulse-begin').started = []; });
reject('RAF rejects permuted pulse-start snapshot order', f => { find(f, 'raf-pulse-begin').started.reverse(); }, { mini: true });
test('RAF rejects callback outside its pulse with a correctly shaped callback record', () => {
  const f = buildSyntheticNormalRafFixture();
  f.evidence.events[1] = { index: 1, kind: 'raf-callback', clock_ms: 100000, id: 1, role: 'app' };
  assert.throws(() => verify(f), /Callback requires a recorded pulse/);
});
reject('RAF rejects callback on a newly requested ID within the same pulse', f => { find(f, 'raf-callback', 1).id = 3; }, { mini: true });
reject('RAF rejects callback order permutation', f => { find(f, 'raf-callback').id = 2; find(f, 'raf-callback').role = 'imported-mini'; }, { mini: true });
reject('RAF rejects duplicate callback ID', f => { find(f, 'raf-callback', 1).id = 1; });
reject('RAF rejects callback owner impersonation', f => { find(f, 'raf-callback').role = 'imported-mini'; });
reject('RAF rejects omitted actual callback', f => { const row = find(f, 'raf-callback'); f.evidence.events.splice(row.index, 1); f.evidence.events.forEach((e, i) => { e.index = i; }); });
reject('RAF rejects forged pulse callback accounting', f => { find(f, 'raf-pulse-end').ran = []; });
reject('RAF rejects forged pending queue by ID only', f => { find(f, 'raf-pulse-end').pending[0].id = 999; });
reject('RAF rejects forged pending queue role', f => { find(f, 'raf-pulse-end').pending[0].role = 'imported-mini'; });
reject('RAF rejects forged cancellation list', f => { find(f, 'raf-pulse-end').cancelled = [1]; });
reject('RAF rejects missing canceled snapshot callback from accounting', f => { find(f, 'raf-pulse-end').cancelled = []; }, { mini: true, cancelDuringCallback: true });
reject('RAF rejects unfinished pulse', f => { f.evidence.events.splice(find(f, 'raf-pulse-end', 1).index); });
test('RAF rejects overlapping pulses with a correctly shaped pulse-start record', () => {
  const f = buildSyntheticNormalRafFixture();
  f.evidence.events[2] = { index: 2, kind: 'raf-pulse-begin', clock_ms: 100110, started: [1] };
  assert.throws(() => verify(f), /No overlapping RAF pulse/);
});
reject('RAF rejects missing positive cleanup clear', f => { f.evidence.events.pop(); });
reject('RAF rejects forged pre-clear pending queue', f => { find(f, 'raf-clear').pending = []; });
reject('RAF rejects queue activity after clear', f => { f.evidence.events.push({ ...copy(find(f, 'raf-request')), index: f.evidence.events.length }); });
reject('RAF rejects checkpoint ghost clock', f => { f.evidence.owner_checkpoints[0].clock_ms++; });
reject('RAF rejects checkpoint ghost app generation', f => { f.evidence.owner_checkpoints[0].app = 2; });
reject('RAF rejects checkpoint from inside an executing pulse', f => { f.evidence.owner_checkpoints[1].after_event_index = 3; });
reject('RAF rejects checkpoint index gap', f => { f.evidence.owner_checkpoints[0].index = 1; });
reject('RAF rejects checkpoint before/after index reversal', f => { f.evidence.owner_checkpoints[2].after_event_index = 0; });
reject('RAF rejects before-pulse checkpoint not immediately before its start', f => { f.evidence.owner_checkpoints[0].boundary = 'after-pulse'; });
reject('RAF rejects after-pulse checkpoint not at a pulse end', f => { f.evidence.owner_checkpoints[1].after_event_index = 0; f.evidence.owner_checkpoints[1].clock_ms = 100000; });
reject('RAF rejects omitted before-pulse coverage', f => { f.evidence.owner_checkpoints.splice(2, 1); f.evidence.owner_checkpoints.forEach((e, i) => { e.index = i; }); });
reject('RAF rejects omitted after-pulse coverage', f => { f.evidence.owner_checkpoints.splice(3, 1); });
reject('RAF rejects duplicate before-pulse checkpoint', f => { f.evidence.owner_checkpoints.splice(1, 0, copy(f.evidence.owner_checkpoints[0])); f.evidence.owner_checkpoints.forEach((e, i) => { e.index = i; }); });
reject('RAF rejects stale mini controller frame ID', f => { f.evidence.owner_checkpoints[2].mini.frame_id = 2; }, { mini: true });
reject('RAF rejects hidden mini pending behind absent owner', f => { f.evidence.owner_checkpoints[1].mini = null; }, { mini: true });
reject('RAF rejects inactive mini controller retaining a frame', f => { f.evidence.owner_checkpoints[1].mini.active = false; }, { mini: true });
reject('RAF rejects finished mini controller retaining a frame', f => { f.evidence.owner_checkpoints[1].mini.finished = true; }, { mini: true });
reject('RAF rejects destroyed active mini controller', f => { f.evidence.owner_checkpoints[1].mini.destroyed = true; }, { mini: true });
reject('RAF rejects arbitrary mini ID outside the explicit ID0 profile', f => { f.evidence.owner_checkpoints[1].mini.id = 1; }, { mini: true });
reject('RAF rejects ACK declaration before any live mini', f => { f.evidence.owner_checkpoints[0].boundary = 'ack-retired'; }, { mini: true });
reject('RAF rejects duplicate ACK declaration', f => { f.evidence.owner_checkpoints[4].boundary = 'ack-retired'; }, { mini: true });
reject('RAF rejects declared post-ACK fresh pulse at ACK event', f => {
  const row = f.evidence.owner_checkpoints[4], ack = f.evidence.owner_checkpoints[3]; row.after_event_index = ack.after_event_index; row.clock_ms = ack.clock_ms;
}, { mini: true });
reject('RAF rejects absent post-retirement fresh pulse when required', f => { f.evidence.owner_checkpoints[4].boundary = 'boot'; }, { mini: true, requirement: true });
test('RAF rejects non-boolean retirement requirement', () => {
  const f = buildSyntheticNormalRafFixture();
  assert.throws(() => verifyNormalRafEvidence(f.evidence, { expectedAdmission: f.expectedAdmission, requireMiniRetirement: 1 }), /Literal retirement requirement/);
});

test('RAF rejects a fully owned mini request revived after retirement even without a later checkpoint', () => {
  const f = buildSyntheticNormalRafFixture({ mini: true });
  assert.equal(verify(f).mini_retirement_observed, true);
  const owner = copy(f.expectedAdmission.realm_raf_ledger[1]); owner.index = 6; owner.id = 6; owner.clock_ms = 100110;
  const request = { index: 12, kind: 'raf-request', clock_ms: 100110, id: 6, role: 'imported-mini', ownership: copy(owner.ownership) };
  f.evidence.events.splice(12, 0, request); f.evidence.events.forEach((row, index) => { row.index = index; });
  const revived = { id: 6, role: 'imported-mini' }; find(f, 'raf-pulse-end', 1).pending.push(copy(revived)); find(f, 'raf-clear').pending.push(copy(revived));
  f.expectedAdmission.realm_raf_ledger.push(owner); f.expectedAdmission.realm_raf_summary.requests++;
  // Keep only the earlier declared retirement so the rejection depends on the
  // complete subsequent queue sequence, not a forged later checkpoint field.
  f.evidence.owner_checkpoints.splice(4);
  assert.throws(() => verify(f), /No post-retirement mini callback generation/);
});

test('RAF requires a genuinely later pulse after retirement, not only a checkpoint name', () => {
  const f = buildSyntheticNormalRafFixture({ mini: true });
  f.evidence.owner_checkpoints.splice(4, 1); f.evidence.owner_checkpoints.forEach((row, index) => { row.index = index; });
  assert.throws(() => verify(f, true), /Complete optional boot\/live\/retirement\/fresh app/);
});

test('RAF repeated cleared owner checkpoints cannot fabricate a live application frame', () => {
  const f = buildSyntheticNormalRafFixture(), row = find(f, 'raf-clear');
  f.evidence.owner_checkpoints.push({ index: 4, after_event_index: row.index, boundary: 'cleared', clock_ms: row.clock_ms, app: 0, mini: null });
  assert.equal(verify(f).pending_after_clear, 0);
  f.evidence.owner_checkpoints.at(-1).app = 1; assert.throws(() => verify(f));
});
