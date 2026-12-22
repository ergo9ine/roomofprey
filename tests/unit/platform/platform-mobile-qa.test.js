// Consolidated unit suite (6 source files): tests/unit/platform/platform-mobile-qa.test.js
import { describe as __suiteDescribe } from 'node:test';
import { analyzeComplexityAst, buildComplexityBaseline, COMPLEXITY_THRESHOLDS, evaluateComplexityRatchet, exceededMetrics, runComplexityCanary } from '../../../scripts/lib/qa-static-complexity.mjs';
import { selectEslintConcurrency } from '../../../scripts/qa-static.mjs';
import { CHROME_RESTRICTED_PORTS, isChromeRestrictedPort, listenLocalhost } from '../../../scripts/qa-headless.mjs';
import { diffDerived, regenMobileParityMatrix } from '../../fixtures/mobile-parity-matrix/regen.mjs';
import { cases } from '../../headless/cases.mjs';
import { cases as rop4ControlsCases } from '../../headless/rop4-controls.mjs';
import { cases as rop4MobileCases } from '../../headless/rop4-mobile.mjs';
import { cases as rop5MobileCases } from '../../headless/rop5-mobile.mjs';
import { cases as rop6MobileCases } from '../../headless/rop6-mobile.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as __imp_1_createServer } from 'node:http';
import { createRequire } from 'node:module';
import { createServer as __imp_0_createServer } from 'node:net';
import os, { availableParallelism, tmpdir } from 'node:os';
import path, { dirname, join, sep } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/dev-server-range.test.js ---
await __suiteDescribe("dev-server-range", async () => {
  const createServer = __imp_0_createServer;
/** P5-DD (rop5-serve): scripts/dev-server.mjs serves every staged pack root
 * (assets, assets2, assets3, assets4, assets5) and speaks HTTP byte ranges,
 * because Chromium media (audio/video) seeking issues ranged requests that
 * bypass page.route interception and land on the real server. Proof is
 * byte-exact: each response is compared against the staged file's own bytes
 * read straight off disk (회색도시 pack-5 mp3s under public/assets5/).
 * Suite by name: `node --test tests/dev-server-range.test.js`.
 * @module tests/dev-server-range
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

let child;
let baseUrl;
let mp3Name;
let mp3Path;
let mp3Bytes;

before(async () => {
  const audioDir = path.join(ASSETS5, 'audio');
  const mp3s = fs.existsSync(audioDir)
    ? fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3')).sort()
    : [];
  assert.ok(mp3s.length > 0, `a real staged asset is required: run \`node scripts/rop5-stage.mjs\` so public/assets5/audio holds bytes`);
  mp3Name = mp3s[0];
  mp3Path = path.join(audioDir, mp3Name);
  mp3Bytes = fs.readFileSync(mp3Path);
  assert.ok(mp3Bytes.length > 1000, `${mp3Name} is large enough to slice (${mp3Bytes.length})`);
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'dev-server.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const started = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${stderr || 'no stderr'}`)), 5000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Room of Prey:')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early with code ${code}: ${stderr}`));
    });
  });
  assert.ok(started === undefined);
});

after(() => {
  if (child && child.exitCode === null) child.kill();
});

async function get(range, name = mp3Name) {
  const headers = range === undefined ? {} : { Range: range };
  const res = await fetch(`${baseUrl}/assets5/audio/${name}`, { headers });
  const body = Buffer.from(await res.arrayBuffer());
  return { res, body };
}

test('pack-5 audio maps and serves full bytes with Accept-Ranges', async () => {
  const { res, body } = await get(undefined);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'audio/mpeg');
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.equal(res.headers.get('content-length'), String(mp3Bytes.length));
  assert.equal(body.length, mp3Bytes.length);
  assert.equal(body.compare(mp3Bytes), 0);
});

test('closed middle range returns 206 with the file-own bytes', async () => {
  const { res, body } = await get('bytes=100-199');
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 100-199/${mp3Bytes.length}`);
  assert.equal(res.headers.get('accept-ranges'), 'bytes');
  assert.equal(res.headers.get('content-length'), '100');
  assert.equal(body.length, 100);
  assert.equal(body.compare(mp3Bytes.subarray(100, 200)), 0);
});

test('open-ended range runs to end of file', async () => {
  const from = mp3Bytes.length - 500;
  const { res, body } = await get(`bytes=${from}-`);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes ${from}-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(body.compare(mp3Bytes.subarray(from)), 0);
});

test('suffix range keeps the last N bytes', async () => {
  const { res, body } = await get('bytes=-300');
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes ${mp3Bytes.length - 300}-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(body.compare(mp3Bytes.subarray(mp3Bytes.length - 300)), 0);
});

test('first-pos past EOF is 416; oversized suffix clamps to the whole file', async () => {
  const { res, body } = await get(`bytes=${mp3Bytes.length * 10}-`);
  assert.equal(res.status, 416, 'an unsatisfiable first-pos gets 416');
  assert.equal(res.headers.get('content-range'), `bytes */${mp3Bytes.length}`);
  assert.equal(body.length, 0);
  const wide = await get(`bytes=-${mp3Bytes.length * 10}`);
  assert.equal(wide.res.status, 206);
  assert.equal(wide.res.headers.get('content-range'), `bytes 0-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(wide.body.compare(mp3Bytes), 0);
});

test('last-pos past EOF clamps; inverted range is 416', async () => {
  const clamped = await get(`bytes=10-${mp3Bytes.length + 9999}`);
  assert.equal(clamped.res.status, 206);
  assert.equal(clamped.res.headers.get('content-range'), `bytes 10-${mp3Bytes.length - 1}/${mp3Bytes.length}`);
  assert.equal(clamped.body.compare(mp3Bytes.subarray(10)), 0);
  const inverted = await get('bytes=200-100');
  assert.equal(inverted.res.status, 416);
  assert.equal(inverted.res.headers.get('content-range'), `bytes */${mp3Bytes.length}`);
});

test('unparseable and multi-range headers are ignored with a full 200', async () => {
  for (const bad of ['bytes=abc-def', 'bytes=0-9,20-29', 'items=0-10', 'bytes=-']) {
    const { res, body } = await get(bad);
    assert.equal(res.status, 200, `${bad}: full body answer`);
    assert.equal(res.headers.get('content-length'), String(mp3Bytes.length));
    assert.equal(body.compare(mp3Bytes), 0);
  }
});

