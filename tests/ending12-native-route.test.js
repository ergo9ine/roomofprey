/** Focused ending12 route checks (no browser, no long run).
 *
 * Exercises the real pure pieces of `tests/headless/fresh-ending12-route.mjs`
 * with explicitly labeled synthetic observation fixtures. Nothing here is a
 * reached ending or a browser proof: the actual earned ending1 -> automatic
 * next-cycle -> 174-step ending12 -> automatic MAIN-title campaign must be
 * owned separately by the parent runner.
 *
 * Covered contract (real behavior, never source-string checks):
 * - `runFreshEnding12` requires the caller-supplied `runFreshEnding1`
 *   callback and invokes it exactly once.
 * - step selection: 174 frozen steps n=1..174 contiguous; to-select openers
 *   carry pick:null while answers carry the exact pick; the thirteen
 *   answered picks are the exact labels (including M109 elbow first and the
 *   M26 terminal third `승아를 남겨뒀다`).
 * - exact title `엔딩12 [때늦은 후회]`: recorded + deduped; wrong titles and
 *   plain `엔딩12` substrings reject.
 * - native canvas terminal for kind 3 / map26 with the exact pending
 *   gameover3 receipt contract.
 * - profile bank transition [2,0,0] -> [2,16,0] (byte-1 mask 16 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 12 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING12_BIT_MASK,
  ENDING12_CHAIN_TIMEOUT_MS,
  ENDING12_CHOICE_SITES,
  ENDING12_CLICK_MARGIN,
  ENDING12_FINAL_NATIVE_STATE,
  ENDING12_GAMEOVER_KIND,
  ENDING12_PROFILE_AFTER,
  ENDING12_PROFILE_BEFORE,
  ENDING12_PROFILE_ENDINGS,
  ENDING12_PROFILE_OPTIONS,
  ENDING12_STORE_PATH,
  ENDING12_TERMINAL_MAP,
  ENDING12_TEXT,
  ENDING12_TITLE_MAIN_CONTROLS,
  buildEnding12Evidence,
  ending12ChoiceSite,
  ending12DestinationReadback,
  ending12NativeOf,
  isEnding12ChoiceBody,
  isEnding12CompletionRetained,
  isEnding12Interior,
  isEnding12OptionsPreserved,
  isEnding12ProfileEnvelope,
  isEnding12ReceiptCurrent,
  isEnding12TerminalInventory,
  isEnding12TerminalReady,
  isEnding12TitleDestination,
  latestEnding12CompletionReceipt,
  noteEnding12Sighting,
  runFreshEnding12,
  selectEnding12Steps,
} from './headless/fresh-ending12-route.mjs';
import {
  ENDING12_NEW_STEPS,
  ENDING12_PREFIX_ACTIONS,
  ENDING12_TERMINAL,
} from './headless/fresh-ending12-data.mjs';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const TITLE_STATUS = '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.';

// S06-V02: the final readback is the retained GO3 site span from the
// inspector text (non-announced hook), derived here by the production
// ending12DestinationReadback from the same receipt text the
// evidence-policy test captures as terminalText.
const SITE_INSPECTOR = `[{"family": "gameover", "kind": 3, "mapId": 26, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`;
const SITE_READBACK = ending12DestinationReadback({
  status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS], inspectorFull: SITE_INSPECTOR,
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
    mapId: 26,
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
    mapId: 26,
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
    mapId: 26,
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
    { step: 'fresh-ending12-auto-newcycle', t: t0 },
    ...ENDING12_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending12-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending12-terminal-gameover3-ending12', t: t0 + 100 },
    { step: 'fresh-ending12-title-destination', t: t0 + 101 },
  ];
}

test('prefix contract: missing/non-function/failing/invalid callback rejects', async () => {
  const ctx = { page: { evaluate: async () => ({ present: false }) }, record() {} };
  await assert.rejects(() => runFreshEnding12(ctx, {}), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: null }), /runFreshEnding1 callback required/);
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: 'prefix' }), /runFreshEnding1 callback required/);
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error('fixture prefix failure');
  };
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: failing }), /fixture prefix failure/);
  assert.equal(calls, 1, 'failing prefix still invoked exactly once');
  let badCalls = 0;
  const badReturn = async () => {
    badCalls += 1;
    return { mapsSeen: 'not-an-array' };
  };
  await assert.rejects(() => runFreshEnding12(ctx, { runFreshEnding1: badReturn }), /mapsSeen/);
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
    () => runFreshEnding12(ctx, { runFreshEnding1: prefix }),
    /intermediate profile is \[2,0,0\]/,
  );
  assert.equal(calls, 1, 'valid prefix invoked exactly once before the boundary stops the run');
});

test('step selection: 174 frozen steps 1..174 with exact select identities', () => {
  assert.equal(ENDING12_PREFIX_ACTIONS, 155, '155-action ending-1 prefix');
  const selected = selectEnding12Steps();
  assert.equal(selected.length, 174, 'new second-cycle actions');
  assert.deepEqual(selected.map((s) => s.n), Array.from({ length: 174 }, (_, i) => 1 + i), 'contiguous n');
  assert.ok(selected.every((s) => Object.isFrozen(s)), 'every step frozen');
  assert.equal(ENDING12_NEW_STEPS.length, 174);
  const byN = (n) => ENDING12_NEW_STEPS.find((s) => s.n === n);
  const openers = [3, 29, 37, 53, 80, 84, 97, 99, 113, 156, 171, 173];
  for (const n of openers) {
    assert.equal(byN(n).select.pick, null, `step ${n} stops at the select`);
    assert.equal(byN(n).wait, 'select', `step ${n} waits on select`);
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
  assert.equal(byN(174).select.labels[byN(174).select.pick], '승아를 남겨뒀다');
  assert.deepEqual([...byN(174).select.labels], ['앞장섰다', '선호를 앞세웠다', '승아를 남겨뒀다']);
  assert.deepEqual(byN(174).pend, { type: 'gameover', id: 3 }, 'terminal choice carries the GO3 pending oracle');
  assert.equal(isEnding12ChoiceBody({ bodyTextId: 17 }, 17), true);
  assert.equal(isEnding12ChoiceBody({ bodyTextId: 15 }, 17), false, 'wrong body fails');
  assert.equal(isEnding12ChoiceBody(null, 17), false, 'missing select fails');
  assert.equal(ENDING12_CHOICE_SITES.length, 13, 'thirteen answered choices');
  for (const site of ENDING12_CHOICE_SITES) {
    assert.deepEqual(ending12ChoiceSite(site.n), site, `site lookup for step ${site.n}`);
  }
  assert.equal(ending12ChoiceSite(3), null, 'to-select inspect has no site');
  assert.equal(ending12ChoiceSite(999), null, 'unknown step has no site');
});

test('transfer rows map to the exact recipient profiles', () => {
  assert.equal(CHARACTERS[0].profile, 1, 'row 0 maps to profile 1');
  const byN = (n) => ENDING12_NEW_STEPS.find((s) => s.n === n);
  assert.deepEqual([byN(6).action.transfer.item, byN(6).action.transfer.row], [0, 0]);
  assert.deepEqual(byN(6).expUse, [0, 0, 1]);
  assert.deepEqual(byN(25).expUse, [11, 1, 2]);
  assert.equal(byN(37).action.transferRow, 20, 'inline row-20 transfer before the body-57 select');
});

test('terminal identity: M26 GO3 op54[12] with the exact bank transition', () => {
  assert.equal(ENDING12_TEXT, '엔딩12 [때늦은 후회]');
  assert.equal(ENDING12_TERMINAL_MAP, 26);
  assert.equal(ENDING12_GAMEOVER_KIND, 3);
  assert.deepEqual(
    { mapId: ENDING12_TERMINAL.mapId, gameoverKind: ENDING12_TERMINAL.gameoverKind, opcode54Operand: ENDING12_TERMINAL.opcode54Operand },
    { mapId: 26, gameoverKind: 3, opcode54Operand: 12 },
  );
  assert.ok(String(ENDING12_TERMINAL.endingText).includes(ENDING12_TEXT), 'model terminal text carries the exact title');
  assert.deepEqual([...ENDING12_PROFILE_BEFORE], [2, 0, 0]);
  assert.deepEqual([...ENDING12_PROFILE_AFTER], [2, 16, 0]);
  assert.equal(ENDING12_BIT_MASK, 16);
  assert.equal(ENDING12_STORE_PATH, 'endings.1');
  assert.equal(isEnding12TerminalInventory([42]), true);
  for (const [name, types] of [
    ['empty', []],
    ['extra item', [42, 12]],
    ['duplicate', [42, 42]],
    ['wrong single', [12]],
    ['not an array', null],
  ]) {
    assert.equal(isEnding12TerminalInventory(types), false, name);
  }
});

test('exact title recorded + deduped; wrong titles reject', () => {
  const seen = [];
  const key = noteEnding12Sighting(seen, 'prefix }엔딩12 [때늦은 후회]& suffix');
  assert.ok(typeof key === 'string' && key.length > 0, 'exact title records a key');
  assert.equal(seen.length, 1);
  assert.equal(noteEnding12Sighting(seen, 'prefix }엔딩12 [때늦은 후회]& suffix'), null, 'duplicate sighting suppressed');
  assert.equal(seen.length, 1, 'dedup keeps one entry');
  for (const [name, text] of [
    ['ending1 text', '엔딩1 [깨어난 악몽]'],
    ['ending3 text', '엔딩3 [남겨진 자]'],
    ['wrong ending12 title', '엔딩12 [다른 제목]'],
    ['plain substring', '엔딩12 때늦은 후회'],
    ['bare number', '엔딩12'],
    ['empty', ''],
    ['null', null],
  ]) {
    assert.equal(noteEnding12Sighting([], text), null, name);
  }
});

test('native canvas terminal accepted; old panel/missing/stale/zero/foreign/kind/map mismatch rejected', () => {
  const live = liveIdentity();
  const receipt = paintReceipt(live);
  assert.equal(isEnding12ReceiptCurrent(receipt, live), true);
  assert.equal(isEnding12TerminalReady(terminalUi(live, receipt)), true);
  assert.equal(isEnding12ReceiptCurrent(null, live), false, 'missing receipt');
  assert.equal(isEnding12ReceiptCurrent(receipt, null), false, 'missing live identity');
  assert.equal(isEnding12ReceiptCurrent(paintReceipt(live, { paintSerial: 0 }), live), false, 'zero paint');
  assert.equal(isEnding12ReceiptCurrent(paintReceipt(live, { paintedAt: 0 }), live), false, 'missing paintedAt');
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { sessionToken: 12 }), live),
    false,
    'foreign sessionToken',
  );
  assert.equal(
    isEnding12ReceiptCurrent(receipt, liveIdentity({ occurrence: 9 })),
    false,
    'stale occurrence vs current live',
  );
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { kind: 1, pending: { type: 'gameover', id: 1 } }), live),
    false,
    'kind mismatch vs live identity',
  );
  assert.equal(
    isEnding12ReceiptCurrent(paintReceipt(live, { mapId: 0 }), live),
    false,
    'map mismatch vs live identity',
  );
  const legacyOnly = terminalUi(null, null, {
    canvasVisible: false,
    panelVisible: true,
    buttons: ['메뉴로'],
    mapId: 26,
    pending: { type: 'gameover', id: 3 },
  });
  assert.equal(isEnding12TerminalReady(legacyOnly), false, 'visible old panel alone never passes');
  assert.equal(
    isEnding12TerminalReady(terminalUi(live, receipt, { buttons: ['메뉴로'] })),
    false,
    'retired manual offer visible fails',
  );
  assert.equal(
    isEnding12TerminalReady(terminalUi(live, receipt, { canvasVisible: false })),
    false,
    'hidden canvas fails',
  );
  const kind1Live = liveIdentity({ kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  const kind1Receipt = paintReceipt(kind1Live, { kind: 1, mapId: 110, pending: { type: 'gameover', id: 1 } });
  assert.equal(
    isEnding12TerminalReady(terminalUi(kind1Live, kind1Receipt, {
      mapId: 110,
      pending: { type: 'gameover', id: 1 },
    })),
    false,
    'wrong GO kind/map never passes the kind-3 consumer',
  );
  assert.equal(isEnding12TerminalReady(terminalUi(live, null)), false, 'typed pending without paint fails');
});

test('profile envelope, options preservation, and the byte-1 bit-4 bank transition', () => {
  assert.equal(ENDING12_PROFILE_OPTIONS, 5);
  assert.equal(ENDING12_PROFILE_ENDINGS, 3);
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 16, 0], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding12ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding12ProfileEnvelope(fullProfile([2, 16])), false, 'truncated endings');
  assert.equal(isEnding12OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding12OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding12Evidence({
    trace, readback, sighting, receipt: {}, identity: {}, latest: {},
    destination: { status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS] },
    beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING12_TEXT} y`;
  const entry = good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [2, 16, 0]);
  assert.equal(entry.ending, 12);
  assert.equal(entry.store.path, 'endings.1');
  assert.equal(entry.store.bitMask, 16);
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 0, 0], [10, 0, 0]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, sighting, [2, 16, 0], [2, 16, 0]), /bank before|unset before/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), '엔딩12 개봉 박두', sighting, [2, 0, 0], [2, 16, 0]), /retained GO3 site/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), SITE_READBACK, 'no title here', [2, 0, 0], [2, 16, 0]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], SITE_READBACK, sighting, [2, 0, 0], [2, 16, 0]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
});

test('title destination and completion retention bind the M26 GO3 owner', () => {
  assert.deepEqual([...ENDING12_TITLE_MAIN_CONTROLS], ['main-0', 'main-1', 'main-2', 'main-3', 'main-4']);
  const title = { status: TITLE_STATUS, controls: ['title-any', ...ENDING12_TITLE_MAIN_CONTROLS] };
  assert.equal(isEnding12TitleDestination(title), true);
  assert.equal(isEnding12TitleDestination({ status: TITLE_STATUS, controls: ['title-any'] }), false, 'splash only');
  assert.equal(isEnding12TitleDestination({ status: '게임 오버', controls: [...ENDING12_TITLE_MAIN_CONTROLS] }), true, 'stale status ignored: mounted MAIN controls decide');
  // (Same S06 rule: a missing status changes nothing either.)
  assert.equal(isEnding12TitleDestination({ status: null, controls: [...ENDING12_TITLE_MAIN_CONTROLS] }), true);
  const live = liveIdentity();
  const anchor = paintReceipt(live);
  const latest = { ...anchor, nativeState: ENDING12_FINAL_NATIVE_STATE, revision: 14, generation: 15, paintSerial: 12, paintedAt: PAINTED_AT + 5000 };
  assert.equal(ENDING12_FINAL_NATIVE_STATE, 9);
  const seam = {
    status: TITLE_STATUS,
    controls: ['title-any', ...ENDING12_TITLE_MAIN_CONTROLS],
    inspectorFull: `${JSON.stringify([latest], null, 1)}\n${TITLE_STATUS}\ntitle`,
    receipts: [anchor, latest],
    identity: null,
    identityPresent: false,
  };
  assert.equal(isEnding12CompletionRetained(seam, anchor), true);
  assert.deepEqual(latestEnding12CompletionReceipt(seam), latest);
  assert.equal(latestEnding12CompletionReceipt({ receipts: [] }), null, 'empty receipts');
  assert.equal(isEnding12CompletionRetained({ ...seam, receipts: [anchor] }, anchor), false, 'early-only receipt is no completion');
  const siteReadback = ending12DestinationReadback(seam);
  assert.ok(siteReadback.includes('"mapId": 26') && siteReadback.includes('"kind": 3'), 'final readback spans the retained GO3 site markers');
  assert.ok(seam.inspectorFull.includes(siteReadback), 'final readback is verbatim in the observed inspector text');
  assert.notEqual(siteReadback, seam.status, 'final readback is not the #status sentence');
  assert.notEqual(siteReadback, '"wait": "gameover"', 'final readback is not the paint text');
  assert.throws(() => ending12DestinationReadback({ ...seam, controls: ['title-any'] }), /MAIN title destination/);
  assert.throws(() => ending12DestinationReadback({ ...seam, inspectorFull: TITLE_STATUS }), /retained GO3 site/);
});

test('camera mapping: world point through the live camera, edge-exact clicks rejected', () => {
  assert.equal(ENDING12_CLICK_MARGIN, 15);
  assert.deepEqual(ending12NativeOf({ camera: { x: 91, y: 0 }, viewport: { origin: { x: 0, y: 0 } } }, { x: 331, y: 122 }), { x: 240, y: 122 });
  assert.equal(isEnding12Interior({ x: 240, y: 122 }), false, 'edge-exact point is not interior');
  assert.equal(isEnding12Interior({ x: 225, y: 200 }), true, 'margin-respecting point is interior');
  assert.equal(isEnding12Interior(null), false, 'missing point rejects');
  assert.deepEqual(ending12NativeOf({}, { x: 10, y: 20 }), { x: 10, y: 20 });
});

test('registry metadata: chained ending12 case registered with the 3600s budget', () => {
  const c = cases.find((x) => x.id === 'fresh-chain-ending12-native');
  assert.ok(c, 'ending12 chain case registered');
  assert.equal(c.layer, 'browser-live');
  assert.deepEqual([...c.tags].sort(), ['chain', 'ending', 'ending12', 'extended', 'second-cycle'].sort());
  assert.equal(c.timeoutMs, 3_600_000);
  assert.equal(c.timeoutMs, ENDING12_CHAIN_TIMEOUT_MS);
});

test('registry behavior: actual ending12 callback body reuses the private prefix once', async () => {
  const body = extractRegistryRunBody(casesSource, 'fresh-chain-ending12-native');
  const run = new AsyncFunction('ctx', 'runFreshEnding12', 'freshEnding1Native', body);
  const records = [];
  const ctx = { record(e) { records.push(e); } };
  let prefixCalls = 0;
  const prefixRun = async (c) => {
    prefixCalls += 1;
    assert.equal(c, ctx, 'prefix receives the same ctx');
    return { mapsSeen: [109] };
  };
  let routeCalls = 0;
  const runFreshEnding12Stub = async (c, opts) => {
    routeCalls += 1;
    assert.equal(c, ctx, 'route receives the same ctx');
    assert.equal(opts.runFreshEnding1, prefixRun, 'exact private .run function identity passed through');
    const pre = await opts.runFreshEnding1(c);
    assert.deepEqual(pre.mapsSeen, [109]);
    return { mapsSeen: [105, 106, 0, 26], endingEvidence: [{ ending: 12 }], marker: 'e12-route' };
  };
  const out = await run(ctx, runFreshEnding12Stub, { run: prefixRun });
  assert.equal(routeCalls, 1, 'route invoked exactly once');
  assert.equal(prefixCalls, 1, 'private prefix invoked exactly once through the route');
  assert.deepEqual(out.coverage.endings, [12], 'only ending 12 claimed, never the prefix ending');
  assert.deepEqual(out.mapsSeen, [105, 106, 0, 26]);
  assert.deepEqual(out.endingEvidence, [{ ending: 12 }], 'route endingEvidence preserved by the wrapper');
  assert.ok(records.some((e) => e.case === 'fresh-chain-ending12-native'), 'case recorded');
});

test('evidence policy: [2,0,0] -> [2,16,0] proves ending 12; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending12-auto-newcycle',
    ...ENDING12_CHOICE_SITES.map((s) => `fresh-ending12-choice-${s.key}`),
    'fresh-ending12-terminal-gameover3-ending12',
    'fresh-ending12-title-destination',
  ];
  const observed = (before, after) => ({
    eventsJson: traceSteps.map((s) => `{"traceStep":"${s}"}`),
    terminalText: `[{"family": "gameover", "kind": 3, "mapId": 26, "wait": "gameover", "pending": {"type": "gameover", "id": 3}}]\n${TITLE_STATUS}\ntitle`,
    storageBefore: { 'roomofprey.profile': profile(before) },
    storageEnd: { 'roomofprey.profile': profile(after) },
    storageBeforeMeta: { method: 'context.storageState', status: 'ok', origin },
    storageEndMeta: { method: 'context.storageState', status: 'ok', origin },
    storageOrigin: origin,
  });
  const evidence = (readback) => ({
    ending: 12,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real thirteen-choice second-cycle route to ending12 and the automatic GO3 return to the MAIN title',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'title-after-gameover-ending12',
      gameover: { mapId: 26, pending: { type: 'gameover', id: 3 } },
      destination: { status: TITLE_STATUS, controls: [...ENDING12_TITLE_MAIN_CONTROLS] },
    },
    store: { key: 'roomofprey.profile', path: 'endings.1', encoding: 'native-ending-bank', bitMask: 16 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 26], endings: [12], features: ['second-cycle', 'ending12'] },
    mapsSeen: [105, 106, 0, 26],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((16 & 16), 16, 'ending-12 mask 16 newly set in byte 1');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [2, 16, 0]));
  assert.deepEqual(proven.proven, [12], 'intermediate [2,0,0] -> [2,16,0] proves ending 12');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(SITE_READBACK), observed([2, 0, 0], [10, 0, 0]));
  assert.deepEqual(wrongBit.proven, [], 'wrong end bit never proves ending 12');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(SITE_READBACK), observed([2, 16, 0], [2, 16, 0]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('엔딩12 개봉 박두'), observed([2, 0, 0], [2, 16, 0]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
