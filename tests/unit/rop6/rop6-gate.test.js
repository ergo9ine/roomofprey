// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-gate.test.js
import { changedFiles, checkModuleRefs, countCr, crAllowedBy, deletedFiles, EMPTY_TREE, excludedBy, fffdAllowedBy, firstInvalidUtf8, importersOfDeleted, isProbablyText, isTextByName, lineOfOffset, loadAcorn, loadHygieneAllowlist, mentionsAnalysis, resolveBase, resolveModuleRef, resolveRef, resolveRootRef, runHygiene, scanFffd, scanModuleRefs, utf16Bom, validateAllowlist } from "../../../scripts/lib/rop6-gate/hygiene.mjs";
import { assetsSnapshot, diffSnapshots, integrityStage, parsePorcelainZ, treeSnapshot } from "../../../scripts/lib/rop6-gate/integrity.mjs";
import { loadKnownRed, matchCaseFailure, matchUnitFailure, staleEntries, validateEntries } from "../../../scripts/lib/rop6-gate/known-red.mjs";
import { browserLanes, evaluateLane, globParts, isDriftOnly, laneCommand, laneTimeoutMs, listGlob, loadLaneConfig, parseCaseList, parseQaStdout, selectCases, selectWork, smokeLanes, unitSuites, validateLaneConfig } from "../../../scripts/lib/rop6-gate/lanes.mjs";
import { findDescendants, ProcTracker, runProcess, snapshotProcesses, sweepLeaks } from "../../../scripts/lib/rop6-gate/procs.mjs";
import { compareReports, decideOverall, describeIntegrityChange, formatDuration, normalizeBaseline, renderTable, reportJsonText, stageStatusFromItems, tableRows } from "../../../scripts/lib/rop6-gate/report.mjs";
import { buildTree, failureLines, leafFailures, parseTap, parseYamlBlock, tapCounts } from "../../../scripts/lib/rop6-gate/tap.mjs";
import { evaluateUnitFile, orderSuites, splitExclusive, unitTotals } from "../../../scripts/lib/rop6-gate/unit.mjs";
import { assembleReport, parseArgs, USAGE } from "../../../scripts/rop6-gate.mjs";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// [p6-GT] Pure parts of scripts/rop6-gate.mjs (the one-command pack-6 gate):
// TAP parsing, known-red matching, unit and lane evaluation, the hygiene
// scanners, lane selection, the verdict and the baseline comparison - plus
// end-to-end runs of the CLI against a throwaway git worktree with a FAKE
// scripts/qa-headless.mjs (no Chrome, no real suites), so the orchestration
// (plan, run, parse, drift re-run, known-red, exit codes) is pinned without
// the machine-heavy lanes.
//
// No U+FFFD escape appears in this file on purpose: the replacement character
// is built from its bytes, so the file itself stays clean for the gate's own
// hygiene stage.


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const CONFIG_DIR = join(ROOT, 'scripts', 'lib', 'rop6-gate');
const FFFD = Buffer.from([0xef, 0xbf, 0xbd]);
const tmpRoots = [];

function tmp(prefix = 'rop6-gate-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tmpRoots.push(dir);
  return dir;
}

test.after(() => {
  for (const d of tmpRoots) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {
      // a still-open handle on Windows: the OS temp dir is reaped later
    }
  }
});

function put(dir, rel, text) {
  const abs = join(dir, rel);
  mkdirSync(join(abs, '..'), { recursive: true });
  writeFileSync(abs, text);
  return abs;
}

function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

// Every git process costs seconds on a loaded Windows host, so the helpers spend
// as few as they can: identity goes in -c flags, the sha is read only on request.
function gitRepo(dir) {
  git(dir, 'init', '-q', '-b', 'master');
}

function commitAll(dir, message, { sha = true } = {}) {
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.email=gate@example.invalid', '-c', 'user.name=gate', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', message);
  return sha ? git(dir, 'rev-parse', 'HEAD') : null;
}

// ---------------------------------------------------------------------------
// TAP fixtures: trimmed copies of real `node --test --test-reporter=tap` output
// (Node 26.3.0). String.raw keeps the doubled backslashes Node writes.
// ---------------------------------------------------------------------------

const TAP_REGISTRY = String.raw`TAP version 13
# Subtest: registry default is game 1 with today's exact asset base and boot list
ok 1 - registry default is game 1 with today's exact asset base and boot list
  ---
  duration_ms: 1.6458
  type: 'test'
  ...
# Subtest: script geometry seam: default decodes byte-identical, foreign pack widens the opcode space
not ok 2 - script geometry seam: default decodes byte-identical, foreign pack widens the opcode space
  ---
  duration_ms: 1.2455
  type: 'test'
  location: 'D:\\roomofprey-gate\\tests\\game-registry.test.js:157:1'
  failureType: 'testCodeFailure'
  error: 'Missing expected exception.'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    TestContext.<anonymous> (file:///D:/roomofprey-gate/tests/game-registry.test.js:177:10)
    Test.runInAsyncScope (node:async_hooks:226:14)
    Test.run (node:internal/test_runner/test:1382:25)
  ...
# Subtest: profile layout seam
ok 3 - profile layout seam
  ---
  duration_ms: 0.446
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 2
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1042.0176
`;

const TAP_ENOENT_TEST = String.raw`TAP version 13
# Subtest: room title half-screen coordinates
not ok 1 - room title half-screen coordinates
  ---
  duration_ms: 1.0572
  type: 'test'
  location: 'D:\\roomofprey-gate\\tests\\rop1-room-title.test.js:12:1'
  failureType: 'testCodeFailure'
  error: "ENOENT: no such file or directory, open 'D:\\roomofprey-gate\\roomofprey1_64bit_v6.apk'"
  code: 'ENOENT'
  stack: |-
    Object.openSync (node:fs:556:18)
    readFileSync (node:fs:440:35)
    TestContext.<anonymous> (file:///D:/roomofprey-gate/tests/rop1-room-title.test.js:13:56)
  ...
# Subtest: native room banner has all 24 phases
ok 2 - native room banner has all 24 phases
  ---
  duration_ms: 2.3701
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 1
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5657.0826
`;

const TAP_ENOENT_FILE = String.raw`TAP version 13
# node:fs:556
#   return binding.open(
#                  ^
# Error: ENOENT: no such file or directory, open 'D:\\roomofprey-gate\\roomofprey1_64bit_v6.apk'
#     at Object.openSync (node:fs:556:18)
#     at file:///D:/roomofprey-gate/tests/rop-audit-fast-rop1-font.test.js:10:56
#   errno: -4058,
#   code: 'ENOENT',
# }
# Node.js v26.3.0
# Subtest: tests\\rop-audit-fast-rop1-font.test.js
not ok 1 - tests\\rop-audit-fast-rop1-font.test.js
  ---
  duration_ms: 1176.0675
  type: 'test'
  location: 'D:\\roomofprey-gate\\tests\\rop-audit-fast-rop1-font.test.js:1:1'
  failureType: 'testCodeFailure'
  exitCode: 1
  signal: ~
  error: 'test failed'
  code: 'ERR_TEST_FAILURE'
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1212.1147
`;

const TAP_NESTED = String.raw`TAP version 13
# Subtest: deep
not ok 1 - deep
  ---
  duration_ms: 2.6777
  type: 'test'
  location: 'D:\\p6-brief\\tmp-GT\\samples\\t1.test.mjs:3:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected

      {
        a: 1
      }

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    a: 1
    b:
      0: 1
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (file:///D:/p6-brief/tmp-GT/samples/t1.test.mjs:3:29)
  ...
# Subtest: skipme
ok 2 - skipme # SKIP because
  ---
  duration_ms: 0.3298
  type: 'test'
  ...
# Subtest: todome
not ok 3 - todome # TODO
  ---
  duration_ms: 0.1066
  type: 'test'
  failureType: 'testCodeFailure'
  error: 'nope'
  ...
# Subtest: parent
    # Subtest: child ok
    ok 1 - child ok
      ---
      duration_ms: 0.2195
      type: 'test'
      ...
    # Subtest: child bad
    not ok 2 - child bad
      ---
      duration_ms: 0.2381
      type: 'test'
      location: 'D:\\p6-brief\\tmp-GT\\samples\\t1.test.mjs:10:11'
      failureType: 'testCodeFailure'
      error: |-
        Expected values to be strictly equal:

        1 !== 2

      code: 'ERR_ASSERTION'
      stack: |-
        TestContext.<anonymous> (file:///D:/p6-brief/tmp-GT/samples/t1.test.mjs:10:44)
      ...
    1..2
not ok 4 - parent
  ---
  duration_ms: 1.036
  type: 'test'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: suite
    # Subtest: inner ok
    ok 1 - inner ok
      ---
      duration_ms: 0.3248
      type: 'test'
      ...
    1..1
ok 5 - suite
  ---
  duration_ms: 1.044
  type: 'suite'
  ...
# Subtest: name with \# hash and - dash
ok 6 - name with \# hash and - dash
  ---
  duration_ms: 0.1023
  type: 'test'
  ...
1..6
# tests 8
# suites 1
# pass 4
# fail 2
# cancelled 0
# skipped 1
# todo 1
# duration_ms 108.0007
`;

const TAP_PASS = String.raw`TAP version 13
# Subtest: a
ok 1 - a
  ---
  duration_ms: 0.1
  type: 'test'
  ...
# Subtest: b
ok 2 - b
  ---
  duration_ms: 0.1
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5.5
`;

// [K-REG] both shipped unit entries are fixed and gone (see the id-list pin
// below); the matching/report tests that used the shipped game-registry entry
// as their fixture use this synthetic copy of its removed shape instead.
const SYNTHETIC_REGISTRY_KNOWN_RED = [
  { id: 'game-registry-line-177', kind: 'unit', file: 'tests/game-registry.test.js', test: 'script geometry seam: default decodes byte-identical, foreign pack widens the opcode space', line: 177, why: 'synthetic copy of the removed shipped entry (K-REG)' },
];

// ---------------------------------------------------------------------------
// tap.mjs
// ---------------------------------------------------------------------------

test('rop6-gate tap: a flat file parses its tests, YAML and the runner summary', () => {
  const p = parseTap(TAP_REGISTRY);
  assert.equal(p.version, 13);
  assert.equal(p.tests.length, 3);
  assert.deepEqual(p.tests.map((t) => [t.number, t.ok, t.depth]), [[1, true, 0], [2, false, 0], [3, true, 0]]);
  assert.deepEqual(p.plan, { start: 1, end: 3 });
  assert.deepEqual(tapCounts(p), {
    tests: 3, suites: 0, pass: 2, fail: 1, cancelled: 0, skipped: 0, todo: 0, durationMs: 1042.0176, source: 'summary',
  });
  const bad = p.tests[1];
  assert.equal(bad.yaml.failureType, 'testCodeFailure');
  assert.equal(bad.yaml.error, 'Missing expected exception.');
  assert.equal(bad.yaml.code, 'ERR_ASSERTION');
  assert.match(bad.yaml.stack, /game-registry\.test\.js:177:10/);
  assert.equal(bad.yaml.stack.split('\n').length, 3, 'block scalar keeps its lines');
});

test('rop6-gate tap: YAML scalars - single, double (JSON escapes), null, numbers, block scalars with blank lines, nested maps', () => {
  const y = parseYamlBlock([
    "  a: 'it''s'",
    '  b: "x\\\\y \\"q\\" \\n2"',
    '  c: ~',
    '  d: 12.5',
    '  e: true',
    '  f: |-',
    '    one',
    '',
    '    three',
    '  g:',
    '    k: 1',
    '    m:',
    '      0: 2',
    '  h: bare words',
  ], 2);
  assert.equal(y.a, "it's");
  assert.equal(y.b, 'x\\y "q" \n2');
  assert.equal(y.c, null);
  assert.equal(y.d, 12.5);
  assert.equal(y.e, true);
  assert.equal(y.f, 'one\n\nthree');
  assert.equal(y.g, 'k: 1\nm:\n  0: 2');
  assert.equal(y.h, 'bare words');
});

test('rop6-gate tap: nested subtests print before the parent; only the real cause is a leaf failure; SKIP and TODO never fail', () => {
  const p = parseTap(TAP_NESTED);
  const top = buildTree(p.tests);
  assert.deepEqual(top.map((t) => t.name), ['deep', 'skipme', 'todome', 'parent', 'suite', 'name with # hash and - dash']);
  const parent = top.find((t) => t.name === 'parent');
  assert.deepEqual(parent.children.map((c) => c.name), ['child ok', 'child bad']);
  assert.equal(parent.children[1].depth, 1);
  assert.equal(parent.children[1].yaml.stack.includes('t1.test.mjs:10:44'), true);
  assert.deepEqual(leafFailures(p).map((t) => t.name), ['deep', 'child bad']);
  assert.equal(p.tests.find((t) => t.name === 'skipme').directive, 'SKIP');
  assert.equal(p.tests.find((t) => t.name === 'todome').directive, 'TODO');
  assert.equal(p.tests.find((t) => t.name === 'name with # hash and - dash').directive, null, 'an escaped # is part of the name');
  assert.equal(tapCounts(p).tests, 8);
  assert.equal(tapCounts(p).suites, 1);
  assert.equal(p.tests.find((t) => t.name === 'deep').yaml.expected, 'a: 1\nb:\n  0: 1');
});

test('rop6-gate tap: a load failure prints the child stderr as # comments and a file-level not ok', () => {
  const p = parseTap(TAP_ENOENT_FILE);
  assert.ok(p.comments.some((c) => /ENOENT: no such file or directory, open .*roomofprey1_64bit_v6\.apk/.test(c)));
  assert.equal(p.tests.length, 1);
  assert.equal(p.tests[0].depth, 0);
  assert.equal(p.tests[0].yaml.exitCode, 1);
  assert.equal(p.tests[0].yaml.signal, null);
  assert.equal(p.tests[0].name, 'tests\\rop-audit-fast-rop1-font.test.js');
});

test('rop6-gate tap: no summary means no counts from the runner; counts fall back to the ok lines', () => {
  const cut = TAP_REGISTRY.slice(0, TAP_REGISTRY.indexOf('1..3'));
  const p = parseTap(cut);
  assert.equal(p.summary, null);
  const c = tapCounts(p);
  assert.equal(c.source, 'counted');
  assert.deepEqual([c.tests, c.pass, c.fail], [3, 2, 1]);
});

test('rop6-gate tap: failureLines lists the assertion site first (stack frame 177), then the test location (157)', () => {
  const p = parseTap(TAP_REGISTRY);
  assert.deepEqual(failureLines(p.tests[1], 'tests/game-registry.test.js'), [177, 157]);
  assert.deepEqual(failureLines(p.tests[1], 'tests/other.test.js'), []);
});

// ---------------------------------------------------------------------------
// known-red.mjs
// ---------------------------------------------------------------------------

test('rop6-gate known-red: the shipped entries are valid and name their reason', () => {
  const entries = loadKnownRed(join(CONFIG_DIR, 'known-red.json'));
  // pack1-apk-enoent is gone: master tracks roomofprey1_64bit_v4.apk since 4819b139, so its whenMissing could never hold
  // again, and a filePattern-wide entry cannot name ONE failure (V-GT MF1)
  // [p6-INT6] the three replay-lane entries are gone with the txf4 merge (RS mint + QT ring hand landed, cases green):
  // only the two standing entries remain
  // [p6-INT6] INT6c adds two entries with evidence (solve H1 map-70 g20 gate, fa-walk partial fields on the SF2 route)
  // [p6-INT6] INT6c rb lane: two more (storage-full route never autosaves, lifecycle hide pauses zero)
  // [p6-INT6] INT6d: cf-module-stale-talk-overlays is gone (talk-overlays green 1/1 on the closed-hunk rewrite, run-20261003-142455-8kzlz)
  // [p6-INT6] INT6d: fa-walk-map8-entry-composite added (F1 map-8 188/296 deterministic x2 solos, first-exposed on the merged tree; the partial entry stands behind it)
  // [p6-INT6] INT6d: fan-cut-map21-first-window-32 added (edge cut-0 hold 32 deterministic x4; fan.js intends 32, case bars 31 -- owner contradiction, needs THEATER evidence)
  // [p6-INT6] INT6d: rb-storage-full-no-autosave-route is gone (LOAD FLAKE, not deterministic: x3 fails all loaded, x2 clean passes 14s/22s; owner hardening issue stays open)
  // [p6-INT6] INT6d: replay-ladder-4-samples-frozen-sv4 added (ladder 4-sample red deterministic x3, first-ever completion; 4 distinct frozen-vs-device-true mechanisms, owner diagnosis at 30min/iter)
  // [K-REG] game-registry-line-177 is gone (stale J3 expectation: the test now pins the default-arm contract) and solve-h1-map70-g20-gate is gone (solver tapPlan verifies the static point live and falls back to the live scan: tap3,tap8 grants 95, map 70 solves)
  // [p6-INT7] K-RB closes rb-lifecycle + rb-storage-full (test-side), K-FAN21 closes fan-cut-map21 (first window = 31, product fix): two entries remain
  // [p4-pack6] replay-ladder-4-samples-frozen-sv4 retired: rop6-touch camera/panBy/FA-live fixes + 11/11 re-baselined ladder samples green (0 blocked, 0 known-red)
  assert.deepEqual(entries.map((e) => e.id), []);
  for (const e of entries) assert.ok(e.why.length > 40, `${e.id} explains itself`);
  for (const e of entries) assert.ok(e.kind === 'unit' ? typeof e.file === 'string' && typeof e.test === 'string' : typeof e.caseId === 'string', `${e.id} is named by literal anchors`);
});

test('rop6-gate known-red: entries that could match everything are refused', () => {
  const problems = (entry) => validateEntries({ entries: [{ id: 'a', why: 'x', ...entry }] });
  assert.match(problems({ kind: 'unit', test: 't' }).join(' '), /needs the literal file/);
  assert.match(validateEntries({ entries: [{ id: 'a', kind: 'unit', file: 'f', test: 't', why: '' }] })[0], /why/);
  assert.match(problems({ kind: 'case', caseId: 'c', errorPattern: 'boom' })[0], /lane/);
  assert.match(problems({ kind: 'unit', file: 'f', errorPattern: '(' })[0], /regex/);
  const dup = { id: 'a', kind: 'unit', file: 'f', test: 't', why: 'x' };
  assert.match(validateEntries({ entries: [dup, { ...dup, file: 'g' }] })[0], /duplicate/);
  // a file-wide unit entry would allowlist any new failure of that file
  assert.match(problems({ kind: 'unit', file: 'f' }).join(' '), /needs the failure/);
  assert.match(problems({ kind: 'unit', filePattern: '^tests/' }).join(' '), /needs the failure/);
  // a case entry without the failure text would allowlist any new failure of that case
  assert.match(problems({ kind: 'case', lane: 'pp', caseId: 'c' }).join(' '), /needs errorPattern/);
  // patterns that match the empty string match everything; empty names likewise
  for (const p of ['.*', '^', '', 'x*', '(?:)']) {
    assert.match(problems({ kind: 'unit', file: 'f', errorPattern: p }).join(' '), /matches the empty string/, `errorPattern ${JSON.stringify(p)}`);
  }
  assert.match(problems({ kind: 'unit', filePattern: '.*', test: 't' }).join(' '), /filePattern ".\*" matches the empty string/);
  assert.match(problems({ kind: 'unit', file: 'f', testPattern: '' }).join(' '), /testPattern "" matches the empty string/);
  assert.match(problems({ kind: 'case', lane: 'pp', caseIdPattern: '.*', errorPattern: 'boom' }).join(' '), /caseIdPattern ".\*" matches the empty string/);
  assert.match(problems({ kind: 'unit', file: 'f', test: '' }).join(' '), /test must be a non-empty string/);
  assert.match(problems({ kind: 'unit', file: '', test: 't' }).join(' '), /file must be a non-empty string/);
  assert.match(problems({ kind: 'unit', file: 'f', line: 0 }).join(' '), /line must be a positive integer/);
  // narrow entries pass; a line alone does not (V2-GT: it would match any test failing through that line)
  assert.deepEqual(problems({ kind: 'unit', file: 'f', test: 't' }), []);
  assert.deepEqual(problems({ kind: 'unit', file: 'f', test: 't', line: 12 }), []);
  assert.match(problems({ kind: 'unit', file: 'f', line: 12 }).join(' '), /needs the failure by its literal full test name/);
  assert.deepEqual(problems({ kind: 'case', lane: 'pp', caseId: 'c', errorPattern: 'boom' }), []);
  // ... and the old pack-1 shape (any suite under tests/, any failure with that text) is no longer one of them (V-GT MF1)
  const wide = problems({ kind: 'unit', filePattern: '^tests/', errorPattern: 'ENOENT[^\\n]*x\\.apk' }).join(' ');
  assert.match(wide, /needs the literal file/);
  assert.match(wide, /needs the failure by its literal full test name/);
  assert.match(wide, /filePattern "\^tests\/" matches the unrelated probe "tests\/zz-unrelated-probe-7f3a\.test\.js"/);
  // and the loader refuses a file that holds a broad entry (the CLI turns this into exit 2)
  const dir = tmp();
  writeFileSync(join(dir, 'known-red.json'), JSON.stringify({ entries: [{ id: 'wide', kind: 'case', lane: 'pp', caseIdPattern: 'rop6', why: 'x' }] }));
  assert.throws(() => loadKnownRed(join(dir, 'known-red.json')), /needs errorPattern/);
});

// V-GT MF1: at 3d717dbb only patterns that match the EMPTY string were refused,
// so a non-empty catch-all loaded cleanly and hid a deliberate failure (the
// verifier's testPattern '.' entry made the gate exit 0). The verifier's
// catch-alls, verbatim:
const VGT_CATCH_ALLS = ['.', '[\\s\\S]', '[^]', '\\w', 'e', '.+'];

