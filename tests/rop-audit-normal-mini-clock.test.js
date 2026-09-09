// Synthetic source modules only. No actual app/game, Canvas or native oracle.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (typeof vm.SourceTextModule !== 'function') {
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
import { deriveNormalMiniClockSites } from '../tools/rop-audit/rop1-normal-mini-clock.mjs';
import { createNormalRealm, clockSites } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from '../tools/rop-audit/rop1-normal-source-limit.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const BODY = `const defaultNow = () => {
  const perf = globalThis.performance;
  if (perf && typeof perf.now === 'function') return perf.now();
  return Date.now();
};`;
const MINI = BODY + `
export { defaultNow };
export const provider = globalThis.performance;
export function directDate() { return Date.now(); }
export function directPerformance() { return performance.now(); }
export function evalDenied() { return new Function('return 1')(); }
`;
const APP = `import { defaultNow, provider } from './minigames/controller.js';
export { defaultNow, provider };
export function call() { return defaultNow(); }
export function unknown() { const perf = globalThis.performance; return perf.now(); }
`;
let sequence = 0;
function fixture(t, sources = { 'app.js': APP, 'minigames/controller.js': MINI }, options = {}) {
  const root = resolve('scratch', 'normal-mini-clock-synthetic-' + ++sequence), sourceRoot = resolve(root, 'src');
  const files = new Map(Object.entries(sources).map(([name, source]) => [resolve(sourceRoot, name), Buffer.from(source)]));
  const observations = [];
  const realm = createNormalRealm({ root, readSource(path) { assert.ok(files.has(path)); return files.get(path); },
    platform: {}, bridge: false, observe: row => observations.push(row), ...options });
  t.after(() => { if (!realm.summary().closed) realm.close(); });
  return { realm, root, files, observations, path: name => resolve(sourceRoot, name) };
}
const rows = (realm, kind) => realm.ledger().filter(row => row.kind === kind);

test('pure exact original AST derives only guarded alias with existing clock site shape', () => {
  const [site] = deriveNormalMiniClockSites(MINI), expected = MINI.indexOf('perf.now()', MINI.indexOf('return perf'));
  assert.equal(site.start, expected); assert.equal(site.end, expected + 'perf.now()'.length);
  assert.equal(site.sha256, sha('perf.now()')); assert.equal(site.kind, 'performance');
  assert.equal(site.function_name, 'defaultNow'); assert.equal(site.async, false);
  assert.deepEqual(Object.keys(site).sort(), Object.keys(clockSites(MINI)[0]).sort());
  assert.equal(MINI.split('\n')[site.line - 1].slice(site.column - 1, site.column + 2), 'now');
  assert.equal(MINI.split('\n')[site.call_line - 1].slice(site.call_column - 1, site.call_column + 7), 'perf.now');
  assert.equal(deriveNormalMiniClockSites(MINI).length, 1);
});

test('comments whitespace CRLF and unicode keep exact original byte-prefix source coordinates', () => {
  const source = ('// 한글 🐱\n' + MINI).replaceAll('\n', '\r\n');
  const [site] = deriveNormalMiniClockSites(source);
  assert.equal(source.slice(site.start, site.end), 'perf.now()'); assert.equal(site.sha256, sha(source.slice(site.start, site.end)));
  assert.equal(site.line, 4); assert.equal(site.call_line, 4);
});

const mutations = [
  ['missing owner', BODY.replace('defaultNow', 'otherNow')],
  ['exported declaration shape', 'export ' + BODY],
  ['let owner', BODY.replace('const defaultNow', 'let defaultNow')],
  ['multi owner declarator', BODY.replace('const defaultNow', 'const other = 1, defaultNow')],
  ['function owner', BODY.replace('const defaultNow = () =>', 'function defaultNow()')],
  ['async owner', BODY.replace('() =>', 'async () =>')],
  ['owner parameter shadow', BODY.replace('() =>', '(globalThis) =>')],
  ['nested owner only', 'function outer() { ' + BODY + ' return defaultNow; }'],
  ['nested invocation', BODY.replace('return perf.now()', 'return (() => perf.now())()')],
  ['let alias', BODY.replace('const perf', 'let perf')],
  ['renamed alias', BODY.replaceAll('perf', 'clock')],
  ['alias initializer assignment', BODY.replace('globalThis.performance', '(globalThis.performance = other)')],
  ['alias assignment', BODY.replace('if (perf &&', 'perf = other; if (perf &&')],
  ['alias destructuring', BODY.replace('perf = globalThis.performance', '{ perf } = globalThis')],
  ['alias parameters', BODY.replace('() =>', '(perf) =>')],
  ['computed global', BODY.replace('globalThis.performance', "globalThis['performance']")],
  ['optional global', BODY.replace('globalThis.performance', 'globalThis?.performance')],
  ['computed guard', BODY.replace('typeof perf.now', "typeof perf['now']")],
  ['optional guard', BODY.replace('typeof perf.now', 'typeof perf?.now')],
  ['weaker guard', BODY.replace("=== 'function'", "== 'function'")],
  ['reordered guard', BODY.replace("perf && typeof perf.now === 'function'", "typeof perf.now === 'function' && perf")],
  ['different guard', BODY.replace('perf &&', 'true &&')],
  ['block consequent', BODY.replace('return perf.now();', '{ return perf.now(); }')],
  ['alternate branch', BODY.replace('return perf.now();', 'return perf.now(); else return 0;')],
  ['computed call', BODY.replace('return perf.now()', "return perf['now']()")],
  ['optional call', BODY.replace('return perf.now()', 'return perf.now?.()')],
  ['call arguments', BODY.replace('return perf.now()', 'return perf.now(1)')],
  ['changed fallback', BODY.replace('return Date.now()', 'return performance.now()')],
  ['computed fallback', BODY.replace('return Date.now()', "return Date['now']()")],
  ['shadow globalThis', 'const globalThis = {};\n' + BODY],
  ['shadow Date', 'const Date = {};\n' + BODY],
  ['import shadow globalThis', "import globalThis from './other.js';\n" + BODY],
  ['import shadow Date', "import { Date } from './other.js';\n" + BODY],
  ['reassigned owner', BODY + '\ndefaultNow = other;'],
  ['reassigned globalThis', BODY + '\nglobalThis = other;'],
  ['reassigned Date', BODY + '\nDate = other;'],
  ['nested globalThis assignment', BODY + '\nfunction mutate() { globalThis = other; }'],
  ['nested Date assignment', BODY + '\nfunction mutate() { Date = other; }'],
];
for (const [name, source] of mutations) test('pure alias admission refuses ' + name, () => {
  assert.throws(() => deriveNormalMiniClockSites(source));
});

test('pure admission rejects non-text empty and over-budget source', () => {
  for (const value of [undefined, false, Buffer.from(BODY), '', ' '.repeat(NORMAL_SOURCE_MODULE_LIMIT_BYTES) + BODY])
    assert.throws(() => deriveNormalMiniClockSites(value));
});

test('default and literal false preserve the old clock inventory and deny the unknown alias', async t => {
  for (const options of [{}, { miniClockAlias: false }]) {
    const f = fixture(t, undefined, options), entry = await f.realm.evaluateEntry();
    assert.throws(() => entry.call(), /NORMAL_CLOCK_UNSUPPORTED/);
    const controller = f.realm.inventory().find(row => row.path === f.path('minigames/controller.js'));
    assert.deepEqual(controller.sites, clockSites(MINI));
    assert.deepEqual(Object.keys(controller).sort(), ['bytes', 'compiled_sha256', 'identifier', 'observer_appended', 'path', 'sha256', 'sites', 'source']);
    assert.deepEqual(Object.keys(f.realm.summary()).sort(), ['async_clock_ownership', 'clock_domain', 'clock_ms', 'closed', 'denied', 'logical_ms', 'modules', 'physical_clock_parity', 'reads', 'security_sandbox', 'timers']);
    assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.summary().denied, 1);
    assert.equal(f.realm.summary().clock_domain, 'Admitted Date.now/performance.now in one product-module realm; constructor/ISO and host wall clocks are separate');
    assert.equal(rows(f.realm, 'clock-denied')[0].site_found, false);
  }
});

test('enabled original alias samples once and shares the monotone admitted module clock', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  const alias = deriveNormalMiniClockSites(MINI)[0];
  assert.equal(entry.call(), 100000); assert.equal(f.realm.summary().reads, 1);
  f.realm.clock.advance(100055); assert.equal(entry.call(), 100055);
  assert.equal(f.realm.exported(f.path('minigames/controller.js'), 'directDate')(), 100055);
  assert.equal(f.realm.exported(f.path('minigames/controller.js'), 'directPerformance')(), 100055);
  const controller = f.realm.inventory().find(row => row.path === f.path('minigames/controller.js'));
  assert.deepEqual(controller.sites, [...clockSites(MINI), alias]);
  assert.equal(controller.source, MINI); assert.equal(controller.sha256, sha(MINI)); assert.equal(controller.compiled_sha256, sha(MINI));
  assert.equal(controller.observer_appended, false); assert.equal(rows(f.realm, 'clock-read').length, 4);
  const read = rows(f.realm, 'clock-read')[0];
  assert.equal(read.clock_kind, 'performance'); assert.deepEqual(read.site, alias);
  assert.equal(read.identifier, pathToFileURL(f.path('minigames/controller.js')).href);
  assert.equal(read.source_sha256, sha(MINI)); assert.equal(read.compiled_sha256, sha(MINI));
  assert.match(read.script_id, /^\d+$/); assert.ok(Number.isSafeInteger(read.execution_context_id));
  assert.deepEqual(f.observations, f.realm.ledger());
});

test('alias receipt snapshots cannot alter private site or ledger admission', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  const inventory = f.realm.inventory(), owner = inventory.find(row => row.path === f.path('minigames/controller.js'));
  owner.sites.at(-1).line = 999; owner.source = 'spoof'; assert.equal(entry.call(), 100000);
  const ledger = f.realm.ledger(); ledger.at(-1).site.column = 999; ledger.at(-1).script_id = '999';
  assert.deepEqual(rows(f.realm, 'clock-read')[0].site, deriveNormalMiniClockSites(MINI)[0]);
});

test('enabled alias does not admit an identical controller body at another module path', async t => {
  const f = fixture(t, { 'app.js': APP.replace('./minigames/controller.js', './other.js'), 'other.js': MINI }, { miniClockAlias: true });
  const entry = await f.realm.evaluateEntry(); assert.throws(() => entry.call(), /NORMAL_CLOCK_UNSUPPORTED/);
  const other = f.realm.inventory().find(row => row.path === f.path('other.js'));
  assert.deepEqual(other.sites, clockSites(MINI)); assert.equal(rows(f.realm, 'clock-denied')[0].site_found, false);
});

test('enabled alias does not admit an app-local or arbitrary alias call', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.unknown(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(rows(f.realm, 'clock-denied')[0].site_found, false); assert.equal(f.realm.summary().reads, 0);
});

test('enabled malformed fixed controller fails admission instead of relaxing to a fallback', async t => {
  const f = fixture(t, { 'app.js': APP, 'minigames/controller.js': MINI.replace('const perf', 'let perf') }, { miniClockAlias: true });
  await assert.rejects(f.realm.evaluateEntry(), /Original const perf/);
  assert.equal(f.realm.summary().reads, 0); assert.deepEqual(rows(f.realm, 'clock-read'), []);
});

test('only trusted-host literal booleans select alias admission', () => {
  for (const value of [null, 0, 1, 'true', new Boolean(true), {}, [], () => true]) assert.throws(() => createNormalRealm({
    root: resolve('scratch', 'normal-mini-clock-invalid'), readSource: () => Buffer.from(BODY), platform: {}, bridge: false, miniClockAlias: value,
  }), /Literal boolean miniClockAlias/);
});

test('external host calls to an exported provider cannot impersonate the admitted alias', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.provider.now(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0); assert.equal(rows(f.realm, 'clock-denied')[0].site_found, false);
});

test('identical source and filename in a foreign VM cannot borrow the alias context', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  const context = vm.createContext({ performance: entry.provider }), identifier = pathToFileURL(f.path('minigames/controller.js')).href;
  const foreign = new vm.SourceTextModule(MINI, { context, identifier }); await foreign.link(() => assert.fail('No imports')); await foreign.evaluate();
  assert.throws(() => foreign.namespace.defaultNow(), /NORMAL_CLOCK_UNSUPPORTED/);
  const denied = rows(f.realm, 'clock-denied')[0]; assert.equal(denied.site_found, true);
  assert.equal(denied.actual_script_hash, denied.expected_script_hash); assert.notEqual(denied.actual_context_id, denied.expected_context_id);
  assert.equal(f.realm.summary().reads, 0);
});

test('modified same-filename foreign source cannot borrow the original compiled hash', async t => {
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  const context = vm.createContext({ performance: entry.provider }), identifier = pathToFileURL(f.path('minigames/controller.js')).href;
  const foreign = new vm.SourceTextModule(MINI + '\n// changed exact bytes', { context, identifier });
  await foreign.link(() => assert.fail('No imports')); await foreign.evaluate(); assert.throws(() => foreign.namespace.defaultNow(), /NORMAL_CLOCK_UNSUPPORTED/);
  const denied = rows(f.realm, 'clock-denied')[0]; assert.equal(denied.site_found, true);
  assert.notEqual(denied.actual_script_hash, denied.expected_script_hash); assert.notEqual(denied.actual_context_id, denied.expected_context_id);
});

test('close and code generation gates remain intact without changing host globals', async t => {
  const before = Object.fromEntries(['Date', 'performance', 'TextDecoder', 'TextEncoder', 'Uint8ClampedArray'].map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const perfBefore = Object.getOwnPropertyDescriptor(performance, 'now'), dateBefore = Object.getOwnPropertyDescriptor(Date, 'now');
  const f = fixture(t, undefined, { miniClockAlias: true }), entry = await f.realm.evaluateEntry();
  assert.equal(entry.call(), 100000);
  assert.throws(() => f.realm.exported(f.path('minigames/controller.js'), 'evalDenied')(), /Code generation from strings disallowed/);
  assert.equal(f.realm.summary().security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX');
  assert.equal(f.realm.summary().async_clock_ownership, 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN');
  f.realm.close(); assert.throws(() => entry.call(), /Clock read outside admitted module execution/);
  assert.throws(() => f.realm.clock.advance(100055));
  const after = Object.fromEntries(Object.keys(before).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  assert.deepEqual(after, before); assert.deepEqual(Object.getOwnPropertyDescriptor(performance, 'now'), perfBefore);
  assert.deepEqual(Object.getOwnPropertyDescriptor(Date, 'now'), dateBefore);
});
