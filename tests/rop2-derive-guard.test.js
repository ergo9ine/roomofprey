/** Pack-2 derive wall-clock guard pin (no browser, no re-derive).
 *
 *  The 2026-09-20/21 re-derive spent 1h49m of CPU inside one
 *  `derive.mjs` replayPath/beam run and never returned: `drainBudget` and the
 *  BFS `budget` bound VM-drain and node COUNTS, never wall clock. The fix is
 *  `ROP2_DERIVE_TIMEOUT_MS` (default 10 min, from derive.mjs import) checked
 *  at every search-loop and drain entry point, throwing the NAMED
 *  `RoP2DeriveTimeoutError` (a timed-out search is never an exhaustion
 *  verdict — derive writes no derived.json when it fires).
 *
 *  This test proves the guard bites WITHOUT running any real search:
 *   1. budget resolution (default, override, invalid env -> RangeError);
 *   2. `deriveDeadline()` passes inside the budget and throws past it;
 *   3. the throw escapes `replayPath()` — the exact entry the 1h49m hang sat
 *      in — instead of being swallowed into a `{blocked}` return;
 *   4. MOVE-BACK-MEANS: the guard call exists in derive.mjs's source at the
 *      facade drain, both beam drains, both beam/tail node loops, the BFS
 *      loop and the per-ending driver.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deriveDeadline, deriveBudgetMs, armDeriveDeadline, replayPath,
  RoP2DeriveTimeoutError, ROP2_DERIVE_TIMEOUT_DEFAULT_MS,
} from './fixtures/rop2-routes/derive.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const ENV_KEY = 'ROP2_DERIVE_TIMEOUT_MS';
const saved = process.env[ENV_KEY];

function withBudget(raw, fn) {
  if (raw === undefined) delete process.env[ENV_KEY]; else process.env[ENV_KEY] = raw;
  armDeriveDeadline();
  try { return fn(); } finally {
    if (saved === undefined) delete process.env[ENV_KEY]; else process.env[ENV_KEY] = saved;
    armDeriveDeadline();
  }
}
const busyWait = (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { /* burn wall clock */ } };

test('budget: default 10 min; env override respected; invalid env fails loudly', () => {
  assert.equal(ROP2_DERIVE_TIMEOUT_DEFAULT_MS, 600000, 'the default is a 10-minute wall-clock cap');
  withBudget(undefined, () => assert.equal(deriveBudgetMs(), 600000));
  withBudget('2500', () => assert.equal(deriveBudgetMs(), 2500));
  assert.throws(() => withBudget('0', () => deriveBudgetMs()), /ROP2_DERIVE_TIMEOUT_MS/);
  assert.throws(() => withBudget('abc', () => deriveBudgetMs()), /ROP2_DERIVE_TIMEOUT_MS/);
});

test('deriveDeadline passes inside the budget and throws the named error past it', () => {
  withBudget('600000', () => { assert.doesNotThrow(() => deriveDeadline('guard-test')); });
  withBudget('1', () => {
    busyWait(30);
    assert.throws(() => deriveDeadline('guard-test'), (e) => {
      assert.ok(e instanceof RoP2DeriveTimeoutError, 'named class, not a bare Error');
      assert.equal(e.name, 'RoP2DeriveTimeoutError');
      assert.match(e.message, /rop2-derive-timeout/);
      assert.match(e.message, /guard-test/);
      return true;
    });
  });
});

test('the escape route: replayPath (the 1h49m hang site) propagates the timeout instead of swallowing it into {blocked}', () => {
  // A 1 ms budget is already blown before the first drain: replayPath's
  // opening newPlayer drain MUST throw. Pre-guard this could spin; a
  // regression that removes the re-throw returns a fake `{blocked}` verdict
  // (or worse, hangs) — either is caught here.
  withBudget('1', () => {
    busyWait(30);
    assert.throws(() => replayPath([], [0]), (e) => {
      assert.ok(e instanceof RoP2DeriveTimeoutError, `expected the named timeout, got ${e}`);
      assert.match(e.message, /drainFacade|search/);
      return true;
    });
  });
});

test('MOVE-BACK-MEANS: every derive search loop keeps its wall-clock check', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-routes', 'derive.mjs'), 'utf8');
  const required = [
    ["deriveDeadline('drainFacade')", 'the facade drain (newPlayer/replayPath player)'],
    ["deriveDeadline('beam-drain')", 'both beam/tail drainTo loops'],
    ["deriveDeadline('hybridBeam')", 'the beam frontier loop'],
    ["deriveDeadline('seedTailSearch')", 'the seed-tail frontier loop'],
    ["deriveDeadline('searchEnding/bfs')", 'the best-first BFS loop'],
    ["deriveDeadline('derive-driver')", 'the per-ending driver loop'],
  ];
  for (const [needle, what] of required) {
    assert.ok(src.includes(needle), `the ${what} lost its deriveDeadline call`);
  }
  assert.ok(src.includes('class RoP2DeriveTimeoutError'), 'the named error still exists');
  assert.ok(/catch \(e\) \{ if \(isDeriveTimeout\(e\)\) throw e;/.test(src),
    'at least one expansion catch must re-throw the timeout (never swallow a bound as a verdict)');
});
