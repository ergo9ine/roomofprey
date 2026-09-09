// Inert mount/CLI qualification only. The base element deliberately mirrors
// the real raster harness's absent `hidden` property; no Canvas/game is run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, unlinkSync, rmdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { parse } from 'acorn';
import { enhanceNormalDom } from '../tools/rop-audit/rop1-normal-dom.mjs';
import { mountNormalHtml, NORMAL_START_LIMITS, NORMAL_BOOT_LIMITS, runNormalBootHost, runNormalGameplayHost } from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';
import { parseNormalRouteOptions } from '../tools/rop-audit/rop1-normal-route-audit.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
function inertRasterStyleDom() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.id = ''; this.className = ''; this.textContent = ''; this.style = {};
      this.children = []; this._parent = null; this._listeners = []; this._attrs = new Map(); this.disabled = false; this.type = ''; this._html = '';
      // This is intentional: the actual tests/minigames-view El does not
      // declare `hidden`. mount/DOM platform code must supply browser defaults.
    }
    addEventListener(type, fn) { this._listeners.push({ type, fn }); }
    removeEventListener(type, fn) { this._listeners = this._listeners.filter(r => r.type !== type || r.fn !== fn); }
  }
  const document = { createElement: tag => new El(tag) }, window = {};
  return { ...enhanceNormalDom({ support: { El }, dom: { document, window } }), document };
}
const freshOutput = () => resolve(root, 'scratch/rop1-audit-results', 'source-options-' + randomUUID(), 'result.json');
const hostSource = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
const hostAst = parse(hostSource, { ecmaVersion: 'latest', sourceType: 'module' });
const sourceOf = node => hostSource.slice(node.start, node.end);
function astNodes(node, predicate) {
  const found = [];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.type && predicate(value)) found.push(value);
    for (const [key, child] of Object.entries(value)) {
      if (['start', 'end', 'loc'].includes(key)) continue;
      if (Array.isArray(child)) for (const item of child) visit(item); else if (child?.type) visit(child);
    }
  }
  visit(node); return found;
}
const declaration = name => hostAst.body.map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node)
  .find(node => node?.type === 'FunctionDeclaration' && node.id.name === name);
const namedCalls = (node, name) => astNodes(node, value => value.type === 'CallExpression' && value.callee.type === 'Identifier' && value.callee.name === name);
const memberCalls = (node, object, property) => astNodes(node, value => value.type === 'CallExpression'
  && value.callee.type === 'MemberExpression' && !value.callee.computed
  && value.callee.object.type === 'Identifier' && value.callee.object.name === object && value.callee.property.name === property);

test('mounted real game canvas has browser-default hidden false with the actual raster-style element shape', () => {
  const dom = inertRasterStyleDom(), mounted = mountNormalHtml(html, dom);
  assert.equal(mounted.canvas.hidden, false, 'Absent hidden attribute must not leave undefined and fail first capture');
  assert.equal(mounted.canvas.disabled, false);
  assert.deepEqual([mounted.canvas.width, mounted.canvas.height, mounted.canvas.tabIndex], [240, 400, 0]);
});

test('all mounted elements preserve absent/boolean hidden attributes with raster-style defaults', () => {
  const dom = inertRasterStyleDom(), mounted = mountNormalHtml(html, dom);
  for (const node of mounted.nodes) {
    assert.equal(typeof node.hidden, 'boolean');
    assert.equal(node.hidden, node.getAttribute('hidden') !== null);
  }
  const error = dom.document.getElementById('frame-error');
  assert.deepEqual(error.children.map(c => c.hidden), [false, false, true]);
  assert.equal(dom.document.getElementById('btn-start').hidden, false);
  assert.equal(dom.document.getElementById('panel-saves').hidden, false);
});

test('literal normal-start limits do not imply full-game or equal-input timing coverage', () => {
  assert.equal(Object.isFrozen(NORMAL_START_LIMITS), true);
  assert.deepEqual(Object.keys(NORMAL_START_LIMITS).sort(), ['start_ms', 'pulse_ms', 'max_pulses', 'max_inputs', 'max_rows',
    'title_budget', 'opening_budget', 'opening_confirm_every', 'max_flush_rounds', 'wall_timeout_ms'].sort());
  assert.ok(NORMAL_START_LIMITS.max_pulses > NORMAL_START_LIMITS.title_budget);
  assert.ok(NORMAL_START_LIMITS.max_rows > NORMAL_START_LIMITS.max_inputs);
});

