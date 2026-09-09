/** Focused detached ending3 route consumer checks (no browser, no long run).
 *
 * Exercises the real newly integrated consumer/predicates from
 * `tests/headless/fresh-ending3-route.mjs` with explicitly labeled
 * synthetic observation fixtures. Nothing here is a reached ending or a
 * browser proof: the actual earned ending1 -> automatic next-cycle ->
 * 35-step ending3 -> automatic MAIN-title campaign remains UNVERIFIED and
 * must be owned separately by the parent runner.
 *
 * Covered contract (detached, future final-host integration):
 * - `runFreshEnding3` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once without running a campaign; no copied prefix,
 *   no seed/checkpoint writes here).
 * - exact three choice branches: M0 body64 second pick (reality -> Q2),
 *   M101 body22 first pick (method -> Q3), M4 body57 second pick
 *   (wait -> Q6); missing/wrong bodies and reordered labels fail.
 * - row/profile/tuple oracles: row0 -> profile1, row2 -> profile2,
 *   row20 -> profile7 (허강민); step-35 tuple exactly [16,1,7]; ordered
 *   terminal inventory exactly [12] (extras/duplicates/reorders fail).
 * - bank oracles via the existing `eventBit` / `switch2bit` helpers:
 *   step-35 pre E25=1/E26=0, terminal E26=1, Q1..Q6 = 0,1,1,0,0,1.
 * - exact title `엔딩3 [남겨진 자]`: recorded + deduped; ending1/ending2
 *   text, wrong titles, `엔딩30`, and plain `엔딩3` substrings reject.
 * - native canvas terminal for kind 3 / map107: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind-mismatch receipts reject).
 * - automatic GO3→MAIN-title destination: host status names the title with
 *   all five MAIN rows mounted (splash-only/pending/wrong/missing states
 *   fail); the exposed last-10 window holds the SAME owner's monotonic
 *   phase-9 final receipt while no terminal identity owns the canvas (the
 *   early anchor legitimately rolls out of the window; missing/foreign/
 *   regressed/malformed finals, wrong phase, early-only receipts, or a
 *   lingering owner fail); the retained GO3 site text is the final
 *   readback bound to the retained GO3 site markers.
 * - full profile envelope `roomofprey-profile-v1`/1/options[5]/endings[3]
 *   across intermediate/newcycle/terminal/destination (read-only): exact
 *   bytes `[2,0,0]→[10,0,0]`, actual-vs-actual options preservation (never
 *   forced defaults); altered/missing/truncated options fail.
 * - actual profile `[2,0,0] -> [10,0,0]` (mask 8 new, bit1 retained,
 *   mask 4 absent) through the unchanged maintained `validateEndingEvidence`
 *   policy; preloaded/missing cases fail there.
 * - the actual final `chooseExactOption` API executes on a clearly labeled
 *   bounded observation fixture (synthetic DOM stub, not gameplay).
 * - registry behavior: the ACTUAL two registered callback bodies execute
 *   against stubbed route functions with unique private prefix sentinels
 *   (same ctx, exact `.run` identity passed through, one invocation,
 *   result/endingEvidence preserved).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DREAM_REALITY_LABELS,
  DREAM_REALITY_PICK,
  ENDING3_FINAL_NATIVE_STATE,
  ENDING3_PROFILE_ENDINGS,
  ENDING3_PROFILE_OPTIONS,
  ENDING3_STEPS,
  ENDING3_STEP35_PRE_EVENTS,
  ENDING3_TERMINAL_EVENTS,
  ENDING3_TERMINAL_QUEST,
  ENDING3_TEXT,
  ENDING3_TITLE_MAIN_CONTROLS,
  METHOD_TRACE_LABELS,
  METHOD_TRACE_PICK,
  RETIRED_OFFER_CANARY,
  WAIT_CHOICE_LABELS,
  WAIT_CHOICE_PICK,
  awaitEnding3TitleDestination,
  ending3DestinationReadback,
  isEnding3ChoiceBody,
  isEnding3CompletionRetained,
  isEnding3OptionsPreserved,
  isEnding3ProfileEnvelope,
  isEnding3ReceiptCurrent,
  isEnding3TerminalInventory,
  isEnding3TerminalReady,
  isEnding3TitleDestination,
  latestEnding3CompletionReceipt,
  noteEnding3Sighting,
  readEnding3CompletionSeam,
  runFreshEnding3,
} from './headless/fresh-ending3-route.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { eventBit, switch2bit } from './headless/helpers.mjs';
import { CHARACTERS } from './headless/routes-data.mjs';
import { chooseExactOption, servedChoiceLabels } from './headless/routes.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending3DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 107, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending3DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING3_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

/**
 * Test-side source extraction (analysis supplement only): slice the ACTUAL
 * `run` callback body of a registered case out of `tests/headless/cases.mjs`
 * so it can execute below against stubbed route functions. The behavioral
 * assertions carry the claim; string handling here is only plumbing.
 */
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
    mapId: 107,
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
    mapId: 107,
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
    mapId: 107,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

