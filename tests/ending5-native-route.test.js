/** Focused ending5 native route checks (no browser, no long run).
 *
 * Exercises the pure pieces of `tests/headless/fresh-ending5-route.mjs`
 * with real behavior (never source-string checks):
 * - frozen step selection: 112 steps, n 156..267 contiguous, exact choice
 *   picks/labels and select identities, terminal gameover-3 step,
 * - ending-text sighting regex on the exact title
 *   `}엔딩5 [시체들의 방]&` (records + dedups; other endings, bare
 *   substrings and wrong titles reject),
 * - native bank transition byte0 `2 -> 34` (bit 5 newly set, others
 *   preserved; preloaded/wrong-bit/changed-sibling cases reject),
 * - evidence builder: valid entry carries ending 5 / `endings.0` / mask 32
 *   and passes the runner's real `validateEndingEvidence` policy with
 *   synthetic runner-observed fixtures; a wrong bit, a readback absent
 *   from the captured terminal text, and the paint text all throw before
 *   any claim is built,
 * - terminal readiness for M108/kind 3 and the `[29]` terminal inventory,
 * - `runFreshEnding5` requires the caller-supplied prefix callback.
 *
 * Nothing here is a reached ending or a browser proof: the actual earned
 * ending1 -> automatic next-cycle -> 112-step ending5 -> automatic
 * MAIN-title campaign is owned separately by the headless runner case
 * `fresh-chain-ending5-native`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIND_LABELS,
  BIND_PICK,
  CORRIDOR_LABELS,
  CORRIDOR_PICK,
  CULPRIT_LABELS,
  CULPRIT_PICK,
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ENDING5_TEXT,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  SUNHO_LABELS,
  SUNHO_PICK,
  WAIT_MOVE_LABELS,
  WAIT_MOVE_PICK,
  WATCH_LABELS,
  WATCH_PICK,
  buildEnding5Evidence,
  ENDING5_TITLE_MAIN_CONTROLS,
  ending5DestinationReadback,
  isEnding5ChoiceBody,
  isEnding5ProfileTransition,
  isEnding5ReceiptCurrent,
  isEnding5TerminalInventory,
  isEnding5TerminalReady,
  noteEnding5Sighting,
  runFreshEnding5,
} from './headless/fresh-ending5-route.mjs';
import { ENDING5_STEPS, ENDING5_TERMINAL } from './headless/fresh-ending5-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';

const T0 = 1725960000000;

const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';
// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived by the production
// ending5DestinationReadback.
const SITE_INSPECTOR = 'status: inspector: {"mapId": 108, "kind": 3}';
const SITE_READBACK = ending5DestinationReadback({
  status: '', controls: [...ENDING5_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

test('ending5 steps: 112 frozen actions n 156..267 with exact choice picks', () => {
  assert.equal(ENDING5_STEPS.length, 112);
  assert.deepEqual(ENDING5_STEPS.map((s) => s.n), Array.from({ length: 112 }, (_, i) => 156 + i));
  assert.ok(Object.isFrozen(ENDING5_STEPS));
  const byN = (n) => ENDING5_STEPS.find((s) => s.n === n);
  // Choice steps carry the exact planned picks from the verified model route.
  assert.deepEqual(byN(159).select.labels, [...DREAM_REALITY_LABELS]);
  assert.equal(byN(159).select.labels[byN(159).select.pick], DREAM_REALITY_PICK);
  assert.deepEqual(byN(185).select.labels, [...METHOD_TRACE_LABELS]);
  assert.equal(byN(185).select.labels[byN(185).select.pick], METHOD_TRACE_PICK);
  assert.deepEqual(byN(193).select.labels, [...WAIT_MOVE_LABELS]);
  assert.equal(byN(193).select.labels[byN(193).select.pick], WAIT_MOVE_PICK);
  assert.deepEqual(byN(209).select.labels, [...SUNHO_LABELS]);
  assert.equal(byN(209).select.labels[byN(209).select.pick], SUNHO_PICK);
  assert.deepEqual(byN(236).select.labels, [...CULPRIT_LABELS]);
  assert.equal(byN(236).select.labels[byN(236).select.pick], CULPRIT_PICK);
  assert.deepEqual(byN(240).select.labels, [...CORRIDOR_LABELS]);
  assert.equal(byN(240).select.labels[byN(240).select.pick], CORRIDOR_PICK);
  assert.deepEqual(byN(241).select.labels, [...WATCH_LABELS]);
  assert.equal(byN(241).select.labels[byN(241).select.pick], WATCH_PICK);
  assert.deepEqual(byN(254).select.labels, [...BIND_LABELS]);
  assert.equal(byN(254).select.labels[byN(254).select.pick], BIND_PICK);
  // To-select precursors carry the same select identity as their choice.
  assert.equal(byN(158).select.body, 64);
  assert.equal(byN(158).select.mapId, 0);
  assert.equal(byN(192).select.body, 57);
  assert.equal(byN(253).select.body, 52);
  assert.equal(byN(253).select.mapId, 112);
  // The bind choice consumes the wall piece: inventory [26] -> [].
  assert.deepEqual(byN(254).inv, [26]);
  assert.deepEqual(byN(254).expInv, []);
  // Terminal step: map17 inspection with gameover-3 pending.
  const term = byN(267);
  assert.equal(term.mapId, 17);
  assert.deepEqual(term.pend, { type: 'gameover', id: 3 });
  assert.deepEqual(term.expInv, [29]);
  assert.equal(ENDING5_TERMINAL.mapId, 108);
  assert.equal(ENDING5_TERMINAL.gameoverKind, 3);
});

test('ending5 sighting: exact bracketed title records, others reject', () => {
  const seen = [];
  const key = noteEnding5Sighting(seen, '}엔딩5 [시체들의 방]&');
  assert.ok(typeof key === 'string' && key.includes(ENDING5_TEXT));
  assert.equal(seen.length, 1);
  // Duplicate suppression: same text records nothing more.
  assert.equal(noteEnding5Sighting(seen, '}엔딩5 [시체들의 방]&'), null);
  assert.equal(seen.length, 1);
  // Other endings, bare substrings, and wrong titles never record.
  assert.equal(noteEnding5Sighting([], '엔딩1 [종극]'), null);
  assert.equal(noteEnding5Sighting([], '엔딩5'), null);
  assert.equal(noteEnding5Sighting([], '엔딩5 [다른 방]'), null);
  assert.equal(noteEnding5Sighting([], '엔딩50 [시체들의 방]extra'), null);
});

test('ending5 bank transition: byte0 2 -> 34 only', () => {
  assert.deepEqual(isEnding5ProfileTransition([2, 0, 0], [34, 0, 0]), { ok: true });
  // Wrong bit (ending-3 mask) is not ending 5.
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [10, 0, 0]).ok, false);
  // Preloaded ending-5 bit at start never counts.
  assert.equal(isEnding5ProfileTransition([34, 0, 0], [34, 0, 0]).ok, false);
  // Unchanged bank and sibling-bit changes reject.
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [2, 0, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [34, 1, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [35, 0, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition(null, [34, 0, 0]).ok, false);
});

test('ending5 evidence builder: valid entry passes the runner policy', () => {
  const trace = [
    { step: 'fresh-ending5-auto-newcycle', t: T0 },
    { step: 'fresh-ending5-choice-bind', t: T0 + 1000 },
    { step: 'fresh-ending5-terminal-gameover3-ending5', t: T0 + 2000 },
    { step: 'fresh-ending5-title-destination', t: T0 + 3000 },
  ];
  const readback = SITE_READBACK;
  const terminalText = 'status: inspector: {"mapId": 108, "kind": 3}';
  const entry = buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  });
  assert.equal(entry.ending, 5);
  assert.equal(entry.store.key, 'roomofprey.profile');
  assert.equal(entry.store.path, 'endings.0');
  assert.equal(entry.store.bitMask, 32);
  assert.equal(entry.store.before, undefined);
  assert.equal(entry.store.after, undefined);
  // The real runner policy proves ending 5 against runner-observed fixtures.
  // The start baseline mirrors the live chained case: a fresh context with
  // NO profile key yet (the intermediate [2,0,0] only persists mid-run).
  const profile = (endings) => JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings,
  });
  const observed = {
    eventsJson: trace.map((s) => JSON.stringify({ traceStep: s.step, t: s.t })),
    terminalText,
    storageBefore: {},
    storageEnd: { 'roomofprey.profile': profile([34, 0, 0]) },
    storageTruncated: false,
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin: 'http://127.0.0.1:9/' },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin: 'http://127.0.0.1:9/' },
    storageOrigin: 'http://127.0.0.1:9/',
  };
  const result = validateEndingEvidence(
    { coverage: { maps: [108], endings: [5], features: [] }, endingEvidence: [entry] },
    observed,
  );
  assert.deepEqual(result.proven, [5]);
  assert.deepEqual(result.unproven, []);
});

test('ending5 evidence builder rejects a wrong bit and a wrong readback', () => {
  const trace = [
    { step: 'fresh-ending5-auto-newcycle', t: T0 },
    { step: 'fresh-ending5-title-destination', t: T0 + 1000 },
  ];
  const readback = SITE_READBACK;
  const terminalText = 'status: inspector: {"mapId": 108, "kind": 3}';
  // Wrong bit (ending-3 byte) throws before any claim is built.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [10, 0, 0],
  }), /ending5 bit not set at end/);
  // Readback absent from the captured terminal text throws.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: '"mapId": 108 and "kind": 3 rows',
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /verbatim/);
  // S06-V02: the paint text and a status sentence cannot supply the readback.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: '"wait": "gameover"',
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /retained GO3 site/);
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: TITLE_STATUS,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /retained GO3 site/);
  // A single-step trace and decreasing host times both throw.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace: [{ step: 'fresh-ending5-auto-newcycle', t: T0 }],
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), />= 2 steps/);
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace: [
      { step: 'fresh-ending5-auto-newcycle', t: T0 + 1000 },
      { step: 'fresh-ending5-title-destination', t: T0 },
    ],
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /non-decreasing/);
});

test('ending5 terminal readiness and inventory are exact', () => {
  assert.equal(isEnding5ChoiceBody({ bodyTextId: 52 }, 52), true);
  assert.equal(isEnding5ChoiceBody({ bodyTextId: 57 }, 52), false);
  assert.equal(isEnding5ChoiceBody(null, 52), false);
  assert.equal(isEnding5TerminalInventory([29]), true);
  assert.equal(isEnding5TerminalInventory([]), false);
  assert.equal(isEnding5TerminalInventory([12]), false);
  assert.equal(isEnding5TerminalInventory([29, 29]), false);
  const receipt = {
    revision: 1, generation: 0, sessionToken: 7, request: 3, occurrence: 0,
    paintSerial: 4, paintedAt: T0, pending: { type: 'gameover', id: 3 },
    family: 'gameover', kind: 3, mapId: 108, wait: 'gameover', nativeState: 0,
  };
  const identity = {
    revision: 1, generation: 0, sessionToken: 7, request: 3, occurrence: 0,
    paintSerial: 4, family: 'gameover', kind: 3, mapId: 108, wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
  };
  const ui = {
    canvasVisible: true, panelVisible: false, buttons: [], mapId: 108,
    wait: 'gameover', pending: { type: 'gameover', id: 3 }, identity, receipt,
  };
  assert.equal(isEnding5ReceiptCurrent(receipt, identity), true);
  assert.equal(isEnding5TerminalReady(ui), true);
  // Wrong map, wrong kind, missing receipt, and visible panel all fail.
  assert.equal(isEnding5TerminalReady({ ...ui, mapId: 107 }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, pending: { type: 'gameover', id: 1 } }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, receipt: null }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, buttons: ['메뉴로'] }), false);
});

test('runFreshEnding5 requires the caller-supplied prefix callback', async () => {
  await assert.rejects(runFreshEnding5({ page: {} }), /runFreshEnding1 callback required/);
  await assert.rejects(runFreshEnding5({ page: {} }, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(runFreshEnding5({ page: {} }, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
});