test('rop6-gate known-red: a non-empty catch-all is refused in every pattern field - each pattern is tried on unrelated probe strings (V-GT MF1)', () => {
  const problems = (entry) => validateEntries({ entries: [{ id: 'a', why: 'x', ...entry }] }).join(' | ');
  const unit = { kind: 'unit', file: 'tests/rop6-zz.test.js', test: 'a named test' };
  const kase = { kind: 'case', lane: 'pp', caseId: 'rop6-pp-x', errorPattern: 'backlog mount refused by name' };
  assert.equal(problems(unit), '', 'the literal anchors alone make a valid entry');
  assert.equal(problems(kase), '');
  for (const p of [...VGT_CATCH_ALLS, '(?=.)', '\\s', '\\n', '\\b', '[a-z]', '[^a]', 'x|zz', '[\\u0080-\\uffff]']) {
    for (const k of ['filePattern', 'testPattern', 'errorPattern']) {
      assert.match(problems({ ...unit, [k]: p }), new RegExp(`${k} .* matches the unrelated probe`), `unit ${k} ${JSON.stringify(p)}`);
    }
    for (const k of ['caseIdPattern', 'errorPattern']) {
      assert.match(problems({ ...kase, [k]: p }), new RegExp(`${k} .* matches the unrelated probe`), `case ${k} ${JSON.stringify(p)}`);
    }
  }
  // each field's own catch-alls: every suite path starts tests/ and ends .test.js, every case id starts with its pack and
  // lane, and every failure the gate sees carries the same generic keys (failureEvidence writes them)
  for (const p of ['^tests/', '\\.test\\.js$', 'rop6']) assert.match(problems({ ...unit, filePattern: p }), /filePattern .* matches the unrelated probe/, p);
  for (const p of ['^rop6-', 'mobile', '-pp-', '^rop']) assert.match(problems({ ...kase, caseIdPattern: p }), /caseIdPattern .* matches the unrelated probe/, p);
  for (const p of ['ERR_ASSERTION', 'AssertionError', 'testCodeFailure', 'hookFailed', 'cancelledByParent', 'ERR_TEST_FAILURE', 'test failed', 'file:///', 'TypeError', 'Error']) {
    assert.match(problems({ ...unit, errorPattern: p }), /errorPattern .* matches the unrelated probe/, p);
    assert.match(problems({ ...kase, errorPattern: p }), /errorPattern .* matches the unrelated probe/, p);
  }
  // the problem names the probe it matched, so the author sees why
  assert.match(problems({ ...unit, testPattern: '.' }), /testPattern "\." matches the unrelated probe "x", so it could hide a new failure/);
  // narrow patterns still load: they can only narrow an entry that its literal anchors already name
  assert.equal(problems({ ...unit, errorPattern: 'Missing expected exception' }), '');
  assert.equal(problems({ ...unit, testPattern: '^a named test$' }), '');
  assert.equal(problems({ ...unit, filePattern: '^tests/rop6-zz\\.test\\.js$' }), '');
  assert.equal(problems({ ...kase, caseIdPattern: '^rop6-pp-x$' }), '');
  assert.equal(problems({ ...kase, errorPattern: 'backlog mount refused by name \\(loop hunk open\\)' }), '');
  assert.equal(problems({ ...kase, errorPattern: 'Case run\\(\\) exceeded 1440000ms' }), '', 'one case overrunning its own budget is one known failure');
});

