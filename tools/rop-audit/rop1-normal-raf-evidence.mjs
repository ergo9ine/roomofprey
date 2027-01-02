// Saved source/RAF receipts only. No producer, realm, DOM, game or runtime runs.
// Pack 1's modular host lanes are the current RAF owner. The legacy single app
// module remains accepted only for saved/synthetic pre-cutover fixtures.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from './rop1-normal-source-limit.mjs';

export const NORMAL_RAF_EVIDENCE_LIMITS = Object.freeze({ max_events: 100000, max_pulses: 4096,
  max_modules: 1024, max_module_bytes: NORMAL_SOURCE_MODULE_LIMIT_BYTES, max_source_bytes: 64 * 1024 * 1024, max_checkpoints: 8192 });
// New fixed profile chosen before its first execution. No caller limit override
// and no change to the old 4096-pulse saved verifier's admission.
export const NORMAL_EARNED_ID0_RAF_LIMITS = Object.freeze({ ...NORMAL_RAF_EVIDENCE_LIMITS,
  max_events: 200000, max_pulses: 18000, max_checkpoints: 36032 });
const HASH = /^[0-9a-f]{64}$/;
const ROLES = ['app', 'imported-mini'];
// Canonical saved role-module candidates without any live file read. Modular
// Pack-1 host lanes own the current registrations; the legacy app.js path is a
// fallback for already-saved and synthetic pre-cutover fixtures.
const ROLE_PATHS = Object.freeze({
  app: Object.freeze(['src/packs/rop1/adapters/frame-loop.js', 'src/packs/rop1/adapters/boot.js', 'src/app.js']),
  'imported-mini': Object.freeze(['src/packs/rop1/presentation/minigames/controller.js']),
});
const hash = value => createHash('sha256').update(value).digest('hex');

/** Fixed saved role-module candidate paths for one ownership role.
 * @param {string} root
 * @param {'app' | 'imported-mini'} role
 * @returns {string[]} */
export function normalRafRolePaths(root, role) {
  assert.equal(typeof root, 'string'); assert.ok(ROLES.includes(role), 'Known RAF ownership role');
  return ROLE_PATHS[role].map(relative => resolve(root, relative));
}

/** Select the first admitted candidate module for each role from saved module
 * records. Paths are compared structurally; no live file is read.
 * @param {string} root
 * @param {Array<{ path: string, identifier: string }>} modules
 * @returns {Map<string, any>} role -> admitted module record */
export function normalRafRoleModules(root, modules) {
  assert.ok(Array.isArray(modules), 'Saved RAF module array');
  const byPath = new Map(modules.map(module => [resolve(module.path), module])), selected = new Map();
  for (const role of ROLES) {
    const module = normalRafRolePaths(root, role).map(path => byPath.get(path)).find(Boolean);
    if (module) selected.set(role, module);
  }
  return selected;
}
function data(value, names, label) {
  assert.ok(value && Object.getPrototypeOf(value) === Object.prototype, label + ' plain record');
  assert.deepEqual(Reflect.ownKeys(value).sort(), [...names].sort(), label + ' exact fields');
  const descriptors = Object.getOwnPropertyDescriptors(value), out = {};
  for (const name of names) {
    const d = descriptors[name]; assert.ok(d && Object.hasOwn(d, 'value') && d.enumerable, label + ' own data field ' + name); out[name] = d.value;
  }
  return out;
}
function array(value, cap, label) {
  assert.ok(Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype && value.length <= cap, label + ' bounded plain array');
  assert.deepEqual(Reflect.ownKeys(value).sort(), ['length', ...Array.from({ length: value.length }, (_, i) => String(i))].sort(), label + ' dense array');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (let i = 0; i < value.length; i++) assert.ok(Object.hasOwn(descriptors[i], 'value') && descriptors[i].enumerable, label + ' data element');
  return value;
}
function integer(value, min = 0, max = Number.MAX_SAFE_INTEGER, label = 'RAF integer') {
  assert.ok(Number.isSafeInteger(value) && value >= min && value <= max, label); return value;
}
function boolean(value, label) { assert.equal(typeof value, 'boolean', label); return value; }
function siteFor(node, operation, role, functionName, source) {
  const callee = node.callee, anchor = callee.type === 'MemberExpression' ? callee.property : callee;
  return { operation, role, line: anchor.loc.start.line, column: anchor.loc.start.column + 1,
    call_line: node.loc.start.line, call_column: node.loc.start.column + 1, start: node.start, end: node.end,
    sha256: hash(source.slice(node.start, node.end)), function_name: functionName };
}

