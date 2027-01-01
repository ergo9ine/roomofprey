// Consolidated unit suite (1 source file): tests/unit/platform/qa-gate.test.js
import { CORE_BUG_RULES, STRICT_BUG_RULES } from "../../../eslint.config.mjs";
import { STANDARDS_RULES } from "../../../eslint.standards.config.mjs";
import { classifyTests, loadTiersConfig, selectClassifiedTests } from "../../../scripts/lib/qa-gate/classifier.mjs";
import { loadKnownRed } from "../../../scripts/lib/rop6-gate/known-red.mjs";
import { parseQaGateArgs } from "../../../scripts/qa-gate.mjs";
import { parseDiffChangedLines, parseStandardsArgs, runStandardsCanary } from "../../../scripts/qa-standards.mjs";
import { ESLint } from "eslint";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Tests for unified multi-pack QA gate (scripts/qa-gate.mjs), declarative test
// tier classification (scripts/lib/qa-gate/tiers.json + classifier.mjs),
// repo-wide known-red.json, ESLint 4/strict split, and eslint.standards.config.mjs.

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const TIERS_PATH = join(ROOT, 'scripts', 'lib', 'qa-gate', 'tiers.json');
const KNOWN_RED_PATH = join(ROOT, 'scripts', 'lib', 'qa-gate', 'known-red.json');

const PYTHON_GLOB_PATTERNS = [
  'tests/test_*.py',
  'tests/python/**/test_*.py',
  'tests/unit/**/test_*.py',
];

const PACK5_PACK6_PYTHON = [
  'tests/test_pack5_ui_oracle.py',
  'tests/test_pack5_vm_oracle.py',
  'tests/python/test_pack5_remaining.py',
  'tests/test_pack6_static_contract.py',
  'tests/test_pack6_ui_oracle.py',
  'tests/test_pack6_vm_oracle.py',
];

function listPythonInventory() {
  return PYTHON_GLOB_PATTERNS
    .flatMap((pattern) => globSync(pattern, { cwd: ROOT }))
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => !file.split('/').includes('__pycache__'))
    .filter((file) => lstatSync(join(ROOT, file)).isFile())
    .sort();
}

test('qa-gate classifier classifies 100% of tests/ with 0 unclassified files', () => {
  const cfg = loadTiersConfig(TIERS_PATH);
  const res = classifyTests(ROOT, cfg);
  assert.equal(res.unclassified.length, 0, `unclassified files: ${res.unclassified.join(', ')}`);
  assert.equal(res.counts.unclassified, 0);
  assert.ok(res.counts.total >= 260, `expected >= 260 classified tests, got ${res.counts.total}`);

  // Sealed .test.mjs is classified under audit-tools with --experimental-vm-modules runner
  const miniDiff = res.tests.find((t) => t.path === 'tests/rop1-mini-difference-sets.test.mjs');
  assert.ok(miniDiff, 'tests/rop1-mini-difference-sets.test.mjs must be classified');
  assert.equal(miniDiff.pack, 'audit-tools');
  assert.equal(miniDiff.tier, 'T3');
  assert.equal(miniDiff.runner, 'node-test-vm-modules');

  // Python unittest files match the direct filesystem inventory
  const pyTests = res.tests.filter((t) => t.pack === 'python');
  const pyPaths = pyTests.map((t) => t.path);
  assert.deepEqual([...pyPaths].sort(), listPythonInventory());
  for (const required of PACK5_PACK6_PYTHON) {
    assert.ok(pyPaths.includes(required), `${required} must be classified as python`);
  }
  for (const py of pyTests) {
    assert.equal(py.tier, 'T3');
    assert.equal(py.runner, 'python-unittest');
  }

  // Exclusive packaging/completeness suites are isolated in T4
  for (const ex of [
    'tests/unit/rop6/rop6-build.test.js',
    'tests/unit/platform/asset-completeness-rop123.test.js',
    'tests/unit/rop5/rop5-asset-completeness.test.js',
    'tests/unit/rop6/rop6-asset-completeness.test.js',
  ]) {
    const entry = res.tests.find((t) => t.path === ex);
    assert.ok(entry, `${ex} must be classified`);
    assert.equal(entry.exclusive, true);
    assert.equal(entry.tier, 'T4');
  }

  // Every T1 fast test is pure JS: no native/apk/host-ast/skip-guarded/exclusive tags
  const forbiddenFastTags = new Set(['native', 'apk', 'host-ast', 'skip-guarded', 'exclusive', 'python', 'audit-tools']);
  const fastTests = res.tests.filter((t) => t.tier === 'T1');
  assert.ok(fastTests.length >= 25, 'T1 fast tier should cover substantial pure JS unit tests');
  for (const ft of fastTests) {
    for (const tag of ft.tags) {
      assert.ok(!forbiddenFastTags.has(tag), `${ft.path} in T1 must not carry tag ${tag}`);
    }
  }
  for (const pack of ['pack1', 'pack2', 'pack3', 'pack4', 'pack5', 'pack6', 'shared']) {
    assert.ok((res.counts.fastByPack[pack] || 0) > 0, `${pack} must have at least 1 T1 fast test`);
  }
});

