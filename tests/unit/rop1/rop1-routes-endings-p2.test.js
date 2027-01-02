// Consolidated unit suite (6 source files): tests/unit/rop1/rop1-routes-endings-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { validateEndingEvidence } from '../../../scripts/qa-headless.mjs';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { cases } from '../../headless/cases.mjs';
import { ENDING15_CHOICES, ENDING15_NEW_STEPS, ENDING15_PREFIX_ACTIONS, ENDING15_TERMINAL } from '../../headless/fresh-ending15-data.mjs';
import { buildEnding15Evidence, ENDING15_BIT_MASK, ENDING15_CHAIN_TIMEOUT_MS, ENDING15_CHOICE_SITES, ENDING15_CLICK_MARGIN, ENDING15_FINAL_NATIVE_STATE, ENDING15_GAMEOVER_KIND, ENDING15_MINI1_HOLDS, ENDING15_MINI2_CELLS, ENDING15_MINI3_LAYERS, ENDING15_MINI4_ANSWER, ENDING15_MINI4_EDITS, ENDING15_MINI6_ANSWER, ENDING15_MINI6_EDITS, ENDING15_PROFILE_AFTER, ENDING15_PROFILE_BEFORE, ENDING15_PROFILE_ENDINGS, ENDING15_PROFILE_OPTIONS, ENDING15_STORE_PATH, ENDING15_TERMINAL_EVENTS, ENDING15_TERMINAL_MAP, ENDING15_TERMINAL_QUEST, ENDING15_TEXT, ENDING15_TITLE_MAIN_CONTROLS, ending15ChoiceSite, ending15DestinationReadback, ending15NativeOf, isEnding15ChoiceBody, isEnding15Clickable, isEnding15CompletionRetained, isEnding15Interior, isEnding15OptionsPreserved, isEnding15ProfileEnvelope, isEnding15ReceiptCurrent, isEnding15TerminalInventory, isEnding15TerminalReady, isEnding15TitleDestination, latestEnding15CompletionReceipt, noteEnding15Sighting, runFreshEnding15, selectEnding15Steps } from '../../headless/fresh-ending15-route.mjs';
import { ENDING16_NEW_STEPS, ENDING16_PREFIX_ACTIONS, ENDING16_TERMINAL } from '../../headless/fresh-ending16-data.mjs';
import { buildEnding16Evidence, ENDING16_BIT_MASK, ENDING16_CHAIN_TIMEOUT_MS, ENDING16_CHOICE_SITES, ENDING16_CLICK_MARGIN, ENDING16_GAMEOVER_KIND, ENDING16_PROFILE_AFTER, ENDING16_PROFILE_BEFORE, ENDING16_PROFILE_ENDINGS, ENDING16_PROFILE_OPTIONS, ENDING16_STORE_PATH, ENDING16_TERMINAL_MAP, ENDING16_TERMINAL_STEPS, ENDING16_TEXT, ending16ChoiceSite, ending16DestinationReadback, ending16NativeOf, isEnding16ChoiceBody, isEnding16Clickable, isEnding16CompletionRetained, isEnding16CreditsFrame, isEnding16Interior, isEnding16OptionsPreserved, isEnding16ProfileEnvelope, isEnding16ProfileTransition, isEnding16ReceiptCurrent, isEnding16TerminalInventory, isEnding16TerminalReady, noteEnding16Sighting, runFreshEnding16, selectEnding16Steps } from '../../headless/fresh-ending16-route.mjs';
import { ENDING17_NEW_STEPS, ENDING17_PREFIX_ACTIONS, ENDING17_TERMINAL } from '../../headless/fresh-ending17-data.mjs';
import { buildEnding17Evidence, ENDING17_BIT_MASK, ENDING17_CHAIN_TIMEOUT_MS, ENDING17_CHOICE_SITES, ENDING17_CLICK_MARGIN, ENDING17_GAMEOVER_KIND, ENDING17_PROFILE_AFTER, ENDING17_PROFILE_BEFORE, ENDING17_PROFILE_ENDINGS, ENDING17_PROFILE_OPTIONS, ENDING17_STORE_PATH, ENDING17_TERMINAL_MAP, ENDING17_TEXT, ending17ChoiceSite, ending17NativeOf, isEnding17ChoiceBody, isEnding17Clickable, isEnding17Interior, isEnding17OptionsPreserved, isEnding17ProfileEnvelope, isEnding17ProfileTransition, isEnding17ReceiptCurrent, isEnding17TerminalInventory, isEnding17TerminalReady, noteEnding17Sighting, runFreshEnding17, selectEnding17Steps } from '../../headless/fresh-ending17-route.mjs';
import { awaitEnding3TitleDestination, DREAM_REALITY_LABELS as __imp_0_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_1_DREAM_REALITY_PICK, ENDING3_FINAL_NATIVE_STATE, ENDING3_PROFILE_ENDINGS, ENDING3_PROFILE_OPTIONS, ENDING3_STEP35_PRE_EVENTS, ENDING3_STEPS, ENDING3_TERMINAL_EVENTS, ENDING3_TERMINAL_QUEST, ENDING3_TEXT, ENDING3_TITLE_MAIN_CONTROLS, ending3DestinationReadback, isEnding3ChoiceBody, isEnding3CompletionRetained, isEnding3OptionsPreserved, isEnding3ProfileEnvelope, isEnding3ReceiptCurrent, isEnding3TerminalInventory, isEnding3TerminalReady, isEnding3TitleDestination, latestEnding3CompletionReceipt, METHOD_TRACE_LABELS as __imp_2_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_3_METHOD_TRACE_PICK, noteEnding3Sighting, readEnding3CompletionSeam, RETIRED_OFFER_CANARY as __imp_4_RETIRED_OFFER_CANARY, runFreshEnding3, WAIT_CHOICE_LABELS, WAIT_CHOICE_PICK } from '../../headless/fresh-ending3-route.mjs';
import { ENDING4_ROUTE } from '../../headless/fresh-ending4-data.mjs';
import { awaitEnding4TitleDestination, BELIEVE_CHOICE_LABELS, BELIEVE_CHOICE_PICK, buildEnding4Evidence, CORRIDOR_CHOICE_LABELS, CORRIDOR_CHOICE_PICK, CULPRIT_CHOICE_LABELS, CULPRIT_CHOICE_PICK, DREAM_REALITY_LABELS as __imp_5_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_6_DREAM_REALITY_PICK, ENDING4_CHAIN_TIMEOUT_MS, ENDING4_CHOICE_SITES, ENDING4_FINAL_NATIVE_STATE, ENDING4_HANDOFF_META, ENDING4_PROFILE_ENDINGS, ENDING4_PROFILE_OPTIONS, ENDING4_TERMINAL_EVENTS, ENDING4_TERMINAL_MAP, ENDING4_TERMINAL_QUEST, ENDING4_TEXT, ENDING4_TITLE_MAIN_CONTROLS, ending4ChoiceSite, ending4DestinationReadback, isEnding4ChoiceBody, isEnding4CompletionRetained, isEnding4OptionsPreserved, isEnding4ProfileEnvelope, isEnding4ReceiptCurrent, isEnding4TerminalInventory, isEnding4TerminalReady, isEnding4TitleDestination, latestEnding4CompletionReceipt, METHOD_TRACE_LABELS as __imp_7_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_8_METHOD_TRACE_PICK, noteEnding4Sighting, PILLAR_CHOICE_LABELS, PILLAR_CHOICE_PICK, readEnding4CompletionSeam, RETIRED_OFFER_CANARY as __imp_9_RETIRED_OFFER_CANARY, runFreshEnding4, WAIT_MOVE_LABELS as __imp_10_WAIT_MOVE_LABELS, WAIT_MOVE_PICK as __imp_11_WAIT_MOVE_PICK } from '../../headless/fresh-ending4-route.mjs';
import { ENDING5_STEPS, ENDING5_TERMINAL } from '../../headless/fresh-ending5-data.mjs';
import { BIND_LABELS, BIND_PICK, buildEnding5Evidence, CORRIDOR_LABELS, CORRIDOR_PICK, CULPRIT_LABELS, CULPRIT_PICK, DREAM_REALITY_LABELS as __imp_12_DREAM_REALITY_LABELS, DREAM_REALITY_PICK as __imp_13_DREAM_REALITY_PICK, ENDING5_TEXT, ENDING5_TITLE_MAIN_CONTROLS, ending5DestinationReadback, isEnding5ChoiceBody, isEnding5ProfileTransition, isEnding5ReceiptCurrent, isEnding5TerminalInventory, isEnding5TerminalReady, METHOD_TRACE_LABELS as __imp_14_METHOD_TRACE_LABELS, METHOD_TRACE_PICK as __imp_15_METHOD_TRACE_PICK, noteEnding5Sighting, runFreshEnding5, SUNHO_LABELS, SUNHO_PICK, WAIT_MOVE_LABELS as __imp_16_WAIT_MOVE_LABELS, WAIT_MOVE_PICK as __imp_17_WAIT_MOVE_PICK, WATCH_LABELS, WATCH_PICK } from '../../headless/fresh-ending5-route.mjs';
import { eventBit, switch2bit } from '../../headless/helpers.mjs';
import { CHARACTERS } from '../../headless/routes-data.mjs';
import { chooseExactOption, servedChoiceLabels, slotIndexOf } from '../../headless/routes.mjs';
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