test('HEAD with a range answers headers only, no body', async () => {
  const res = await fetch(`${baseUrl}/assets5/audio/${mp3Name}`, { method: 'HEAD', headers: { Range: 'bytes=0-49' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 0-49/${mp3Bytes.length}`);
  assert.equal(res.headers.get('content-length'), '50');
  assert.equal(Buffer.from(await res.arrayBuffer()).length, 0);
});

test('/assets5 JSON maps and unknown pack-5 paths still 404', async () => {
  const res = await fetch(`${baseUrl}/assets5/image-index.json`, { headers: { Range: 'bytes=0-1' } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.deepEqual(
    [...Buffer.from(await res.arrayBuffer())],
    [...fs.readFileSync(path.join(ASSETS5, 'image-index.json')).subarray(0, 2)],
    'first two JSON bytes are `{` and `"`',
  );
  const missing = await fetch(`${baseUrl}/assets5/audio/does-not-exist.mp3`);
  assert.equal(missing.status, 404);
  await missing.arrayBuffer();
});
});

// --- tests/drift-watch.test.js ---
await __suiteDescribe("drift-watch", async () => {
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

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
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
  const reg = read('src/game/registry.js') + '\n' + read('src/game/packs/rop1-pack.js');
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
});

// --- tests/mobile-parity-matrix.test.js ---
await __suiteDescribe("mobile-parity-matrix", async () => {
/** Mobile parity MATRIX pin: present-only, never passing (no browser).
 *
 * Ownership: mobile parity job. Static registry asserts only — case ids and
 * contextOptions on the imported case DEFINITIONS, plus source-file existence
 * for BUILT-UNTESTED cells. Never launches a browser, never touches product
 * source or any existing lane file.
 *
 * Thesis: tests/mobile-parity.test.js asserts PRESENCE + phone profile and
 * never asserts a case PASSED a run (it never reads a report). So every cell
 * it backs is ASSERTED-PRESENT-ONLY by construction. The passing set was
 * pinned EMPTY until rop2-select-touch landed — a report-backed case that
 * drives a real tap — and it holds exactly that one cell. If a pack gains/loses a phone case, or a desktop-only
 * gap pin gets mobilised, this file fails loudly instead of letting the
 * matrix go stale. Backed by tests/fixtures/mobile-parity-matrix/matrix.json
 * and analysed in .analysis/mobile-parity.md.
 *
 * Four labels (re-derived 2026-09-18; plain UNCOVERED no longer exists):
 *   ASSERTED-PRESENT-ONLY:<case-id> — phone case exists, passing never read.
 *   BUILT-UNTESTED:<source-files>   — the port implements it, no touch test.
 *   NOT-BUILT:<gap-id|nothing>      — the port cannot do it by touch.
 *   ASSERTED-PASSING:<case-id>      — a case asserts it PASSES by touch.
 *                                     Exactly one today: pack2/select.
 */



const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const byId = (list, id) => list.find((c) => c.id === id);
const allDefs = [...cases, ...rop4MobileCases, ...rop4ControlsCases, ...rop5MobileCases, ...rop6MobileCases];
const findDef = (id) => byId(allDefs, id);

const matrix = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'fixtures', 'mobile-parity-matrix', 'matrix.json'),
  'utf8',
));

/** Phone-profile bar every PRESENT-ONLY cell must clear (parity parity). */
function assertPhoneProfile(id) {
  const c = findDef(id);
  assert.ok(c, `${id} present in the registry`);
  assert.deepEqual(c.contextOptions?.viewport, { width: 390, height: 844 }, `${id}: phone viewport`);
  assert.equal(c.contextOptions?.deviceScaleFactor, 3, `${id}: dsf`);
  assert.equal(c.contextOptions?.isMobile, true, `${id}: isMobile flag`);
  assert.equal(c.contextOptions?.hasTouch, true, `${id}: hasTouch`);
}

test('matrix vocabulary is closed: every cell carries one of the four labels', () => {
  const prefixes = matrix.labelVocabulary;
  assert.ok(Array.isArray(prefixes) && prefixes.length === 4, 'fixture pins four labels');
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      assert.ok(prefixes.some((p) => cell.startsWith(p)),
        `${pack}/${surface}: unknown label ${JSON.stringify(cell)} (stray UNCOVERED?)`);
      n += 1;
    }
  }
  // 2026-09-24 P6-AI: 55 -> 68 — pack 6 joins the grid. It carries the eleven
  // canonical surfaces PLUS its two genuinely-new verdict surfaces (talent, qte)
  // that have real phone-profile cases and no home in the pack-1..5 vocabulary,
  // so its row has 13 cells (11 + talent + qte); the other five packs keep 11.
  // 2026-09-25 P6-AP: 68 -> 69 — pack 6 adds the EPISODE cell (the row tap that
  // starts a goal is now a phone-profile touch proof of its own,
  // rop6-mobile-episode-start-touch); the row is 14 cells (11 + talent + qte +
  // episode).
  // 2026-09-27 P6-AX: the episode cell RE-CITES to
  // rop6-mobile-episode-ladder-touch (episode-start's fresh-template premise
  // was device-false; the ladder case proves the ordinal/clear-gated rows);
  // the new mainmenu-continue case DEEPENS the menu cell — counts unmoved.
  // 2026-09-29 P6-AX §15: backlog DEEPENS dialogue, hud DEEPENS menu,
  // inven DEEPENS inventoryNotebook, mission DEEPENS episode — counts unmoved.
  assert.equal(n, 69, 'packs 1..5 x 11 surfaces (55) + pack 6 x 14 (69) cells');
});

test('matrix present-only cells: each cited case exists on the phone profile', () => {
  const seen = new Set();
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('ASSERTED-PRESENT-ONLY:')) continue;
      const id = cell.slice('ASSERTED-PRESENT-ONLY:'.length);
      assertPhoneProfile(id);
      seen.add(`${pack}/${surface}=${id}`);
    }
  }
  // A move DOWN means a phone case lost its profile (regression); a move UP
  // means a new phone case landed and the matrix was extended deliberately.
  // 2026-09-20: 28 -> 29 — pack1/minigame moved BUILT-UNTESTED ->
  // ASSERTED-PRESENT-ONLY when rop1-dryer-minigame-touch (the phone dryer
  // pixel proof moved out of the static suite) landed.
  // 2026-09-23 P5-X: 29 -> 34 — the pack-5 phone lane adds five cells
  // (boot, fitGeometry, audio, dialogue, save) cited by the four phone-profile
  // cases rop5-mobile-boot-fit/title-touch/scene-touch/save-reload.
  // 2026-09-24 P6-AI: 34 -> 42 — pack 6 adds eight phone-profile present-only
  // cells (dialogue, select, talent, qte, minigame, inventoryNotebook=costume,
  // menu, worldTap=field-tap), each cited by a rop6-mobile render-fixture case
  // riding the full 390x844 phone profile.
  // 2026-09-25 P6-AP: 42 -> 43 — pack 6 adds `episode`
  // (rop6-mobile-episode-start-touch). The ingamemenu-close and talent-finger
  // cases DEEPEN existing cited cells (menu, talent) — a second case for one
  // cell moves no count.
  // 2026-09-27 P6-AX: `episode` re-cites to rop6-mobile-episode-ladder-touch
  // and mainmenu-continue DEEPENS `menu` — 43 unmoved.
  assert.equal(seen.size, 43, `matrix pins exactly 43 present-only cells (got ${seen.size})`);
});

