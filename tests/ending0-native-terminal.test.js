/** Focused native GO0 terminal consumer checks (no browser, no long run).
 *
 * Exercises the real newly used read-only consumer/predicates from
 * `tests/headless/fresh-ending0-route.mjs` with explicitly labeled
 * synthetic observation fixtures. Nothing here is a reached ending or a
 * browser proof: the actual ten-minute timeout run remains unverified and
 * must be owned separately by root.
 *
 * Covered contract (native automatic GO0, no manual confirmation):
 * - visible native canvas + hidden generic panel/zero manual offers,
 * - exact current GO0 paint receipt bound to the complete live identity on
 *   the SAME observation (M19/GO0, typed pending, revision/generation/
 *   request/sessionToken/occurrence/positive paint serial, integer
 *   nativeState 0..12),
 * - actual-source M19/F29 terminal snapshot (stopped timer, E110, F29),
 * - independently observed automatic retry destination M16 with the
 *   observed stopped timer at destination + stable followup, profile bit0,
 * - destination-bound evidence readback: the exact `"mapId": 16` substring
 *   captured from the final M16 inspector (proven by the unchanged
 *   maintained `validateEndingEvidence` policy; fabricated receipt prose
 *   rejects),
 * - negatives: missing/foreign/stale/partial receipt, legacy HTML offer
 *   only, wrong kind/map/F29 source, missing/wrong destination, running or
 *   missing destination timer, bad bank, no auto transition/second
 *   terminal, pending-before-painted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING0_RETIRED_OFFER_BUTTON,
  ENDING0_RETRY_MAP,
  awaitEnding0RetryDestination,
  ending0DestinationReadback,
  isEnding0NativeTerminalReady,
  isEnding0ProfileTransition,
  isEnding0RetryDestination,
  isEnding0TerminalReceiptCurrent,
  isTimeoutTerminalSnap,
  readEnding0DestinationInspector,
  readEnding0NativeTerminalUi,
} from './headless/fresh-ending0-route.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';

const PAINTED_AT = 1725960000000;

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 1,
    generation: 2,
    sessionToken: 7,
    request: 3,
    occurrence: 0,
    paintSerial: 1,
    kind: 0,
    wait: 'gameover',
    mapId: 19,
    pending: { type: 'gameover', id: 0 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 0,
    nativeState: 0,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 19,
    wait: 'gameover',
    pending: { type: 'gameover', id: 0 },
    ...overrides,
  };
}

function nativeUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 19,
    wait: 'gameover',
    pending: { type: 'gameover', id: 0 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function m19TerminalSnap(overrides = {}) {
  const events = new Array(14).fill(0);
  events[13] = 64; // E110 set (byte 13, bit 6)
  return {
    mapId: 19,
    funcId: 29,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    switches: { events },
    ...overrides,
  };
}

function m16Destination(overrides = {}) {
  return {
    mapId: 16,
    funcId: null,
    wait: null,
    queue: [],
    pendingRequest: null,
    timer: { minutes: 0, running: false },
    ...overrides,
  };
}

test('positive: current GO0 receipt + M19 source snapshot -> M16 destination + bit0', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding0TerminalReceiptCurrent(receipt, live), true);
  assert.equal(isEnding0NativeTerminalReady(nativeUi(live, receipt)), true);
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap()).ok, true);
  assert.equal(isEnding0RetryDestination(m16Destination()), true);
  assert.deepEqual(isEnding0ProfileTransition(null, [1, 0, 0]), { ok: true });
});

test('negatives: missing/foreign/stale/partial receipt and live identity fail', () => {
  const live = liveIdentity();
  const good = paintReceipt(live);
  assert.equal(isEnding0TerminalReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding0TerminalReceiptCurrent(good, null), false, 'missing live identity');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { sessionToken: 8 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { request: 4 }), live),
    false,
    'foreign request generation',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(good, liveIdentity({ occurrence: 1 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintSerial: 1 }), liveIdentity({ paintSerial: 2 })),
    false,
    'stale paintSerial before new owner paint',
  );
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { family: 'credits' }), live),
    false,
    'foreign family',
  );
  assert.equal(
    isEnding0TerminalReceiptCurrent(good, { ...live, pending: undefined }),
    false,
    'partial live identity without pending',
  );
  // Same-observation binding: receipt bound to a different live owner fails.
  assert.equal(isEnding0NativeTerminalReady(nativeUi(liveIdentity({ request: 9 }), good)), false);
});

test('negatives: legacy visible HTML offer only and wrong kind/map never pass', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const legacyOnly = nativeUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [ENDING0_RETIRED_OFFER_BUTTON],
    heading: '게임 오버',
  });
  assert.equal(isEnding0NativeTerminalReady(legacyOnly), false, 'legacy HTML offer alone is not native proof');
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { buttons: [ENDING0_RETIRED_OFFER_BUTTON] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, pending: { type: 'gameover', id: 1 } });
  assert.equal(isEnding0TerminalReceiptCurrent(kind1Receipt, kind1Live), false, 'GO kind1 is not GO0');
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(kind1Live, kind1Receipt, {
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind never passes the kind-0 consumer',
  );
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, receipt, { mapId: 20 })),
    false,
    'wrong map fails',
  );
  // Pending-before-painted is not success.
  assert.equal(isEnding0NativeTerminalReady(nativeUi(live, null)), false, 'typed pending without paint fails');
});

test('negatives: wrong M19/F29 source identity fails', () => {
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 17 })).ok, false, 'M17 sibling rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 20 })).ok, false, 'M20 sibling rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ mapId: 21 })).ok, false, 'M21 ending8 rejected');
  assert.equal(isTimeoutTerminalSnap(m19TerminalSnap({ funcId: 27 })).ok, false, 'wrong function rejected');
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ pendingRequest: { type: 'gameover', id: 1 } })).ok,
    false,
    'wrong GO kind rejected',
  );
  const e110Clear = new Array(14).fill(0);
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ switches: { events: e110Clear } })).ok,
    false,
    'clear E110 rejected',
  );
  assert.equal(
    isTimeoutTerminalSnap(m19TerminalSnap({ timer: { minutes: 10, running: true } })).ok,
    false,
    'running timer rejected',
  );
});

test('negatives: missing/wrong destination, no auto transition, second terminal', () => {
  assert.equal(isEnding0RetryDestination(m16Destination()), true);
  assert.equal(ENDING0_RETRY_MAP, 16, 'retry destination constant is M16');
  assert.equal(isEnding0RetryDestination({ ...m16Destination(), mapId: 19 }), false, 'missing destination');
  assert.equal(isEnding0RetryDestination({ ...m16Destination(), mapId: 17 }), false, 'wrong destination');
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), wait: 'gameover', pendingRequest: { type: 'gameover', id: 0 } }),
    false,
    'no auto transition (still at GO wait) fails',
  );
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), wait: 'credits' }),
    false,
    'second terminal occurrence (credits wait) fails',
  );
  assert.equal(
    isEnding0RetryDestination({ ...m16Destination(), error: { message: 'blocked' } }),
    false,
    'host error at destination fails',
  );
});

test('negatives: receipt nativeState must be integer 0..12 (source11 guard)', () => {
  const live = liveIdentity();
  assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live), live), true, 'nativeState 0 accepted');
  assert.equal(
    isEnding0TerminalReceiptCurrent(paintReceipt(live, { nativeState: 12 }), live),
    true,
    'nativeState 12 accepted',
  );
  for (const [name, nativeState] of [
    ['missing nativeState', undefined],
    ['nativeState -1', -1],
    ['nativeState 999', 999],
    ['nativeState 1.5', 1.5],
  ]) {
    assert.equal(isEnding0TerminalReceiptCurrent(paintReceipt(live, { nativeState }), live), false, name);
  }
  assert.equal(
    isEnding0NativeTerminalReady(nativeUi(live, paintReceipt(live, { nativeState: 999 }))),
    false,
    'ready fails with out-of-range nativeState',
  );
});

test('negatives: retry destination requires the observed stopped timer', () => {
  assert.equal(isEnding0RetryDestination(m16Destination()), true, 'stopped timer accepted');
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: { minutes: 10, running: true } })),
    false,
    'running timer at M16 rejected',
  );
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: undefined })),
    false,
    'missing timer at M16 rejected',
  );
  assert.equal(
    isEnding0RetryDestination(m16Destination({ timer: { minutes: 0, running: true } })),
    false,
    'unstopped timer flag at M16 rejected',
  );
});

test('negatives: preexisting/wrong bit and altered unrelated bank/profile fail', () => {
  assert.deepEqual(isEnding0ProfileTransition(null, [1, 0, 0]), { ok: true });
  assert.equal(isEnding0ProfileTransition([1, 0, 0], [1, 0, 0]).ok, false, 'preexisting bit0 fails');
  assert.equal(isEnding0ProfileTransition(null, [2, 0, 0]).ok, false, 'wrong bit (bit1) fails');
  assert.equal(isEnding0ProfileTransition(null, [0, 0, 0]).ok, false, 'bit0 not set fails');
  assert.equal(isEnding0ProfileTransition(null, [1, 5, 0]).ok, false, 'altered unrelated bank fails');
  assert.equal(isEnding0ProfileTransition(null, [3, 0, 0]).ok, false, 'unexpected extra bit in byte0 fails');
});

/**
 * Explicitly labeled fake observation page (synthetic DOM fixture, not
 * gameplay): runs each reader's own evaluate callback against a stub
 * document the same way a real page runs it against the live DOM.
 */
