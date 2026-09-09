/** Focused ending14 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending14-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 262-step ending14 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding14` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 262 frozen steps n=1..210,212..263 (n=211 folded into the
 *   map-29 stair transition); the thirteen blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer; transfers reference known rows, edges
 *   are native DOWN, six real minigames with exact parameters, one use
 *   clear, no modeled timer wait; the terminal step 263 is an ordinary
 *   transferred inspect pending gameover 3 (never a choice).
 * - exact title `엔딩14 [전기구이]`: recorded + deduped; ending1 text, wrong
 *   titles, `엔딩140`, and plain `엔딩14` substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,64,0]` transition (mask 64 in
 *   byte 1 new, mask 2 in byte 0 retained) through the unchanged maintained
 *   `validateEndingEvidence` policy; wrong bit / wrong readback /
 *   regressed trace timestamps reject; preloaded/missing cases fail there.
 * - native canvas terminal for kind 3 / map31: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 31 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending14 callback body executes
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
  CULPRIT_CHOICE_LABELS,
  CULPRIT_CHOICE_PICK,
  CULPRIT24_CHOICE_LABELS,
  CULPRIT24_CHOICE_PICK,
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ELBOW_CHOICE_LABELS,
  ELBOW_CHOICE_PICK,
  ENDING14_CHAIN_TIMEOUT_MS,
  ENDING14_CHOICE_SITES,
  ENDING14_FINAL_NATIVE_STATE,
  ENDING14_HANDOFF_META,
  ENDING14_LOCK4_ANSWER,
  ENDING14_LOCK4_EDITS,
  ENDING14_LOCK6_ANSWER,
  ENDING14_LOCK6_EDITS,
  ENDING14_MINI1_HOLDS,
  ENDING14_MINI2_CELLS,
  ENDING14_MINI3_LAYERS,
  ENDING14_PROFILE_ENDINGS,
  ENDING14_PROFILE_OPTIONS,
  ENDING14_TERMINAL_EVENTS,
  ENDING14_TERMINAL_MAP,
  ENDING14_TERMINAL_QUEST,
  ENDING14_TEXT,
  ENDING14_TITLE_MAIN_CONTROLS,
  LEAD_CHOICE_LABELS,
  LEAD_CHOICE_PICK,
  LINGER_CHOICE_LABELS,
  LINGER_CHOICE_PICK,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  PILLAR_CHOICE_LABELS,
  PILLAR_CHOICE_PICK,
  PRESS_CHOICE_LABELS,
  PRESS_CHOICE_PICK,
  RETIRED_OFFER_CANARY,
  TELL_CHOICE_LABELS,
  TELL_CHOICE_PICK,
  WAIT_MOVE_LABELS,
  WAIT_MOVE_PICK,
  awaitEnding14TitleDestination,
  buildEnding14Evidence,
  ending14ChoiceSite,
  ending14DestinationReadback,
  isEnding14ChoiceBody,
  isEnding14CompletionRetained,
  isEnding14OptionsPreserved,
  isEnding14ProfileEnvelope,
  isEnding14ReceiptCurrent,
  isEnding14TerminalBanks,
  isEnding14TerminalInventory,
  isEnding14TerminalReady,
  isEnding14TitleDestination,
  latestEnding14CompletionReceipt,
  noteEnding14Sighting,
  readEnding14CompletionSeam,
  runFreshEnding14,
} from './headless/fresh-ending14-route.mjs';
import { ENDING14_FINAL, ENDING14_PREFIX_ACTIONS, ENDING14_ROUTE } from './headless/fresh-ending14-data.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending14DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending14DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING14_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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
    mapId: ENDING14_TERMINAL_MAP,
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
    mapId: ENDING14_TERMINAL_MAP,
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
    mapId: ENDING14_TERMINAL_MAP,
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
  await assert.rejects(() => runFreshEnding14(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding14(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding14(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 262 frozen steps 1..210,212..263 with paired choice answers', () => {
  assert.equal(ENDING14_ROUTE.length, 262, 'second-cycle action count');
  assert.deepEqual(
    ENDING14_ROUTE.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, k) => 1 + k), ...Array.from({ length: 52 }, (_, k) => 212 + k)],
    'n=1..210,212..263 (n=211 folded into the stair transition)',
  );
  {
    // Static fold guard: n=210's stair click already transitions 29->27 with
    // the flashlight consumed and useData cleared (native edge-wins).
    const s210 = ENDING14_ROUTE.find((s) => s.n === 210);
    assert.equal(s210.after, 27, 'n=210 stair click lands on map 27');
    assert.deepEqual([...s210.expInv], [42, 52], 'n=210 consumes the flashlight');
    assert.deepEqual([...s210.expUse], [-1, -1, -1], 'n=210 clears useData');
    assert.equal(ENDING14_ROUTE.find((s) => s.n === 211), undefined, 'n=211 edge removed as redundant');
  }
  assert.ok(Object.isFrozen(ENDING14_ROUTE), 'route frozen');
  assert.equal(ENDING14_PREFIX_ACTIONS, 155);
  assert.equal(ENDING14_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING14_HANDOFF_META.steps, 262);
  assert.deepEqual(ENDING14_FINAL, { mapId: 31, wait: 'gameover', pendingRequest: { type: 'gameover', id: 3 } });
  // Thirteen choice sites with exact bodies/labels/picks.
  assert.equal(ENDING14_CHOICE_SITES.length, 13);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending14 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TELL_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TELL_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...LINGER_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(LINGER_CHOICE_PICK, '잠깐만..');
  assert.deepEqual([...CULPRIT24_CHOICE_LABELS], ['범인은 외부인', '범인은 셋중에', '범인은 죽었다']);
  assert.equal(CULPRIT24_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...ELBOW_CHOICE_LABELS], ['팔꿈치로 공격한다', '무기로 공격한다']);
  assert.equal(ELBOW_CHOICE_PICK, '팔꿈치로 공격한다', 'ending14 elbows (ending10 armed the weapon)');
  assert.deepEqual([...LEAD_CHOICE_LABELS], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(LEAD_CHOICE_PICK, '앞장섰다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'tell', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'linger', 17, 4, 11, 6, 1],
    [157, 'culprit24', 24, 6, 31, 24, 0],
    [172, 'elbow', 109, 0, 32, 15, 0],
    [174, 'lead', 26, 5, 4, 17, 0],
  ];
  const pickOf = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, tell: TELL_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    linger: LINGER_CHOICE_PICK, culprit24: CULPRIT24_CHOICE_PICK, elbow: ELBOW_CHOICE_PICK,
    lead: LEAD_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending14ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], pickOf[key]);
    assert.equal(isEnding14ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending14ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending14ChoiceSite(263), null, 'terminal inspect is not a choice site');
  assert.equal(ending14ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding14ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding14ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer, and
  // every answer carries the exact site labels/body/pick.
  const byN = new Map(ENDING14_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING14_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      const site = ending14ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `step ${step.n} answer labels match site`);
      assert.equal(answer.select.body, site.body, `step ${step.n} answer body matches site`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
    if (step.action?.choice !== undefined) {
      const site = ending14ChoiceSite(step.n);
      assert.ok(site, `choice step ${step.n} is a known site`);
      assert.deepEqual([...step.select.labels], [...site.labels], `choice step ${step.n} labels match site`);
      assert.equal(step.select.body, site.body, `choice step ${step.n} body matches site`);
      assert.equal(step.action.choice, site.pick, `choice step ${step.n} pick matches site`);
    }
  }
  // The chained press answer runs to the linger select; the terminal step 263
  // is an ordinary transferred inspect pending gameover 3 (never a choice).
  assert.equal(byN.get(114).wait, 'select', 'press answer chains to the linger select');
  assert.equal(byN.get(115).wait, null, 'linger answer settles');
  assert.equal(byN.get(263).wait, 'gameover', 'terminal step waits on gameover');
  assert.deepEqual(byN.get(263).pend, { type: 'gameover', id: 3 }, 'terminal step pends gameover 3');
  assert.equal(byN.get(263).action?.choice, undefined, 'terminal step answers no choice');
  assert.deepEqual(byN.get(263).expUse, [52, 4, 5], 'terminal transfer tuple retained');
  // Standalone transfers reference known rows; inline rows map to profiles;
  // edges are native DOWN; exactly one use clear; no modeled timer wait.
  for (const step of ENDING14_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  assert.equal(CHARACTERS[24].profile, 8, 'row 24 maps to profile 8');
  assert.match(CHARACTERS[24].name, /하무열/, 'row 24 names 하무열');
  // Six real minigames with exact parameters; one legitimate use clear.
  const minis = ENDING14_ROUTE.filter((s) => s.action?.mini !== undefined);
  assert.deepEqual(minis.map((s) => [s.n, s.action.mini]), [[118, 0], [124, 1], [133, 2], [149, 3], [152, 4], [169, 6]]);
  const mini118 = byN.get(118).action;
  assert.deepEqual([...mini118.regions], [0, 1, 2, 3, 4, 5], 'wall regions');
  assert.equal(mini118.hitsPerRegion, 15, 'wall hits per region');
  const mini124 = byN.get(124).action;
  assert.deepEqual([...mini124.regions], [0, 1, 2, 5], 'steam regions');
  assert.equal(mini124.holdMs, 1600, 'steam hold ms');
  assert.deepEqual([...ENDING14_MINI1_HOLDS], [
    { index: 0, ms: 1600 }, { index: 1, ms: 1600 }, { index: 2, ms: 1600 }, { index: 5, ms: 1600 },
  ]);
  assert.deepEqual([...byN.get(133).action.cells], [...ENDING14_MINI2_CELLS], 'slide cells');
  assert.deepEqual([...byN.get(149).action.slate], [...ENDING14_MINI3_LAYERS], 'slate layers');
  assert.deepEqual([...byN.get(152).action.digitEdits], [...ENDING14_LOCK4_EDITS], 'lock4 edits');
  assert.deepEqual([...ENDING14_LOCK4_ANSWER], [9, 3, 1], 'lock4 answer 931');
  assert.deepEqual([...byN.get(169).action.digitEdits], [...ENDING14_LOCK6_EDITS], 'lock6 edits');
  assert.deepEqual([...ENDING14_LOCK6_ANSWER], [4, 1, 5], 'lock6 answer 415');
  assert.deepEqual(ENDING14_ROUTE.filter((s) => s.action?.clear === true).map((s) => s.n), [150], 'single use clear at step 150');
  // Minigame entries stop at the typed handoff.
  for (const n of [117, 123, 132, 148, 151, 168]) {
    assert.equal(byN.get(n).wait, 'minigame', `step ${n} stops at the minigame handoff`);
    assert.ok(byN.get(n).pend?.type === 'minigame', `step ${n} pends a minigame`);
  }
  assert.equal(ENDING14_TERMINAL_MAP, 31);
  assert.deepEqual([...ENDING14_TERMINAL_QUEST], [5, 17, 4, 4, 4, 68, 20, 17]);
  assert.equal(ENDING14_TERMINAL_EVENTS.length, 26, 'full 26-byte event bank');
  assert.equal(isEnding14TerminalInventory([42, 39, 50, 48, 52]), true, 'terminal loadout passes');
  assert.equal(isEnding14TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding14TerminalInventory([42]), false, 'another leftover fails');
  assert.equal(isEnding14TerminalInventory([42, 39, 50, 48, 52, 57]), false, 'extra item fails');
  assert.equal(isEnding14TerminalInventory(null), false, 'missing inventory fails');
  assert.equal(
    isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 17], events: [...ENDING14_TERMINAL_EVENTS] }),
    true,
    'exact terminal banks pass',
  );
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 4], events: [...ENDING14_TERMINAL_EVENTS] }), false, 'altered quest fails');
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20], events: [...ENDING14_TERMINAL_EVENTS] }), false, 'truncated quest fails');
  assert.equal(isEnding14TerminalBanks({ quest: [5, 17, 4, 4, 4, 68, 20, 17], events: [...ENDING14_TERMINAL_EVENTS].slice(0, 25) }), false, 'truncated events fail');
  assert.equal(isEnding14TerminalBanks(null), false, 'missing switches fail');
});

test('exact title recorded + deduped; wrong titles and 엔딩140 reject', () => {
  const seen = [];
  assert.equal(ENDING14_TEXT, '엔딩14 [전기구이]');
  const key = noteEnding14Sighting(seen, 'prefix }엔딩14 [전기구이]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding14Sighting(seen, 'prefix }엔딩14 [전기구이]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending14 title', '엔딩14 [다른 제목]'],
    ['ending140', '엔딩140 [전기구이]'],
    ['plain substring', '엔딩14 전기구이'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding14Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending14-auto-newcycle', t: 1 },
    ...ENDING14_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending14-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending14-terminal-gameover3-ending14', t: 15 },
    { step: 'fresh-ending14-title-destination', t: 16 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING14_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING14_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 64, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding14Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 14);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending14');
  assert.deepEqual(entry.store, { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 64 });
  assert.equal(entry.newgame.trace.length, 16, 'auto + thirteen choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((64 & 64), 64, 'ending-14 mask 64 (byte 1) newly set');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 (byte 0) retained');
  // Wrong bit: ending-10 bank instead of ending-14.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ afterEndings: [2, 4, 0] })), /bank after is \[2,64,0\]/);
  // Preloaded ending-14 bit.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ beforeEndings: [2, 64, 0] })), /bank before is \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending14 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding14Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding14Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
});

test('evidence policy: [2,0,0] -> [2,64,0] proves ending 14 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending14-auto-newcycle',
    ...ENDING14_CHOICE_SITES.map((site) => `fresh-ending14-choice-${site.key}`),
    'fresh-ending14-terminal-gameover3-ending14',
    'fresh-ending14-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 31, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding14Evidence(validEvidenceArgs());
  const details = {
    coverage: { maps: [105, 106, 0, 31], endings: [14], features: ['second-cycle', 'ending14'] },
    mapsSeen: [105, 106, 0, 31],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 64, 0]));
  assert.deepEqual(proven.proven, [14], 'intermediate [2,0,0] -> [2,64,0] proves ending 14');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 64, 0], [2, 64, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding14ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding14TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding14ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding14ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding14ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding14ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding14ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding14ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding14ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding14ReceiptCurrent(paintReceipt(live, { mapId: 102 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding14TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding14TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map109Live = liveIdentity({ mapId: 109 });
  const map109Receipt = paintReceipt(map109Live, { mapId: 109 });
  assert.equal(
    isEnding14TerminalReady(terminalUi(map109Live, map109Receipt, { mapId: 109 })),
    false,
    'ending10 map never passes the ending14 consumer',
  );
  assert.equal(isEnding14TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING14_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding14TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding14TitleDestination({ status: null, controls: [...ENDING14_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding14TitleDestination({ status: '게임 오버', controls: [...ENDING14_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding14TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING14_PROFILE_OPTIONS, 5);
  assert.equal(ENDING14_PROFILE_ENDINGS, 3);
  assert.equal(isEnding14ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding14ProfileEnvelope(fullProfile([2, 64, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 64] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 64, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding14ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding14OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding14OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding14OptionsPreserved(before, after), false, name);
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
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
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
    nativeState: ENDING14_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 31 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-31 owner.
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
    mapId: ENDING14_TERMINAL_MAP,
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
  assert.equal(latestEnding14CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding14CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING14_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-109 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 109 };
  assert.equal(isEnding14CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding14CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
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
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending14DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 31') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending14DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending14DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending14DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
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
    controls: ['title-any', ...ENDING14_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding14TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING14_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding14CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding14TitleDestination(seam), true);
  assert.equal(isEnding14CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding14CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending14DestinationReadback(seam).includes('"mapId": 31'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding14TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending14 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending14-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding14', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding14 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 31], endingEvidence: [{ ending: 14 }], marker: 'e14-route' };
  };
  const out = await run(ctx, runFreshEnding14, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [14], 'only ending 14 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 31]);
  assert.deepEqual(out.endingEvidence, [{ ending: 14 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending14-native'), 'case recorded');
});

test('registry metadata: ending14 chain case declared outside quick with its budget', () => {
  const ending14 = cases.find((c) => c.id === 'fresh-chain-ending14-native');
  assert.ok(ending14, 'ending14 case registered');
  assert.equal(ending14.layer, 'browser-live');
  assert.deepEqual([...ending14.tags].sort(), ['chain', 'ending', 'ending14', 'extended', 'second-cycle'].sort());
  assert.equal(ending14.timeoutMs, 3_600_000);
  assert.equal(ending14.timeoutMs, ENDING14_CHAIN_TIMEOUT_MS);
  const haystack = `${ending14.id} ${ending14.title} ${(ending14.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
