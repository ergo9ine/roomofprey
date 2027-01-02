// Consolidated unit suite (5 source files): tests/unit/rop1/rop1-routes-endings-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { cases } from '../../headless/cases.mjs';
import { ENDING1_ROUTE } from '../../headless/fresh-ending1-data.mjs';
import { runEnding1Steps, runFreshEnding1, selectEnding1Steps } from '../../headless/fresh-ending1-driver.mjs';
import { ENDING6_PROFILE_AFTER, ENDING6_PROFILE_BEFORE, ENDING6_ROUTE, ENDING6_TERMINAL } from '../../headless/fresh-ending6-data.mjs';
import { ENDING6_AGREE_LABELS, ENDING6_AGREE_PICK, ENDING6_AISLE_LABELS, ENDING6_AISLE_PICK, ENDING6_CHAIN_TIMEOUT_MS, ENDING6_CLICK_MARGIN, ENDING6_CULPRIT_LABELS, ENDING6_CULPRIT_PICK, ENDING6_DREAM_LABELS, ENDING6_DREAM_PICK, ENDING6_FINAL_NATIVE_STATE, ENDING6_METHOD_LABELS, ENDING6_METHOD_PICK, ENDING6_NEXT_LABELS, ENDING6_NEXT_PICK, ENDING6_PROFILE_ENDINGS, ENDING6_PROFILE_OPTIONS, ENDING6_RETIRED_OFFER_CANARY, ENDING6_SELF_LABELS, ENDING6_SELF_PICK, ENDING6_SUNHO_LABELS, ENDING6_SUNHO_PICK, ENDING6_TERMINAL_CHOICE_N, ENDING6_TERMINAL_EVENTS, ENDING6_TERMINAL_QUEST, ENDING6_TEXT, ENDING6_TITLE_MAIN_CONTROLS, ending6ChoiceTraceName, ending6DestinationReadback, ending6NativeOf, isEnding6ChoiceBody, isEnding6CompletionRetained, isEnding6Interior, isEnding6OptionsPreserved, isEnding6ProfileEnvelope, isEnding6ProfileTransition, isEnding6ReceiptCurrent, isEnding6TerminalInventory, isEnding6TerminalReady, isEnding6TitleDestination, latestEnding6CompletionReceipt, noteEnding6Sighting, runFreshEnding6 } from '../../headless/fresh-ending6-route.mjs';
import { ENDING7_NEW_STEPS, ENDING7_PREFIX_ACTIONS } from '../../headless/fresh-ending7-data.mjs';
import { awaitEnding7TitleDestination, buildEnding7Evidence, ENDING7_BIT_MASK, ENDING7_CHOICE_TRACE, ENDING7_CHOICES, ENDING7_FINAL_NATIVE_STATE, ENDING7_GAMEOVER_KIND, ENDING7_PROFILE_AFTER, ENDING7_PROFILE_BEFORE, ENDING7_PROFILE_ENDINGS, ENDING7_PROFILE_OPTIONS, ENDING7_TERMINAL_EVENTS, ENDING7_TERMINAL_INVENTORY, ENDING7_TERMINAL_MAP, ENDING7_TERMINAL_QUEST, ENDING7_TEXT, ENDING7_TITLE_MAIN_CONTROLS, ending7DestinationReadback, ending7VerifiedPick, isEnding7ChoiceBody, isEnding7CompletionRetained, isEnding7OptionsPreserved, isEnding7ProfileEnvelope, isEnding7ReceiptCurrent, isEnding7TerminalInventory, isEnding7TerminalReady, isEnding7TitleDestination, latestEnding7CompletionReceipt, noteEnding7Sighting, pairEnding7ChoiceSteps, readEnding7CompletionSeam, RETIRED_OFFER_CANARY as __imp_0_RETIRED_OFFER_CANARY, runFreshEnding7 } from '../../headless/fresh-ending7-route.mjs';
import { ENDING8_SOURCE, ENDING8_STEP127, ENDING8_TEXT } from '../../headless/fresh-ending8-data.mjs';
import { buildEnding8Evidence, isEnding8CountdownReset, isEnding8NativeTerminalReady, isEnding8ProfileTransition, isEnding8TimeoutTerminalSnap, isEnding8WatchMap, noteEnding8Sighting, verifyEnding8SourceBinding } from '../../headless/fresh-ending8-route.mjs';
import { ENDING9_ROUTE, ENDING9_TERMINAL } from '../../headless/fresh-ending9-data.mjs';
import { awaitEnding9TitleDestination, BELIEVE_CHOICE_LABELS, BELIEVE_CHOICE_PICK, BIND_CHOICE_LABELS, BIND_CHOICE_PICK, buildEnding9Evidence, CULPRIT_CHOICE_LABELS, CULPRIT_CHOICE_PICK, DREAM_REALITY_LABELS, DREAM_REALITY_PICK, ENDING9_CHAIN_TIMEOUT_MS, ENDING9_CHOICE_SITES, ENDING9_FINAL_NATIVE_STATE, ENDING9_HANDOFF_META, ENDING9_PROFILE_ENDINGS, ENDING9_PROFILE_OPTIONS, ENDING9_TERMINAL_EVENTS, ENDING9_TERMINAL_MAP, ENDING9_TERMINAL_QUEST, ENDING9_TEXT, ENDING9_TITLE_MAIN_CONTROLS, ending9ChoiceSite, ending9DestinationReadback, FOLLOW_CHOICE_LABELS, FOLLOW_CHOICE_PICK, isEnding9ChoiceBody, isEnding9CompletionRetained, isEnding9OptionsPreserved, isEnding9ProfileEnvelope, isEnding9ReceiptCurrent, isEnding9TerminalInventory, isEnding9TerminalReady, isEnding9TitleDestination, latestEnding9CompletionReceipt, METHOD_TRACE_LABELS, METHOD_TRACE_PICK, noteEnding9Sighting, PILLAR_CHOICE_LABELS, PILLAR_CHOICE_PICK, PRESS_CHOICE_LABELS, PRESS_CHOICE_PICK, readEnding9CompletionSeam, RETIRED_OFFER_CANARY as __imp_1_RETIRED_OFFER_CANARY, runFreshEnding9, TALE_CHOICE_LABELS, TALE_CHOICE_PICK, WAIT_MOVE_LABELS, WAIT_MOVE_PICK } from '../../headless/fresh-ending9-route.mjs';
import { eventBit, switch2bit } from '../../headless/helpers.mjs';
import { CHARACTERS } from '../../headless/routes-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/ending6-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending6-native-route", async () => {
/** Focused ending6 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending6-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 99-step ending6 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding6` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once (missing/non-function/failing
 *   prefix rejects; a valid prefix return reaches the first observer
 *   boundary exactly once).
 * - step selection: 99 frozen steps n=156..254 contiguous; every select
 *   step carries the exact body/labels/pick; the eight answered picks are
 *   the exact labels (dream-reality second, method first, next FIRST away
 *   from the ending3 alternate, sunho first, culprit first, agree first,
 *   aisle second, self third); transfer rows map to CHARACTERS profiles.
 * - exact title `엔딩6 [그게 나야]`: recorded + deduped; ending1/ending2/
 *   ending3 text, wrong titles, and plain `엔딩6` substrings reject.
 * - native canvas terminal for kind 3 / map112: actually visible canvas,
 *   hidden obsolete panel, zero buttons, exact pending gameover3, one
 *   actual successful current paint receipt bound to the same-observation
 *   identity (missing/stale/zero/foreign/kind/map mismatches reject).
 * - profile bank transition [2,0,0] -> [66,0,0] (mask 64 new, bit1
 *   retained, mask 4 absent); wrong-bit/preloaded/missing cases fail; the
 *   actual final evidence object proves ending 6 through the unchanged
 *   maintained `validateEndingEvidence` policy while a wrong end bit and a
 *   wrong readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel (same ctx,
 *   exact `.run` identity passed through, one invocation, result preserved).
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending6DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 112, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending6DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING6_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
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
    mapId: 112,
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
    mapId: 112,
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
    mapId: 112,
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
  await assert.rejects(() => runFreshEnding6(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding6(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding6(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding6(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding6(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding6(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 99 frozen steps 156..254 with exact select identities', () => {
  assert.equal(ENDING6_ROUTE.length, 99, 'new second-cycle actions');
  assert.deepEqual(ENDING6_ROUTE.map((s) => s.n), Array.from({ length: 99 }, (_, i) => 156 + i), 'contiguous n');
  assert.ok(ENDING6_ROUTE.every((s) => Object.isFrozen(s)), 'every step frozen');
  const byN = (n) => ENDING6_ROUTE.find((s) => s.n === n);
  // To-select steps stop at the select (pick null); answers carry the pick.
  for (const n of [158, 184, 192, 208, 235, 239, 253]) {
    assert.equal(byN(n).select.pick, null, `step ${n} stops at the select`);
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
  }
  assert.deepEqual([byN(158).select.body, byN(159).select.body], [64, 64]);
  assert.equal(byN(159).select.labels[byN(159).select.pick], ENDING6_DREAM_PICK);
  assert.equal(ENDING6_DREAM_PICK, '아니, 현실이다');
  assert.deepEqual([...ENDING6_DREAM_LABELS], ['이건 꿈이다', '아니, 현실이다']);
  assert.equal(byN(185).select.labels[byN(185).select.pick], ENDING6_METHOD_PICK);
  assert.equal(ENDING6_METHOD_PICK, '살해 방법');
  // Ending6 takes the FIRST M4 option, away from the ending3 alternate.
  assert.equal(byN(193).select.labels[byN(193).select.pick], ENDING6_NEXT_PICK);
  assert.equal(ENDING6_NEXT_PICK, '다음방으로 이동');
  assert.deepEqual([...ENDING6_NEXT_LABELS], ['다음방으로 이동', '확인까지 기다린다']);
  assert.equal(byN(209).select.labels[byN(209).select.pick], ENDING6_SUNHO_PICK);
  assert.equal(byN(236).select.labels[byN(236).select.pick], ENDING6_CULPRIT_PICK);
  assert.equal(byN(240).select.labels[byN(240).select.pick], ENDING6_AGREE_PICK);
  assert.equal(byN(241).select.labels[byN(241).select.pick], ENDING6_AISLE_PICK);
  assert.equal(ENDING6_AISLE_PICK, '자리를 지켰다');
  assert.equal(byN(254).select.labels[byN(254).select.pick], ENDING6_SELF_PICK);
  assert.equal(ENDING6_SELF_PICK, '사실 내가 범인');
  assert.deepEqual([...ENDING6_SELF_LABELS], ['선호를 결박한다', '아직은 모른다', '사실 내가 범인']);
  assert.equal(ENDING6_TERMINAL_CHOICE_N, 254);
  assert.deepEqual(byN(254).pend, { type: 'gameover', id: 3 }, 'terminal choice carries the GO3 pending oracle');
  // Body/pick cross-checks through the real predicate.
  assert.equal(isEnding6ChoiceBody({ bodyTextId: 64 }, 64), true);
  assert.equal(isEnding6ChoiceBody({ bodyTextId: 52 }, 52), true);
  assert.equal(isEnding6ChoiceBody({ bodyTextId: 57 }, 52), false, 'wrong body fails');
  assert.equal(isEnding6ChoiceBody(null, 64), false, 'missing select fails');
  // Trace names cover all eight answered choices, nothing else.
  for (const n of [159, 185, 193, 209, 236, 240, 241, 254]) {
    assert.ok(typeof ending6ChoiceTraceName(n) === 'string' && ending6ChoiceTraceName(n).length > 0, `trace name for ${n}`);
  }
  assert.equal(ending6ChoiceTraceName(158), null, 'to-select inspect has no trace name');
  assert.equal(ending6ChoiceTraceName(999), null, 'unknown step has no trace name');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[2].profile, 2, 'row 2 maps to profile 2');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  const byN = (n) => ENDING6_ROUTE.find((s) => s.n === n);
  assert.deepEqual([byN(161).action.transfer.item, byN(161).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(161).expUse, [0, 0, 1]);
  assert.deepEqual(byN(180).expUse, [11, 1, 2]);
  assert.deepEqual(byN(190).expUse, [15, 1, 7]);
  assert.equal(byN(192).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.deepEqual(byN(192).expInv, [12], 'item-16 consumption leaves exact [12] at the select');
});

test('terminal identity: M112 GO3 with the exact bank oracles', () => {
  assert.equal(ENDING6_TEXT, '엔딩6 [그게 나야]');
  assert.deepEqual(
    { mapId: ENDING6_TERMINAL.mapId, gameoverKind: ENDING6_TERMINAL.gameoverKind, opcode54Operand: ENDING6_TERMINAL.opcode54Operand },
    { mapId: 112, gameoverKind: 3, opcode54Operand: 6 },
  );
  assert.ok(String(ENDING6_TERMINAL.endingText).includes(ENDING6_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual({ ...ENDING6_TERMINAL_EVENTS }, { 52: 0, 53: 0, 54: 1, 56: 1, 57: 1, 58: 1 });
  assert.deepEqual({ ...ENDING6_TERMINAL_QUEST }, { 17: 0, 18: 0, 19: 1 });
  const terminal = bankSnap({ 54: 1, 56: 1, 57: 1, 58: 1 }, { 17: 0, 18: 0, 19: 1 });
  for (const [id, want] of Object.entries(ENDING6_TERMINAL_EVENTS)) {
    assert.equal(eventBit(terminal, Number(id)), want, `terminal event ${id}`);
  }
  for (const [id, want] of Object.entries(ENDING6_TERMINAL_QUEST)) {
    assert.equal(switch2bit(terminal, 'quest', Number(id)), want, `terminal quest ${id}`);
  }
  assert.deepEqual([...ENDING6_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING6_PROFILE_AFTER], [66, 0, 0]);
  assert.equal(isEnding6TerminalInventory([26]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [26, 12]],
    ['duplicate', [26, 26]],
    ['wrong single', [12]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding6TerminalInventory(types), false, name);
  }
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding6Sighting(seen, 'prefix }엔딩6 [그게 나야]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding6Sighting(seen, 'prefix }엔딩6 [그게 나야]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending6 title', '엔딩6 [다른 제목]'],
    ['plain substring', '엔딩6 그게 나야'],
    ['bare number', '엔딩6'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding6Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding6ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding6TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding6ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding6ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding6ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding6ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding6ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding6ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding6ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding6ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: [ENDING6_RETIRED_OFFER_CANARY],
    mapId: 112,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding6TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding6TerminalReady(terminalUi(live, receipt, { buttons: [ENDING6_RETIRED_OFFER_CANARY] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding6TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding6TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  // Ending3's own terminal shape must not pass the ending6 consumer.
  const e107Live = liveIdentity({ mapId: 107 });
  const e107Receipt = paintReceipt(e107Live, { mapId: 107 });
  assert.equal(isEnding6TerminalReady(terminalUi(e107Live, e107Receipt, { mapId: 107 })), false, 'map107 terminal rejected');
  assert.equal(isEnding6TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the bit-6 bank transition', () => {
  assert.equal(ENDING6_PROFILE_OPTIONS, 5);
  assert.equal(ENDING6_PROFILE_ENDINGS, 3);
  assert.equal(isEnding6ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding6ProfileEnvelope(fullProfile([66, 0, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding6ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding6ProfileEnvelope(fullProfile([66, 0])), false, 'truncated endings');
  assert.equal(isEnding6OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding6OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  assert.equal(isEnding6ProfileTransition([2, 0, 0], [66, 0, 0]), true, 'bit 6 newly set, ending-1 retained');
  for (const [name, before, after] of [
    ['wrong bit (ending3 mask)', [2, 0, 0], [10, 0, 0]],
    ['wrong bit (ending2 mask)', [2, 0, 0], [6, 0, 0]],
    ['preloaded bit 6', [66, 0, 0], [66, 0, 0]],
    ['missing end bit', [2, 0, 0], [2, 0, 0]],
    ['sibling bit dropped', [2, 0, 0], [64, 0, 0]],
    ['foreign byte change', [2, 0, 0], [66, 1, 0]],
    ['malformed bank', [2, 0], [66, 0, 0]],
    ['null banks', null, [66, 0, 0]],
  ]) {
    assert.equal(isEnding6ProfileTransition(before, after), false, name);
  }
});

test('title destination and completion retention bind the M112 GO3 owner', () => {
  assert.deepEqual([...ENDING6_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', ...ENDING6_TITLE_MAIN_CONTROLS] };
  assert.equal(isEnding6TitleDestination(title), true);
  assert.equal(isEnding6TitleDestination({ status: TITLE_STATUS, controls: ['title-any'] }), false, 'splash only');
  assert.equal(isEnding6TitleDestination({ status: '게임 오버', controls: [...ENDING6_TITLE_MAIN_CONTROLS] }), true, 'stale status ignored: mounted MAIN controls decide');
  // (Same S06 rule: a missing status changes nothing either.)
  assert.equal(isEnding6TitleDestination({ status: null, controls: [...ENDING6_TITLE_MAIN_CONTROLS] }), true);
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = { ...anchor, nativeState: ENDING6_FINAL_NATIVE_STATE, revision: 14, generation: 15, paintSerial: 12, paintedAt: PAINTED_AT + 5000 };
  assert.equal(ENDING6_FINAL_NATIVE_STATE, 9);
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING6_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([latest], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [anchor, latest],
    identity: null,
    identityPresent: false,
  };
  assert.equal(isEnding6CompletionRetained(seam, anchor), true);
  assert.deepEqual(latestEnding6CompletionReceipt(seam), latest);
  assert.equal(latestEnding6CompletionReceipt({ receipts: [] }), null, 'empty receipts');
  assert.equal(isEnding6CompletionRetained({ ...seam, receipts: [anchor] }, anchor), false, 'early-only receipt is no completion');
  const siteReadback = ending6DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 112') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending6DestinationReadback({ ...seam, controls: ['title-any'] }), /MAIN title destination/);
  assert.throws(() => ending6DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }), /retained GO3 site/);
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING6_CLICK_MARGIN, 15);
  // fe6-238 precedent: world (331,122) at camera (91,0) maps to native
  // x=240 exactly (the canvas edge), where the click never starts an action.
  assert.deepEqual(ending6NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding6Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding6Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding6Interior({ x: 226, y: 200 }), false, 'one px past the margin still rejects');
  assert.equal(isEnding6Interior({ x: 120, y: 52 }), false, 'top playable edge rejects');
  assert.equal(isEnding6Interior({ x: 120, y: 67 }), true, 'playable top margin passes');
  assert.equal(isEnding6Interior({ x: 120, y: 348 }), false, 'bottom playable edge rejects');
  assert.equal(isEnding6Interior(null), false, 'missing point rejects');
  assert.equal(isEnding6Interior({ x: NaN, y: 200 }), false, 'non-finite rejects');
  // Missing camera/origin default to zero (same contract as the driver).
  assert.deepEqual(ending6NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending6 case registered with the 2400s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending6-native');
  assert.ok(c, 'ending6 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending6', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 2_400_000);
  assert.equal(c.timeoutMs, ENDING6_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending6 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending6-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding6', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding6Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 112], endingEvidence: [{ ending: 6 }], marker: 'e6-route' };
  };
  const out = await run(ctx, runFreshEnding6Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [6], 'only ending 6 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 112]);
  assert.deepEqual(out.endingEvidence, [{ ending: 6 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending6-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [66,0,0] proves ending 6; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending6-auto-newcycle',
    'fresh-ending6-choice-dream-reality',
    'fresh-ending6-choice-method',
    'fresh-ending6-choice-next',
    'fresh-ending6-choice-sunho',
    'fresh-ending6-choice-culprit',
    'fresh-ending6-choice-agree',
    'fresh-ending6-choice-aisle',
    'fresh-ending6-choice-self',
    'fresh-ending6-terminal-gameover3-ending6',
    'fresh-ending6-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 112, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 6,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real M112 self-accusation choice to ending6 and the automatic GO3 return to the MAIN title',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending6',
      gameover: { mapId: 112, pending: { type: 'gameover', id: 3 } },
      destination: { status: TITLE_STATUS, controls: [...ENDING6_TITLE_MAIN_CONTROLS] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.0', encoding: 'native-ending-bank', bitMask: 64 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 112], endings: [6], features: ['second-cycle', 'ending6'] },
    mapsSeen: [105, 106, 0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 112],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((66 & 64), 64, 'ending-6 mask 64 newly set');
  assert.equal((66 & 2), 2, 'ending-1 mask 2 retained');
  assert.equal((66 & 4), 0, 'ending-2 mask 4 absent');
  const proven = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [66, 0, 0]));
  assert.deepEqual(proven.proven, [6], 'intermediate [2,0,0] -> [66,0,0] proves ending 6');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [10, 0, 0]));
  assert.deepEqual(wrongBit.proven, [], 'wrong end bit (ending3 mask) never proves ending 6');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(SITE_READBACK), observed([66, 0, 0], [66, 0, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('엔딩6 개봉 박두'), observed([2, 0, 0], [66, 0, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending7-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending7-native-route", async () => {
      const RETIRED_OFFER_CANARY = __imp_0_RETIRED_OFFER_CANARY;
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
const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending8-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending8-native-route", async () => {
/** Focused pure-piece probes for the fresh ending8 timeout route (no browser).
 *
 * Covers only deterministic behavior of tests/headless/fresh-ending8-route.mjs
 * and its frozen data module: the tail-step oracle shape, the exact-title
 * sighting predicate, the source-binding self-check, the packed-bank bit
 * transition, the M21 terminal snapshot predicate, the native terminal
 * readiness gate, and the evidence builder (which must reject a wrong bit
 * and a wrong readback). Never launches a browser, never runs a game route,
 * never touches product source.
 */