function namedIdentifier(node, name) { return node?.type === 'Identifier' && node.name === name; }
function hasTopLevelFunction(ast, name) {
  return ast.body.some(statement => {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    return declaration?.type === 'FunctionDeclaration' && declaration.id?.name === name;
  });
}
function legacyAppRequest(callee, functionName, args) {
  return (functionName === 'frameLoop' || functionName === 'boot')
    && namedIdentifier(callee, 'requestAnimationFrame') && args.length === 1
    && namedIdentifier(args[0], 'frameLoop');
}
function modularLoopRequest(callee, functionName, args) {
  return functionName === 'frameLoopBody' && namedIdentifier(callee, 'rop1RequestFrame')
    && args.length === 2 && namedIdentifier(args[0], 'c') && namedIdentifier(args[1], 'loop');
}
const MODULAR_BOOT_FUNCTIONS = new Set(['requestFrameOf', 'startRop1BootPump', 'startFramePump', 'startBootSplash', 'bootRop1Host']);
function modularBootRequest(callee, stack, args) {
  if (stack.length < 1 || stack.length > 2) return false;
  const immediate = stack.at(-1), owner = stack.length === 2 ? stack[0] : immediate, name = immediate ?? owner;
  const callbackArgument = args[0];
  return MODULAR_BOOT_FUNCTIONS.has(name) && namedIdentifier(callee, 'requestAnimationFrame') && args.length === 1
    && (namedIdentifier(callbackArgument, 'frameLoop') || namedIdentifier(callbackArgument, 'callback')
      || callbackArgument?.type === 'ArrowFunctionExpression' || callbackArgument?.type === 'FunctionExpression');
}

/** Regenerate only the fixed product RAF registration/cancellation call sites.
 * The source is a saved caller-admitted string, never read from current files.
 * Pack-1 app sites are the modular `frameLoopBody`/`rop1RequestFrame` lane, the
 * boot `requestFrameOf` wrapper, or the legacy single-module `frameLoop`/`boot`
 * fixture; the mini sites are the controller factory or its extracted
 * `createFrameMethods` method group in the same saved module. */
export function deriveNormalRafSites(source, role) {
  assert.equal(typeof source, 'string'); assert.ok(Buffer.byteLength(source) > 0 && Buffer.byteLength(source) <= NORMAL_RAF_EVIDENCE_LIMITS.max_module_bytes);
  assert.ok(ROLES.includes(role)); const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true }), sites = [];
  const member = (node, owner, property) => node?.type === 'MemberExpression' && !node.computed && !node.optional
    && node.object.type === 'Identifier' && node.object.name === owner && node.property.name === property;
  const frameId = node => node?.type === 'MemberExpression' && !node.computed && !node.optional
    && node.object.type === 'ThisExpression' && node.property.name === '_frameId';
  function callback(node) {
    const call = node?.body, c = call?.callee;
    return node?.type === 'ArrowFunctionExpression' && !node.async && node.params.length === 1 && node.params[0].type === 'Identifier'
      && call.type === 'CallExpression' && !call.optional && c.type === 'MemberExpression' && !c.computed && !c.optional
      && c.object.type === 'ThisExpression' && c.property.name === '_frame' && call.arguments.length === 1
      && call.arguments[0].type === 'Identifier' && call.arguments[0].name === node.params[0].name;
  }
  const miniFactory = hasTopLevelFunction(ast, 'createMiniGameController');
  function walk(node, parent = null, functions = []) {
    if (!node || typeof node !== 'object') return;
    let next = functions;
    if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) {
      next = [...functions, node.id?.name ?? (parent?.type === 'Property' && parent.method && !parent.computed ? parent.key.name ?? parent.key.value : null)];
    }
    if (node.type === 'CallExpression' && !node.optional) {
      const c = node.callee, functionName = next.at(-1), args = node.arguments, arg = args[0];
      if (role === 'app' && next.length === 1 && (legacyAppRequest(c, functionName, args) || modularLoopRequest(c, functionName, args))) {
        sites.push(siteFor(node, 'request', role, functionName, source));
      } else if (role === 'app' && modularBootRequest(c, next, args)) {
        sites.push(siteFor(node, 'request', role, functionName, source));
      } else if (role === 'imported-mini' && next.length === 2 && args.length === 1
        && (next[0] === 'createMiniGameController'
          || (next[0] === 'createFrameMethods' && miniFactory))) {
        if (functionName === '_schedule' && member(c, 'scheduler', 'requestFrame') && callback(arg)) sites.push(siteFor(node, 'request', role, functionName, source));
        else if (functionName === '_stopFrames' && member(c, 'scheduler', 'cancelFrame') && frameId(arg)) sites.push(siteFor(node, 'cancel', role, functionName, source));
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (['start', 'end', 'loc'].includes(key)) continue;
      if (Array.isArray(value)) value.forEach(child => walk(child, node, next)); else if (value && typeof value === 'object') walk(value, node, next);
    }
  }
  walk(ast); assert.ok(sites.length > 0, 'Original fixed RAF call sites required'); return Object.freeze(sites.map(site => Object.freeze(site)));
}

