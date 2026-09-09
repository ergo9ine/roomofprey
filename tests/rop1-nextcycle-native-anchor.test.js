// Component regressions using verbatim app functions and the real VM. The
// storage/paint fixture is not an earned story replay or native pixel proof.
// APK LoadFrame_Process 0x4d78c skips PlaytimeStart for automatic -3.
// Approved ROP1-B63 resets the new cycle's total and anchor together,
// retaining the existing pause/room-resume policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { saveGame, loadGame, fingerprintOf, slotKey } from '../src/storage/saves.js';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../src/ui/native-title-transaction.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

// Reuse existing setup only; never execute another file's test registrations.
// Only imports/import.meta.url are rebound. Product function bodies stay exact.
const setupUrl = new URL('./rop1-checkpoint-playtime-resume.test.js', import.meta.url);
const setupText = fs.readFileSync(setupUrl, 'utf8');
const setupAst = parse(setupText, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const firstTest = setupAst.body.find(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.name === 'test');
assert.ok(firstTest);
let setup = setupText.slice(0, firstTest.range[0]);
const edits = setupAst.body.filter(n => n.type === 'ImportDeclaration')
  .map(n => ({ start: n.range[0], end: n.range[1], text: '' }));
function visit(node, callback) {
  if (!node || typeof node !== 'object') return;
  callback(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(n => visit(n, callback));
    else if (value?.type) visit(value, callback);
  }
}
visit(setupAst, node => {
  if (node.type === 'MemberExpression' && node.object?.type === 'MetaProperty'
    && node.object.meta.name === 'import' && node.object.property.name === 'meta'
    && node.property.name === 'url' && node.range[1] < firstTest.range[0]) {
    edits.push({ start: node.range[0], end: node.range[1], text: JSON.stringify(setupUrl.href) });
  }
});
for (const edit of edits.sort((a, b) => b.start - a.start)) {
  setup = setup.slice(0, edit.start) + edit.text + setup.slice(edit.end);
}
// LoadFrame_Process 0x4d79c -> PlaytimeStart is still exercised by the real
// nested fixture; forward its session decorator along with GameSession.
const { loadedFixture, app } = new Function('assert', 'fs', 'vm', 'parse', 'GameSession', 'trackNativeNotebookColor', 'isRoomIdle',
  'saveGame', 'loadGame', 'fingerprintOf', 'slotKey', 'createNativeTitleMenu', 'mountNativeTitleMenu',
  'decideCheckpointContinue', 'decideNoCheckpointContinue', 'extractHostFunctions', 'installHostInputState', 'URL',
  `${setup}\nreturn {loadedFixture, app};`)(assert, fs, vm, parse, GameSession, trackNativeNotebookColor, isRoomIdle,
  saveGame, loadGame, fingerprintOf, slotKey, createNativeTitleMenu, mountNativeTitleMenu,
  decideCheckpointContinue, decideNoCheckpointContinue, extractHostFunctions, installHostInputState, URL);
const PERIOD = 55, RESTORE = 100050, LOADER = 116665;
const ast = parse(app, { ecmaVersion: 'latest', sourceType: 'module', range: true });
function initializer(name) {
  const found = [];
  visit(ast, n => { if (n.type === 'VariableDeclarator' && n.id.name === name) found.push(n.init); });
  assert.equal(found.length, 1, `unique product initializer ${name}`);
  return app.slice(...found[0].range);
}
function installClockFunctions(c) {
  for (const name of ['isNewCycleGameoverResolve', 'handleGameoverResolveClock']) {
    const source = extractHostFunctions(app, [name]).source;
    vm.runInContext(source, c);
    assert.equal(c[name].toString(), source.trim());
  }
}

test('native segment anchor starts at the actual process BSS zero', () => {
  assert.equal(vm.runInNewContext(initializer('retainedNativePlaytimeAnchor')), 0);
});

for (const paused of [false, true]) {
  test(`ROP1-B63 real loader6 and following C0 RAFs start a fresh pause${Number(paused)} segment`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    installClockFunctions(c);
    // Explicit component fixture: reserve GO1 via the real VM's public method;
    // its controller's first three paints have separate unchanged regressions.
    c.session.fireYieldAction({ op: 18, id: 1 });
    c.session.drainEffects();
    c.session.resolveGameOver();
    c.session.drainEffects();
    assert.equal(c.session.snapshot().pendingLoader.kind, 6);
    assert.equal(c.session.snapshot().pendingLoader.reason, 'gameover-nextcycle');
    const sameSession = c.session, previousClear = c.session.game.clearCount;
    c.lastSnap = c.session.snapshot();
    c.lastTick = c.lastPlaytimeTick = LOADER - PERIOD;
    c.gameFrame = 302;
    c.playtimeMs = paused ? 5000 : 21610;
    c.retainedNativePlaytimeAnchor = paused ? 90000 : 100000;
    c.retainedNativePlaytimePaused = paused;
    c.pendingCheckpointPlaytimeResume = null;
    for (let n = 0; n <= 3; n += 1) {
      const now = LOADER + n * PERIOD;
      await f.frame(now);
      assert.equal(c.session, sameSession);
      assert.equal(c.session.game.clearCount, previousClear + 1);
      assert.equal(c.session.snapshot().mapId, 105);
      assert.equal(c.session.snapshot().wait, 'delay', 'real C0, not a forced idle destination');
      assert.equal(c.gameFrame, n);
      assert.equal(c.playtimeMs, paused ? 0 : n * PERIOD);
      assert.equal(c.lastPlaytimeTick, now, 'loader does not drop the first following slice');
      assert.equal(c.retainedNativePlaytimeAnchor, LOADER);
      assert.equal(c.retainedNativePlaytimePaused, paused);
      if (paused) {
        assert.equal(c.pendingCheckpointPlaytimeResume.session, sameSession);
        assert.equal(c.pendingCheckpointPlaytimeResume.request, c.request);
      } else assert.equal(c.pendingCheckpointPlaytimeResume, null);
    }
    assert.deepEqual(f.storage(), f.rawBefore);
  });

  test(`actual checkpoint PlaytimeStart replaces anchor and unpauses pause${Number(paused)} (ROP1-B124)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE);
    assert.equal(c.retainedNativePlaytimePaused, false, 'Approved ROP1-B124 clears pause on Continue');
    await f.frame(RESTORE + PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE, 'C0 does not restart the native segment');
    assert.equal(c.playtimeMs, 7890 + PERIOD, 'Approved ROP1-B124 accrues opening C0 playtime');
    assert.deepEqual(f.storage(), f.rawBefore);
  });

  test(`real room Process preserves the already-running anchor after C0 (pause${Number(paused)}, ROP1-B124)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    let now = RESTORE, steps = 0;
    while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) await f.frame(now += PERIOD);
    assert.ok(isRoomIdle(c.session.snapshot()), 'bounded real fade/title C0 retires');
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE, 'owner-installing Render is not room Process');
    assert.equal(c.retainedNativePlaytimePaused, false);
    const before = c.playtimeMs;
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE);
    assert.equal(c.playtimeMs, before + PERIOD);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, RESTORE,
      'repeated PlaytimePause(0) must not restart an already-running segment');
    assert.equal(c.playtimeMs, before + 2 * PERIOD);
    assert.deepEqual(f.storage(), f.rawBefore);
  });
}

