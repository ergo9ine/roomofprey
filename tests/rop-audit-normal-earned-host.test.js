// Synthetic source/profile/API qualification only. No actual app, game,
// Canvas, native runtime, browser or success path is executed by this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';
import { NORMAL_START_LIMITS, NORMAL_BOOT_LIMITS, NORMAL_EARNED_ID0_LIMITS,
  normalEarnedInputOrdinal, validateNormalEarnedHostOptions, installNormalEarnedHiddenReflection,
  runNormalEarnedId0Host, runNormalEarnedFirstEndingHost, runNormalEarnedFirstEndingConfirmHost,
  runNormalEarnedFirstEndingInspectHost, runNormalEarnedFirstEndingSegmentedHost,
  runNormalEarnedFirstEndingNextcycleHost, runNormalEarnedFirstEndingNativeNextcycleHost }
  from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';
import { parseNormalFirstEndingOptions, runNormalFirstEndingAudit } from '../tools/rop-audit/rop1-normal-first-ending-audit.mjs';
import { NORMAL_INPUT_KEY_TUPLES, NORMAL_INPUT_TAPE_LIMITS, validateFocusedKeyTape } from '../tools/rop-audit/rop1-normal-input-tape.mjs';
import { validateLogicalPointerInput } from '../tools/rop-audit/rop1-normal-pointer-tape.mjs';

// Anchor scratch paths to the canonical checkout root, not the process cwd:
// on Windows the workspace can be reached through a junction on another drive.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const text = node => source.slice(node.start, node.end);
const declaration = name => ast.body.map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node)
  .find(node => node?.type === 'FunctionDeclaration' && node.id.name === name);
test('earned owner checks VM snapshot values without requiring host Array prototype identity', () => {
  const inventory = runInNewContext('[29]'), tuple = runInNewContext('[29,0,0]');
  assert.throws(() => assert.deepEqual(inventory, [29]));
  assert.deepEqual(JSON.parse(JSON.stringify(inventory)), [29]);
  assert.deepEqual(JSON.parse(JSON.stringify(tuple)), [29, 0, 0]);
  assert.match(source, /assert\.deepEqual\(plain\(s\.inventory\), \[29\]\)/);
  assert.match(source, /assert\.deepEqual\(plain\(s\.useData\), \[29, 0, 0\]\)/);
  assert.throws(() => assert.deepEqual(JSON.parse(JSON.stringify(runInNewContext('[28]'))), [29]));
});
function nodes(node, predicate) {
  const out = [];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.type && predicate(value)) out.push(value);
    for (const [key, child] of Object.entries(value)) {
      if (['start', 'end'].includes(key)) continue;
      if (Array.isArray(child)) for (const item of child) visit(item); else if (child?.type) visit(child);
    }
  }
  visit(node); return out;
}
const core = declaration('runNormalHost');
test('actual input readiness waits for the public cursor phase without inventing a VM wait', () => {
  const properties = nodes(core, n => n.type === 'Property' && n.key?.name === 'room_idle');
  assert.equal(properties.length, 1);
  const read = new Function('o', 'state', `return ${text(properties[0].value)};`);
  const idle = snapshot => snapshot.wait == null, input = nativeCursorInput => ({ session: { nativeCursorInput }, isRoomIdle: idle });
  // Public cursor owner (aea0f2f6): unfinished input/paint state is on session.nativeCursorInput, not the snapshot.
  for (const nativeCursorInput of [undefined, null, { pending: false }, { pending: false, movement: null },
    { pending: false, movement: { mode: 'item' } }])
    assert.equal(read(input(nativeCursorInput), { snapshot: { wait: null } }), true);
  for (const nativeCursorInput of [{ pending: true }, { pending: false, movement: { mode: 'foot' } }, { pending: false, movement: { mode: 'examine' } }])
    assert.equal(read(input(nativeCursorInput), { snapshot: { wait: null } }), false);
  assert.equal(read(input(null), { snapshot: { wait: 'dialogue' } }), false);
  assert.equal(read({ session: null, isRoomIdle: idle }, { snapshot: null }), false);
});
const baselineStart = { start_ms: 100000, pulse_ms: 55, max_pulses: 2550, max_inputs: 256, max_rows: 4096,
  title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 180000 };