test('CLI parser resolves one fresh nested owned output without creating evidence or directories', () => {
  const output = freshOutput();
  assert.equal(existsSync(output), false); assert.equal(existsSync(output + '.d'), false);
  assert.deepEqual(parseNormalRouteOptions(['--output', output]), { output });
  assert.equal(existsSync(output), false); assert.equal(existsSync(output + '.d'), false);
});

test('CLI parser rejects missing/extra/duplicate/non-string arguments and unknown flags', () => {
  const output = freshOutput();
  for (const args of [[], ['--output'], ['--output', output, '--retry'], ['--output', output, '--output', output],
    ['--root', output], ['--output', 123], ['--output', null], '--output ' + output, ['--output', '']])
    assert.throws(() => parseNormalRouteOptions(args));
});

test('CLI parser rejects workspace root, boundary root, traversal and sibling-prefix lookalikes', () => {
  const base = resolve(root, 'scratch/rop1-audit-results');
  for (const output of [root, base, resolve(base, 'result.json'), resolve(base, '../outside/result.json'),
    resolve(base + '-sibling', 'nested/result.json'), resolve(base, '../../docs/result.json')])
    assert.throws(() => parseNormalRouteOptions(['--output', output]));
});

test('CLI parser refuses existing output/directory collisions without overwriting them', () => {
  const base = resolve(root, 'scratch/rop1-audit-results'), directory = mkdtempSync(resolve(base, 'source-cli-test-'));
  assert.ok(directory.startsWith(base + '\\') || directory.startsWith(base + '/'));
  const output = resolve(directory, 'result.json'), sibling = output + '.d';
  try {
    writeFileSync(output, 'synthetic CLI collision fixture\n', { flag: 'wx' });
    assert.throws(() => parseNormalRouteOptions(['--output', output]));
    assert.equal(readFileSync(output, 'utf8'), 'synthetic CLI collision fixture\n'); unlinkSync(output);
    mkdirSync(sibling); assert.throws(() => parseNormalRouteOptions(['--output', output]));
    assert.equal(existsSync(output), false); assert.equal(existsSync(sibling), true);
  } finally {
    if (existsSync(output)) unlinkSync(output);
    if (existsSync(sibling)) rmdirSync(sibling);
    rmdirSync(directory);
  }
});

test('web boot limits are a separate frozen exact no-input title-gate profile', () => {
  assert.equal(Object.isFrozen(NORMAL_BOOT_LIMITS), true);
  assert.deepEqual(NORMAL_BOOT_LIMITS, { start_ms: 100000, pulse_ms: 55, max_pulses: 96, max_inputs: 0, max_rows: 128,
    title_budget: 96, opening_budget: 0, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 30000 });
  assert.notEqual(NORMAL_BOOT_LIMITS, NORMAL_START_LIMITS);
  assert.deepEqual(NORMAL_START_LIMITS, { start_ms: 100000, pulse_ms: 55, max_pulses: 2550, max_inputs: 256, max_rows: 4096,
    title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 180000 });
  assert.throws(() => { NORMAL_BOOT_LIMITS.max_pulses = 97; }, TypeError);
  assert.throws(() => { NORMAL_BOOT_LIMITS.wall_timeout_ms = 180000; }, TypeError);
});

test('boot wrapper rejects arbitrary limits, profiles and shortcuts before creating evidence or a platform', async () => {
  const outputDirectory = resolve(root, 'scratch/rop1-audit-results', 'synthetic-denied-boot-' + randomUUID());
  const allowed = { root, outputDirectory };
  const invalid = [null, [], {}, { root }, { outputDirectory }, { ...allowed, root: 123 }, { ...allowed, outputDirectory: null },
    ...['limits', 'profile', 'state', 'readSource', 'platform', 'skipBoot', 'bootShortcut', 'startMs'].map(key => ({ ...allowed, [key]: {} })),
    { ...allowed, [Symbol('profile')]: 'WEB_BOOT_GATE' }, Object.assign(Object.create({ shortcut: true }), allowed)];
  for (const options of invalid) {
    await assert.rejects(runNormalBootHost(options));
    assert.equal(existsSync(outputDirectory), false);
  }
  await assert.rejects(runNormalBootHost({ root, outputDirectory: root }), /owned|assert|false|truthy/i);
  await assert.rejects(runNormalGameplayHost({ ...allowed, limits: NORMAL_BOOT_LIMITS }), /Registered literal profile only/);
  assert.equal(existsSync(outputDirectory), false);
});