test('matrix built-untested cells: cited sources exist, no phone case serves them', () => {
  // BUILT-UNTESTED = product gap closed, testing gap open. The citation must
  // name files that exist TODAY; the testing gap is pinned by the phone-case
  // scan in the next test. If a cited file is deleted/renamed, this fails so
  // the cell is re-derived instead of pointing at air.
  const phoneIds = new Set(allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id));
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('BUILT-UNTESTED:')) continue;
      n += 1;
      const cite = cell.slice('BUILT-UNTESTED:'.length);
      const files = cite.split('+').filter((s) => s.endsWith('.js'));
      assert.ok(files.length >= 1, `${pack}/${surface}: BUILT-UNTESTED must cite a source file`);
      for (const f of files) {
        assert.ok(fs.existsSync(path.join(ROOT, f)), `${pack}/${surface}: cited build ${f} exists`);
      }
      void phoneIds;
    }
  }
  // A move UP means another surface got built without a test (re-classify);
  // a move DOWN means a phone case landed for it.
  // The whole select row turned over in one session: pack2 graduated OUT to
  // ASSERTED-PASSING, while pack3 and pack4 were built INTO this set and pack1
  // turned out to have been here all along. Note pack3's build is layout and
  // hit-test only -- its draw loop @0x4896c is not ported and
  // paintRoP3SelectPlan throws by design -- so "built" here does not mean
  // "paints".
  // 2026-09-18 re-check (pack-1 select lesson: mechanism, not path): the other
  // twelve NOT-BUILT cells were the same mis-filing at smaller scale — shared
  // host code (pack1 audio/save/dialogue/minigame, pack2/3 fit shell) and
  // pack-scoped modules (rop2/rop3 audio+dialogue, rop3 saves, rop4 minigame
  // host) implement every one. A move back to NOT-BUILT would mean a cited
  // mechanism was removed or proven pack-inapplicable, stated with the
  // disproof — never a quiet relabel.
  // 2026-09-20: 15 -> 14 — pack1/minigame moved to ASSERTED-PRESENT-ONLY
  // (rop1-dryer-minigame-touch), so its build citation left this set.
  // 2026-09-23 P5-X: 14 -> 16 — pack-5 adds select (settled placement +
  // tap-answers-row seam proof, browser mount pending) and menu (runtime
  // form router built + seam enter/leave, browser mount pending).
  // 2026-09-23 P5-AC: 16 -> 17 — pack-5 inventoryNotebook (the collection)
  // moves NOT-BUILT -> BUILT-UNTESTED: a finger-pageable screen (category tabs
  // + page next/prev + select) with the native fill byte-settled, seam case
  // rop5-mobile-collection-touch; the native tab rest layout stays refused.
  // 2026-09-24 P6-AI: 17 -> 22 — pack 6 adds five built-untested cells: boot,
  // fitGeometry, save, audio, skip. Each surface is implemented in src/**/rop6
  // and (boot/save) proven by the DESKTOP browser-live lane rop6-cases.mjs, but
  // has no phone-profile touch case in rop6-mobile.mjs, so it stays built-not-
  // touch-tested. No pack-6 surface among these is NOT-BUILT: every one either
  // rides a phone case or ships in a cited src file.
  assert.equal(n, 22, `matrix pins exactly 22 built-untested cells (got ${n})`);
  assert.equal(matrix.matrix.pack2.select.startsWith('ASSERTED-PASSING:'), true,
    'pack2/select graduated from BUILT-UNTESTED to ASSERTED-PASSING');
  assert.equal(matrix.matrix.pack3.select.startsWith('BUILT-UNTESTED:'), true,
    'pack3/select moved NOT-BUILT -> BUILT-UNTESTED (renderer + tap branch landed)');
  assert.equal(matrix.matrix.pack4.select.startsWith('BUILT-UNTESTED:'), true,
    'pack4/select moved NOT-BUILT -> BUILT-UNTESTED (sentinel replaced, tap branch landed)');
  // pack1/select read NOT-BUILT:nothing because the scan looked for a rop1/
  // renderer DIRECTORY, and pack 1's renderer is the unprefixed top-level set.
  // The surface exists (ops 50/51, EventMgr_setSelect @0x36c74), is faithful to
  // the native with zero disagreements across ~50 words, and already answers by
  // touch. It was never NOT-BUILT; it was never looked for correctly.
  assert.equal(matrix.matrix.pack1.select.startsWith('BUILT-UNTESTED:'), true,
    'pack1/select was mis-filed NOT-BUILT by a directory-shaped assumption');
});

test('matrix select row: exactly one phone case answers a choice by touch', () => {
  // Forward pin for the select row, which moved further in one session than
  // any other row in the matrix: pack 2 touch-proven, packs 3 and 4 built,
  // pack 1 found to have been built all along and mis-filed.
  // A move back (a phone select case deleted) would mean the touch path lost
  // its only proof and the row must return to BUILT-UNTESTED.
  const phoneIds = allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id);
  // (`select` = the in-game choice box. The series chooser's front-door cases are named series-select-* and are not game-surface proofs)
  const selectPhone = phoneIds.filter((id) => /select/i.test(id) && !id.startsWith('series-select-'));
  // This assertion was written to FAIL the moment a touch-answered select case
  // landed, and it did its job: rop2-select-touch is here now. It went further
  // than this comment predicted -- the row moved to ASSERTED-PASSING rather
  // than PRESENT-ONLY, because the case asserts BEHAVIOUR (a miss leaves the
  // cursor alone, a bar tap moves it, a second tap commits switch 39) rather
  // than asserting that a case exists.
  // 2026-09-22 M1: pack-4 select became touch-ANSWERED on the phone (rop4-mobile-select-touch); the timer-hold stays verb-only.
  assert.deepEqual(selectPhone, ['rop2-select-touch', 'rop4-mobile-select-touch', 'rop4-mobile-select-timer-hold'],
    'pack 2 select is touch-answered; pack 4 timer-hold is still verb-only');
  // A move back -- rop2-select-touch deleted -- would mean the only proof any
  // mobile surface actually WORKS by touch was lost, and the project returns to
  // zero ASSERTED-PASSING cells.
  const hold = byId(rop4MobileCases, 'rop4-mobile-select-timer-hold');
  assert.ok(hold, 'timer hold present in the registry');
  assert.equal(hold.contextOptions?.isMobile, true, 'timer hold rides the phone profile');
});

test('matrix uncovered cells: gap pins are still desktop-only', () => {
  // If any of these gains a phone profile, the NOT-BUILT/BUILT-UNTESTED cell
  // citing it goes stale and this test fails on purpose. Mirrors the
  // desktop-only pins in tests/mobile-parity.test.js. Note pack-2 select's
  // gap pin stays desktop-only even though the port BUILDS select — that is
  // exactly what makes it BUILT-UNTESTED (testing gap) rather than NOT-BUILT.
  const desktopOnly = [
    'save-reload-idle',
    'rop2-title-audio-bgm',
    'rop2-select-choice',
    'rop2-credits-roll',
    'rop3-title-bgm',
    'rop3-save-continue-inventory',
    'rop3-dialogue-glyphs',
  ];
  for (const id of desktopOnly) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions, undefined, `${id}: desktop-only today`);
  }
});

