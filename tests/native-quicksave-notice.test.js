/** Ordinary quicksave exclusive owner (QuikSave) regressions.
 *
 * Bounded behavioral coverage, no brittle source-string assertions:
 * - pure `src/ui/native-quicksave.js` decisions (genuinely consumed by
 *   src/app.js): saving consumes, done acks once for any mapped key or
 *   logical touch, raw `#` routed at the narrow seam, margins/inert cases.
 * - acknowledgement readiness binds the successful CURRENT completed30
 *   presentation receipt: held/failed30 plus input consumes without closing,
 *   subsequent recovery acks once (real consumer regression).
 * - `ensureQuickSaveCommit` real-consumer sandbox (extracted private body):
 *   no commit without a current receipt, stale replacement writes nothing,
 *   bounded wait never traps.
 *
 * Atomic whole-frame composition (private prepare/commit, notice on the
 * handed private target, late-fault preserves the prior complete frame with
 * no receipt/extra save) is proved by actual setItem-time pixels, late-fault
 * complete-frame comparison and post-error recovery in the final adapter;
 * this suite keeps the behavioral receipt/ack contract without locking the
 * old erroneous visible-paint spelling.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_PHASE_SAVING_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE,
  QUICKSAVE_SAVING_TEXT_ID,
  isQuickSaveAckReady,
  quickSaveHashKeyRoute,
  quickSaveKeyDecision,
  quickSaveTouchDecision,
} from '../src/ui/native-quicksave.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function extractFunctionBody(source, name, isAsync = false) {
  const marker = `${isAsync ? 'async ' : ''}function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error(`unbalanced ${name} body`);
}

test('quicksave ids and frame width match the proven save family', () => {
  assert.equal(QUICKSAVE_SAVING_TEXT_ID, 29);
  assert.equal(QUICKSAVE_DONE_TEXT_ID, 30);
  assert.equal(QUICKSAVE_NOTICE_WIDTH, 80);
  assert.equal(QUICKSAVE_PHASE_SAVING_OPEN, 3);
  assert.equal(QUICKSAVE_PHASE_SAVING_WRITE, 2);
  assert.equal(QUICKSAVE_PHASE_DONE, 1);
});

test('saving consumes every delivered key; done acks any mapped key once', () => {
  for (const phase of [QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE]) {
    assert.equal(quickSaveKeyDecision(phase, 'quicksave'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'confirm'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'cancel'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'chars'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'keywords'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'left'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, null), null);
  }
  // Completed state1: ANY new delivered native key acknowledges once,
  // including 7/9/Escape mapped actions. The initiating 0 never reaches
  // here as the same input (the async write separates the two inputs).
  for (const action of ['quicksave', 'confirm', 'cancel', 'chars', 'keywords', 'left', 'right', 'up', 'down', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap', 'sound', 'fullscreen']) {
    assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, action), 'ack-once');
  }
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, null), null);
  assert.equal(quickSaveKeyDecision(null, 'confirm'), null);
});

test('any logical game-frame touch acks only when completed', () => {
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_OPEN), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_WRITE), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_DONE), 'ack-once');
  assert.equal(quickSaveTouchDecision(null), null);
  assert.equal(quickSaveTouchDecision(0), null);
});

test('raw native # routes at the narrow seam without global mapping change', () => {
  const base = { key: '#', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_SAVING_OPEN }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_SAVING_WRITE }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_DONE }), 'ack');
  // Guards: Ctrl-only/Meta chords, composing, editables, and repeats never ack.
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  // S05-02 (fix round 2): dispatchKeyEvent (DEX 0x3d574) never reads meta
  // state, so in pack 1 an AltGr (Ctrl+Alt) or Option (Alt) '#' is the
  // phone # key and acks only with pack1CodeKeys. The default
  // non-pack-1 call keeps the modifier guard (altKey -> null).
  assert.equal(quickSaveHashKeyRoute({ ...base, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  // Alt+NumpadSubtract (key '-') is not '#' and never acks via the alt
  // chord in either pack mode; plain NumpadSubtract still acks.
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract' }, { phase: QUICKSAVE_PHASE_DONE }), 'ack');
  assert.equal(quickSaveHashKeyRoute({ ...base, metaKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, isComposing: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, defaultPrevented: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, target: { tagName: 'INPUT' } }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, target: { tagName: 'TEXTAREA' } }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, repeat: true }, { phase: QUICKSAVE_PHASE_DONE }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '7' }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: null }), null);
  assert.equal(quickSaveHashKeyRoute(null, { phase: QUICKSAVE_PHASE_DONE }), null);
});

test('done acknowledgement binds the CURRENT completed30 receipt (held/failed + recovery)', () => {
  const doneState = { gen: 9, phase: QUICKSAVE_PHASE_DONE };
  // No receipt yet (DONE frame still pending): consume without closing.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 4, phase: QUICKSAVE_PHASE_SAVING_WRITE }, doneState), false);
  assert.equal(isQuickSaveAckReady(null, doneState), false);
  // Stale generation (replaced owner) never acks.
  assert.equal(isQuickSaveAckReady({ gen: 8, seq: 9, phase: QUICKSAVE_PHASE_DONE }, doneState), false);
  // Saving-phase receipt never acks as done.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 5, phase: QUICKSAVE_PHASE_SAVING_OPEN }, doneState), false);
  // Failed/never-painted DONE (no matching receipt) stays held.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 5, phase: QUICKSAVE_PHASE_SAVING_WRITE }, { gen: 9, phase: QUICKSAVE_PHASE_DONE }), false);
  // Successful CURRENT completed30 presentation receipt acks once.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, doneState), true);
  // Owner already retired: no further ack.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, null), false);
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, { gen: 10, phase: QUICKSAVE_PHASE_DONE }), false);
  // Input decisions still route correctly while held: saving consumes,
  // done offers ack-once only after the receipt above gates it in the host.
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_SAVING_WRITE, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, 'confirm'), 'ack-once');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_WRITE), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_DONE), 'ack-once');
});

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const ENSURE_BODY = extractFunctionBody(appSource, 'ensureQuickSaveCommit', true);
function buildEnsureSandbox({ gen = 7, phase = QUICKSAVE_PHASE_SAVING_OPEN } = {}) {
  const paint = { gen, seq: 10, phase };
  const state = { gen, phase };
  let currentGen = gen;
  const isValid = () => state.gen === currentGen;
  const run = new AsyncFunction(
    'isValid', 'gen', 'startSeq', 'quickSavePaint', 'quickSaveState', 'sleepMs',
    'QUICKSAVE_PHASE_SAVING_OPEN', 'QUICKSAVE_PHASE_SAVING_WRITE', 'opts',
    'const { timeoutMs = 2000, intervalMs = 25 } = opts ?? {};\n' + ENSURE_BODY,
  );
  return {
    paint, state,
    invalidate() { currentGen += 1; },
    run: (startSeq, opts) => run(
      isValid, gen, startSeq, paint, state,
      (ms) => new Promise((d) => setTimeout(d, ms)),
      QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE,
      opts,
    ),
  };
}

test('ensureQuickSaveCommit needs a current 29 receipt and never traps', async () => {
  // No receipt yet: bounded wait fails without a write signal.
  const waiting = buildEnsureSandbox({});
  const pending = waiting.run(10, { timeoutMs: 120, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 40));
  assert.deepEqual([waiting.paint.seq, waiting.state.phase], [10, QUICKSAVE_PHASE_SAVING_OPEN]);
  assert.equal(await pending, false, 'no commit without a real 29 receipt');
  // A newer receipt under the same owner commits.
  const ready = buildEnsureSandbox({});
  const runReady = ready.run(10, { timeoutMs: 2000, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 20));
  ready.paint.seq = 11;
  assert.equal(await runReady, true, 'current 29 commit releases the write');
  // Stale replacement (generation moved) never commits.
  const stale = buildEnsureSandbox({});
  const runStale = stale.run(10, { timeoutMs: 200, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 20));
  stale.invalidate();
  stale.paint.seq = 11;
  assert.equal(await runStale, false, 'replaced owner performs no write');
});
