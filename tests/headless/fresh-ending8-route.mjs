/** Fresh native ending8 timeout after the real first-cycle gas timer (SCENARIOS owner, tracked).
 *
 * Second half of the `fresh-ending8-timeout-native` browser case. The wrapper
 * in cases.mjs passes the unchanged first-chapter prefix run callback in as
 * `prefixRun` (threaded through the unchanged `runFreshEnding1` driver, never
 * reimplemented here); this module owns ONLY the post-prefix timeout wait
 * and terminal drain:
 *
 * - fresh profile gate (read-only): ending8 bit (byte 1 bit 0) absent before
 *   any new game,
 * - unchanged first-cycle prefix to actual M21 idle via
 *   `runFreshEnding1(ctx, { stopBeforeN: 127 })` (first-chapter case through
 *   minigame 0 plus ENDING1_ROUTE actions 104..126 with all strict oracles
 *   intact; returns at room idle on map 21 with the running original
 *   10-minute gas timer and E110/E127/E128 clear),
 * - NATURAL real-elapsed wait on map21 with 1s bounded observation
 *   intervals (never a single opaque sleep, never a pause/menu/hidden-tab
 *   workaround) until the host's real expiry path fires the M21 C11/F27
 *   chain (E127 -> M110 F0/E128 -> M21 F0/op54[8]); every sample stays on
 *   map21, falling countdown samples and wall-clock consistency against the
 *   initially observed remaining time are required, and the transition
 *   snapshot must already show E110 set on map 21,
 * - drain of the legitimate M21 chain dialogue/effects to the typed
 *   gameover-0 boundary with the ending8-specific noter, requiring the exact
 *   visible `엔딩8 [백일몽]` sighting, then native automatic GO0 proof:
 *   actually visible native canvas + hidden generic panel/zero manual
 *   offers with the exact current painted GO0 receipt bound to the
 *   same-observation live identity (M21/GO0), then observation-only wait
 *   for the automatic retry-destination resolution to M16 (no manual
 *   key/click to finish). Terminal snapshot/receipt is preserved before
 *   it naturally disappears; destination, stopped gas, profile bit8 and a
 *   bounded stable-destination/no-second-GO observation are recorded
 *   separately.
 *
 * Rules honored here: node assert + Playwright page API only; every gameplay
 * step is browser-live via real elapsed time and real visible controls;
 * ?inspect=1 snapshots and the drawn countdown strip digits (read from the
 * native canvas, decoded against the i/_IMG_TN strip) are observation
 * only; no fireTimerExpiry/dispatchEvent/VM/engine calls, no
 * storage/state/flag writes, no frozen/advanced clock, no page.clock/Date
 * override, no route mocks, no scripted post-load rescue. If the timer UI
 * hides or stalls, this case fails truthfully for a separate product owner
 * instead of faking expiry. Never leaves map 21 while waiting and never
 * opens menus that pause the timer.
 */
import assert from 'node:assert/strict';
import {
  checkpointShot,
  eventBit,
  gotoInspect,
  inventoryTypes,
  needSnapshot,
  snapshotIdle,
  statusText,
  switch2bit,
  waitForBoot,
} from './helpers.mjs';
import {
  awaitTerminalGameoverKindUi,
  driveToGameoverBoundary,
  isTerminalGameoverKindReady,
  noteTerminalSighting,
} from './routes.mjs';
import {
  awaitEnding0RetryDestination,
  checkTimeoutWatchEvidence,
  ending0DestinationReadback,
  isEnding0RetryDestination,
  readCountdownStripMs,
  readEnding0DestinationInspector,
  startBankOf,
  ENDING0_EARLY_TOLERANCE_MS,
  ENDING0_LATE_SLACK_MS,
  ENDING0_MIN_DECREASES,
  ENDING0_STALL_LIMIT_MS,
  ENDING0_WATCH_INTERVAL_MS,
  ENDING0_WATCH_MAX_MS,
  ENDING0_MILESTONE_MS,
} from './fresh-ending0-route.mjs';
import { runFreshEnding1 } from './fresh-ending1-driver.mjs';
import {
  ENDING8_RETIRED_OFFER_BUTTON,
  ENDING8_RETRY_MAP,
  ENDING8_SOURCE,
  ENDING8_STEP127,
  ENDING8_TEXT,
} from './fresh-ending8-data.mjs';

/** Countdown watch absolute ceiling: the original 600s gas plus 60s slack.
 * The per-run cap below is tighter (initially observed remaining + late
 * slack); this ceiling stays as the outer bound for late scheduling. */