test('tail step is the single map-21 timerExpiry with gameover-0 pending', () => {
  assert.equal(ENDING8_STEP127.n, 127);
  assert.equal(ENDING8_STEP127.mapId, 21);
  assert.deepEqual({ ...ENDING8_STEP127.action }, { timerExpiry: true });
  assert.deepEqual(ENDING8_STEP127.pend, { type: 'gameover', id: 0 });
  assert.equal(ENDING8_STEP127.wait, 'gameover');
  assert.deepEqual([...ENDING8_STEP127.inv], [30, 31]);
  assert.deepEqual([...ENDING8_STEP127.expInv], [30, 31]);
  assert.equal(ENDING8_STEP127.obsEvents[110], 1);
  assert.equal(ENDING8_STEP127.obsEvents[127], 1);
  assert.equal(ENDING8_STEP127.obsEvents[128], 1);
  assert.equal(ENDING8_TEXT, '엔딩8 [백일몽]');
});

test('sighting records the exact bracketed title and rejects neighbors', () => {
  const seen = [];
  const key = noteEnding8Sighting(seen, 'xxx}엔딩8 [백일몽]&yyy');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding8Sighting(seen, 'xxx}엔딩8 [백일몽]&yyy'), null, 'duplicate suppressed');
  assert.equal(noteEnding8Sighting([], 'xxx}엔딩0 [타임 오버]&yyy'), null, 'ending0 text rejected');
  assert.equal(noteEnding8Sighting([], '엔딩8'), null, 'bare prefix without brackets rejected');
  assert.equal(noteEnding8Sighting([], '엔딩80 [백일몽]'), null, 'wrong id rejected');
});