test('inert imports retain exact original limits and 29 literal input tuples', () => {
  assert.deepEqual(NORMAL_START_LIMITS, baselineStart);
  assert.deepEqual(NORMAL_BOOT_LIMITS, { start_ms: 100000, pulse_ms: 55, max_pulses: 96, max_inputs: 0, max_rows: 128,
    title_budget: 96, opening_budget: 0, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 30000 });
  assert.equal(NORMAL_INPUT_TAPE_LIMITS.max_pairs, 256); assert.equal(NORMAL_INPUT_KEY_TUPLES.length, 29);
  for (const limits of [NORMAL_START_LIMITS, NORMAL_BOOT_LIMITS, NORMAL_EARNED_ID0_LIMITS]) assert.ok(Object.isFrozen(limits));
  assert.deepEqual(NORMAL_EARNED_ID0_LIMITS, { start_ms: 100000, pulse_ms: 55, max_pulses: 18000, max_inputs: 16384,
    max_rows: 50000, max_png_bytes: 134217728, max_segment_pairs: 256, title_budget: 96, opening_budget: 1800,
    opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 240000 });
  assert.throws(() => { NORMAL_EARNED_ID0_LIMITS.max_inputs++; }, TypeError);
  assert.ok(!ast.body.some(node => node.type === 'ExpressionStatement' && nodes(node, value => value.type === 'CallExpression'
    && /runNormal|createNormalRealm|runNormalEarnedId0Route/.test(text(value.callee))).length));
});

test('literal options are copied/frozen and getters are never read', () => {
  const original = { root: 'synthetic-root', outputDirectory: 'synthetic-output' }, checked = validateNormalEarnedHostOptions(original);
  assert.notEqual(checked, original); assert.ok(Object.isFrozen(checked)); assert.deepEqual(checked, original);
  original.root = 'changed'; assert.equal(checked.root, 'synthetic-root');
  let reads = 0; const accessor = { outputDirectory: 'out', get root() { reads++; throw new Error('must not read'); } };
  assert.throws(() => validateNormalEarnedHostOptions(accessor), /Literal/); assert.equal(reads, 0);
});

for (const [name, options] of [
  ['null', null], ['array', []], ['empty', {}], ['missing-root', { outputDirectory: 'out' }],
  ['number', { root: 1, outputDirectory: 'out' }], ['empty-string', { root: '', outputDirectory: 'out' }],
  ['null-prototype', Object.assign(Object.create(null), { root: 'root', outputDirectory: 'out' })],
  ['inherited', Object.assign(Object.create({ state: {} }), { root: 'root', outputDirectory: 'out' })],
  ...['limits', 'profile', 'state', 'driver', 'platform', 'readSource', 'skipBoot', 'retry', 'startMs'].map(key =>
    [key, { root: 'root', outputDirectory: 'out', [key]: {} }]),
  ['symbol', { root: 'root', outputDirectory: 'out', [Symbol('override')]: true }],
]) test('rejects ' + name + ' before any output or actual platform exists', async () => {
  const directory = resolve(ROOT, 'scratch/rop1-audit-results', 'synthetic-earned-denied-must-not-exist');
  assert.equal(existsSync(directory), false); await assert.rejects(runNormalEarnedId0Host(options));
  await assert.rejects(runNormalEarnedFirstEndingHost(options));
  await assert.rejects(runNormalEarnedFirstEndingConfirmHost(options));
  await assert.rejects(runNormalEarnedFirstEndingInspectHost(options));
  await assert.rejects(runNormalEarnedFirstEndingNativeNextcycleHost(options));
  assert.equal(existsSync(directory), false);
});

test('all 16384 ordinals form consecutive 256-pair segments without resets', () => {
  let previous = null;
  for (let pair = 1; pair <= 16384; pair++) {
    const row = normalEarnedInputOrdinal(pair); assert.ok(Object.isFrozen(row)); assert.equal(row.global_pair, pair);
    assert.equal(row.segment, Math.floor((pair - 1) / 256) + 1); assert.equal(row.segment_pair, (pair - 1) % 256 + 1);
    if (previous) { assert.equal(row.global_pair, previous.global_pair + 1);
      assert.equal(row.segment_pair, previous.segment_pair === 256 ? 1 : previous.segment_pair + 1); }
    previous = row;
  }
  assert.deepEqual(previous, { global_pair: 16384, segment: 64, segment_pair: 256 });
  for (const value of [0, -1, 1.1, NaN, Infinity, '1', 16385, null, {}, true]) assert.throws(() => normalEarnedInputOrdinal(value));
});

test('earned-only boolean hidden reflection is platform semantics and restores the factory', () => {
  class Element {
    constructor() { this.attributes = new Map(); }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    setAttribute(key, value) { this.attributes.set(key, String(value)); }
    removeAttribute(key) { this.attributes.delete(key); }
  }
  const document = { createElement() { return new Element(); } }, original = document.createElement;
  const restore = installNormalEarnedHiddenReflection(document), element = document.createElement('section');
  assert.equal(element.hidden, false); element.setAttribute('hidden', ''); assert.equal(element.hidden, true);
  element.hidden = false; assert.equal(element.getAttribute('hidden'), null); element.hidden = 1; assert.equal(element.hidden, true);
  element.removeAttribute('hidden'); assert.equal(element.hidden, false); restore(); assert.equal(document.createElement, original);
  assert.throws(restore); assert.equal(Object.hasOwn(document.createElement('section'), 'hidden'), false);
});