test('all three public wrappers select only a private literal profile and the single exact-module startup core', () => {
  const gameplay = declaration('runNormalGameplayHost'), boot = declaration('runNormalBootHost'), raf = declaration('runNormalRafBootHost'), core = declaration('runNormalHost');
  assert.ok(gameplay && boot && raf && core);
  for (const [wrapper, selected] of [[gameplay, 'FIRST_ROOM'], [boot, 'BOOT_GATE'], [raf, 'RAF_BOOT']]) {
    const calls = namedCalls(wrapper, 'runNormalHost'); assert.equal(calls.length, 1);
    assert.equal(sourceOf(calls[0].arguments[1]), 'HOST_PROFILES.' + selected);
    assert.equal(namedCalls(wrapper, 'createNormalRealm').length, 0);
    assert.equal(memberCalls(wrapper, 'realm', 'evaluateEntry').length, 0);
  }
  assert.equal(hostAst.body.some(node => node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === 'runNormalHost'), false);
  const profileDeclaration = hostAst.body.find(node => node.type === 'VariableDeclaration'
    && node.declarations.some(value => value.id.name === 'HOST_PROFILES'));
  assert.ok(profileDeclaration);
  assert.match(sourceOf(profileDeclaration), /Object\.freeze\(\{ FIRST_ROOM: 'NORMAL_FIRST_ROOM', BOOT_GATE: 'WEB_BOOT_GATE', RAF_BOOT: 'WEB_BOOT_GATE_RAF_OWNERSHIP' \}\)/);
  assert.match(sourceOf(core), /Object\.values\(HOST_PROFILES\)\.includes\(profile\)/);
  assert.match(sourceOf(core), /rafOwnership = profile === HOST_PROFILES\.RAF_BOOT/);
  assert.match(sourceOf(core), /limits = bootOnly \? NORMAL_BOOT_LIMITS : NORMAL_START_LIMITS/);
  const realmFactory = namedCalls(core, 'createNormalRealm'); assert.equal(realmFactory.length, 1);
  const readSource = realmFactory[0].arguments[0].properties.find(value => value.key.name === 'readSource');
  assert.equal(sourceOf(readSource.value), 'path => readFileSync(path)');
  const entryCalls = memberCalls(core, 'realm', 'evaluateEntry'); assert.equal(entryCalls.length, 1); assert.equal(entryCalls[0].arguments.length, 0);
  assert.equal(namedCalls(core, 'mountNormalHtml').length, 1);
  assert.equal(namedCalls(core, 'createSharedFrameQueue').length, 1);
  assert.equal(namedCalls(core, 'enhanceNormalDom').length, 1);
});

test('web boot boundary retains original startup/RAF captures then branches before every gameplay input', () => {
  const core = declaration('runNormalHost');
  const boundary = astNodes(core, node => node.type === 'IfStatement' && node.test.type === 'Identifier'
    && node.test.name === 'bootOnly' && node.consequent.type === 'BlockStatement' && node.alternate?.type === 'BlockStatement');
  assert.equal(boundary.length, 1);
  const branch = boundary[0], boot = branch.consequent, gameplay = branch.alternate;
  const captures = namedCalls(core, 'capture'), bootSurface = captures.find(node => node.arguments[0]?.value === 'boot-surface');
  const titleLoop = astNodes(core, node => node.type === 'ForStatement' && sourceOf(node.test) === 'i < limits.title_budget');
  assert.equal(titleLoop.length, 1); assert.ok(bootSurface);
  assert.ok(memberCalls(core, 'realm', 'evaluateEntry')[0].start < bootSurface.start);
  assert.ok(bootSurface.start < titleLoop[0].start && titleLoop[0].end < branch.start);
  assert.equal(namedCalls(titleLoop[0], 'pulse').length, 1);
  assert.equal(namedCalls(boot, 'capture').length, 1);
  assert.equal(namedCalls(boot, 'capture')[0].arguments[0].value, 'boot-title-gate');
  for (const name of ['key', 'pulse', 'dispatchFocusedKey', 'createNormalRealm', 'mountNormalHtml']) assert.equal(namedCalls(boot, name).length, 0);
  for (const expected of ["assert.equal(owner.titleMenu.state.view, 'title'", 'assert.equal(sessionId, 0)', 'assert.equal(inputCount, 0)',
    'assert.deepEqual(report.inputs, [])', 'assert.deepEqual(report.instructions, [])', "stage = 'boot-title-gate'", "report.status = 'WEB_BOOT_GATE_OBSERVED'",
    'title_gate: plain(report.rows.at(-1))', "boot: 'ACTUAL_MODULE_ENTRY'", "source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED'"]) {
    assert.ok(sourceOf(boot).includes(expected), expected);
  }
  assert.equal(sourceOf(boot).includes('first_stable_room'), false);
  assert.equal(sourceOf(boot).includes('room_paint:'), false);
  assert.ok(namedCalls(gameplay, 'key').length > 0);
  assert.ok(sourceOf(gameplay).includes("report.status = 'WEB_NORMAL_START_OBSERVED'"));
  assert.ok(sourceOf(gameplay).includes("room_paint: 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST'"));
});