test('source binding self-check passes and rejects a tampered operand', () => {
  const summary = verifyEnding8SourceBinding();
  assert.deepEqual(summary, {
    mapId: 21, condId: 11, funcId: 0, opcode54Byte: 23, stringId: 6, gameoverId: 0,
  });
  assert.throws(
    () => verifyEnding8SourceBinding({ ...ENDING8_SOURCE, opcode54Operand: 3 }),
    /operand is 8/,
  );
});

test('profile transition accepts only byte-1 bit 0 newly set', () => {
  assert.deepEqual(isEnding8ProfileTransition(null, [0, 1, 0]), { ok: true });
  assert.deepEqual(isEnding8ProfileTransition([0, 0, 0], [0, 1, 0]), { ok: true });
  assert.equal(isEnding8ProfileTransition([0, 1, 0], [0, 1, 0]).ok, false, 'pre-seeded bit rejected');
  assert.equal(isEnding8ProfileTransition([0, 0, 0], [2, 0, 0]).ok, false, 'wrong bit (ending1) rejected');
  assert.equal(isEnding8ProfileTransition([0, 0, 0], [0, 3, 0]).ok, false, 'extra sibling bit rejected');
  assert.equal(isEnding8ProfileTransition([5, 0, 0], [5, 1, 0]).ok, true, 'unrelated byte-0 bits preserved');
  assert.equal(isEnding8ProfileTransition([5, 0, 0], [4, 1, 0]).ok, false, 'changed byte-0 bit rejected');
  assert.equal(isEnding8ProfileTransition(null, [0, 0, 0]).ok, false, 'unset end rejected');
});

