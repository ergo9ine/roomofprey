/** Fresh ending-1 driver unit checks (no browser, no long run).
 *
 * Exercises the pure/page-free surface of
 * `tests/headless/fresh-ending1-driver.mjs` with explicitly labeled
 * synthetic fixtures. Nothing here is a reached ending or a browser proof:
 * the actual fresh first-cycle ending-1 campaign stays owned by the
 * headless runner (`fresh-ending1-native` case).
 *
 * Covered contract:
 * - `selectEnding1Steps(route, { fromN, stopBeforeN })` selects exactly the
 *   entries `fromN <= n < stopBeforeN` in route order (full range, early
 *   stop, mid-range window, single terminal step, custom tiny route).
 * - invalid `stopBeforeN` (not a route action number, or <= fromN) throws;
 *   unknown `fromN` throws; `runEnding1Steps` validates the range
 *   page-free (before touching any browser state) and requires a ctx page.
 * - `runFreshEnding1` rejects a non-function `prefixRun` without touching
 *   the page.
 * - the driver module (and its declarative route source) has no runtime
 *   import of `.analysis`: every static `from` and dynamic `import()`
 *   specifier is checked.
 * - registry behavior: `fresh-ending1-native` stays registered and its run
 *   body is a thin delegation to `runFreshEnding1` (no route executor
 *   inlined in `cases.mjs` anymore).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cases } from './headless/cases.mjs';
import { ENDING1_ROUTE } from './headless/fresh-ending1-data.mjs';
import {
  runEnding1Steps,
  runFreshEnding1,
  selectEnding1Steps,
} from './headless/fresh-ending1-driver.mjs';

const driverUrl = new URL('./headless/fresh-ending1-driver.mjs', import.meta.url);
const driverSource = fs.readFileSync(driverUrl, 'utf8');
const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', import.meta.url), 'utf8');

test('selectEnding1Steps: full range is actions 104..155 in order', () => {
  const selected = selectEnding1Steps(ENDING1_ROUTE);
  assert.equal(selected.length, 52, '52 continuation actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    Array.from({ length: 52 }, (_, i) => 104 + i),
    'action numbers 104..155 ascending',
  );
  assert.notEqual(selected, ENDING1_ROUTE, 'returns a fresh array, not the frozen route');
});

test('selectEnding1Steps: stopBeforeN selects exactly fromN <= n < stopBeforeN', () => {
  const beforeTerminal = selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 155 });
  assert.equal(beforeTerminal.length, 51, 'drops only the terminal action');
  assert.equal(beforeTerminal[0].n, 104, 'starts at the default fromN');
  assert.equal(beforeTerminal[beforeTerminal.length - 1].n, 154, 'stops right before 155');
  const window = selectEnding1Steps(ENDING1_ROUTE, { fromN: 120, stopBeforeN: 130 });
  assert.deepEqual(
    window.map((s) => s.n),
    [120, 121, 122, 123, 124, 125, 126, 127, 128, 129],
    'mid-route window in order',
  );
  const terminalOnly = selectEnding1Steps(ENDING1_ROUTE, { fromN: 155 });
  assert.deepEqual(terminalOnly.map((s) => s.n), [155], 'fromN on the terminal selects it alone');
});

test('selectEnding1Steps: pure over a custom tiny route', () => {
  const route = Object.freeze([{ n: 1 }, { n: 2 }, { n: 5 }].map((s) => Object.freeze(s)));
  assert.deepEqual(
    selectEnding1Steps(route, { fromN: 1, stopBeforeN: 5 }).map((s) => s.n),
    [1, 2],
    'custom route selection without touching the page',
  );
});

test('selectEnding1Steps: invalid stopBeforeN and fromN throw', () => {
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 103 }), /stopBeforeN 103 is not a route action number/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 200 }), /stopBeforeN 200 is not a route action number/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 104 }), /stopBeforeN 104 must be after fromN 104/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { fromN: 120, stopBeforeN: 110 }), /stopBeforeN 110 must be after fromN 120/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { fromN: 103 }), /fromN 103 is not a route action number/);
  assert.throws(() => selectEnding1Steps([], {}), /route is empty/);
});

test('runEnding1Steps: range validation is page-free, ctx page still required', async () => {
  const fakeCtx = {};
  await assert.rejects(() => runEnding1Steps(fakeCtx, { stopBeforeN: 999 }), /stopBeforeN 999 is not a route action number/);
  await assert.rejects(() => runEnding1Steps(fakeCtx, {}), /ctx with page required/);
});

test('runFreshEnding1: non-function prefixRun rejects without touching the page', async () => {
  let touched = false;
  const fakeCtx = { page: {}, record() { touched = true; } };
  await assert.rejects(() => runFreshEnding1(fakeCtx, { prefixRun: 'prefix' }), /prefix run callback required/);
  await assert.rejects(() => runFreshEnding1(fakeCtx, { prefixRun: 42 }), /prefix run callback required/);
  assert.equal(touched, false, 'no record call before the contract rejection');
});

test('driver module and its route source have no runtime import of .analysis', () => {
  for (const [label, source] of [['driver', driverSource]]) {
    const specifiers = [
      ...source.matchAll(/from\s+(['"])([^'"]+)\1/g),
      ...source.matchAll(/import\(\s*(['"])([^'"]+)\1\s*\)/g),
    ].map((m) => m[2]);
    assert.ok(specifiers.length > 0, `${label}: import specifiers found for the check`);
    for (const spec of specifiers) {
      assert.ok(!spec.includes('.analysis'), `${label}: runtime import specifier must not touch .analysis (got: ${spec})`);
    }
  }
  const dataSource = fs.readFileSync(new URL('./headless/fresh-ending1-data.mjs', import.meta.url), 'utf8');
  const dataSpecifiers = [...dataSource.matchAll(/from\s+(['"])([^'"]+)\1/g)].map((m) => m[2]);
  for (const spec of dataSpecifiers) {
    assert.ok(!spec.includes('.analysis'), `route data import must not touch .analysis (got: ${spec})`);
  }
});

test('registry: fresh-ending1-native stays registered as a thin runFreshEnding1 delegation', () => {
  const found = cases.find((c) => c.id === 'fresh-ending1-native');
  assert.ok(found, 'fresh-ending1-native registered');
  assert.equal(typeof found.run, 'function', 'registered run is a function');
  assert.equal(found.timeoutMs, 1_800_000, 'declared 1800000ms budget preserved');
  const idAt = casesSource.indexOf("id: 'fresh-ending1-native'");
  assert.ok(idAt >= 0, 'case id present in cases.mjs source');
  const runMark = 'run: async (ctx) => {';
  const bodies = [];
  let searchFrom = idAt;
  const runAt = casesSource.indexOf('run: async (ctx) =>', idAt);
  assert.ok(runAt >= 0, 'run callback present');
  if (casesSource.startsWith(runMark, runAt)) {
    let depth = 0;
    let i = runAt + runMark.length - 1;
    for (; i < casesSource.length; i++) {
      if (casesSource[i] === '{') depth += 1;
      else if (casesSource[i] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    bodies.push(casesSource.slice(runAt, i + 1));
    searchFrom = i;
  } else {
    const lineEnd = casesSource.indexOf('\n', runAt);
    bodies.push(casesSource.slice(runAt, lineEnd));
    searchFrom = lineEnd;
  }
  assert.ok(searchFrom > idAt, 'registry body located');
  const body = bodies[0];
  assert.match(body, /runFreshEnding1\(ctx\)/, 'thin body delegates to runFreshEnding1(ctx)');
  assert.ok(!body.includes('ENDING1_ROUTE'), 'no route executor inlined in the case body');
  assert.ok(!body.includes('investigateWorldLegal'), 'no step driver inlined in the case body');
});
