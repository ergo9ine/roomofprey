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
 * - native canvas terminal for kind 2 / map33 with the exact pending
 *   gameover2 receipt contract.
 * - profile bank transition [2,0,0] -> [2,0,1] (byte-2 mask 1 new,
 *   ending-1 retained); wrong-bit/preloaded cases fail; the actual final
 *   evidence object proves ending 16 through the unchanged maintained
 *   `validateEndingEvidence` policy while a wrong end bit and a wrong
 *   readback both reject.
 * - registry behavior: the ACTUAL registered callback body executes against
 *   stubbed route functions with the private prefix sentinel.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING16_BIT_MASK,
  ENDING16_CHAIN_TIMEOUT_MS,
  ENDING16_CHOICE_SITES,
  ENDING16_CLICK_MARGIN,
  ENDING16_GAMEOVER_KIND,
  ENDING16_PROFILE_AFTER,
  ENDING16_PROFILE_BEFORE,
  ENDING16_PROFILE_ENDINGS,
  ENDING16_PROFILE_OPTIONS,
  ENDING16_STORE_PATH,
  ENDING16_TERMINAL_MAP,
  ENDING16_TEXT,
  buildEnding16Evidence,
  ending16ChoiceSite,
  ending16NativeOf,
  isEnding16ChoiceBody,
  isEnding16Clickable,
  isEnding16Interior,
  isEnding16OptionsPreserved,
  isEnding16ProfileEnvelope,
  isEnding16ProfileTransition,
  isEnding16ReceiptCurrent,
  isEnding16TerminalInventory,
  isEnding16TerminalReady,
  noteEnding16Sighting,
  runFreshEnding16,
  selectEnding16Steps,
} from './headless/fresh-ending16-route.mjs';
import {
  ENDING16_NEW_STEPS,
  ENDING16_PREFIX_ACTIONS,
  ENDING16_TERMINAL,
} from './headless/fresh-ending16-data.mjs';
import { CHARACTERS } from './headless/routes-data.mjs';
import { validateEndingEvidence } from '../scripts/qa-headless.mjs';
import { cases } from './headless/cases.mjs';

const PAINTED_AT = 1725960000000;
const GAMEOVER_READBACK = '"wait": "gameover"';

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

function fullProfile(endings, options = [1, 1, 1, 1, 1]) {
  return { format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings] };
}

function validTrace() {
  const t0 = 1000;
  return [
    { step: 'fresh-ending16-auto-newcycle', t: t0 },
    ...ENDING16_CHOICE_SITES.map((s, i) => ({ step: `fresh-ending16-choice-${s.key}`, t: t0 + i + 1 })),
    { step: 'fresh-ending16-terminal-gameover2-ending16', t: t0 + 100 },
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

test('profile envelope, options preservation, and the byte-2 mask-1 bank transition', () => {
  assert.equal(ENDING16_PROFILE_OPTIONS, 5);
  assert.equal(ENDING16_PROFILE_ENDINGS, 3);
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0, 0])), true);
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0, 1], [5, 0, 0, 3, 0])), true);
  assert.equal(isEnding16ProfileEnvelope({ version: 1, options: [1, 1, 1, 1, 1], endings: [2, 0, 0] }), false, 'legacy unenveloped tail');
  assert.equal(isEnding16ProfileEnvelope(fullProfile([2, 0])), false, 'truncated endings');
  assert.equal(isEnding16OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 0]), true, 'unchanged options');
  assert.equal(isEnding16OptionsPreserved([5, 0, 0, 3, 0], [5, 0, 0, 3, 1]), false, 'altered option');
  const good = (trace, readback, sighting, before, after) => buildEnding16Evidence({
    trace, readback, sighting, beforeEndings: before, afterEndings: after,
  });
  const sighting = `x ${ENDING16_TEXT} y`;
  const entry = good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 1]);
  assert.equal(entry.ending, 16);
  assert.equal(entry.store.path, 'endings.2');
  assert.equal(entry.store.bitMask, 1);
  assert.equal(entry.terminal.boundary, 'credits');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 0]), /bank after|only bit 16|bank transition/, 'unset bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 1], [2, 0, 1]), /bank before|unset|only bit 16|bank transition/, 'preloaded bit rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 4, 1]), /bank after/, 'wrong bit rejects');
  assert.throws(() => good(validTrace(), 'bogus readback', sighting, [2, 0, 0], [2, 0, 1]), /readback/, 'wrong readback rejects');
  assert.throws(() => good(validTrace(), `prefix ${GAMEOVER_READBACK} suffix`, 'no title here', [2, 0, 0], [2, 0, 1]), /sighting/, 'wrong sighting rejects');
  assert.throws(() => good([{ step: 'only-one', t: 1 }], `prefix ${GAMEOVER_READBACK} suffix`, sighting, [2, 0, 0], [2, 0, 1]), /at least 2 steps|>= 2 steps/, 'short trace rejects');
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

test('evidence policy: [2,0,0] -> [2,0,1] proves ending 16; wrong bit and wrong readback reject', () => {
  const origin = 'http://127.0.0.1:13925';
  const profile = (endings, options = [1, 1, 1, 1, 1]) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options, endings });
  const traceSteps = [
    'fresh-ending16-auto-newcycle',
    ...ENDING16_CHOICE_SITES.map((s) => `fresh-ending16-choice-${s.key}`),
    'fresh-ending16-terminal-gameover2-ending16',
  ];
  const terminalText = `[{"family": "gameover", "kind": 2, "mapId": 33, "wait": "gameover", "pending": {"type": "gameover", "id": 2}}]`;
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
    ending: 16,
    newgame: {
      action: 'caller fresh ending1 run with automatic next-cycle entry, then the real twenty-one-choice second-cycle route with six minigames to the kind-2 credits terminal of ending16',
      trace: traceSteps.map((step, i) => ({ step, t: i + 1 })),
    },
    terminal: {
      readback,
      boundary: 'credits',
    },
    store: { key: 'roomofprey.profile', path: 'endings.2', encoding: 'native-ending-bank', bitMask: 1 },
  });
  const details = (readback) => ({
    coverage: { maps: [105, 106, 0, 33], endings: [16], features: ['second-cycle', 'ending16'] },
    mapsSeen: [105, 106, 0, 33],
    endingEvidence: [evidence(readback)],
  });
  assert.equal((1 & 1), 1, 'ending-16 mask 1 newly set in byte 2');
  assert.equal((2 & 2), 2, 'ending-1 mask 2 retained in byte 0');
  const proven = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 0, 1]));
  assert.deepEqual(proven.proven, [16], 'intermediate [2,0,0] -> [2,0,1] proves ending 16');
  assert.deepEqual(proven.unproven, []);
  const wrongBit = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 0], [2, 4, 0]));
  assert.deepEqual(wrongBit.proven, [], 'unset claimed bit never proves ending 16');
  assert.equal(wrongBit.unproven.length, 1);
  const preloaded = validateEndingEvidence(details(GAMEOVER_READBACK), observed([2, 0, 1], [2, 0, 1]));
  assert.deepEqual(preloaded.proven, [], 'preloaded bit never counts');
  assert.equal(preloaded.unproven.length, 1);
  const wrongReadback = validateEndingEvidence(details('bogus readback'), observed([2, 0, 0], [2, 0, 1]));
  assert.deepEqual(wrongReadback.proven, [], 'wrong readback never proves');
  assert.equal(wrongReadback.unproven.length, 1);
});