// --- tests/ending15-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending15-native-route", async () => {
/** Focused ending15 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending15-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 281-step ending15 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding15` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 281 frozen steps n=1..210,212..282 (n=211 folded into the
 *   n=210 map-29 stair transition); to-select openers
 *   carry pick:null while answers carry the exact pick; the fourteen
 *   answered picks are the exact labels (including M109 elbow first, the
 *   M26 lead first `앞장섰다`, and the M33 terminal second `모른다`).
 * - exact title `엔딩15 [오판의 결말]`: recorded + deduped; wrong titles and
 *   plain `엔딩15` substrings reject.
 * - native canvas terminal for kind 3 / map33 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,128,0] (byte-1 mask 128 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 15 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending15DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 33, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending15DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING15_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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
    mapId: 33,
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
    mapId: 33,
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
    mapId: 33,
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

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending15-auto-newcycle', t: t0 },
    ...ENDING15_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending15-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending15-terminal-gameover3-ending15', t: t0 + 100 },
    { step: 'fresh-ending15-title-destination', t: t0 + 101 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding15(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding15(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding15(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding15(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding15(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding15(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 281 frozen steps 1..210,212..282 with exact select identities', () => {
  assert.equal(ENDING15_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding15Steps();
  assert.equal(selected.length, 281, 'new second-cycle actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, i) => 1 + i), ...Array.from({ length: 71 }, (_, i) => 212 + i)],
    'n=1..210,212..282 (n=211 folded into the stair transition)',
  );
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING15_NEW_STEPS.length, 281);
  const byN = (n) => ENDING15_NEW_STEPS.find((s) => s.n === n);
  assert.equal(byN(211), undefined, 'n=211 edge removed as redundant');
  assert.equal(byN(210).after, 27, 'n=210 stair click lands on map 27');
  assert.deepEqual([...byN(210).expInv], [42, 52], 'n=210 consumes the flashlight');
  assert.deepEqual([...byN(210).expUse], [-1, -1, -1], 'n=210 clears useData');
  const openers = [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173, 281];
  for (const n of openers) {
    assert.equal(byN(n).select.pick, null, `step ${n} stops at the select`);
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
  }
  assert.equal(byN(4).select.labels[byN(4).select.pick], '아니, 현실이다');
  assert.equal(byN(30).select.labels[byN(30).select.pick], '살해 방법');
  assert.equal(byN(38).select.labels[byN(38).select.pick], '다음방으로 이동');
  assert.equal(byN(54).select.labels[byN(54).select.pick], '선호의 수상한 행동');
  assert.equal(byN(81).select.labels[byN(81).select.pick], '범인은 외부인');
  assert.equal(byN(85).select.labels[byN(85).select.pick], '아니라고 생각한다');
  assert.equal(byN(98).select.labels[byN(98).select.pick], '아직은 모른다');
  assert.equal(byN(100).select.labels[byN(100).select.pick], '이야기한다');
  assert.equal(byN(114).select.labels[byN(114).select.pick], '눌러 보았다');
  assert.equal(byN(115).select.labels[byN(115).select.pick], '잠깐만..');
  assert.equal(byN(157).select.labels[byN(157).select.pick], '범인은 외부인');
  assert.equal(byN(172).select.labels[byN(172).select.pick], '팔꿈치로 공격한다');
  assert.equal(byN(174).select.labels[byN(174).select.pick], '앞장섰다');
  assert.equal(byN(282).select.labels[byN(282).select.pick], '모른다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.deepEqual([...byN(282).select.labels], ['알고 있다', '모른다']);
  assert.deepEqual(byN(282).pend, { type: 'gameover', id: 3 }, 'terminal choice carries the GO3 pending oracle');
  assert.equal(isEnding15ChoiceBody({ bodyTextId: 81 }, 81), true);
  assert.equal(isEnding15ChoiceBody({ bodyTextId: 17 }, 81), false, 'wrong body fails');
  assert.equal(isEnding15ChoiceBody(null, 81), false, 'missing select fails');
  assert.equal(ENDING15_CHOICE_SITES.length, 14, 'fourteen answered choices');
  for (const site of ENDING15_CHOICE_SITES) {
    assert.deepEqual(ending15ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending15ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending15ChoiceSite(999), null, 'unknown step has no site');
});

test('data choice table matches the route sites with funcId/pc', () => {
  assert.equal(ENDING15_CHOICES.length, 14, 'fourteen model choices');
  for (const site of ENDING15_CHOICE_SITES) {
    const row = ENDING15_CHOICES.find((c) => c.step === site.n);
    assert.ok(row, `choice row for step ${site.n}`);
    assert.equal(row.mapId ?? row.map, site.mapId, `step ${site.n} map`);
    if (row.funcId !== undefined) assert.equal(row.funcId, site.funcId, `step ${site.n} func`);
    if (row.pc !== undefined) assert.equal(row.pc, site.pc, `step ${site.n} pc`);
    assert.equal(row.body, site.body, `step ${site.n} body`);
    assert.deepEqual([...row.labels], [...site.labels], `step ${site.n} labels`);
    assert.equal(row.pick, site.pick, `step ${site.n} pick`);
  }
  // The handoff rows for the two late sites carry no funcId/pc; the route
  // sites pin the model-probed live select identities instead.
  const late174 = ENDING15_CHOICES.find((c) => c.step === 174);
  assert.equal(late174.funcId, undefined, 'handoff n174 carries no funcId');
  const site174 = ending15ChoiceSite(174);
  assert.deepEqual([site174.mapId, site174.funcId, site174.pc], [26, 5, 4], 'probed n174 select site');
  const site282 = ending15ChoiceSite(282);
  assert.deepEqual([site282.mapId, site282.funcId, site282.pc], [33, 3, 70], 'probed n282 select site (not the F6 terminal op)');
});

test('minigame schedules in the data match the route drivers', () => {
  const byN = (n) => ENDING15_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual(byN(118).action, { mini: 0, regions: [0, 1, 2, 3, 4, 5], hitsPerRegion: 15 }, 'wall schedule');
  assert.deepEqual(byN(124).action, { mini: 1, regions: [0, 1, 2, 5], holdMs: 1600 }, 'steam schedule');
  assert.deepEqual(byN(124).inv, [32], 'steam entry inventory');
  assert.deepEqual([...ENDING15_MINI1_HOLDS].map((h) => h.index), [0, 1, 2, 5], 'steam holds cover the regions');
  assert.deepEqual([...ENDING15_MINI2_CELLS], [...byN(133).action.cells], 'slide cells drive the model schedule');
  assert.deepEqual(
    [...ENDING15_MINI3_LAYERS].map((l) => ({ ...l })),
    [...byN(149).action.slate].map((l) => ({ ...l })),
    'slate layers drive the model schedule',
  );
  assert.deepEqual(
    [...ENDING15_MINI4_EDITS].map((e) => ({ ...e })),
    [...byN(152).action.digitEdits].map((e) => ({ ...e })),
    'lock4 edits drive the model schedule',
  );
  assert.deepEqual([...ENDING15_MINI4_ANSWER], [9, 3, 1], 'lock4 answer');
  assert.deepEqual(
    [...ENDING15_MINI6_EDITS].map((e) => ({ ...e })),
    [...byN(169).action.digitEdits].map((e) => ({ ...e })),
    'lock6 edits drive the model schedule',
  );
  assert.deepEqual([...ENDING15_MINI6_ANSWER], [4, 1, 5], 'lock6 answer');
});

test('transfer rows map to the exact recipient profiles with exact slot hints', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  assert.equal(CHARACTERS[14].profile, 5, 'row 14 maps to profile 5');
  assert.equal(CHARACTERS[20].profile, 7, 'row 20 maps to profile 7');
  assert.equal(CHARACTERS[24].profile, 8, 'row 24 maps to profile 8');
  const byN = (n) => ENDING15_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.equal(byN(210).action.transferRow, 24, 'inline row-24 transfer on the late leg');
  assert.equal(slotIndexOf(byN(6).inv, 0), 0, 'early transfer slot');
  assert.equal(slotIndexOf(byN(210).inv, 41), 2, 'late transfer slot for item 41');
  assert.equal(slotIndexOf(byN(270).inv, 61), 5, 'duplicate 칩 resolves to the exact owned copy');
  assert.equal(slotIndexOf(byN(187).inv, 51), 1, 'duplicate 열쇠 resolves to the exact owned copy');
});

test('terminal identity: M33 GO3 op54[15] with the exact bank transition', () => {
  assert.equal(ENDING15_TEXT, '엔딩15 [오판의 결말]');
  assert.equal(ENDING15_TERMINAL_MAP, 33);
  assert.equal(ENDING15_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING15_TERMINAL.mapId, funcId: ENDING15_TERMINAL.funcId, byteOffset: ENDING15_TERMINAL.byteOffset, gameoverKind: ENDING15_TERMINAL.gameoverKind, opcode54Operand: ENDING15_TERMINAL.opcode54Operand },
    { mapId: 33, funcId: 6, byteOffset: 43, gameoverKind: 3, opcode54Operand: 15 },
  );
  assert.ok(String(ENDING15_TERMINAL.endingText).includes(ENDING15_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING15_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING15_PROFILE_AFTER], [2, 128, 0]);
  assert.equal(ENDING15_BIT_MASK, 128);
  assert.equal(ENDING15_STORE_PATH, 'endings.1');
  assert.deepEqual([...ENDING15_TERMINAL_QUEST], [...ENDING15_TERMINAL.quest], 'quest bank matches the model terminal');
  assert.deepEqual([...ENDING15_TERMINAL_EVENTS], [...ENDING15_TERMINAL.events], 'event bank matches the model terminal');
  assert.equal(isEnding15TerminalInventory([39, 50]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [39, 50, 12]],
    ['duplicate', [39, 39]],
    ['wrong pair', [42, 52]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding15TerminalInventory(types), false, name);
  }
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding15Sighting(seen, 'prefix }엔딩15 [오판의 결말]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding15Sighting(seen, 'prefix }엔딩15 [오판의 결말]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending12 text', '엔딩12 [때늦은 후회]'],
    ['wrong ending15 title', '엔딩15 [다른 제목]'],
    ['plain substring', '엔딩15 오판의 결말'],
    ['bare number', '엔딩15'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding15Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding15ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding15TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding15ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding15ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding15ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding15ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding15ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding15ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding15ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding15ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 33,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding15TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding15TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding15TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding15TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding15TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-1 mask-128 bank transition', () => {
  assert.equal(ENDING15_PROFILE_OPTIONS, 5);
  assert.equal(ENDING15_PROFILE_ENDINGS, 3);
  assert.equal(isEnding15ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding15ProfileEnvelope(fullProfile([2, 128, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding15ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding15ProfileEnvelope(fullProfile([2, 128])), false, 'truncated endings');
  assert.equal(isEnding15OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding15OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding15Evidence({
    trace, readback, sighting, receipt: {}, identity: {}, latest: {},
    destination: { status: TITLE_STATUS, controls: [...ENDING15_TITLE_MAIN_CONTROLS] },
    beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING15_TEXT} y`;
  const entry = good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [2, 128, 0]);
  assert.equal(entry.ending, 15);
  assert.equal(entry.store.path, 'endings.1');
  assert.equal(entry.store.bitMask, 128);
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [10, 0, 0]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 128, 0], [2, 128, 0]), /bank before|unset before/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), '엔딩15', sighting, [2, 0, 0], [2, 128, 0]), /readback/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, 'no title here', [2, 0, 0], [2, 128, 0]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], SITE_READBACK, sighting, [2, 0, 0], [2, 128, 0]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('title destination and completion retention bind the M33 GO3 owner', () => {
  assert.deepEqual([...ENDING15_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', ...ENDING15_TITLE_MAIN_CONTROLS] };
  assert.equal(isEnding15TitleDestination(title), true);
  assert.equal(isEnding15TitleDestination({ status: TITLE_STATUS, controls: ['title-any'] }), false, 'splash only');
  assert.equal(isEnding15TitleDestination({ status: '게임 오버', controls: [...ENDING15_TITLE_MAIN_CONTROLS] }), true, 'stale status ignored: mounted MAIN controls decide');
  // (Same S06 rule: a missing status changes nothing either.)
  assert.equal(isEnding15TitleDestination({ status: null, controls: [...ENDING15_TITLE_MAIN_CONTROLS] }), true);
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = { ...anchor, nativeState: ENDING15_FINAL_NATIVE_STATE, revision: 14, generation: 15, paintSerial: 12, paintedAt: PAINTED_AT + 5000 };
  assert.equal(ENDING15_FINAL_NATIVE_STATE, 9);
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING15_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([latest], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [anchor, latest],
    identity: null,
    identityPresent: false,
  };
  assert.equal(isEnding15CompletionRetained(seam, anchor), true);
  assert.deepEqual(latestEnding15CompletionReceipt(seam), latest);
  assert.equal(latestEnding15CompletionReceipt({ receipts: [] }), null, 'empty receipts');
  assert.equal(isEnding15CompletionRetained({ ...seam, receipts: [anchor] }, anchor), false, 'early-only receipt is no completion');
  const siteReadback = ending15DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 33') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending15DestinationReadback({ ...seam, controls: ['title-any'] }), /MAIN title destination/);
  assert.throws(() => ending15DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }), /retained GO3 site/);
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING15_CLICK_MARGIN, 15);
  assert.deepEqual(ending15NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding15Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding15Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding15Interior(null), false, 'missing point rejects');
  assert.equal(isEnding15Clickable({ x: 227.4, y: 244.6 }), true, 'maxscroll map-7 point is clickable');
  assert.equal(isEnding15Clickable({ x: 241, y: 200 }), false, 'outside-canvas point rejects');
  assert.deepEqual(ending15NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending15 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending15-native');
  assert.ok(c, 'ending15 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending15', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING15_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending15 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending15-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding15', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding15Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 33], endingEvidence: [{ ending: 15 }], marker: 'e15-route' };
  };
  const out = await run(ctx, runFreshEnding15Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [15], 'only ending 15 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 33]);
  assert.deepEqual(out.endingEvidence, [{ ending: 15 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending15-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,128,0] proves ending 15; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending15-auto-newcycle',
    ...ENDING15_CHOICE_SITES.map((s) => `fresh-ending15-choice-${s.key}`),
    'fresh-ending15-terminal-gameover3-ending15',
    'fresh-ending15-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 33, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 15,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real fourteen-choice second-cycle route to ending15 and the automatic GO3 return to the MAIN title',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending15',
      gameover: { mapId: 33, pending: { type: 'gameover', id: 3 } },
      destination: { status: TITLE_STATUS, controls: [...ENDING15_TITLE_MAIN_CONTROLS] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 128 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 33], endings: [15], features: ['second-cycle', 'ending15'] },
    mapsSeen: [105, 106, 0, 33],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((128 & 128), 128, 'ending-15 mask 128 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [2, 128, 0]));
  assert.deepEqual(proven.proven, [15], 'intermediate [2,0,0] -> [2,128,0] proves ending 15');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [10, 0, 0]));
  assert.deepEqual(wrongBit.proven, [], 'wrong end bit never proves ending 15');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(SITE_READBACK), observed([2, 128, 0], [2, 128, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('엔딩15'), observed([2, 0, 0], [2, 128, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending16-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending16-native-route", async () => {
/** Focused ending16 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending16-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 289-step ending16 -> kind-2 credits-terminal campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding16` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 289 frozen steps n=1..210,212..290 (n=211 folded into the
 *   n=210 stair transition); to-select openers
 *   carry no select identity (model verbatim) while the twenty-one answers
 *   carry the exact picks (including the M26 lead first pick and the eight
 *   chained M116 answers).
 * - exact title `엔딩16 [눈부신 하늘]`: recorded + deduped; wrong titles and
 *   plain `엔딩16` substrings reject.
 * - native canvas terminal for Kind 2 / map33, the linked credits owner,
 *   and the final fade paint retained at the native MAIN menu.
 * - persisted profile bank transition [2,0,0] -> [2,0,1] (byte-2 mask 1 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 16 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */

