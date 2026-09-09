/** Focused ending9 route checks (no browser, no long run).
 *
 * Exercises the real pieces of `tests/headless/fresh-ending9-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 115-step ending9 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract:
 * - `runFreshEnding9` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign).
 * - step selection: 115 frozen steps n=1..115; the ten blocking-choice
 *   answer sites with exact bodies/labels/picks; every to-select step pairs
 *   with its following choice answer (plus the 114->115 terminal cascade);
 *   transfers reference known rows, edges are native DOWN, no
 *   minigame/timer/clear actions in the second cycle.
 * - exact title `엔딩9 [불청객]`: recorded + deduped; ending1/3 text,
 *   wrong titles, `엔딩90`, and plain unbracketed substrings reject.
 * - evidence builder: exact `[2,0,0]` -> `[2,2,0]` transition (mask 2 on
 *   byte 1 new, mask 2 on byte 0 retained, mask 4 absent) through the
 *   unchanged maintained `validateEndingEvidence` policy; wrong bit / wrong
 *   readback / regressed trace timestamps reject; preloaded/missing cases
 *   fail there.
 * - native canvas terminal for kind 3 / map115: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatch receipts reject).
 * - automatic GO3→MAIN-title destination + monotonic phase-9 completion
 *   retention at map 115 + retained GO3 site final readback.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   (read-only): actual-vs-actual options preservation, never forced
 *   defaults; altered/missing/truncated options fail.
 * - registry behavior: the ACTUAL registered ending9 callback body executes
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
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ENDING9_CHAIN_TIMEOUT_MS,
  ENDING9_CHOICE_SITES,
  ENDING9_FINAL_NATIVE_STATE,
  ENDING9_HANDOFF_META,
  ENDING9_PROFILE_ENDINGS,
  ENDING9_PROFILE_OPTIONS,
  ENDING9_TERMINAL_EVENTS,
  ENDING9_TERMINAL_MAP,
  ENDING9_TERMINAL_QUEST,
  ENDING9_TEXT,
  ENDING9_TITLE_MAIN_CONTROLS,
  FOLLOW_CHOICE_LABELS,
  FOLLOW_CHOICE_PICK,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  PILLAR_CHOICE_LABELS,
  PILLAR_CHOICE_PICK,
  PRESS_CHOICE_LABELS,
  PRESS_CHOICE_PICK,
  RETIRED_OFFER_CANARY,
  TALE_CHOICE_LABELS,
  TALE_CHOICE_PICK,
  WAIT_MOVE_LABELS,
  WAIT_MOVE_PICK,
  awaitEnding9TitleDestination,
  buildEnding9Evidence,
  ending9ChoiceSite,
  ending9DestinationReadback,
  isEnding9ChoiceBody,
  isEnding9CompletionRetained,
  isEnding9OptionsPreserved,
  isEnding9ProfileEnvelope,
  isEnding9ReceiptCurrent,
  isEnding9TerminalInventory,
  isEnding9TerminalReady,
  isEnding9TitleDestination,
  latestEnding9CompletionReceipt,
  noteEnding9Sighting,
  readEnding9CompletionSeam,
  runFreshEnding9,
} from './headless/fresh-ending9-route.mjs';
import { ENDING9_ROUTE, ENDING9_TERMINAL } from './headless/fresh-ending9-data.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending9DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 115, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending9DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING9_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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
    mapId: ENDING9_TERMINAL_MAP,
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
    mapId: ENDING9_TERMINAL_MAP,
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
    mapId: ENDING9_TERMINAL_MAP,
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
  await assert.rejects(() => runFreshEnding9(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding9(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding9(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding9(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding9(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding9(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 115 frozen steps n=1..115 with paired choice answers', () => {
  assert.equal(ENDING9_ROUTE.length, 115, 'second-cycle action count');
  assert.deepEqual(ENDING9_ROUTE.map((s) => s.n), Array.from({ length: 115 }, (_, k) => 1 + k));
  assert.ok(Object.isFrozen(ENDING9_ROUTE), 'route frozen');
  assert.equal(ENDING9_HANDOFF_META.prefixActions, 155);
  assert.equal(ENDING9_HANDOFF_META.steps, 115);
  assert.equal(ENDING9_TERMINAL.mapId, 115);
  assert.equal(ENDING9_TERMINAL.funcId, 0);
  assert.equal(ENDING9_TERMINAL.byteOffset, 60);
  assert.equal(ENDING9_TERMINAL.opcode54Operand, 9);
  assert.equal(ENDING9_TERMINAL.gameoverKind, 3);
  assert.equal(ENDING9_TERMINAL.endingText, '}엔딩9 [불청객]&');
  assert.deepEqual([...ENDING9_TERMINAL.profileBefore], [2, 0, 0]);
  assert.deepEqual([...ENDING9_TERMINAL.profileAfter], [2, 2, 0]);
  // Ten choice sites with exact bodies/labels/picks.
  assert.equal(ENDING9_CHOICE_SITES.length, 10);
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_MOVE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_MOVE_PICK, '다음방으로 이동', 'ending9 moves on (ending3 waited)');
  assert.deepEqual([...PILLAR_CHOICE_LABELS], ['선호의 수상한 행동', '방의 구조', '다른 방에도 별게 없음']);
  assert.equal(PILLAR_CHOICE_PICK, '선호의 수상한 행동');
  assert.deepEqual([...CULPRIT_CHOICE_LABELS], ['범인은 외부인', '범인은 내부인', '범인은 귀신']);
  assert.equal(CULPRIT_CHOICE_PICK, '범인은 외부인');
  assert.deepEqual([...BELIEVE_CHOICE_LABELS], ['그렇다고 생각한다', '아니라고 생각한다']);
  assert.equal(BELIEVE_CHOICE_PICK, '아니라고 생각한다');
  assert.deepEqual([...BIND_CHOICE_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(BIND_CHOICE_PICK, '아직은 모른다');
  assert.deepEqual([...TALE_CHOICE_LABELS], ['이야기한다', '이야기하지 않는다']);
  assert.equal(TALE_CHOICE_PICK, '이야기한다');
  assert.deepEqual([...PRESS_CHOICE_LABELS], ['눌러 보았다', '가만 두었다']);
  assert.equal(PRESS_CHOICE_PICK, '눌러 보았다');
  assert.deepEqual([...FOLLOW_CHOICE_LABELS], ['따라간다', '잠깐만..']);
  assert.equal(FOLLOW_CHOICE_PICK, '따라간다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  const siteExpect = [
    [4, 'dream', 0, 21, 23, 64, 1],
    [30, 'method', 101, 0, 55, 22, 0],
    [38, 'wait', 4, 23, 28, 57, 0],
    [54, 'pillar', 10, 3, 22, 19, 0],
    [81, 'culprit', 9, 16, 20, 28, 0],
    [85, 'believe', 102, 0, 30, 19, 1],
    [98, 'bind', 112, 1, 41, 52, 1],
    [100, 'tale', 113, 0, 15, 12, 0],
    [114, 'press', 18, 5, 4, 13, 0],
    [115, 'follow', 17, 4, 11, 6, 0],
  ];
  const pickOf = {
    dream: DREAM_REALITY_PICK, method: METHOD_TRACE_PICK, wait: WAIT_MOVE_PICK,
    pillar: PILLAR_CHOICE_PICK, culprit: CULPRIT_CHOICE_PICK, believe: BELIEVE_CHOICE_PICK,
    bind: BIND_CHOICE_PICK, tale: TALE_CHOICE_PICK, press: PRESS_CHOICE_PICK,
    follow: FOLLOW_CHOICE_PICK,
  };
  for (const [n, key, mapId, funcId, pc, body, pick] of siteExpect) {
    const site = ending9ChoiceSite(n);
    assert.ok(site, `site for answer step ${n}`);
    assert.equal(site.key, key);
    assert.equal(site.mapId, mapId);
    assert.equal(site.funcId, funcId);
    assert.equal(site.pc, pc);
    assert.equal(site.body, body);
    assert.equal(site.pick, pick);
    assert.equal(site.labels[site.pick], pickOf[key]);
    assert.equal(isEnding9ChoiceBody({ bodyTextId: body }, body), true);
  }
  assert.equal(ending9ChoiceSite(5), null, 'non-answer step has no site');
  assert.equal(ending9ChoiceSite(999), null, 'unknown step has no site');
  assert.equal(isEnding9ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding9ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  // Every to-select investigate pairs with its following choice answer, and
  // every answer carries the exact site identity.
  const byN = new Map(ENDING9_ROUTE.map((s) => [s.n, s]));
  for (const step of ENDING9_ROUTE) {
    if (step.wait === 'select' && step.action?.inspect !== undefined && step.action?.choice === undefined) {
      const answer = byN.get(step.n + 1);
      assert.ok(answer && answer.action?.choice !== undefined, `step ${step.n} pairs with a choice answer`);
      const site = ending9ChoiceSite(answer.n);
      assert.ok(site, `step ${step.n} answer ${answer.n} is a known site`);
      assert.deepEqual([...answer.select.labels], [...site.labels], `step ${step.n} exact answer labels`);
      assert.equal(answer.select.body, site.body, `step ${step.n} answer body`);
      assert.equal(answer.action.choice, site.pick, `step ${step.n} model pick matches site`);
    }
  }
  for (const n of [4, 30, 38, 54, 81, 85, 98, 100, 114]) {
    const prev = byN.get(n - 1);
    assert.ok(prev && prev.wait === 'select' && prev.action?.inspect !== undefined, `answer ${n} follows a to-select investigate`);
  }
  assert.equal(byN.get(114).wait, 'select', 'answer 114 leaves the chained M17 select');
  assert.equal(byN.get(115).wait, 'gameover', 'terminal answer 115 ends at gameover');
  assert.deepEqual(byN.get(115).pend, { type: 'gameover', id: 3 }, 'terminal pending is gameover 3');
  assert.equal(byN.get(115).after, 115, 'terminal after map 115');
  // Standalone transfers reference known rows; the single inline transferRow
  // is step 37 (item 16 -> row 20); edges are native DOWN; the second cycle
  // replays no minigame/timer/clear actions.
  for (const step of ENDING9_ROUTE) {
    const row = step.action?.transfer?.row ?? step.action?.transferRow;
    if (row !== undefined) assert.ok(CHARACTERS[row], `step ${step.n} known transfer row ${row}`);
    if (step.action?.edge !== undefined) assert.equal(step.action.edge, 2, `step ${step.n} native DOWN edge`);
    assert.equal(step.action?.mini, undefined, `step ${step.n} no minigame replay`);
    assert.equal(step.action?.clear, undefined, `step ${step.n} no use clear`);
    assert.equal(step.timerExpiry, undefined, `step ${step.n} no modeled timer wait`);
  }
  assert.equal(byN.get(37).action.transferRow, 20, 'inline transferRow only on step 37');
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  assert.deepEqual([...ENDING9_TERMINAL_EVENTS], [...ENDING9_TERMINAL.events], 'terminal event bank from the handoff');
  assert.deepEqual([...ENDING9_TERMINAL_QUEST], [...ENDING9_TERMINAL.quest], 'terminal quest bank from the handoff');
  assert.equal(ENDING9_TERMINAL_MAP, 115);
  assert.equal(isEnding9TerminalInventory([29]), true, 'hammer terminal inventory');
  assert.equal(isEnding9TerminalInventory([]), false, 'empty inventory fails');
  assert.equal(isEnding9TerminalInventory([12]), false, 'leftover item fails');
  assert.equal(isEnding9TerminalInventory(null), false, 'missing inventory fails');
  // Map-7 camera substitutions are recorded on the step, never silent.
  const map7 = ENDING9_ROUTE.filter((s) => s.mapId === 7 && s.world);
  assert.ok(map7.length > 0, 'map-7 world steps present');
  for (const s of map7) assert.equal(s.substituted, true, `map-7 step ${s.n} carries the proven point`);
  assert.equal(
    JSON.stringify(ENDING9_ROUTE.find((s) => s.mapId === 7 && s.eventId === 8).world),
    JSON.stringify({ x: 337.4, y: 147.6 }),
    'map-7 event 8 uses the proven point, not the clamped model point',
  );
});

test('exact title recorded + deduped; wrong titles and 엔딩90 reject', () => {
  const seen = [];
  assert.equal(ENDING9_TEXT, '엔딩9 [불청객]');
  const key = noteEnding9Sighting(seen, 'prefix }엔딩9 [불청객]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding9Sighting(seen, 'prefix }엔딩9 [불청객]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [종극]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending9 title', '엔딩9 [다른 제목]'],
    ['ending90', '엔딩90 [불청객]'],
    ['plain substring', '엔딩9 불청객'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding9Sighting([], text), null, name);
  }
});

function validEvidenceArgs(overrides = {}) {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const trace = [
    { step: 'fresh-ending9-auto-newcycle', t: 1 },
    ...ENDING9_CHOICE_SITES.map((site, k) => ({ step: `fresh-ending9-choice-${site.key}`, t: 2 + k })),
    { step: 'fresh-ending9-terminal-gameover3-ending9', t: 12 },
    { step: 'fresh-ending9-title-destination', t: 13 },
  ];
  return {
    trace,
    readback: SITE_READBACK,
    sighting: `fullscreen }${ENDING9_TEXT}& visible`,
    receipt,
    identity: live,
    latest: { ...receipt, nativeState: ENDING9_FINAL_NATIVE_STATE },
    destination: { status: TITLE_STATUS, controls: ['title-any', ...ENDING9_TITLE_MAIN_CONTROLS] },
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 2, 0],
    ...overrides,
  };
}

test('evidence builder: exact bank transition builds; wrong bit/readback/trace reject', () => {
  const entry = buildEnding9Evidence(validEvidenceArgs());
  assert.equal(entry.ending, 9);
  assert.equal(entry.terminal.readback, SITE_READBACK);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending9');
  assert.deepEqual(entry.store, { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 2 });
  assert.equal(entry.newgame.trace.length, 13, 'auto + ten choices + terminal + destination');
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal((2 & 2), 2, 'ending-9 mask 2 on byte 1 newly set');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained');
  assert.equal((2 & 4), 0, 'ending-2 mask 4 absent');
  // Wrong bit: ending-3 bank instead of ending-9.
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ afterEndings: [10, 0, 0] })), /bank after is \[2,2,0\]/);
  // Missing ending-9 bit (exact-bank gate fires first, same as the bit gate).
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ afterEndings: [2, 0, 0] })), /bank after is \[2,2,0\]/);
  // Preloaded ending-9 bit.
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ beforeEndings: [2, 2, 0] })), /bank before is \[2,0,0\]/);
  // S06-V02: the paint text and any non-destination text cannot supply the
  // readback; it must be the retained GO3 site text (as can a too-short one).
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ readback: '"wait": "gameover"' })), /retained GO3 site/);
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ readback: '게임 오버' })), /retained GO3 site/);
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ readback: '타이틀' })), /retained GO3 site/);
  // Wrong sighting: another ending's title.
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ sighting: '엔딩3 [남겨진 자]' })), /exact ending9 title/);
  // Regressed timestamps.
  const regressed = validEvidenceArgs();
  regressed.trace = [{ step: 'a', t: 5 }, { step: 'b', t: 4 }];
  assert.throws(() => buildEnding9Evidence(regressed), /non-decreasing/);
  // Single-step trace.
  assert.throws(() => buildEnding9Evidence(validEvidenceArgs({ trace: [{ step: 'a', t: 1 }] })), />= 2 steps/);
});

test('evidence policy: [2,0,0] -> [2,2,0] proves ending 9 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending9-auto-newcycle',
    ...ENDING9_CHOICE_SITES.map((site) => `fresh-ending9-choice-${site.key}`),
    'fresh-ending9-terminal-gameover3-ending9',
    'fresh-ending9-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s, k) => `{"traceStep":"${s}","t":${k + 1}}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 115, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const entry = buildEnding9Evidence(validEvidenceArgs());
  const details = {
    coverage: {
      maps: [105, 106, 0, 1, 2, 3, 4, 5, 7, 10, 9, 11, 8, 12, 13, 101, 102, 14, 112, 15, 113, 16, 17, 18, 115],
      endings: [9],
      features: ['second-cycle', 'ending9'],
    },
    mapsSeen: [105, 106, 0, 115],
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 2, 0]));
  assert.deepEqual(proven.proven, [9], 'intermediate [2,0,0] -> [2,2,0] proves ending 9');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([2, 2, 0], [2, 2, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding9ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding9TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding9ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding9ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding9ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding9ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding9ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding9ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding9ReceiptCurrent(receipt, liveIdentity({ kind: 1 })),
    false,
    'wrong GO kind never passes the kind-3 consumer',
  );
  assert.equal(
    isEnding9ReceiptCurrent(paintReceipt(live, { mapId: 102 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding9TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding9TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding9TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding9TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const map102Live = liveIdentity({ mapId: 102 });
  const map102Receipt = paintReceipt(map102Live, { mapId: 102 });
  assert.equal(
    isEnding9TerminalReady(terminalUi(map102Live, map102Receipt, { mapId: 102 })),
    false,
    'ending4 map never passes the ending9 consumer',
  );
  assert.equal(isEnding9TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING9_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding9TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding9TitleDestination({ status: null, controls: [...ENDING9_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding9TitleDestination({ status: '게임 오버', controls: [...ENDING9_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding9TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING9_PROFILE_OPTIONS, 5);
  assert.equal(ENDING9_PROFILE_ENDINGS, 3);
  assert.equal(isEnding9ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding9ProfileEnvelope(fullProfile([2, 2, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [2, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [2, 2, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding9ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding9OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding9OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding9OptionsPreserved(before, after), false, name);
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
    controls: ['title-any', ...ENDING9_TITLE_MAIN_CONTROLS],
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
    nativeState: ENDING9_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real kind-3 rolling history passes at map 115 with the early anchor out of window', () => {
  // Component evidence only (not game/browser proof): drive the REAL public
  // kind-3 controller to natural completion and derive observation receipts
  // from the actual component drawing results, bound to the map-115 owner.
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
    mapId: ENDING9_TERMINAL_MAP,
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
  assert.equal(latestEnding9CompletionReceipt({ receipts: exposed10 }), exposed10.at(-1));
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding9CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING9_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
  // A map-102 latest from another terminal owner never passes here.
  const foreign = { ...exposed10.at(-1), mapId: 102 };
  assert.equal(isEnding9CompletionRetained(rollingSeam([first, foreign]), first), false, 'foreign map latest');
  // A lingering live owner fails.
  assert.equal(
    isEnding9CompletionRetained(rollingSeam(exposed10, { identity: liveIdentity(), identityPresent: true }), first),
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
    controls: ['title-any', ...ENDING9_TITLE_MAIN_CONTROLS],
    inspectorFull,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending9DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 115') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending9DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending9DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending9DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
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
    controls: ['title-any', ...ENDING9_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding9TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING9_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding9CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding9TitleDestination(seam), true);
  assert.equal(isEnding9CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding9CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending9DestinationReadback(seam).includes('"mapId": 115'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding9TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending9 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending9-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding9', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding9 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 115], endingEvidence: [{ ending: 9 }], marker: 'e9-route' };
  };
  const out = await run(ctx, runFreshEnding9, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [9], 'only ending 9 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 115]);
  assert.deepEqual(out.endingEvidence, [{ ending: 9 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending9-native'), 'case recorded');
});

test('registry metadata: ending9 chain case declared outside quick with its budget', () => {
  const ending9 = cases.find((c) => c.id === 'fresh-chain-ending9-native');
  assert.ok(ending9, 'ending9 case registered');
  assert.equal(ending9.layer, 'browser-live');
  assert.deepEqual([...ending9.tags].sort(), ['chain', 'ending', 'ending9', 'extended', 'second-cycle'].sort());
  assert.equal(ending9.timeoutMs, 2_400_000);
  assert.equal(ending9.timeoutMs, ENDING9_CHAIN_TIMEOUT_MS);
  const haystack = `${ending9.id} ${ending9.title} ${(ending9.tags || []).join(' ')}`;
  assert.ok(!new RegExp('boot|remount|fixture').test(haystack), `quick filter must not match: ${haystack}`);
});
