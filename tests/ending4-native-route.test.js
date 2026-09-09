/** Focused ending4 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending4-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 86-step ending4 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding4` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 86 frozen steps n=156..241; the seven blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer; transfers reference known rows, edges
 *   are native DOWN, no minigame/timer/clear actions in the second cycle.
 * - exact title `엔딩4 [호기심의 최후]`: recorded + deduped; ending1/2/3
 *   text, wrong titles, `엔딩40`, and plain `엔딩4` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[18,0,0]` transition (mask 16 new,
 *   mask 2 retained, mask 4 absent) through the unchanged maintained
 *   `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map102: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 102 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending4 callback body executes
 *   against stubbed route functions (same ctx, exact `.run` identity passed
 *   through, one invocation, result/endingEvidence preserved); metadata
 *   pins layer/tags/budget and quick-tier exclusion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BELIEVE_CHOICE_LABELS,
  BELIEVE_CHOICE_PICK,
  CORRIDOR_CHOICE_LABELS,
  CORRIDOR_CHOICE_PICK,
  CULPRIT_CHOICE_LABELS,
  CULPRIT_CHOICE_PICK,
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ENDING4_CHAIN_TIMEOUT_MS,
  ENDING4_CHOICE_SITES,
  ENDING4_FINAL_NATIVE_STATE,
  ENDING4_HANDOFF_META,
  ENDING4_PROFILE_ENDINGS,
  ENDING4_PROFILE_OPTIONS,
  ENDING4_TERMINAL_EVENTS,
  ENDING4_TERMINAL_MAP,
  ENDING4_TERMINAL_QUEST,
  ENDING4_TEXT,
  ENDING4_TITLE_MAIN_CONTROLS,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  PILLAR_CHOICE_LABELS,
  PILLAR_CHOICE_PICK,
  RETIRED_OFFER_CANARY,
  WAIT_MOVE_LABELS,
  WAIT_MOVE_PICK,
  awaitEnding4TitleDestination,
  buildEnding4Evidence,
  ending4ChoiceSite,
  ending4DestinationReadback,
  isEnding4ChoiceBody,
  isEnding4CompletionRetained,
  isEnding4OptionsPreserved,
  isEnding4ProfileEnvelope,
  isEnding4ReceiptCurrent,
  isEnding4TerminalInventory,
  isEnding4TerminalReady,
  isEnding4TitleDestination,
  latestEnding4CompletionReceipt,
  noteEnding4Sighting,
  readEnding4CompletionSeam,
  runFreshEnding4,
} from './headless/fresh-ending4-route.mjs';
import { ENDING4_ROUTE } from './headless/fresh-ending4-data.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending4DestinationReadback from the same receipt text the evidence-policy
// test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 102, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\\n${TITLE_STATUS}\\ntitle`;
const SITE_READBACK = ending4DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING4_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', import.meta.url), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractRegistryRunBody(source, caseId) {
  const idAt = source.indexOf(`id: '${caseId}'`);
  assert.ok(idAt >= 0, `${caseId} registered in cases.mjs`);
  const runMark = 'run: async (ctx) => {';
  const runAt = source.indexOf(runMark, idAt);
  assert.ok(runAt >= 0, `${caseId} run callback present`);
  let depth = 0;
  let i = source.indexOf('{', runAt);
  const start = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `${caseId} run body balanced`);
  return source.slice(start + 1, i);
}

function liveIdentity(overrides = {}) {
  return {
    family: 'gameover',
    revision: 4,
    generation: 5,
    sessionToken: 11,
    request: 6,
    occurrence: 1,
    paintSerial: 2,
    kind: 3,
    wait: 'gameover',
    mapId: ENDING4_TERMINAL_MAP,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 3,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: ENDING4_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: ENDING4_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding4(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding4(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding4(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding4(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding4(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  const ctx = {
    page: {
      evaluate: async () => ({ present: true, value: fullProfile([0, 0, 0]) }),
    },
    record() {},
  };
  let calls = 0;
  const prefix = async (c) => {
    calls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [105, 106, 0] };
  };
  await assert.rejects(
    () => runFreshEnding4(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 86 frozen steps n=156..241 with paired choice answers', () => {
  assert.equal(ENDING4_ROUTE.length, 86, 'second-cycle action count');
  assert.deepEqual(ENDING4_ROUTE.map((s) => s.n), Array.from({ length: 86 }, (_, k) => 156 + k));
  assert.ok(Object.isFrozen(ENDING4_ROUTE), 'route frozen');
  assert.equal(ENDING4_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING4_HANDOFF_META.steps, 241);
  // Seven choice sites with exact bodies/labels/picks.
  assert.equal(ENDING4_CHOICE_SITES.length, 7);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending4 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '그렇다고 생각한다');
  assert.deepEqual([...CORRIDOR_CHOICE_LABELS], ['통로 쪽을 살폈다', '자리를 지켰다']);
  assert.equal(CORRIDOR_CHOICE_PICK, '통로 쪽을 살폈다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [159, 'dream', 0, 21, 23, 64, 1],
    [185, 'method', 101, 0, 55, 22, 0],
    [193, 'wait', 4, 23, 28, 57, 0],
    [209, 'pillar', 10, 3, 22, 19, 0],
    [236, 'culprit', 9, 16, 20, 28, 0],
    [240, 'believe', 102, 0, 30, 19, 0],
    [241, 'corridor', 102, 5, 37, 98, 0],
  ];
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending4ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], {
      dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
      pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK,
      believe: BELIEVE_CHOICE_PICK, corridor: CORRIDOR_CHOICE_PICK,
    }[key]);
    assert.equal(isEnding4ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending4ChoiceSite(160), null, 'non-answer step has no site');
  assert.equal(ending4ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding4ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding4ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer.
  const byN = new Map(ENDING4_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING4_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      assert.deepEqual([...answer.select.labels], [...step.select.labels], `step ${step.n} paired labels`);
      assert.equal(answer.select.body, step.select.body, `step ${step.n} paired body`);
      const site = ending4ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
  }
  // Standalone transfers reference known rows; edges are native DOWN;
  // the second cycle replays no minigame/timer/clear actions.
  for (const step of ENDING4_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.action?.mini, undefined, `step ${step.n} no minigame replay`);
    assert.equal(step.action?.clear, undefined, `step ${step.n} no use clear`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  assert.deepEqual({ ...ENDING4_TERMINAL_EVENTS }, { 71: 0, 72: 0, 73: 0, 74: 0, 123: 0, 156: 0 });
  assert.deepEqual({ ...ENDING4_TERMINAL_QUEST }, { 13: 1, 14: 0, 15: 1, 16: 0 });
  assert.equal(ENDING4_TERMINAL_MAP, 102);
  assert.equal(isEnding4TerminalInventory([]), true, 'empty terminal inventory');
  assert.equal(isEnding4TerminalInventory([12]), false, 'leftover item fails');
  assert.equal(isEnding4TerminalInventory(null), false, 'missing inventory fails');
});

test('exact title recorded + deduped; wrong titles and 엔딩40 reject', () => {
  const seen = [];
  assert.equal(ENDING4_TEXT, '엔딩4 [호기심의 최후]');
  const key = noteEnding4Sighting(seen, 'prefix }엔딩4 [호기심의 최후]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding4Sighting(seen, 'prefix }엔딩4 [호기심의 최후]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending4 title', '엔딩4 [다른 제목]'],
    ['ending40', '엔딩40 [호기심의 최후]'],
    ['plain substring', '엔딩4 호기심의 최후'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding4Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending4-auto-newcycle', t: 1 },
    ...ENDING4_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending4-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending4-terminal-gameover3-ending4', t: 9 },
    { step: 'fresh-ending4-title-destination', t: 10 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING4_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING4_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING4_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [18, 0, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding4Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 4);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending4');
  assert.deepEqual(entry.store, { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 16 });
  assert.equal(entry.newgame.trace.length, 10, 'auto + seven choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((18 & 16), 16, 'ending-4 mask 16 newly set');
  assert.equal((18 & 2), 2, 'ending-1 mask 2 retained');
  assert.equal((18 & 4), 0, 'ending-2 mask 4 absent');
  // Wrong bit: ending-3 bank instead of ending-4.
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ afterEndings: [10, 0, 0] })), /bank after is \[18,0,0\]/);
  // Preloaded ending-4 bit.
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ beforeEndings: [18, 0, 0] })), /bank before is \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending4 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding4Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding4Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
});

test('evidence policy: [2,0,0] -> [18,0,0] proves ending 4 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending4-auto-newcycle',
    ...ENDING4_CHOICE_SITES.map((site) => `fresh-ending4-choice-${site.key}`),
    'fresh-ending4-terminal-gameover3-ending4',
    'fresh-ending4-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 102, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding4Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 1, 2, 3, 4, 5, 7, 10, 9, 11, 8, 12, 13, 101, 102], endings: [4], features: ['second-cycle', 'ending4'] },
    mapsSeen: [105, 106, 0, 101, 102],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [18, 0, 0]));
  assert.deepEqual(proven.proven, [4], 'intermediate [2,0,0] -> [18,0,0] proves ending 4');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([18, 0, 0], [18, 0, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding4ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding4TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding4ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding4ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding4ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding4ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding4ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding4ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding4ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding4ReceiptCurrent(paintReceipt(live, { mapId: 107 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding4TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding4TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding4TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding4TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map107Live = liveIdentity({ mapId: 107 });
  const map107Receipt = paintReceipt(map107Live, { mapId: 107 });
  assert.equal(
    isEnding4TerminalReady(terminalUi(map107Live, map107Receipt, { mapId: 107 })),
    false,
    'ending3 map never passes the ending4 consumer',
  );
  assert.equal(isEnding4TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING4_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding4TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding4TitleDestination({ status: null, controls: [...ENDING4_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding4TitleDestination({ status: '게임 오버', controls: [...ENDING4_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding4TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING4_PROFILE_OPTIONS, 5);
  assert.equal(ENDING4_PROFILE_ENDINGS, 3);
  assert.equal(isEnding4ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding4ProfileEnvelope(fullProfile([18, 0, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [18, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [18, 0, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding4ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding4OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding4OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding4OptionsPreserved(before, after), false, name);
  }
});

/** Completion-seam fixture: title DOM + inspector pres shaped like the real seam. */
function fixtureCompletionPage({ status, controls, receipts, identity }) {
  const receiptsText = receipts === undefined ? null : JSON.stringify(receipts, null, 1);
  const identityText = identity === undefined ? null : JSON.stringify(identity);
  const firstPreText = receiptsText ?? JSON.stringify({ note: 'no receipts' });
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'status') return status === null ? null : { textContent: status };
      if (id === 'inspector') {
        return {
          innerText: firstPreText,
          querySelector: (sel) => {
            const s = String(sel);
            if (s === 'pre') return { innerText: firstPreText, textContent: firstPreText };
            if (s.includes('data-terminal-receipts')) {
              return receiptsText === null ? null : { textContent: receiptsText };
            }
            if (s.includes('data-terminal-identity')) {
              return identityText === null ? null : { textContent: identityText };
            }
            return null;
          },
        };
      }
      return null;
    },
    querySelector: (sel) => {
      if (String(sel).includes('data-native-title-menu')) {
        if (controls === null) return null;
        return {
          querySelectorAll: () => controls.map((id) => ({ getAttribute: () => id })),
        };
      }
      return null;
    },
  };
  return {
    evaluate: async (fn, ...args) => {
      const prevDocument = globalThis.document;
      globalThis.document = fakeDocument;
      try {
        return fn(...args);
      } finally {
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
      }
    },
    waitForTimeout: async () => {},
  };
}