const PAINTED_AT = 1725960000000;
const GAMEOVER_READBACK = '"wait": "gameover"';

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
    kind: 2,
    wait: 'gameover',
    mapId: 33,
    pending: { type: 'gameover', id: 2 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 2,
    nativeState: 10,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 33,
    wait: 'gameover',
    pending: { type: 'gameover', id: 2 },
    ...overrides,
  };
}

function terminalUi(live, receipt, overrides = {}) {
  return {
    canvasVisible: true,
    panelVisible: false,
    buttons: [],
    mapId: 33,
    wait: 'gameover',
    pending: { type: 'gameover', id: 2 },
    identity: live,
    receipt,
    ...overrides,
  };
}

function creditsFrame(overrides = {}, receiptOverrides = {}) {
  const identity = liveIdentity({
    family: 'credits',
    kind: null,
    wait: 'credits',
    pending: { type: 'credits', gameOverId: 2 },
    occurrence: 2,
    phase: 0,
    counter: 1,
    y: 397,
    ...overrides,
  });
  const { phase, y, counter, ...observed } = identity;
  return {
    canvasVisible: true,
    snapshot: { mapId: 33, wait: 'credits', pendingRequest: { type: 'credits', gameOverId: 2 } },
    identity,
    receipts: [{ ...observed, nativeState: null, paintedAt: PAINTED_AT + 1, ...receiptOverrides }],
  };
}