export const ENDING8_WATCH_MAX_MS = ENDING0_WATCH_MAX_MS;

/** Bounded observation interval for the natural wait (not a busy loop). */
export const ENDING8_WATCH_INTERVAL_MS = ENDING0_WATCH_INTERVAL_MS;

/** No positive countdown/elapsed progress for this long is a stall failure. */
export const ENDING8_STALL_LIMIT_MS = ENDING0_STALL_LIMIT_MS;

/** Sparse milestone record cadence during the natural wait. */
export const ENDING8_MILESTONE_MS = ENDING0_MILESTONE_MS;

/** Minimum observed countdown decreases before the timeout may be accepted. */
export const ENDING8_MIN_DECREASES = ENDING0_MIN_DECREASES;

/** Early-expiry tolerance for the wall-clock consistency gate (same
 * hundredths-truncated drawn strip as ending 0). */
export const ENDING8_EARLY_TOLERANCE_MS = ENDING0_EARLY_TOLERANCE_MS;

/** Late-scheduling slack added to the initially observed remaining time. */
export const ENDING8_LATE_SLACK_MS = ENDING0_LATE_SLACK_MS;

/**
 * Record one visible ending8-text sighting with duplicate suppression.
 * Pure (testable): same contract as noteEnding0Sighting but keyed on the
 * EXACT source title `엔딩8 [백일몽]` (M21 string6 `}엔딩8 [백일몽]&`). A bare
 * `엔딩8` substring would also admit wrong-title lines; the bracketed full
 * title rejects them. Slicing to the 120-char evidence key and dedup are
 * preserved.
 */
export function noteEnding8Sighting(seen, text) {
  return noteTerminalSighting(seen, text, /엔딩8 \[백일몽\]/);
}

/**
 * Verify the hardcoded original source binding by pure internal-consistency
 * check. Pure (testable): checks the checked-in M21 F0/C11 literals and the
 * string6 text against ENDING8_SOURCE without touching the product or the
 * browser. This is a literal self-check only: it never reads the deployed
 * assets, so deployed-asset drift is NOT detected here. Returns the frozen
 * binding summary; throws on any internal mismatch.
 */
export function verifyEnding8SourceBinding(source = ENDING8_SOURCE) {
  const funcBytes = source.funcHex.match(/../g).map((h) => Number.parseInt(h, 16));
  assert.equal(funcBytes[source.opcode54Byte], 0x36, 'F0 opcode54[8] at byte23');
  assert.equal(funcBytes[source.opcode54Byte + 1], source.opcode54Operand, 'F0 opcode54 operand is 8');
  assert.equal(funcBytes[source.textOpByte], 0x26, 'F0 text op 38 at byte25');
  assert.equal(funcBytes[source.textOpByte + 1], source.stringId, 'F0 text operand is string6');
  assert.equal(funcBytes[source.gameoverOpByte], 0x12, 'F0 opcode18 at byte27');
  assert.equal(funcBytes[source.gameoverOpByte + 1], source.gameoverId, 'F0 gameover operand is kind 0');
  const condBytes = source.viaCondHex.match(/../g).map((h) => Number.parseInt(h, 16));
  assert.equal(condBytes[0], source.viaFuncId27, 'M21 C11 references F27 at byte0');
  assert.ok(
    String(source.stringText).includes(ENDING8_TEXT),
    'M21 string6 carries the exact ending8 text',
  );
  return Object.freeze({
    mapId: source.mapId,
    condId: source.condId,
    funcId: source.funcId,
    opcode54Byte: source.opcode54Byte,
    stringId: source.stringId,
    gameoverId: source.gameoverId,
  });
}

/**
 * Native ending-8 bank transition over 3-byte LSB-first profile banks.
 * Pure (testable): `beforeBytes` is null for the preferred genuinely empty
 * origin (absent key) or the observed `[b0,b1,b2]` start bank; `afterBytes`
 * is the observed end bank. Accepts ONLY byte-1 bit 0 (ending 8) newly set
 * with every other bit preserved; rejects unchanged banks, pre-seeded bit
 * 8, and any unexpected bit appearance. Returns { ok:true } or
 * { ok:false, reason }.
 */