test('rop6-gate known-red: an entry names ONE failure by literal anchors - a unit entry its file and its full test path, a case entry its lane and caseId (V-GT MF1, V2-GT)', () => {
  const problems = (entry) => validateEntries({ entries: [{ id: 'a', why: 'x', ...entry }] }).join(' | ');
  // the verifier's three injected entries, verbatim: each loaded cleanly at 3d717dbb
  const vgt = [
    { kind: 'unit', file: 'tests/rop6-zz-vgt2.test.js', testPattern: '.' },
    { kind: 'case', lane: 'zz', caseIdPattern: '.', errorPattern: '.' },
    { kind: 'unit', filePattern: '.', errorPattern: '.' },
  ];
  assert.match(problems(vgt[0]), /unit entry needs the failure by its literal full test name \(test\)/);
  assert.match(problems(vgt[0]), /testPattern "\." matches the unrelated probe/);
  assert.match(problems(vgt[1]), /case entry needs the literal caseId/);
  assert.match(problems(vgt[1]), /caseIdPattern "\." matches the unrelated probe/);
  assert.match(problems(vgt[1]), /errorPattern "\." matches the unrelated probe/);
  assert.match(problems(vgt[2]), /unit entry needs the literal file/);
  assert.match(problems(vgt[2]), /unit entry needs the failure by its literal full test name/);
  assert.match(problems(vgt[2]), /filePattern "\." matches the unrelated probe/);
  // a narrow pattern still cannot stand in for an anchor
  assert.match(problems({ kind: 'unit', filePattern: '^tests/rop6-zz\\.test\\.js$', test: 't' }), /unit entry needs the literal file/);
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', testPattern: '^t$' }), /needs the failure by its literal full test name/);
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', errorPattern: 'Missing expected exception' }), /needs the failure by its literal full test name/);
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', errorPattern: 'ENOENT[^\\n]*roomofprey1_64bit_v6\\.apk', whenMissing: ['roomofprey1_64bit_v6.apk'] }), /needs the failure by its literal full test name/);
  assert.match(problems({ kind: 'case', lane: 'pp', caseIdPattern: '^rop6-pp-x$', errorPattern: 'boom' }), /case entry needs the literal caseId/);
  // and the loader refuses the file (the CLI turns this into exit 2)
  const dir = tmp();
  writeFileSync(join(dir, 'known-red.json'), JSON.stringify({ entries: [{ id: 'zz-broad', why: 'V-GT injection', ...vgt[0] }] }));
  assert.throws(() => loadKnownRed(join(dir, 'known-red.json')), /zz-broad.*needs the failure by its literal full test name/);
  // the test anchor names the failure; a line only narrows it (V2-GT: a line alone is refused)
  assert.equal(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', test: 't' }), '');
  assert.equal(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', test: 't', line: 12 }), '');
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-zz.test.js', line: 12 }), /needs the failure by its literal full test name/);
  assert.equal(problems({ kind: 'case', lane: 'pp', caseId: 'rop6-pp-x', errorPattern: 'boom' }), '');
});

test('rop6-gate known-red: "test" is the literal full test path - the whole name the TAP stream prints, never a fragment of it (V-GT MF1, V2-GT)', () => {
  const failing = parseTap(TAP_REGISTRY).tests[1];
  const full = 'script geometry seam: default decodes byte-identical, foreign pack widens the opcode space';
  const entries = (name) => [{ id: 'g', kind: 'unit', file: 'tests/game-registry.test.js', test: name, why: 'w' }];
  assert.equal(failing.name, full);
  assert.equal(matchUnitFailure(entries(full), { file: 'tests/game-registry.test.js', test: failing }, tmp()).id, 'g');
  for (const fragment of ['script geometry seam', 'seam', 'e', ' ']) {
    assert.equal(matchUnitFailure(entries(fragment), { file: 'tests/game-registry.test.js', test: failing }, tmp()), null, `the fragment ${JSON.stringify(fragment)} names no test`);
  }
  // [K-REG] no shipped unit entry remains (both fixed); the synthetic fixture carries the whole name instead
  assert.equal(SYNTHETIC_REGISTRY_KNOWN_RED[0].test, full);
});

test('rop6-gate known-red: game-registry line 177 matches by file, test and assertion line - any other line is red', () => {
  const entries = SYNTHETIC_REGISTRY_KNOWN_RED; // [K-REG] synthetic copy of the removed shipped entry (matching mechanics, not shipped content)
  const p = parseTap(TAP_REGISTRY);
  const hit = matchUnitFailure(entries, { file: 'tests/game-registry.test.js', test: p.tests[1] }, tmp());
  assert.equal(hit.id, 'game-registry-line-177');
  assert.equal(matchUnitFailure(entries, { file: 'tests/other.test.js', test: p.tests[1] }, tmp()), null, 'another file');
  const moved = parseTap(TAP_REGISTRY.replace('game-registry.test.js:177:10', 'game-registry.test.js:180:10'));
  assert.equal(matchUnitFailure(entries, { file: 'tests/game-registry.test.js', test: moved.tests[1] }, tmp()), null, 'the failure moved to line 180');
  const renamed = parseTap(TAP_REGISTRY.replaceAll('script geometry seam', 'something else'));
  assert.equal(matchUnitFailure(entries, { file: 'tests/game-registry.test.js', test: renamed.tests[1] }, tmp()), null, 'another test');
});

// A missing gitignored input, allowlisted the only way an entry may now be written: ONE suite, ONE full test path (a line
// only narrows it), the error naming that exact file, and only while the file is absent. (No shipped entry does this today:
// master tracks the pack-1 APK since 4819b139.)
const APK_ENOENT = 'ENOENT[^\\n]*roomofprey1_64bit_v6\\.apk';
const APK_GONE = ['roomofprey1_64bit_v6.apk'];
// a file-level load failure's test is the file-level test's whole name as the TAP stream prints it (one backslash:
// node escapes it as \\ on Windows, and the TAP reader unescapes it back)
const FONT_FILE_TEST = 'tests\\rop-audit-fast-rop1-font.test.js';

test('rop6-gate known-red: a missing-input entry needs that exact file, only while it is absent (test-level and file-level)', () => {
  const doc = {
    entries: [
      { id: 'room-title-apk', kind: 'unit', file: 'tests/rop1-room-title.test.js', test: 'room title half-screen coordinates', errorPattern: APK_ENOENT, whenMissing: APK_GONE, why: 'w' },
      { id: 'font-apk', kind: 'unit', file: 'tests/rop-audit-fast-rop1-font.test.js', test: FONT_FILE_TEST, line: 1, errorPattern: APK_ENOENT, whenMissing: APK_GONE, why: 'w' },
    ],
  };
  assert.deepEqual(validateEntries(doc), [], 'narrow missing-input entries load');
  const entries = doc.entries;
  const noApk = tmp();
  const withApk = tmp();
  writeFileSync(join(withApk, 'roomofprey1_64bit_v6.apk'), 'x');
  const t1 = parseTap(TAP_ENOENT_TEST).tests[0];
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop1-room-title.test.js', test: t1 }, noApk).id, 'room-title-apk');
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop1-room-title.test.js', test: t1 }, withApk), null, 'the apk exists: an ENOENT would be something else');
  const file = parseTap(TAP_ENOENT_FILE);
  const t2 = file.tests[0];
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop-audit-fast-rop1-font.test.js', test: t2 }, noApk), null, 'without the stderr evidence a bare "test failed" is not allowed');
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop-audit-fast-rop1-font.test.js', test: t2, fileLevelText: file.comments.join('\n') }, noApk).id, 'font-apk');
  const other = parseTap(TAP_ENOENT_TEST.replace('roomofprey1_64bit_v6.apk', 'something-else.bin')).tests[0];
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop1-room-title.test.js', test: other }, noApk), null, 'ENOENT on another file is red');
  assert.equal(matchUnitFailure(entries, { file: 'tests/rop1-other.test.js', test: t1 }, noApk), null, 'the same failure in another suite is red');
  // the shipped config allowlists no pack-1 ENOENT any more: in a tree without the APK that is a real red
  const shipped = loadKnownRed(join(CONFIG_DIR, 'known-red.json'));
  assert.equal(matchUnitFailure(shipped, { file: 'tests/rop1-room-title.test.js', test: t1 }, noApk), null);
  assert.equal(matchUnitFailure(shipped, { file: 'tests/rop-audit-fast-rop1-font.test.js', test: t2, fileLevelText: file.comments.join('\n') }, noApk), null);
});

test('rop6-gate known-red: case entries match lane, id and text; stale entries are the ones whose target ran clean', () => {
  const entries = [
    { id: 'c1', kind: 'case', lane: 'desktop', caseId: 'rop6-x', errorPattern: 'timed out', why: 'w' },
    { id: 'u1', kind: 'unit', file: 'tests/a.test.js', why: 'w' },
    { id: 'u2', kind: 'unit', file: 'tests/b.test.js', why: 'w' },
  ];
  assert.equal(matchCaseFailure(entries, { lane: 'desktop', caseId: 'rop6-x', text: 'case timed out after 10s' }).id, 'c1');
  assert.equal(matchCaseFailure(entries, { lane: 'phone', caseId: 'rop6-x', text: 'timed out' }), null);
  assert.equal(matchCaseFailure(entries, { lane: 'desktop', caseId: 'rop6-x', text: 'other' }), null);
  const stale = staleEntries(entries, {
    matchedIds: new Set(['u1']), ranUnitFiles: new Set(['tests/a.test.js', 'tests/b.test.js']), ranCases: new Set(['desktop:rop6-x']),
  });
  assert.deepEqual(stale.map((s) => s.id).sort(), ['c1', 'u2']);
  assert.deepEqual(staleEntries(entries, { matchedIds: new Set(), ranUnitFiles: new Set(), ranCases: new Set() }), [], 'a target that did not run is not stale');
});

// ---------------------------------------------------------------------------
// V2-GT mustFix: ONE entry consumes ONE failure. Mirror fixtures of the
// verifier's two injections (real gate CLI, scratch repo, gate head 08e31841):
// a shared-helper line-only entry hiding 'other victim', and a duplicate leaf
// name in another describe block.
// ---------------------------------------------------------------------------

// Both tests fail through one assertion inside a shared helper (line 4): the
// gate reports line 4 for both, so copying the report's line into a line-only
// entry writes exactly the verifier's { kind: 'unit', file, line: 4 }.
const TAP_KR_HELPER = String.raw`TAP version 13
# Subtest: known broken
not ok 1 - known broken
  ---
  duration_ms: 1.1
  type: 'test'
  location: 'D:\\wt\\tests\\rop6-kr-helper.test.js:6:1'
  failureType: 'testCodeFailure'
  error: 'boom'
  code: 'ERR_ASSERTION'
  stack: |-
    TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-helper.test.js:4:10)
  ...
# Subtest: other victim
not ok 2 - other victim
  ---
  duration_ms: 0.9
  type: 'test'
  location: 'D:\\wt\\tests\\rop6-kr-helper.test.js:7:1'
  failureType: 'testCodeFailure'
  error: 'boom'
  code: 'ERR_ASSERTION'
  stack: |-
    TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-helper.test.js:4:10)
  ...
1..2
# tests 2
# suites 0
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10.5
`;

// The same leaf name failing in two describe blocks: the leaf alone names two
// failures, the full paths ('outer A > same name', 'outer B > same name') one each.
const TAP_KR_DUPNAME = String.raw`TAP version 13
# Subtest: outer A
    # Subtest: same name
    not ok 1 - same name
      ---
      duration_ms: 1.1
      type: 'test'
      location: 'D:\\wt\\tests\\rop6-kr-dupname.test.js:5:5'
      failureType: 'testCodeFailure'
      error: 'boom A'
      code: 'ERR_ASSERTION'
      stack: |-
        TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-dupname.test.js:5:20)
      ...
    1..1
not ok 1 - outer A
  ---
  duration_ms: 2.0
  type: 'suite'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: outer B
    # Subtest: same name
    not ok 1 - same name
      ---
      duration_ms: 1.2
      type: 'test'
      location: 'D:\\wt\\tests\\rop6-kr-dupname.test.js:9:5'
      failureType: 'testCodeFailure'
      error: 'boom B'
      code: 'ERR_ASSERTION'
      stack: |-
        TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-dupname.test.js:9:20)
      ...
    1..1
not ok 2 - outer B
  ---
  duration_ms: 2.1
  type: 'suite'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  code: 'ERR_TEST_FAILURE'
  ...
1..2
# tests 2
# suites 2
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10.5
`;

// Two top-level tests with the same name: even the full path names two
// failures here, so the second match must be red by consumption counting.
const TAP_KR_DUPTOP = String.raw`TAP version 13
# Subtest: dup
not ok 1 - dup
  ---
  duration_ms: 1.1
  type: 'test'
  location: 'D:\\wt\\tests\\rop6-kr-duptop.test.js:5:1'
  failureType: 'testCodeFailure'
  error: 'boom 1'
  code: 'ERR_ASSERTION'
  stack: |-
    TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-duptop.test.js:5:10)
  ...
# Subtest: dup
not ok 2 - dup
  ---
  duration_ms: 0.9
  type: 'test'
  location: 'D:\\wt\\tests\\rop6-kr-duptop.test.js:9:1'
  failureType: 'testCodeFailure'
  error: 'boom 2'
  code: 'ERR_ASSERTION'
  stack: |-
    TestContext.<anonymous> (file:///D:/wt/tests/rop6-kr-duptop.test.js:9:10)
  ...
1..2
# tests 2
# suites 0
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10.5
`;

test('rop6-gate V2-GT: a line-only entry on a shared-helper line must not hide a second test (helper fixture)', () => {
  // the verifier's injection, verbatim shape: { kind: 'unit', file: 'tests/rop6-kr-helper.test.js', line: 4 }
  const lineOnly = [{ id: 'helper-line', kind: 'unit', file: 'tests/rop6-kr-helper.test.js', line: 4, why: 'V2-GT injection mirror' }];
  const r = evaluateUnitFile({ path: 'tests/rop6-kr-helper.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_HELPER }, entries: lineOnly });
  assert.equal(r.status, 'fail', 'the second failure behind the same entry is a NEW red failure');
  assert.equal(r.knownRed.length, 1);
  assert.equal(r.knownRed[0].test, 'known broken');
  assert.equal(r.failures.length, 1);
  assert.equal(r.failures[0].name, 'other victim');
  assert.equal(r.failures[0].line, 4, 'the report gives the helper line for the new failure too: that is the trap');
  assert.equal(r.failures[0].hiddenBehind, 'helper-line');
  assert.equal(r.failures[0].hiddenBehindFirst, 'known broken');
  assert.match(r.note, /"other victim" also matches known-red helper-line \(already consumed by "known broken"\): new failure/);
});

test('rop6-gate V2-GT: a unit entry needs its literal full test name - a line alone is refused at load', () => {
  const problems = (entry) => validateEntries({ entries: [{ id: 'a', why: 'x', ...entry }] }).join(' | ');
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-kr-helper.test.js', line: 4 }), /unit entry needs the failure by its literal full test name \(test\)/);
  assert.match(problems({ kind: 'unit', file: 'tests/rop6-kr-helper.test.js', line: 4 }), /a line alone \(line\) would also match any other test failing through that line/);
  // controls: test (+ optional line) names exactly one of the two helper failures
  for (const entry of [
    { kind: 'unit', file: 'tests/rop6-kr-helper.test.js', test: 'known broken', line: 4 },
    { kind: 'unit', file: 'tests/rop6-kr-helper.test.js', test: 'known broken' },
  ]) {
    assert.equal(problems(entry), '', JSON.stringify(entry));
    const r = evaluateUnitFile({ path: 'tests/rop6-kr-helper.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_HELPER }, entries: [{ id: 'kb', why: 'x', ...entry }] });
    assert.equal(r.status, 'fail');
    assert.deepEqual(r.knownRed.map((k) => k.test), ['known broken']);
    assert.deepEqual(r.failures.map((f) => [f.name, f.line]), [['other victim', 4]]);
    assert.equal(r.failures[0].hiddenBehind, undefined, 'no second match: an ordinary red, not a hidden-behind one');
  }
});

test('rop6-gate V2-GT: a leaf name shared by two describes names neither failure alone (duplicate-name fixture)', () => {
  // the verifier's injection, verbatim shape: { kind: 'unit', file, test: 'same name' }
  const leafOnly = [{ id: 'dup-leaf', kind: 'unit', file: 'tests/rop6-kr-dupname.test.js', test: 'same name', why: 'V2-GT injection mirror' }];
  const r = evaluateUnitFile({ path: 'tests/rop6-kr-dupname.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_DUPNAME }, entries: leafOnly });
  assert.equal(r.status, 'fail', 'the leaf alone matches neither describe block');
  assert.equal(r.knownRed.length, 0);
  assert.deepEqual(r.failures.map((f) => [f.name, f.line]), [['outer A > same name', 5], ['outer B > same name', 9]]);
  const stale = staleEntries(leafOnly, { matchedIds: new Set(), ranUnitFiles: new Set(['tests/rop6-kr-dupname.test.js']), ranCases: new Set() });
  assert.deepEqual(stale.map((s) => s.id), ['dup-leaf'], 'matched nothing while its suite ran: stale');
});

test('rop6-gate V2-GT: test is the full path - describe chain plus leaf name, matched exactly', () => {
  const p = parseTap(TAP_KR_DUPNAME);
  buildTree(p.tests);
  const [leafA, leafB] = p.tests.filter((t) => t.depth === 1);
  const entryA = [{ id: 'dup-a', kind: 'unit', file: 'tests/rop6-kr-dupname.test.js', test: 'outer A > same name', why: 'x' }];
  assert.equal(validateEntries({ entries: entryA }).length, 0);
  assert.equal(matchUnitFailure(entryA, { file: 'tests/rop6-kr-dupname.test.js', test: leafA }).id, 'dup-a');
  assert.equal(matchUnitFailure(entryA, { file: 'tests/rop6-kr-dupname.test.js', test: leafB }), null, 'another describe block');
  const r = evaluateUnitFile({ path: 'tests/rop6-kr-dupname.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_DUPNAME }, entries: entryA });
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.knownRed.map((k) => [k.test, k.line]), [['outer A > same name', 5]]);
  assert.deepEqual(r.failures.map((f) => [f.name, f.line]), [['outer B > same name', 9]]);
  // one entry per failure: both allowlisted by their own full path is green
  const both = [...entryA, { id: 'dup-b', kind: 'unit', file: 'tests/rop6-kr-dupname.test.js', test: 'outer B > same name', why: 'x' }];
  assert.equal(evaluateUnitFile({ path: 'tests/rop6-kr-dupname.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_DUPNAME }, entries: both }).status, 'known-red');
});

test('rop6-gate V2-GT: one entry consumes one failure - a second distinct match is red and names the entry and both tests', () => {
  const entry = [{ id: 'dup-entry', kind: 'unit', file: 'tests/rop6-kr-duptop.test.js', test: 'dup', why: 'x' }];
  const r = evaluateUnitFile({ path: 'tests/rop6-kr-duptop.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_KR_DUPTOP }, entries: entry });
  assert.equal(r.status, 'fail');
  assert.equal(r.knownRed.length, 1);
  assert.deepEqual([r.knownRed[0].test, r.knownRed[0].line], ['dup', 5]);
  assert.equal(r.failures.length, 1);
  assert.deepEqual([r.failures[0].name, r.failures[0].line], ['dup', 9]);
  assert.equal(r.failures[0].hiddenBehind, 'dup-entry');
  assert.equal(r.failures[0].hiddenBehindFirst, 'dup');
  assert.match(r.note, /1 failing test\(s\), 1 known-red/);
  assert.match(r.note, /"dup" also matches known-red dup-entry \(already consumed by "dup"\): new failure/);
});

test('rop6-gate V2-GT: one case entry consumes one case - a second case id behind it stays red', () => {
  const report = qaReport({ results: [
    { id: 'rop6-a', status: 'FAIL', elapsedMs: 2, layer: 'l', failure: 'boom in a' },
    { id: 'rop6-b', status: 'FAIL', elapsedMs: 3, layer: 'l', failure: 'boom in b' },
  ] });
  const { outDir } = laneFixture(report);
  const entries = [{ id: 'kr-ab', kind: 'case', lane: 'desktop', caseId: 'rop6-a', errorPattern: 'boom', why: 'w' }];
  const run = runOf(stdoutFor(outDir, report), { exitCode: 1 });
  // a matcher that cannot tell the two failures apart (the literal caseId normally can): the counting rule still holds
  const ev = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run, outDir, matchKnownRed: () => entries[0] });
  assert.equal(ev.status, 'fail', 'the second failure behind the same entry is a NEW red failure');
  assert.equal(ev.failures[0].knownRed, 'kr-ab');
  assert.equal(ev.failures[1].knownRed, undefined);
  assert.match(ev.notes.join(' '), /case rop6-b also matches known-red kr-ab \(already consumed by rop6-a\): new failure/);
  // carve-out: two rows of the SAME case id are the same failure, consumed once (like same-cause cancelled leaves)
  const dup = qaReport({ results: [
    { id: 'rop6-a', status: 'FAIL', elapsedMs: 2, layer: 'l', failure: 'boom once' },
    { id: 'rop6-a', status: 'FAIL', elapsedMs: 3, layer: 'l', failure: 'boom twice' },
  ] });
  const d = laneFixture(dup);
  const same = evaluateLane({ lane: { id: 'desktop' }, plan: { selected: [{ id: 'rop6-a' }, { id: 'rop6-a' }] }, run: runOf(stdoutFor(d.outDir, dup), { exitCode: 1 }), outDir: d.outDir, matchKnownRed: (id, text) => matchCaseFailure(entries, { lane: 'desktop', caseId: id, text }) });
  assert.equal(same.status, 'known-red');
  assert.deepEqual(same.failures.map((f) => f.knownRed), ['kr-ab', 'kr-ab']);
});

// ---------------------------------------------------------------------------
// unit.mjs
// ---------------------------------------------------------------------------

const RUN_OK = { exitCode: 0, signal: null, timedOut: false, stdout: TAP_PASS, stderr: '', durationMs: 1234 };

test('rop6-gate unit: a green file reports exact pass/total; skipped is noted, not hidden', () => {
  const r = evaluateUnitFile({ path: 'tests/a.test.js', run: RUN_OK });
  assert.equal(r.status, 'pass');
  assert.deepEqual([r.counts.pass, r.counts.tests, r.counts.fail], [2, 2, 0]);
  const skipped = TAP_PASS.replace('# skipped 0', '# skipped 1').replace('# pass 2', '# pass 1');
  const s = evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: skipped } });
  assert.equal(s.status, 'pass');
  assert.match(s.note, /1 skipped/);
  const allSkipped = TAP_PASS.replace('# skipped 0', '# skipped 2').replace('# pass 2', '# pass 0');
  const none = evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: allSkipped } });
  assert.equal(none.status, 'fail', 'every test skipped: nothing reached a verdict');
  assert.match(none.note, /no test passed: 2 skipped, 0 todo/);
});

test('rop6-gate unit: a real failure is red and names the test, the line and the error', () => {
  const r = evaluateUnitFile({ path: 'tests/game-registry.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_REGISTRY } });
  assert.equal(r.status, 'fail');
  assert.equal(r.failures.length, 1);
  assert.match(r.failures[0].name, /script geometry seam/);
  assert.equal(r.failures[0].line, 177);
  assert.equal(r.failures[0].error, 'Missing expected exception.');
});

test('rop6-gate unit: the allowlisted failure makes the file known-red, anything else in it stays red', () => {
  const entries = SYNTHETIC_REGISTRY_KNOWN_RED; // [K-REG] synthetic copy of the removed shipped entry (matching mechanics, not shipped content)
  const root = tmp();
  const ok = evaluateUnitFile({ path: 'tests/game-registry.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_REGISTRY }, entries, root });
  assert.equal(ok.status, 'known-red');
  assert.deepEqual(ok.knownRed.map((k) => [k.entry, k.line]), [['game-registry-line-177', 177]]);
  assert.equal(ok.failures.length, 0);
  assert.deepEqual([ok.counts.pass, ok.counts.tests, ok.counts.fail], [2, 3, 1]);
  const second = TAP_REGISTRY.replace('# Subtest: profile layout seam\nok 3 - profile layout seam', '# Subtest: profile layout seam\nnot ok 3 - profile layout seam')
    .replace('# pass 2', '# pass 1').replace('# fail 1', '# fail 2');
  const bad = evaluateUnitFile({ path: 'tests/game-registry.test.js', run: { ...RUN_OK, exitCode: 1, stdout: second }, entries, root });
  assert.equal(bad.status, 'fail');
  assert.equal(bad.failures.length, 1);
  assert.equal(bad.knownRed.length, 1);
});

test('rop6-gate unit: missing-input failures are known-red at test level and at file level, in a worktree without the input', () => {
  const entries = [
    { id: 'room-title-apk', kind: 'unit', file: 'tests/rop1-room-title.test.js', test: 'room title half-screen coordinates', errorPattern: APK_ENOENT, whenMissing: APK_GONE, why: 'w' },
    { id: 'font-apk', kind: 'unit', file: 'tests/rop-audit-fast-rop1-font.test.js', test: FONT_FILE_TEST, line: 1, errorPattern: APK_ENOENT, whenMissing: APK_GONE, why: 'w' },
  ];
  assert.deepEqual(validateEntries({ entries }), []);
  const root = tmp();
  const a = evaluateUnitFile({ path: 'tests/rop1-room-title.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_ENOENT_TEST }, entries, root });
  assert.equal(a.status, 'known-red');
  assert.deepEqual([a.counts.pass, a.counts.tests], [1, 2]);
  const b = evaluateUnitFile({ path: 'tests/rop-audit-fast-rop1-font.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_ENOENT_FILE }, entries, root });
  assert.equal(b.status, 'known-red');
  assert.equal(b.knownRed[0].entry, 'font-apk');
  // the shipped config: the same failures are red (master tracks the APK, so a tree without it is broken, not fresh)
  const shipped = loadKnownRed(join(CONFIG_DIR, 'known-red.json'));
  assert.equal(evaluateUnitFile({ path: 'tests/rop1-room-title.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_ENOENT_TEST }, entries: shipped, root }).status, 'fail');
  assert.equal(evaluateUnitFile({ path: 'tests/rop-audit-fast-rop1-font.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_ENOENT_FILE }, entries: shipped, root }).status, 'fail');
  writeFileSync(join(root, 'roomofprey1_64bit_v6.apk'), 'x');
  const c = evaluateUnitFile({ path: 'tests/rop1-room-title.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_ENOENT_TEST }, entries, root });
  assert.equal(c.status, 'fail', 'with the apk present the same failure is a real red');
});

// trimmed from the real TAP of tests/rop-audit-fast-rop1-slate-render.test.js in a worktree without the pack-1 APK:
// a describe() block whose before() hook hit ENOENT fails as a SUITE and every test in it is cancelled
const TAP_SUITE_HOOK_ENOENT = String.raw`TAP version 13
# Subtest: Pack1 slate original pixels and actual mounted renderer audit
    # Subtest: does not certify an unsealed run or whole-pack parity
    not ok 1 - does not certify an unsealed run or whole-pack parity
      ---
      duration_ms: 0
      type: 'test'
      location: 'D:\\wt\\tests\\rop-audit-fast-rop1-slate-render.test.js:49:3'
      failureType: 'cancelledByParent'
      error: 'test did not finish before its parent and was cancelled'
      code: 'ERR_TEST_FAILURE'
      ...
    # Subtest: requires fresh processes for the same source
    not ok 2 - requires fresh processes for the same source
      ---
      duration_ms: 0
      type: 'test'
      location: 'D:\\wt\\tests\\rop-audit-fast-rop1-slate-render.test.js:54:3'
      failureType: 'cancelledByParent'
      error: 'test did not finish before its parent and was cancelled'
      code: 'ERR_TEST_FAILURE'
      ...
    1..2
not ok 1 - Pack1 slate original pixels and actual mounted renderer audit
  ---
  duration_ms: 3.2533
  type: 'suite'
  location: 'D:\\wt\\tests\\rop-audit-fast-rop1-slate-render.test.js:48:1'
  failureType: 'hookFailed'
  error: "ENOENT: no such file or directory, open 'D:\\wt\\roomofprey1_64bit_v6.apk'"
  code: 'ENOENT'
  stack: |-
    Object.openSync (node:fs:556:18)
    readFileSync (node:fs:440:35)
    TestContext.<anonymous> (file:///D:/wt/tests/rop-audit-fast-rop1-slate-render.test.js:19:15)
  ...
1..1
# tests 2
# suites 1
# pass 0
# fail 0
# cancelled 2
# skipped 0
# todo 0
# duration_ms 7782.4377
`;

// trimmed from the real TAP of tests/rop1-wall-rng.test.js: a Python helper the test runs cannot open the APK
const TAP_PYTHON_ENOENT = String.raw`TAP version 13
# Subtest: independent original ARM CPU outputs and final ring state match
not ok 1 - independent original ARM CPU outputs and final ring state match
  ---
  duration_ms: 15878.4675
  type: 'test'
  location: 'D:\\wt\\tests\\rop1-wall-rng.test.js:26:1'
  failureType: 'testCodeFailure'
  error: |-
    Command failed: C:\Users\x\python.exe tools/rop-audit/rop1_wall_rng_cpu.py --quick --samples 128
    Traceback (most recent call last):
      File "D:\wt\tools\rop-audit\rop1_wall_rng_cpu.py", line 231, in <module>
    FileNotFoundError: [Errno 2] No such file or directory: 'D:\\wt\\roomofprey1_64bit_v6.apk'

  code: 'ERR_TEST_FAILURE'
  stack: |-
    genericNodeError (node:internal/errors:998:15)
    execFileSync (node:child_process:962:15)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 15990.1
`;

test('rop6-gate unit: a pack-1 suite that dies in a before() hook (every test cancelled) or in a Python helper is known-red by its CAUSE', () => {
  // the hook's failure is ONE failure: the entry names the suite whose hook threw (the cancelled tests' `cause`)
  const entries = [
    { id: 'slate-hook-apk', kind: 'unit', file: 'tests/rop-audit-fast-rop1-slate-render.test.js', test: 'Pack1 slate original pixels and actual mounted renderer audit', errorPattern: APK_ENOENT, whenMissing: APK_GONE, why: 'w' },
    { id: 'wall-rng-apk', kind: 'unit', file: 'tests/rop1-wall-rng.test.js', test: 'independent original ARM CPU outputs and final ring state match', errorPattern: 'FileNotFoundError: \\[Errno 2\\][^\\n]*roomofprey1_64bit_v6\\.apk', whenMissing: APK_GONE, why: 'w' },
  ];
  assert.deepEqual(validateEntries({ entries }), []);
  const root = tmp();
  const hook = evaluateUnitFile({ path: 'tests/rop-audit-fast-rop1-slate-render.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_SUITE_HOOK_ENOENT }, entries, root });
  assert.equal(hook.status, 'known-red');
  assert.deepEqual([hook.counts.tests, hook.counts.pass, hook.counts.fail, hook.counts.cancelled], [2, 0, 0, 2]);
  assert.equal(hook.knownRed.length, 2);
  assert.equal(hook.knownRed[0].cause, 'Pack1 slate original pixels and actual mounted renderer audit', 'the cancelled test is judged by the suite whose hook threw');
  assert.match(hook.note, /2 known-red failure\(s\), 2 cancelled under a known-red parent/);
  const py = evaluateUnitFile({ path: 'tests/rop1-wall-rng.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_PYTHON_ENOENT }, entries, root });
  assert.equal(py.status, 'known-red', 'Errno 2 on that exact file, reported by Python, is the same ENOENT');
  assert.equal(py.knownRed[0].entry, 'wall-rng-apk');
  assert.equal(hook.knownRed[0].entry, 'slate-hook-apk');
  // the same failures with the APK present are real reds; the cancelled tests name the cause
  writeFileSync(join(root, 'roomofprey1_64bit_v6.apk'), 'x');
  const present = evaluateUnitFile({ path: 'tests/rop-audit-fast-rop1-slate-render.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_SUITE_HOOK_ENOENT }, entries, root });
  assert.equal(present.status, 'fail');
  assert.equal(present.failures.length, 2);
  assert.equal(present.failures[0].cause, 'Pack1 slate original pixels and actual mounted renderer audit');
  assert.match(present.failures[0].error, /ENOENT/);
  assert.match(present.note, /a before\/after hook failed/, 'the hook hint also fires for a suite-level hook failure');
  // another file missing is not the pack-1 APK
  const other = TAP_PYTHON_ENOENT.replace('roomofprey1_64bit_v6.apk', 'something-else.bin');
  assert.equal(evaluateUnitFile({ path: 'tests/rop1-wall-rng.test.js', run: { ...RUN_OK, exitCode: 1, stdout: other }, entries, root: tmp() }).status, 'fail');
  // an extra failing test of its own in the same file stays red
  const mixed = TAP_SUITE_HOOK_ENOENT.replace('# fail 0', '# fail 1').replace('# tests 2', '# tests 3')
    .replace('1..1\n# tests', "# Subtest: extra\nnot ok 2 - extra\n  ---\n  duration_ms: 1\n  type: 'test'\n  failureType: 'testCodeFailure'\n  error: 'boom'\n  code: 'ERR_TEST_FAILURE'\n  ...\n1..2\n# tests");
  const red = evaluateUnitFile({ path: 'tests/rop-audit-fast-rop1-slate-render.test.js', run: { ...RUN_OK, exitCode: 1, stdout: mixed }, entries, root: tmp() });
  assert.equal(red.status, 'fail');
  assert.equal(red.failures.length, 1);
  assert.equal(red.failures[0].name, 'extra');
  assert.equal(red.knownRed.length, 2);
});

test('rop6-gate unit: timeout, spawn failure, missing summary, zero tests, silent nonzero exit and cancelled tests are never green', () => {
  const killed = evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, timedOut: true, exitCode: null, stdout: TAP_REGISTRY } });
  assert.equal(killed.status, 'timeout');
  assert.equal(killed.counts, null, 'what a dying runner printed is not a count: a killed file reports none');
  assert.match(killed.note, /killed by the \d+s watchdog/);
  assert.equal(evaluateUnitFile({ path: 'tests/a.test.js', run: { exitCode: null, error: 'spawn ENOENT' } }).status, 'error');
  const nosum = evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: 'TAP version 13\nok 1 - a\n', exitCode: 1, stderr: 'boom' } });
  assert.equal(nosum.status, 'error');
  assert.match(nosum.note, /no TAP summary/);
  const zero = TAP_PASS.replace('# tests 2', '# tests 0').replace('# pass 2', '# pass 0');
  assert.equal(evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: zero } }).status, 'fail');
  assert.match(evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: zero } }).note, /zero tests/);
  const silent = evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, exitCode: 1 } });
  assert.equal(silent.status, 'fail');
  assert.match(silent.note, /no failing test/);
  const cancelled = TAP_PASS.replace('# cancelled 0', '# cancelled 1');
  assert.equal(evaluateUnitFile({ path: 'tests/a.test.js', run: { ...RUN_OK, stdout: cancelled, exitCode: 1 } }).status, 'fail');
});

test('rop6-gate unit: the pool starts the named slow suites first, then the largest files; results keep the list order', () => {
  const suites = ['a', 'b', 'c', 'd'].map((n) => ({ path: `tests/${n}.test.js` }));
  const sizes = new Map([['tests/a.test.js', 10], ['tests/b.test.js', 500], ['tests/c.test.js', 500], ['tests/d.test.js', 50]]);
  assert.deepEqual(orderSuites(suites, sizes, []).map((o) => o.s.path), ['tests/b.test.js', 'tests/c.test.js', 'tests/d.test.js', 'tests/a.test.js'], 'size, ties in list order');
  const hinted = orderSuites(suites, sizes, ['tests/d.test.js', 'tests/a.test.js', 'tests/not-there.test.js']);
  assert.deepEqual(hinted.map((o) => o.s.path), ['tests/d.test.js', 'tests/a.test.js', 'tests/b.test.js', 'tests/c.test.js']);
  assert.deepEqual(hinted.map((o) => o.i), [3, 0, 1, 2], 'each entry remembers its list index');
});

test('rop6-gate unit: exclusive suites are taken out of the pool in their configured order; a failed hook is called out', () => {
  const order = ['a', 'b', 'c', 'd'].map((n, i) => ({ s: { path: `tests/${n}.test.js` }, i, size: 0 }));
  const { alone, pool } = splitExclusive(order, ['tests/c.test.js', 'tests/a.test.js', 'tests/not-there.test.js']);
  assert.deepEqual(alone.map((o) => o.s.path), ['tests/c.test.js', 'tests/a.test.js']);
  assert.deepEqual(pool.map((o) => o.s.path), ['tests/b.test.js', 'tests/d.test.js']);
  assert.equal(order.length, 4, 'the input is not mutated');
  assert.deepEqual(splitExclusive(order, []).alone, []);
  // every test of a file whose before() hook overran fails with failureType hookFailed
  const hookTap = String.raw`TAP version 13
# Subtest: first
not ok 1 - first
  ---
  duration_ms: 599873.3
  type: 'test'
  location: 'D:\\wt\\tests\\rop6-build.test.js:140:1'
  failureType: 'hookFailed'
  error: 'failed running before hook'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: second
not ok 2 - second
  ---
  duration_ms: 2.1
  type: 'test'
  failureType: 'hookFailed'
  error: 'failed running before hook'
  code: 'ERR_TEST_FAILURE'
  ...
1..2
# tests 2
# suites 0
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 661628.8
`;
  const r = evaluateUnitFile({ path: 'tests/rop6-build.test.js', run: { ...RUN_OK, exitCode: 1, stdout: hookTap } });
  assert.equal(r.status, 'fail');
  assert.match(r.note, /2 failing test\(s\) - a before\/after hook failed .* re-run the suite alone with --only/);
  const plain = evaluateUnitFile({ path: 'tests/game-registry.test.js', run: { ...RUN_OK, exitCode: 1, stdout: TAP_REGISTRY } });
  assert.doesNotMatch(plain.note, /hook/);
});

test('rop6-gate unit: totals add tests, pass, fail and known-red over the files', () => {
  const t = unitTotals([
    { status: 'pass', counts: { tests: 10, pass: 10, fail: 0, cancelled: 0, skipped: 0, todo: 0 }, knownRed: [] },
    { status: 'known-red', counts: { tests: 11, pass: 10, fail: 1, cancelled: 0, skipped: 0, todo: 0 }, knownRed: [{ entry: 'x' }] },
    { status: 'fail', counts: { tests: 5, pass: 3, fail: 2, cancelled: 0, skipped: 1, todo: 0 }, knownRed: [] },
    { status: 'missing', counts: null, knownRed: [] },
  ]);
  assert.deepEqual(t, { files: 4, tests: 26, pass: 23, fail: 3, cancelled: 0, skipped: 1, todo: 0, knownRed: 1, green: 2 });
});

// ---------------------------------------------------------------------------
// hygiene.mjs: byte checks
// ---------------------------------------------------------------------------

test('rop6-gate hygiene: U+FFFD is counted by bytes and reported per line, with the character spelled out', () => {
  const buf = Buffer.concat([
    Buffer.from('clean line\n'),
    Buffer.from('a'), FFFD, Buffer.from('b'), FFFD, Buffer.from('\r\n'),
    Buffer.from('third\n'),
    Buffer.from('x'), FFFD, Buffer.from('\n'),
  ]);
  const hits = scanFffd(buf);
  assert.deepEqual(hits.map((h) => [h.line, h.count, h.col]), [[2, 2, 2], [4, 1, 2]]);
  assert.equal(hits[0].text, 'a<U+FFFD>b<U+FFFD>');
  assert.equal(hits.some((h) => h.text.includes(String.fromCodePoint(0xfffd))), false, 'the report holds no literal replacement character');
  assert.deepEqual(scanFffd(Buffer.from('\uC548\uB155 - valid Korean text\n')), []);
});

test('rop6-gate hygiene: the U+FFFD allowlist matches by file plus snippet or line, and refuses a literal in itself', () => {
  const allow = {
    fffd: [
      { file: 'tests/a.test.js', contains: 'decode(body).includes(', reason: 'r' },
      { file: 'tests/b.test.js', lines: [7], reason: 'r' },
    ],
    cr: [{ file: 'x.json', reason: 'r' }],
  };
  assert.ok(fffdAllowedBy(allow, 'tests/a.test.js', { line: 3, text: 'if (x.decode(body).includes(<U+FFFD>))' }));
  assert.equal(fffdAllowedBy(allow, 'tests/a.test.js', { line: 3, text: 'const y = <U+FFFD>' }), null, 'same file, other line');
  assert.ok(fffdAllowedBy(allow, 'tests/b.test.js', { line: 7, text: 'z' }));
  assert.equal(fffdAllowedBy(allow, 'tests/b.test.js', { line: 8, text: 'z' }), null);
  assert.equal(fffdAllowedBy(allow, 'tests/c-foo.test.js', { line: 1, text: 'z' }), null, 'a file no entry names');
  assert.ok(crAllowedBy(allow, 'x.json'));
  assert.equal(crAllowedBy(allow, 'y.json'), null);
  assert.deepEqual(validateAllowlist(allow), []);
  // a whole-file pattern was accepted here at 3d717dbb; it is refused now (V-GT: an entry exempts ONE thing)
  assert.match(validateAllowlist({ fffd: [{ filePattern: '^tests/c-', reason: 'r' }], cr: [] }).join(' | '), /needs the literal file.*needs the line it allows/);
  assert.match(validateAllowlist({ fffd: [{ file: 'f', contains: `a${String.fromCodePoint(0xfffd)}`, reason: 'r' }], cr: [] })[0], /literal U\+FFFD/);
  assert.match(validateAllowlist({ fffd: [{ file: 'f' }], cr: [] })[0], /reason/);
});

test('rop6-gate hygiene: the shipped allowlist is well formed, every entry names its file, a line snippet and a reason', () => {
  const allow = JSON.parse(readFileSync(join(CONFIG_DIR, 'hygiene-allowlist.json'), 'utf8'));
  assert.deepEqual(validateAllowlist(allow), []);
  assert.ok(allow.fffd.length >= 1);
  for (const e of allow.fffd) {
    assert.equal(typeof e.file, 'string');
    assert.ok(e.contains && e.contains.length >= 8, `${e.file}: an entry allows one kind of line, not the whole file`);
    assert.ok(e.reason.length >= 10);
  }
  // a file that still holds deliberate literals stays covered: a stale entry is reported by the hygiene stage, never turned into a red here
  for (const e of allow.fffd.filter((x) => existsSync(join(ROOT, x.file)))) {
    const hits = scanFffd(readFileSync(join(ROOT, e.file)));
    for (const h of hits) assert.ok(fffdAllowedBy(allow, e.file, h), `${e.file}:${h.line} holds a U+FFFD that no allowlist entry covers`);
  }
});

test('rop6-gate hygiene: an allowlist entry names its literal file, and a U+FFFD entry its line - a catch-all is refused like a known-red one (V-GT recommendation)', () => {
  const v = (fffd, cr = []) => validateAllowlist({ fffd, cr }).join(' | ');
  const snippet = 'decode(body).includes(';
  // V-GT: { filePattern: '.' } exempted every file from the U+FFFD and CR checks
  assert.match(v([{ filePattern: '.', contains: snippet, reason: 'r' }]), /fffd\[0\]: needs the literal file/);
  assert.match(v([], [{ filePattern: '.', reason: 'r' }]), /cr\[0\]: needs the literal file/);
  assert.match(v([{ file: 'tests/a.test.js', filePattern: '.', contains: snippet, reason: 'r' }]), /filePattern "\." matches the unrelated probe/);
  // V-GT: a file-only U+FFFD entry exempted every new U+FFFD of that file
  assert.match(v([{ file: 'tests/a.test.js', reason: 'r' }]), /fffd\[0\]: needs the line it allows \(contains or lines\)/);
  // a snippet that every line holds is a catch-all inside the file
  for (const c of ['e', ' ', '(', 'x']) assert.match(v([{ file: 'tests/a.test.js', contains: c, reason: 'r' }]), /contains .* is found in the unrelated probe/, c);
  assert.match(v([{ file: 'tests/a.test.js', contains: '', reason: 'r' }]), /contains must be a non-empty string/);
  assert.match(v([{ file: 'tests/a.test.js', lines: [], reason: 'r' }]), /lines must be a non-empty array of positive integers/);
  assert.match(v([{ file: 'tests/a.test.js', lines: [0], reason: 'r' }]), /lines must be a non-empty array of positive integers/);
  // narrow entries pass
  assert.equal(v([{ file: 'tests/a.test.js', contains: snippet, reason: 'r' }, { file: 'tests/b.test.js', lines: [7], reason: 'r' }], [{ file: 'x.json', reason: 'r' }]), '');
  // and the loader refuses the file (the CLI turns this into exit 2)
  const dir = tmp();
  writeFileSync(join(dir, 'hygiene-allowlist.json'), JSON.stringify({ fffd: [], cr: [{ filePattern: '.', reason: 'V-GT injection' }] }));
  assert.throws(() => loadHygieneAllowlist(join(dir, 'hygiene-allowlist.json')), /cr\[0\]: needs the literal file/);
});

test('rop6-gate hygiene: strict UTF-8 - Korean passes; truncated, overlong, surrogate, stray continuation and CP949 bytes are located', () => {
  assert.equal(firstInvalidUtf8(Buffer.from('\uD68C\uC0C9\uB3C4\uC2DC 2 \u2014 ok \u{1F600}', 'utf8')), -1);
  assert.equal(firstInvalidUtf8(Buffer.from([0x41, 0xea, 0xb0])), 1, 'truncated 3-byte sequence');
  assert.equal(firstInvalidUtf8(Buffer.from([0x41, 0xc0, 0x80])), 1, 'overlong NUL');
  assert.equal(firstInvalidUtf8(Buffer.from([0xed, 0xa0, 0x80])), 0, 'surrogate half');
  assert.equal(firstInvalidUtf8(Buffer.from([0x61, 0x62, 0x80])), 2, 'stray continuation byte');
  assert.equal(firstInvalidUtf8(Buffer.from([0xc8, 0xb8, 0xbb, 0xf6])), 2, 'CP949 bytes of a Korean word');
  assert.equal(lineOfOffset(Buffer.from('a\nb\nc'), 4), 3);
});

test('rop6-gate hygiene: CR bytes are counted with their first line numbers; binary files are not text', () => {
  assert.deepEqual(countCr(Buffer.from('a\nb\n')), { count: 0, lines: [] });
  assert.deepEqual(countCr(Buffer.from('a\r\nb\r\nc\n')), { count: 2, lines: [1, 2] });
  assert.equal(isProbablyText('src/a.js', Buffer.from('x')), true);
  assert.equal(isProbablyText('x.png', Buffer.from('x')), false);
  assert.equal(isProbablyText('x.dat', Buffer.from([0x41, 0x00, 0x42])), false);
  assert.equal(excludedBy(['docs/**', 'tests/rop-audit-rop1-*'], 'docs/a/b.html'), true);
  assert.equal(excludedBy(['docs/**', 'tests/rop-audit-rop1-*'], 'tests/rop-audit-rop1-x.test.js'), true);
  assert.equal(excludedBy(['docs/**'], 'src/docs.js'), false);
});

test('rop6-gate hygiene: a text-named file is always text - a NUL byte or a UTF-16 byte order mark cannot make it skip the checks', () => {
  for (const p of ['src/a.js', 'scripts/x.mjs', 'docs/NOTES.MD', 'public/manifest.webmanifest', 'sub/.gitattributes', '.gitignore']) {
    assert.equal(isTextByName(p), true, p);
  }
  for (const p of ['x.png', 'x.dat', 'bin/tool', 'a.js.map.gz']) assert.equal(isTextByName(p), false, p);
  const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("import './x.js';\n", 'utf16le')]);
  assert.equal(isProbablyText('src/a.js', u16), true, 'a module saved as UTF-16 is still scanned (and then fails UTF-8)');
  assert.equal(isProbablyText('notes.md', Buffer.from('plain\n', 'utf16le')), true, 'no byte order mark: the NUL bytes do not make it binary either');
  assert.equal(isProbablyText('x.dat', u16), false, 'an unknown name holding NUL stays binary');
  assert.equal(utf16Bom(u16), 'UTF-16LE');
  assert.equal(utf16Bom(Buffer.from([0xfe, 0xff, 0x00, 0x41])), 'UTF-16BE');
  assert.equal(utf16Bom(Buffer.from('ab')), null);
  assert.equal(utf16Bom(Buffer.from([0xff])), null);
});

// ---------------------------------------------------------------------------
// hygiene.mjs: module references
// ---------------------------------------------------------------------------

const acorn = await loadAcorn();

test('rop6-gate hygiene: import scan finds static, export-from, dynamic, require and URL references - not strings or comments', () => {
  assert.ok(acorn, 'acorn is installed next to eslint');
  const src = [
    "import a from './a.js';",
    "import { b } from '../b.mjs?t=1';",
    "import 'node:fs';",
    "export * from './c.js';",
    "export { d } from './d.js';",
    "export const e = 1;",
    "const x = await import('./e.js');",
    'const y = await import(`./f.js`);',
    'const z = await import(`./g-${x}.js`);',
    'const w = await import(name);',
    "const r = require('./h.cjs');",
    "const u = new URL('../i.json', import.meta.url);",
    "const s = \"import q from './not-an-import.js'\";",
    "// import r from './commented.js'",
    'const t = `import s from "./template.js"`;',
  ].join('\n');
  const scan = scanModuleRefs(src, acorn);
  assert.deepEqual(scan.refs.map((r) => [r.kind, r.spec, r.line]), [
    ['import', './a.js', 1], ['import', '../b.mjs?t=1', 2], ['import', 'node:fs', 3], ['export', './c.js', 4], ['export', './d.js', 5],
    ['dynamic', './e.js', 7], ['dynamic', './f.js', 8], ['require', './h.cjs', 11], ['url', '../i.json', 12],
  ]);
  assert.equal(scan.dynamicNonLiteral, 2);
  assert.match(scanModuleRefs('import from from', acorn).error, /Unexpected|expected/i);
});

test('rop6-gate hygiene: relative specifiers resolve against the importer; .analysis is recognised as a path segment', () => {
  assert.equal(resolveRef(join('/r', 'src', 'a.js'), 'node:fs'), null);
  assert.equal(resolveRef(join('/r', 'src', 'a.js'), 'acorn'), null);
  assert.equal(resolveRef(join('/r', 'src', 'a.js'), '/abs.js'), null);
  assert.equal(resolveRef(join('/r', 'src', 'a.js'), '../lib/x.js?t=3#h'), resolve('/r', 'lib', 'x.js'));
  assert.equal(mentionsAnalysis('../../.analysis/rop6/x.json'), true);
  assert.equal(mentionsAnalysis('..\\.analysis\\x'), true);
  assert.equal(mentionsAnalysis('./my.analysis.js'), false);
  assert.equal(mentionsAnalysis('./analysis/x.js'), false);
});

test('rop6-gate hygiene: import check - missing file, untracked target, gitignored target and .analysis in src', () => {
  const root = tmp();
  put(root, 'src/a.js', '// a');
  put(root, 'src/b.js', '// b');
  put(root, 'src/ignored.js', '// ignored');
  put(root, '.analysis/x.json', '{}');
  put(root, 'tests/t.test.js', '// t');
  const tracked = new Set(['src/a.js', 'src/gone.js']);
  const untracked = new Set(['src/b.js']);
  const refs = [
    { kind: 'import', spec: './a.js', line: 1 },
    { kind: 'import', spec: './gone.js', line: 2 },
    { kind: 'import', spec: './nope.js', line: 3 },
    { kind: 'import', spec: './b.js', line: 4 },
    { kind: 'import', spec: './ignored.js', line: 5 },
    { kind: 'dynamic', spec: '../.analysis/x.json', line: 6 },
    { kind: 'import', spec: 'node:fs', line: 7 },
    { kind: 'url', spec: './not-checked.bin', line: 8 },
  ];
  const f = checkModuleRefs({ root, file: 'src/a.js', refs, tracked, untracked });
  const by = (line) => f.filter((x) => x.line === line);
  assert.equal(by(1).length, 0, 'tracked and present');
  assert.match(by(2)[0].message, /tracked but missing from the worktree/);
  assert.equal(by(2)[0].severity, 'error');
  assert.match(by(3)[0].message, /does not resolve/);
  assert.equal(by(4)[0].untrackedTarget, 'src/b.js');
  assert.equal(by(4)[0].severity, 'warn');
  assert.equal(by(5)[0].severity, 'error', 'a gitignored target from src is an error');
  assert.equal(by(6).filter((x) => x.check === 'analysis').length, 1);
  assert.equal(by(7).length + by(8).length, 0);
  const fromTests = checkModuleRefs({ root, file: 'tests/t.test.js', refs: [{ kind: 'import', spec: '../src/ignored.js', line: 1 }, { kind: 'import', spec: '../.analysis/x.json', line: 2 }], tracked, untracked });
  assert.deepEqual(fromTests.map((x) => [x.severity, x.check]), [['warn', 'imports'], ['warn', 'imports']], 'outside src an ignored target only warns and .analysis is allowed');
});

test('rop6-gate hygiene: an import that differs from the tracked name only in letter case is red (Windows resolves it, the Linux host does not)', () => {
  const root = tmp();
  put(root, 'src/Real.js', '// r');
  put(root, 'src/a.js', '// a');
  const tracked = new Set(['src/Real.js', 'src/a.js']);
  const caseMap = new Map([['src/real.js', 'src/Real.js'], ['src/a.js', 'src/a.js']]);
  const f = checkModuleRefs({ root, file: 'src/a.js', refs: [{ kind: 'import', spec: './real.js', line: 1 }, { kind: 'import', spec: './Real.js', line: 2 }], tracked, untracked: new Set(), caseMap });
  assert.equal(f.filter((x) => x.line === 2).length, 0, 'the exact name is fine');
  const wrong = f.filter((x) => x.line === 1);
  assert.equal(wrong.length, 1);
  assert.equal(wrong[0].severity, 'error');
  assert.match(wrong[0].message, /differs only in letter case from src\/Real\.js|does not resolve/, 'on a case-sensitive filesystem the file is simply not found');
});

test('rop6-gate hygiene: an unchanged file that imports a DELETED file is red; only files naming it are parsed; letter case and queries do not hide it', () => {
  const root = tmp();
  put(root, 'src/keep.js', '// keep');
  put(root, 'lib/back.mjs', '// deleted from git but still on disk');
  const deleted = ['src/Gone.js', 'lib/old.mjs', 'lib/back.mjs'];
  const candidates = [
    { path: 'src/a.js', source: "import k from './keep.js';\nimport { g } from './Gone.js';\n" },
    { path: 'src/b.js', source: "export * from './gone.js?v=2';\n" },
    { path: 'tests/t.test.js', source: "const m = await import('../lib/old.mjs');\n" },
    { path: 'src/c.js', source: '// Gone.js is only mentioned in a comment\nexport const c = 1;\n' },
    { path: 'src/d.js', source: "import x from './other/Gone.js';\n" },
    { path: 'src/e.js', source: 'const Gone.js = ;\n' },
    { path: 'src/f.js', source: "import k from './keep.js';\n" },
    { path: 'src/g.js', source: "import b from '../lib/back.mjs';\n" },
    { path: 'src/h.js', source: "const u = new URL('./Gone.js', import.meta.url);\n" },
  ];
  const r = importersOfDeleted({ root, deleted, candidates, acornMod: acorn });
  assert.deepEqual(r.findings.map((f) => [f.file, f.line, f.deletedTarget, f.severity, f.check]), [
    ['src/a.js', 2, 'src/Gone.js', 'error', 'imports'],
    ['src/b.js', 1, 'src/Gone.js', 'error', 'imports'],
    ['tests/t.test.js', 1, 'lib/old.mjs', 'error', 'imports'],
  ], 'another directory with the same basename, a file still on disk and a URL reference are not dead imports of the deleted file');
  assert.match(r.findings[0].message, /points at src\/Gone\.js, which this change deletes \(the importer itself is unchanged\)/);
  assert.equal(r.scanned, 8, 'src/f.js never names a deleted file, so it is not parsed');
  assert.equal(r.unparsed, 1);
  const withUntracked = importersOfDeleted({ root, deleted, candidates, acornMod: acorn, untracked: new Set(['lib/back.mjs']) });
  const warn = withUntracked.findings.filter((f) => f.severity === 'warn');
  assert.deepEqual(warn.map((f) => [f.file, f.untrackedTarget]), [['src/g.js', 'lib/back.mjs']], 'deleted from git, still on disk untracked: absent in a clean checkout');
  assert.match(warn[0].message, /resolves only to an untracked copy of lib\/back\.mjs/);
  assert.deepEqual(importersOfDeleted({ root, deleted: [], candidates, acornMod: acorn }), { scanned: 0, unparsed: 0, findings: [] });
  // a lane module imports src modules root-absolute inside page.evaluate: deleting one breaks it too
  const lane = importersOfDeleted({
    root, deleted: ['src/Gone.js'], acornMod: acorn,
    candidates: [{ path: 'tests/headless/rop6-x-cases.mjs', source: "export const c = { run: async (p) => p.evaluate(async () => (await import('/src/Gone.js')).g) };\n" }],
  });
  assert.deepEqual(lane.findings.map((f) => [f.file, f.deletedTarget, f.severity]), [['tests/headless/rop6-x-cases.mjs', 'src/Gone.js', 'error']]);
});

test('rop6-gate hygiene: root-absolute module paths resolve the way the page loads them (/src/ -> src/, /__qa/ -> tests/headless/); a missing one is red', () => {
  const root = tmp();
  put(root, 'src/packs/rop6/core/vm.js', '// vm');
  put(root, 'tests/headless/fixture.mjs', '// fixture');
  put(root, 'tests/headless/rop6-x-cases.mjs', '// lane');
  assert.equal(resolveRootRef(root, '/src/packs/rop6/core/vm.js'), resolve(root, 'src', 'packs', 'rop6', 'core', 'vm.js'));
  assert.equal(resolveRootRef(root, '/src/packs/rop6/core/vm.js?v=2#x'), resolve(root, 'src', 'packs', 'rop6', 'core', 'vm.js'));
  assert.equal(resolveRootRef(root, '/src/a.mjs'), resolve(root, 'src', 'a.mjs'));
  assert.equal(resolveRootRef(root, '/__qa/fixture.mjs'), resolve(root, 'tests', 'headless', 'fixture.mjs'));
  assert.equal(resolveRootRef(root, '/__qa/my%20file.mjs'), resolve(root, 'tests', 'headless', 'my file.mjs'));
  for (const s of ['/assets6/manifest.json', '/src/data.json', '//cdn.example/x.js', './src/a.js', 'acorn', '/']) {
    assert.equal(resolveRootRef(root, s), null, `${s} is not a module path the page serves`);
  }
  assert.equal(resolveModuleRef(root, join(root, 'src', 'a.js'), './packs/rop6/core/vm.js'), resolve(root, 'src', 'packs', 'rop6', 'core', 'vm.js'), 'relative first');
  const tracked = new Set(['src/packs/rop6/core/vm.js', 'tests/headless/fixture.mjs', 'tests/headless/rop6-x-cases.mjs']);
  const refs = [
    { kind: 'dynamic', spec: '/src/packs/rop6/core/vm.js', line: 1 },
    { kind: 'dynamic', spec: '/src/game/rop6/gone.js', line: 2 },
    { kind: 'dynamic', spec: '/__qa/fixture.mjs', line: 3 },
    { kind: 'dynamic', spec: '/__qa/missing.mjs', line: 4 },
    { kind: 'dynamic', spec: '/assets6/manifest.json', line: 5 },
    { kind: 'dynamic', spec: '/src/packs/rop6/core/VM.js', line: 6 },
  ];
  const caseMap = new Map([...tracked].map((p) => [p.toLowerCase(), p]));
  const f = checkModuleRefs({ root, file: 'tests/headless/rop6-x-cases.mjs', refs, tracked, untracked: new Set(), caseMap });
  const by = (line) => f.filter((x) => x.line === line);
  assert.equal(by(1).length + by(3).length + by(5).length, 0, 'present modules and non-module paths pass');
  assert.match(by(2)[0].message, /dynamic '\/src\/game\/rop6\/gone\.js' does not resolve to a file \(src\/game\/rop6\/gone\.js\)/);
  assert.equal(by(2)[0].severity, 'error');
  assert.match(by(4)[0].message, /does not resolve to a file \(tests\/headless\/missing\.mjs\)/);
  assert.equal(by(6)[0].severity, 'error');
  assert.match(by(6)[0].message, /differs only in letter case|does not resolve/, 'the server on a case-sensitive host would 404 it');
});

// ---------------------------------------------------------------------------
// hygiene.mjs: git
// ---------------------------------------------------------------------------

const GIT_OK = spawnSync('git', ['--version'], { encoding: 'utf8', windowsHide: true }).status === 0;

test('rop6-gate hygiene: base is the merge-base with master, else the parent, else the empty tree; --base must be a commit', { skip: !GIT_OK }, () => {
  const root = tmp();
  gitRepo(root);
  put(root, 'a.txt', 'one\n');
  const first = commitAll(root, 'first');
  const onMaster = resolveBase(root, null);
  assert.deepEqual({ ref: onMaster.ref, sha: onMaster.sha }, { ref: 'master', sha: first }, 'HEAD is master: merge-base is HEAD');
  git(root, 'checkout', '-q', '-b', 'feature');
  put(root, 'b.txt', 'two\n');
  const second = commitAll(root, 'second');
  const onFeature = resolveBase(root, null);
  assert.equal(onFeature.sha, first, 'merge-base of the feature branch with master');
  assert.equal(onFeature.how, 'merge-base with master');
  assert.equal(resolveBase(root, 'HEAD~1').sha, first);
  assert.equal(resolveBase(root, second).how, '--base');
  assert.throws(() => resolveBase(root, 'no-such-ref'), /not a commit/);
  git(root, 'branch', '-q', '-m', 'master', 'trunk');
  const noMaster = resolveBase(root, null);
  assert.equal(noMaster.how, 'parent commit (no master ref)');
  assert.equal(noMaster.sha, first);
  const solo = tmp();
  gitRepo(solo);
  put(solo, 'a.txt', 'x\n');
  commitAll(solo, 'root', { sha: false });
  git(solo, 'branch', '-q', '-m', 'master', 'trunk');
  assert.equal(resolveBase(solo, null).sha, EMPTY_TREE);
});

test('rop6-gate hygiene: changed files are commits since the base, working-tree edits and untracked files - not deletions or ignored files', { skip: !GIT_OK }, () => {
  const root = tmp();
  gitRepo(root);
  put(root, '.gitignore', 'ignored.txt\n');
  put(root, 'keep.txt', 'k\n');
  put(root, 'edit.txt', 'e\n');
  put(root, 'gone.txt', 'g\n');
  put(root, '\uD55C\uAE00.md', 'korean name\n');
  const base = commitAll(root, 'base');
  put(root, 'committed.txt', 'c\n');
  commitAll(root, 'later', { sha: false });
  put(root, 'edit.txt', 'e2\n');
  rmSync(join(root, 'gone.txt'));
  put(root, 'fresh.txt', 'f\n');
  put(root, 'ignored.txt', 'i\n');
  put(root, '\uD55C\uAE00.md', 'korean name changed\n');
  const files = changedFiles(root, base);
  assert.deepEqual(files.map((f) => [f.path, f.untracked]), [
    ['committed.txt', false], ['edit.txt', false], ['fresh.txt', true], ['\uD55C\uAE00.md', false],
  ]);
  assert.deepEqual(changedFiles(root, git(root, 'rev-parse', 'HEAD')).map((f) => f.path), ['edit.txt', 'fresh.txt', '\uD55C\uAE00.md']);
});

test('rop6-gate hygiene: the stage reports U+FFFD, CR, invalid UTF-8 and honours the allowlist, -text exemption and --exclude', { skip: !GIT_OK }, async () => {
  const root = tmp();
  gitRepo(root);
  put(root, '.gitattributes', 'sealed/** -text\n');
  put(root, 'seed.txt', 'seed\n');
  commitAll(root, 'base', { sha: false });
  writeFileSync(join(root, 'bad-fffd.md'), Buffer.concat([Buffer.from('hello '), FFFD, Buffer.from(' world\n')]));
  writeFileSync(join(root, 'ok-fffd.md'), Buffer.concat([Buffer.from('keep '), FFFD, Buffer.from(' marker\n')]));
  writeFileSync(join(root, 'crlf.md'), 'a\r\nb\r\n');
  mkdirSync(join(root, 'sealed'));
  writeFileSync(join(root, 'sealed', 'receipt.json'), '{"a":1}\r\n');
  writeFileSync(join(root, 'cp949.txt'), Buffer.from([0xc8, 0xb8, 0xbb, 0xf6, 0x0a]));
  writeFileSync(join(root, 'skipme.md'), Buffer.concat([Buffer.from('x'), FFFD, Buffer.from('\n')]));
  writeFileSync(join(root, 'image.png'), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00]), FFFD]));
  const allow = {
    fffd: [{ file: 'ok-fffd.md', contains: 'keep', reason: 'test literal' }, { file: 'never-scanned.md', reason: 'stale' }, { file: 'seed.txt', contains: 'nothing', reason: 'scanned but unused' }],
    cr: [],
  };
  const r = await runHygiene({ root, allow, exclude: ['skipme.md'] });
  assert.equal(r.status, 'fail');
  assert.equal(r.base.how, 'merge-base with master');
  assert.deepEqual(r.changed, ['bad-fffd.md', 'cp949.txt', 'crlf.md', 'image.png', 'ok-fffd.md', 'sealed/receipt.json']);
  const errs = r.findings.filter((f) => f.severity === 'error').map((f) => `${f.check}:${f.file}`).sort();
  assert.deepEqual(errs, ['cr:crlf.md', 'fffd:bad-fffd.md', 'utf8:cp949.txt']);
  assert.equal(r.checks.fffd.hits, 2);
  assert.equal(r.checks.fffd.allowed, 1);
  assert.equal(r.checks.cr.withCr, 2);
  assert.equal(r.checks.cr.exempt, 1, 'sealed/** is -text');
  assert.equal(r.checks.eslint.files, 0, 'no js files changed: eslint is not started');
  assert.equal(r.checks.imports.status, 'pass');
  assert.deepEqual(r.staleAllowlist.map((s) => s.file), []);
  assert.ok(r.findings.find((f) => f.check === 'fffd').message.includes('<U+FFFD>'));
  const clean = await runHygiene({ root, allow, exclude: ['bad-fffd.md', 'cp949.txt', 'crlf.md', 'skipme.md'] });
  assert.equal(clean.status, 'pass');
  assert.deepEqual(clean.staleAllowlist.map((s) => s.file), []);
  const empty = tmp();
  gitRepo(empty);
  put(empty, 'a.txt', 'a\n');
  commitAll(empty, 'only', { sha: false });
  const none = await runHygiene({ root: empty, allow });
  assert.equal(none.status, 'pass');
  assert.equal(none.changedCount, 0);
  assert.match(none.note, /nothing to check/);
  const stale = await runHygiene({ root, allow: { fffd: [{ file: 'seed.txt', contains: 'nothing', reason: 'r' }], cr: [] }, all: true, exclude: ['bad-fffd.md', 'ok-fffd.md', 'cp949.txt', 'crlf.md', 'skipme.md', 'sealed/**'] });
  assert.deepEqual(stale.staleAllowlist.map((s) => s.file), ['seed.txt'], 'a scanned file whose allowlist entry matched nothing is reported stale');
});

test('rop6-gate hygiene: a deletion breaks its unchanged importers, a UTF-16 file is red instead of skipped, and a -text exemption the change grants itself is shown', { skip: !GIT_OK }, async () => {
  const root = tmp();
  gitRepo(root);
  put(root, 'tools/a.mjs', "import { b } from './b.mjs';\nexport const a = b;\n");
  put(root, 'tools/b.mjs', 'export const b = 1;\n');
  put(root, 'tools/c.mjs', 'export const c = 1;\n');
  commitAll(root, 'base', { sha: false });
  git(root, 'checkout', '-q', '-b', 'work');
  const allow = { fffd: [], cr: [] };

  // a change that only deletes: nothing "changed" to read, and still red
  rmSync(join(root, 'tools', 'b.mjs'));
  assert.deepEqual(deletedFiles(root, git(root, 'rev-parse', 'master')), ['tools/b.mjs']);
  const del = await runHygiene({ root, allow });
  assert.equal(del.status, 'fail');
  assert.equal(del.changedCount, 0);
  assert.deepEqual(del.deleted, ['tools/b.mjs']);
  assert.match(del.note, /only deletions vs base \(1\)/);
  assert.deepEqual(del.findings.filter((f) => f.severity === 'error').map((f) => [f.check, f.file, f.line, f.deletedTarget]), [['imports', 'tools/a.mjs', 1, 'tools/b.mjs']]);
  assert.equal(del.checks.imports.importersScanned, 1, 'tools/c.mjs does not name b.mjs and is not parsed');
  const rows = tableRows({ stages: [del] });
  assert.ok(!rows.some((r) => r.item === 'changed files'), 'a deletion-only change is not the "nothing to check" row');
  const importsRow = rows.find((r) => r.item === 'imports');
  assert.equal(importsRow.result, 'fail');
  assert.match(importsRow.note, /importers of 1 deleted file\(s\): 1 checked/);
  assert.match(rows.find((r) => r.item === 'scope').note, /1 deleted/);
  commitAll(root, 'delete b', { sha: false });
  const committed = await runHygiene({ root, allow });
  assert.deepEqual(committed.findings.filter((f) => f.severity === 'error').map((f) => f.file), ['tools/a.mjs'], 'the committed deletion is found the same way');

  // bring the import back to life; add UTF-16 files, a CRLF file made -text by this change, a nested repository
  put(root, 'tools/b.mjs', 'export const b = 1;\n');
  writeFileSync(join(root, 'tools', 'u16.mjs'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("import './missing.mjs';\r\n", 'utf16le')]));
  writeFileSync(join(root, 'notes.md'), Buffer.from('plain words\n', 'utf16le'));
  put(root, '.gitattributes', 'sealed.txt -text\n');
  writeFileSync(join(root, 'sealed.txt'), 'x\r\n');
  mkdirSync(join(root, 'nested'));
  git(join(root, 'nested'), 'init', '-q');
  put(root, 'nested/f.txt', 'x\n');
  const u = await runHygiene({ root, allow });
  assert.equal(u.status, 'fail');
  const errs = u.findings.filter((f) => f.severity === 'error').map((f) => `${f.check}:${f.file}`).sort();
  assert.deepEqual(errs, ['cr:tools/u16.mjs', 'utf8:notes.md', 'utf8:tools/u16.mjs']);
  assert.match(u.findings.find((f) => f.file === 'tools/u16.mjs' && f.check === 'utf8').message, /invalid UTF-8 byte at offset 0 \(UTF-16LE byte order mark/);
  assert.match(u.findings.find((f) => f.file === 'notes.md').message, /NUL byte at offset 1: a text file must be UTF-8 without NUL/);
  assert.equal(u.checks.utf8.invalid, 2);
  assert.deepEqual(u.checks.cr.exemptFiles, [{ file: 'sealed.txt', crs: 1, by: 'git attribute -text' }]);
  const warns = u.findings.filter((f) => f.severity === 'warn').map((f) => `${f.check}:${f.file}`).sort();
  assert.ok(warns.includes('cr:sealed.txt'), 'the -text exemption rests on a .gitattributes this change edits');
  assert.ok(warns.includes('read:nested/'), 'a nested repository is not read, and says so');
  assert.ok(warns.includes('imports:tools/b.mjs'), 'b.mjs is deleted in git and back on disk untracked: its unchanged importer is a "commit it" warning');
  assert.equal(u.checks.read.errors, 0, 'a directory is a warning, not an unread file');
  const text = renderTable({ ...assembleReport({ meta: { worktree: root, branch: 'work', head: 'x', node: 'v', startedAt: 's', elapsedMs: 0 }, stages: [u], selection: { only: [] }, partial: false }) });
  assert.match(text, /hygiene cr exempt sealed\.txt: 1 CR byte\(s\), git attribute -text/);
});

test('rop6-gate integrity: a content-hash snapshot of what git status lists catches a path that appeared, vanished or changed in place', { skip: !GIT_OK }, () => {
  assert.deepEqual(parsePorcelainZ(' M a.js\0?? b.txt\0R  new.js\0old.js\0A  c.md\0'), ['a.js', 'b.txt', 'new.js', 'c.md'], 'a rename carries its old path as one more token');
  const root = tmp();
  gitRepo(root);
  put(root, '.gitignore', 'ignored/\n');
  put(root, 'keep.txt', 'k\n');
  put(root, 'edit.txt', 'e\n');
  commitAll(root, 'base', { sha: false });
  assert.equal(treeSnapshot(root).size, 0, 'a clean tree lists nothing');
  put(root, 'edit.txt', 'e2\n');
  put(root, 'new.txt', 'n\n');
  put(root, 'ignored/x.txt', 'i\n');
  const s1 = treeSnapshot(root);
  assert.deepEqual([...s1.keys()].sort(), ['edit.txt', 'new.txt'], 'ignored paths are not watched');
  put(root, 'edit.txt', 'e3\n');
  const s2 = treeSnapshot(root);
  assert.deepEqual(diffSnapshots(s1, s2).map((c) => c.path), ['edit.txt'], 'still listed as modified, but its content hash moved');
  rmSync(join(root, 'new.txt'));
  put(root, 'stray.txt', 's\n');
  const s3 = treeSnapshot(root);
  assert.deepEqual(diffSnapshots(s2, s3).map((c) => [c.path, c.before === null, c.after === null]), [['new.txt', false, true], ['stray.txt', true, false]]);
  put(root, 'out/gate-report.json', '{}');
  assert.deepEqual([...treeSnapshot(root, { exclude: [join(root, 'out')] }).keys()].sort(), ['edit.txt', 'stray.txt'], 'the gate output directory is not watched');
  assert.equal(integrityStage({ before: s1, after: s1 }).status, 'pass');
  const bad = integrityStage({ before: s1, after: s3 });
  assert.equal(bad.status, 'incomplete');
  assert.equal(bad.changes.length, 3);
  assert.match(bad.note, /changed while the gate ran \(3 path\(s\)\)/);
});

test('rop6-gate integrity: the gitignored staged asset trees are watched by stat - a rewrite in place, a replaced file, a new or a vanished file is INCOMPLETE; junctions are not walked', () => {
  const root = tmp();
  const outside = tmp();
  put(outside, 'n.json', '{}');
  put(root, 'public/assets/manifest.json', '{"a":1}');
  put(root, 'public/assets6/sub/y.bin', 'yyyy');
  put(root, 'public/assets6/z.bin', 'zz');
  put(root, 'public/other/w.txt', 'not an asset tree');
  put(root, 'public/styles.css', 'body{}');
  // junctions into another tree (like public/assets6.next): neither a root nor walked into
  symlinkSync(outside, join(root, 'public', 'assets7'), 'junction');
  symlinkSync(outside, join(root, 'public', 'assets6', 'linked'), 'junction');
  const s1 = assetsSnapshot(root);
  assert.deepEqual(s1.dirs, ['public/assets', 'public/assets6']);
  assert.deepEqual([...s1.files.keys()].sort(), ['public/assets/manifest.json', 'public/assets6/sub/y.bin', 'public/assets6/z.bin']);
  assert.equal(integrityStage({ before: new Map(), after: new Map(), assetsBefore: s1, assetsAfter: assetsSnapshot(root) }).status, 'pass', 'reading changes nothing');
  // rewrite in place (same size: the mtime moves), replace (a new file renamed over it: new file id), add, remove
  writeFileSync(join(root, 'public/assets6/sub/y.bin'), 'YYYY');
  utimesSync(join(root, 'public/assets6/sub/y.bin'), new Date(2001, 0, 1), new Date(2001, 0, 1));
  put(root, 'public/assets6/z.tmp', 'zz');
  renameSync(join(root, 'public/assets6/z.tmp'), join(root, 'public/assets6/z.bin'));
  put(root, 'public/assets/new.json', '{}');
  rmSync(join(root, 'public/assets/manifest.json'));
  put(outside, 'n.json', '{"changed":true}');
  const s2 = assetsSnapshot(root);
  const st = integrityStage({ before: new Map(), after: new Map(), assetsBefore: s1, assetsAfter: s2 });
  assert.equal(st.status, 'incomplete');
  assert.equal(st.assetsWatched, 3);
  assert.deepEqual(st.changes.map((c) => [c.path, c.kind, c.before === null, c.after === null]), [
    ['public/assets/manifest.json', 'assets', false, true],
    ['public/assets/new.json', 'assets', true, false],
    ['public/assets6/sub/y.bin', 'assets', false, false],
    ['public/assets6/z.bin', 'assets', false, false],
  ], 'the change behind the junction is not this tree');
  assert.match(st.note, /4 staged asset file\(s\) \(a restage\?/);
  const text = Object.fromEntries(st.changes.map((c) => [c.path, describeIntegrityChange(c)]));
  assert.match(text['public/assets6/sub/y.bin'], /^mtime moved \(staged asset tree/);
  assert.match(text['public/assets6/z.bin'], /file id changed \(replaced\)/);
  assert.match(text['public/assets/new.json'], /^appeared/);
  assert.match(text['public/assets/manifest.json'], /^vanished/);
  assert.equal(describeIntegrityChange({ path: 'a.js', before: 'abcdef0123', after: null }), 'abcdef01 -> gone');
  assert.deepEqual(assetsSnapshot(tmp()), { dirs: [], files: new Map() }, 'a tree without public/ watches nothing');
});

// ---------------------------------------------------------------------------
// lanes.mjs
// ---------------------------------------------------------------------------

const LIST_OUT = [
  'cases: 4',
  '- rop6-a [browser-live] Title with (parens) and words (tags: boot, title) budgetMs=120000',
  '- rop6-mobile-b [render-fixture] Mobile one (tags: mobile) budgetMs=300000 mobile',
  '- other-c [runtime-seam] No tags at all (tags: ) budgetMs=5000',
  '- rop6-mg-d [browser-live] Minigame roll (tags: mg, roll, rop6) budgetMs=90000',
  'warning: something harmless',
].join('\n');

test('rop6-gate lanes: the --list output parses into cases with budgets and the runner filter rule selects the same ones', () => {
  const p = parseCaseList(LIST_OUT);
  assert.equal(p.total, 4);
  assert.equal(p.cases.length, 4);
  assert.deepEqual(p.warnings, ['something harmless']);
  assert.deepEqual(p.cases[0], { id: 'rop6-a', layer: 'browser-live', title: 'Title with (parens) and words', tags: ['boot', 'title'], budgetMs: 120000, mobile: false });
  assert.equal(p.cases[1].mobile, true);
  assert.deepEqual(p.cases[2].tags, []);
  assert.deepEqual(selectCases(p.cases, 'rop6-').map((c) => c.id), ['rop6-a', 'rop6-mobile-b', 'rop6-mg-d']);
  assert.deepEqual(selectCases(p.cases, 'rop6-mobile').map((c) => c.id), ['rop6-mobile-b']);
  assert.deepEqual(selectCases(p.cases, '^other-c ').map((c) => c.id), ['other-c'], 'the id anchor');
  assert.deepEqual(selectCases(p.cases, '^rop6-a ').map((c) => c.id), ['rop6-a']);
  assert.deepEqual(selectCases(p.cases, '^rop6- ').map((c) => c.id), [], 'the anchor needs the whole id');
  assert.deepEqual(selectCases(p.cases, 'roll').map((c) => c.id), ['rop6-mg-d'], 'tags count');
  const bad = parseCaseList('cases: 0\nschema error: cases[0] (x): id:string required');
  assert.deepEqual(bad.schemaErrors, ['cases[0] (x): id:string required']);
});

test('rop6-gate lanes: the lane watchdog sums the runner own per-case envelope and scales', () => {
  const cases = [{ budgetMs: 120000 }, { budgetMs: 300000 }];
  const one = 120000 + 3 * 45000 + 30000;
  const two = 300000 + 3 * 45000 + 30000;
  assert.equal(laneTimeoutMs(cases), 180000 + one + two);
  assert.equal(laneTimeoutMs(cases, { scale: 2 }), 2 * (180000 + one + two));
  assert.equal(laneTimeoutMs([], {}), 180000);
});

test('rop6-gate lanes: the shipped config is valid and lists the lanes, filters and suites the landing gate names', () => {
  const cfg = loadLaneConfig(CONFIG_DIR);
  assert.deepEqual(validateLaneConfig(cfg, cfg.moduleFilters), []);
  const pick = (id) => [...cfg.browser, ...cfg.smoke].find((l) => l.id === id);
  assert.deepEqual([pick('desktop').module, pick('desktop').filter], ['tests/headless/rop6-cases.mjs', 'rop6-']);
  assert.deepEqual([pick('phone').module, pick('phone').filter], ['tests/headless/rop6-mobile.mjs', 'rop6-mobile']);
  assert.deepEqual([pick('pp').module, pick('pp').filter], ['tests/headless/rop6-pp-cases.mjs', 'rop6-pp-']);
  assert.deepEqual([pick('mg').module, pick('mg').filter], ['tests/headless/rop6-mg-cases.mjs', 'rop6-mg']);
  assert.equal(pick('ch').module, 'tests/headless/rop6-ch-cases.mjs');
  assert.deepEqual([pick('pages').module, pick('pages').optIn, pick('pages').requires], ['tests/headless/rop6-pages.mjs', 'pages', ['dist/assets6/manifest.json']]);
  assert.equal(pick('pack5').filter, 'rop5-');
  assert.equal(pick('pack1-choice-touch-live').filter, '^rop1-choice-touch-live ');
  assert.equal(pick('pack1-mobile-first-room').filter, '^mobile-touch-first-room ');
  assert.deepEqual(cfg.unit.named, ["tests/unit/platform/certifications.test.js","tests/unit/platform/platform-core-fast-p2.test.js","tests/unit/platform/platform-mobile-qa.test.js","tests/unit/platform/platform-shell-host.test.js","tests/unit/rop5/rop5-route-verify.test.js"]);
  assert.deepEqual(cfg.unit.probes, ['tests/unit/platform/game-registry.test.js']);
  assert.deepEqual(cfg.unit.exclusive, ['tests/unit/rop6/rop6-build.test.js'], 'the build suite rewrites dist/ and has its own 10 minute hook budget: it runs alone');
  const problems = validateLaneConfig({ ...cfg, browser: [...cfg.browser, { id: 'desktop', module: 'x', filter: '(' }] }, cfg.moduleFilters);
  assert.ok(problems.some((p) => /duplicate lane id/.test(p)));
  assert.ok(problems.some((p) => /not a valid regex/.test(p)));
});

test('rop6-gate lanes: the real tree yields every rop6 suite, the named suites, and every rop6-*-cases module as a lane', () => {
  const cfg = loadLaneConfig(CONFIG_DIR);
  const suites = unitSuites(ROOT, cfg);
  assert.ok(suites.filter((s) => s.group === 'rop6').length >= 18);
  assert.ok(suites.some((s) => s.path === 'tests/unit/rop6/rop6-gate.test.js' && s.group === 'rop6'), 'the gate test is part of its own unit set');
  assert.deepEqual(suites.filter((s) => s.group === 'named').map((s) => s.path), cfg.unit.named);
  assert.ok(suites.every((s) => s.exists), 'every configured suite exists in this tree');
  const lanes = browserLanes(ROOT, cfg);
  const ids = lanes.map((l) => l.id);
  for (const id of ['desktop', 'phone', 'pp', 'mg', 'ch', 'pages']) assert.ok(ids.includes(id), `explicit lane ${id}`);
  assert.equal(lanes.find((l) => l.id === 'ch').source, 'registry');
  assert.equal(lanes.filter((l) => l.module === 'tests/headless/rop6-pp-cases.mjs').length, 1, 'an explicit lane is not discovered twice');
  // every tests/headless/rop6-*-cases.mjs on disk is a lane (no module is silently left out), explicit lanes first
  const onDisk = listGlob(ROOT, cfg.discover.glob).map((f) => f.path);
  for (const module of onDisk) assert.ok(lanes.some((l) => l.module === module), `${module} is a lane`);
  const firstDiscovered = lanes.findIndex((l) => l.source.startsWith('discovered'));
  if (firstDiscovered !== -1) {
    assert.ok(lanes.slice(0, firstDiscovered).every((l) => l.source === 'registry'), 'explicit lanes first, discovered after');
    assert.ok(lanes.slice(firstDiscovered).every((l) => l.source.startsWith('discovered')));
  }
  assert.equal(smokeLanes(cfg).length, 3);
});

test('rop6-gate lanes: discovery takes a new module with the default filter and honours string and partial registry entries', () => {
  const root = tmp();
  for (const f of ['rop6-new-cases.mjs', 'rop6-pp-cases.mjs', 'rop6-str-cases.mjs', 'rop6-part-cases.mjs', 'rop6-mobile.mjs', 'other-cases.mjs']) put(root, `tests/headless/${f}`, 'export const cases = [];');
  const cfg = {
    browser: [{ id: 'pp', module: 'tests/headless/rop6-pp-cases.mjs', filter: 'x' }],
    discover: { glob: 'tests/headless/rop6-*-cases.mjs' },
    moduleFilters: { default: '.', modules: { 'rop6-str-cases.mjs': 'rop6-', 'rop6-part-cases.mjs': { filter: '^rop6-one ', partial: true, why: 'w' } } },
  };
  const lanes = browserLanes(root, cfg);
  assert.deepEqual(lanes.map((l) => [l.id, l.filter, Boolean(l.partial), l.source]), [
    ['pp', 'x', false, 'registry'],
    ['new', '.', false, 'discovered+default-filter'],
    ['part', '^rop6-one ', true, 'discovered+registry'],
    ['str', 'rop6-', false, 'discovered+registry'],
  ]);
  assert.deepEqual(listGlob(root, 'tests/headless/rop6-*-cases.mjs').map((f) => f.path), [
    'tests/headless/rop6-new-cases.mjs', 'tests/headless/rop6-part-cases.mjs', 'tests/headless/rop6-pp-cases.mjs', 'tests/headless/rop6-str-cases.mjs',
  ]);
  assert.deepEqual(globParts('tests/rop6-*.test.js').dir, 'tests');
  assert.ok(globParts('tests/rop6-*.test.js').re.test('rop6-play.test.js'));
  assert.ok(!globParts('tests/rop6-*.test.js').re.test('rop5-play.test.js'));
});

test('rop6-gate lanes: --only selects stages, suites (path, basename, name, wildcard) and lanes; unknown tokens are reported', () => {
  const suites = [{ path: 'tests/rop6-play.test.js', group: 'rop6' }, { path: 'tests/rop6-vm.test.js', group: 'rop6' }, { path: 'tests/app-host.test.js', group: 'named' }];
  const lanes = [
    { id: 'desktop', stage: 'browser', module: 'tests/headless/rop6-cases.mjs' },
    { id: 'pp', stage: 'browser', module: 'tests/headless/rop6-pp-cases.mjs' },
    { id: 'pages', stage: 'browser', module: 'tests/headless/rop6-pages.mjs', optIn: 'pages' },
    { id: 'pack5', stage: 'smoke', module: 'tests/headless/rop5-cases.mjs' },
  ];
  const base = { suites, lanes };
  const all = selectWork({ ...base, only: [] });
  assert.deepEqual(all.stages, { hygiene: true, unit: true, browser: true, smoke: true });
  assert.deepEqual(all.defaultLanes.map((l) => l.id), ['desktop', 'pp', 'pack5'], 'pages is opt-in');
  assert.deepEqual(selectWork({ ...base, only: [], pages: true }).defaultLanes.map((l) => l.id), ['desktop', 'pp', 'pages', 'pack5']);
  assert.deepEqual(selectWork({ ...base, only: [], noBrowser: true }).stages, { hygiene: true, unit: true, browser: false, smoke: false });
  assert.deepEqual(selectWork({ ...base, only: ['unit'] }).stages, { hygiene: false, unit: true, browser: false, smoke: false });
  const one = selectWork({ ...base, only: ['rop6-play'] });
  assert.deepEqual(one.stages, { hygiene: false, unit: true, browser: false, smoke: false });
  assert.deepEqual(one.suites.map((s) => s.path), ['tests/rop6-play.test.js']);
  assert.deepEqual(selectWork({ ...base, only: ['tests/app-host.test.js'] }).suites.map((s) => s.path), ['tests/app-host.test.js']);
  assert.deepEqual(selectWork({ ...base, only: ['rop6-*'] }).suites.map((s) => s.path), ['tests/rop6-play.test.js', 'tests/rop6-vm.test.js']);
  const lane = selectWork({ ...base, only: ['pp', 'pack5'] });
  assert.deepEqual(lane.stages, { hygiene: false, unit: false, browser: true, smoke: true });
  assert.deepEqual(lane.lanesFor('browser').map((l) => l.id), ['pp']);
  assert.deepEqual(lane.lanesFor('smoke').map((l) => l.id), ['pack5']);
  assert.deepEqual(all.lanesFor('browser').map((l) => l.id), ['desktop', 'pp'], 'no --only: the default lanes of the stage');
  assert.deepEqual(selectWork({ ...base, only: ['pages'] }).lanesFor('browser').map((l) => l.id), ['pages'], 'naming the opt-in lane runs it');
  assert.deepEqual(selectWork({ ...base, only: ['rop6-pp-cases.mjs'] }).lanesFor('browser').map((l) => l.id), ['pp'], 'by module file');
  const whole = selectWork({ ...base, only: ['browser', 'pack5'] });
  assert.deepEqual(whole.lanesFor('browser').map((l) => l.id), ['desktop', 'pp'], 'a whole stage next to a lane of another stage keeps its default lanes');
  assert.deepEqual(whole.lanesFor('smoke').map((l) => l.id), ['pack5']);
  assert.deepEqual(selectWork({ ...base, only: ['browser', 'pages'] }).lanesFor('browser').map((l) => l.id), ['desktop', 'pp', 'pages'], 'a whole stage plus a named opt-in lane');
  const group = selectWork({ ...base, only: ['named'] });
  assert.deepEqual(group.suites.map((s) => s.path), ['tests/app-host.test.js'], 'a suite group token');
  assert.deepEqual(group.stages, { hygiene: false, unit: true, browser: false, smoke: false });
  const mixed = selectWork({ ...base, only: ['hygiene', 'desktop', 'rop6-vm'] });
  assert.deepEqual(mixed.stages, { hygiene: true, unit: true, browser: true, smoke: false });
  assert.deepEqual(selectWork({ ...base, only: ['nonsense', 'desktop'] }).unmatched, ['nonsense']);
  const adhoc = selectWork({ ...base, only: ['tests/native-hud.test.js'], extraSuiteExists: () => true });
  assert.deepEqual(adhoc.suites.map((s) => s.path), ['tests/native-hud.test.js']);
  assert.deepEqual(selectWork({ ...base, only: ['tests/native-hud.test.js'] }).unmatched, ['tests/native-hud.test.js']);
});

// the runner's stdout, as printed by scripts/qa-headless.mjs
const QA_STDOUT = [
  'PASS rop6-a (1200ms) [browser-live]',
  'FAIL rop6-b (900ms) [browser-live]',
  '  :: expected 3 got 4',
  'FAIL rop6-c (harness) :: planned but never completed',
  'report: D:\\wt\\.analysis\\qa\\gate-1\\browser\\desktop',
  'status: FAIL (pass 1/3)',
  'fullPlaythroughVerified: false',
  'drift: 2 file(s) changed during run (see report)',
  'gate: something. INCOMPLETE, never PASS.',
].join('\n');

test('rop6-gate lanes: the runner stdout parses into cases, failure text, report dir, status line, drift and gate note', () => {
  const o = parseQaStdout(QA_STDOUT);
  assert.deepEqual(o.cases.map((c) => [c.status, c.id]), [['PASS', 'rop6-a'], ['FAIL', 'rop6-b'], ['FAIL', 'rop6-c']]);
  assert.deepEqual(o.failures, { 'rop6-b': 'expected 3 got 4', 'rop6-c': 'planned but never completed' });
  assert.equal(o.reportDir, 'D:\\wt\\.analysis\\qa\\gate-1\\browser\\desktop');
  assert.deepEqual([o.status, o.pass, o.total, o.drift], ['FAIL', 1, 3, 2]);
  assert.match(o.gate, /INCOMPLETE/);
});

function laneFixture(report, { stdoutExtra = '' } = {}) {
  const dir = tmp();
  const outDir = join(dir, 'lane');
  mkdirSync(outDir, { recursive: true });
  if (report) writeFileSync(join(outDir, 'report.json'), JSON.stringify(report));
  return { outDir, stdoutExtra };
}

function qaReport(over = {}) {
  const results = over.results || [{ id: 'rop6-a', status: 'PASS', elapsedMs: 10, layer: 'browser-live' }, { id: 'rop6-b', status: 'PASS', elapsedMs: 20, layer: 'browser-live' }];
  const fail = results.filter((r) => r.status === 'FAIL').length;
  return {
    status: fail > 0 ? 'FAIL' : 'PASS',
    counts: { total: results.length, pass: results.length - fail, fail, skipped: 0 },
    drift: [],
    missingIds: [],
    harnessWarnings: [],
    plannedIds: results.map((r) => r.id),
    gitHead: 'abc',
    ...over,
    results,
  };
}

const PLAN_AB = { selected: [{ id: 'rop6-a' }, { id: 'rop6-b' }] };

function runOf(stdout, over = {}) {
  return { exitCode: 0, signal: null, timedOut: false, stdout, stderr: '', durationMs: 5000, ...over };
}

function stdoutFor(outDir, report) {
  return `${report.results.map((r) => `${r.status} ${r.id} (${r.elapsedMs}ms) [${r.layer}]${r.status === 'FAIL' ? `\n  :: ${r.failure}` : ''}`).join('\n')}\nreport: ${outDir}\nstatus: ${report.status} (pass ${report.counts.pass}/${report.counts.total})\n`;
}

test('rop6-gate lanes: a clean runner result is pass with the exact counts and the case list', () => {
  const report = qaReport();
  const { outDir } = laneFixture(report);
  const ev = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run: runOf(stdoutFor(outDir, report)), outDir });
  assert.equal(ev.status, 'pass');
  assert.deepEqual(ev.counts, { total: 2, pass: 2, fail: 0 });
  assert.deepEqual(ev.cases.map((c) => c.id), ['rop6-a', 'rop6-b']);
  assert.equal(ev.reportJson.endsWith('report.json'), true);
});

test('rop6-gate lanes: a failing case is fail with its text; known-red only when every failing case is allowlisted', () => {
  const report = qaReport({ results: [{ id: 'rop6-a', status: 'PASS', elapsedMs: 1, layer: 'l' }, { id: 'rop6-b', status: 'FAIL', elapsedMs: 2, layer: 'l', failure: 'assert 3 == 4' }] });
  const { outDir } = laneFixture(report);
  const run = runOf(stdoutFor(outDir, report), { exitCode: 1 });
  const red = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run, outDir });
  assert.equal(red.status, 'fail');
  assert.deepEqual(red.counts, { total: 2, pass: 1, fail: 1 });
  assert.equal(red.failures[0].text, 'assert 3 == 4');
  const entries = [{ id: 'kr1', kind: 'case', lane: 'desktop', caseId: 'rop6-b', errorPattern: 'assert', why: 'w' }];
  const match = (caseId, text) => matchCaseFailure(entries, { lane: 'desktop', caseId, text });
  const ok = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run, outDir, matchKnownRed: match });
  assert.equal(ok.status, 'known-red');
  assert.equal(ok.failures[0].knownRed, 'kr1');
  const strict = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run, outDir, matchKnownRed: (id, text) => matchCaseFailure(entries, { lane: 'phone', caseId: id, text }) });
  assert.equal(strict.status, 'fail');
});

test('rop6-gate lanes: drift makes the lane INCOMPLETE (and worth one re-run only when every case passed)', () => {
  const drift = [{ file: 'src/entry.js', before: 'a', after: 'b' }];
  const report = qaReport({ status: 'INCOMPLETE', drift, gateNote: 'Source drift during run (1 file(s) changed). INCOMPLETE, never PASS.' });
  const { outDir } = laneFixture(report);
  const ev = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run: runOf(stdoutFor(outDir, report), { exitCode: 1 }), outDir });
  assert.equal(ev.status, 'incomplete');
  assert.match(ev.notes.join(' '), /source drift during the run: 1 file\(s\), e\.g\. src\/entry\.js/);
  assert.equal(isDriftOnly(ev), true);
  const failing = qaReport({ status: 'INCOMPLETE', drift, results: [{ id: 'rop6-a', status: 'FAIL', elapsedMs: 1, layer: 'l', failure: 'x' }, { id: 'rop6-b', status: 'PASS', elapsedMs: 1, layer: 'l' }] });
  const f = laneFixture(failing);
  const ev2 = evaluateLane({ lane: { id: 'desktop' }, plan: PLAN_AB, run: runOf(stdoutFor(f.outDir, failing), { exitCode: 1 }), outDir: f.outDir });
  assert.equal(ev2.status, 'fail');
  assert.equal(isDriftOnly(ev2), false);
});