function completedTitle(fade, overrides = {}) {
  const { revision, generation, paintSerial } = fade.identity;
  const remaining = 10 - fade.identity.counter;
  const receipt = {
    ...fade.receipts.at(-1),
    revision: revision + remaining,
    generation: generation + remaining,
    paintSerial: paintSerial + remaining,
    paintedAt: PAINTED_AT + 2,
    ...overrides,
  };
  return {
    canvasVisible: true,
    controls: ['main-0', 'main-1', 'main-2', 'main-3', 'main-4'],
    snapshot: null,
    identityPresent: false,
    receipts: [receipt],
    inspectorFull: JSON.stringify([receipt], null, 1),
  };
}

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending16-auto-newcycle', t: t0 },
    ...ENDING16_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending16-choice-${s.key}`, t: t0 + i + 1 })),
    ...ENDING16_TERMINAL_STEPS.map((step, i) => ({ step, t: t0 + 100 + i })),
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding16(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding16(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding16(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding16(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding16(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding16(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 289 frozen steps 1..210,212..290 with exact answer identities', () => {
  assert.equal(ENDING16_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding16Steps();
  assert.equal(selected.length, 289, 'new second-cycle actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    [...Array.from({ length: 210 }, (_, i) => 1 + i), ...Array.from({ length: 79 }, (_, i) => 212 + i)],
    'n=1..210,212..290 (n=211 folded into the stair transition)',
  );
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING16_NEW_STEPS.length, 289);
  const byN = (n) => ENDING16_NEW_STEPS.find((s) => s.n === n);
  assert.equal(byN(211), undefined, 'n=211 edge removed as redundant');
  assert.equal(byN(210).after, 27, 'n=210 stair click lands on map 27');
  assert.deepEqual([...byN(210).expInv], [42, 52], 'n=210 consumes the flashlight');
  assert.deepEqual([...byN(210).expUse], [-1, -1, -1], 'n=210 clears useData');
  // To-select openers carry the model verbatim: wait select, no select identity.
  for (const n of [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173, 281]) {
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
    assert.equal(byN(n).select ?? null, null, `step ${n} opener carries no select identity`);
  }
  assert.equal(byN(4).select.labels[byN(4).select.pick], '아니, 현실이다');
  assert.equal(byN(30).select.labels[byN(30).select.pick], '살해 방법');
  assert.equal(byN(38).select.labels[byN(38).select.pick], '다음방으로 이동');
  assert.equal(byN(85).select.labels[byN(85).select.pick], '아니라고 생각한다');
  assert.equal(byN(98).select.labels[byN(98).select.pick], '아직은 모른다');
  assert.equal(byN(100).select.labels[byN(100).select.pick], '이야기한다');
  assert.equal(byN(114).select.labels[byN(114).select.pick], '눌러 보았다');
  assert.equal(byN(115).select.labels[byN(115).select.pick], '잠깐만..');
  assert.equal(byN(157).select.labels[byN(157).select.pick], '범인은 외부인');
  assert.equal(byN(172).select.labels[byN(172).select.pick], '팔꿈치로 공격한다');
  assert.equal(byN(174).select.labels[byN(174).select.pick], '앞장섰다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(byN(282).select.labels[byN(282).select.pick], '알고 있다');
  assert.equal(byN(284).select.labels[byN(284).select.pick], '허강민');
  assert.equal(byN(288).select.labels[byN(288).select.pick], '태현과 승아의 대화를 들은 일');
  assert.equal(byN(289).select.labels[byN(289).select.pick], '김주환');
  assert.deepEqual(byN(290).pend, { type: 'gameover', id: 2 }, 'terminal inspect carries the GO2 pending oracle');
  assert.equal(byN(290).wait, 'gameover', 'terminal inspect waits on gameover');
  assert.equal(isEnding16ChoiceBody({ bodyTextId: 81 }, 81), true);
  assert.equal(isEnding16ChoiceBody({ bodyTextId: 18 }, 81), false, 'wrong body fails');
  assert.equal(isEnding16ChoiceBody(null, 81), false, 'missing select fails');
  assert.equal(ENDING16_CHOICE_SITES.length, 21, 'twenty-one answered choices');
  for (const site of ENDING16_CHOICE_SITES) {
    assert.deepEqual(ending16ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending16ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending16ChoiceSite(290), null, 'terminal inspect has no site');
  assert.equal(ending16ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING16_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.equal(byN(278).action.transferRow, 14, 'late inline transfer row before the map-32 leg');
});

test('terminal identity: M33 GO2 op54[16] with the exact bank transition', () => {
  assert.equal(ENDING16_TEXT, '엔딩16 [눈부신 하늘]');
  assert.equal(ENDING16_TERMINAL_MAP, 33);
  assert.equal(ENDING16_GAMEOVER_KIND, 2);
  assert.deepEqual(
    { mapId: ENDING16_TERMINAL.mapId, gameoverKind: ENDING16_TERMINAL.gameoverKind, opcode54Operand: ENDING16_TERMINAL.opcode54Operand },
    { mapId: 33, gameoverKind: 2, opcode54Operand: 16 },
  );
  assert.ok(String(ENDING16_TERMINAL.endingText).includes(ENDING16_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING16_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING16_PROFILE_AFTER], [2, 0, 1]);
  assert.equal(ENDING16_BIT_MASK, 1);
  assert.equal(ENDING16_STORE_PATH, 'endings.2');
  assert.equal(isEnding16TerminalInventory([39, 50]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [39, 50, 12]],
    ['single', [39]],
    ['wrong pair', [39, 51]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding16TerminalInventory(types), false, name);
  }
  assert.equal(isEnding16ProfileTransition([2, 0, 0], [2, 0, 1]), true, 'only bit 16 newly set');
  assert.equal(isEnding16ProfileTransition([2, 0, 1], [2, 0, 1]), false, 'preloaded bit rejects');
  assert.equal(isEnding16ProfileTransition([2, 0, 0], [3, 0, 1]), false, 'wrong extra bit rejects');
  assert.equal(isEnding16ProfileTransition([2, 0, 0], [2, 0, 0]), false, 'unset bit rejects');
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding16Sighting(seen, 'prefix }엔딩16 [눈부신 하늘]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding16Sighting(seen, 'prefix }엔딩16 [눈부신 하늘]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [종극]'],
    ['ending12 text', '엔딩12 [때늦은 후회]'],
    ['wrong ending16 title', '엔딩16 [다른 하늘]'],
    ['plain substring', '엔딩16 눈부신 하늘'],
    ['bare number', '엔딩16'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding16Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding16ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding16TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding16ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding16ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding16ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding16ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding16ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding16ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding16ReceiptCurrent(paintReceipt(live, { kind: 3, pending: { type: 'gameover', id: 3 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding16ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 33,
    pending: { type: 'gameover', id: 2 },
  });
  assert.equal(isEnding16TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding16TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding16TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind3Live = liveIdentity({ kind: 3, mapId: 26, pending: { type: 'gameover', id: 3 } });
  const kind3Receipt = paintReceipt(kind3Live, { kind: 3, mapId: 26, pending: { type: 'gameover', id: 3 } });
  assert.equal(
    isEnding16TerminalReady(terminalUi(kind3Live, kind3Receipt, {
      mapId: 26,
      pending: { type: 'gameover', id: 3 },
    })),
    false,
    'wrong GO kind/map never passes the kind-2 consumer',
  );
  assert.equal(isEnding16TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('credits frame is painted by the next terminal owner of the same Kind 2 session', () => {
  const gameover = paintReceipt(liveIdentity());
  const credits = creditsFrame();
  assert.equal(isEnding16CreditsFrame(credits, gameover), true);
  assert.equal(isEnding16CreditsFrame({ ...credits, canvasVisible: false }, gameover), false);
  assert.equal(isEnding16CreditsFrame({ ...credits, snapshot: { mapId: 33, wait: 'gameover' } }, gameover), false);
  assert.equal(isEnding16CreditsFrame(creditsFrame({ request: 7 }), gameover), false);
  assert.equal(isEnding16CreditsFrame(creditsFrame({ sessionToken: 12 }), gameover), false);
  assert.equal(isEnding16CreditsFrame(creditsFrame({ occurrence: 3 }), gameover), false);
  assert.equal(isEnding16CreditsFrame(creditsFrame({}, { paintSerial: 1 }), gameover), false);
  assert.equal(isEnding16CreditsFrame(credits, { ...gameover, kind: 3 }), false);
});

test('credits return requires the last fade paint retained at MAIN', () => {
  const fade = creditsFrame({ phase: 2, counter: 4, y: 200, paintSerial: 470, revision: 471, generation: 471 });
  const title = completedTitle(fade);
  assert.equal(isEnding16CompletionRetained(title, fade), true);
  assert.ok(title.inspectorFull.includes(ending16DestinationReadback(title)), 'readback is part of the actual retained receipt text');
  assert.equal(isEnding16CompletionRetained({ ...title, controls: ['main-0'] }, fade), false);
  assert.equal(isEnding16CompletionRetained({ ...title, identityPresent: true }, fade), false);
  assert.equal(isEnding16CompletionRetained({ ...title, snapshot: fade.snapshot }, fade), false);
  assert.equal(isEnding16CompletionRetained(title, creditsFrame()), false, 'scroll paint cannot prove release');
  assert.equal(isEnding16CompletionRetained(completedTitle(fade, { paintSerial: 475 }), fade), false, 'missing terminal fade frame');
  assert.equal(isEnding16CompletionRetained(completedTitle(fade, { request: 7 }), fade), false, 'foreign request');
  assert.equal(isEnding16CompletionRetained(completedTitle(fade, { occurrence: 3 }), fade), false, 'foreign occurrence');
  assert.throws(() => ending16DestinationReadback({ ...title, inspectorFull: GAMEOVER_READBACK }), /final credits receipt/);
});

test('profile envelope, options preservation, and the byte-2 mask-1 bank transition', () => {
  assert.equal(ENDING16_PROFILE_OPTIONS, 5);
  assert.equal(ENDING16_PROFILE_ENDINGS, 3);
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0, 1], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding16ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0])), false, 'truncated endings');
  assert.equal(isEnding16OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding16OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const fade = creditsFrame({ phase: 2, y: 200, counter: 4 });
  const completion = completedTitle(fade);
  const sighting = 'preview ' + ENDING16_TEXT;
  const build = (overrides = {}) => buildEnding16Evidence({
    trace: validTrace(), completion, fade, sighting,
    beforeEndings: [2, 0, 0], afterEndings: [2, 0, 1],
    ...overrides,
  });
  const entry = build();
  assert.equal(entry.ending, 16);
  assert.equal(entry.store.path, 'endings.2');
  assert.equal(entry.store.bitMask, 1);
  assert.equal(entry.terminal.boundary, 'credits-return-main');
  assert.throws(() => build({ afterEndings: [2, 0, 0] }), /bank after/);
  assert.throws(() => build({ beforeEndings: [2, 0, 1] }), /bank before/);
  assert.throws(() => build({ afterEndings: [2, 4, 1] }), /bank after/);
  assert.throws(() => build({ completion: { ...completion, inspectorFull: GAMEOVER_READBACK } }), /readback|receipt missing/);
  assert.throws(() => build({ completion: null }), /completed credits paint and MAIN/);
  assert.throws(() => build({ sighting: 'no title here' }), /sighting/);
  assert.throws(() => build({ trace: [{ step: 'only-one', t: 1 }] }), />= 2 steps/);
  assert.throws(() => build({ trace: validTrace().slice(0, -3) }), /ordered gameover, credits and MAIN/);
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING16_CLICK_MARGIN, 15);
  assert.deepEqual(ending16NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding16Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding16Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding16Interior(null), false, 'missing point rejects');
  assert.equal(isEnding16Clickable({ x: 227.4, y: 244.6 }), true, 'maxscroll map-7 point is clickable');
  assert.equal(isEnding16Clickable({ x: 241, y: 200 }), false, 'outside-canvas point rejects');
  assert.deepEqual(ending16NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending16 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending16-native');
  assert.ok(c, 'ending16 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending16', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING16_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending16 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending16-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding16', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding16Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 33], endingEvidence: [{ ending: 16 }], marker: 'e16-route' };
  };
  const out = await run(ctx, runFreshEnding16Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [16], 'only ending 16 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 33]);
  assert.deepEqual(out.endingEvidence, [{ ending: 16 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending16-native'), 'case recorded');
});

test('evidence policy: retained credits readback plus a newly set byte-2 bit prove ending 16', () => {
  const origin = 'http://127.0.0.1:13925';
  const fade = creditsFrame({ phase: 2, y: 200, counter: 4 });
  const completion = completedTitle(fade);
  const trace = validTrace();
  const entry = buildEnding16Evidence({
    trace,
    completion,
    fade,
    sighting: ENDING16_TEXT,
    beforeEndings: [2, 0, 0],
    afterEndings: [2, 0, 1],
  });
  const profile = (endings) => JSON.stringify(fullProfile(endings));
  const observed = (before, after, terminalText = completion.inspectorFull) => ({
    eventsJson: trace.map(({ step }) => JSON.stringify({ traceStep: step })),
    terminalText,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const details = {
    coverage: { maps: [105, 106, 0, 33], endings: [16], features: ['second-cycle', 'ending16', 'true-ending-credits'] },
    endingEvidence: [entry],
  };
  const proven = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 1]));
  assert.deepEqual(proven.proven, [16]);
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details, observed([2, 0, 0], [2, 4, 0]));
  assert.deepEqual(wrongBit.proven, []);
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details, observed([2, 0, 1], [2, 0, 1]));
  assert.deepEqual(preloaded.proven, []);
  assert.equal(preloaded.unproven.length, 1);
  const gameoverOnly = validateEndingEvidence(details, observed([2, 0, 0], [2, 0, 1], GAMEOVER_READBACK));
  assert.deepEqual(gameoverOnly.proven, []);
  assert.equal(gameoverOnly.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending17-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending17-native-route", async () => {
/** Focused ending17 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending17-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 316-step ending17 -> choice-fired kind-3 terminal campaign
 * must be owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding17` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 316 frozen steps n=1..316 (n=207 folded into the
 *   n=206 stair transition); to-select openers
 *   carry no select identity (model verbatim) while the eighteen answers
 *   carry the exact picks (including the M26 lead first pick, the chained
 *   M31 pair, and the chained M50 triple ending in the terminal pick).
 * - exact title `엔딩17 [까만 방]`: recorded + deduped; wrong titles and
 *   plain `엔딩17` substrings reject.
 * - native canvas terminal for kind 3 / map50 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,0,2] (byte-2 mask 2 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 17 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */

const PAINTED_AT = 1725960000000;
const GAMEOVER_READBACK = '"wait": "gameover"';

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
    mapId: 50,
    pending: { type: 'gameover', id: 3 },
    ...overrides,
  };
}