function admission(value, limits) {
  const a = data(value, ['root', 'modules', 'realm_raf_ledger', 'realm_raf_summary'], 'RAF expected admission');
  assert.ok(typeof a.root === 'string' && isAbsolute(a.root), 'Absolute admitted root');
  const modules = new Map(), scripts = new Map(), paths = new Set(); let sourceBytes = 0;
  for (const value of array(a.modules, NORMAL_RAF_EVIDENCE_LIMITS.max_modules, 'RAF modules')) {
    const m = data(value, ['path', 'identifier', 'bytes', 'sha256', 'compiled_sha256', 'observer_appended', 'source', 'sites'], 'Saved source module');
    assert.ok(typeof m.path === 'string' && isAbsolute(m.path)); const path = process.platform === 'win32' ? resolve(m.path).toLowerCase() : resolve(m.path);
    assert.ok(!paths.has(path), 'Distinct admitted RAF source path'); paths.add(path);
    const identifier = pathToFileURL(resolve(m.path)).href; assert.equal(m.identifier, identifier); assert.ok(!modules.has(identifier), 'Distinct RAF module identifier');
    assert.equal(typeof m.source, 'string'); const bytes = Buffer.from(m.source); assert.equal(bytes.toString('utf8'), m.source);
    integer(bytes.length, 1, NORMAL_RAF_EVIDENCE_LIMITS.max_module_bytes, 'Bounded saved RAF source'); sourceBytes += bytes.length;
    assert.ok(sourceBytes <= NORMAL_RAF_EVIDENCE_LIMITS.max_source_bytes); assert.equal(m.bytes, bytes.length); assert.equal(m.sha256, hash(bytes)); assert.match(m.compiled_sha256, HASH);
    boolean(m.observer_appended, 'Recorded observer status'); if (!m.observer_appended) assert.equal(m.compiled_sha256, m.sha256, 'Unmodified compiled source hash');
    array(m.sites, NORMAL_RAF_EVIDENCE_LIMITS.max_events, 'Caller-admitted clock sites');
    modules.set(identifier, m);
  }
  const roleModules = normalRafRoleModules(a.root, [...modules.values()]);
  assert.ok(roleModules.has('app'), 'Admitted original app RAF module');
  const roleSources = new Map([...roleModules].map(([role, module]) => [role, module.identifier]));
  const sites = new Map([...roleModules].map(([role, module]) => [module.identifier, deriveNormalRafSites(module.source, role)]));
  const owners = array(a.realm_raf_ledger, limits.max_events, 'Realm RAF ownership ledger');
  let context = null;
  function validateOwnership(value, operation, role) {
    const o = data(value, ['operation', 'role', 'identifier', 'source_sha256', 'compiled_sha256', 'script_id', 'execution_context_id', 'site'], 'RAF ownership');
    assert.equal(o.operation, operation); assert.equal(o.role, role); assert.equal(o.identifier, roleSources.get(role), 'Fixed original RAF owner module');
    const m = modules.get(o.identifier); assert.ok(m, 'Ownership module is admitted'); assert.equal(o.source_sha256, m.sha256); assert.equal(o.compiled_sha256, m.compiled_sha256);
    assert.ok(typeof o.script_id === 'string' && /^\d+$/.test(o.script_id)); integer(o.execution_context_id, 1);
    if (context === null) context = o.execution_context_id; assert.equal(o.execution_context_id, context, 'One recorded RAF realm context');
    if (!scripts.has(o.identifier)) scripts.set(o.identifier, o.script_id); assert.equal(scripts.get(o.identifier), o.script_id, 'Stable recorded RAF script');
    for (const [identifier, script] of scripts) if (identifier !== o.identifier) assert.notEqual(script, o.script_id, 'Distinct recorded module scripts');
    data(o.site, ['operation', 'role', 'line', 'column', 'call_line', 'call_column', 'start', 'end', 'sha256', 'function_name'], 'RAF source site');
    assert.ok(sites.get(o.identifier).some(site => Object.keys(site).every(key => site[key] === o.site[key])), 'Independently regenerated original RAF AST site');
    return o;
  }
  return { ...a, owners, validateOwnership };
}
const pairs = pending => [...pending].map(([id, role]) => ({ id, role }));