const terminalSnap = () => {
  const events = new Array(17).fill(0);
  events[13] = 64; // E110
  events[15] = 128; // E127
  events[16] = 1; // E128
  return {
    mapId: 21,
    funcId: 0,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    switches: { events },
    timer: { minutes: 0, running: false },
    clearCount: 0,
  };
};

test('terminal snapshot predicate binds the M21/F0 stopped-timer gameover', () => {
  assert.deepEqual(isEnding8TimeoutTerminalSnap(terminalSnap()), { ok: true });
  assert.equal(isEnding8TimeoutTerminalSnap({ ...terminalSnap(), mapId: 19 }).ok, false, 'M19 sibling rejected');
  assert.equal(isEnding8TimeoutTerminalSnap({ ...terminalSnap(), funcId: 27 }).ok, false, 'wrong function rejected');
  const running = terminalSnap();
  running.timer = { minutes: 10, running: true };
  assert.equal(isEnding8TimeoutTerminalSnap(running).ok, false, 'running timer rejected');
  const e127clear = terminalSnap();
  e127clear.switches = { events: [...terminalSnap().switches.events] };
  e127clear.switches.events[15] = 0;
  assert.equal(isEnding8TimeoutTerminalSnap(e127clear).ok, false, 'clear E127 rejected');
});