function paintReceipt(live, overrides = {}) {
  return {
    family: 'gameover',
    kind: 3,
    nativeState: 10,
    revision: live.revision,
    generation: live.generation,
    sessionToken: live.sessionToken,
    request: live.request,
    occurrence: live.occurrence,
    paintSerial: live.paintSerial,
    paintedAt: PAINTED_AT,
    mapId: 50,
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
    mapId: 50,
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

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending17-auto-newcycle', t: t0 },
    ...ENDING17_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending17-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending17-terminal-gameover3-ending17', t: t0 + 100 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding17(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding17(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding17(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding17(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding17(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding17(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 316 frozen steps 1..316 with exact answer identities', () => {
  assert.equal(ENDING17_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding17Steps();
  assert.equal(selected.length, 316, 'new second-cycle actions');
  assert.deepEqual(
    selected.map((s) => s.n),
    Array.from({ length: 316 }, (_, i) => 1 + i),
    'n=1..316 (n=207 folded into the stair transition)',
  );
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING17_NEW_STEPS.length, 316);
  const byN = (n) => ENDING17_NEW_STEPS.find((s) => s.n === n);
  assert.equal(byN(206).after, 27, 'n=206 stair click lands on map 27');
  assert.deepEqual([...byN(206).expInv], [42, 52], 'n=206 consumes the flashlight');
  assert.deepEqual([...byN(206).expUse], [-1, -1, -1], 'n=206 clears useData');
  assert.equal(byN(206).action.edgeWin, 2, 'n=206 carries the replay-only edgeWin marker');
  // To-select openers carry the model verbatim: wait select, no select identity.
  for (const n of [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173, 250, 313]) {
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
    assert.equal(byN(n).select ?? null, null, `step ${n} opener carries no select identity`);
  }
  assert.equal(byN(4).select.labels[byN(4).select.pick], '아니, 현실이다');
  assert.equal(byN(30).select.labels[byN(30).select.pick], '살해 방법');
  assert.equal(byN(38).select.labels[byN(38).select.pick], '다음방으로 이동');
  assert.equal(byN(85).select.labels[byN(85).select.pick], '아니라고 생각한다');
  assert.equal(byN(98).select.labels[byN(98).select.pick], '아직은 모른다');
  assert.equal(byN(100).select.labels[byN(100).select.pick], '이야기한다');
  assert.equal(byN(114).select.labels[byN(114).select.pick], '눌러 보았다');
  assert.equal(byN(115).select.labels[byN(115).select.pick], '잠깐만..');
  assert.equal(byN(157).select.labels[byN(157).select.pick], '범인은 외부인');
  assert.equal(byN(172).select.labels[byN(172).select.pick], '팔꿈치로 공격한다');
  assert.equal(byN(174).select.labels[byN(174).select.pick], '앞장섰다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.equal(byN(251).select.labels[byN(251).select.pick], '알파벳 SY');
  assert.deepEqual([...byN(251).select.labels], ['알파벳 HS', '알파벳 SY', '한자 사생결단']);
  assert.equal(byN(252).select.labels[byN(252).select.pick], '닥쵸');
  assert.equal(byN(314).select.labels[byN(314).select.pick], '태현의 비밀');
  assert.equal(byN(315).select.labels[byN(315).select.pick], '그만둔다');
  assert.deepEqual([...byN(315).select.labels], ['태현의 비밀', '무열의 비밀', '그만둔다']);
  assert.equal(byN(316).select.labels[byN(316).select.pick], '못생긴게 당연');
  assert.deepEqual([...byN(316).select.labels], ['잘생겼겠지', '못생긴게 당연']);
  assert.deepEqual(byN(316).pend, { type: 'gameover', id: 3 }, 'terminal choice carries the GO3 pending oracle');
  assert.equal(byN(316).wait, 'gameover', 'terminal choice waits on gameover');
  assert.equal(isEnding17ChoiceBody({ bodyTextId: 104 }, 104), true);
  assert.equal(isEnding17ChoiceBody({ bodyTextId: 18 }, 104), false, 'wrong body fails');
  assert.equal(isEnding17ChoiceBody(null, 104), false, 'missing select fails');
  assert.equal(ENDING17_CHOICE_SITES.length, 18, 'eighteen answered choices');
  for (const site of ENDING17_CHOICE_SITES) {
    assert.deepEqual(ending17ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending17ChoiceSite(3), null, 'to-select inspect has no site');
  assert.notEqual(ending17ChoiceSite(316), null, 'terminal choice has a site (the face pick)');
  assert.equal(ending17ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING17_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
  assert.equal(byN(129).action.transferRow, 14, 'mid-route inline row-14 transfer');
  assert.equal(byN(206).action.transferRow, 24, 'folded stair transfer row before the 29->27 edge-win');
});

test('terminal identity: M50 GO3 op54[17] with the exact bank transition', () => {
  assert.equal(ENDING17_TEXT, '엔딩17 [까만 방]');
  assert.equal(ENDING17_TERMINAL_MAP, 50);
  assert.equal(ENDING17_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING17_TERMINAL.mapId, gameoverKind: ENDING17_TERMINAL.gameoverKind, opcode54Operand: ENDING17_TERMINAL.opcode54Operand },
    { mapId: 50, gameoverKind: 3, opcode54Operand: 17 },
  );
  assert.ok(String(ENDING17_TERMINAL.endingText).includes(ENDING17_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING17_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING17_PROFILE_AFTER], [2, 0, 2]);
  assert.equal(ENDING17_BIT_MASK, 2);
  assert.equal(ENDING17_STORE_PATH, 'endings.2');
  assert.equal(isEnding17TerminalInventory([42, 48, 52, 39, 49, 40]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [42, 48, 52, 39, 49, 40, 12]],
    ['short', [42, 48, 52, 39, 49]],
    ['wrong tail', [42, 48, 52, 39, 49, 41]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding17TerminalInventory(types), false, name);
  }
  assert.equal(isEnding17ProfileTransition([2, 0, 0], [2, 0, 2]), true, 'only bit 17 newly set');
  assert.equal(isEnding17ProfileTransition([2, 0, 2], [2, 0, 2]), false, 'preloaded bit rejects');
  assert.equal(isEnding17ProfileTransition([2, 0, 0], [3, 0, 2]), false, 'wrong extra bit rejects');
  assert.equal(isEnding17ProfileTransition([2, 0, 0], [2, 0, 0]), false, 'unset bit rejects');
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding17Sighting(seen, 'prefix }엔딩17 [까만 방]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding17Sighting(seen, 'prefix }엔딩17 [까만 방]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [종극]'],
    ['ending16 text', '엔딩16 [눈부신 하늘]'],
    ['wrong ending17 title', '엔딩17 [다른 방]'],
    ['plain substring', '엔딩17 까만 방'],
    ['bare number', '엔딩17'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding17Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding17ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding17TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding17ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding17ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding17ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding17ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding17ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding17ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding17ReceiptCurrent(paintReceipt(live, { kind: 2, pending: { type: 'gameover', id: 2 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding17ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 50,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding17TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding17TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding17TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind2Live = liveIdentity({ kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  const kind2Receipt = paintReceipt(kind2Live, { kind: 2, mapId: 33, pending: { type: 'gameover', id: 2 } });
  assert.equal(
    isEnding17TerminalReady(terminalUi(kind2Live, kind2Receipt, {
      mapId: 33,
      pending: { type: 'gameover', id: 2 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding17TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-2 mask-2 bank transition', () => {
  assert.equal(ENDING17_PROFILE_OPTIONS, 5);
  assert.equal(ENDING17_PROFILE_ENDINGS, 3);
  assert.equal(isEnding17ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding17ProfileEnvelope(fullProfile([2, 0, 2], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding17ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding17ProfileEnvelope(fullProfile([2, 0])), false, 'truncated endings');
  assert.equal(isEnding17OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding17OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding17Evidence({
    trace, readback, sighting, beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING17_TEXT} y`;
  const entry = good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 2]);
  assert.equal(entry.ending, 17);
  assert.equal(entry.store.path, 'endings.2');
  assert.equal(entry.store.bitMask, 2);
  assert.equal(entry.terminal.boundary, 'gameover-ending17');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 0]), /bank after|only bit 17|bank transition/, 'unset bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 2], [2, 0, 2]), /bank before|unset|only bit 17|bank transition/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 1]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), 'bogus readback', sighting, [2, 0, 0], [2, 0, 2]), /readback/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, 'no title here', [2, 0, 0], [2, 0, 2]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 2]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING17_CLICK_MARGIN, 15);
  assert.deepEqual(ending17NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding17Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding17Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding17Interior(null), false, 'missing point rejects');
  assert.equal(isEnding17Clickable({ x: 227.4, y: 244.6 }), true, 'maxscroll map-7 point is clickable');
  assert.equal(isEnding17Clickable({ x: 241, y: 200 }), false, 'outside-canvas point rejects');
  assert.deepEqual(ending17NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending17 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending17-native');
  assert.ok(c, 'ending17 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending17', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING17_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending17 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending17-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding17', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding17Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 50], endingEvidence: [{ ending: 17 }], marker: 'e17-route' };
  };
  const out = await run(ctx, runFreshEnding17Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [17], 'only ending 17 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 50]);
  assert.deepEqual(out.endingEvidence, [{ ending: 17 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending17-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,0,2] proves ending 17; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending17-auto-newcycle',
    ...ENDING17_CHOICE_SITES.map((s) => `fresh-ending17-choice-${s.key}`),
    'fresh-ending17-terminal-gameover3-ending17',
  ];
  const terminalText = `[{"family": "gameover", "kind": 3, "mapId": 50, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]`;
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 17,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real eighteen-choice second-cycle route with six minigames to the choice-fired kind-3 terminal of ending17',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'gameover-ending17',
    },
    store: { key: 'roomofprey.profile', path: 'endings.2', encoding: 'native-ending-bank', bitMask: 2 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 50], endings: [17], features: ['second-cycle', 'ending17'] },
    mapsSeen: [105, 106, 0, 50],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((2 & 2), 2, 'ending-17 mask 2 newly set in byte 2');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 0, 2]));
  assert.deepEqual(proven.proven, [17], 'intermediate [2,0,0] -> [2,0,2] proves ending 17');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 0, 1]));
  assert.deepEqual(wrongBit.proven, [], 'unset claimed bit never proves ending 17');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 2], [2, 0, 2]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('bogus readback'), observed([2, 0, 0], [2, 0, 2]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending3-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending3-native-route", async () => {
      const DREAM_REALITY_LABELS = __imp_0_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_1_DREAM_REALITY_PICK;
      const METHOD_TRACE_LABELS = __imp_2_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_3_METHOD_TRACE_PICK;
      const RETIRED_OFFER_CANARY = __imp_4_RETIRED_OFFER_CANARY;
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending4-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending4-native-route", async () => {
      const DREAM_REALITY_LABELS = __imp_5_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_6_DREAM_REALITY_PICK;
      const METHOD_TRACE_LABELS = __imp_7_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_8_METHOD_TRACE_PICK;
      const RETIRED_OFFER_CANARY = __imp_9_RETIRED_OFFER_CANARY;
      const WAIT_MOVE_LABELS = __imp_10_WAIT_MOVE_LABELS;
      const WAIT_MOVE_PICK = __imp_11_WAIT_MOVE_PICK;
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/ending5-native-route.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("ending5-native-route", async () => {
      const DREAM_REALITY_LABELS = __imp_12_DREAM_REALITY_LABELS;
      const DREAM_REALITY_PICK = __imp_13_DREAM_REALITY_PICK;
      const METHOD_TRACE_LABELS = __imp_14_METHOD_TRACE_LABELS;
      const METHOD_TRACE_PICK = __imp_15_METHOD_TRACE_PICK;
      const WAIT_MOVE_LABELS = __imp_16_WAIT_MOVE_LABELS;
      const WAIT_MOVE_PICK = __imp_17_WAIT_MOVE_PICK;
/** Focused ending5 native route checks (no browser, no long run).
 *
 * Exercises the pure pieces of `tests/headless/fresh-ending5-route.mjs`
 * with real behavior (never source-string checks):
 * - frozen step selection: 112 steps, n 156..267 contiguous, exact choice
 *   picks/labels and select identities, terminal gameover-3 step,
 * - ending-text sighting regex on the exact title
 *   `}엔딩5 [시체들의 방]&` (records + dedups; other endings, bare
 *   substrings and wrong titles reject),
 * - native bank transition byte0 `2 -> 34` (bit 5 newly set, others
 *   preserved; preloaded/wrong-bit/changed-sibling cases reject),
 * - evidence builder: valid entry carries ending 5 / `endings.0` / mask 32
 *   and passes the runner's real `validateEndingEvidence` policy with
 *   synthetic runner-observed fixtures; a wrong bit, a readback absent
 *   from the captured terminal text, and the paint text all throw before
 *   any claim is built,
 * - terminal readiness for M108/kind 3 and the `[29]` terminal inventory,
 * - `runFreshEnding5` requires the caller-supplied prefix callback.
 *
 * Nothing here is a reached ending or a browser proof: the actual earned
 * ending1 -> automatic next-cycle -> 112-step ending5 -> automatic
 * MAIN-title campaign is owned separately by the headless runner case
 * `fresh-chain-ending5-native`.
 */

const T0 = 1725960000000;

const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';
// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived by the production
// ending5DestinationReadback.
const SITE_INSPECTOR = 'status: inspector: {"mapId": 108, "kind": 3}';
const SITE_READBACK = ending5DestinationReadback({
  status: '', controls: [...ENDING5_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
});

test('ending5 steps: 112 frozen actions n 156..267 with exact choice picks', () => {
  assert.equal(ENDING5_STEPS.length, 112);
  assert.deepEqual(ENDING5_STEPS.map((s) => s.n), Array.from({ length: 112 }, (_, i) => 156 + i));
  assert.ok(Object.isFrozen(ENDING5_STEPS));
  const byN = (n) => ENDING5_STEPS.find((s) => s.n === n);
  // Choice steps carry the exact planned picks from the verified model route.
  assert.deepEqual(byN(159).select.labels, [...DREAM_REALITY_LABELS]);
  assert.equal(byN(159).select.labels[byN(159).select.pick], DREAM_REALITY_PICK);
  assert.deepEqual(byN(185).select.labels, [...METHOD_TRACE_LABELS]);
  assert.equal(byN(185).select.labels[byN(185).select.pick], METHOD_TRACE_PICK);
  assert.deepEqual(byN(193).select.labels, [...WAIT_MOVE_LABELS]);
  assert.equal(byN(193).select.labels[byN(193).select.pick], WAIT_MOVE_PICK);
  assert.deepEqual(byN(209).select.labels, [...SUNHO_LABELS]);
  assert.equal(byN(209).select.labels[byN(209).select.pick], SUNHO_PICK);
  assert.deepEqual(byN(236).select.labels, [...CULPRIT_LABELS]);
  assert.equal(byN(236).select.labels[byN(236).select.pick], CULPRIT_PICK);
  assert.deepEqual(byN(240).select.labels, [...CORRIDOR_LABELS]);
  assert.equal(byN(240).select.labels[byN(240).select.pick], CORRIDOR_PICK);
  assert.deepEqual(byN(241).select.labels, [...WATCH_LABELS]);
  assert.equal(byN(241).select.labels[byN(241).select.pick], WATCH_PICK);
  assert.deepEqual(byN(254).select.labels, [...BIND_LABELS]);
  assert.equal(byN(254).select.labels[byN(254).select.pick], BIND_PICK);
  // To-select precursors carry the same select identity as their choice.
  assert.equal(byN(158).select.body, 64);
  assert.equal(byN(158).select.mapId, 0);
  assert.equal(byN(192).select.body, 57);
  assert.equal(byN(253).select.body, 52);
  assert.equal(byN(253).select.mapId, 112);
  // The bind choice consumes the wall piece: inventory [26] -> [].
  assert.deepEqual(byN(254).inv, [26]);
  assert.deepEqual(byN(254).expInv, []);
  // Terminal step: map17 inspection with gameover-3 pending.
  const term = byN(267);
  assert.equal(term.mapId, 17);
  assert.deepEqual(term.pend, { type: 'gameover', id: 3 });
  assert.deepEqual(term.expInv, [29]);
  assert.equal(ENDING5_TERMINAL.mapId, 108);
  assert.equal(ENDING5_TERMINAL.gameoverKind, 3);
});

test('ending5 sighting: exact bracketed title records, others reject', () => {
  const seen = [];
  const key = noteEnding5Sighting(seen, '}엔딩5 [시체들의 방]&');
  assert.ok(typeof key === 'string' && key.includes(ENDING5_TEXT));
  assert.equal(seen.length, 1);
  // Duplicate suppression: same text records nothing more.
  assert.equal(noteEnding5Sighting(seen, '}엔딩5 [시체들의 방]&'), null);
  assert.equal(seen.length, 1);
  // Other endings, bare substrings, and wrong titles never record.
  assert.equal(noteEnding5Sighting([], '엔딩1 [종극]'), null);
  assert.equal(noteEnding5Sighting([], '엔딩5'), null);
  assert.equal(noteEnding5Sighting([], '엔딩5 [다른 방]'), null);
  assert.equal(noteEnding5Sighting([], '엔딩50 [시체들의 방]extra'), null);
});

test('ending5 bank transition: byte0 2 -> 34 only', () => {
  assert.deepEqual(isEnding5ProfileTransition([2, 0, 0], [34, 0, 0]), { ok: true });
  // Wrong bit (ending-3 mask) is not ending 5.
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [10, 0, 0]).ok, false);
  // Preloaded ending-5 bit at start never counts.
  assert.equal(isEnding5ProfileTransition([34, 0, 0], [34, 0, 0]).ok, false);
  // Unchanged bank and sibling-bit changes reject.
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [2, 0, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [34, 1, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition([2, 0, 0], [35, 0, 0]).ok, false);
  assert.equal(isEnding5ProfileTransition(null, [34, 0, 0]).ok, false);
});

test('ending5 evidence builder: valid entry passes the runner policy', () => {
  const trace = [
    { step: 'fresh-ending5-auto-newcycle', t: T0 },
    { step: 'fresh-ending5-choice-bind', t: T0 + 1000 },
    { step: 'fresh-ending5-terminal-gameover3-ending5', t: T0 + 2000 },
    { step: 'fresh-ending5-title-destination', t: T0 + 3000 },
  ];
  const readback = SITE_READBACK;
  const terminalText = 'status: inspector: {"mapId": 108, "kind": 3}';
  const entry = buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  });
  assert.equal(entry.ending, 5);
  assert.equal(entry.store.key, 'roomofprey.profile');
  assert.equal(entry.store.path, 'endings.0');
  assert.equal(entry.store.bitMask, 32);
  assert.equal(entry.store.before, undefined);
  assert.equal(entry.store.after, undefined);
  // The real runner policy proves ending 5 against runner-observed fixtures.
  // The start baseline mirrors the live chained case: a fresh context with
  // NO profile key yet (the intermediate [2,0,0] only persists mid-run).
  const profile = (endings) => JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings,
  });
  const observed = {
    eventsJson: trace.map((s) => JSON.stringify({ traceStep: s.step, t: s.t })),
    terminalText,
    storageBefore: {},
    storageEnd: { 'roomofprey.profile': profile([34, 0, 0]) },
    storageTruncated: false,
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin: 'http://127.0.0.1:9/' },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin: 'http://127.0.0.1:9/' },
    storageOrigin: 'http://127.0.0.1:9/',
  };
  const result = validateEndingEvidence(
    { coverage: { maps: [108], endings: [5], features: [] }, endingEvidence: [entry] },
    observed,
  );
  assert.deepEqual(result.proven, [5]);
  assert.deepEqual(result.unproven, []);
});

test('ending5 evidence builder rejects a wrong bit and a wrong readback', () => {
  const trace = [
    { step: 'fresh-ending5-auto-newcycle', t: T0 },
    { step: 'fresh-ending5-title-destination', t: T0 + 1000 },
  ];
  const readback = SITE_READBACK;
  const terminalText = 'status: inspector: {"mapId": 108, "kind": 3}';
  // Wrong bit (ending-3 byte) throws before any claim is built.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [10, 0, 0],
  }), /ending5 bit not set at end/);
  // Readback absent from the captured terminal text throws.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: '"mapId": 108 and "kind": 3 rows',
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /verbatim/);
  // S06-V02: the paint text and a status sentence cannot supply the readback.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: '"wait": "gameover"',
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /retained GO3 site/);
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace,
    readback: TITLE_STATUS,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /retained GO3 site/);
  // A single-step trace and decreasing host times both throw.
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace: [{ step: 'fresh-ending5-auto-newcycle', t: T0 }],
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), />= 2 steps/);
  assert.throws(() => buildEnding5Evidence({
    action: 'caller fresh ending1 run with automatic next-cycle entry, then the bind choice to ending5',
    trace: [
      { step: 'fresh-ending5-auto-newcycle', t: T0 + 1000 },
      { step: 'fresh-ending5-title-destination', t: T0 },
    ],
    readback,
    terminalText,
    boundary: 'title-after-gameover-ending5',
    beforeBank: [2, 0, 0],
    afterBank: [34, 0, 0],
  }), /non-decreasing/);
});

test('ending5 terminal readiness and inventory are exact', () => {
  assert.equal(isEnding5ChoiceBody({ bodyTextId: 52 }, 52), true);
  assert.equal(isEnding5ChoiceBody({ bodyTextId: 57 }, 52), false);
  assert.equal(isEnding5ChoiceBody(null, 52), false);
  assert.equal(isEnding5TerminalInventory([29]), true);
  assert.equal(isEnding5TerminalInventory([]), false);
  assert.equal(isEnding5TerminalInventory([12]), false);
  assert.equal(isEnding5TerminalInventory([29, 29]), false);
  const receipt = {
    revision: 1, generation: 0, sessionToken: 7, request: 3, occurrence: 0,
    paintSerial: 4, paintedAt: T0, pending: { type: 'gameover', id: 3 },
    family: 'gameover', kind: 3, mapId: 108, wait: 'gameover', nativeState: 0,
  };
  const identity = {
    revision: 1, generation: 0, sessionToken: 7, request: 3, occurrence: 0,
    paintSerial: 4, family: 'gameover', kind: 3, mapId: 108, wait: 'gameover',
    pending: { type: 'gameover', id: 3 },
  };
  const ui = {
    canvasVisible: true, panelVisible: false, buttons: [], mapId: 108,
    wait: 'gameover', pending: { type: 'gameover', id: 3 }, identity, receipt,
  };
  assert.equal(isEnding5ReceiptCurrent(receipt, identity), true);
  assert.equal(isEnding5TerminalReady(ui), true);
  // Wrong map, wrong kind, missing receipt, and visible panel all fail.
  assert.equal(isEnding5TerminalReady({ ...ui, mapId: 107 }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, pending: { type: 'gameover', id: 1 } }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, receipt: null }), false);
  assert.equal(isEnding5TerminalReady({ ...ui, buttons: ['메뉴로'] }), false);
});

test('runFreshEnding5 requires the caller-supplied prefix callback', async () => {
  await assert.rejects(runFreshEnding5({ page: {} }), /runFreshEnding1 callback required/);
  await assert.rejects(runFreshEnding5({ page: {} }, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(runFreshEnding5({ page: {} }, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
