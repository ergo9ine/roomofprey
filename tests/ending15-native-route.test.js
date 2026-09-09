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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING15_BIT_MASK,
  ENDING15_CHAIN_TIMEOUT_MS,
  ENDING15_CHOICE_SITES,
  ENDING15_CLICK_MARGIN,
  ENDING15_FINAL_NATIVE_STATE,
  ENDING15_GAMEOVER_KIND,
  ENDING15_MINI1_HOLDS,
  ENDING15_MINI2_CELLS,
  ENDING15_MINI3_LAYERS,
  ENDING15_MINI4_ANSWER,
  ENDING15_MINI4_EDITS,
  ENDING15_MINI6_ANSWER,
  ENDING15_MINI6_EDITS,
  ENDING15_PROFILE_AFTER,
  ENDING15_PROFILE_BEFORE,
  ENDING15_PROFILE_ENDINGS,
  ENDING15_PROFILE_OPTIONS,
  ENDING15_STORE_PATH,
  ENDING15_TERMINAL_EVENTS,
  ENDING15_TERMINAL_MAP,
  ENDING15_TERMINAL_QUEST,
  ENDING15_TEXT,
  ENDING15_TITLE_MAIN_CONTROLS,
  buildEnding15Evidence,
  ending15ChoiceSite,
  ending15DestinationReadback,
  ending15NativeOf,
  isEnding15ChoiceBody,
  isEnding15Clickable,
  isEnding15CompletionRetained,
  isEnding15Interior,
  isEnding15OptionsPreserved,
  isEnding15ProfileEnvelope,
  isEnding15ReceiptCurrent,
  isEnding15TerminalInventory,
  isEnding15TerminalReady,
  isEnding15TitleDestination,
  latestEnding15CompletionReceipt,
  noteEnding15Sighting,
  runFreshEnding15,
  selectEnding15Steps,
} from './headless/fresh-ending15-route.mjs';
import {
  ENDING15_CHOICES,
  ENDING15_NEW_STEPS,
  ENDING15_PREFIX_ACTIONS,
  ENDING15_TERMINAL,
} from './headless/fresh-ending15-data.mjs';
import { CHARACTERS } from './headless/routes-data.mjs';
import { slotIndexOf } from './headless/routes.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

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