test('watch gates keep the M21 wait and reject resets', () => {
  assert.equal(isEnding8WatchMap({ mapId: 21 }), true);
  assert.equal(isEnding8WatchMap({ mapId: 19 }), false);
  assert.equal(isEnding8WatchMap({ mapId: 110 }), false);
  assert.equal(isEnding8CountdownReset(300_000, 299_000), false);
  assert.equal(isEnding8CountdownReset(299_000, 300_000), true);
});

const terminalUi = () => {
  const pending = { type: 'gameover', id: 0 };
  const base = {
    family: 'gameover', revision: 2, generation: 1, sessionToken: 7, request: 3,
    occurrence: 1, paintSerial: 4, paintedAt: 123456.0, pending: { ...pending },
    nativeState: 1, kind: 0, mapId: 21, wait: 'gameover',
  };
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 21,
    wait: 'gameover',
    pending: { ...pending },
    identity: { ...base },
    receipt: { ...base },
  };
};

test('native terminal readiness binds the M21/GO0 paint receipt', () => {
  assert.equal(isEnding8NativeTerminalReady(terminalUi()), true);
  assert.equal(isEnding8NativeTerminalReady({ ...terminalUi(), mapId: 19 }), false, 'wrong map rejected');
  assert.equal(
    isEnding8NativeTerminalReady({ ...terminalUi(), receipt: null }), false, 'missing receipt rejected',
  );
});