test('rop6-gate lanes: anything that does not add up is an error, never a pass', () => {
  const report = qaReport();
  const { outDir } = laneFixture(report);
  const good = stdoutFor(outDir, report);
  // no report.json at all (runner refused to start)
  const none = laneFixture(null);
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf('', { exitCode: 2 }), outDir: none.outDir }).status, 'error');
  assert.match(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf('', { exitCode: 2 }), outDir: none.outDir }).notes.join(' '), /refused to start \(exit 2\)/);
  // spawn failure, watchdog
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: { exitCode: null, error: 'boom' }, outDir }).status, 'error');
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(good, { timedOut: true, exitCode: null }), outDir }).status, 'timeout');
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf('', { timedOut: true, exitCode: null }), outDir: none.outDir }).status, 'timeout');
  // report dir printed by the runner is not the one the gate asked for
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(good.replace(outDir, `${outDir}-other`)), outDir }).status, 'error');
  // stdout status contradicts report.json
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(good.replace('status: PASS', 'status: FAIL')), outDir }).status, 'error');
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(good.replace('(pass 2/2)', '(pass 1/2)')), outDir }).status, 'error');
  // the runner planned other cases than the gate expected
  assert.equal(evaluateLane({ lane: { id: 'd' }, plan: { selected: [{ id: 'rop6-a' }, { id: 'rop6-z' }] }, run: runOf(good), outDir }).status, 'error');
  // zero cases, a case that never completed, exit code nonzero without failures
  const zero = qaReport({ results: [] });
  const z = laneFixture(zero);
  assert.notEqual(evaluateLane({ lane: { id: 'd' }, plan: { selected: [] }, run: runOf(stdoutFor(z.outDir, zero)), outDir: z.outDir }).status, 'pass');
  const missing = qaReport({ missingIds: ['rop6-b'] });
  const m = laneFixture(missing);
  assert.notEqual(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(stdoutFor(m.outDir, missing)), outDir: m.outDir }).status, 'pass');
  assert.notEqual(evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(good, { exitCode: 1 }), outDir }).status, 'pass');
  // the runner says PASS but a planned case was skipped: not every case reached a verdict
  const skipped = { ...qaReport(), counts: { total: 2, pass: 1, fail: 0, skipped: 1 } };
  const sk = laneFixture(skipped);
  const ev = evaluateLane({ lane: { id: 'd' }, plan: PLAN_AB, run: runOf(stdoutFor(sk.outDir, skipped)), outDir: sk.outDir });
  assert.equal(ev.status, 'incomplete');
  assert.match(ev.notes.join(' '), /1 of 2 planned case\(s\) neither passed nor failed/);
});