for (const paused of [false, true]) {
  test(`actual deferred new-game loader starts a new anchor and unpauses pause${Number(paused)} through C0 (ROP1-B120)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    c.retainedNativePlaytimeAnchor = 90000;
    c.session.startNewGame({ route: 0, deferLoader: true });
    assert.equal(c.session.snapshot().pendingLoader.reason, 'new-game');
    c.lastSnap = c.session.snapshot();
    c.lastTick = c.lastPlaytimeTick = 120000 - PERIOD;
    for (let n = 0; n <= 3; n += 1) {
      await f.frame(120000 + n * PERIOD);
      assert.equal(c.session.snapshot().mapId, 105);
      assert.equal(c.session.snapshot().wait, 'delay');
      assert.equal(c.gameFrame, n);
      // Approved ROP1-B120 (S19-01, round 10): loader6 clears inherited pause so every new game counts its opening.
      assert.equal(c.playtimeMs, n * PERIOD);
      assert.equal(c.lastPlaytimeTick, 120000 + n * PERIOD);
      assert.equal(c.retainedNativePlaytimeAnchor, 120000);
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
    }
  });

  test(`new-game initialized host boundary clears pause${Number(paused)} and preserves running anchor across first room Process (ROP1-B120)`, async () => {
    const f = await loadedFixture(paused), c = f.c;
    // This companion host test uses the existing real map19 C0 fixture for its
    // bounded fade/title -> room transition, not a claim that new game loads19.
    // The actual deferred-new-game test above independently verifies map105.
    c.retainedNativePlaytimeAnchor = 90000;
    c.lastTick = 120000;
    f.set(120000);
    c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'initialized', kind: 6, reason: 'new-game' }], c.request);
    let now = 120000, steps = 0;
    assert.equal(c.playtimeMs, 0);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) {
      await f.frame(now += PERIOD);
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.retainedNativePlaytimeAnchor, 120000);
      assert.equal(c.playtimeMs, now - 120000);
    }
    assert.ok(isRoomIdle(c.session.snapshot()));
    const before = c.playtimeMs;
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, 120000);
    assert.equal(c.pendingCheckpointPlaytimeResume, null);
    assert.equal(c.playtimeMs, before + PERIOD);
    await f.frame(now += PERIOD);
    assert.equal(c.retainedNativePlaytimeAnchor, 120000);
    assert.equal(c.playtimeMs, before + 2 * PERIOD);
  });
}

test('unrelated resolve kinds and unrelated effects cannot reset or reanchor playtime', async () => {
  const f = await loadedFixture(false), c = f.c;
  installClockFunctions(c);
  const before = [c.playtimeMs, c.lastPlaytimeTick, c.retainedNativePlaytimeAnchor];
  for (const effect of [{ type: 'gameoverResolve', kind: 0 }, { type: 'gameoverResolve', kind: 2 },
    { type: 'gameoverResolve', kind: 3 }, { type: 'mapEnter', kind: 1 }]) {
    assert.equal(c.handleGameoverResolveClock(effect), false);
    assert.deepEqual([c.playtimeMs, c.lastPlaytimeTick, c.retainedNativePlaytimeAnchor], before);
  }
});
