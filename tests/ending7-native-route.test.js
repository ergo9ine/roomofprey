/** Focused ending7 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending7-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 113-step ending7 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - step table: 113 frozen steps n=156..268, opener/answer pairing (8
 *   openers + 9 answers incl. the chained 240->241 select), verified picks
 *   for all nine exact choice branches, transfer row/profile identities,
 *   terminal step 268 (map17->114, pending gameover3, inventory [29]).
 * - exact title `엔딩7 [불신의 끝]`: recorded + deduped; ending1/ending2
 *   text, wrong titles, `엔딩70`, and plain `엔딩7` substrings reject.
 * - native canvas terminal for kind 3 / map114 via the shared
 *   receipt/kind contracts: actually visible canvas, hidden obsolete panel,
 *   zero buttons, exact pending gameover3, one actual successful current
 *   paint receipt (missing/stale/zero/foreign/kind-mismatch receipts,
 *   old-panel shapes, and the retired canary reject).
 * - automatic GO3→MAIN-title destination, monotonic phase-9 completion
 *   retention from the same owner (real kind-3 controller draws), and the
 *   retained GO3 site text as the final readback bound to the retained
 *   GO3 site.
 * - full profile envelope across intermediate/terminal/destination:
 *   exact bytes `[2,0,0]->[130,0,0]`, actual-vs-actual options preservation.
 * - actual `[2,0,0] -> [130,0,0]` (mask 128 new, bit1 retained) through the
 *   unchanged maintained `validateEndingEvidence` policy; preloaded/missing
 *   bits, a wrong bitMask, and a wrong readback all fail there.
 * - prefix contract: missing/non-function/failing/invalid `runFreshEnding1`
 *   callback rejects; a valid prefix return reaches the first observer
 *   boundary exactly once.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   a stubbed route function (same ctx, exact `.run` identity passed
 *   through, one invocation, result/endingEvidence preserved).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING7_BIT_MASK,
  ENDING7_CHOICES,
  ENDING7_CHOICE_TRACE,
  ENDING7_FINAL_NATIVE_STATE,
  ENDING7_GAMEOVER_KIND,
  ENDING7_PROFILE_AFTER,
  ENDING7_PROFILE_BEFORE,
  ENDING7_PROFILE_ENDINGS,
  ENDING7_PROFILE_OPTIONS,
  ENDING7_TERMINAL_EVENTS,
  ENDING7_TERMINAL_INVENTORY,
  ENDING7_TERMINAL_MAP,
  ENDING7_TERMINAL_QUEST,
  ENDING7_TEXT,
  ENDING7_TITLE_MAIN_CONTROLS,
  RETIRED_OFFER_CANARY,
  awaitEnding7TitleDestination,
  buildEnding7Evidence,
  ending7DestinationReadback,
  ending7VerifiedPick,
  isEnding7ChoiceBody,
  isEnding7CompletionRetained,
  isEnding7OptionsPreserved,
  isEnding7ProfileEnvelope,
  isEnding7ReceiptCurrent,
  isEnding7TerminalInventory,
  isEnding7TerminalReady,
  isEnding7TitleDestination,
  latestEnding7CompletionReceipt,
  noteEnding7Sighting,
  pairEnding7ChoiceSteps,
  readEnding7CompletionSeam,
  runFreshEnding7,
} from './headless/fresh-ending7-route.mjs';
import { ENDING7_NEW_STEPS, ENDING7_PREFIX_ACTIONS } from './headless/fresh-ending7-data.mjs';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending7DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 114, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending7DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING7_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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

test('step table: 113 frozen actions n=156..268 after the 155-action prefix', () => {
  assert.equal(ENDING7_PREFIX_ACTIONS, 155);
  assert.equal(ENDING7_NEW_STEPS.length, 113);
  assert.deepEqual(ENDING7_NEW_STEPS.map((s) => s.n), Array.from({ length: 113 }, (_, i) => 156 + i));
  assert.ok(Object.isFrozen(ENDING7_NEW_STEPS), 'step table frozen');
  const terminal = ENDING7_NEW_STEPS[ENDING7_NEW_STEPS.length - 1];
  assert.equal(terminal.n, 268);
  assert.equal(terminal.mapId, 17);
  assert.equal(terminal.after.mapId, 114);
  assert.equal(terminal.wait, 'gameover');
  assert.deepEqual(terminal.pend, { type: 'gameover', id: 3 });
  assert.deepEqual([...terminal.after.inv], [29]);
});

test('choice pairing: 8 openers + 9 answers incl. the chained 240->241 select', () => {
  const pairs = pairEnding7ChoiceSteps(ENDING7_NEW_STEPS);
  assert.equal(pairs.length, 9);
  assert.deepEqual(pairs.map((p) => p.answerN), [159, 185, 193, 209, 236, 240, 241, 254, 256]);
  assert.deepEqual(pairs.map((p) => p.openN), [158, 184, 192, 208, 235, 239, 240, 253, 255]);
  const chained = pairs.find((p) => p.answerN === 241);
  assert.equal(chained.chained, true, '241 answers the chained select opened by 240');
  assert.ok(pairs.filter((p) => !p.chained).every((p) => p.chained === false));
  assert.throws(() => pairEnding7ChoiceSteps([{ n: 1, select: { body: 1, labels: ['a'], pick: null } }]), /opener n=1 must be followed/);
  assert.throws(
    () => pairEnding7ChoiceSteps([
      { n: 1, select: { body: 64, labels: ['이건 꿈이다', '아니, 현실이다'], pick: null } },
      { n: 2, choice: 0, select: { body: 64, labels: ['이건 꿈이다', '아니, 현실이다'], pick: 0 } },
    ]),
    /pick matches the verified route/,
  );
});

test('all nine exact choice branches carry the verified picks', () => {
  assert.equal(ENDING7_TEXT, '엔딩7 [불신의 끝]');
  const seen = {};
  for (const step of ENDING7_NEW_STEPS) {
    if (step.choice == null) continue;
    seen[step.n] = step.select.labels[step.select.pick];
  }
  assert.deepEqual(seen, {
    159: '아니, 현실이다',
    185: '살해 방법',
    193: '다음방으로 이동',
    209: '선호의 수상한 행동',
    236: '범인은 외부인',
    240: '그렇다고 생각한다',
    241: '자리를 지켰다',
    254: '아직은 모른다',
    256: '이야기하지 않는다',
  });
  assert.deepEqual([...ENDING7_CHOICES.dreamReality.labels], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(ending7VerifiedPick(['이건 꿈이다', '아니, 현실이다']), '아니, 현실이다');
  assert.equal(ending7VerifiedPick(['선호를 결박한다', '아직은 모른다', '사실 내가 범인']), '아직은 모른다');
  assert.equal(ending7VerifiedPick(['이야기한다', '이야기하지 않는다']), '이야기하지 않는다');
  assert.equal(ending7VerifiedPick(['통로 쪽을 살폈다', '자리를 지켰다']), '자리를 지켰다');
  assert.throws(() => ending7VerifiedPick(['unknown']), /unknown choice labels/);
  assert.equal(Object.keys(ENDING7_CHOICE_TRACE).length, 9, 'every answer step owns a trace tag');
  assert.equal(isEnding7ChoiceBody({ bodyTextId: 52 }, 52), true);
  assert.equal(isEnding7ChoiceBody({ bodyTextId: 12 }, 52), false, 'cross-step body fails');
  assert.equal(isEnding7ChoiceBody(null, 52), false, 'missing select fails');
});

test('transfer row/profile identities used by the new route', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  const transfers = ENDING7_NEW_STEPS.filter((s) => s.transfer || s.transferRow != null);
  assert.deepEqual(transfers.map((s) => s.n), [161, 169, 180, 190, 192]);
  assert.deepEqual(transfers.map((s) => s.transfer?.row ?? s.transferRow), [0, 0, 2, 20, 20]);
  assert.deepEqual(transfers.map((s) => s.transfer?.item ?? s.use), [0, 6, 11, 15, 16]);
});

test('exact title recorded + deduped; wrong titles and 엔딩70 reject', () => {
  const seen = [];
  const key = noteEnding7Sighting(seen, 'prefix }엔딩7 [불신의 끝]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding7Sighting(seen, 'prefix }엔딩7 [불신의 끝]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending2 text', '엔딩2 [시작되는 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending7 title', '엔딩7 [다른 제목]'],
    ['ending70', '엔딩70 [불신의 끝]'],
    ['plain substring', '엔딩7 불신의 끝'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding7Sighting([], text), null, name);
  }
});

test('terminal oracles: site, banks, inventory', () => {
  assert.equal(ENDING7_TERMINAL_MAP, 114);
  assert.equal(ENDING7_GAMEOVER_KIND, 3);
  assert.deepEqual([...ENDING7_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING7_PROFILE_AFTER], [130, 0, 0]);
  assert.equal(ENDING7_BIT_MASK, 128);
  assert.equal((130 & 128), 128, 'ending-7 mask 128 newly set');
  assert.equal((130 & 2), 2, 'ending-1 mask 2 retained');
  assert.deepEqual({ ...ENDING7_TERMINAL_EVENTS }, { 71: 1, 72: 0, 73: 0, 74: 0 });
  assert.deepEqual({ ...ENDING7_TERMINAL_QUEST }, { 18: 1, 20: 0, 21: 1 });
  assert.deepEqual([...ENDING7_TERMINAL_INVENTORY], [29]);
  assert.equal(isEnding7TerminalInventory([29]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [29, 28]],
    ['duplicate', [29, 29]],
    ['wrong single', [28]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding7TerminalInventory(types), false, name);
  }
  assert.equal(RETIRED_OFFER_CANARY, '메뉴로');
});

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
    mapId: 114,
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
    mapId: 114,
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
    mapId: 114,
    wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
    identity: live,
    receipt,
    ...overrides,
  };
}

test('native canvas terminal accepted; old panel/missing/stale/foreign/kind mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding7ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding7TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding7ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding7ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding7ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(
    isEnding7ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding7ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding7ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding7ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [RETIRED_OFFER_CANARY],
    mapId: 114,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding7TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding7TerminalReady(terminalUi(live, receipt, { buttons: [RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding7TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding7TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding7TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

test('profile envelope: exact v1 shape passes; altered/missing/truncated fail', () => {
  assert.equal(ENDING7_PROFILE_OPTIONS, 5);
  assert.equal(ENDING7_PROFILE_ENDINGS, 3);
  assert.equal(isEnding7ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding7ProfileEnvelope(fullProfile([130, 0, 0], [5, 0, 0, 3, 0])), true);
  for (const [name, value] of [
    ['null', null],
    ['missing format', { version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }],
    ['wrong version', { ...fullProfile([2, 0, 0]), version: 2 }],
    ['truncated options', { ...fullProfile([2, 0, 0]), options: [1, 1, 1] }],
    ['truncated endings', { ...fullProfile([2, 0, 0]), endings: [130, 0] }],
    ['non-u8 byte', { ...fullProfile([2, 0, 0]), endings: [130, 0, 256] }],
  ]) {
    assert.equal(isEnding7ProfileEnvelope(value), false, name);
  }
  assert.equal(isEnding7OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding7OptionsPreserved([1, 1, 1, 1, 1], [1, 1, 1, 1, 2]), false, 'single option changed');
  assert.equal(isEnding7OptionsPreserved(null, [1, 1, 1, 1, 1]), false, 'missing before');
  assert.equal(isEnding7TitleDestination({ status: TITLE_STATUS, controls: ['title-any', ...ENDING7_TITLE_MAIN_CONTROLS] }), true);
  assert.equal(isEnding7TitleDestination({ status: TITLE_STATUS, controls: ['title-any'] }), false, 'splash only fails');
  assert.equal(isEnding7TitleDestination({ status: '게임 오버', controls: [...ENDING7_TITLE_MAIN_CONTROLS] }), true, 'stale status ignored: mounted MAIN controls decide');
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

function rollingSeam(receipts, overrides = {}) {
  return {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING7_TITLE_MAIN_CONTROLS],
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
    nativeState: ENDING7_FINAL_NATIVE_STATE,
    revision: anchor.revision + bumps,
    generation: anchor.generation + bumps,
    paintSerial: anchor.paintSerial + bumps,
    paintedAt: anchor.paintedAt + clockDeltaMs,
  };
}

test('completion retention: real 151-draw rolling history passes with the early anchor out of window', () => {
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
    mapId: 114,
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
  const exposed10 = history.slice(-20).slice(-10);
  assert.equal(exposed10.length, 10);
  assert.ok(!exposed10.includes(first), 'early anchor legitimately gone from the exposed window');
  assert.equal(latestEnding7CompletionReceipt({ receipts: exposed10 }), lastDraw, 'latest accessor returns the actual final');
  const seam = rollingSeam(exposed10);
  assert.equal(isEnding7CompletionRetained(seam, first), true, 'monotonic phase-9 latest from the same owner passes');
  assert.equal(ENDING7_FINAL_NATIVE_STATE, 9, 'last painted native phase is 9');
});

test('completion retention negatives: foreign latest, regressed counters, wrong phase/map, lingering owner', () => {
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = phase9Final(anchor);
  assert.equal(isEnding7CompletionRetained(rollingSeam([anchor, latest]), anchor), true, 'control passes');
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
    ['zero paintedAt', [{ ...latest, paintedAt: 0 }], anchor],
    ['wrong final phase 8', [{ ...latest, nativeState: 8 }], anchor],
    ['wrong pending id', [{ ...latest, pending: { type: 'gameover', id: 1 } }], anchor],
    ['wrong map', [{ ...latest, mapId: 107 }], anchor],
    ['not at title', [{ ...latest }], anchor],
    ['null anchor', [{ ...latest }], null],
  ]) {
    const seam = receipts === null
      ? rollingSeam([{ ...latest }], { receipts: null })
      : rollingSeam(receipts);
    const target = name === 'not at title'
      ? { ...seam, status: '게임 오버', controls: [] }
      : seam;
    assert.equal(isEnding7CompletionRetained(target, probeAnchor), false, name);
  }
  assert.equal(
    isEnding7CompletionRetained(rollingSeam([anchor, latest], { identity: live, identityPresent: true }), anchor),
    false,
    'lingering live owner',
  );
  assert.equal(isEnding7CompletionRetained(null, anchor), false, 'null seam');
});

test('destination readback: retained GO3 site text, never the status line', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING7_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([receipt], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [receipt],
    identity: null,
    identityPresent: false,
  };
  assert.ok(seam.inspectorFull.includes('"wait": "gameover"'), 'retained receipt text is present but NOT the final readback');
  const siteReadback = ending7DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 114') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending7DestinationReadback(null), /completion seam required/);
  assert.throws(
    () => ending7DestinationReadback({ ...seam, controls: ['title-any'] }),
    /MAIN title destination/,
    'splash controls cannot supply the final readback',
  );
  assert.throws(
    () => ending7DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }),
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
    controls: ['title-any', ...ENDING7_TITLE_MAIN_CONTROLS],
    receipts: [retained, latest],
    identity: undefined,
  });
  const ctx = { page, record(e) { records.push(e); } };
  const { destination, stable } = await awaitEnding7TitleDestination(ctx, 'fixture-title', { timeoutMs: 5000 });
  assert.equal(destination.status, TITLE_STATUS);
  assert.ok(ENDING7_TITLE_MAIN_CONTROLS.every((id) => destination.controls.includes(id)));
  assert.equal(stable.status, TITLE_STATUS, 'stable followup still at the title');
  assert.ok(records.some((e) => e.titleDestination === 'fixture-title'), 'destination recorded');
  const seam = await readEnding7CompletionSeam(page);
  assert.equal(seam.status, TITLE_STATUS, 'seam reader observes the title status');
  assert.equal(isEnding7TitleDestination(seam), true);
  assert.equal(isEnding7CompletionRetained(seam, receipt), true, 'seam completes monotonically with no owner');
  assert.deepEqual(latestEnding7CompletionReceipt(seam), latest, 'latest accessor returns the phase-9 final');
  assert.ok(ending7DestinationReadback(seam).includes('"mapId": 114'), 'read seam yields the retained site readback');

  const stuck = fixtureCompletionPage({ status: '게임 오버', controls: null, receipts: [retained], identity: live });
  await assert.rejects(
    () => awaitEnding7TitleDestination({ page: stuck, record() {} }, 'fixture-stuck', { timeoutMs: 250 }),
    /automatic GO3 title return/,
    'never-completing GO fails instead of passing',
  );
});

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding7(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding7(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding7(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding7(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding7(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding7(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('evidence policy: [2,0,0] -> [130,0,0] proves ending 7 at the title destination', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending7-auto-newcycle',
    'fresh-ending7-choice-dream-reality',
    'fresh-ending7-choice-method',
    'fresh-ending7-choice-wait-move',
    'fresh-ending7-choice-suspicion',
    'fresh-ending7-choice-culprit',
    'fresh-ending7-choice-think',
    'fresh-ending7-choice-passage',
    'fresh-ending7-choice-bind',
    'fresh-ending7-choice-tell',
    'fresh-ending7-terminal-gameover3-ending7',
    'fresh-ending7-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 114, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const trace = traceSteps.map((step, i) => ({ step, t: i + 1 }));
  const details = {
    coverage: { maps: [105, 106, 0, 7, 14, 15, 16, 17, 114], endings: [7], features: ['second-cycle', 'ending7'] },
    mapsSeen: [105, 106, 0, 7, 14, 15, 16, 17, 114],
    endingEvidence: [buildEnding7Evidence({
      trace,
      readback: SITE_READBACK,
      sighting: `}엔딩7 [불신의 끝]& sighted`,
      receipt: { kind: 3, mapId: 114 },
      identity: { kind: 3, mapId: 114 },
      latest: { kind: 3, mapId: 114 },
      destination: { status: TITLE_STATUS, controls: [...ENDING7_TITLE_MAIN_CONTROLS] },
    })],
  };
  const entry = details.endingEvidence[0];
  assert.equal(entry.ending, 7);
  assert.equal(entry.store.key, 'roomofprey.profile');
  assert.equal(entry.store.path, 'endings.0');
  assert.equal(entry.store.bitMask, 128);
  assert.equal(entry.terminal.boundary, 'title-after-gameover-ending7');
  assert.equal((130 & 128), 128, 'ending-7 mask 128 newly set');
  assert.equal((130 & 2), 2, 'ending-1 mask 2 retained');
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [130, 0, 0]));
  assert.deepEqual(proven.proven, [7], 'intermediate [2,0,0] -> [130,0,0] proves ending 7');
  assert.deepEqual(proven.unproven, []);
  const preloaded = validateEndingEvidence(details, observed([130, 0, 0], [130, 0, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const missing = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 0]));
  assert.deepEqual(missing.proven, [], 'missing end bit never proves');
  const wrongMask = validateEndingEvidence({
    ...details,
    endingEvidence: [{ ...entry, store: { ...entry.store, bitMask: 8 } }],
  }, observed([2, 0, 0], [130, 0, 0]));
  assert.deepEqual(wrongMask.proven, [], 'wrong bit mask never proves ending 7');
  const wrongReadback = validateEndingEvidence({
    ...details,
    endingEvidence: [{ ...entry, terminal: { ...entry.terminal, readback: '엔딩7 [가짜 제목]' } }],
  }, observed([2, 0, 0], [130, 0, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves ending 7');
  assert.throws(() => buildEnding7Evidence({ trace: [{ step: 'only-one', t: 1 }], readback: SITE_READBACK }), /at least 2 steps/);
  assert.throws(() => buildEnding7Evidence({ trace, readback: 'short' }), /retained GO3 site/);
  assert.throws(() => buildEnding7Evidence({ trace, readback: '"wait": "gameover"' }), /retained GO3 site/);
  assert.throws(() => buildEnding7Evidence({ trace, readback: '게임 오버' }), /retained GO3 site/);
});

test('registry behavior: actual ending7 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending7-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding7', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding7 = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 114], endingEvidence: [{ ending: 7 }], marker: 'e7-route' };
  };
  const out = await run(ctx, runFreshEnding7, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [7], 'only ending 7 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 114]);
  assert.deepEqual(out.endingEvidence, [{ ending: 7 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending7-native'), 'case recorded');
});

test('registry metadata: ending7 chain case stays declared outside quick', () => {
  const ending7 = cases.find((c) => c.id === 'fresh-chain-ending7-native');
  assert.ok(ending7, 'ending7 case registered');
  assert.equal(ending7.layer, 'browser-live');
  assert.deepEqual([...ending7.tags].sort(), ['chain', 'ending', 'ending7', 'extended', 'second-cycle'].sort());
  assert.equal(ending7.timeoutMs, 2_400_000);
  const haystack = `${ending7.id} ${ending7.title} ${(ending7.tags || []).join(' ')}`;
  assert.ok(!/boot|remount|fixture/.test(haystack), 'quick filter must not match the ending7 chain case');
});