/** LSB-first event bytes with the wanted bits set. */
function eventBytes(wanted) {
  const bytes = new Array(8).fill(0);
  for (const [id, value] of Object.entries(wanted)) {
    if (Number(value) === 1) bytes[Number(id) >> 3] |= 1 << (Number(id) & 7);
  }
  return bytes;
}

/** MSB-first 2-bit quest bytes with the wanted values set. */
function questBytes(wanted) {
  const bytes = new Array(16).fill(0);
  for (const [id, value] of Object.entries(wanted)) {
    const numeric = Number(id);
    bytes[numeric >> 2] |= (Number(value) & 3) << ((3 - (numeric & 3)) * 2);
  }
  return bytes;
}

function bankSnap(events, quest) {
  return { switches: { events: eventBytes(events), quest: questBytes(quest) } };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding3(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding3(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding3(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding3(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding3(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
  assert.equal(badCalls, 1, 'bad prefix return still invoked exactly once');
});

test('prefix contract: valid prefix return reaches the first observer boundary exactly once', async () => {
  // Valid-shaped prefix result; the very next observer (intermediate full
  // profile gate) rejects on the fixture bank. No campaign runs: this proves
  // the success path invokes the prefix exactly once and stops at a
  // controlled boundary.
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
    () => runFreshEnding3(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('exact three choice branches: bodies, ordered labels, and picks', () => {
  assert.equal(ENDING3_TEXT, '엔딩3 [남겨진 자]');
  assert.deepEqual([...DREAM_REALITY_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(DREAM_REALITY_PICK, '아니, 현실이다');
  assert.deepEqual([...METHOD_TRACE_LABELS], ['살해 방법', '범인의 종적']);
  assert.equal(METHOD_TRACE_PICK, '살해 방법');
  assert.deepEqual([...WAIT_CHOICE_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(WAIT_CHOICE_PICK, '확인까지 기다린다');
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
  assert.equal(ENDING3_STEPS.length, 35);
  const step3 = ENDING3_STEPS.find((s) => s.n === 3);
  const step28 = ENDING3_STEPS.find((s) => s.n === 28);
  const step35 = ENDING3_STEPS.find((s) => s.n === 35);
  assert.equal(step3.select.body, 64);
  assert.equal(step3.select.pick, 1);
  assert.equal(step3.select.labels[step3.select.pick], '아니, 현실이다');
  assert.equal(step28.select.body, 22);
  assert.equal(step28.select.pick, 0);
  assert.equal(step28.select.labels[step28.select.pick], '살해 방법');
  assert.equal(step35.select.body, 57);
  assert.equal(step35.select.pick, 1);
  assert.equal(step35.select.labels[step35.select.pick], '확인까지 기다린다');
  assert.equal(isEnding3ChoiceBody({ bodyTextId: 64 }, 64), true);
  assert.equal(isEnding3ChoiceBody({ bodyTextId: 22 }, 22), true);
  assert.equal(isEnding3ChoiceBody({ bodyTextId: 57 }, 57), true);
  assert.equal(isEnding3ChoiceBody(null, 64), false, 'missing select fails');
  assert.equal(isEnding3ChoiceBody({}, 64), false, 'missing body fails');
  assert.equal(isEnding3ChoiceBody({ bodyTextId: 22 }, 64), false, 'wrong body fails');
  assert.equal(isEnding3ChoiceBody({ bodyTextId: 57 }, 22), false, 'cross-step body fails');
  assert.notDeepEqual([...DREAM_REALITY_LABELS], [...METHOD_TRACE_LABELS], 'choice branches stay distinct');
});

test('row/profile/tuple and ordered inventory oracles with negatives', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.match(CHARACTERS[20].name, /허강민/, 'row 20 names 허강민');
  const step35 = ENDING3_STEPS.find((s) => s.n === 35);
  assert.deepEqual([step35.transfer.item, step35.transfer.slot, step35.transfer.profile], [16, 1, 7]);
  assert.deepEqual(step35.before.inv, [12, 16]);
  assert.deepEqual(step35.after.inv, [12], 'item-16 consumption leaves exact [12]');
  assert.equal(isEnding3TerminalInventory([12]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [12, 16]],
    ['duplicate', [12, 12]],
    ['reordered with extra', [16, 12]],
    ['wrong single', [16]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding3TerminalInventory(types), false, name);
  }
});

test('bank oracles via the existing helpers: step-35 pre, terminal, and mismatches', () => {
  assert.deepEqual({ ...ENDING3_STEP35_PRE_EVENTS }, { 25: 1, 26: 0 });
  assert.deepEqual({ ...ENDING3_TERMINAL_EVENTS }, { 26: 1 });
  assert.deepEqual({ ...ENDING3_TERMINAL_QUEST }, { 1: 0, 2: 1, 3: 1, 4: 0, 5: 0, 6: 1 });
  const pre = bankSnap({ 25: 1, 26: 0 }, {});
  assert.equal(eventBit(pre, 25), 1);
  assert.equal(eventBit(pre, 26), 0);
  const terminal = bankSnap({ 26: 1 }, { 1: 0, 2: 1, 3: 1, 4: 0, 5: 0, 6: 1 });
  assert.equal(eventBit(terminal, 26), 1);
  for (const [id, want] of Object.entries(ENDING3_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal, 'quest', Number(id)), want, `terminal quest ${id}`);
  }
  const wrongPre = bankSnap({ 25: 0, 26: 0 }, {});
  assert.equal(eventBit(wrongPre, 25), 0, 'E25-clear pre state is observable as mismatch');
  assert.notEqual(eventBit(wrongPre, 25), ENDING3_STEP35_PRE_EVENTS[25]);
  const wrongTerminal = bankSnap({ 26: 0 }, { 1: 0, 2: 0, 3: 1, 4: 0, 5: 0, 6: 1 });
  assert.notEqual(eventBit(wrongTerminal, 26), ENDING3_TERMINAL_EVENTS[26]);
  assert.notEqual(switch2bit(wrongTerminal, 'quest', 2), ENDING3_TERMINAL_QUEST[2]);
});

test('exact title recorded + deduped; wrong titles and 엔딩30 reject', () => {
  const seen = [];
  const key = noteEnding3Sighting(seen, 'prefix }엔딩3 [남겨진 자]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding3Sighting(seen, 'prefix }엔딩3 [남겨진 자]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending2 text', '엔딩2 [시작되는 악몽]'],
    ['wrong ending3 title', '엔딩3 [다른 제목]'],
    ['ending30', '엔딩30 [남겨진 자]'],
    ['plain substring', '엔딩3 남겨진 자'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding3Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding3ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding3TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding3ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding3ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding3ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding3ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding3ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding3ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding3ReceiptCurrent(paintReceipt(live, { paintSerial: 2 }), liveIdentity({ paintSerial: 3 })),
    false,
    'stale paintSerial before new owner paint',
  );
  assert.equal(
    isEnding3ReceiptCurrent(paintReceipt(live, { family: 'credits' }), live),
    false,
    'foreign family',
  );
  assert.equal(
    isEnding3ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding3ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    mapId: 107,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding3TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding3TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding3TerminalReady(terminalUi(live, receipt, { panelVisible: true })),
    false,
    'visible generic panel fails',
  );
  assert.equal(
    isEnding3TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding3TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding3TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

/** Explicitly labeled bounded observation fixture (synthetic DOM stub, not gameplay). */
function fixtureChoicePage({ labels, pickIndex }) {
  const choiceId = 'fixture-choice-3';
  let clicks = 0;
  let selected = null;
  const snapSelect = {
    mapId: 4,
    funcId: 23,
    wait: 'select',
    select: { id: choiceId, options: labels.map((labelText) => ({ labelText })) },
  };
  const snapAnswered = { mapId: 4, funcId: 23, wait: null, pendingRequest: null };
  const rows = labels.map((label, index) => ({
    getAttribute: (name) => {
      if (name === 'data-index') return String(index);
      if (name === 'aria-pressed') return selected === index ? 'true' : 'false';
      if (name === 'aria-label') return `${index + 1}. ${label}`;
      return null;
    },
    disabled: false,
  }));
  const fakeDocument = {
    getElementById: (id) => {
      if (id === 'inspector') {
        const snap = clicks >= 2 ? snapAnswered : snapSelect;
        const pretty = JSON.stringify(snap);
        return { innerText: pretty, querySelector: (sel) => (sel === 'pre' ? { textContent: pretty } : null) };
      }
      if (id === 'native-choice-layer') {
        return {
          hidden: false,
          getAttribute: (name) => (name === 'data-choice-id' ? choiceId : null),
          querySelectorAll: () => rows,
        };
      }
      if (id === 'panel-choice') return { hidden: true };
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
    click: async (selector) => {
      const match = String(selector).match(/data-index="(\d+)"/);
      assert.ok(match, `fixture click targets a choice row (got ${selector})`);
      selected = Number(match[1]);
      clicks += 1;
    },
    waitForTimeout: async () => {},
    __state: () => ({ clicks, selected, pickIndex }),
  };
}

test('async consumer: actual final chooseExactOption API answers on a bounded fixture', async () => {
  const labels = [...WAIT_CHOICE_LABELS];
  // The fixture models the live M4/F23 select: the live pack-1 VM serves the
  // declared approved spelling there (APPROVED_CHOICE_LABEL_CORRECTIONS
  // ROP1-B333, src/game/vm.js), while the route constants stay shipped and the
  // real chooseExactOption maps the expectation to the served spelling.
  const liveLabels = servedChoiceLabels(4, labels);
  assert.deepEqual(liveLabels, ['다음 방으로 이동', '확인까지 기다린다']);
  const page = fixtureChoicePage({ labels: liveLabels, pickIndex: 1 });
  const ctx = { page, record() {} };
  const { tChoice } = await chooseExactOption(ctx, 'fixture-wait-choice', {
    expectLabels: labels,
    pickText: WAIT_CHOICE_PICK,
  });
  assert.ok(Number.isFinite(tChoice), 'choice timestamp recorded by the real helper');
  assert.equal(page.__state().selected, 1, 'second row selected through the native layer');
  assert.ok(page.__state().clicks >= 2, 'select + confirm clicks observed');
});

test('async consumer: fixture serving the shipped spelling at M4 is rejected', async () => {
  const page = fixtureChoicePage({ labels: [...WAIT_CHOICE_LABELS], pickIndex: 1 });
  await assert.rejects(
    chooseExactOption({ page, record() {} }, 'fixture-wait-choice', {
      expectLabels: [...WAIT_CHOICE_LABELS],
      pickText: WAIT_CHOICE_PICK,
    }),
    /snapshot choice labels/,
  );
});

test('title destination: MAIN rows mounted pass; splash/pending/wrong/missing fail', () => {
  assert.deepEqual([...ENDING3_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', 'main-0', 'main-1', 'main-2', 'main-3', 'main-4'] };
  assert.equal(isEnding3TitleDestination(title), true);
  // S06-V02/S15-01/S17-01: #status carries no title sentence in pack 1,
  // so a missing or stale status does not change the destination: the
  // mounted MAIN controls decide.
  assert.equal(isEnding3TitleDestination({ status: null, controls: [...ENDING3_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding3TitleDestination({ status: '게임 오버', controls: [...ENDING3_TITLE_MAIN_CONTROLS] }), true);
  for (const [name, state] of [
    ['null', null],
    ['splash only', { status: TITLE_STATUS, controls: ['title-any'] }],
    ['partial main rows', { status: TITLE_STATUS, controls: ['main-0', 'main-1'] }],
    ['new-view rows', { status: TITLE_STATUS, controls: ['new-0', 'new-1', 'cancel'] }],
    ['missing controls', { status: TITLE_STATUS, controls: null }],
    ['empty controls', { status: TITLE_STATUS, controls: [] }],
  ]) {
    assert.equal(isEnding3TitleDestination(state), false, name);
  }
});

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING3_PROFILE_OPTIONS, 5);
  assert.equal(ENDING3_PROFILE_ENDINGS, 3);
  assert.equal(isEnding3ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding3ProfileEnvelope(fullProfile([10, 0, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['array', []],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong format', { ...fullProfile([2, 0, 0]), format: 'roomofprey-profile-v0' }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['missing options', { ...fullProfile([2, 0, 0]), options: undefined }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['extra options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1, 1, 1, 1] }],
    ['non-integer option', { ...fullProfile([2, 0, 0]), options: [1, 1, 1.5, 1, 1] }],
    ['missing endings', { ...fullProfile([2, 0, 0]), endings: undefined }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [10, 0] }],
    ['extra byte', { ...fullProfile([2, 0, 0]), endings: [10, 0, 0, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [10, 0, 256] }],
    ['legacy unenveloped tail', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
  ]) {
    assert.equal(isEnding3ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding3OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]), true, 'unchanged five options');
  assert.equal(isEnding3OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged defaults');
  for (const [name, before, after] of [
    ['altered option', [1, 1, 1, 1, 1], [0, 0, 0, 0, 0]],
    ['single option changed', [1, 1, 1, 1, 1], [1, 1, 1, 1, 2]],
    ['missing before', null, [1, 1, 1, 1, 1]],
    ['missing after', [1, 1, 1, 1, 1], null],
    ['truncated after', [1, 1, 1, 1, 1], [1, 1, 1]],
    ['non-integer after', [1, 1, 1, 1, 1], [1, 1, 1, 1, 'x']],
  ]) {
    assert.equal(isEnding3OptionsPreserved(before, after), false, name);
  }
});

/** Completion-seam fixture: title DOM + inspector pres shaped like the real seam. */
function fixtureCompletionPage({ status, controls, receipts, identity }) {
  // The real seam pretty-prints (`JSON.stringify(..., null, 1)`), so the
  // fixture does the same: `"mapId": 107` verbatim, never compact `"mapId":107`.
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

function titleSeam(receipt, overrides = {}) {
  const retained = { ...receipt };
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING3_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([retained], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [{ family: 'gameover', kind: 1, mapId: 109, wait: 'gameover', pending: { type: 'gameover', id: 1 } }, retained],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

/** Monotonic phase-9 final derived from an anchor (same immutable owner). */
function phase9Final(anchor, bumps = 10, clockDeltaMs = 5000) {
  return {
    ...anchor,
    nativeState: ENDING3_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

/** Title seam whose exposed window ends at the given latest receipt. */
function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING3_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify(receipts.slice(-10), null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [...receipts],
    identity: null,
    identityPresent: false,
    ...overrides,
  };
}

test('completion retention: real 151-draw rolling history passes with the early anchor out of window', () => {
  // Component/source evidence only (not game/browser proof): drive the REAL
  // public kind-3 controller to natural completion and derive observation
  // receipts from the actual component drawing results.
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
  // Observation receipts from actual results, with the fixed GO3 owner
  // identity the host binds at paint time (session/request/occurrence).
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
    mapId: 107,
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
  const lastDraw = history[history.length - 1];
  assert.deepEqual(
    [lastDraw.nativeState, lastDraw.revision, lastDraw.generation, lastDraw.paintSerial],
    [9, 155, 155, 151],
    'last actual receipt: state9/revision155/generation155/serial151',
  );
  // Real host windows: pushTerminalReceipt keeps 20, the inspector exposes 10.
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding3CompletionReceipt({ receipts: exposed10 }), lastDraw, 'latest accessor returns the actual final');
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding3CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING3_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
});

test('completion retention: anchor-already-last-frame equality passes; early-only fails', () => {
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  // The terminal proof already caught the last frame: exposed latest carries
  // identical counters at phase 9.
  const lastFrame = { ...anchor, nativeState: ENDING3_FINAL_NATIVE_STATE };
  assert.equal(isEnding3CompletionRetained(rollingSeam([lastFrame]), lastFrame), true);
  // Old same-receipt shape updated to monotonic semantics: an exposed latest
  // that is still the early paint (phase 3, anchor counters) is completion
  // of nothing and fails.
  assert.equal(isEnding3CompletionRetained(rollingSeam([{ ...anchor }]), anchor), false, 'old early-only receipt');
});

test('completion retention negatives: foreign latest, regressed/malformed counters, wrong phase, lingering owner', () => {
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = phase9Final(anchor);
  assert.equal(isEnding3CompletionRetained(rollingSeam([anchor, latest]), anchor), true, 'control passes');
  const foreignLatest = {
    ...latest,
    sessionToken: 99,
    request: 7,
    revision: latest.revision + 40,
    generation: latest.generation + 40,
    paintSerial: latest.paintSerial + 40,
    paintedAt: latest.paintedAt + 9000,
  };
  for (const [name, receipts, probeAnchor] of [
    ['missing receipts', null, anchor],
    ['empty receipts', [], anchor],
    ['foreign latest owner with old match earlier', [{ ...latest }, foreignLatest], anchor],
    ['newer-kind latest owner', [{ ...latest }, { ...latest, kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } }], anchor],
    ['regressed revision', [{ ...latest, revision: anchor.revision - 1 }], anchor],
    ['regressed generation', [{ ...latest, generation: anchor.generation - 1 }], anchor],
    ['regressed paintSerial', [{ ...latest, paintSerial: anchor.paintSerial - 1 }], anchor],
    ['regressed paintedAt', [{ ...latest, paintedAt: anchor.paintedAt - 1 }], anchor],
    ['zero paintSerial', [{ ...latest, paintSerial: 0 }], anchor],
    ['negative revision', [{ ...latest, revision: -1 }], anchor],
    ['non-integer generation', [{ ...latest, generation: 15.5 }], anchor],
    ['zero paintedAt', [{ ...latest, paintedAt: 0 }], anchor],
    ['non-finite paintedAt', [{ ...latest, paintedAt: NaN }], anchor],
    ['wrong final phase 8', [{ ...latest, nativeState: 8 }], anchor],
    ['wrong final phase 1', [{ ...latest, nativeState: 1 }], anchor],
    ['wrong pending id', [{ ...latest, pending: { type: 'gameover', id: 1 } }], anchor],
    ['wrong map', [{ ...latest, mapId: 109 }], anchor],
    ['not at title', [{ ...latest }], anchor],
    ['null anchor', [{ ...latest }], null],
  ]) {
    const seam = receipts === null
      ? rollingSeam([{ ...latest }], { receipts: null })
      : rollingSeam(receipts);
    const target = name === 'not at title'
      ? { ...seam, status: '게임 오버', controls: [] }
      : seam;
    assert.equal(isEnding3CompletionRetained(target, probeAnchor), false, name);
  }
  assert.equal(
    isEnding3CompletionRetained(rollingSeam([anchor, latest], { identity: live, identityPresent: true }), anchor),
    false,
    'lingering live owner',
  );
  assert.equal(isEnding3CompletionRetained(null, anchor), false, 'null seam');
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const seam = titleSeam(receipt);
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending3DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 107') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending3DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending3DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  // (S06-V02: the short-status length rule is obsolete; the inspector
  // case below still pins the retained-site throw.)
  assert.throws(
    () => ending3DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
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
    controls: ['title-any', ...ENDING3_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding3TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING3_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding3CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding3TitleDestination(seam), true);
  assert.equal(isEnding3CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding3CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending3DestinationReadback(seam).includes('"mapId": 107'), 'read seam yields the retained site readback');

  const stuckRecords = [];
  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding3TitleDestination({ page: stuck, record(e) { stuckRecords.push(e); } }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('registry behavior: actual ending0 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-ending0-timeout-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding0Timeout', 'firstChapterMinigame0', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [10] };
  };
  let routeCalls = 0;
  const runFreshEnding0Timeout = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.prefixRun, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.prefixRun(c);
    assert.deepEqual(pre.mapsSeen, [10]);
    return { mapsSeen: [17, 19, 16], endingEvidence: [{ ending: 0 }], marker: 'e0-route' };
  };
  const out = await run(ctx, runFreshEnding0Timeout, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.equal(out.marker, 'e0-route', 'route result preserved by reference');
  assert.deepEqual(out.endingEvidence, [{ ending: 0 }]);
  assert.ok(records.some((e) => e.case === 'fresh-ending0-timeout-native'), 'case recorded');
});

test('registry behavior: actual ending3 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending3-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding3', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding3 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 107], endingEvidence: [{ ending: 3 }], marker: 'e3-route' };
  };
  const out = await run(ctx, runFreshEnding3, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [3], 'only ending 3 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 107]);
  assert.deepEqual(out.endingEvidence, [{ ending: 3 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending3-native'), 'case recorded');
});

test('registry metadata: both new long cases stay declared outside quick', () => {
  const ending0 = cases.find((c) => c.id === 'fresh-ending0-timeout-native');
  const ending3 = cases.find((c) => c.id === 'fresh-chain-ending3-native');
  assert.ok(ending0, 'ending0 case registered');
  assert.ok(ending3, 'ending3 case registered');
  assert.equal(ending0.layer, 'browser-live');
  assert.equal(ending3.layer, 'browser-live');
  assert.deepEqual([...ending0.tags].sort(), ['ending', 'ending0', 'extended', 'timeout'].sort());
  assert.deepEqual([...ending3.tags].sort(), ['chain', 'ending', 'ending3', 'extended', 'second-cycle'].sort());
  assert.equal(ending0.timeoutMs, 1_800_000);
  assert.equal(ending3.timeoutMs, 2_100_000);
});

test('evidence policy: [2,0,0] -> [10,0,0] proves ending 3 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const observed = (before, after) => ({
    eventsJson: [
      '{"traceStep":"fresh-ending3-auto-newcycle"}',
      '{"traceStep":"fresh-ending3-choice-dream-reality"}',
      '{"traceStep":"fresh-ending3-choice-method"}',
      '{"traceStep":"fresh-ending3-choice-wait"}',
      '{"traceStep":"fresh-ending3-terminal-gameover3-ending3"}',
      '{"traceStep":"fresh-ending3-title-destination"}',
    ],
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 107, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const details = {
    coverage: { maps: [105, 106, 0, 1, 2, 3, 4, 107], endings: [3], features: ['second-cycle', 'ending3'] },
    mapsSeen: [105, 106, 0, 1, 2, 3, 4, 107],
    endingEvidence: [{
      ending: 3,
      newgame: {
        action: 'caller fresh ending1 run with automatic next-cycle entry, then the real M4 wait choice to ending3 and the automatic GO3 return to the MAIN title',
        trace: [
          { step: 'fresh-ending3-auto-newcycle', t: 1 },
          { step: 'fresh-ending3-choice-dream-reality', t: 2 },
          { step: 'fresh-ending3-choice-method', t: 3 },
          { step: 'fresh-ending3-choice-wait', t: 4 },
          { step: 'fresh-ending3-terminal-gameover3-ending3', t: 5 },
          { step: 'fresh-ending3-title-destination', t: 6 },
        ],
      },
      terminal: {
        readback: SITE_READBACK,
        boundary: 'title-after-gameover-ending3',
        gameover: { mapId: 107, pending: { type: 'gameover', id: 3 } },
        destination: { status: TITLE_STATUS, controls: [...ENDING3_TITLE_MAIN_CONTROLS] },
      },
      store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 8 },
    }],
  };
  assert.equal((10 & 8), 8, 'ending-3 mask 8 newly set');
  assert.equal((10 & 2), 2, 'ending-1 mask 2 retained');
  assert.equal((10 & 4), 0, 'ending-2 mask 4 absent');
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [10, 0, 0]));
  assert.deepEqual(proven.proven, [3], 'intermediate [2,0,0] -> [10,0,0] proves ending 3');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([10, 0, 0], [10, 0, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
});