export function isEnding8ProfileTransition(beforeBytes, afterBytes) {
  const valid = (bank) => (
    Array.isArray(bank) && bank.length === 3
    && bank.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
  if (!valid(afterBytes)) return { ok: false, reason: 'end bank is not 3 u8 bytes' };
  const before = beforeBytes === null || beforeBytes === undefined ? [0, 0, 0] : beforeBytes;
  if (!valid(before)) return { ok: false, reason: 'start bank is malformed/unverifiable' };
  if ((before[1] & 1) !== 0) return { ok: false, reason: 'ending8 bit already set at start (preloaded unlock)' };
  if ((afterBytes[1] & 1) !== 1) return { ok: false, reason: 'ending8 bit not set at end' };
  if ((afterBytes[1] & ~1) !== (before[1] & ~1)) {
    return { ok: false, reason: `unexpected bits in byte1 (before ${before[1]}, after ${afterBytes[1]})` };
  }
  if (afterBytes[0] !== before[0] || afterBytes[2] !== before[2]) {
    return {
      ok: false,
      reason: `unexpected bits outside byte1 (before [${before}], after [${afterBytes}])`,
    };
  }
  return { ok: true };
}

/**
 * Timeout terminal snapshot predicate (pure, testable): the ACTUAL M21
 * C11/F27 -> M110 F0 -> M21 F0 gameover-0 terminal with the stopped timer
 * and E110/E127/E128 set. The native core keeps the finished function entry
 * queued at the gameover wait, so the CURRENT function must be F0: a wrong
 * or missing function can never pass. Rejects the M17/M19/M20 sibling end0
 * routes (wrong map), other gameover kinds, a still-running timer, and clear
 * timer/set bits. Returns { ok:true } or { ok:false, reason }.
 */
export function isEnding8TimeoutTerminalSnap(snap) {
  if (!snap || typeof snap !== 'object') return { ok: false, reason: 'snapshot missing' };
  if (snap.error) return { ok: false, reason: `snapshot error: ${snap.error.message ?? 'blocked'}` };
  if (snap.mapId !== ENDING8_SOURCE.mapId) {
    return { ok: false, reason: `terminal on map ${snap.mapId}, not the intended M21 route` };
  }
  if (snap.funcId !== ENDING8_SOURCE.funcId) {
    return { ok: false, reason: `terminal function is ${snap.funcId ?? 'missing'}, not F0` };
  }
  if (snap.wait !== 'gameover') return { ok: false, reason: `wait is ${snap.wait}, not gameover` };
  const pending = snap.pendingRequest ?? null;
  if (!pending || pending.type !== 'gameover' || pending.id !== ENDING8_SOURCE.gameoverId) {
    return { ok: false, reason: `pending is ${JSON.stringify(pending)}, not gameover 0` };
  }
  if (eventBit(snap, ENDING8_SOURCE.timerEventBit) !== 1) {
    return { ok: false, reason: 'E110 clear at the claimed timeout terminal' };
  }
  for (const bit of ENDING8_SOURCE.setEventBits) {
    if (eventBit(snap, bit) !== 1) {
      return { ok: false, reason: `E${bit} clear at the claimed ending8 terminal` };
    }
  }
  if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
    return { ok: false, reason: `timer not stopped (${JSON.stringify(snap.timer)})` };
  }
  if (snap.clearCount !== 0) return { ok: false, reason: `clearCount is ${snap.clearCount}, not 0` };
  return { ok: true };
}

/**
 * Native GO0 terminal readiness over one observed UI state for M21 (pure,
 * testable): ACTUALLY VISIBLE native canvas, hidden obsolete generic panel
 * with ZERO manual buttons, map 21 / wait gameover, the exact pending
 * `{type:gameover,id:0}` request, and one actual successful current paint
 * receipt validated against the same-observation terminal identity.
 */
export function isEnding8NativeTerminalReady(ui) {
  return isTerminalGameoverKindReady(ui, { expectId: ENDING8_SOURCE.gameoverId, mapId: ENDING8_SOURCE.mapId });
}

/**
 * Watch-sample map gate (pure, testable): every sample of the natural M21
 * wait must still be on map21. A wrong-map detour (M17/M19/M20 siblings,
 * M110 mid-chain, or anything else) is never accepted as the intended wait.
 */
export function isEnding8WatchMap(snap) {
  return snap?.mapId === ENDING8_SOURCE.mapId;
}

/**
 * Countdown-reset detector (pure, testable): the native countdown never
 * increases. Any rise in the displayed remaining time means the timer was
 * reset and must not be accepted as the intended natural wait.
 */
export function isEnding8CountdownReset(lastRemainingMs, remainingMs) {
  return remainingMs > lastRemainingMs;
}

