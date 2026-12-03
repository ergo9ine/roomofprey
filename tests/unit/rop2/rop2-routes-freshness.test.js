// Consolidated unit suite (1 source file): tests/unit/rop2/rop2-routes-freshness.test.js
import { vmHash, vmSourceFiles } from '../../fixtures/lib/vm-hash.mjs';
import { ROP2_BATCH1_ENDINGS, ROP2_ENDING_ROUTES } from '../../headless/rop2-ending-routes-data.mjs';
import { ROP2_FAST_ENDINGS, ROP2_FAST_ROUTES } from '../../headless/rop2-fast-routes-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** RoP2 route-chain freshness lock (no browser, no VM execution).
 *
 * Three loud gates, all FAIL (never skip) when the chain is broken:
 *  1. the TRACKED frozen routes + generated fixtures exist (tests/fixtures/
 *     rop2-routes/ending-0..29.json, invariants.json, vm-stamp.json, the
 *     chain scripts) — a clean checkout without the .analysis working area
 *     still enforces them;
 *  2. the vm-hash stamp: sha256 over src/platform/event-vm/vm-core.js + every .js under
 *     src/game/rop2 recorded in vm-stamp.json must equal the CURRENT sources AND the
 *     `vm-hash:` header line of both generated embeds — a VM-semantics edit
 *     without `npm run rop2:regen` fails here, exactly the hole commit
 *     381b5fb slipped through (wrong cond-6 model, 34 green ending cases);
 *  3. the embeds still equal the tracked frozen routes (steps/terminal/site/
 *     picks/navigation byte-equal) — mirrors the comparison the .analysis-
 *     keyed lock tests only make when the gitignored harness happens to
 *     exist.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const routeFile = (id) => path.join(FIX, `ending-${id}.json`);

test('tracked route chain exists (fixtures FAIL, never skip, when missing)', () => {
  for (const f of ['derive.mjs', 'lib.mjs', 'navwalk.mjs', '_replay.mjs', 'freeze.mjs', 'gen-fast-data.mjs',
    'gen-browser-data.mjs', 'extract-invariants.mjs', 'regen.mjs', 'guards.mjs',
    'chain-paths.mjs', 'endings-meta.json', 'invariants.json', 'vm-stamp.json', 'README.md']) {
    assert.ok(fs.existsSync(path.join(FIX, f)), `tests/fixtures/rop2-routes/${f} missing — restore from git`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'tests', 'fixtures', 'lib', 'vm-hash.mjs')),
    'tests/fixtures/lib/vm-hash.mjs missing — restore from git');
  for (let id = 0; id < 30; id += 1) {
    assert.ok(fs.existsSync(routeFile(id)), `frozen route ending-${id}.json missing — restore or npm run rop2:regen -- --derive`);
  }
});

test('vm-hash stamp matches the CURRENT VM sources (stale embed = FAIL)', () => {
  const stamp = JSON.parse(read(path.join(FIX, 'vm-stamp.json')));
  const current = vmHash('rop2');
  assert.deepEqual(stamp.files, vmSourceFiles('rop2'),
    'the VM source file set changed (file added/removed) — regenerate the chain: npm run rop2:regen');
  assert.equal(stamp.hash, current,
    'VM sources changed without regeneration — run npm run rop2:regen and review its diff (see tests/fixtures/rop2-routes/README.md)');
  const headFast = read(path.join(ROOT, 'tests', 'headless', 'rop2-fast-routes-data.mjs')).slice(0, 4000);
  const headB1 = read(path.join(ROOT, 'tests', 'headless', 'rop2-ending-routes-data.mjs')).slice(0, 4000);
  for (const [name, head] of [['rop2-fast-routes-data.mjs', headFast], ['rop2-ending-routes-data.mjs', headB1]]) {
    assert.match(head, /@GENERATED-DO-NOT-EDIT@/, `${name}: GENERATED marker missing`);
    const m = /vm-hash: ([0-9a-f]{64})/.exec(head);
    assert.ok(m, `${name}: no vm-hash stamp in the header — regenerate (npm run rop2:regen)`);
    assert.equal(m[1], current, `${name}: embed is STALE — header vm-hash ${m[1].slice(0, 12)}… != current VM ${current.slice(0, 12)}…; run npm run rop2:regen`);
  }
});