test('matrix uncovered cells without a gap pin: no phone case serves them', () => {
  // Pack-2 dialogue and pack-4 minigame have no desktop-only gap pin and no
  // phone case either — 2026-09-18 re-check found both BUILT (rop2 paging +
  // advance wired in app; rop4 op34 host + input routing) so they are
  // BUILT-UNTESTED, testing-gap, not product-gap. The select row is sharp:
  // rop4-mobile-select-timer-hold rides the phone profile but answers via
  // the respondSelect verb, never a tap (its own header: "What this does NOT
  // prove (product gap, not harness): answering BY TOUCH").
  const phoneIds = new Set(allDefs.filter((c) => c.contextOptions?.isMobile).map((c) => c.id));
  assert.ok(![...phoneIds].some((id) => /dialogue/i.test(id) && id.startsWith('rop2-')),
    'no rop2 phone dialogue case today');
  assert.ok(![...phoneIds].some((id) => /minigame/i.test(id) && id.startsWith('rop4-')),
    'no rop4 phone minigame case today');
});

test('matrix not-built cells: every one cites a gap pin, a source, or explicit nothing', () => {
  // A NOT-BUILT cell with no citation is the old UNCOVERED defect back.
  let n = 0;
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (!cell.startsWith('NOT-BUILT:')) continue;
      n += 1;
      const cite = cell.slice('NOT-BUILT:'.length);
      assert.ok(cite.length >= 4, `${pack}/${surface}: NOT-BUILT must cite something`);
    }
  }
  // 2026-09-18 re-check: all twelve former NOT-BUILT cells moved to
  // BUILT-UNTESTED with source citations (mechanism-found, testing-gap). Zero
  // remained. A move UP from zero means a cited build was removed or disproven
  // (regression or correction, stated with the disproof); it must never come
  // from renaming PRESENT-ONLY into something stronger.
  // 2026-09-23 P5-X: 0 -> 4 — pack-5 introduces the first NOT-BUILT cells
  // since the re-check, each with a disproof citation: skip (panels refuse
  // by name, boot.js), worldTap (field view unwired, K-scene section 8),
  // inventoryNotebook (form 12 base OnConstruct @0x1023cf is a 2-byte stub,
  // game wiring @0x125e35 undecoded) and minigame (forms 36-42/opcodes
  // 239-245 parsed, no touch surface). Pack-5 MENU is NOT one of them: the
  // router built it (BUILT-UNTESTED above).
  // 2026-09-23 P5-AC: 4 -> 3 — inventoryNotebook moves UP to BUILT-UNTESTED
  // (the collection is now a finger-pageable screen, seam case
  // rop5-mobile-collection-touch, native fill byte-settled); the remaining
  // three each still cite their disproof.
  // 2026-09-24 P6-AI: 3 -> 3 — pack 6 contributes NO not-built cell: every
  // pack-6 surface in the matrix is either phone-touched or shipped in a cited
  // src file (the pack-6 named refusals — qte/talent/keypad verdict, costume
  // buy, episode row-rect — sit INSIDE otherwise-present surfaces, not as their
  // own surface-level NOT-BUILT).
  assert.equal(n, 3, `matrix pins exactly 3 not-built cells (got ${n})`);
});

test('matrix passing set holds exactly pack2/select: present is still not passing', () => {
  // The load-bearing pin, and it has moved ONCE, deliberately.
  // tests/mobile-parity.test.js still never reads a run report, so none of its
  // 28 PRESENT-ONLY cells asserts anything passed. rop2-select-touch does:
  // it drives a real touchscreen tap and asserts the miss leaves the cursor
  // alone, the bar tap moves it, and a second tap commits switch 39.
  // That is the ONLY cell that earned the label — the other 43 did not move,
  // and none was renamed to get here.
  assert.deepEqual(matrix.assertedPassingCells, ['pack2.select'], 'exactly one ASSERTED-PASSING cell');
  const passing = [];
  const tally = { 'ASSERTED-PASSING': 0, 'ASSERTED-PRESENT-ONLY': 0, 'BUILT-UNTESTED': 0, 'NOT-BUILT': 0 };
  for (const [pack, row] of Object.entries(matrix.matrix)) {
    for (const [surface, cell] of Object.entries(row)) {
      if (cell.startsWith('ASSERTED-PASSING')) passing.push(`${pack}/${surface}=${cell}`);
      for (const k of Object.keys(tally)) {
        if (cell.startsWith(`${k}:`) || (k === 'ASSERTED-PASSING' && cell === k)) tally[k] += 1;
      }
    }
  }
  assert.deepEqual(
    passing.map((s) => s.split('=')[0]),
    ['pack2/select'],
    'matrix holds exactly one ASSERTED-PASSING cell',
  );
  // A tally move in either direction rewrites this pin forward with a line
  // saying what the move meant (build landed, test landed, proof lost).
  // 2026-09-18: 12 NOT-BUILT -> BUILT-UNTESTED by mechanism re-check (no new
  // build, no new test — mis-filed cells corrected with citations, not renamed
  // to look better: NOT-BUILT now pins zero and every move is sourced).
  // 2026-09-20: PRESENT-ONLY 28 -> 29 and BUILT-UNTESTED 15 -> 14 —
  // pack1/minigame moved BUILT-UNTESTED -> ASSERTED-PRESENT-ONLY with the
  // rop1-dryer-minigame-touch phone case (a test landed; nothing was renamed).
  // 2026-09-23 P5-X: pack-5 row added (5 PRESENT-ONLY phone cells, select +
  // menu BUILT-UNTESTED with the router, skip/worldTap/inventoryNotebook/
  // minigame NOT-BUILT with disproof citations).
  // 2026-09-23 P5-AC: inventoryNotebook NOT-BUILT -> BUILT-UNTESTED (the
  // collection is now a finger-pageable screen; a build landed, nothing was
  // renamed to look better): BUILT-UNTESTED 16 -> 17, NOT-BUILT 4 -> 3.
  // 2026-09-24 P6-AI: pack 6 registered with its own numbers — eight phone-profile
  // present-only cells + five built-untested (boot/fit/save/audio/skip), no
  // new not-built: PRESENT-ONLY 34 -> 42, BUILT-UNTESTED 17 -> 22, NOT-BUILT 3.
  assert.deepEqual(tally, matrix.labelCounts, 'tally matches the fixture labelCounts');
  // 2026-09-25 P6-AP: PRESENT-ONLY 42 -> 43 (the pack6 `episode` cell),
  // counts and phoneProfileTotal re-derived from the arrays (pack6 16/17
  // phone, total 67), NOT-BUILT untouched at 3.
  assert.deepEqual(tally,
    { 'ASSERTED-PASSING': 1, 'ASSERTED-PRESENT-ONLY': 43, 'BUILT-UNTESTED': 22, 'NOT-BUILT': 3 },
    'four-label tally pinned: six packs, one touch-proven select, no pack-1..4 surface left unbuilt');
});

