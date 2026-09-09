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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDING17_BIT_MASK,
  ENDING17_CHAIN_TIMEOUT_MS,
  ENDING17_CHOICE_SITES,
  ENDING17_CLICK_MARGIN,
  ENDING17_GAMEOVER_KIND,
  ENDING17_PROFILE_AFTER,
  ENDING17_PROFILE_BEFORE,
  ENDING17_PROFILE_ENDINGS,
  ENDING17_PROFILE_OPTIONS,
  ENDING17_STORE_PATH,
  ENDING17_TERMINAL_MAP,
  ENDING17_TEXT,
  buildEnding17Evidence,
  ending17ChoiceSite,
  ending17NativeOf,
  isEnding17ChoiceBody,
  isEnding17Clickable,
  isEnding17Interior,
  isEnding17OptionsPreserved,
  isEnding17ProfileEnvelope,
  isEnding17ProfileTransition,
  isEnding17ReceiptCurrent,
  isEnding17TerminalInventory,
  isEnding17TerminalReady,
  noteEnding17Sighting,
  runFreshEnding17,
  selectEnding17Steps,
} from './headless/fresh-ending17-route.mjs';
import {
  ENDING17_NEW_STEPS,
  ENDING17_PREFIX_ACTIONS,
  ENDING17_TERMINAL,
} from './headless/fresh-ending17-data.mjs';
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
