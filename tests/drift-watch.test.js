/** Drift-watch pin (STATIC ONLY — never launches a browser, never runs a
 * lane/chain/sweep, never writes src/ or any other watched path).
 *
 * Question: what does `"drift": []` actually assert? Answer, pinned against
 * scripts/qa-headless.mjs source text plus a re-derivation of its semantics
 * on a temp tree (os.tmpdir — never a watched dir):
 * - the watch set (4 pinned files + 3 recursively walked dirs + files
 *   directly in public/), including the new-file-counts-as-an-edit property;
 * - what is compared (full sha256 per path, 'missing' sentinel) and when
 *   (once before browser launch, once after all cases; never per case);
 * - what is NOT watched (verified on disk + in source, not copied);
 * - why a HEAD advance mid-run is harmless by mechanism (gitHead is recorded,
 *   never gated on);
 * - the pack-1 certification criterion from certified.json and the run-level
 *   PASS gate. Case-level PASS semantics (throw flips to FAIL, evidence never
 *   flips it, observedEndingsLive runner-computed, no --require-ending) are
 *   pinned by tests/rop1-chain-asserts.test.js and are NOT re-asserted here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(join(ROOT, rel), 'utf8');
const runner = () => read('scripts/qa-headless.mjs');
const exists = (rel) => fs.existsSync(join(ROOT, rel));

const WATCH = JSON.parse(read('tests/fixtures/drift-watch/watch-set.json'));

function collectBody(src) {
  const start = src.indexOf('async function collectFingerprintPaths() {');
  assert.ok(start >= 0, 'collectFingerprintPaths defined');
  const end = src.indexOf('\n}\n', start);
  assert.ok(end > start, 'collectFingerprintPaths body ends');
  return src.slice(start, end);
}

test('watch set: exact four pinned files, no paraphrase', () => {
  const src = runner();
  assert.ok(
    src.includes(
      "const rels = ['package.json', 'package-lock.json', 'scripts/qa-headless.mjs', 'scripts/qa-maintain.mjs'];",
    ),
    'exact rels line present verbatim',
  );
  assert.deepEqual(WATCH.rels, [
    'package.json',
    'package-lock.json',
    'scripts/qa-headless.mjs',
    'scripts/qa-maintain.mjs',
  ]);
});

test('watch set: exact three recursively walked dirs', () => {
  const src = runner();
  for (const d of ["join(ROOT, 'src')", "join(ROOT, 'tests', 'headless')", "join(ROOT, 'public', 'assets')"]) {
    assert.ok(src.includes(d), `walked dir pinned: ${d}`);
  }
  assert.deepEqual(WATCH.dirs, ['src', 'tests/headless', 'public/assets']);
  // walkAllFiles recurses into subdirectories (not top-level only).
  assert.ok(
    src.includes('if (e.isDirectory()) await walkAllFiles(abs, out, budget);'),
    'walkAllFiles recursion quoted: every file under a watched dir is listed',
  );
});

test('watch set: public/ top-level rule is files-only and non-recursive', () => {
  const src = runner();
  assert.ok(
    src.includes("const pubTop = await readdir(join(ROOT, 'public'), { withFileTypes: true }).catch(() => []);"),
    'public/ listed non-recursively (single readdir)',
  );
  assert.ok(src.includes('if (e.isFile()) rels.push(`public/${e.name}`);'), 'only files, never subdirs');
  const body = collectBody(src);
  assert.ok(!body.includes('walkAllFiles(join(ROOT'), 'public/ itself is never walked');
  assert.equal(WATCH.publicTopRule.includes('top level only'), true, 'fixture states the rule');
});

// --- Re-derived semantics on a temp tree (mirrors walkAllFiles +
// snapshotFingerprints + diffFingerprints, never touching watched paths). ---
function walkSync(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, e.name);
    if (e.isDirectory()) walkSync(abs, out);
    else if (e.isFile()) out.push(abs);
  }
}
function snap(root, rels) {
  const out = {};
  for (const rel of rels) {
    try {
      out[rel] = `sha256:${createHash('sha256').update(fs.readFileSync(join(root, rel))).digest('hex')}`;
    } catch {
      out[rel] = 'missing';
    }
  }
  return out;
}
function diff(before, after) {
  const changed = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] !== after[key]) changed.push({ file: key, before: before[key] ?? 'absent', after: after[key] ?? 'absent' });
  }
  return changed.sort((a, b) => (a.file < b.file ? -1 : 1));
}
function makeTree() {
  const root = fs.mkdtempSync(join(os.tmpdir(), 'drift-watch-'));
  fs.mkdirSync(join(root, 'src', 'sub'), { recursive: true });
  fs.writeFileSync(join(root, 'src', 'a.js'), 'v1');
  return root;
}

test('new file inside a watched dir counts exactly like an edit', () => {
  const root = makeTree();
  try {
    const before = snap(root, ['src/a.js']);
    fs.writeFileSync(join(root, 'src', 'sub', 'new.js'), 'brand new');
    const found = [];
    walkSync(join(root, 'src'), found);
    const rels = found.map((f) => f.slice(root.length + 1).split(sep).join('/'));
    assert.ok(rels.includes('src/sub/new.js'), 'recursive walk picks up the new file');
    const after = snap(root, ['src/a.js', 'src/sub/new.js']);
    const d = diff(before, after);
    assert.equal(d.length, 1, 'exactly one drift entry');
    assert.equal(d[0].file, 'src/sub/new.js');
    assert.equal(d[0].before, 'absent', 'new file diffs as absent->hash, like an edit');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('changed-and-changed-back during a run registers NOTHING', () => {
  const root = makeTree();
  try {
    const before = snap(root, ['src/a.js']);
    fs.writeFileSync(join(root, 'src', 'a.js'), 'tampered');
    fs.writeFileSync(join(root, 'src', 'a.js'), 'v1'); // reverted before after-snapshot
    assert.deepEqual(diff(before, snap(root, ['src/a.js'])), [], 'revert is invisible: drift is before-vs-after only');
    fs.writeFileSync(join(root, 'src', 'a.js'), 'tampered'); // left changed
    const d = diff(before, snap(root, ['src/a.js']));
    assert.equal(d.length, 1, 'a change still present at after-snapshot IS drift');
    assert.match(d[0].before, /^sha256:[0-9a-f]{64}$/, 'compared as full sha256');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('drift compares full sha256 per path, sampled twice per run, never per case', () => {
  const src = runner();
  assert.ok(
    src.includes('out[rel] = `sha256:${createHash(\'sha256\').update(data).digest(\'hex\')}`;'),
    'full (not shortened) sha256 quoted',
  );
  assert.ok(src.includes("out[rel] = 'missing';"), "'missing' sentinel for unreadable paths quoted");
  assert.ok(src.includes('async function snapshotFingerprints() {'), 'snapshot fn defined once');
  const calls = src.split('snapshotFingerprints(),').length - 1;
  assert.equal(calls, 2, 'exactly two snapshot call sites per run (before + after)');
  assert.ok(
    src.includes('// Fingerprint BEFORE the run: the version under test is pinned here.'),
    'before-sample comment quoted',
  );
  assert.ok(
    src.includes('// Fingerprint AFTER the run: parallel OpenCode writes during the run are'),
    'after-sample comment quoted',
  );
  const iBefore = src.indexOf('fingerprintsBefore = await withTimeout(');
  const iLaunch = src.indexOf('chromium.launch({ executablePath: chromePath, headless: true }),', iBefore);
  const iAfter = src.indexOf('fingerprintsAfter = await withTimeout(');
  assert.ok(iBefore >= 0 && iLaunch >= 0 && iAfter >= 0, 'all three anchors present');
  assert.ok(iBefore < iLaunch && iLaunch < iAfter, 'before-snapshot precedes launch precedes after-snapshot');
  assert.ok(
    src.includes('drift = diffFingerprints(fingerprintsBefore, fingerprintsAfter);'),
    'drift is the before-vs-after diff, nothing else',
  );
  // A change landing any time after the before-snapshot (including the gap
  // before the first case) is caught, because only the after state matters.
  const caseStart = src.indexOf('async function runSingleCase');
  const caseEnd = src.indexOf('\nfunction renderMarkdown');
  assert.ok(caseStart >= 0 && caseEnd > caseStart, 'runSingleCase bounds found');
  const caseBody = src.slice(caseStart, caseEnd);
  assert.ok(!caseBody.includes('snapshotFingerprints'), 'no per-case sampling');
  assert.ok(!caseBody.includes('drift'), 'no per-case drift check');
});

test('unwatched paths verified on disk and excluded in source (not copied)', () => {
  const body = collectBody(runner());
  for (const p of ['assets2', 'assets3', 'assets4', 'fixtures', '.analysis', 'icons', '.test.js']) {
    assert.ok(!body.includes(p), `collectFingerprintPaths mentions no ${p}`);
  }
  // Each exclusion is real: the path exists, so the test would fail vacuously otherwise.
  for (const p of ['public/assets2', 'public/assets3', 'public/assets4', 'public/icons', 'tests/fixtures', '.analysis']) {
    assert.ok(exists(p), `unwatched path really exists: ${p}`);
  }
  assert.ok(exists('scripts/dev-server.mjs') || fs.readdirSync(join(ROOT, 'scripts')).length > 2, 'scripts/ holds files beyond the two named ones');
  const named = ['package.json', 'package-lock.json', 'scripts/qa-headless.mjs', 'scripts/qa-maintain.mjs'];
  for (const n of named) assert.ok(exists(n), `watched pinned file really exists: ${n}`);
});

test('no unwatched path can affect a pack-1 browser result', () => {
  const src = runner();
  const reg = read('src/game/registry.js');
  assert.ok(reg.includes("dataBase: 'assets/',"), 'pack 1 serves asset bytes only from public/assets/ (watched)');
  // The static server CAN serve unwatched bytes, but a pack-1 run never asks:
  for (const route of ["if (urlPath.startsWith('/assets2/'))", "if (urlPath.startsWith('/assets3/'))", "if (urlPath.startsWith('/assets4/'))"]) {
    assert.ok(src.includes(route), `server route quoted (servable, pack-gated): ${route}`);
  }
  assert.ok(src.includes("if (urlPath.startsWith('/__qa/'))"), '/__qa/ maps to tests/headless (watched)');
  const mapStart = src.indexOf('function mapUrl(urlPath) {');
  const mapEnd = src.indexOf('return undefined; // not found', mapStart);
  assert.ok(mapStart >= 0 && mapEnd > mapStart, 'mapUrl body bounds found');
  const mapBody = src.slice(mapStart, mapEnd);
  assert.ok(!mapBody.includes('scripts'), 'scripts/ (beyond the runner itself) is never served');
  assert.ok(!mapBody.includes('fixtures') && !mapBody.includes('.analysis'), 'tests/fixtures and .analysis are never served');
  assert.ok(!mapBody.includes('.test.js'), 'tests/*.test.js are never served');
  // FINDING (stated, not a failure): public/icons/ is served (/icons/*.png)
  // yet unwatched. No pack-1 case asserts on icon bytes — cases assert canvas,
  // terminal, and profile-bank state — so an icon swap cannot flip a PASS.
  assert.ok(src.includes("if (urlPath.startsWith('/icons/')"), 'icons/ served-but-unwatched caveat quoted');
});

test('HEAD advancing mid-run is harmless by mechanism, not by luck', () => {
  const src = runner();
  assert.ok(src.includes('function gitHead() {'), 'gitHead defined once');
  const uses = src.split(': gitHead(),').length - 1;
  assert.equal(uses, 1, 'gitHead() called exactly once: recorded into the report');
  assert.ok(src.includes('gitHead: gitHead(),'), 'gitHead is a report field, quoted');
  const gateStart = src.indexOf("let status = 'PASS';\n  if (failed.length > 0");
  assert.ok(gateStart >= 0, 'run-level status gate found');
  const gateEnd = src.indexOf('const report = {', gateStart);
  const gate = src.slice(gateStart, gateEnd);
  assert.ok(gate.includes('drift.length'), 'gate decides on drift');
  assert.ok(!gate.includes('gitHead'), 'gate never consults the commit hash');
  assert.ok(
    gate.includes('Source drift during run (${drift.length} file(s) changed); mixed versions prove nothing. INCOMPLETE, never PASS.'),
    'drift branch forces INCOMPLETE, quoted',
  );
});

test('certification criterion pinned: status PASS with drift exactly []', () => {
  const cert = JSON.parse(read('tests/fixtures/certifications/certified.json'));
  // e9ca16f61 "chore(rop1): remove historical validation evidence and start fresh checklist"
  // deliberately removed pack 1's certifiableCriterion, certifiedEndings and its observed runs:
  // the fixture keeps source lane definitions only (same shape rop1-routes-gap pins since
  // d8c8e1ae0). Pin that current shape instead of resurrecting the removed claim.
  assert.deepEqual(Object.keys(cert.pack1).sort(), ['laneByEnding', 'totalEndingLanes'],
    'pack1 keeps lane definitions only; the historical criterion and validation claims are removed');
  assert.equal(Object.hasOwn(cert.pack1, 'certifiableCriterion'), false, 'the removed criterion claim does not come back');
  assert.deepEqual(cert.observedRuns.filter((r) => r.game === 1), [], 'no pack-1 run records are frozen');
  // the packs 2/3 records that remain still rest on status PASS with drift exactly []
  assert.deepEqual(cert.observedRuns.map((r) => r.game).sort(), [2, 3]);
  for (const r of cert.observedRuns) {
    assert.equal(r.status, 'PASS', `${r.filter}: status PASS`);
    assert.equal(r.driftEntries, 0, `${r.filter}: drift empty`);
  }
});

test('run-level PASS gate pinned (case-level PASS lives in rop1-chain-asserts)', () => {
  const src = runner();
  assert.ok(src.includes("let status = 'PASS';\n  if (failed.length > 0 || exitCode !== 0 || results.length === 0) {"), 'run PASS defaults then fails on cases/exit/empty, quoted');
  assert.ok(
    src.includes('`Case exceeded overall budget of ${overallMs}ms (run ${caseTimeoutMs}ms + cleanup ${caseCleanupMs}ms)`'),
    'bounded run+cleanup budget quoted: PASS means run() returned inside it',
  );
  assert.ok(src.includes('details: status === \'PASS\' ? details : null,'), 'evidence ships only on PASS, quoted');
  assert.ok(!collectBody(src).includes('status'), 'drift collector writes no status: a field the runner writes and nothing checks is not evidence');
});