test('matrix derived fields equal the regen script output (the fixture is no longer hand-maintained)', () => {
  // P6-AX round 10: counts/phoneProfileTotal/surfaces/registryHeadlines/
  // generated/labelCounts/assertedPassingCells are DERIVED by
  // fixtures/mobile-parity-matrix/regen.mjs from the registries + the
  // curated cells (matrix/labelVocabulary/note stay curated). A lane that
  // adds a case re-runs `regen.mjs --write`; this test fails loudly if
  // the fixture was hand-edited past the script instead.
  // The round-10 refresh, for the record: counts.pack1 3/3 -> 5/5 (the two
  // legacy unprefixed phone cases join the rop1- ids), pack2 11/12 ->
  // 17/18, pack3 6/8 -> 11/13, pack5 4/4 -> 6/6, pack6 17/16 -> 25/24
  // (+ side-unlock), pack4 4/20/24 unmoved; phoneProfileTotal 67 -> 90;
  // step b fold-in: pack6 25/24 -> 27/26 (+ costume-buy, inven-drag),
  // phoneProfileTotal 90 -> 92, headlines 209/273/24 -> 209/275/26;
  // headlines tracked/total/pack6Phone 182/195/17 -> 209/273/24; surfaces
  // + episode (14); labelCounts 1/43/22/3 and assertedPassingCells
  // ['pack2.select'] reproduce exactly. The side-unlock case DEEPENS the
  // pack6 episode cell (a second phone proof under the ladder cite) —
  // counts unmoved, like the §15 deepens.
  // P3-SB-19: tracked 217 -> 218 (+ rop3-shell2-front-net, the front/NetMenu live proof), total 283 -> 284; the case is a desktop shell case, so counts / phoneProfileTotal are unmoved. A move back means that proof was lost.
  // fd787ac3e (pre-Wave-0): tracked 218 -> 245 (+ 27 Pack 2 fresh-chain-rop2-ending*-canvas / ending10-native cases in tests/headless/cases.mjs), total 284 -> 311; desktop/canvas only, so counts / phoneProfileTotal / pack6Phone are unmoved.
  const fresh = regenMobileParityMatrix(matrix);
  assert.deepEqual(diffDerived(matrix, fresh), [], 'regen output matches the fixture on every derived field');
  assert.equal(fresh.counts.pack6.mobileTagged, 27, 'pack6 lane: 27 mobile-tagged (26 phone + the choice-vm seam)');
  assert.equal(fresh.counts.pack6.phoneProfile, 26, 'pack6 lane: 26 phone-profile (round 10: + side-unlock; step b: + costume-buy, inven-drag)');
  // 311 = 245 tracked (218 + the 27 Pack 2 ending canvas/native cases from fd787ac3e, desktop/canvas only so counts / phoneProfileTotal / pack6Phone are unmoved; 218 was 217 + rop3-shell2-front-net, P3-SB-19; 217 was 209 + the four series chooser cases + the four pack-4 collection cases; the P3-SB-19 case carries no phone profile,
  // so counts / phoneProfileTotal were unmoved) + 20 pack-4 + 19 pack-5 + 27 pack-6.
  // The pack-5 seam separation (13 pure-Node runtime-seam cases moved from
  // tests/headless/rop5-mobile.mjs to tests/unit/rop5/rop5-mobile-seam.test.js)
  // drops the headless combined registry by 13: 311 -> 298. The seam cases
  // carried no mobile tag and no phone profile, so counts.pack5 (6/6) and
  // phoneProfileTotal are unmoved.
  assert.equal(fresh.registryHeadlines.tracked, 245, 'tracked cases.mjs registry');
  assert.equal(fresh.registryHeadlines.total, 298, 'combined registry: 245 tracked + 20 pack-4 + 6 pack-5 + 27 pack-6 (13 pack-5 seam cases now in tests/unit/rop5/rop5-mobile-seam.test.js)');
});
});

// --- tests/mobile-parity.test.js ---
await __suiteDescribe("mobile-parity", async () => {
/** Mobile parity pins: which phone-profile cases exist per pack (no browser).
 *
 * Ownership: mobile parity job. Static registry asserts only — case ids, tags
 * and contextOptions on the imported case DEFINITIONS. Never asserts on
 * another file's source text, never launches a browser, never touches product
 * source or any existing lane file. Backs `.analysis/mobile/parity-matrix.md`:
 * if a pack gains/loses a phone case, or a desktop-only gap pin gets mobilised,
 * this file fails loudly instead of letting the matrix go stale.
 */


const byId = (list, id) => list.find((c) => c.id === id);

/** The full phone profile every mobile case must ride (packs 2/3 parity). */
function assertFullPhoneProfile(c) {
  assert.deepEqual(
    c.contextOptions.viewport, { width: 390, height: 844 },
    `${c.id}: phone viewport`,
  );
  assert.equal(c.contextOptions.deviceScaleFactor, 3, `${c.id}: dsf`);
  assert.equal(c.contextOptions.isMobile, true, `${c.id}: isMobile flag`);
  assert.equal(c.contextOptions.hasTouch, true, `${c.id}: hasTouch`);
  const ua = String(c.contextOptions.userAgent ?? '');
  assert.ok(ua.includes('Android') && ua.includes('Mobile'), `${c.id}: phone UA`);
  assert.ok(c.tags.includes('mobile'), `${c.id}: mobile tag`);
  // NOTE: no touch-tag requirement. rop3-world-tap-door-transition and
  // rop3-world-tap-edge-cross ride the full phone profile with mobile-only
  // tags; the frozen isMobile pin likewise guards flag-only, never touch.
}

test('pack 4: twenty phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {  const ids = [
    'rop4-mobile-boot-fit',
    'rop4-mobile-menu-touch',
    'rop4-mobile-skip-touch',
    'rop4-mobile-canvas-tap',
    'rop4-mobile-dialogue-read',
    'rop4-mobile-dialogue-multipage',
    'rop4-mobile-select-timer-hold',
    'rop4-mobile-audio-bgm',
    'rop4-mobile-save-continue',
    'rop4-mobile-tap-lane',
    'rop4-mobile-select-touch',
    'rop4-mobile-route-touch',
    'rop4-mobile-item-popup-touch',
    'rop4-mobile-system-menu',
    'rop4-mobile-options',
    'rop4-mobile-ending-prompt',
    'rop4-mobile-countdown',
    'rop4-mobile-gallery',
    'rop4-mobile-battle',
    'rop4-mobile-qte',
  ];
  assert.equal(rop4MobileCases.length, 20, 'rop4-mobile.mjs holds twenty cases (nine + the eleven M1 touch surfaces, 2026-09-22)');
  for (const id of ids) {
    const c = byId(rop4MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
});

test('pack 4: four controls case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop4-controls-save-touch',
    'rop4-controls-ingame-menu-touch',
    'rop4-controls-ingame-skip-touch',
    'rop4-inventoryframe-open-touch',
  ];
  // Four now: the inventory frame landed and brought its own lane case. This
  // count moving UP means a pack-4 surface was served; moving DOWN would mean
  // one stopped being proven by touch.
  assert.equal(rop4ControlsCases.length, 4, 'rop4-controls.mjs holds four cases');
  for (const id of ids) {
    const c = byId(rop4ControlsCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
});

test('pack 1 has phone coverage: two phone-profile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  for (const id of ['mobile-touch-first-room', 'mobile-softkey-menu-skip']) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('pack 2 phone case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop2-mobile-softkey-menu-skip',
    'rop2-normal-touch-first-room',
    'rop2-save-continue-run',
    'rop2-minigame-touch-success',
    'rop2-world-tap-object-event',
    'rop2-world-tap-door-transition',
    'rop2-world-tap-banner-gate',
    'rop2-world-tap-edge-cross',
    'rop2-native-menu-leaves',
    'rop2-acquisition-popup',
  ];
  for (const id of ids) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('pack 3 phone case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop3-mobile-touch-newgame',
    'rop3-mobile-softkey-menu-skip',
    'rop3-world-tap-object-event',
    'rop3-world-tap-banner-gate',
    'rop3-world-tap-door-transition',
    'rop3-world-tap-edge-cross',
  ];
  for (const id of ids) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assertFullPhoneProfile(c);
  }
});