/** Assert full native event + keyword banks equal the model-observed maps. */
function assertBanks(snap, expEvents, expKeywords, label) {
  for (const [id, want] of Object.entries(expEvents ?? {})) {
    assert.equal(eventBit(snap, Number(id)), want, `${label}: event ${id}`);
  }
  for (const [id, want] of Object.entries(expKeywords ?? {})) {
    assert.equal(switch2bit(snap, 'keywords', Number(id)), want, `${label}: keyword ${id}`);
  }
}

/** Read one localStorage key (observation only, never a write). */
async function readStoreKey(page, key) {
  return page.evaluate((k) => {
    try {
      const raw = window.localStorage.getItem(k);
      if (raw === null) return { present: false };
      return { present: true, value: JSON.parse(raw) };
    } catch (error) {
      return { present: true, parseError: String(error) };
    }
  }, key);
}

/**
 * Build the runner-validatable ending-8 evidence entry (pure except assert;
 * testable, no browser). Validates the verbatim destination readback and the
 * packed-bank bit transition before returning the entry: a wrong readback
 * (not the actually captured `"mapId": 16` destination substring) or a wrong
 * bit (byte-1 bit 0 not newly set) throws instead of producing a claim.
 */
export function buildEnding8Evidence({
  tNewgame, tTimeoutObserved, tTerminal, readback, beforeBank, afterBank, receipt, identity, stable,
} = {}) {
  assert.ok(Number.isFinite(tNewgame) && tNewgame > 0, 'fe8: newgame timestamp required');
  assert.ok(Number.isFinite(tTimeoutObserved) && tTimeoutObserved >= tNewgame, 'fe8: timeout timestamp required');
  assert.ok(Number.isFinite(tTerminal) && tTerminal >= tTimeoutObserved, 'fe8: terminal timestamp required');
  assert.ok(typeof readback === 'string' && readback.length >= 8, 'fe8: substantive readback required');
  assert.ok(
    readback.includes(`"mapId": ${ENDING8_RETRY_MAP}`),
    `fe8: readback must be the actually captured M${ENDING8_RETRY_MAP} destination substring`,
  );
  const transition = isEnding8ProfileTransition(beforeBank, afterBank);
  assert.equal(transition.ok, true, `fe8: ending8 bit newly set, others preserved (${transition.reason ?? 'ok'})`);
  assert.ok(receipt && typeof receipt === 'object', 'fe8: terminal receipt required');
  assert.ok(identity && typeof identity === 'object', 'fe8: terminal identity required');
  assert.ok(stable && typeof stable === 'object', 'fe8: stable destination snapshot required');
  const storeEvidence = {
    key: 'roomofprey.profile',
    path: 'endings.1',
    encoding: 'native-ending-bank',
    bitMask: 1,
    // The runner's authoritative start snapshot is taken before the page
    // boots; a fresh context therefore has no profile key at all. The
    // in-page gate above reads after boot, where the app's normal default
    // profile already exists as [0,0,0], so declaring that byte here would
    // contradict the runner-observed absent start and reject the evidence.
    // The runner independently enforces the absent/zero ending8 bit at start.
    after: afterBank[1],
  };
  return {
    ending: 8,
    newgame: {
      action: 'native title rows on title for a fresh first-cycle run (splash -> main game start -> new fresh -> yes), then the unchanged first-cycle prefix to M21 idle and the natural 10-minute gas expiry',
      trace: [
        { step: 'fresh-ending8-newgame-start', t: tNewgame },
        { step: 'fresh-ending8-timeout-observed', t: tTimeoutObserved },
        { step: 'terminal-gameover0-ending8', t: tTerminal },
      ],
    },
    terminal: {
      readback,
      boundary: 'gameover-ending8-native-auto',
      receipt,
      identity,
      retryDestination: {
        mapId: stable.mapId,
        wait: stable.wait,
        timer: stable.timer ?? null,
      },
    },
    store: storeEvidence,
  };
}

/**
 * Run the fresh native ending8 timeout in the live page. `prefixRun` is the
 * existing unchanged first-chapter case run callback, threaded through the
 * unchanged `runFreshEnding1` driver stopped before action 127 (same fresh
 * BrowserContext); its strict oracles stay intact and are never
 * reimplemented here. Returns drain diagnostics for the cases.mjs wrapper
 * to compose the final ending-8-only coverage + evidence object.
 */
