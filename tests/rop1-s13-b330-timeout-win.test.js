/**
 * Approved ROP1-B330 (S13-04): winning in the frame the gas clock runs out
 * counts as a win. Native: MiniGame_Process 0x53c78 opens success popup 2
 * (SetPop), MiniGame_SetPop 0x53890..0x53894 pauses the clock banking
 * elapsed >= limit, MiniGame_Render 0x55014..0x55038 draws the popup then
 * GameFrame_drawTimer 0x3d60c..0x3d6cc expires even for a paused clock
 * (switch 110, game over 0). The port leaves the success result standing:
 * a zero timer readout while popup 2 is open is not a timeout.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((c) => walk(c, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}

const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function findFunctionNode(name) {
  let found = null;
  walk(ast, (node) => {
    if (found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
  });
  return found;
}

function makeHost(forId = 0) {
  const strip = { width: 107, height: 11 };
  const timerRun = { minutes: 1 };
  const miniSession = { id: forId };
  const fakeSession = {
    gamePack: { id: 1 },
    snapshot: () => ({ wait: 'minigame', pendingRequest: { type: 'minigame', id: forId } }),
  };
  const owner = {
    consumed: false, failed: false, sessionRef: fakeSession, token: 1,
    miniSession, id: forId, timer: timerRun, mounted: false,
  };
  const ctx = {
    halt: null, screen: 'game', session: fakeSession, request: 1,
    gate: { isCurrent: (t) => t === 1 }, timerRun, mg: null,
    minigameTimerStrip: () => strip,
  };
  const node = findFunctionNode('miniTimerPaintIsCurrent');
  assert.ok(node, 'miniTimerPaintIsCurrent exists');
  vm.createContext(ctx);
  vm.runInContext(appSource.slice(node.start, node.end), ctx);
  return { ctx, owner, miniSession, strip };
}

function receipt({ popup, expiryRemainingMs, strip, miniSession, id = 0 }) {
  return {
    session: miniSession,
    snapshot: { id, popup },
    stripReady: true,
    expiryRemainingMs,
    remainingMs: expiryRemainingMs,
    strip,
    canvas: null,
  };
}

test('Approved ROP1-B330: zero readout under success popup 2 is not a timeout', () => {
  const { ctx, owner, miniSession, strip } = makeHost();
  // Clock reaches zero in the frame the success popup opened: isCurrent is false.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession })),
    false,
    'popup-2 zero readout must not qualify as a timeout',
  );
  // Same zero readout with no success popup open still times out.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: -1, expiryRemainingMs: 0, strip, miniSession })),
    true,
    'popup -1 zero readout still qualifies as a timeout',
  );
  // Positive remaining never times out, win or not.
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 200, strip, miniSession })),
    false,
  );
  assert.equal(
    ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: -1, expiryRemainingMs: 200, strip, miniSession })),
    false,
  );
});

test('Approved ROP1-B330: only gas-clock IDs 0/1/2 stand as wins', () => {
  // IDs 4/5/6 keep the timeout even under popup 2 (not the gas-clock surface of S13-04).
  for (const id of [4, 5, 6]) {
    const { ctx, owner, miniSession, strip } = makeHost(id);
    assert.equal(
      ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession, id })),
      true,
      `ID${id} popup-2 zero still qualifies as a timeout`,
    );
  }
  for (const id of [1, 2]) {
    const { ctx, owner, miniSession, strip } = makeHost(id);
    assert.equal(
      ctx.miniTimerPaintIsCurrent(owner, receipt({ popup: 2, expiryRemainingMs: 0, strip, miniSession, id })),
      false,
      `ID${id} popup-2 zero must not qualify as a timeout`,
    );
  }
});