const evidenceArgs = () => {
  const ui = terminalUi();
  return {
    tNewgame: 1000,
    tTimeoutObserved: 2000,
    tTerminal: 3000,
    readback: '"mapId": 16',
    beforeBank: null,
    afterBank: [0, 1, 0],
    receipt: ui.receipt,
    identity: ui.identity,
    stable: { mapId: 16, wait: null, timer: { minutes: 0, running: false } },
  };
};

test('evidence builder proves ending 8 and rejects wrong bit/wrong readback', () => {
  const entry = buildEnding8Evidence(evidenceArgs());
  assert.equal(entry.ending, 8);
  assert.deepEqual(entry.store, {
    key: 'roomofprey.profile',
    path: 'endings.1',
    encoding: 'native-ending-bank',
    bitMask: 1,
    after: 1,
  });
  // The in-page post-boot read may be [0,0,0] while the runner's pre-boot
  // snapshot has no key; the evidence must never declare that start byte.
  const booted = buildEnding8Evidence({ ...evidenceArgs(), beforeBank: [0, 0, 0] });
  assert.equal(booted.store.before, undefined);
  assert.equal(booted.store.after, 1);
  assert.ok(entry.newgame.action.length >= 4);
  assert.equal(entry.newgame.trace.length, 3);
  assert.ok(entry.terminal.readback.includes('"mapId": 16'));
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), afterBank: [2, 0, 0] }),
    /ending8 bit/,
    'wrong bit (ending1 bank) rejected',
  );
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), readback: '"mapId": 19' }),
    /destination/,
    'wrong readback rejected',
  );
  assert.throws(
    () => buildEnding8Evidence({ ...evidenceArgs(), readback: 'ending8 proven' }),
    /destination/,
    'fabricated prose readback rejected',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending9-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending9-native-route", async () => {
      const RETIRED_OFFER_CANARY = __imp_1_RETIRED_OFFER_CANARY;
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

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/fresh-ending1-driver.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("fresh-ending1-driver", async () => {
/** Fresh ending-1 driver unit checks (no browser, no long run).
 *
 * Exercises the pure/page-free surface of
 * `tests/headless/fresh-ending1-driver.mjs` with explicitly labeled
 * synthetic fixtures. Nothing here is a reached ending or a browser proof:
 * the actual fresh first-cycle ending-1 campaign stays owned by the
 * headless runner (`fresh-ending1-native` case).
 *
 * Covered contract:
 * - `selectEnding1Steps(route, { fromN, stopBeforeN })` selects exactly the
 *   entries `fromN <= n < stopBeforeN` in route order (full range, early
 *   stop, mid-range window, single terminal step, custom tiny route).
 * - invalid `stopBeforeN` (not a route action number, or <= fromN) throws;
 *   unknown `fromN` throws; `runEnding1Steps` validates the range
 *   page-free (before touching any browser state) and requires a ctx page.
 * - `runFreshEnding1` rejects a non-function `prefixRun` without touching
 *   the page.
 * - the driver module (and its declarative route source) has no runtime
 *   import of `.analysis`: every static `from` and dynamic `import()`
 *   specifier is checked.
 * - registry behavior: `fresh-ending1-native` stays registered and its run
 *   body is a thin delegation to `runFreshEnding1` (no route executor
 *   inlined in `cases.mjs` anymore).
 */

const driverUrl = new URL('./headless/fresh-ending1-driver.mjs', __TESTS_URL);
const driverSource = fs.readFileSync(driverUrl, 'utf8');
const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');

test('selectEnding1Steps: full range is actions 104..155 in order', () => {
  const selected = selectEnding1Steps(ENDING1_ROUTE);
  assert.equal(selected.length, 52, '52 continuation actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    Array.from({ length: 52 }, (_, i) => 104 + i),
    'action numbers 104..155 ascending',
  );
  assert.notEqual(selected, ENDING1_ROUTE, 'returns a fresh array, not the frozen route');
});

test('selectEnding1Steps: stopBeforeN selects exactly fromN <= n < stopBeforeN', () => {
  const beforeTerminal = selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 155 });
  assert.equal(beforeTerminal.length, 51, 'drops only the terminal action');
  assert.equal(beforeTerminal[0].n, 104, 'starts at the default fromN');
  assert.equal(beforeTerminal[beforeTerminal.length - 1].n, 154, 'stops right before 155');
  const window = selectEnding1Steps(ENDING1_ROUTE, { fromN: 120, stopBeforeN: 130 });
  assert.deepEqual(
    window.map((s) => s.n),
    [120, 121, 122, 123, 124, 125, 126, 127, 128, 129],
    'mid-route window in order',
  );
  const terminalOnly = selectEnding1Steps(ENDING1_ROUTE, { fromN: 155 });
  assert.deepEqual(terminalOnly.map((s) => s.n), [155], 'fromN on the terminal selects it alone');
});

test('selectEnding1Steps: pure over a custom tiny route', () => {
  const route = Object.freeze([{ n: 1 }, { n: 2 }, { n: 5 }].map((s) => Object.freeze(s)));
  assert.deepEqual(
    selectEnding1Steps(route, { fromN: 1, stopBeforeN: 5 }).map((s) => s.n),
    [1, 2],
    'custom route selection without touching the page',
  );
});

test('selectEnding1Steps: invalid stopBeforeN and fromN throw', () => {
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 103 }), /stopBeforeN 103 is not a route action number/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 200 }), /stopBeforeN 200 is not a route action number/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { stopBeforeN: 104 }), /stopBeforeN 104 must be after fromN 104/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { fromN: 120, stopBeforeN: 110 }), /stopBeforeN 110 must be after fromN 120/);
  assert.throws(() => selectEnding1Steps(ENDING1_ROUTE, { fromN: 103 }), /fromN 103 is not a route action number/);
  assert.throws(() => selectEnding1Steps([], {}), /route is empty/);
});

