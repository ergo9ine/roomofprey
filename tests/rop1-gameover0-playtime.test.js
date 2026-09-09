// Component regression, NOT a normal-story replay or native pixel proof.
// Reuse the existing GO fixture and exact current app functions. The fixture
// controls the session snapshot, initial clock/pause bit, assets and paint IO.
// Native evidence: consecutive GO0 rows16598/16599 retain accumulator496870,
// anchor137730, pause0 and bInGame1, while the effective playtime increases
// 1328030 -> 1328085. GameOver/loader7 do not introduce PlaytimePause/Start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const fixtureSource = readFileSync(new URL('./rop1-gameover-loader-preflight.test.js', import.meta.url), 'utf8');
const fixtureAst = parse(fixtureSource, { ecmaVersion: 'latest', sourceType: 'module' });
const fixtureNode = fixtureAst.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'fixture');
assert.ok(fixtureNode, 'reuse the reviewed GO fixture without evaluating its test registrations');
const existingFixture = new Function('assert', 'vm', 'createNativeGameOver', 'source', 'ast',
  `${fixtureSource.slice(fixtureNode.start, fixtureNode.end)}\nreturn fixture;`)
  (assert, vm, createNativeGameOver, source, ast);

const INITIAL = 1328030, PERIOD = 55;

async function fixture({ pack = 1, kind = 0, inheritedPaused = false } = {}) {
  const h = existingFixture({ pack, kind }), c = h.c;
  c.playtimeMs = INITIAL;
  c.retainedNativePlaytimePaused = inheritedPaused;
  c.paused = false;
  let wall = c.lastPlaytimeTick;
  c.Date = { now: () => wall };
  // The existing fixture owns a genuine native GO controller with controlled
  // asset IO. No playback-clock or product-function body is substituted.
  const owner = c.ensureGameOverOwner();
  assert.ok(owner);
  h.resolveAssets();
  assert.equal(await owner.preflight, 'ready');
  assert.equal(owner.kind, kind);
  const frameNode = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'frameLoop');
  assert.equal(c.frameLoop.toString(), source.slice(frameNode.start, frameNode.end));
  const startedAt = c.lastPlaytimeTick;
  return { ...h, owner, startedAt,
    frame(tick) {
      wall = startedAt + tick * PERIOD;
      const previousPlaytimeTick = c.lastPlaytimeTick;
      c.frameLoop(startedAt + tick * PERIOD);
      assert.deepEqual(h.errors, []);
      // GameOver_SetElementFunc0x3e5c8/cc: Null lifecycle callbacks retain
      // the running segment; hidden RAFs must not erase suspended time.
      assert.equal(c.lastPlaytimeTick, startedAt + tick * PERIOD);
    },
  };
}

test('Pack1 GO0 with inherited pause0 accrues each actual 55ms RAF', async () => {
  const h = await fixture(), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + tick * PERIOD,
      `GO0 must retain running native playtime at RAF${tick}`);
    assert.equal(c.retainedNativePlaytimePaused, false);
  }
  assert.equal(h.paints.length, 3, 'real GO step/paint scheduling still executes');
  assert.equal(c.gameFrame, 19);
});

test('Pack1 GO0 with inherited pause1 stays frozen without changing the bit', async () => {
  const h = await fixture({ inheritedPaused: true }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL);
    assert.equal(c.retainedNativePlaytimePaused, true);
  }
  assert.equal(h.paints.length, 3, 'playtime pause does not fabricate a stopped GO controller');
});

for (const flag of ['appHidden', 'paused']) test(`Pack1 GO0 ${flag} preserves running playtime under Null lifecycle`, async () => {
  const h = await fixture(), c = h.c;
  c[flag] = true;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + tick * PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false,
      'component RAF must not synthesize the separate lifecycle pause call');
  }
  if (flag === 'appHidden') {
    assert.equal(h.paints.length, 0);
    assert.equal(c.gameFrame, 16);
  }
});

for (const inheritedPaused of [false, true]) test(`Pack1 GO3 retains the native clock with inherited pause${Number(inheritedPaused)}`, async () => {
  const h = await fixture({ kind: 3, inheritedPaused }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL + (inheritedPaused ? 0 : tick * PERIOD));
    assert.equal(c.retainedNativePlaytimePaused, inheritedPaused);
  }
  assert.equal(h.paints.length, 3);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} shared GO0 host branch keeps its existing frozen policy`, async () => {
  const h = await fixture({ pack }), c = h.c;
  for (let tick = 1; tick <= 3; tick += 1) {
    h.frame(tick);
    assert.equal(c.playtimeMs, INITIAL);
    assert.equal(c.retainedNativePlaytimePaused, false);
  }
  assert.equal(c.gameFrame, 16, 'the canary does not add the Pack1 MainFrame counter to other packs');
});