/** Title seam whose exposed window ends at the given latest receipt. */
function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING4_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify(receipts.slice(-10), null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [...receipts],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

/** Monotonic phase-9 final derived from an anchor (same immutable owner). */
function phase9Final(anchor, bumps = 10, clockDeltaMs = 5000) {
  return {
    ...anchor,
    nativeState: ENDING4_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 102 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-102 owner.
  const controller = createNativeGameOver({ kind: 3 });
  const draws = [];
  let steps = 0;
  for (;;) {
    const res = controller.step();
    steps += 1;
    if (res.drew) draws.push(res.display);
    if (res.completed) break;
    assert.ok(steps < 500, 'real controller reaches natural completion');
  }
  assert.equal(steps, 156, 'actual total native steps');
  assert.equal(draws.length, 151, 'actual component drawing results');
  const owner = { sessionToken: 11, request: 6, occurrence: 1 };
  let clock = PAINTED_AT;
  const history = draws.map((d, i) => ({
    family: 'gameover',
    kind: 3,
    nativeState: d.nativeState,
    revision: d.revision,
    generation: d.generation,
    sessionToken: owner.sessionToken,
    request: owner.request,
    occurrence: owner.occurrence,
    paintSerial: i + 1,
    mapId: ENDING4_TERMINAL_MAP,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    paintedAt: (clock += 16),
  }));
  const first = history[0];
  assert.deepEqual(
    [first.nativeState, first.revision, first.generation, first.paintSerial],
    [0, 1, 1, 1],
    'first actual receipt: state0/revision1/generation1/serial1',
  );
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding4CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding4CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING4_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-107 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 107 };
  assert.equal(isEnding4CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding4CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
    false,
    'lingering live owner',
  );
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const inspectorFull = `${JSON.stringify([receipt], null, 1)}\n${TITLE_STATUS}\ntitle`;
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING4_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending4DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 102') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending4DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending4DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending4DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
    /retained GO3 site/,
    'inspector without the retained site cannot supply the final readback',
  );
});

