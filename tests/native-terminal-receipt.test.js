/** Native terminal receipt identity (GO/credits) behavioral canaries.
 *
 * Migrated from analysis-only recovery-r3-focused.mjs into the registered
 * npm test scope: exercises BOTH the actual product validator
 * (src/ui/native-terminal-host.js) and the headless QA validator
 * (tests/headless/routes.mjs) over 24 receipt mutations plus typed-origin
 * cases. No source-text audits here; retry/guard/compositor contracts live
 * in .analysis only. Preserves valid controls and every negative case.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isCurrentTerminalReceipt } from '../src/ui/native-terminal-host.js';
import { isTerminalReceiptCurrent } from './headless/routes.mjs';

function baseGo() {
  return {
    receipt: {
      family: 'gameover', kind: 0, nativeState: 0, revision: 5, generation: 5,
      sessionToken: 1, request: 2, occurrence: 2, paintSerial: 5,
      mapId: 0, wait: 'gameover', pending: { type: 'gameover', id: 0 },
      paintedAt: 1789041094866,
    },
    live: {
      family: 'gameover', kind: 0, mapId: 0, wait: 'gameover',
      pending: { type: 'gameover', id: 0 },
      sessionToken: 1, request: 2, occurrence: 2, revision: 5, generation: 5, paintSerial: 5,
    },
  };
}

function baseCredits() {
  return {
    receipt: {
      family: 'credits', kind: null, nativeState: null, revision: 5, generation: 5,
      sessionToken: 1, request: 2, occurrence: 3, paintSerial: 5,
      mapId: 0, wait: 'credits', pending: { type: 'credits', gameOverId: 2 },
      paintedAt: 1789041104601,
    },
    live: {
      family: 'credits', kind: null, mapId: 0, wait: 'credits',
      pending: { type: 'credits', gameOverId: 2 },
      sessionToken: 1, request: 2, occurrence: 3, revision: 5, generation: 5,
      paintSerial: 5, phase: 0, y: 385, counter: 5,
    },
  };
}

const goMut = [
  ['unchanged', false, () => {}],
  ['foreign-network-family', true, (r) => { r.family = 'network'; }],
  ['missing-live-family', true, (r, l) => { delete l.family; }],
  ['missing-live-pending', true, (r, l) => { delete l.pending; }],
  ['missing-live-map', true, (r, l) => { delete l.mapId; }],
  ['missing-live-wait', true, (r, l) => { delete l.wait; }],
  ['foreign-live-family', true, (r, l) => { l.family = 'network'; }],
  ['foreign-pending', true, (r, l) => { l.pending = { type: 'gameover', id: 99 }; }],
  ['wrong-request', true, (r) => { r.request += 1; }],
  ['wrong-occurrence', true, (r) => { r.occurrence += 1; }],
  ['zero-paint', true, (r) => { r.paintSerial = 0; }],
  ['stale-revision', true, (r) => { r.revision -= 1; }],
];

const creditsMut = [
  ['unchanged', false, () => {}],
  ['foreign-network-family', true, (r) => { r.family = 'network'; }],
  ['missing-live-family', true, (r, l) => { delete l.family; }],
  ['missing-live-pending', true, (r, l) => { delete l.pending; }],
  ['missing-live-map', true, (r, l) => { delete l.mapId; }],
  ['missing-live-wait', true, (r, l) => { delete l.wait; }],
  ['foreign-live-family', true, (r, l) => { l.family = 'network'; }],
  ['foreign-pending', true, (r, l) => { l.pending = { type: 'gameover', id: 99 }; }],
  ['wrong-request', true, (r) => { r.request += 1; }],
  ['wrong-occurrence', true, (r) => { r.occurrence += 1; }],
  ['zero-paint', true, (r) => { r.paintSerial = 0; }],
  ['stale-revision', true, (r) => { r.revision -= 1; }],
];

test('terminal receipt canaries hold on BOTH product and headless validators (24)', () => {
  const failed = [];
  for (const [family, base, muts] of [['gameover', baseGo, goMut], ['credits', baseCredits, creditsMut]]) {
    for (const [name, reject, mutate] of muts) {
      const { receipt, live } = base();
      mutate(receipt, live);
      const p = isCurrentTerminalReceipt(receipt, live);
      const q = isTerminalReceiptCurrent(receipt, live);
      if (!(p === !reject && q === !reject)) failed.push({ family, name, product: p, qa: q, expected: !reject });
    }
  }
  assert.deepEqual(failed, [], 'all 24 receipt mutations must agree on both validators');
});

test('terminal receipt escapes reject on both validators', () => {
  for (const [family, base] of [['gameover', baseGo], ['credits', baseCredits]]) {
    for (const name of ['foreign-network-family', 'missing-live-family', 'missing-live-pending', 'missing-live-map', 'missing-live-wait', 'foreign-live-family']) {
      const { receipt, live } = base();
      const mut = (family === 'gameover' ? goMut : creditsMut).find((m) => m[0] === name)[2];
      mut(receipt, live);
      assert.equal(isCurrentTerminalReceipt(receipt, live), false, `${family}/${name} product must reject`);
      assert.equal(isTerminalReceiptCurrent(receipt, live), false, `${family}/${name} qa must reject`);
    }
  }
  const { receipt, live } = baseCredits();
  live.pending = { type: 'gameover', id: 99 };
  assert.equal(isCurrentTerminalReceipt(receipt, live), false, 'credits foreign-pending product must reject');
  assert.equal(isTerminalReceiptCurrent(receipt, live), false, 'credits foreign-pending qa must reject');
});

test('credits origin binds gameOverId 2 with valid controls passing', () => {
  const { receipt, live } = baseCredits();
  receipt.pending = { type: 'credits' };
  assert.equal(isCurrentTerminalReceipt(receipt, live), false, 'credits missing gameOverId must reject');
  const b2 = baseCredits();
  b2.live.pending = { type: 'credits' };
  assert.equal(isCurrentTerminalReceipt(b2.receipt, b2.live), false, 'credits live missing gameOverId must reject');
  const v = baseCredits();
  assert.equal(isCurrentTerminalReceipt(v.receipt, v.live), true, 'credits valid control must pass');
  assert.equal(isTerminalReceiptCurrent(v.receipt, v.live), true, 'credits valid control (qa) must pass');
  const g = baseGo();
  assert.equal(isCurrentTerminalReceipt(g.receipt, g.live), true, 'go valid control must pass');
  assert.equal(isTerminalReceiptCurrent(g.receipt, g.live), true, 'go valid control (qa) must pass');
});