test('both profiles share forwarding observers, original first-room-only paint credit and unconditional cleanup', () => {
  const core = declaration('runNormalHost');
  assert.match(sourceOf(core), /for \(const name of \['execute', 'enterMap', 'didRender'\]\)/);
  assert.equal(astNodes(core, node => node.type === 'CallExpression' && sourceOf(node.callee) === 'restores.push').length, 3);
  const continuation = astNodes(core, node => node.type === 'IfStatement'
    && sourceOf(node.test) === 'nextcycleSuffix' && sourceOf(node).includes('GameSession.prototype.resolveGameOver'));
  assert.equal(continuation.length, 1);
  assert.equal(astNodes(continuation[0], node => node.type === 'CallExpression' && sourceOf(node.callee) === 'Reflect.apply').length, 1);
  assert.ok(sourceOf(continuation[0]).includes('return result;'));
  assert.ok(sourceOf(continuation[0]).includes('GameSession.prototype.resolveGameOver = actual'));
  assert.ok(sourceOf(core).includes("stage === 'first-stable-room' && state.screen === 'game'"));
  assert.ok(sourceOf(core).includes("pixel_credit: latest ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY'"));
  const outerTry = core.body.body.find(node => node.type === 'TryStatement'); assert.ok(outerTry?.finalizer);
  const cleanup = sourceOf(outerTry.finalizer);
  for (const phase of ['retain-realm-ledger', 'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm', 'restore-raster-environment']) {
    assert.ok(cleanup.includes("'" + phase + "'"), phase);
  }
  assert.ok(cleanup.includes('restores.reverse().entries()'));
  assert.ok(cleanup.includes('restored_forwarding_observers: restores.length'));
  assert.ok(cleanup.includes("report.status = 'INCOMPLETE'"));
  assert.ok(sourceOf(core).includes('report.png_files = [...saved.values()]'));
});

test('both profiles retain exact HTML/JSON source bytes and positive cleanup metadata', () => {
  const core = declaration('runNormalHost'), text = sourceOf(core);
  assert.ok(text.includes("htmlBytes = readFileSync(resolve(root, 'public/index.html')), html = htmlBytes.toString('utf8')"));
  assert.ok(text.includes("assert.ok(Buffer.from(html).equals(htmlBytes), 'Exact UTF8 HTML source')"));
  assert.ok(text.includes('report.dom.html_source = html'));
  assert.ok(!text.includes('if (bootOnly) report.dom.html_source'));
  assert.ok(text.includes('asset_json_sources: []'));
  const retain = astNodes(core, node => node.type === 'VariableDeclarator' && node.id.name === 'retainAssetJsonSource')[0];
  assert.ok(retain);
  assert.ok(!sourceOf(retain).includes('bootOnly'));
  assert.ok(sourceOf(retain).includes('Buffer.from(source).equals(bytes)'));
  assert.ok(sourceOf(retain).includes('bytes: bytes.length, sha256: sha(bytes), source'));
  assert.ok(sourceOf(retain).includes("assert.deepEqual(row, previous, 'Retained JSON source changed')"));
  const retained = namedCalls(core, 'retainAssetJsonSource'); assert.equal(retained.length, 2);
  assert.deepEqual(retained.map(call => call.arguments.map(sourceOf)), [['manifestPath', 'manifestBytes'], ['path', 'bytes']]);
  assert.ok(retained[0].start < memberCalls(core, 'realm', 'evaluateEntry')[0].start);
  const outerTry = core.body.body.find(node => node.type === 'TryStatement'), cleanup = sourceOf(outerTry.finalizer);
  assert.ok(cleanup.includes('cleanupSteps.push({ phase, ok: true, clock_ms: clock.now() })'));
  assert.ok(cleanup.includes('cleanupSteps.push({ phase, ok: false, clock_ms: clock.now() })'));
  assert.ok(cleanup.includes('report.cleanup.steps = cleanupSteps'));
  assert.ok(!cleanup.includes('bootOnly'));
  assert.ok(cleanup.includes("attempt('retain-realm-ledger'"));
  assert.ok(cleanup.includes("attempt('restore-forwarding-' + index, restore)"));
});