/** The queue metadata and optional owner checkpoints are saved observations.
 * This checks their grammar/provenance; it never proves an actual game ACK,
 * fresh room paint, native instructions, physical input or a security sandbox.
 * Missing controller checkpoints remain NOT_PROVEN unless explicitly required. */
export function verifyNormalRafEvidence(evidence, options = {}) {
  return verifyRaf(evidence, options, NORMAL_RAF_EVIDENCE_LIMITS);
}

export function verifyNormalEarnedId0RafEvidence(evidence, options = {}) {
  return verifyRaf(evidence, options, NORMAL_EARNED_ID0_RAF_LIMITS);
}

function verifyRaf(evidence, options, limits) {
  const opt = data(options, Object.hasOwn(options, 'requireMiniRetirement') ? ['expectedAdmission', 'requireMiniRetirement'] : ['expectedAdmission'], 'RAF verification options');
  const requireRetirement = opt.requireMiniRetirement ?? false; boolean(requireRetirement, 'Literal retirement requirement');
  const e = data(evidence, ['schema_version', 'clock_start_ms', 'pulse_ms', 'events', 'owner_checkpoints'], 'Saved RAF evidence');
  assert.equal(e.schema_version, 1); integer(e.clock_start_ms); integer(e.pulse_ms, 1, 250);
  const a = admission(opt.expectedAdmission, limits), events = array(e.events, limits.max_events, 'Queue RAF events'); assert.ok(events.length > 0);
  const checkpoints = array(e.owner_checkpoints, limits.max_checkpoints, 'RAF owner checkpoints');
  const pending = new Map(), allocated = new Map(), history = [], pulses = []; let clock = e.clock_start_ms, active = null, cleared = false;
  let requests = 0, cancels = 0, callbacks = 0, ownershipAt = 0, lastId = 0;
  function ownership(row, operation, role) {
    const owner = data(a.owners[ownershipAt], ['index', 'kind', 'clock_ms', 'id', 'ownership'], 'Realm RAF operation');
    assert.equal(owner.index, ownershipAt++); assert.equal(owner.kind, 'raf-owner-' + operation); assert.equal(owner.clock_ms, clock); assert.equal(owner.id, row.id);
    assert.deepEqual(row.ownership, owner.ownership, 'Queue ownership is the exact separate realm receipt'); return a.validateOwnership(row.ownership, operation, role);
  }
  const skipped = () => {
    while (active.cursor < active.started.length && !pending.has(active.started[active.cursor])) {
      const id = active.started[active.cursor++]; assert.ok(active.cancelled.has(id), 'Snapshot callback omitted without cancellation'); active.skipped.push(id);
    }
  };
  for (const [index, value] of events.entries()) {
    assert.equal(cleared, false, 'No queue activity after positive clear');
    const kindDescriptor = value && Object.getOwnPropertyDescriptor(value, 'kind');
    assert.ok(kindDescriptor && Object.hasOwn(kindDescriptor, 'value') && typeof kindDescriptor.value === 'string', 'Own data event kind');
    const extras = { 'raf-request': ['id', 'role', 'ownership'], 'raf-cancel': ['id', 'role', 'ownership'],
      'raf-pulse-begin': ['started'], 'raf-callback': ['id', 'role'], 'raf-pulse-end': ['started', 'ran', 'cancelled', 'pending'], 'raf-clear': ['pending'] }[kindDescriptor.value];
    assert.ok(extras, 'Known saved RAF event kind'); const row = data(value, ['index', 'kind', 'clock_ms', ...extras], 'Queue RAF event'); assert.equal(row.index, index);
    integer(row.clock_ms, 0, Number.MAX_SAFE_INTEGER, 'Exact safe logical event clock');
    if (Object.hasOwn(row, 'started')) array(row.started, NORMAL_RAF_EVIDENCE_LIMITS.max_events, 'Pulse-start ID array');
    if (Object.hasOwn(row, 'ran')) array(row.ran, NORMAL_RAF_EVIDENCE_LIMITS.max_events, 'Pulse callback array');
    if (Object.hasOwn(row, 'cancelled')) array(row.cancelled, NORMAL_RAF_EVIDENCE_LIMITS.max_events, 'Pulse cancellation array');
    if (Object.hasOwn(row, 'pending')) array(row.pending, NORMAL_RAF_EVIDENCE_LIMITS.max_events, 'Saved pending queue array');
    if (row.kind === 'raf-pulse-begin') {
      assert.equal(active, null, 'No overlapping RAF pulse'); assert.ok(pulses.length < limits.max_pulses);
      assert.equal(row.clock_ms, clock + e.pulse_ms, 'Exactly one recorded monotone logical pulse'); clock = row.clock_ms;
      assert.deepEqual(row.started, [...pending.keys()], 'Pulse starts from the actual reconstructed queue snapshot');
      assert.equal([...pending.values()].filter(role => role === 'app').length, 1, 'Exactly one live app RAF at pulse start');
      active = { index, started: [...pending.keys()], cursor: 0, ran: [], cancelled: new Set(), skipped: [] };
    } else {
      assert.equal(row.clock_ms, clock, 'RAF operations belong to the current logical pulse');
      if (row.kind === 'raf-request') {
        integer(row.id, 1); assert.equal(row.id, ++lastId, 'Fresh monotone RAF ID without reuse or gaps'); assert.ok(ROLES.includes(row.role)); ownership(row, 'request', row.role);
        assert.ok(![...pending.values()].includes(row.role), 'At most one pending frame for each actual owner'); allocated.set(row.id, row.role); pending.set(row.id, row.role); requests++;
      } else if (row.kind === 'raf-cancel') {
        integer(row.id, 1); const role = allocated.get(row.id); assert.ok(role, 'Unknown RAF cancellation cannot impersonate an owned ID');
        assert.equal(row.role, pending.get(row.id) ?? null, 'Cancel records the actual old queued role'); ownership(row, 'cancel', role);
        if (active?.started.includes(row.id) && !active.ran.some(r => r.id === row.id)) active.cancelled.add(row.id); pending.delete(row.id); cancels++;
      } else if (row.kind === 'raf-callback') {
        assert.ok(active, 'Callback requires a recorded pulse'); skipped(); assert.equal(row.id, active.started[active.cursor++], 'Callbacks follow only the pulse-start snapshot order');
        assert.equal(row.role, pending.get(row.id), 'Callback belongs to its pending original owner'); pending.delete(row.id); active.ran.push({ id: row.id, role: row.role }); callbacks++;
      } else if (row.kind === 'raf-pulse-end') {
        assert.ok(active, 'Pulse end requires a recorded start'); skipped(); assert.equal(active.cursor, active.started.length, 'Every uncancelled snapshot callback ran exactly once');
        assert.deepEqual(row.started, active.started); assert.deepEqual(row.ran, active.ran); assert.deepEqual(row.cancelled, active.skipped, 'Cancelled callbacks follow snapshot order, not cancellation call order');
        assert.deepEqual(row.pending, pairs(pending), 'New callback requests defer to the next pulse');
        pulses.push({ begin_index: active.index, end_index: index, clock_ms: clock, ran: [...active.ran], pending: pairs(pending) }); active = null;
      } else {
        assert.equal(active, null, 'Cannot clear a running pulse'); assert.deepEqual(row.pending, pairs(pending), 'Clear positively preserves its complete pre-clear queue'); pending.clear(); cleared = true;
      }
    }
    history.push({ kind: row.kind, clock_ms: clock, pending: pairs(pending), active: Boolean(active), cleared });
  }
  assert.equal(active, null, 'No unfinished RAF pulse'); assert.equal(cleared, true, 'Positive final RAF clear required'); assert.equal(pending.size, 0); assert.equal(ownershipAt, a.owners.length, 'No omitted or extra source-owned RAF operation');
  const summary = data(a.realm_raf_summary, ['enabled', 'requests', 'cancels', 'denied', 'scope', 'callback_execution'], 'Recorded realm RAF summary');
  assert.deepEqual(summary, { enabled: true, requests, cancels, denied: 0,
    scope: 'EXACT_ORIGINAL_LEXICAL_SOURCE_SITES_PRIVATE_CONTEXT_AND_COMPILED_HASH', callback_execution: 'TRUSTED_QUEUE_OWNED_NOT_EXECUTED_BY_REALM_BROKER' }, 'Realm operation summary is derived from complete saved queue/ownership sequences');
  const ownerResult = verifyOwnerCheckpoints(checkpoints, history, pulses, requireRetirement, limits === NORMAL_EARNED_ID0_RAF_LIMITS);
  return Object.freeze({ status: 'SAVED_RAF_QUEUE_RECEIPTS_VERIFIED', events: events.length, requests, cancels, callbacks, pulses: pulses.length,
    ownership_records: ownershipAt, pending_after_clear: 0, ...ownerResult,
    source_binding: 'SAVED_SOURCE_HASH_AND_FIXED_AST_CALLER_METADATA_REGENERATED',
    script_context_binding: 'RECORDED_SCRIPT_CONTEXT_RECEIPTS_CHECKED_NOT_LIVE_INSPECTOR_REPROVED',
    compiled_observer_suffix: 'CALLER_ADMITTED_COMPILED_HASH_NOT_SUFFIX_BYTES_REDERIVED_HERE',
    game_result_ack: 'NOT_PROVEN', fresh_room_renderer: 'NOT_PROVEN', actual_game_reachability: 'NOT_PROVEN',
    stack_pointer: 'NOT_PROVEN', instruction_trace: 'NOT_PROVEN', physical_os_input: 'NOT_PROVEN', security_sandbox: 'NOT_PROVEN',
    accepted_scoped_result: false, game_pixel_credit: 0, full_pack_parity: 'NOT_PROVEN' });
}

