// Actual host function scheduling checks; pixel parity is verified separately.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
function attach(c, names) {
  const context = vm.createContext(c);
  for (const name of names) {
    const node = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
      .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), context);
  }
  return c;
}
function stepFixture(pack = 1, kind = 0) {
  const writes = [], retries = [], errors = [];
  const controller = createNativeGameOver({ kind, rec0MaxFrames: 36, rec1MaxFrames: 8 });
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 21, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } }) };
  const owner = { ready: true, failed: false, completionArmed: null, sessionRef: session,
    controller, lastTick: 400000, kind, hasPainted: false, paintSerial: 0,
    assets: {}, token: 1, occurrenceBound: 1, sessionToken: 1 };
  const c = attach({ session, terminalGo: owner, request: 1, gameFrame: 3, gameTickMs: 55,
    GAME_PACK: { id: pack }, INSPECT: false, sprites: null, renderer: {},
    gate: { isCurrent: token => token === 1 },
    gameOverPlan: display => ({ ...display }), paintGameOverPlan() {},
    stageAndCommitTerminalPlan: () => { writes.push(c.gameFrame); return 'painted'; },
    createTerminalReceipt: value => value, pushTerminalReceipt() {},
    retryGameOverOwner: now => retries.push(now), notify: e => errors.push(e),
  }, ['nextTickAnchor', 'stepGameOverOwner']);
  return { c, owner, writes, retries, errors };
}

test('GO0 advances MainFrame on all 156 due ticks including the no-draw loader reservation', () => {
  const { c, owner, writes, errors } = stepFixture();
  for (let i = 1; i <= 156; i++) c.stepGameOverOwner(400000 + i * 55);
  assert.equal(c.gameFrame, 159);
  // Native state transitions 32/54/77/138 hold the preceding image;
  // they are real MainFrame ticks, not new paints or paint retries.
  const noDrawTicks = new Set([32, 54, 77, 138, 156]);
  assert.equal(writes.length, 151);
  assert.deepEqual(writes, Array.from({ length: 156 }, (_, i) => i + 1)
    .filter(tick => !noDrawTicks.has(tick)).map(tick => tick + 3));
  assert.equal(owner.completionArmed.kind, 0);
  assert.deepEqual(errors, []);
  c.stepGameOverOwner(408635);
  assert.equal(c.gameFrame, 159, 'completed owner does not tick twice');
});

test('preflight, early RAF, stale session and failed-paint retry do not advance MainFrame', () => {
  const { c, owner, writes, retries } = stepFixture();
  owner.ready = false; c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 3);
  owner.ready = true; c.stepGameOverOwner(400054); assert.equal(c.gameFrame, 3);
  const live = c.session; c.session = {}; c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 3);
  c.session = live; owner.failed = true; c.stepGameOverOwner(400055);
  assert.deepEqual(retries, [400055]); assert.equal(c.gameFrame, 3); assert.equal(writes.length, 0);
  owner.failed = false; c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 4);
});

test('native MainFrame wraps 1001 to 0 and other packs retain their existing counter', () => {
  const a = stepFixture(); a.c.gameFrame = 1000;
  a.c.stepGameOverOwner(400055); assert.equal(a.c.gameFrame, 1001);
  a.c.stepGameOverOwner(400110); assert.equal(a.c.gameFrame, 0);
  for (const pack of [2, 3, 4, 5, 6]) {
    const b = stepFixture(pack); b.c.stepGameOverOwner(400055); assert.equal(b.c.gameFrame, 3);
  }
});

for (const kind of [1, 2, 3]) test(`Pack1 GO${kind} uses the same outer MainFrame counter`, () => {
  const { c, errors } = stepFixture(1, kind);
  c.stepGameOverOwner(400055); assert.equal(c.gameFrame, 4); assert.deepEqual(errors, []);
});

function resumeFixture(pack = 1, reason = 'gameover-retry') {
  const calls = [];
  let effects = [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', kind: 7, reason, originMapId: 21, targetMapId: 16 }];
  const snapshot = { mapId: 21, wait: 'loader', pendingLoader: { kind: 7, reason, originMapId: 21, targetMapId: 16 } };
  const session = { gamePack: { id: pack }, snapshot: () => snapshot,
    drainEffects: () => { const result = effects; effects = []; return result; } };
  const c = attach({ session, lastSnap: null, request: 1, gameFrame: 159, pageIndex: 4,
    revealShown: 12, lastDialogueKey: 'old-dialogue', lastPanelSig: 'old-panel',
    gate: { isCurrent: token => token === 1 }, portraits: { reset: () => calls.push('portrait') },
    syncChrome: () => calls.push('chrome'), syncPlacedBank: () => calls.push('placed'),
    trackKeyFor: () => 'bgm:1', ensureTrack: () => calls.push('music'),
    dialogueKeyOf: () => 'next-dialogue', renderGame: () => calls.push('paint'),
    paintOwner: { busy: () => false }, pauseWithBoundary: () => calls.push('halt'),
  }, ['processEffects', 'consumeEntryEffects', 'afterCoreResume']);
  return { c, calls, snapshot };
}

test('retry reservation consumes effects but holds old room, phase, portraits, audio and paint', () => {
  const { c, calls } = resumeFixture();
  c.afterCoreResume();
  assert.deepEqual(calls, ['chrome']);
  assert.equal(c.lastSnap.mapId, 21); assert.equal(c.lastSnap.wait, 'loader');
  assert.equal(c.gameFrame, 159); assert.equal(c.pageIndex, 4); assert.equal(c.revealShown, 12);
  assert.equal(c.lastDialogueKey, 'old-dialogue');
  assert.deepEqual(c.session.drainEffects(), []);
  c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'initialized', kind: 7, reason: 'gameover-retry' }], 1);
  assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
  assert.deepEqual(calls, ['chrome', 'portrait']);
});

test('non-retry and other-pack handoffs keep their existing refresh path', () => {
  for (const [pack, reason] of [[1, 'event-map'], [2, 'gameover-retry']]) {
    const { c, calls } = resumeFixture(pack, reason);
    c.afterCoreResume();
    assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
    assert.ok(calls.includes('portrait')); assert.ok(calls.includes('placed'));
    assert.ok(calls.includes('music')); assert.ok(calls.includes('paint'));
  }
});