test('new wrapper selects a private profile and enables only source-derived earned observation', () => {
  const wrapper = text(declaration('runNormalEarnedId0Host'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_ID0_PROFILE\)/);
  assert.ok(!ast.body.some(node => node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === 'runNormalHost'));
  assert.ok(text(core).includes('if (earned) limits = NORMAL_EARNED_ID0_LIMITS'));
  assert.ok(text(core).includes('...(earned ? { miniClockAlias: true, earnedObserver: true } : {})'));
  assert.ok(text(core).includes("if (earned) restoreHidden = installNormalEarnedHiddenReflection(dom.document)"));
  assert.ok(text(core).includes('if (!earned) assert.equal(owner.mg, null'));
});

test('first-ending wrapper is separate, uses the same fixed budgets and has no caller override', () => {
  const wrapper = text(declaration('runNormalEarnedFirstEndingHost'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_FIRST_ENDING_PROFILE\)/);
  assert.ok(text(core).includes('const firstEnding = profile === EARNED_FIRST_ENDING_PROFILE'));
  assert.ok(text(core).includes('if (earned) limits = NORMAL_EARNED_ID0_LIMITS'));
  assert.ok(text(core).includes('...(firstEnding ? { firstEndingObserver: true } : {})'));
  assert.equal(nodes(core, n => n.type === 'CallExpression' && /createNormalRealm/.test(text(n.callee))).length, 1);
  assert.equal(nodes(core, n => n.type === 'CallExpression' && /evaluateEntry/.test(text(n.callee))).length, 1);
});

test('popup Enter lane is a separate fixed export with no host option override', () => {
  const wrapper = text(declaration('runNormalEarnedFirstEndingConfirmHost'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_FIRST_ENDING_PROFILE, true\)/);
  assert.equal(core.params[2].type, 'AssignmentPattern'); assert.equal(core.params[2].right.value, false);
  const calls = nodes(core, n => n.type === 'CallExpression' && text(n.callee) === 'runNormalEarnedFirstEndingConfirmRoute');
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].arguments.map(text), ['bridge']);
  for (const expected of ["'WEB_VIEW_ENTER_POPUPS_ONLY_NOT_LITERAL_NATIVE_KEY_PARITY'",
    "'WEB_NORMAL_EARNED_FIRST_ENDING_CONFIRM_LANE_OBSERVED'", "'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED'",
    "if (popupAckEnter) report.audit_kind = 'actual-product-module-normal-earned-first-ending-confirm-lane-web'"])
    assert.ok(text(core).includes(expected), expected);
  assert.equal(nodes(core, n => n.type === 'CallExpression' && /createNormalRealm/.test(text(n.callee))).length, 1);
});

test('first-ending CLI admits only the exact trailing fixed flag and preserves legacy output shape', () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-first-ending-unused/result.json');
  assert.deepEqual(parseNormalFirstEndingOptions(['--output', output]), { output });
  assert.deepEqual(parseNormalFirstEndingOptions(['--output', output, '--popup-ack-enter']), { output, popup_ack_enter: true });
  for (const argv of [[], ['--popup-ack-enter', '--output', output], ['--output', output, '--popup-ack-enter', '--popup-ack-enter'],
    ['--output', output, '--profile'], ['--output', output, '--popup-ack-enter=true'], ['--output', output, '--limits']])
    assert.throws(() => parseNormalFirstEndingOptions(argv));
  const worker = readFileSync(new URL('../tools/rop-audit/rop1-normal-first-ending-audit.mjs', import.meta.url), 'utf8');
  assert.ok(worker.includes("'NORMAL_FIRST_ENDING_CONFIRM_LANE_DIAGNOSTIC_RECORDED'"));
  assert.ok(worker.includes("game_pixel_credit: 0, accepted_scoped_result: false"));
  const supervisor = readFileSync(new URL('../tools/rop-audit/rop1-winjob-supervisor.py', import.meta.url), 'utf8');
  const policy = /elif tool == "rop1-normal-first-ending-audit\.mjs":\s+require\(args in \(([\s\S]*?)\),\s*"JOB_ARGS"/.exec(supervisor)?.[1];
  assert.ok(policy, 'Exact first-ending fixed argv allowlist');
  const allowed = [...policy.matchAll(/\[[^\[\]]*\]/g)].map(match => JSON.parse(match[0]));
  const expected = [[], ['--popup-ack-enter'], ['--popup-ack-enter', '--cursor-inspect-key'],
    ['--popup-ack-enter', '--cursor-inspect-key', '--ending-scene-segments'],
    ['--popup-ack-enter', '--cursor-inspect-key', '--ending-scene-segments', '--nextcycle-owner'],
    ['--native-keys-nextcycle']];
  assert.deepEqual(allowed.map(JSON.stringify).sort(), expected.map(JSON.stringify).sort());
});

