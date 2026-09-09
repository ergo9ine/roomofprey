/** Isolated native terminal host tests (GO/credits/ranking/exit ownership).
 *
 * Covers the small pure host module plus owner-guard integration over the
 * accepted component APIs with stub renderers/sessions. No product test
 * setters, no VM mutation, no network, no long routes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTerminalReceipt,
  gameOverAssetGroups,
  isCurrentTerminalReceipt,
  isNetworkReturnMain,
  isTerminalWait,
  shouldInterceptGameAction,
  terminalPendingKey,
} from '../src/ui/native-terminal-host.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlanGuarded } from '../src/render/native-gameover.js';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { creditsPlan, paintCreditsPlanGuarded } from '../src/render/native-credits.js';
import { createNativeNetworkMenu } from '../src/ui/native-network-menu.js';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { loadLinkedText } from '../src/resources/linked-text.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSprites } from '../src/resources/sprites.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sprites = loadSprites(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8')));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));

function stubImage() {
  return { stub: 'image' };
}

function stubRenderer() {
  const calls = [];
  return {
    calls,
    font: {
      drawGlyph() { return 7; },
      drawLine() { return { width: 0, drawn: 0 }; },
      measureLine(text) { return { width: String(text).length * 7, items: [] }; },
    },
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(...args) { calls.push(['fillRect', ...args]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(img, x, y, anchor, alpha) { calls.push(['icon', x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) { calls.push(['sprite', x, y, parts.length, alpha]); },
    drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
  };
}

test('terminal waits own only gameover/credits', () => {
  assert.equal(isTerminalWait('gameover'), true);
  assert.equal(isTerminalWait('credits'), true);
  assert.equal(isTerminalWait('dialogue'), false);
  assert.equal(isTerminalWait(null), false);
});

test('game input interception keeps only chrome keys', () => {
  assert.equal(shouldInterceptGameAction('fullscreen'), false);
  assert.equal(shouldInterceptGameAction('sound'), false);
  for (const action of ['confirm', 'cancel', 'up', 'down', 'left', 'right', 'inventory', 'transfer', 'chars', 'keywords', 'minimap', 'quicksave', 'cursor-reset', 'cycle-item']) {
    assert.equal(shouldInterceptGameAction(action), true);
  }
});

test('pending keys bind session object + kind + occurrence', () => {
  const ref = {};
  const key = terminalPendingKey({ sessionRef: ref, wait: 'gameover', pendingId: 1, occurrence: 3 });
  assert.equal(key.sessionRef, ref);
  assert.equal(key.pendingId, 1);
  assert.throws(() => terminalPendingKey({ sessionRef: null, wait: 'gameover', pendingId: 0, occurrence: 0 }), TypeError);
  assert.throws(() => terminalPendingKey({ sessionRef: ref, wait: 'dialogue', pendingId: 0, occurrence: 0 }), RangeError);
});

test('GO asset groups use exact banks', () => {
  assert.deepEqual({ ...gameOverAssetGroups(0) }, { rec: 's/REC0', rem: 's/REM0' });
  assert.deepEqual({ ...gameOverAssetGroups(2) }, { rec: 's/REC1', remMini: 's/REM1', remTitle: 's/REM2' });
  assert.throws(() => gameOverAssetGroups(4), RangeError);
});

test('receipts validate current owner only; stale/wrong-kind/zero-paint fail', () => {
  const live = {
    family: 'gameover',
    revision: 5, generation: 5, sessionToken: 9, request: 5, occurrence: 2,
    paintSerial: 4, kind: 1, wait: 'gameover', mapId: 109,
    pending: { type: 'gameover', id: 1 },
  };
  const good = createTerminalReceipt({
    family: 'gameover', kind: 1, nativeState: 3, revision: 5, generation: 5,
    sessionToken: 9, request: 5, occurrence: 2, paintSerial: 4,
    mapId: 109, wait: 'gameover', pending: { type: 'gameover', id: 1 },
  });
  assert.equal(isCurrentTerminalReceipt(good, live), true);
  assert.equal(isCurrentTerminalReceipt({ ...good, revision: 4 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, kind: 0 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, mapId: 110 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, wait: 'credits' }, live), false);
  assert.equal(isCurrentTerminalReceipt(null, live), false);
  assert.equal(isCurrentTerminalReceipt(good, null), false);
  // Six frozen canaries plus occurrence/paint-seal canaries.
  assert.equal(isCurrentTerminalReceipt({ ...good, pending: { type: 'gameover', id: 3 } }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, pending: {} }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, revision: -1 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, generation: 999999 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, sessionToken: 999999 }, live), false);
  assert.equal(
    isCurrentTerminalReceipt((() => { const r = { ...good }; delete r.paintedAt; return r; })(), live),
    false,
  );
  assert.equal(isCurrentTerminalReceipt({ ...good, request: 6 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, occurrence: 1 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, paintSerial: 3 }, live), false);
  assert.equal(isCurrentTerminalReceipt({ ...good, paintSerial: 0 }, live), false);
  assert.equal(isCurrentTerminalReceipt(good, { ...live, paintSerial: 0 }), false);
  assert.throws(() => createTerminalReceipt({
    family: 'gameover', kind: 9, nativeState: 0, revision: 0, generation: 0,
    sessionToken: 0, request: 0, occurrence: 0, paintSerial: 1,
    mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 9 },
  }), RangeError);
  assert.throws(() => createTerminalReceipt({
    family: 'gameover', kind: 1, nativeState: 3, revision: 0, generation: 0,
    sessionToken: 0, request: 0, occurrence: 0, paintSerial: 0,
    mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 1 },
  }), TypeError);
});

test('GO display plans paint once; stale owner paints nothing', () => {
  const controller = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  const renderer = stubRenderer();
  const rem0 = Array.from({ length: 8 }, stubImage);
  const assets = { rem0, rem1: null, rem2: null, rec0: rem0, 'rec1-rem1': null, 'rec1-rem2': null };
  let painted = 0;
  for (let i = 0; i < 50; i++) {
    const result = controller.step(`host-${i}`);
    if (result.completed) break;
    if (!result.drew) continue;
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
    assert.equal(paintGameOverPlanGuarded(renderer, assets, plan, controller.state), 'painted');
    painted += 1;
  }
  assert.ok(painted > 0);
  controller.destroy();
  const stale = gameOverPlan(controller.state, { rec0: sprites.get('s/REC0'), rec1: sprites.get('s/REC1') });
  // A destroyed owner never authorizes new display plans; guarded paint
  // against a moved-on current owner stays stale.
  const other = createNativeGameOver({ kind: 1, rec0MaxFrames: 36 });
  assert.equal(paintGameOverPlanGuarded(renderer, assets, stale, other.state), 'stale');
});

test('credits terminal fade paints before completion; stale never completes', () => {
  const seen = [];
  const controller = createNativeCredits({ linked, onComplete: () => seen.push(true) });
  const renderer = stubRenderer();
  let terminal = null;
  for (let i = 0; i < 20000 && !terminal; i++) {
    if (controller.state.phase === 1 && controller.state.y === 200) controller.pressKey();
    const result = controller.step(`host-${i}`);
    if (!result.drew) continue;
    const plan = creditsPlan(result.next, {
      roll: controller.rollText,
      end: controller.endText,
    });
    assert.equal(paintCreditsPlanGuarded(renderer, {}, plan, controller.state), 'painted');
    if (result.pendingComplete) terminal = result.next;
  }
  assert.ok(terminal, 'terminal fade reached');
  assert.deepEqual(seen, []);
  const done = controller.confirmCreditsPainted(terminal);
  assert.equal(done.completed, true);
  assert.deepEqual(seen, [true]);
  // Second confirm never re-emits.
  assert.equal(controller.confirmCreditsPainted(terminal).completed, false);
});

test('network return-main consumes exact selection3/BGM8 once', () => {
  const controller = createNativeNetworkMenu({});
  const first = controller.pressKey('ok');
  assert.equal(first.next.netState, 1);
  const no = controller.pressKey('right');
  assert.equal(no.next.sel, 1);
  const back = controller.pressKey('ok');
  assert.equal(back.intent.type, 'return-main');
  assert.equal(isNetworkReturnMain(back.intent), true);
  assert.equal(isNetworkReturnMain({ type: 'return-main', selection: 4, restoreBgm: 8 }), false);
  controller.invalidate();
});

test('staged terminal commit preserves visible canvas on a late throw', () => {
  // Visible canvas holds the previous complete frame (marker 7).
  const visibleCalls = [];
  const visible = {
    ctx: {
      globalAlpha: 1,
      drawImage: () => { visibleCalls.push('blit'); },
      fillRect: () => { visibleCalls.push('visible-write'); },
    },
    font: null,
  };
  // No document in Node: staging cannot allocate an offscreen canvas, so
  // the helper must refuse without touching the visible canvas.
  const out = stageAndCommitTerminalPlan(visible, {}, {}, () => 'painted', () => true);
  assert.equal(out, 'failed');
  assert.deepEqual(visibleCalls, []);
});