test('qa-gate classifier detects an unclassified test file honestly (non-vacuous)', () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'qa-gate-unclass-'));
  try {
    mkdirSync(join(tmpRoot, 'tests'), { recursive: true });
    writeFileSync(join(tmpRoot, 'tests', '___unmatched_weird.test.mjs'), 'export {};\n');
    const cfg = loadTiersConfig(TIERS_PATH);
    const res = classifyTests(tmpRoot, cfg);
    assert.deepEqual(res.unclassified, ['tests/___unmatched_weird.test.mjs']);
    assert.equal(res.counts.unclassified, 1);
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('selectClassifiedTests supports pack, fast, shared, native, audit-tools, python, tier, and subsystem filters', () => {
  const cfg = loadTiersConfig(TIERS_PATH);
  const classified = classifyTests(ROOT, cfg);

  const p1Fast = selectClassifiedTests(classified, { packs: [1], fast: true });
  assert.ok(p1Fast.length > 0 && p1Fast.every((t) => t.pack === 'pack1' && t.tier === 'T1'));

  const p1Vm = selectClassifiedTests(classified, { packs: [1], fast: true, sub: 'vm' });
  assert.ok(p1Vm.length > 0 && p1Vm.every((t) => t.subsystem === 'vm'));

  const shared = selectClassifiedTests(classified, { shared: true, fast: true });
  assert.ok(shared.length > 0 && shared.every((t) => t.pack === 'shared' && t.tier === 'T1'));

  const nativeSet = selectClassifiedTests(classified, { native: true });
  assert.ok(nativeSet.some((t) => t.tags.includes('native')));
  assert.ok(nativeSet.some((t) => t.pack === 'python'));

  const audit = selectClassifiedTests(classified, { auditTools: true });
  assert.ok(audit.length >= 60);
  assert.ok(audit.some((t) => t.path === 'tests/rop1-mini-difference-sets.test.mjs'));

  const py = selectClassifiedTests(classified, { python: true });
  assert.deepEqual(py.map((t) => t.path).sort(), listPythonInventory());
});

test('qa-gate known-red.json passes strict single-consumption validation', () => {
  const entries = loadKnownRed(KNOWN_RED_PATH);
  assert.ok(Array.isArray(entries));
  assert.equal(entries.length, 0);
});

test('parseQaGateArgs parses all presets, tiers, pack flags, and rejects invalid arguments', () => {
  assert.equal(parseQaGateArgs(['quick']).opts.preset, 'quick');
  assert.equal(parseQaGateArgs(['regression']).opts.preset, 'regression');
  assert.equal(parseQaGateArgs(['release']).opts.preset, 'release');

  const p1 = parseQaGateArgs(['--pack', '1', '--fast', '--sub', 'vm', '--json']);
  assert.deepEqual(p1.errors, []);
  assert.deepEqual(p1.opts.packs, [1]);
  assert.equal(p1.opts.fast, true);
  assert.equal(p1.opts.sub, 'vm');
  assert.equal(p1.opts.json, true);

  const t0 = parseQaGateArgs(['--tier', 't0', '--changed']);
  assert.deepEqual(t0.errors, []);
  assert.equal(t0.opts.tier, 'T0');
  assert.equal(t0.opts.changed, true);

  assert.ok(parseQaGateArgs(['--tier', 'T9']).errors.length > 0);
  assert.ok(parseQaGateArgs(['--pack', '7']).errors.length > 0);
  assert.ok(parseQaGateArgs(['--bogus']).errors.length > 0);
});

test('qa-gate CLI --list --json exits 0 with 0 unclassified files and --help / bad flags behave cleanly', () => {
  const listRun = spawnSync(process.execPath, [join(ROOT, 'scripts', 'qa-gate.mjs'), '--list', '--json'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30_000,
  });
  assert.equal(listRun.status, 0, listRun.stderr);
  const doc = JSON.parse(listRun.stdout);
  assert.equal(doc.tool, 'qa-gate');
  assert.equal(doc.counts.unclassified, 0);
  assert.deepEqual(doc.unclassified, []);
  assert.equal(doc.counts.python, listPythonInventory().length);
  assert.ok(doc.counts.total >= 260);

  const helpRun = spawnSync(process.execPath, [join(ROOT, 'scripts', 'qa-gate.mjs'), '--help'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 15_000,
  });
  assert.equal(helpRun.status, 0);
  assert.match(helpRun.stdout, /qa-gate/);

  const badRun = spawnSync(process.execPath, [join(ROOT, 'scripts', 'qa-gate.mjs'), '--no-such-flag'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 15_000,
  });
  assert.equal(badRun.status, 2);
});

test('tests/rop6-build.test.js isolates distDir to os.tmpdir by default and forwards PAGES_DIST_DIR', () => {
  const src = readFileSync(join(ROOT, 'tests', 'unit', 'rop6', 'rop6-build.test.js'), 'utf8');
  assert.ok(src.includes("fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-build-dist-'))"), 'temp distDir default');
  assert.ok(src.includes('PAGES_DIST_DIR: DIST'), 'preview-pages receives temp PAGES_DIST_DIR');
  assert.ok(src.includes('if (!INPLACE_DIST) await rm(DIST, { recursive: true, force: true })'), 'cleans up temp distDir in after()');
});

test('ESLint split preserves 4 CORE_BUG_RULES on tests/ and enforces STRICT_BUG_RULES on src/server/scripts', () => {
  assert.deepEqual(Object.keys(CORE_BUG_RULES).sort(), ['no-dupe-args', 'no-global-assign', 'no-undef', 'no-unreachable']);
  assert.equal(Object.keys(STRICT_BUG_RULES).length, 25);
  assert.ok('eqeqeq' in STRICT_BUG_RULES);
  assert.ok('no-var' in STRICT_BUG_RULES);
  assert.ok('no-eval' in STRICT_BUG_RULES);
  assert.ok('rop-standards/no-mixed-pack-prefix' in STANDARDS_RULES);
  assert.ok('rop-standards/no-silent-catch' in STANDARDS_RULES);
  assert.ok('max-depth' in STANDARDS_RULES);
});

test('eslint.standards.config.mjs canary catches mixed pack prefix, silent catch, and max-depth, while permitting /* expected: */ catch', async () => {
  const eslint = new ESLint({
    cwd: ROOT,
    overrideConfigFile: join(ROOT, 'eslint.standards.config.mjs'),
    fix: false,
  });
  const canary = await runStandardsCanary(eslint);
  assert.equal(canary.ok, true, `canary missing: ${canary.missing.join(', ')}`);

  const [okCatch] = await eslint.lintText(
    'export function safeOp(fn) {\n  try { return fn(); } catch { /* expected: optional probe */ }\n  return null;\n}\n',
    { filePath: join(ROOT, 'src', '__standards-ok-probe__.js') },
  );
  assert.deepEqual(okCatch.messages, []);

  const parsed = parseDiffChangedLines('+++ b/src/foo.js\n@@ -10,0 +11,3 @@\n+++ b/src/bar.js\n@@ -1 +5 @@\n');
  assert.deepEqual([...parsed.get('src/foo.js')], [11, 12, 13]);
  assert.deepEqual([...parsed.get('src/bar.js')], [5]);
  assert.equal(parseStandardsArgs(['--all', '--json']).opts.mode, 'all');
});

test('qa-gate wires check_py_resources.py into T0 as py-resources and threads --workers into browser-p56 lanes', () => {
  const src = readFileSync(join(ROOT, 'scripts', 'qa-gate.mjs'), 'utf8');
  assert.match(src, /runT0PyResources/);
  assert.match(src, /check_py_resources\.py/);
  assert.match(src, /id: 'py-resources'/);
  assert.match(src, /label: 'T0 py-resources'/);
  const t0Start = src.indexOf("opts.tier === 'T0'");
  assert.ok(t0Start !== -1, 'T0 tier branch present');
  const t0Block = src.slice(t0Start, t0Start + 400);
  assert.match(t0Block, /runT0Static/);
  assert.match(t0Block, /runT0PyResources/);
  assert.match(t0Block, /\[staticStage, pyResStage\]/);
  const p56Start = src.indexOf("stageId: 'browser-p56'");
  assert.ok(p56Start !== -1, 'browser-p56 lane stage present');
  const p56Block = src.slice(Math.max(0, p56Start - 200), p56Start + 300);
  assert.match(p56Block, /runLaneStage/);
  assert.match(p56Block, /workers: opts\.workers/);
});