test('known split: phone profile without the mobile tag (frozen-pin shape)', () => {
  // These run on the phone profile but carry no mobile tag, so a tag-based
  // listing misses them while the isMobile pin catches them. Pin the split.
  for (const id of [
    'rop2-collection-hub',
    'rop3-minigame-slot7-reached',
    'rop3-minigame-slot0-gate-live',
  ]) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions?.isMobile, true, `${id}: phone flag set`);
    assert.ok(!c.tags.includes('mobile'), `${id}: still untagged`);
  }
});

test('desktop-only gap pins: no phone profile where the matrix claims gaps', () => {
  // If any of these gains a phone profile, the matrix gap cells go stale and
  // this test fails on purpose. All verified desktop-only today.
  const desktopOnly = [
    'rop2-title-audio-bgm', // pack-2 BGM: adapter intent, no phone case
    'rop3-title-bgm', // pack-3 BGM: no phone case
    'rop3-save-continue-inventory', // pack-3 save: keyboard-only
    'rop2-select-choice', // pack-2 select: no phone timer hold
    'rop2-credits-roll', // pack-2 credits: no phone roll-skip
    'rop3-dialogue-glyphs', // pack-3 dialogue text: no phone content
    'save-reload-idle', // pack-1 save: no phone save
  ];
  for (const id of desktopOnly) {
    const c = byId(cases, id);
    assert.ok(c, `${id} present in the registry`);
    assert.equal(c.contextOptions, undefined, `${id}: desktop-only today`);
  }
});

test('pack 5: six phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop5-mobile-boot-fit',
    'rop5-mobile-title-touch',
    'rop5-mobile-scene-touch',
    'rop5-mobile-save-reload',
    'rop5-mobile-gameover-touch',
    'rop5-mobile-worldmap-cross',
  ];
  assert.equal(rop5MobileCases.length, 6, 'rop5-mobile.mjs holds six cases (the browser-live phone lane only; the thirteen pure-Node seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js)');
  assert.equal(
    rop5MobileCases.filter((c) => c.contextOptions?.isMobile).length, 6,
    'six pack-5 phone cases',
  );
  for (const c of rop5MobileCases) {
    assert.equal(c.layer, 'browser-live', `${c.id}: browser-live (zero runtime-seam entries remain in rop5-mobile.mjs)`);
    assertFullPhoneProfile(c);
  }
  assert.equal(
    rop5MobileCases.filter((c) => c.layer === 'runtime-seam').length, 0,
    'zero runtime-seam entries in tests/headless/rop5-mobile.mjs',
  );
  for (const id of ids) {
    const c = byId(rop5MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'browser-live', `${id}: browser-live`);
    assertFullPhoneProfile(c);
  }
  // The seam cases moved to tests/unit/rop5/rop5-mobile-seam.test.js as
  // standalone node:test tests: the choice-origin gap pin, the settled
  // choice placement answered by finger, the form router enter/leave proof,
  // the touch-save round trip, the finger-pageable collection (P5-AC), the
  // options-volume -> audio round trip (P5-AC), the three investigation
  // screens of P5-BC (inquiry / subs / insight), the two popup variants of
  // P5-CC (op204 char popup / op71 printpopup), the host-side frame teardown
  // of P5-DC (router.closeForm / vmClose), and the world-map crossing seam.
  const seamPath = path.join(path.dirname(fileURLToPath(__TESTS_URL)), 'unit', 'rop5', 'rop5-mobile-seam.test.js');
  assert.ok(fs.existsSync(seamPath), 'tests/unit/rop5/rop5-mobile-seam.test.js exists');
  const seamText = fs.readFileSync(seamPath, 'utf8');
  for (const id of [
    'rop5-mobile-choice-touch-gap',
    'rop5-mobile-choice-touch',
    'rop5-mobile-router-touch',
    'rop5-mobile-save-touch',
    'rop5-mobile-collection-touch',
    'rop5-mobile-options-volume-audio',
    'rop5-mobile-inquiry-touch',
    'rop5-mobile-subs-touch',
    'rop5-mobile-insight-touch',
    'rop5-mobile-popup-char-touch',
    'rop5-mobile-printpopup-touch',
    'rop5-mobile-inquiry-host-close',
    'rop5-mobile-worldmap-cross-seam',
  ]) {
    assert.ok(
      new RegExp(`test\\('${id}'`).test(seamText),
      `${id} declared in a test('...') call in tests/unit/rop5/rop5-mobile-seam.test.js`,
    );
  }
});

test('pack 6: twenty-six phone-profile mobile case DEFINITIONS present (profile pinned, passing never asserted)', () => {
  const ids = [
    'rop6-mobile-talk-touch',
    'rop6-mobile-choice-touch',
    'rop6-mobile-talent-touch',
    'rop6-mobile-costume-touch',
    'rop6-mobile-menu-touch',
    'rop6-mobile-qte-touch',
    'rop6-mobile-minigame-keypad-touch',
    'rop6-mobile-episode-touch',
    'rop6-mobile-menu-forms-touch',
    'rop6-mobile-talent-join-touch',
    'rop6-mobile-keypad-join-touch',
    'rop6-mobile-field-tap',
    'rop6-mobile-costume-catalog-touch',
    'rop6-mobile-episode-ladder-touch',
    'rop6-mobile-mainmenu-continue-touch',
    'rop6-mobile-ingamemenu-close-touch',
    'rop6-mobile-talent-finger-touch',
    'rop6-mobile-surface-router-touch',
    'rop6-mobile-screenrate-firstrun-touch',
    'rop6-mobile-backlog-touch',
    'rop6-mobile-hud-touch',
    'rop6-mobile-inven-touch',
    'rop6-mobile-mission-touch',
    'rop6-mobile-side-unlock-touch',
    'rop6-mobile-costume-buy-touch',
    'rop6-mobile-inven-drag-touch',
  ];
  assert.equal(
    rop6MobileCases.filter((c) => c.contextOptions?.isMobile).length, 26,
    'twenty-six pack-6 phone cases (the choice-vm seam rides no profile; P6-AM added the costume catalogue tap, P6-AP added episode-start + ingamemenu-close + talent-finger, P6-AX replaced episode-start with episode-ladder + mainmenu-continue, then added the surface router, then the screenrate first-run, then backlog + hud + inven + mission, then the round-10 side unlock, then the step-b fold-in costume-buy + inven-drag)',
  );
  for (const id of ids) {
    const c = byId(rop6MobileCases, id);
    assert.ok(c, `${id} present`);
    // pack 6 names its in-page touch lane 'render-fixture' (the real
    // src/ui/rop6 session runs inside the page); pack 5 called the same shape
    // 'browser-live'. Assert the shape, not the pack-5 string.
    assert.equal(c.layer, 'render-fixture', `${id}: render-fixture`);
    assertFullPhoneProfile(c);
  }
  // The one seam case (no contextOptions by design): the choice-vm, driving
  // real block 3010 to publish branch 11/12 by a row tap and refusing a bad
  // index without closing the select. NOTE pack 6's seam case carries the
  // 'mobile' tag (unlike pack 5's, which stayed untagged), so the tag-based
  // property scan in qa-headless-context-options exempts runtime-seam cases;
  // the seam contract here is contextOptions undefined + layer runtime-seam.
  for (const id of ['rop6-mobile-choice-vm']) {
    const c = byId(rop6MobileCases, id);
    assert.ok(c, `${id} present`);
    assert.equal(c.layer, 'runtime-seam', `${id} is a seam pin`);
    assert.equal(c.contextOptions, undefined, `${id} rides no phone profile`);
  }
  assert.equal(rop6MobileCases.length, 27, 'rop6-mobile.mjs holds twenty-seven cases (twenty-six phone-profile render-fixture + one runtime-seam choice-vm; P6-AX §15: + backlog, hud, inven, mission; round 10: + side-unlock; step b fold-in: + costume-buy, inven-drag)');
});
});