// ---------------------------------------------------------------------------
// report.mjs
// ---------------------------------------------------------------------------

function sampleReport() {
  const unitFiles = [
    { path: 'tests/rop6-a.test.js', status: 'pass', counts: { tests: 10, pass: 10, fail: 0, cancelled: 0, skipped: 0, todo: 0 }, durationMs: 2500, knownRed: [], failures: [] },
    { path: 'tests/game-registry.test.js', status: 'known-red', counts: { tests: 11, pass: 10, fail: 1, cancelled: 0, skipped: 0, todo: 0 }, durationMs: 1500, knownRed: [{ entry: 'game-registry-line-177', test: 'script geometry seam', line: 177 }], failures: [], note: '1 known-red failure(s), the rest green' },
  ];
  const stages = [
    {
      id: 'hygiene', status: 'pass', durationMs: 4000, changedCount: 3, changed: [], base: { ref: 'master', sha: 'a'.repeat(40), how: 'merge-base with master', head: 'b'.repeat(40) },
      checks: {
        eslint: { status: 'pass', files: 2, errors: 0, warnings: 0 }, fffd: { status: 'pass', files: 3, hits: 1, allowed: 1 }, utf8: { status: 'pass', files: 3, invalid: 0 },
        cr: { status: 'pass', files: 3, withCr: 0, exempt: 0 }, imports: { status: 'pass', files: 2, refs: 9, unresolved: 0, warnings: 0 }, analysis: { status: 'pass', files: 1, hits: 0 },
      },
      findings: [], staleAllowlist: [],
    },
    { id: 'unit', status: 'pass', durationMs: 9000, files: unitFiles, totals: unitTotals(unitFiles) },
    {
      id: 'browser', status: 'pass', durationMs: 60000,
      lanes: [{ id: 'desktop', module: 'tests/headless/rop6-cases.mjs', status: 'pass', counts: { total: 19, pass: 19, fail: 0 }, durationMs: 50000, reportDirRel: '.analysis/qa/g/browser/desktop', attempts: [{ status: 'incomplete' }, { status: 'pass' }], cases: [{ id: 'rop6-a' }], failures: [], notes: [] }],
    },
    { id: 'smoke', status: 'skipped', durationMs: 0, note: '--no-browser' },
  ];
  return assembleReport({
    meta: { runId: 'gate-x', startedAt: '2026-10-01T00:00:00.000Z', finishedAt: '2026-10-01T00:01:00.000Z', elapsedMs: 60000, running: false, worktree: 'D:\\wt', branch: 'gate', head: 'b'.repeat(40), node: 'v26.3.0', platform: 'win32', argv: [], outDir: 'D:\\wt\\.analysis\\qa\\gate-x', configDir: 'cfg' },
    stages,
    knownRed: SYNTHETIC_REGISTRY_KNOWN_RED, // [K-REG] synthetic copy of the removed shipped entry (report mechanics, not shipped content)
    selection: { only: [], stages: {}, unitFiles: 2, lanes: ['desktop'] },
    partial: false,
    environment: { pack1Apk: { name: 'roomofprey1_64bit_v6.apk', present: false, dependentSuites: ['tests/a.test.js'] }, dist: { built: false } },
  });
}