function verifyOwnerCheckpoints(checkpoints, history, pulses, requireRetirement, earned) {
  let previous = -1, seenLive = false, retiredAt = null, retiredClock = null, postPulses = 0, boot = 0;
  const beforePulses = new Set(), afterPulses = new Set();
  for (const [index, value] of checkpoints.entries()) {
    const row = data(value, ['index', 'after_event_index', 'boundary', 'clock_ms', 'app', 'mini'], 'Saved RAF owner checkpoint'); assert.equal(row.index, index);
    integer(row.after_event_index, previous, history.length - 1); previous = row.after_event_index; const state = history[row.after_event_index];
    assert.ok(state && !state.active, 'Owner checkpoint is outside an executing pulse'); assert.equal(row.clock_ms, state.clock_ms);
    const app = state.pending.filter(p => p.role === 'app'), mini = state.pending.filter(p => p.role === 'imported-mini');
    assert.equal(row.app, app.length); assert.ok(['before-pulse', 'after-pulse', 'boot', 'mini-live', 'mini-paused', 'mini-finished', 'ack-retired', 'post-ack-app-pulse', 'cleared',
      ...(earned ? ['cleanup-retired-before-clear'] : [])].includes(row.boundary));
    assert.equal(row.app, row.boundary === 'cleared' ? 0 : 1, 'Stable owner checkpoint has one app frame before cleanup');
    if (row.mini === null) assert.equal(mini.length, 0, 'Absent mini has no pending callback');
    else {
      const m = data(row.mini, ['id', 'active', 'finished', 'destroyed', 'frame_id'], 'Saved mini controller owner'); assert.equal(m.id, 0);
      for (const field of ['active', 'finished', 'destroyed']) boolean(m[field], 'Observed mini ' + field);
      const live = m.active && !m.finished && !m.destroyed;
      if (live) { integer(m.frame_id, 1); assert.deepEqual(mini, [{ id: m.frame_id, role: 'imported-mini' }], 'Live mini controller owns its exact pending frame ID'); }
      else { assert.equal(m.frame_id, null, 'Inactive/finished/destroyed controller frame is retired'); assert.equal(mini.length, 0); }
      if (m.destroyed) assert.equal(m.active, false, 'Destroyed controller is inactive');
    }
    if (retiredAt !== null) { assert.equal(row.mini, null, 'No mini owner revival after ACK retirement'); assert.equal(mini.length, 0); }
    if (row.boundary === 'before-pulse') {
      const next = history[row.after_event_index + 1];
      assert.ok(next?.kind === 'raf-pulse-begin' && next.clock_ms > row.clock_ms, 'Before-pulse checkpoint immediately precedes its pulse-start event');
      assert.ok(!beforePulses.has(row.after_event_index + 1), 'One before-pulse checkpoint per pulse'); beforePulses.add(row.after_event_index + 1);
    } else if (row.boundary === 'after-pulse') {
      assert.equal(state.kind, 'raf-pulse-end', 'After-pulse checkpoint references the exact pulse-end event');
      assert.ok(!afterPulses.has(row.after_event_index), 'One after-pulse checkpoint per pulse'); afterPulses.add(row.after_event_index);
    } else if (row.boundary === 'boot') { assert.equal(seenLive, false); assert.equal(retiredAt, null); assert.equal(row.mini, null); boot++; }
    else if (row.boundary === 'mini-live') { assert.equal(retiredAt, null); assert.ok(row.mini?.active && !row.mini.finished && !row.mini.destroyed); seenLive = true; }
    else if (row.boundary === 'mini-paused') { assert.ok(seenLive && row.mini && row.mini.active === false && row.mini.finished === false && row.mini.destroyed === false); }
    else if (row.boundary === 'mini-finished') { assert.ok(seenLive && row.mini?.finished === true); }
    else if (row.boundary === 'ack-retired') { assert.ok(seenLive && retiredAt === null, 'One declared ACK retirement follows a live mini'); assert.equal(row.mini, null); retiredAt = row.after_event_index; retiredClock = row.clock_ms; }
    else if (row.boundary === 'post-ack-app-pulse') {
      assert.ok(retiredAt !== null && row.mini === null);
      const fresh = pulses.filter(p => p.begin_index > retiredAt && p.end_index <= row.after_event_index && p.clock_ms > retiredClock);
      assert.ok(fresh.length > 0 && fresh.every(p => p.ran.length === 1 && p.ran[0].role === 'app' && p.pending.length === 1 && p.pending[0].role === 'app'), 'Fresh app-only RAF pulse after declared retirement'); postPulses = fresh.length;
    } else if (row.boundary === 'cleanup-retired-before-clear') {
      assert.equal(earned, true); assert.equal(state.cleared, false); assert.equal(row.mini, null);
      assert.equal(mini.length, 0, 'Cleanup only observes prior mini cancellation, never supplies an ACK proof');
    } else assert.ok(state.cleared && row.mini === null, 'Positive cleared owner checkpoint');
  }
  if (beforePulses.size || afterPulses.size) {
    assert.deepEqual([...beforePulses], pulses.map(p => p.begin_index), 'Every recorded pulse has its exact before-pulse owner checkpoint');
    assert.deepEqual([...afterPulses], pulses.map(p => p.end_index), 'Every recorded pulse has its exact after-pulse owner checkpoint');
  }
  if (retiredAt !== null) for (let i = retiredAt + 1; i < history.length; i++) assert.equal(history[i].pending.some(p => p.role === 'imported-mini'), false, 'No post-retirement mini callback generation');
  if (requireRetirement) assert.ok(boot > 0 && seenLive && retiredAt !== null && postPulses > 0, 'Complete optional boot/live/retirement/fresh app checkpoints required');
  return { owner_checkpoints: checkpoints.length, mini_retirement_observed: retiredAt !== null, post_retirement_app_pulses: postPulses,
    mini_controller_identity_generation: 'NOT_RECORDED', mini_retirement_scope: retiredAt === null ? 'NOT_PROVEN' : 'SAVED_CONTROLLER_FIELDS_AND_QUEUE_ONLY_NOT_GAME_ACK_PROOF' };
}