// --- tests/qa-headless-port.test.js ---
await __suiteDescribe("qa-headless-port", async () => {
  const createServer = __imp_1_createServer;
/** Probe for the dev-server unsafe-port retry (no browser, no game route).
 *
 * Ownership: runner listen path. scripts/qa-headless.mjs boots its static
 * server with server.listen(0); the OS ephemeral range on the lane machines
 * starts at 1024, which contains 17 of Chromium's restricted ports, so a run
 * sometimes lands on one (seen: 3659 -> net::ERR_UNSAFE_PORT, every case of
 * the run failing in under 2 s). listenLocalhost retries until the port is
 * unrestricted. The list below is data from Chromium's
 * net/base/port_util.cc (kRestrictedPorts), pinned verbatim (81 entries).
 */

const CHROMIUM_K_RESTRICTED_PORTS = [
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77,
  79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720,
  1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6697, 10080,
];

test('restricted-port data matches Chromium kRestrictedPorts verbatim', () => {
  assert.deepEqual([...CHROME_RESTRICTED_PORTS], CHROMIUM_K_RESTRICTED_PORTS);
  assert.equal(CHROME_RESTRICTED_PORTS.length, 81);
});

test('predicate: the seen port, edges, and ordinary ports', () => {
  for (const p of [0, 1, 3659, 5060, 6000, 6667, 6697, 10080]) {
    assert.equal(isChromeRestrictedPort(p), true, `${p} is restricted`);
  }
  for (const p of [80, 443, 1024, 3000, 8080, 34140, 49152, 65535]) {
    assert.equal(isChromeRestrictedPort(p), false, `${p} is allowed`);
  }
  assert.equal(isChromeRestrictedPort('3659'), true, 'string ports coerce');
});

/** Minimal listen/address/close/on server with a scripted port per attempt. */
function scriptedServer(ports) {
  let i = -1;
  return {
    listens: 0,
    closes: 0,
    on() {},
    listen(port, host, cb) {
      i += 1;
      this.listens += 1;
      queueMicrotask(cb);
    },
    address() {
      return { port: ports[Math.min(i, ports.length - 1)] };
    },
    close(cb) {
      this.closes += 1;
      queueMicrotask(cb);
    },
  };
}

test('listenLocalhost retries a restricted port and keeps the next one', async () => {
  const server = scriptedServer([3659, 54321]);
  const url = await listenLocalhost(server);
  assert.equal(url, 'http://127.0.0.1:54321');
  assert.equal(server.listens, 2);
  assert.equal(server.closes, 1);
});

test('listenLocalhost keeps the first port when it is unrestricted', async () => {
  const server = scriptedServer([34140]);
  const url = await listenLocalhost(server);
  assert.equal(url, 'http://127.0.0.1:34140');
  assert.equal(server.listens, 1);
  assert.equal(server.closes, 0);
});

test('listenLocalhost past maxAttempts returns the last port (no new failure)', async () => {
  const server = scriptedServer([3659, 6000, 6667]);
  const url = await listenLocalhost(server, { maxAttempts: 2 });
  assert.equal(url, 'http://127.0.0.1:6000');
  assert.equal(server.listens, 2);
});

test('listenLocalhost still rejects when the address is undetermined', async () => {
  const server = {
    on() {},
    listen(port, host, cb) {
      queueMicrotask(cb);
    },
    address() {
      return null;
    },
    close(cb) {
      queueMicrotask(cb);
    },
  };
  await assert.rejects(() => listenLocalhost(server), /Could not determine local server port/);
});

test('listenLocalhost still rejects server errors', async () => {
  let handler = null;
  const server = {
    on(ev, fn) {
      if (ev === 'error') handler = fn;
    },
    listen() {
      queueMicrotask(() => handler(new Error('boom')));
    },
    address() {
      return { port: 34140 };
    },
    close(cb) {
      queueMicrotask(cb);
    },
  };
  await assert.rejects(() => listenLocalhost(server), /boom/);
});

test('listenLocalhost resolves an unrestricted port on a real server', async () => {
  const server = createServer((req, res) => res.end('ok'));
  try {
    const url = await listenLocalhost(server);
    assert.ok(url.startsWith('http://127.0.0.1:'), `loopback URL (${url})`);
    const port = Number(new URL(url).port);
    assert.equal(isChromeRestrictedPort(port), false, `port ${port} is unrestricted`);
  } finally {
    server.close();
  }
});
});

