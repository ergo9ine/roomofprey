// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-gameover-loader-preflight.test.js
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import {
  createRop1HostContext,
  disposeRop1HostContext,
  makeStubCanvas,
  makeStubRenderer,
} from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import test from 'node:test';

// Actual modular Pack-1 host scheduling (room-paint + choice-terminal +
// frame-loop lanes). Raster/native parity is checked separately.

// Terminal compositor staging creates an offscreen canvas from the document.
// Every fixture shares the same inert 2d surface.
globalThis.document = {
  createElement: () => {
    const canvas = makeStubCanvas({ width: 240, height: 400 });
    canvas.ctx.canvas = canvas;
    return canvas;
  },
};

const terminalImage = () => {
  const canvas = makeStubCanvas({ width: 8, height: 8 });
  canvas.ctx.canvas = canvas;
  return canvas;
};

function fixture({ pack = 1, kind = 1 } = {}) {
  const groups = [], errors = [], presents = [];
  const pendingAssets = [];
  let hostNow = 782715;
  const snap = { mapId: 109, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } };
  const session = { gamePack: { id: pack }, hasPendingNativeWaitAck: () => false, snapshot: () => snap };
  const renderer = makeStubRenderer({
    loadImage: async () => new Promise((resolve) => { pendingAssets.push(() => resolve(terminalImage())); }),
    present: () => { presents.push({ frame: c.gameFrame, paintSerial: c.terminalGo?.paintSerial ?? 0 }); },
    invalidate: () => {},
  });
  renderer.ctx.canvas = { width: 240, height: 400 };
  const noop = () => {};
  const c = createRop1HostContext({
    GAME_PACK: { id: pack },
    session,
    request: 2,
    screen: 'game',
    lastSnap: snap,
    lastTick: hostNow,
    gameFrame: 16,
    gameTickMs: 55,
    Date: { now: () => hostNow },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: noop,
    gate: { issue: () => 2, isCurrent: (token) => token === 2 },
    gameTouchClock: () => hostNow,
    renderer,
    notify: (message) => errors.push(message),
    syncChrome: noop,
    childItems: (name) => {
      groups.push(name);
      return Array.from({ length: 8 }, (_, index) => ({ url: `${name}${index}`, format: 'png' }));
    },
  });
  c.state.assets.sprites = new Map([
    ['s/REC0', { parsed: {} }],
    ['s/REC1', { parsed: { sequences: [{}, { frameCount: 8 }] } }],
  ]);
  const rawFrameLoop = c.frameLoop;
  c.frameLoop = (now) => {
    if (typeof now === 'number') hostNow = now;
    return rawFrameLoop(now);
  };
  const resolveAssets = () => {
    const pending = pendingAssets.splice(0);
    for (const resolve of pending) resolve();
    return pending.length;
  };
  return {
    c, groups, errors, presents,
    resolveAssets,
    dispose: () => disposeRop1HostContext(c),
  };
}

test('ROP1 loader9 reservation prepares GO1 without paint; next due RAF is the first native step', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2, null, true);
  assert.ok(c.terminalGo, 'reservation starts asset preflight before next RAF');
  const owner = c.terminalGo;
  assert.equal(owner.lastTick, 782715); assert.equal(owner.ready, false);
  assert.equal(c.gameFrame, 16); assert.equal(owner.controller.state.counter, 0); assert.equal(owner.paintSerial, 0);
  assert.equal(h.resolveAssets(), 8); assert.equal(await owner.preflight, 'ready');
  c.frameLoop(782769); assert.equal(c.gameFrame, 16); assert.equal(owner.paintSerial, 0);
  c.frameLoop(782770);
  assert.equal(c.gameFrame, 17); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.controller.state.alpha, 8);
  assert.equal(owner.paintSerial, 1); assert.equal(h.presents.length, 1);
  c.frameLoop(782770); assert.equal(c.gameFrame, 17); assert.equal(owner.paintSerial, 1);
  c.frameLoop(782825); assert.equal(c.gameFrame, 18); assert.equal(owner.paintSerial, 2);
  assert.deepEqual(h.errors, []);
  h.dispose();
});

test('repeated incidental renders reuse the preparation and never reanchor its due clock', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2); const owner = c.terminalGo; assert.ok(owner);
  c.lastTick = 782740; await c.renderGame(2);
  assert.equal(c.terminalGo, owner); assert.equal(owner.lastTick, 782715);
  assert.deepEqual(h.groups, ['s/REM0']);
  h.resolveAssets(); await owner.preflight;
  await c.renderGame(2); assert.equal(owner.controller.state.counter, 0); assert.equal(owner.paintSerial, 0);
  h.dispose();
});

test('slow preflight holds the previous surface and a replaced session cannot adopt it', async () => {
  const h = fixture(), { c } = h;
  await c.renderGame(2); const owner = c.terminalGo; assert.ok(owner);
  c.frameLoop(782770); assert.equal(c.gameFrame, 16); assert.equal(owner.paintSerial, 0);
  c.session = { ...c.session };
  h.resolveAssets(); assert.equal(await owner.preflight, 'stale');
  assert.equal(owner.ready, false); assert.equal(owner.assets, null); assert.equal(owner.paintSerial, 0);
  h.dispose();
});

test('stale render tokens cannot create a loader9 owner', async () => {
  const h = fixture(); await h.c.renderGame(1);
  assert.equal(h.c.terminalGo, null); assert.deepEqual(h.groups, []); assert.equal(h.c.terminalGo?.paintSerial ?? 0, 0);
  h.dispose();
});

test('credits and packs2 through6 keep the existing terminal render guard', async () => {
  const credits = fixture(); credits.c.lastSnap.wait = 'credits'; credits.c.lastSnap.pendingRequest = { type: 'credits' };
  await credits.c.renderGame(2); assert.equal(credits.c.terminalGo, null); assert.deepEqual(credits.groups, []);
  credits.dispose();
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }); await h.c.renderGame(2);
    assert.equal(h.c.terminalGo, null); assert.deepEqual(h.groups, []); assert.equal(h.c.gameFrame, 16);
    h.dispose();
  }
});

test('all ROP1 gameover kinds may prepare without consuming their first render', async () => {
  for (const kind of [0, 1, 2, 3]) {
    const h = fixture({ kind }); await h.c.renderGame(2);
    assert.ok(h.c.terminalGo); assert.deepEqual(h.groups, kind === 2 ? ['s/REM1', 's/REM2'] : ['s/REM0']);
    assert.equal(h.c.terminalGo.hasPainted, false);
    assert.equal(h.c.gameFrame, 16); assert.equal(h.c.terminalGo.paintSerial, 0);
    h.resolveAssets(); assert.equal(await h.c.terminalGo.preflight, 'ready');
    h.dispose();
  }
});

test('malformed pending gameover does not start resource loading', async () => {
  const h = fixture(); h.c.lastSnap.pendingRequest = { type: 'gameover', id: 4 };
  await h.c.renderGame(2); assert.equal(h.c.terminalGo, null); assert.deepEqual(h.groups, []);
  h.dispose();
});
