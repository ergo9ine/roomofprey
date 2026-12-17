/** QA-08/QA-12 headless terminal + chained-choice unit checks (no browser).
 *
 * Behavioral coverage for the scoped fixes in
 * `tests/headless/routes.mjs`, `tests/headless/fresh-ending1-driver.mjs`,
 * and `tests/headless/fresh-ending7-route.mjs`:
 *
 * - Ending 1 (QA-12): only the FULL live title `엔딩1 [종극]` is trusted
 *   (partial `엔딩1` and 엔딩10..17 lines reject); the runner-facing
 *   readback is the same-run terminal inspector slice (map109/F1/
 *   `"wait": "gameover"`) captured after the dialogue disappears, which
 *   still validates through the runner's own `validateEndingEvidence`
 *   against a dialogue-free terminal text + native storage bank. The
 *   old sighting-as-readback form and a wrong ending bit both reject
 *   there, so storage/readback strictness is not weakened.
 * - Ending 7 map 102 (QA-08): a dialogue Enter is synchronized on its
 *   real reveal/advance effect (`dialogueEnterSettledAfter`) — typing
 *   alone never settles early on an unchanged stable count below the
 *   bound, an identity/wait change settles immediately, and the key is
 *   released exactly once (`pressEnterReleased`, including release on
 *   keyup failure). The chained next select is classified strictly:
 *   the answered select is stale, only the exact next labels+body is
 *   accepted, and any wrong choice is rejected for the drain to fail.
 * - First-chapter minigame exit (QA race): the shared
 *   `awaitMinigameClose` waits for the inspector VM handoff after the
 *   panel hides, so stale `wait:'minigame'` snapshots are consumed
 *   without succeeding; the real `first-chapter-minigame0` case wires
 *   that wait after the actual result confirmation and before
 *   `driveToIdle`, keeping every map19/inventory/flag/keyword proof.
 * - Popup/mini1 timing races: the driveToIdle popup barrier commits an
 *   acquisition only on one owned finite observeAcquireOk point (gone
 *   or obstructed targets act on nothing, claim no count/id, then wait
 *   bounded for the inspector to publish departure from that exact
 *   map/func/pc identity — stale republishes and the null-descriptor
 *   gap never trigger a second click/Enter), and driveMini1Steam
 *   requires heat AND rendered "(발견)" in the same observation before
 *   releasing a nonfinal region (post-paint stage lag), always
 *   releasing the pointer on errors.
 * - Dryer render-fixture release check: `assessDryerHoldRelease` accepts
 *   a matched trusted down/up with measured short duration (<400ms) and
 *   zero heat/no held input after settling; long holds publish stage 2
 *   while held (including auto-ended success); lost ups are rejected
 *   even when the first post-release sample still reads zero heat.
 *
 * Nothing here is a reached ending or a browser proof; the live routes
 * stay owned by the headless runner cases.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import { assessDryerHoldRelease, runShortDownUp } from '../../headless/cases.mjs';
import {
  ENDING1_BIT_MASK,
  ENDING1_GAMEOVER_ID,
  ENDING1_TERMINAL_FUNC,
  ENDING1_TERMINAL_MAP,
  ENDING1_TEXT,
  buildEnding1Evidence,
  ending1TerminalReadback,
  isEnding1FullSightingText,
  isEnding1TerminalReadback,
  isEnding1TerminalSnapshot,
} from '../../headless/fresh-ending1-driver.mjs';
import { ENDING7_CHOICES, classifyChainedSelect } from '../../headless/fresh-ending7-route.mjs';
import {
  chooseChainedPair, CORRIDOR_LABELS, CORRIDOR_PICK, WATCH_LABELS, WATCH_PICK,
} from '../../headless/fresh-ending5-route.mjs';
import {
  advanceDialogueEnterOnce,
  awaitMinigameClose,
  dialogueEnterSettledAfter,
  dialogueIdentityOf,
  driveMini1Steam,
  driveToIdle,
  noteEnding1FullSighting,
  pressEnterReleased,
} from '../../headless/routes.mjs';

// --- Ending 1: exact full-title sighting (QA-12) ---

test('ending1: only the full bracketed title is sighted and trusted', () => {
  assert.equal(ENDING1_TEXT, '엔딩1 [종극]');
  assert.equal(isEnding1FullSightingText('}엔딩1 [종극]&'), true);
  assert.equal(isEnding1FullSightingText('prefix 엔딩1 [종극] suffix'), true);
  for (const [name, text] of [
    ['bare partial', '엔딩1'],
    ['partial with prose', '엔딩1 이후 대사'],
    ['partial long line', `엔딩1 ${'가'.repeat(200)}`],
    ['ending10', '엔딩10 [오발탄]'],
    ['ending11', '엔딩11 [어긋난 칼날]'],
    ['ending17', '엔딩17 [까만 방]'],
    ['fake ending100', '엔딩100 [종극]'],
    ['wrong bracket title', '엔딩1 [다른 제목]'],
    ['ending2', '엔딩2 [시작되는 악몽]'],
    ['empty', ''],
    ['null', null],
    ['undefined', undefined],
    ['non-string', 1],
  ]) {
    assert.equal(isEnding1FullSightingText(text), false, name);
  }

  const seen = [];
  assert.equal(noteEnding1FullSighting(seen, '}엔딩1 [종극]&'), '}엔딩1 [종극]&');
  assert.equal(noteEnding1FullSighting(seen, '}엔딩1 [종극]&'), null, 'duplicate sighting suppressed');
  assert.deepEqual(seen, ['}엔딩1 [종극]&']);
  assert.equal(noteEnding1FullSighting([], '엔딩10 [오발탄]'), null, 'ending10 never records on the ending1 path');
  assert.equal(noteEnding1FullSighting([], '엔딩1'), null, 'bare partial never records on the ending1 path');
});

// --- Ending 1: same-run terminal snapshot + readback (QA-12) ---

const TERMINAL_SNAP = Object.freeze({
  mapId: 109,
  funcId: 1,
  wait: 'gameover',
  dialogue: null,
  pendingRequest: { type: 'gameover', id: 1 },
});

const INSPECTOR_TEXT = [
  '{',
  '  "mapId": 109,',
  '  "funcId": 1,',
  '  "pc": 4,',
  '  "queue": [{ "id": 1, "pc": 4 }],',
  '  "status": "waiting",',
  '  "wait": "gameover",',
  '  "dialogue": null,',
  '  "pendingRequest": { "type": "gameover", "id": 1 }',
  '}',
].join('\n');

test('ending1: terminal snapshot requires map109/F1/gameover1 with dialogue gone', () => {
  assert.equal(ENDING1_TERMINAL_MAP, 109);
  assert.equal(ENDING1_TERMINAL_FUNC, 1);
  assert.equal(ENDING1_GAMEOVER_ID, 1);
  assert.equal(ENDING1_BIT_MASK, 2);
  assert.equal(isEnding1TerminalSnapshot(TERMINAL_SNAP), true);
  for (const [name, snap] of [
    ['wrong map 110', { ...TERMINAL_SNAP, mapId: 110 }],
    ['wrong map 108', { ...TERMINAL_SNAP, mapId: 108 }],
    ['wrong func', { ...TERMINAL_SNAP, funcId: 2 }],
    ['missing func', { ...TERMINAL_SNAP, funcId: null }],
    ['dialogue wait', { ...TERMINAL_SNAP, wait: 'dialogue' }],
    ['dialogue still visible', { ...TERMINAL_SNAP, dialogue: { profileId: 36, textId: 31 } }],
    ['wrong pending id 3', { ...TERMINAL_SNAP, pendingRequest: { type: 'gameover', id: 3 } }],
    ['wrong pending id 0', { ...TERMINAL_SNAP, pendingRequest: { type: 'gameover', id: 0 } }],
    ['minigame pending', { ...TERMINAL_SNAP, pendingRequest: { type: 'minigame', id: 1 } }],
    ['missing pending', { ...TERMINAL_SNAP, pendingRequest: null }],
    ['null snap', null],
    ['non-object snap', 'gameover'],
  ]) {
    assert.equal(isEnding1TerminalSnapshot(snap), false, name);
  }
});

test('ending1: readback is the verbatim terminal slice, not the transient title line', () => {
  const readback = ending1TerminalReadback(INSPECTOR_TEXT);
  assert.ok(readback.endsWith('"wait": "gameover"'), 'slice ends at the gameover wait marker');
  assert.ok(readback.includes('"mapId": 109'));
  assert.ok(readback.includes('"funcId": 1'));
  assert.ok(!readback.includes('"dialogue"'), 'slice stops before later volatile fields; dialogue is already gone from the wait state');
  assert.equal(isEnding1TerminalReadback(readback, INSPECTOR_TEXT), true);
  assert.equal(isEnding1TerminalReadback(readback, `${INSPECTOR_TEXT}\nstatus\n`), true, 'found verbatim in runner-style terminal text');

  // The pre-fix form (sighted title line as readback) is not in the
  // dialogue-free terminal text the runner re-reads at case end.
  assert.equal(isEnding1TerminalReadback('}엔딩1 [종극]&', INSPECTOR_TEXT), false, 'old sighting readback rejects after dialogue disappears');
  assert.equal(isEnding1TerminalReadback(ENDING1_TEXT, INSPECTOR_TEXT), false);

  // Wrong terminal evidence rejects.
  assert.equal(isEnding1TerminalReadback(readback, INSPECTOR_TEXT.replace('"mapId": 109', '"mapId": 110')), false, 'map110 terminal text rejects');
  assert.equal(isEnding1TerminalReadback(readback.replace('"funcId": 1', '"funcId": 2'), INSPECTOR_TEXT), false, 'func2 readback rejects');
  assert.equal(isEnding1TerminalReadback(readback.slice(0, 20), INSPECTOR_TEXT), false, 'truncated readback rejects');
  assert.equal(isEnding1TerminalReadback(null, INSPECTOR_TEXT), false);
  assert.equal(isEnding1TerminalReadback(readback, null), false);

  assert.throws(() => ending1TerminalReadback(INSPECTOR_TEXT.replace('"wait": "gameover"', '"wait": "dialogue"')), /gameover wait/);
  assert.throws(() => ending1TerminalReadback(INSPECTOR_TEXT.replace('"mapId": 109', '"mapId": 110')), /mapId 109/);
  assert.throws(() => ending1TerminalReadback(INSPECTOR_TEXT.replace('"funcId": 1', '"funcId": 2')), /funcId 1/);
  assert.throws(() => ending1TerminalReadback(42), /inspector text required/);
  assert.throws(() => ending1TerminalReadback(null), /inspector text required/);
});

const GOOD_TERMINAL_ARGS = () => ({
  tNewgame: 1000,
  tTerminal: 2000,
  sighting: '}엔딩1 [종극]&',
  readback: ending1TerminalReadback(INSPECTOR_TEXT),
  snap: TERMINAL_SNAP,
  receipt: { family: 'gameover', kind: 1, mapId: 109 },
  identity: { family: 'gameover', kind: 1, mapId: 109 },
  endingsAfter: [2, 0, 0],
});

test('ending1: evidence builder keeps the exact sighting and the terminal slice separate', () => {
  const entry = buildEnding1Evidence(GOOD_TERMINAL_ARGS());
  assert.equal(entry.ending, 1);
  assert.equal(entry.terminal.readback, ending1TerminalReadback(INSPECTOR_TEXT));
  assert.equal(entry.terminal.boundary, 'gameover-ending1');
  assert.equal(entry.terminal.earlierLiveSighting, '}엔딩1 [종극]&', 'live full-title sighting retained as evidence of what was seen');
  assert.deepEqual(entry.terminal.gameover, {
    mapId: 109,
    funcId: 1,
    wait: 'gameover',
    pending: { type: 'gameover', id: 1 },
    sighting: '}엔딩1 [종극]&',
    receipt: { family: 'gameover', kind: 1, mapId: 109 },
    identity: { family: 'gameover', kind: 1, mapId: 109 },
    endingsAfter: [2, 0, 0],
  });
  assert.deepEqual(entry.store, {
    key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 2,
  });

  // Wrong evidence throws in the builder, never passes silently.
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), sighting: '엔딩1' }), /exact 엔딩1 \[종극\] sighting required/, 'partial sighting rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), sighting: '엔딩10 [오발탄]' }), /exact.*sighting required/, 'ending10 sighting rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), readback: '}엔딩1 [종극]&' }), /terminal slice/, 'old sighting-as-readback rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), snap: { ...TERMINAL_SNAP, dialogue: { textId: 31 } } }), /terminal snapshot must be map109\/F1/, 'still-visible dialogue rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), snap: { ...TERMINAL_SNAP, pendingRequest: { type: 'gameover', id: 3 } } }), /terminal snapshot must be/, 'wrong gameover kind rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), endingsAfter: [0, 0, 0] }), /endings\.0 byte must be exactly 2/, 'unset ending bit rejects');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), endingsAfter: [130, 0, 0] }), /endings\.0 byte must be exactly 2/, 'foreign ending bits reject');
  assert.throws(() => buildEnding1Evidence({ ...GOOD_TERMINAL_ARGS(), endingsAfter: undefined }), /endings\.0 byte must be exactly 2/, 'missing bank observation rejects');
});

test('ending1: built evidence proves through the runner validator; old readback and wrong bit reject', () => {
  const origin = 'http://127.0.0.1:4021';
  const meta = { method: 'context.storageState', origin, at: '2026-09-10T00:00:00.000Z', originPresent: true, status: 'ok' };
  const profile = (bytes) => JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [...bytes],
  });
  const observed = (afterBytes) => ({
    eventsJson: [
      '{"traceStep":"fresh-ending1-newgame-start","t":1000}',
      '{"traceStep":"terminal-gameover1-ending1","t":2000}',
    ],
    storageOrigin: origin,
    storageBefore: {},
    storageEnd: { 'roomofprey.profile': profile(afterBytes) },
    storageTruncated: false,
    storageBeforeMeta: meta,
    storageEndMeta: meta,
    // Runner terminal text at case end: dialogue already gone, so the
    // ending title line is absent; the inspector slice is present.
    terminalText: `${INSPECTOR_TEXT}\n\n`,
  });
  const detailsFor = (entry) => ({
    coverage: { maps: [109], endings: [1], features: ['ending1'] },
    endingEvidence: [entry],
  });

  const good = buildEnding1Evidence(GOOD_TERMINAL_ARGS());
  assert.deepEqual(validateEndingEvidence(detailsFor(good), observed([2, 0, 0])), { proven: [1], unproven: [] },
    'same-run terminal slice + fresh ending bit prove ending 1');

  const oldForm = { ...good, terminal: { ...good.terminal, readback: '}엔딩1 [종극]&' } };
  const oldVerdict = validateEndingEvidence(detailsFor(oldForm), observed([2, 0, 0]));
  assert.deepEqual(oldVerdict.proven, [], 'transient sighting readback cannot prove after dialogue disappears');
  assert.match(oldVerdict.unproven[0].reason, /not found in runner-observed terminal text/);

  const wrongBit = validateEndingEvidence(detailsFor(good), observed([0, 0, 0]));
  assert.deepEqual(wrongBit.proven, [], 'runner storage validation still rejects an unset ending bit');
  assert.match(wrongBit.unproven[0].reason, /not set at case end/);
});

// --- Ending 7 map102: dialogue Enter synchronization (QA-08) ---

const DIALOGUE_SNAP = Object.freeze({
  mapId: 102,
  funcId: 5,
  wait: 'dialogue',
  dialogue: { profileId: 36, textId: 97 },
});

test('ending7 drain: dialogue identity is exact and null off-dialogue', () => {
  assert.equal(dialogueIdentityOf(DIALOGUE_SNAP), '102:5:36:97');
  assert.equal(dialogueIdentityOf({ ...DIALOGUE_SNAP, dialogue: { profileId: 36, textId: 98 } }), '102:5:36:98');
  assert.equal(dialogueIdentityOf({ ...DIALOGUE_SNAP, wait: 'select' }), null);
  assert.equal(dialogueIdentityOf({ ...DIALOGUE_SNAP, wait: null }), null);
  assert.equal(dialogueIdentityOf(null), null);
  assert.equal(dialogueIdentityOf(undefined), null);
});

test('ending7 drain: one Enter settles only on its real effect, never on typing alone', () => {
  const base = {
    identity: '102:5:36:97',
    snap: DIALOGUE_SNAP,
    liveText: '아무래도 수상하다.',
    stableCount: 1,
    sawLiveChange: true,
  };
  // Still typing (change seen, not yet stable): never settle into a
  // second Enter — that queued repeat is what crossed the choice.
  assert.equal(dialogueEnterSettledAfter({ ...base, stableCount: 1 }), false);
  assert.equal(dialogueEnterSettledAfter({ ...base, stableCount: 2 }), false);
  // Reveal completed by the Enter (changed, then stable): settled.
  assert.equal(dialogueEnterSettledAfter({ ...base, stableCount: 3 }), true);
  // No visible change yet (immediately after the press): not settled.
  assert.equal(dialogueEnterSettledAfter({ ...base, sawLiveChange: false, stableCount: 3 }), false);
  // No fixed poll-count fallback: an unchanged snapshot/live text never
  // proves the Enter was consumed (it may still be queued behind a
  // paint), however many polls stay unchanged — the bounded caller
  // poll must throw instead of sending another Enter from that read.
  assert.equal(dialogueEnterSettledAfter({ ...base, sawLiveChange: false, stableCount: 10 }), false);
  assert.equal(dialogueEnterSettledAfter({ ...base, sawLiveChange: false, stableCount: 100 }), false);
  // Advance consumed: identity moved on, or the wait left dialogue.
  assert.equal(dialogueEnterSettledAfter({
    ...base, snap: { ...DIALOGUE_SNAP, dialogue: { profileId: 36, textId: 98 } }, stableCount: 1,
  }), true, 'next dialogue identity settles the single Enter');
  assert.equal(dialogueEnterSettledAfter({
    ...base, snap: { mapId: 102, funcId: 5, wait: 'select', dialogue: null }, stableCount: 1,
  }), true, 'landing on the next select settles; the caller classifies it without another Enter');
  assert.equal(dialogueEnterSettledAfter({ ...base, snap: null }), false, 'missing snapshot never settles');
  assert.equal(dialogueEnterSettledAfter({}), false);
});

test('ending7 drain: Enter key is released exactly once, and re-released on keyup failure', async () => {
  const calls = [];
  const okPage = {
    keyboard: {
      down: async (key) => { calls.push(`down:${key}`); },
      up: async (key) => { calls.push(`up:${key}`); },
    },
  };
  await pressEnterReleased(okPage);
  assert.deepEqual(calls, ['down:Enter', 'up:Enter'], 'one down, one up, in order — no held key');

  const retryCalls = [];
  let upAttempts = 0;
  const flakyPage = {
    keyboard: {
      down: async (key) => { retryCalls.push(`down:${key}`); },
      up: async (key) => {
        retryCalls.push(`up:${key}`);
        upAttempts += 1;
        if (upAttempts === 1) throw new Error('keyup boom');
      },
    },
  };
  await assert.rejects(() => pressEnterReleased(flakyPage), /keyup boom/, 'original keyup failure propagates');
  assert.deepEqual(retryCalls, ['down:Enter', 'up:Enter', 'up:Enter'], 'release is re-attempted so Enter cannot stay held');

  const downCalls = [];
  const downFailPage = {
    keyboard: {
      down: async (key) => { downCalls.push(`down:${key}`); throw new Error('keydown boom'); },
      up: async (key) => { downCalls.push(`up:${key}`); },
    },
  };
  await assert.rejects(() => pressEnterReleased(downFailPage), /keydown boom/);
  assert.deepEqual(downCalls, ['down:Enter'], 'a failed keydown dispatched nothing and needs no release');
});

test('ending7 drain: advance sends no Enter from a stale snapshot and never retries without an observed effect', async () => {
  // Fake Playwright page surface only (evaluate/keyboard/waitForTimeout):
  // the inspector read returns the fixture snapshot, the dialogue-live
  // read returns a fixed string. No game state is faked beyond these
  // observations; the driver logic under test is the real one.
  const fakePage = ({ snapNow, liveText = '대사 중간' }) => {
    const keys = [];
    let pressed = false;
    const page = {
      evaluate: async (fn) => (String(fn).includes('dialogue-live')
        ? liveText
        : { found: true, snap: snapNow(pressed) }),
      waitForTimeout: async () => {},
      keyboard: {
        down: async (key) => { keys.push(`down:${key}`); },
        up: async (key) => { keys.push(`up:${key}`); pressed = true; },
      },
    };
    return { page, keys };
  };
  const identity = dialogueIdentityOf(DIALOGUE_SNAP);
  const nextDialogueSnap = { ...DIALOGUE_SNAP, dialogue: { profileId: 36, textId: 98 } };
  const selectSnap = { mapId: 102, funcId: 5, wait: 'select', dialogue: null, select: { id: 'select:102:5:105:7' } };

  // Stale caller snapshot: by commit time a NEW choice is already
  // showing, so no Enter may be sent — the fresh select snapshot is
  // returned for the caller to classify instead.
  const stale = fakePage({ snapNow: () => selectSnap });
  const staleResult = await advanceDialogueEnterOnce(stale.page, 'fake-stale', identity);
  assert.equal(staleResult.wait, 'select', 'fresh select snapshot returned without pressing');
  assert.deepEqual(stale.keys, [], 'zero Enter keys sent from the stale dialogue snapshot');

  // Consumed advance: exactly one released Enter, settled on the
  // observed identity change to the next dialogue.
  const consumed = fakePage({ snapNow: (pressed) => (pressed ? nextDialogueSnap : DIALOGUE_SNAP) });
  const consumedResult = await advanceDialogueEnterOnce(consumed.page, 'fake-consumed', identity, { intervalMs: 5 });
  assert.equal(dialogueIdentityOf(consumedResult), '102:5:36:98');
  assert.deepEqual(consumed.keys, ['down:Enter', 'up:Enter'], 'exactly one released Enter for the consumed advance');

  // No observed effect (unchanged snapshot and live text): bounded
  // timeout throws after the single Enter — never a second Enter sent
  // on a fixed poll count, so nothing can cross a choice unseen.
  const noEffect = fakePage({ snapNow: () => DIALOGUE_SNAP, liveText: '대사 완료' });
  await assert.rejects(
    () => advanceDialogueEnterOnce(noEffect.page, 'fake-no-effect', identity, { timeoutMs: 150, intervalMs: 5 }),
    /dialogue Enter effect settled/,
    'unobserved Enter effect fails loudly on timeout',
  );
  assert.deepEqual(noEffect.keys, ['down:Enter', 'up:Enter'], 'no retry Enter without an observed effect');
});

test('ending7 drain: chained select classification accepts only the exact next branch', () => {
  const passage = ENDING7_CHOICES.passage;
  assert.deepEqual([...passage.labels], ['통로 쪽을 살폈다', '자리를 지켰다']);
  assert.equal(passage.pick, '자리를 지켰다', 'verified target is row 1, never the Enter-confirmable row 0');
  const args = { answeredId: 'select:102:5:98:19', nextLabels: [...passage.labels], nextBody: passage.body };
  const selectSnap = (overrides = {}) => ({
    mapId: 102,
    funcId: 5,
    wait: 'select',
    select: {
      id: 'select:102:5:105:7',
      bodyTextId: passage.body,
      options: passage.labels.map((labelText) => ({ labelText })),
      confirmed: false,
      confirmedIndex: null,
    },
    ...overrides,
  });

  assert.equal(classifyChainedSelect(selectSnap(), args), 'next', 'exact next labels+body is the chained choice');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, id: 'select:102:5:98:19' },
  }), args), 'stale-answered', 'the answered select still pending is never judged as the next choice');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, id: 'select:102:5:98:19', confirmed: true, confirmedIndex: 0 },
  }), args), 'stale-answered', 'the previously answered id stays stale even when committed flags are present');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, confirmed: true, confirmedIndex: 0 },
  }), args), 'prematurely-confirmed', 'an exact next select already confirmed rejects before answering');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, confirmed: false, confirmedIndex: 0 },
  }), args), 'prematurely-confirmed', 'non-null confirmedIndex 0 marks a committed next select');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, confirmed: true, confirmedIndex: null },
  }), args), 'prematurely-confirmed', 'confirmed true alone marks a committed next select');
  assert.equal(classifyChainedSelect(selectSnap({
    select: { ...selectSnap().select, bodyTextId: 19 },
  }), args), 'wrong', 'correct labels under the wrong body reject');
  assert.equal(classifyChainedSelect(selectSnap({
    select: {
      ...selectSnap().select,
      options: [...selectSnap().select.options].reverse(),
    },
  }), args), 'wrong', 'reversed row order rejects (target would be row 0)');
  assert.equal(classifyChainedSelect(selectSnap({
    select: {
      id: 'select:102:5:105:7',
      bodyTextId: 19,
      options: [{ labelText: '그렇다고 생각한다' }, { labelText: '아니라고 생각한다' }],
    },
  }), args), 'wrong', 'the previous think choice rejects as the next choice');
  assert.equal(classifyChainedSelect(DIALOGUE_SNAP, args), 'not-select');
  assert.equal(classifyChainedSelect(null, args), 'not-select');
  assert.equal(classifyChainedSelect({ mapId: 102, wait: 'select', select: null }, args), 'wrong', 'a select without options/body rejects');
});

// --- First-chapter minigame exit race (QA follow-up) ---

test('minigame close: stale wait=minigame snapshots are consumed, only the published exit resolves', async () => {
  // Deterministic small page stub for the REAL awaitMinigameClose helper:
  // the panel is already hidden (the race's starting point), inspector
  // snapshots replay stale wait:'minigame' twice, then the published
  // post-handoff wait:'loader'. No timers, clicks, or game completion
  // are faked — waitForTimeout is a no-op pacer and every read is a
  // canned observation dispatched by the evaluated function's source.
  const records = [];
  let snapReads = 0;
  const frameRect = { x: 0, y: 0, w: 480, h: 800, right: 480, bottom: 800 };
  const page = {
    waitForTimeout: async () => {},
    evaluate: async (fn, arg) => {
      const source = String(fn);
      if (source.includes('frame-wrap')) {
        return {
          label: arg?.label,
          url: 'http://127.0.0.1/?game=1&patchMode=strict-original',
          inspect: true,
          frame: frameRect,
          canvas: { rect: frameRect, width: 240, height: 400, hidden: false, visible: true },
          miniPanel: { hidden: true, visible: false, contained: true, rect: frameRect, inFrame: true, controls: [] },
          viewport: { w: 1280, h: 800 },
        };
      }
      if (source.includes("#inspector")) {
        snapReads += 1;
        if (snapReads > 50) throw new Error('unbounded inspector reads (busy loop guard)');
        const snap = snapReads <= 2
          ? { mapId: 17, wait: 'minigame', pendingRequest: { type: 'minigame', id: 0 } }
          : { mapId: 17, wait: 'loader', pendingRequest: null };
        return { found: true, snap };
      }
      // Panel-hidden probe: hidden from the first read (panel already hid).
      return true;
    },
  };
  const ctx = { page, record: (entry) => records.push(entry) };
  await awaitMinigameClose(ctx, 'fc-minigame0');
  assert.equal(snapReads, 3, 'both stale wait=minigame snapshots were consumed before resolving');
  assert.deepEqual(
    records.find((r) => r.minigameExit === 'fc-minigame0'),
    { minigameExit: 'fc-minigame0', wait: 'loader' },
    'exit recorded only with the published post-handoff wait, never on stale minigame state',
  );
  const teardown = records.find((r) => r.miniFrame === 'fc-minigame0' && r.phase === 'teardown');
  assert.ok(teardown, 'same teardown observation as the removed hand-rolled block');
  assert.equal(teardown.canvasVisible, true, 'room canvas visibly restored at teardown');
});

test('first-chapter case: shared minigame-close wait sits between real result confirmation and driveToIdle', () => {
  const casesSource = fs.readFileSync(new URL('../../headless/cases.mjs', import.meta.url), 'utf8');
  const winAt = casesSource.indexOf("breakWallMini0(ctx, 'fc-minigame0')");
  // The first inline result-confirm click after the real win (the earlier
  // identical click is the pre-win instructions confirm).
  const resultConfirmAt = casesSource.indexOf("await page.click('#panel-minigame >> button:text-is(\"확인\")');", winAt);
  const closeAt = casesSource.indexOf("await awaitMinigameClose(ctx, 'fc-minigame0');", resultConfirmAt);
  const idleAt = casesSource.indexOf("driveToIdle(ctx, { label: 'fc-minigame-exit'", closeAt);
  assert.ok(winAt > 0, 'real wall-break win precedes the boundary');
  assert.ok(resultConfirmAt > winAt, 'actual result confirmation click found after the win');
  assert.ok(closeAt > resultConfirmAt, 'shared awaitMinigameClose wired after the real result confirmation');
  assert.ok(idleAt > closeAt, 'driveToIdle settle follows the shared close wait');
  const between = casesSource.slice(resultConfirmAt, idleAt);
  assert.ok(!between.includes('minigame panel closes'), 'no duplicate weaker panel-only wait remains at this boundary');
  assert.ok(!between.includes('fc-minigame0-teardown'), 'no duplicate hand-rolled teardown remains (helper owns it)');
  assert.ok(!between.includes('readMiniFrame'), 'teardown reading is not duplicated outside the helper');
  const post = casesSource.slice(idleAt);
  for (const proof of [
    'settled.snap.mapId, 19',
    'eventBit(settled.snap, 74), 1',
    'eventBit(settled.snap, 104), 0',
    'inventoryTypes(settled.snap).includes(29)',
    "switch2bit(settled.snap, 'keywords', 39), 2",
    "popupIdsSeen.has('2:39')",
  ]) {
    assert.ok(post.includes(proof), `postcondition kept after driveToIdle: ${proof}`);
  }
});

// --- driveToIdle popup acquisition race + driveMini1Steam stage lag ---

test('driveToIdle popup: vanished acquire target acts on nothing and claims no action; owned target clicks once', async () => {
  const popupSnap = () => ({
    mapId: 10, funcId: 3, pc: 6, wait: 'popup', error: null, queue: [], pendingRequest: null, dialogue: null,
    popup: { type: 0, itemId: 42 },
  });
  const idleSnap = () => ({
    mapId: 10, funcId: 3, wait: null, error: null, queue: [], pendingRequest: null, dialogue: null, popup: null,
  });
  // Small simulated-observation page stub: inspector/controls/observation
  // dispatch by call sequence per scenario; driveToIdle itself is real.
  const fakePopupPage = ({ snapNow, observedNow, boxNow, controlsNow = () => ({ acquire: true, nativeEnter: true }) }) => {
    const clicks = [];
    const keys = [];
    let snapReads = 0;
    let controlReads = 0;
    let observedReads = 0;
    let boxReads = 0;
    const page = {
      // Legacy locator geometry only (boundingBox): null when detached,
      // positive rect when present. Current code never calls it; it lets
      // pre-fix drivers fail on the real missing/unusable hit instead.
      locator: () => ({
        boundingBox: async () => {
          boxReads += 1;
          if (boxReads > 20) throw new Error('unbounded acquire locator lookups (busy loop guard)');
          return boxNow(boxReads);
        },
      }),
      waitForTimeout: async (ms) => { await new Promise((resolve) => setTimeout(resolve, ms)); },
      evaluate: async (fn) => {
        const src = String(fn);
        if (src.includes('data-acquire-pending')) { observedReads += 1; return observedNow(observedReads); }
        if (src.includes('inspector')) {
          snapReads += 1;
          if (snapReads > 200) throw new Error('unbounded inspector reads (busy loop guard)');
          return { found: true, snap: snapNow(snapReads) };
        }
        if (src.includes("getElementById('status')")) return '';
        if (src.includes('acquire-layer')) { controlReads += 1; return controlsNow(controlReads); }
        return '';
      },
      mouse: { click: async (x, y) => { clicks.push([x, y]); } },
      keyboard: { press: async (key) => { keys.push(key); } },
    };
    return { page, clicks, keys, reads: () => snapReads };
  };

  // Disappearance + latch (the reported race): first controls read sees
  // acquire, observation finds no usable point (layer removed), a later
  // controls re-read reports acquire=false while the stale inspector
  // still publishes the SAME popup for another cycle. The latched
  // acquisition must never fall through to Enter; only the genuine
  // transition to idle ends it, with nothing clicked/pressed/counted.
  const gone = fakePopupPage({
    snapNow: (n) => (n <= 5 ? popupSnap() : idleSnap()),
    boxNow: () => null,
    controlsNow: (n) => ({ acquire: n === 1, nativeEnter: true }),
    observedNow: () => ({ pending: 0, point: null, ownsHit: false, hitAction: null, hitLayer: null, menuOpen: false }),
  });
  const goneResult = await driveToIdle(
    { page: gone.page, record: () => {} },
    { label: 'fake-popup-gone', intervalMs: 5 },
  );
  assert.deepEqual(gone.clicks, [], 'no click on the vanished acquire target');
  assert.deepEqual(gone.keys, [], 'no Enter pressed after acquire was seen, even when re-read controls say acquire=false');
  assert.equal(goneResult.popups, 0, 'no popup action claimed for the vanished target');
  assert.deepEqual(goneResult.popupIds, [], 'no popup id claimed without an actual action');
  assert.equal(goneResult.snap.wait, null, 'settles on the already-published done/idle state');

  // Successful ownership: a nonfinite point is rejected first (no
  // click), then one finite owned point commits exactly one genuine
  // physical click. After that click the inspector first republishes
  // the SAME popup (stale, read 6), then the deferred-advance null gap
  // (wait='popup', popup=null, read 7), then idle: no second click or
  // Enter may be sent from those stale reads; count/id claim only
  // after the published departure.
  const owned = fakePopupPage({
    snapNow: (n) => (n <= 6 ? popupSnap() : (n === 7 ? { ...popupSnap(), popup: null } : idleSnap())),
    boxNow: () => ({ x: 110, y: 230, width: 20, height: 20 }),
    observedNow: (n) => (n === 1
      ? { pending: 1, point: { x: NaN, y: 240 }, ownsHit: true, hitAction: 'acquire-ok', hitLayer: 'acquire-layer', menuOpen: false }
      : {
        pending: 1, point: { x: 120, y: 240 }, ownsHit: true, hitAction: 'acquire-ok', hitLayer: 'acquire-layer', menuOpen: false,
      }),
  });
  const ownedResult = await driveToIdle(
    { page: owned.page, record: () => {} },
    { label: 'fake-popup-owned', intervalMs: 5 },
  );
  assert.deepEqual(owned.clicks, [[120, 240]], 'exactly one genuine click at the owned observed point');
  assert.deepEqual(owned.keys, [], 'acquire popup never falls back to Enter');
  assert.equal(ownedResult.popups, 1, 'one actual popup action claimed');
  assert.deepEqual(ownedResult.popupIds, ['0:42'], 'popup id claimed only for the actual action');
});

test('driveToIdle popup: persistent identical popup without a usable target fails closed with no input', async () => {
  const popupSnap = () => ({
    mapId: 10, funcId: 3, pc: 6, wait: 'popup', error: null, queue: [], pendingRequest: null, dialogue: null,
    popup: { type: 0, itemId: 42 },
  });
  const clicks = [];
  const keys = [];
  let snapReads = 0;
  let boxReads = 0;
  const page = {
    // Legacy geometry lookup: a positive rect centered on the obstructed
    // point, so a driver ignoring hit ownership clicks it and fails
    // immediately below instead of looping on the persistent popup.
    locator: () => ({
      boundingBox: async () => {
        boxReads += 1;
        if (boxReads > 20) throw new Error('unbounded acquire locator lookups (busy loop guard)');
        return { x: 110, y: 230, width: 20, height: 20 };
      },
    }),
    waitForTimeout: async (ms) => { await new Promise((resolve) => setTimeout(resolve, ms)); },
    evaluate: async (fn) => {
      const src = String(fn);
      if (src.includes('data-acquire-pending')) {
        // Finite point, but the center hit is owned by another layer:
        // geometry alone must not authorize a click.
        return { pending: 1, point: { x: 120, y: 240 }, ownsHit: false, hitAction: null, hitLayer: 'native-menu-layer', menuOpen: true };
      }
      if (src.includes('inspector')) {
        snapReads += 1;
        if (snapReads > 600) throw new Error('unbounded inspector reads (busy loop guard)');
        return { found: true, snap: popupSnap() };
      }
      if (src.includes("getElementById('status')")) return '';
      if (src.includes('acquire-layer')) return { acquire: true, nativeEnter: true };
      return '';
    },
    mouse: {
      click: async (x, y) => {
        clicks.push([x, y]);
        throw new Error('unexpected mouse click on obstructed acquire target');
      },
    },
    keyboard: { press: async (key) => { keys.push(key); } },
  };
  await assert.rejects(
    () => driveToIdle({ page, record: () => {} }, { label: 'fake-popup-persistent', intervalMs: 5 }),
    /acquisition OK lacking a usable owned target after 2s during SAME popup/,
    'persistent identical popup without an owned target fails closed at the existing deadline',
  );
  assert.deepEqual(clicks, [], 'no blind click attempted on the unusable target');
  assert.deepEqual(keys, [], 'no Enter pressed on the acquire popup');
});

test('driveMini1Steam: nonfinal region releases only after heat and rendered discovery in the same observation', async () => {
  // Simulated observations only: region 0 reaches the heat threshold
  // two reads before "(발견)" renders (the post-paint stage lag). The
  // old heat-only release would let go at the second read; the real
  // driver must keep holding until both appear together.
  const runFake = ({ labels, throwAtRead = null }) => {
    const events = [];
    const records = [];
    let reads = 0;
    let downs = 0;
    const page = {
      locator: () => ({
        nth: () => ({
          waitFor: async () => {},
          scrollIntoViewIfNeeded: async () => {},
          boundingBox: async () => ({ x: 0, y: 0, width: 20, height: 20 }),
        }),
      }),
      mouse: {
        move: async (x, y) => { events.push(['move', x, y]); },
        down: async () => { downs += 1; events.push(['down', downs]); },
        up: async () => { events.push(['up', downs, reads]); },
      },
      waitForTimeout: async () => {},
      evaluate: async (fn) => {
        const src = String(fn);
        if (src.includes('mg-hold')) {
          reads += 1;
          if (reads > 50) throw new Error('unbounded mini reads (busy loop guard)');
          if (throwAtRead === reads) throw new Error('aria read boom');
          const label = labels[Math.min(reads - 1, labels.length - 1)];
          return Array.from({ length: 6 }, () => ({ btn: null, label }));
        }
        if (src.includes('mg-text')) return downs >= 2 ? '의문의 문자를 얻었다' : '';
        return '';
      },
    };
    return { ctx: { page, record: (entry) => records.push(entry) }, events, records, reads: () => reads };
  };

  const fake = runFake({ labels: ['1599ms', '1600ms', '1600ms', '1700ms (발견)'] });
  await driveMini1Steam(fake.ctx, 'fake-mini1', { holds: [{ index: 0, ms: 1600 }, { index: 5, ms: 1500 }] });
  const ups = fake.events.filter(([name]) => name === 'up');
  assert.equal(ups.length, 2, 'exactly one release per region');
  assert.ok(ups[0][2] >= 4, `first release only after heat+discovery observation (released at read ${ups[0][2]}, heat alone was met at read 2)`);
  assert.equal(fake.events.filter(([name]) => name === 'down').length, 2, 'real pointer held once per region');
  const holdEnd = fake.records.find((r) => r.mini1HoldEnd === 'fake-mini1:region0');
  assert.ok(String(holdEnd?.label).includes('(발견)'), 'post-release discovery check still recorded for the nonfinal region');
  assert.ok(
    fake.records.some((r) => r.mini1HoldEnd === 'fake-mini1:region5-success'),
    'final region still completes on the real success text',
  );

  // Thrown observation error mid-hold: the pointer is still released
  // exactly once, the error propagates, and no false hold-end is recorded.
  const failing = runFake({ labels: ['100ms', '100ms'], throwAtRead: 2 });
  await assert.rejects(
    () => driveMini1Steam(failing.ctx, 'fake-mini1-err', { holds: [{ index: 0, ms: 1600 }, { index: 5, ms: 1500 }] }),
    /aria read boom/,
    'observation failure propagates instead of being swallowed',
  );
  assert.deepEqual(
    failing.events.filter(([name]) => name === 'down' || name === 'up').map(([name]) => name),
    ['down', 'up'],
    'pointer released exactly once on the thrown error',
  );
  assert.equal(
    failing.records.filter((r) => r.mini1HoldEnd).length,
    0,
    'no false hold-end/success recorded after the thrown error',
  );
});

test('driveToIdle dialogue: stale dialogue reads never send a duplicate Enter after advance publishes', async () => {
  // One dialogue, two real inputs (reveal-complete, then advance). The
  // inspector keeps publishing the SAME dialogue for several reads
  // AFTER the second Enter (delayed publication lag), then idle — an
  // unsynchronized driver would send a third Enter on those stale
  // reads. Both physical pathways (down and legacy press) count as
  // sends; a third send throws immediately, and read counts are capped
  // so a regressed tight loop fails fast instead of spinning.
  const dialogueSnap = () => ({
    mapId: 9, funcId: 9, wait: 'dialogue', error: null, queue: [], pendingRequest: null,
    dialogue: { profileId: 2, textId: 101 }, popup: null,
  });
  const idleSnap = () => ({
    mapId: 9, funcId: 9, wait: null, error: null, queue: [], pendingRequest: null, dialogue: null, popup: null,
  });
  const sends = [];
  const ups = [];
  let liveReads = 0;
  let snapReads = 0;
  let secondSendAtRead = null;
  const recordSend = (kind) => {
    sends.push(kind);
    if (sends.length === 2) secondSendAtRead = snapReads;
    if (sends.length > 2) throw new Error(`duplicate Enter via ${kind} after advance while inspector still lagged`);
  };
  const page = {
    waitForTimeout: async () => {},
    evaluate: async (fn) => {
      const src = String(fn);
      if (src.includes('dialogue-live')) {
        liveReads += 1;
        if (liveReads > 120) throw new Error('unbounded dialogue-live reads (busy loop guard)');
        return liveReads === 1 ? '대사' : '대사 완성';
      }
      if (src.includes('inspector')) {
        snapReads += 1;
        if (snapReads > 120) throw new Error('unbounded inspector reads (busy loop guard)');
        const idle = secondSendAtRead !== null && snapReads >= secondSendAtRead + 6;
        return { found: true, snap: idle ? idleSnap() : dialogueSnap() };
      }
      if (src.includes("getElementById('status')")) return '';
      return '';
    },
    keyboard: {
      down: async () => { recordSend('down'); },
      up: async (key) => { ups.push(key); },
      press: async () => { recordSend('press'); },
    },
    mouse: { click: async () => { assert.fail('dialogue drain must not click'); } },
  };
  const result = await driveToIdle({ page, record: () => {} }, { label: 'fake-dialogue-stale', intervalMs: 5 });
  assert.deepEqual(sends, ['down', 'down'], 'exactly reveal+advance Enters via released down/up, no duplicate from stale reads');
  assert.deepEqual(ups, ['Enter', 'Enter'], 'every Enter released');
  assert.ok(secondSendAtRead !== null && snapReads >= secondSendAtRead + 6, 'lagged publication was actually exercised after the second Enter');
  assert.equal(result.dialogues, 2, 'dialogue input count matches real presses only');
  assert.deepEqual(result.dialogueIds, ['9:9:101'], 'dialogue id claimed only for real actions');
  assert.equal(result.snap.wait, null, 'settles idle on the published post-advance state');
});

test('ending5 chained pair: synchronized dialogue drain sends no stray Enter onto the second choice', async () => {
  // Real chooseChainedPair against a small simulated-observation page:
  // first choice (preselected row 0) -> dialogue text97 -> second
  // choice body98. The second select publishes only after several
  // lagged dialogue reads following the advancing Enter; a third send
  // via either down or legacy press throws immediately (bounded reads).
  const firstSnap = () => ({
    mapId: 102, funcId: 0, pc: 30, wait: 'select', error: null, queue: [], pendingRequest: null, dialogue: null, popup: null,
    select: {
      id: 'select:first', bodyTextId: 19, confirmed: false, confirmedIndex: null,
      options: CORRIDOR_LABELS.map((labelText) => ({ labelText })),
    },
  });
  const dialogueSnap = () => ({
    mapId: 102, funcId: 5, pc: 36, wait: 'dialogue', error: null, queue: [], pendingRequest: null,
    dialogue: { profileId: 36, textId: 97 }, popup: null, select: null,
  });
  const secondSnap = (premature) => ({
    mapId: 102, funcId: 5, pc: 37, wait: 'select', error: null, queue: [], pendingRequest: null, dialogue: null, popup: null,
    select: {
      id: 'select:second', bodyTextId: 98, confirmed: premature, confirmedIndex: premature ? 0 : null,
      options: WATCH_LABELS.map((labelText) => ({ labelText })),
    },
  });
  const answeredSnap = () => ({
    mapId: 102, funcId: 5, pc: 38, wait: 'dialogue', error: null, queue: [], pendingRequest: null,
    dialogue: { profileId: 36, textId: 105 }, popup: null, select: null,
  });
  const fakePairPage = ({ premature = false } = {}) => {
    const clicks = [];
    const sends = [];
    const ups = [];
    let snapReads = 0;
    let liveReads = 0;
    let firstConfirmed = false;
    let secondConfirmed = false;
    let secondSelected = 0;
    let secondSendAtRead = null;
    const published = () => secondSendAtRead !== null && snapReads >= secondSendAtRead + 6;
    const recordSend = (kind) => {
      sends.push(kind);
      if (sends.length === 2) secondSendAtRead = snapReads;
      if (sends.length > 2) throw new Error(`duplicate Enter via ${kind} on the chained dialogue drain`);
    };
    const rows = (labels, pressedIndex, disabled = false) => labels.map((label, i) => ({
      index: String(i), pressed: String(i === pressedIndex), aria: `선택 ${i + 1}: ${label}`, disabled,
    }));
    const layerNow = () => {
      if (!firstConfirmed) return { choiceId: 'select:first', rows: rows(CORRIDOR_LABELS, 0) };
      if (secondConfirmed || !published()) return null;
      return { choiceId: 'select:second', rows: rows(WATCH_LABELS, secondSelected, premature) };
    };
    const page = {
      waitForTimeout: async () => {},
      evaluate: async (fn) => {
        const src = String(fn);
        if (src.includes('native-choice-layer')) return layerNow();
        if (src.includes('dialogue-live')) {
          liveReads += 1;
          if (liveReads > 120) throw new Error('unbounded dialogue-live reads (busy loop guard)');
          return liveReads === 1 ? '대사' : '대사 완성';
        }
        if (src.includes('panel-choice')) return true;
        if (src.includes('inspector')) {
          snapReads += 1;
          if (snapReads > 300) throw new Error('unbounded inspector reads (busy loop guard)');
          if (!firstConfirmed) return { found: true, snap: firstSnap() };
          if (secondConfirmed) return { found: true, snap: answeredSnap() };
          return { found: true, snap: published() ? secondSnap(premature) : dialogueSnap() };
        }
        if (src.includes("getElementById('status')")) return '';
        return '';
      },
      click: async (selector) => {
        const index = selector.includes('data-index="1"') ? 1 : 0;
        clicks.push(index);
        if (!firstConfirmed) {
          assert.equal(index, 0, 'first-pair click targets the corridor row');
          firstConfirmed = true;
          return;
        }
        assert.equal(index, 1, 'second-pair clicks target the watch row');
        if (secondSelected !== 1) secondSelected = 1;
        else secondConfirmed = true;
      },
      keyboard: {
        down: async () => { recordSend('down'); },
        up: async (key) => { ups.push(key); },
        press: async () => { recordSend('press'); },
      },
    };
    return { ctx: { page, record: () => {} }, clicks, sends, ups, reads: () => snapReads, secondSendAt: () => secondSendAtRead };
  };
  const pairArgs = [
    { expectLabels: [...CORRIDOR_LABELS], pickText: CORRIDOR_PICK },
    { expectLabels: [...WATCH_LABELS], pickText: WATCH_PICK, body: 98, mapId: 102, funcId: 5, pc: 37 },
  ];

  const fake = fakePairPage();
  const { tFirst, tSecond } = await chooseChainedPair(fake.ctx, 'fake-fe5-chained', ...pairArgs);
  assert.ok(Number.isFinite(tFirst) && Number.isFinite(tSecond), 'both chained picks returned timestamps');
  assert.deepEqual(fake.sends, ['down', 'down'], 'exactly reveal+advance Enters on the intermediate dialogue, none on the second choice');
  assert.deepEqual(fake.ups, ['Enter', 'Enter'], 'every Enter released');
  assert.ok(fake.secondSendAt() !== null && fake.reads() >= fake.secondSendAt() + 6, 'lagged second-select publication was exercised');
  assert.deepEqual(fake.clicks, [0, 1, 1], 'first confirm once, second select+confirm via real row clicks only');

  const prematureFake = fakePairPage({ premature: true });
  await assert.rejects(
    () => chooseChainedPair(prematureFake.ctx, 'fake-fe5-premature', ...pairArgs),
    /prematurely confirmed/,
    'a prematurely confirmed second select is rejected at the drain, never answered',
  );
  assert.deepEqual(prematureFake.clicks, [0], 'no second-choice click attempted on the prematurely confirmed select');
});

const dryerSnap = (over = {}) => ({
  heat: [0, 0, 0, 0, 0, 0], stages: [-1, -1, -1, -1, -1, -1],
  holding: null, selected: 0, popup: -1,
  releasedAt: [null, null, null, null, null, null],
  ...over,
});
const dryerEdge = (type, pointerId, perfNow, targetCellIndex, opts = {}) => ({
  type, isTrusted: true, pointerId, pointerType: 'mouse', targetCellIndex,
  perfNow, eventTimeStamp: perfNow, dateNow: perfNow + 1000, ...opts,
});

test('dryer short hold: Node budget deducts down dispatch and waits only the remainder', async () => {
  const makeFake = (dispatchMs) => {
    let nowMs = 1000;
    const events = [];
    const waits = [];
    return {
      events,
      waits,
      now: () => nowMs,
      down: async () => { events.push('down'); nowMs += dispatchMs; },
      up: async () => { events.push('up'); },
      wait: async (ms) => { waits.push(ms); events.push(`wait:${ms}`); nowMs += ms; },
    };
  };

  // Normal dispatch: 42 ms dispatch leaves 108 ms of the 150 ms total budget.
  const normal = makeFake(42);
  const normalResult = await runShortDownUp({
    down: normal.down, up: normal.up, now: normal.now, wait: normal.wait, budgetMs: 150,
  });
  assert.deepEqual(normal.events, ['down', 'wait:108', 'up'], 'down -> single remaining-budget wait -> up');
  assert.deepEqual(normal.waits, [108], 'only the remaining nonnegative budget is waited');
  assert.equal(normalResult.dispatchElapsedMs, 42);
  assert.equal(normalResult.remainingDelayMs, 108);
  assert.equal(normalResult.waitedMs, 108);
  assert.equal(normal.now(), 1150, 'total from before down is the 150 ms budget');

  // Delayed dispatch beyond budget: release immediately, no page/timer wait.
  const delayed = makeFake(237.44);
  const delayedResult = await runShortDownUp({
    down: delayed.down, up: delayed.up, now: delayed.now, wait: delayed.wait, budgetMs: 150,
  });
  assert.deepEqual(delayed.events, ['down', 'up']);
  assert.deepEqual(delayed.waits, [], 'no timer/wait when dispatch consumed the budget');
  assert.equal(delayedResult.dispatchElapsedMs, 237.44);
  assert.equal(delayedResult.remainingDelayMs, 0);
  assert.equal(delayedResult.waitedMs, 0);

  // Chromium trace delay 413.7 ms also releases immediately at 0 remaining.
  const over = makeFake(413.7);
  const overResult = await runShortDownUp({
    down: over.down, up: over.up, now: over.now, wait: over.wait, budgetMs: 150,
  });
  assert.deepEqual(over.events, ['down', 'up']);
  assert.equal(overResult.dispatchElapsedMs, 413.7);
  assert.equal(overResult.remainingDelayMs, 0);
  assert.equal(overResult.waitedMs, 0);

  // Wait failure after a successful down still releases exactly once.
  let upCalls = 0;
  let clock = 1000;
  await assert.rejects(
    () => runShortDownUp({
      down: async () => { clock += 20; },
      up: async () => { upCalls += 1; },
      wait: async () => { throw new Error('timer failure'); },
      now: () => clock,
      budgetMs: 150,
    }),
    /timer failure/,
  );
  assert.equal(upCalls, 1, 'up runs in finally after successful down');
  // A failed down never sends an up.
  upCalls = 0;
  await assert.rejects(
    () => runShortDownUp({
      down: async () => { throw new Error('down failure'); },
      up: async () => { upCalls += 1; },
      wait: async () => { assert.fail('no wait after failed down'); },
      now: () => 1000,
    }),
    /down failure/,
  );
  assert.equal(upCalls, 0, 'no release when down itself failed');
});

test('dryer hold release: accepts matched trusted short hold and long auto-ended stage 2', () => {
  const shortRelease = dryerSnap({ selected: 1, releasedAt: [null, 1180, null, null, null, null] });
  const short = assessDryerHoldRelease({
    kind: 'short', index: 1, pointerType: 'mouse',
    edges: [dryerEdge('pointerdown', 1, 1000, 1), dryerEdge('pointerup', 1, 1180, 1)],
    pressed: dryerSnap({ selected: 1, holding: { index: 1, startMs: 900 } }),
    afterWait: shortRelease,
    afterSettle: shortRelease,
    settleElapsedMs: 500,
  });
  assert.equal(short.ok, true, short.errors.join('; '));
  assert.equal(short.durationMs, 180);
  assert.equal(short.matchedPointer, true);

  // Auto-ended success rebuilds the view (cell removed), so the physical lift
  // may target a non-cell node while still matching pointerId 2.
  const success = dryerSnap({ selected: 5, popup: 2, stages: [2, 2, 2, -1, -1, 2] });
  const longAuto = assessDryerHoldRelease({
    kind: 'long', index: 5, pointerType: 'mouse',
    edges: [dryerEdge('pointerdown', 2, 1000, 5), dryerEdge('pointerup', 2, 2600, -1)],
    pressed: dryerSnap({ selected: 5, holding: { index: 5, startMs: 900 } }),
    whileHeld: dryerSnap({ selected: 5, popup: 2, stages: [2, 2, 2, -1, -1, 2], heat: [1550, 1550, 1550, 0, 0, 1550] }),
    afterWait: success,
    afterSettle: success,
  });
  assert.equal(longAuto.ok, true, longAuto.errors.join('; '));
  assert.equal(longAuto.durationMs, 1600);
  assert.equal(longAuto.autoEndedSuccess, true);
});

test('dryer hold release: rejects a lost pointerup even when the first post-release heat sample is zero', () => {
  const down = dryerEdge('pointerdown', 1, 1000, 0);
  const pressed = dryerSnap({ holding: { index: 0, startMs: 1000 } });
  const firstSample = dryerSnap({ holding: { index: 0, startMs: 1000 }, heat: [0, 0, 0, 0, 0, 0] });
  assert.equal(firstSample.heat[0], 0, 'first post-release sample still reads zero heat');
  const lostUp = assessDryerHoldRelease({
    kind: 'short', index: 0, pointerType: 'mouse',
    edges: [down],
    pressed,
    afterWait: firstSample,
    afterSettle: dryerSnap({ holding: { index: 0, startMs: 1000 }, heat: [404, 0, 0, 0, 0, 0] }),
    settleElapsedMs: 520,
  });
  assert.equal(lostUp.ok, false);
  assert.ok(lostUp.errors.some((e) => e.includes('lost pointerup')));
  assert.ok(lostUp.errors.some((e) => e.includes('input still held after release wait')));
  assert.ok(lostUp.errors.some((e) => e.includes('input still held after settling window')));
  assert.ok(lostUp.errors.some((e) => e.includes('short hold heat after settling')));
  // Even with zero heat in both samples, a missing release is still rejected.
  const zeroHeatNoUp = assessDryerHoldRelease({
    kind: 'short', index: 0, pointerType: 'mouse',
    edges: [down],
    pressed,
    afterWait: dryerSnap({ holding: { index: 0, startMs: 1000 } }),
    afterSettle: dryerSnap({ releasedAt: [1000, null, null, null, null, null] }),
    settleElapsedMs: 520,
  });
  assert.equal(zeroHeatNoUp.ok, false);
  assert.ok(zeroHeatNoUp.errors.some((e) => e.includes('lost pointerup')));
});

test('dryer hold release: rejects bad duration, pointer mismatch, cancel, missing pressed/stage 2 and held input', () => {
  const down = dryerEdge('pointerdown', 1, 1000, 0);
  const up = dryerEdge('pointerup', 1, 1180, 0);
  const released = dryerSnap({ releasedAt: [1180, null, null, null, null, null] });
  const base = (over = {}) => ({
    kind: 'short', index: 0, pointerType: 'mouse',
    edges: [down, up],
    pressed: dryerSnap({ holding: { index: 0, startMs: 900 } }),
    afterWait: released,
    afterSettle: released,
    settleElapsedMs: 500,
    ...over,
  });
  const tooLong = assessDryerHoldRelease(base({ edges: [down, dryerEdge('pointerup', 1, 1400, 0)] }));
  assert.equal(tooLong.ok, false);
  assert.ok(tooLong.errors.some((e) => e.includes('not < 400ms')));
  const mismatch = assessDryerHoldRelease(base({ edges: [down, dryerEdge('pointerup', 2, 1180, 0)] }));
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.errors.some((e) => e.includes('did not match pointerdown')));
  const cancelled = assessDryerHoldRelease(base({ edges: [down, up, dryerEdge('pointercancel', 1, 1180, 0)] }));
  assert.equal(cancelled.ok, false);
  assert.ok(cancelled.errors.some((e) => e.includes('unexpected pointercancel')));
  const noPress = assessDryerHoldRelease(base({ pressed: null }));
  assert.equal(noPress.ok, false);
  assert.ok(noPress.errors.some((e) => e.includes('missing observed post-handler pressed state')));
  const stillHeld = assessDryerHoldRelease(base({
    afterSettle: dryerSnap({ holding: { index: 0, startMs: 900 }, heat: [90, 0, 0, 0, 0, 0] }),
  }));
  assert.equal(stillHeld.ok, false);
  assert.ok(stillHeld.errors.some((e) => e.includes('input still held after settling window')));

  const noStage = assessDryerHoldRelease({
    kind: 'long', index: 0, pointerType: 'mouse',
    edges: [dryerEdge('pointerdown', 3, 1000, 0), dryerEdge('pointerup', 3, 2600, 0)],
    pressed: dryerSnap({ holding: { index: 0, startMs: 900 } }),
    whileHeld: dryerSnap({ heat: [1550, 0, 0, 0, 0, 0], holding: { index: 0, startMs: 900 } }),
    afterWait: dryerSnap({ releasedAt: [2600, null, null, null, null, null] }),
    afterSettle: dryerSnap({ releasedAt: [2600, null, null, null, null, null] }),
  });
  assert.equal(noStage.ok, false);
  assert.ok(noStage.errors.some((e) => e.includes('stage 2 not published')));
});