test('generated embeds equal the TRACKED frozen routes (derived-ok set, no skip)', () => {
  // The corpus honestly has 30 fast embeds: every RoP2 ending now derives
  // under the legal verb model (ending 9, the last recorded not-derived, was
  // derived via the within-site rung niche — C0 W128/D32, enters=2,
  // transitions=12 — and frozen VERIFIED-MODEL). The expected set is the
  // derived-ok set — exactly the ids derived.json marks ok — never a range,
  // never a bare count.
  // The derived-ok set is read from the TRACKED frozen routes: freeze.mjs writes
  // status VERIFIED-MODEL only for ids derived.json marks ok, and gen-fast-data.mjs
  // reads the same tracked status. derived.json itself is gitignored scratch
  // (tests/fixtures/rop2-routes/.gitignore), absent from a checkout, so it cannot be the oracle.
  const okIds = [...Array(30).keys()].filter((id) => JSON.parse(read(routeFile(id))).status === 'VERIFIED-MODEL');
  assert.deepEqual([...ROP2_FAST_ENDINGS].sort((a, b) => a - b), okIds,
    'fast embeds must cover exactly the derived-ok set — regenerate (npm run rop2:regen)');
  for (const id of ROP2_FAST_ENDINGS) {
    const file = JSON.parse(read(routeFile(id)));
    const r = ROP2_FAST_ROUTES[id];
    assert.deepEqual(r.steps, file.steps, `ending ${id}: fast steps embed drifted from the tracked route`);
    assert.deepEqual(r.terminal, file.terminal, `ending ${id}: fast terminal embed drifted`);
    assert.deepEqual(r.site, file.site, `ending ${id}: fast site embed drifted`);
    assert.deepEqual(r.picks, file.picks, `ending ${id}: fast picks embed drifted`);
    assert.deepEqual(r.navigation, file.navigation, `ending ${id}: fast navigation embed drifted`);
  }
  for (const id of ROP2_BATCH1_ENDINGS) {
    const file = JSON.parse(read(routeFile(id)));
    assert.deepEqual(ROP2_ENDING_ROUTES[id], file, `ending ${id}: batch-1 embed drifted from the tracked route`);
  }
});

test('fast tail picks are the exact unconsumed suffix of the fixture picks (spare-pick guard)', () => {
  // The browser answers the opening select inside the start-click drain
  // BEFORE any pick queue mounts (boot.js drainOpening hardcodes
  // respondSelect(0)), while the frozen fixture picks INCLUDE that opening
  // pick as picks[0]. The plain driver once queued the full array and every
  // later pick shifted by one (ending 24: `respondSelect: index 2 out of
  // range for 2 options`). The fast lane mounts only the generator-replayed
  // remainder (player.picksLeft) — but a future generator edit that
  // re-mounts a consumed pick would branch somewhere plausible and still
  // find *an* ending, looking like a pass. This gate pins the alignment
  // statically (no VM, no regen): the mounted tail must be a STRICT proper
  // suffix of the fixture picks (at least the opening consumed, never the
  // full re-mount), byte-equal to it. The fast driver additionally asserts
  // pick-queue exhaustion live (every mounted pick consumed exactly once).
  for (const id of ROP2_FAST_ENDINGS) {
    const file = JSON.parse(read(routeFile(id)));
    const r = ROP2_FAST_ROUTES[id];
    const full = file.picks ?? [];
    const tail = r.plan.picks ?? [];
    const consumed = full.length - tail.length;
    assert.ok(consumed >= 1 && tail.length <= full.length,
      `ending ${id}: mounted tail consumes ${consumed} of ${full.length} fixture picks — the opening pick must be excluded (spare leading 0), and the full array must never be re-mounted`);
    assert.deepEqual(full.slice(consumed), tail,
      `ending ${id}: mounted tail picks are not the fixture suffix — a consumed pick was re-mounted (off-by-one branch risk)`);
  }
});

test('the invariant fixture is VM-independent (extractor chain imports no VM)', () => {
  const src = read(path.join(FIX, 'extract-invariants.mjs'));
  const guards = read(path.join(FIX, 'guards.mjs'));
  for (const [name, text] of [['extract-invariants.mjs', src], ['guards.mjs', guards]]) {
    assert.doesNotMatch(text, /import\s[^;]*?['"][^'"]*(?:vm-rop2(?:\.js)?|game\/vm(?:\.js)?)['"]/,
      `${name}: the invariant chain must never import the VM (that is the circularity this file kills)`);
    assert.doesNotMatch(text, /RoP2GameSession|new GameSession/,
      `${name}: no VM session may ever be constructed here`);
  }
});
