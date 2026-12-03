// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-gameover-loader-preflight.test.js
import { createNativeGameOver } from '../../../src/ui/native-gameover.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Actual app scheduling functions; raster/native parity is checked separately.

const source = readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
function fixture({ pack = 1, kind = 1 } = {}) {
  const paints = [], loads = [], errors = [];
  let resolveAssets;
  const assetsReady = new Promise(resolve => { resolveAssets = resolve; });
  const snap = { mapId: 109, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } };
  const session = { gamePack: { id: pack }, hasPendingNativeWaitAck: () => false, snapshot: () => snap };
  const noop = () => {};
  const c = { session, lastSnap: snap, request: 2, screen: 'game', appHidden: false, halt: false,
    paused: false, retainedNativePlaytimePaused: false, playtimeMs: 0,
    lastTick: 782715, lastPlaytimeTick: 782715, lastMenuTick: 782715, gameFrame: 16, gameTickMs: 55,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0, terminalSessionToken: 0, terminalSessionRef: null,
    menuRepaintWanted: null, nativeMenu: { isOpen: () => false }, nativeTitleReturnOwnsInput: () => false,
    processNativeTitleReturn: () => false, requestAnimationFrame: noop, gate: { isCurrent: t => t === c.request },
    GAME_PACK: { id: pack }, INSPECT: false, createNativeGameOver,
    sprites: new Map([['s/REC0', { parsed: {} }], ['s/REC1', { parsed: { sequences: [{}, { frameCount: 8 }] } }]]),
    resolveGameOverAssets: id => { loads.push(id); return assetsReady; }, notify: message => errors.push(message),
    renderer: {}, gameOverPlan: display => ({ ...display }), paintGameOverPlan: noop,
    stageAndCommitTerminalPlan: (_renderer, _assets, plan, _paint, isCurrent) => {
      assert.equal(isCurrent(), true); paints.push({ frame: c.gameFrame, counter: plan.counter, alpha: plan.alpha }); return 'painted';
    }, createTerminalReceipt: value => value, pushTerminalReceipt: noop, syncChrome: noop,
    drainGameOverCompletion: noop, retryGameOverOwner: () => { throw new Error('Unexpected retry'); },
  };
  vm.createContext(c);
  // ROP1-B66 (S18-02): pack-1 frame scheduling samples MC_knlCurrentTime
  // 0x620bc through gameTouchClock, so the extracted host needs that binding.
  for (const name of ['createPaintOwner', 'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
    'ensureGameOverOwner', 'nextTickAnchor', 'stepGameOverOwner', 'frameLoop', 'renderGame', 'gameTouchClock']) {
    const node = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
      .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name); vm.runInContext(source.slice(node.start, node.end), c);
  }
  c.paintOwner = c.createPaintOwner();
  // Approved ROP1-B66 (S18-02): frameLoop samples the pack-1 monotonic frame
  // clock instead of its RAF argument. Keep the explicit frame timestamps
  // authoritative by feeding the same sample through gameTouchClock.
  let hostNow = 782715;
  const rawFrameLoop = c.frameLoop;
  c.rawFrameLoop = rawFrameLoop;
  c.gameTouchClock = () => hostNow;
  c.frameLoop = now => { hostNow = now ?? hostNow; return rawFrameLoop(now); };
  return { c, paints, loads, errors, resolveAssets: () => resolveAssets({}) };
}

test('ROP1 loader9 reservation prepares GO1 without paint; next due RAF is the first native step', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2, null, true);
  assert.ok(c.terminalGo, 'reservation starts asset preflight before next RAF');
  const owner = c.terminalGo;
  assert.equal(owner.lastTick, 782715); assert.equal(owner.ready, false);
  assert.equal(c.gameFrame, 16); assert.equal(owner.controller.state.counter, 0); assert.deepEqual(h.paints, []);
  h.resolveAssets(); assert.equal(await owner.preflight, 'ready');
  c.frameLoop(782769); assert.equal(c.gameFrame, 16); assert.deepEqual(h.paints, []);
  c.frameLoop(782770);
  assert.equal(c.gameFrame, 17); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.controller.state.alpha, 8);
  assert.equal(h.paints.length, 1); assert.equal(owner.paintSerial, 1);
  c.frameLoop(782770); assert.equal(c.gameFrame, 17); assert.equal(h.paints.length, 1);
  c.frameLoop(782825); assert.equal(c.gameFrame, 18); assert.equal(h.paints.length, 2);
  assert.deepEqual(h.errors, []);
});

test('repeated incidental renders reuse the preparation and never reanchor its due clock', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2); const owner = c.terminalGo; assert.ok(owner);
  c.lastTick = 782740; await c.renderGame(2);
  assert.equal(c.terminalGo, owner); assert.equal(owner.lastTick, 782715); assert.deepEqual(h.loads, [1]);
  h.resolveAssets(); await owner.preflight;
  await c.renderGame(2); assert.equal(owner.controller.state.counter, 0); assert.deepEqual(h.paints, []);
});

test('slow preflight holds the previous surface and a replaced session cannot adopt it', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2); const owner = c.terminalGo; assert.ok(owner);
  c.frameLoop(782770); assert.equal(c.gameFrame, 16); assert.deepEqual(h.paints, []);
  c.session = { ...c.session };
  h.resolveAssets(); assert.equal(await owner.preflight, 'stale');
  assert.equal(owner.ready, false); assert.equal(owner.assets, null); assert.deepEqual(h.paints, []);
});

test('stale render tokens cannot create a loader9 owner', async () => {
  const h = fixture(); await h.c.renderGame(1);
  assert.equal(h.c.terminalGo, null); assert.deepEqual(h.loads, []); assert.deepEqual(h.paints, []);
});

test('credits and packs2 through6 keep the existing terminal render guard', async () => {
  const credits = fixture(); credits.c.lastSnap.wait = 'credits'; credits.c.lastSnap.pendingRequest = { type: 'credits' };
  await credits.c.renderGame(2); assert.equal(credits.c.terminalGo, null); assert.deepEqual(credits.loads, []);
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }); await h.c.renderGame(2);
    assert.equal(h.c.terminalGo, null); assert.deepEqual(h.loads, []); assert.equal(h.c.gameFrame, 16);
  }
});

test('all ROP1 gameover kinds may prepare without consuming their first render', async () => {
  for (const kind of [0, 1, 2, 3]) {
    const h = fixture({ kind }); await h.c.renderGame(2);
    assert.ok(h.c.terminalGo); assert.deepEqual(h.loads, [kind]); assert.equal(h.c.terminalGo.hasPainted, false);
    assert.equal(h.c.gameFrame, 16); assert.deepEqual(h.paints, []);
    h.resolveAssets(); assert.equal(await h.c.terminalGo.preflight, 'ready');
  }
});

test('malformed pending gameover does not start resource loading', async () => {
  const h = fixture(); h.c.lastSnap.pendingRequest = { type: 'gameover', id: 4 };
  await h.c.renderGame(2); assert.equal(h.c.terminalGo, null); assert.deepEqual(h.loads, []);
});
