// Component regression, not a normal-story replay or native pixel proof.
// Corrected original component evidence (go13-running-playtime-20261005-v2):
// read mainFrame[0:64], anchor at48, pause at56, accumulator _lPlayTime.
// GO1/3 retain anchor100000/pause0/accumulator0, so their first three 55ms
// ticks accrue 55/110/165ms. Neither GO invokes PlaytimePause. The GO1
// loader6 reset and the next GO3 title Process are separate boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { PACK1_NATIVE_MAX_RANK_SECONDS } from '../src/game/profile.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
function extractFixture(path) {
  const text = readFileSync(new URL(path, import.meta.url), 'utf8');
  const tree = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = tree.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'fixture');
  assert.ok(node, `reviewed fixture exists in ${path}`);
  return text.slice(node.start, node.end);
}
// Extract only fixture declarations, never the other files' test registrations.
// The existing fixture executes verbatim current app frameLoop/GO functions;
// missing globals and rejected paint IO are not swallowed by these tests.
const existingFixture = new Function('assert', 'vm', 'createNativeGameOver', 'source', 'ast',
  `${extractFixture('./rop1-gameover-loader-preflight.test.js')}\nreturn fixture;`)
  (assert, vm, createNativeGameOver, source, ast);
const fixtureHost = options => {
  const h = existingFixture(options), clearRecordCalls = [];
  h.c.localStorage = {};
  h.c.PACK1_NATIVE_MAX_RANK_SECONDS = PACK1_NATIVE_MAX_RANK_SECONDS;
  h.c.recordHappyEndClear = (storage, playtimeMs, settings) => {
    clearRecordCalls.push({ storage, playtimeMs, settings });
  };
  h.clearRecordCalls = clearRecordCalls;
  return h;
};
const INITIAL = 0, PERIOD = 55;
const fixture = new Function('assert', 'existingFixture', 'source', 'ast', 'INITIAL', 'PERIOD',
  `${extractFixture('./rop1-gameover0-playtime.test.js')}\nreturn fixture;`)
  (assert, fixtureHost, source, ast, INITIAL, PERIOD);

for (const kind of [1, 3]) {
  test(`Pack1 GO${kind} retains native pause0 and accrues each actual 55ms RAF`, async () => {
    const h = await fixture({ kind }), c = h.c;
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(c.playtimeMs, tick * PERIOD, `GO${kind} running clock at RAF${tick}`);
      assert.equal(c.retainedNativePlaytimePaused, false);
    }
    assert.equal(h.paints.length, 3, 'the real GO controller still schedules its paints');
    assert.equal(c.gameFrame, 19, 'the real MainFrame counter advances with the GO paints');
  });

  test(`Pack1 GO${kind} preserves inherited pause1 without restarting playtime`, async () => {
    const h = await fixture({ kind, inheritedPaused: true }), c = h.c;
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(c.playtimeMs, INITIAL);
      assert.equal(c.retainedNativePlaytimePaused, true);
    }
    assert.equal(h.paints.length, 3, 'paused playtime does not suppress GO rendering');
  });

  for (const flag of ['appHidden', 'paused']) {
    test(`Pack1 GO${kind} ${flag} retains running playtime with native pause0`, async () => {
      const h = await fixture({ kind }), c = h.c;
      c[flag] = true;
      for (let tick = 1; tick <= 3; tick += 1) {
        h.frame(tick);
        assert.equal(c.playtimeMs, INITIAL + tick * PERIOD);
        assert.equal(c.retainedNativePlaytimePaused, false);
      }
      if (flag === 'appHidden') {
        assert.equal(h.paints.length, 0);
        assert.equal(c.gameFrame, 16);
      }
    });
  }
}

test('GO1/3 clock correction does not change the other packs terminal policy', async () => {
  for (const pack of [2, 3, 4, 5, 6]) for (const kind of [1, 3]) {
    const h = await fixture({ pack, kind });
    for (let tick = 1; tick <= 3; tick += 1) {
      h.frame(tick);
      assert.equal(h.c.playtimeMs, INITIAL, `Pack${pack} GO${kind}`);
      assert.equal(h.c.retainedNativePlaytimePaused, false);
    }
    assert.equal(h.c.gameFrame, 16);
  }
});

test('Pack1 happy-end GO2 still applies its separate native pause policy', async () => {
  const h = await fixture({ kind: 2 });
  assert.deepEqual(h.clearRecordCalls.map(({ playtimeMs }) => playtimeMs), [INITIAL],
    'GO2 owner start records one clear at the paused playtime');
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(h.c.playtimeMs, INITIAL);
    assert.equal(h.c.retainedNativePlaytimePaused, true);
  }
  assert.equal(h.paints.length, 3);
});