function fakeObservationPage({ snap, status = '', live = null, receipt = null } = {}) {
  const pretty = JSON.stringify(snap, null, 2);
  const mainPre = { innerText: pretty, textContent: pretty };
  const identityPre = live ? { textContent: JSON.stringify(live) } : null;
  const receiptsPre = receipt ? { textContent: JSON.stringify([receipt]) } : null;
  const shownRect = () => ({ width: 800, height: 600 });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'game') return { hidden: false, getBoundingClientRect: shownRect };
      if (id === 'panel-notice') return { hidden: true, querySelectorAll: () => [] };
      if (id === 'status') return { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: pretty,
          querySelector: (sel) => {
            const s = String(sel);
            if (s.startsWith('pre:not')) return mainPre;
            if (s.includes('data-terminal-identity')) return identityPre;
            if (s.includes('data-terminal-receipts')) return receiptsPre;
            if (s === 'pre') return mainPre;
            return null;
          },
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      const prevStyle = globalThis.getComputedStyle;
      globalThis.document = fakeDocument;
      globalThis.getComputedStyle = () => ({ display: 'block', visibility: 'visible' });
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
        if (prevStyle === undefined) delete globalThis.getComputedStyle;
        else globalThis.getComputedStyle = prevStyle;
      }
    },
    waitForTimeout: async () => {},
  };
}