test('runEnding1Steps: range validation is page-free, ctx page still required', async () => {
  const fakeCtx = {};
  await assert.rejects(() => runEnding1Steps(fakeCtx, { stopBeforeN: 999 }), /stopBeforeN 999 is not a route action number/);
  await assert.rejects(() => runEnding1Steps(fakeCtx, {}), /ctx with page required/);
});

test('runFreshEnding1: non-function prefixRun rejects without touching the page', async () => {
  let touched = false;
  const fakeCtx = { page: {}, record() { touched = true; } };
  await assert.rejects(() => runFreshEnding1(fakeCtx, { prefixRun: 'prefix' }), /prefix run callback required/);
  await assert.rejects(() => runFreshEnding1(fakeCtx, { prefixRun: 42 }), /prefix run callback required/);
  assert.equal(touched, false, 'no record call before the contract rejection');
});

test('driver module and its route source have no runtime import of .analysis', () => {
  for (const [label, source] of [['driver', driverSource]]) {
    const specifiers = [
      ...source.matchAll(/from\s+(['"])([^'"]+)\1/g),
      ...source.matchAll(/import\(\s*(['"])([^'"]+)\1\s*\)/g),
    ].map((m) => m[2]);
    assert.ok(specifiers.length > 0, `${label}: import specifiers found for the check`);
    for (const spec of specifiers) {
      assert.ok(!spec.includes('.analysis'), `${label}: runtime import specifier must not touch .analysis (got: ${spec})`);
    }
  }
  const dataSource = fs.readFileSync(new URL('./headless/fresh-ending1-data.mjs', __TESTS_URL), 'utf8');
  const dataSpecifiers = [...dataSource.matchAll(/from\s+(['"])([^'"]+)\1/g)].map((m) => m[2]);
  for (const spec of dataSpecifiers) {
    assert.ok(!spec.includes('.analysis'), `route data import must not touch .analysis (got: ${spec})`);
  }
});

test('registry: fresh-ending1-native stays registered as a thin runFreshEnding1 delegation', () => {
  const found = cases.find((c) => c.id === 'fresh-ending1-native');
  assert.ok(found, 'fresh-ending1-native registered');
  assert.equal(typeof found.run, 'function', 'registered run is a function');
  assert.equal(found.timeoutMs, 1_800_000, 'declared 1800000ms budget preserved');
  const idAt = casesSource.indexOf("id: 'fresh-ending1-native'");
  assert.ok(idAt >= 0, 'case id present in cases.mjs source');
  const runMark = 'run: async (ctx) => {';
  const bodies = [];
  let searchFrom = idAt;
  const runAt = casesSource.indexOf('run: async (ctx) =>', idAt);
  assert.ok(runAt >= 0, 'run callback present');
  if (casesSource.startsWith(runMark, runAt)) {
    let depth = 0;
    let i = runAt + runMark.length - 1;
    for (; i < casesSource.length; i++) {
      if (casesSource[i] === '{') depth += 1;
      else if (casesSource[i] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    bodies.push(casesSource.slice(runAt, i + 1));
    searchFrom = i;
  } else {
    const lineEnd = casesSource.indexOf('\n', runAt);
    bodies.push(casesSource.slice(runAt, lineEnd));
    searchFrom = lineEnd;
  }
  assert.ok(searchFrom > idAt, 'registry body located');
  const body = bodies[0];
  assert.match(body, /runFreshEnding1\(ctx\)/, 'thin body delegates to runFreshEnding1(ctx)');
  assert.ok(!body.includes('ENDING1_ROUTE'), 'no route executor inlined in the case body');
  assert.ok(!body.includes('investigateWorldLegal'), 'no step driver inlined in the case body');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