export async function runFreshEnding8(ctx, { prefixRun } = {}) {
  assert.ok(ctx && ctx.page, 'runFreshEnding8: ctx with page required');
  const { page } = ctx;

  // Static source binding first (pure decode, distinguished in evidence
  // from direct instruction observation: the public inspector PC is
  // post-execution and never shows opcode54 directly).
  const binding = verifyEnding8SourceBinding();
  ctx.record({ caseStep: 'fe8-source-binding', binding });

  // Fresh profile gate: read the profile BEFORE any new game (a malformed
  // or unavailable bank rejects here, before the prefix consumes ~25min).
  // Read-only; the runner independently snapshots before/after localStorage.
  await gotoInspect(ctx);
  await waitForBoot(page);
  const storeBefore = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeBefore.parseError ?? null, null, `profile read verifiable (parse error: ${storeBefore.parseError ?? 'none'})`);
  const beforeBank = startBankOf(storeBefore);
  assert.ok(beforeBank !== undefined, 'profile start bank verifiable (absent key or valid 3-u8 bank required)');
  const beforeBit8 = beforeBank === null ? 0 : ((beforeBank[1] >>> 0) & 1);
  assert.equal(beforeBit8, 0, `ending8 absent at start (bank ${JSON.stringify(beforeBank)})`);
  const tNewgame = Date.now();
  ctx.record({ traceStep: 'fresh-ending8-newgame-start', t: tNewgame, beforeBank });

  // Prefix: identical fresh first-cycle run through action 126 to map21
  // idle, with all of its strict oracles intact (never reimplemented here).
  // The driver runs the first-chapter prefix plus ENDING1_ROUTE n < 127.
  const prefix = await runFreshEnding1(ctx, {
    stopBeforeN: 127,
    ...(prefixRun ? { prefixRun } : {}),
  });
  assert.ok(prefix && Array.isArray(prefix.mapsSeen), 'first-cycle prefix result with mapsSeen required');
  assert.equal(prefix.stoppedBefore, 127, 'prefix stops before action 127');
  assert.equal(prefix.lastN, 126, 'prefix executes through action 126');
  assert.equal(prefix.snap.mapId, 21, 'prefix exits to map 21');
  assert.ok(snapshotIdle(prefix.snap), `prefix exits at room idle (wait=${prefix.snap.wait})`);
  const mapsSeen = [...prefix.mapsSeen];
  const tPrefixDone = Date.now();
  ctx.record({ traceStep: 'fresh-ending8-prefix-m21-idle', t: tPrefixDone });

  // Prefix receipt: actual M21 idle with the step-126 boundary (inventory
  // [30,31], cleared useData), clearCount 0, the running original gas
  // timer, E110/E127/E128 clear, no error and no unexpected terminal.
  const receipt = await needSnapshot(page, 'fe8:prefix-receipt');
  assert.equal(receipt.mapId, 21, 'prefix receipt on map 21');
  assert.ok(snapshotIdle(receipt), `prefix receipt settles to room idle (wait=${receipt.wait})`);
  assert.equal(receipt.error ?? null, null, 'prefix receipt carries no error');
  assert.deepEqual(inventoryTypes(receipt), [...ENDING8_STEP127.inv], 'prefix receipt: inventory [30,31]');
  assert.deepEqual([...(receipt.useData ?? [])], [...ENDING8_STEP127.useBefore], 'prefix receipt: useData cleared');
  assert.equal(receipt.clearCount, 0, 'prefix receipt: clearCount 0');
  assert.deepEqual(receipt.timer, { minutes: 10, running: true }, 'prefix receipt: original 10-minute gas timer running');
  assert.equal(eventBit(receipt, ENDING8_SOURCE.timerEventBit), 0, 'prefix receipt: E110 clear before timeout');
  for (const bit of ENDING8_SOURCE.setEventBits) {
    assert.equal(eventBit(receipt, bit), 0, `prefix receipt: E${bit} clear before timeout`);
  }
  // The countdown lives only in the drawn strip digits (GameFrame_drawTimer
  // 0x3d240 over i/_IMG_TN; S18-01: no text countdown is written to any
  // live region or the `#status` line), so remaining time is decoded from
  // the native canvas strip, never from `#dialogue-live`/`#status` text.
  const receiptCountdown = await readCountdownStripMs(page);
  const receiptStatus = await statusText(page);
  const receiptRemaining = receiptCountdown?.ms ?? null;
  assert.ok(
    receiptRemaining !== null && receiptRemaining > 0,
    `prefix receipt: positive countdown display (countdown: ${JSON.stringify(receiptCountdown)})`,
  );
  ctx.record({
    caseStep: 'fe8-prefix-receipt',
    mapId: receipt.mapId,
    inventory: inventoryTypes(receipt),
    useData: [...(receipt.useData ?? [])],
    timer: receipt.timer,
    countdown: receiptCountdown,
    status: receiptStatus.slice(0, 120),
    remainingMs: receiptRemaining,
    clearCount: receipt.clearCount,
  });
  await checkpointShot(ctx, 'fe8-m21-countdown');

  // NATURAL wait: bounded 1s observation intervals on the live game with
  // real elapsed time (never a single opaque sleep, never a busy loop).
  // The game stays active on map 21: no pause, no menu/minimap/modal, no
  // hidden tab. Every sample must still be on map21; a wrong-map detour is
  // never the intended wait (if the timer expires BEFORE map 21 the game
  // goes to ending 0 instead — the model reached M21 with the timer still
  // running, so an early expiry here is a real finding, never reclassified).
  const tWatchStart = Date.now();
  ctx.record({ traceStep: 'fresh-ending8-watch-start', t: tWatchStart, remainingMs: receiptRemaining });
  const maxWatchMs = Math.min(ENDING8_WATCH_MAX_MS, receiptRemaining + ENDING8_LATE_SLACK_MS);
  let lastRemaining = receiptRemaining;
  let decreaseCount = 0;
  let lastProgressT = tWatchStart;
  let lastMilestoneT = tWatchStart;
  let watchSnap = null;
  let tTimeoutObserved = 0;
  for (;;) {
    const elapsed = Date.now() - tWatchStart;
    if (elapsed > maxWatchMs) {
      throw new Error(
        `fe8: gas timer did not expire within ${maxWatchMs}ms of M21 idle `
        + `(initial remaining ${receiptRemaining}ms, last remaining ${lastRemaining}ms); `
        + 'truthful timeout, not a faked expiry',
      );
    }
    await page.waitForTimeout(ENDING8_WATCH_INTERVAL_MS);
    const snap = await needSnapshot(page, 'fe8:watch');
    if (snap.error) throw new Error(`fe8: host error during watch: ${snap.error.message ?? 'blocked'}`);
    assert.equal(
      isEnding8WatchMap(snap), true,
      `fe8: watch detoured to map ${snap.mapId}, not the intended M21 wait`,
    );
    const status = await statusText(page);
    const countdown = await readCountdownStripMs(page);
    if (/일시정지/.test(status)) {
      throw new Error(`fe8: clock paused mid-watch (status: ${status.slice(0, 120)}); frozen time is not success`);
    }
    if (!snapshotIdle(snap) || eventBit(snap, ENDING8_SOURCE.timerEventBit) === 1) {
      watchSnap = snap;
      tTimeoutObserved = Date.now();
      ctx.record({
        traceStep: 'fresh-ending8-timeout-observed',
        t: tTimeoutObserved,
        countdown: countdown?.ms ?? null,
        status: status.slice(0, 120),
      });
      break;
    }
    // Still idle with E110 clear: the drawn strip countdown must stay
    // readable and keep moving. VM timer identity stays {10,true} while the
    // host countdown runs; progress is proven by falling strip samples.
    // Live-region / `#status` text is never read as remaining time.
    assert.deepEqual(snap.timer, { minutes: 10, running: true }, 'fe8: gas timer stays running while idle');
    const remaining = countdown?.ms ?? null;
    if (remaining === null) {
      throw new Error(`fe8: timer display hidden/stalled while idle (countdown: ${JSON.stringify(countdown)}); product-bug failure`);
    }
    if (isEnding8CountdownReset(lastRemaining, remaining)) {
      throw new Error(
        `fe8: timer reset/increase while idle (${lastRemaining}ms -> ${remaining}ms); not the natural wait`,
      );
    }
    if (remaining < lastRemaining) {
      lastRemaining = remaining;
      decreaseCount += 1;
      lastProgressT = Date.now();
    } else if (Date.now() - lastProgressT > ENDING8_STALL_LIMIT_MS) {
      throw new Error(`fe8: no countdown progress for ${ENDING8_STALL_LIMIT_MS}ms (stuck at ${remaining}ms); stall failure`);
    }
    if (Date.now() - lastMilestoneT >= ENDING8_MILESTONE_MS) {
      lastMilestoneT = Date.now();
      ctx.record({
        caseStep: 'fe8-watch-milestone',
        t: lastMilestoneT,
        remainingMs: remaining,
        decreaseCount,
        countdown: countdown?.ms ?? null,
        status: status.slice(0, 120),
        timer: snap.timer,
        mapId: snap.mapId,
        e110: eventBit(snap, ENDING8_SOURCE.timerEventBit),
      });
    }
  }
  assert.ok(watchSnap, 'fe8: timeout transition observed');
  // Natural-transition identity: E110 must already be set on map 21 (the
  // E127/E128 chain legs land during the drain below and are asserted at
  // the stable terminal, never on this first transition observation).
  assert.equal(
    eventBit(watchSnap, ENDING8_SOURCE.timerEventBit), 1,
    'fe8: E110 set at the natural timeout transition',
  );
  assert.equal(watchSnap.mapId, ENDING8_SOURCE.mapId, 'fe8: transition stays on map 21');
  const watchElapsedMs = tTimeoutObserved - tWatchStart;
  const watchEvidence = checkTimeoutWatchEvidence({
    initialRemainingMs: receiptRemaining,
    decreaseCount,
    elapsedMs: watchElapsedMs,
    maxWatchMs,
  });
  assert.equal(watchEvidence.ok, true, `fe8: natural-wait evidence (${watchEvidence.reason ?? 'ok'})`);
  await checkpointShot(ctx, 'fe8-timeout-observed');
  ctx.record({
    caseStep: 'fe8-timeout-observed',
    mapId: watchSnap.mapId,
    funcId: watchSnap.funcId,
    wait: watchSnap.wait,
    e110: eventBit(watchSnap, ENDING8_SOURCE.timerEventBit),
    tWatchStart,
    tTimeoutObserved,
    initialRemainingMs: receiptRemaining,
    decreaseCount,
    elapsedMs: watchElapsedMs,
    earlyToleranceMs: ENDING8_EARLY_TOLERANCE_MS,
    maxWatchMs,
  });

  // Final drain DIRECTLY into the typed gameover-0 boundary with the
  // ending8-specific noter (never through driveToIdle, which must keep
  // throwing on gameover). No sightings are consumed beforehand.
  const terminal = await driveToGameoverBoundary(ctx, {
    label: 'fe8-drain',
    expectId: ENDING8_SOURCE.gameoverId,
    noteSighting: noteEnding8Sighting,
    timeoutMs: 300_000,
  });
  for (const m of terminal.mapsSeen) if (!mapsSeen.includes(m)) mapsSeen.push(m);
  assert.ok(terminal.endingSightings.length > 0, 'fe8: visible ending8 text sighted during drain');
  assert.ok(
    terminal.endingSightings.some((s) => s.includes(ENDING8_TEXT)),
    `fe8: exact ${ENDING8_TEXT} sighted (got: ${terminal.endingSightings.join('|')})`,
  );
  // M21 C11/F27 -> M110 F0 -> M21 F0 source identity bound to the
  // observation: the terminal must be the intended M21 route on the CURRENT
  // function F0 (never M17/M19/M20 siblings, never a wrong/missing
  // function), with E110/E127/E128 set, the timer stopped, and gameover 0
  // pending — plus the full step-127 event/keyword banks from the data.
  const terminalCheck = isEnding8TimeoutTerminalSnap(terminal.snap);
  assert.equal(terminalCheck.ok, true, `fe8: M21 timeout terminal identity (${terminalCheck.reason ?? 'ok'})`);
  assertBanks(terminal.snap, ENDING8_STEP127.obsEvents, ENDING8_STEP127.obsKeywords, 'fe8: terminal banks');
  // Running-clock binding AT the terminal (vm.js fireTimerExpiry gate
  // @vm.js:1106 throws when the clock never started): `stopped` alone also
  // means `never-started`, so the stopped terminal above proves nothing by
  // itself. The in-scope pre-expiry prefix receipt proves the SAME run's
  // room clock RAN ({minutes:10, running:true}, op-set vm.js:2782, host
  // countdown owned by timerRun.endsAt) before this terminal stopped it.
  assert.deepEqual(receipt.timer, { minutes: 10, running: true },
    'fe8: pre-expiry receipt proves the room clock ran before the stopped terminal');

  // Native automatic GO0 terminal: actually visible native canvas with the
  // hidden generic panel/zero manual offers, plus the exact current painted
  // GO0 receipt bound to the complete live identity on the SAME observation
  // (M21/GO0, typed pending, revision/generation/request/sessionToken/
  // occurrence/positive successful paint serial). There is no manual
  // terminal confirmation: the retired `다시 도전 (맵 16)` offer must stay
  // hidden (canary), and a legacy visible HTML offer alone never passes.
  // Observed only — never clicked, never forced.
  const terminalUi = await awaitTerminalGameoverKindUi(ctx, 'fe8-terminal', {
    expectId: ENDING8_SOURCE.gameoverId,
    mapId: ENDING8_SOURCE.mapId,
    offerButton: ENDING8_RETIRED_OFFER_BUTTON,
    timeoutMs: 30000,
  });
  assert.equal(terminalUi.canvasVisible, true, 'fe8: native canvas actually visible at GO0');
  assert.equal(terminalUi.panelVisible, false, 'fe8: obsolete generic panel hidden at GO0');
  assert.deepEqual(terminalUi.buttons, [], 'fe8: zero manual offers at the native GO0 terminal');
  assert.deepEqual(
    terminalUi.pending,
    { type: 'gameover', id: ENDING8_SOURCE.gameoverId },
    'fe8: terminal pending request',
  );
  assert.equal(
    isEnding8NativeTerminalReady(terminalUi), true,
    'fe8: current painted GO0 receipt bound to the same-observation live identity',
  );
  await checkpointShot(ctx, 'fe8-terminal-gameover0');
  const tTerminal = Date.now();
  ctx.record({ traceStep: 'terminal-gameover0-ending8', t: tTerminal });
  assert.ok(terminalUi.inspectorFull.includes('"mapId": 21'), 'fe8: inspector shows map 21');
  assert.ok(terminalUi.inspectorFull.includes('"wait": "gameover"'), 'fe8: inspector shows gameover wait');
  // Preserve the terminal snapshot/receipt before it naturally disappears.
  // The M21/F0 receipt/identity travel separately below; the evidence
  // readback itself must be an exact substring of the FINAL M16
  // destination inspector (the runner matches it verbatim against its own
  // end-of-run terminal capture), never fabricated receipt prose and never
  // a historical M21 excerpt once the final map has changed.
  const terminalReceipt = terminalUi.receipt;
  const terminalIdentity = terminalUi.identity;

  // Native automatic resolution to the existing retry destination M16: wait
  // by observation only (no manual key/click to finish), then record the
  // current destination, stopped gas, and a bounded stable-destination /
  // no-second-GO-occurrence observation separately.
  const { destination, stable } = await awaitEnding0RetryDestination(ctx, 'fe8-retry', {
    mapId: ENDING8_RETRY_MAP,
    timeoutMs: 120000,
    stableMs: 1000,
  });
  if (!mapsSeen.includes(destination.mapId)) mapsSeen.push(destination.mapId);
  if (!mapsSeen.includes(stable.mapId)) mapsSeen.push(stable.mapId);
  assert.equal(destination.mapId, ENDING8_RETRY_MAP, 'fe8: automatic retry destination is M16');
  assert.equal(stable.mapId, ENDING8_RETRY_MAP, 'fe8: retry destination M16 stable');
  assert.equal(
    isEnding0RetryDestination(stable, { mapId: ENDING8_RETRY_MAP }), true,
    'fe8: retry destination carries the stopped gas timer',
  );
  const destInspector = await readEnding0DestinationInspector(page);
  const readback = ending0DestinationReadback(destInspector.inspectorFull, stable, { mapId: ENDING8_RETRY_MAP });
  ctx.record({
    caseStep: 'fe8-retry-destination',
    mapId: stable.mapId,
    wait: stable.wait,
    timer: stable.timer,
    destinationWait: destination.wait,
    readback,
  });

  // Read-only profile proof: ending8 bit newly set, every other bit
  // preserved; unexpected bits fail instead of passing.
  const storeAfter = await readStoreKey(page, 'roomofprey.profile');
  assert.equal(storeAfter.present, true, 'fe8: profile persisted');
  assert.equal(storeAfter.parseError ?? null, null, 'fe8: end profile parses');
  const afterBank = storeAfter.value?.endings;
  ctx.record({ case: 'fresh-ending8-timeout-native', mapsSeen, ending: 8, beforeBank, afterBank });
  const endingEvidence = [buildEnding8Evidence({
    tNewgame,
    tTimeoutObserved,
    tTerminal,
    readback,
    beforeBank,
    afterBank,
    receipt: terminalReceipt,
    identity: terminalIdentity,
    stable,
  })];
  return {
    coverage: {
      maps: [...new Set(mapsSeen)],
      endings: [8],
      features: ['first-cycle', 'gas-timeout', 'ending8'],
    },
    mapsSeen,
    endingEvidence,
  };
}