// --- tests/qa-static-complexity.test.js ---
await __suiteDescribe("qa-static-complexity", async () => {
// Unit and CLI tests for streaming phaseComplexity in scripts/qa-static.mjs
// and scripts/lib/qa-static-complexity.mjs (E16 Wave 0).

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const espree = createRequire(import.meta.resolve('eslint'))('espree');
const parse = (code) => espree.parse(code, { ecmaVersion: 'latest', sourceType: 'module', loc: true });

test('analyzeComplexityAst computes ownLoc accurately by subtracting direct nested functions', () => {
  const code = [
    'export function outer(x) {',
    '  const a = x + 1;',
    '  function inner(y) {',
    '    const b = y * 2;',
    '    const c = b + 3;',
    '    return c;',
    '  }',
    '  return inner(a);',
    '}',
  ].join('\n');
  const fns = analyzeComplexityAst(parse(code));
  assert.equal(fns.length, 2);
  const outer = fns.find((f) => f.name === 'outer');
  const inner = fns.find((f) => f.name === 'inner');
  assert.equal(outer.totalLoc, 9);
  assert.equal(inner.totalLoc, 5);
  assert.equal(outer.ownLoc, 4);
  assert.equal(inner.ownLoc, 5);
});

test('analyzeComplexityAst keeps else-if ladders flat for maxDepth while measuring ifLadder length', () => {
  const code = [
    'export function ladder(n) {',
    '  if (n === 1) return "a";',
    '  else if (n === 2) return "b";',
    '  else if (n === 3) return "c";',
    '  else if (n === 4) return "d";',
    '  else if (n === 5) return "e";',
    '  else if (n === 6) return "f";',
    '  else return "g";',
    '}',
  ].join('\n');
  const [fn] = analyzeComplexityAst(parse(code));
  assert.equal(fn.maxDepth, 1, 'else-if chain must stay at nesting depth 1');
  assert.equal(fn.ifLadder, 6);
  assert.equal(fn.cc, 7);
  assert.ok(exceededMetrics(fn).some((m) => m.metric === 'ifLadder' && m.value === 6));
});

test('analyzeComplexityAst measures maxDepth, cc, cog, switchCases, and ternaryChain accurately', () => {
  const code = [
    'export function complex(a, b, arr) {',
    '  const t = a === 1 ? "x" : a === 2 ? "y" : a === 3 ? "z" : "w";',
    '  if (a && b || !a) {',
    '    for (const item of arr) {',
    '      try {',
    '        while (item > 0) {',
    '          if (item === 2) return t;',
    '        }',
    '      } catch (e) {',
    '        return e;',
    '      }',
    '    }',
    '  }',
    '  switch (a) {',
    '    case 1: return 1;',
    '    case 2: return 2;',
    '    case 3: return 3;',
    '    default: return 0;',
    '  }',
    '}',
  ].join('\n');
  const [fn] = analyzeComplexityAst(parse(code));
  assert.equal(fn.maxDepth, 5, 'if > for > try > while > if = depth 5');
  assert.equal(fn.ternaryChain, 3, '3-level nested ternary');
  assert.equal(fn.switchCases, 4, '3 cases + default = 4');
  assert.ok(fn.cc >= 13, `expected cc >= 13, got ${fn.cc}`);
  assert.ok(fn.cog >= 20, `expected cog >= 20, got ${fn.cog}`);
  const over = exceededMetrics(fn).map((m) => m.metric);
  assert.ok(over.includes('maxDepth'));
  assert.ok(over.includes('ternaryChain'));
});

test('runComplexityCanary detects 7-level nested snippet', () => {
  const res = runComplexityCanary(espree);
  assert.equal(res.ok, true);
  assert.equal(res.measuredDepth, 7);
});

test('evaluateComplexityRatchet allows baselined legacy functions and improvements, but fails regressions and new exceedances', () => {
  const legacyAst = parse('export function legacy(a) { if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } } return 0; }');
  const legacyByFile = new Map([['src/legacy.js', analyzeComplexityAst(legacyAst)]]);
  const baseline = buildComplexityBaseline(legacyByFile, COMPLEXITY_THRESHOLDS);

  // Exact match passes
  const same = evaluateComplexityRatchet(legacyByFile, baseline, COMPLEXITY_THRESHOLDS);
  assert.equal(same.totalFindings, 0);

  // Improvement below baseline passes
  const improvedAst = parse('export function legacy(a) { if (a) return 1; return 0; }');
  const improved = evaluateComplexityRatchet(new Map([['src/legacy.js', analyzeComplexityAst(improvedAst)]]), baseline, COMPLEXITY_THRESHOLDS);
  assert.equal(improved.totalFindings, 0);

  // Regression above baseline (depth 5 -> 6) fails
  const regressedAst = parse('export function legacy(a) { if (a) { if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } } } return 0; }');
  const regressed = evaluateComplexityRatchet(new Map([['src/legacy.js', analyzeComplexityAst(regressedAst)]]), baseline, COMPLEXITY_THRESHOLDS);
  assert.equal(regressed.regressions.length, 1);
  assert.equal(regressed.regressions[0].fn, 'legacy');

  // New unbaselined file exceeding ceiling fails
  const newFile = new Map([
    ['src/legacy.js', analyzeComplexityAst(legacyAst)],
    ['src/new-bad.js', analyzeComplexityAst(legacyAst)],
  ]);
  const added = evaluateComplexityRatchet(newFile, baseline, COMPLEXITY_THRESHOLDS);
  assert.equal(added.newViolations.length, 1);
  assert.equal(added.newViolations[0].file, 'src/new-bad.js');
});

test('selectEslintConcurrency caps pack workers portably', () => {
  const half = Math.floor(availableParallelism() / 2);
  const cap = Math.min(3, half);
  for (const count of [0, 63]) {
    assert.equal(selectEslintConcurrency(count, false), 'off');
    assert.equal(selectEslintConcurrency(count, true), 'off');
  }
  for (const count of [64, 300]) {
    assert.equal(selectEslintConcurrency(count, false), 'auto');
  }
  assert.equal(selectEslintConcurrency(64, true), 'off');
  for (const count of [65, 128]) {
    assert.equal(selectEslintConcurrency(count, true), cap >= 2 ? 2 : 'off');
  }
  for (const count of [129, 229, 300, 10000]) {
    assert.equal(selectEslintConcurrency(count, true), cap <= 1 ? 'off' : cap);
  }
  for (const count of [64, 65, 128, 129, 229, 300, 10000]) {
    const got = selectEslintConcurrency(count, true);
    if (got === 'off') continue;
    assert.ok(got <= 3 && got <= half && got <= Math.ceil(count / 64));
  }
});

test('scripts/complexity-baseline.json exists with valid ratchet schema and qa-static --complexity-strict passes with low RSS', () => {
  const baselinePath = join(ROOT, 'scripts', 'complexity-baseline.json');
  assert.ok(existsSync(baselinePath), 'scripts/complexity-baseline.json must exist');
  const doc = JSON.parse(readFileSync(baselinePath, 'utf8'));
  assert.equal(doc.schema, 'qa-static-complexity-baseline/1');
  assert.deepEqual(doc.thresholds, COMPLEXITY_THRESHOLDS);
  assert.ok(doc.summary.filesScanned >= 600);
  assert.ok(doc.summary.functionsScanned >= 20_000);

  const outDir = mkdtempSync(join(tmpdir(), 'qa-static-complexity-'));
  try {
    const run = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'qa-static.mjs'), '--pack', '5', '--complexity-strict', '--out', outDir],
      { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 60_000 },
    );
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    const report = JSON.parse(readFileSync(join(outDir, 'report.json'), 'utf8'));
    assert.equal(report.phases.complexity, 'pass');
    assert.equal(report.complexity.strict, true);
    assert.equal(report.complexity.canary.ok, true);
    assert.equal(report.complexity.regressionCount, 0);
    assert.equal(report.complexity.newViolationCount, 0);
    assert.ok(report.complexity.rssMb < 1200, `RSS ${report.complexity.rssMb} MiB must stay well below 1.2 GB`);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
});