test('rop6-gate report: the verdict is red on any fail, incomplete on a blocked stage, green with known-red allowed', () => {
  assert.deepEqual(decideOverall([{ id: 'unit', status: 'pass' }]), { status: 'PASS', exitCode: 0, reasons: [] });
  assert.equal(decideOverall([{ id: 'unit', status: 'pass' }, { id: 'browser', status: 'incomplete' }]).status, 'INCOMPLETE');
  assert.equal(decideOverall([{ id: 'unit', status: 'pass' }, { id: 'browser', status: 'incomplete' }]).exitCode, 1);
  assert.equal(decideOverall([{ id: 'unit', status: 'incomplete' }, { id: 'hygiene', status: 'fail' }]).status, 'FAIL');
  assert.equal(stageStatusFromItems([{ status: 'pass' }, { status: 'known-red' }]), 'pass');
  assert.equal(stageStatusFromItems([{ status: 'pass' }, { status: 'fail' }]), 'fail');
  assert.equal(stageStatusFromItems([{ status: 'timeout' }]), 'fail');
  assert.equal(stageStatusFromItems([{ status: 'missing' }]), 'fail');
  assert.equal(stageStatusFromItems([{ status: 'blocked' }, { status: 'pass' }]), 'incomplete');
  assert.equal(stageStatusFromItems([{ status: 'error' }]), 'incomplete');
  const r = sampleReport();
  assert.equal(r.overall.status, 'PASS');
  assert.equal(r.overall.exitCode, 0);
  assert.deepEqual(r.knownRedMatches, [{ stage: 'unit', where: 'tests/game-registry.test.js', entry: 'game-registry-line-177', detail: 'script geometry seam (line 177)' }]);
  assert.deepEqual(r.staleKnownRed, [], 'the entry matched, so it is not stale');
});

test('rop6-gate report: an entry whose suite ran clean is reported stale, never silently kept', () => {
  const r = sampleReport();
  const unit = r.stages.find((s) => s.id === 'unit');
  unit.files[1] = { ...unit.files[1], status: 'pass', knownRed: [], counts: { tests: 11, pass: 11, fail: 0, cancelled: 0, skipped: 0, todo: 0 } };
  const again = assembleReport({ meta: {}, stages: r.stages, knownRed: SYNTHETIC_REGISTRY_KNOWN_RED, selection: {}, partial: false }); // [K-REG] synthetic copy (see above)
  assert.deepEqual(again.staleKnownRed.map((s) => s.id), ['game-registry-line-177']);
  assert.equal(again.overall.status, 'PASS');
});