test('async consumer: native terminal observer executes on an observation fixture', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const snap = m19TerminalSnap();
  const page = fakeObservationPage({ snap, status: '탐색 중', live, receipt });
  const ui = await readEnding0NativeTerminalUi(page);
  assert.equal(ui.canvasVisible, true, 'fake canvas observed visible');
  assert.equal(ui.panelVisible, false, 'fake generic panel observed hidden');
  assert.deepEqual(ui.buttons, [], 'fake panel offers zero buttons');
  assert.equal(ui.mapId, 19, 'fake inspector snapshot parsed to M19');
  assert.equal(isEnding0NativeTerminalReady(ui), true, 'observed ui passes the native readiness consumer');
  assert.equal(isEnding0TerminalReceiptCurrent(ui.receipt, ui.identity), true, 'observed receipt binds live identity');
});

test('async consumer: destination observer + bound readback execute, validator proves', async () => {
  const snap = m16Destination();
  const status = '체크포인트';
  const page = fakeObservationPage({ snap, status });
  const ctx = { page, record() {} };
  const { destination, stable } = await awaitEnding0RetryDestination(ctx, 'fake-retry', {
    timeoutMs: 5000,
    stableMs: 0,
  });
  assert.equal(destination.mapId, 16, 'destination observed at M16');
  assert.equal(stable.mapId, 16, 'stable followup observed at M16');
  const destInspector = await readEnding0DestinationInspector(page);
  assert.ok(destInspector.inspectorFull.includes('"mapId": 16'), 'destination inspector text captured');
  const readback = ending0DestinationReadback(destInspector.inspectorFull, stable);
  assert.equal(readback, '"mapId": 16', 'readback is the exact destination-bound substring');
  assert.throws(
    () => ending0DestinationReadback('no map here', stable),
    /actually captured/,
    'readback without the captured substring throws',
  );
  assert.throws(
    () => ending0DestinationReadback(destInspector.inspectorFull, m19TerminalSnap()),
    /M16/,
    'readback against a non-destination snapshot throws',
  );

  // Unchanged maintained evidence policy (never the CLI/long campaign):
  // the consumer-derived readback proves ending 0 against runner-observed
  // terminal text + storage/origin gates.
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings) => JSON.stringify({ version: 1, endings });
  const observed = {
    eventsJson: [
      '{"caseStep":"fresh-ending0-newgame-start"}',
      '{"traceStep":"terminal-gameover0-ending0"}',
    ],
    terminalText: `${destInspector.inspectorFull}\n${status}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile([0, 0, 0]) },
    storageEnd: { 'roomofprey.profile': profile([1, 0, 0]) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  };
  const detailsFor = (terminalReadback) => ({
    coverage: { maps: [17, 19, 16], endings: [0], features: ['first-chapter', 'gas-timeout', 'ending0'] },
    mapsSeen: [17, 19, 16],
    endingEvidence: [{
      ending: 0,
      newgame: {
        action: 'native title rows then the unchanged first-chapter prefix to M19 idle and the natural gas expiry',
        trace: [
          { step: 'fresh-ending0-newgame-start', t: 1 },
          { step: 'terminal-gameover0-ending0', t: 2 },
        ],
      },
      terminal: { readback: terminalReadback, boundary: 'gameover-ending0-native-auto' },
      store: {
        key: 'roomofprey.profile',
        path: 'endings.0',
        encoding: 'native-ending-bank',
        bitMask: 1,
        before: 0,
        after: 1,
      },
    }],
  });
  const provenResult = validateEndingEvidence(detailsFor(readback), observed);
  assert.deepEqual(provenResult.proven, [0], 'destination-bound readback proves ending 0 under runner policy');
  assert.deepEqual(provenResult.unproven, [], 'no unproven entry for the consumer readback');
  const fabricated = 'native GO0 painted receipt paintSerial=1 occurrence=0 request=3 + M19 gameover snapshot';
  const rejectedResult = validateEndingEvidence(detailsFor(fabricated), observed);
  assert.deepEqual(rejectedResult.proven, [], 'fabricated receipt prose never proves');
  assert.equal(rejectedResult.unproven.length, 1, 'fabricated readback yields one unproven entry');
  assert.match(
    rejectedResult.unproven[0].reason,
    /not found in runner-observed terminal text/,
    'fabricated readback rejected for the exact maintained reason',
  );
});

test('route targets the native automatic consumer, not the retired HTML offer', () => {
  const source = fs.readFileSync(new URL('./headless/fresh-ending0-route.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes('awaitEnding0NativeTerminalUi'), 'route observes the native automatic GO0 terminal');
  assert.ok(source.includes('awaitEnding0RetryDestination'), 'route observes the automatic M16 resolution');
  assert.ok(!source.includes("from './routes.mjs'") || !/awaitTerminalGameoverKindUi/.test(
    source.slice(source.indexOf("from './routes.mjs'") - 200, source.indexOf("from './routes.mjs'") + 50),
  ), 'route no longer uses the legacy HTML terminal helper import');
  assert.ok(source.includes(ENDING0_RETIRED_OFFER_BUTTON), 'retired offer kept only as a hidden canary');
});