test('cursor inspect lane is a fixed separate export and uses only the unchanged bridge', () => {
  const wrapper = text(declaration('runNormalEarnedFirstEndingInspectHost'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_FIRST_ENDING_PROFILE, true, true\)/);
  assert.equal(core.params[3].type, 'AssignmentPattern'); assert.equal(core.params[3].right.value, false);
  const calls = nodes(core, n => n.type === 'CallExpression' && text(n.callee) === 'runNormalEarnedFirstEndingInspectRoute');
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].arguments.map(text), ['bridge']);
  for (const expected of ["'WEB_VIEW_EXTRA_DIGIT1_STEP135_INSPECT_ONLY_NOT_LITERAL_NATIVE_KEY_PARITY'",
    "'WEB_NORMAL_EARNED_FIRST_ENDING_INSPECT_LANE_OBSERVED'", "'EARNED_FIRST_ENDING_INSPECT_LANE_ROUTE_OBSERVED'",
    'if (cursorInspectLane) { assert.equal(popupAckEnter, true); assert.equal(profile, EARNED_FIRST_ENDING_PROFILE); }'])
    assert.ok(text(core).includes(expected), expected);
  assert.equal(nodes(core, n => n.type === 'CallExpression' && /createNormalRealm/.test(text(n.callee))).length, 1);
  assert.equal(nodes(core, n => n.type === 'CallExpression' && /evaluateEntry/.test(text(n.callee))).length, 1);
});

test('cursor inspection CLI requires both ordered literal true flags and rejects lone/overridden flags', async () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-first-ending-unused/result.json');
  assert.deepEqual(parseNormalFirstEndingOptions(['--output', output, '--popup-ack-enter', '--cursor-inspect-key']),
    { output, popup_ack_enter: true, cursor_inspect_key: true });
  for (const argv of [['--output', output, '--cursor-inspect-key'], ['--output', output, '--cursor-inspect-key', '--popup-ack-enter'],
    ['--output', output, '--popup-ack-enter', '--cursor-inspect-key=true'], ['--output', output, '--popup-ack-enter', '--cursor-inspect-key', '--cursor-inspect-key']])
    assert.throws(() => parseNormalFirstEndingOptions(argv));
  let reads = 0;
  const accessor = { output, popup_ack_enter: true, get cursor_inspect_key() { reads++; throw new Error('must not read'); } };
  for (const options of [{ output, cursor_inspect_key: true }, { output, popup_ack_enter: false, cursor_inspect_key: true },
    { output, popup_ack_enter: true, cursor_inspect_key: false }, { output, popup_ack_enter: true, cursor_inspect_key: 1 },
    { output, popup_ack_enter: true, cursor_inspect_key: true, state: {} }, accessor])
    await assert.rejects(runNormalFirstEndingAudit(options));
  assert.equal(reads, 0); assert.equal(existsSync(output + '.d'), false);
  const worker = readFileSync(new URL('../tools/rop-audit/rop1-normal-first-ending-audit.mjs', import.meta.url), 'utf8');
  assert.ok(worker.includes("'NORMAL_FIRST_ENDING_INSPECT_LANE_DIAGNOSTIC_RECORDED'"));
  assert.ok(worker.includes('game_pixel_credit: 0, accepted_scoped_result: false'));
});

test('first-ending worker rejects false, extra or accessor lane options before any execution', async () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-first-ending-unused/result.json');
  let reads = 0;
  const accessor = { output, get popup_ack_enter() { reads++; throw new Error('must not read'); } };
  for (const options of [{ output, popup_ack_enter: false }, { output, popup_ack_enter: 1 },
    { output, popup_ack_enter: true, profile: 'override' }, { output, [Symbol('lane')]: true }, accessor])
    await assert.rejects(runNormalFirstEndingAudit(options));
  assert.equal(reads, 0); assert.equal(existsSync(output + '.d'), false);
});