test('rop6-gate report: the table lists every suite and lane with exact pass/total, the known-red line and the verdict', () => {
  const text = renderTable(sampleReport());
  assert.match(text, /ROP6 GATE {2}PASS {2}exit 0/);
  assert.match(text, /unit +tests\/rop6-a\.test\.js +PASS +10\/10/);
  assert.match(text, /tests\/game-registry\.test\.js +KNOWN-RED +10\/11/);
  assert.match(text, /known-red: game-registry-line-177/);
  assert.match(text, /unit +TOTAL 2 files +PASS +20\/21.*1 known-red/);
  assert.match(text, /browser +desktop rop6-cases\.mjs +PASS +19\/19/);
  assert.match(text, /2 attempts \(incomplete -> pass\)/);
  assert.match(text, /hygiene +U\+FFFD +PASS +1 hit\(s\).*1 allowlisted/);
  assert.match(text, /KNOWN-RED \(allowlisted, not counted\): 1/);
  assert.match(text, /environment: pack-1 APK absent \(1 suites name it/);
  assert.match(text, /VERDICT: PASS.*1 known-red allowed {2}-> exit 0/);
  assert.ok(tableRows(sampleReport()).some((r) => r.stage === 'smoke') === false, 'a skipped stage prints no rows');
  assert.equal(formatDuration(850), '850ms');
  assert.equal(formatDuration(4200), '4.2s');
  assert.equal(formatDuration(83000), '1m23s');
});

test('rop6-gate report: the report files never hold a literal U+FFFD - the JSON escapes it, the table names it (V-GT note)', () => {
  const r = sampleReport();
  const ch = String.fromCodePoint(0xfffd);
  r.stages.find((s) => s.id === 'hygiene').findings = [{ check: 'eslint', severity: 'error', file: 'src/zz.js', line: 1, message: `Parsing error: Unexpected character '${ch}'` }];
  const json = reportJsonText(r);
  assert.equal(Buffer.from(json, 'utf8').indexOf(FFFD), -1, 'no EF BF BD bytes in gate-report.json');
  assert.ok(json.includes(`Unexpected character '${String.fromCharCode(92)}u${'fffd'}'`), 'the JSON holds the six-character escape');
  assert.deepEqual(JSON.parse(json), JSON.parse(JSON.stringify(r)), 'the escape parses back to the same report');
  const text = renderTable(r);
  assert.equal(Buffer.from(text, 'utf8').indexOf(FFFD), -1, 'no EF BF BD bytes in gate-report.txt');
  assert.match(text, /hygiene eslint src\/zz\.js:1 Parsing error: Unexpected character '<U\+FFFD>'/);
});

test('rop6-gate report: a baseline comparison matches per file and per lane, and says what differs or is new', () => {
  const r = sampleReport();
  const baseline = {
    source: 'test baseline',
    units: {
      files: { 'tests/game-registry.test.js': { tests: 11, pass: 10 }, 'tests/rop6-a.test.js': { tests: 9, pass: 9 }, 'tests/gone.test.js': { tests: 1, pass: 1 } },
      groups: [
        { name: 'rop6 set', files: ['tests/rop6-a.test.js'], tests: 10, pass: 10 },
        { name: 'unknown composition', fileCount: 54, tests: 1088, pass: 1088 },
      ],
    },
    lanes: { desktop: { pass: 19, total: 19 }, phone: { pass: 27, total: 27 } },
  };
  const c = compareReports(r, baseline);
  assert.equal(c.units.perFile.compared, 2);
  assert.equal(c.units.perFile.equal, 1);
  assert.deepEqual(c.units.perFile.differing.map((d) => d.file), ['tests/rop6-a.test.js']);
  assert.deepEqual(c.units.perFile.onlyBaseline, ['tests/gone.test.js']);
  assert.equal(c.units.groups[0].equal, true);
  assert.equal(c.units.groups[1].equal, false);
  assert.match(c.units.groups[1].note, /composition of the baseline figure is unknown/);
  assert.deepEqual(c.lanes.map((l) => [l.id, l.equal]), [['desktop', true], ['phone', false]]);
  assert.equal(c.equal, false);
  const text = renderTable({ ...r, compare: c });
  assert.match(text, /COMPARE with test baseline/);
  assert.match(text, /DIFF tests\/rop6-a\.test\.js: now 10\/10, baseline 9\/9/);
  assert.match(text, /MISMATCH unknown composition: now 20\/21 over 2 files, baseline 1088\/1088 over 54 files/);
  assert.match(text, /MATCH lane desktop: now 19\/19, baseline 19\/19/);
  assert.match(text, /lane phone: baseline 27\/27, not run now/);
  // a previous gate-report is a valid baseline
  const self = compareReports(r, JSON.parse(JSON.stringify(r)));
  assert.equal(self.equal, true);
  assert.equal(normalizeBaseline(r).files.get('tests/rop6-a.test.js').tests, 10);
  assert.deepEqual(normalizeBaseline(r).lanes.get('desktop'), { pass: 19, total: 19 });
  // a run with --only compares only what it ran: nothing is "gone", a figure of unknown composition is skipped
  const part = compareReports({ ...r, partial: true }, baseline);
  assert.equal(part.partial, true);
  assert.deepEqual(part.units.perFile.onlyBaseline, []);
  assert.deepEqual(part.units.groups.map((g) => g.name), ['rop6 set'], 'only the group whose files all ran');
  const partText = renderTable({ ...r, compare: part });
  assert.match(partText, /COMPARE with test baseline \(partial run: only what ran is compared\):/);
  assert.doesNotMatch(partText, /GONE|not run now|unknown composition/);
  assert.match(partText, /MATCH lane desktop/);
  // without the unit stage there is no unit comparison at all
  const noUnit = compareReports({ ...r, partial: true, stages: r.stages.filter((s) => s.id !== 'unit') }, baseline);
  assert.equal(noUnit.units, null);
  assert.equal(noUnit.equal, true, 'only the desktop lane ran and it matches');
  assert.match(renderTable({ ...r, stages: r.stages.filter((s) => s.id !== 'unit'), compare: noUnit }), /MATCH lane desktop/);
});

// ---------------------------------------------------------------------------
// procs.mjs
// ---------------------------------------------------------------------------

test('rop6-gate procs: descendants are found through dead parents inside the lane window, never a recycled pid', () => {
  const T = 1_780_000_000_000;
  const table = [
    { pid: 10, ppid: 1, created: T, name: 'node', cmd: 'lane' },
    { pid: 11, ppid: 10, created: T + 100, name: 'server', cmd: 'preview-pages' },
    { pid: 12, ppid: 11, created: T + 200, name: 'child', cmd: 'x' },
    { pid: 13, ppid: 10, created: T + 9000, name: 'late', cmd: 'born after the lane exited' },
    { pid: 14, ppid: 10, created: 0, name: 'unknown-age', cmd: 'x' },
    { pid: 15, ppid: 99, created: T + 100, name: 'other', cmd: 'x' },
    { pid: 16, ppid: 10, created: T + 100, name: 'self', cmd: 'the gate' },
  ];
  const found = findDescendants(table, 10, { notBefore: T, notAfter: T + 2000, exclude: new Set([16]) });
  assert.deepEqual(found.map((p) => p.pid), [11, 12]);
});

test('rop6-gate procs: runProcess captures output and the exit code; a hung child is killed by the watchdog', async () => {
  const ok = await runProcess({ file: process.execPath, args: ['-e', "console.log('hello'); console.error('warn'); process.exit(3)"], cwd: ROOT, env: process.env, timeoutMs: 20000 });
  assert.equal(ok.exitCode, 3);
  assert.equal(ok.stdout.trim(), 'hello');
  assert.equal(ok.stderr.trim(), 'warn');
  assert.equal(ok.timedOut, false);
  const lines = [];
  await runProcess({ file: process.execPath, args: ['-e', "process.stdout.write('a\\nb'); "], cwd: ROOT, env: process.env, timeoutMs: 20000, onLine: (l) => lines.push(l) });
  assert.deepEqual(lines, ['a', 'b'], 'the last unterminated line is delivered too');
  const tracker = new ProcTracker();
  const hung = await runProcess({ file: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'], cwd: ROOT, env: process.env, timeoutMs: 600, tracker });
  assert.equal(hung.timedOut, true);
  assert.equal(tracker.live.size, 0, 'the tracker forgets an exited child');
  assert.equal(tracker.all.length, 1);
  const missing = await runProcess({ file: join(tmp(), 'no-such-binary'), args: [], cwd: ROOT, env: process.env, timeoutMs: 5000 });
  assert.ok(missing.error, 'a spawn failure is reported, not thrown');
});

test('rop6-gate procs: a server left behind by a finished lane is found and killed', { timeout: 120000 }, async (t) => {
  const table = snapshotProcesses();
  if (table === null) {
    t.skip('process table unavailable on this host');
    return;
  }
  // The lane stand-in starts a detached long-lived grandchild and stays alive
  // long enough for Linux observation before exiting.
  const grandchildPidFile = join(tmp(), 'grandchild.pid');
  const tracker = new ProcTracker();
  let lane = null;
  let gpid = null;
  let completed = false;
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const cleanup = () => {
    let pid = gpid;
    if (!pid) {
      try { pid = Number(readFileSync(grandchildPidFile, 'utf8')); } catch { pid = null; }
    }
    if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && alive(pid)) {
      try { process.kill(pid, 'SIGKILL'); } catch { }
    }
    if (lane && lane.exitCode === null && lane.signalCode === null) {
      try { lane.kill('SIGKILL'); } catch { }
      tracker.exited(lane.pid);
    }
  };
  try {
    const spawnedAt = Date.now();
    lane = spawn(process.execPath, ['-e', `
      const { spawn } = require('node:child_process');
      const g = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true, detached: true });
      g.unref();
      require('node:fs').writeFileSync(${JSON.stringify(grandchildPidFile)}, String(g.pid));
      setTimeout(() => process.exit(0), 1000);
    `], { stdio: 'ignore', windowsHide: true });
    tracker.add(lane.pid, { spawnedAt, label: 'lane test' });
    await new Promise((resolvePromise, reject) => {
      lane.on('exit', resolvePromise);
      lane.on('error', reject);
    });
    tracker.exited(lane.pid);
    const exitedAt = Date.now();
    gpid = Number(readFileSync(grandchildPidFile, 'utf8'));
    assert.equal(alive(gpid), true, 'the grandchild outlived its parent');
    const record = { pid: lane.pid, spawnedAt, exitedAt, label: 'lane test' };
    const excluded = sweepLeaks([record], { tracker, exclude: new Set([process.pid, gpid]) });
    assert.equal(excluded.snapshot, true);
    assert.equal(excluded.leaks.some((l) => l.pid === gpid), false, 'an excluded grandchild is not signalled');
    assert.equal(alive(gpid), true, 'the excluded grandchild is still alive');
    if (process.platform === 'linux') {
      const seen = tracker.observedChildren(lane.pid, spawnedAt).find((child) => child.pid === gpid);
      assert.ok(seen, 'the grandchild was observed while its parent was live');
      const mismatchedTracker = { observedChildren: () => [{ ...seen, startTick: `${seen.startTick}0` }] };
      const mismatched = sweepLeaks([record], { tracker: mismatchedTracker });
      assert.equal(mismatched.snapshot, true);
      assert.equal(mismatched.leaks.some((l) => l.pid === gpid), false, 'a mismatched start tick is not signalled');
      assert.equal(alive(gpid), true, 'the mismatched grandchild is still alive');
    }
    const found = sweepLeaks([record], { tracker });
    assert.equal(found.snapshot, true);
    assert.ok(found.leaks.map((l) => l.pid).includes(gpid), 'the orphan is found from observations made while its parent was live');
    assert.equal(found.leaks.find((l) => l.pid === gpid).parent, lane.pid);
    for (let i = 0; i < 50 && alive(gpid); i += 1) await new Promise((r) => setTimeout(r, 100));
    assert.equal(alive(gpid), false, 'the leftover process is dead');
    completed = true;
  } finally {
    if (!completed) cleanup();
  }
});

// ---------------------------------------------------------------------------
// the CLI
// ---------------------------------------------------------------------------

test('rop6-gate cli: arguments - defaults, every flag, list splitting, and each way to get them wrong', () => {
  const d = parseArgs([]);
  assert.deepEqual(d.errors, []);
  assert.deepEqual(d.opts, {
    base: null, hygieneAll: false, exclude: [], only: [], noBrowser: false, pages: false, pack1: false, suite: [], unitJobs: 4, unitTimeoutMs: 3600000,
    timeoutScale: 1, driftRetries: 1, unitRetries: 0, laneRetries: 0, workers: 1, failFast: false, noSweep: false, worktree: null, out: null, configDir: null, compare: null, json: false, list: false, help: false,
  });
  const a = parseArgs(['--base', 'HEAD~2', '--hygiene-all', '--exclude', 'docs/**', '--exclude', 'x', '--only', 'unit, desktop', '--only', 'pp', '--no-browser', '--pages', '--pack1',
    '--suite', 'tests\\x.test.js', '--unit-jobs', '8', '--unit-timeout-ms', '60000', '--timeout-scale', '2.5', '--drift-retries', '0', '--unit-retries', '2', '--lane-retries', '1', '--fail-fast', '--no-sweep', '--worktree', 'D:/w', '--out', 'o',
    '--config-dir', 'c', '--compare', 'b.json', '--json', '--list']);
  assert.deepEqual(a.errors, ['--no-browser contradicts --only browser|smoke'].slice(1));
  assert.deepEqual(a.opts.only, ['unit', 'desktop', 'pp']);
  assert.deepEqual(a.opts.exclude, ['docs/**', 'x']);
  assert.deepEqual(a.opts.suite, ['tests/x.test.js']);
  assert.deepEqual([a.opts.unitJobs, a.opts.unitTimeoutMs, a.opts.timeoutScale, a.opts.driftRetries, a.opts.unitRetries, a.opts.laneRetries], [8, 60000, 2.5, 0, 2, 1]);
  assert.equal(a.opts.base, 'HEAD~2');
  assert.equal(a.opts.noSweep, true);
  assert.equal(parseArgs(['--help']).opts.help, true);
  assert.equal(parseArgs([]).opts.workers, 1);
  assert.equal(parseArgs(['--workers', '4']).opts.workers, 4);
  assert.ok(parseArgs(['--workers', '9']).errors.length > 0);
  for (const bad of [['--bogus'], ['--base'], ['--unit-jobs', 'x'], ['--unit-jobs', '0'], ['--unit-jobs', '99'], ['--timeout-scale', '0'], ['--timeout-scale', 'abc'], ['--drift-retries', '9'], ['--unit-retries', '4'], ['--lane-retries', '-1'], ['--only'], ['--out', '--json']]) {
    assert.ok(parseArgs(bad).errors.length > 0, `${bad.join(' ')} is refused`);
  }
  assert.match(parseArgs(['--no-browser', '--only', 'browser']).errors[0], /contradicts/);
  assert.match(USAGE, /--only/);
  assert.match(USAGE, /--timeout-scale/);
  assert.match(USAGE, /--workers/);
});

test('rop6-gate laneCommand: --workers defaults to 1 and honours an explicit worker count', () => {
  const byDefault = laneCommand('/r', { filter: 'rop6-' }, '/o');
  assert.deepEqual(byDefault.args.slice(byDefault.args.indexOf('--workers'), byDefault.args.indexOf('--workers') + 2), ['--workers', '1']);
  const four = laneCommand('/r', { filter: 'rop6-' }, '/o', { workers: 4 });
  assert.deepEqual(four.args.slice(four.args.indexOf('--workers'), four.args.indexOf('--workers') + 2), ['--workers', '4']);
});

function runGate(args, opts = {}) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [join(ROOT, 'scripts', 'rop6-gate.mjs'), ...args], { cwd: opts.cwd || ROOT, encoding: 'utf8', env, windowsHide: true, timeout: opts.timeout || 120000 });
}

test('rop6-gate cli: --help exits 0; an unknown flag, an unknown --only token or a bad worktree exit 2 without running anything', () => {
  const help = runGate(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /one-command pack-6 landing gate/);
  const bad = runGate(['--frobnicate']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /unknown argument: --frobnicate/);
  const only = runGate(['--only', 'no-such-suite-or-lane', '--list']);
  assert.equal(only.status, 2);
  assert.match(only.stderr, /unknown --only token\(s\): no-such-suite-or-lane/);
  assert.match(only.stderr, /lanes: desktop, phone, pp, mg, ch/);
  const wt = runGate(['--worktree', tmp(), '--list']);
  assert.equal(wt.status, 2);
  assert.match(wt.stderr, /not a git worktree/);
  const cfg = runGate(['--config-dir', tmp(), '--list']);
  assert.equal(cfg.status, 2);
  assert.match(cfg.stderr, /config error/);
  const base = runGate(['--only', 'hygiene', '--base', 'no-such-ref-anywhere']);
  assert.equal(base.status, 2);
  assert.match(base.stderr, /--base no-such-ref-anywhere: not a commit/);
});

// A throwaway worktree with real `node --test` suites, a FAKE scripts/qa-headless.mjs
// and a tiny config: the whole CLI runs end to end without Chrome.
const FAKE_RUNNER = String.raw`
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const mod = process.env.QA_HEADLESS_CASES || 'tests/headless/cases.mjs';
const behavior = JSON.parse(readFileSync(join(root, 'fake-behavior.json'), 'utf8'));
const cases = behavior.modules[mod];
if (!cases) { console.error('no such module ' + mod); process.exit(2); }
if (args.includes('--list')) {
  console.log('cases: ' + cases.length);
  for (const c of cases) console.log('- ' + c.id + ' [browser-live] ' + (c.title || c.id) + ' (tags: ' + (c.tags || []).join(', ') + ') budgetMs=' + (c.budgetMs || 20000));
  process.exit(0);
}
const filter = args[args.indexOf('--filter') + 1];
const out = args[args.indexOf('--out') + 1];
if (args[args.indexOf('--workers') + 1] !== '1') { console.error('workers must be 1'); process.exit(2); }
const re = new RegExp(filter);
const selected = cases.filter((c) => re.test(c.id + ' ' + (c.title || c.id) + ' ' + (c.tags || []).join(' ')));
const counterFile = join(root, 'fake-count-' + mod.replace(/[^a-z0-9]/gi, '_') + '.txt');
const attempt = (existsSync(counterFile) ? Number(readFileSync(counterFile, 'utf8')) : 0) + 1;
writeFileSync(counterFile, String(attempt));
const results = [];
for (const c of selected) {
  const fails = c.failAlways || (c.failOnAttempt || []).includes(attempt);
  const r = { id: c.id, title: c.title || c.id, layer: 'browser-live', status: fails ? 'FAIL' : 'PASS', elapsedMs: 7, failure: fails ? (c.failure || 'fake failure') : null };
  results.push(r);
  console.log(r.status + ' ' + r.id + ' (' + r.elapsedMs + 'ms) [' + r.layer + ']');
  if (fails) console.log('  :: ' + r.failure);
}
const failed = results.filter((r) => r.status === 'FAIL').length;
const driftNow = (behavior.driftOnAttempts || {})[mod] || [];
const drift = driftNow.includes(attempt) ? [{ file: 'src/entry.js', before: 'a', after: 'b' }] : [];
let status = failed > 0 ? 'FAIL' : 'PASS';
if (status === 'PASS' && drift.length > 0) status = 'INCOMPLETE';
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'report.json'), JSON.stringify({
  tool: 'qa-headless', status, gateNote: drift.length ? 'Source drift during run (1 file(s) changed). INCOMPLETE, never PASS.' : '', drift,
  counts: { total: results.length, pass: results.length - failed, fail: failed, skipped: 0 },
  plannedIds: selected.map((c) => c.id), completedIds: results.map((r) => r.id), missingIds: [], harnessWarnings: [], gitHead: 'fake', results,
}));
console.log('report: ' + resolve(out));
console.log('status: ' + status + ' (pass ' + (results.length - failed) + '/' + results.length + ')');
if (drift.length) console.log('drift: 1 file(s) changed during run (see report)');
process.exit(status === 'PASS' ? 0 : 1);
`;

function makeWorktree({ suites = {}, behavior = { modules: {} }, lanes = {}, knownRed = [], headless = [] } = {}) {
  const wt = tmp('rop6-gate-wt-');
  gitRepo(wt);
  put(wt, '.gitignore', '.analysis/\nfake-count-*.txt\n');
  put(wt, 'package.json', '{"type":"module"}\n');
  put(wt, 'scripts/qa-headless.mjs', FAKE_RUNNER);
  for (const [name, body] of Object.entries(suites)) put(wt, `tests/${name}`, body);
  for (const m of headless) put(wt, `tests/headless/${m}`, 'export const cases = [];\n');
  put(wt, 'fake-behavior.json', JSON.stringify(behavior));
  const cfg = tmp('rop6-gate-cfg-');
  put(cfg, 'lanes.json', JSON.stringify({
    schema: 'x',
    unit: { glob: 'tests/rop6-*.test.js', named: lanes.named || [], probes: lanes.probes || [], exclusive: lanes.exclusive || [] },
    browser: lanes.browser || [],
    discover: { glob: 'tests/headless/rop6-*-cases.mjs' },
    smoke: lanes.smoke || [],
  }));
  put(cfg, 'module-filters.json', JSON.stringify({ schema: 'x', default: '.', modules: lanes.moduleFilters || {} }));
  put(cfg, 'known-red.json', JSON.stringify({ schema: 'x', entries: knownRed }));
  put(cfg, 'hygiene-allowlist.json', JSON.stringify({ schema: 'x', fffd: [], cr: [] }));
  commitAll(wt, 'fixture', { sha: false });
  return { wt, cfg };
}

const PASSING = "import test from 'node:test';\ntest('one', () => {});\ntest('two', () => {});\n";
const FAILING = "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fine', () => {});\ntest('broken thing', () => { assert.equal(1, 2); });\n";
const LITTER = "import test from 'node:test';\nimport { writeFileSync } from 'node:fs';\ntest('green but leaves a file behind', () => { writeFileSync('stray-output.txt', 'x'); });\n";

function runWt(wt, cfg, args, { sweep = false } = {}) {
  const out = join(wt, '.analysis', 'out-' + Math.random().toString(36).slice(2, 7));
  const r = runGate(['--worktree', wt, '--config-dir', cfg, '--out', out, '--json', ...(sweep ? [] : ['--no-sweep']), ...args], { timeout: 180000 });
  let report = null;
  try {
    report = JSON.parse(readFileSync(join(out, 'gate-report.json'), 'utf8'));
  } catch {
    report = null;
  }
  return { r, report, out };
}

test('rop6-gate cli: the unit stage runs real node --test per file and reports exact counts; a red file turns the exit code red', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-red.test.js': FAILING } });
  const { r, report } = runWt(wt, cfg, ['--only', 'unit']);
  assert.equal(r.status, 1, r.stderr);
  assert.equal(report.overall.status, 'FAIL');
  const unit = report.stages.find((s) => s.id === 'unit');
  assert.deepEqual(unit.files.map((f) => [f.path, f.status, f.counts.pass, f.counts.tests]), [['tests/rop6-green.test.js', 'pass', 2, 2], ['tests/rop6-red.test.js', 'fail', 1, 2]]);
  assert.equal(unit.files[1].failures[0].name, 'broken thing');
  assert.equal(unit.files[1].failures[0].line, 4, 'the assertion line inside the suite file');
  assert.deepEqual([unit.totals.files, unit.totals.tests, unit.totals.pass, unit.totals.fail], [2, 4, 3, 1]);
  assert.equal(report.partial, true);
  assert.equal(report.stages.find((s) => s.id === 'hygiene').status, 'skipped');
  assert.equal(report.stages.find((s) => s.id === 'integrity').status, 'pass', 'the failing suite wrote nothing into the tree, and the tree check still ran');
  assert.equal(report.stages.find((s) => s.id === 'integrity').changes.length, 0);
  assert.match(r.stdout, /"tool": "rop6-gate"/);
});

test('rop6-gate cli: the same failure allowlisted by file, test and line is known-red and exits 0; a fixed suite makes the entry stale', { skip: !GIT_OK, timeout: 240000 }, () => {
  const entry = { id: 'fixture-broken', kind: 'unit', file: 'tests/rop6-red.test.js', test: 'broken thing', line: 4, why: 'fixture failure' };
  const a = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-red.test.js': FAILING }, knownRed: [entry] });
  const red = runWt(a.wt, a.cfg, ['--only', 'unit']);
  assert.equal(red.r.status, 0, red.r.stderr);
  assert.equal(red.report.overall.status, 'PASS');
  assert.deepEqual(red.report.knownRedMatches.map((k) => [k.entry, k.where]), [['fixture-broken', 'tests/rop6-red.test.js']]);
  assert.equal(red.report.stages.find((s) => s.id === 'unit').files[1].status, 'known-red');
  assert.deepEqual(red.report.staleKnownRed, []);
  const moved = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-red.test.js': FAILING }, knownRed: [{ ...entry, line: 9 }] });
  assert.equal(runWt(moved.wt, moved.cfg, ['--only', 'unit']).r.status, 1, 'the failure is at another line: red');
  const fixed = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-red.test.js': PASSING }, knownRed: [entry] });
  const s = runWt(fixed.wt, fixed.cfg, ['--only', 'unit']);
  assert.equal(s.r.status, 0);
  assert.deepEqual(s.report.staleKnownRed.map((x) => x.id), ['fixture-broken']);
});

test('rop6-gate cli: the verifier\'s injected catch-all (testPattern ".") is refused with exit 2 before anything runs - the deliberate failure can no longer pass as known-red (V-GT MF1)', { skip: !GIT_OK, timeout: 240000 }, () => {
  // V-GT v2-inj-kr-broad, verbatim: at 3d717dbb this entry turned the failure KNOWN-RED and the gate exited 0
  const broad = { id: 'zz-broad', kind: 'unit', file: 'tests/rop6-zz-vgt2.test.js', testPattern: '.', why: 'V-GT injection: hides any failure of the file' };
  const a = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-zz-vgt2.test.js': FAILING }, knownRed: [broad] });
  const res = runWt(a.wt, a.cfg, ['--only', 'unit']);
  assert.equal(res.r.status, 2, res.r.stderr);
  assert.match(res.r.stderr, /config error: known-red: entries\[0\] \(zz-broad\)/);
  assert.match(res.r.stderr, /testPattern "\." matches the unrelated probe/);
  assert.equal(res.report, null, 'nothing ran, so there is no report that could read green');
  // without the entry the same failure is an ordinary red that names the test
  const b = makeWorktree({ suites: { 'rop6-green.test.js': PASSING, 'rop6-zz-vgt2.test.js': FAILING } });
  const red = runWt(b.wt, b.cfg, ['--only', 'unit']);
  assert.equal(red.r.status, 1, red.r.stderr);
  const file = red.report.stages.find((s) => s.id === 'unit').files.find((f) => f.path === 'tests/rop6-zz-vgt2.test.js');
  assert.equal(file.status, 'fail');
  assert.deepEqual(file.failures.map((f) => [f.name, f.line]), [['broken thing', 4]]);
});

// V2-GT mustFix end to end: the helper assertion sits at line 3 of its suite,
// so both failures report line 3 - the line-only entry would hide both.
const KR_HELPER_SUITE = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nfunction check(v) { assert.equal(v, 2); }\ntest('known broken', () => { check(1); });\ntest('other victim', () => { check(1); });\n";
const KR_DUPNAME_SUITE = "import { describe, test } from 'node:test';\nimport assert from 'node:assert/strict';\ndescribe('outer A', () => { test('same name', () => { assert.equal(1, 2); }); });\ndescribe('outer B', () => { test('same name', () => { assert.equal(1, 3); }); });\n";

test('rop6-gate V2-GT cli: the verifier injections end to end - a line-only entry is refused (exit 2), a full-path entry leaves the other failure red (exit 1)', { skip: !GIT_OK, timeout: 240000 }, () => {
  const suites = { 'rop6-kr-helper.test.js': KR_HELPER_SUITE, 'rop6-kr-dupname.test.js': KR_DUPNAME_SUITE };
  const lineOnly = makeWorktree({ suites, knownRed: [{ id: 'kr-line', kind: 'unit', file: 'tests/rop6-kr-helper.test.js', line: 3, why: 'V2-GT injection mirror' }] });
  const refused = runWt(lineOnly.wt, lineOnly.cfg, ['--only', 'unit']);
  assert.equal(refused.r.status, 2, refused.r.stderr);
  assert.match(refused.r.stderr, /needs the failure by its literal full test name/);
  assert.equal(refused.report, null, 'nothing ran, so there is no report that could read green');
  const one = makeWorktree({ suites, knownRed: [{ id: 'kr-one', kind: 'unit', file: 'tests/rop6-kr-helper.test.js', test: 'known broken', line: 3, why: 'x' }] });
  const red = runWt(one.wt, one.cfg, ['--only', 'tests/rop6-kr-helper.test.js']);
  assert.equal(red.r.status, 1, red.r.stderr);
  const helper = red.report.stages.find((s) => s.id === 'unit').files.find((f) => f.path === 'tests/rop6-kr-helper.test.js');
  assert.equal(helper.status, 'fail');
  assert.deepEqual(helper.knownRed.map((k) => [k.test, k.line]), [['known broken', 3]]);
  assert.deepEqual(helper.failures.map((f) => [f.name, f.line]), [['other victim', 3]]);
  const dup = makeWorktree({ suites, knownRed: [{ id: 'kr-dup-a', kind: 'unit', file: 'tests/rop6-kr-dupname.test.js', test: 'outer A > same name', why: 'x' }] });
  const red2 = runWt(dup.wt, dup.cfg, ['--only', 'tests/rop6-kr-dupname.test.js']);
  assert.equal(red2.r.status, 1, red2.r.stderr);
  const dupfile = red2.report.stages.find((s) => s.id === 'unit').files.find((f) => f.path === 'tests/rop6-kr-dupname.test.js');
  assert.equal(dupfile.status, 'fail');
  assert.deepEqual(dupfile.knownRed.map((k) => k.test), ['outer A > same name']);
  assert.deepEqual(dupfile.failures.map((f) => f.name), ['outer B > same name']);
});

test('rop6-gate cli: a configured suite that does not exist is red, and --only with a suite name runs just that suite', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({ suites: { 'rop6-green.test.js': PASSING }, lanes: { named: ['tests/named-missing.test.js'] } });
  const all = runWt(wt, cfg, ['--only', 'unit']);
  assert.equal(all.r.status, 1);
  assert.deepEqual(all.report.stages.find((s) => s.id === 'unit').files.map((f) => [f.path, f.status]), [['tests/rop6-green.test.js', 'pass'], ['tests/named-missing.test.js', 'missing']]);
  const one = runWt(wt, cfg, ['--only', 'rop6-green']);
  assert.equal(one.r.status, 0, one.r.stderr);
  assert.deepEqual(one.report.stages.find((s) => s.id === 'unit').files.map((f) => f.path), ['tests/rop6-green.test.js']);
  assert.equal(one.report.selection.unitFiles, 1);
});

