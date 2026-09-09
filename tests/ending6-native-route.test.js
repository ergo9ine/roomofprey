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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING6_AGREE_LABELS,
  ENDING6_AGREE_PICK,
  ENDING6_AISLE_LABELS,
  ENDING6_AISLE_PICK,
  ENDING6_CHAIN_TIMEOUT_MS,
  ENDING6_CLICK_MARGIN,
  ENDING6_CULPRIT_LABELS,
  ENDING6_CULPRIT_PICK,
  ENDING6_DREAM_LABELS,
  ENDING6_DREAM_PICK,
  ENDING6_FINAL_NATIVE_STATE,
  ENDING6_METHOD_LABELS,
  ENDING6_METHOD_PICK,
  ENDING6_NEXT_LABELS,
  ENDING6_NEXT_PICK,
  ENDING6_PROFILE_ENDINGS,
  ENDING6_PROFILE_OPTIONS,
  ENDING6_RETIRED_OFFER_CANARY,
  ENDING6_SELF_LABELS,
  ENDING6_SELF_PICK,
  ENDING6_SUNHO_LABELS,
  ENDING6_SUNHO_PICK,
  ENDING6_TERMINAL_CHOICE_N,
  ENDING6_TERMINAL_EVENTS,
  ENDING6_TERMINAL_QUEST,
  ENDING6_TEXT,
  ENDING6_TITLE_MAIN_CONTROLS,
  ending6ChoiceTraceName,
  ending6DestinationReadback,
  ending6NativeOf,
  isEnding6ChoiceBody,
  isEnding6CompletionRetained,
  isEnding6Interior,
  isEnding6OptionsPreserved,
  isEnding6ProfileEnvelope,
  isEnding6ProfileTransition,
  isEnding6ReceiptCurrent,
  isEnding6TerminalInventory,
  isEnding6TerminalReady,
  isEnding6TitleDestination,
  latestEnding6CompletionReceipt,
  noteEnding6Sighting,
  runFreshEnding6,
} from './headless/fresh-ending6-route.mjs';
import {
  ENDING6_PROFILE_AFTER,
  ENDING6_PROFILE_BEFORE,
  ENDING6_ROUTE,
  ENDING6_TERMINAL,
} from './headless/fresh-ending6-data.mjs';
import { eventBit, switch2bit } from './headless/helpers.mjs';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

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
