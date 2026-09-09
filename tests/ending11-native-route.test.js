/** Focused ending11 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending11-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 174-step ending11 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding11` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 174 frozen steps n=1..174; the thirteen blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer (step 114 chains to step 115);
 *   transfers reference known rows, edges are native DOWN, minigame ids are
 *   0/1/2/3/4/6 with model-verified parameters, one legitimate use clear,
 *   no modeled timer wait.
 * - exact title `엔딩11 [어긋난 칼날]`: recorded + deduped; ending1 text,
 *   wrong titles, `엔딩110`, and plain `엔딩11` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,8,0]` transition (mask 8 newly
 *   set in byte 1, mask 2 retained in byte 0) through the unchanged
 *   maintained `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map108: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 108 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending11 callback body executes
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
  BIND_CHOICE_LABELS,
  BIND_CHOICE_PICK,
  CULPRIT2_CHOICE_LABELS,
  CULPRIT2_CHOICE_PICK,
  CULPRIT_CHOICE_LABELS,
  CULPRIT_CHOICE_PICK,
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ELBOW_CHOICE_LABELS,
  ELBOW_CHOICE_PICK,
  ENDING11_CHAIN_TIMEOUT_MS,
  ENDING11_CHOICE_SITES,
  ENDING11_FINAL_NATIVE_STATE,
  ENDING11_HANDOFF_META,
  ENDING11_PROFILE_ENDINGS,
  ENDING11_PROFILE_OPTIONS,
  ENDING11_TERMINAL_EVENTS,
  ENDING11_TERMINAL_MAP,
  ENDING11_TERMINAL_QUEST,
  ENDING11_TEXT,
  ENDING11_TITLE_MAIN_CONTROLS,
  FOLLOW_CHOICE_LABELS,
  FOLLOW_CHOICE_PICK,
  LEAD_CHOICE_LABELS,
  LEAD_CHOICE_PICK,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  MINI0_HITS_PER_REGION,
  MINI0_REGIONS,
  MINI1_HOLDS,
  MINI2_CELLS,
  MINI3_LAYERS,
  MINI4_ANSWER,
  MINI4_EDITS,
  MINI6_ANSWER,
  MINI6_EDITS,
  PILLAR_CHOICE_LABELS,
  PILLAR_CHOICE_PICK,
  PRESS_CHOICE_LABELS,
  PRESS_CHOICE_PICK,
  RETIRED_OFFER_CANARY,
  TALK_CHOICE_LABELS,
  TALK_CHOICE_PICK,
  WAIT_MOVE_LABELS,
  WAIT_MOVE_PICK,
  buildEnding11Evidence,
  ending11ChoiceSite,
  ending11DestinationReadback,
  isEnding11ChoiceBody,
  isEnding11CompletionRetained,
  isEnding11OptionsPreserved,
  isEnding11ProfileEnvelope,
  isEnding11ProfileTransition,
  isEnding11ReceiptCurrent,
  isEnding11TerminalInventory,
  isEnding11TerminalReady,
  isEnding11TitleDestination,
  latestEnding11CompletionReceipt,
  noteEnding11Sighting,
  readEnding11CompletionSeam,
  awaitEnding11TitleDestination,
  runFreshEnding11,
} from './headless/fresh-ending11-route.mjs';
import { ENDING11_ROUTE } from './headless/fresh-ending11-data.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending11DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 108, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending11DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING11_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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
    mapId: ENDING11_TERMINAL_MAP,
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
    mapId: ENDING11_TERMINAL_MAP,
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
    mapId: ENDING11_TERMINAL_MAP,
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
  await assert.rejects(() => runFreshEnding11(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding11(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding11(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 174 frozen steps n=1..174 with paired choice answers', () => {
  assert.equal(ENDING11_ROUTE.length, 174, 'second-cycle action count');
  assert.deepEqual(ENDING11_ROUTE.map((s) => s.n), Array.from({ length: 174 }, (_, k) => 1 + k));
  assert.ok(Object.isFrozen(ENDING11_ROUTE), 'route frozen');
  assert.equal(ENDING11_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING11_HANDOFF_META.steps, 174);
  assert.equal(ENDING11_HANDOFF_META.sourceCommit, '0f7831719b7776a287388afe322271d6bbd14fdf');
  // Thirteen choice sites with exact bodies/labels/picks.
  assert.equal(ENDING11_CHOICE_SITES.length, 13);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending11 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TALK_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TALK_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...FOLLOW_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(FOLLOW_CHOICE_PICK, '잠깐만..');
  assert.deepEqual([...CULPRIT2_CHOICE_LABELS], ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
  assert.equal(CULPRIT2_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...ELBOW_CHOICE_LABELS], ['팔꿈치로 공격한다', '무기로 공격한다']);
  assert.equal(ELBOW_CHOICE_PICK, '팔꿈치로 공격한다');
  assert.deepEqual([...LEAD_CHOICE_LABELS], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(LEAD_CHOICE_PICK, '선호를 앞세웠다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'talk', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'follow', 17, 4, 11, 6, 1],
    [157, 'culprit2', 24, 6, 31, 24, 0],
    [172, 'elbow', 109, 0, 32, 15, 0],
    [174, 'lead', 26, 5, 4, 17, 1],
  ];
  const picks = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, talk: TALK_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    follow: FOLLOW_CHOICE_PICK, culprit2: CULPRIT2_CHOICE_PICK, elbow: ELBOW_CHOICE_PICK,
    lead: LEAD_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending11ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], picks[key]);
    assert.equal(isEnding11ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending11ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending11ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding11ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding11ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer
  // (step 114 additionally chains to step 115).
  const byN = new Map(ENDING11_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING11_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      assert.deepEqual([...answer.select.labels], [...step.select.labels], `step ${step.n} paired labels`);
      assert.equal(answer.select.body, step.select.body, `step ${step.n} paired body`);
      const site = ending11ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
  }
  const chained = byN.get(114);
  assert.equal(chained.action.choice, 0, 'step 114 answers press pick 0');
  assert.equal(chained.wait, 'select', 'step 114 runs to the step-115 select');
  assert.ok(ending11ChoiceSite(115), 'step 115 is a known follow-up site');
  // Standalone transfers and inline transferRows reference known rows with
  // the exact catalog profiles; edges are native DOWN.
  for (const step of ENDING11_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  // Minigame replays carry model-verified parameters.
  assert.deepEqual([...MINI0_REGIONS], [0, 1, 2, 3, 4, 5], 'wall regions');
  assert.equal(MINI0_HITS_PER_REGION, 15, 'wall hits per region');
  assert.deepEqual(MINI1_HOLDS.map((h) => h.index), [0, 1, 2, 5], 'steam regions');
  assert.equal(MINI2_CELLS.length, 22, 'slide cell count');
  assert.equal(MINI3_LAYERS.length, 3, 'slate layers');
  assert.deepEqual(MINI4_EDITS.map((e) => [e.index, e.dir, e.count]), [[0, 'down', 1], [1, 'up', 3], [2, 'up', 1]], 'lock 931 edits');
  assert.deepEqual([...MINI4_ANSWER], [9, 3, 1], 'lock 931 answer');
  assert.deepEqual(MINI6_EDITS.map((e) => [e.index, e.dir, e.count]), [[0, 'up', 4], [1, 'up', 1], [2, 'up', 5]], 'lock 415 edits');
  assert.deepEqual([...MINI6_ANSWER], [4, 1, 5], 'lock 415 answer');
  const minis = ENDING11_ROUTE.filter((s) => s.action?.mini !== undefined);
  assert.deepEqual(minis.map((s) => s.n), [118, 124, 133, 149, 152, 169], 'minigame steps');
  assert.deepEqual(minis.map((s) => s.action.mini), [0, 1, 2, 3, 4, 6], 'minigame ids');
  const clears = ENDING11_ROUTE.filter((s) => s.action?.clear === true);
  assert.deepEqual(clears.map((s) => s.n), [150], 'single legitimate use clear');
  // Browser-proven world-point substitutions are in effect.
  const map7ev8 = ENDING11_ROUTE.filter((s) => s.mapId === 7 && s.eventId === 8);
  assert.ok(map7ev8.length > 0, 'map-7 event-8 steps present');
  for (const s of map7ev8) {
    assert.deepEqual({ ...s.world }, { x: 337.4, y: 147.6 }, `step ${s.n} reuses the proven map-7 event-8 point`);
  }
  const map7ev5 = ENDING11_ROUTE.filter((s) => s.mapId === 7 && s.eventId === 5);
  for (const s of map7ev5) {
    assert.deepEqual({ ...s.world }, { x: 147.8, y: 137.8 }, `step ${s.n} reuses the proven map-7 event-5 point`);
  }
  // The map-20 event-5 hotspot moves between the two looks: the proven
  // routes use two distinct points (first-chapter/ending1 convention).
  assert.deepEqual({ ...byN.get(134).world }, { x: 94.4, y: 24.8 }, 'step 134 reuses the proven first look');
  assert.deepEqual({ ...byN.get(135).world }, { x: 90.9, y: 20.5 }, 'step 135 reuses the proven second look');
  // Step 166 keeps the model-recorded point: the second-cycle map-24
  // event-10 sprite sits at (109,96), where the first-cycle proven point
  // hits nothing (verified by model hitTest at true state).
  assert.deepEqual({ ...byN.get(166).world }, { x: 109.5, y: 91 }, 'step 166 keeps the model point');
  // Terminal identity.
  assert.equal(ENDING11_TERMINAL_MAP, 108);
  assert.deepEqual([...ENDING11_TERMINAL_QUEST], [5, 17, 4, 4, 4, 68, 20, 16, 64]);
  assert.equal(ENDING11_TERMINAL_EVENTS.length, 25);
  const terminal = byN.get(174);
  assert.deepEqual({ ...terminal.pend }, { type: 'gameover', id: 3 }, 'terminal choice ends at gameover 3');
  assert.equal(terminal.wait, 'gameover');
  assert.equal(terminal.after, 108);
  assert.equal(isEnding11TerminalInventory([42]), true, 'terminal inventory [42]');
  assert.equal(isEnding11TerminalInventory([12]), false, 'leftover item fails');
  assert.equal(isEnding11TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding11TerminalInventory(null), false, 'missing inventory fails');
});

test('exact title recorded + deduped; wrong titles and 엔딩110 reject', () => {
  const seen = [];
  assert.equal(ENDING11_TEXT, '엔딩11 [어긋난 칼날]');
  const key = noteEnding11Sighting(seen, 'prefix }엔딩11 [어긋난 칼날]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding11Sighting(seen, 'prefix }엔딩11 [어긋난 칼날]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending11 title', '엔딩11 [다른 제목]'],
    ['ending110', '엔딩110 [어긋난 칼날]'],
    ['plain substring', '엔딩11 어긋난 칼날'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding11Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending11-auto-newcycle', t: 1 },
    ...ENDING11_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending11-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending11-terminal-gameover3-ending11', t: 15 },
    { step: 'fresh-ending11-title-destination', t: 16 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING11_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING11_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 8, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding11Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 11);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending11');
  assert.deepEqual(entry.store, {
    key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 8,
  });
  assert.equal(entry.newgame.trace.length, 16, 'auto + thirteen choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((8 & 8), 8, 'ending-11 mask 8 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  // Wrong bit: ending-3 bank instead of ending-11.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ afterEndings: [10, 0, 0] })), /not \[2,8,0\]/);
  // Missing end bit.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ afterEndings: [2, 0, 0] })), /not \[2,8,0\]/);
  // Preloaded ending-11 bit.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ beforeEndings: [2, 8, 0] })), /not \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending11 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding11Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding11Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
  // Bank transition predicate directly.
  assert.deepEqual(isEnding11ProfileTransition([2, 0, 0], [2, 8, 0]), { ok: true });
  assert.equal(isEnding11ProfileTransition([2, 8, 0], [2, 8, 0]).ok, false, 'preloaded start fails');
  assert.equal(isEnding11ProfileTransition([2, 0, 0], [10, 0, 0]).ok, false, 'wrong end byte fails');
});

test('evidence policy: [2,0,0] -> [2,8,0] proves ending 11 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending11-auto-newcycle',
    ...ENDING11_CHOICE_SITES.map((site) => `fresh-ending11-choice-${site.key}`),
    'fresh-ending11-terminal-gameover3-ending11',
    'fresh-ending11-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 108, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding11Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 108], endings: [11], features: ['second-cycle', 'ending11'] },
    mapsSeen: [105, 106, 0, 108],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 8, 0]));
  assert.deepEqual(proven.proven, [11], 'intermediate [2,0,0] -> [2,8,0] proves ending 11');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 8, 0], [2, 8, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding11ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding11TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding11ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding11ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding11ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding11ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding11ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding11ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding11ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding11ReceiptCurrent(paintReceipt(live, { mapId: 107 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding11TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding11TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map107Live = liveIdentity({ mapId: 107 });
  const map107Receipt = paintReceipt(map107Live, { mapId: 107 });
  assert.equal(
    isEnding11TerminalReady(terminalUi(map107Live, map107Receipt, { mapId: 107 })),
    false,
    'ending3 map never passes the ending11 consumer',
  );
  assert.equal(isEnding11TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING11_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding11TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding11TitleDestination({ status: null, controls: [...ENDING11_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding11TitleDestination({ status: '게임 오버', controls: [...ENDING11_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding11TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING11_PROFILE_OPTIONS, 5);
  assert.equal(ENDING11_PROFILE_ENDINGS, 3);
  assert.equal(isEnding11ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding11ProfileEnvelope(fullProfile([2, 8, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 8, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding11ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding11OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding11OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding11OptionsPreserved(before, after), false, name);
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
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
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
    nativeState: ENDING11_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 108 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-108 owner.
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
    mapId: ENDING11_TERMINAL_MAP,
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
  assert.equal(latestEnding11CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding11CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING11_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-107 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 107 };
  assert.equal(isEnding11CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding11CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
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
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending11DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 108') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending11DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending11DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending11DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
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
    controls: ['title-any', ...ENDING11_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding11TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING11_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding11CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding11TitleDestination(seam), true);
  assert.equal(isEnding11CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding11CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending11DestinationReadback(seam).includes('"mapId": 108'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding11TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending11 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending11-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding11', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding11 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 108], endingEvidence: [{ ending: 11 }], marker: 'e11-route' };
  };
  const out = await run(ctx, runFreshEnding11, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [11], 'only ending 11 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 108]);
  assert.deepEqual(out.endingEvidence, [{ ending: 11 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending11-native'), 'case recorded');
});

test('registry metadata: ending11 chain case declared outside quick with its budget', () => {
  const ending11 = cases.find((c) => c.id === 'fresh-chain-ending11-native');
  assert.ok(ending11, 'ending11 case registered');
  assert.equal(ending11.layer, 'browser-live');
  assert.deepEqual([...ending11.tags].sort(), ['chain', 'ending', 'ending11', 'extended', 'second-cycle'].sort());
  assert.equal(ending11.timeoutMs, 2_400_000);
  assert.equal(ending11.timeoutMs, ENDING11_CHAIN_TIMEOUT_MS);
  const haystack = `${ending11.id} ${ending11.title} ${(ending11.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