test('async consumer: title destination resolves on the seam; never-completing GO rejects', async () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const retained = { ...receipt };
  const latest = phase9Final(receipt);
  const records = [];
  const page = fixtureCompletionPage({
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING4_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding4TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING4_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding4CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding4TitleDestination(seam), true);
  assert.equal(isEnding4CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding4CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending4DestinationReadback(seam).includes('"mapId": 102'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding4TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending4 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending4-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding4', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding4 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 102], endingEvidence: [{ ending: 4 }], marker: 'e4-route' };
  };
  const out = await run(ctx, runFreshEnding4, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [4], 'only ending 4 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 102]);
  assert.deepEqual(out.endingEvidence, [{ ending: 4 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending4-native'), 'case recorded');
});

test('registry metadata: ending4 chain case declared outside quick with its budget', () => {
  const ending4 = cases.find((c) => c.id === 'fresh-chain-ending4-native');
  assert.ok(ending4, 'ending4 case registered');
  assert.equal(ending4.layer, 'browser-live');
  assert.deepEqual([...ending4.tags].sort(), ['chain', 'ending', 'ending4', 'extended', 'second-cycle'].sort());
  assert.equal(ending4.timeoutMs, 2_400_000);
  assert.equal(ending4.timeoutMs, ENDING4_CHAIN_TIMEOUT_MS);
  const haystack = `${ending4.id} ${ending4.title} ${(ending4.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