test('first-ending hold is a fixed maximum of 30 real scheduled pulses, admitted before pair reservation', () => {
  assert.match(source, /const FIRST_ENDING_MAX_HOLD_PULSES = 30;/);
  for (const value of [1, 30]) {
    assert.equal(validateFocusedKeyTape([{ key: 'Enter', code: 'Enter', hold_pulses: value }])[0].hold_pulses, value);
    assert.equal(validateLogicalPointerInput({ x: 120, y: 200, pointerId: 0, hold_pulses: value }).hold_pulses, value);
  }
  for (const name of ['earnedKey', 'earnedPointer']) {
    const node = nodes(core, n => n.type === 'VariableDeclarator' && n.id.name === name)[0], body = text(node);
    assert.match(body, /if \(firstEnding\) assert\.ok\(input\.hold_pulses <= FIRST_ENDING_MAX_HOLD_PULSES/);
    assert.ok(body.indexOf('input.hold_pulses <= FIRST_ENDING_MAX_HOLD_PULSES') < body.indexOf('reserveEarnedInput('));
    assert.ok(body.includes(name === 'earnedKey' ? 'await replayFocusedKeyPair(' : 'await replayLogicalPointerPair('));
  }
  // The original shared helper limit remains unchanged, not raised or reset.
  assert.equal(NORMAL_INPUT_TAPE_LIMITS.max_hold_pulses, 120);
  assert.equal(validateFocusedKeyTape([{ key: 'Enter', code: 'Enter', hold_pulses: 31 }])[0].hold_pulses, 31);
});

test('first-ending observes only actual mini0..5 owners and complete per-generation retirement', () => {
  const body = text(core);
  for (const expected of ['owner.mg.id >= 0 && owner.mg.id <= (secondCycle ? 6 : 5)', "'actual-earned-mini-mounted'", "'actual-earned-mini-retired'",
    'assert.equal(retired.controller.destroyed, true', 'assert.equal(retired.controller.finished, true', 'assert.equal(retired.controller._frameId, null',
    "includes('mg-frame')", "includes('mg-wall')", 'id: firstEnding ? owner.mg.id : 0',
    'assert.deepEqual(report.mini_owners.map(row => row.id), [0, 1, 2, 3, 4, 5]']) assert.ok(body.includes(expected), expected);
  assert.ok(body.includes("assert.equal(owner.mg.id, 0, 'Earned profile admits actual ID0 only')"));
  assert.ok(body.includes("assert.equal(owner.mg, earnedMiniOwner, 'Only one actual ID0 owner generation')"));
  assert.equal(bodyContainsCall(core, 'session.resolveMinigame'), false);
});

test('first-ending driver has the same six read-only/DOM capabilities and must reach actual ready painted GO1 owner', () => {
  const calls = nodes(core, n => n.type === 'CallExpression' && text(n.callee) === 'runNormalEarnedFirstEndingRoute');
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].arguments.map(text), ['bridge']);
  const body = text(core);
  // dbbcc0c4 keeps the blocked optional clue unverified: 51 observed rows,
  // not the former 52, with that exclusion asserted by the host itself.
  for (const expected of ["'EARNED_FIRST_ENDING_ROUTE_OBSERVED'", 'ending_oracle_rows_observed, 51', 'mini_inputs_observed, 103',
    "assert.equal(s.mapId, 109)", "assert.equal(s.wait, 'gameover')", "{ type: 'gameover', id: 1 }",
    'terminal.same_session', 'terminal.current_request', 'terminal.ready', 'terminal.has_painted', 'terminal.failed === false',
    "'ENTRY_ONLY_NO_GO_ACK_OR_NEW_CYCLE'", "'WEB_NORMAL_EARNED_FIRST_ENDING_OBSERVED'"]) assert.ok(body.includes(expected), expected);
  const branchSource = body.replace(/\r\n/g, '\n');
  const begin = branchSource.indexOf('if (firstEnding) {\n        assert.equal(report.earned_route.summary?.ending_oracle_rows_observed');
  assert.ok(begin >= 0); const end = branchSource.indexOf('\n      } else {\n      await flush(); const finalBefore', begin);
  assert.ok(end > begin); const finalBranch = branchSource.slice(begin, end);
  assert.equal(/await pulse\(|await key\(|earnedKey\(|earnedPointer\(/.test(finalBranch), false, 'No extra terminal ACK, advance or repaint stimulus');
  for (const forbidden of ['terminalGo.controller.step', 'resolveGameOver', 'setCursorPos', 'controller.confirm']) assert.equal(bodyContainsCall(core, forbidden), false);
});

test('actual host prefix count admission accepts103 and rejects97 or a caller-selected larger count', () => {
  const guards = nodes(core, n => n.type === 'CallExpression' && text(n.callee) === 'assert.equal'
    && text(n.arguments[0]) === 'report.earned_route.summary?.mini_inputs_observed');
  assert.equal(guards.length, 1, 'One fixed source admission, not an option or runtime budget increase');
  assert.equal(text(guards[0].arguments[1]), '103');
  const gate = new Function('assert', 'report', text(guards[0]) + ';');
  gate(assert, { earned_route: { summary: { mini_inputs_observed: 103 } } });
  for (const value of [97, 102, 104, undefined, '103', true])
    assert.throws(() => gate(assert, { earned_route: { summary: { mini_inputs_observed: value } } }));
});

test('trusted driver receives frozen cloned observations and exactly six input/observer capabilities', () => {
  const bridge = nodes(core, node => node.type === 'VariableDeclarator' && node.id.name === 'bridge')[0]; assert.ok(bridge);
  assert.equal(text(bridge.init.callee), 'Object.freeze'); const object = bridge.init.arguments[0];
  assert.deepEqual(object.properties.map(property => property.key.name), ['observe', 'key', 'pointer', 'pulse', 'flush', 'capture']);
  assert.ok(text(core).includes('return freezeCopy(observation)'));
  const observe = nodes(core, node => node.type === 'VariableDeclarator' && node.id.name === 'observeEarned')[0]; assert.ok(observe);
  for (const key of ['snapshot', 'menu', 'geometry', 'mini', 'room_idle', 'menu_controls', 'transfer_rows', 'acquire_layer', 'dialogue_ui'])
    assert.ok(source.includes(key), key);
  assert.equal(nodes(observe, node => node.type === 'AssignmentExpression' && text(node.left).startsWith('owner.')).length, 0);
  assert.ok(text(core).includes('validateFocusedKeyTape([supplied])[0]'));
  assert.ok(text(core).includes('validateLogicalPointerInput(supplied)'));
  const driverCall = nodes(core, node => node.type === 'CallExpression' && text(node.callee) === 'runNormalEarnedId0Route');
  assert.equal(driverCall.length, 1); assert.deepEqual(driverCall[0].arguments.map(text), ['bridge']);
});

test('actual surface/RAF and same-session receipt checks precede earned success', () => {
  const body = text(core);
  for (const expected of ["panel.querySelectorAll('canvas')", "includes('mg-wall')", '[canvas.width, canvas.height], [240, 400]',
    'assertFrameOwners(frames, owner)', "checkpointOwners('before-pulse')", "checkpointOwners('after-pulse')",
    "assert.equal(owner.mg, earnedMiniOwner", 'assert.equal(owner.session, activeSession)', 'assert.ok(earnedMiniOwner && earnedMiniRetired',
    "r.index >= beforeFinalReceipt", "r.map_id === 19", "r.completed_clock_ms === clock.now()", 'assert.ok(finalReceipt',
    "report.earned_route_source = { path: routePath", "readFileSync(routePath).equals(routeBytes)",
    "report.status = 'WEB_NORMAL_EARNED_ID0_OBSERVED'", "native_pairing: 'NOT_PROVEN'"]) assert.ok(body.includes(expected), expected);
  assert.ok(body.indexOf('assert.ok(finalReceipt') < body.indexOf("report.status = 'WEB_NORMAL_EARNED_ID0_OBSERVED'"));
  assert.ok(body.includes('if (earned) assert.ok(pngBytes + bytes.length <= limits.max_png_bytes'));
});

test('partial failure is retained and real mini cancellation is cleanup-only before queue clear', () => {
  const outer = core.body.body.find(node => node.type === 'TryStatement'); assert.ok(outer.finalizer);
  const cleanup = text(outer.finalizer);
  assert.ok(text(core).includes('report.failure = { stage, pulses: pulseCount, input_pairs: inputCount, clock_ms: clock.now() }'));
  for (const phase of ['cleanup-only-destroy-mini-view', 'cleanup-only-stop-mini-controller', 'retired-owner-checkpoint-before-clear',
    'retain-realm-ledger', 'clear-raf', 'close-realm', 'restore-earned-hidden-platform', 'restore-raster-environment']) assert.ok(cleanup.includes(phase), phase);
  assert.ok(cleanup.indexOf('retired-owner-checkpoint-before-clear') < cleanup.indexOf("attempt('clear-raf'"));
  assert.ok(cleanup.indexOf('cleanup-only-destroy-mini-view') < cleanup.lastIndexOf("attempt('retain-realm-ledger'"));
  assert.ok(cleanup.includes('cleanup_only: true')); assert.ok(cleanup.includes("report.status = 'INCOMPLETE'"));
  const dangerous = ['setCursorPos', 'touchMoveTo', 'resolveMinigame', 'nativeMenu.confirm', 'nativeMenu.move', 'controller.step', 'controller.confirm'];
  for (const name of dangerous) assert.equal(bodyContainsCall(core, name), false, name);
});

function bodyContainsCall(node, name) {
  return nodes(node, value => value.type === 'CallExpression' && text(value.callee).includes(name)).length > 0;
}

test('segmented155 is one fixed separate export, source-pinned before platform boot with unchanged global caps', () => {
  const wrapper = text(declaration('runNormalEarnedFirstEndingSegmentedHost'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_FIRST_ENDING_PROFILE, true, true, true\)/);
  const body = text(core), calls = nodes(core, n => n.type === 'CallExpression' && text(n.callee) === 'runNormalEarnedFirstEndingSegmentedRoute');
  assert.equal(calls.length, 1); assert.deepEqual(calls[0].arguments.map(text), ['bridge']);
  assert.ok(body.indexOf('fixedEndingSegmentSourcePins(root)') < body.indexOf('createRasterMiniEnvironment(root)'));
  assert.match(body, /assertFirstEndingSegmentReceipts\(report\.earned_route, sessionId\)/);
  assert.match(body, /fixedEndingSegmentSourcePins\(root\), report\.ending_scene_source_pins/);
  assert.match(source, /'public\/assets\/maps\.json': '13ab83a53256461d5708a3c45c22aaa1c263bdba41d7b81f6f64192e6d11608a'/);
  const gate = text(declaration('assertFirstEndingSegmentReceipts'));
  for (const expected of ['step.segments.length, 5','row.ordinal, index + 1',"row.status, 'OBSERVED_ONCE'",
    'row.input_end - row.input_start + 1 <= 192','row.pulse_end - row.pulse_start <= 512',
    'row.input_start, previous.input_end + 1','row.pulse_start, previous.pulse_end']) assert.ok(gate.includes(expected),expected);
});

test('segmented CLI rejects lone, unordered, adaptive or getter options without execution', async () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-segmented-unused/result.json');
  assert.deepEqual(parseNormalFirstEndingOptions(['--output',output,'--popup-ack-enter','--cursor-inspect-key','--ending-scene-segments']),
    {output,popup_ack_enter:true,cursor_inspect_key:true,ending_scene_segments:true});
  for (const argv of [['--output',output,'--ending-scene-segments'],
    ['--output',output,'--popup-ack-enter','--ending-scene-segments'],
    ['--output',output,'--popup-ack-enter','--cursor-inspect-key','--ending-scene-segments=true'],
    ['--output',output,'--popup-ack-enter','--cursor-inspect-key','--ending-scene-segments','--limits']])
    assert.throws(()=>parseNormalFirstEndingOptions(argv));
  let reads=0;
  for(const options of [{output,ending_scene_segments:true},
    {output,popup_ack_enter:true,cursor_inspect_key:true,ending_scene_segments:false},
    {output,popup_ack_enter:true,cursor_inspect_key:true,get ending_scene_segments(){reads++;throw new Error('not read');}},
    {output,popup_ack_enter:true,cursor_inspect_key:true,ending_scene_segments:true,limits:{}}])
    await assert.rejects(runNormalFirstEndingAudit(options));
  assert.equal(reads,0);assert.equal(existsSync(output+'.d'),false);
  await assert.rejects(runNormalEarnedFirstEndingSegmentedHost({root:process.cwd(),outputDirectory:output,limits:{}}));
  assert.equal(existsSync(output),false);
});

test('automatic nextcycle CLI requires the exact preceding lane flags and literal true option', async () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-nextcycle-unused/result.json');
  const prefix = ['--output', output, '--popup-ack-enter', '--cursor-inspect-key', '--ending-scene-segments'];
  const options = {output, popup_ack_enter:true, cursor_inspect_key:true, ending_scene_segments:true};
  assert.deepEqual(parseNormalFirstEndingOptions([...prefix, '--nextcycle-owner']), {...options, nextcycle_owner:true});
  for (const argv of [['--output', output, '--nextcycle-owner'], [...prefix, '--nextcycle-owner=true'],
    [...prefix, '--nextcycle-owner', '--retry'], [...prefix, '--nextcycle-owner', '--nextcycle-owner']]) {
    assert.throws(() => parseNormalFirstEndingOptions(argv));
  }
  let reads = 0;
  for (const value of [{...options, nextcycle_owner:false}, {...options, nextcycle_owner:1},
    {output, nextcycle_owner:true}, {...options, nextcycle_owner:true, limits:{}},
    {...options, get nextcycle_owner() { reads++; throw new Error('not read'); }}]) {
    await assert.rejects(runNormalFirstEndingAudit(value));
  }
  assert.equal(reads, 0); assert.equal(existsSync(output + '.d'), false);
});

test('native nextcycle host selects the fixed no-compensation route and the unchanged shared bridge suffix', () => {
  const wrapper = text(declaration('runNormalEarnedFirstEndingNativeNextcycleHost'));
  assert.match(wrapper, /runNormalHost\(validateNormalEarnedHostOptions\(options\), EARNED_FIRST_ENDING_PROFILE, false, false, true, true, true\)/);
  const nativeDefault = core.params.find(node => node.type === 'AssignmentPattern' && node.left.name === 'nativeKeys');
  assert.equal(text(nativeDefault.right), 'false');
  for (const driver of ['runNormalEarnedFirstEndingNativeSegmentedRoute', 'runNormalEarnedFirstEndingNextcycleRoute']) {
    const calls = nodes(core, node => node.type === 'CallExpression' && text(node.callee) === driver);
    assert.equal(calls.length, 1); assert.deepEqual(calls[0].arguments.map(text), ['bridge']);
  }
  const body = text(core);
  assert.ok(body.indexOf('runNormalEarnedFirstEndingNativeSegmentedRoute(bridge)') < body.indexOf('runNormalEarnedFirstEndingNextcycleRoute(bridge)'));
  assert.equal(nodes(core, node => node.type === 'CallExpression' && text(node.callee) === 'createNormalRealm').length, 1);
  assert.equal(nodes(core, node => node.type === 'CallExpression' && text(node.callee) === 'realm.evaluateEntry').length, 1);
  for (const expected of ['fixedNativeKeyProductPins(root)', 'lane.popup_acks.length, 9',
    "assert.equal(lane.actor_resets[0].status, 'OBSERVED_ONCE')", 'lane.actor_resets[0].actual_input_pairs, 1',
    'lane.actor_resets[0].before.snapshot.cursor.type, 0', 'lane.actor_resets[0].after.snapshot.cursor.type, 0',
    'assert.equal(lane.popup_ack_substitutions, 0)', 'assert.equal(lane.cursor_reset_compensations, 0)',
    "assert.deepEqual(ack.native_stimulus, { key: 53, frames: 1 })",
    "assert.deepEqual(ack.actual_stimulus, { key: '5', code: 'Digit5', hold_pulses: 1 })",
    "'WEB_NORMAL_EARNED_FIRST_ENDING_NATIVE_NEXTCYCLE_ENTRY_OBSERVED'"])
    assert.ok(body.includes(expected), expected);
  assert.ok(body.indexOf('fixedNativeKeyProductPins(root)') < body.indexOf('createRasterMiniEnvironment(root)'));
  assert.equal(nodes(core, node => node.type === 'CallExpression' && /setCursor|resolveMinigame|\.controller\.step/.test(text(node.callee))).length, 0);
});

test('native nextcycle CLI admits only its independent literal flag and rejects mixed or accessor options before execution', async () => {
  const output = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-native-nextcycle-unused/result.json');
  assert.deepEqual(parseNormalFirstEndingOptions(['--output', output, '--native-keys-nextcycle']),
    { output, native_keys_nextcycle: true });
  for (const argv of [['--native-keys-nextcycle', '--output', output],
    ['--output', output, '--native-keys-nextcycle=true'], ['--output', output, '--native-keys-nextcycle', '--native-keys-nextcycle'],
    ['--output', output, '--popup-ack-enter', '--native-keys-nextcycle'],
    ['--output', output, '--native-keys-nextcycle', '--popup-ack-enter'],
    ['--output', output, '--native-keys-nextcycle', '--cursor-inspect-key'],
    ['--output', output, '--native-keys-nextcycle', '--ending-scene-segments'],
    ['--output', output, '--native-keys-nextcycle', '--nextcycle-owner']])
    assert.throws(() => parseNormalFirstEndingOptions(argv));
  let reads = 0;
  for (const options of [{ output, native_keys_nextcycle: false }, { output, native_keys_nextcycle: 1 },
    { output, native_keys_nextcycle: 'true' }, { output, native_keys_nextcycle: true, popup_ack_enter: true },
    { output, native_keys_nextcycle: true, cursor_inspect_key: true },
    { output, native_keys_nextcycle: true, ending_scene_segments: true },
    { output, native_keys_nextcycle: true, nextcycle_owner: true },
    { output, native_keys_nextcycle: true, limits: {} },
    { output, get native_keys_nextcycle() { reads++; throw new Error('Getter must not run'); } },
    { get output() { reads++; throw new Error('Getter must not run'); }, native_keys_nextcycle: true },
    Object.defineProperty({ output }, 'native_keys_nextcycle', { value: true, enumerable: false })])
    await assert.rejects(runNormalFirstEndingAudit(options));
  assert.equal(reads, 0); assert.equal(existsSync(output + '.d'), false);
  await assert.rejects(runNormalEarnedFirstEndingNativeNextcycleHost({ root: process.cwd(), outputDirectory: output, native_keys_nextcycle: true }));
  assert.equal(existsSync(output), false);
});

test('first-ending success summary references the full retained route instead of duplicating its huge snapshots', () => {
  assert.match(text(core), /earned_route: \{ status: report\.earned_route\.status, summary: report\.earned_route\.summary, evidence_pointer: '\/earned_route' \}/);
  const worker = readFileSync(new URL('../tools/rop-audit/rop1-normal-first-ending-audit.mjs', import.meta.url), 'utf8');
  assert.ok(worker.indexOf('result.summary = {') < worker.indexOf('result.web_artifact = await durableNormalSecondCycleWebArtifact('));
  assert.ok(worker.indexOf('result.web_artifact = await durableNormalSecondCycleWebArtifact(') < worker.indexOf('assert.equal(web.status,'));
  assert.ok(worker.includes('game_pixel_credit: 0, accepted_scoped_result: false'));
});
