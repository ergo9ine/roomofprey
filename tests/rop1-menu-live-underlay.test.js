// Actual renderGame source at its scene-input boundary. This unit fixture
// records buildSceneState and refuses paint ownership afterwards; it proves
// snapshot selection and input guards, not raster/native or story parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(resolve(import.meta.dirname, '../src/app.js'), 'utf8');
const actual = extractHostFunctions(source, ['renderGame', 'processNativeQuitSaveRender']).source;

function fixture({ pack = 1, open = true, gateCurrent = true, wait = null, skipping = false } = {}) {
  const retained = Object.freeze({ mapId: 4, wait, skipping, useData: Object.freeze([1, 11, 0]) });
  const live = Object.freeze({ mapId: 4, wait: null, skipping: false, useData: Object.freeze([-1, -1, -1]) });
  const calls = [], scenes = [];
  const session = {
    gamePack: { id: pack }, nativeCursorInput: false,
    hasPendingNativeWaitAck: () => false,
    snapshot() { calls.push('snapshot'); return live; },
    tick() { throw new Error('Render may not add a Process'); },
    didRender() { throw new Error('A refused paint may not advance state'); },
  };
  const c = vm.createContext({
    session, lastSnap: retained, request: 7, gameFrame: 5,
    menuRepaintWanted: null, quickSaveState: null, pendingNativeQuitSave: null, terminalGo: null,
    // Terminal hold prepares its GameOver owner art; the refused paint itself must still read/build nothing.
    ensureGameOverOwner: () => null, lastTick: 0,
    nativeTitleReturnOwnsInput: () => false,
    nativeMenu: { isOpen: () => open, snapshot: () => ({ epoch: 3, rev: 2 }) },
    gate: { isCurrent: token => gateCurrent && token === 7 },
    quickSaveOwnsInput: () => false,
    paintOwner: { busy: () => false, begin() { calls.push('begin'); return false; } },
    buildSceneState(snap) { calls.push('build'); scenes.push(snap); return { map: {}, face: null }; },
    gameStep() { throw new Error('Scene refresh may not step the game'); },
    processEffects() { throw new Error('Scene refresh may not consume effects'); },
    pauseWithBoundary(error) { throw error; },
  });
  vm.runInContext(actual, c);
  return { c, session, retained, live, calls, scenes };
}

test('Pack1 scheduled menu underlay reads live useData without Process or lastSnap mutation', async () => {
  const h = fixture();
  await h.c.renderGame(7, null, true);
  assert.equal(h.scenes.length, 1);
  assert.strictEqual(h.scenes[0], h.live, 'combine-arm cleared live useData; the retained badge snapshot is stale');
  assert.deepEqual(h.scenes[0].useData, [-1, -1, -1]);
  assert.deepEqual(h.calls, ['snapshot', 'build', 'begin']);
  assert.strictEqual(h.c.lastSnap, h.retained, 'read-only draw planning must not replace the Process snapshot');
  assert.equal(h.c.gameFrame, 5);
});

test('Pack1 menu callback retains pixels until its scheduled Render', async () => {
  const h = fixture();
  await h.c.renderGame(7);
  assert.deepEqual(h.calls, []);
  assert.strictEqual(h.c.lastSnap, h.retained);
  assert.equal(h.c.gameFrame, 5);
});

for (const [name, token, gateCurrent] of [
  ['replaced request', 6, true], ['stale generation', 7, false],
]) test(`Pack1 menu ${name} cannot read or build a new underlay`, async () => {
  const h = fixture({ gateCurrent });
  await h.c.renderGame(token, null, true);
  assert.deepEqual(h.calls, []);
  assert.strictEqual(h.c.lastSnap, h.retained);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains its existing menu scene snapshot`, async () => {
  const h = fixture({ pack });
  await h.c.renderGame(7, null, true);
  assert.deepEqual(h.calls, ['build', 'begin']);
  assert.strictEqual(h.scenes[0], h.retained);
  assert.strictEqual(h.c.lastSnap, h.retained);
  assert.equal(h.c.gameFrame, 5);
});

test('Pack1 non-menu Render preserves the Process snapshot selection', async () => {
  const h = fixture({ open: false });
  await h.c.renderGame(7, null, true);
  assert.deepEqual(h.calls, ['build', 'begin']);
  assert.strictEqual(h.scenes[0], h.retained);
});

for (const [name, options] of [
  ['loader hold', { wait: 'loader' }], ['terminal hold', { wait: 'gameover' }],
  ['skip hold', { skipping: true }],
]) test(`Pack1 menu live read does not bypass ${name}`, async () => {
  const h = fixture(options);
  await h.c.renderGame(7, null, true);
  assert.deepEqual(h.calls, []);
  assert.strictEqual(h.c.lastSnap, h.retained);
});