const FAKE_MODULES = {
  'tests/headless/rop6-cases.mjs': [{ id: 'rop6-one', tags: ['a'] }, { id: 'rop6-two', tags: ['b'] }],
  'tests/headless/rop6-extra-cases.mjs': [{ id: 'extra-x' }, { id: 'extra-y', failAlways: true, failure: 'boom in y' }],
  'tests/headless/rop6-drift-cases.mjs': [{ id: 'drift-a' }],
  'tests/headless/rop6-narrow-cases.mjs': [{ id: 'narrow-a' }, { id: 'other-b' }],
  'tests/headless/cases.mjs': [{ id: 'smoke-one' }, { id: 'smoke-two' }, { id: 'smoke-one-and-more' }],
};

test('rop6-gate cli: browser lanes run one after another through the runner with --workers 1 and their own --out; results come from report.json', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({
    behavior: { modules: FAKE_MODULES, driftOnAttempts: {} },
    headless: ['rop6-cases.mjs', 'rop6-extra-cases.mjs', 'cases.mjs'],
    lanes: {
      browser: [{ id: 'desktop', title: 'd', module: 'tests/headless/rop6-cases.mjs', filter: 'rop6-' }],
      smoke: [{ id: 'one', title: 's', module: 'tests/headless/cases.mjs', filter: '^smoke-one ', partial: true, why: 'w' }],
    },
  });
  const res = runWt(wt, cfg, ['--only', 'browser,smoke']);
  assert.equal(res.r.status, 1, 'the extra lane has a failing case, so the gate is red');
  const b = res.report.stages.find((s) => s.id === 'browser');
  assert.deepEqual(b.lanes.map((l) => [l.id, l.status, l.counts.pass, l.counts.total, l.plannedCases, l.moduleCases]), [
    ['desktop', 'pass', 2, 2, 2, 2], ['extra', 'fail', 1, 2, 2, 2],
  ]);
  assert.equal(res.report.overall.status, 'FAIL');
  const extra = b.lanes[1];
  assert.deepEqual(extra.failures, [{ id: 'extra-y', text: 'boom in y' }]);
  assert.equal(extra.source, 'discovered+default-filter');
  assert.ok(existsSync(join(extra.reportDir, 'report.json')), 'the --out the gate asked for');
  const s = res.report.stages.find((x) => x.id === 'smoke');
  assert.deepEqual(s.lanes.map((l) => [l.id, l.status, l.counts.total, l.plannedCases, l.moduleCases, l.filterNote]), [['one', 'pass', 1, 1, 3, 'filter selects 1 of 3 case(s)']]);
  assert.match(res.r.stderr, /lane desktop: tests\/headless\/rop6-cases\.mjs --filter "rop6-" \(2 case\(s\)/);
  assert.match(res.r.stderr, /\| PASS rop6-one/);
});

test('rop6-gate cli: a lane that selects a subset without saying partial is an error; a lane with no cases and a missing module are errors', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({
    behavior: { modules: FAKE_MODULES },
    headless: ['rop6-narrow-cases.mjs'],
    lanes: { moduleFilters: { 'rop6-narrow-cases.mjs': '^narrow-' }, browser: [{ id: 'gone', module: 'tests/headless/rop6-gone.mjs', filter: '.' }, { id: 'none', module: 'tests/headless/rop6-cases.mjs', filter: 'zzz' }] },
  });
  put(wt, 'tests/headless/rop6-cases.mjs', 'export const cases = [];\n');
  const res = runWt(wt, cfg, ['--only', 'browser']);
  assert.equal(res.r.status, 1);
  const lanes = res.report.stages.find((s) => s.id === 'browser').lanes;
  assert.deepEqual(lanes.map((l) => [l.id, l.status]), [['gone', 'error'], ['none', 'error'], ['narrow', 'error']]);
  assert.match(lanes[0].notes[0], /does not exist/);
  assert.match(lanes[1].notes[0], /selects 0 of 2 case\(s\)/);
  assert.match(lanes[2].notes[0], /selects only 1 of 2 case\(s\).*mark the lane partial/);
  assert.equal(res.report.overall.status, 'INCOMPLETE');
});

test('rop6-gate cli: a drift-only INCOMPLETE is re-run once and both attempts are reported; --drift-retries 0 leaves it INCOMPLETE', { skip: !GIT_OK, timeout: 240000 }, () => {
  const setup = () => makeWorktree({
    behavior: { modules: FAKE_MODULES, driftOnAttempts: { 'tests/headless/rop6-drift-cases.mjs': [1] } },
    headless: ['rop6-drift-cases.mjs'],
    lanes: { browser: [] },
  });
  const a = setup();
  const again = runWt(a.wt, a.cfg, ['--only', 'drift']);
  assert.equal(again.r.status, 0, again.r.stderr);
  const lane = again.report.stages.find((s) => s.id === 'browser').lanes[0];
  assert.equal(lane.status, 'pass');
  assert.deepEqual(lane.attempts.map((x) => [x.attempt, x.status]), [[1, 'incomplete'], [2, 'pass']]);
  assert.match(lane.attempts[0].reportDir, /drift$/);
  assert.match(lane.attempts[1].reportDir, /drift-rerun1$/);
  assert.match(again.r.stderr, /only the drift gate failed/);
  const b = setup();
  const once = runWt(b.wt, b.cfg, ['--only', 'drift', '--drift-retries', '0']);
  assert.equal(once.r.status, 1);
  assert.equal(once.report.stages.find((s) => s.id === 'browser').lanes[0].status, 'incomplete');
  assert.equal(once.report.overall.status, 'INCOMPLETE');
  const c = makeWorktree({
    behavior: { modules: FAKE_MODULES, driftOnAttempts: { 'tests/headless/rop6-drift-cases.mjs': [1, 2] } },
    headless: ['rop6-drift-cases.mjs'],
  });
  const twice = runWt(c.wt, c.cfg, ['--only', 'drift']);
  assert.equal(twice.report.stages.find((s) => s.id === 'browser').lanes[0].attempts.length, 2, 'one re-run, not a loop');
  assert.equal(twice.r.status, 1);
});

test('rop6-gate cli: a failing case that is allowlisted by lane, case and text is known-red; the pages lane is opt-in and blocked without dist/', { skip: !GIT_OK, timeout: 240000 }, () => {
  const entry = { id: 'y-known', kind: 'case', lane: 'extra', caseId: 'extra-y', errorPattern: 'boom', why: 'fixture' };
  const { wt, cfg } = makeWorktree({
    suites: { 'rop6-build.test.js': PASSING },
    behavior: { modules: { ...FAKE_MODULES, 'tests/headless/rop6-pages.mjs': [{ id: 'rop6-pages-a' }] } },
    headless: ['rop6-extra-cases.mjs', 'rop6-pages.mjs'],
    knownRed: [entry],
    lanes: { browser: [{ id: 'pages', module: 'tests/headless/rop6-pages.mjs', filter: 'rop6-', optIn: 'pages', requires: ['dist/assets6/manifest.json'], requiresPass: ['tests/rop6-build.test.js'] }] },
  });
  const res = runWt(wt, cfg, ['--only', 'browser']);
  assert.equal(res.r.status, 0, res.r.stderr);
  const lanes = res.report.stages.find((s) => s.id === 'browser').lanes;
  assert.deepEqual(lanes.map((l) => [l.id, l.status]), [['extra', 'known-red']], 'pages is not run without --pages');
  assert.equal(lanes[0].failures[0].knownRed, 'y-known');
  assert.deepEqual(res.report.knownRedMatches.map((k) => [k.stage, k.where, k.entry]), [['browser', 'extra:extra-y', 'y-known']]);
  const pages = runWt(wt, cfg, ['--only', 'browser', '--pages']);
  assert.equal(pages.r.status, 1);
  const p = pages.report.stages.find((s) => s.id === 'browser').lanes.find((l) => l.id === 'pages');
  assert.equal(p.status, 'blocked');
  assert.match(p.notes[0], /dist\/assets6\/manifest\.json is missing.*never builds/);
  assert.equal(pages.report.overall.status, 'INCOMPLETE');
  put(wt, 'dist/assets6/manifest.json', '{}');
  const built = runWt(wt, cfg, ['--only', 'pages']);
  assert.equal(built.r.status, 0, built.r.stderr);
  assert.equal(built.report.stages.find((s) => s.id === 'browser').lanes[0].status, 'pass');
  assert.equal(built.report.environment.dist.built, true);
  // the build suite ran in THIS run and failed: dist/ may be half written, so the lane refuses to test it
  put(wt, 'tests/rop6-build.test.js', FAILING);
  const broken = runWt(wt, cfg, ['--only', 'unit,pages']);
  assert.equal(broken.r.status, 1);
  const bl = broken.report.stages.find((s) => s.id === 'browser').lanes[0];
  assert.equal(bl.status, 'blocked');
  assert.match(bl.notes[0], /tests\/rop6-build\.test\.js did not pass in this run \(fail\)/);
  put(wt, 'tests/rop6-build.test.js', PASSING);
  const fixedBuild = runWt(wt, cfg, ['--only', 'unit,pages']);
  assert.equal(fixedBuild.r.status, 0, fixedBuild.r.stderr);
  assert.equal(fixedBuild.report.stages.find((s) => s.id === 'browser').lanes[0].status, 'pass');
});

// fails the first time it is run and passes afterwards (the run count lives outside the worktree)
const FLAKY_ONCE = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { existsSync, readFileSync, writeFileSync } from 'node:fs';\nimport { join } from 'node:path';\nconst f = join(process.env.GT_MARK_DIR, 'flaky-count');\nconst n = existsSync(f) ? Number(readFileSync(f, 'utf8')) : 0;\nwriteFileSync(f, String(n + 1));\ntest('passes from the second run on', () => { assert.ok(n >= 1, 'first run fails'); });\n";

test('rop6-gate cli: --unit-retries re-runs a failed suite and reports one that only passes on a retry as FLAKY; without the flag it is red', { skip: !GIT_OK, timeout: 240000 }, () => {
  const run = (suites, args) => {
    const marks = tmp();
    const { wt, cfg } = makeWorktree({ suites });
    process.env.GT_MARK_DIR = marks;
    try {
      return runWt(wt, cfg, ['--only', 'unit', ...args]);
    } finally {
      delete process.env.GT_MARK_DIR;
    }
  };
  const fileOf = (res, name) => res.report.stages.find((s) => s.id === 'unit').files.find((f) => f.path.endsWith(name));
  const strict = run({ 'rop6-flaky.test.js': FLAKY_ONCE, 'rop6-green.test.js': PASSING }, []);
  assert.equal(strict.r.status, 1, 'strict by default');
  assert.equal(fileOf(strict, 'flaky.test.js').status, 'fail');
  assert.deepEqual(strict.report.flaky, []);
  const retried = run({ 'rop6-flaky.test.js': FLAKY_ONCE, 'rop6-green.test.js': PASSING }, ['--unit-retries', '1']);
  assert.equal(retried.r.status, 0, retried.r.stderr);
  const flaky = fileOf(retried, 'flaky.test.js');
  assert.equal(flaky.status, 'pass');
  assert.equal(flaky.flaky, true);
  assert.deepEqual(flaky.attempts.map((a) => [a.attempt, a.status]), [[1, 'fail'], [2, 'pass']]);
  assert.equal(fileOf(retried, 'green.test.js').attempts, undefined, 'a suite that passed first time has no attempt list');
  assert.deepEqual(retried.report.flaky.map((x) => [x.stage, x.where, x.attempts]), [['unit', 'tests/rop6-flaky.test.js', ['fail', 'pass']]]);
  assert.deepEqual(retried.report.selection.retries, { unit: 1, lane: 0, drift: 1 });
  assert.match(retried.r.stderr, /unit RETRY tests\/rop6-flaky\.test\.js: attempt 1 ended fail/);
  assert.ok(existsSync(join(retried.out, 'unit', 'tests__rop6-flaky.test.js.attempt2.tap')), 'the second attempt keeps its own TAP');
  const text = readFileSync(join(retried.out, 'gate-report.txt'), 'utf8');
  assert.match(text, /rop6-flaky\.test\.js +PASS +1\/1 .*2 attempts \(fail -> pass\)/);
  assert.match(text, /FLAKY unit tests\/rop6-flaky\.test\.js: passed only after a retry \(fail -> pass\)/);
  // a suite that keeps failing stays red after its retries, every attempt reported, and is not flaky
  const always = run({ 'rop6-red.test.js': FAILING }, ['--unit-retries', '2']);
  assert.equal(always.r.status, 1);
  const red = fileOf(always, 'red.test.js');
  assert.equal(red.status, 'fail');
  assert.deepEqual(red.attempts.map((a) => a.status), ['fail', 'fail', 'fail']);
  assert.equal(red.flaky, false);
  assert.deepEqual(always.report.flaky, []);
});

test('rop6-gate cli: --lane-retries re-runs a failed lane and reports one that only passes on a retry as FLAKY; without the flag it is red', { skip: !GIT_OK, timeout: 240000 }, () => {
  const behavior = { modules: { 'tests/headless/rop6-cases.mjs': [{ id: 'rop6-one' }, { id: 'rop6-two', failOnAttempt: [1], failure: 'race lost' }] } };
  const setup = () => makeWorktree({ behavior, headless: ['rop6-cases.mjs'], lanes: { browser: [{ id: 'desktop', module: 'tests/headless/rop6-cases.mjs', filter: 'rop6-' }] } });
  const laneOf = (res) => res.report.stages.find((s) => s.id === 'browser').lanes[0];
  const a = setup();
  const strict = runWt(a.wt, a.cfg, ['--only', 'desktop']);
  assert.equal(strict.r.status, 1, 'strict by default');
  assert.equal(laneOf(strict).status, 'fail');
  assert.equal(laneOf(strict).flaky, false);
  const b = setup();
  const retried = runWt(b.wt, b.cfg, ['--only', 'desktop', '--lane-retries', '1']);
  assert.equal(retried.r.status, 0, retried.r.stderr);
  const lane = laneOf(retried);
  assert.equal(lane.status, 'pass');
  assert.equal(lane.flaky, true);
  assert.deepEqual(lane.attempts.map((x) => [x.attempt, x.status]), [[1, 'fail'], [2, 'pass']]);
  assert.match(lane.attempts[0].reportDir, /desktop$/);
  assert.match(lane.attempts[1].reportDir, /desktop-rerun1$/);
  assert.deepEqual(lane.attempts[0].failures.map((x) => x.id), ['rop6-two']);
  assert.deepEqual(retried.report.flaky.map((x) => [x.stage, x.where, x.attempts]), [['browser', 'desktop', ['fail', 'pass']]]);
  assert.match(retried.report.flaky[0].firstFailure, /rop6-two: race lost/);
  assert.match(retried.r.stderr, /lane desktop: attempt 1 ended fail \(rop6-two\) - running the lane again/);
  const text = readFileSync(join(retried.out, 'gate-report.txt'), 'utf8');
  assert.match(text, /FLAKY browser desktop: passed only after a retry \(fail -> pass\); first failure: rop6-two: race lost/);
  assert.match(text, /2 attempts \(fail -> pass\)/);
});

// a suite that sleeps and records when it started and finished (outside the worktree)
const sleeper = (name, ms) => `import test from 'node:test';\nimport { writeFileSync } from 'node:fs';\nimport { join } from 'node:path';\ntest('${name}', async () => { const t0 = Date.now(); await new Promise((r) => setTimeout(r, ${ms})); writeFileSync(join(process.env.GT_MARK_DIR, '${name}.json'), JSON.stringify({ t0, t1: Date.now() })); });\n`;

test('rop6-gate cli: an exclusive suite runs alone before the pool starts; the other suites then run side by side', { skip: !GIT_OK, timeout: 240000 }, () => {
  const marks = tmp();
  const { wt, cfg } = makeWorktree({
    suites: { 'rop6-alpha.test.js': sleeper('alpha', 4000), 'rop6-beta.test.js': sleeper('beta', 4000), 'rop6-gamma.test.js': sleeper('gamma', 300) },
    lanes: { exclusive: ['tests/rop6-gamma.test.js'] },
  });
  process.env.GT_MARK_DIR = marks;
  let res;
  try {
    res = runWt(wt, cfg, ['--only', 'unit']);
  } finally {
    delete process.env.GT_MARK_DIR;
  }
  assert.equal(res.r.status, 0, res.r.stderr);
  const mark = (n) => JSON.parse(readFileSync(join(marks, `${n}.json`), 'utf8'));
  const [alpha, beta, gamma] = [mark('alpha'), mark('beta'), mark('gamma')];
  assert.ok(gamma.t1 <= Math.min(alpha.t0, beta.t0), 'the exclusive suite had finished before any other suite started');
  assert.ok(alpha.t0 < beta.t1 && beta.t0 < alpha.t1, 'the pool runs the remaining suites in parallel');
  assert.match(res.r.stderr, /unit: tests\/rop6-gamma\.test\.js runs alone first/);
  assert.deepEqual(res.report.stages.find((s) => s.id === 'unit').files.map((f) => [f.path, f.status]), [
    ['tests/rop6-alpha.test.js', 'pass'], ['tests/rop6-beta.test.js', 'pass'], ['tests/rop6-gamma.test.js', 'pass'],
  ], 'the report keeps the list order');
});

test('rop6-gate cli: a green suite that writes into the tree makes the whole run INCOMPLETE and names the path (the tree must be left as found)', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({ suites: { 'rop6-litter.test.js': LITTER } });
  const res = runWt(wt, cfg, ['--only', 'unit']);
  assert.equal(res.report.stages.find((s) => s.id === 'unit').status, 'pass', 'the suite itself is green');
  const integ = res.report.stages.find((s) => s.id === 'integrity');
  assert.equal(integ.status, 'incomplete');
  assert.deepEqual(integ.changes.map((c) => [c.path, c.before]), [['stray-output.txt', null]]);
  assert.equal(res.report.overall.status, 'INCOMPLETE');
  assert.equal(res.r.status, 1);
  assert.match(res.r.stderr, /integrity INCOMPLETE: the working tree changed while the gate ran \(1 path\(s\)\)/);
  const text = readFileSync(join(res.out, 'gate-report.txt'), 'utf8');
  assert.match(text, /INTEGRITY stray-output\.txt: new -> [0-9a-f]{8}/);
  assert.match(text, /integrity +working tree +INCOMPLETE/);
});

const RESTAGE = "import test from 'node:test';\nimport { writeFileSync } from 'node:fs';\ntest('green but rewrites a staged asset in place', () => { writeFileSync('public/assets6/x.bin', 'XXXX'); });\n";

test('rop6-gate cli: a green suite that rewrites a gitignored staged asset in place (git status cannot see it) makes the run INCOMPLETE and names the file', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({ suites: { 'rop6-restage.test.js': RESTAGE } });
  put(wt, '.gitignore', '.analysis/\nfake-count-*.txt\npublic/assets6/\n');
  put(wt, 'public/assets6/x.bin', 'xxxx');
  put(wt, 'public/assets6/keep.bin', 'kk');
  commitAll(wt, 'the staged tree is ignored, as in the real repo', { sha: false });
  assert.equal(git(wt, 'status', '--porcelain'), '', 'git lists nothing: the asset tree is ignored');
  const res = runWt(wt, cfg, ['--only', 'unit']);
  assert.equal(res.report.stages.find((s) => s.id === 'unit').status, 'pass', 'the suite itself is green');
  const integ = res.report.stages.find((s) => s.id === 'integrity');
  assert.equal(integ.status, 'incomplete');
  assert.equal(integ.assetsWatched, 2);
  assert.deepEqual(integ.changes.map((c) => [c.path, c.kind]), [['public/assets6/x.bin', 'assets']]);
  assert.equal(res.report.overall.status, 'INCOMPLETE');
  assert.equal(res.r.status, 1);
  const text = readFileSync(join(res.out, 'gate-report.txt'), 'utf8');
  assert.match(text, /INTEGRITY public\/assets6\/x\.bin: mtime moved \(staged asset tree, shared by hard links: restaged\?\)/);
});

test('rop6-gate cli: --no-browser skips stages 3 and 4, --fail-fast stops after the first red stage, --list plans without running', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({
    suites: { 'rop6-red.test.js': FAILING },
    behavior: { modules: FAKE_MODULES },
    headless: ['rop6-extra-cases.mjs'],
  });
  const nb = runWt(wt, cfg, ['--only', 'unit', '--no-browser']);
  assert.equal(nb.report.stages.find((s) => s.id === 'browser').status, 'skipped');
  const ff = runWt(wt, cfg, ['--fail-fast']);
  assert.equal(ff.r.status, 1);
  const st = Object.fromEntries(ff.report.stages.map((s) => [s.id, s.status]));
  assert.deepEqual(st, { hygiene: 'pass', unit: 'fail', browser: 'skipped', smoke: 'skipped', integrity: 'pass' });
  assert.match(ff.report.stages.find((s) => s.id === 'browser').note, /fail-fast/);
  const list = runGate(['--worktree', wt, '--config-dir', cfg, '--list']);
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /unit: 1 suite\(s\), 4 in parallel/);
  assert.match(list.stdout, /extra: tests\/headless\/rop6-extra-cases\.mjs \/\.\/ -> 2 of 2 case\(s\) \[discovered\+default-filter\]/);
  assert.match(list.stdout, /known-red entries: \(none\)/);
  assert.equal(existsSync(join(wt, '.analysis', 'qa')), false, '--list creates no output directory');
});

test('rop6-gate cli: the gate writes only under its output directory - the worktree is byte-identical afterwards - and leaves no child behind', { skip: !GIT_OK, timeout: 240000 }, () => {
  const { wt, cfg } = makeWorktree({ suites: { 'rop6-green.test.js': PASSING }, behavior: { modules: FAKE_MODULES }, headless: ['rop6-extra-cases.mjs'] });
  const before = git(wt, 'status', '--porcelain', '--ignored');
  const res = runWt(wt, cfg, [], { sweep: true });
  assert.ok(res.report, res.r.stderr);
  const after = git(wt, 'status', '--porcelain', '--ignored');
  const gen = (s) => s.split('\n').filter((l) => !/\.analysis\/|fake-count-/.test(l)).join('\n');
  assert.equal(gen(after), gen(before), 'nothing outside .analysis (and the fake runner counter) changed');
  assert.deepEqual(res.report.leaks, []);
  for (const f of ['gate-report.json', 'gate-report.txt', 'gate.log']) assert.ok(existsSync(join(res.out, f)), f);
  assert.ok(existsSync(join(res.out, 'unit', 'tests__rop6-green.test.js.tap')), 'the raw TAP of each file is kept');
  assert.match(readFileSync(join(res.out, 'gate-report.txt'), 'utf8'), /^ROP6 GATE/);
  assert.equal(res.report.running, false);
});
